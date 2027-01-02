import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { OLD_PRODUCT, PRODUCT } from "../src/lib/product-name.ts";
import { computeIntegrity } from "../src/lib/skills-snapshot.ts";
import { brain, brainOnPath, initCopy, testPackageRoot } from "./helpers.ts";
import { changedPaths, treeDigest } from "./linked-block-fixture.ts";

const NOW = "2026-12-03T10:22:00Z";
const START = /<!-- ultimate-brain:rules:start[^>]*-->/;
const END = "<!-- ultimate-brain:rules:end -->";
const exec = promisify(execFile);

async function freshBrain(context: TestContext): Promise<{ root: string; target: string }> {
  const root = await mkdtemp(join(tmpdir(), "brain-upgrade-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const target = join(root, "brain");
  const init = await initCopy(target, { now: NOW });
  assert.equal(init.code, 0, init.stderr);
  return { root, target };
}

async function git(root: string, args: string[]): Promise<string> { return (await exec("git", args, { cwd: root })).stdout; }
async function gitBrain(root: string): Promise<void> {
  await git(root, ["init"]); await git(root, ["config", "user.name", "Test"]); await git(root, ["config", "user.email", "test@example.test"]); await git(root, ["add", "."]); await git(root, ["commit", "-m", "init"]);
}

async function package026(root: string): Promise<string> {
  const pkg = join(root, "package");
  await cp(await testPackageRoot(), pkg, { recursive: true });
  const packageJson = join(pkg, "package.json");
  await writeFile(packageJson, JSON.stringify({ ...JSON.parse(await readFile(packageJson, "utf8")), version: "0.26.0" }));
  const snapshot = join(pkg, ".agents", "skills", "snapshot.json");
  const manifest = JSON.parse(await readFile(snapshot, "utf8"));
  await writeFile(snapshot, JSON.stringify({ ...manifest, version: "9.0.0", integrity: computeIntegrity(manifest.skills), cli: ">=0.26.0-0 <0.27.0" }));
  return pkg;
}

async function setLanguage(target: string, language: string): Promise<void> {
  const config = join(target, "brain.json");
  const value = JSON.parse(await readFile(config, "utf8"));
  await writeFile(config, JSON.stringify({ ...value, settings: { ...value.settings, language } }));
}

async function setInstalledBy(target: string, version: string): Promise<void> {
  const pin = join(target, "skills.lock.json");
  await writeFile(pin, JSON.stringify({ ...JSON.parse(await readFile(pin, "utf8")), installed_by: version }));
}

async function loseRecord(target: string, how: "missing" | "damaged"): Promise<void> {
  const pin = join(target, "skills.lock.json");
  await (how === "missing" ? rm(pin) : writeFile(pin, "{ \"installed_by\": \"0.25.0\""));
}

async function commit(target: string, message: string): Promise<void> {
  await git(target, ["add", "--all"]);
  await git(target, ["commit", "--allow-empty", "-m", message]);
}

const TWO_STEPS = { en: /First install sentina-pcs@0\.25\.0 .*Then install sentina-pcs@0\.26\.0/, es: /Primero instala sentina-pcs@0\.25\.0 .*Después instala sentina-pcs@0\.26\.0/ } as const;

async function refusedUnchanged(target: string, pkg: string, installedBy: string | null, args: readonly string[] = ["upgrade"]): Promise<void> {
  const before = await treeDigest(target);
  const result = await brain([...args, "--brain", target, "--json"], target, pkg);
  assert.equal(result.json.error?.code, "BRAIN_VERSION_UNSUPPORTED", result.stdout);
  assert.equal(result.json.error.details.installed_by, installedBy);
  const { settings } = JSON.parse(await readFile(join(target, "brain.json"), "utf8"));
  assert.match(result.json.error.message, TWO_STEPS[(settings?.language ?? "en") as "en" | "es"]);
  assert.deepEqual(changedPaths(before, await treeDigest(target)), []);
}

for (const how of ["missing", "damaged"] as const) {
  test(`a ${how} version record is read from the Git history: 0.25.0 goes on, 0.24.0 and none are refused in both languages`, async (context) => {
    const { root, target } = await freshBrain(context);
    const pkg = await package026(root);
    for (const language of ["en", "es"]) {
      await setLanguage(target, language);
      await rm(join(target, ".git"), { recursive: true, force: true });
      const good = await readFile(join(target, "skills.lock.json"));
      await loseRecord(target, how);
      await refusedUnchanged(target, pkg, null);
      await refusedUnchanged(target, pkg, null, ["upgrade", "--dry-run"]);
      const status = await brain(["status", "--brain", target, "--json"], root, pkg);
      assert.deepEqual([status.code, status.json.data?.skills.state], [0, how === "missing" ? "unpinned" : "invalid"], status.stdout);
      await git(target, ["init"]);
      await git(target, ["config", "user.name", "Test"]);
      await git(target, ["config", "user.email", "test@example.test"]);
      await refusedUnchanged(target, pkg, null);
      await commit(target, "upgrade: ultimate brain 0.25.0, skills ultimate-brain-skills 1.0.0");
      await refusedUnchanged(target, pkg, null);

      await writeFile(join(target, "skills.lock.json"), good);
      await setInstalledBy(target, "0.24.0");
      await commit(target, "init: ultimate brain (schema v1)");
      await loseRecord(target, how);
      await refusedUnchanged(target, pkg, "0.24.0");
      await refusedUnchanged(target, pkg, "0.24.0", ["status"]);
      await commit(target, "upgrade: ultimate brain 0.25.0, skills ultimate-brain-skills 1.0.0");
      await refusedUnchanged(target, pkg, "0.24.0", ["upgrade", "--dry-run"]);
      await writeFile(join(target, "skills.lock.json"), good);
    }

    await setInstalledBy(target, "0.25.0");
    await commit(target, "my own words");
    await loseRecord(target, how);
    await commit(target, "notes");
    const upgraded = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root, pkg);
    assert.equal(upgraded.code, 0, upgraded.stdout + upgraded.stderr);
    assert.equal(JSON.parse(await readFile(join(target, "skills.lock.json"), "utf8")).installed_by, "0.26.0");
  });
}

test("the end-to-end check's reference brain has its version in its history, so 0.26.0 upgrades it", async (context) => {
  const { root, target } = await freshBrain(context);
  const pkg = await package026(root);
  await rm(join(target, "skills.lock.json"));
  await git(target, ["init"]);
  await git(target, ["config", "user.name", "Test"]);
  await git(target, ["config", "user.email", "test@example.test"]);
  const { leaveVersionInHistory } = await import(new URL("../eval/e2e/lib/own-skill.mjs", import.meta.url).href) as { leaveVersionInHistory: (world: object) => void };
  leaveVersionInHistory({ brain: target, skills: join(pkg, ".agents", "skills"), git: (cwd: string, args: string[]) => execFileSync("git", args, { cwd }) });
  await commit(target, "reference brain");
  assert.equal(existsSync(join(target, "skills.lock.json")), false);
  const upgraded = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root, pkg);
  assert.equal(upgraded.code, 0, upgraded.stdout + upgraded.stderr);
  assert.equal(JSON.parse(await readFile(join(target, "skills.lock.json"), "utf8")).installed_by, "0.26.0");
});

