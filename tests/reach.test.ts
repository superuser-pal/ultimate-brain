import assert from "node:assert/strict";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { openBrain } from "../src/lib/brain.ts";
import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { buildPlan, parseSnapshot, render } from "../src/lib/sync.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { areaPage, areaRow, daysAgo, area, meeting, note, project, projectPage, projectRow, snapshot, task, world } from "./assistant-world.ts";
import { AREA, PROJECT, put } from "./answers-world.ts";
import { agreeAllNotes, brain as cli, withPassages } from "./helpers.ts";
import { ask, desktopWorld, refused } from "./mcp-world.ts";
import { plan, runWeek } from "./weekly-world.ts";

const NOW = "2026-12-10T09:00:00Z";
const SECRET = /narwhal|cccc000|c9000000/i;
const PAGE = (n: number) => `c9000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const PRICE = "dec-cccc0001";
const PRICE_PATH = "knowledge/decisions/narwhal-price.md";
const NADIA = "per-cccc0002";
const SIDE = "prj-cccc0003";
const CALL = "mtg-cccc0004";
const ASKED = "que-cccc0005";
const FILE = "src-cccc0006";
const OPEN = "dec-dddd0001";
const OPEN_PATH = "knowledge/decisions/open-plan.md";
const LAUNCH = "ref-dddd0003";
const PROJECT_PATH = "projects/acme-website/project.md";
const AREA_PATH = "areas/clients.md";
const dates = { created: "2026-12-04", updated: "2026-12-04" };

const read = (dir: string, path: string) => readFile(join(dir, path), "utf8");
async function edit(dir: string, path: string, change: (attributes: Record<string, any>) => void, body: (text: string) => string = (text) => text): Promise<void> {
  const document = parseFrontmatter(await read(dir, path));
  change(document.attributes);
  document.body = body(document.body);
  await writeFile(join(dir, path), serializeFrontmatter(document));
}
let files = 0;
async function run(dir: string, args: string[], input?: unknown) {
  const extra: string[] = [];
  if (input !== undefined) { const path = join(dir, "..", `reach-${files += 1}.json`); await writeFile(path, JSON.stringify(input)); extra.push("--input", path); }
  return cli([...args, ...extra, "--brain", dir, "--now", NOW, "--json"], join(dir, ".."));
}
async function changed(dir: string): Promise<any> {
  const { json } = await run(dir, ["sync", "render", "--preview", "--changed"]);
  assert.ok(Array.isArray(json.data?.items), JSON.stringify(json));
  return json.data;
}
async function ok(dir: string, args: string[], input?: unknown): Promise<any> {
  const result = await run(dir, args, input);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  return result.json.data;
}
const silent = (value: unknown, what: string) => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  const at = text.search(SECRET);
  assert.equal(at, -1, `${what}: ${text.slice(Math.max(0, at - 160), at + 160)}`);
};

async function kept(context: TestContext, marked = true) {
  const desktop = await desktopWorld(context);
  const { dir } = desktop;
  const reach = marked ? { reach: "local" } : {};
  const common = { lifecycle: "reviewed", ...dates, ...reach };
  await put(dir, PRICE_PATH, { id: PRICE, type: "decision", title: "The narwhal price", summary: "The narwhal price is 90k.", assessment: "accepted", date: "2026-12-04", area: AREA, projects: [PROJECT], aliases: ["website launch"], ...common }, "## Decision\nThe narwhal price is 90k for the website launch.\n");
  await put(dir, "knowledge/people/nadia-narwhal.md", { id: NADIA, type: "person", title: "Nadia Narwhal", summary: "A narwhal buyer.", projects: [PROJECT], ...common }, "Buys.\n");
  await put(dir, "projects/narwhal-side/project.md", { id: SIDE, type: "project", title: "Narwhal side", summary: "A narwhal project.", area: AREA, notion_fields: { status: "Active", as_of: NOW }, ...common }, "Side.\n");
  await put(dir, "knowledge/meetings/narwhal-call.md", { id: CALL, type: "meeting", title: "Narwhal call", summary: "About the narwhal.", date: "2026-12-04", area: AREA, projects: [PROJECT], ...common }, "Talk.\n");
  await put(dir, "knowledge/questions/narwhal-when.md", { id: ASKED, type: "question", title: "When does the narwhal land?", summary: "Narwhal date.", kind: "question", area: AREA, projects: [PROJECT], ...common }, "Open.\n");
  await put(dir, "sources/text/narwhal-file.md", { id: FILE, type: "source", title: "Narwhal file", source_key: "text:narwhal", kind: "document", captured: NOW, content_hash: "c".repeat(64), ...reach }, "Narwhal text.\n");
  await put(dir, OPEN_PATH, { id: OPEN, type: "decision", title: "The open plan", summary: "We launch the open plan.", lifecycle: "reviewed", assessment: "accepted", date: "2026-12-04", deciders: [NADIA, "per-3h8w2n6c"], area: AREA, projects: [PROJECT, SIDE], ...dates }, "## Decision\nLaunch, as in [The narwhal price](narwhal-price.md).\n");
  await put(dir, "knowledge/references/launch-notes.md", { id: LAUNCH, type: "reference", title: "Launch notes", summary: "How we launch.", lifecycle: "reviewed", origin: "learned", area: AREA, projects: [PROJECT, SIDE], ...dates }, "Start from [The narwhal price](../decisions/narwhal-price.md).\n");
  await edit(dir, PROJECT_PATH, (a) => { a.people = [...a.people, NADIA]; }, (body) => `${body}\nRests on [The narwhal price](../../${PRICE_PATH}).\n`);
  await databases(dir);
  return desktop;
}
async function databases(dir: string): Promise<void> {
  const config = JSON.parse(await read(dir, "brain.json"));
  config.notion.databases = { ...config.notion.databases, documents: "a1000000-0000-4000-8000-00000000000c", inbox: "a1000000-0000-4000-8000-00000000000d" };
  await writeFile(join(dir, "brain.json"), JSON.stringify(config, null, 2));
}
const payloads = async (dir: string, id: string) => render(await Workspace.open(await openBrain({ brainFlag: dir, env: {} })), new Date(NOW), [id]).items;
const mark = (dir: string, path: string) => edit(dir, path, (a) => { a.reach = "local"; });

test("the five tools never show, count or name a local note, and a shared note that links to it reads \"a note\"", async (context) => {
  const { dir } = await kept(context);
  const plain = await kept(context, false);
  const visible = await ask(plain.dir, "search_brain", { question: "narwhal price" });
  assert.match(JSON.stringify(visible), SECRET, "the same note without the mark is found");

  for (const question of ["narwhal price", "90k", "website launch", "Nadia", "open plan"]) silent(await ask(dir, "search_brain", { question }), question);
  const found = await ask(dir, "search_brain", { question: "open plan" });
  assert.match(JSON.stringify(found), new RegExp(OPEN));
  const shared = await ask(dir, "read_note", { note_id: OPEN });
  silent(shared, "a shared note that links to it");
  assert.match(JSON.stringify(shared), /as in a note/);
  silent(await ask(dir, "list_current_work"), "current work");
  assert.match(JSON.stringify(await ask(plain.dir, "list_current_work")), SECRET);
  for (const id of [PROJECT, AREA]) silent(await ask(dir, "get_current_state", { note_id: id }), `the state of ${id}`);
  silent(await ask(dir, "capture", { title: "The narwhal price", text: "Is the website launch price 90k?", capture_key: "near-one" }).then(({ title: _title, ...reply }) => reply), "near notes");
});

test("a direct read is refused explicitly, with no title or cause, past reads included, and writes nothing", async (context) => {
  const { dir } = await kept(context);
  const before = (await readdir(dir, { recursive: true })).sort();
  for (const [name, args] of [["read_note", { note_id: PRICE }], ["read_note", { note_id: PRICE, historical: true }], ["read_note", { note_id: FILE }], ["get_current_state", { note_id: SIDE }]] as const) {
    const reply = await refused(dir, name, args);
    assert.match(JSON.stringify(reply), /NOTE_WITHHELD/, name);
    assert.match(JSON.stringify(reply), /not_eligible/);
    assert.doesNotMatch(JSON.stringify(reply), /narwhal|reach|local/i);
  }
  assert.deepEqual((await readdir(dir, { recursive: true })).sort(), before);
});

test("a mark added between two calls holds on the next one", async (context) => {
  const { dir } = await kept(context, false);
  assert.match(JSON.stringify(await ask(dir, "read_note", { note_id: PRICE })), /90k/);
  await mark(dir, PRICE_PATH);
  assert.match(JSON.stringify(await refused(dir, "read_note", { note_id: PRICE })), /NOTE_WITHHELD/);
  assert.doesNotMatch(JSON.stringify(await ask(dir, "search_brain", { question: "narwhal price" })), /90k|cccc0001/);
});

test("a mark added between two parts of one read: the next part is refused and says to read again", async (context) => {
  const { dir } = await kept(context, false);
  const long = (path: string) => edit(dir, path, () => {}, (body) => `${body}\n${"Plain words about the plan. ".repeat(3000)}\n\n## Later\nAs in [The narwhal price](narwhal-price.md).\n`);
  await long(OPEN_PATH);
  await long(PRICE_PATH);
  const [shared, own] = [await ask(dir, "read_note", { note_id: OPEN }), await ask(dir, "read_note", { note_id: PRICE })];
  await mark(dir, PRICE_PATH);
  for (const [first, code] of [[shared, "ANSWER_CHANGED"], [own, "NOTE_WITHHELD"]] as const) {
    const reply = await refused(dir, "read_note", first.next.arguments);
    assert.ok(JSON.stringify(reply).includes(code), JSON.stringify(reply));
    assert.doesNotMatch(JSON.stringify(reply), /narwhal/i);
  }
});

