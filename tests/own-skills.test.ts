import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, cp, mkdir, readdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { unifiedDiff } from "../src/lib/diff.ts";
import { withOwnKeys } from "../src/lib/own-skills.ts";
import { PACKAGE } from "../src/lib/product-name.ts";
import { buildManifest, serializeManifest } from "../src/lib/skills-snapshot.ts";
import { git, initBrain, productRoot, run, SNAPSHOTS, temp, FORK_META, type Run } from "./skills-fixtures.ts";

const exec = promisify(execFile);
const A = join(SNAPSHOTS, "a");
const B = join(SNAPSHOTS, "b");
const NOW = "2026-12-16T09:00:00Z";
const TREES = [".agents/skills", ".claude/skills"] as const;
const KEYS = /^ {2}(replaces|baseline|unattended): .*\r?\n/gm;

interface World {
  brain: string;
  a: string;
  b: string;
  cli(args: string[], product?: string): Promise<Run>;
  write(path: string, text: string): Promise<void>;
  both(path: string, text: string): Promise<void>;
  read(path: string): Promise<string>;
  commit(message?: string): Promise<void>;
  state(): Promise<{ head: string; index: string; files: Record<string, string> }>;
}

async function world(context: TestContext, options: { snapshotB?: string } = {}): Promise<World> {
  const home = await temp(context);
  const a = await productRoot(context, A, "0.9.0");
  const b = await productRoot(context, options.snapshotB ?? B, "0.9.1");
  const brain = await initBrain(context, a, home);
  const write = async (path: string, text: string) => {
    await mkdir(join(brain, path, ".."), { recursive: true });
    await writeFile(join(brain, path), text);
  };
  const files = async (folder = ""): Promise<Record<string, string>> => {
    const out: Record<string, string> = {};
    for (const entry of await readdir(join(brain, folder), { withFileTypes: true })) {
      const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
      if (path === ".git") continue;
      if (entry.isDirectory()) Object.assign(out, await files(path));
      else out[path] = (await readFile(join(brain, path))).toString("base64");
    }
    return out;
  };
  return {
    brain, a, b, write,
    cli: (args, product = b) => run([...args, "--brain", brain, "--now", NOW, "--json"], { product, home }),
    both: async (path, text) => { for (const tree of TREES) await write(`${tree}/${path}`, text); },
    read: (path) => readFile(join(brain, path), "utf8"),
    commit: async (message = "mine") => { await git(brain, ["add", "--all"]); await git(brain, ["commit", "-q", "--no-verify", "-m", message]); },
    state: async () => ({ head: (await git(brain, ["rev-parse", "HEAD"])).trim(), index: await git(brain, ["ls-files", "-s"]), files: await files() }),
  };
}

const edited = async (w: World, name = "brain-apply") => `${await readFile(join(A, name, "SKILL.md"), "utf8")}My own line.\n`;
const withoutKeys = (text: string) => text.replace(KEYS, "").replace(/^metadata:\r?\n/m, "");
const items = (result: Run) => result.json.error.details.items.map((item: { kind: string; skill: string | null; paths: string[] }) => [item.kind, item.skill, item.paths]);

async function stops(w: World, expected: unknown[]): Promise<Run> {
  const before = await w.state();
  const result = await w.cli(["upgrade"]);
  assert.equal(result.code, 5, result.stdout);
  assert.equal(result.json.error.code, "UPGRADE_NEEDS_YOU");
  assert.deepEqual(items(result), expected);
  const dry = await w.cli(["upgrade", "--dry-run"]);
  assert.equal(dry.code, 1, dry.stdout);
  assert.equal(dry.json.data.would_refuse, "UPGRADE_NEEDS_YOU");
  assert.deepEqual(dry.json.data.needs_you, result.json.error.details.items);
  assert.deepEqual(dry.json.data.uncommitted?.conflicts ?? [], [], "an item's files are no uncommitted conflict");
  assert.deepEqual(await w.state(), before, "the tree, the index and HEAD are as they were");
  return result;
}

async function upgrades(w: World): Promise<Run> {
  const result = await w.cli(["upgrade"]);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.deepEqual(result.json.data.needs_you, []);
  return result;
}

async function ok(w: World, args: string[], product?: string): Promise<any> {
  const result = await w.cli(args, product);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  return result.json.data;
}

