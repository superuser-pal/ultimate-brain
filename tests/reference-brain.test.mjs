// The reference brain's seed (CC-424, decision 0118 §3 and §5): it fits the schema, it is deterministic, it is
// large, and every state a view can show has a row.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, problems, MUST_CAUSE } from "../eval/reference-brain/build.mjs";
import { buildSeed } from "../eval/reference-brain/seed.mjs";
import { DATABASES } from "../eval/reference-brain/schema.mjs";

const A = "2026-12-01";
const { records, expected } = build(A);
const rows = (db) => records.rows.filter((r) => r.database === db);

test("reference brain: the seed fits the schema", () => {
  assert.deepEqual(problems(buildSeed()), []);
});

test("reference brain: a wrong option, a missing row and a relation to the wrong database are named", () => {
  const seed = buildSeed();
  seed.rows.find((r) => r.key === "prj:harbor").props.Status = "Paused";
  seed.rows.find((r) => r.key === "tsk:no-status").props.Project = "@prj:nowhere";
  seed.rows.find((r) => r.key === "tsk:only-date").props.Area = "@prj:harbor";
  const bad = problems(seed).join("\n");
  assert.match(bad, /prj:harbor: Status has no option Paused/);
  assert.match(bad, /tsk:no-status: Project points to no row @prj:nowhere/);
  assert.match(bad, /tsk:only-date: Area points to Projects, not Areas/);
});

test("reference brain: two builds on one anchor give the same bytes", () => {
  assert.equal(JSON.stringify(build(A)), JSON.stringify({ records, expected }));
});

test("reference brain: another anchor moves every date and nothing else", () => {
  const later = build("2027-03-15");
  const strip = (x) => JSON.stringify(x).replace(/\d{4}-\d{2}-\d{2}/g, "D").replace(/\d{1,2} [A-Z][a-z]{2} \d{4}/g, "D");
  assert.equal(strip(later.records), strip(records));
  assert.equal(rows("Tasks").find((r) => r.key === "tsk:only-date").properties.Due.value.start, A);
  assert.equal(later.records.rows.find((r) => r.key === "tsk:only-date").properties.Due.value.start, "2027-03-15");
});

test("reference brain: the sizes of the contract", () => {
  const min = { Orgs: 15, Domains: 3, Areas: 8, Goals: 8, "Key Results": 20, People: 45, Projects: 14, Factories: 6, Meetings: 40, Inbox: 60, Tasks: 150, Documents: 30 };
  for (const [db, n] of Object.entries(min)) assert.ok(expected.counts[db] >= n, `${db}: ${expected.counts[db]} < ${n}`);
  assert.ok(expected.total >= 400);
  assert.deepEqual(Object.keys(expected.counts), Object.keys(DATABASES));
});

test("reference brain: every option of every select is on a row", () => {
  for (const [name, tally] of Object.entries(expected.coverage))
    for (const [option, n] of Object.entries(tally)) if (option !== "(empty)") assert.ok(n > 0, `${name}: no row with ${option}`);
});

test("reference brain: every pair a view filters on is on a row", () => {
  const has = (table, a, b) => assert.ok(expected.pairs[table][`${a} × ${b}`] > 0, `${table}: no ${a} × ${b}`);
  for (const s of DATABASES.Tasks.properties.Status.options) for (const k of ["Task", "Question", "Risk", "(empty)"]) has("Tasks · Status × Kind", s, k);
  for (const k of DATABASES.Inbox.properties.Kind.options) for (const s of ["New", "Ready", "Done"]) has("Inbox · Kind × Brain Status", k, s);
  for (const o of DATABASES.Documents.properties.Origin.options) for (const l of DATABASES.Documents.properties.Lifecycle.options) has("Documents · Origin × Lifecycle", o, l);
});

test("reference brain: tasks cover the dates and links the Tasks views sort by", () => {
  const t = rows("Tasks");
  const open = t.filter((r) => !["Done", "Won't Do"].includes(r.properties.Status?.value));
  const due = (r) => r.properties.Due?.value.start;
  assert.ok(open.filter((r) => due(r) && due(r) < A).length >= 5, "overdue");
  assert.ok(open.filter((r) => due(r) === A).length >= 3, "due today");
  assert.ok(open.filter((r) => due(r) > A).length >= 10, "upcoming");
  assert.ok(open.filter((r) => !due(r)).length >= 10, "no date");
  for (const link of ["Project", "Area", "Meeting", "Source", "Factory"]) assert.ok(t.filter((r) => r.properties[link]).length >= 5, `tasks with ${link}`);
  assert.ok(t.filter((r) => !r.properties.Project && !r.properties.Area).length >= 3, "tasks linked to nothing");
  assert.ok(t.some((r) => r.properties.Project && !r.properties.Area), "a task with a Project and no Area");
  assert.ok(t.some((r) => !r.properties.Status), "a task with no status");
});

