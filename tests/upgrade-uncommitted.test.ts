import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { setUpgradeHooksForTests } from "../src/commands/upgrade.ts";
import { PRODUCT_FILES } from "../src/lib/skills.ts";
import { gitContext, headBytes, ignoredPaths } from "../src/lib/upgrade-git.ts";
import { brain, initCopy } from "./helpers.ts";

const NOW = "2026-12-03T10:22:00Z";
const LOG = "log/2026-12.md";
const SKILL = ".agents/skills/brain-query/SKILL.md";
const exec = promisify(execFile);
const AREA = "area-2m7c4h8n";

async function git(cwd: string, args: string[]): Promise<string> {
  return (await exec("git", args, { cwd, maxBuffer: 64 * 1024 * 1024 })).stdout;
}

async function gitBrain(context: TestContext): Promise<{ home: string; target: string; write: (path: string, text: string) => Promise<void> }> {
  const home = await mkdtemp(join(tmpdir(), "brain-uncommitted-"));
  context.after(() => rm(home, { recursive: true, force: true }));
  const target = join(home, "brain");
  const init = await initCopy(target, { now: NOW });
  assert.equal(init.code, 0, init.stderr);
  const write = async (path: string, text: string) => {
    await mkdir(dirname(join(target, path)), { recursive: true });
    await writeFile(join(target, path), text);
  };
  await write("knowledge/references/draft-pricing.md", "---\nid: ref-4h7k2m9q\ntype: reference\ntitle: Pricing\nsummary: Draft.\nlifecycle: draft\n---\nFirst.\n");
  await write("knowledge/references/staged.md", "---\nid: ref-8n3p6r2t\ntype: reference\ntitle: Staged\nsummary: Staged.\nlifecycle: draft\n---\nOne.\n");
  await git(target, ["init", "-q"]);
  await git(target, ["config", "user.name", "Test"]);
  await git(target, ["config", "user.email", "test@example.test"]);
  await git(target, ["add", "."]);
  await git(target, ["commit", "-qm", "init"]);
  await rm(join(target, SKILL));
  await git(target, ["commit", "-qam", "a product file is gone"]);
  return { home, target, write };
}

const run = (home: string, target: string, ...extra: string[]) => brain(["upgrade", "--brain", target, "--now", NOW, "--json", ...extra], home);
const human = (home: string, target: string, ...extra: string[]) => brain(["upgrade", "--brain", target, "--now", NOW, ...extra], home);

async function gitState(target: string): Promise<{ index: string; status: string; head: string }> {
  return {
    index: await git(target, ["ls-files", "-s"]),
    status: await git(target, ["status", "--porcelain=v2", "--untracked-files=all"]),
    head: (await git(target, ["rev-parse", "HEAD"])).trim(),
  };
}

async function bytes(target: string, paths: readonly string[]): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  for (const path of paths) out[path] = existsSync(join(target, path)) ? (await readFile(join(target, path))).toString("base64") : null;
  return out;
}

async function unrelatedWork(target: string, write: (path: string, text: string) => Promise<void>): Promise<string[]> {
  await write("diagrams/launch flow é.excalidraw", "{\"type\":\"excalidraw\"}\n");
  await write("knowledge/references/draft-pricing.md", "---\nid: ref-4h7k2m9q\ntype: reference\ntitle: Pricing\nsummary: Draft.\nlifecycle: draft\n---\nSecond.\n");
  await write("knowledge/references/staged.md", "---\nid: ref-8n3p6r2t\ntype: reference\ntitle: Staged\nsummary: Staged.\nlifecycle: draft\n---\nTwo.\n");
  await git(target, ["add", "knowledge/references/staged.md"]);
  await write("notes.txt", "staged line\n");
  await git(target, ["add", "notes.txt"]);
  await write("notes.txt", "staged line\nunstaged line\n");
  return ["diagrams/launch flow é.excalidraw", "knowledge/references/draft-pricing.md", "knowledge/references/staged.md", "notes.txt"];
}