test("a value the schema doesn't know hides the note too, and lint reports it", async (context) => {
  const { dir } = await kept(context, false);
  await edit(dir, PRICE_PATH, (a) => { a.reach = "everyone"; });
  assert.match(JSON.stringify(await refused(dir, "read_note", { note_id: PRICE })), /NOTE_WITHHELD/);
  const lint = await run(dir, ["lint"]);
  assert.ok(lint.json.data.issues.some((issue: any) => issue.path === PRICE_PATH && JSON.stringify(issue).includes("reach")), lint.stdout);
});

test("the agent in a session still searches and reads it", async (context) => {
  const { dir } = await kept(context);
  assert.match(JSON.stringify(await ok(dir, ["query", "--candidates", "narwhal price"])), new RegExp(PRICE));
  assert.match(JSON.stringify(await ok(dir, ["query", "--read", PRICE])), /90k/);
});

test("the mark never makes a withheld note readable", async (context) => {
  const { dir } = await kept(context);
  const path = "knowledge/decisions/2026-12-01-quokka-budget.md";
  const before = await ask(dir, "read_note", { note_id: "dec-bbbb0001" });
  const search = await ask(dir, "search_brain", { question: "quokka" });
  await mark(dir, "sources/notion/2026-12-01-vendor-extract-v1.md");
  await mark(dir, path);
  assert.doesNotMatch(JSON.stringify([before, search, await ask(dir, "search_brain", { question: "quokka" })]), /quokka budget is/i);
  assert.doesNotMatch(JSON.stringify(await ok(dir, ["query", "--read", "dec-bbbb0001"])), /quokka budget is/i);
});

