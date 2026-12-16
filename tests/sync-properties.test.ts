import assert from "node:assert/strict";
import { mkdir, readFile, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { fixtureCopy } from "./helpers.ts";
import { asIfPlanned, brain } from "./pull-fixture.ts";

const NOW = "2026-12-10T09:00:00Z";
const EDITED = "2026-12-10T08:00:00.000Z";
const DB = {
  areas: "a1000000-0000-4000-8000-000000000001",
  goals: "a1000000-0000-4000-8000-000000000002",
  key_results: "a1000000-0000-4000-8000-000000000003",
  projects: "a1000000-0000-4000-8000-000000000004",
  people: "a1000000-0000-4000-8000-000000000006",
  orgs: "a1000000-0000-4000-8000-000000000007",
  tasks: "a1000000-0000-4000-8000-00000000000b",
  inbox: "a1000000-0000-4000-8000-00000000000c",
  documents: "a1000000-0000-4000-8000-00000000000d",
};
const AREA = "1a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d";
const GOAL = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";
const PROJECT = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
const MARIA = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const ACME = "6f7a8b9c-0d1e-4f2a-9b3c-4d5e6f7a8b9c";

const rt = (value: string) => value === "" ? [] : [{ type: "text", text: { content: value }, plain_text: value, annotations: { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: "default" }, href: null }];
const title = (value: string) => ({ id: "title", type: "title", title: rt(value) });
const text = (value: string) => ({ id: "t", type: "rich_text", rich_text: rt(value) });
const select = (name: string | null) => ({ id: "s", type: "select", select: name === null ? null : { id: "x", name, color: "default" } });
const status = (name: string) => ({ id: "st", type: "status", status: { id: "s", name, color: "green" } });
const checkbox = (value: boolean) => ({ id: "c", type: "checkbox", checkbox: value });
const number = (value: number | null) => ({ id: "n", type: "number", number: value });
const date = (start: string | null) => ({ id: "d", type: "date", date: start === null ? null : { start, end: null, time_zone: null } });
const relation = (...ids: string[]) => ({ id: "r", type: "relation", relation: ids.map((id) => ({ id })), has_more: false });
const noise = {
  "Meetings": relation("e1000000-0000-4000-8000-000000000001", "e1000000-0000-4000-8000-000000000002", "e1000000-0000-4000-8000-000000000003"),
  "Inbox": relation("e2000000-0000-4000-8000-000000000001", "e2000000-0000-4000-8000-000000000002"),
  "Tasks": relation("e3000000-0000-4000-8000-000000000001"),
  "At a glance": { id: "f", type: "formula", formula: { type: "string", string: "3 meetings · 1 task" } },
  "Meetings to review": { id: "g", type: "formula", formula: { type: "number", number: 2 } },
  "People via projects": { id: "h", type: "rollup", rollup: { type: "array", function: "show_original", array: [{ type: "relation", relation: [{ id: MARIA }] }] } },
  "Log artifacts": { id: "m", type: "multi_select", multi_select: [{ id: "t", name: "Notes", color: "red" }] },
  "Last Synced": date("2026-12-05T08:31:00.000Z"),
};
const page = (database: string, id: string, properties: Record<string, unknown>) => ({
  object: "page", id, created_time: EDITED, last_edited_time: EDITED, created_by: { object: "user", id: "u" }, last_edited_by: { object: "user", id: "u" },
  cover: null, icon: null, parent: { type: "data_source_id", data_source_id: "f0000000-0000-4000-8000-000000000001", database_id: database.replaceAll("-", "") },
  in_trash: false, archived: false, is_locked: false, properties: { ...properties, ...noise }, url: "https://www.notion.so/x", public_url: null,
});

const fullReplies = (maria: Record<string, unknown>): Record<string, unknown[]> => ({
  areas: [page(DB.areas, AREA, { Name: title("Clients"), Summary: text("Paid client work, changed in Notion."), "Brain ID": text("area-2m7c4h8n"), Archived: checkbox(false) })],
  goals: [page(DB.goals, GOAL, { Name: title("Grow consulting to 10k EUR per month"), Summary: text("Reach 10,000 EUR monthly consulting revenue by June 2027."), "Brain ID": text("gol-4p9r2w6t"), Why: text("Replace salaried income and fund the product work."), Deadline: date("2027-06"), Area: relation(AREA), Status: status("Paused"), Progress: number(0.7), Archived: checkbox(false) })],
  key_results: [page(DB.key_results, "b1000000-0000-4000-8000-000000000001", { Name: title("Monthly revenue"), Kind: select("Number"), Goal: relation(GOAL), Start: number(4000), Current: number(6500), Target: number(10000), Unit: select("EUR"), Done: checkbox(false), Due: date(null) })],
  projects: [page(DB.projects, PROJECT, { Name: title("Acme website"), Summary: text("Rebuild of Acme's marketing website, launching February 2027."), "Brain ID": text("prj-9x4t1b7e"), "Key Facts": text("launch_date: 2027-03\nbudget: 80000 EUR"), Area: relation(AREA), Goal: relation(GOAL), Client: relation(ACME), People: relation(MARIA, "c1000000-0000-4000-8000-000000000002"), Status: status("Active"), Priority: select("High"), Dates: date("2026-10-01"), Archived: checkbox(false) })],
  people: [
    page(DB.people, MARIA, maria),
    page(DB.people, "c1000000-0000-4000-8000-000000000099", { Name: title("Dana Ortiz"), Summary: text("Added in Notion."), "Brain ID": text(""), Lifecycle: select("Draft"), Role: text("Designer"), Org: relation(ACME), Email: { id: "e", type: "email", email: null } }),
  ],
  orgs: [page(DB.orgs, ACME, { Name: title("Acme"), Summary: text("Client; mid-size retailer rebuilding its marketing website."), "Brain ID": text("org-6d1f9z3k"), Relationship: select("Past client"), Website: { id: "w", type: "url", url: "https://acme.example" }, Archived: checkbox(false) })],
  inbox: [page(DB.inbox, "c3000000-0000-4000-8000-000000000001", { Name: title("Kickoff notes"), Summary: text("Notes"), "Brain ID": text("src-2k6m9p3t"), "Document asked": checkbox(true), "Only keep": text(""), Area: relation(AREA), Kind: select("Capture") })],
  documents: [page(DB.documents, "c4000000-0000-4000-8000-000000000003", { Name: title("Row-level security"), Summary: text("A Document."), "Brain ID": text("con-1s6t8e2b"), Lifecycle: select("Draft"), Accepted: checkbox(false), Project: relation(PROJECT), Area: relation(), Origin: select("Part") })],
  tasks: [page(DB.tasks, "d4000000-0000-4000-8000-000000000001", { Name: title("Check go-live with hosting"), Status: status("To Do"), "Document asked": checkbox(true), Project: relation(PROJECT), Area: relation(AREA), Due: date(null) })],
});

const MARIA_FULL = { Name: title("Maria López"), Summary: text("Product manager at Acme since December 2026, previously designer."), "Brain ID": text("per-3h8w2n6c"), Lifecycle: select("Reviewed"), Role: text("Head of Product"), Org: relation(ACME), Email: { id: "e", type: "email", email: "maria@acme.example" } };

async function setup(context: Parameters<typeof fixtureCopy>[0]): Promise<string> {
  const dir = await fixtureCopy(context);
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  config.notion.databases.inbox = DB.inbox;
  config.notion.databases.documents = DB.documents;
  config.notion.tasks.properties.document_asked = "Document asked";
  await writeFile(path, JSON.stringify(config, null, 2));
  return dir;
}

async function properties(dir: string): Promise<Record<string, string[]>> {
  const run = await brain(["sync", "properties", "--brain", dir, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data.databases;
}

const filtered = (replies: Record<string, unknown[]>, asked: Record<string, string[]>): Record<string, unknown[]> =>
  Object.fromEntries(Object.entries(replies).map(([database, pages]) => [database, (pages as Array<{ properties: Record<string, unknown> }>).map((one) => ({ ...one, properties: Object.fromEntries(Object.entries(one.properties).filter(([name]) => asked[database]!.includes(name))) }))]));

async function plan(dir: string, name: string, replies: Record<string, unknown[]>): Promise<{ plan: Record<string, any>; bytes: Record<string, number> }> {
  const folder = join(dir, "..", name);
  await mkdir(folder, { recursive: true });
  const bytes: Record<string, number> = {};
  for (const [database, results] of Object.entries(replies)) {
    const file = join(folder, `${database}.1.json`);
    const body = JSON.stringify({ object: "list", results, next_cursor: null, has_more: false, type: "page_or_data_source", page_or_data_source: {} });
    bytes[database] = body.length;
    await writeFile(file, body);
    await utimes(file, new Date(NOW), new Date(NOW));
  }
  const output = join(dir, "..", `${name}.snapshot.json`);
  const made = await brain(["sync", "snapshot", "--brain", dir, "--now", NOW, "--input", folder, "--output", output, "--json"]);
  assert.equal(made.code, 0, made.stdout);
  const planned = await brain(["sync", "plan", "--brain", dir, "--input", output, "--json"]);
  assert.equal(planned.code, 0, planned.stdout);
  const createdIds = (planned.json.data.create as Array<{ id: string }>).map((item) => item.id);
  const text = createdIds.reduce((all, id, index) => all.replaceAll(id, `new-${index}`), JSON.stringify(asIfPlanned(planned.json.data)));
  return { plan: JSON.parse(text), bytes };
}

test("sync properties lists, per database a pull reads, the properties sync snapshot keeps and sync plan reads (cli §5.14.12)", async (context) => {
  const dir = await setup(context);
  assert.deepEqual(await properties(dir), {
    areas: ["Name", "Summary", "Brain ID", "Domain", "Archived"],
    documents: ["Name", "Summary", "Lifecycle", "Brain ID", "Project", "Area", "Accepted", "Refresh asked", "Refresh", "What to fix"],
    goals: ["Name", "Summary", "Brain ID", "Why", "Deadline", "Area", "Status", "Progress", "Archived"],
    inbox: ["Brain ID", "Document asked", "Only keep", "Submission ID", "Refresh asked", "Refresh", "What to fix"],
    key_results: ["Name", "Kind", "Goal", "Start", "Current", "Target", "Unit", "Done", "Due"],
    orgs: ["Name", "Summary", "Brain ID", "Relationship", "Website", "Archived"],
    people: ["Name", "Summary", "Lifecycle", "Brain ID", "Role", "Org", "Email"],
    projects: ["Name", "Summary", "Brain ID", "Key Facts", "Area", "Goal", "Client", "People", "Status", "Priority", "Dates", "Archived"],
    tasks: ["Name", "Document asked", "Project", "Area", "Status"],
  });
  const human = await brain(["sync", "properties", "--brain", dir]);
  assert.match(human.stdout, /^areas: Name, Summary, Brain ID, Domain, Archived$/m);
});

test("replies asked with sync properties give the same plan as whole replies, and are smaller", async (context) => {
  const dir = await setup(context);
  const full = fullReplies(MARIA_FULL);
  const whole = await plan(dir, "full", full);
  const asked = await plan(dir, "filtered", filtered(full, await properties(dir)));
  assert.deepEqual(asked.plan, whole.plan);
  assert.ok(whole.plan.create.length > 0 && whole.plan.updates.length > 0 && whole.plan.task_documents.length > 0 && whole.plan.ignored.length > 0, JSON.stringify(whole.plan));
  for (const database of Object.keys(full)) assert.ok(asked.bytes[database]! < whole.bytes[database]!, database);
});

test("a compared property missing from a reply, whole or asked for, is not compared and never read as empty; a required one is refused as before", async (context) => {
  const dir = await setup(context);
  const note = join(dir, "knowledge", "people", "maria-lopez.md");
  await writeFile(note, (await readFile(note, "utf8")).replace("notion_fields:\n", "notion_published:\n  Role: Product Manager\nnotion_fields:\n"));
  const { Role: _role, ...noRole } = MARIA_FULL;
  const full = fullReplies(noRole);
  const result = full.key_results![0] as { properties: Record<string, unknown> };
  delete result.properties.Kind;
  const whole = await plan(dir, "full", full);
  const asked = await plan(dir, "filtered", filtered(full, await properties(dir)));
  assert.deepEqual(asked.plan, whole.plan);
  const role = (planned: Record<string, any>) => JSON.stringify([planned.corrections, planned.conflicts, planned.ignored]).includes("\"Role\"");
  assert.equal(role(whole.plan), false);
  assert.ok(whole.plan.conflicts.some((item: Record<string, unknown>) => item.code === "REQUIRED_EMPTY" && item.property === "Kind"), JSON.stringify(whole.plan.conflicts));
  const emptied = await plan(dir, "emptied", fullReplies({ ...MARIA_FULL, Role: text("") }));
  assert.equal(role(emptied.plan), true);
});
