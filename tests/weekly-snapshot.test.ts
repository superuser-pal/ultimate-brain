import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { taskPage, projectPage, areaPage, area, note, project, world } from "./assistant-world.ts";
import {
  agentCalls, box, cli, date, options, page, paragraph, relation, scheduledRun, schema, select, sourceOf, status, TASK_STATUS, text, title, untilWhole, type Call, type Fake,
} from "./saved-replies-world.ts";
import { refusedInRun } from "./run-permissions.ts";
import { bodies, configure, homeOf, plan, runWeek } from "./weekly-world.ts";
import { weeklySnapshotPath } from "../src/lib/weekly-state.ts";
import { weeklyReached } from "../src/lib/weekly-reached.ts";
import { NOTION_PACE, Reader } from "../src/lib/notion-read.ts";
import { databaseNames, taskOption } from "../src/lib/space-names.ts";
import { readWeekly } from "../src/lib/weekly-snapshot.ts";

const NOW = "2026-11-09T08:00:00Z";
const DB = {
  tasks: "0d000000-0000-4000-8000-000000000001", projects: "a1000000-0000-4000-8000-00000000000a", areas: "a1000000-0000-4000-8000-00000000000b",
  inbox: "a1000000-0000-4000-8000-00000000000c", meetings: "a1000000-0000-4000-8000-00000000000d", goals: "a1000000-0000-4000-8000-00000000000e",
};
const LIST = "d1000000-0000-4000-8000-000000000001";
const SNAPSHOT = ["weekly", "snapshot"];
const row = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const created = (n: number) => new Date(Date.parse("2026-01-01T00:00:00Z") + n * 3_600_000).toISOString();

const taskRow = (n: number, name: string, parts: { due?: string; kind?: string | null; state?: string } = {}) => page(taskPage(n), DB.tasks, {
  Name: title(name), Status: status("st%3D", parts.state ?? "To Do"), Due: date("due", parts.due ?? null), Project: relation("prj", projectPage(1)), Area: relation("ara"), Kind: select("knd", parts.kind ?? null), Notes: text("nts", "never asked for"),
}, created(n));

function space(tasks: number): Fake {
  const inbox = (n: number, name: string, kind: string, state: string, brainId = "") => page(row(n), DB.inbox, { Name: title(name), Kind: select("knd", kind), "Brain Status": select("bst", state), "Brain ID": text("bid", brainId) });
  return {
    calls: [], answer: null, blocks: { [taskPage(2)]: [paragraph("Some context."), paragraph("To check: the signed contract is in the shared folder")] },
    sources: [
      { object: "data_source", id: sourceOf(LIST), title: [{ plain_text: "Reading list" }], parent: { type: "database_id", database_id: LIST }, database_parent: { type: "block_id", block_id: row(80) } },
      { object: "data_source", id: sourceOf(DB.tasks), title: [{ plain_text: "Tasks" }], parent: { type: "database_id", database_id: DB.tasks }, database_parent: { type: "workspace", workspace: true } },
    ],
    tables: {
      [DB.tasks]: {
        schema: schema({ Name: { id: "title", type: "title" }, Status: { id: "st%3D", type: "status", held: TASK_STATUS }, Due: { id: "due", type: "date" }, Project: { id: "prj", type: "relation" }, Area: { id: "ara", type: "relation" }, Kind: { id: "knd", type: "select", held: options("Task", "Question") }, Notes: { id: "nts", type: "rich_text" } }),
        pages: Array.from({ length: tasks }, (_, index) => index === 1 ? taskRow(2, "Does Priya send the contract?", { due: "2026-11-12", kind: "Question" }) : taskRow(index + 1, index === 2 ? "Example · A task" : `Task ${index + 1}`)),
      },
      [DB.projects]: {
        schema: schema({ Name: { id: "title", type: "title" }, "Brain ID": { id: "bid", type: "rich_text" }, Status: { id: "sta", type: "select", held: options("Active", "Done") }, Archived: { id: "arc", type: "checkbox" } }),
        pages: [page(projectPage(1), DB.projects, { Name: title("Harbor app"), "Brain ID": text("bid", "prj-9x4t1b7e"), Status: select("sta", "Active"), Archived: box("arc", false) })],
      },
      [DB.areas]: {
        schema: schema({ Name: { id: "title", type: "title" }, "Brain ID": { id: "bid", type: "rich_text" }, Archived: { id: "arc", type: "checkbox" } }),
        pages: [page(areaPage(1), DB.areas, { Name: title("Work"), "Brain ID": text("bid", "area-2m7c4h8n"), Archived: box("arc", false) })],
      },
      [DB.inbox]: {
        schema: schema({ Name: { id: "title", type: "title" }, Kind: { id: "knd", type: "select", held: options("Capture", "Weekly", "Ask") }, "Brain Status": { id: "bst", type: "select", held: options("New", "Ready", "Done") }, "Brain ID": { id: "bid", type: "rich_text" } }),
        pages: [inbox(1, "A capture", "Capture", "New"), inbox(2, "Taken in", "Capture", "Done"), inbox(3, "Week of 2 Nov 2026", "Weekly", "Ready", "vw-7d2k9m4q"), inbox(4, "A question", "Ask", "New")],
      },
      [DB.meetings]: {
        schema: schema({ Name: { id: "title", type: "title" }, "Brain Status": { id: "bst", type: "select", held: options("New", "Ready", "Done") }, Date: { id: "dt", type: "date" }, Area: { id: "ara", type: "relation" } }),
        pages: [1, 2].map((n) => page(row(20 + n), DB.meetings, { Name: title(`Meeting ${n}`), "Brain Status": select("bst", "New"), Date: date("dt", n === 1 ? "2026-11-03" : "2026-12-24"), Area: relation("ara") })),
      },
    },
  };
}