test("your version across an upgrade that changed the product's: both folders stay byte for byte, behind says so, and changes, looked and product follow (§13.11.1)", async (context) => {
  const w = await world(context);
  await w.both("brain-apply/SKILL.md", await edited(w));
  const own = await ok(w, ["skills", "own", "brain-apply"], w.a);
  assert.deepEqual([own.skill, own.baseline, own.base, own.unattended], ["brain-apply", "1.0.0", "kept", false]);
  assert.deepEqual(own.files, [
    { path: ".agents/skills/brain-apply/SKILL.md", action: "updated" }, { path: ".claude/skills/brain-apply/SKILL.md", action: "updated" }, { path: "_skills/brain-apply.json", action: "created" },
  ]);
  const mine = await w.read(".agents/skills/brain-apply/SKILL.md");
  assert.equal(withoutKeys(mine), await edited(w));
  assert.match(mine, /^metadata:\n {2}replaces: brain-apply\n {2}baseline: "1\.0\.0"\n {2}unattended: "no"\n---$/m);
  await w.commit();

  const status = async (product?: string) => (await ok(w, ["status"], product)).skills;
  assert.deepEqual([(await status(w.a)).state, (await status(w.a)).yours], ["pinned", [{ name: "brain-apply", baseline: "1.0.0", behind: false, unattended: false }]]);

  const upgrade = await upgrades(w);
  assert.deepEqual(upgrade.json.data.skills.yours, [{ name: "brain-apply", baseline: "1.0.0", to: "1.1.0", changed: ["SKILL.md"], replaced_by: null }]);
  assert.ok(!upgrade.json.data.files.some((file: { path: string }) => file.path.includes("brain-apply")));
  assert.equal(upgrade.json.data.lint.errors, 0);
  for (const tree of TREES) assert.equal(await w.read(`${tree}/brain-apply/SKILL.md`), mine);
  assert.deepEqual((await status()).yours, [{ name: "brain-apply", baseline: "1.0.0", behind: true, unattended: false }]);

  const changes = await ok(w, ["skills", "changes", "brain-apply"]);
  assert.deepEqual([changes.baseline, changes.to, changes.base], ["1.0.0", "1.1.0", "kept"]);
  assert.deepEqual(changes.files.map((file: { path: string; change: string }) => [file.path, file.change]), [["SKILL.md", "changed"]]);
  assert.match(changes.files[0].diff, /^@@ -4,4 \+4,4 @@\n[\s\S]*-Apply approved proposals \(fixture A\)\.\n\+Apply approved proposals \(fixture B, changed\)\.$/);
  assert.ok(!changes.files[0].diff.includes("My own line"), "your changes aren't the product's");

  assert.equal((await w.cli(["skills", "looked", "brain-apply", "1.0.5"])).json.error.code, "SKILL_VERSION_MOVED");
  assert.equal((await ok(w, ["skills", "looked", "brain-apply", "1.1.0"])).baseline, "1.1.0");
  assert.equal((await status()).yours[0].behind, false);
  assert.deepEqual((await ok(w, ["skills", "changes", "brain-apply"])).files, []);
  assert.equal(withoutKeys(await w.read(".claude/skills/brain-apply/SKILL.md")), await edited(w));

  const unsaved = await w.cli(["skills", "product", "brain-apply"]);
  assert.equal(unsaved.json.error.code, "SKILL_NOT_COMMITTED");
  assert.match(unsaved.json.error.message, /brain skills own brain-apply, commit, then run this again.*git restore --staged --worktree \.agents\/skills\/brain-apply \.claude\/skills\/brain-apply/);
  await w.commit();
  const beforeProduct = await w.read(".agents/skills/brain-apply/SKILL.md");
  const product = await ok(w, ["skills", "product", "brain-apply"]);
  assert.equal(product.version, "1.1.0");
  assert.equal(product.back, `git checkout ${product.yours_in} -- .agents/skills/brain-apply .claude/skills/brain-apply`);
  for (const tree of TREES) assert.equal(await w.read(`${tree}/brain-apply/SKILL.md`), await readFile(join(B, "brain-apply/SKILL.md"), "utf8"));
  assert.ok(!existsSync(join(w.brain, "_skills/brain-apply.json")));
  await w.commit();
  await git(w.brain, product.back.split(" ").slice(1));
  assert.equal(await w.read(".agents/skills/brain-apply/SKILL.md"), beforeProduct);
  assert.equal((await status()).yours[0].name, "brain-apply");
});

test("a committed edit to a product skill is never overwritten without your answer (CC-376): the stop, then each answer (§13.11.2, edited)", async (context) => {
  for (const answer of ["own", "product"]) {
    const w = await world(context);
    const text = await edited(w);
    await w.write(".claude/skills/brain-apply/SKILL.md", text);
    await w.commit("my edit");
    const stopped = await stops(w, [["edited", "brain-apply", [".claude/skills/brain-apply/SKILL.md"]]]);
    assert.deepEqual(stopped.json.error.details.items[0].answers, ["brain skills own brain-apply", "brain skills product brain-apply"]);
    await ok(w, ["skills", answer, "brain-apply"]);
    await w.commit("my answer");
    await upgrades(w);
    for (const tree of TREES) assert.equal(withoutKeys(await w.read(`${tree}/brain-apply/SKILL.md`)), answer === "own" ? text : await readFile(join(B, "brain-apply/SKILL.md"), "utf8"));
  }
});

test("the stop's words name every item at once, each with its answers (cli.md §5.15.1)", async (context) => {
  const w = await world(context);
  await w.both("brain-apply/SKILL.md", await edited(w));
  await w.both("brain-query/references/mine.md", "mine\n");
  const home = await temp(context);
  const human = await run(["upgrade", "--brain", w.brain, "--now", NOW], { product: w.b, home });
  assert.equal(human.stderr, [
    "error: Upgrade stopped before writing anything: 2 things need your answer.",
    "  You changed brain-apply (.agents/skills/brain-apply/SKILL.md, .claude/skills/brain-apply/SKILL.md).",
    "    Keep it as your own version: brain skills own brain-apply",
    "    Take the product's instead: brain skills product brain-apply",
    "  You added files to brain-query (.agents/skills/brain-query/references/mine.md, .claude/skills/brain-query/references/mine.md).",
    "    Keep it as your own version: brain skills own brain-query",
    "    Take the product's instead: brain skills product brain-query",
    "    Or move them out of the folder.",
    "Commit your answers, then run brain upgrade again.",
    "",
  ].join("\n"));
});