test("a lost version record gives the version a reverted upgrade went back to, and a history Git can't read is refused", async (context) => {
  const { root, target } = await freshBrain(context);
  const pkg = await package026(root);
  await setInstalledBy(target, "0.24.0");
  await gitBrain(target);
  await setInstalledBy(target, "0.25.0");
  await commit(target, "upgrade: ultimate brain 0.25.0, skills ultimate-brain-skills 1.0.0");
  await git(target, ["revert", "--no-edit", "HEAD"]);
  await loseRecord(target, "missing");
  await refusedUnchanged(target, pkg, "0.24.0");
  await git(target, ["checkout", "--", "skills.lock.json"]);
  await setInstalledBy(target, "0.25.0");
  await commit(target, "upgrade: ultimate brain 0.25.0, skills ultimate-brain-skills 1.0.0");
  await loseRecord(target, "missing");
  await writeFile(join(target, ".git", "HEAD"), "damaged\n");
  await refusedUnchanged(target, pkg, null);
});

test("a brain of 0.24.0 is refused before one byte of it changes, with the two steps in its language", async (context) => {
  const { root, target } = await freshBrain(context);
  await gitBrain(target);
  const pkg = await package026(root);
  await setInstalledBy(target, "0.24.0");
  for (const language of ["en", "es"]) {
    await setLanguage(target, language);
    const before = await treeDigest(target);
    for (const args of [["status"], ["upgrade", "--dry-run"], ["upgrade"]]) {
      const result = await brain([...args, "--brain", target, "--json"], root, pkg);
      assert.equal(result.json.error?.code, "BRAIN_VERSION_UNSUPPORTED", result.stdout);
      assert.match(result.json.error.message, language === "es" ? /Primero instala/ : /First install/);
      assert.match(result.json.error.message, /sentina-pcs@0\.25\.0.*brain upgrade.*sentina-pcs@0\.26\.0.*brain upgrade/);
      assert.deepEqual(changedPaths(before, await treeDigest(target)), [], `${language}: ${args.join(" ")}`);
    }
  }
  await writeFile(join(target, "brain.json"), "{");
  const before = await treeDigest(target);
  const damaged = await brain(["upgrade", "--brain", target, "--json"], root, pkg);
  assert.equal(damaged.json.error?.code, "BRAIN_VERSION_UNSUPPORTED", damaged.stdout);
  assert.deepEqual(changedPaths(before, await treeDigest(target)), []);
});

test("a brain of 0.25.0 opens and upgrades, and keeps what the user wrote", async (context) => {
  const { root, target } = await freshBrain(context);
  await setInstalledBy(target, "0.25.0");
  const agents = join(target, "AGENTS.md");
  const mine = "- Summarise meetings in three bullets";
  await writeFile(agents, `${(await readFile(agents, "utf8")).replace(START, "<!-- ultimate-brain:rules:start v0 -->")}\n${mine}\n`);
  await mkdir(join(target, "packs"), { recursive: true });
  await writeFile(join(target, "packs", "chatgpt.md"), "# My context\n");
  await gitBrain(target);
  const pkg = await package026(root);
  const opened = await brain(["status", "--brain", target, "--json"], root, pkg);
  assert.equal(opened.json.ok, true, opened.stdout);
  const upgraded = await brain(["upgrade", "--brain", target, "--json"], root, pkg);
  assert.equal(upgraded.code, 0, upgraded.stdout);
  assert.equal(JSON.parse(await readFile(join(target, "skills.lock.json"), "utf8")).installed_by, "0.26.0");
  const text = await readFile(agents, "utf8");
  assert.ok(text.includes(mine));
  assert.doesNotMatch(text, /rules:start v0/);
  assert.equal(await readFile(join(target, "packs", "chatgpt.md"), "utf8"), "# My context\n");
  assert.equal(await git(target, ["status", "--short", "--untracked-files=all"]), "");
});

test("captures of the extension that still wait stop the upgrade in the brain's language, untouched; once they are taken in it goes through", async (context) => {
  const { root, target } = await freshBrain(context);
  const drop = join(root, "drop");
  const queue = join(drop, "claude-desktop");
  await mkdir(queue, { recursive: true });
  const agents = join(target, "AGENTS.md");
  await writeFile(agents, `${(await readFile(agents, "utf8")).replace(START, "<!-- ultimate-brain:rules:start v0 -->")}\nDrop folder: ${drop}\n`);
  await gitBrain(target);
  const capture = join(queue, "capture-0123456789abcdef.md");
  await writeFile(capture, "A synthetic conversation.\n");
  const refused = async (said: RegExp) => {
    const before = await treeDigest(root);
    for (const args of [[], ["--dry-run"]]) {
      const result = await brain(["upgrade", ...args, "--brain", target, "--json"], root);
      assert.equal(result.json.error?.code, "DESKTOP_CAPTURES_PENDING", result.stdout);
      assert.match(result.json.error.message, said);
    }
    assert.deepEqual(changedPaths(before, await treeDigest(root)), []);
  };
  await refused(/^Claude Desktop captures are still waiting\./);
  const config = await readFile(join(target, "brain.json"), "utf8");
  await setLanguage(target, "es");
  await refused(/^Hay capturas de Claude Desktop pendientes\./);
  await writeFile(join(target, "brain.json"), config);

  await mkdir(join(drop, "processed"));
  await rename(capture, join(drop, "processed", "capture-0123456789abcdef.md"));
  await rm(queue, { recursive: true });
  await writeFile(queue, "a file where the folder was");
  await refused(/^The Claude Desktop capture folder could not be read\./);
  await rm(queue);

  const clear = await brain(["upgrade", "--brain", target, "--json"], root);
  assert.equal(clear.code, 0, clear.stdout);
  assert.doesNotMatch(await readFile(agents, "utf8"), /rules:start v0/);
});

