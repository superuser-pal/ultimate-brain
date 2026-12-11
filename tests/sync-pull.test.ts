import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { Socket } from "node:net";
import { join } from "node:path";
import { test } from "node:test";

import { bindTransition } from "../src/lib/sync-pull.ts";
import { planHolds } from "../src/lib/sync.ts";
import { scanNotes } from "../src/lib/notes.ts";
import { emptyReplies } from "./pull-fixture.ts";
import { EDITED, MARIA, MARIA_PAGE, MARIA_PATH, NOW, PROJECT, PROJECT_PAGE, PROJECT_PATH, at, bench, mariaRow, projectRow, type Bench } from "./pull-bench.ts";

const GLOBEX = "org-2b4d6f8h";
const GLOBEX_PAGE = "e1000000-0000-4000-8000-000000000021";
const NEW_SUMMARY = "Launching March 2027.";

const itemFor = (data: any, id: string): any => data.items.find((item: any) => item.id === id);
const publish = async (b: Bench, item: any, page: string, now: string) => b.ok(["sync", "record", "--input", await b.file({ records: [{ id: item.id, notion: item.page_id ?? page, synced_at: now, published: item.published }] })], now);
const note = (b: Bench, input: object) => b.file({ notes: [input] }).then((path) => b.ok(["note", "new", "--input", path]));
const addGlobex = (b: Bench) => note(b, { type: "org", id: GLOBEX, title: "Globex", frontmatter: { summary: "A client." }, body: "" });

async function unpublishAll(b: Bench): Promise<void> {
  for (const { path, attributes } of (await scanNotes(b.dir)).notes) {
    if (attributes.notion !== undefined) await b.edit(path, (a) => { for (const key of ["notion", "notion_published", "last_synced"]) delete a[key]; });
  }
}

test("a pull whose third database was cut short gives no snapshot, and the earlier pull stays the newest", async (context) => {
  const b = await bench(context);
  await b.planned([], at(-300));
  const before = await b.record();
  const replies = await emptyReplies(b.dir, join(b.dir, "..", "cut"), NOW, ["projects"]);
  await writeFile(join(replies, "projects.1.json"), JSON.stringify({ object: "list", results: [], has_more: true, next_cursor: "c" }));
  const output = join(b.dir, "..", "cut.json");
  const cut = await b.run(["sync", "snapshot", "--input", replies, "--output", output]);
  assert.equal(cut.json.error.code, "INPUT_INVALID");
  assert.match(JSON.stringify(cut.json.error.details), /INCOMPLETE_READ: the query of the projects database/);
  await assert.rejects(readFile(output));
  assert.deepEqual(await b.record(), before);
  assert.deepEqual(await b.refused(["sync", "render", "--changed"]), ["PULL_REQUIRED", "NO_PLAN"]);
});

test("a publication needs the plan of the newest pull, at most 3 hours old", async (context) => {
  const b = await bench(context);
  assert.deepEqual(await b.refused(["sync", "render", "--changed"]), ["PULL_REQUIRED", "NO_PLAN"]);
  assert.deepEqual(await b.refused(["sync", "render", "--unpublish-drafts"]), ["PULL_REQUIRED", "NO_PLAN"]);
  const first = await b.planned([]);
  const render = (path: string) => ["sync", "render", "--changed", "--plan", path];
  const data = await b.ok(render(first.path));
  assert.deepEqual([data.rendered_at, data.snapshot, data.preview], [NOW, first.plan.binding.snapshot, false]);
  await b.ok(["sync", "render", "--unpublish-drafts", "--plan", first.path]);
  await b.ok(render(first.path), at(180));
  assert.deepEqual(await b.refused(render(first.path), at(181)), ["PULL_REQUIRED", "TOO_OLD"]);
  assert.deepEqual(await b.refused(["sync", "render", "--unpublish-drafts", "--plan", first.path], at(181)), ["PULL_REQUIRED", "TOO_OLD"]);
  assert.deepEqual(await b.refused(render(first.path), at(-1)), ["PULL_REQUIRED", "TOO_OLD"]);
  const second = await b.planned([], at(10));
  assert.deepEqual(await b.refused(render(first.path), at(11)), ["PULL_REQUIRED", "OTHER_SNAPSHOT"]);
  await writeFile(join(b.dir, "_runs", "sync.json"), "{");
  assert.deepEqual(await b.refused(render(second.path), at(11)), ["PULL_REQUIRED", "NO_RECORD"]);
});

