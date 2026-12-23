import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

export const SETUP_STEPS = ["install", "configure", "connect", "capture", "answer", "schedule", "report"];
export const NEEDS_NOTION = new Set(["connect"]);
export const NOT_IN_CI = "not run: it needs Notion, so only the end-to-end run proves it, against the kept test space";

export const IDENTITY = { name: "Setup Tester", email: "setup-tester@setup.example" };
export const LANGUAGE = "English";
export const CAPTURE_DATE = "2026-12-20";
export const CAPTURE = {
  source: "src-k7n5pen8", note: "dec-k7n5pen8", key: "agent:claude-code/e2e-setup-first-capture",
  fact: "The kiln room opens at 07:15 on Saturdays, from January.",
  question: "When does the kiln room open on Saturdays?",
};
export const NEXT_AFTER = { configure: "notion-mcp", connect: "owner_person" };

const check = (name, ok, read) => ({ name, ok: Boolean(ok), read });
const same = (a, b) => String(a ?? "").replace(/-/g, "") === String(b ?? "").replace(/-/g, "");
const real = (path) => { try { return realpathSync(path); } catch { return path; } };
const fileText = (path) => { try { return readFileSync(path, "utf8"); } catch { return null; } };

export function setupFolders(root) {
  const home = join(root, "home");
  return { root, home, brain: join(root, "brain"), drop: join(root, "drop"), origin: join(root, "origin.git"), launchAgents: join(home, "launch-agents"), windowsTasks: join(home, "windows-tasks"), gitconfig: join(home, ".gitconfig") };
}

export function identityEnv(folders) {
  return { GIT_CONFIG_GLOBAL: folders.gitconfig, GIT_CONFIG_NOSYSTEM: "1" };
}

export function captureInput() {
  const { source, note, key, fact } = CAPTURE;
  return {
    notes: [
      { type: "source", id: source, title: "Kiln room hours", file_date: CAPTURE_DATE, frontmatter: { source_key: key, kind: "chat", summary: fact }, body: `${fact}\n` },
      { type: "decision", id: note, title: "Open the kiln room at 07:15 on Saturdays", file_date: CAPTURE_DATE, frontmatter: { summary: fact, date: CAPTURE_DATE, assessment: "provisional", sources: [key] }, body: `## Decision\n${fact}\n` },
    ],
  };
}

export function brainRunner({ bin, folders, env = {} }) {
  const base = { ...process.env, HOME: folders.home, USERPROFILE: folders.home, UB_LAUNCH_AGENTS_DIR: folders.launchAgents, UB_WINDOWS_TASKS_DIR: folders.windowsTasks, NO_COLOR: "1", ...identityEnv(folders), ...env };
  for (const key of ["BRAIN_DIR", "NOTION_TOKEN", "UB_TEST_NOTION_API"]) delete base[key];
  return (args, { input } = {}) => {
    const r = spawnSync(process.execPath, [bin, ...args, "--brain", folders.brain, "--json"], { encoding: "utf8", env: base, input: input ?? "", maxBuffer: 1 << 26 });
    let json = null;
    try { json = JSON.parse(r.stdout); } catch {}
    return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
  };
}