test("a deleted reference and an added file ask, uncommitted too; own, product and moving the file each answer (§13.11.2, edited and added_file)", async (context) => {
  const gone = await world(context);
  await rm(join(gone.brain, ".agents/skills/brain-query/references/report.md"));
  await stops(gone, [["edited", "brain-query", [".agents/skills/brain-query/references/report.md"]]]);
  await ok(gone, ["skills", "product", "brain-query"]);
  await upgrades(gone);

  const added = await world(context);
  await added.write(".agents/skills/brain-query/references/mine.md", "mine\n");
  await stops(added, [["added_file", "brain-query", [".agents/skills/brain-query/references/mine.md"]]]);
  await ok(added, ["skills", "own", "brain-query"]);
  assert.equal(await added.read(".claude/skills/brain-query/references/mine.md"), "mine\n", "an added file is part of your version, in both trees");
  await added.commit();
  await upgrades(added);
  assert.equal(await added.read(".agents/skills/brain-query/references/mine.md"), "mine\n");

  const moved = await world(context);
  await moved.write(".agents/skills/brain-query/mine.md", "mine\n");
  await rename(join(moved.brain, ".agents/skills/brain-query/mine.md"), join(moved.brain, "mine.md"));
  await upgrades(moved);
});

test("an edit in a skill the release retires asks; own keeps it as yours alone, product lets it go (§13.11.2, retired_edited)", async (context) => {
  for (const answer of ["own", "product"]) {
    const w = await world(context);
    await w.both("brain-old/SKILL.md", await edited(w, "brain-old"));
    await w.write(".claude/skills/brain-old/notes.md", "mine\n");
    await w.commit();
    await stops(w, [["retired_edited", "brain-old", [".agents/skills/brain-old/SKILL.md", ".claude/skills/brain-old/SKILL.md", ".claude/skills/brain-old/notes.md"]]]);
    const answered = await w.cli(["skills", answer, "brain-old", ...(answer === "own" ? ["--from", ".claude/skills"] : [])]);
    assert.equal(answered.code, 0, answered.stdout);
    await w.commit();
    const upgrade = await upgrades(w);
    assert.equal(existsSync(join(w.brain, ".agents/skills/brain-old/notes.md")), answer === "own");
    if (answer === "product") { assert.equal(answered.json.data.version, null); continue; }
    assert.deepEqual(upgrade.json.data.skills.retired, []);
    assert.deepEqual(upgrade.json.data.skills.yours, [{ name: "brain-old", baseline: "1.0.0", to: null, changed: null, replaced_by: null }]);
    const changes = await ok(w, ["skills", "changes", "brain-old"]);
    assert.deepEqual([changes.to, changes.files], [null, []]);
    assert.equal((await w.cli(["skills", "looked", "brain-old", "1.1.0"])).json.error.code, "SKILL_VERSION_MOVED");
  }
});

test("a sub-agent's edit asks, and saving it under another name answers it (§13.11.2, sub_agent_edited)", async (context) => {
  const w = await world(context);
  const path = ".claude/agents/brain-reader.md";
  const mine = `${await w.read(path)}My line.\n`;
  await w.write(path, mine);
  await w.commit();
  await stops(w, [["sub_agent_edited", null, [path]]]);
  await w.write(".claude/agents/my-reader.md", mine.replace("name: brain-reader", "name: my-reader"));
  await rm(join(w.brain, path));
  await w.commit();
  await upgrades(w);
  assert.ok(existsSync(join(w.brain, ".claude/agents/my-reader.md")));
  assert.ok(!(await w.read(path)).includes("My line."));
});

const RULES_FILE = ".agents/write-path.md";

test("the write path's file: an edit asks, moving it to My rules answers it, and the upgrade writes the product's back (cli.md §5.15 step 2b, rules_file_edited)", async (context) => {
  const w = await world(context);
  const shipped = await w.read(RULES_FILE);
  await w.write(RULES_FILE, `${shipped}My line.\n`);
  assert.ok((await w.cli(["lint"], w.a)).json.data.issues.some((issue: { rule: string; path: string }) => issue.rule === "product-file" && issue.path === RULES_FILE));
  await w.commit();
  const stopped = await stops(w, [["rules_file_edited", null, [RULES_FILE]]]);
  assert.match(stopped.json.error.details.items[0].answers[0], /My rules/);
  assert.equal(await w.read(RULES_FILE), `${shipped}My line.\n`);
  await w.write("AGENTS.md", `${await w.read("AGENTS.md")}- My line.\n`);
  await rm(join(w.brain, RULES_FILE));
  await w.commit();
  await upgrades(w);
  assert.equal(await w.read(RULES_FILE), shipped);
  assert.ok((await w.read("AGENTS.md")).endsWith("- My line.\n"));
});

test("a brain from before the write path's file gets it with the block that names it, unchanged it stays, and a revert gives the earlier brain back (cli.md §5.15 step 2b)", async (context) => {
  const w = await world(context);
  const pointer = /^- \*\*Before your first write in a session,\*\*.*\n/m;
  const agents = await w.read("AGENTS.md");
  assert.match(agents, pointer);
  const earlier = agents.replace(pointer, "").replaceAll("`.agents/write-path.md`", "the rules for a write");
  assert.ok(!earlier.includes("write-path.md"));
  await w.write("AGENTS.md", earlier);
  await rm(join(w.brain, RULES_FILE));
  await w.commit("a brain from before 0.23.0");
  const before = await w.state();
  await upgrades(w);
  assert.equal(await w.read("AGENTS.md"), agents);
  assert.equal(await w.read(RULES_FILE), await readFile(join(import.meta.dirname, "..", "templates/brain", RULES_FILE), "utf8"));
  assert.ok((await git(w.brain, ["show", "--name-only", "--format=", "HEAD"])).split("\n").includes(RULES_FILE));
  assert.deepEqual((await w.cli(["upgrade"])).json.data.files, []);
  await git(w.brain, ["revert", "--no-edit", "HEAD"]);
  const after = await w.state();
  assert.equal(after.index, before.index);
  assert.equal(existsSync(join(w.brain, RULES_FILE)), false);
  const rules = await readFile(join(import.meta.dirname, "..", "templates/brain", RULES_FILE), "utf8");
  for (const heading of ["## Write path", "## Product files and findings"]) assert.deepEqual([agents, rules].map((text) => text.replaceAll("\r\n", "\n").includes(`\n${heading}\n`)), [false, true], heading);
  assert.equal(await w.read("AGENTS.md"), earlier);
});