test("a transition plan publishes nothing; a plan with no binding, edited or another brain's is PLAN_INVALID, with --preview too", async (context) => {
  const b = await bench(context);
  const { plan } = await b.planned([]);
  const { binding, ...old } = plan;
  for (const options of [{ review_transition: true, questions_transition: false }, { review_transition: false, questions_transition: true }]) {
    const transition = await b.file(bindTransition(b.root, options.questions_transition ? { as_of: NOW, question_status: [], conflicts: [], ignored: [] } : old, options));
    assert.deepEqual(await b.refused(["sync", "render", "--changed", "--plan", transition]), ["PULL_REQUIRED", "OTHER_SNAPSHOT"]);
  }
  for (const flags of [[], ["--preview"]]) {
    assert.deepEqual(await b.refused(["sync", "render", "--changed", "--plan", await b.file(old), ...flags]), ["PLAN_INVALID", "NO_BINDING"]);
    assert.deepEqual(await b.refused(["sync", "render", "--changed", "--plan", await b.file({ ...plan, as_of: EDITED }), ...flags]), ["PLAN_INVALID", "EDITED"]);
  }
  const other = await bench(context);
  assert.deepEqual(await other.refused(["sync", "render", "--changed", "--plan", await b.file(plan)]), ["PLAN_INVALID", "OTHER_BRAIN"]);
  assert.equal(binding.brain === (await other.planned([])).plan.binding.brain, false);
});

test("a preview needs no pull and gives nothing to record", async (context) => {
  const b = await bench(context);
  const data = await b.ok(["sync", "render", "--ids", PROJECT, "--preview"]);
  assert.deepEqual([data.preview, data.snapshot, data.items.length], [true, null, 1]);
  assert.ok(data.items.every((item: any) => !("published" in item)));
  await b.publishedSummary();
  const { path } = await b.planned([projectRow({ Summary: NEW_SUMMARY })]);
  await b.edit(PROJECT_PATH, (a) => { a.summary = "Another summary."; });
  const held = await b.ok(["sync", "render", "--ids", PROJECT, "--preview", "--plan", path], at(600));
  assert.equal("Summary" in itemFor(held, PROJECT).properties, false, "an old plan still applies its holds");
});

test("a first publication needs no pull while nothing is in Notion; its pending relations follow with --pending", async (context) => {
  const b = await bench(context);
  assert.deepEqual(await b.refused(["sync", "render", "--changed", "--first"]), ["PULL_REQUIRED", "NOT_FIRST"]);
  await unpublishAll(b);
  const ids = ["area-2m7c4h8n", "org-6d1f9z3k"];
  const first = await b.ok(["sync", "render", "--ids", [...ids, MARIA].join(), "--first"]);
  assert.deepEqual([first.snapshot, first.items.map((item: any) => item.action)], [null, ["create", "create", "create"]]);
  assert.deepEqual(itemFor(first, MARIA).pending_relations, [{ property: "Org", ids: ["org-6d1f9z3k"] }]);
  const saved = await b.file(first);
  const unrecorded = await b.ok(["sync", "render", "--pending", saved], at(1));
  assert.deepEqual([unrecorded.items, unrecorded.skipped], [[], [{ id: MARIA, reason: "NOT_RECORDED" }]]);

  await publish(b, itemFor(first, MARIA), MARIA_PAGE, at(1));
  assert.deepEqual(await b.refused(["sync", "render", "--ids", ids[0]!, "--first"], at(1)), ["PULL_REQUIRED", "NOT_FIRST"]);
  const waiting = await b.ok(["sync", "render", "--pending", saved], at(1));
  assert.deepEqual(waiting.items.map((item: any) => [item.id, item.properties, item.pending_relations]), [[MARIA, {}, [{ property: "Org", ids: ["org-6d1f9z3k"] }]]]);

  await publish(b, itemFor(first, "org-6d1f9z3k"), GLOBEX_PAGE, at(2));
  const pending = await b.ok(["sync", "render", "--pending", await b.file(waiting)], at(2));
  assert.deepEqual(pending.items.map((item: any) => ({ ...item, database_id: "" })), [{
    id: MARIA, type: "person", database: "people", database_id: "", page_id: MARIA_PAGE, action: "update",
    properties: { Org: { type: "relation", value: [GLOBEX_PAGE] }, "Last Synced": { type: "date", value: { start: at(2), end: null } } },
    body: null, sections: null, pending_relations: [], published: { Org: [GLOBEX_PAGE] },
  }]);
  await publish(b, pending.items[0], MARIA_PAGE, at(3));
  assert.deepEqual((await b.ok(["sync", "render", "--pending", saved], at(3))).items, [], "what is sent isn't sent again");
});

