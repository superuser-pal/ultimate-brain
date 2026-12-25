import assert from "node:assert/strict";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { chmod, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { applyLinkedRepo } from "../src/lib/managed-block.ts";
import { gitContext, indexEntries, restoreIndex, stageOnly } from "../src/lib/upgrade-git.ts";
import { faults, refusingCommits, stuckAfter } from "./faults.ts";
import { git, initBrain, productRoot, run, SNAPSHOTS, temp, type Run } from "./skills-fixtures.ts";

const NOW = "2026-12-16T09:00:00Z";
const LOG = "log/2026-12.md";
const IGNORE = ".gitignore";
const LOCK = "skills.lock.json";
const QUERY = "brain-query/SKILL.md";
const CLAUDE_QUERY = `.claude/skills/${QUERY}`;
const CLAUDE_APPLY = ".claude/skills/brain-apply/SKILL.md";
const CAUSE = { code: "INTERNAL", message: "no more room" };
const POSIX_ONLY = { skip: process.platform === "win32" ? "the hook changes a folder's mode or signals Git, which Windows doesn't do" : false };

interface World { brain: string; repo: string; cli(...args: string[]): Promise<Run>; link(...args: string[]): Promise<Run>; files(root: string): Promise<Record<string, string>> }

async function filesOf(root: string, folder = ""): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const entry of await readdir(join(root, folder), { withFileTypes: true })) {
    const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
    if (path === ".git") continue;
    if (entry.isDirectory()) Object.assign(out, { [`${path}/`]: "folder" }, await filesOf(root, path));
    else out[path] = (await readFile(join(root, path))).toString("base64");
  }
  return out;
}

async function world(context: TestContext, inGit = true): Promise<World> {
  const home = await temp(context);
  const brain = await initBrain(context, await productRoot(context, join(SNAPSHOTS, "a"), "0.9.0"), home);
  const product = await productRoot(context, join(SNAPSHOTS, "b"), "0.9.1");
  const repo = await temp(context, "failed-link-");
  await writeFile(join(brain, IGNORE), "mine.txt\n");
  if (inGit) await git(brain, ["commit", "-qam", "my own .gitignore"]);
  else await rm(join(brain, ".git"), { recursive: true });
  const cli = (...args: string[]) => run([...args, "--now", NOW, "--json"], { product, home });
  return { brain, repo, files: filesOf, cli: (...args) => cli(...args, "--brain", brain), link: (...args) => cli("link", repo, "--brain", brain, ...args) };
}

const read = (root: string, path: string) => readFile(join(root, path), "utf8");
const journals = (root: string): string[] => existsSync(join(root, "_journal")) ? readdirSync(join(root, "_journal")).filter((name) => name.endsWith(".json")) : [];

test("an upgrade whose write fails is put back, and says so after the first error", async (context) => {
  for (const inGit of [true, false]) {
    const w = await world(context, inGit);
    const before = await w.files(w.brain);
    for (const first of [CLAUDE_APPLY, LOG]) {
      const fault = stuckAfter(context, first);
      const failed = await w.cli("upgrade");
      fault.stop();
      assert.equal(failed.code, 10, failed.stdout);
      assert.equal(failed.json.error.message, "The upgrade failed and was rolled back: no more room");
      assert.deepEqual(failed.json.error.details, { outcome: "restored", cause: CAUSE });
      assert.deepEqual(await w.files(w.brain), before, `${first}, in Git: ${inGit}`);
    }
    assert.equal((await w.cli("upgrade")).code, 0);
  }
});

test("an upgrade whose month's log can't be read is put back too, and keeps INTERNAL", async (context) => {
  const w = await world(context, false);
  await rm(join(w.brain, LOG), { force: true });
  await mkdir(join(w.brain, LOG), { recursive: true });
  const before = await w.files(w.brain);
  const failed = await w.cli("upgrade");
  assert.deepEqual([failed.code, failed.json.error.code, failed.json.error.details.outcome], [10, "INTERNAL", "restored"], failed.stdout);
  assert.deepEqual(await w.files(w.brain), before);
});