test("both forms of a pack leave it out, and don't count it", async (context) => {
  const { dir } = await kept(context);
  await put(dir, "memories/2026/12/narwhal.md", { id: "mem-cccc0007", type: "memory", title: "Narwhal rule", summary: "Say narwhal first.", lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "x", sources: ["agent:claude-code/2026-12-01-session"], ...dates, reach: "local" }, "Rule.\n");
  const reply = await ok(dir, ["pack", "chatgpt"]);
  silent(reply, "the reply");
  for (const name of await readdir(join(dir, "packs"))) silent(await read(dir, join("packs", name)), name);
});

test("sync render creates and updates nothing for a local note, and no other page names it", async (context) => {
  const { dir } = await kept(context);
  await ok(dir, ["views"]);
  const all = await changed(dir);
  silent(all, "the whole render");
  assert.match(all.items.find((item: any) => item.id === LAUNCH).body, /Start from a note\./);
  const named = await ok(dir, ["sync", "render", "--preview", "--ids", [PRICE, NADIA, SIDE, CALL, ASKED, OPEN].join(",")]);
  assert.deepEqual(named.skipped.filter((item: any) => item.reason === "LOCAL").map((item: any) => item.id).sort(), [PRICE, NADIA, SIDE, CALL, ASKED].sort());
  silent(named.items, "the shared note named with them");
});