test("reference brain: the space is at migration 0032, with a Cancelled project and People on Tasks (0119 §3, §4)", () => {
  assert.equal(records.template_version, "0032");
  const cancelled = rows("Projects").filter((r) => r.properties.Status?.value === "Cancelled");
  assert.equal(cancelled.length, 1);
  const [p] = cancelled;
  // Its Countdown is empty though its end date is still ahead, and its tasks are open: the assistant counts it closed.
  assert.ok(p.properties.Dates.value.end > A, "an end date still ahead");
  assert.ok(p.brain_id, "the brain holds it");
  const open = rows("Tasks").filter((r) => r.properties.Project?.value.includes(p.key) && !["Done", "Won't Do"].includes(r.properties.Status?.value));
  assert.ok(open.length >= 2, "its tasks are open");
  // People names who you wait on, on a Waiting On task only; your own tasks keep it empty.
  const withPeople = rows("Tasks").filter((r) => r.properties.People);
  assert.ok(withPeople.length >= 3);
  for (const r of withPeople) {
    assert.equal(r.properties.Status?.value, "Waiting On", `${r.key}: People on a task that is not Waiting On`);
    assert.equal(r.properties.People.value.length, 1, `${r.key}: one person`);
    assert.ok(rows("People").some((x) => x.key === r.properties.People.value[0]), `${r.key}: a person row`);
  }
  assert.ok(withPeople.some((r) => r.properties.Kind?.value === "Question"), "a question waiting on someone");
  assert.ok(withPeople.some((r) => r.properties.Project?.value.includes(p.key)), "the Cancelled project's waiting task");
});

test("reference brain: meetings cover past, today, upcoming and undated in each status that can hold them", () => {
  const m = rows("Meetings");
  const date = (r) => r.properties.Date?.value.start.slice(0, 10);
  const n = (status, f) => m.filter((r) => r.properties["Brain Status"].value === status && f(r)).length;
  assert.ok(n("New", (r) => date(r) < A && r.body) >= 3, "minutes to review");
  assert.ok(n("New", (r) => date(r) > A) >= 3, "upcoming");
  assert.ok(n("New", (r) => date(r) === A) >= 1, "today");
  assert.ok(n("New", (r) => !date(r)) >= 1, "undated");
  assert.ok(n("Ready", () => true) >= 3 && n("Skipped", () => true) >= 2);
  for (const r of m.filter((r) => r.properties["Brain Status"].value === "Done")) assert.ok(r.brain_id && r.properties["Ingested At"], `${r.key}: Done without its id or Ingested At`);
  assert.ok(m.some((r) => !r.properties.Attendees) && m.some((r) => !r.properties.Project && !r.properties.Area));
});

test("reference brain: a row the brain holds has its id, and one it has not taken in has none", () => {
  // A task created by a meeting's ingest carries that meeting's id (cli.md §5.14.5); every other id is its row's alone.
  const meetingTask = (r) => r.database === "Tasks" && r.brain_id?.startsWith("mtg-");
  const ids = records.rows.filter((r) => !meetingTask(r)).map((r) => r.brain_id).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length);
  for (const r of records.rows.filter(meetingTask)) assert.ok(rows("Meetings").some((m) => m.brain_id === r.brain_id), r.key);
  // The prefixes of spec/schema.md §1, and a workflow item's wi- (connected-workflows.md §8.4).
  for (const id of records.rows.map((r) => r.brain_id).filter(Boolean)) assert.match(id, /^(org|dom|area|gol|per|prj|fac|mtg|src|vw|que|ref|wi)-[0-9a-hjkmnp-tv-z]{8}$/);
  assert.ok(rows("Documents").filter((r) => r.properties.Origin?.value === "Report").every((r) => r.brain_id.startsWith("vw-")));
  assert.ok(rows("Inbox").filter((r) => ["Ask", "Catch-up"].includes(r.properties.Kind?.value)).every((r) => r.brain_id === null));
  for (const r of rows("Inbox").filter((r) => r.properties["Brain Status"].value === "New" && !["Weekly", "Catch-up", "Changed"].includes(r.properties.Kind?.value))) assert.equal(r.brain_id, null, r.key);
  assert.ok(rows("Key Results").every((r) => r.brain_id === null));
});