test("an upgrade that can't be put back names the file, holds the next command, recovers text nobody committed, and then finishes", async (context) => {
  const w = await world(context, false);
  const before = await w.files(w.brain);
  const fault = stuckAfter(context, LOCK, [`brain/${IGNORE}`]);
  const { error } = (await w.cli("upgrade")).json;
  fault.stop();
  assert.equal(error.code, "RECOVERY_NEEDED");
  assert.equal(error.message, `The upgrade failed: no more room. Not every file is back as it was. ${IGNORE}: could not be put back. Every other command waits until \`brain recover\` has put them back`);
  assert.deepEqual(error.details, { op: error.details.op, outcome: "not-restored", paths: [{ path: IGNORE, reason: "not-undone" }], cause: CAUSE });
  const left = await w.files(w.brain);
  assert.deepEqual(Object.keys(left).filter((path) => left[path] !== before[path] && !path.startsWith("_journal/")), [IGNORE], "the report matches the files");
  assert.deepEqual(journals(w.brain), [`${error.details.op}.json`]);

  for (const command of ["upgrade", "lint"]) assert.equal((await w.cli(command)).json.error.code, "RECOVERY_NEEDED");
  assert.deepEqual((await w.cli("recover")).json.data.recovered, [{ op: error.details.op, action: "restored" }]);
  assert.deepEqual(await w.files(w.brain), before);
  assert.equal((await w.cli("upgrade")).code, 0);
  assert.match(await read(w.brain, IGNORE), /^mine\.txt\n_weekly/);
});

test("recovery runs with a brain.json that isn't valid JSON, as the upgrade that left the journal did", async (context) => {
  const w = await world(context, false);
  await writeFile(join(w.brain, "brain.json"), "{ broken\n");
  const before = await w.files(w.brain);
  const fault = stuckAfter(context, LOCK, [`brain/${IGNORE}`]);
  assert.equal((await w.cli("upgrade")).json.error.code, "RECOVERY_NEEDED");
  fault.stop();
  const recovered = await w.cli("recover");
  assert.equal(recovered.code, 0, recovered.stdout);
  assert.deepEqual(await w.files(w.brain), before);
});

test("a file edited while an upgrade was failing survives, is named, and recovery asks about it", async (context) => {
  const w = await world(context, false);
  const fault = stuckAfter(context, LOCK, [], () => writeFileSync(join(w.brain, IGNORE), "edited meanwhile\n"));
  const { error } = (await w.cli("upgrade")).json;
  fault.stop();
  assert.equal(error.code, "RECOVERY_NEEDED");
  assert.deepEqual(error.details.paths.filter((entry: { reason: string }) => entry.reason === "changed"), [{ path: IGNORE, reason: "changed" }]);
  assert.equal(await read(w.brain, IGNORE), "edited meanwhile\n");
  assert.deepEqual((await w.cli("recover")).json.error.details.paths, [{ path: IGNORE, reason: "changed" }]);
  assert.equal(await read(w.brain, IGNORE), "edited meanwhile\n");
  await rm(join(w.brain, IGNORE));
  assert.equal((await w.cli("recover")).code, 0);
  assert.equal(await read(w.brain, IGNORE), "mine.txt\n");
  assert.equal((await w.cli("upgrade")).code, 0);
});

test("a file that appeared where the upgrade creates one is never replaced", async (context) => {
  const w = await world(context, false);
  const path = ".agents/skills/brain-new/SKILL.md";
  let done = false;
  const fault = faults(context, (call, target) => {
    if (!done && call === "link" && target.endsWith(`/${path}`)) { done = true; writeFileSync(join(w.brain, path), "mine\n"); }
    return undefined;
  });
  const { error } = (await w.cli("upgrade")).json;
  fault.stop();
  assert.equal(error.code, "WRITE_CONFLICT");
  assert.equal(await read(w.brain, path), "mine\n");
  assert.equal(await read(w.brain, IGNORE), "mine.txt\n");
});