test("a page published before the mark is left alone: nothing is sent, emptied or archived, and a relation already there stays", async (context) => {
  const { dir } = await kept(context);
  await edit(dir, "knowledge/people/nadia-narwhal.md", (a) => { a.notion = PAGE(2); a.notion_published = { Name: "Nadia Narwhal", Summary: "Old." }; });
  const render = await ok(dir, ["sync", "render", "--preview", "--ids", NADIA]);
  assert.deepEqual([render.items, render.skipped], [[], [{ id: NADIA, reason: "LOCAL" }]]);

  silent(await payloads(dir, PROJECT), "a relation never sent");
  await edit(dir, PROJECT_PATH, (a) => { a.notion_published = { ...a.notion_published, People: ["7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d", PAGE(2)] }; });
  const again = (await payloads(dir, PROJECT))[0]!;
  assert.deepEqual(again.published.People, ["7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d", PAGE(2)], "a relation on the page is never cleared");
  assert.equal(Object.hasOwn(again.properties, "People"), false);
});

test("once recorded, a page with a hidden link has nothing left to send, and an edit of People in Notion keeps the hidden person", async (context) => {
  const { dir } = await kept(context);
  const CARLOS_PAGE = "c8000000-0000-4000-8000-000000000001";
  await ok(dir, ["views"]);
  await edit(dir, "knowledge/people/carlos-ruiz.md", (a) => { a.notion = CARLOS_PAGE; });
  const item = (await payloads(dir, PROJECT))[0]!;
  await ok(dir, ["sync", "record"], { records: [{ id: PROJECT, notion: item.page_id, synced_at: NOW, published: item.published }] });
  assert.deepEqual((await ok(dir, ["sync", "render", "--preview", "--ids", PROJECT])).items, []);

  const MARIA_PAGE = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
  const planned = async (People: string[]) => buildPlan(await Workspace.open(await openBrain({ brainFlag: dir, env: {} })), parseSnapshot({ as_of: NOW, rows: [{ database: "projects", page_id: item.page_id, last_edited: NOW, properties: { "Brain ID": PROJECT, People } }] }));
  const same = await planned([MARIA_PAGE, CARLOS_PAGE]);
  assert.deepEqual([same.corrections, same.conflicts], [[], []], "a link never sent is no difference");
  const cleared = await planned([CARLOS_PAGE]);
  const [correction] = cleared.corrections.filter((entry: any) => entry.field === "people");
  assert.ok((correction!.value as string[]).includes(NADIA), JSON.stringify(cleared.corrections));
  assert.equal((correction!.value as string[]).includes("per-3h8w2n6c"), false);
});

test("a long shared note read in parts never shows the local note in a later part", async (context) => {
  const { dir } = await kept(context);
  await edit(dir, OPEN_PATH, () => {}, (body) => `${body}\n${"Plain words about the plan. ".repeat(3000)}\n\n## Later\nAs in [The narwhal price](narwhal-price.md).\n`);
  let part = await ask(dir, "read_note", { note_id: OPEN });
  const parts = [part];
  while (part.next !== undefined) { part = await ask(dir, "read_note", part.next.arguments); parts.push(part); }
  assert.ok(parts.length > 1);
  silent(parts, "every part");
  assert.match(part.text, /As in a note/);
});

test("a meeting that began in Notion gets its Brain Status and nothing else", async (context) => {
  const { dir } = await kept(context);
  await edit(dir, "knowledge/meetings/narwhal-call.md", (a) => { a.notion = PAGE(4); });
  const [item] = (await ok(dir, ["sync", "render", "--preview", "--ids", CALL])).items;
  assert.ok(Object.keys(item.properties).every((name) => ["Brain Status", "Ingested At"].includes(name)), JSON.stringify(item.properties));
  assert.ok(Object.hasOwn(item.properties, "Brain Status"));
  assert.deepEqual([item.action, item.body, item.sections], ["update", null, null]);
});

test("the views of a shared project and area leave it out, and a Brief written before the mark isn't shown", async (context) => {
  const { dir } = await kept(context, false);
  await ok(dir, ["views"]);
  const brief = "projects/acme-website/brief.md";
  assert.match(await read(dir, brief), /narwhal/i);
  for (const path of [PRICE_PATH, "knowledge/people/nadia-narwhal.md", "projects/narwhal-side/project.md", "knowledge/meetings/narwhal-call.md", "knowledge/questions/narwhal-when.md", "sources/text/narwhal-file.md"]) await mark(dir, path);
  const stale = await ok(dir, ["sync", "render", "--preview", "--ids", PROJECT]);
  silent(stale, "a stale brief");
  assert.match(JSON.stringify(stale), /out of date/);
  await ok(dir, ["views"]);
  for (const path of [brief, "projects/acme-website/decision-log.md", "areas/briefs/clients.md"]) silent(await read(dir, path), path);
  assert.match(await read(dir, "projects/narwhal-side/brief.md"), /narwhal/i, "a local project's own views show everything");
  const fresh = await ok(dir, ["sync", "render", "--preview", "--ids", PROJECT]);
  silent(fresh, "a fresh brief");
  assert.doesNotMatch(JSON.stringify(fresh), /out of date/);
});

