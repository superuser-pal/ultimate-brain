import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { brain, brainOnPath, initCopy } from "./helpers.ts";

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

test("upgrade restores product-owned files and keeps everything the user wrote", async (context) => {
  const { root, target } = await freshBrain(context);
  const agentsPath = join(target, "AGENTS.md");
  const shipped = await readFile(agentsPath, "utf8");
  const productBlock = shipped.slice(shipped.search(START), shipped.indexOf(END) + END.length);
  await writeFile(agentsPath, `${shipped.replace(productBlock, "<!-- ultimate-brain:rules:start v0 -->\nold rules\n<!-- ultimate-brain:rules:end -->")}\nCall Mike "Michael Chen".\n`);
  await writeFile(join(target, ".agents/skills/brain-ingest/SKILL.md"), "old skill\n");
  await writeFile(join(target, ".agents/skills/brain-ingest/references/retired.md"), "no longer shipped\n");
  await mkdir(join(target, ".agents/skills/my-skill"), { recursive: true });
  await writeFile(join(target, ".agents/skills/my-skill/SKILL.md"), "mine\n");

  const dry = await brain(["upgrade", "--brain", target, "--dry-run", "--now", NOW, "--json"], root);
  assert.equal(dry.code, 0, dry.stdout);
  assert.deepEqual(dry.json.data.files, [
    { path: ".agents/skills/brain-ingest/SKILL.md", action: "updated" },
    { path: ".agents/skills/brain-ingest/references/retired.md", action: "removed" },
    { path: "AGENTS.md", action: "updated" },
  ]);
  assert.equal(await readFile(join(target, ".agents/skills/brain-ingest/SKILL.md"), "utf8"), "old skill\n");

  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.files, dry.json.data.files);
  const agents = await readFile(agentsPath, "utf8");
  assert.ok(agents.includes(productBlock));
  assert.ok(agents.endsWith(`\nCall Mike "Michael Chen".\n`));
  assert.notEqual(await readFile(join(target, ".agents/skills/brain-ingest/SKILL.md"), "utf8"), "old skill\n");
  await assert.rejects(readFile(join(target, ".agents/skills/brain-ingest/references/retired.md")));
  assert.equal(await readFile(join(target, ".agents/skills/my-skill/SKILL.md"), "utf8"), "mine\n");
  assert.match(await readFile(join(target, "log/2026-12.md"), "utf8"), /upgrade - "[^"]+" files=3\n$/);

  const again = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.deepEqual(again.json.data.files, []);
  assert.ok(again.json.data.unchanged > 0);
});

const RULE_2_0_18 = "Search with `brain query --candidates`, then again in other words, before saying the brain has no note on something (it ranks titles, summaries and aliases, so there is no need to open `index.md`).";
const RULE_2 = "Search with `brain query --candidates` (it ranks titles, summaries and aliases, so there is no need to open `index.md`) and `brain recall --search`, then again in other words, before saying the brain has nothing on something: `brain recall` searches the user's lessons (memories), which `--candidates` doesn't.";

