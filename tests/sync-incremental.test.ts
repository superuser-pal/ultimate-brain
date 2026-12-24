import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { cutOffOf, nextCutOff, type Pull, type PullState } from "../src/lib/sync-pull.ts";
import { emptyReplies } from "./pull-fixture.ts";
import { MARIA, MARIA_PAGE, NOW, PROJECT, at, bench, mariaRow, type Bench } from "./pull-bench.ts";

const CUT = at(-10);
const UNKNOWN_PAGE = "c3000000-0000-4000-8000-000000000031";

const CUT_DATABASES = ["areas", "documents", "domains", "inbox", "orgs", "people", "projects"];

async function sinceSnapshot(b: Bench, rows: unknown[], readAt: string, since: string | Record<string, string | null>) {
  const folder = await mkdtemp(join(tmpdir(), "brain-since-"));
  try {
    const replies = await emptyReplies(b.dir, join(folder, "replies"), readAt);
    const rowsFile = join(folder, "rows.json");
    await writeFile(rowsFile, JSON.stringify({ rows }));
    const output = join(b.dir, "..", `since-${readAt.replaceAll(":", "")}.json`);
    const sinceFile = join(folder, "since.json");
    await writeFile(sinceFile, JSON.stringify(typeof since === "string" ? Object.fromEntries(CUT_DATABASES.map((database) => [database, since])) : since));
    const result = await b.run(["sync", "snapshot", "--input", replies, "--input", rowsFile, "--output", output, "--since", sinceFile], readAt);
    return { result, output };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function appliedInFull(b: Bench, rows: unknown[], readAt = NOW) {
  const planned = await b.planned(rows, readAt);
  await b.ok(["sync", "apply", "--input", planned.path], readAt);
  return planned;
}

const withoutBinding = (plan: any) => { const { binding: _binding, ...rest } = plan; return rest; };

test("a missing cut-off asks for a full read: no record, a record from before 0.22.0, or a plan never applied", async (context) => {
  const b = await bench(context);
  const properties = await b.ok(["sync", "properties"]);
  assert.ok(Object.values(properties.since).every((value) => value === null), JSON.stringify(properties.since));
  assert.deepEqual(Object.keys(properties.since), Object.keys(properties.databases));
  const none = await sinceSnapshot(b, [], NOW, CUT);
  assert.equal(none.result.json.error.code, "CUT_OFF_NOT_RECORDED", none.result.stdout);
  assert.equal(none.result.code, 4);

  await b.planned([]);
  assert.equal((await b.record()).cut_off, undefined, "a pull alone records no cut-off");
  assert.ok(Object.values((await b.ok(["sync", "properties"])).since).every((value) => value === null));
  assert.equal((await sinceSnapshot(b, [], NOW, CUT)).result.json.error.code, "CUT_OFF_NOT_RECORDED");
});

test("an apply in full records the cut-off; the next pull reads from it, a row not sent is unchanged and a row edited since is planned as now", async (context) => {
  const b = await bench(context);
  const first = await appliedInFull(b, []);
  const record = await b.record();
  assert.equal(first.plan.binding.cut_off.at, CUT);
  assert.deepEqual(record.cut_off, first.plan.binding.cut_off);
  assert.equal(record.cut_off!.databases.people!.whole, NOW);
  assert.equal(record.cut_off!.databases.tasks, undefined);

  const properties = await b.ok(["sync", "properties"], at(30));
  assert.equal(properties.since.people, CUT);
  assert.equal(properties.since.projects, CUT);
  assert.equal(properties.since.goals, null);
  assert.equal(properties.since.key_results, null);
  assert.equal(properties.since.tasks, null);

  const later = await sinceSnapshot(b, [], at(30), at(31));
  assert.equal(later.result.json.error.code, "CUT_OFF_NOT_RECORDED", "a time after the cut-off would miss rows");

  await b.edit("knowledge/people/maria-lopez.md", (a) => { a.notion_published = { ...(a.notion_published ?? {}), Name: "Maria López" }; });
  const edited = mariaRow({ Name: "María López" });
  edited.last_edited = at(20);
  const since = await sinceSnapshot(b, [edited], at(30), CUT);
  assert.equal(since.result.code, 0, since.result.stdout);
  const reads = Object.fromEntries(since.result.json.data.reads.map((read: any) => [read.database, read.since ?? null]));
  assert.equal(reads.people, CUT);
  assert.equal(reads.goals, null);
  assert.equal(reads.key_results, null);
  assert.deepEqual((await b.record()).cut_off, record.cut_off, "a snapshot keeps the cut-off");

  const incremental = await b.ok(["sync", "plan", "--input", since.output], at(30));
  assert.ok(JSON.stringify(incremental).includes(MARIA_PAGE), "the row edited since the cut-off is planned");
  assert.ok(!JSON.stringify(withoutBinding(incremental)).includes(PROJECT), "the project's row was not sent, so nothing is planned for it");
  assert.equal(incremental.conflicts.length, 0);
  assert.equal(incremental.binding.cut_off.databases.people.whole, NOW, "a read from the cut-off keeps the last whole read");
  assert.equal(incremental.binding.cut_off.databases.goals.whole, incremental.binding.read_from);

  const whole = await b.planned([edited], at(30));
  const { orphans: fromCutOff, ...incrementalRest } = withoutBinding(incremental);
  const { orphans: fromWhole, ...wholeRest } = withoutBinding(whole.plan);
  assert.deepEqual(incrementalRest, wholeRest, "the same rows plan the same, read whole or from the cut-off");
  assert.deepEqual(fromCutOff.map((item: any) => item.database), ["goals"], "a read from the cut-off names no note whose row it didn't send; goals are always read whole");
  assert.ok(fromWhole.length > fromCutOff.length, "a whole read names every note whose page it doesn't have");
});

test("a row that gave a conflict keeps the cut-off back to its edit, and an apply with a skipped item leaves the cut-off as it was", async (context) => {
  const b = await bench(context);
  const stranger = { database: "inbox", page_id: UNKNOWN_PAGE, last_edited: at(-125), properties: { "Brain ID": "src-0zzzzzzz" } };
  const conflicted = await appliedInFull(b, [stranger]);
  assert.equal(conflicted.plan.conflicts[0].code, "UNKNOWN_BRAIN_ID");
  assert.equal(conflicted.plan.binding.cut_off.at, at(-125));
  assert.equal((await b.record()).cut_off!.at, at(-125));

  await b.edit("knowledge/people/maria-lopez.md", (a) => { a.notion_published = { Summary: a.summary }; });
  const held = mariaRow({ Email: "maria.lopez@acme.example", Summary: null });
  held.last_edited = at(55);
  const skipping = await b.planned([held], at(60));
  assert.deepEqual(skipping.plan.updates.map((item: any) => item.id), [MARIA]);
  assert.equal(skipping.plan.conflicts[0]?.code, "REQUIRED_EMPTY");
  await b.ok(["sync", "apply", "--input", skipping.path, "--skip-conflicted"], at(60));
  const record = await b.record();
  assert.deepEqual(record.plans[0]!.items[`updates/${MARIA}`], { result: "skipped", reason: "ROW_CONFLICTED" });
  assert.equal(record.cut_off!.at, at(-125), "a skipped item is read again by the next pull");
});

test("which databases are read whole: goals, key_results and tasks, one with no entry or another id, and one not read whole for 7 days", () => {
  const config = { notion: { databases: { people: "a1000000-0000-4000-8000-000000000006", goals: "a1000000-0000-4000-8000-000000000002" }, tasks: { database: "a1000000-0000-4000-8000-00000000000b" } } };
  const pulled = (cut: Pull["cut_off"]): PullState => ({ state: "read", pull: { version: 1, snapshot: { digest: `sha256:${"0".repeat(64)}`, as_of: NOW, read_from: NOW }, published_at: null, plans: [], cut_off: cut } });
  const entry = (id: string, whole: string) => ({ id, whole });
  const people = "a1000000000040008000000000000006";
  const cut = (whole: string, id = people) => pulled({ at: CUT, databases: { people: entry(id, whole), goals: entry("a1000000000040008000000000000002", NOW) } });
  const of = (state: PullState, database: string, readAt = NOW) => cutOffOf(config, state, database, readAt);
  const week = 7 * 24 * 60;
  assert.equal(of(cut(NOW), "people"), CUT);
  assert.equal(of(cut(at(-week)), "people"), CUT, "exactly 7 days before this read");
  assert.equal(of(cut(at(-week - 1)), "people"), null, "more than 7 days before this read");
  assert.equal(of(cut(at(-week + 1)), "people", at(1)), CUT);
  assert.equal(of(cut(at(-week + 1)), "people", at(2)), null, "the week is counted from this read, not from the cut-off");
  assert.equal(of(cut(NOW, "a1000000000040008000000000000099"), "people"), null, "another database id");
  assert.equal(of(cut(NOW), "goals"), null);
  assert.equal(of(cut(NOW), "tasks"), null);
  assert.equal(of(cut(NOW), "orgs"), null, "no entry");
  assert.equal(of(pulled(undefined), "people"), null);
  assert.equal(of({ state: "missing" }, "people"), null);
  assert.equal(of({ state: "unreadable" }, "people"), null);

  const next = nextCutOff(config, { at: CUT, databases: { people: entry(people, at(-600)) } }, { read_from: "2026-12-10T10:04:31Z", reads: [
    { database: "people", expected: true, finished: true, since: CUT },
    { database: "goals", expected: true, finished: true },
    { database: "tasks", expected: true, finished: true },
  ] }, [null, "2026-12-10T09:30:59.000Z"]);
  assert.deepEqual(next, { at: "2026-12-10T09:30:00Z", databases: { people: entry(people, at(-600)), goals: entry("a1000000000040008000000000000002", "2026-12-10T10:04:31Z") } });
  assert.equal(nextCutOff(config, undefined, { read_from: "2026-12-10T10:04:31Z", reads: [{ database: "people", expected: true, finished: true, since: CUT }] }, []).databases.people, undefined, "a read from a cut-off with no earlier entry gives none, so the next pull reads it whole");
  assert.equal(nextCutOff(config, undefined, { read_from: "2026-12-10T10:04:31Z", reads: [] }, []).at, "2026-12-10T09:54:00Z");
});

test("a recent applied pull with a last read in full more than 7 days before now reads that database whole", async (context) => {
  const b = await bench(context);
  await appliedInFull(b, []);
  const path = join(b.dir, "_runs", "sync.json");
  const record = await b.record();
  const old = "2026-12-02T09:00:00Z";
  record.cut_off!.databases.people!.whole = old;
  await writeFile(path, JSON.stringify(record));
  const now = at(30);
  const properties = await b.ok(["sync", "properties"], now);
  assert.equal(properties.since.people, null, "8 days since its last read in full, though the last applied pull is 40 minutes old");
  assert.equal(properties.since.projects, CUT);
  const since = await sinceSnapshot(b, [], now, properties);
  assert.equal(since.result.code, 0, since.result.stdout);
  const reads = Object.fromEntries(since.result.json.data.reads.map((read: any) => [read.database, read.since ?? null]));
  assert.deepEqual([reads.people, reads.projects], [null, CUT]);
  const plan = await b.ok(["sync", "plan", "--input", since.output], now);
  assert.equal(plan.binding.cut_off.databases.people.whole, plan.binding.read_from, "the whole read resets the week");
  assert.equal(plan.binding.cut_off.databases.projects.whole, NOW);
});

test("a database given a cut-off is never recorded whole, even when the read comes more than 7 days after its last read in full", async (context) => {
  const b = await bench(context);
  await appliedInFull(b, []);
  const given = await b.ok(["sync", "properties"], at(30));
  assert.equal(given.since.people, CUT);
  const late = at(30 + 8 * 24 * 60);
  const since = await sinceSnapshot(b, [], late, given);
  assert.equal(since.result.code, 0, since.result.stdout);
  const reads = Object.fromEntries(since.result.json.data.reads.map((read: any) => [read.database, read.since ?? null]));
  assert.equal(reads.people, CUT, "the snapshot takes sync properties' answer and doesn't count the week again");
  assert.equal(reads.goals, null);
  const plan = await b.ok(["sync", "plan", "--input", since.output], late);
  assert.equal(plan.binding.cut_off.databases.people.whole, NOW, "a read from the cut-off keeps the last whole read");

  const allNull = await sinceSnapshot(b, [], late, Object.fromEntries(Object.keys(given.since).map((key) => [key, null])));
  assert.ok(allNull.result.json.data.reads.every((read: any) => read.since === undefined), "every value null is the same as no --since");
  for (const bad of [{ people: "yesterday" }, ["people"]]) assert.equal((await sinceSnapshot(b, [], late, bad as never)).result.json.error.code, "USAGE");
});

test("a chain of --pending renders is held to its pull's read, and carries the first render's time", async (context) => {
  const b = await bench(context);
  await b.edit("knowledge/people/maria-lopez.md", (a) => { a.org = "org-6d1f9z3k"; });
  const { path } = await b.planned([]);
  const first = await b.ok(["sync", "render", "--ids", MARIA, "--plan", path]);
  const chained = await b.ok(["sync", "render", "--pending", await b.file(first)], at(170));
  assert.equal(chained.rendered_at, first.rendered_at);
  assert.deepEqual(await b.refused(["sync", "render", "--pending", await b.file(chained)], at(181)), ["PULL_REQUIRED", "TOO_OLD"]);
});