test("an Area's read gathers nothing from a local note, and a read that rested on one is left out and written again", async (context) => {
  const { dir } = await kept(context, false);
  const since = await ok(dir, ["area", "read", AREA]);
  assert.match(JSON.stringify(since), SECRET);
  await ok(dir, ["area", "brief", AREA, "--by", "session"], { highlights: ["The price is settled."], recommendation: null });
  assert.match(JSON.stringify(await ok(dir, ["sync", "render", "--preview", "--ids", AREA])), /price is settled/);
  for (const path of [PRICE_PATH, "knowledge/people/nadia-narwhal.md", "projects/narwhal-side/project.md", "knowledge/meetings/narwhal-call.md", "knowledge/questions/narwhal-when.md"]) await mark(dir, path);
  assert.doesNotMatch(JSON.stringify(await ok(dir, ["sync", "render", "--preview", "--ids", AREA])), /price is settled/);
  const after = await ok(dir, ["area", "read", AREA]);
  silent(after, "the reading");
  assert.equal(after.changed, true, "the old read is written again");
});

test("a report that rests on one says so, isn't published, and shows a notice when it was published before", async (context) => {
  const { dir } = await kept(context);
  const sections = ["Where it stands", "Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"];
  const body = (line: string) => sections.map((heading) => `## ${heading}\n${line}`).join("\n\n");
  const result = await run(dir, ["report", "new"], { title: "Where we are", question: "Where?", body: body(`See [The narwhal price](../${PRICE_PATH}).`) });
  assert.deepEqual(result.json.warnings.map((warning: any) => warning.code), ["REPORT_STAYS_LOCAL"]);
  const { id, path } = result.json.data;
  const render = await changed(dir);
  assert.ok(render.skipped.some((item: any) => item.id === id && item.reason === "LOCAL"));
  assert.equal(render.items.some((item: any) => item.id === id), false);
  await edit(dir, path, (a) => { a.notion = PAGE(9); });
  const [item] = (await ok(dir, ["sync", "render", "--preview", "--ids", id])).items;
  assert.doesNotMatch(JSON.stringify({ ...item, page_id: null }), SECRET);
  assert.match(JSON.stringify(item), /out of date/);
  const clean = await run(dir, ["report", "new"], { title: "All open", question: "What?", body: body(`See [The open plan](../${OPEN_PATH}).`) });
  assert.deepEqual(clean.json.warnings ?? [], []);
});

test("a task and a checked document are refused for a local note, with the pointer; a local project brought along is left out", async (context) => {
  const { dir } = await kept(context);
  for (const [flag, id] of [["--meeting", CALL], ["--source", FILE], ["--question", ASKED]]) {
    const refusal = await run(dir, ["sync", "tasks", flag!, id!], { items: [{ ...(flag === "--question" ? {} : { title: "Call" }) }] });
    assert.equal(refusal.json.error?.code, "INPUT_INVALID", `${flag} ${refusal.stdout}`);
  }
  const named = await run(dir, ["sync", "tasks", "--direct"], { items: [{ title: "Call", projects: [PROJECT, SIDE] }] });
  assert.deepEqual([named.json.error.code, named.json.error.details[0].pointer], ["INPUT_INVALID", "/items/0/projects/1"]);
  await edit(dir, "knowledge/meetings/2026-12-03-acme-sync.md", (a) => { a.projects = [PROJECT, SIDE]; });
  const tasks = await ok(dir, ["sync", "tasks", "--meeting", "mtg-8c4n2p7w"], { items: [{ title: "Call" }] });
  silent(tasks, "the payload");
  const check = await run(dir, ["source", "check"], { original: FILE, title: "Changed", text: "New.", changes: ["Dropped: a line"], document_asked: false });
  assert.equal(check.json.error.code, "INPUT_INVALID");
  assert.equal(check.json.error.details[0].pointer, "/original");
});

