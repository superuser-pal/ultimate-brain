import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { area, areaRow, findings, meeting, note, project, projectRow, snapshot, STATUSES, task, world, type NoteSpec } from "./assistant-world.ts";
import { committedFixture } from "./fixture-templates.ts";
import { fixtureCopy } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";
import { configure, plan, withDatabases } from "./weekly-world.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { ReadyRows } from "../src/lib/ready-inputs.ts";
import { buildForms } from "../src/lib/pack.ts";
import { memoryLine, type PackMemory } from "../src/lib/recall.ts";
import { pageTexts } from "../src/lib/closed-tasks.ts";
import { rowInEnglish, sectionName } from "../src/lib/space-names.ts";
import { untickedNote } from "../src/commands/cleanup.ts";
import { findingsTexts } from "../src/text/findings.ts";
import { inLanguage, LANGUAGES } from "../src/text/language.ts";
import { taskState } from "../src/lib/tracked-tasks.ts";
import { NOTION_TEXT, WHAT_CHANGED } from "../src/text/words.ts";

const exec = promisify(execFile);
type Json = Record<string, any>;

const ENGLISH_GONE = ["Work record\n${}", "Done by the brain, ", "File: ${}", "set Status to ${}", "every task done (${} done${, ${} dropped|}), Status still ${}", "unticked when the row was set Ready", "Set to Done in Notion"];

