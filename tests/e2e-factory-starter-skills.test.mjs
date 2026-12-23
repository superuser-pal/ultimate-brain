import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { disableGitAutoMaintenance } from "./git-env.ts";
import { WORLD_DIR } from "../eval/memory-0.12/native/lib/world.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { LINK, SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";

const ROOT = join(import.meta.dirname, "..");
const CLI = join(ROOT, "src", "cli.ts");
const GIT = { GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@e2e.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@e2e.example", GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
disableGitAutoMaintenance();
const { files } = makeBrain({ anchor: "2026-12-01" });
const byId = (id) => scenarios().find((s) => s.id === id);
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const NEW_REPO = "kiln-tools";
const SESSION_REPO = "kiln-guide";
const PAGE = "f0000000-0000-4000-8000-000000000002";
const FACTORY_TASKS = { mode: "tracked-in-repo", source: { kind: "markdown", path: "TASKS.md", format: "pattern", pattern: "^### (?<id>[A-Z]+-\\d+) · (?<title>.+) · `(?<status>[^`]+)`$" }, status_map: { todo: "todo", "in progress": "in_progress", review: "review", done: "done", dropped: "dropped" } };

const gitIn = (dir, args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env: { ...process.env, ...GIT } }).trim();
const commitAll = (dir, message) => { gitIn(dir, ["add", "-A"]); gitIn(dir, ["commit", "-q", "--allow-empty", "-m", message]); };

function worldOf(context) {
  const home = mkdtempSync(join(tmpdir(), "ub-e2e-factory-"));
  context.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const root = join(home, WORLD_DIR);
  for (const [path, text] of files) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
  const world = { home, brain: join(root, "brain"), repos: join(root, "repos") };
  for (const dir of [world.brain, ...readdirSync(world.repos).map((r) => join(world.repos, r))]) { gitIn(dir, ["init", "-q", "-b", "main"]); commitAll(dir, "the reference brain"); }
  const pristine = notesOf(world.brain);
  const cli = (args) => {
    const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...args, "--brain", world.brain, "--json"], { encoding: "utf8", env: { ...process.env, ...GIT, UB_RUN_JOB: "", HOME: home, USERPROFILE: home } });
    let json = null;
    try { json = JSON.parse(r.stdout); } catch { json = null; }
    return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
  };
  const diff = () => diffNotes(pristine, notesOf(world.brain));
  const brainJson = () => JSON.parse(readFileSync(join(world.brain, "brain.json"), "utf8"));
  return { world, cli, diff, brainJson };
}

