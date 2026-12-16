import assert from "node:assert/strict";
import { mkdir, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { test } from "node:test";

import { findCandidates, findMemories, keyLayer, listReach, openingPack, readInFull, type AnswerCaller } from "../src/lib/answers.ts";
import { openBrain, type Brain } from "../src/lib/brain.ts";
import { queryTypes, type QueryType } from "../src/lib/query.ts";
import { ANSWERS, answersWorld, EXCLUDED_LINE, EXCLUDED_WORD, INPUT, LIVE_LINE, MEMORY, PARTLY_WITHHELD, PROPOSAL, put, recordedAnswer } from "./answers-world.ts";
import { area, snapshot, world } from "./assistant-world.ts";
import { brain } from "./helpers.ts";
import { configure, withDatabases } from "./weekly-world.ts";

const BROKEN_PATH = "knowledge/decisions/2026-12-01-salary-is-zebra95k.md";
const BROKEN_NOTE = "---\nid: dec-brkn0001\ntype: decision\ntitle: Salary is ZEBRA95k: from May\nlifecycle: reviewed\n---\nThe zebra95k salary starts in May.\n";

async function filesOf(dir: string): Promise<Map<string, string>> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const paths = entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).filter((path) => !relative(dir, path).split(sep).includes(".git")).sort();
  return new Map(await Promise.all(paths.map(async (path) => [relative(dir, path).split(sep).join("/"), await readFile(path, "utf8")] as const)));
}

async function bothOutputs(args: readonly string[], home?: string): Promise<{ normal: string; json: string; warnings: unknown[] }> {
  const normal = await brain(args, home);
  const json = await brain([...args, "--json"], home);
  assert.ok(json.json.ok, json.stdout);
  return { normal: normal.stdout + normal.stderr, json: json.stdout + json.stderr, warnings: json.json.warnings };
}

test("each mode of query and recall answers as recorded before the answer module (CC-502)", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const recorded = JSON.parse(await readFile(join(import.meta.dirname, "fixtures/answers/recorded.json"), "utf8"));
  assert.deepEqual(recorded.map((answer: { args: string[] }) => answer.args), ANSWERS);
  for (const answer of recorded) assert.deepEqual(await recordedAnswer(answer.args, dir, repo), answer, answer.args.join(" "));
});

test("an answer shows nothing of a note it can't parse, only how many files it left out (eligibility.md §3)", async (context) => {
  const { dir, repo } = await answersWorld(context);
  await writeFile(join(dir, BROKEN_PATH), BROKEN_NOTE);
  const left = [{ code: "UNPARSEABLE", message: "1 file left out: frontmatter that can't be parsed. Run brain lint to see which." }];
  for (const args of [...ANSWERS, ["reflect", "--candidates"]]) {
    const output = await bothOutputs([...args, ...(args[0] === "reflect" ? [] : ["--repo", repo]), "--brain", dir]);
    assert.doesNotMatch(output.normal, /zebra|salary/i, args.join(" "));
    assert.doesNotMatch(output.json, /zebra|salary/i, args.join(" "));
    assert.deepEqual(output.warnings, left, args.join(" "));
  }
});

test("weekly plan shows nothing of a note it can't parse either", async (context) => {
  const now = "2026-11-09T08:00:00Z";
  const dir = await world(context, [area("area-2m7c4h8n", "Health")]);
  await configure(dir, withDatabases);
  await writeFile(join(dir, "knowledge/salary-is-zebra95k.md"), BROKEN_NOTE);
  const input = join(dirname(dir), "snapshot.json");
  await writeFile(input, JSON.stringify(snapshot({ as_of: now })));
  const output = await bothOutputs(["weekly", "plan", "--snapshot", input, "--now", now, "--brain", dir], dirname(dir));
  assert.doesNotMatch(output.normal + output.json, /zebra|salary/i);
  assert.deepEqual(output.warnings.map((warning) => (warning as { code: string }).code), ["UNPARSEABLE"]);
});