test("upgrade proceeds around unrelated untracked, modified, staged and partly staged work, and commits only its own files", async (context) => {
  const { home, target, write } = await gitBrain(context);
  const paths = await unrelatedWork(target, write);
  const filesBefore = await bytes(target, paths);
  const stagedBefore = await git(target, ["diff", "--cached", "--binary"]);
  const unstagedBefore = await git(target, ["diff", "--binary"]);
  const indexBefore = await git(target, ["ls-files", "-s", "--", "knowledge/references/staged.md", "notes.txt"]);

  const dry = await run(home, target, "--dry-run");
  assert.equal(dry.code, 0, dry.stdout);
  assert.equal(dry.json.data.would_refuse, null);
  assert.equal(dry.json.data.dirty, true);

  const result = await run(home, target);
  assert.equal(result.code, 0, result.stdout);
  assert.ok(result.json.data.commit);
  assert.deepEqual(result.json.data.uncommitted, { conflicts: [], unrelated: paths });
  assert.deepEqual(dry.json.data.uncommitted, result.json.data.uncommitted, "dry-run reports what the real run does");
  assert.deepEqual(dry.json.data.files, result.json.data.files);
  assert.equal(result.json.data.would_refuse, undefined);
  assert.equal(result.json.data.dirty, undefined);

  assert.deepEqual(await bytes(target, paths), filesBefore);
  assert.equal(await git(target, ["diff", "--cached", "--binary"]), stagedBefore);
  assert.equal(await git(target, ["diff", "--binary"]), unstagedBefore);
  assert.equal(await git(target, ["ls-files", "-s", "--", "knowledge/references/staged.md", "notes.txt"]), indexBefore);
  const committed = (await git(target, ["-c", "core.quotePath=false", "show", "--name-only", "--format=", "HEAD"])).trim().split("\n").sort();
  assert.ok(committed.includes(SKILL) && committed.includes(LOG), committed.join(","));
  for (const path of paths) assert.ok(!committed.includes(path), `${path} is not in the upgrade's commit`);
  assert.deepEqual(committed, [...result.json.data.files.map((file: { path: string }) => file.path), LOG].sort());
  assert.ok(existsSync(join(target, SKILL)));

  const text = await human(home, target, "--dry-run");
  assert.equal(text.code, 0);
  const again = await run(home, target);
  assert.equal(again.code, 0, again.stdout);
  assert.deepEqual(again.json.data.files, []);
  assert.equal(again.json.data.commit, null);
  assert.deepEqual(again.json.data.uncommitted, { conflicts: [], unrelated: paths });
  assert.deepEqual(await bytes(target, paths), filesBefore);
  assert.equal(await git(target, ["diff", "--cached", "--binary"]), stagedBefore);
});

test("upgrade's human output says how many unrelated files it left as they were", async (context) => {
  const { home, target, write } = await gitBrain(context);
  await unrelatedWork(target, write);
  const result = await human(home, target);
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /^\d+ files changed, \d+ unchanged\nLeft as they were: 4 uncommitted files unrelated to the upgrade \(not in its commit\)\.\n/);
});

