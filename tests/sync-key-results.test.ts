import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { fixtureCopy } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

// A goal's Key Results, changed in Notion, reach the goal's notion_fields as one update (cli.md §5.14.2, schema.md §4 goal; CC-458).
// Before CC-458, sync plan made one update per Key Result, each from the goal's Git state and holding the row's raw Notion
// properties (`Kind`, not `kind`), and sync apply refused each as INVALID_RESULT: 0.19.0-rc.1's end-to-end run, 21 failed.

const NOW = "2026-12-10T09:00:00Z";
const GOAL = "gol-4p9r2w6t";
const GOAL_PAGE = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";
const GOAL_PATH = "goals/grow-consulting-to-10k-eur-per-month.md";
const kr = (n: number) => `20000000-0000-4000-8000-00000000000${n}`;

type Row = { database: string; page_id: string; last_edited: string; properties: Record<string, unknown> };
const goalRow = (progress = 0.68): Row => ({ database: "goals", page_id: GOAL_PAGE, last_edited: "2026-12-10T08:00:00Z", properties: { Name: "Grow consulting to 10k EUR per month", "Brain ID": GOAL, Status: "Active", Progress: progress, Archived: false } });
const revenue: Row = { database: "key_results", page_id: kr(1), last_edited: "2026-12-10T08:10:00Z", properties: { Name: "Monthly revenue", Goal: [GOAL_PAGE], Kind: "Number", Start: 4000, Current: 6200, Target: 10000, Unit: "EUR", Done: false, Progress: 0.37, Due: { start: "2027-06-30", end: null } } };
const servicePage: Row = { database: "key_results", page_id: kr(2), last_edited: "2026-12-10T08:20:00Z", properties: { Name: "Publish service page", Goal: [GOAL_PAGE], Kind: "Milestone", Start: null, Current: null, Target: null, Unit: null, Done: true, Progress: 1, Due: null } };
const clients: Row = { database: "key_results", page_id: kr(3), last_edited: "2026-12-10T08:30:00Z", properties: { Name: "Three retainer clients", Goal: [GOAL_PAGE], Kind: "Number", Start: 0, Current: 1, Target: 3, Unit: "clients", Done: false, Progress: 0.33, Due: null } };
const REVENUE = { page_id: kr(1), name: "Monthly revenue", kind: "Number", start: 4000, current: 6200, target: 10000, unit: "EUR", done: false, due: "2027-06-30" };
const SERVICE_PAGE = { page_id: kr(2), name: "Publish service page", kind: "Milestone", done: true };
const CLIENTS = { page_id: kr(3), name: "Three retainer clients", kind: "Number", start: 0, current: 1, target: 3, unit: "clients", done: false };