test("index names the file without its text, and lint keeps the parser's full detail", async (context) => {
  const { dir } = await answersWorld(context);
  await writeFile(join(dir, BROKEN_PATH), BROKEN_NOTE);
  const index = await bothOutputs(["index", "--check", "--brain", dir]);
  assert.deepEqual(index.warnings, [{ code: "UNPARSEABLE", message: `${BROKEN_PATH}: frontmatter that can't be parsed`, path: BROKEN_PATH }]);
  assert.doesNotMatch(index.normal + index.json, /ZEBRA95k|from May/);

  const lint = await brain(["lint", "--brain", dir, "--json"]);
  const issue = lint.json.data.issues.find((found: { path: string }) => found.path === BROKEN_PATH);
  assert.equal(issue.rule, "unparseable");
  assert.match(issue.message, /title: Salary is ZEBRA95k: from May/);
});

test("the files left out are counted by kind, none of them named", async (context) => {
  const { dir, repo } = await answersWorld(context);
  await writeFile(join(dir, BROKEN_PATH), BROKEN_NOTE);
  await writeFile(join(dir, "knowledge/decisions/zebra-plain.md"), "# Zebra\n");
  await writeFile(join(dir, "knowledge/decisions/zebra-no-id.md"), "---\ntitle: Zebra\n---\n");
  const linked = await symlink(join(dir, BROKEN_PATH), join(dir, "knowledge/decisions/zebra-link.md")).then(() => true, () => false);
  const output = await bothOutputs(["query", "--candidates", "zebra", "--repo", repo, "--brain", dir]);
  assert.deepEqual(output.warnings, [
    { code: "UNPARSEABLE", message: "1 file left out: frontmatter that can't be parsed. Run brain lint to see which." },
    { code: "NOT_A_NOTE", message: "2 files left out: no frontmatter, or no id in it. Run brain lint to see which." },
    ...(linked ? [{ code: "SKIPPED_SYMLINK", message: "1 file left out: symbolic links are not followed. Run brain index --check to see which." }] : []),
  ]);
});

test("query doesn't search proposals: --types proposal is USAGE, alone or in a list (eligibility.md §2)", async (context) => {
  const { dir } = await answersWorld(context);
  for (const types of ["proposal", "decision,proposal"]) {
    const run = await brain(["query", "--candidates", "supabase auth", "--types", types, "--brain", dir, "--json"]);
    assert.equal(run.code, 2, run.stdout);
    assert.equal(run.json.error.code, "USAGE");
    assert.equal(run.json.error.message, "--types must contain only: area, goal, project, person, org, meeting, decision, question, concept, reference, source, view, memory");
  }
});

const everyAnswer = (brainOpened: Brain, caller: AnswerCaller): (() => Promise<unknown>)[] => [
  () => findCandidates(brainOpened, caller, { question: "vendor database budget wombat", types: new Set<QueryType>([...queryTypes(undefined), "view", "memory"]), limit: 50 }),
  () => readInFull(brainOpened, caller, { ids: [PARTLY_WITHHELD, PROPOSAL, ...Object.values(MEMORY)], historical: false }),
  () => openingPack(brainOpened, caller, { budget: 4000 }),
  () => findMemories(brainOpened, caller, { query: "database wombat", limit: 50, includeSuperseded: false }),
  () => listReach(brainOpened, caller),
  () => keyLayer(brainOpened, caller),
];

function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, item]) => [key, ...keysOf(item)]);
}

test("the answer module returns no raw text, no excluded text, and no memory outside the caller's reach", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const opened = await openBrain({ brainFlag: dir });
  for (const answer of everyAnswer(opened, { folder: repo })) {
    const value = await answer();
    const text = JSON.stringify(value);
    assert.equal(keysOf(value).includes("raw"), false, text);
    assert.equal(text.toLowerCase().includes(EXCLUDED_WORD), false, text);
    assert.doesNotMatch(text, /The wombat database is shared|The draft database rule|Migrate the database on Fridays/);
  }
  const { data } = await readInFull(opened, { folder: repo }, { ids: [PARTLY_WITHHELD, PROPOSAL, ...Object.values(MEMORY)], historical: false });
  assert.deepEqual(data.notes.map((note) => [note.id, note.status === "ok" ? note.restricted : note.reason]), [
    [PARTLY_WITHHELD, true], [PROPOSAL, "not_eligible"], [MEMORY.general, false], [MEMORY.project, false],
    [MEMORY.otherProject, "not_eligible"], [MEMORY.draft, "not_eligible"], [MEMORY.superseded, "not_eligible"],
  ]);
});