test("the keys that Notion migrations 0005 and 0009 store become today's: references is documents, and concepts goes (0049, 0071)", async (context) => {
  const { root, target } = await freshBrain(context);
  const configPath = join(target, "brain.json");
  const upgradedFrom = async (databases: Record<string, string>) => {
    const config = JSON.parse(await readFile(configPath, "utf8"));
    await writeFile(configPath, `${JSON.stringify({ ...config, notion: { ...config.notion, databases } }, null, 2)}\n`);
    const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
    assert.equal(run.code, 0, run.stdout);
    return { now: JSON.parse(await readFile(configPath, "utf8")).notion.databases, written: run.json.data.files.some((file: { path: string }) => file.path === "brain.json") };
  };
  assert.deepEqual(await upgradedFrom({ projects: "projects-id", references: "refs-id", concepts: "concepts-id", inbox: "inbox-id" }), { now: { projects: "projects-id", documents: "refs-id", inbox: "inbox-id" }, written: true });
  assert.deepEqual(await upgradedFrom({ documents: "", references: "refs-id" }), { now: { documents: "refs-id" }, written: true });
  assert.deepEqual(await upgradedFrom({ documents: "docs-id", references: "refs-id" }), { now: { documents: "docs-id" }, written: true });
  assert.deepEqual(await upgradedFrom({ documents: "docs-id" }), { now: { documents: "docs-id" }, written: false });
});

test("upgrade restores product-owned files and keeps everything the user wrote", async (context) => {
  const { root, target } = await freshBrain(context);
  const agentsPath = join(target, "AGENTS.md");
  const shipped = await readFile(agentsPath, "utf8");
  const productBlock = shipped.slice(shipped.search(START), shipped.indexOf(END) + END.length);
  await writeFile(agentsPath, `${shipped.replace(productBlock, "<!-- ultimate-brain:rules:start v0 -->\nold rules\n<!-- ultimate-brain:rules:end -->")}\nCall Mike "Michael Chen".\n`);
  await rm(join(target, ".agents/skills/brain-ingest/SKILL.md"));
  await writeFile(join(target, ".agents/skills/brain-ingest/references/desktop.ini"), "left by the file manager\n");
  await mkdir(join(target, ".agents/skills/my-skill"), { recursive: true });
  await writeFile(join(target, ".agents/skills/my-skill/SKILL.md"), "mine\n");

  const dry = await brain(["upgrade", "--brain", target, "--dry-run", "--now", NOW, "--json"], root);
  assert.equal(dry.code, 0, dry.stdout);
  assert.deepEqual(dry.json.data.files, [
    { path: ".agents/skills/brain-ingest/SKILL.md", action: "created" },
    { path: ".agents/skills/brain-ingest/references/desktop.ini", action: "removed" },
    { path: "AGENTS.md", action: "updated" },
  ]);
  assert.ok(!existsSync(join(target, ".agents/skills/brain-ingest/SKILL.md")));

  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.files, dry.json.data.files);
  const agents = await readFile(agentsPath, "utf8");
  assert.ok(agents.includes(productBlock));
  assert.ok(agents.endsWith(`\nCall Mike "Michael Chen".\n`));
  assert.match(await readFile(join(target, ".agents/skills/brain-ingest/SKILL.md"), "utf8"), /^---\nname: brain-ingest\n/);
  await assert.rejects(readFile(join(target, ".agents/skills/brain-ingest/references/desktop.ini")));
  assert.equal(await readFile(join(target, ".agents/skills/my-skill/SKILL.md"), "utf8"), "mine\n");
  assert.match(await readFile(join(target, "log/2026-12.md"), "utf8"), /upgrade - "[^"]+" files=3\n$/);

  const again = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.deepEqual(again.json.data.files, []);
  assert.ok(again.json.data.unchanged > 0);
});

const SEARCH_RULE_0_18 = "Search with `brain query --candidates`, then again in other words, before saying the brain has no note on something (it ranks titles, summaries and aliases, so there is no need to open `index.md`).";
const SEARCH_RULE = "Search with `brain query --candidates` and `brain recall --search` (the user's memories), then again in other words, before saying the brain has nothing on something.";

test("the rules block names brain recall --search before claiming absence, and upgrade writes it over the 0.18.0 rule", async (context) => {
  const { root, target } = await freshBrain(context);
  const agentsPath = join(target, "AGENTS.md");
  const shipped = await readFile(agentsPath, "utf8");
  const block = shipped.slice(shipped.search(START), shipped.indexOf(END) + END.length);
  assert.ok(block.includes(`6. **Say how sure you are.** ${SEARCH_RULE}`), "the shipped rules block holds the new search rule");
  assert.ok(!shipped.includes(SEARCH_RULE_0_18));

  await writeFile(agentsPath, shipped.replace(SEARCH_RULE, SEARCH_RULE_0_18));
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.files, [{ path: "AGENTS.md", action: "updated" }]);
  assert.equal(await readFile(agentsPath, "utf8"), shipped);
});

const FACTS_RC_1 = "- `facts` holds current values; `timeline` holds their history with an `assessment` each.\n";
const FACTS = "- `facts` holds current values; `timeline` holds their history with an `assessment` each. For a date, budget, owner or other key fact, read the note of the project, person or org it belongs to, whether or not the search returned it: its `facts` and `timeline` say whether the value is current or `contested`.\n";