async function brainWith(context: TestContext, extra: (config: any) => void = () => undefined): Promise<string> {
  const root = await world(context, [
    area("area-2m7c4h8n", "Work", { notion: areaPage(1) }),
    project("prj-9x4t1b7e", "Harbor app", "area-2m7c4h8n", { notion: projectPage(1) }),
    note({ path: "knowledge/questions/que-7h3m9q2c.md", id: "que-7h3m9q2c", type: "question", title: "Does Priya send the contract?", created: "2026-11-05", status: "open", task: taskPage(2) }),
    note({ path: "reports/2026-11-02-weekly-review.md", id: "vw-7d2k9m4q", type: "view", title: "Weekly review", view_kind: "weekly_review", week: "2026-W45", created: "2026-11-02" }),
  ], { properties: { title: "Name", status: "Status", due: "Due", project: "Project", area: "Area", kind: "Kind" } });
  await configure(root, (config) => {
    config.notion.databases = { ...config.notion.databases, projects: DB.projects, areas: DB.areas, inbox: DB.inbox, meetings: DB.meetings };
    extra(config);
  });
  return root;
}

const snapshotOf = async (root: string) => weeklySnapshotPath(await realpath(root), homeOf(root));
const made = async (root: string) => JSON.parse(await readFile(await snapshotOf(root), "utf8"));