test("--first is refused for a row that already exists in Notion, such as a capture's", async (context) => {
  const b = await bench(context);
  await unpublishAll(b);
  await b.configure((config) => { config.notion.databases.inbox = "a1000000-0000-4000-8000-00000000000c"; });
  const { created } = await note(b, { type: "source", title: "A thought", frontmatter: { source_key: `notion:${GLOBEX_PAGE}`, kind: "capture" }, body: "Text." });
  assert.deepEqual(await b.refused(["sync", "render", "--ids", created[0].id, "--first"]), ["PULL_REQUIRED", "NOT_FIRST"]);
});

test("--pending: refused after a newer pull, past the limit, for a preview's data and for another shape", async (context) => {
  const b = await bench(context);
  await addGlobex(b);
  await b.edit(MARIA_PATH, (a) => { a.org = GLOBEX; a.notion_published = { Org: ["6f7a8b9c-0d1e-4f2a-9b3c-4d5e6f7a8b9c"] }; });
  const { path } = await b.planned([]);
  const render = await b.ok(["sync", "render", "--ids", `${MARIA},${GLOBEX}`, "--plan", path]);
  const saved = await b.file(render);
  await publish(b, itemFor(render, GLOBEX), GLOBEX_PAGE, at(1));
  const pending = ["sync", "render", "--pending", saved];
  assert.deepEqual(Object.keys(itemFor(await b.ok(pending, at(1)), MARIA).properties), ["Org", "Last Synced"]);
  assert.deepEqual(await b.refused(pending, at(181)), ["PULL_REQUIRED", "TOO_OLD"]);
  const preview = await b.ok(["sync", "render", "--ids", MARIA, "--preview"], at(1));
  for (const value of [preview, {}, { ...render, items: [{ id: MARIA }] }]) assert.equal((await b.refused(["sync", "render", "--pending", await b.file(value)], at(1)))[0], "INPUT_INVALID");

  const newer = await b.planned([mariaRow({ Org: [PROJECT_PAGE] })], at(5));
  assert.deepEqual(await b.refused(pending, at(6)), ["PULL_REQUIRED", "OTHER_SNAPSHOT"]);
  const held = await b.ok(["sync", "render", "--ids", MARIA, "--plan", newer.path], at(6));
  assert.equal("Org" in (itemFor(held, MARIA)?.properties ?? {}), false, "the newer plan holds the relation you edited");
  await writeFile(join(b.dir, "_runs", "sync.json"), "{");
  assert.deepEqual(await b.refused(pending, at(6)), ["PULL_REQUIRED", "NO_RECORD"]);
  await rm(join(b.dir, "_runs", "sync.json"));
  assert.deepEqual(await b.refused(pending, at(6)), ["PULL_REQUIRED", "NO_RECORD"], "the render names a snapshot");
});