test("a link in the way of the write path's file is refused before any write (cli.md §5.15, Safety)", { skip: process.platform === "win32" }, async (context) => {
  const w = await world(context);
  const outside = join(await temp(context), "mine.md");
  await writeFile(outside, "mine\n");
  await rm(join(w.brain, RULES_FILE));
  await symlink(outside, join(w.brain, RULES_FILE));
  await w.commit();
  assert.equal((await w.cli(["upgrade"])).json.error.code, "OUTSIDE_ROOT");
  assert.equal(await readFile(outside, "utf8"), "mine\n");
});

test("what isn't an edit asks nothing: line endings, the file manager's files, the sandbox leftover, and bytes of the new release (§13.11.2)", async (context) => {
  const w = await world(context);
  await git(w.brain, ["config", "core.autocrlf", "false"]);
  await w.write(".agents/skills/brain-query/SKILL.md", (await w.read(".agents/skills/brain-query/SKILL.md")).replaceAll("\n", "\r\n"));
  await w.write(".claude/agents/brain-reader.md", (await w.read(".claude/agents/brain-reader.md")).replaceAll("\n", "\r\n"));
  await w.write(RULES_FILE, (await w.read(RULES_FILE)).replaceAll("\n", "\r\n"));
  await w.both("brain-query/.DS_Store", "finder\n");
  await mkdir(join(w.brain, ".claude/skills/brain-apply/.claude/.cc-writes"), { recursive: true });
  await w.both("brain-apply/SKILL.md", await readFile(join(B, "brain-apply/SKILL.md"), "utf8"));
  await w.both("brain-new/SKILL.md", await readFile(join(B, "brain-new/SKILL.md"), "utf8"));
  await git(w.brain, ["add", "--all", "--force"]);
  await git(w.brain, ["commit", "-q", "-m", "no edits"]);
  await upgrades(w);
  for (const tree of TREES) assert.deepEqual(await readFile(join(w.brain, tree, "brain-query/SKILL.md")), await readFile(join(B, "brain-query/SKILL.md")));
});

test("a name collision (CC-563): the upgrade stops; own keeps your bytes but the keys, product gives a way back, a rename keeps both, and a revert keeps yours (§13.11.3)", async (context) => {
  const mine = "---\nname: brain-new\ndescription: My own skill, there before.\n---\n# Mine\n\nMy steps.\n";
  const collide = async (folder: string, text = mine) => {
    const w = await world(context);
    await w.both(`${folder}/SKILL.md`, text);
    await w.both(`${folder}/references/mine.md`, "my reference\n");
    await w.commit();
    const stopped = await stops(w, [["name_taken", "brain-new", TREES.map((tree) => `${tree}/${folder}`)]]);
    assert.equal(stopped.json.error.details.items[0].answers.length, 3);
    return w;
  };

  const kept = await collide("brain-new");
  const own = await ok(kept, ["skills", "own", "brain-new"]);
  assert.deepEqual([own.baseline, own.base], ["none", "none"]);
  assert.ok(!existsSync(join(kept.brain, "_skills/brain-new.json")));
  await kept.commit();
  const upgrade = await upgrades(kept);
  for (const tree of TREES) assert.equal(withoutKeys(await kept.read(`${tree}/brain-new/SKILL.md`)), mine);
  const whole = await ok(kept, ["skills", "changes", "brain-new"]);
  assert.deepEqual([whole.base, whole.files], ["none", [{ path: "SKILL.md", change: "added", diff: null }]]);
  await git(kept.brain, ["revert", "--no-edit", upgrade.json.data.commit]);
  for (const tree of TREES) assert.equal(withoutKeys(await kept.read(`${tree}/brain-new/SKILL.md`)), mine, "the upgrade's commit doesn't hold your files");

  const taken = await collide("brain-new");
  const product = await ok(taken, ["skills", "product", "brain-new"]);
  assert.ok(!existsSync(join(taken.brain, ".agents/skills/brain-new/references")));
  await taken.commit();
  await upgrades(taken);
  assert.equal(await taken.read(".claude/skills/brain-new/SKILL.md"), await readFile(join(B, "brain-new/SKILL.md"), "utf8"));
  await git(taken.brain, product.back.split(" ").slice(1));
  assert.equal(await taken.read(".claude/skills/brain-new/SKILL.md"), mine);
  assert.equal(await taken.read(".claude/skills/brain-new/references/mine.md"), "my reference\n");

  const renamed = await collide("brain-new");
  for (const tree of TREES) await rename(join(renamed.brain, tree, "brain-new"), join(renamed.brain, tree, "my-new"));
  await renamed.both("my-new/SKILL.md", mine.replace("name: brain-new", "name: my-new"));
  await renamed.commit();
  await upgrades(renamed);
  assert.ok(existsSync(join(renamed.brain, ".agents/skills/my-new/SKILL.md")) && existsSync(join(renamed.brain, ".agents/skills/brain-new/SKILL.md")));
});