test("a note that replaces a local one, or that one is merged into, takes the mark", async (context) => {
  const { dir } = await kept(context);
  const second = "dec-dddd0002";
  await put(dir, "knowledge/decisions/second-plan.md", { id: second, type: "decision", title: "The second plan", summary: "Second.", lifecycle: "reviewed", assessment: "accepted", date: "2026-12-04", ...dates }, "## Decision\nSecond.\n");
  await agreeAllNotes(dir);
  const proposals = [{ kind: "supersede", title: "Newer price", target: OPEN, supersedes: PRICE, why: "Newer.", source: "mtg-8c4n2p7w" }, { kind: "merge", title: "Same question", target: ASKED, merge_into: "que-8n3v5x1d", why: "The same.", source: "mtg-8c4n2p7w" }];
  const made = await ok(dir, ["proposal", "new"], withPassages({ proposals }));
  await ok(dir, ["apply"], { decisions: made.created.map((entry: any) => ({ proposal: entry.id, action: "approve", decided_at: NOW, decided_by: "chat" })) });
  assert.match(await read(dir, OPEN_PATH), /^reach: local$/m);
  assert.match(await read(dir, "knowledge/questions/who-owns-the-acme-mobile-app.md"), /^reach: local$/m);
  assert.doesNotMatch(await read(dir, "knowledge/decisions/second-plan.md"), /^reach:/m);
});

const HOME = "area-aaaaaaa1";
const WEEK = "2026-11-06T10:00:00Z";
const quiet = { created: daysAgo(40), updated: daysAgo(40), notion_fields: { status: "Active" } };
async function weeklyWorld(context: TestContext): Promise<string> {
  const root = await world(context, [
    area(HOME, "Home", { notion: areaPage(1) }),
    project("prj-aaaaaaa1", "Garden", HOME, { notion: projectPage(1), ...quiet }),
    project(SIDE, "Narwhal side", HOME, { notion: PAGE(3), ...quiet, reach: "local" }),
    note({ id: "dec-aaaaaaa1", type: "decision", title: "Plant in spring", projects: ["prj-aaaaaaa1"], date: daysAgo(2), created: daysAgo(2), assessment: "accepted" }),
    note({ id: PRICE, type: "decision", title: "The narwhal price", projects: ["prj-aaaaaaa1"], date: daysAgo(2), created: daysAgo(2), assessment: "accepted", reach: "local" }),
    meeting(CALL, "Narwhal call", daysAgo(2), { reach: "local" }),
  ]);
  return root;
}
const weekSnapshot = snapshot({
  tasks: [task(1, "Water it", { projects: [projectPage(1)], due: daysAgo(2) })],
  projects: [projectRow(1, "prj-aaaaaaa1", "Garden"), { ...projectRow(3, SIDE, "Narwhal side"), page_id: PAGE(3) }],
  areas: [areaRow(1, HOME, "Home")],
});

test("the weekly review plans without a local note, counts none, and refuses a line or a plan that names one", async (context) => {
  const root = await weeklyWorld(context);
  const planned = await plan(root, weekSnapshot, WEEK);
  silent(planned.json.data, "the plan");
  assert.equal(planned.json.data.inputs.meetings, 0);
  assert.ok(planned.json.data.changes.some((change: any) => change.ref === "dec-aaaaaaa1"));

  const naming = await runWeek(root, weekSnapshot, WEEK, { prose: () => ({ in_short: `See [it](../knowledge/decisions/${PRICE}.md).`, highlights: ["- Nothing new this week."], focus_first: ["- No overdue, stalled or blocked work."] }) });
  assert.equal(naming.record!.json.error.code, "INPUT_INVALID");
  assert.equal(naming.record!.json.error.details[0].pointer, "/in_short");

  const week = await runWeek(root, weekSnapshot, WEEK);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  silent(await read(root, week.record!.json.data.path), "the weekly review");
});

test("a weekly review that names a note marked afterwards isn't published, and once published sends only its Brain Status", async (context) => {
  const root = await weeklyWorld(context);
  const week = await runWeek(root, weekSnapshot, WEEK);
  const { id, path } = week.record!.json.data;
  await mark(root, "knowledge/decisions/dec-aaaaaaa1.md");
  await databases(root);
  const first = await ok(root, ["sync", "render", "--preview", "--ids", id]);
  assert.deepEqual([first.items, first.skipped], [[], [{ id, reason: "LOCAL" }]]);
  await edit(root, path, (a) => { a.notion = PAGE(8); });
  const [item] = (await ok(root, ["sync", "render", "--preview", "--ids", id])).items;
  assert.deepEqual(Object.keys(item.properties), ["Brain Status"]);
  assert.equal(item.body, null);
});