test("USAGE: renders that don't go together", async (context) => {
  const b = await bench(context);
  const { path } = await b.planned([]);
  for (const flags of [
    ["--changed", "--first", "--plan", path], ["--changed", "--first", "--preview"], ["--changed", "--preview", "--pending", path], ["--pending", path, "--changed"], ["--pending", path, "--ids", MARIA],
    ["--pending", path, "--row-state", path], ["--preview"], ["--plan", path], ["--changed", "--ids", MARIA, "--plan", path], ["--changed", "--skip-conflicted"],
    ["--unpublish-drafts", "--plan", path, "--changed"], ["--unpublish-drafts", "--plan", path, "--preview"], ["--unpublish-drafts", "--plan", path, "--skip-conflicted"],
  ]) assert.equal((await b.refused(["sync", "render", ...flags]))[0], "USAGE", flags.join(" "));
});

test("an edit the pull saw is never overwritten, whether the plan was applied or not", async (context) => {
  const b = await bench(context);
  await b.publishedSummary();
  const rows = [projectRow({ Summary: NEW_SUMMARY })];
  const { path, plan, snapshot } = await b.planned(rows);
  assert.deepEqual(plan.corrections.map((item: any) => item.property), ["Summary"]);
  await b.edit(PROJECT_PATH, (a) => { a.summary = "Changed by an ingest."; });
  const item = itemFor(await b.ok(["sync", "render", "--ids", PROJECT, "--plan", path]), PROJECT);
  assert.equal("Summary" in item.properties || "Summary" in item.published, false);
  assert.deepEqual(await b.refused(["sync", "apply", "--input", path]), ["PLAN_STALE", "BASELINE_CHANGED"]);
  const again = await b.ok(["sync", "plan", "--input", snapshot]);
  assert.deepEqual([again.corrections, again.conflicts.map((conflict: any) => [conflict.code, conflict.property])], [[], [["BOTH_CHANGED", "Summary"]]]);
  assert.equal("Summary" in itemFor(await b.ok(["sync", "render", "--ids", PROJECT, "--plan", await b.file(again)]), PROJECT).properties, false);
});

test("the plan holds each property you edited that it couldn't take, whatever the brain writes later", async (context) => {
  const b = await bench(context);
  const org = "6f7a8b9c-0d1e-4f2a-9b3c-4d5e6f7a8b9c";
  const last = { Summary: "Product manager at Acme since December 2026, previously designer.", Role: "Product Manager", Org: [org], Lifecycle: "Reviewed" };
  await addGlobex(b);
  await b.edit(MARIA_PATH, (a) => { a.notion_published = last; });
  b.keep();
  const render = async (path: string) => itemFor(await b.ok(["sync", "render", "--ids", MARIA, "--plan", path]), MARIA);
  const ingest = () => b.edit(MARIA_PATH, (a) => { a.summary = "Changed."; a.org = GLOBEX; a.lifecycle = "archived"; a.facts.role = "Lead"; });
  const everything = await b.planned([mariaRow(last)]);
  await ingest();
  const free = await render(everything.path);
  assert.ok(["Summary", "Role", "Lifecycle"].every((name) => name in free.properties));
  for (const [property, value, list, code] of [
    ["Summary", null, "conflicts", "REQUIRED_EMPTY"], ["Lifecycle", null, "conflicts", "REQUIRED_EMPTY"], ["Org", [GLOBEX_PAGE], "conflicts", "UNRESOLVED_RELATION"], ["Lifecycle", "Foo", "ignored", "UNKNOWN_OPTION"],
  ] as const) {
    b.restore();
    const { path, plan } = await b.planned([mariaRow({ ...last, [property]: value })]);
    assert.deepEqual(plan[list].map((entry: any) => [entry.property, entry.code ?? entry.reason]), [[property, code]]);
    await ingest();
    const item = await render(path);
    assert.equal(property in item.properties || property in item.published || item.pending_relations.some((entry: any) => entry.property === property), false, code);
    assert.ok("Role" in item.properties, "every other property goes out");
  }
});