test("upgrade refuses every conflict before writing, with exact paths, and leaves the tree and index unchanged", async (context) => {
  const { home, target, write } = await gitBrain(context);
  const agents = await readFile(join(target, "AGENTS.md"), "utf8");
  await write("AGENTS.md", agents.replace(/(<!-- ultimate-brain:rules:start[^\n]*-->\n)/, "$1Old rules line.\n"));
  await git(target, ["commit", "-qam", "old rules"]);
  await unrelatedWork(target, write);
  await write(".agents/skills/brain-ingest/desktop.ini", "mine\n");
  await write(".gitattributes", "*.png binary\n");
  await git(target, ["add", ".gitattributes"]);
  await write(LOG, `${await readFile(join(target, LOG), "utf8")}- my line\n`);
  await write("areas/clients.md", `---\nid: ${AREA}\ntype: area\ntitle: Clients\nsummary: Client work.\nlifecycle: reviewed\n---\n`);
  const watched = [".agents/skills/brain-ingest/desktop.ini", ".gitattributes", LOG, "areas/clients.md", "AGENTS.md", SKILL, "notes.txt"];
  const filesBefore = await bytes(target, watched);
  const before = await gitState(target);

  const result = await run(home, target);
  assert.equal(result.json.error.code, "BRAIN_DIRTY", result.stdout);
  assert.equal(result.code, 5);
  const conflicts = result.json.error.details.conflicts;
  assert.deepEqual(conflicts.map((conflict: { path: string; state: string; reason: string; affects: string[] }) => [conflict.path, conflict.state, conflict.reason, conflict.affects]), [
    [".agents/skills/brain-ingest/desktop.ini", "untracked", "changed", [".agents/skills/brain-ingest/desktop.ini"]],
    [".gitattributes", "staged", "changed", [".gitattributes"]],
    ["areas/clients.md", "untracked", "input", ["AGENTS.md"]],
    [LOG, "unstaged", "log", [LOG]],
  ]);
  assert.equal(conflicts[0].resolution, "The upgrade removes this file. Commit your change first (Git keeps your version), or move the file somewhere else.");
  assert.equal(conflicts[1].resolution, "The upgrade replaces this file. Commit your change first (Git keeps your version), or move the file somewhere else.");
  assert.equal(conflicts[2].resolution, "AGENTS.md is built from this file. Commit your change first, or undo it.");
  assert.equal(conflicts[3].resolution, `Commit ${LOG} first: the upgrade adds its own line to it.`);
  assert.deepEqual(result.json.error.details.unrelated, ["diagrams/launch flow é.excalidraw", "knowledge/references/draft-pricing.md", "knowledge/references/staged.md", "notes.txt"]);
  assert.equal(result.json.error.message, "Upgrade stopped before writing anything: 4 uncommitted files conflict with it.");
  assert.deepEqual(await bytes(target, watched), filesBefore);
  assert.deepEqual(await gitState(target), before);

  const text = await human(home, target);
  assert.equal(text.code, 5);
  assert.equal(text.stderr, [
    "error: Upgrade stopped before writing anything: 4 uncommitted files conflict with it.",
    `  .agents/skills/brain-ingest/desktop.ini (untracked): ${conflicts[0].resolution}`,
    `  .gitattributes (staged): ${conflicts[1].resolution}`,
    `  areas/clients.md (untracked): ${conflicts[2].resolution}`,
    `  ${LOG} (unstaged): ${conflicts[3].resolution}`,
    "4 other uncommitted files are unrelated to the upgrade and would be left as they are.",
    "",
  ].join("\n"));

  const dry = await run(home, target, "--dry-run");
  assert.equal(dry.code, 1, dry.stdout);
  assert.equal(dry.json.data.would_refuse, "BRAIN_DIRTY");
  assert.deepEqual(dry.json.data.uncommitted, result.json.error.details);
  assert.equal(dry.json.data.commit, null);
  const dryText = await human(home, target, "--dry-run");
  assert.equal(dryText.code, 1);
  assert.match(dryText.stdout, /\nThe upgrade would stop before writing: 4 uncommitted files conflict with it\.\n {2}\.agents\/skills\/brain-ingest\/desktop\.ini \(untracked\)/);
  assert.deepEqual(await bytes(target, watched), filesBefore);
  assert.deepEqual(await gitState(target), before);
});