async function plan(dir: string, name: string, rows: Row[]) {
  const path = join(dir, "..", `${name}.json`);
  await writeFile(path, JSON.stringify({ as_of: NOW, rows }));
  const run = await brain(["sync", "plan", "--brain", dir, "--input", path, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data;
}

async function apply(dir: string, name: string, data: unknown) {
  const path = join(dir, "..", `${name}-plan.json`);
  await writeFile(path, JSON.stringify(data));
  const run = await brain(["sync", "apply", "--brain", dir, "--now", NOW, "--input", path, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data;
}

const fieldsOf = async (dir: string) => parseFrontmatter(await readFile(join(dir, GOAL_PATH), "utf8")).attributes.notion_fields as Record<string, unknown>;

test("a goal's Key Results changed in Notion are one update holding them all, and sync apply takes it (CC-458)", async (context) => {
  const dir = await fixtureCopy(context);
  const planned = await plan(dir, "snapshot", [goalRow(), servicePage, revenue, clients]);
  // One update for the goal, its Key Results sorted by name then page id, in the goal note's shape (schema.md §4 goal):
  // no Notion property names, no Goal relation, no Key Result Progress formula, a date as its day, empty values left out.
  assert.deepEqual(planned.updates, [{ id: GOAL, notion_fields: { as_of: NOW, status: "Active", progress: 0.68, archived: false, key_results: [REVENUE, SERVICE_PAGE, CLIENTS] } }]);
  assert.deepEqual(planned.conflicts, []);
  const applied = await apply(dir, "snapshot", planned);
  assert.deepEqual(applied.updates.map((u: { id: string; result: string }) => [u.id, u.result]), [[GOAL, "applied"]]);
  assert.deepEqual((await fieldsOf(dir)).key_results, [REVENUE, SERVICE_PAGE, CLIENTS]);
  const lint = await brain(["lint", "--brain", dir, "--json"]);
  assert.ok(!lint.stdout.includes(GOAL_PATH), lint.stdout);
  // Once applied, the same rows plan nothing.
  assert.deepEqual((await plan(dir, "again", [goalRow(), servicePage, revenue, clients])).updates, []);
});

test("Progress and Key Results changed together are still one update; Progress stays Notion's (CC-458)", async (context) => {
  const dir = await fixtureCopy(context);
  const planned = await plan(dir, "snapshot", [revenue, goalRow(0.7), servicePage]);
  assert.equal(planned.updates.length, 1);
  assert.deepEqual(planned.updates[0], { id: GOAL, notion_fields: { as_of: NOW, status: "Active", progress: 0.7, archived: false, key_results: [REVENUE, SERVICE_PAGE] } });
  // Progress is a Notion-owned field (notion_fields), never a correction of a brain-owned one.
  assert.deepEqual(planned.corrections, []);
  await apply(dir, "snapshot", planned);
  // Progress alone changing again keeps the Key Results: the goal's update holds both.
  const next = await plan(dir, "progress", [goalRow(0.75), revenue, servicePage]);
  assert.deepEqual(next.updates, [{ id: GOAL, notion_fields: { as_of: NOW, status: "Active", progress: 0.75, archived: false, key_results: [REVENUE, SERVICE_PAGE] } }]);
});

test("a goal's Key Results are those the snapshot holds: one gone from Notion leaves the goal, and with no Key Results row the stored list stays (CC-458)", async (context) => {
  const dir = await fixtureCopy(context);
  await apply(dir, "first", await plan(dir, "first", [goalRow(), revenue, servicePage, clients]));
  const removed = await plan(dir, "removed", [goalRow(), revenue, clients]);
  assert.deepEqual(removed.updates, [{ id: GOAL, notion_fields: { as_of: NOW, status: "Active", progress: 0.68, archived: false, key_results: [REVENUE, CLIENTS] } }]);
  await apply(dir, "removed", removed);
  // A snapshot with no Key Results row at all (the database not read) leaves them as they are.
  const goalOnly = await plan(dir, "goal-only", [goalRow(0.5)]);
  assert.deepEqual(goalOnly.updates, [{ id: GOAL, notion_fields: { as_of: NOW, status: "Active", progress: 0.5, archived: false, key_results: [REVENUE, CLIENTS] } }]);
  // A Key Result whose goal row isn't in the snapshot still lands, on the goal's stored fields.
  const krOnly = await plan(dir, "kr-only", [revenue, { ...clients, properties: { ...clients.properties, Current: 2 } }]);
  assert.deepEqual(krOnly.updates, [{ id: GOAL, notion_fields: { as_of: NOW, status: "Active", progress: 0.68, archived: false, key_results: [REVENUE, { ...CLIENTS, current: 2 }] } }]);
});

test("a Key Result with no Name or no Kind is a conflict, and the goal keeps its stored entry while the rest land (CC-458)", async (context) => {
  const dir = await fixtureCopy(context);
  await apply(dir, "first", await plan(dir, "first", [goalRow(), revenue, servicePage]));
  const noKind = { ...servicePage, properties: { ...servicePage.properties, Kind: null } };
  const fresh = { ...clients, properties: { ...clients.properties, Name: null } };
  const planned = await plan(dir, "incomplete", [goalRow(), { ...revenue, properties: { ...revenue.properties, Current: 7000 } }, noKind, fresh]);
  assert.deepEqual(planned.conflicts.map((c: { page_id: string; code: string; property: string }) => [c.page_id, c.code, c.property]), [[kr(2), "REQUIRED_EMPTY", "Kind"], [kr(3), "REQUIRED_EMPTY", "Name"]]);
  assert.deepEqual(planned.updates, [{ id: GOAL, notion_fields: { as_of: NOW, status: "Active", progress: 0.68, archived: false, key_results: [{ ...REVENUE, current: 7000 }, SERVICE_PAGE] } }]);
  const applied = await apply(dir, "incomplete", planned);
  assert.deepEqual(applied.updates.map((u: { id: string; result: string }) => [u.id, u.result]), [[GOAL, "applied"]]);
  // A Kind the brain doesn't know is ignored, and the stored entry stays as well.
  const objective = { ...servicePage, properties: { ...servicePage.properties, Kind: "Objective" } };
  const unknown = await plan(dir, "unknown-kind", [goalRow(), { ...revenue, properties: { ...revenue.properties, Current: 7000 } }, objective]);
  assert.deepEqual(unknown.ignored, [{ database: "key_results", page_id: kr(2), brain_id: null, property: "Kind", reason: "UNKNOWN_OPTION" }]);
  assert.deepEqual(unknown.updates, []);
});