test("the answer module reads for the caller it is given: another folder gets only general memories", async (context) => {
  const { dir } = await answersWorld(context);
  const { data } = await listReach(await openBrain({ brainFlag: dir }), { folder: dirname(dir) });
  assert.deepEqual(data.memories.map((memory) => memory.id), [MEMORY.general]);
});

test("the answer module never returns a proposal, even to a caller that gets the type past the compiler", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const { data } = await findCandidates(await openBrain({ brainFlag: dir }), { folder: repo }, { question: "supabase auth", types: new Set(["proposal"]) as unknown as ReadonlySet<QueryType>, limit: 50 });
  assert.deepEqual(data.candidates, []);
});

test("every answer refuses an interrupted write and a broken skills pin, on a brain opened before either", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const opened = await openBrain({ brainFlag: dir });
  const answers = everyAnswer(opened, { folder: repo });
  for (const answer of answers) await answer();

  await mkdir(join(dir, "_journal"));
  await writeFile(join(dir, "_journal/op-1234abcd.json"), "{}");
  for (const answer of answers) await assert.rejects(answer, { code: "RECOVERY_NEEDED" });
  await rm(join(dir, "_journal"), { recursive: true });

  await writeFile(join(dir, "skills.lock.json"), "{}");
  for (const answer of answers) await assert.rejects(answer, { code: "SKILLS_PIN_INVALID" });
});

async function trackedArea(dir: string, id: string, name: string, body: string, extra: Record<string, unknown> = {}): Promise<void> {
  await put(dir, `areas/${name.toLowerCase().replaceAll(" ", "-")}.md`, {
    id, type: "area", title: name, summary: `${name}.`, aliases: [`${name} alias`], track: [`${name.toLowerCase()} renewals`], lifecycle: "reviewed",
    sources: ["src-ex1a3b4c"], lineage_cleared: [INPUT], created: "2026-12-01", updated: "2026-12-01", ...extra,
  }, body);
}

test("recall --list shows an Area with an excluded claim by its id, and by name again once nothing in it is excluded (eligibility.md §6 rule 3)", async (context) => {
  const { dir, repo } = await answersWorld(context);
  await writeFile(join(repo, ".brain"), JSON.stringify({ area: "area-bbbb0001" }));
  await trackedArea(dir, "area-bbbb0001", "Quokka budget", LIVE_LINE + EXCLUDED_LINE);
  await trackedArea(dir, "area-bbbb0002", "Quokka plan", `An unsourced quokka remark.\n${EXCLUDED_LINE}`, { lineage_cleared: [] });
  await trackedArea(dir, "area-bbbb0003", "Vendors", LIVE_LINE);
  const withheld = (id: string) => ({ area: id, title: null, cite: `area ${id}, title withheld: awaiting cleanup`, track: [] });
  const named = (id: string, title: string) => ({ area: id, title, track: [`${title.toLowerCase()} renewals`] });
  const listed = async (folder: string) => {
    const output = await bothOutputs(["recall", "--list", "--repo", folder, "--brain", dir]);
    return { ...output, track: JSON.parse(output.json).data.track };
  };

  const inBrain = await listed(dir);
  assert.deepEqual(inBrain.track, [withheld("area-bbbb0001"), withheld("area-bbbb0002"), named("area-bbbb0003", "Vendors")]);
  assert.equal((inBrain.normal + inBrain.json).toLowerCase().includes(EXCLUDED_WORD), false, inBrain.json);
  const linked = await listed(repo);
  assert.deepEqual(linked.track, [withheld("area-bbbb0001")]);
  assert.equal((linked.normal + linked.json).toLowerCase().includes(EXCLUDED_WORD), false, linked.json);

  await trackedArea(dir, "area-bbbb0001", "Quokka budget", LIVE_LINE);
  assert.deepEqual((await listed(repo)).track, [named("area-bbbb0001", "Quokka budget")]);
  assert.deepEqual((await listed(dir)).track, [withheld("area-bbbb0002"), named("area-bbbb0001", "Quokka budget"), named("area-bbbb0003", "Vendors")]);
});