test("a collision in another case or another folder: own moves your skill to the product's name, in the folders and in Git (§13.11.3)", async (context) => {
  for (const [folder, name] of [["Brain-New", "Brain-New"], ["my-notes", "brain-new"]] as const) {
    const w = await world(context);
    const text = `---\nname: ${name}\ndescription: Mine.\n---\nMy steps.\n`;
    await w.both(`${folder}/SKILL.md`, text);
    await w.commit();
    await stops(w, [["name_taken", "brain-new", TREES.map((tree) => `${tree}/${folder}`)]]);
    const own = await ok(w, ["skills", "own", "brain-new"]);
    assert.deepEqual(own.files.map((file: { path: string; action: string }) => `${file.action} ${file.path}`), TREES.flatMap((tree) => [`removed ${tree}/${folder}/SKILL.md`, `created ${tree}/brain-new/SKILL.md`]).sort((a, b) => (a.split(" ")[1]! < b.split(" ")[1]! ? -1 : 1)));
    for (const tree of TREES) assert.ok((await readdir(join(w.brain, tree))).includes("brain-new") && !(await readdir(join(w.brain, tree))).includes(folder));
    assert.equal(withoutKeys(await w.read(".agents/skills/brain-new/SKILL.md")), text.replace(`name: ${name}`, "name: brain-new"));
    await w.commit();
    const tracked = (await git(w.brain, ["ls-files", "--", ".agents/skills"])).split("\n");
    assert.ok(tracked.includes(".agents/skills/brain-new/SKILL.md") && !tracked.some((path) => path.includes(folder)), tracked.join("\n"));
    await upgrades(w);
  }
});

test("a collision in another case: product takes your folder out and brings the product's, and Git holds the new spelling (§13.4)", async (context) => {
  const w = await world(context);
  await w.both("Brain-New/SKILL.md", "---\nname: Brain-New\ndescription: Mine.\n---\nMy steps.\n");
  await w.commit();
  const product = await ok(w, ["skills", "product", "brain-new"]);
  assert.match(product.back, /Brain-New/);
  await w.commit();
  const tracked = (await git(w.brain, ["ls-files", "--", ".agents/skills"])).split("\n");
  assert.ok(tracked.includes(".agents/skills/brain-new/SKILL.md") && !tracked.some((path) => path.includes("Brain-New")), tracked.join("\n"));
  await upgrades(w);
});

test("two skills with one name in two folders: own refuses to pick, lint names both, and the upgrade changes neither (§13.11.4)", async (context) => {
  const w = await world(context);
  const text = "---\nname: brain-query\ndescription: Mine.\n---\nMine.\n";
  await w.both("my-query/SKILL.md", text);
  await w.commit();
  const lint = async () => (await w.cli(["lint"], w.a)).json.data.issues.filter((issue: { rule: string }) => issue.rule === "skill-duplicate").map((issue: { path: string; severity: string; message: string }) => [issue.severity, issue.path, issue.message]);
  assert.deepEqual(await lint(), TREES.map((tree) => ["error", `${tree}/my-query`, `${tree}/my-query and ${tree}/brain-query both define the skill brain-query, and neither is your version of the other: rename one, or remove it`]));
  const upgrade = await w.cli(["upgrade"]);
  assert.ok(upgrade.json.data.commit, upgrade.stdout);
  for (const tree of TREES) assert.equal(await w.read(`${tree}/my-query/SKILL.md`), text);
  assert.equal(await w.read(".agents/skills/brain-query/SKILL.md"), await readFile(join(B, "brain-query/SKILL.md"), "utf8"));

  const two = await world(context);
  await two.both("one/SKILL.md", "---\nname: brain-new\ndescription: One.\n---\n");
  await two.both("two/SKILL.md", "---\nname: brain-new\ndescription: Two.\n---\n");
  const before = await two.state();
  const refused = await two.cli(["skills", "own", "brain-new"]);
  assert.equal(refused.json.error.code, "SKILL_TREES_DIFFER");
  assert.ok(refused.json.error.message.includes(".agents/skills/one") && refused.json.error.message.includes(".agents/skills/two"));
  assert.deepEqual(await two.state(), before);
});