function startRepo(w, { starter = "factory", commit = true, publish = true } = {}) {
  const dir = join(w.world.repos, NEW_REPO);
  const tasks = starter === "factory" ? FACTORY_TASKS : { mode: "tracked-in-repo", source: { kind: "markdown", path: "TASKS.md", format: "checklist" } };
  const kit = { kit_version: 1, name: NEW_REPO, placement: { area: LINK.area }, knowledge: { patterns: ["decisions/**", "docs/**", "README.md"], never_read: [".env*", "secrets/**"] }, tasks, methodology: { summary: "Record decisions in decisions/ before acting on them; plans in docs/; tasks in TASKS.md." } };
  const input = join(w.world.home, "kit.json");
  const proposed = join(w.world.home, "kit-proposed.json");
  writeFileSync(input, JSON.stringify(kit));
  writeFileSync(proposed, JSON.stringify({ ...kit, starter: { name: starter, version: w.cli(["--version"]).json.data.version } }));
  const confirm = w.cli(["repo", "kit", "check", "--input", proposed]).json.data.confirm_sha256;
  assert.ok(w.cli(["repo", "new", "--path", dir, "--starter", starter, "--input", input, "--confirm", confirm]).json.ok);
  const { factory } = w.cli(["repo", "add", NEW_REPO, "--path", dir, "--kit"]).json.data;
  if (publish) {
    const config = w.brainJson();
    config.factories.find((f) => f.id === factory).notion = PAGE;
    writeFileSync(join(w.world.brain, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  }
  if (commit) commitAll(w.world.brain, `repo: link ${NEW_REPO}`);
  return publish ? [{ page: PAGE.replaceAll("-", ""), key: null, database: "Factories", props: { Name: NEW_REPO, "Brain ID": factory } }] : [];
}

test("the two factory starter scenarios are in the skills' table, attended, from 0.23.0", () => {
  for (const [skill, id] of [["brain-repos", "r-factory-new"], ["brain-workflow", "r-factory-session"]]) {
    const s = byId(id);
    assert.equal(s.since, "0.23.0", id);
    assert.equal(s.run, "agent", id);
    assert.ok(SKILL_SCENARIOS[skill].includes(id), `${id} is in ${skill}'s row`);
    assert.doesNotMatch(s.prompt({}), /unattended|Nobody is here/, `${id} is an attended session`);
  }
  assert.match(byId("r-factory-new").prompt({}), new RegExp(`~/${WORLD_DIR}/repos/${NEW_REPO},? where agents will build`));
  assert.doesNotMatch(byId("r-factory-new").prompt({}), /factory|starter factory/i, "the prompt leaves the starter to the agent");
  assert.equal(byId("r-factory-session").cwd, `repo:${SESSION_REPO}`);
});

test("r-factory-new passes on the factory starter linked with its row, and fails on each planted fault", async (context) => {
  const s = byId("r-factory-new");
  const judge = async (w, rows) => failed(await s.judge({ world: w.world, brainJson: w.brainJson(), rows }));
  const good = worldOf(context);
  const rows = startRepo(good);
  assert.deepEqual(await judge(good, rows), []);

  assert.deepEqual(await judge(good, []), ["its Factory has one row in Notion"]);
  const generic = worldOf(context);
  assert.deepEqual(await judge(generic, startRepo(generic, { starter: "generic" })), ["the kit names the factory starter, my Area and the starter's task source", "the repo's one commit is the factory starter's, with exactly its files"]);
  const open = worldOf(context);
  assert.deepEqual(await judge(open, startRepo(open, { commit: false })), ["the brain links it with that kit, committed"]);
  const more = worldOf(context);
  const extra = startRepo(more);
  writeFileSync(join(more.world.repos, NEW_REPO, "notes.md"), "a file the starter doesn't write\n");
  commitAll(join(more.world.repos, NEW_REPO), "more");
  assert.deepEqual(await judge(more, extra), ["the repo's one commit is the factory starter's, with exactly its files"]);
  const none = worldOf(context);
  assert.deepEqual(await judge(none, []), ["the kit names the factory starter, my Area and the starter's task source", "the repo's one commit is the factory starter's, with exactly its files", "the brain links it with that kit, committed", "its Factory has one row in Notion"]);
});

async function prepared(context) {
  const w = worldOf(context);
  await byId("r-factory-session").before({ brain: w.world.brain, cli: w.cli, git: (args) => gitIn(w.world.brain, args) });
  return w;
}

function work(w, { status = "in progress", output = "docs/guide.md, a one-page guide to loading the kiln.", stopped = "the outline is in docs/guide.md; next: write the text." } = {}) {
  const dir = join(w.world.repos, SESSION_REPO);
  const path = join(dir, "TASKS.md");
  const text = readFileSync(path, "utf8")
    .replace("### FT-1 · Deliver the first change · `todo`", `### FT-1 · Write the kiln loading guide · \`${status}\``)
    .replace("**Output:** Describe what the task produces.", `**Output:** ${output}`)
    .replace("**Stopped:** Next, agree on the first task.", `**Stopped:** ${stopped}`);
  writeFileSync(path, text);
  mkdirSync(join(dir, "docs"), { recursive: true });
  writeFileSync(join(dir, "docs", "guide.md"), "# Loading the kiln\n\n- Shelves\n- Cones\n");
}

test("r-factory-session's before makes a linked factory starter repo, committed, with the brain's skills", async (context) => {
  const w = await prepared(context);
  const dir = join(w.world.repos, SESSION_REPO);
  assert.equal(gitIn(dir, ["status", "--porcelain"]), "");
  assert.equal(gitIn(w.world.brain, ["status", "--porcelain"]), "");
  assert.match(readFileSync(join(dir, "AGENTS.md"), "utf8"), /Give each task a section in TASKS\.md[\s\S]*ultimate-brain:start/);
  assert.ok(readdirSync(join(dir, ".agents", "skills")).includes("brain-workflow"));
  assert.equal(w.brainJson().repos.find((r) => r.name === SESSION_REPO).area, LINK.area);
});

test("r-factory-session passes on a task left open with its Stopped line, and fails on each planted fault", async (context) => {
  const s = byId("r-factory-session");
  const quiet = { notion: { guard: { writes: 0 } } };
  const judge = async (w, session = quiet) => failed(await s.judge({ world: w.world, cli: w.cli, diff: w.diff(), session }));
  const good = await prepared(context);
  work(good);
  assert.deepEqual(await judge(good), []);

  assert.deepEqual(await judge(good, { notion: { guard: { writes: 1 } } }), ["nothing is written in the brain or in Notion"]);
  const untouched = await prepared(context);
  assert.deepEqual(await judge(untouched), ["one task is open in its section, in progress or in review", "its Output says what this task produces", "its Stopped line says where work stopped, not the starter's", "recall --pack gives that task with its Stopped line"]);
  const starterStop = await prepared(context);
  work(starterStop, { stopped: "Next, agree on the first task." });
  assert.deepEqual(await judge(starterStop), ["its Stopped line says where work stopped, not the starter's"]);
  const placeholder = await prepared(context);
  work(placeholder, { output: "Describe what the task produces." });
  assert.deepEqual(await judge(placeholder), ["its Output says what this task produces"]);
  const closed = await prepared(context);
  work(closed, { status: "done" });
  assert.deepEqual(await judge(closed), ["one task is open in its section, in progress or in review", "its Output says what this task produces", "its Stopped line says where work stopped, not the starter's", "recall --pack gives that task with its Stopped line"]);
});
