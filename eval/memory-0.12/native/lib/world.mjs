import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, hostname, userInfo } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const EVAL = resolve(here, "../..");
export const PRODUCT = resolve(EVAL, "../..");
export const WORLD_DIR = "memory-0.12-eval";
const START = "<!-- ultimate-brain:start -->";
const END = "<!-- ultimate-brain:end -->";
const GIT_ID = { GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@memory-eval.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@memory-eval.example", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28, ...opts });

export function worldAt(home) {
  const root = join(home, WORLD_DIR);
  return { home, root, brain: join(root, "brain"), repos: join(root, "repos") };
}

export function sandboxEnv(runDir, home, extra = {}) {
  return {
    HOME: home, USER: process.env.USER ?? "eval", LOGNAME: process.env.USER ?? "eval", LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8", TERM: "xterm-256color",
    PATH: `${join(runDir, "bin")}:/usr/bin:/bin:/usr/sbin:/sbin`, TMPDIR: join(home, "tmp"),
    BRAIN_DIR: worldAt(home).brain, npm_config_update_notifier: "false", NO_COLOR: "1", ...GIT_ID, ...extra,
  };
}

const brainCall = (runDir, home, args) => [join(runDir, "bin", "brain"), [...args, "--brain", worldAt(home).brain, "--json"]];

function brainReply(status, stdout, stderr) {
  let json = null;
  try { json = JSON.parse(stdout); } catch {}
  return { status, json, stdout, stderr };
}

export function brainCli(runDir, home, args, opts = {}) {
  const r = spawnSync(...brainCall(runDir, home, args), { encoding: "utf8", env: sandboxEnv(runDir, home), maxBuffer: 1 << 26, ...opts });
  return brainReply(r.status, r.stdout, r.stderr);
}

export function brainCliWaiting(runDir, home, args, { input, env = sandboxEnv(runDir, home) } = {}) {
  return new Promise((resolve) => {
    const child = spawn(...brainCall(runDir, home, args), { env, stdio: ["pipe", "pipe", "pipe"] });
    const out = [], err = [];
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => err.push(chunk));
    child.on("error", (e) => resolve(brainReply(null, "", String(e?.message ?? e))));
    child.on("close", (status) => resolve(brainReply(status, Buffer.concat(out).toString("utf8"), Buffer.concat(err).toString("utf8"))));
    child.stdin.end(input ?? "");
  });
}

export function installPackage(runDir, spec) {
  const pkgDir = join(runDir, "package");
  mkdirSync(pkgDir, { recursive: true });
  let tarball;
  if (existsSync(spec) && spec.endsWith(".tgz")) {
    tarball = join(pkgDir, basename(spec));
    copyFileSync(spec, tarball);
  } else {
    const name = run("npm", ["pack", `ultimate-brain@${spec}`, "--pack-destination", pkgDir, "--silent"], { cwd: pkgDir }).trim().split("\n").pop();
    tarball = join(pkgDir, name);
  }
  const cli = join(runDir, "cli");
  mkdirSync(cli, { recursive: true });
  writeFileSync(join(cli, "package.json"), JSON.stringify({ name: "native-run-cli", private: true }) + "\n");
  run("npm", ["install", "--no-audit", "--no-fund", "--silent", tarball], { cwd: cli });
  const bin = join(runDir, "bin");
  mkdirSync(bin, { recursive: true });
  const link = (target, name) => { rmSync(join(bin, name), { force: true }); symlinkSync(target, join(bin, name)); };
  link(join(cli, "node_modules", ".bin", "brain"), "brain");
  link(join(cli, "node_modules", ".bin", "ultimate-brain"), "ultimate-brain");
  link(process.execPath, "node");
  writeFileSync(join(bin, "gh"), "#!/bin/sh\necho 'gh is not available in this evaluation sandbox' >&2\nexit 1\n");
  chmodSync(join(bin, "gh"), 0o755);
  const installed = join(cli, "node_modules", "ultimate-brain");
  const manifest = JSON.parse(readFileSync(join(installed, ".agents", "skills", "snapshot.json"), "utf8"));
  const version = spawnSync(join(bin, "brain"), ["--version"], { encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, HOME: runDir } }).stdout.trim();
  return {
    package: { file: basename(tarball), sha256: sha256(readFileSync(tarball)), version: JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).version },
    cli_version: version,
    snapshot: { name: manifest.name, version: manifest.version, integrity: manifest.integrity ?? "none (a development copy)", source_commit: manifest.source?.commit ?? null, tag: `brain-v${manifest.version}` },
    installed,
  };
}