test("upgrade: a note that feeds no generated file is unrelated, and a committed input is no conflict", async (context) => {
  const { home, target, write } = await gitBrain(context);
  const agents = await readFile(join(target, "AGENTS.md"), "utf8");
  await write("AGENTS.md", agents.replace(/(<!-- ultimate-brain:rules:start[^\n]*-->\n)/, "$1Old rules line.\n"));
  await write("areas/clients.md", `---\nid: ${AREA}\ntype: area\ntitle: Clients\nsummary: Client work.\nlifecycle: reviewed\n---\n`);
  await git(target, ["add", "."]);
  await git(target, ["commit", "-qm", "old rules and an area"]);
  await write("knowledge/references/draft-pricing.md", "---\nid: ref-4h7k2m9q\ntype: reference\ntitle: Pricing v2\nsummary: Draft.\nlifecycle: draft\n---\nSecond.\n");
  const result = await run(home, target);
  assert.equal(result.code, 0, result.stdout);
  assert.deepEqual(result.json.data.uncommitted, { conflicts: [], unrelated: ["knowledge/references/draft-pricing.md"] });
  assert.ok(result.json.data.files.some((file: { path: string }) => file.path === "AGENTS.md"));
  assert.match(await readFile(join(target, "AGENTS.md"), "utf8"), new RegExp(`Clients — ${AREA}`));
  assert.equal((await git(target, ["status", "--porcelain"])).trim(), "M knowledge/references/draft-pricing.md");
});

test("upgrade: rename endpoints, a file where the upgrade needs a folder, and a file .gitignore hides are conflicts", async (context) => {
  const { home, target, write } = await gitBrain(context);
  await mkdir(join(target, "docs"), { recursive: true });
  await git(target, ["mv", "CLAUDE.md", "docs/claude notes.md"]);
  await rm(join(target, LOG));
  await git(target, ["commit", "-qm", "no log this month", "--", LOG]);
  await write(`${LOG}/scratch.txt`, "mine\n");
  await rm(join(target, ".claude/agents/ultimate-assistant.md"));
  await git(target, ["commit", "-qm", "no sub-agent", "--", ".claude/agents/ultimate-assistant.md"]);
  await write(".gitignore", `${await readFile(join(target, ".gitignore"), "utf8")}.claude/agents/\n`);
  await git(target, ["commit", "-qm", "ignore agents", "--", ".gitignore"]);
  const before = await gitState(target);

  const result = await run(home, target);
  assert.equal(result.json.error.code, "BRAIN_DIRTY", result.stdout);
  assert.deepEqual(result.json.error.details.conflicts.map((conflict: { path: string; state: string; reason: string; affects: string[] }) => [conflict.path, conflict.state, conflict.reason, conflict.affects]), [
    [".claude/agents/ultimate-assistant.md", "ignored", "ignored", [".claude/agents/ultimate-assistant.md"]],
    ["CLAUDE.md", "staged", "changed", ["CLAUDE.md"]],
    [`${LOG}/scratch.txt`, "untracked", "collision", [LOG]],
  ]);
  assert.equal(result.json.error.details.conflicts[0].resolution, "Your .gitignore ignores this file, so the upgrade can't commit it. Remove the rule that ignores it.");
  assert.equal(result.json.error.details.conflicts[1].resolution, "The upgrade creates this file. Commit your change first (Git keeps your version), or move the file somewhere else.");
  assert.equal(result.json.error.details.conflicts[2].resolution, `The upgrade needs ${LOG} here. Move this file somewhere else.`);
  assert.deepEqual(result.json.error.details.unrelated, ["docs/claude notes.md"]);
  assert.deepEqual(await gitState(target), before);
  assert.ok(!existsSync(join(target, ".claude/agents/ultimate-assistant.md")));
});

