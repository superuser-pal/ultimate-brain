import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { schemaProblems } from "../src/lib/link-kit.ts";
import { committedFixture } from "./fixture-templates.ts";
import { brain } from "./helpers.ts";

const exec = promisify(execFile);
const NOW = "2026-12-20T09:00:00Z";
const AREA = "area-2m7c4h8n";
const PROJECT = "prj-9x4t1b7e";
const ROOT = join(import.meta.dirname, "..");
const VERSION: string = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8")).version;
const SUMMARY = "Small PRs, each with its acceptance evidence.";
const PATTERN = "^### (?<id>[A-Z]+-\\d+) · (?<title>.+) · `(?<status>[^`]+)`$";
const STATUS_MAP = { todo: "todo", "in progress": "in_progress", review: "review", done: "done", dropped: "dropped" };
const TRACKED = { mode: "tracked-in-repo", source: { kind: "markdown", path: "TASKS.md", format: "pattern", pattern: PATTERN }, status_map: STATUS_MAP };
const CONNECTED = { mode: "connected", source: { kind: "notion" } };
const IDENTITY = { GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com" };

const kitOf = (over: Record<string, unknown> = {}) => ({
  kit_version: 1, name: "acme-api", placement: { area: AREA, projects: [PROJECT] },
  knowledge: { patterns: ["decisions/**", "docs/**", "README.md"], never_read: [".env*", "secrets/**"] },
  tasks: TRACKED, methodology: { summary: SUMMARY, files: ["AGENTS.md"] }, ...over,
});

const README = `# acme-api\n\n${SUMMARY}\n`;
const CLAUDE = "@AGENTS.md\n";
const DECISION = "# NNNN — Title\n\n**Status:** Proposed\n**Date:** YYYY-MM-DD\n\n## Context\n## Decision\n## Consequences\n";
const DOCS = "Plans, notes and documents for acme-api.\n";
const IGNORE = ".env*\nsecrets/\n";
const TASKS = "# Tasks\n\n### FT-1 · Deliver the first change · `todo`\n\n**Output:** Describe what the task produces.\n**Acceptance:** List the criteria that show the output is complete.\n**Stopped:** Next, agree on the first task.\n";
const PR_TEMPLATE = "## Output\n\nDescribe what the task produces.\n\n## Acceptance\n\nCopy each acceptance criterion from TASKS.md. Add a test name or a command and its output before checking the box.\n\n- [ ] Criterion — evidence\n";
const AGENTS = [
  "# How work is done here",
  "",
  SUMMARY,
  "",
  "- Record a decision in decisions/ (copy decisions/_template.md) before acting on it.",
  "- Plans and notes go in docs/.",
  "- Start from the Factory's open tasks. When the Ultimate Brain block connects this Factory, follow it to agree which task to take. Notion says what is wanted next. The detailed plan lives in TASKS.md.",
  "- Give each task a section in TASKS.md before work starts. Record what it produces and how to check it, then set the status to in progress when you take it.",
  "- When a session ends with the task still open, replace its Stopped line with where work stopped and the next step.",
  "- For a pull request, copy the acceptance criteria into its template. Add a test name or a command and its output for each criterion. Mark the task done when each criterion has evidence. Remove the Stopped line when the task closes.",
  "- Never put secrets in this repo: .env files and secrets/ are ignored.",
  "",
].join("\n");

const WORK = [
  "# Tasks",
  "",
  "### FT-1 · Deliver the first change · `done`",
  "",
  "**Output:** The login form.",
  "**Acceptance:** The form test passes.",
  "",
  "### FT-2 · Retry the import · `in progress`",
  "",
  "**Output:** An import that retries a failed row.",
  "**Acceptance:** The retry test passes.",
  "**Stopped:** 2026-12-19: parser done; next: the retry test",
  "",
].join("\n");

async function setup(context: TestContext) {
  const dir = await committedFixture(context, { message: "factory starter", edit: (config) => {
    config.modules = { ...config.modules, tasks: true, factories: true };
    config.notion.databases.factories = "a1000000-0000-4000-8000-0000000000fa";
    config.notion.tasks.properties.factory = "Factory";
  } });
  const parent = await realpath(await mkdtemp(join(tmpdir(), "brain-factory-starter-")));
  context.after(() => rm(parent, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  let counter = 0;
  const call = (args: string[]) => brain([...args, "--brain", dir, "--now", NOW, "--json"]);
  const input = async (value: unknown) => {
    const path = join(parent, `input-${counter++}.json`);
    await writeFile(path, JSON.stringify(value));
    return path;
  };
  const create = async (kit: Record<string, unknown>, starter: string | null = "factory", name = "acme-api") => {
    const proposed = { ...kit, starter: { name: starter ?? "generic", version: VERSION } };
    const check = await call(["repo", "kit", "check", "--input", await input(proposed)]);
    assert.equal(check.code, 0, check.stdout);
    const target = join(parent, name);
    const saved = Object.fromEntries(Object.keys(IDENTITY).map((key) => [key, process.env[key]]));
    Object.assign(process.env, IDENTITY);
    try {
      const result = await call(["repo", "new", "--path", target, ...(starter === null ? [] : ["--starter", starter]), "--input", await input(kit), "--confirm", check.json.data.confirm_sha256]);
      return { result, target, check: check.json.data };
    } finally {
      for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    }
  };
  return { dir, parent, call, input, create };
}

async function filesIn(root: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (folder: string) => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.name === ".git") continue;
      const path = join(folder, entry.name);
      if (entry.isDirectory()) await walk(path);
      else out.push(relative(root, path).split(sep).join("/"));
    }
  };
  await walk(root);
  return out.sort();
}