test("which plan entries hold a property, and which outcomes release one", () => {
  const empty = { create: [], updates: [], corrections: [], conflicts: [], ignored: [] };
  const held = (plan: object, outcomes = {}) => [...planHolds({ ...empty, ...plan } as any, outcomes).properties.get(MARIA) ?? []];
  for (const code of ["BOTH_CHANGED", "UNRESOLVED_RELATION", "REQUIRED_EMPTY", "AMBIGUOUS_PERSON", "MULTIPLE_DOMAINS"]) assert.deepEqual(held({ conflicts: [{ brain_id: MARIA, property: "Org", code }] }), ["Org"], code);
  assert.deepEqual(held({ conflicts: [{ brain_id: MARIA, code: "NOTION_ID_MISMATCH" }] }), []);
  for (const [reason, names] of [["NOT_CORRECTABLE", ["Org"]], ["UNKNOWN_OPTION", ["Org"]], ["FACT_REMOVAL_NOT_SUPPORTED", []], ["MODULE_OFF", []]] as const) assert.deepEqual(held({ ignored: [{ brain_id: MARIA, property: "Org", reason }] }), names, reason);
  const asked = { corrections: [{ target: MARIA, field: "facts.role", property: "Role" }], updates: [{ id: MARIA, lifecycle: "draft" }] };
  const after = (outcome: object) => held(asked, { [`corrections/${MARIA}/facts.role`]: outcome, [`updates/${MARIA}`]: outcome });
  assert.deepEqual(held(asked), ["Role", "Lifecycle"]);
  for (const outcome of [{ result: "failed" }, { result: "skipped", reason: "ROW_CONFLICTED" }, { result: "skipped", reason: "BASELINE_CHANGED" }]) assert.deepEqual(after(outcome), ["Role", "Lifecycle"], JSON.stringify(outcome));
  for (const outcome of [{ result: "written" }, { result: "already" }, { result: "updated" }, { result: "skipped", reason: "NOT_PENDING" }]) assert.deepEqual(after(outcome), [], JSON.stringify(outcome));
});

test("a Lifecycle you set is held until the apply settles it", async (context) => {
  const b = await bench(context);
  await b.edit(MARIA_PATH, (a) => { a.notion_published = { Lifecycle: "Reviewed" }; });
  const { path, plan } = await b.planned([mariaRow({ Lifecycle: "Draft" })]);
  assert.deepEqual(plan.updates.map((item: any) => item.lifecycle), ["draft"]);
  await b.edit(MARIA_PATH, (a) => { a.lifecycle = "archived"; });
  const item = itemFor(await b.ok(["sync", "render", "--ids", MARIA, "--plan", path]), MARIA);
  assert.equal("Lifecycle" in item.properties || "Lifecycle" in item.published, false);
});

test("a page the plan would link is not created a second time: LINK_WAITING until the plan is applied", async (context) => {
  const b = await bench(context);
  await addGlobex(b);
  const row = { database: "orgs", page_id: GLOBEX_PAGE, last_edited: EDITED, properties: { "Brain ID": GLOBEX, Name: "Globex" } };
  const { path } = await b.planned([row]);
  const waiting = await b.ok(["sync", "render", "--ids", GLOBEX, "--plan", path]);
  assert.deepEqual([waiting.items, waiting.skipped], [[], [{ id: GLOBEX, reason: "LINK_WAITING" }]]);
  await b.ok(["sync", "apply", "--input", path]);
  const linked = itemFor(await b.ok(["sync", "render", "--ids", GLOBEX, "--plan", path]), GLOBEX);
  assert.deepEqual([linked.action, linked.page_id], ["update", GLOBEX_PAGE]);
});