test("upgrade refuses GIT_OPERATION_IN_PROGRESS during a merge, and the dry run reports it", async (context) => {
  const { home, target } = await gitBrain(context);
  const base = (await git(target, ["branch", "--show-current"])).trim();
  await git(target, ["checkout", "-qb", "other"]);
  await writeFile(join(target, "notes.txt"), "theirs\n");
  await git(target, ["add", "notes.txt"]);
  await git(target, ["commit", "-qm", "theirs"]);
  await git(target, ["checkout", "-q", base]);
  await writeFile(join(target, "notes.txt"), "ours\n");
  await git(target, ["add", "notes.txt"]);
  await git(target, ["commit", "-qm", "ours"]);
  await git(target, ["merge", "other"]).catch(() => undefined);
  const index = await git(target, ["ls-files", "-s"]);

  const result = await run(home, target);
  assert.equal(result.json.error.code, "GIT_OPERATION_IN_PROGRESS", result.stdout);
  assert.equal(result.code, 5);
  assert.equal(result.json.error.message, "Git is in the middle of a merge. Finish it or abort it, then run brain upgrade again.");
  assert.ok(!existsSync(join(target, SKILL)));
  assert.equal(await git(target, ["ls-files", "-s"]), index);

  const dry = await run(home, target, "--dry-run");
  assert.equal(dry.code, 1);
  assert.equal(dry.json.data.would_refuse, "GIT_OPERATION_IN_PROGRESS");
  assert.equal(dry.json.data.uncommitted, null);

  await rm(join(target, ".git/MERGE_HEAD"));
  const unmerged = await run(home, target);
  assert.equal(unmerged.json.error.code, "GIT_OPERATION_IN_PROGRESS");
  assert.equal(unmerged.json.error.message, "Git has unresolved conflicts. Finish it or abort it, then run brain upgrade again.");
});

test("upgrade refuses BRAIN_CHANGED when the brain changes between planning and writing, and writes nothing", async (context) => {
  const { home, target } = await gitBrain(context);
  context.after(() => setUpgradeHooksForTests({}));
  setUpgradeHooksForTests({ afterPlanning: async () => { await writeFile(join(target, "late.txt"), "late\n"); } });
  const result = await run(home, target);
  assert.equal(result.json.error.code, "BRAIN_CHANGED", result.stdout);
  assert.equal(result.json.error.message, "The brain changed while the upgrade was planning (late.txt). Nothing was written; run brain upgrade again.");
  assert.ok(!existsSync(join(target, SKILL)));

  await rm(join(target, "late.txt"));
  for (const path of PRODUCT_FILES) {
    const before = await readFile(join(target, path));
    await git(target, ["update-index", "--assume-unchanged", path]);
    setUpgradeHooksForTests({ afterPlanning: async () => { await writeFile(join(target, path), "edited while planning\n"); } });
    const late = await run(home, target);
    assert.equal(late.json.error?.code, "BRAIN_CHANGED", `${path}: ${late.stdout}`);
    assert.ok(late.json.error.message.includes(`(${path})`), late.json.error.message);
    assert.equal(await readFile(join(target, path), "utf8"), "edited while planning\n");
    await writeFile(join(target, path), before);
    await git(target, ["update-index", "--no-assume-unchanged", path]);
  }

  setUpgradeHooksForTests({ afterPlanning: async () => { await writeFile(join(target, "knowledge/references/draft-pricing.md"), "---\nid: ref-4h7k2m9q\ntype: reference\ntitle: P\nsummary: D.\nlifecycle: draft\n---\nNew.\n"); } });
  const edited = await run(home, target);
  assert.equal(edited.json.error.code, "BRAIN_CHANGED");
  assert.match(edited.json.error.message, /\(knowledge\/references\/draft-pricing\.md\)/);
  assert.ok(!existsSync(join(target, SKILL)));
});

