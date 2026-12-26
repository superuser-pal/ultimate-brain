import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { emptyReplies } from "./pull-fixture.ts";
import { MARIA, MARIA_PAGE, MARIA_PATH, PROJECT, PROJECT_PAGE, PROJECT_PATH, at, bench, mariaRow, type Bench } from "./pull-bench.ts";

const GONE_ID = "per-0zzzzzzz";
const STRAY_PAGE = "c3000000-0000-4000-8000-000000000041";
const strayRow = (properties: Record<string, unknown> = {}) => ({ database: "people", page_id: STRAY_PAGE, last_edited: at(-5), properties: { "Brain ID": GONE_ID, Name: "Ana Ruiz", ...properties } });

type Orphan = { orphan: string; note?: string; brain_id?: string; database: string; page_id: string; title: string; observed_at: string };
const named = (plan: { orphans: Orphan[] }, page: string): Orphan | undefined => plan.orphans.find((item) => item.page_id === page);

async function recorded(b: Bench): Promise<void> {
  const first = await b.planned([]);
  assert.deepEqual(first.plan.orphans, [], "the first whole read names no orphan");
  assert.deepEqual(first.plan.orphans_held, [], "a first whole read has nothing to report: it holds its orphans without a word");
  await b.ok(["sync", "apply", "--input", first.path]);
}