test("Reading notes sends a fact question to its project, person or org note, and upgrade writes it over the rc.1 line", async (context) => {
  const { root, target } = await freshBrain(context);
  const agentsPath = join(target, "AGENTS.md");
  const shipped = await readFile(agentsPath, "utf8");
  const block = shipped.slice(shipped.search(START), shipped.indexOf(END) + END.length);
  assert.ok(block.includes(FACTS), "the shipped rules block holds the new line");

  await writeFile(agentsPath, shipped.replace(FACTS, FACTS_RC_1));
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.files, [{ path: "AGENTS.md", action: "updated" }]);
  assert.equal(await readFile(agentsPath, "utf8"), shipped);
});

test("a new brain's My rules says what goes there and that a scheduled run follows it, and upgrade leaves an older brain's section byte for byte", async (context) => {
  const { root, target } = await freshBrain(context);
  const agentsPath = join(target, "AGENTS.md");
  const shipped = await readFile(agentsPath, "utf8");
  const seeded = shipped.slice(shipped.indexOf("\n## My rules\n"));
  assert.match(seeded, /What goes here: how you want your brain to work, one rule per line/);
  assert.match(seeded, /Every session in this folder follows these rules, and so does every scheduled run\./);
  const listed = await brain(["recall", "--list", "--brain", target, "--json"], root);
  assert.deepEqual(listed.json.data.rules, [], "the section's comment is no rule");

  const mine = "\n## My rules\n\n<!-- Yours. Upgrades never touch anything below this line. -->\n\nDrop folder: ~/Documents/acme-dropbox/\n- Keep minutes under one page.\n\n## Notes to self\n\n  odd   spacing stays\n";
  const oldBlock = "<!-- ultimate-brain:rules:start v0 -->\nold rules\n<!-- ultimate-brain:rules:end -->";
  await writeFile(agentsPath, shipped.slice(0, shipped.search(START)) + oldBlock + "\n" + mine);
  const dry = await brain(["upgrade", "--brain", target, "--dry-run", "--now", NOW, "--json"], root);
  assert.deepEqual(dry.json.data.files, [{ path: "AGENTS.md", action: "updated" }]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  const upgraded = await readFile(agentsPath, "utf8");
  assert.ok(!upgraded.includes("old rules"));
  assert.equal(upgraded.slice(upgraded.indexOf(END) + END.length), `\n${mine}`);
});

test("upgrade gives a brain of 0.24.0 the new name in the product's own files only, asks nothing, and keeps a line of the user's with the old name", async (context) => {
  const released = async (path: string) => (await exec("git", ["show", `v0.24.0:templates/brain/${path}`], { cwd: join(import.meta.dirname, "..") })).stdout.replaceAll("\r\n", "\n");
  const files = ["AGENTS.md", ".agents/write-path.md"] as const;
  let old: string[];
  try { old = await Promise.all(files.map(released)); } catch { context.skip("v0.24.0 isn't fetched here; CI fetches the tags"); return; }
  const { root, target } = await freshBrain(context);
  const shipped = await Promise.all(files.map((path) => readFile(join(target, path), "utf8")));
  const mine = `\n- I still call it ${OLD_PRODUCT}, and its folder is ~/ultimate.\n`;
  for (const text of old) assert.ok(text.includes(OLD_PRODUCT));
  await writeFile(join(target, files[0]), old[0]! + mine);
  await writeFile(join(target, files[1]), old[1]!);

  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.files, [{ path: files[1], action: "updated" }, { path: files[0], action: "updated" }]);
  const agents = await readFile(join(target, files[0]), "utf8");
  const ownFrom = (text: string) => text.slice(text.indexOf(END));
  assert.equal(ownFrom(agents), ownFrom(old[0]! + mine), "what follows the product's block, byte for byte");
  assert.equal(agents.slice(0, agents.indexOf(END)), shipped[0]!.slice(0, shipped[0]!.indexOf(END)));
  assert.ok(agents.slice(0, agents.indexOf(END)).includes(PRODUCT) && !agents.slice(0, agents.indexOf(END)).includes(OLD_PRODUCT));
  assert.equal(await readFile(join(target, files[1]), "utf8"), shipped[1]);
  assert.deepEqual((await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root)).json.data.files, []);
});

test("upgrade leaves an AGENTS.md without its markers alone and warns", async (context) => {
  const { root, target } = await freshBrain(context);
  await writeFile(join(target, "AGENTS.md"), "My own rules only.\n");
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.files, [{ path: "AGENTS.md", action: "skipped" }]);
  assert.ok(run.json.warnings.some((warning: { code: string }) => warning.code === "AGENTS_BLOCK_NOT_FOUND"));
  assert.equal(await readFile(join(target, "AGENTS.md"), "utf8"), "My own rules only.\n");
});

test("upgrade refuses symbolic links and wrong file types before writing anything", async (context) => {
  const { root, target } = await freshBrain(context);
  const outside = join(root, "outside");
  await mkdir(outside, { recursive: true });
  await writeFile(join(outside, "precious.md"), "keep me\n");
  const stale = join(target, ".agents/skills/brain-ingest/SKILL.md");
  await writeFile(stale, "old skill\n");
  const refuse = async (label: string) => {
    const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
    assert.equal(run.code, 5, `${label}: ${run.stdout}`);
    assert.equal(run.json.error.code, "OUTSIDE_ROOT", label);
    assert.equal(await readFile(stale, "utf8"), "old skill\n", label);
    assert.equal(await readFile(join(outside, "precious.md"), "utf8"), "keep me\n", label);
  };

  await rm(join(target, ".agents/skills/brain-query"), { recursive: true });
  await symlink(outside, join(target, ".agents/skills/brain-query"));
  await refuse("skill folder link");
  await rm(join(target, ".agents/skills/brain-query"));
  await writeFile(join(target, ".agents/skills/brain-query"), "not a folder\n");
  await refuse("file instead of folder");
  await rm(join(target, ".agents/skills/brain-query"));
  await rename(join(target, ".agents/skills"), join(root, "skills-copy"));
  await symlink(join(root, "skills-copy"), join(target, ".agents/skills"));
  await refuse("skills folder link");
});

test("upgrade leaves a CLAUDE.md that links to AGENTS.md alone", async (context) => {
  const { root, target } = await freshBrain(context);
  await rm(join(target, "CLAUDE.md"));
  await symlink("AGENTS.md", join(target, "CLAUDE.md"));
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.files, []);
});