test("a commit Git refuses undoes the upgrade's writes and keeps the user's staged work: UPGRADE_NOT_COMMITTED", async (context) => {
  const { home, target, write } = await gitBrain(context);
  const paths = await unrelatedWork(target, write);
  const hook = join(target, ".git/hooks/pre-commit");
  await writeFile(hook, "#!/bin/sh\necho 'pre-commit says no' >&2\nexit 1\n");
  await chmod(hook, 0o755);
  const watched = [...paths, SKILL, LOG, ".claude/skills/brain-query/SKILL.md"];
  const filesBefore = await bytes(target, watched);
  const before = await gitState(target);

  const result = await run(home, target);
  assert.equal(result.json.error.code, "UPGRADE_NOT_COMMITTED", result.stdout);
  assert.equal(result.code, 5);
  assert.equal(result.json.error.message, "Git didn't commit the upgrade (pre-commit says no). Nothing of the upgrade was kept, and your own changes are untouched. Fix the cause, then run brain upgrade again.");
  assert.deepEqual(await bytes(target, watched), filesBefore);
  assert.deepEqual(await gitState(target), before);

  await rm(hook);
  context.after(() => setUpgradeHooksForTests({}));
  setUpgradeHooksForTests({ beforeCommit: async () => {
    const commit = (await git(target, ["commit-tree", "HEAD^{tree}", "-p", "HEAD", "-m", "elsewhere"])).trim();
    await git(target, ["update-ref", "HEAD", commit]);
  } });
  const moved = await run(home, target);
  assert.equal(moved.json.error.code, "UPGRADE_NOT_COMMITTED", moved.stdout);
  assert.match(moved.json.error.message, /^Git didn't commit the upgrade \(HEAD moved since the upgrade planned\)\./);
  assert.deepEqual(await bytes(target, watched), filesBefore);
  assert.equal(await git(target, ["ls-files", "-s"]), before.index);
  setUpgradeHooksForTests({});

  const retry = await run(home, target);
  assert.equal(retry.code, 0, retry.stdout);
  assert.ok(retry.json.data.commit);
  assert.equal(await git(target, ["diff", "--cached", "--binary", "--", "knowledge/references/staged.md", "notes.txt"]) !== "", true);
});

test("upgrade in a brain inside a larger repository: work outside the brain is never related, and a refused commit restores the index", async (context) => {
  const home = await mkdtemp(join(tmpdir(), "brain-uncommitted-outer-"));
  context.after(() => rm(home, { recursive: true, force: true }));
  const target = join(home, "repo", "my brain");
  assert.equal((await initCopy(target, { now: NOW })).code, 0);
  const outer = join(home, "repo");
  await git(outer, ["init", "-q"]);
  await git(outer, ["config", "user.name", "Test"]);
  await git(outer, ["config", "user.email", "test@example.test"]);
  await writeFile(join(outer, "outside.txt"), "one\n");
  await git(outer, ["add", "."]);
  await git(outer, ["commit", "-qm", "init"]);
  await rm(join(target, SKILL));
  await git(outer, ["commit", "-qam", "a product file is gone"]);
  await writeFile(join(outer, "outside.txt"), "two\n");
  await git(outer, ["add", "outside.txt"]);
  await writeFile(join(target, "inside.txt"), "mine\n");
  await git(target, ["add", "inside.txt"]);
  const hook = join(outer, ".git/hooks/pre-commit");
  await writeFile(hook, "#!/bin/sh\nexit 1\n");
  await chmod(hook, 0o755);
  const before = await gitState(outer);

  const refused = await run(home, target);
  assert.equal(refused.json.error.code, "UPGRADE_NOT_COMMITTED", refused.stdout);
  assert.deepEqual(await gitState(outer), before);
  assert.ok(!existsSync(join(target, SKILL)));

  await rm(hook);
  const result = await run(home, target);
  assert.equal(result.code, 0, result.stdout);
  assert.deepEqual(result.json.data.uncommitted, { conflicts: [], unrelated: ["inside.txt"] });
  const committed = (await git(outer, ["show", "--name-only", "--format=", "HEAD"])).trim().split("\n");
  assert.ok(committed.every((path) => path.startsWith("my brain/")), committed.join(","));
  assert.ok(committed.includes(`my brain/${SKILL}`));
  assert.equal((await git(outer, ["diff", "--cached", "--name-only"])).trim().split("\n").sort().join(","), "my brain/inside.txt,outside.txt");
});

test("upgrade: a concept it moves and a note feeding the rebuilt index.md conflict; a body-only edit of another note doesn't", async (context) => {
  const { home, target, write } = await gitBrain(context);
  await write("knowledge/concepts/flywheel.md", "---\nid: con-5t8w2y6z\ntype: concept\ntitle: Flywheel\nsummary: A loop.\nlifecycle: draft\n---\nText.\n");
  await git(target, ["add", "."]);
  await git(target, ["commit", "-qm", "a concept"]);
  await write("knowledge/concepts/flywheel.md", "---\nid: con-5t8w2y6z\ntype: concept\ntitle: Flywheel\nsummary: A loop.\nlifecycle: draft\n---\nMy edit.\n");
  await write("knowledge/references/draft-pricing.md", "---\nid: ref-4h7k2m9q\ntype: reference\ntitle: Pricing v2\nsummary: Draft.\nlifecycle: draft\n---\nFirst.\n");
  await write("knowledge/references/staged.md", "---\nid: ref-8n3p6r2t\ntype: reference\ntitle: Staged\nsummary: Staged.\nlifecycle: draft\n---\nBody only.\n");
  const before = await gitState(target);

  const result = await run(home, target);
  assert.equal(result.json.error.code, "BRAIN_DIRTY", result.stdout);
  assert.deepEqual(result.json.error.details.conflicts.map((conflict: { path: string; reason: string; affects: string[]; resolution: string }) => [conflict.path, conflict.reason, conflict.affects, conflict.resolution]), [
    ["knowledge/concepts/flywheel.md", "changed", ["knowledge/concepts/flywheel.md"], "The upgrade moves this file. Commit your change first (Git keeps your version), or move the file somewhere else."],
    ["knowledge/references/draft-pricing.md", "input", ["index.md"], "index.md is built from this file. Commit your change first, or undo it."],
  ]);
  assert.deepEqual(result.json.error.details.unrelated, ["knowledge/references/staged.md"]);
  assert.deepEqual(await gitState(target), before);
  assert.ok(existsSync(join(target, "knowledge/concepts/flywheel.md")));
});

async function emptyRepo(context: TestContext): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "brain-unborn-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  await git(root, ["init", "-q", "-b", "main"]);
  return root;
}