test("two publications on one pull: the second sends only what changed since, and the snapshot can't be planned again", async (context) => {
  const b = await bench(context);
  const { path, snapshot } = await b.planned([projectRow()]);
  const first = itemFor(await b.ok(["sync", "render", "--ids", PROJECT, "--plan", path], at(1)), PROJECT);
  await publish(b, first, PROJECT_PAGE, at(2));
  assert.equal((await b.record()).published_at, at(2));
  await b.edit(PROJECT_PATH, (a) => { a.summary = NEW_SUMMARY; });
  const second = itemFor(await b.ok(["sync", "render", "--ids", PROJECT, "--plan", path], at(3)), PROJECT);
  assert.deepEqual(Object.keys(second.properties), ["Summary", "Last Synced"]);
  assert.deepEqual(await b.refused(["sync", "plan", "--input", snapshot], at(3)), ["SNAPSHOT_NOT_CURRENT", "PUBLISHED_SINCE"]);
  const remade = await b.snapshot([projectRow()], at(2));
  assert.deepEqual(await b.refused(["sync", "plan", "--input", remade], at(4)), ["SNAPSHOT_NOT_CURRENT", "PUBLISHED_SINCE"], "read at the publication's own second");
  await b.ok(["sync", "plan", "--input", await b.snapshot([projectRow()], at(4))], at(4));
});

test("a publication from another computer after the read is PUBLISHED_SINCE for a row that names its note", async (context) => {
  const b = await bench(context);
  const named = await b.snapshot([mariaRow()]);
  await b.edit(MARIA_PATH, (a) => { a.last_synced = at(1); });
  assert.deepEqual(await b.refused(["sync", "plan", "--input", named]), ["SNAPSHOT_NOT_CURRENT", "PUBLISHED_SINCE"]);
  await b.ok(["sync", "plan", "--input", await b.snapshot([])]);
});

test("SNAPSHOT_NOT_CURRENT, NOT_RECORDED: a snapshot of 0.19.0, an edited one, an older one, or no record", async (context) => {
  const b = await bench(context);
  const path = await b.snapshot([mariaRow()]);
  const snapshot = JSON.parse(await readFile(path, "utf8"));
  const plan = async (value: unknown) => b.refused(["sync", "plan", "--input", await b.file(value)]);
  const stale = ["SNAPSHOT_NOT_CURRENT", "NOT_RECORDED"];
  assert.deepEqual(await plan({ as_of: snapshot.as_of, rows: snapshot.rows }), stale);
  assert.deepEqual(await plan({ ...snapshot, rows: [] }), stale);
  assert.deepEqual(await plan({ as_of: snapshot.as_of }), ["INPUT_INVALID", undefined]);
  const newer = await b.snapshot([], at(1));
  assert.deepEqual(await plan(snapshot), stale);
  await writeFile(join(b.dir, "_runs", "sync.json"), JSON.stringify({ version: 9 }));
  assert.deepEqual(await b.refused(["sync", "plan", "--input", newer]), stale);
});

test("a module turned on after the pull makes its snapshot SNAPSHOT_INCOMPLETE", async (context) => {
  const b = await bench(context);
  const path = await b.snapshot([]);
  await b.configure((config) => { config.modules = { domains: true }; config.notion.databases.domains = "a1000000-0000-4000-8000-00000000000e"; });
  const run = await b.run(["sync", "plan", "--input", path]);
  assert.deepEqual([run.json.error.code, run.json.error.details], ["SNAPSHOT_INCOMPLETE", { missing: ["domains"] }]);
});

test("a plan names its brain, snapshot and the notes it compared; planning again gives the same plan until something changes", async (context) => {
  const b = await bench(context);
  const { plan, snapshot } = await b.planned([mariaRow(), projectRow()]);
  const read = JSON.parse(await readFile(snapshot, "utf8"));
  const { id, baseline, ...rest } = plan.binding;
  assert.deepEqual(rest, { version: 1, brain: read.brain, snapshot: read.digest, read_from: NOW, compared: [MARIA, PROJECT], options: { review_transition: false, questions_transition: false } });
  assert.match(`${id} ${baseline}`, /^sha256:[0-9a-f]{64} sha256:[0-9a-f]{64}$/);
  assert.deepEqual(await b.ok(["sync", "plan", "--input", snapshot]), plan);
  await b.edit(MARIA_PATH, (a) => { a.tags = ["pilot"]; });
  const changed = await b.ok(["sync", "plan", "--input", snapshot]);
  assert.notEqual(changed.binding.baseline, baseline);
});