test("the snapshot is made from the saved replies: every row once, only the needed properties asked for, side by side, and nothing typed by the agent", async (context) => {
  const root = await brainWith(context);
  const run = await scheduledRun(context);
  const fake = space(230);
  const first = await cli([...SNAPSHOT, "--now", NOW], run.env, root);
  assert.deepEqual(first.json.data.calls.map((call: Call) => call.tool), [...Array(5).fill("API-retrieve-a-database"), "API-post-search"], "independent reads come together");
  assert.equal(existsSync(await snapshotOf(root)), false, "nothing is written while a call is missing");
  const done = await untilWhole(fake, run, root, SNAPSHOT, NOW);
  assert.equal(done.code, 0, done.stderr + done.stdout);
  assert.ok(done.turns <= 7, `${done.turns} rounds`);
  const data = done.json.data;
  assert.deepEqual([data.notion, data.failure, data.examples_left_out, data.repeated, data.left_out], ["live", null, 1, {}, []]);
  const snap = await made(root);
  assert.equal(snap.tasks.length, 229);
  assert.equal(new Set(snap.tasks.map((task: any) => task.page_id)).size, 229);
  assert.deepEqual(snap.tasks[0], { page_id: taskPage(1), title: "Task 1", status: "To Do", due: null, projects: [projectPage(1)], areas: [], factories: [], created: created(1), last_edited: "2026-11-05T09:00:00.000Z", kind: null });
  assert.equal(snap.tasks[1].check, "the signed contract is in the shared folder");
  assert.deepEqual(snap.task_statuses, [{ name: "To Do", group: "todo" }, { name: "Doing", group: "in_progress" }, { name: "Waiting On", group: "todo" }, { name: "Done", group: "complete" }, { name: "Won't Do", group: "complete" }]);
  assert.deepEqual(snap.project_statuses, ["Active", "Done"]);
  assert.deepEqual(snap.weekly_rows, [{ page: row(3), week: "2026-W45", brain_status: "Ready" }]);
  assert.deepEqual(snap.inbox_captures.map((entry: any) => entry.page_id), [row(1)]);
  assert.deepEqual(snap.meetings_to_review, [{ page_id: row(21), title: "Meeting 1", date: "2026-11-03", areas: [] }]);
  assert.deepEqual(snap.databases.map((entry: any) => [entry.id, entry.title]), [[LIST, "Reading list"], [DB.tasks, "Tasks"]]);
  const queries = fake.calls.filter((call) => call.tool === "API-query-data-source");
  assert.ok(queries.every((call) => call.input.page_size === 100 && call.input.filter_properties.length > 0));
  assert.ok(queries.filter((call) => call.input.data_source_id === sourceOf(DB.tasks)).every((call) => !call.input.filter_properties.includes("nts") && call.input.filter_properties.includes("st%3D")));
  const planned = await plan(root, snap, NOW);
  assert.equal(planned.code, 0, planned.stdout + planned.stderr);
});

test("a Spanish space gives the same snapshot, its tasks' choices as you see them, and its open question's text (CC-716)", async (context) => {
  const english = await brainWith(context);
  await untilWhole(space(4), await scheduledRun(context), english, SNAPSHOT, NOW);
  const root = await brainWith(context, (config) => { config.notion.language = "es"; });
  const fake = space(4);
  const choice = (words: Record<string, string>) => (held: any) => held !== null && typeof held === "object" && typeof held.name === "string" ? { ...held, id: words[held.name] ?? held.id, name: words[held.name] ?? held.name } : held;
  const renamed = (properties: Record<string, any>, names: Record<string, string>, options: Record<string, Record<string, string>>) => Object.fromEntries(Object.entries(properties).map(([name, property]) => {
    const words = choice(options[name] ?? {});
    const held = property[property.type];
    const turned = Array.isArray(held?.options) ? { ...held, options: held.options.map(words), ...(held.groups === undefined ? {} : { groups: held.groups.map((group: any) => ({ ...group, option_ids: group.option_ids.map((id: string) => options[name]?.[id] ?? id) })) }) } : words(held);
    return [names[name] ?? name, { ...property, ...(property.name === undefined ? {} : { name: names[name] ?? name }), [property.type]: turned }];
  }));
  const taskWords = { Status: Object.fromEntries(TASK_STATUS.options.map(({ name }) => [name, taskOption("es", "Status", name)])), Kind: { Task: "Tarea", Question: "Pregunta" } };
  for (const [key, id] of Object.entries(DB)) {
    const table = fake.tables[id];
    if (table === undefined) continue;
    const { properties, options: said } = key === "tasks" ? { properties: {}, options: taskWords } : databaseNames("es", key)!;
    table.schema = renamed(table.schema, properties, said);
    for (const each of table.pages) each.properties = renamed(each.properties, properties, said);
  }
  assert.ok(Object.keys(fake.tables[DB.inbox]!.schema).includes("Nombre"), "the space is in Spanish");
  const done = await untilWhole(fake, await scheduledRun(context), root, SNAPSHOT, NOW);
  assert.equal(done.json.data.failure, null, done.stdout);
  assert.deepEqual(done.json.data.left_out, []);
  const [en, es] = [await made(english), await made(root)];
  const back = (words: Record<string, string>, name: string | null) => Object.entries(words).find(([, spanish]) => spanish === name)?.[0] ?? name;
  assert.equal(es.tasks[1].kind, "Pregunta");
  assert.deepEqual({
    ...es, as_of: en.as_of, task_statuses: es.task_statuses.map((entry: any) => ({ ...entry, name: back(taskWords.Status, entry.name) })),
    tasks: es.tasks.map((task: any) => ({ ...task, status: back(taskWords.Status, task.status), kind: back(taskWords.Kind, task.kind) })),
  }, en);
  assert.equal(es.tasks[1].check, "the signed contract is in the shared folder");
});