const NOW = "2026-11-09T08:00:00Z";
const LATER = "2026-12-10T09:00:00Z";
const HEALTH = "area-2m7c4h8n";
const PINE = "prj-9x4t1b7e";
const ACME = "prj-9x4t1b7e";
const TASK = "c0000000-0000-4000-8000-000000000051";
const P = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const M = (n: number) => `e0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const TASK_STATUS: Record<string, string> = { "To Do": "Por hacer", Doing: "En curso", "Waiting On": "En espera", Someday: "Algún día", Done: "Completado", "Won't Do": "Descartada" };
const TASK_KIND: Record<string, string> = { Task: "Tarea", Question: "Pregunta", Risk: "Riesgo" };
const PROJECT_STATUS: Record<string, string> = { Planned: "Planificado", Active: "Activo", "On Hold": "En pausa", Done: "Completado", Cancelled: "Cancelado" };
const BRAIN_STATUS: Record<string, string> = { New: "Nuevo", Ready: "Listo", Done: "Completado" };

const changed = (row: Json, name: string, words: Record<string, string>): Json => typeof row[name] === "string" ? { ...row, [name]: words[row[name]] ?? row[name] } : row;

function inSpanish(snap: Json): Json {
  const rows = (key: string, change: (row: Json) => Json) => snap[key] === undefined ? {} : { [key]: snap[key].map(change) };
  return {
    ...snap,
    ...rows("task_statuses", (row) => changed(row, "name", TASK_STATUS)),
    ...rows("tasks", (row) => changed(changed(row, "status", TASK_STATUS), "kind", TASK_KIND)),
    ...rows("projects", (row) => changed(row, "status", PROJECT_STATUS)),
    ...rows("weekly_rows", (row) => changed(row, "brain_status", BRAIN_STATUS)),
    ...rows("inbox_captures", (row) => changed(row, "brain_status", BRAIN_STATUS)),
    ...(snap.project_statuses === undefined ? {} : { project_statuses: snap.project_statuses.map((name: string) => PROJECT_STATUS[name] ?? name) }),
  };
}

const spanishSpace = (root: string) => configure(root, (config) => { config.notion.language = "es"; });

const goal = (id: string, title: string, extra: Json = {}): NoteSpec => note({ id, type: "goal", title, path: `goals/${id}.md`, why: "Synthetic.", area: HEALTH, notion_fields: { as_of: "2026-10-01T09:00:00Z", status: "Active", archived: false }, created: "2026-09-01", ...extra });

const NOTES: NoteSpec[] = [
  area(HEALTH, "Health", { notion: "a0000000-0000-4000-8000-000000000001" }),
  project(PINE, "Pinecrest signage", HEALTH, { notion: P(1) }),
  project("prj-2c6v8m3q", "Orchard fence", HEALTH, { notion: P(2), goal: "gol-4p9r2w6t" }),
  project("prj-5w9h2k7d", "Tide charts", HEALTH, { notion: P(3) }),
  project("prj-7j3n6r8x", "Kiln repair", HEALTH, { notion: P(4) }),
  goal("gol-4p9r2w6t", "Grow consulting", { updated: "2026-10-01" }),
  note({ id: "que-8d2k4m6p", type: "question", title: "Will Acme sign by 12 Nov?", path: "knowledge/questions/que-8d2k4m6p.md", kind: "question", task: TASK }),
  meeting("mtg-6k2p8w4d", "Acme check-in", "2026-11-05", { area: HEALTH }),
];

const ROWS = (): Json => ({
  ...snapshot({
    as_of: NOW, areas: [areaRow(1, HEALTH, "Health")],
    projects: [
      projectRow(1, PINE, "Pinecrest signage", { last_edited: "2026-09-01T09:00:00Z" }), projectRow(2, "prj-2c6v8m3q", "Orchard fence", { status: "Done", last_edited: "2026-11-06T09:00:00Z" }),
      projectRow(3, "prj-5w9h2k7d", "Tide charts", { status: "On Hold" }), projectRow(4, "prj-7j3n6r8x", "Kiln repair"),
    ],
    tasks: [
      task(51, "Will Acme sign by 12 Nov?", { due: "2026-11-12", kind: "Question", check: "ask Sam for the signed copy" } as never),
      task(52, "Paint the sign", { due: "2026-10-20", projects: [P(1)] }), task(53, "Order the posts", { status: "Waiting On", due: "2026-10-01", projects: [P(1)] }),
      task(54, "Buy the glaze", { status: "Done", projects: [P(4)], last_edited: "2026-11-06T09:00:00Z" }), task(55, "Rent a kiln", { status: "Won't Do", projects: [P(4)] }),
      task(56, "Read about tides", { status: "Someday", projects: [P(3)] }), task(57, "Call the printer", { status: "Doing", projects: [P(1)], last_edited: "2026-10-01T09:00:00Z" }),
    ],
  }),
  project_statuses: Object.keys(PROJECT_STATUS), goals: [],
  weekly_rows: [{ page: M(9), week: "2026-W45", brain_status: "New" }],
  inbox_captures: [{ page_id: M(1), brain_status: "New", created: "2026-10-20T09:00:00Z" }, { page_id: M(2), brain_status: "Done", created: "2026-10-01T09:00:00Z" }],
  meetings_to_review: [{ page_id: M(5), title: "Kickoff", date: "2026-10-28", areas: [] }],
});

async function both(context: TestContext): Promise<{ english: string; spanish: string }> {
  const made = async () => { const root = await world(context, NOTES, { modules: { planning: true } }); await configure(root, withDatabases); return root; };
  const [english, spanish] = [await made(), await made()];
  await spanishSpace(spanish);
  return { english, spanish };
}

const SHOWN = { ...TASK_STATUS, ...PROJECT_STATUS };

function taskWordsInSpanish(value: any, key = "", inTask = false): any {
  if (Array.isArray(value)) return value.map((item) => taskWordsInSpanish(item, key, inTask));
  if (key === "evidence" && typeof value === "string") return labelsInSpanish(value);
  if (value === null || typeof value !== "object") return inTask && ["status", "value"].includes(key) && typeof value === "string" ? TASK_STATUS[value] ?? value : value;
  const ofTask = inTask || value.kind === "task" || value.action === "set_task_status";
  return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, taskWordsInSpanish(item, name, ofTask || (name === "evidence" && String(value.signal).startsWith("task_")))]));
}

const labelsInSpanish = (text: string): string => Object.entries(SHOWN).sort(([a], [b]) => b.length - a.length)
  .reduce((out, [english, spanish]) => out.replaceAll(`mark it ${english}`, `mark it ${TASK_STATUS[english] ?? spanish}`).replaceAll(`set Status to ${english}`, `set Estado to ${spanish}`).replaceAll(`status ${english}`, `status ${spanish}`).replaceAll(`Status still ${english}`, `Estado still ${spanish}`), text);

const withoutTexts = (value: any): any => Array.isArray(value) ? value.map(withoutTexts) : value === null || typeof value !== "object" ? value
  : Object.fromEntries(Object.entries(value).filter(([key]) => !["label", "text", "report", "input_hash", "evidence_hash"].includes(key)).map(([key, item]) => [key, withoutTexts(item)]));

test("assistant findings: the same rows in Spanish and in English give the same findings, and what is offered is what the space holds", async (context) => {
  const { english, spanish } = await both(context);
  const [en, es] = [await findings(english, ROWS()), await findings(spanish, inSpanish(ROWS()))];
  assert.equal(es.code, 0, es.stdout);
  assert.ok(en.json.data.findings.length >= 4, en.stdout);
  assert.deepEqual(withoutTexts(es.json.data), withoutTexts(taskWordsInSpanish(en.json.data)));
  const of = (signal: string) => es.json.data.findings.find((finding: Json) => finding.signal === signal);
  const overdue = of("task_overdue");
  assert.equal(overdue.subject.current.status, "Por hacer", "a change is checked against the status the task has");
  assert.deepEqual(overdue.recommendations.slice(1).map((item: Json) => [item.value, item.label]), [["Completado", "mark it Completado"], ["Descartada", "mark it Descartada"]]);
  assert.deepEqual(overdue.status_offers.map((item: Json) => item.value), ["En espera", "Algún día"]);
  const report: string = es.json.data.report;
  assert.match(report, /set Estado to En pausa/);
  assert.match(report, /set Estado to Cancelado/);
  assert.doesNotMatch(report, /Status to|Status still|mark it (?:Done|Won't Do)|\bActive\b|To Do|Doing/);
  assert.equal(report, labelsInSpanish(en.json.data.report).replace(/not edited for (\d+) days?, status Doing/g, "not edited for $1 days, status En curso"));
});

test("a project change keeps the English name inside the brain, which the write turns", async (context) => {
  const { spanish } = await both(context);
  const run = await findings(spanish, inSpanish(ROWS()));
  const values = run.json.data.findings.flatMap((finding: Json) => finding.recommendations).filter((item: Json) => item.action === "set_project_status").map((item: Json) => item.value);
  assert.ok(values.includes("On Hold") && values.every((value: string) => value in PROJECT_STATUS), values.join());
});

test("advice names a status and a property as your space does, in whichever language you are spoken to", async (context) => {
  const { english, spanish } = await both(context);
  const said: Record<string, string[]> = {};
  for (const [space, root, rows] of [["en", english, ROWS()], ["es", spanish, inSpanish(ROWS())]] as const) for (const reply of LANGUAGES) {
    await configure(root, (config) => { config.settings = { ...config.settings, language: reply }; });
    const run = await findings(root, rows, ["--limit", "50"]);
    assert.equal(run.code, 0, run.stdout);
    const of = (signal: string): Json => run.json.data.findings.find((finding: Json) => finding.signal === signal);
    const line = String(run.json.data.report).split("\n").find((entry) => entry.includes("Kiln repair") && /every task done|todas las tareas/.test(entry))!;
    said[`${reply} reply, ${space} space`] = [of("task_overdue").recommendations.find((item: Json) => item.action === "set_task_status").label, of("project_done_but_open").recommendations[0].label, line.slice(line.lastIndexOf(", ") + 2)];
  }
  assert.deepEqual(said, {
    "en reply, en space": ["mark it Done", "set Status to Done", "Status still Active"],
    "es reply, en space": ["cambia su estado a Done", "cambia el estado a Done", "pero el estado sigue en Active"],
    "en reply, es space": ["mark it Completado", "set Estado to Completado", "Estado still Activo"],
    "es reply, es space": ["cambia su estado a Completado", "cambia el estado a Completado", "pero el estado sigue en Activo"],
  });
});

test("the note of an unticked item names the space's Ready, and a finished task's record its Done", () => {
  const note = (reply: "en" | "es", language: string) => inLanguage(reply, () => untickedNote({ notion: { language } }));
  assert.deepEqual([note("en", "en"), note("en", "es"), note("es", "en"), note("es", "es")], [
    "unticked when the row was set Ready", "unticked when the row was set Listo", "sin marcar cuando la fila pasó a Ready", "sin marcar cuando la fila pasó a Listo",
  ]);
  const { done_in_notion } = findingsTexts.all.en.record;
  assert.deepEqual([done_in_notion("Done"), done_in_notion("Completado")], ["Set to Done in Notion", "Set to Completado in Notion"]);
});

test("area read: the same rows in Spanish and in English give the same read", async (context) => {
  const { english, spanish } = await both(context);
  const read = async (root: string, snap: Json) => {
    const path = join(dirname(root), "area.json");
    await writeFile(path, JSON.stringify(snap));
    return (await brain(["area", "read", HEALTH, "--snapshot", path, "--brain", root, "--now", NOW, "--json"])).json.data;
  };
  const en = await read(english, ROWS());
  assert.match(en.lines.waiting, /overdue/);
  assert.match(en.lines.gone_quiet, /Pinecrest signage/);
  assert.deepEqual(await read(spanish, inSpanish(ROWS())), en);
});

test("weekly plan: the same rows in Spanish and in English give the same plan, with a Pregunta due this week and a Completado task done", async (context) => {
  const { english, spanish } = await both(context);
  const [en, es] = [await plan(english, ROWS(), NOW), await plan(spanish, inSpanish(ROWS()), NOW)];
  assert.equal(es.code, 0, es.stdout);
  assert.deepEqual(withoutTexts(es.json.data), withoutTexts(taskWordsInSpanish(en.json.data)));
  const { additions, done } = es.json.data;
  assert.deepEqual(additions.expectations.map((entry: Json) => [entry.question, entry.due]), [["que-8d2k4m6p", "2026-11-12"]]);
  assert.deepEqual(done.map((entry: Json) => entry.title).sort(), ["Buy the glaze", "Orchard fence"]);
  assert.deepEqual(additions.loose_ends.map((entry: Json) => entry.count), [1, 1]);
});

test("in a Spanish space a Tasks option you named is read as that option", async (context) => {
  const { spanish } = await both(context);
  await configure(spanish, (config) => { config.notion.tasks.waiting_on_status = "En curso"; config.notion.tasks.wont_do_status = "Cancelada"; });
  const rows = inSpanish(ROWS());
  rows.task_statuses.push({ name: "Cancelada", group: null });
  rows.tasks.push(task(58, "Sell the van", { status: "Cancelada", due: "2026-10-01", projects: [P(1)] }));
  const run = await findings(spanish, rows, ["--limit", "50"]);
  assert.equal(run.code, 0, run.stdout);
  const keys: string[] = run.json.data.findings.map((finding: Json) => finding.key);
  assert.ok(!keys.includes("task_stalled:notion:c0000000-0000-4000-8000-000000000057"), "En curso is your waiting status");
  assert.ok(!keys.some((key) => key.endsWith("000000000058")), "Cancelada is your dropped status");
  const overdue = run.json.data.findings.find((finding: Json) => finding.key.startsWith("task_overdue:"));
  assert.deepEqual([...overdue.recommendations, ...overdue.status_offers].map((item: Json) => item.value), [null, "Completado", "Cancelada", "En curso", "Algún día"]);
});

test("a tracked task closed in a Spanish space is finished, with its status as the task shows it", () => {
  const config = (tasks: Json = {}, language?: string) => ({ notion: { ...(language === undefined ? {} : { language }), tasks: { properties: { status: "Estado" }, ...tasks } } });
  const row = (status: string) => ({ database: "tasks" as const, page_id: TASK, last_edited: NOW, properties: { Estado: status } });
  assert.deepEqual(taskState(row("Descartada"), config({}, "es")), { state: "dropped", status: "Descartada" });
  assert.deepEqual(taskState(row("Completado"), config({}, "es")), { state: "done", status: "Completado" });
  assert.equal(taskState(row("En curso"), config({}, "es")), null);
  assert.deepEqual(taskState(row("Cancelada"), config({ wont_do_status: "Cancelada" }, "es")), { state: "dropped", status: "Cancelada" });
  assert.equal(taskState(row("Descartada"), config()), null, "an English space has no such option");
});

const text = (content: string) => [{ type: "text", text: { content }, plain_text: content, annotations: {} }];
const TASKS_DB = "a1000000-0000-4000-8000-00000000000b";
const closedPage = (n: number, status: string, agent: string | null, spanish: boolean): Json => ({
  object: "page", id: `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`, last_edited_time: `2026-12-09T09:0${n}:00.000Z`, in_trash: false, parent: { type: "database_id", database_id: TASKS_DB },
  properties: {
    [spanish ? "Nombre" : "Name"]: { type: "title", title: text(`Task ${n}`) }, [spanish ? "Estado" : "Status"]: { type: "select", select: { name: spanish ? TASK_STATUS[status] : status } },
    [spanish ? "Agente" : "Agent"]: { type: "select", select: agent === null ? null : { name: spanish ? "Cerebro" : agent } },
  },
});

test("sync closed: the query asks for the space's statuses, and the same pages give the same plan and question", async (context) => {
  const run = async (spanish: boolean) => {
    const dir = await fixtureCopy(context);
    await configure(dir, (config) => {
      config.modules = { ...config.modules, tasks: true };
      Object.assign(config.notion.tasks.properties, spanish ? { title: "Nombre", status: "Estado", agent: "Agente" } : { agent: "Agent" });
      if (spanish) config.notion.language = "es";
    });
    const cli = async (args: string[], now = LATER) => { const result = await brain([...args, "--brain", dir, "--now", now, "--json"]); assert.equal(result.code, 0, result.stdout); return result.json; };
    const file = async (name: string, value: unknown) => { const path = join(dirname(dir), name); await writeFile(path, JSON.stringify(value)); return path; };
    const start = "2026-12-09T09:00:00Z";
    await cli(["sync", "closed-record", "--plan", await file("start.json", await cli(["sync", "closed"], start)), "--input", await file("none.json", { answers: [] })], start);
    const { query } = (await cli(["sync", "closed"])).data;
    const folder = join(dirname(dir), "closed");
    await mkdir(folder);
    const page = (n: number, status: string, agent: string | null) => closedPage(n, status, agent, spanish);
    await writeFile(join(folder, "closed.1.json"), JSON.stringify({ object: "list", has_more: false, next_cursor: null, results: [page(1, "Done", "Brain"), page(2, "Won't Do", null), page(3, "Doing", null)] }));
    const plan = await cli(["sync", "closed", "--input", folder]);
    const question = await cli(["sync", "closed-question", "--plan", await file("plan.json", plan), "--input", await file("judged.json", { items: plan.data.read.map((item: Json) => ({ page_id: item.page_id, keep: "Something it taught." })) })]);
    return { query, plan: plan.data, question: question.data.text };
  };
  const [en, es] = [await run(false), await run(true)];
  assert.deepEqual(es.query.filter.and[0].or, [{ property: "Estado", select: { equals: "Completado" } }, { property: "Estado", select: { equals: "Descartada" } }]);
  assert.deepEqual(en.query.filter.and[0].or, [{ property: "Status", select: { equals: "Done" } }, { property: "Status", select: { equals: "Won't Do" } }]);
  assert.deepEqual(en.plan.read.map((item: Json) => [item.state, item.agent]), [["done", true], ["wont_do", false]]);
  assert.deepEqual(es.plan, { ...en.plan, read: en.plan.read.map((item: Json) => ({ ...item, status: TASK_STATUS[item.status] })) });
  assert.match(es.question, /Completado/);
  assert.match(es.question, /Descartada/);
});

test("status and ack look for the space's own Won't Do in the Tasks options", async (context) => {
  const dir = await fixtureCopy(context);
  await spanishSpace(dir);
  const path = join(dirname(dir), "options.json");
  const noteOn = async (options: string[]) => {
    await writeFile(path, JSON.stringify({ database: TASKS_DB, property: "Status", as_of: "2026-12-01T12:00:00Z", options }));
    return (await brain(["status", "--brain", dir, "--tasks-schema", path, "--now", LATER, "--json"])).json.data.tasks_status_note;
  };
  assert.equal(await noteOn(Object.values(TASK_STATUS)), null);
  assert.match(await noteOn(["Por hacer", "Completado"]), /Descartada/);
});

const ORIGINAL_ROW = "c1000000-0000-4000-8000-000000000001";
const CHECKED_ROW = "c1000000-0000-4000-8000-000000000002";
const CHANGES = ["Dropped: Hiring", "Altered: depot count 9 → 11"];
const CAMBIOS = ["Descartado: Hiring", "Modificado: depot count 9 → 11"];

test("source check writes its row with the space's names and marks, and note new reads them in either language and keeps the English ones", async (context) => {
  for (const [space, given] of [["es", CAMBIOS], ["es", CHANGES], ["en", CHANGES], ["en", CAMBIOS]] as const) {
    const dir = await fixtureCopy(context);
    if (space === "es") await spanishSpace(dir);
    const ok = async (args: string[], input: unknown) => {
      const file = join(dirname(dir), "input.json");
      await writeFile(file, JSON.stringify(input));
      const result = await brain([...args, "--input", file, "--brain", dir, "--now", LATER, "--json"]);
      assert.equal(result.code, 0, result.stdout);
      return result.json.data;
    };
    const original = (await ok(["note", "new"], { notes: [{ type: "source", title: "Ops plan", file_date: "2026-12-01", frontmatter: { source_key: `file:sha256:${"a".repeat(64)}`, kind: "document", file_name: "plan.pdf", converter: "markitdown 0.1.8", summary: "The ops plan.", digest: "- Pilot.", notion: ORIGINAL_ROW }, body: "Nine depots.\n" }] })).created[0].id;
    const row = await ok(["source", "check"], { original, file: "plan.pdf", title: "Ops plan (changed)", text: "Eleven depots.\n", changes: given, document_asked: false });
    assert.deepEqual(row.properties, space === "es"
      ? { Nombre: "Ops plan (changed)", Tipo: "Con cambios", Original: [ORIGINAL_ROW], "Qué cambió": ["Archivo: plan.pdf", ...CAMBIOS].join("\n"), "Estado del cerebro": "Nuevo", "Documento pedido": false, Proyecto: [], Área: [] }
      : { Name: "Ops plan (changed)", Kind: "Changed", "Changed from": [ORIGINAL_ROW], "What changed": ["File: plan.pdf", ...CHANGES].join("\n"), "Brain Status": "New", "Document asked": false, Project: [], Area: [] });
    const created = (await ok(["note", "new"], { notes: [{ type: "source", title: "Ops plan (changed)", file_date: "2026-12-02", frontmatter: { source_key: `notion:${CHECKED_ROW}`, kind: "document", notion: CHECKED_ROW, checked_from: original, changes: given }, body: "Eleven depots.\n" }] })).created[0];
    const saved = parseFrontmatter(await readFile(join(dir, created.path), "utf8"));
    assert.deepEqual(saved.attributes.changes, CHANGES, "0.23.0 reads this note after a rollback");
  }
});

test("a checked row is taken in from its What changed as the row holds it, in a Spanish space and in an English one", async (context) => {
  for (const space of ["es", "en"]) {
    const dir = await fixtureCopy(context);
    if (space === "es") await spanishSpace(dir);
    const run = async (args: string[], input: unknown, refused = false) => {
      const file = join(dirname(dir), "input.json");
      await writeFile(file, JSON.stringify(input));
      const result = await brain([...args, "--input", file, "--brain", dir, "--now", LATER, "--json"]);
      if (!refused) assert.equal(result.code, 0, result.stdout);
      return result;
    };
    const source = (title: string, frontmatter: Json, body: string) => ({ notes: [{ type: "source", title, file_date: "2026-12-01", frontmatter, body }] });
    const capture = (await run(["note", "new"], source("Plan from the team", { source_key: `notion:${ORIGINAL_ROW}`, kind: "capture" }, "See the file.\n"))).json.data.created[0].id;
    const original = (await run(["note", "new"], source("Ops plan", { source_key: `file:sha256:${"a".repeat(64)}`, kind: "document", file_name: "plan.pdf", attached_to: capture, converter: "markitdown 0.1.8" }, "Nine depots.\n"))).json.data.created[0].id;
    const row = (await run(["source", "check"], { original, file: "plan.pdf", title: "Ops plan (changed)", text: "Eleven depots.\n", changes: CHANGES, document_asked: false })).json.data;
    const [whatChanged, changedFrom, ready] = space === "es" ? ["Qué cambió", "Original", { "Estado del cerebro": "Listo" }] : ["What changed", "Changed from", { "Brain Status": "Ready" }];
    assert.deepEqual(row.properties[changedFrom], [ORIGINAL_ROW]);

    const rows = new ReadyRows();
    const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
    rows.add("inbox", { id: CHECKED_ROW, last_edited_time: NOW, created_time: NOW, properties: {} }, rowInEnglish(config, "inbox", { ...row.properties, ...ready }), "Ops plan (changed)", "");
    assert.equal(rows.ready()[0]!.file, "plan.pdf");
    const index = await brain(["index", "--brain", dir, "--json"]);
    assert.deepEqual(index.json.data.notes.filter((note: Json) => note.fields?.file_name === rows.ready()[0]!.file && note.fields?.attached_to === capture).map((note: Json) => note.id), [original]);

    const lines = row.properties[whatChanged].split("\n");
    const checked = (changes: string[]) => source("Ops plan (changed)", { source_key: `notion:${CHECKED_ROW}`, kind: "document", notion: CHECKED_ROW, checked_from: original, changes }, "Eleven depots.\n");
    for (const [lineup, pointer] of [[[lines[0]], ""], [[lines[1], lines[0]], "/1"], [[lines[0], "Hiring"], "/1"]] as const) {
      const result = await run(["note", "new"], checked([...lineup]), true);
      assert.equal(result.json.error.code, "INPUT_INVALID");
      assert.equal(result.json.error.details[0].pointer, `/notes/0/frontmatter/changes${pointer}`);
    }
    const taken = await run(["note", "new"], checked(lines));
    const saved = parseFrontmatter(await readFile(join(dir, taken.json.data.created[0].path), "utf8"));
    assert.deepEqual(saved.attributes.changes, CHANGES);
    assert.equal(saved.attributes.checked_from, original);
  }
});

test("the name on a checked row's file line is read in either language", () => {
  const fileOf = (changes: string) => {
    const rows = new ReadyRows();
    rows.add("inbox", { id: M(1), last_edited_time: NOW, created_time: NOW, properties: {} }, { "Brain Status": "Ready", Kind: "Changed", "What changed": changes }, "Ops plan", "");
    return rows.ready()[0]!.file;
  };
  assert.equal(fileOf("File: plan.pdf\nDropped: Hiring"), "plan.pdf");
  assert.equal(fileOf("Archivo: plan.pdf\nDescartado: Hiring"), "plan.pdf");
  assert.equal(fileOf("Descartado: Archivo: plan.pdf"), null);
});

test("minutes row gives a Spanish space its own names, whatever language you are spoken to in", async (context) => {
  const dir = await fixtureCopy(context);
  const path = join(dirname(dir), "2026-12-03 Kickoff.txt");
  await writeFile(path, "Hola.\n");
  const row = async () => (await brain(["minutes", "row", "--file", path, "--brain", dir, "--now", LATER, "--json"])).json.data;
  assert.deepEqual((await row()).properties, { Name: "Kickoff", Date: "2026-12-03", "Brain Status": "New" });
  await configure(dir, (config) => { config.settings = { ...config.settings, language: "es" }; });
  assert.match((await row()).body, /<summary>Transcript<\/summary>/);
  await configure(dir, (config) => { config.settings.language = "en"; config.notion.language = "es"; });
  const spanish = await row();
  assert.deepEqual(spanish.properties, { Nombre: "Kickoff", Fecha: "2026-12-03", "Estado del cerebro": "Nuevo" });
  assert.match(spanish.body, /<summary>Transcripción<\/summary>/);
});

test("a factory and a workflow name the space's headings, and a workflow reads the space's settings", async (context) => {
  const dir = await committedFixture(context, { message: "base", edit: (config: Json) => {
    config.modules = { ...config.modules, tasks: true, documents: true, factories: true };
    config.notion.databases.factories = "a1000000-0000-4000-8000-0000000000fa";
    config.notion.tasks.properties.factory = "Factory";
  } });
  const folder = await mkdtemp(join(tmpdir(), "brain-space-rows-"));
  context.after(() => rm(folder, { recursive: true, force: true }));
  await writeFile(join(folder, "PLAN.md"), "- [ ] Print the cards\n");
  let count = 0;
  const file = async (value: unknown) => { const path = join(dirname(dir), `in-${count++}.json`); await writeFile(path, JSON.stringify(value)); return path; };
  const ok = async (args: string[]) => { const result = await brain([...args, "--brain", dir, "--now", LATER, "--json"]); assert.equal(result.code, 0, `${args.join(" ")} ${result.stdout}`); return result.json.data; };
  const factory = (await ok(["factory", "add", "--path", folder, "--name", "Workshop kit", "--area", HEALTH])).id;
  const commit = () => exec("git", ["-C", dir, "commit", "-qam", "saved"]);
  await commit();
  const STATUS_MAP = { todo: "Por hacer", in_progress: "En curso", waiting: "En espera", review: "En curso", done: "Completado", dropped: "Descartada" };
  const work = await mkdtemp(join(tmpdir(), "brain-space-work-"));
  context.after(() => rm(work, { recursive: true, force: true }));
  const wf = (await ok(["workflow", "new", "--input", await file({ folder_path: work, opted_in: { statement: "Connect it" }, destination: { project: ACME }, settings: { work_type: "general", logging: "tasks_only", custom: [] }, status_map: STATUS_MAP })])).id;
  await ok(["workflow", "item", "put", wf, "--input", await file({ title: "Print the cards", scope: "One set", acceptance: [], approve: true })]);
  const [item] = (await ok(["workflow", "show", wf])).items;
  const overview = await file({ by: "session", plan: null, building_now: [], done: [] });
  const heads = async () => [(await ok(["factory", "overview", factory, "--input", overview])).heading, (await ok(["workflow", "summary", wf])).heading, (await ok(["workflow", "render", wf, "--item", item.id])).toggle.heading];
  assert.deepEqual(await heads(), ["Overview", "Workflow", "Work record"]);
  await spanishSpace(dir);
  await commit();
  assert.deepEqual(await heads(), ["Vista general", "Flujo de trabajo", "Registro de trabajo"]);

  const destination = { page: "6f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1aff", workflow: "Conectado", work_type: "Software", logging_level: "Personalizado", log_artifacts: ["Planes", "Resultados finales"] };
  await ok(["workflow", "reconcile", wf, "--input", await file({ read_at: LATER, destination, tasks: [] })]);
  const shown = await ok(["workflow", "show", wf]);
  const { state, settings } = shown.workflow ?? shown;
  assert.deepEqual([state, settings.work_type, settings.logging, settings.custom], ["connected", "software", "custom", ["plan", "final"]]);
});

test("a brief and a context pack of a Spanish space show its words, whatever language you are spoken to in", async (context) => {
  const dir = await fixtureCopy(context);
  await spanishSpace(dir);
  const BRIEF = "projects/acme-website/brief.md";
  const written = async (language: string) => {
    await configure(dir, (config) => { config.settings = { ...config.settings, language }; });
    assert.equal((await brain(["views", "--brain", dir, "--now", LATER, "--json"])).code, 0);
    const stale = (await brain(["lint", "--brain", dir, "--json"])).json.data.issues.filter((issue: Json) => issue.rule === "view-stale");
    assert.deepEqual(stale, []);
    const areas = await readdir(join(dir, "areas/briefs"));
    return [await readFile(join(dir, BRIEF), "utf8"), await readFile(join(dir, "areas/briefs", areas.find((name) => !name.endsWith(".read.md"))!), "utf8")];
  };
  const [brief, areaBrief] = await written("es");
  assert.match(brief!, /^- Estado: Activo · Prioridad: Alta \(/m);
  assert.match(areaBrief!, /^- \[Acme website\]\([^)]+\) — Activo$/m);
  assert.match((await written("en"))[0]!, /^- Status: Activo · Priority: Alta \(/m);

  await configure(dir, (config) => { config.settings.language = "es"; });
  const made = await brain(["pack", "claude", "--brain", dir, "--now", LATER, "--json"]);
  const packed = await readFile(join(dir, "packs/claude.md"), "utf8").catch(() => assert.fail(made.stdout));
  assert.match(packed, /^- Estado: Activo · Prioridad: Alta$/m);
  assert.doesNotMatch(packed, /\((?:accepted|provisional|contested)\)/);
});

test("the texts that left the code are the words and headings of the space", () => {
  const [record, done, file] = ENGLISH_GONE;
  assert.ok(record!.startsWith(`${sectionName({}, "tasks", "Work record")}\n`));
  assert.equal(done, `${NOTION_TEXT.done_by_the_brain.en}, `);
  assert.equal(file, `${WHAT_CHANGED.file.en}: \${}`);
});

const INPUT_ROOT = new URL("../src/", import.meta.url);
const TURNED = /readSnapshot\(|(?:row|rows|plan|render|records)InEnglish\(|requireCurrentSnapshot\(|planOfPull\(|buildSnapshot\(|closedConfig\(/;
const TAKES_ROWS: Record<string, string> = {
  "assistant findings": "src/commands/assistant.ts", "area read": "src/commands/area.ts", "weekly plan": "src/commands/weekly.ts", "sync closed": "src/commands/sync-closed.ts",
  "inputs list": "src/commands/inputs.ts", "sync snapshot": "src/commands/sync.ts", "sync publish": "src/commands/sync.ts", "sync plan": "src/commands/sync.ts", "sync render": "src/commands/sync.ts",
  "sync record": "src/commands/sync.ts", "workflow reconcile": "src/commands/workflow.ts",
};
const OTHER_NAMES: Record<string, string> = {
  status: "the names of the Tasks options, compared as they are", ack: "the names of the Tasks options, compared as they are", "notion check": "a snapshot of the space's design, read by the manifest",
  "sync sends": "titles, ids and creation times", "sync apply": "a page id and the text read back, or a plan of the brain", "sync tasks": "tasks to make",
  "sync closed-question": "a plan of the brain and judgements", "sync closed-record": "a plan of the brain and answers", "inputs close": "a plan of the brain", "cleanup ticks": "labels, ticks and notes",
  "proposal settle": "proposal ids", "pull plan": "ids and times of another app", "database connect": "properties of a database you keep", "migration record": "page ids",
};
const NO_ROWS = new Set(["apply", "area brief", "assistant dismiss", "audit questions write", "factory", "factory overview", "note new", "proposal new", "pull record", "pull rule", "question drop", "repo health", "repo tasks",
  "report new", "source check", "weekly select", "weekly record", "weekly snapshot", "weekly corrections done", "weekly mark-checked", "workflow adopt preview", "workflow adopt apply", "workflow new", "workflow set", "workflow resolve", "workflow item put", "workflow artifact put"]);

const CALL = /\b(?:readJsonInput|inputObject)\((?!path: |args: )/g;
const NAMED_BY_THE_CALLER = ["commands/sync-closed.ts", "commands/sync.ts", "commands/workflow.ts"];

test("a memory you aren't sure of is labelled in a pack's language, and in English for the agent", () => {
  const memory = (confidence: string): PackMemory => ({ id: "mem-aaaa0001", text: "Viaja en tren", scope: "general", confidence, updated: "2026-12-01", path: null });
  const packed = (reply: "en" | "es", confidence: string) => inLanguage(reply, () => {
    const layer = { areas: [], projects: [], people: [] } as never;
    return buildForms("chatgpt", { rules: [], memories: [memory(confidence)], layer, warnings: [] }, "2026-12-24").map((form) => form.text.split("\n").find((line) => line.startsWith("- Viaja")));
  });
  assert.deepEqual(packed("es", "inferred"), ["- Viaja en tren (inferida)", "- Viaja en tren (inferida)"]);
  assert.deepEqual(packed("es", "unverified"), ["- Viaja en tren (sin verificar)", "- Viaja en tren (sin verificar)"]);
  assert.deepEqual(packed("es", "verified"), ["- Viaja en tren", "- Viaja en tren"]);
  assert.deepEqual(packed("en", "inferred"), ["- Viaja en tren (inferred)", "- Viaja en tren (inferred)"]);
  assert.equal(inLanguage("es", () => memoryLine(memory("inferred"))), "- Viaja en tren (inferred)");
});

test("the skills name the Spanish toggles and lines as the program does", async () => {
  const skill = (path: string) => readFile(new URL(`../brain/${path}`, import.meta.url), "utf8");
  const es = { notion: { language: "es" } };
  const [workflow, overview, factory, tasks, wording] = await Promise.all(["brain-workflow/references/notion.md", "brain-workflow/references/overview.md", "brain-workflow/references/factory.md", "ultimate-assistant/references/tasks-for-the-brain.md", "brain-sync/references/accepted-wording.md"].map(skill));
  for (const name of [sectionName(es, "tasks", "Work record"), sectionName(es, "projects", "Workflow"), sectionName(es, "projects", "Project brief"), sectionName(es, "projects", "Decision log")]) assert.ok(workflow!.includes(name), name);
  assert.ok(overview!.includes(sectionName(es, "factories", "Overview")) && factory!.includes(sectionName(es, "projects", "Workflow")));
  for (const line of [`${NOTION_TEXT.done_by_the_brain.en}, <YYYY-MM-DD>`, `${NOTION_TEXT.done_by_the_brain.es}, <YYYY-MM-DD>`, TASK_STATUS.Doing!, TASK_STATUS.Done!]) assert.ok(tasks!.includes(line), line);
  for (const { en, es: spanish } of [NOTION_TEXT.proposed_revision, NOTION_TEXT.proposed_refresh]) assert.ok(wording!.includes(`"${en}" or "${spanish}"`), spanish);
});

test("a command that starts to take an input is named here, and one that takes rows turns them where it reads them", async () => {
  const calls: Array<{ command: string | null; path: string; around: string }> = [];
  for (const folder of ["commands", "lib"]) for (const name of await readdir(new URL(`${folder}/`, INPUT_ROOT))) {
    if (!name.endsWith(".ts")) continue;
    const source = await readFile(new URL(`${folder}/${name}`, INPUT_ROOT), "utf8");
    const named = (word: string): string | undefined => new RegExp(`const ${word} = staysEnglish\\("([^"]+)"\\)`).exec(source)?.[1];
    for (const { 0: call, index } of source.matchAll(CALL)) {
      const line = source.slice(index, source.indexOf("\n", index));
      const literal = call.startsWith("inputObject") ? /^inputObject\(args, (?:"([a-z ]+)"|([A-Z_]+))\)/.exec(line) : /^readJsonInput\([^"]*, "([a-z -]+)"/.exec(line);
      const said = literal?.[1] ?? named(literal?.[2] ?? "");
      calls.push({ command: said === undefined ? null : call.startsWith("inputObject") ? `workflow ${said}` : said, path: `${folder}/${name}`, around: source.slice(Math.max(0, index - 80), index + 600) });
    }
  }
  assert.deepEqual(calls.filter((call) => call.command === null).map((call) => call.path).sort(), NAMED_BY_THE_CALLER, "a call that takes its command's name from its caller");
  const known = [...Object.keys(TAKES_ROWS), ...Object.keys(OTHER_NAMES), ...NO_ROWS];
  assert.deepEqual([...new Set(calls.map((call) => call.command))].filter((command) => command !== null && !known.includes(command)), [], "say here whether its input holds Notion rows, and turn them with rowsInEnglish if it does");
  for (const [command, path] of Object.entries(TAKES_ROWS)) {
    const own = calls.filter((call) => call.command === command);
    const source = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
    assert.ok(own.length === 0 ? TURNED.test(source) : own.some((call) => TURNED.test(call.around)), command);
  }
});

test("the line the brain leaves on a task is read as an agent's in either language", () => {
  const read = (line: string) => pageTexts(TASK, new Map([[TASK.replaceAll("-", ""), [{ object: "block", id: M(7), type: "paragraph", has_children: false, created_by: { type: "person" }, paragraph: { rich_text: text(line) } }]]]), []);
  for (const line of ["Done by the brain, 2026-12-03: the FAQ", "Hecho por el cerebro, 2026-12-03: las respuestas", "Completado por el cerebro, 2026-12-03: las respuestas"]) assert.deepEqual(read(line), { yours: "", agents: `${line}\n`, unconverted: 0 });
  assert.equal(read("Completado por Sam, 2026-12-03").agents, "");
});