test("the state: pinned with yours in place; the keys in one tree only are an edit lint names; a deleted version is missing and comes back as the product's (§13.11.5)", async (context) => {
  const w = await world(context);
  await ok(w, ["skills", "own", "brain-apply"], w.a);
  await w.commit();
  const skills = async () => (await ok(w, ["status"], w.a)).skills;
  const own = async () => (await w.cli(["lint"], w.a)).json.data.issues.filter((issue: { rule: string }) => issue.rule === "own-skill").map((issue: { severity: string; path: string; message: string }) => [issue.severity, issue.path, issue.message]);
  assert.equal((await skills()).state, "pinned");
  assert.deepEqual(await own(), []);

  const mine = await w.read(".claude/skills/brain-apply/SKILL.md");
  await w.write(".claude/skills/brain-apply/SKILL.md", `${mine}Another line.\n`);
  assert.deepEqual(await own(), [["warning", ".agents/skills/brain-apply", "your brain-apply isn't the same in both trees: SKILL.md; copy the one you mean over the other"]]);

  await w.write(".claude/skills/brain-apply/SKILL.md", await readFile(join(A, "brain-apply/SKILL.md"), "utf8"));
  const half = await skills();
  assert.deepEqual([half.state, half.yours], ["drift", []]);
  assert.deepEqual(await own(), [["warning", ".agents/skills/brain-apply", ".agents/skills/brain-apply says it replaces brain-apply, but only one of the two trees says so: run brain skills own brain-apply"]]);
  await w.commit();
  await stops(w, [["edited", "brain-apply", [".agents/skills/brain-apply/SKILL.md"]]]);

  await w.both("brain-apply/SKILL.md", mine.replace('"1.0.0"', '"soon"'));
  assert.deepEqual((await own()).map((issue: string[]) => issue[2]), [".agents/skills/brain-apply says it replaces brain-apply, but its baseline isn't a version or none: run brain skills own brain-apply"]);
  await w.both("brain-apply/SKILL.md", mine.replace("replaces: brain-apply", "replaces: brain-query"));
  assert.equal((await own()).length, 2);
  assert.match((await own())[0][2], /only in the folder brain-query: rename it, or take out replaces$/);

  for (const tree of TREES) await rm(join(w.brain, tree, "brain-apply"), { recursive: true });
  assert.equal((await skills()).state, "missing");
  await w.commit();
  await upgrades(w);
  assert.equal(await w.read(".claude/skills/brain-apply/SKILL.md"), await readFile(join(B, "brain-apply/SKILL.md"), "utf8"));
});

test("the baseline's text comes from a tree, the package or Git's history, else it is unknown, and a changed record is unknown too (§13.11.6)", async (context) => {
  const tree = await world(context);
  await tree.write(".claude/skills/brain-apply/SKILL.md", await edited(tree));
  assert.equal((await ok(tree, ["skills", "own", "brain-apply"])).base, "kept", "from the other tree");

  const fromPackage = await world(context);
  await fromPackage.both("brain-apply/SKILL.md", await edited(fromPackage));
  await rm(join(fromPackage.brain, ".git"), { recursive: true });
  assert.equal((await ok(fromPackage, ["skills", "own", "brain-apply"], fromPackage.a)).base, "kept", "from the package");

  const history = await world(context);
  await history.both("brain-apply/SKILL.md", await edited(history));
  await history.commit();
  assert.equal((await ok(history, ["skills", "own", "brain-apply"])).base, "kept", "from Git's history");
  const record = JSON.parse(await history.read("_skills/brain-apply.json"));
  assert.equal(record.files[0].text, await readFile(join(A, "brain-apply/SKILL.md"), "utf8"));
  await history.write("_skills/brain-apply.json", `${JSON.stringify({ ...record, files: [{ ...record.files[0], text: "Someone's words.\n" }] }, null, 2)}\n`);
  const damaged = await ok(history, ["skills", "changes", "brain-apply"]);
  assert.deepEqual([damaged.base, damaged.files], ["unknown", [{ path: "SKILL.md", change: "added", diff: null }]]);
  assert.equal((await ok(history, ["status"])).skills.yours[0].behind, null);

  const unknown = await world(context);
  await unknown.both("brain-apply/SKILL.md", await edited(unknown));
  await rm(join(unknown.brain, ".git"), { recursive: true });
  const own = await ok(unknown, ["skills", "own", "brain-apply"]);
  assert.deepEqual([own.base, existsSync(join(unknown.brain, "_skills/brain-apply.json"))], ["unknown", false]);
  await ok(unknown, ["skills", "looked", "brain-apply", "1.1.0"]);
  assert.equal((await ok(unknown, ["skills", "changes", "brain-apply"])).base, "kept", "known again after the next look");
});

test("own: both trees edited differently need --from, the yes for scheduled runs is kept and taken back, and other names are refused", async (context) => {
  const w = await world(context);
  await w.write(".agents/skills/brain-apply/SKILL.md", await edited(w));
  await w.write(".claude/skills/brain-apply/SKILL.md", `${await edited(w)}And another.\n`);
  const before = await w.state();
  const differ = await w.cli(["skills", "own", "brain-apply"]);
  assert.equal(differ.json.error.code, "SKILL_TREES_DIFFER");
  assert.deepEqual(await w.state(), before);
  assert.equal((await ok(w, ["skills", "own", "brain-apply", "--from", ".claude/skills", "--unattended", "yes"])).unattended, true);
  for (const tree of TREES) assert.match(await w.read(`${tree}/brain-apply/SKILL.md`), /unattended: "yes"\n---[\s\S]*And another\.\n$/);
  assert.equal((await ok(w, ["skills", "own", "brain-apply"])).unattended, true);
  assert.equal((await ok(w, ["skills", "own", "brain-apply", "--unattended", "no"])).unattended, false);
  assert.equal((await w.cli(["skills", "own", "no-such-skill"])).json.error.code, "SKILL_NOT_FOUND");
  assert.equal((await w.cli(["skills", "own", "../../outside"])).json.error.code, "SKILL_NOT_FOUND");
  assert.equal((await w.cli(["skills", "changes", "brain-query"])).json.error.code, "SKILL_NOT_FOUND");
  assert.equal((await w.cli(["skills", "own", "brain-apply", "--unattended", "maybe"])).json.error.code, "USAGE");
  await w.both("brain-query/SKILL.md", "no frontmatter\n");
  const unread = await w.cli(["skills", "own", "brain-query"]);
  assert.equal(unread.json.error.code, "INPUT_INVALID");
  assert.equal(await w.read(".agents/skills/brain-query/SKILL.md"), "no frontmatter\n");
});