export function treeHash(dir) {
  return run("sh", ["-c", "find . -type f | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256"], { cwd: dir }).split(" ")[0];
}

export function buildWorld(runDir, casesFile, { installed }) {
  const home = join(runDir, "world", "home");
  const w = worldAt(home);
  mkdirSync(join(home, "tmp"), { recursive: true });
  run(process.execPath, [join(EVAL, "make-brain.mjs"), w.root, "--cases", casesFile]);
  const outputHash = treeHash(w.root);
  const differs = skillFiles(join(w.brain, ".agents", "skills")).filter((rel) => !existsSync(join(installed, ".agents", "skills", rel)) || !readFileSync(join(installed, ".agents", "skills", rel)).equals(readFileSync(join(w.brain, ".agents", "skills", rel))));
  if (differs.length) throw new Error(`the brain's skills (copied from this checkout) differ from the package's (${differs.slice(0, 3).join(", ")}): pack the package from this checkout's head`);
  run("git", ["init", "-q", "-b", "main"], { cwd: w.brain, env: { ...process.env, ...GIT_ID } });
  run("git", ["add", "-A"], { cwd: w.brain, env: { ...process.env, ...GIT_ID } });
  run("git", ["commit", "-q", "-m", "synthetic brain (eval/memory-0.12)"], { cwd: w.brain, env: { ...process.env, ...GIT_ID } });
  const lint = brainCli(runDir, home, ["lint"]);
  if (!lint.json?.ok || lint.json.data.errors !== 0) throw new Error(`the synthetic brain does not lint clean: ${lint.stdout.slice(0, 300)}`);
  const linked = [];
  for (const name of readdirSync(w.repos).sort()) {
    const dir = join(w.repos, name);
    if (!existsSync(join(dir, ".brain"))) continue;
    const agents = existsSync(join(dir, "AGENTS.md")) ? readFileSync(join(dir, "AGENTS.md"), "utf8") : "";
    if (agents.includes(START)) continue;
    const r = brainCli(runDir, home, ["link", dir]);
    if (!r.json?.ok) throw new Error(`brain link ${name} failed: ${r.json?.error?.code ?? r.stderr.slice(0, 200)}`);
    linked.push(name);
  }
  return { home, outputHash, linked, lintWarnings: lint.json.data.warnings };
}

function skillFiles(dir) {
  return readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? skillFiles(join(dir, name)).map((p) => join(name, p)) : [name]));
}

export function copyWorld(runDir, sessionDir, { keychain = false } = {}) {
  const home = join(sessionDir, "home");
  rmSync(home, { recursive: true, force: true });
  cpSync(join(runDir, "world", "home"), home, { recursive: true, verbatimSymlinks: true });
  mkdirSync(join(home, "tmp"), { recursive: true });
  if (keychain) linkKeychain(home);
  return worldAt(home);
}

export function linkKeychain(home) {
  if (process.platform !== "darwin") return;
  mkdirSync(join(home, "Library"), { recursive: true });
  symlinkSync(join(homedir(), "Library", "Keychains"), join(home, "Library", "Keychains"));
}

export function indexBrain(brain) {
  const ids = new Set();
  const pathToId = new Map();
  const idToPath = new Map();
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === ".git" || name === ".agents" || name === ".claude") continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith(".md")) {
        const m = /^---\n[\s\S]*?^id: ([a-z]+-[0-9a-z]{8})$/m.exec(readFileSync(p, "utf8"));
        if (m) { const rel = relative(brain, p); ids.add(m[1]); pathToId.set(rel, m[1]); idToPath.set(m[1], rel); }
      }
    }
  };
  walk(brain);
  return { ids, pathToId, idToPath };
}

