import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const check = (name, ok, read) => ({ name, ok: Boolean(ok), read });
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const GIT_ID = { GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@delivery.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@delivery.example", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };

function files(folder, relative = "") {
  const out = new Map();
  for (const entry of readdirSync(join(folder, relative), { withFileTypes: true })) {
    const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
    if (entry.isDirectory()) for (const [inner, bytes] of files(folder, path)) out.set(inner, bytes);
    else out.set(path, readFileSync(join(folder, path)));
  }
  return out;
}

function owner(installed) {
  const field = JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).repository;
  return /github\.com[/:]([^/\s]+)\//.exec(typeof field === "string" ? field : field?.url ?? "")?.[1];
}

async function publicRelease(repo, tag) {
  const response = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, { headers: { accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${repo} ${tag}: HTTP ${response.status}`);
  return response.json();
}

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

export async function assetChecks({ installed, dir }) {
  const shipped = join(installed, ".agents", "skills");
  const manifest = JSON.parse(readFileSync(join(shipped, "snapshot.json"), "utf8"));
  const tag = `brain-v${manifest.version}`;
  const repo = `${owner(installed)}/ultimate-brain-skills`;
  const release = await publicRelease(repo, tag);
  const line = (key) => new RegExp(`^${key}: (.+)$`, "m").exec((release.body ?? "").replace(/\r\n?/g, "\n"))?.[1];
  const name = `ultimate-brain-skills-${manifest.version}.tar.gz`;
  const asset = (release.assets ?? []).find((entry) => entry.name === name);
  const checks = [
    check("the package ships a released skills version, not a development copy", manifest.name === "ultimate-brain-skills" && manifest.version !== "0.0.0-local", `${manifest.name} ${manifest.version}`),
    check(`the public release ${tag} names the package's integrity and range`, line("Integrity") === manifest.integrity && line("CLI") === manifest.cli, `Integrity ${line("Integrity")}, CLI ${line("CLI")}`),
    check(`${tag} is a prerelease exactly when its version is`, Boolean(release.prerelease) === manifest.version.includes("-"), `prerelease ${release.prerelease}`),
  ];
  if (asset === undefined) return [...checks, check(`${tag} has the asset ${name}`, false, (release.assets ?? []).map((entry) => entry.name).join(", ") || "no assets")];
  const bytes = await download(asset.browser_download_url);
  checks.push(check("the asset's SHA-256 is its Tarball-SHA256 line", sha256(bytes) === line("Tarball-SHA256"), sha256(bytes)));
  const unpacked = join(dir, "public-asset");
  mkdirSync(unpacked, { recursive: true });
  writeFileSync(join(dir, name), bytes);
  execFileSync("tar", ["-xzf", join(dir, name), "-C", unpacked]);
  const [want, got] = [files(shipped), files(unpacked)];
  const differ = [...new Set([...want.keys(), ...got.keys()])].filter((path) => !want.get(path)?.equals(got.get(path) ?? Buffer.alloc(0)) || !got.has(path)).sort();
  checks.push(check("the public asset holds the installed package's snapshot, byte for byte", differ.length === 0, differ.length === 0 ? `${want.size} files` : differ.slice(0, 5).join(", ")));
  return checks;
}

export function upgradeChecks({ installed, dir }) {
  const home = join(dir, "home");
  const previous = join(dir, "previous");
  mkdirSync(join(home, "tmp"), { recursive: true });
  mkdirSync(previous, { recursive: true });
  const env = { ...process.env, ...GIT_ID, HOME: home, USERPROFILE: home, TMPDIR: join(home, "tmp"), npm_config_update_notifier: "false" };
  const latest = execFileSync("npm", ["view", "ultimate-brain", "dist-tags.latest"], { encoding: "utf8", env }).trim();
  writeFileSync(join(previous, "package.json"), '{ "name": "previous-cli", "private": true }\n');
  execFileSync("npm", ["install", "--no-audit", "--no-fund", "--silent", `ultimate-brain@${latest}`], { cwd: previous, env });
  const brain = join(home, "brain");
  const older = (args) => spawnSync(process.execPath, [join(previous, "node_modules", "ultimate-brain", "bin", "brain.js"), ...args, "--json"], { cwd: home, encoding: "utf8", env });
  const newer = (args) => spawnSync(process.execPath, [join(installed, "bin", "brain.js"), ...args, "--json"], { cwd: home, encoding: "utf8", env });
  const json = (result) => { try { return JSON.parse(result.stdout); } catch { return null; } };
  const lock = () => { try { return JSON.parse(readFileSync(join(brain, "skills.lock.json"), "utf8")); } catch { return null; } };
  const made = json(older(["init", brain]));
  const before = lock();
  const shipped = JSON.parse(readFileSync(join(installed, ".agents", "skills", "snapshot.json"), "utf8"));
  const upgraded = json(newer(["upgrade", "--brain", brain]));
  const after = lock();
  const upgrade = execFileSync("git", ["-C", brain, "log", "-1", "--format=%H"], { encoding: "utf8", env }).trim();
  const reverted = spawnSync("git", ["-C", brain, "revert", "--no-edit", upgrade], { encoding: "utf8", env });
  const restored = lock();
  const lint = json(older(["lint", "--brain", brain]));
  return [
    check(`a brain made by ultimate-brain ${latest} is pinned to its snapshot`, made?.ok && before?.snapshot?.name === "ultimate-brain-skills", `${before?.snapshot?.name} ${before?.snapshot?.version}`),
    check("brain upgrade with the candidate pins the package's snapshot by the same name, with its integrity", upgraded?.ok && after?.snapshot?.name === "ultimate-brain-skills" && after.snapshot.version === shipped.version && after.snapshot.integrity === shipped.integrity, `${after?.snapshot?.name} ${after?.snapshot?.version} ${after?.snapshot?.integrity}`),
    check("the upgrade names the previous pin and the previous CLI", upgraded?.data?.skills?.from?.version === before?.snapshot?.version && upgraded?.data?.skills?.previous_cli === latest, JSON.stringify(upgraded?.data?.skills ?? upgraded?.error ?? null)),
    check("reverting the upgrade restores the previous lock exactly", reverted.status === 0 && JSON.stringify(restored) === JSON.stringify(before), reverted.status === 0 ? `${restored?.snapshot?.version}` : reverted.stderr.trim().slice(0, 200)),
    check(`brain lint with ultimate-brain ${latest} passes after the rollback`, lint?.ok === true, JSON.stringify(lint?.data?.issues?.filter?.((issue) => issue.severity === "error")?.slice(0, 3) ?? lint?.error ?? null)),
  ];
}

export async function deliveryChecks({ server, dir }) {
  const installed = resolve(server, "..", "..", "..");
  return [...await assetChecks({ installed, dir }), ...upgradeChecks({ installed, dir })];
}