const git = async (root: string, ...args: string[]) => (await exec("git", ["-C", root, ...args], { env: { ...process.env, ...IDENTITY } })).stdout.trim();

test("repo new --starter factory, tracked in the repo: every file byte for byte as linked-repos.md §7.2, the kit valid with starter factory, one commit", async (context) => {
  const c = await setup(context);
  const { result, target, check } = await c.create(kitOf());
  assert.equal(result.code, 0, result.stdout);
  const expected: Record<string, string> = {
    ".github/pull_request_template.md": PR_TEMPLATE, ".gitignore": IGNORE, "AGENTS.md": AGENTS, "CLAUDE.md": CLAUDE, "README.md": README,
    "TASKS.md": TASKS, "decisions/_template.md": DECISION, "docs/README.md": DOCS,
  };
  for (const [file, text] of Object.entries(expected)) assert.equal(await readFile(join(target, file), "utf8"), text, file);
  assert.deepEqual(await filesIn(target), [...Object.keys(expected), "brain-kit.json"].sort(), "the starter's list is complete");
  assert.deepEqual(result.json.data.files, [...Object.keys(expected), "brain-kit.json"].sort());
  const written = JSON.parse(await readFile(join(target, "brain-kit.json"), "utf8"));
  assert.deepEqual(written.starter, { name: "factory", version: VERSION });
  assert.deepEqual(written.tasks, TRACKED);
  assert.deepEqual(schemaProblems(written), []);
  assert.equal(result.json.data.sha256, check.confirm_sha256);
  assert.deepEqual((await c.call(["repo", "kit", "check", "--path", target])).json.data.problems, []);
  assert.equal(await git(target, "rev-list", "--count", "HEAD"), "1");
  assert.equal(await git(target, "log", "-1", "--format=%s"), "Start from the Ultimate Brain factory starter");
  assert.equal(await git(target, "status", "--porcelain"), "");
});

test("repo new --starter factory, connected: TASKS.md is written as the plan and the kit keeps the Notion source", async (context) => {
  const c = await setup(context);
  const { result, target } = await c.create(kitOf({ plan: ["TASKS.md"], tasks: CONNECTED }));
  assert.equal(result.code, 0, result.stdout);
  assert.equal(await readFile(join(target, "TASKS.md"), "utf8"), TASKS);
  assert.equal(await readFile(join(target, "AGENTS.md"), "utf8"), AGENTS);
  const written = JSON.parse(await readFile(join(target, "brain-kit.json"), "utf8"));
  assert.deepEqual([written.tasks, written.plan, written.starter.name], [CONNECTED, ["TASKS.md"], "factory"]);
  assert.deepEqual(schemaProblems(written), []);
});