test("with the brain's own token the same read makes the same rows, with no call for the agent", async (context) => {
  const root = await brainWith(context);
  const run = await scheduledRun(context);
  await untilWhole(space(230), run, root, SNAPSHOT, NOW);
  const { as_of: _asOf, notion: _notion, repos: _repos, ...typed } = await made(root);
  const fake = space(230);
  const { answerOf } = await import("./saved-replies-world.ts");
  const config = JSON.parse(await readFile(join(root, "brain.json"), "utf8"));
  const { scanNotes } = await import("../src/lib/notes.ts");
  const { notes } = await scanNotes(root);
  const read = await readWeekly(new Reader(async (method, path, body) => {
    const [route, query = ""] = path.split("?");
    const [, kind, id, rest] = route!.split("/");
    const tool = kind === "databases" ? "API-retrieve-a-database" : kind === "search" ? "API-post-search" : kind === "blocks" ? "API-get-block-children" : rest === "query" ? "API-query-data-source" : "API-retrieve-a-data-source";
    assert.ok(method === "GET" || method === "POST");
    const properties = new URLSearchParams(query).getAll("filter_properties");
    return { status: 200, headers: {}, body: answerOf(fake, { tool, input: { ...(body as object), database_id: id, data_source_id: id, block_id: id, ...(properties.length === 0 ? {} : { filter_properties: properties }) } }) };
  }, { ...NOTION_PACE, interval: 0 }), { config, notes, questions: notes, local: "2026-11-09" });
  assert.deepEqual(read.live, typed);
});

test("no partial read becomes a snapshot: a missing page, a cut or malformed reply, rows of another database and another run's replies are asked for again", async (context) => {
  const root = await brainWith(context);
  const earlier = await scheduledRun(context, "run-e4r1y2x3");
  await untilWhole(space(5), earlier, root, SNAPSHOT, NOW);
  const run = await scheduledRun(context);
  const fake = space(130);
  const broken: Record<string, (whole: any) => string | null> = {
    cut: (whole) => JSON.stringify(whole).slice(0, 200), noCursor: (whole) => JSON.stringify({ ...whole, has_more: true, next_cursor: null }),
    otherRows: (whole) => JSON.stringify({ ...whole, results: [page(row(99), DB.areas, {})] }), notHere: () => null,
  };
  for (const [name, spoil] of Object.entries(broken)) {
    const own = await scheduledRun(context);
    let spoilt = 0;
    fake.answer = (call, whole) => call.tool === "API-query-data-source" && call.input.data_source_id === sourceOf(DB.tasks) && spoilt++ === 0 ? spoil(whole) : undefined;
    const done = await untilWhole(fake, own, root, SNAPSHOT, NOW);
    assert.equal(done.json.data.rows.tasks, 129, name);
    assert.deepEqual([done.json.data.notion, done.json.data.failure], ["live", null], name);
  }
  fake.answer = null;
  const foreign = { ...run, env: { ...run.env, UB_RUN_FOLDER: earlier.files, UB_RUN_REPLIES: earlier.replies } };
  const fresh = await cli([...SNAPSHOT, "--now", NOW], foreign.env, root);
  assert.equal(fresh.json.data.saved, 0, "an earlier run's replies count for nothing");
  assert.ok(fresh.json.data.calls.length > 0);
});

test("a saved reply changed on disk is a call still to make", async (context) => {
  const root = await brainWith(context);
  const run = await scheduledRun(context);
  await agentCalls(space(3), run, { tool: "API-retrieve-a-database", input: { database_id: DB.tasks } });
  const [name] = await readdir(run.replies);
  assert.equal((await cli([...SNAPSHOT, "--now", NOW], run.env, root)).json.data.saved, 1);
  await writeFile(join(run.replies, name!), JSON.stringify({ object: "database", id: DB.tasks, data_sources: [] }));
  const after = await cli([...SNAPSHOT, "--now", NOW], run.env, root);
  assert.equal(after.json.data.saved, 0);
  assert.ok(after.json.data.calls.some((call: Call) => call.input.database_id === DB.tasks));
});