test("gitContext: no core.ignorecase is case-sensitive, no commit yet is no HEAD, and a folder with no .git is no repository", async (context) => {
  const root = await emptyRepo(context);
  await git(root, ["config", "core.ignorecase", "true"]);
  assert.deepEqual(await gitContext(root), { prefix: "", ignoreCase: true, head: null });
  await git(root, ["config", "--unset", "core.ignorecase"]);
  assert.deepEqual(await gitContext(root), { prefix: "", ignoreCase: false, head: null });
  await rm(join(root, ".git"), { recursive: true, force: true });
  assert.equal(await gitContext(root), null);
});

test("ignoredPaths: no match is none ignored, a match is returned as it is named, and a check Git can't do is GIT_UNREADABLE", async (context) => {
  const root = await emptyRepo(context);
  await writeFile(join(root, ".gitignore"), "*.tmp\n");
  assert.deepEqual(await ignoredPaths(root, ["kept.md"]), new Set());
  assert.deepEqual(await ignoredPaths(root, ["kept.md", " led by a space.tmp"]), new Set([" led by a space.tmp"]));
  await assert.rejects(ignoredPaths(root, ["../outside.tmp"]), { code: "GIT_UNREADABLE" });
});

test("upgrade refuses GIT_UNREADABLE when Git can't read its settings, and writes nothing", async (context) => {
  const { home, target } = await gitBrain(context);
  const before = await bytes(target, [SKILL, LOG]);
  await git(target, ["config", "core.ignorecase", "neither"]);
  for (const extra of [[], ["--dry-run"]]) {
    const refused = await run(home, target, ...extra);
    assert.deepEqual([refused.code, refused.json.error.code], [5, "GIT_UNREADABLE"], refused.stdout);
    assert.match(refused.json.error.details.reason, /core\.ignorecase/);
  }
  assert.deepEqual(await bytes(target, [SKILL, LOG]), before);
});