test("repo new --starter factory: the kit rules of §7.2, KIT_INVALID with their pointers and nothing written", async (context) => {
  const c = await setup(context);
  const { tasks: _tasks, ...noTasks } = kitOf();
  const cases: Array<[string, Record<string, unknown>, string[]]> = [
    ["no tasks", noTasks, ["/tasks"]],
    ["the generic checklist", kitOf({ tasks: { mode: "tracked-in-repo", source: { kind: "markdown", path: "TASKS.md", format: "checklist" } } }), ["/tasks/source", "/tasks/status_map"]],
    ["another pattern", kitOf({ tasks: { ...TRACKED, source: { ...TRACKED.source, pattern: "^## (?<title>.+)$" } } }), ["/tasks/source"]],
    ["another path", kitOf({ tasks: { ...TRACKED, source: { ...TRACKED.source, path: "docs/TASKS.md" } } }), ["/tasks/source"]],
    ["a map with one status less", kitOf({ tasks: { ...TRACKED, status_map: { todo: "todo", "in progress": "in_progress", review: "review", done: "done" } } }), ["/tasks/status_map"]],
    ["a map with another meaning", kitOf({ tasks: { ...TRACKED, status_map: { ...STATUS_MAP, review: "in_progress" } } }), ["/tasks/status_map"]],
    ["issues", kitOf({ tasks: { mode: "tracked-in-repo", source: { kind: "github", repo: "acme/acme-api" } } }), ["/tasks/source", "/tasks/status_map"]],
    ["connected without TASKS.md in plan", kitOf({ plan: ["docs/roadmap.md"], tasks: CONNECTED }), ["/plan"]],
    ["connected with no plan", kitOf({ tasks: CONNECTED }), ["/plan"]],
  ];
  for (const [label, kit, pointers] of cases) {
    const { result, target } = await c.create(kit, "factory", `case-${cases.findIndex(([name]) => name === label)}`);
    assert.equal(result.json.error?.code, "KIT_INVALID", `${label}: ${result.stdout}`);
    assert.equal(result.code, 4, label);
    assert.deepEqual(result.json.error.details.map((problem: { pointer: string }) => problem.pointer), pointers, label);
    assert.equal(await readdir(target).then(() => true, () => false), false, `${label}: nothing written`);
  }
});

test("repo new with no --starter is the generic starter, unchanged; an unknown starter is USAGE", async (context) => {
  const c = await setup(context);
  const generic = kitOf({ tasks: { mode: "tracked-in-repo", source: { kind: "markdown", path: "TASKS.md", format: "checklist" } } });
  const { result, target } = await c.create(generic, null);
  assert.equal(result.code, 0, result.stdout);
  assert.equal(JSON.parse(await readFile(join(target, "brain-kit.json"), "utf8")).starter.name, "generic");
  assert.equal(await readFile(join(target, "TASKS.md"), "utf8"), "# Tasks\n\n- [ ] First task\n");
  assert.ok((await readFile(join(target, "AGENTS.md"), "utf8")).includes('\n- Tasks are in TASKS.md: one line "- [ ] title" each; "[x]" when done.\n'));
  assert.deepEqual(await filesIn(target), [".gitignore", "AGENTS.md", "CLAUDE.md", "README.md", "TASKS.md", "brain-kit.json", "decisions/_template.md", "docs/README.md"]);
  assert.equal(await git(target, "log", "-1", "--format=%s"), "Start from the Ultimate Brain generic starter");
  const other = await c.create(generic, "vault", "other");
  assert.equal(other.result.json.error?.code, "USAGE");
  assert.equal(await readdir(other.target).then(() => true, () => false), false);
});

test("the factory starter's shared files are the generic starter's, byte for byte (linked-repos.md §7.2)", async () => {
  for (const file of ["README.md", "CLAUDE.md", "decisions/_template.md", "docs/README.md", "gitignore"]) {
    assert.equal(await readFile(join(ROOT, "templates/repo/factory", file), "utf8"), await readFile(join(ROOT, "templates/repo/generic", file), "utf8"), file);
  }
});

