import assert from "node:assert/strict";
import { ChildProcess, execFile } from "node:child_process";
import { chmod, mkdir, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { Socket } from "node:net";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { keyLayer } from "../src/lib/answers.ts";
import { openBrain } from "../src/lib/brain.ts";
import { carriedText } from "../src/lib/carried-text.ts";
import { buildForms, DESTINATIONS, readPackContent, type PackContent } from "../src/lib/pack.ts";
import { selectKeyLayer } from "../src/lib/key-layer.ts";
import { estimateTokens } from "../src/lib/recall.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { answersWorld, AREA, EXCLUDED_LINE, EXCLUDED_WORD, INPUT, LIVE_LINE, MEMORY, PROJECT, put } from "./answers-world.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const exec = promisify(execFile);
const NOW = "2026-12-10T10:00:00Z";
const MARIA = "per-3h8w2n6c";
const FULL = "packs/chatgpt.md";
const SHORT = "packs/chatgpt-short.md";
const PROJECT_FILE = "projects/acme-website/project.md";

async function cli(dir: string, args: string[], now = NOW) {
  setInstalledProductRootForTests(await testPackageRoot());
  const run = async (extra: string[]) => {
    const out: string[] = [];
    const io = { write: (value: string) => out.push(value) };
    const code = await runCli([...args, "--brain", dir, "--now", now, ...extra], { io: { stdout: io, stderr: io }, env: { PATH: "" }, homeDirectory: dirname(dir), hostname: "this-host" });
    return { code, text: out.join("") };
  };
  const { code, text } = await run(["--json"]);
  return { code, text, json: JSON.parse(text), human: async () => (await run([])).text };
}

async function tracked(dir: string): Promise<void> {
  for (const args of [["init", "-q", "-b", "main"], ["config", "user.email", "t@example.com"], ["config", "user.name", "T"], ["config", "commit.gpgsign", "false"]]) await exec("git", args, { cwd: dir });
}

const read = (dir: string, path: string) => readFile(join(dir, path), "utf8");
const readIfAny = (dir: string, path: string) => read(dir, path).catch(() => null);

async function edit(dir: string, path: string, from: string | RegExp, to: string): Promise<void> {
  const text = await read(dir, path);
  const next = text.replace(from, () => to);
  assert.notEqual(next, text, `${path}: ${String(from)}`);
  await writeFile(join(dir, path), next);
}

async function rules(dir: string, ...lines: string[]): Promise<void> {
  await writeFile(join(dir, "AGENTS.md"), `${await read(dir, "AGENTS.md")}\n${lines.join("\n")}\n`);
}

const dates = { created: "2026-12-01", updated: "2026-12-01" };
const area = (dir: string, id: string, title: string, extra: Record<string, unknown> = {}, body = "An Area.\n") =>
  put(dir, `areas/${id}.md`, { id, type: "area", title, summary: `${title} in a line.`, lifecycle: "reviewed", ...dates, ...extra }, body);
const project = (dir: string, id: string, title: string, fields: Record<string, unknown>, extra: Record<string, unknown> = {}, body = "A project.\n") =>
  put(dir, `projects/${id}/project.md`, { id, type: "project", title, summary: `${title} in a line.`, lifecycle: "reviewed", ...dates, notion_fields: fields, ...extra }, body);
const person = (dir: string, id: string, title: string, extra: Record<string, unknown> = {}, body = "A person.\n") =>
  put(dir, `knowledge/people/${id}.md`, { id, type: "person", title, summary: `${title}.`, lifecycle: "reviewed", ...dates, ...extra }, body);
const decision = (dir: string, id: string, title: string, extra: Record<string, unknown> = {}, body = "## Decision\nYes.\n") =>
  put(dir, `knowledge/decisions/${id}.md`, { id, type: "decision", title, summary: `${title}.`, lifecycle: "reviewed", assessment: "accepted", date: "2026-12-01", ...dates, ...extra }, body);
const question = (dir: string, id: string, title: string, extra: Record<string, unknown> = {}) =>
  put(dir, `knowledge/questions/${id}.md`, { id, type: "question", title, summary: `${title}.`, lifecycle: "reviewed", kind: "question", ...dates, ...extra }, "A question.\n");
const memory = (dir: string, id: string, summary: string, extra: Record<string, unknown> = {}) =>
  put(dir, `memories/2026/12/${id}.md`, { id, type: "memory", title: summary, summary, lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "acme-api", sources: ["agent:claude-code/2026-12-01-session"], ...dates, ...extra }, "Learned.\n");

test("pack chatgpt writes both forms byte for byte, and its data names them", async (context) => {
  const dir = await fixtureCopy(context);
  await rules(dir, "- Summarise meetings in three bullets", "Drop folder: ~/Documents/brain-dropbox/", "Language: English");
  await memory(dir, "mem-aaaa0001", "Keep PR descriptions short", { confidence: "inferred" });
  await area(dir, "area-aaaa0001", "Health");
  await decision(dir, "dec-aaaa0001", "Run twice a week", { area: "area-aaaa0001" });
  await decision(dir, "dec-aaaa0002", "Launch in February", { area: AREA, projects: [PROJECT], assessment: "contested" });
  await question(dir, "que-aaaa0001", "Who hosts it?", { projects: [PROJECT] });
  await question(dir, "que-aaaa0002", "The vendor may close", { projects: [PROJECT], kind: "risk" });
  await edit(dir, PROJECT_FILE, "  budget: 80000 EUR\n", `  budget: 80000 EUR\n  owner: ${MARIA}\n`);

  const run = await cli(dir, ["pack", "chatgpt"]);
  assert.equal(run.code, 0, run.text);
  const full = await read(dir, FULL);
  const short = await read(dir, SHORT);
  assert.equal(full, `# My context

From my brain on 10 Dec 2026. This is a copy: my brain may have changed since.

## My rules

- Summarise meetings in three bullets
- Language: English

## What I asked my brain to remember

- Keep PR descriptions short (inferred)

## Areas

### Clients

Paid client work for the consulting business.

### Health

Health in a line.

- Decision 2026-12-01: Run twice a week (accepted)

## Active projects

### Acme website

Rebuild of Acme's marketing website, launching February 2027.

- Area: Clients
- Goal: Grow consulting to 10k EUR per month
- Status: Active · Priority: High
- Ends: 2027-02-28
- Budget: 80000 EUR
- Launch date: 2027-02
- Owner: Maria López
- Decision 2026-12-01: Launch in February (contested)
- Open question: Who hosts it?
- Open risk: The vendor may close

## People I work with now

- Maria López — Product Manager · Acme website
`);
  assert.equal(short, `My work in short, from my brain on 10 Dec 2026.
Active projects:
- Acme website (Clients)
Areas with no active project:
- Health
Remember:
- Keep PR descriptions short (inferred)
My rules:
- Summarise meetings in three bullets
- Language: English
People I work with now:
- Maria López — Product Manager
`);
  assert.deepEqual(run.json.data, {
    destination: "chatgpt", made: "2026-12-10",
    files: [
      { form: "full", path: FULL, size: estimateTokens(full), limit: 12000, unit: "tokens" },
      { form: "short", path: SHORT, size: short.length, limit: 1500, unit: "characters" },
    ],
    left_out: [], withheld: 0, commit: null, backup: null,
  });
  assert.doesNotMatch(full + short, /maria@acme\.example|Carlos|Supabase|mobile app/, "no email of a person, and no draft");
});

test("pack claude writes its one file with the same description, and doesn't log", async (context) => {
  const dir = await fixtureCopy(context);
  const log = await read(dir, "log/2026-12.md");
  const run = await cli(dir, ["pack", "claude"]);
  assert.deepEqual(run.json.data.files.map((file: { path: string; limit: number }) => [file.path, file.limit]), [["packs/claude.md", 40000]]);
  assert.deepEqual(await readdir(join(dir, "packs")), ["claude.md"]);
  await cli(dir, ["pack", "chatgpt"]);
  assert.equal(await read(dir, FULL), await read(dir, "packs/claude.md"));
  assert.equal(await read(dir, "log/2026-12.md"), log);
});

test("a missing or unknown destination is USAGE", async (context) => {
  const dir = await fixtureCopy(context);
  for (const args of [["pack"], ["pack", "gemini"], ["pack", "toString"], ["pack", "claude", "chatgpt"]]) {
    const run = await cli(dir, args);
    assert.deepEqual([run.code, run.json.error.code], [2, "USAGE"], args.join(" "));
  }
});

test("with nothing in the key layer nothing is written", async (context) => {
  const dir = await fixtureCopy(context);
  for (const folder of ["areas", "projects", "knowledge", "goals", "memories"]) await rm(join(dir, folder), { recursive: true });
  const run = await cli(dir, ["pack", "chatgpt"]);
  assert.deepEqual(run.json.data, { destination: "chatgpt", made: "2026-12-10", files: [], left_out: [], withheld: 0, commit: null, backup: null });
  assert.equal(await run.human(), "Nothing to put in a pack yet.\n");
  assert.equal(await readIfAny(dir, FULL), null);
});

test("the key layer takes in only what §5.48.1's table marks in, in its order", async (context) => {
  const dir = await fixtureCopy(context);
  const config = JSON.parse(await read(dir, "brain.json"));
  config.owner.person = "per-aaaa0001";
  await writeFile(join(dir, "brain.json"), JSON.stringify(config));
  await area(dir, "area-aaaa0001", "Archived in Notion", { notion_fields: { archived: true } });
  await area(dir, "area-aaaa0002", "Archived here", { lifecycle: "archived" });
  await area(dir, "area-aaaa0003", "Draft Area", { lifecycle: "draft" });
  for (const [index, status] of ["Planned", "On Hold", "Done", "Cancelled"].entries()) await project(dir, `prj-bbbb000${index}`, `Project ${status}`, { status }, { people: ["per-aaaa0002"] });
  await project(dir, "prj-bbbb0004", "Project archived", { status: "Active", archived: true });
  await project(dir, "prj-aaaa0001", "B unsynced", {}, { area: "area-aaaa0001", people: ["per-aaaa0001", "per-aaaa0003", "per-aaaa0004"] });
  await project(dir, "prj-aaaa0002", "Z low", { status: "Active", priority: "Low" }, { people: ["per-aaaa0003"], facts: { client: "org-6d1f9z3k", owner: "per-zzzz0001" } });
  await project(dir, "prj-aaaa0003", "A medium", { status: "Active", priority: "Medium" });
  await person(dir, "per-aaaa0001", "The owner");
  await person(dir, "per-aaaa0002", "On no active project");
  await person(dir, "per-aaaa0003", "Ana Two");
  await person(dir, "per-aaaa0004", "Draft person", { lifecycle: "draft" });
  await decision(dir, "dec-aaaa0000", "Of a project that is out", { area: AREA, projects: ["prj-bbbb0000"] });
  await decision(dir, "dec-aaaa0009", "Superseded one", { projects: [PROJECT], assessment: "superseded" });
  for (let day = 1; day <= 7; day += 1) await decision(dir, `dec-cccc000${day}`, `Choice ${day}`, { projects: [PROJECT], date: `2026-11-0${day}` });
  for (let day = 1; day <= 7; day += 1) await question(dir, `que-cccc000${day}`, `Question ${day}`, { area: AREA, created: `2026-11-0${day}` });
  await question(dir, "que-dddd0001", "Answered", { area: AREA, answer: "Yes" });
  await question(dir, "que-dddd0002", "Dropped", { area: AREA, dropped: "2026-12-01", lifecycle: "archived" });
  await memory(dir, "mem-aaaa0001", "A general memory");
  await memory(dir, "mem-aaaa0002", "A project memory", { scope: "project", projects: [PROJECT] });
  await memory(dir, "mem-aaaa0003", "A draft memory", { lifecycle: "draft" });
  await writeFile(join(dir, ".brain"), JSON.stringify({ project: PROJECT }));

  const content = await readPackContent(await openBrain({ brainFlag: dir }));
  const { layer } = content;
  assert.deepEqual(content.memories.map((entry) => entry.id), ["mem-aaaa0001"]);
  assert.deepEqual(layer.areas.map((entry) => entry.title), ["Clients"]);
  assert.deepEqual(layer.areas[0]!.decisions, []);
  assert.deepEqual(layer.areas[0]!.questions.map((entry) => entry.title), [7, 6, 5, 4, 3, 2, 1].map((day) => `Question ${day}`));
  assert.deepEqual(layer.projects.map((entry) => entry.title), ["Acme website", "A medium", "Z low", "B unsynced"]);
  assert.deepEqual(layer.projects[0]!.decisions.map((entry) => entry.title), [7, 6, 5, 4, 3].map((day) => `Choice ${day}`));
  assert.deepEqual(layer.people.map((entry) => [entry.title, entry.projects.map((on) => on.title)]), [["Ana Two", ["Z low", "B unsynced"]], ["Maria López", ["Acme website"]]]);
  assert.equal(layer.withheld, 0);

  assert.equal((await cli(dir, ["pack", "chatgpt"])).code, 0);
  const text = await read(dir, FULL) + await read(dir, SHORT);
  assert.match(text, /^- Ana Two · Z low; B unsynced$/m);
  assert.match(text, /^- B unsynced$/m, "an Area that is out leaves no name and no brackets");
  assert.doesNotMatch(text, /Archived|Client:|Owner:|\b(?:org|per|prj|area)-[0-9a-z]{8}\b/);
});

test("a decision or a question with a stance is out, as a draft is, frees its place, and isn't counted as withheld; an empty stance is in", async (context) => {
  const dir = await fixtureCopy(context);
  await decision(dir, "dec-eeee0001", "Their reported pick", { projects: [PROJECT], date: "2026-12-09", stance: "fact" });
  await decision(dir, "dec-eeee0002", "Their own conclusion", { projects: [PROJECT], date: "2026-12-08", stance: "conclusion" });
  for (let day = 1; day <= 5; day += 1) await decision(dir, `dec-ffff000${day}`, `My choice ${day}`, { projects: [PROJECT], date: `2026-12-0${day}` });
  await decision(dir, "dec-eeee0003", "Area reported pick", { area: AREA, stance: "fact" });
  await decision(dir, "dec-eeee0004", "Area conclusion", { area: AREA, stance: "conclusion" });
  await decision(dir, "dec-eeee0005", "Area choice of mine", { area: AREA });
  await decision(dir, "dec-eeee0006", "Area choice with an empty stance", { area: AREA, date: "2026-12-02", stance: null });
  await question(dir, "que-eeee0001", "Move the launch to April?", { projects: [PROJECT], stance: "recommendation" });
  await question(dir, "que-eeee0002", "Who signs the contract?", { projects: [PROJECT] });

  const { layer } = await readPackContent(await openBrain({ brainFlag: dir }));
  const acme = layer.projects.find((entry) => entry.id === PROJECT)!;
  assert.deepEqual(acme.decisions.map((entry) => entry.title), [5, 4, 3, 2, 1].map((day) => `My choice ${day}`));
  assert.deepEqual(layer.areas.find((entry) => entry.id === AREA)!.decisions.map((entry) => entry.title), ["Area choice with an empty stance", "Area choice of mine"]);
  const questions = acme.questions.map((entry) => entry.title);
  assert.ok(questions.includes("Who signs the contract?"), questions.join(", "));
  assert.equal(questions.includes("Move the launch to April?"), false);
  assert.equal(layer.withheld, 0);

  const run = await cli(dir, ["pack", "chatgpt"]);
  assert.equal(run.code, 0, run.text);
  assert.equal(run.json.data.withheld, 0);
  const said = await read(dir, FULL) + await read(dir, SHORT) + run.text + await run.human();
  assert.match(said, /^- Decision 2026-12-05: My choice 5 \(accepted\)$/m);
  assert.match(said, /^- Decision 2026-12-01: Area choice of mine \(accepted\)$/m);
  assert.match(said, /^- Open question: Who signs the contract\?$/m);
  assert.doesNotMatch(said, /Their reported pick|Their own conclusion|Area reported pick|Area conclusion|Move the launch to April/);
});

test("a title or a summary of several lines is one line, so it can't make a heading", async (context) => {
  const dir = await fixtureCopy(context);
  await area(dir, "area-aaaa0001", "Two\n## My rules", { summary: "One\n\n# Two" });
  await cli(dir, ["pack", "chatgpt"]);
  assert.match(await read(dir, FULL), /\n### Two ## My rules\n\nOne +# Two\n/);
  assert.match(await read(dir, SHORT), /\n- Two ## My rules\n/);
});

const bare = (over: Partial<PackContent>): PackContent => ({ rules: [], memories: [], layer: { areas: [], projects: [], people: [], withheld: 0 }, warnings: [], ...over });
const ruleOf = (length: number, rule: number) => ({ rule, text: "x".repeat(length) });

test("an item that doesn't fit is refused whole and listed, the later ones are still tried, and the last line says so", () => {
  const [full, short] = buildForms("chatgpt", bare({ rules: [ruleOf(10, 1), ruleOf(36_000, 2), ruleOf(20, 3)] }), "2026-12-10");
  assert.deepEqual(full!.leftOut, [{ form: "full", item: "rule", rule: 2 }]);
  assert.equal(full!.text, `# My context\n\nFrom my brain on 10 Dec 2026. This is a copy: my brain may have changed since.\n\n## My rules\n\n- ${"x".repeat(10)}\n- ${"x".repeat(20)}\n\nSome of my context was left out of this file for its size.\n`);
  assert.deepEqual(short!.leftOut, [{ form: "short", item: "rule", rule: 2 }]);
  assert.equal(short!.text, `My work in short, from my brain on 10 Dec 2026.\nMy rules:\n- ${"x".repeat(10)}\n- ${"x".repeat(20)}\n`);
});

test("an item fits at the limit exactly, its heading, the last line and the final line feed counted", () => {
  const shortHead = "My work in short, from my brain on 10 Dec 2026.\nMy rules:\n- \n".length;
  const shortWith = (length: number) => buildForms("chatgpt", bare({ rules: [ruleOf(length, 1)] }), "2026-12-10")[1]!;
  assert.deepEqual([shortWith(1500 - shortHead).size, shortWith(1500 - shortHead).leftOut.length], [1500, 0]);
  assert.equal(shortWith(1501 - shortHead).leftOut.length, 1);

  const closed = "# My context\n\nFrom my brain on 10 Dec 2026. This is a copy: my brain may have changed since.\n\n## My rules\n\n- \n\nSome of my context was left out of this file for its size.\n".length;
  for (const destination of ["claude", "chatgpt"] as const) {
    const bytes = DESTINATIONS[destination].forms[0]!.limit * 3;
    const fullWith = (length: number) => buildForms(destination, bare({ rules: [ruleOf(length, 1)] }), "2026-12-10")[0]!;
    assert.equal(fullWith(bytes - closed).leftOut.length, 0, destination);
    assert.equal(fullWith(bytes - closed + 1).leftOut.length, 1, destination);
  }
});

test("every short form is at most 1,500 characters, whatever the key layer holds, and left_out never prints a rule's or a memory's text", async (context) => {
  const dir = await fixtureCopy(context);
  await rules(dir, ...Array.from({ length: 12 }, (_, index) => `- Rule ${index} ${"wombat ".repeat(index * 9)}`));
  for (let index = 10; index < 22; index += 1) {
    await memory(dir, `mem-aaaa00${index}`, `Memory ${index} ${"quoll ".repeat(index)}`);
    await project(dir, `prj-aaaa00${index}`, `Project 🦘 ${index} ${"é".repeat(index)}`, { status: "Active" }, { people: [`per-aaaa00${index}`] });
    await person(dir, `per-aaaa00${index}`, `Person ${index}`);
  }
  const run = await cli(dir, ["pack", "chatgpt"]);
  assert.equal(run.code, 0, run.text);
  const short = await read(dir, SHORT);
  assert.ok(short.length <= 1500, String(short.length));
  assert.equal(run.json.data.files[1].size, short.length);
  const left = run.json.data.left_out as Array<Record<string, unknown>>;
  assert.ok(left.some((entry) => entry.item === "rule") && left.some((entry) => entry.item === "memory") && left.some((entry) => entry.item === "person"), JSON.stringify(left));
  for (const entry of left) {
    const keys = entry.item === "rule" ? ["form", "item", "rule"] : entry.item === "memory" ? ["form", "item", "id"] : ["form", "item", "id", "title"];
    assert.deepEqual(Object.keys(entry), keys);
  }
  const human = await run.human();
  assert.doesNotMatch(run.text + human, /wombat|quoll/);
  for (const entry of left) assert.ok(human.includes(`Left out of the short form for its size: ${String(entry.item)} ${String(entry.rule ?? entry.title ?? entry.id)}`), JSON.stringify(entry));
});

const KEY = ["sk", "ant", "api03", "Zx9".repeat(16)].join("-");
const NOTION_PAGE = "0123456789abcdef".repeat(2);

test("each private kind refuses the whole pack, names the note and the kind, and never the value; a name passes", async (context) => {
  const cases: Array<[string, string, string]> = [
    ["key", "key", KEY],
    ["email", "email", "someone@example.invalid"],
    ["home", "home-path", "~/notes"],
    ["path", "path", "/srv/shared/brain"],
    ["Windows path", "path", "C:\\Data\\brain"],
    ["Notion id", "id", NOTION_PAGE],
    ["Notion link with a title", "id", `https://www.notion.so/Acme-website-${NOTION_PAGE}`],
    ["an id of brain.json", "id", "a1000000-0000-4000-8000-000000000004"],
  ];
  const dir = await fixtureCopy(context);
  assert.equal((await cli(dir, ["pack", "chatgpt"])).code, 0);
  const earlier = [await read(dir, FULL), await read(dir, SHORT)];
  const original = await read(dir, PROJECT_FILE);
  for (const [what, kind, value] of cases) {
    await writeFile(join(dir, PROJECT_FILE), original.replace(/^summary: .*$/m, () => `summary: 'See ${value} for it'`));
    const run = await cli(dir, ["pack", "chatgpt"]);
    assert.deepEqual([run.code, run.json.error?.code], [5, "PACK_NOT_SAFE"], `${what}: ${run.text}`);
    assert.deepEqual(run.json.error.details, [{ kind, item: "project", id: PROJECT, path: PROJECT_FILE }], what);
    const said = run.text + await run.human();
    assert.equal(said.includes(value) || said.includes(JSON.stringify(value).slice(1, -1)), false, what);
    assert.equal(said.includes("Acme website"), false, "no title, which may hold the value");
    assert.deepEqual([await read(dir, FULL), await read(dir, SHORT)], earlier, "the earlier pack stays");
  }
});

test("a refusal names the note whose text the line shows, or the rule's place in recall --list", async (context) => {
  const dir = await fixtureCopy(context);
  await rules(dir, "Drop folder: ~/Documents/brain-dropbox/", "- Write to a@example.invalid");
  await memory(dir, "mem-aaaa0001", "Ask b@example.invalid");
  await edit(dir, "areas/clients.md", "title: Clients", "title: Clients c@example.invalid");
  await edit(dir, "goals/grow-consulting-to-10k-eur-per-month.md", /^title: .*$/m, "title: Goal d@example.invalid");
  await edit(dir, "knowledge/people/maria-lopez.md", "role: Product Manager", "role: e@example.invalid");
  await decision(dir, "dec-aaaa0001", "Pay f@example.invalid", { projects: [PROJECT] });
  await question(dir, "que-aaaa0001", "Is it g@example.invalid?", { projects: [PROJECT] });
  const listed = (await cli(dir, ["recall", "--list", "--repo", dir])).json.data.rules;
  assert.equal(listed[1], "Write to a@example.invalid");
  const run = await cli(dir, ["pack", "chatgpt"]);
  assert.deepEqual(run.json.error.details, [
    { kind: "email", item: "rule", rule: 2 },
    { kind: "email", item: "memory", id: "mem-aaaa0001", path: "memories/2026/12/mem-aaaa0001.md" },
    { kind: "email", item: "area", id: AREA, path: "areas/clients.md" },
    { kind: "email", item: "goal", id: "gol-4p9r2w6t", path: "goals/grow-consulting-to-10k-eur-per-month.md" },
    { kind: "email", item: "decision", id: "dec-aaaa0001", path: "knowledge/decisions/dec-aaaa0001.md" },
    { kind: "email", item: "question", id: "que-aaaa0001", path: "knowledge/questions/que-aaaa0001.md" },
    { kind: "email", item: "person", id: MARIA, path: "knowledge/people/maria-lopez.md" },
  ]);
  assert.equal(await readIfAny(dir, FULL), null);
  assert.doesNotMatch(run.text + await run.human(), /@example/);
});

async function excludedWorld(context: TestContext): Promise<string> {
  const { dir } = await answersWorld(context);
  const partly = { sources: ["src-ex1a3b4c"], lineage_cleared: [INPUT] };
  const body = LIVE_LINE + EXCLUDED_LINE;
  await area(dir, "area-bbbb0001", "Quokka area", partly, body);
  await project(dir, "prj-bbbb0001", "Quokka project", { status: "Active" }, { ...partly, people: [MARIA] }, body);
  await person(dir, "per-bbbb0001", "Quokka person", partly, body);
  await put(dir, "goals/quokka.md", { id: "gol-bbbb0001", type: "goal", title: "Quokka goal", summary: "Quokka.", lifecycle: "reviewed", ...dates, ...partly }, body);
  await decision(dir, "dec-bbbb0002", "Quokka decision", { ...partly, projects: [PROJECT] }, `## Decision\n${body}`);
  await decision(dir, "dec-bbbb0003", "Quokka whole", { sources: ["src-ex1a3b4c"], projects: [PROJECT] }, `## Decision\nAn unsourced quokka remark.\n${EXCLUDED_LINE}`);
  await put(dir, "memories/2026/12/quokka.md", { id: "mem-bbbb0001", type: "memory", title: "Quokka", summary: "Quokka budget.", lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "acme-api", ...dates, sources: ["src-ex2a3b4c"], lineage_cleared: [INPUT] }, `${body}`);
  await project(dir, "prj-aaaa0001", "Vendor move", { status: "Active" }, { area: "area-bbbb0001", goal: "gol-bbbb0001", people: ["per-bbbb0001"], facts: { owner: "per-bbbb0001" } });
  return dir;
}

test("every read goes through the eligibility rule: a note excluded whole or in part is in no form, no list and no line of another item, and only counted", async (context) => {
  const dir = await excludedWorld(context);
  const run = await cli(dir, ["pack", "chatgpt"]);
  assert.equal(run.code, 0, run.text);
  const full = await read(dir, FULL);
  const short = await read(dir, SHORT);
  const said = full + short + run.text + await run.human();
  assert.equal(said.toLowerCase().includes(EXCLUDED_WORD), false, said);
  assert.doesNotMatch(said, /withheld: awaiting cleanup|bbbb000|The vendor stays/);
  assert.match(full, /### Vendor move\n\nVendor move in a line\.\n\n- Status: Active\n/);
  assert.match(short, /\n- Vendor move\n/);
  assert.match(full, /- Maria López — Product Manager · Acme website\n/);
  assert.equal(run.json.data.withheld, 5, "the Area, the project, the person and two decisions; a goal and a memory aren't counted");
  assert.deepEqual((await readPackContent(await openBrain({ brainFlag: dir }))).memories.map((entry) => entry.id), [MEMORY.general]);
});

test("a pack reads the brain only through the answer module", async () => {
  for (const file of ["../src/commands/pack.ts", "../src/lib/pack.ts"]) {
    const source = await readFile(join(import.meta.dirname, file), "utf8");
    assert.doesNotMatch(source, /scanNotes|parseNote|Workspace|brainTerms|readMyRules|loadSuppressions/, file);
  }
});

test("the answer module's refusals stop a pack, and an earlier one stays", async (context) => {
  const dir = await excludedWorld(context);
  await cli(dir, ["pack", "claude"]);
  const earlier = await read(dir, "packs/claude.md");
  await writeFile(join(dir, "_suppressions/broken.json"), "{");
  const refused = await cli(dir, ["pack", "claude"]);
  assert.deepEqual([refused.code, refused.json.error.code], [5, "SUPPRESSIONS_UNREADABLE"]);
  await assert.rejects(keyLayer(await openBrain({ brainFlag: dir }), { folder: dir }), { code: "SUPPRESSIONS_UNREADABLE" });
  const status = await cli(dir, ["status"]);
  assert.deepEqual(status.json.data.packs, [{ destination: "claude", made: "2026-12-10", old: null }]);
  await rm(join(dir, "_suppressions/broken.json"));
  await mkdir(join(dir, "_journal"));
  await writeFile(join(dir, "_journal/op-1234abcd.json"), "{}");
  assert.equal((await cli(dir, ["pack", "claude"])).json.error.code, "RECOVERY_NEEDED");
  assert.equal(await read(dir, "packs/claude.md"), earlier);
});

test("the files are written all or none", async (context) => {
  const dir = await fixtureCopy(context);
  await mkdir(join(dir, "packs"));
  await writeFile(join(dir, "elsewhere.md"), "mine\n");
  if (!await symlink(join(dir, "elsewhere.md"), join(dir, SHORT)).then(() => true, () => false)) return context.skip("no symbolic links here");
  for (const earlier of [null, "an earlier pack\r\n"]) {
    if (earlier !== null) await writeFile(join(dir, FULL), earlier);
    assert.equal((await cli(dir, ["pack", "chatgpt"])).json.error.code, "OUTSIDE_ROOT");
    assert.equal(await readIfAny(dir, FULL), earlier);
    assert.equal(await read(dir, "elsewhere.md"), "mine\n");
  }
});

test("a pack of a brain outside Git makes no network call and starts no process", async (context) => {
  const dir = await fixtureCopy(context);
  const connect = context.mock.method(Socket.prototype, "connect", () => { throw new Error("network"); });
  const fetched = context.mock.method(globalThis, "fetch", () => { throw new Error("network"); });
  const spawned = context.mock.method(ChildProcess.prototype as unknown as { spawn: () => void }, "spawn", () => { throw new Error("process"); });
  for (const destination of ["claude", "chatgpt"]) assert.equal((await cli(dir, ["pack", destination])).code, 0);
  assert.deepEqual([connect, fetched, spawned].map((mocked) => mocked.mock.callCount()), [0, 0, 0]);
});

const oldKeys = (status: { json: { data: { attention: { warnings: Array<{ key: string }> } } } }) => status.json.data.attention.warnings.map((warning) => warning.key).filter((key) => key.startsWith("pack-old:"));

test("status names a pack older than its key layer, and ack quiets it until the next pack", async (context) => {
  const dir = await fixtureCopy(context);
  await tracked(dir);
  const later = "2027-01-05T10:00:00Z";
  assert.deepEqual((await cli(dir, ["status"])).json.data.packs, []);
  await cli(dir, ["pack", "claude"]);
  await cli(dir, ["pack", "chatgpt"]);
  const fresh = (old: boolean) => [{ destination: "claude", made: "2026-12-10", old }, { destination: "chatgpt", made: "2026-12-10", old }];
  const same = await cli(dir, ["status"], later);
  assert.deepEqual(same.json.data.packs, fresh(false), "a later day alone makes no pack old");
  assert.deepEqual(oldKeys(same), []);
  await writeFile(join(dir, FULL), (await read(dir, FULL)).replaceAll("\n", "\r\n"));
  assert.deepEqual((await cli(dir, ["status"], later)).json.data.packs, fresh(false), "line endings aside");

  await edit(dir, "areas/clients.md", "title: Clients", "title: Customers");
  const changed = await cli(dir, ["status"], later);
  assert.deepEqual(changed.json.data.packs, fresh(true));
  assert.deepEqual(oldKeys(changed), ["pack-old:claude", "pack-old:chatgpt"]);
  const warning = changed.json.data.attention.warnings.find((entry: { key: string }) => entry.key === "pack-old:chatgpt");
  assert.equal(warning.message, 'Your context pack for ChatGPT, made on 10 Dec, is older than what your brain holds now: say "make my context pack for ChatGPT".');
  assert.equal(warning.acknowledgeable, true);

  assert.equal((await cli(dir, ["ack", "pack-old:chatgpt"], later)).code, 0);
  assert.deepEqual(oldKeys(await cli(dir, ["status"], later)), ["pack-old:claude"]);
  await edit(dir, "areas/clients.md", "title: Customers", "title: Accounts");
  assert.deepEqual(oldKeys(await cli(dir, ["status"], later)), ["pack-old:claude"], "quiet until the next pack");
  await cli(dir, ["pack", "chatgpt"], later);
  assert.deepEqual((await cli(dir, ["status"], later)).json.data.packs[1], { destination: "chatgpt", made: "2027-01-05", old: false });
  await edit(dir, "areas/clients.md", "title: Accounts", "title: Buyers");
  assert.deepEqual(oldKeys(await cli(dir, ["status"], later)), ["pack-old:claude", "pack-old:chatgpt"]);
  await rm(join(dir, "packs/claude.md"));
  assert.deepEqual(oldKeys(await cli(dir, ["status"], later)), ["pack-old:chatgpt"], "deleting the file ends the warning");
});

test("status compares the short form when it is there, and reads a file whose date is gone", async (context) => {
  const dir = await fixtureCopy(context);
  await cli(dir, ["pack", "chatgpt"]);
  await writeFile(join(dir, SHORT), `${await read(dir, SHORT)}mine\n`);
  assert.equal((await cli(dir, ["status"])).json.data.packs[0].old, true);
  await rm(join(dir, SHORT));
  assert.equal((await cli(dir, ["status"])).json.data.packs[0].old, false);
  await edit(dir, FULL, "on 10 Dec 2026.", "on 31 Feb 2026.");
  const status = await cli(dir, ["status"]);
  assert.equal(status.json.data.packs[0].made, null);
  await edit(dir, "areas/clients.md", "title: Clients", "title: Customers");
  const changed = await cli(dir, ["status"]);
  assert.ok(changed.json.data.attention.warnings.some((entry: { message: string }) => entry.message === 'Your context pack for ChatGPT is older than what your brain holds now: say "make my context pack for ChatGPT".'));
});

const DECISION_FILE = "2026-12-03-use-supabase-for-auth.md";
const MARK = `^[src-ex1a3b4c#¶1:${"0a".repeat(4)}]`;

test("carried text: a link to a file of the brain becomes its text, a bare path a note, a passage mark goes, and an id and a web link stay (§5.48.2)", () => {
  const root = join(import.meta.dirname, "no-such-brain");
  const carried = carriedText(root, ["knowledge/people/ana.md", "projects/acme/project.md"], ["knowledge/decisions/quokka.md", "projects/quokka/project.md"]);
  const cases: Array<[string, string]> = [
    ["Follow [the auth decision](../../knowledge/decisions/use-auth.md), see dec-7k2m9q4x", "Follow the auth decision, see dec-7k2m9q4x"],
    ['[Ana [the PM]](<knowledge/people/ana.md> "Ana") leads', "Ana [the PM] leads"],
    ["[Ana](./ana.md#role) and [gone](../gone/x.md)", "Ana and gone"],
    ["Not [The quokka](../decisions/quokka.md) or [Quokka [x]](knowledge/decisions/Quokka.md?a#b)", "Not a note or a note"],
    ["[Quokka](../../projects/quokka/) and [../decisions/use-auth.md](../decisions/use-auth.md)", "a note and a note"],
    ["Read knowledge/decisions/use-auth.md, `ana.md`. And **../decisions/gone.md**—now", "Read a note, `a note`. And **a note**—now"],
    ["See knowledge\\decisions\\use-auth.md:12, sources/files/plan.pdf and projects/acme", "See a note, a note and a note"],
    ["knowledge/decisions/salary-is-95k and knowledge/decisions/use%2Dauth.md", "a note and a note"],
    [`${join(root, "knowledge/decisions/use-auth.md")} is it`, "a note is it"],
    [`Launch in May. ${MARK} Then rest${MARK}`, "Launch in May. Then rest"],
    ["See [the docs](https://example.invalid/knowledge/ana.md) or https://example.invalid/a/b.md", "See [the docs](https://example.invalid/knowledge/ana.md) or https://example.invalid/a/b.md"],
    ["Design and/or build 24/7, CI/CD, 10/12/2026, areas/projects ^[inferred]", "Design and/or build 24/7, CI/CD, 10/12/2026, areas/projects ^[inferred]"],
    ["Start at src/index.ts on React/Node.js, see [the code](src/index.ts) and knowledge/decisions", "Start at src/index.ts on React/Node.js, see [the code](src/index.ts) and knowledge/decisions"],
    ["[The plan](../../sources/files/plan.pdf), ../files/plan.pdf, log/salary and src/salary.md", "The plan, a note, a note and a note"],
    ["~/notes/x.md, /srv/shared/x.md and x@example.md", "~/notes/x.md, /srv/shared/x.md and x@example.md"],
  ];
  for (const [text, expected] of cases) assert.equal(carried(text, "knowledge/people/maria.md"), expected);
});

test("an excluded note that is linked and named by a bare path leaves neither its title nor its slug in either form", async (context) => {
  const dir = await excludedWorld(context);
  const path = "knowledge/decisions/2026-12-01-quokka-budget.md";
  const naming = (up: string) => `Follow [The quokka budget](${up}${path}) and ${up}${path}`;
  await rules(dir, `- ${naming("")}`, `- See [auth](knowledge/decisions/${DECISION_FILE})`);
  await memory(dir, "mem-cccc0001", naming("../../../"));
  const long = `${"word ".repeat(57)}[The quokka budget is very long and is cut](../../../${path})`;
  await memory(dir, "mem-cccc0002", long);
  await put(dir, "memories/2026/12/mem-cccc0003.md", { id: "mem-cccc0003", type: "memory", title: "Body", lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "acme-api", sources: ["agent:claude-code/2026-12-01-session"], ...dates }, `Body: ${naming("../../../")}\n`);
  await area(dir, "area-cccc0001", `Area of ${path}`, { summary: naming("../") });
  await person(dir, "per-cccc0001", "Rosa", { facts: { role: naming("../../") } });
  await project(dir, "prj-cccc0001", "Roadmap", { status: "Active" }, { people: ["per-cccc0001"], facts: { plan: naming("../../") } });
  await decision(dir, "dec-cccc0001", naming("../../"), { projects: ["prj-cccc0001"] });
  const run = await cli(dir, ["pack", "chatgpt"]);
  assert.equal(run.code, 0, run.text);
  const full = await read(dir, FULL);
  const said = full + await read(dir, SHORT) + run.text + await run.human();
  assert.equal(said.toLowerCase().includes(EXCLUDED_WORD), false, said);
  for (const line of ["- Follow a note and a note", "- See auth", "- Body: Follow a note and a note", "### Area of a note", "- Plan: Follow a note and a note", "- Rosa — Follow a note and a note · Roadmap", "- Decision 2026-12-01: Follow a note and a note (accepted)"]) assert.ok(full.split("\n").includes(line), `${line}\n${full}`);
  assert.ok(full.includes(`${"word ".repeat(57)}a note\n`), "changed before the memory is cut");
});

test("a web link that is private still refuses the pack, and one that isn't stays", async (context) => {
  const dir = await fixtureCopy(context);
  await rules(dir, "- Read [the guide](https://example.invalid/guide.md)");
  assert.equal((await cli(dir, ["pack", "chatgpt"])).code, 0);
  assert.match(await read(dir, SHORT), /^- Read \[the guide\]\(https:\/\/example\.invalid\/guide\.md\)$/m);
  await rules(dir, `- Read [the page](https://www.notion.so/Plan-${NOTION_PAGE})`);
  assert.deepEqual((await cli(dir, ["pack", "chatgpt"])).json.error.details, [{ kind: "id", item: "rule", rule: 2 }]);
});

const QUOKKA_FILE = "knowledge/decisions/2026-12-01-quokka-budget.md";

test("a fact's key, a status, a priority, an end date, a decision's date and its assessment go through the carried-text rules too", async (context) => {
  const dir = await excludedWorld(context);
  const see = `see ${QUOKKA_FILE}`;
  await project(dir, "prj-cccc0001", "Roadmap", { status: "Active", priority: see, dates: { end: see } }, { facts: { [see]: "yes" } });
  await decision(dir, "dec-cccc0001", "Go", { projects: ["prj-cccc0001"], date: see });
  assert.equal((await cli(dir, ["pack", "chatgpt"])).code, 0);
  const full = await read(dir, FULL);
  assert.ok(full.includes("- Status: Active · Priority: see a note\n- Ends: see a note\n- See a note: yes\n- Decision see a note: Go (accepted)\n"), full);
  assert.equal(full.toLowerCase().includes(EXCLUDED_WORD), false);

  const carried = (text: string) => text.replace(/Active|accepted/, "a note");
  const notes = [
    { id: "prj-cccc0002", type: "project", path: "p.md", body: "", raw: "", attributes: { title: "P", lifecycle: "reviewed", notion_fields: { status: "Active" } } },
    { id: "dec-cccc0002", type: "decision", path: "d.md", body: "", raw: "", attributes: { title: "D", lifecycle: "reviewed", projects: ["prj-cccc0002"], assessment: "accepted", date: "2026-12-01" } },
  ];
  const [only] = selectKeyLayer(notes, () => true, {}, carried).projects;
  assert.deepEqual([only!.status, only!.decisions[0]!.assessment], ["a note", "a note"]);
});

test("a path that climbs out of the brain into one of its own folders is a file of the brain, with either separator; one to somewhere else stays", async (context) => {
  const dir = await excludedWorld(context);
  const climbing = [`..\\${QUOKKA_FILE.replaceAll("/", "\\")}`, `../../${QUOKKA_FILE}`, `./../${QUOKKA_FILE.replace(/\.md$/, "")}`, `[The quokka budget](../${QUOKKA_FILE})`];
  await rules(dir, ...climbing.map((path) => `- See ${path} first`), "- Not ../../../../etc/wombat.md");
  assert.equal((await cli(dir, ["pack", "chatgpt"])).code, 0);
  const full = await read(dir, FULL);
  assert.equal(full.split("\n").filter((line) => line === "- See a note first").length, climbing.length, full);
  assert.ok(full.includes("- Not ../../../../etc/wombat.md\n"));
  assert.equal(full.toLowerCase().includes(EXCLUDED_WORD), false);
});

test("a bare path whose real name has a space goes whole, the longest name first; with no such file the path ends at the space", async (context) => {
  const dir = await fixtureCopy(context);
  for (const path of ["sources/files/secret plan.pdf", "sources/files/secret plan.pdf copy.pdf", "sources/my files/plan.pdf", "reports/Ana's plan, (v2) #1.md"]) {
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), "A synthetic file.\n");
  }
  const cases: Array<[string, string]> = [
    ["Read sources/files/secret plan.pdf, then go", "Read a note, then go"],
    ["Read sources/files/secret plan.pdf copy.pdf now", "Read a note now"],
    ["Read ..\\sources\\files\\Secret Plan.pdf now", "Read a note now"],
    ["Read sources/my files/plan.pdf or sources/my files", "Read a note or a note"],
    ["Read reports/Ana's plan, (v2) #1.md and Ana's plan, (v2) #1.md", "Read a note and a note"],
    ["Read reports/Ana's plan, (v2) #1 now", "Read a note now"],
    ["Read sources/files/other plan.pdf now", "Read a note plan.pdf now"],
    ["My secret plan.pdf and https://example.invalid/sources/files/secret plan.pdf", "My secret plan.pdf and https://example.invalid/sources/files/secret plan.pdf"],
  ];
  await rules(dir, ...cases.map(([text]) => `- ${text}`));
  const { rules: carried } = await readPackContent(await openBrain({ brainFlag: dir }));
  assert.deepEqual(carried.map((rule) => rule.text), cases.map(([, expected]) => expected));
});

test("a folder that can't be read doesn't stop a pack", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (context) => {
  const dir = await fixtureCopy(context);
  const locked = join(dir, "locked");
  await mkdir(locked);
  await chmod(locked, 0o000);
  try {
    assert.equal((await cli(dir, ["pack", "chatgpt"])).code, 0);
  } finally {
    await chmod(locked, 0o755);
  }
});

test("a path in any folder of schema §2's tree is a file of the brain", async () => {
  const schema = await readFile(join(import.meta.dirname, "..", "spec", "schema.md"), "utf8");
  const tree = /^## 2\. Folder layout\n\n```text\n([\s\S]*?)```/m.exec(schema)![1]!;
  const folders = [...new Set([...tree.matchAll(/^├── ([\w.]+)\/|^└── ([\w.]+)\//gm)].map((match) => match[1] ?? match[2]!))];
  assert.ok(folders.includes("_agreed") && folders.includes("_connected") && folders.includes(".claude"), folders.join(", "));
  const carried = carriedText(join(import.meta.dirname, "no-such-brain"), [], []);
  assert.deepEqual(folders.filter((folder) => carried(`See ${folder}/quokka.json`, "AGENTS.md") !== "See a note"), []);
});

test("a pulled source, a connected database, its row and the files of _connected/ put nothing in a pack", async (context) => {
  const dir = await fixtureCopy(context);
  await tracked(dir);
  assert.equal((await cli(dir, ["pack", "chatgpt"])).code, 0);
  const before = [await read(dir, FULL), await read(dir, SHORT)];

  const source = (id: string, path: string, extra: Record<string, unknown>) =>
    put(dir, path, { id, type: "source", title: "Quokka source", summary: "Quokka.", area: AREA, projects: [PROJECT], people: [MARIA], ...dates, ...extra }, "The quokka text.\n");
  await source("src-aaaa0001", "sources/apps/2026-12-01-quokka-mail.md", { source_key: "app:gmail/a1", kind: "email", pulled_by: "gmail" });
  await source("src-aaaa0002", "sources/apps/2026-12-01-quokka-row.md", { source_key: "app:sheets/s1/r1", kind: "row", pulled_by: "database:quokka" });
  await mkdir(join(dir, "_connected"));
  await writeFile(join(dir, "_connected/gmail.json"), JSON.stringify({ app: "gmail", take: "Quokka mail", tag: "Quokka", tag_name: "Quokka", area: AREA, never: ["quokka bank"], when: "catch-up" }));
  await writeFile(join(dir, "_connected/passed.json"), JSON.stringify({ files: [{ rule: "drive", key: "app:drive/f1", path: "quokka plan.pdf" }], skipped: [] }));
  const config = JSON.parse(await read(dir, "brain.json"));
  config.databases = [{ name: "quokka", title: "Quokka clients", app: "notion", id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", area: AREA, state: "source", write: "no", purpose: "Quokka clients" }];
  await writeFile(join(dir, "brain.json"), JSON.stringify(config));
  assert.equal((await cli(dir, ["index"])).code, 0);
  assert.match(await read(dir, "AGENTS.md"), /^- Quokka clients \(quokka\)/m);

  const run = await cli(dir, ["pack", "chatgpt"]);
  assert.equal(run.code, 0, run.text);
  assert.deepEqual([await read(dir, FULL), await read(dir, SHORT)], before);
  await rules(dir, "- See [mail](sources/apps/2026-12-01-quokka-mail.md), sources/apps/2026-12-01-quokka-row.md and _connected/quokka.json");
  assert.equal((await cli(dir, ["pack", "chatgpt"])).code, 0);
  assert.ok((await read(dir, FULL)).includes("- See mail, a note and a note\n"));
});