test("upgrade refuses GIT_UNREADABLE when Git is missing and the brain is a repository", async (context) => {
  const { home, target } = await gitBrain(context);
  const before = await bytes(target, [SKILL, LOG]);
  const path = process.env.PATH;
  context.after(() => { process.env.PATH = path; });
  process.env.PATH = join(home, "no-programs-here");
  const refused = await run(home, target);
  process.env.PATH = path;
  assert.equal(refused.json.error.code, "GIT_UNREADABLE", refused.stdout);
  assert.deepEqual(await bytes(target, [SKILL, LOG]), before);
});

test("upgrade refuses GIT_UNREADABLE when HEAD's branch is damaged or its commit is gone, and never takes it for no commit yet", async (context) => {
  const { home, target } = await gitBrain(context);
  const branch = join(target, ".git", (await git(target, ["symbolic-ref", "HEAD"])).trim());
  for (const damaged of ["not a commit\n", `${"1".repeat(40)}\n`]) {
    await writeFile(branch, damaged);
    const refused = await run(home, target);
    assert.deepEqual([refused.code, refused.json.error.code], [5, "GIT_UNREADABLE"], refused.stdout);
    assert.ok(!existsSync(join(target, SKILL)));
  }
});

test("upgrade refuses GIT_UNREADABLE for a damaged index, a setting only status reads, and a .git that says it has no work tree", async (context) => {
  const { home, target, write } = await gitBrain(context);
  await unrelatedWork(target, write);
  const index = join(target, ".git", "index");
  const config = join(target, ".git", "config");
  const good = { index: await readFile(index), config: await readFile(config) };
  const before = await bytes(target, [SKILL, LOG, "notes.txt"]);
  const cases: Array<[RegExp, () => Promise<unknown>]> = [
    [/index/, () => writeFile(index, "broken")],
    [/untracked files mode/i, () => git(target, ["config", "status.showUntrackedFiles", "sideways"])],
    [/core\.bare/, () => git(target, ["config", "core.bare", "true"])],
  ];
  for (const [reason, damage] of cases) {
    await damage();
    const damaged = await bytes(target, [".git/index", ".git/config"]);
    for (const extra of [[], ["--dry-run"]]) {
      const refused = await run(home, target, ...extra);
      assert.deepEqual([refused.code, refused.json.error.code], [5, "GIT_UNREADABLE"], refused.stdout);
      assert.match(refused.json.error.details.reason, reason);
    }
    assert.deepEqual(await bytes(target, [".git/index", ".git/config"]), damaged);
    assert.deepEqual(await bytes(target, [SKILL, LOG, "notes.txt"]), before);
    await writeFile(index, good.index);
    await writeFile(config, good.config);
  }
});

test("headBytes: a path that isn't in the commit is null, and a committed text Git can't read is GIT_UNREADABLE", async (context) => {
  const root = await emptyRepo(context);
  await mkdir(join(root, "folder"));
  await writeFile(join(root, "folder", "kept.md"), "kept\n");
  await git(root, ["add", "."]);
  await git(root, ["-c", "user.name=Test", "-c", "user.email=test@example.test", "commit", "-qm", "one"]);
  const at = (await gitContext(root))!;
  assert.equal((await headBytes(root, at, "folder/kept.md"))?.toString("utf8"), "kept\n");
  assert.equal(await headBytes(root, at, "folder/new.md"), null);
  assert.equal(await headBytes(root, at, "folder"), null);
  const blob = (await git(root, ["rev-parse", "HEAD:folder/kept.md"])).trim();
  await rm(join(root, ".git", "objects", blob.slice(0, 2), blob.slice(2)), { force: true });
  await assert.rejects(headBytes(root, at, "folder/kept.md"), { code: "GIT_UNREADABLE" });
});