test("upgrade dry-run lints the product files it plans to repair", async (context) => {
  const { root, target } = await freshBrain(context);
  await rm(join(target, ".agents/skills/brain-query/SKILL.md"));
  const run = await brain(["upgrade", "--brain", target, "--dry-run", "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.equal(run.json.data.lint.errors, 0, JSON.stringify(run.json.data.lint));
});

test("upgrade refuses UNRELEASED_BUILD without writing", async (context) => {
  const { root, target } = await freshBrain(context);
  const before = await readFile(join(target, "AGENTS.md"), "utf8");
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root, join(import.meta.dirname, ".."), true);
  assert.equal(run.json.error.code, "UNRELEASED_BUILD");
  assert.equal(await readFile(join(target, "AGENTS.md"), "utf8"), before);
});

test("upgrade reports BRAIN_DIRTY and dry-run dirty", async (context) => {
  const { root, target } = await freshBrain(context); await gitBrain(target); const stale = join(target, ".gitattributes"); await writeFile(stale, "*.png binary\n");
  const blocked = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(blocked.json.error.code, "BRAIN_DIRTY");
  assert.deepEqual(blocked.json.error.details.conflicts.map((conflict: { path: string; reason: string }) => [conflict.path, conflict.reason]), [[".gitattributes", "changed"]]);
  assert.equal(await readFile(stale, "utf8"), "*.png binary\n");
  const dry = await brain(["upgrade", "--brain", target, "--dry-run", "--now", NOW, "--json"], root);
  assert.equal(dry.json.data.dirty, true); assert.equal(dry.json.data.would_refuse, "BRAIN_DIRTY"); assert.equal(dry.code, 1);
});

test("upgrade cleans settings and warns for invalid settings", async (context) => {
  const { root, target } = await freshBrain(context);
  await mkdir(join(target, ".claude"), { recursive: true });
  await writeFile(join(target, ".claude/settings.json"), '{\n  "other": true,\n  "enabledPlugins": {"ultimate-brain@ultimate-brain": true},\n  "extraKnownMarketplaces": {"ultimate-brain": true}\n}\n');
  const clean = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(clean.code, 0); assert.equal(await readFile(join(target, ".claude/settings.json"), "utf8"), '{\n  "other": true\n}\n');
  await writeFile(join(target, ".claude/settings.json"), "{bad\n");
  const invalid = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.ok(invalid.json.warnings.some((warning: { code: string }) => warning.code === "SETTINGS_UNPARSEABLE"));
  await writeFile(join(target, ".claude/settings.json"), '{"enabledPlugins":{"ultimate-brain@ultimate-brain":true}}\n');
  const empty = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.ok(empty.json.data.files.some((file: { path: string; action: string }) => file.path === ".claude/settings.json" && file.action === "removed"));
  await assert.rejects(readFile(join(target, ".claude/settings.json")));
});

test("upgrade warns and leaves an unreadable brain.json alone", async (context) => {
  const { root, target } = await freshBrain(context);
  const config = join(target, "brain.json");
  await writeFile(config, "{not json\n");
  const result = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(result.code, 0, result.stdout);
  assert.ok(result.json.warnings.some((warning: { code: string }) => warning.code === "BRAIN_JSON_UNPARSEABLE"));
  assert.equal(await readFile(config, "utf8"), "{not json\n");
});

test("upgrade warns PUSH_SKIPPED when no upstream exists", async (context) => {
  const { root, target } = await freshBrain(context); await gitBrain(target); await rm(join(target, ".agents/skills/brain-query/SKILL.md")); await git(target, ["add", "."]); await git(target, ["commit", "-m", "drift"]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.ok(run.json.data.commit); assert.ok(run.json.warnings.some((warning: { code: string }) => warning.code === "PUSH_SKIPPED"));
});

test("upgrade pushes its commit to a local bare remote", async (context) => {
  const { root, target } = await freshBrain(context); await gitBrain(target); const remote = join(root, "remote.git"); await exec("git", ["init", "--bare", remote]); await git(target, ["remote", "add", "origin", remote]); await git(target, ["push", "-u", "origin", "HEAD"]); await rm(join(target, ".agents/skills/brain-query/SKILL.md")); await git(target, ["add", "."]); await git(target, ["commit", "-m", "drift"]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root); assert.equal(run.json.data.pushed, true); assert.ok(run.json.data.commit); await git(root, ["--git-dir", remote, "cat-file", "-e", `${run.json.data.commit}^{commit}`]);
});

test("upgrade keeps its commit when push fails", async (context) => {
  const { root, target } = await freshBrain(context); await gitBrain(target); await git(target, ["remote", "add", "origin", "file:///missing/remote.git"]);
  const branch = (await git(target, ["branch", "--show-current"])).trim(); await git(target, ["config", `branch.${branch}.remote`, "origin"]); await git(target, ["config", `branch.${branch}.merge`, `refs/heads/${branch}`]); await git(target, ["update-ref", `refs/remotes/origin/${branch}`, "HEAD"]); await rm(join(target, ".agents/skills/brain-query/SKILL.md")); await git(target, ["add", "."]); await git(target, ["commit", "-m", "drift"]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root); assert.equal(run.code, 0); assert.ok(run.json.data.commit); assert.ok(run.json.warnings.some((warning: { code: string }) => warning.code === "PUSH_FAILED"));
  const record = JSON.parse(await readFile(join(target, "_runs/push.json"), "utf8"));
  assert.deepEqual(record, { version: 1, at: NOW, commit: (await git(target, ["rev-parse", "HEAD"])).trim(), reason: "the push failed" });
  assert.equal((await git(target, ["status", "--porcelain", "--", "_runs"])).trim(), "", "the record is gitignored");
  assert.equal((await brain(["status", "--brain", target, "--now", NOW, "--json"], root)).json.data.backup.worst, "backup-push-failed");

  const savedPath = process.env.PATH; context.after(() => { process.env.PATH = savedPath; }); process.env.PATH = (await brainOnPath(root)).PATH;
  const remote = join(root, "remote.git"); await exec("git", ["init", "--bare", remote]); await git(target, ["remote", "set-url", "origin", remote]);
  await rm(join(target, ".gitattributes")); await git(target, ["add", "."]); await git(target, ["commit", "-m", "drift again"]);
  const again = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(again.json.data.pushed, true, again.stdout);
  assert.equal(existsSync(join(target, "_runs/push.json")), false, "a push that works removes the record");
});

test("upgrade refuses GIT_IDENTITY_MISSING before writing when Git has no identity, and the dry run reports it (0103)", async (context) => {
  const oldGlobal = process.env.GIT_CONFIG_GLOBAL; const oldNoSystem = process.env.GIT_CONFIG_NOSYSTEM;
  process.env.GIT_CONFIG_GLOBAL = "/dev/null"; process.env.GIT_CONFIG_NOSYSTEM = "1";
  context.after(() => { if (oldGlobal === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = oldGlobal; if (oldNoSystem === undefined) delete process.env.GIT_CONFIG_NOSYSTEM; else process.env.GIT_CONFIG_NOSYSTEM = oldNoSystem; });
  const { root, target } = await freshBrain(context); await git(target, ["init"]); await git(target, ["config", "user.useConfigOnly", "true"]); await git(target, ["add", "."]); await git(target, ["-c", "user.name=Bootstrap", "-c", "user.email=bootstrap@example.test", "commit", "-m", "init"]); await rm(join(target, ".agents/skills/brain-query/SKILL.md")); await git(target, ["add", "."]); await git(target, ["-c", "user.name=Bootstrap", "-c", "user.email=bootstrap@example.test", "commit", "-m", "drift"]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.json.error.code, "GIT_IDENTITY_MISSING", run.stdout); assert.equal(run.code, 3);
  assert.ok(!existsSync(join(target, ".agents/skills/brain-query/SKILL.md")));
  assert.equal(await git(target, ["status", "--porcelain"]), "");
  const dry = await brain(["upgrade", "--brain", target, "--now", NOW, "--dry-run", "--json"], root);
  assert.equal(dry.code, 1); assert.equal(dry.json.data.would_refuse, "GIT_IDENTITY_MISSING");
});

test("upgrade stages only its files and log", async (context) => {
  const { root, target } = await freshBrain(context); await gitBrain(target); await writeFile(join(target, "AGENTS.md"), "user rules\n"); await writeFile(join(target, "unrelated.txt"), "keep\n"); await rm(join(target, ".agents/skills/brain-query/SKILL.md")); await git(target, ["add", "."]); await git(target, ["commit", "-m", "drift and user files"]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root); const show = await git(target, ["show", "--name-only", "--format=", run.json.data.commit]); assert.ok(!show.includes("AGENTS.md") && !show.includes("unrelated.txt"));
});

const SETTINGS_PATH = ".claude/settings.json";
const SIGN_IN_RULES = ["Read(~/.ssh/**)", "Read(~/.aws/**)", "Read(~/.netrc)", "Read(~/.npmrc)", "Read(~/.claude/.credentials.json)", "Read(~/.codex/auth.json)", "Read(//**/.env)"];

async function brainBeforeSignInRules(context: TestContext, settings: string | null) {
  const { root, target } = await freshBrain(context);
  const configPath = join(target, "brain.json");
  const settingsPath = join(target, SETTINGS_PATH);
  const config = JSON.parse(await readFile(configPath, "utf8"));
  delete config.settings.sign_in_rules;
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
  if (settings === null) await rm(settingsPath);
  else await writeFile(settingsPath, settings);
  return {
    root, target, configPath, settingsPath,
    upgrade: async (...more: string[]) => (await brain(["upgrade", "--brain", target, "--now", NOW, "--json", ...more], root)).json,
    settings: async () => JSON.parse(await readFile(settingsPath, "utf8")),
    given: async () => JSON.parse(await readFile(configPath, "utf8")).settings.sign_in_rules,
  };
}

test("the shipped settings deny exactly the files 0153 §1 lists, turn Claude Code's own memory off, and set nothing else", async () => {
  assert.deepEqual(JSON.parse(await readFile(join(import.meta.dirname, "..", "templates/brain", SETTINGS_PATH), "utf8")), { autoMemoryEnabled: false, permissions: { deny: SIGN_IN_RULES } });
  const spec = await readFile(join(import.meta.dirname, "..", "spec/capture-and-review.md"), "utf8");
  assert.deepEqual([...spec.matchAll(/^\| `(Read\([^`]+\))` \|/gm)].map((match) => match[1]), SIGN_IN_RULES, "the contract's table");
});

test("upgrade writes the sign-in rules in a brain with no settings file, records them, and a second upgrade changes nothing", async (context) => {
  const old = await brainBeforeSignInRules(context, null);
  const dry = await old.upgrade("--dry-run");
  assert.deepEqual(dry.data.files, [{ path: SETTINGS_PATH, action: "created" }, { path: "brain.json", action: "updated" }]);
  assert.equal(existsSync(old.settingsPath), false);
  const run = await old.upgrade();
  assert.deepEqual(run.data.files, dry.data.files);
  assert.deepEqual(await old.settings(), { permissions: { deny: SIGN_IN_RULES } });
  assert.deepEqual(await old.given(), SIGN_IN_RULES);
  assert.equal(run.data.lint.errors, 0);
  assert.deepEqual((await old.upgrade()).data.files, []);
});

test("upgrade adds the sign-in rules after the user's own, keeps every other key in its order, and repeats none", async (context) => {
  const mine = {
    statusLine: { type: "command", command: "brain status-line" },
    permissions: { allow: ["Bash(brain query *)"], deny: ["Read(./private/**)", "Read(~/.netrc)"], ask: ["Bash(git push *)"] },
    enabledPlugins: { "ultimate-brain@ultimate-brain": true, "other@market": true },
    hooks: {},
  };
  const old = await brainBeforeSignInRules(context, JSON.stringify(mine));
  const run = await old.upgrade();
  assert.deepEqual(run.data.files, [{ path: SETTINGS_PATH, action: "updated" }, { path: "brain.json", action: "updated" }]);
  const after = await old.settings();
  assert.deepEqual(Object.keys(after), Object.keys(mine));
  assert.deepEqual(after, { ...mine, enabledPlugins: { "other@market": true }, permissions: { ...mine.permissions, deny: ["Read(./private/**)", "Read(~/.netrc)", ...SIGN_IN_RULES.filter((rule) => rule !== "Read(~/.netrc)")] } });
  assert.deepEqual(await old.given(), SIGN_IN_RULES, "a rule the file already had counts as given");
  assert.deepEqual((await old.upgrade()).data.files, []);
});

test("upgrade never puts back a sign-in rule the user removed, edited, or deleted with the file, in a new brain or an upgraded one", async (context) => {
  for (const upgradedFirst of [false, true]) {
    const old = upgradedFirst ? await brainBeforeSignInRules(context, "{}\n") : null;
    if (old !== null) await old.upgrade();
    const { root, target } = old ?? await freshBrain(context);
    const path = join(target, SETTINGS_PATH);
    const upgrade = async () => (await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root)).json.data.files;
    const changed = `${JSON.stringify({ permissions: { deny: ["Read(~/.ssh/id_*)", ...SIGN_IN_RULES.slice(1, -1)] } }, null, 2)}\n`;
    await writeFile(path, changed);
    assert.deepEqual(await upgrade(), []);
    assert.equal(await readFile(path, "utf8"), changed);
    await rm(path);
    assert.deepEqual(await upgrade(), []);
    assert.equal(existsSync(path), false);
  }
});

test("a rule a later release ships is added once, beside the ones the user kept", async (context) => {
  const old = await brainBeforeSignInRules(context, `${JSON.stringify({ permissions: { deny: ["Read(~/.aws/**)"] } })}\n`);
  const config = JSON.parse(await readFile(old.configPath, "utf8"));
  config.settings.sign_in_rules = SIGN_IN_RULES.slice(0, -1);
  await writeFile(old.configPath, `${JSON.stringify(config, null, 2)}\n`);
  await old.upgrade();
  assert.deepEqual((await old.settings()).permissions.deny, ["Read(~/.aws/**)", "Read(//**/.env)"]);
  assert.deepEqual(await old.given(), SIGN_IN_RULES);
});

test("upgrade leaves a settings file it can't add to as it is, says so, and adds the sign-in rules once it is fixed", async (context) => {
  for (const [text, problem] of [["{bad\n", /is not valid JSON/], ["[1]\n", /is not a JSON object/], ['{"permissions":[]}\n', /permissions that is not an object/], ['{"permissions":{"deny":"Read"}}\n', /deny that is not a list/]] as const) {
    const old = await brainBeforeSignInRules(context, text);
    const run = await old.upgrade();
    assert.deepEqual(run.data.files, [{ path: SETTINGS_PATH, action: "skipped" }], text);
    const warning = run.warnings.find((one: { code: string }) => one.code === "SETTINGS_UNPARSEABLE");
    assert.match(warning.message, problem);
    assert.match(warning.message, /sign-in files are not in it: fix the file, then run brain upgrade again/);
    assert.equal(await readFile(old.settingsPath, "utf8"), text);
    assert.equal(await old.given(), undefined);
    await writeFile(old.settingsPath, "{}\n");
    await old.upgrade();
    assert.deepEqual((await old.settings()).permissions.deny, SIGN_IN_RULES);
  }
});

test("with a brain.json that can't keep the record, upgrade adds no sign-in rule", async (context) => {
  const old = await brainBeforeSignInRules(context, "{}\n");
  await writeFile(old.configPath, "{bad\n");
  const run = await old.upgrade();
  assert.ok(run.data.files.every((file: { path: string }) => file.path !== SETTINGS_PATH), JSON.stringify(run.data.files));
  assert.equal(await readFile(old.settingsPath, "utf8"), "{}\n");
});

test("the settings file and its record are one commit, and an uncommitted edit of the file stops the upgrade", async (context) => {
  const old = await brainBeforeSignInRules(context, '{ "other": true }\n');
  const savedPath = process.env.PATH;
  context.after(() => { process.env.PATH = savedPath; });
  process.env.PATH = (await brainOnPath(old.root)).PATH;
  await gitBrain(old.target);
  await writeFile(old.settingsPath, '{ "other": false }\n');
  const blocked = await old.upgrade();
  assert.equal(blocked.error.code, "BRAIN_DIRTY");
  assert.deepEqual(blocked.error.details.conflicts.map((conflict: { path: string }) => conflict.path), [SETTINGS_PATH]);
  await git(old.target, ["commit", "-qam", "mine"]);
  await old.upgrade();
  assert.deepEqual((await git(old.target, ["show", "--name-only", "--format=", "HEAD"])).trim().split("\n"), [SETTINGS_PATH, "brain.json", "log/2026-12.md"]);
  await git(old.target, ["revert", "--no-edit", "HEAD"]);
  assert.deepEqual(await old.settings(), { other: false });
  const again = await old.upgrade();
  assert.equal(again.ok, true, JSON.stringify(again));
  assert.deepEqual(await old.settings(), { other: false, permissions: { deny: SIGN_IN_RULES } });
});

const MINE = { statusLine: { type: "command", command: "my-line" }, permissions: { allow: ["Bash(brain query *)"], deny: SIGN_IN_RULES }, hooks: {} };

async function brainWithSettings(context: TestContext, settings: string | null) {
  const { root, target } = await freshBrain(context);
  const path = join(target, SETTINGS_PATH);
  if (settings === null) await rm(path);
  else await writeFile(path, settings);
  const upgrade = async (...more: string[]) => (await brain(["upgrade", "--brain", target, "--now", NOW, "--json", ...more], root)).json;
  return { root, target, path, upgrade, settings: async () => JSON.parse(await readFile(path, "utf8")), config: () => readFile(join(target, "brain.json"), "utf8") };
}

test("a new brain has Claude Code's own memory off, and no upgrade asks about it", async (context) => {
  const { root, target } = await freshBrain(context);
  assert.equal(JSON.parse(await readFile(join(target, SETTINGS_PATH), "utf8")).autoMemoryEnabled, false);
  const run = (await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root)).json;
  assert.deepEqual([run.data.asks, run.data.files], [[], []]);
});

test("no upgrade turns edits in Notion on: a brain that never answered stays so, and an answer stays as it is (0191 §7)", async (context) => {
  const old = await brainWithSettings(context, null);
  const path = join(old.target, "brain.json");
  for (const answer of [undefined, false, true]) {
    const config = JSON.parse(await old.config());
    if (answer === undefined) delete config.settings.notion_edits;
    else config.settings.notion_edits = answer;
    await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
    await rm(join(old.target, ".agents/skills/brain-query/SKILL.md"));
    assert.ok((await old.upgrade()).data.files.length > 0);
    assert.equal(JSON.parse(await old.config()).settings.notion_edits, answer);
  }
});

const claudeMemoryIn = (project: { autoMemoryEnabled?: boolean }, user: { autoMemoryEnabled?: boolean }): boolean => project.autoMemoryEnabled ?? user.autoMemoryEnabled ?? true;
const upgradeLines = async (target: string) => (await readFile(join(target, `log/${NOW.slice(0, 7)}.md`), "utf8")).split("\n").filter((line) => line.includes(" upgrade - "));

async function askedBrain(context: TestContext) {
  const old = await brainWithSettings(context, JSON.stringify(MINE));
  const asked = await old.upgrade();
  assert.equal(asked.data.asks.length, 1);
  assert.equal(asked.data.asks[0].kind, "claude-memory");
  assert.match(asked.data.next[0], /^Claude Code also keeps a memory of its own in this folder.*--claude-memory off\..*--claude-memory keep\.$/);
  assert.match(asked.data.next.at(-1), /^Start fresh agent sessions/);
  assert.deepEqual([asked.data.files, await old.settings()], [[], MINE], "asking writes nothing");
  assert.equal((await old.upgrade()).data.asks.length, 1, "it is asked until it is answered");
  return old;
}

test("a yes turns Claude Code's own memory off in the brain, once, and keeps every other setting", async (context) => {
  const old = await askedBrain(context);
  const config = await old.config();
  const yes = await old.upgrade("--claude-memory", "off");
  assert.deepEqual([yes.data.asks, yes.data.files], [[], [{ path: SETTINGS_PATH, action: "updated" }]]);
  assert.deepEqual(await old.settings(), { ...MINE, autoMemoryEnabled: false });
  assert.deepEqual(Object.keys(await old.settings()), [...Object.keys(MINE), "autoMemoryEnabled"]);
  assert.match((await upgradeLines(old.target)).at(-1)!, / files=1 claude_memory=off$/);
  assert.equal(await old.config(), config, "brain.json is as it was, so 0.25.0 opens the brain");
  for (const more of [[], ["--claude-memory", "off"], ["--claude-memory", "keep"]]) {
    const again = await old.upgrade(...more);
    assert.deepEqual([again.data.asks, again.data.files], [[], []]);
  }
  assert.equal((await old.settings()).autoMemoryEnabled, false);
  await writeFile(old.path, JSON.stringify(MINE));
  assert.deepEqual((await old.upgrade()).data.asks, [], "a key taken out by hand asks nothing again");
});

test("a no leaves the settings file untouched, so memory turned off everywhere stays off, and it is never asked again, on another computer either", async (context) => {
  const old = await askedBrain(context);
  const savedPath = process.env.PATH;
  context.after(() => { process.env.PATH = savedPath; });
  process.env.PATH = (await brainOnPath(old.root)).PATH;
  await gitBrain(old.target);
  const [bytes, config] = [await readFile(old.path, "utf8"), await old.config()];
  const dry = await old.upgrade("--claude-memory", "keep", "--dry-run");
  assert.deepEqual([dry.data.asks, dry.data.commit], [[], null]);
  assert.equal((await old.upgrade()).data.asks.length, 1, "a dry run records nothing");

  const no = await old.upgrade("--claude-memory", "keep");
  assert.deepEqual([no.data.asks, no.data.files], [[], []]);
  assert.deepEqual([await readFile(old.path, "utf8"), await old.config()], [bytes, config]);
  assert.equal(claudeMemoryIn(await old.settings(), { autoMemoryEnabled: false }), false, "off everywhere stays off here");
  assert.equal(claudeMemoryIn(await old.settings(), {}), true, "on stays on");
  assert.match((await upgradeLines(old.target)).at(-1)!, / files=0 claude_memory=kept$/);
  assert.equal((await git(old.target, ["show", "--name-only", "--format=", "HEAD"])).trim(), `log/${NOW.slice(0, 7)}.md`);

  const head = await git(old.target, ["rev-parse", "HEAD"]);
  for (const more of [[], ["--claude-memory", "keep"]]) assert.deepEqual((await old.upgrade(...more)).data.asks, []);
  assert.equal(await git(old.target, ["rev-parse", "HEAD"]), head, "a second no writes nothing");

  const other = join(old.root, "other-computer");
  await git(old.root, ["clone", "-q", old.target, other]);
  assert.deepEqual((await brain(["upgrade", "--brain", other, "--now", NOW, "--dry-run", "--json"], old.root)).json.data.asks, []);

  await old.upgrade("--claude-memory", "off");
  assert.equal((await old.settings()).autoMemoryEnabled, false, "a changed mind can still turn it off");
});

test("the answer about Claude Code's memory makes a missing settings file, and leaves one it can't add to", async (context) => {
  const none = await brainWithSettings(context, null);
  assert.equal((await none.upgrade()).data.asks.length, 1);
  assert.deepEqual((await none.upgrade("--claude-memory", "off")).data.files, [{ path: SETTINGS_PATH, action: "created" }]);
  assert.deepEqual(await none.settings(), { autoMemoryEnabled: false });

  for (const text of ["{bad\n", "[1]\n"]) {
    const broken = await brainWithSettings(context, text);
    assert.deepEqual((await broken.upgrade()).data.asks, []);
    const run = await broken.upgrade("--claude-memory", "off");
    assert.deepEqual(run.data.files, [{ path: SETTINGS_PATH, action: "skipped" }]);
    assert.ok(run.warnings.some((one: { code: string }) => one.code === "SETTINGS_UNPARSEABLE"));
    assert.equal(await readFile(broken.path, "utf8"), text);
    await writeFile(broken.path, "{}\n");
    assert.equal((await broken.upgrade()).data.asks.length, 1, "an answer it couldn't write isn't recorded");
  }
  assert.equal((await none.upgrade("--claude-memory", "maybe")).error.code, "USAGE");
});