test("reference brain: each kind of planted fault has at least three, and names rows that exist", () => {
  const kinds = {};
  for (const f of expected.faults) kinds[f.kind] = (kinds[f.kind] || 0) + 1;
  // Decision 0118 §3 names eight things to plant; the README says which kind holds each.
  assert.deepEqual(Object.keys(kinds).sort(), ["contradiction", "duplicate", "incomplete", "neglect", "restricted", "stale", "superseded"]);
  for (const [k, n] of Object.entries(kinds)) assert.ok(n >= 3, `${k}: ${n}`);
  assert.equal(new Set(expected.faults.map((f) => f.id)).size, expected.faults.length);
  const keys = new Set(records.rows.map((r) => r.key));
  for (const f of expected.faults) for (const k of f.rows) assert.ok(keys.has(k), `${f.id}: ${k}`);
});

test("reference brain: the input packs hold rows not taken in yet, and say what each must cause", () => {
  const row = (key) => records.rows.find((r) => r.key === key);
  assert.deepEqual(expected.packs.map((p) => p.id), ["pack-meetings", "pack-documents", "pack-captures", "pack-changed", "pack-clean"]);
  const seen = new Set();
  for (const p of expected.packs) {
    assert.ok(p.title && p.what_it_holds && p.rows.length && p.must_cause.length, p.id);
    for (const { key, database } of p.rows) {
      const r = row(key);
      assert.ok(r, `${p.id}: ${key}`);
      assert.equal(r.database, database);
      assert.ok(["Meetings", "Inbox"].includes(database));
      assert.equal(r.brain_id, null, key);
      // An ingest takes only Ready rows (brain-ingest references/sources.md, "capture"; CC-447).
      assert.equal(r.properties["Brain Status"].value, "Ready", key);
      assert.doesNotMatch(r.body, /A made-up|kept to show this state/, `${key} holds text an agent would take in`);
      assert.ok(!seen.has(key), `${key} is in two packs`);
      seen.add(key);
    }
    for (const c of p.must_cause) {
      // The closed vocabulary, and every reference it makes.
      assert.deepEqual(Object.keys(c).filter((k) => k !== "kind" && k !== "fault").sort(), [...MUST_CAUSE[c.kind]].sort(), `${p.id}: ${c.kind}`);
      if (c.fault) assert.equal(expected.faults.find((f) => f.id === c.fault).pack, p.id, c.fault);
      if (c.key) assert.ok(p.rows.some((r) => r.key === c.key), c.key);
      for (const ref of [...(c.about ?? []), ...(c.except ?? []), ...(c.of ? [c.of] : [])]) assert.match(ref.brain_id, /^[a-z]+-[0-9a-z]{8}$/, `${p.id}: ${ref.key}`);
      if (c.kind === "notes_created") assert.ok(c.min <= c.max && c.types.length);
    }
  }
  // Every fault planted in a pack is one that pack must cause something for, and carries one of its rows.
  const inPacks = expected.faults.filter((f) => f.pack);
  assert.deepEqual(inPacks.map((f) => f.id).sort(), ["contradiction-02", "contradiction-04", "contradiction-05", "contradiction-06", "duplicate-04", "duplicate-05", "restricted-03", "superseded-04"]);
  for (const f of inPacks) {
    const p = expected.packs.find((p) => p.id === f.pack);
    assert.ok(f.rows.some((k) => p.rows.some((r) => r.key === k)), f.id);
    assert.ok(p.must_cause.some((c) => c.fault === f.id), f.id);
  }
  // 0118 §5's example: five meetings, two against a decision, one person spelt twice, one restricted subject.
  const meetings = expected.packs[0];
  assert.equal(meetings.rows.length, 5);
  assert.ok(meetings.rows.every((r) => r.database === "Meetings" && /## In one line/.test(row(r.key).body)));
  assert.equal(meetings.must_cause.filter((c) => c.kind === "question_asked").length, 2);
  // Helena is named once, as the brain holds her: no second spelling, which would block the unattended ingest (CC-447).
  assert.match(row("mtg:orbit-clinic-walk-through").body, /Attendees: Helena Voss \(/);
  assert.doesNotMatch(row("mtg:orbit-clinic-walk-through").body, /Helena Vos\b/);
  assert.match(row("mtg:kessel-rate-call").body, /\[s2\] Selection: Meeting only/);
  for (const r of records.rows) if (r.key !== "mtg:kessel-rate-call") assert.doesNotMatch(JSON.stringify(r), /870 EUR/, r.key);
  // The control asks nothing, and no fault is planted in it.
  const clean = expected.packs.at(-1);
  assert.ok(clean.must_cause.some((c) => c.kind === "nothing_asked") && !clean.must_cause.some((c) => c.fault));
  assert.ok(!expected.faults.some((f) => f.rows.some((k) => clean.rows.some((r) => r.key === k))));
  // The duplicate email has the text of the one the brain took in.
  assert.equal(row("inb:lena-start-february-again").body, "\"My notice period ends in January, so I could start on 1 February.\"\n");
});

test("reference brain: the restricted subject is marked Meeting only and its figure is in no other row", () => {
  const call = records.rows.find((r) => r.key === "mtg:harbor-pricing-call");
  assert.match(call.body, /\[s2\] Selection: Meeting only/);
  for (const r of records.rows) if (r !== call) assert.doesNotMatch(JSON.stringify(r), /18 percent/, r.key);
});

test("reference brain: each pack meeting's minutes map onto its transcript with no problem (CC-447)", () => {
  // The product's own extract-plan, on the transcript above the minutes and the minutes, as the ingest splits a Ready
  // meeting's page. The first full run found [s1.i4] with no quote (NO_QUOTE_ENTRY) and a transcript in one paragraph,
  // shared with a Meeting only subject (SELECTION_UNMAPPABLE).
  const dir = mkdtempSync(join(tmpdir(), "ub-refbrain-xp-"));
  // extract-plan reads no note, but runs on a brain: a fresh one, from the template.
  const fresh = join(dir, "brain");
  cpSync(join(import.meta.dirname, "..", "templates", "brain"), fresh, { recursive: true });
  try {
    const meetings = expected.packs.flatMap((p) => p.rows).filter((r) => r.database === "Meetings");
    assert.ok(meetings.length >= 6);
    for (const { key } of meetings) {
      const body = records.rows.find((r) => r.key === key).body;
      const at = body.indexOf("## In one line");
      writeFileSync(join(dir, "transcript.md"), body.slice(0, at));
      writeFileSync(join(dir, "summary.md"), body.slice(at));
      const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "..", "src", "cli.ts"), "source", "extract-plan", "--page", "12345678123412341234123456789012", "--summary", join(dir, "summary.md"), "--transcript", join(dir, "transcript.md"), "--brain", fresh, "--json"], { encoding: "utf8" });
      const reply = JSON.parse(run.stdout);
      assert.ok(reply.ok, `${key}: ${JSON.stringify(reply.error)}`);
      assert.deepEqual(reply.data.problems, [], key);
    }
    // A Waiting On capture's transcript is its Transcript toggle (brain-ingest references/selection.md §2 step 1); the
    // first full run found the spoken lines above the minutes with no toggle, which the ingest reads as no transcript.
    assert.equal(expected.waiting_on.keys.length, 3);
    for (const key of expected.waiting_on.keys) {
      const body = records.rows.find((r) => r.key === key).body;
      const toggle = /^<details>\n<summary>Transcript<\/summary>\n([\s\S]*?)<\/details>\n/.exec(body);
      assert.ok(toggle, `${key}: the body opens with a Transcript toggle`);
      writeFileSync(join(dir, "transcript.md"), toggle[1]);
      writeFileSync(join(dir, "summary.md"), body.slice(toggle[0].length).trimStart());
      const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "..", "src", "cli.ts"), "source", "extract-plan", "--page", "12345678123412341234123456789012", "--summary", join(dir, "summary.md"), "--transcript", join(dir, "transcript.md"), "--brain", fresh, "--json"], { encoding: "utf8" });
      const reply = JSON.parse(run.stdout);
      assert.ok(reply.ok, `${key}: ${JSON.stringify(reply.error)}`);
      assert.deepEqual(reply.data.problems, [], key);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