test("tracked factory TASKS.md: the rollup, recall --pack and factory read on one open task with a Stopped line and one done", async (context) => {
  const c = await setup(context);
  const { result, target } = await c.create(kitOf());
  assert.equal(result.code, 0, result.stdout);
  await writeFile(join(target, "TASKS.md"), WORK);
  await git(target, "add", "TASKS.md");
  await git(target, "commit", "-q", "-m", "FT-2: take the import");
  const added = await c.call(["repo", "add", "acme-api", "--path", target, "--kit"]);
  assert.equal(added.code, 0, added.stdout);
  const factory = added.json.data.factory;

  const tasks = (await c.call(["repo", "tasks", "acme-api"])).json.data;
  assert.deepEqual(tasks.items.map((item: any) => [item.key, item.title, item.raw, item.meaning]), [["FT-1", "Deliver the first change", "done", "done"], ["FT-2", "Retry the import", "in progress", "in_progress"]]);
  assert.deepEqual([tasks.counts.done, tasks.counts.in_progress, tasks.counts.unmapped, tasks.percent], [1, 1, 0, 50]);

  const pack = (await c.call(["recall", "--pack", "--repo", target])).json.data;
  assert.deepEqual(pack.work, [{ task: "FT-2", title: "Retry the import", status: "in progress", stopped: "2026-12-19: parser done; next: the retry test", source: "TASKS.md" }]);

  const read = await c.call(["factory", "read", factory]);
  assert.equal(read.code, 0, read.stdout);
  const { plan } = read.json.data;
  assert.deepEqual(plan.where, ["TASKS.md"]);
  assert.deepEqual(plan.items.map((item: any) => [item.key, item.title, item.meaning]), [["FT-1", "Deliver the first change", "done"], ["FT-2", "Retry the import", "in_progress"]]);
  assert.match(plan.items[0].done_at, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(plan.files[0].text, WORK, "the Output and Stopped lines reach the agent in the plan text");
  assert.deepEqual(read.json.warnings, []);
});

test("connected factory TASKS.md: factory read parses its sections with the starter's pattern; another plan file keeps the checklist rules; recall reads TASKS.md and the rollup stays connected", async (context) => {
  const c = await setup(context);
  const { result, target } = await c.create(kitOf({ plan: ["docs/roadmap.md", "TASKS.md"], tasks: CONNECTED }));
  assert.equal(result.code, 0, result.stdout);
  await writeFile(join(target, "TASKS.md"), WORK.split("\n").join("\r\n"));
  await writeFile(join(target, "docs/roadmap.md"), "# Roadmap\n\n- [ ] Ship the beta\n- [x] Pick the stack\n");
  await git(target, "add", "-A");
  await git(target, "commit", "-q", "-m", "Plan the work");
  const added = await c.call(["repo", "add", "acme-api", "--path", target, "--kit"]);
  assert.equal(added.code, 0, added.stdout);

  const read = await c.call(["factory", "read", added.json.data.factory]);
  assert.equal(read.code, 0, read.stdout);
  const { plan } = read.json.data;
  assert.deepEqual(plan.where, ["docs/roadmap.md", "TASKS.md"]);
  assert.deepEqual(plan.items.map((item: any) => [item.key.startsWith("line:") ? "line" : item.key, item.title, item.meaning]), [
    ["line", "Ship the beta", "todo"], ["line", "Pick the stack", "done"],
    ["FT-1", "Deliver the first change", "done"], ["FT-2", "Retry the import", "in_progress"],
  ]);
  assert.deepEqual([plan.counts.todo, plan.counts.in_progress, plan.counts.done, plan.counts.unmapped], [1, 1, 2, 0]);

  const recalled = (await c.call(["recall", "--pack", "--repo", target])).json.data;
  assert.deepEqual(recalled.work, [{ task: "FT-2", title: "Retry the import", status: "in progress", stopped: "2026-12-19: parser done; next: the retry test", source: "TASKS.md" }]);
  assert.match(recalled.text, /^- Work FT-2 \(in progress\): Retry the import — stopped: 2026-12-19: parser done; next: the retry test$/m);

  const kit = JSON.parse(await readFile(join(target, "brain-kit.json"), "utf8"));
  await writeFile(join(target, "brain-kit.json"), `${JSON.stringify({ ...kit, starter: { name: "generic", version: VERSION } }, null, 2)}\n`);
  await git(target, "commit", "-q", "-am", "Say generic");
  const generic = (await c.call(["factory", "read", added.json.data.factory])).json.data.plan;
  assert.deepEqual(generic.items.map((item: any) => item.title), ["Ship the beta", "Pick the stack"], "without the factory starter, TASKS.md is read by the checklist rules");

  assert.equal((await c.call(["repo", "tasks", "acme-api"])).json.error?.code, "MODE_CONNECTED");
  const other = (await c.call(["recall", "--pack", "--repo", target])).json.data;
  assert.deepEqual([other.work, other.work_unread], [[], null], "a connected folder without the factory starter gives no work items");
});

test("connected factory recall: an uncommitted Stopped line is read, and a missing TASKS.md gives no work and no error", async (context) => {
  const c = await setup(context);
  const { result, target } = await c.create(kitOf({ plan: ["TASKS.md"], tasks: CONNECTED }));
  assert.equal(result.code, 0, result.stdout);
  await writeFile(join(target, "TASKS.md"), WORK);
  const pack = async () => (await c.call(["recall", "--pack", "--repo", target])).json.data;
  const open = await pack();
  assert.deepEqual(open.work.map((item: any) => [item.task, item.stopped]), [["FT-2", "2026-12-19: parser done; next: the retry test"]]);

  await rm(join(target, "TASKS.md"));
  const missing = await pack();
  assert.deepEqual([missing.work, missing.work_unread], [[], null]);

  const kit = JSON.parse(await readFile(join(target, "brain-kit.json"), "utf8"));
  await writeFile(join(target, "TASKS.md"), WORK);
  await writeFile(join(target, "brain-kit.json"), `${JSON.stringify({ ...kit, plan: ["README.md"] }, null, 2)}\n`);
  const unlisted = await pack();
  assert.deepEqual([unlisted.work, unlisted.work_unread], [[], null], "a plan that doesn't name TASKS.md gives no work items");
});