test("recall --list shows a memory with an excluded claim by its id too", async (context) => {
  const { dir, repo } = await answersWorld(context);
  await put(dir, "memories/2026/12/2026-12-01-quokka-budget.md", {
    id: "mem-bbbb0001", type: "memory", title: "Quokka budget", summary: "The quokka budget is 40k.", aliases: ["Quokka"], tags: ["quokka"], lifecycle: "reviewed", scope: "general",
    confidence: "verified", origin: "acme-api", sources: ["src-ex2a3b4c"], lineage_cleared: [INPUT], created: "2026-12-01", updated: "2026-12-01",
  }, `# Quokka budget\n\n${LIVE_LINE}${EXCLUDED_LINE}`);
  const output = await bothOutputs(["recall", "--list", "--repo", repo, "--brain", dir]);
  assert.equal((output.normal + output.json).toLowerCase().includes(EXCLUDED_WORD), false, output.json);
  const memory = JSON.parse(output.json).data.memories.find((entry: { id: string }) => entry.id === "mem-bbbb0001");
  assert.equal(memory.path, null);
  assert.equal(memory.cite, "memory mem-bbbb0001, title withheld: awaiting cleanup");
});

test("recall --list says when an Area or a memory it can't read may be missing, with none of the file's text (eligibility.md §3)", async (context) => {
  const broken = {
    "areas/salary-zebra95k.md": "---\nid: area-brkn0001\ntype: area\ntitle: Salary is ZEBRA95k: from May\ntrack: [zebra renewals]\nlifecycle: reviewed\n---\nThe zebra salary.\n",
    "memories/2026/12/2026-12-01-salary-zebra95k.md": "---\nid: mem-brkn0001\ntype: memory\ntitle: Salary is ZEBRA95k: from May\nscope: general\nlifecycle: reviewed\n---\nThe zebra salary.\n",
  };
  const message = "1 file left out: frontmatter that can't be parsed. Run brain lint to see which.";
  const { dir } = await answersWorld(context);
  const list = ["recall", "--list", "--repo", dir, "--brain", dir];
  const healthy = await bothOutputs(list);
  assert.deepEqual(healthy.warnings, []);
  assert.doesNotMatch(healthy.normal, /warning/);
  for (const [path, text] of Object.entries(broken)) {
    await writeFile(join(dir, path), text);
    const output = await bothOutputs(list);
    assert.deepEqual(output.warnings, [{ code: "UNPARSEABLE", message }], path);
    assert.equal(output.normal, `${healthy.normal}warning: ${message}\n`, path);
    assert.doesNotMatch(output.normal + output.json, /zebra|salary|brkn0001/i, path);
    await rm(join(dir, path));
  }
});

test("a question changes no knowledge: the home brain gains one log line of counts, and a linked repository writes nothing (log.md §5.11)", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const before = await filesOf(dir);
  const repoBefore = await filesOf(repo);

  for (const where of [["--brain", dir, "--repo", repo], ["--brain", dir]]) {
    for (const args of [["query", "--candidates", "vendor database"], ["query", "--read", INPUT], ["recall", "--pack"]]) await brain([...args, ...where, "--json"]);
  }
  assert.deepEqual(await filesOf(dir), before, "reading for an answer writes nothing in the brain");
  assert.deepEqual(await filesOf(repo), repoBefore, "nor in the linked repository");

  const logged = await brain(["log", "query", "-", "notes_read=3", "seconds=41", "--brain", dir, "--now", "2027-01-02T03:04:05Z", "--json"]);
  assert.equal(logged.code, 0, logged.stdout);
  assert.equal(logged.json.data.line, '- 2027-01-02T03:04:05Z query - "" notes_read=3 seconds=41');
  const after = await filesOf(dir);
  assert.deepEqual([...after.keys()].filter((path) => after.get(path) !== before.get(path)), [logged.json.data.path], "only the log changed");

  const skill = await readFile(join(import.meta.dirname, "../.agents/skills/brain-query/SKILL.md"), "utf8");
  const step = skill.split("\n").find((line) => line.includes("`brain log query -"))!;
  assert.match(step, /from the brain repo only/);
  assert.match(step, /In a linked repo, skip this step/);
});