test("a row that moves between two pages is counted once, with its newest text, and said", async (context) => {
  const root = await brainWith(context);
  const run = await scheduledRun(context);
  const fake = space(130);
  fake.answer = (call, whole) => call.input.data_source_id === sourceOf(DB.tasks) && call.input.start_cursor !== undefined
    ? JSON.stringify({ ...whole, results: [{ ...taskRow(4, "Task 4, renamed"), last_edited_time: "2026-11-09T07:59:00.000Z" }, ...whole.results] }) : undefined;
  const done = await untilWhole(fake, run, root, SNAPSHOT, NOW);
  assert.deepEqual(done.json.data.repeated, { tasks: 1 });
  const snap = await made(root);
  assert.equal(snap.tasks.length, 129);
  assert.deepEqual(snap.tasks.filter((task: any) => task.page_id === taskPage(4)).map((task: any) => task.title), ["Task 4, renamed"]);
});

test("a database that never comes back whole makes the run brain only, named, with no row of any other; an extra is left out and named", async (context) => {
  const root = await brainWith(context);
  const run = await scheduledRun(context);
  const fake = space(130);
  fake.answer = (call) => call.input.data_source_id === sourceOf(DB.tasks) && call.input.start_cursor !== undefined ? "{\"object\":\"list\"" : undefined;
  const done = await untilWhole(fake, run, root, SNAPSHOT, NOW);
  assert.deepEqual([done.json.data.notion, done.json.data.failure, done.json.data.rows], ["unreachable", { kind: "Notion read", database: "tasks" }, {}]);
  const { as_of: _asOf, ...rest } = await made(root);
  assert.deepEqual(rest, { notion: "unreachable", repos: [] });
  const again = await scheduledRun(context);
  const extra = space(5);
  extra.answer = (call) => call.tool === "API-post-search" ? null : undefined;
  const without = await untilWhole(extra, again, root, SNAPSHOT, NOW);
  assert.deepEqual(without.json.data.left_out.map((entry: any) => entry.field), ["databases"]);
  assert.equal((await made(root)).databases, undefined);
});

test("a reply too large for the agent is asked for smaller, from the same row on", async (context) => {
  const root = await brainWith(context);
  const run = await scheduledRun(context);
  const fake = space(60);
  fake.answer = (call) => call.input.data_source_id === sourceOf(DB.tasks) && call.input.page_size > 25 ? "Error: result (4,000,000 characters across 1 line) exceeds maximum allowed tokens. Output has been saved to x." : undefined;
  const done = await untilWhole(fake, run, root, SNAPSHOT, NOW);
  assert.equal(done.json.data.rows.tasks, 59);
  assert.deepEqual([...new Set(fake.calls.filter((call) => call.input.data_source_id === sourceOf(DB.tasks) && call.input.page_size !== undefined).map((call) => call.input.page_size))], [100, 25]);
});

test("with no token and no hook the command writes nothing and names the by-hand page, and the replies stay in the run's own folder", async (context) => {
  const root = await brainWith(context);
  const run = await scheduledRun(context);
  for (const env of [{ PATH: process.env.PATH }, { ...run.env, UB_RUN_REPLIES: undefined }, { ...run.env, UB_RUN_JOB: "catch-up" }]) {
    const refused = await cli([...SNAPSHOT, "--now", NOW], env, root);
    assert.deepEqual([refused.code, refused.json.error.code], [3, "NOTION_TOKEN_NOT_IN_USE"]);
    assert.match(refused.json.error.message, /references\/snapshot\.md/);
  }
  const before = (await readdir(root, { recursive: true })).sort();
  await untilWhole(space(5), run, root, SNAPSHOT, NOW);
  assert.deepEqual((await readdir(root, { recursive: true })).sort(), before, "nothing of Notion is written in the brain");
  assert.deepEqual((await readdir(join(run.files, "notion"))).sort(), ["calls", "replies"]);
  if (process.platform !== "win32") for (const name of await readdir(join(run.files, "notion", "calls"))) assert.equal((await stat(join(run.files, "notion", "calls", name))).mode & 0o077, 0, name);
});