test("a refused commit whose files can't be put back keeps Git's reason, and recovery leaves the brain clean", async (context) => {
  const w = await world(context);
  const allow = await refusingCommits(w.brain);
  let written = 0;
  const fault = faults(context, (_call, path) => path.endsWith(`brain/${IGNORE}`) && (written += 1) > 1 ? new Error("read-only") : undefined);
  const { error } = (await w.cli("upgrade")).json;
  fault.stop();
  await allow();
  assert.equal(error.code, "RECOVERY_NEEDED", error.message);
  assert.match(error.message, /^The upgrade failed: Git didn't commit the upgrade \(no commits today\)\. Not every file is back/);
  assert.deepEqual([error.details.cause.code, error.details.paths], ["UPGRADE_NOT_COMMITTED", [{ path: IGNORE, reason: "not-undone" }]]);
  assert.equal((await git(w.brain, ["status", "--porcelain"])).trimEnd(), ` M ${IGNORE}`);
  assert.equal((await w.cli("recover")).code, 0);
  assert.equal(await git(w.brain, ["status", "--porcelain"]), "");
  assert.equal((await w.cli("upgrade")).code, 0);
});

test("a refused commit whose index can't be set back names what is still staged, and the command it gives clears it", POSIX_ONLY, async (context) => {
  const w = await world(context);
  const before = await w.files(w.brain);
  const hook = join(w.brain, ".git/hooks/pre-commit");
  await mkdir(dirname(hook), { recursive: true });
  await writeFile(hook, "#!/bin/sh\nchmod 555 .git\necho 'no commits today' >&2\nexit 1\n", { mode: 0o755 });
  let failed: Run;
  try { failed = await w.cli("upgrade"); } finally { await chmod(join(w.brain, ".git"), 0o755); }
  await rm(hook);
  await rm(join(w.brain, ".git/index.lock"), { force: true });
  const { error } = failed.json;
  assert.equal(error.code, "UPGRADE_NOT_COMMITTED");
  assert.match(error.message, /^Git didn't commit the upgrade \(no commits today\)\. Every file is back as it was, but what Git has staged isn't\. /);
  assert.deepEqual(await w.files(w.brain), before);
  const staged = (await git(w.brain, ["diff", "--cached", "--name-only", "--no-renames"])).trim().split("\n").sort();
  assert.deepEqual(error.details.paths, staged.map((path) => ({ path, reason: "still-staged" })));
  const command = /`git (restore --staged -- .+?)`/.exec(error.message)![1]!;
  await git(w.brain, command.split(" ").map((part) => part.replaceAll('"', "")));
  assert.equal(await git(w.brain, ["status", "--porcelain"]), "");
  assert.equal((await w.cli("upgrade")).code, 0);
});

test("an index entry somebody else staged since is named and left", async (context) => {
  const w = await world(context);
  const at = (await gitContext(w.brain))!;
  const paths = [IGNORE, "AGENTS.md"];
  const before = await indexEntries(w.brain, at, paths);
  for (const path of paths) await writeFile(join(w.brain, path), "the upgrade's\n");
  const ours = await stageOnly(w.brain, at, paths);
  await writeFile(join(w.brain, IGNORE), "mine, staged\n");
  await git(w.brain, ["add", IGNORE]);
  const mine = await indexEntries(w.brain, at, [IGNORE]);
  assert.deepEqual(await restoreIndex(w.brain, at, paths, before, ours), [{ path: IGNORE, reason: "staged" }]);
  assert.deepEqual(await indexEntries(w.brain, at, [IGNORE]), mine);
  assert.equal((await indexEntries(w.brain, at, paths)).get("AGENTS.md"), before.get("AGENTS.md"));
});

test("an upgrade's commit that was made stands, though Git reported a failure", POSIX_ONLY, async (context) => {
  const w = await world(context);
  const hook = join(w.brain, ".git/hooks/post-commit");
  await mkdir(dirname(hook), { recursive: true });
  await writeFile(hook, "#!/bin/sh\nkill -9 $PPID\n", { mode: 0o755 });
  const done = await w.cli("upgrade");
  assert.equal(done.code, 0, done.stdout);
  assert.equal(done.json.data.commit, (await git(w.brain, ["rev-parse", "--short", "HEAD"])).trim());
  assert.match(await git(w.brain, ["log", "-1", "--format=%s"]), /^upgrade: ultimate brain 0\.9\.1/);
  assert.equal(await git(w.brain, ["status", "--porcelain"]), "");
});

const USERS = "# Mine\n\nA line nobody committed.\n";

async function linked(context: TestContext): Promise<World> {
  const w = await world(context);
  assert.equal((await w.cli("upgrade")).code, 0);
  await writeFile(join(w.repo, "AGENTS.md"), USERS);
  const retired = { name: "ultimate-brain", version: "0.8.9", integrity: `sha256-${"1".repeat(64)}`, names: ["brain-gone", "brain-query"] };
  await writeFile(join(w.repo, ".brain"), `${JSON.stringify({ repo: "renamed", skills: retired })}\n`);
  await mkdir(join(w.repo, ".agents/skills/brain-gone"), { recursive: true });
  await writeFile(join(w.repo, ".agents/skills/brain-gone/SKILL.md"), "retired\n");
  return w;
}

test("a link whose write fails is put back, with no folder or journal left in the repository", async (context) => {
  const w = await linked(context);
  const before = await w.files(w.repo);
  for (const first of [CLAUDE_QUERY, ".brain"]) {
    const fault = stuckAfter(context, first);
    const { error } = (await w.link()).json;
    fault.stop();
    assert.deepEqual([error.code, error.message, error.details], ["INTERNAL", "The link failed and was rolled back: no more room", { outcome: "restored", cause: CAUSE }]);
    assert.deepEqual(await w.files(w.repo), before);
  }
  assert.equal((await w.link()).code, 0);
});

test("a link that can't be put back names the file and the command that finishes it, retired skills included, and the brain goes on", async (context) => {
  const w = await linked(context);
  const before = await w.files(w.repo);
  const fault = stuckAfter(context, CLAUDE_QUERY, ["AGENTS.md"]);
  const { error } = (await w.link("--repo-name", "renamed")).json;
  fault.stop();
  assert.deepEqual([error.code, error.details], ["INTERNAL", { op: null, outcome: "not-restored", paths: [{ path: "AGENTS.md", reason: "not-undone" }], cause: CAUSE }]);
  assert.match(error.message, /^The link failed: no more room\. Not every file is back as it was\. AGENTS\.md: could not be put back\. Nothing is left in this folder to recover from\. .*then run brain link ".+" again with the same options: /);
  assert.doesNotMatch(error.message, /rolled back|brain recover/);
  const left = await w.files(w.repo);
  assert.deepEqual([...new Set([...Object.keys(left), ...Object.keys(before)])].filter((path) => left[path] !== before[path]), ["AGENTS.md"], "the report matches the files, and no journal is left");
  assert.equal((await w.cli("lint")).json.ok, true, "the brain isn't held back");

  assert.equal((await w.link("--repo-name", "renamed")).code, 0);
  assert.ok((await read(w.repo, "AGENTS.md")).startsWith(USERS));
  assert.equal(existsSync(join(w.repo, ".agents/skills/brain-gone")), false);
  assert.deepEqual(JSON.parse(await read(w.repo, ".brain")).skills.names, ["brain-query"]);
});

test("in a Spanish brain, a link that can't be put back says so in Spanish from its first word to its last", async (context) => {
  const w = await linked(context);
  const config = JSON.parse(await read(w.brain, "brain.json"));
  await writeFile(join(w.brain, "brain.json"), `${JSON.stringify({ ...config, settings: { ...config.settings, language: "es" } }, null, 2)}\n`);
  const fault = stuckAfter(context, CLAUDE_QUERY, ["AGENTS.md"]);
  const { error } = (await w.link()).json;
  fault.stop();
  assert.match(error.message, /^El enlace falló: no more room\. .* En esta carpeta no queda nada con lo que recuperar los archivos\. .* ejecuta brain link ".+" otra vez con las mismas opciones: vuelve a escribir sus propios archivos y conserva el resto de AGENTS\.md y CLAUDE\.md$/);
});

test("a file edited while a link was failing survives and is named, and so is one that changed before it was written", async (context) => {
  const w = await linked(context);
  const edited = `${USERS}Edited meanwhile.\n`;
  const fault = stuckAfter(context, CLAUDE_QUERY, [], () => writeFileSync(join(w.repo, "AGENTS.md"), edited));
  const { error } = (await w.link()).json;
  fault.stop();
  assert.ok(error.details.paths.some((entry: { path: string; reason: string }) => entry.path === "AGENTS.md" && entry.reason === "changed"), error.message);
  assert.match(error.message, /copy out what you want to keep from a file named as changed/);
  assert.equal(await read(w.repo, "AGENTS.md"), edited);

  const planned = [{ path: ".brain", before: "", after: "{}\n" }, { path: "AGENTS.md", before: USERS, after: "new\n" }];
  await assert.rejects(applyLinkedRepo(w.repo, planned, [], "brain link"), { code: "WRITE_CONFLICT" });
  assert.equal(await read(w.repo, "AGENTS.md"), edited);
});

test("a linked project inside an upgrade says what became of its files, and the command it names finishes the work", async (context) => {
  const w = await linked(context);
  const config = JSON.parse(await read(w.brain, "brain.json"));
  config.repos = [{ name: "site", path: w.repo }];
  await writeFile(join(w.brain, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  assert.equal((await w.link("--repo-name", "renamed")).code, 0);
  const agents = (await read(w.repo, "AGENTS.md")).replace("Consult it before you:", "Consult it:");
  await writeFile(join(w.repo, "AGENTS.md"), agents);
  await writeFile(join(w.repo, CLAUDE_QUERY), "an older skill\n");
  const before = await w.files(w.repo);
  const project = async (stuck: string[]) => {
    const fault = stuckAfter(context, `${basename(w.repo)}/${CLAUDE_QUERY}`, stuck);
    const upgraded = await w.cli("upgrade");
    fault.stop();
    assert.equal(upgraded.code, 1, upgraded.stdout);
    const report = upgraded.json.data.projects[0];
    assert.deepEqual([report.state, report.reason, report.files], ["unfinished", "write_failed", []]);
    return report.message as string;
  };
  assert.equal(await project([]), "The link failed and was rolled back: no more room");
  assert.deepEqual(await w.files(w.repo), before);
  const message = await project(["AGENTS.md"]);
  assert.match(message, /AGENTS\.md: could not be put back/);
  assert.match(message, /run brain link ".+" --repo-name "renamed": /);
  assert.notEqual(await read(w.repo, "AGENTS.md"), agents);
  assert.equal((await w.link("--repo-name", "renamed")).code, 0);
  assert.equal((await w.cli("upgrade")).json.data.projects[0].state, "unchanged");
});

const YOURS = "---\nname: brain-apply\ndescription: mine\n---\nMy own line.\n";

test("skills own and product whose write fails are put back, or name the file and recover", async (context) => {
  const w = await world(context, true);
  for (const tree of [".agents/skills", ".claude/skills"]) await writeFile(join(w.brain, tree, "brain-apply/SKILL.md"), YOURS);
  const before = await w.files(w.brain);
  const own = async (stuck: string[]) => {
    const fault = stuckAfter(context, "_skills/brain-apply.json", stuck);
    const { error } = (await w.cli("skills", "own", "brain-apply")).json;
    fault.stop();
    return error;
  };
  assert.equal((await own([])).message, "The write failed and was rolled back: no more room");
  assert.deepEqual(await w.files(w.brain), before);
  const stuck = await own([CLAUDE_APPLY]);
  assert.deepEqual([stuck.code, stuck.details.paths], ["RECOVERY_NEEDED", [{ path: CLAUDE_APPLY, reason: "not-undone" }]]);
  assert.equal((await w.cli("recover")).code, 0);
  assert.deepEqual(await w.files(w.brain), before);
  assert.equal((await w.cli("skills", "own", "brain-apply")).code, 0);

  await git(w.brain, ["add", "-A"]);
  await git(w.brain, ["commit", "-qm", "mine"]);
  const owned = await w.files(w.brain);
  const fault = stuckAfter(context, "_skills/brain-apply.json", [CLAUDE_APPLY]);
  const product = (await w.cli("skills", "product", "brain-apply")).json.error;
  fault.stop();
  assert.deepEqual([product.code, product.details.paths], ["RECOVERY_NEEDED", [{ path: CLAUDE_APPLY, reason: "not-undone" }]]);
  assert.equal((await w.cli("recover")).code, 0);
  assert.deepEqual(await w.files(w.brain), owned);
});

async function otherCase(context: TestContext): Promise<World> {
  const w = await world(context, true);
  for (const tree of [".agents/skills", ".claude/skills"]) {
    await mkdir(join(w.brain, tree, "Brain-New"), { recursive: true });
    await writeFile(join(w.brain, tree, "Brain-New/SKILL.md"), "---\nname: Brain-New\ndescription: mine\n---\nMine.\n");
  }
  await git(w.brain, ["add", "-A"]);
  await git(w.brain, ["commit", "-qm", "a skill of mine"]);
  return w;
}

test("own moves the folder back when a write fails, and names it when that fails too", async (context) => {
  const w = await otherCase(context);
  const before = await w.files(w.brain);
  const fails = async (stuck: string[]) => {
    const fault = stuckAfter(context, ".claude/skills/brain-new/SKILL.md", stuck);
    const { error } = (await w.cli("skills", "own", "brain-new")).json;
    fault.stop();
    return error;
  };
  assert.equal((await fails([])).details.outcome, "restored");
  assert.deepEqual(await w.files(w.brain), before);
  const { code, message, details } = await fails([".claude/skills/Brain-New"]);
  assert.deepEqual([code, details.paths], ["INTERNAL", [{ path: ".claude/skills/brain-new", reason: "not-undone" }]]);
  assert.match(message, /run `brain skills own brain-new` again/);
  assert.deepEqual([readdirSync(join(w.brain, ".claude/skills")).includes("brain-new"), readdirSync(join(w.brain, ".agents/skills")).includes("Brain-New")], [true, true]);
  assert.equal((await w.cli("skills", "own", "brain-new")).code, 0);
  assert.match(await read(w.brain, ".claude/skills/brain-new/SKILL.md"), /Mine\./);
});

test("product taking a name in another case keeps your text when its write fails, on every file system", async (context) => {
  for (const stuck of [[], [".agents/skills/Brain-New/SKILL.md"]]) {
    const w = await otherCase(context);
    const mine = (tree: string) => readFile(join(w.brain, tree, readdirSync(join(w.brain, tree)).find((name) => name.toLowerCase() === "brain-new")!, "SKILL.md"), "utf8");
    const texts = await Promise.all([mine(".agents/skills"), mine(".claude/skills")]);
    const fault = stuckAfter(context, ".claude/skills/brain-new/SKILL.md", stuck);
    const { error } = (await w.cli("skills", "product", "brain-new")).json;
    fault.stop();
    assert.equal(error.details.outcome, stuck.length === 0 ? "restored" : "not-restored", error.message);
    if (stuck.length > 0) assert.equal((await w.cli("recover")).code, 0);
    assert.deepEqual(await Promise.all([mine(".agents/skills"), mine(".claude/skills")]), texts);
    assert.equal(await git(w.brain, ["status", "--porcelain"]), "");
  }
});
