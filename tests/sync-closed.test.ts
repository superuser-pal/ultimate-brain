import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { brain, fixtureCopy } from "./helpers.ts";

const TASKS_DB = "a1000000-0000-4000-8000-00000000000b";
const PROJECT_PAGE = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
const AREA_PAGE = "1a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d";
const FACTORY_PAGE = "f1000000-0000-4000-8000-000000000001";
const BOOKMARK = "2026-12-20T09:00:00Z";

const pageId = (n: number): string => `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const minutes = (base: string, n: number): string => new Date(Date.parse(base) + n * 60_000).toISOString().replace(/\.\d{3}Z$/, ".000Z");

interface Task { id: string; title: string; status: string; edited: string; project?: boolean; area?: boolean; factory?: boolean; documentAsked?: boolean; agent?: boolean; trash?: boolean }

const text = (content: string) => [{ type: "text", text: { content }, plain_text: content, annotations: {} }];

function notionPage(task: Task): Record<string, unknown> {
  return {
    object: "page", id: task.id, last_edited_time: task.edited, in_trash: task.trash === true,
    parent: { type: "data_source_id", data_source_id: "ds-tasks", database_id: TASKS_DB },
    properties: {
      Name: { type: "title", title: text(task.title) },
      Status: { type: "select", select: { name: task.status } },
      Project: { type: "relation", relation: task.project ? [{ id: PROJECT_PAGE }] : [], has_more: false },
      Area: { type: "relation", relation: task.area ? [{ id: AREA_PAGE }] : [], has_more: false },
      Factory: { type: "relation", relation: task.factory ? [{ id: FACTORY_PAGE }] : [], has_more: false },
      "Document asked": { type: "checkbox", checkbox: task.documentAsked === true },
      Agent: { type: "select", select: task.agent ? { name: "Brain" } : null },
    },
  };
}

function runQuery(tasks: readonly Task[], query: Record<string, unknown>): Array<Record<string, unknown>> {
  const filter = (query.filter as { and: Array<Record<string, any>> }).and;
  const statuses = (filter[0]!.or as Array<Record<string, any>>).map((clause) => clause.select?.equals ?? clause.status?.equals);
  const from = Date.parse(filter[1]!.last_edited_time.on_or_after);
  const size = query.page_size as number;
  const matched = tasks.filter((task) => !task.trash && statuses.includes(task.status) && Date.parse(task.edited) >= from)
    .sort((a, b) => Date.parse(a.edited) - Date.parse(b.edited));
  const replies: Array<Record<string, unknown>> = [];
  for (let i = 0; i === 0 || i < matched.length; i += size) {
    const slice = matched.slice(i, i + size);
    replies.push({ object: "list", results: slice.map(notionPage), has_more: i + size < matched.length, next_cursor: i + size < matched.length ? "next" : null });
  }
  return replies;
}

class Space {
  dir: string;
  folder = 0;
  constructor(dir: string) { this.dir = dir; }
  async cli(args: string[], now = "2026-12-22T10:00:00Z") {
    return brain([...args, "--brain", this.dir, "--now", now, "--json"]);
  }
  async file(name: string, value: unknown): Promise<string> {
    const path = join(this.dir, "..", name);
    await writeFile(path, JSON.stringify(value));
    return path;
  }
  async replies(tasks: readonly Task[], now: string, extra: Record<string, unknown> = {}, blocks: Record<string, unknown[]> = {}): Promise<string> {
    const query = await this.cli(["sync", "closed"], now);
    assert.equal(query.code, 0, query.stdout + query.stderr);
    const folder = join(this.dir, "..", `closed-${this.folder += 1}`);
    await mkdir(folder);
    for (const [index, reply] of runQuery(tasks, query.json.data.query).entries()) await writeFile(join(folder, `closed.${index + 1}.json`), JSON.stringify(reply));
    for (const id of query.json.data.by_id as string[]) {
      const task = tasks.find((t) => t.id === id);
      await writeFile(join(folder, `page.${id}.json`), JSON.stringify(task === undefined || task.trash ? { gone: [id] } : notionPage(task)));
    }
    for (const [name, value] of Object.entries(extra)) await writeFile(join(folder, name), JSON.stringify(value));
    for (const [id, results] of Object.entries(blocks)) await writeFile(join(folder, `blocks.${id}.1.json`), JSON.stringify({ object: "list", results, has_more: false }));
    return folder;
  }
  async plan(tasks: readonly Task[], now: string, blocks: Record<string, unknown[]> = {}) {
    const folder = await this.replies(tasks, now, {}, blocks);
    const result = await this.cli(["sync", "closed", "--input", folder], now);
    assert.equal(result.code, 0, result.stdout + result.stderr);
    return { folder, plan: result.json.data, path: await this.file(`plan-${this.folder}.json`, result.json) };
  }
  async record(planPath: string, answers: Array<{ page_id: string; answer: string }>, now: string) {
    const input = await this.file(`answers-${this.folder += 1}.json`, { answers });
    return this.cli(["sync", "closed-record", "--plan", planPath, "--input", input], now);
  }
  async store() { return JSON.parse(await readFile(join(this.dir, "_assistant", "closed-tasks.json"), "utf8")); }
}

async function setUp(context: TestContext, { factories = true }: { factories?: boolean } = {}): Promise<Space> {
  const dir = await fixtureCopy(context);
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  Object.assign(config.notion.tasks.properties, { document_asked: "Document asked", agent: "Agent", factory: "Factory" });
  config.modules = { ...(config.modules ?? {}), tasks: true, factories };
  config.notion.databases = { ...config.notion.databases, factories: "f0000000-0000-4000-8000-00000000000f" };
  await writeFile(path, JSON.stringify(config, null, 2));
  return new Space(dir);
}

async function started(context: TestContext, options = {}): Promise<Space> {
  const space = await setUp(context, options);
  const first = await space.cli(["sync", "closed"], "2026-12-20T09:00:42Z");
  assert.equal(first.code, 0, first.stdout + first.stderr);
  assert.equal(first.json.data.start, true);
  assert.equal(first.json.data.query, null, "the first look reads nothing");
  assert.deepEqual(first.json.data.bookmark_after, { at: BOOKMARK, passed: [] });
  const recorded = await space.record(await space.file("start.json", first.json), [], "2026-12-20T09:00:42Z");
  assert.equal(recorded.code, 0, recorded.stdout + recorded.stderr);
  return space;
}

const task = (n: number, edited: string, extra: Partial<Task> = {}): Task => ({ id: pageId(n), title: `Task ${n}`, status: n % 2 === 0 ? "Done" : "Won't Do", edited, ...extra });

test("the first look sets the bookmark to its minute and reads nothing; then the query filters on the closed statuses and the bookmark", async (context) => {
  const space = await started(context);
  assert.deepEqual((await space.store()).bookmark, { at: BOOKMARK, passed: [] });
  const query = await space.cli(["sync", "closed"]);
  assert.deepEqual(query.json.data.query, {
    filter: { and: [{ or: [{ property: "Status", select: { equals: "Done" } }, { property: "Status", select: { equals: "Won't Do" } }] }, { timestamp: "last_edited_time", last_edited_time: { on_or_after: BOOKMARK } }] },
    sorts: [{ timestamp: "last_edited_time", direction: "ascending" }],
    page_size: 100,
  });
  assert.deepEqual(query.json.data.by_id, []);
});

test("with 5,000 closed tasks, 8 changed ones are 8 pages read; 200 are 50 a run, the rest named and read from there at the next run, none twice", async (context) => {
  const space = await started(context);
  const old = Array.from({ length: 5_000 }, (_, i) => task(i + 1, minutes("2026-11-01T08:00:00Z", i)));
  const eight = Array.from({ length: 8 }, (_, i) => task(6_000 + i, minutes("2026-12-21T08:00:00Z", i)));
  const { plan, path } = await space.plan([...old, ...eight], "2026-12-22T10:00:00Z");
  assert.equal(plan.read.length, 8);
  assert.equal(plan.left, 0);
  assert.deepEqual(plan.read.map((item: { page_id: string }) => item.page_id), eight.map((t) => t.id));
  assert.equal((await space.record(path, plan.read.map((item: { page_id: string }) => ({ page_id: item.page_id, answer: "passed" })), "2026-12-22T10:00:00Z")).code, 0);
  assert.deepEqual((await space.store()).bookmark, { at: "2026-12-22T10:00:00Z", passed: [] });

  const busy = Array.from({ length: 200 }, (_, i) => task(7_000 + i, minutes("2026-12-22T11:00:00Z", i)));
  const all = [...old, ...eight, ...busy];
  const first = await space.plan(all, "2026-12-23T09:00:00Z");
  assert.equal(first.plan.read.length, 50);
  assert.equal(first.plan.left, 150, "the rest are named");
  assert.deepEqual(first.plan.read.map((item: { page_id: string }) => item.page_id), busy.slice(0, 50).map((t) => t.id), "the oldest edit first");

  const stopped = await space.plan(all, "2026-12-23T09:05:00Z");
  assert.deepEqual(stopped.plan.read.map((item: { page_id: string }) => item.page_id), first.plan.read.map((item: { page_id: string }) => item.page_id), "a run that stopped before its record loses none");

  const answers = first.plan.read.map((item: { page_id: string }, index: number) => ({ page_id: item.page_id, answer: index < 3 ? "declined" : "passed" }));
  const done = await space.record(first.path, answers, "2026-12-23T09:10:00Z");
  assert.equal(done.code, 0, done.stdout + done.stderr);
  const stale = await space.record(first.path, answers, "2026-12-23T09:10:00Z");
  assert.equal(stale.json.error.code, "PLAN_STALE");
  const firstRecord = await space.record(stopped.path, answers, "2026-12-23T09:10:00Z");
  assert.equal(firstRecord.json.error.code, "PLAN_STALE", "an older plan never records over a newer bookmark");
  const second = await space.plan(all, "2026-12-23T10:00:00Z");
  assert.deepEqual(second.plan.read.map((item: { page_id: string }) => item.page_id), busy.slice(50, 100).map((t) => t.id), "the next run goes on from there");
  assert.equal(second.plan.left, 100);
  assert.equal(second.plan.left_out.offered, 0);
});

test("a page edited after the start is read though it was closed before; one edited before the start never is", async (context) => {
  const space = await started(context);
  const before = task(1, "2026-12-19T15:00:00.000Z");
  const touched = task(2, "2026-12-21T08:00:00.000Z");
  const { plan } = await space.plan([before, touched], "2026-12-22T10:00:00Z");
  assert.deepEqual(plan.read.map((item: { page_id: string }) => item.page_id), [touched.id]);
});

test("two hundred closed in one minute: the bookmark keeps that minute and the pages passed, and the next run takes the rest", async (context) => {
  const space = await started(context);
  const minute = "2026-12-21T08:00:00.000Z";
  const bulk = Array.from({ length: 200 }, (_, i) => task(100 + i, minute));
  const first = await space.plan(bulk, "2026-12-22T10:00:00Z");
  assert.equal(first.plan.read.length, 50);
  assert.equal(first.plan.bookmark_after.at, "2026-12-21T08:00:00Z");
  assert.equal(first.plan.bookmark_after.passed.length, 50);
  await space.record(first.path, first.plan.read.map((item: { page_id: string }) => ({ page_id: item.page_id, answer: "passed" })), "2026-12-22T10:00:00Z");
  const second = await space.plan(bulk, "2026-12-22T10:10:00Z");
  const seen = new Set(first.plan.read.map((item: { page_id: string }) => item.page_id));
  assert.equal(second.plan.read.length, 50);
  assert.ok(second.plan.read.every((item: { page_id: string }) => !seen.has(item.page_id)), "no page is read twice");
  assert.equal(second.plan.left, 100);
});

test("a Factory's task, a tracked question's task and one with Document asked are left out, and counted", async (context) => {
  const space = await started(context);
  const question = join(space.dir, "knowledge", "questions", "who-owns-the-acme-mobile-app.md");
  const text = await readFile(question, "utf8");
  await writeFile(question, text.replace(/^type: question$/m, `type: question\ntask: ${pageId(3)}`));
  const tasks = [
    task(1, "2026-12-21T08:00:00.000Z", { factory: true }),
    task(2, "2026-12-21T08:01:00.000Z", { documentAsked: true }),
    task(3, "2026-12-21T08:02:00.000Z"),
    task(4, "2026-12-21T08:03:00.000Z", { project: true, area: true, agent: true }),
  ];
  const { plan } = await space.plan(tasks, "2026-12-22T10:00:00Z");
  assert.deepEqual(plan.left_out, { factory: 1, tracked_question: 1, document_asked: 1, offered: 0 });
  assert.equal(plan.read.length, 1);
  assert.deepEqual(plan.read[0], { page_id: pageId(4), title: "Task 4", state: "done", status: "Done", last_edited: "2026-12-21T08:03:00Z", projects: ["prj-9x4t1b7e"], area: "area-2m7c4h8n", agent: true, offer: null });
});

const block = (id: string, type: string, content: string, extra: Record<string, unknown> = {}) => ({ object: "block", id, type, has_children: false, created_by: { object: "user", id: "u1", type: "person" }, [type]: { rich_text: content === "" ? [] : text(content) }, ...extra });
const bot = { created_by: { object: "user", id: "b1", type: "bot" } };

test("the page's texts: yours, nothing for empty template headings, and an agent's by its integration or the Done by the brain line", async (context) => {
  const space = await started(context);
  const [onlyHeadings, mixed] = [task(2, "2026-12-21T08:00:00.000Z"), task(4, "2026-12-21T08:01:00.000Z")];
  const blocks = {
    [onlyHeadings.id]: [block("d0000000-0000-4000-8000-000000000001", "heading_2", "What I want"), block("d0000000-0000-4000-8000-000000000002", "paragraph", ""), block("d0000000-0000-4000-8000-000000000003", "heading_2", "Done when"), block("d0000000-0000-4000-8000-000000000004", "paragraph", "")],
    [mixed.id]: [
      block("d0000000-0000-4000-8000-000000000005", "heading_2", "What I want"), block("d0000000-0000-4000-8000-000000000006", "paragraph", "Hosting needs 5 days' notice before go-live."),
      block("d0000000-0000-4000-8000-000000000007", "heading_2", "Done when"),
      block("d0000000-0000-4000-8000-000000000008", "paragraph", "The FAQ answers the five questions.", bot),
      block("d0000000-0000-4000-8000-000000000009", "paragraph", "Done by the brain, 2026-12-21: [FAQ](https://www.notion.so/x)"),
      block("d0000000-0000-4000-8000-000000000010", "bulleted_list_item", "Asked twice", { has_children: true }),
      block("d0000000-0000-4000-8000-000000000012", "image", ""),
    ],
    "d0000000-0000-4000-8000-000000000010": [block("d0000000-0000-4000-8000-000000000011", "bulleted_list_item", "No answer")],
  };
  const { plan } = await space.plan([onlyHeadings, mixed], "2026-12-22T10:00:00Z", blocks);
  const [first, second] = plan.read;
  assert.deepEqual(first.text, { yours: "", agents: "", unconverted: 0 });
  assert.equal(second.text.yours, "## What I want\n\nHosting needs 5 days' notice before go-live.\n\n## Done when\n\n- Asked twice\n  - No answer\n");
  assert.equal(second.text.agents, "The FAQ answers the five questions.\n\nDone by the brain, 2026-12-21: [FAQ](https://www.notion.so/x)\n");
  assert.equal(second.text.unconverted, 1);

  const missing = await space.replies([onlyHeadings, mixed], "2026-12-22T10:00:00Z", {}, { [mixed.id]: blocks[mixed.id]! });
  const refused = await space.cli(["sync", "closed", "--input", missing], "2026-12-22T10:00:00Z");
  assert.equal(refused.json.error.code, "INPUT_INVALID", "a block's children are read too");
});

test("one question of at most 10, the Won't Do ones first, with more waiting and the agent's marked", async (context) => {
  const space = await started(context);
  const tasks = Array.from({ length: 14 }, (_, i) => task(i + 1, minutes("2026-12-21T08:00:00Z", i), { project: true }));
  const { path, plan } = await space.plan(tasks, "2026-12-22T10:00:00Z");
  const items = plan.read.map((item: { page_id: string; state: string }, index: number) =>
    index === 0 ? { page_id: item.page_id, nothing: "tracking" } : index === 2 ? { page_id: item.page_id, why: true } : { page_id: item.page_id, keep: `Fact ${index}`, ...(index === 1 ? { by: "agent" } : {}) });
  const judged = await space.file("judged.json", { items });
  const question = await space.cli(["sync", "closed-question", "--plan", path, "--input", judged]);
  assert.equal(question.code, 0, question.stdout + question.stderr);
  const data = question.json.data;
  assert.equal(data.total, 13);
  assert.equal(data.shown.length, 10);
  assert.equal(data.waiting.length, 3);
  assert.deepEqual(data.passed, [pageId(1)]);
  const lines = data.text.split("\n");
  assert.equal(lines[0], "13 tasks you closed have something to keep:");
  assert.equal(lines[1], '  a) Task 5 (Won\'t Do): "Fact 4" → a decision on Acme website');
  assert.ok(lines.slice(1, 7).every((line: string) => line.includes("(Won't Do)")), "the Won't Do ones first");
  assert.equal(lines[6], "  f) Task 3 (Won't Do): no reason given. Why?");
  assert.equal(lines[7], '  g) Task 2 (Done, by an agent): "Fact 1"');
  assert.equal(lines[11], '  3 more wait: say "more" to see them.');
  assert.equal(lines[12], "  Take in all, all except …, or none?");
  const more = await space.cli(["sync", "closed-question", "--plan", path, "--input", judged, "--from", "11"]);
  assert.equal(more.json.data.shown.length, 3);
  assert.ok(!more.json.data.text.includes("more wait"));

  const why = await space.file("why.json", { items: items.map((item: Record<string, unknown>, index: number) => index === 3 ? { page_id: item.page_id, why: true } : item) });
  assert.equal((await space.cli(["sync", "closed-question", "--plan", path, "--input", why])).json.error.code, "INPUT_INVALID", "why? only on a Won't Do");
});

test("answers: declined isn't offered again until its page changes; a waiting one is read again by id; a yes is taken in at the next run without asking", async (context) => {
  const space = await started(context);
  const [declined, waiting, accepted] = [task(2, "2026-12-21T08:00:00.000Z"), task(4, "2026-12-21T08:01:00.000Z"), task(6, "2026-12-21T08:02:00.000Z")];
  const first = await space.plan([declined, waiting, accepted], "2026-12-22T10:00:00Z");
  const missing = await space.record(first.path, [{ page_id: declined.id, answer: "declined" }], "2026-12-22T10:00:00Z");
  assert.equal(missing.json.error.code, "INPUT_INVALID", "every page read needs its answer");
  const recorded = await space.record(first.path, [{ page_id: declined.id, answer: "declined" }, { page_id: waiting.id, answer: "waiting" }, { page_id: accepted.id, answer: "accepted" }], "2026-12-22T10:00:00Z");
  assert.equal(recorded.code, 0, recorded.stdout + recorded.stderr);
  assert.deepEqual(recorded.json.data.offers, { waiting: 1, accepted: 1, taken: 0, declined: 1, skipped: 0 });

  const next = await space.plan([declined, waiting, accepted], "2026-12-23T10:00:00Z");
  assert.deepEqual(next.plan.read.map((item: { page_id: string; offer: string }) => [item.page_id, item.offer]), [[accepted.id, "accepted"], [waiting.id, "waiting"]]);

  const changed = { ...declined, edited: "2026-12-23T11:00:00.000Z" };
  const after = await space.plan([changed, waiting, accepted], "2026-12-23T12:00:00Z");
  assert.ok(after.plan.read.some((item: { page_id: string; offer: null }) => item.page_id === declined.id && item.offer === null), "offered again once its page changed");

  const bad = await space.file("taken-bad.json", { taken: [{ page_id: accepted.id, source: "src-7n4k2m9x" }] });
  assert.equal((await space.cli(["sync", "closed-record", "--input", bad])).json.error.code, "UNKNOWN_ID");
  const reopened = await space.plan([declined, { ...waiting, status: "Doing" }, { ...accepted, trash: true }], "2026-12-23T13:00:00Z");
  assert.deepEqual(reopened.plan.reopened, [waiting.id]);
  assert.deepEqual(reopened.plan.gone, [accepted.id]);
});

test("a yes taken in becomes taken, with its task source", async (context) => {
  const space = await started(context);
  const done = task(2, "2026-12-21T08:00:00.000Z");
  const first = await space.plan([done], "2026-12-22T10:00:00Z");
  await space.record(first.path, [{ page_id: done.id, answer: "accepted" }], "2026-12-22T10:00:00Z");
  const note = await space.file("note.json", { notes: [{ type: "source", title: "Task 2", file_date: "2026-12-22", frontmatter: { source_key: `notion:${done.id}`, kind: "task" }, body: "Hosting needs 5 days' notice before go-live.\n" }] });
  const made = await space.cli(["note", "new", "--input", note]);
  assert.equal(made.code, 0, made.stdout + made.stderr);
  const source = made.json.data.created[0].id;
  const taken = await space.file("taken.json", { taken: [{ page_id: done.id, source }] });
  const result = await space.cli(["sync", "closed-record", "--input", taken]);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  const offer = (await space.store()).offers[0];
  assert.deepEqual([offer.answer, offer.source], ["taken", source]);
  const next = await space.plan([done], "2026-12-23T10:00:00Z");
  assert.equal(next.plan.read.length, 0, "an unchanged task taken in isn't offered again");
});

test("with Tasks off nothing is read, and a damaged file is refused", async (context) => {
  const space = await started(context);
  await writeFile(join(space.dir, "_assistant", "closed-tasks.json"), "{ not json");
  assert.equal((await space.cli(["sync", "closed"])).json.error.code, "CLOSED_TASKS_UNREADABLE");
  const path = join(space.dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  config.modules = { ...(config.modules ?? {}), tasks: false };
  await writeFile(path, JSON.stringify(config, null, 2));
  assert.equal((await space.cli(["sync", "closed"])).json.error.code, "MODULE_OFF");
});