test("the pull of a weekly run is made from its saved replies too, whole or not at all, with the time of its oldest reply", async (context) => {
  const root = await brainWith(context, (config) => { config.notion.databases.people = ""; config.notion.tasks.properties.document_asked = ""; });
  await bodies(root, {});
  const run = await scheduledRun(context);
  const fake = space(130);
  const output = join(run.files, "pull", "snapshot.json");
  const begun = Date.now() - 1000;
  const done = await untilWhole(fake, run, root, ["sync", "pull", "--output", output], new Date().toISOString().replace(/\.\d{3}Z$/, "Z"));
  assert.equal(done.code, 0, done.stdout + done.stderr);
  const pulled = JSON.parse(await readFile(output, "utf8"));
  assert.ok(Date.parse(pulled.read_from) >= begun - 1000 && Date.parse(pulled.read_from) <= Date.now());
  assert.deepEqual(done.json.data.calls, []);
  assert.ok(pulled.rows.some((entry: any) => entry.page_id === areaPage(1)));
  const gone = await scheduledRun(context);
  fake.answer = (call) => call.input.data_source_id === sourceOf(DB.areas) && call.tool === "API-query-data-source" ? null : undefined;
  const target = join(gone.files, "pull", "snapshot.json");
  const stopped = await untilWhole(fake, gone, root, ["sync", "pull", "--output", target], new Date().toISOString().replace(/\.\d{3}Z$/, "Z"));
  assert.deepEqual([stopped.json.error.code, stopped.json.error.details.database, existsSync(target)], ["NOTION_READ_INCOMPLETE", "areas", false]);
});

const nowStamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

test("a scheduled run publishes the week from the plan the program saved: no redirect, no retyping, and only then is the week published (CC-716)", async (context) => {
  const root = await brainWith(context, (config) => { config.notion.databases.people = ""; config.notion.tasks.properties.document_asked = ""; config.settings = { ...config.settings, publish: "auto" }; });
  await bodies(root, {});
  const run = await scheduledRun(context);
  const fake = space(130);
  const started = nowStamp();
  const inRun = async (...args: string[]) => {
    const command = ["brain", ...args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)), "--brain", ".", "--json"].join(" ");
    assert.equal(refusedInRun(command, run.files), false, command);
    return cli(args, run.env, root);
  };
  assert.equal((await untilWhole(fake, run, root, SNAPSHOT, started)).code, 0);
  assert.equal(await weeklyReached(root, started), "nothing");
  const week = await runWeek(root, await made(root), nowStamp(), { publish: true });
  assert.equal(week.record!.code, 0, week.record!.stdout + week.record!.stderr);
  assert.equal(await weeklyReached(root, started), "report");
  const report = week.record!.json.data.id;

  const snapshot = join(run.files, "pull", "snapshot.json");
  const planFile = join(run.files, "pull", "plan.json");
  assert.equal((await untilWhole(fake, run, root, ["sync", "pull", "--output", snapshot], nowStamp())).code, 0);
  const planned = await inRun("sync", "plan", "--input", snapshot, "--output", planFile);
  assert.equal(planned.code, 0, planned.stdout);
  assert.ok(planned.stdout.length < 1500, `the plan isn't shown: ${planned.stdout.length} characters`);
  const rendered = await inRun("sync", "render", "--ids", report, "--plan", planFile);
  assert.equal(rendered.code, 0, rendered.stdout);
  const [item] = rendered.json.data.items;
  assert.deepEqual([item.id, item.action, item.database], [report, "create", "inbox"]);
  assert.equal(await weeklyReached(root, started), "report", "a render writes nothing");
  const renderFile = join(run.files, "pull", "render-1.json");
  const kept = await inRun("sync", "render", "--ids", report, "--plan", planFile, "--output", renderFile);
  assert.deepEqual(kept.json.data, { output: renderFile, counts: { items: 1, errors: 0, skipped: 0 }, errors: [], skipped: [] });
  assert.deepEqual(JSON.parse(await readFile(renderFile, "utf8")).items, rendered.json.data.items);
  assert.equal((await inRun("sync", "render", "--pending", renderFile)).code, 0, "the next command takes the file as it is");
  const records = join(run.files, "records.json");
  await writeFile(records, JSON.stringify({ records: [{ id: report, notion: row(40), synced_at: nowStamp(), published: item.published }] }));
  const recorded = await inRun("sync", "record", "--input", records);
  assert.equal(recorded.code, 0, recorded.stdout);
  assert.equal(await weeklyReached(root, started), "published");
});