export function gitIn(folder, args, env = {}) {
  return execFileSync("git", args, { cwd: folder, encoding: "utf8", env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", ...env } }).trim();
}

export function brainOnPathFor(folders, command) {
  const bin = join(folders.root, "bin");
  mkdirSync(bin, { recursive: true });
  const words = command.map((word) => `"${word.replaceAll("\\", "/")}"`).join(" ");
  writeFileSync(join(bin, "brain"), `#!/bin/sh\nexec ${words} "$@"\n`, { mode: 0o755 });
  return { PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` };
}

const must = async (call, what) => {
  const r = await call;
  if (!r.json?.ok) throw new Error(`${what}: ${r.json?.error?.code ?? `exit ${r.status}`} ${r.json?.error?.message ?? r.stderr.slice(-300)}`);
  return r.json.data;
};
const commit = (folders, message, brainCommand) => {
  gitIn(folders.brain, ["add", "-A"]);
  if (gitIn(folders.brain, ["status", "--porcelain"]) !== "") gitIn(folders.brain, ["commit", "-q", "-m", message], brainOnPathFor(folders, brainCommand));
};
const setupLines = (brain) => {
  const dir = join(brain, "log");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.md$/.test(f)).sort().flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n")).filter((l) => / setup - "" step=/.test(l));
};
const linesOf = (brain, step) => setupLines(brain).filter((l) => l.includes(` step=${step} `) || l.endsWith(` step=${step}`));
const notesWithId = (brain, id) => {
  const found = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if ([".git", ".agents", ".claude", "node_modules"].includes(e.name)) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".md") && new RegExp(`^id: ${id}$`, "m").test(readFileSync(p, "utf8"))) found.push(p);
    }
  };
  if (existsSync(brain)) walk(brain);
  return found;
};
const entriesIn = (folder) => (existsSync(folder) ? readdirSync(folder) : []);

export function setupPath({ folders, run, installed, version, space = null, brainCommand }) {
  const status = async () => (await run(["status"])).json?.data ?? null;
  const acts = {
    install() {},
    async configure() {
      mkdirSync(folders.home, { recursive: true });
      writeFileSync(folders.gitconfig, `[user]\n\tname = ${IDENTITY.name}\n\temail = ${IDENTITY.email}\n[commit]\n\tgpgsign = false\n`);
      await must(run(["init", folders.brain]), "brain init");
      gitIn(folders.brain, ["config", "user.name", IDENTITY.name]);
      gitIn(folders.brain, ["config", "user.email", IDENTITY.email]);
      gitIn(folders.brain, ["config", "commit.gpgsign", "false"]);
      if (!existsSync(folders.origin)) execFileSync("git", ["init", "-q", "--bare", folders.origin]);
      if (!gitIn(folders.brain, ["remote"]).split("\n").includes("origin")) gitIn(folders.brain, ["remote", "add", "origin", folders.origin]);
      mkdirSync(folders.drop, { recursive: true });
      appendFileSync(join(folders.brain, "AGENTS.md"), `\nDrop folder: ${folders.drop}\nLanguage: ${LANGUAGE}\n`);
      commit(folders, "rules: drop folder and language", brainCommand);
      for (const [path, value] of [["settings.markitdown", "on"], ["settings.gh", "on"], ["settings.publish", "ask"], ["settings.push", "auto"]]) await must(run(["config", "set", path, JSON.stringify(value)]), `brain config set ${path}`);
      if (!setupLines(folders.brain).length) await must(run(["log", "setup", "-", "step=started", "result=done"]), "brain log setup started");
      await must(run(["log", "setup", "-", "step=prerequisites", "result=done", "credits=no", "meetings=files"]), "brain log setup prerequisites");
      await must(run(["log", "setup", "-", "step=settings", "result=done"]), "brain log setup settings");
      commit(folders, "setup: settings", brainCommand);
    },
    async connect() {
      if (!space) throw new Error(NOT_IN_CI);
      for (const [key, id] of Object.entries(space.databases)) await must(run(["config", "set", key === "tasks" ? "notion.tasks.database" : `notion.databases.${key}`, JSON.stringify(id)]), `brain config set ${key}`);
      if (space.templateVersion) await must(run(["config", "set", "notion.template_version", JSON.stringify(space.templateVersion)]), "brain config set notion.template_version");
      await must(run(["log", "setup", "-", "step=notion-mcp", "result=done"]), "brain log setup notion-mcp");
      await must(run(["log", "setup", "-", "step=connect", "result=done", "examples=0"]), "brain log setup connect");
      commit(folders, "setup: connect the brain to Notion", brainCommand);
    },
    async capture() {
      const input = join(folders.root, "capture.json");
      mkdirSync(folders.root, { recursive: true });
      writeFileSync(input, JSON.stringify(captureInput()));
      const r = await run(["note", "new", "--input", input]);
      if (r.json?.error?.code !== "ID_IN_USE") await must(r, "brain note new");
      commit(folders, "capture: the first note", brainCommand);
    },
    async answer() {
      return await must(run(["query", "--candidates", CAPTURE.question]), "brain query --candidates");
    },
    async schedule() {
      await must(run(["config", "set", "settings.schedule", JSON.stringify("off")]), "brain config set settings.schedule");
      await must(run(["log", "setup", "-", "step=schedule", "result=declined"]), "brain log setup schedule");
      commit(folders, "setup: no schedule", brainCommand);
    },
    async report() {
      await must(run(["log", "setup", "-", "step=finished", "result=done", "report=declined"]), "brain log setup finished");
      commit(folders, "setup: finished, the report not sent", brainCommand);
    },
  };

  const checks = {
    async install() {
      const said = await run(["--version"]);
      const printed = said.json?.data?.version ?? null;
      const s = existsSync(folders.brain) ? await status() : null;
      const out = [
        check("the installed program answers with the package's version", printed === version, printed ?? `exit ${said.status}`),
        check("its files are the installed package's", existsSync(join(installed, "package.json")) && JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).version === version, existsSync(installed) ? "installed" : "not installed"),
      ];
      if (s) out.push(check("the brain runs on the installed package, not a source checkout", same(real(s.product?.path), real(installed)) && s.version_check?.running === version, s.version_check?.running ?? "unknown"));
      return out;
    },
    async configure() {
      const s = await status();
      const c = s?.setup?.checks ?? {};
      const json = JSON.parse(fileText(join(folders.brain, "brain.json")) ?? "{}");
      const settings = linesOf(folders.brain, "settings").at(-1) ?? "";
      return [
        check("brain init made a brain", Boolean(s), s ? "a brain" : "no brain"),
        check("the Git identity, the backup, the drop folder and the language pass", c.git_identity && c.remote && c.drop_folder && c.language, ["git_identity", "remote", "drop_folder", "language"].map((k) => `${k} ${c[k] ?? "?"}`).join(", ")),
        check("MarkItDown and gh are recorded on", json.settings?.markitdown === "on" && json.settings?.gh === "on", `markitdown ${json.settings?.markitdown ?? "absent"}, gh ${json.settings?.gh ?? "absent"}`),
        check("the settings step is recorded done", / result=done/.test(settings), settings ? settings.replace(/^- \S+ /, "") : "no settings line"),
        check("everything setup wrote is committed", s && gitIn(folders.brain, ["status", "--porcelain"]) === "", s ? "clean" : "no brain"),
      ];
    },
    async connect() {
      const s = await status();
      const json = JSON.parse(fileText(join(folders.brain, "brain.json")) ?? "{}");
      const n = json.notion ?? {};
      const stored = (key) => (key === "tasks" ? n.tasks?.database : n.databases?.[key]);
      const keys = Object.keys(space?.databases ?? {});
      const wrong = keys.filter((k) => !same(stored(k), space.databases[k]));
      const out = [
        check("every database of Core and of the modules on is stored", s?.setup?.checks?.databases === true, `databases ${s?.setup?.checks?.databases ?? "?"}`),
        check("each stored database is the space's own", keys.length > 0 && wrong.length === 0, keys.length ? (wrong.length ? `another id for ${wrong.join(", ")}` : `${keys.length} databases`) : "no space"),
        check("the Notion connection is recorded done", Boolean(s?.setup?.recorded?.["notion-mcp"]), s?.setup?.recorded?.["notion-mcp"] ? "recorded" : "not recorded"),
      ];
      if (space?.templateVersion) out.push(check("the template version is stored", n.template_version === space.templateVersion, `${n.template_version ?? "absent"}, the space shows ${space.templateVersion}`));
      if (space?.reach) {
        const reached = [];
        for (const k of keys) if (stored(k) && (await space.reach(stored(k)))) reached.push(k);
        out.push(check("the existing connection reaches each stored database", keys.length > 0 && reached.length === keys.length, `${reached.length} of ${keys.length}`));
      }
      return out;
    },
    async capture() {
      const note = notesWithId(folders.brain, CAPTURE.note);
      const source = notesWithId(folders.brain, CAPTURE.source);
      const committed = existsSync(folders.brain) && gitIn(folders.brain, ["status", "--porcelain"]) === "";
      return [
        check("the capture is one note and one source", note.length === 1 && source.length === 1, `${note.length} notes, ${source.length} sources`),
        check("the note holds what was said", note.length === 1 && readFileSync(note[0], "utf8").includes(CAPTURE.fact), note.length ? "held" : "no note"),
        check("the capture is committed", note.length === 1 && committed, committed ? "committed" : "uncommitted"),
      ];
    },
    async answer(found) {
      const top = found?.candidates?.[0];
      return [
        check("the first answer finds the capture first", top?.id === CAPTURE.note, top?.id ?? (found ? "nothing found" : "not asked")),
        check("it quotes the captured fact", (top?.snippets ?? []).some((x) => x.text.includes(CAPTURE.fact)), top ? `${top.snippets?.length ?? 0} snippets` : "nothing found"),
      ];
    },
    async schedule() {
      const s = existsSync(folders.brain) ? await status() : null;
      const json = JSON.parse(fileText(join(folders.brain, "brain.json")) ?? "{}");
      const lines = linesOf(folders.brain, "schedule");
      const entries = [...entriesIn(folders.launchAgents), ...entriesIn(folders.windowsTasks)];
      return [
        check("the declined schedule is recorded once", lines.length === 1 && / result=declined/.test(lines[0]) && Boolean(s?.setup?.recorded?.schedule), `${lines.length} schedule lines`),
        check("the schedule is off and nothing is scheduled", json.settings?.schedule === "off" && entries.length === 0, `settings.schedule ${JSON.stringify(json.settings?.schedule ?? null)}, ${entries.length} entries`),
        check("a resumed setup doesn't offer the schedule again", s?.setup?.next !== "schedule", `next ${s?.setup?.next ?? "?"}`),
      ];
    },
  };

  checks.report = async () => {
    const s = existsSync(folders.brain) ? await status() : null;
    const lines = linesOf(folders.brain, "finished");
    return [
      check("the declined setup report is recorded once, on the finished line", lines.length === 1 && / report=declined/.test(lines[0]), `${lines.length} finished lines`),
      check("a resumed setup doesn't offer the setup report again", s?.setup?.report === "declined" && s?.setup?.finished === true, `report ${s?.setup?.report ?? "?"}, finished ${s?.setup?.finished ?? "?"}`),
    ];
  };
  const passes = async (step, given) => (await checks[step](given)).every((c) => c.ok);
  return { acts, checks, passes, status };
}

export async function walkSetup({ path, steps = SETUP_STEPS, skip = new Set() }) {
  const results = [];
  for (const step of steps) {
    if (skip.has(step)) { results.push({ step, ran: false, why: NOT_IN_CI, help: null, checks: [] }); continue; }
    const given = await path.acts[step]();
    results.push({ step, ran: true, help: null, checks: await path.checks[step](given) });
  }
  return results;
}

export async function stopAndResume({ make, stopAfter, steps = SETUP_STEPS, skip = new Set() }) {
  const { path, folders, run } = make();
  const done = steps.slice(0, steps.indexOf(stopAfter) + 1).filter((s) => !skip.has(s));
  const given = {};
  for (const step of done) given[step] = await path.acts[step]();
  const stopped = existsSync(folders.brain) ? (await path.status())?.setup?.next ?? null : null;
  const again = existsSync(folders.brain) ? await run(["init", folders.brain]) : null;
  if (done.includes("capture")) await path.acts.capture();
  for (const step of steps) if (!skip.has(step) && !(await path.passes(step, given[step]))) given[step] = await path.acts[step]();
  const out = [];
  const expected = NEXT_AFTER[[...done].reverse().find((s) => NEXT_AFTER[s])];
  if (expected) out.push(check(`stopped after ${stopAfter}, setup resumes at the step after the last one done`, stopped === expected, `next ${stopped ?? "?"}`));
  if (again) out.push(check(`stopped after ${stopAfter}, a second brain init leaves the brain as it is`, again.json?.ok === false, again.json?.error?.code ?? "made again"));
  for (const step of steps.filter((s) => !skip.has(s))) for (const c of await path.checks[step](given[step])) out.push({ ...c, name: `stopped after ${stopAfter}, then resumed: ${c.name}` });
  return out;
}

export function removeSetupFolders(folders) {
  rmSync(folders.root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
}

export function writeSetupRecord(file, results) {
  writeFileSync(file, `${JSON.stringify(results.map(({ step, ran, why, help, checks }) => ({ step, ran, ...(why ? { why } : {}), help, passed: checks.filter((c) => c.ok).length, of: checks.length })), null, 2)}\n`);
}

export function installedOf(server) {
  return resolve(server, "..", "..", "..");
}

export async function endToEndSetup({ installed, dir, space }) {
  const version = JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).version;
  const bin = join(installed, "bin", "brain.js");
  const make = (name) => () => {
    const folders = setupFolders(join(dir, name));
    removeSetupFolders(folders);
    const run = brainRunner({ bin, folders });
    return { folders, run, path: setupPath({ folders, run, installed, version, space, brainCommand: [process.execPath, bin] }) };
  };
  const whole = make("setup")();
  const results = await walkSetup({ path: whole.path });
  const out = results.flatMap(({ step, checks }) => checks.map((c) => ({ ...c, name: `${step}: ${c.name}` })));
  removeSetupFolders(whole.folders);
  for (const stopAfter of SETUP_STEPS) {
    const make1 = make(`stop-${stopAfter}`);
    let made;
    out.push(...(await stopAndResume({ make: () => (made = make1()), stopAfter })));
    removeSetupFolders(made.folders);
  }
  return out;
}