async function sinceSnapshot(b: Bench, rows: unknown[], readAt: string, since: string) {
  const folder = await mkdtemp(join(tmpdir(), "brain-orphans-"));
  try {
    const replies = await emptyReplies(b.dir, join(folder, "replies"), readAt);
    const rowsFile = join(folder, "rows.json");
    await writeFile(rowsFile, JSON.stringify({ rows }));
    const properties = await b.ok(["sync", "properties"], readAt);
    const sinceFile = join(folder, "since.json");
    await writeFile(sinceFile, JSON.stringify(Object.fromEntries(Object.entries(properties.since).map(([database, value]) => [database, value === null ? null : since]))));
    const output = join(b.dir, "..", `orphans-since-${readAt.replaceAll(":", "")}.json`);
    const made = await b.run(["sync", "snapshot", "--input", replies, "--input", rowsFile, "--output", output, "--since", sinceFile], readAt);
    assert.equal(made.code, 0, made.stdout);
    return await b.ok(["sync", "plan", "--input", output], readAt);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function decide(b: Bench, proposal: string, decision: Record<string, unknown>, now = at(90)) {
  const path = await b.file({ decisions: [{ proposal, decided_at: now, decided_by: "chat", ...decision }] });
  const result = await b.run(["apply", "--input", path], now);
  return result.json.data ?? result.json;
}

test("a note whose page is gone is named only from a whole read under the same id, and a page whose note is gone from any read (CC-531)", async (context) => {
  const b = await bench(context);
  await recorded(b);

  const whole = await b.planned([strayRow()], at(30));
  assert.deepEqual(named(whole.plan, MARIA_PAGE), { orphan: "no_page", note: MARIA, database: "people", page_id: MARIA_PAGE, title: "Maria López", observed_at: whole.plan.binding.read_from });
  assert.deepEqual(named(whole.plan, STRAY_PAGE), { orphan: "no_note", brain_id: GONE_ID, database: "people", page_id: STRAY_PAGE, title: "Ana Ruiz", observed_at: at(-5) });
  assert.ok(named(whole.plan, PROJECT_PAGE), "every note whose page a whole read doesn't have is named");
  assert.ok(!whole.plan.conflicts.some((item: { code: string }) => item.code === "UNKNOWN_BRAIN_ID"), "a page whose note is gone is a question, not a conflict");
  assert.deepEqual(whole.plan.orphans_held, []);

  const sent = await b.planned([mariaRow(), strayRow({ Archived: true })], at(30));
  assert.equal(named(sent.plan, MARIA_PAGE), undefined, "a page the read has is not gone");
  assert.equal(named(sent.plan, STRAY_PAGE), undefined, "a row whose Archived is ticked is not an orphan");
});

test("an incremental read names no orphan for a row it didn't send, and an incomplete read writes no snapshot to plan from (CC-531)", async (context) => {
  const b = await bench(context);
  await recorded(b);
  const incremental = await sinceSnapshot(b, [], at(30), at(-10));
  assert.equal(named(incremental, MARIA_PAGE), undefined, "a row missing from a read since the cut-off is unknown, never absent");
  assert.deepEqual(incremental.orphans.map((item: Orphan) => item.database), ["goals"], "only a database read whole, as goals always are, names a note whose page is gone");
  const withStray = await sinceSnapshot(b, [strayRow()], at(30), at(-10));
  assert.deepEqual(withStray.orphans.filter((item: Orphan) => item.database === "people").map((item: Orphan) => [item.orphan, item.page_id]), [["no_note", STRAY_PAGE]], "a row sent with a Brain ID no note has is named from any read");

  const folder = await mkdtemp(join(tmpdir(), "brain-orphans-cut-"));
  context.after(() => rm(folder, { recursive: true, force: true }));
  const before = await readFile(join(b.dir, "_runs", "sync.json"), "utf8");
  const replies = await emptyReplies(b.dir, join(folder, "replies"), at(30), ["people"]);
  const cut = await b.run(["sync", "snapshot", "--input", replies, "--output", join(folder, "snapshot.json")], at(30));
  assert.equal(cut.json.error.code, "SNAPSHOT_INCOMPLETE", cut.stdout);
  assert.equal(await readFile(join(b.dir, "_runs", "sync.json"), "utf8"), before, "an incomplete read leaves the pull record, so no plan names anything from it");
});

test("a database read whole for the first time, or under another id, names no orphan and says so once (CC-531)", async (context) => {
  const b = await bench(context);
  await recorded(b);
  await b.configure((config) => { config.notion.databases.people = "a1000000-0000-4000-8000-0000000000f6"; });
  const changed = await b.planned([strayRow()], at(30));
  assert.equal(named(changed.plan, MARIA_PAGE), undefined);
  assert.equal(named(changed.plan, STRAY_PAGE), undefined, "a row of a database connected again may come from elsewhere");
  assert.deepEqual(changed.plan.orphans_held, [{ database: "people", reason: "DATABASE_CHANGED" }]);
  assert.ok(named(changed.plan, PROJECT_PAGE), "the other databases still name theirs");
  await b.ok(["sync", "apply", "--input", changed.path], at(30));
  const next = await b.planned([], at(60));
  assert.deepEqual(next.plan.orphans_held, [], "once applied, the database is recorded under its new id");
  assert.ok(named(next.plan, MARIA_PAGE));
});

test("a database whose module is off names no orphan, even when a reply for it is read whole (CC-531)", async (context) => {
  const b = await bench(context);
  await recorded(b);
  const folder = await mkdtemp(join(tmpdir(), "brain-orphans-off-"));
  context.after(() => rm(folder, { recursive: true, force: true }));
  const replies = await emptyReplies(b.dir, join(folder, "replies"), at(30));
  const planOf = async (name: string) => {
    const output = join(folder, `${name}.json`);
    const made = await b.run(["sync", "snapshot", "--input", replies, "--output", output], at(30));
    assert.equal(made.code, 0, made.stdout);
    return b.ok(["sync", "plan", "--input", output], at(30));
  };
  const on = await planOf("on");
  assert.ok(on.orphans.some((item: Orphan) => item.database === "orgs"), JSON.stringify(on.orphans));
  await b.configure((config) => { config.modules = { ...config.modules, orgs: false }; });
  const off = await planOf("off");
  assert.ok(!off.orphans.some((item: Orphan) => item.database === "orgs"), "a note of a module that is off is not asked about");
  assert.ok(named(off, MARIA_PAGE), "the databases still on name theirs");
});

test("an archived note, or a page the brain moved to the trash itself, is not an orphan (CC-531)", async (context) => {
  const b = await bench(context);
  await recorded(b);
  await b.edit(MARIA_PATH, (a) => { a.lifecycle = "archived"; });
  await b.edit(PROJECT_PATH, (a) => { a.notion_fields = { ...(a.notion_fields ?? {}), archived: true }; });
  const plan = (await b.planned([], at(30))).plan;
  assert.equal(named(plan, MARIA_PAGE), undefined);
  assert.equal(named(plan, PROJECT_PAGE), undefined);
});

test("sync apply writes each orphan as one waiting question, deletes nothing, and the question is not asked again (CC-531)", async (context) => {
  const b = await bench(context);
  await recorded(b);
  const maria = await b.attributes(MARIA_PATH);
  const first = await b.planned([strayRow()], at(30));
  const applied = await b.ok(["sync", "apply", "--input", first.path], at(30));
  const written = (page: string) => applied.orphans.find((item: { page_id: string }) => item.page_id === page);
  assert.equal(written(MARIA_PAGE).result, "written");
  assert.equal(written(STRAY_PAGE).result, "written");
  assert.deepEqual(applied.orphans_held, []);
  assert.deepEqual(await b.attributes(MARIA_PATH), maria, "nothing is changed in the note without an answer");
  const pending = await b.ok(["proposal", "list", "--waiting"], at(31));
  const ids = JSON.stringify(pending);
  assert.ok(ids.includes(written(MARIA_PAGE).proposal) && ids.includes(written(STRAY_PAGE).proposal), "both wait in the session");

  const again = await b.planned([strayRow()], at(60));
  assert.equal(named(again.plan, MARIA_PAGE), undefined, "a waiting orphan is not asked again");
  assert.equal(named(again.plan, STRAY_PAGE), undefined);
  assert.deepEqual(again.plan.withdrawn, []);
});

test("a page answered keep, then restored from the trash and deleted again, is not asked about again (CC-531)", async (context) => {
  const b = await bench(context);
  await recorded(b);
  const first = await b.planned([], at(30));
  const applied = await b.ok(["sync", "apply", "--input", first.path], at(30));
  const proposal = applied.orphans.find((item: { page_id: string }) => item.page_id === MARIA_PAGE).proposal;
  const kept = await decide(b, proposal, { action: "reject" }, at(40));
  assert.equal(kept.decisions[0].result, "closed", JSON.stringify(kept));

  const restored = await b.planned([mariaRow()], at(60));
  assert.equal(named(restored.plan, MARIA_PAGE), undefined);
  assert.ok(!restored.plan.withdrawn.some((item: { proposal: string }) => item.proposal === proposal), "an answered question is not withdrawn");
  await b.ok(["sync", "apply", "--input", restored.path], at(60));
  const deletedAgain = await b.planned([], at(90));
  assert.equal(named(deletedAgain.plan, MARIA_PAGE), undefined, "the same page is not asked about twice");
});

test("a waiting orphan whose page or note comes back is withdrawn, and archive waits for the latest read to be applied (CC-531)", async (context) => {
  const b = await bench(context);
  await recorded(b);
  const first = await b.planned([], at(30));
  const applied = await b.ok(["sync", "apply", "--input", first.path], at(30));
  const proposal = applied.orphans.find((item: { page_id: string }) => item.page_id === MARIA_PAGE).proposal;
  const back = await b.planned([mariaRow()], at(60));
  assert.deepEqual(back.plan.withdrawn, [{ proposal, reason: "PAGE_BACK" }]);
  const maria = await b.attributes(MARIA_PATH);
  for (const fix of [{ archive: true }, { publish_again: true }]) {
    const early = await decide(b, proposal, { action: "fix", note: "answer it", fixes: [fix] }, at(61));
    assert.deepEqual([early.decisions[0].result, early.decisions[0].reason], ["failed", "READ_NOT_APPLIED"], `${JSON.stringify(fix)}: a read not yet applied may show the page back, so the answer waits for it`);
    assert.deepEqual(await b.attributes(MARIA_PATH), maria, "the note keeps its page and its lifecycle, so no second page is made");
  }
  const closed = await b.ok(["sync", "apply", "--input", back.path], at(60));
  assert.equal(closed.withdrawn[0].result, "withdrawn");
  for (const fix of [{ archive: true }, { publish_again: true }]) {
    const late = await decide(b, proposal, { action: "fix", note: "answer it", fixes: [fix] }, at(62));
    assert.equal(late.decisions[0].result, "skipped", `${JSON.stringify(fix)}: a page that came back between two reads withdraws the question`);
  }
  assert.deepEqual(await b.attributes(MARIA_PATH), maria, "its note is never archived nor unlinked from the page");
  const gone = await b.planned([], at(90));
  assert.ok(named(gone.plan, MARIA_PAGE), "a withdrawn question is a new observation when the page goes again");
});

test("the answers: archive or publish again a note whose page is gone; trash, after reading, a page whose note is gone (CC-531)", async (context) => {
  const b = await bench(context);
  await recorded(b);
  const first = await b.planned([strayRow()], at(30));
  const applied = await b.ok(["sync", "apply", "--input", first.path], at(30));
  const of = (page: string) => applied.orphans.find((item: { page_id: string }) => item.page_id === page).proposal;

  const refused = await decide(b, of(MARIA_PAGE), { action: "approve" });
  assert.equal(refused.decisions[0].result, "failed");
  assert.equal(refused.decisions[0].reason, "INPUT_INVALID");
  const wrongShape = await decide(b, of(MARIA_PAGE), { action: "fix", note: "trash it", fixes: [{ trash: true }] });
  assert.equal(wrongShape.decisions[0].result, "failed");

  const archived = await decide(b, of(MARIA_PAGE), { action: "fix", note: "archive it too", fixes: [{ archive: true }] });
  assert.equal(archived.decisions[0].result, "applied", JSON.stringify(archived));
  const maria = await b.attributes(MARIA_PATH);
  assert.equal(maria.lifecycle, "archived");
  assert.equal(maria.notion, MARIA_PAGE, "the page stays its own, should it come back from the trash");
  assert.equal(maria.notion_published.Lifecycle, "Archived", "nothing is sent to the gone page");

  const again = await decide(b, of(PROJECT_PAGE), { action: "fix", note: "publish it again", fixes: [{ publish_again: true }] });
  assert.equal(again.decisions[0].result, "applied", JSON.stringify(again));
  const project = await b.attributes(PROJECT_PATH);
  assert.equal(project.notion, undefined, "the next publish makes a new page");
  assert.equal(project.notion_published, undefined);
  assert.equal(project.lifecycle, "reviewed");

  const trash = await decide(b, of(STRAY_PAGE), { action: "fix", note: "trash it", fixes: [{ trash: true }] });
  assert.equal(trash.decisions[0].result, "awaiting_notion", JSON.stringify(trash));
  assert.deepEqual(trash.notion_writes, [{ proposal: of(STRAY_PAGE), database: "people", page_id: STRAY_PAGE, action: "trash", expect: { "Brain ID": GONE_ID } }]);
  const handedBack = await decide(b, of(STRAY_PAGE), { action: "fix", note: "trash it", fixes: [{ trash: true }] }, at(95));
  assert.equal(handedBack.notion_writes.length, 1, "a trash whose end is unknown is handed back, to be read first again");
  const settled = await b.ok(["proposal", "settle", "--input", await b.file({ settled: [{ proposal: of(STRAY_PAGE), result: "applied" }] })], at(100));
  assert.equal(settled.settled[0].result, "applied");

  const after = await b.planned([], at(120));
  assert.deepEqual(after.plan.orphans.filter((item: Orphan) => [MARIA_PAGE, STRAY_PAGE].includes(item.page_id)), [], "an answered orphan is not asked again");
  assert.ok(!JSON.stringify(after.plan.orphans).includes(PROJECT), "a note with no page is no orphan");
});

test("before a page goes to the trash, its id is asked for under the name the property has in your space, and any other page stays", async (context) => {
  const manifest = JSON.parse(await readFile(join(import.meta.dirname, "..", "notion/manifest.json"), "utf8"));
  const labels = manifest.databases.find((each: { key: string }) => each.key === "people").properties.find((each: { key: string }) => each.key === "brain_id").labels;
  assert.notEqual(labels.en, labels.es);
  for (const space of ["en", "es"] as const) {
    const b = await bench(context);
    await recorded(b);
    const first = await b.planned([strayRow()], at(30));
    const applied = await b.ok(["sync", "apply", "--input", first.path], at(30));
    const proposal = applied.orphans.find((item: { page_id: string }) => item.page_id === STRAY_PAGE).proposal;
    const path = join(b.dir, "brain.json");
    const config = JSON.parse(await readFile(path, "utf8"));
    if (space === "es") await writeFile(path, `${JSON.stringify({ ...config, notion: { ...config.notion, language: "es" } }, null, 2)}\n`);
    const { notion_writes: [write] } = await decide(b, proposal, { action: "fix", note: "trash it", fixes: [{ trash: true }] });
    assert.deepEqual(write.expect, { [labels[space]]: GONE_ID }, space);
    const goes = (page: Record<string, unknown>) => Object.entries(write.expect).every(([name, id]) => page[name] === id);
    assert.equal(goes({ [labels[space]]: GONE_ID }), true, space);
    for (const stays of [{ [labels[space]]: "per-3h8w2n6c" }, { [labels[space]]: null }, {}, { [labels[space === "en" ? "es" : "en"]]: GONE_ID }]) assert.equal(goes(stays), false, `${space} ${JSON.stringify(stays)}`);
  }
  const skill = await readFile(join(import.meta.dirname, "..", "brain/brain-apply/references/orphan.md"), "utf8");
  assert.match(skill, /has no property of that name, or whose value there is empty or another id: settle `stale`, and never trash it/);
});