test("with no valid lock the newest one in Git's history stands in, and with none the upgrade goes on and says which folders it couldn't check (cli.md §5.15.1)", async (context) => {
  const w = await world(context);
  await w.both("brain-apply/SKILL.md", await edited(w));
  await w.write("skills.lock.json", "{}\n");
  await w.commit();
  await stops(w, [["edited", "brain-apply", TREES.map((tree) => `${tree}/brain-apply/SKILL.md`)]]);
  await ok(w, ["skills", "own", "brain-apply"]);
  await w.commit();
  await upgrades(w);

  const damaged = await world(context);
  await damaged.both("brain-apply/SKILL.md", await edited(damaged));
  await rm(join(damaged.brain, "skills.lock.json"));
  await damaged.commit();
  const first = (await git(damaged.brain, ["rev-list", "--max-parents=0", "HEAD"])).trim();
  const object = join(damaged.brain, ".git", "objects", first.slice(0, 2), first.slice(2));
  await chmod(object, 0o644);
  await rm(object);
  const before = await damaged.state();
  assert.equal((await damaged.cli(["upgrade"])).json.error?.code, "GIT_UNREADABLE", "a history that can't be read isn't one without a lock");
  assert.deepEqual(await damaged.state(), before);

  const never = await world(context);
  await rm(join(never.brain, ".git"), { recursive: true });
  await rm(join(never.brain, "skills.lock.json"));
  assert.equal((await never.cli(["skills", "own", "brain-apply"])).json.error.code, "SKILLS_PIN_INVALID");
  await never.both("brain-apply/SKILL.md", await edited(never));
  const unchecked = await never.cli(["upgrade"]);
  assert.equal(unchecked.code, 0, unchecked.stdout);
  const warning = unchecked.json.warnings.find((entry: { code: string }) => entry.code === "SKILLS_UNCHECKED");
  assert.match(warning.message, /\.agents\/skills\/brain-apply, \.claude\/skills\/brain-apply; Git has the earlier ones\.$/);
});

test("a higher version with the same skills records itself in the lock once, and a lower one never lowers it (cli.md §5.15.1, the recorded version)", async (context) => {
  const w = await world(context, { snapshotB: A });
  const installedBy = async () => JSON.parse(await w.read("skills.lock.json")).installed_by;
  assert.deepEqual((await upgrades(w)).json.data.files, [{ path: "skills.lock.json", action: "updated" }]);
  assert.equal(await installedBy(), "0.9.1");
  assert.deepEqual((await upgrades(w)).json.data.files, []);
  const lower = await w.cli(["upgrade"], w.a);
  assert.deepEqual(lower.json.data.files, []);
  assert.equal(await installedBy(), "0.9.1");
});

test("link installs the product's version when yours stands in for it, and refuses when the package doesn't hold it (§13.7)", async (context) => {
  const w = await world(context);
  await w.both("brain-query/SKILL.md", `${await edited(w, "brain-query")}Private words.\n`);
  await ok(w, ["skills", "own", "brain-query"], w.a);
  const folder = await temp(context, "skills-repo-");
  const link = await ok(w, ["link", folder], w.a);
  assert.deepEqual(link.skills.yours, ["brain-query"]);
  for (const tree of TREES) assert.equal(await readFile(join(folder, tree, "brain-query/SKILL.md"), "utf8"), await readFile(join(A, "brain-query/SKILL.md"), "utf8"));
  const other = await temp(context, "skills-repo-");
  const refused = await w.cli(["link", other], w.b);
  assert.equal(refused.json.error.code, "SKILLS_SNAPSHOT_MISSING");
  assert.deepEqual(await readdir(other), []);
});

test("withOwnKeys changes the three keys and the name, and no other byte, whatever the metadata's form", () => {
  const keys = { name: "brain-apply", baseline: "1.0.0", unattended: false };
  const body = "\n# Body\n\n- a: b\n";
  const cases: Array<[string, string]> = [
    ["name: brain-apply\ndescription: x # why\n", "name: brain-apply\ndescription: x # why\nmetadata:\n  replaces: brain-apply\n  baseline: \"1.0.0\"\n  unattended: \"no\"\n"],
    ["metadata:\n    author: me # me\n    tags: [a,  b]\nname: 'brain-apply'\n", "metadata:\n    replaces: brain-apply\n    baseline: \"1.0.0\"\n    unattended: \"no\"\n    author: me # me\n    tags: [a,  b]\nname: 'brain-apply'\n"],
    ["name: other\nmetadata: {author: me}\n", "name: brain-apply\nmetadata: {replaces: brain-apply, baseline: \"1.0.0\", unattended: \"no\", author: me}\n"],
    ["name: brain-apply\nmetadata:\ndescription: x\n", "name: brain-apply\nmetadata:\n  replaces: brain-apply\n  baseline: \"1.0.0\"\n  unattended: \"no\"\ndescription: x\n"],
    ["description: |\n  long\n  text\n", "name: brain-apply\ndescription: |\n  long\n  text\nmetadata:\n  replaces: brain-apply\n  baseline: \"1.0.0\"\n  unattended: \"no\"\n"],
    ["name: brain-apply\nmetadata:\n  unattended: yes\n  baseline: 0.9.0\n  replaces: brain-apply\n", "name: brain-apply\nmetadata:\n  unattended: \"no\"\n  baseline: \"1.0.0\"\n  replaces: brain-apply\n"],
  ];
  for (const [before, after] of cases) {
    for (const eol of ["\n", "\r\n"]) {
      const text = (yaml: string) => `---\n${yaml}---${body}`.replaceAll("\n", eol);
      assert.equal(withOwnKeys(text(before), "SKILL.md", keys), text(after));
      assert.equal(withOwnKeys(text(after), "SKILL.md", keys), text(after), "a second time changes nothing");
    }
  }
  for (const bad of ["no frontmatter\n", "---\nname: [\n---\n", "---\nname: x\nmetadata: a text\n---\n"]) assert.throws(() => withOwnKeys(bad, "SKILL.md", keys), (error: { code?: string }) => error.code === "INPUT_INVALID");
});

