import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { countDeliveries } from "../src/lib/answers.ts";
import { AREA, answersWorld, EXCLUDED_LINE, INPUT, MEMORY, PROJECT, put } from "./answers-world.ts";
import { brain, initCopy } from "./helpers.ts";

const exec = promisify(execFile);
const CLI = join(import.meta.dirname, "..", "src", "cli.ts");
const FILE = join("_runs", "memory-deliveries.json");
const DAY = "2026-12-16";
const NOW = ["--now", `${DAY}T10:00:00Z`];

async function countingWorld(context: TestContext): Promise<{ dir: string; repo: string }> {
  const world = await answersWorld(context);
  await writeFile(join(world.dir, ".gitignore"), "_runs/\n");
  return world;
}

const counted = async (dir: string) => JSON.parse(await readFile(join(dir, FILE), "utf8"));
const once = (kind: string, last = DAY) => ({ [kind]: { count: 1, last } });

async function ask(dir: string, repo: string, args: readonly string[]) {
  const run = await brain([...args, "--repo", repo, "--brain", dir, "--json", ...NOW]);
  assert.equal(run.code, 0, run.stdout);
  return run;
}

test("the opening pack counts each memory it loaded, and a search, a question and a read each one they returned, apart (memory.md §9.1)", async (context) => {
  const { dir, repo } = await countingWorld(context);
  const only = (...ids: string[]) => async (kind: string) => {
    assert.deepEqual(await counted(dir), { version: 1, since: DAY, memories: Object.fromEntries(ids.map((id) => [id, once(kind)])) });
    await rm(join(dir, FILE));
  };
  const pack = await ask(dir, repo, ["recall", "--pack"]);
  assert.deepEqual(pack.json.data.memories.map((memory: { id: string }) => memory.id).filter((id: string) => Object.values(MEMORY).includes(id)).sort(), [MEMORY.general, MEMORY.project]);
  await only(...pack.json.data.memories.map((memory: { id: string }) => memory.id))("loads");

  await ask(dir, repo, ["recall", "--search", "database"]);
  await only(MEMORY.general, MEMORY.project)("searches");
  await ask(dir, repo, ["query", "--candidates", "nightly staging database resets", "--types", "memory,decision", "--limit", "1"]);
  await only(MEMORY.project)("searches");
  await ask(dir, repo, ["query", "--read", [MEMORY.general, MEMORY.general, ...Object.values(MEMORY), "dec-7k2m9q4x", "mem-zzzzzzzz"].join(",")]);
  await only(MEMORY.general, MEMORY.project)("searches");
  await ask(dir, repo, ["query", "--read", MEMORY.superseded, "--historical"]);
  await only(MEMORY.superseded)("searches");
});

test("counts add up over calls and days, and the file holds ids, counts and dates only", async (context) => {
  const { dir, repo } = await countingWorld(context);
  await ask(dir, repo, ["recall", "--search", "staging"]);
  await ask(dir, repo, ["recall", "--search", "staging"]);
  await ask(dir, repo, ["recall", "--pack", "--task", "zebra task"]);
  const later = await brain(["query", "--read", MEMORY.project, "--repo", repo, "--brain", dir, "--now", "2026-12-20T23:00:00Z"]);
  assert.equal(later.code, 0);
  const file = await counted(dir);
  assert.deepEqual(file.memories[MEMORY.project], { searches: { count: 3, last: "2026-12-20" }, loads: { count: 1, last: DAY } });
  assert.equal(file.since, DAY);
  const strings = JSON.stringify(file).match(/"[^"]*"/g)!.map((text) => text.slice(1, -1));
  for (const text of strings) assert.match(text, /^(version|since|memories|loads|searches|count|last|mem-[0-9a-z]{8}|\d{4}-\d{2}-\d{2})$/);
  const text = await readFile(join(dir, FILE), "utf8");
  for (const word of ["staging", "zebra", "acme", PROJECT, AREA, repo]) assert.equal(text.includes(word), false, word);
});

test("what wasn't delivered isn't counted: out of reach, over the budget, a bare id, a list, a pack file and a status", async (context) => {
  const { dir, repo } = await countingWorld(context);
  await ask(dir, repo, ["query", "--read", [MEMORY.otherProject, MEMORY.draft, MEMORY.superseded, "mem-zzzzzzzz"].join(",")]);
  await ask(dir, dir, ["recall", "--search", "wombat"]);
  await ask(dir, repo, ["recall", "--list"]);
  for (const args of [["status"], ["pack", "claude"], ["status"], ["reflect", "--candidates"]]) assert.equal((await brain([...args, "--brain", dir, "--json", ...NOW])).code, 0, args.join(" "));
  assert.equal(existsSync(join(dir, FILE)), false);

  for (const id of ["mem-bbbb0002", "mem-bbbb0003", "mem-bbbb0004"]) await put(dir, `memories/2026/12/2026-12-02-${id}.md`, {
    id, type: "memory", title: "Long", summary: "word ".repeat(59).trim(), lifecycle: "reviewed", scope: "project", projects: [PROJECT], confidence: "verified", origin: "acme-api",
    sources: ["agent:claude-code/2026-12-02-session"], created: "2026-12-02", updated: "2026-12-02",
  }, "Long.\n");
  const pack = await ask(dir, repo, ["recall", "--pack", "--budget", "200"]);
  assert.ok(pack.json.data.omitted.memories > 0);
  assert.deepEqual(Object.keys((await counted(dir)).memories).sort(), pack.json.data.memories.map((memory: { id: string }) => memory.id).sort());

  await rm(join(dir, FILE));
  await put(dir, "memories/2026/12/2026-12-01-quokka.md", {
    id: "mem-bbbb0001", type: "memory", title: "Quokka", lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "acme-api",
    sources: ["src-ex2a3b4c"], lineage_cleared: [INPUT], created: "2026-12-01", updated: "2026-12-01",
  }, EXCLUDED_LINE);
  await countDeliveries({ root: dir }, "searches", [
    { id: "mem-bbbb0001", title: null, summary: null, snippets: [] }, { id: "mem-bbbb0001", text: "" }, { id: "mem-bbbb0001", status: "withheld" }, { id: "dec-7k2m9q4x", title: "Use Supabase" }, { id: "mem-Not an id", text: "x" },
  ], new Date());
  assert.equal(existsSync(join(dir, FILE)), false);
  await ask(dir, repo, ["query", "--read", "mem-bbbb0001"]);
  assert.equal(existsSync(join(dir, FILE)), false, "a read with no title and a blank body is a bare id");
});