test("a scheduled run's refusals are Claude Code's own, recorded by eval/e2e/refusals.mjs (CC-716)", async () => {
  const { commands } = JSON.parse(await readFile(join(import.meta.dirname, "fixtures", "run-refusals.json"), "utf8")) as { commands: Array<{ command: string; refused: boolean }> };
  for (const { command, refused } of commands) assert.equal(refusedInRun(command.replace(/<(\w+)>/g, "/run/$1"), "/run/files"), refused, command);
  assert.ok(commands.some(({ command, refused }) => refused && /sync plan .*; echo \$\?$/.test(command)), "the call the measured run of 2026-12-25 gave up on");
});

test("sync plan --output saves the same plan it prints, outside the brain, in a new file only (CC-716)", async (context) => {
  const root = await brainWith(context, (config) => { config.notion.databases.people = ""; config.notion.tasks.properties.document_asked = ""; });
  await bodies(root, {});
  const run = await scheduledRun(context);
  const snapshot = join(run.files, "pull", "snapshot.json");
  await untilWhole(space(5), run, root, ["sync", "pull", "--output", snapshot], nowStamp());
  const target = join(run.files, "pull", "plan.json");
  const saved = await cli(["sync", "plan", "--input", snapshot, "--output", target], run.env, root);
  const plan = JSON.parse(await readFile(target, "utf8"));
  const printed = (await cli(["sync", "plan", "--input", snapshot], run.env, root)).json.data;
  assert.deepEqual(Object.keys(plan), Object.keys(printed));
  assert.deepEqual(saved.json.data, { output: target, counts: Object.fromEntries(Object.entries(printed).filter(([, list]) => Array.isArray(list)).map(([name, list]) => [name, (list as unknown[]).length])) });
  if (process.platform !== "win32") assert.equal((await stat(target)).mode & 0o777, 0o600);
  const before = await readFile(target, "utf8");
  for (const [output, why] of [[target, /there already/], [join(root, "plan.json"), /outside the brain/], [join(root, "reports", "plan.json"), /outside the brain/], ["plan.json", /absolute/], [join(run.files, "none", "plan.json"), /isn't there/]] as const) {
    const refused = await cli(["sync", "plan", "--input", snapshot, "--output", output], run.env, root);
    assert.deepEqual([refused.code, refused.json.error.code], [2, "USAGE"], output);
    assert.match(refused.json.error.message, why);
  }
  assert.equal(await readFile(target, "utf8"), before);
  assert.ok(!existsSync(join(root, "plan.json")) && !existsSync(join(root, "reports", "plan.json")));
});

test("a reply the program asked for is one line whatever its tool; the agent's own call, or the same one again, stays whole (CC-716)", async (context) => {
  const root = await brainWith(context);
  await bodies(root, {});
  const run = await scheduledRun(context);
  const fake = space(130);
  await untilWhole(fake, run, root, SNAPSHOT, NOW);
  const asked = fake.calls.find((call) => call.tool === "API-get-block-children")!;
  fake.blocks[taskPage(2)] = Array.from({ length: 30 }, (_, index) => paragraph(`Line ${index}`));
  assert.ok(!(await agentCalls(fake, run, asked))!.includes("updatedToolOutput"), "already answered, so this one is the agent's own");
  const other = await scheduledRun(context, "run-b2c3d4e5");
  const shown: string[] = [];
  for (let turn = 0; turn < 10; turn += 1) {
    const { calls = [] } = (await cli([...SNAPSHOT, "--now", NOW], other.env, root)).json.data as { calls?: Call[] };
    for (const call of calls) if (call.tool === "API-get-block-children") shown.push((await agentCalls(fake, other, call))!); else await agentCalls(fake, other, call);
    if (calls.length === 0) break;
  }
  assert.equal(shown.length, 1);
  assert.match(shown[0]!, /updatedToolOutput.*rows\\":30/);
  const own = await agentCalls(fake, other, { tool: "API-retrieve-a-page", input: { page_id: taskPage(3) } });
  assert.ok(!own!.includes("updatedToolOutput"));
});