test("a transition plan takes an unrecorded snapshot of its one database, is bound to the brain only, and applies no other item", async (context) => {
  const b = await bench(context);
  const snapshot = (database: string) => b.file({ as_of: NOW, rows: [{ database, page_id: GLOBEX_PAGE, last_edited: EDITED, properties: { "Brain ID": "" } }] });
  for (const [flag, database, name] of [["--review-transition", "review", "review_transition"], ["--questions-transition", "questions", "questions_transition"]] as const) {
    assert.equal((await b.refused(["sync", "plan", flag, "--input", await snapshot("people")]))[0], "INPUT_INVALID");
    assert.equal((await b.refused(["sync", "plan", flag, "--input", await b.file({ as_of: NOW, rows: [{ database: "tasks", page_id: GLOBEX_PAGE, last_edited: EDITED, properties: {}, status_group: null }] })]))[0], "INPUT_INVALID");
    const plan = await b.ok(["sync", "plan", flag, "--input", await snapshot(database)]);
    const { id: _id, brain: _brain, ...binding } = plan.binding;
    assert.deepEqual(binding, { version: 1, snapshot: null, read_from: null, compared: [], baseline: null, options: { review_transition: false, questions_transition: false, [name]: true } });
    await b.ok(["sync", "apply", "--input", await b.file(plan)]);
    await assert.rejects(b.record(), "no plan is recorded for it");
    assert.equal((await b.refused(["sync", "apply", "--input", await b.file({ ...plan, updates: [{ id: MARIA, lifecycle: "archived" }] })]))[0], "INPUT_INVALID");
    const { binding: _binding, ...old } = plan;
    assert.deepEqual(await b.refused(["sync", "apply", "--input", await b.file(old)]), ["PLAN_INVALID", "NO_BINDING"]);
    assert.deepEqual(await b.refused(["sync", "apply", "--input", await b.file({ ...plan, binding: { ...plan.binding, brain: "other-00000000" } })]), ["PLAN_INVALID", "OTHER_BRAIN"]);
  }
});

test("sync record needs no pull, marks published_at by its own clock, and a dry run or a record with nothing published marks nothing", async (context) => {
  const b = await bench(context);
  const record = async (entry: object, now: string, ...flags: string[]) => b.ok(["sync", "record", "--input", await b.file({ records: [{ id: MARIA, notion: MARIA_PAGE, synced_at: EDITED, ...entry }] }), ...flags], now);
  await record({ published: { Role: "Product Manager" } }, NOW);
  await assert.rejects(b.record(), "no record is made for it");
  assert.equal((await b.attributes(MARIA_PATH)).last_synced, EDITED);
  await b.snapshot([]);
  await record({ published: { Role: "Product Manager" } }, at(1), "--dry-run");
  await record({}, at(1));
  assert.equal((await b.record()).published_at, null);
  await record({ published: { Role: "Product Manager" } }, at(600));
  assert.equal((await b.record()).published_at, at(600));
});

test("the whole flow opens no connection: snapshot, plan, apply, render, record and the pending render", async (context) => {
  const b = await bench(context);
  const opened: unknown[] = [];
  const refuse = (...args: unknown[]) => { opened.push(args); throw new Error("a connection was opened"); };
  context.mock.method(Socket.prototype, "connect", refuse);
  context.mock.method(globalThis, "fetch", refuse);
  await addGlobex(b);
  await b.edit(MARIA_PATH, (a) => { a.org = GLOBEX; });
  const { path } = await b.planned([mariaRow({ Email: "new@acme.example" })]);
  await b.ok(["sync", "apply", "--input", path]);
  const render = await b.ok(["sync", "render", "--ids", `${MARIA},${GLOBEX}`, "--plan", path]);
  await publish(b, itemFor(render, GLOBEX), GLOBEX_PAGE, at(1));
  assert.equal((await b.ok(["sync", "render", "--pending", await b.file(render)], at(1))).items.length, 1);
  await b.ok(["sync", "render", "--changed", "--preview"], at(1));
  assert.deepEqual(opened, []);
});