const QUESTION = ["recall", "--search", "database"];

test("a file that is missing, broken, newer or can't be written leaves the answer unchanged, and a broken one starts again (memory.md §9.3)", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const answer = async () => {
    const { code, stdout, stderr } = await brain([...QUESTION, "--repo", repo, "--brain", dir, "--json", ...NOW]);
    return { code, stdout, stderr };
  };
  const expected = await answer();
  assert.equal(existsSync(join(dir, "_runs")), false, "no count while .gitignore has no _runs/ line");
  await writeFile(join(dir, ".gitignore"), "_runs/\r\n");

  assert.deepEqual(await answer(), expected, "missing");
  const started = await readFile(join(dir, FILE), "utf8");
  assert.equal(JSON.parse(started).since, DAY);

  const entry = { loads: { count: 3, last: "2026-01-02" } };
  for (const broken of ["{", "", "null", "[]", JSON.stringify({ version: 1, since: "2026-01-01" }), JSON.stringify({ version: 1, since: "2026-01-01", memories: { "my secret": entry } }),
    JSON.stringify({ version: 1, since: "2026-01-01", memories: { [MEMORY.general]: { loads: { count: "3", last: "2026-01-02" } } } }), JSON.stringify({ version: 1, since: "2026-01-01", note: "x", memories: {} })]) {
    await writeFile(join(dir, FILE), broken);
    assert.deepEqual(await answer(), expected, broken);
    assert.equal(await readFile(join(dir, FILE), "utf8"), started, broken);
  }

  const newer = JSON.stringify({ version: 2, anything: true });
  await writeFile(join(dir, FILE), newer);
  assert.deepEqual(await answer(), expected, "newer");
  assert.equal(await readFile(join(dir, FILE), "utf8"), newer);

  await rm(join(dir, FILE));
  await mkdir(join(dir, FILE));
  assert.deepEqual(await answer(), expected, "a folder in its place");
  await rm(join(dir, "_runs"), { recursive: true });
  await writeFile(join(dir, "_runs"), "");
  assert.deepEqual(await answer(), expected, "a file where the folder goes");
});

test("processes that count at the same moment each answer, and leave one whole file", async (context) => {
  const { dir, repo } = await countingWorld(context);
  const args = ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", CLI, ...QUESTION, "--repo", repo, "--brain", dir, "--json", ...NOW];
  const answers = await Promise.all(Array.from({ length: 4 }, () => exec(process.execPath, args)));
  for (const { stdout, stderr } of answers) assert.deepEqual([stdout, stderr], [answers[0]!.stdout, ""]);
  const delivered = [{ id: MEMORY.general, text: "x" }];
  await Promise.all(Array.from({ length: 20 }, () => countDeliveries({ root: dir }, "loads", delivered, new Date(`${DAY}T10:00:00Z`))));
  const { searches, loads } = (await counted(dir)).memories[MEMORY.general];
  assert.ok(searches.count >= 1 && searches.count <= 4, String(searches.count));
  assert.ok(loads.count >= 1 && loads.count <= 20, String(loads.count));
  assert.deepEqual(await readdir(join(dir, "_runs")), ["memory-deliveries.json"]);
});

test("Git ignores the count in a new brain, and in an older one once brain upgrade has run", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const fresh = join(dirname(dir), "fresh");
  assert.equal((await initCopy(fresh, { now: `${DAY}T10:00:00Z` })).code, 0);
  const ignored = (root: string) => exec("git", ["-C", root, "check-ignore", "_runs/memory-deliveries.json"]).then(({ stdout }) => stdout.trim());

  await writeFile(join(dir, ".gitignore"), "node_modules/\n");
  await ask(dir, repo, QUESTION);
  assert.equal(existsSync(join(dir, FILE)), false);
  const upgrade = await brain(["upgrade", "--brain", dir, "--json"]);
  assert.equal(upgrade.code, 0, upgrade.stdout);
  for (const root of [fresh, dir]) await exec("git", ["init", "-q", root]);
  assert.equal(await ignored(fresh), "_runs/memory-deliveries.json");
  assert.equal(await ignored(dir), "_runs/memory-deliveries.json");
  await ask(dir, repo, QUESTION);
  assert.equal((await counted(dir)).memories[MEMORY.general].searches.count, 1);
});

test("counting opens no connection: the module imports files only", async () => {
  const source = await readFile(join(import.meta.dirname, "..", "src", "lib", "memory-deliveries.ts"), "utf8");
  assert.deepEqual([...source.matchAll(/from "(node:[^"]+)"/g)].map((match) => match[1]), ["node:fs/promises", "node:path"]);
  assert.doesNotMatch(source, /fetch\(/);
});