test("rule 2 of the rules block names brain recall --search before claiming absence, and upgrade writes it over the 0.18.0 rule", async (context) => {
  const { root, target } = await freshBrain(context);
  const agentsPath = join(target, "AGENTS.md");
  const shipped = await readFile(agentsPath, "utf8");
  const block = shipped.slice(shipped.search(START), shipped.indexOf(END) + END.length);
  assert.ok(block.includes(`2. **Search before claiming absence or answering from memory.** ${RULE_2}`), "the shipped rules block holds the new rule 2");
  assert.ok(!shipped.includes(RULE_2_0_18));

  await writeFile(agentsPath, shipped.replace(RULE_2, RULE_2_0_18));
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
  await writeFile(join(target, ".agents/skills/brain-query/SKILL.md"), "drift\n");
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
  const { root, target } = await freshBrain(context); await gitBrain(target); const stale = join(target, ".agents/skills/brain-query/SKILL.md"); await writeFile(stale, "drift\n");
  const blocked = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(blocked.json.error.code, "BRAIN_DIRTY");
  assert.deepEqual(blocked.json.error.details.conflicts.map((conflict: { path: string; reason: string }) => [conflict.path, conflict.reason]), [[".agents/skills/brain-query/SKILL.md", "changed"]]);
  assert.equal(await readFile(stale, "utf8"), "drift\n");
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

test("upgrade renames references to documents and writes a modules block with every module on (0048, 0049)", async (context) => {
  const { root, target } = await freshBrain(context);
  const configPath = join(target, "brain.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  delete config.modules;
  config.notion.databases = { review: "review-id", references: "refs-id", inbox: "inbox-id" };
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  const upgraded = JSON.parse(await readFile(configPath, "utf8"));
  assert.deepEqual(upgraded.notion.databases, { review: "review-id", documents: "refs-id", inbox: "inbox-id" });
  assert.deepEqual(Object.keys(upgraded), ["schema_version", "owner", "budgets", "settings", "modules", "notion"]);
  assert.deepEqual(upgraded.modules, { domains: false, orgs: true, documents: true, reports: true, tasks: true, planning: true }, "no Knowledge module since 0.16.0 (0099)");

  upgraded.modules.reports = false;
  await writeFile(configPath, `${JSON.stringify(upgraded, null, 2)}\n`);
  const again = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(again.json.data.files.some((file: { path: string }) => file.path === "brain.json"), false);
  assert.equal(JSON.parse(await readFile(configPath, "utf8")).modules.reports, false);
});

test("upgrade keeps a configured Inbox id, replaces an empty one, and warns for broken brain.json", async (context) => {
  const { root, target } = await freshBrain(context);
  const configPath = join(target, "brain.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  config.notion.databases = { review: "review-id", capture_inbox: "capture-id", inbox: "inbox-id" };
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
  const retained = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(retained.code, 0, retained.stdout);
  let upgraded = JSON.parse(await readFile(configPath, "utf8"));
  assert.deepEqual(Object.keys(upgraded.notion.databases), ["review", "inbox"]);
  assert.equal(upgraded.notion.databases.inbox, "inbox-id");

  upgraded.notion.databases.capture_inbox = "capture-id";
  upgraded.notion.databases.inbox = "";
  await writeFile(configPath, `${JSON.stringify(upgraded, null, 2)}\n`);
  const replaced = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(replaced.code, 0, replaced.stdout);
  upgraded = JSON.parse(await readFile(configPath, "utf8"));
  assert.equal(upgraded.notion.databases.inbox, "capture-id");

  await writeFile(configPath, "{not json\n");
  const broken = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(broken.code, 0, broken.stdout);
  assert.ok(broken.json.warnings.some((warning: { code: string }) => warning.code === "BRAIN_JSON_UNPARSEABLE"));
  assert.ok(broken.json.data.files.some((file: { path: string; action: string }) => file.path === "brain.json" && file.action === "skipped"));
});

test("upgrade warns PUSH_SKIPPED when no upstream exists", async (context) => {
  const { root, target } = await freshBrain(context); await gitBrain(target); await writeFile(join(target, ".agents/skills/brain-query/SKILL.md"), "drift\n"); await git(target, ["add", "."]); await git(target, ["commit", "-m", "drift"]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.ok(run.json.data.commit); assert.ok(run.json.warnings.some((warning: { code: string }) => warning.code === "PUSH_SKIPPED"));
});

test("upgrade pushes its commit to a local bare remote", async (context) => {
  const { root, target } = await freshBrain(context); await gitBrain(target); const remote = join(root, "remote.git"); await exec("git", ["init", "--bare", remote]); await git(target, ["remote", "add", "origin", remote]); await git(target, ["push", "-u", "origin", "HEAD"]); await writeFile(join(target, ".agents/skills/brain-query/SKILL.md"), "drift\n"); await git(target, ["add", "."]); await git(target, ["commit", "-m", "drift"]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root); assert.equal(run.json.data.pushed, true); assert.ok(run.json.data.commit); await git(root, ["--git-dir", remote, "cat-file", "-e", `${run.json.data.commit}^{commit}`]);
});

test("upgrade keeps its commit when push fails", async (context) => {
  const { root, target } = await freshBrain(context); await gitBrain(target); await git(target, ["remote", "add", "origin", "file:///missing/remote.git"]);
  const branch = (await git(target, ["branch", "--show-current"])).trim(); await git(target, ["config", `branch.${branch}.remote`, "origin"]); await git(target, ["config", `branch.${branch}.merge`, `refs/heads/${branch}`]); await git(target, ["update-ref", `refs/remotes/origin/${branch}`, "HEAD"]); await writeFile(join(target, ".agents/skills/brain-query/SKILL.md"), "drift\n"); await git(target, ["add", "."]); await git(target, ["commit", "-m", "drift"]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root); assert.equal(run.code, 0); assert.ok(run.json.data.commit); assert.ok(run.json.warnings.some((warning: { code: string }) => warning.code === "PUSH_FAILED"));
  const record = JSON.parse(await readFile(join(target, "_runs/push.json"), "utf8"));
  assert.deepEqual(record, { version: 1, at: NOW, commit: (await git(target, ["rev-parse", "HEAD"])).trim(), reason: "the push failed" });
  assert.equal((await git(target, ["status", "--porcelain", "--", "_runs"])).trim(), "", "the record is gitignored");
  assert.equal((await brain(["status", "--brain", target, "--now", NOW, "--json"], root)).json.data.backup.worst, "backup-push-failed");

  const savedPath = process.env.PATH; context.after(() => { process.env.PATH = savedPath; }); process.env.PATH = (await brainOnPath(root)).PATH;
  const remote = join(root, "remote.git"); await exec("git", ["init", "--bare", remote]); await git(target, ["remote", "set-url", "origin", remote]);
  await writeFile(join(target, ".agents/skills/brain-query/SKILL.md"), "drift again\n"); await git(target, ["add", "."]); await git(target, ["commit", "-m", "drift again"]);
  const again = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(again.json.data.pushed, true, again.stdout);
  assert.equal(existsSync(join(target, "_runs/push.json")), false, "a push that works removes the record");
});

test("upgrade refuses GIT_IDENTITY_MISSING before writing when Git has no identity, and the dry run reports it (0103)", async (context) => {
  const oldGlobal = process.env.GIT_CONFIG_GLOBAL; const oldNoSystem = process.env.GIT_CONFIG_NOSYSTEM;
  process.env.GIT_CONFIG_GLOBAL = "/dev/null"; process.env.GIT_CONFIG_NOSYSTEM = "1";
  context.after(() => { if (oldGlobal === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = oldGlobal; if (oldNoSystem === undefined) delete process.env.GIT_CONFIG_NOSYSTEM; else process.env.GIT_CONFIG_NOSYSTEM = oldNoSystem; });
  const { root, target } = await freshBrain(context); await git(target, ["init"]); await git(target, ["config", "user.useConfigOnly", "true"]); await git(target, ["add", "."]); await git(target, ["-c", "user.name=Bootstrap", "-c", "user.email=bootstrap@example.test", "commit", "-m", "init"]); await writeFile(join(target, ".agents/skills/brain-query/SKILL.md"), "drift\n"); await git(target, ["add", "."]); await git(target, ["-c", "user.name=Bootstrap", "-c", "user.email=bootstrap@example.test", "commit", "-m", "drift"]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.json.error.code, "GIT_IDENTITY_MISSING", run.stdout); assert.equal(run.code, 3);
  assert.equal(await readFile(join(target, ".agents/skills/brain-query/SKILL.md"), "utf8"), "drift\n");
  assert.equal(await git(target, ["status", "--porcelain"]), "");
  const dry = await brain(["upgrade", "--brain", target, "--now", NOW, "--dry-run", "--json"], root);
  assert.equal(dry.code, 1); assert.equal(dry.json.data.would_refuse, "GIT_IDENTITY_MISSING");
});

test("upgrade stages only its files and log", async (context) => {
  const { root, target } = await freshBrain(context); await gitBrain(target); await writeFile(join(target, "AGENTS.md"), "user rules\n"); await writeFile(join(target, "unrelated.txt"), "keep\n"); await writeFile(join(target, ".agents/skills/brain-query/SKILL.md"), "drift\n"); await git(target, ["add", "."]); await git(target, ["commit", "-m", "drift and user files"]);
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

test("the shipped settings deny exactly the files 0153 §1 lists, and nothing else is set", async () => {
  assert.deepEqual(JSON.parse(await readFile(join(import.meta.dirname, "..", "templates/brain", SETTINGS_PATH), "utf8")), { permissions: { deny: SIGN_IN_RULES } });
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