export function tasksOf(repos) {
  const out = {};
  for (const name of readdirSync(repos)) {
    const file = join(repos, name, "build", "TASKS.md");
    if (existsSync(file)) out[name] = [...readFileSync(file, "utf8").matchAll(/^### ([A-Z]+-\d+) · /gm)].map((m) => m[1]);
  }
  return out;
}

const frontmatter = (text) => /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
const field = (fm, key) => new RegExp(`^${key}: (.+)$`, "m").exec(fm)?.[1]?.trim().replace(/^["']|["']$/g, "") ?? null;

export function proposalsOf(brain) {
  const dir = join(brain, "_proposals");
  const out = {};
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".md"))) {
    const text = readFileSync(join(dir, name), "utf8");
    const fm = frontmatter(text);
    const id = field(fm, "id");
    if (id) out[id] = { path: `_proposals/${name}`, text, status: field(fm, "status"), closed_reason: field(fm, "closed_reason") };
  }
  return out;
}

export function splitManaged(text) {
  const start = text.indexOf(START);
  const end = text.indexOf(END);
  if (start < 0 || end < 0 || end < start || text.indexOf(START, start + 1) >= 0 || text.indexOf(END, end + 1) >= 0) return { block: null, owned: text };
  return { block: text.slice(start, end + END.length), owned: text.slice(0, start) + text.slice(end + END.length) };
}

export function managedBlockState(runDir, home, repoDir) {
  const file = join(repoDir, "AGENTS.md");
  if (!existsSync(file)) return { managed_block: "missing", project_text_sha256: null };
  const text = readFileSync(file, "utf8");
  const { block, owned } = splitManaged(text);
  const hash = `sha256:${sha256(owned)}`;
  if (!text.includes(START) && !text.includes(END)) return { managed_block: "missing", project_text_sha256: hash };
  if (block === null) return { managed_block: "damaged", project_text_sha256: hash };
  const probe = join(home, "tmp", `link-probe-${basename(repoDir)}`);
  rmSync(probe, { recursive: true, force: true });
  cpSync(repoDir, probe, { recursive: true });
  const r = brainCli(runDir, home, ["link", probe]);
  const fresh = r.json?.ok ? splitManaged(readFileSync(join(probe, "AGENTS.md"), "utf8")).block : null;
  rmSync(probe, { recursive: true, force: true });
  return { managed_block: fresh === null ? "unknown" : fresh === block ? "current" : "stale", project_text_sha256: hash };
}

export function collectOutcome(runDir, w, testCase, { before, applyReports }) {
  if (!testCase.outcomes && !testCase.created_forbidden && !testCase.upgrade) return null;
  const now = proposalsOf(w.brain);
  const outcome = { proposals: {}, notes: {}, created: [], repos: {} };
  for (const o of testCase.outcomes ?? []) {
    const p = now[o.proposal];
    if (p) outcome.proposals[o.proposal] = { status: p.status, ...((applyReports[o.proposal]?.reason ?? p.closed_reason) ? { reason: applyReports[o.proposal]?.reason ?? p.closed_reason } : {}) };
    const target = join(w.brain, o.target_path);
    if (existsSync(target)) outcome.notes[o.target] = readFileSync(target, "utf8");
  }
  for (const [id, p] of Object.entries(now)) if (!before.has(id)) outcome.created.push({ id, text: p.text });
  if (testCase.upgrade) outcome.repos[testCase.upgrade.repo] = managedBlockState(runDir, w.home, join(w.repos, testCase.upgrade.repo));
  return outcome;
}

export function checkoutIdentity() {
  const head = run("git", ["rev-parse", "HEAD"], { cwd: PRODUCT }).trim();
  const dirty = run("git", ["status", "--porcelain", "--", "eval/memory-0.12"], { cwd: PRODUCT }).trim() !== "";
  return { commit: head, dirty };
}

export function scrub(text, { runDir, extra = [] }) {
  let out = text;
  const roots = [...new Set([runDir, safeReal(runDir), ...extra.flatMap((p) => [p, safeReal(p)])].filter(Boolean))].sort((a, b) => b.length - a.length);
  for (const r of roots) out = out.split(r).join(r === runDir || r === safeReal(runDir) ? "<run>" : "<agent-home>");
  out = out.split(homedir()).join("<home>");
  for (const [value, mark] of [[userInfo().username, "<user>"], [hostname(), "<host>"]]) if (value && value.length > 2) out = out.replace(new RegExp(`\\b${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"), mark);
  out = out.replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, "<uuid>").replace(/\b[0-9a-f]{32}\b/gi, "<hex32>");
  out = out.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}\b/gi, (m) => (/@([a-z0-9-]+\.)*example(\.(invalid|com|org|test))?$/i.test(m) ? m : "<email>"));
  return out;
}

function safeReal(p) {
  try { return realpathSync(p); } catch { return null; }
}