test("unifiedDiff reads as Git's own, with three lines around each change", async (context) => {
  const folder = await temp(context);
  const lines = Array.from({ length: 30 }, (_, index) => `line ${index + 1}`);
  const after = [...lines.slice(0, 4), "changed", ...lines.slice(5, 20), "added", ...lines.slice(20, 29)];
  await writeFile(join(folder, "a"), `${lines.join("\n")}\n`);
  await writeFile(join(folder, "b"), `${after.join("\n")}\n`);
  const expected = await exec("git", ["diff", "--no-index", "--no-color", "-U3", "a", "b"], { cwd: folder }).then((out) => out.stdout, (error) => String(error.stdout));
  const hunks = expected.slice(expected.indexOf("@@")).trimEnd().replace(/^(@@ .* @@).*$/gm, "$1");
  assert.equal(unifiedDiff(`${lines.join("\n")}\n`, `${after.join("\n")}\n`), hunks);
});

async function packageAtTag(context: TestContext, tag: string): Promise<string | null> {
  const repo = join(import.meta.dirname, "..");
  try { await exec("git", ["rev-parse", "--verify", "--quiet", `${tag}^{commit}`], { cwd: repo }); } catch { return null; }
  const folder = await temp(context, "skills-tag-");
  const archive = join(await temp(context, "skills-tar-"), "package.tar");
  await exec("git", ["archive", "--output", archive, tag, "package.json", ".agents/skills", "templates"], { cwd: repo });
  await exec("tar", ["-xf", archive], { cwd: folder });
  const manifest = JSON.parse(await readFile(join(folder, "package.json"), "utf8"));
  await writeFile(join(folder, "package.json"), `${JSON.stringify({ ...manifest, name: PACKAGE })}\n`);
  return folder;
}

test("an upgrade from 0.20.0's own template with an edited skill stops before it writes, and goes on after your answer", async (context) => {
  const released = await packageAtTag(context, "v0.20.0");
  if (released === null) { context.skip("the v0.20.0 tag isn't fetched here; CI fetches it"); return; }
  const home = await temp(context);
  const brain = await initBrain(context, released, home);
  const next = await temp(context, "skills-next-");
  await cp(released, next, { recursive: true });
  await cp(join(import.meta.dirname, "..", "templates"), join(next, "templates"), { recursive: true });
  await writeFile(join(next, "package.json"), `${JSON.stringify({ name: "sentina-pcs", version: "0.21.0" })}\n`);
  const snapshot = JSON.parse(await readFile(join(next, ".agents/skills/snapshot.json"), "utf8"));
  await writeFile(join(next, ".agents/skills/brain-catch-up/SKILL.md"), `${await readFile(join(next, ".agents/skills/brain-catch-up/SKILL.md"), "utf8")}A newer line.\n`);
  const targets = new Map(snapshot.skills.map((skill: { name: string; targets: string[] }) => [skill.name, skill.targets]));
  await writeFile(join(next, ".agents/skills/snapshot.json"), serializeManifest(buildManifest(join(next, ".agents/skills"), { ...FORK_META("1.16.0"), cli: ">=0.21.0-0 <0.22.0", targets: (name) => targets.get(name) as string[] })));

  const skill = join(brain, ".agents/skills/brain-catch-up/SKILL.md");
  const mine = `${await readFile(skill, "utf8")}My own line.\n`;
  await writeFile(skill, mine);
  await git(brain, ["commit", "-qam", "my edit"]);
  const state = async () => [await git(brain, ["rev-parse", "HEAD"]), await git(brain, ["ls-files", "-s"]), await git(brain, ["status", "--porcelain", "--ignored"])];
  const before = await state();
  const upgrade = () => run(["upgrade", "--brain", brain, "--now", NOW, "--json"], { product: next, home });
  const stopped = await upgrade();
  assert.equal(stopped.json.error?.code, "UPGRADE_NEEDS_YOU", stopped.stdout);
  assert.deepEqual(items(stopped), [["edited", "brain-catch-up", [".agents/skills/brain-catch-up/SKILL.md"]]]);
  assert.deepEqual(await state(), before);
  assert.equal((await run(["skills", "own", "brain-catch-up", "--brain", brain, "--json"], { product: next, home })).code, 0);
  await git(brain, ["add", "--all"]);
  await git(brain, ["commit", "-q", "-m", "my own version"]);
  const upgraded = await upgrade();
  assert.equal(upgraded.code, 0, upgraded.stdout);
  assert.deepEqual(upgraded.json.data.skills.yours, [{ name: "brain-catch-up", baseline: snapshot.version, to: "1.16.0", changed: ["SKILL.md"], replaced_by: null }]);
  for (const tree of TREES) assert.equal(withoutKeys(await readFile(join(brain, tree, "brain-catch-up/SKILL.md"), "utf8")), mine);
  assert.equal(upgraded.json.data.lint.errors, 0);
});
