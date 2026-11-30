// The reference brain's Git side (CC-424 part 2, decision 0118 §3 and §5): generated from the seed, it holds every row
// that carries a Brain ID under that same id, contains eval/memory-0.12's world unchanged, lints with no error, and
// carries each planted fault. Everything in it is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "../eval/reference-brain/build.mjs";
import { idFor, placeholderPage, SHARED_KEYS } from "../eval/reference-brain/ids.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";
import { generate, memoryId } from "../eval/memory-0.12/make-brain.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const A = "2026-12-01";
const run = makeBrain({ anchor: A });
const { records } = build(A);
const text = (path) => run.files.get(join("brain", path));
const idOfFile = (t) => /^---\nid: (\S+)\n/.exec(t)?.[1];

const out = mkdtempSync(join(tmpdir(), "reference-brain-"));
process.on("exit", () => rmSync(out, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
const write = spawnSync(process.execPath, [join(ROOT, "eval/reference-brain/make-brain.mjs"), out, "--anchor", A], { encoding: "utf8" });

test("reference brain (Git): the command writes the brain, the repos, the cases and expected-brain.json", () => {
  assert.equal(write.status, 0, write.stderr);
  for (const path of ["brain/brain.json", "repos/harbor-api/.brain", "cases.json", "expected-brain.json"]) assert.ok(existsSync(join(out, path)), path);
});

test("reference brain (Git): two runs on one anchor give the same bytes", () => {
  const again = makeBrain({ anchor: A });
  assert.deepEqual([...again.files].sort(), [...run.files].sort());
  assert.equal(JSON.stringify(again.expected), JSON.stringify(run.expected));
});

test("reference brain (Git): every row with a Brain ID has its note or brain.json entry under that id", () => {
  const brainJson = JSON.parse(text("brain.json"));
  const held = records.rows.filter((r) => r.brain_id);
  assert.equal(run.expected.rows.length, held.length);
  for (const r of held) {
    const row = run.expected.rows.find((x) => x.key === r.key);
    assert.equal(row.brain_id, r.brain_id, r.key);
    if (r.brain_id.startsWith("wi-")) { assert.ok(run.expected.left_out.some((x) => x.key === r.key), r.key); continue; }
    if (r.brain_id.startsWith("fac-")) { assert.ok(brainJson.factories.some((f) => f.id === r.brain_id), r.key); continue; }
    assert.equal(idOfFile(text(row.path)), r.brain_id, `${r.key} → ${row.path}`);
  }
  // A meeting's action item carries its meeting's id, and the meeting note lists the task's page.
  const task = records.rows.find((r) => r.key === "tsk:from-quill-planning");
  const meeting = run.expected.rows.find((x) => x.brain_id === task.brain_id && x.database === "Meetings");
  assert.match(text(meeting.path), new RegExp(`tasks: \\[[^\\]]*${placeholderPage(task.key)}`));
});

test("reference brain (Git): one id function names both sides, and a key memory-0.12 shares keeps its id", () => {
  for (const key of SHARED_KEYS) {
    assert.equal(idFor(key.split(":")[0], key), memoryId(key), key);
    assert.equal(records.rows.find((r) => r.key === key).brain_id, memoryId(key), key);
  }
  assert.equal(records.rows.find((r) => r.key === "goal:kitchen").brain_id, idFor("gol", "goal:kitchen"));
  assert.match(records.rows.find((r) => r.key === "doc:report-orbit-budget").brain_id, /^vw-/);
  assert.match(records.rows.find((r) => r.key === "tsk:question-done").brain_id, /^que-/);
});

test("reference brain (Git): memory-0.12's world is inside it, its ids, paths and cases unchanged", () => {
  const world = generate();
  for (const [path, t] of world.files) {
    const id = idOfFile(t);
    if (id) assert.equal(idOfFile(run.files.get(path) ?? ""), id, path);
    // The suppression record is named by the excluded meeting's page, which here is the seed meeting's page.
    else if (!path.endsWith("brain.json") && !path.includes("_suppressions")) assert.equal(run.files.get(path), t, path);
  }
  const pricing = run.expected.rows.find((x) => x.key === "mtg:harbor-pricing-call");
  assert.ok(run.files.has(join("brain", "_suppressions", `${placeholderPage(pricing.key)}.json`)));
  assert.equal(readFileSync(join(out, "cases.json"), "utf8"), readFileSync(join(ROOT, "eval/memory-0.12/cases.json"), "utf8"));
  const score = spawnSync(process.execPath, [join(ROOT, "eval/memory-0.12/score.mjs"), out, "--adapter", "reference-answers", "--json"], { encoding: "utf8" });
  assert.equal(score.status, 0, score.stderr);
  const { gates, unknown } = JSON.parse(score.stdout);
  assert.deepEqual([gates.trust.pass, gates.trust.total, gates.answerable.pass, gates.answerable.total, unknown.pass, unknown.total], [45, 45, 52, 52, 11, 11]);
});

test("reference brain (Git): brain lint finds no error", () => {
  const lint = spawnSync(process.execPath, ["--experimental-strip-types", join(ROOT, "src/cli.ts"), "lint", "--brain", join(out, "brain"), "--json"], { encoding: "utf8" });
  const issues = JSON.parse(lint.stdout).data.issues;
  assert.deepEqual(issues.filter((i) => i.severity === "error"), []);
  assert.equal(lint.status, 0);
});

test("reference brain (Git): each planted fault is carried by notes that exist", () => {
  assert.equal(run.expected.faults.length, build(A).expected.faults.length);
  for (const f of run.expected.faults) {
    // A fault whose rows the brain does not hold yet (a meeting with no date, a task) has no note to name.
    const heldRows = new Set(run.expected.rows.map((r) => r.key));
    assert.ok(f.notes.length > 0 || !f.rows.some((k) => heldRows.has(k)), f.id);
    for (const n of f.notes) assert.equal(idOfFile(text(n.path) ?? ""), n.id, `${f.id}: ${n.id}`);
  }
  const note = (id) => text(run.expected.faults.flatMap((f) => f.notes).find((n) => n.id === id).path);
  const fault = (id) => run.expected.faults.find((f) => f.id === id);
  // contradiction-01: Harbor's go-live stays contested, with the go-live check's March beside the review's April.
  assert.equal((note(fault("contradiction-01").notes[0].id).match(/assessment: contested/g) ?? []).length, 3);
  // contradiction-02 and -03: two values, both contested.
  assert.match(note(fault("contradiction-02").notes[1].id), /value: 12800 EUR[\s\S]*value: 13900 EUR/);
  assert.match(note(fault("contradiction-03").notes[2].id), /field: start_date[\s\S]*field: start_date/);
  // duplicate: both spellings are notes; stale: the report still says 40000 EUR, the project 45000 EUR.
  for (const id of ["duplicate-01", "duplicate-02", "duplicate-03"]) assert.equal(new Set(fault(id).notes.map((n) => n.path)).size, 2, id);
  assert.match(note(fault("stale-01").notes[0].id), /40000 EUR/);
  assert.match(note(fault("stale-01").notes[1].id), /budget: 45000 EUR/);
  // restricted: the 18 percent discount is only where memory-0.12 put it, never in the meeting's note.
  const only = new Set(run.expected.restricted_text.only_in);
  for (const [path, t] of run.files) if (/18 percent/.test(t)) assert.ok(only.has(path.split(/[\\/]/).slice(1).join("/")), path);
  assert.doesNotMatch(note(fault("restricted-01").notes[0].id), /18 percent|discount/);
});

test("reference brain (Git): what a pack's outcome names is a note the brain holds, and a pack's rows have none", () => {
  const ids = new Set([...run.files].filter(([path]) => path.endsWith(".md")).map(([, t]) => idOfFile(t)).filter(Boolean));
  assert.equal(run.expected.packs.length, 5);
  for (const p of run.expected.packs) for (const c of p.must_cause)
    for (const ref of [...(c.about ?? []), ...(c.except ?? []), ...(c.of ? [c.of] : [])]) assert.ok(ids.has(ref.brain_id), `${p.id}: ${ref.key} ${ref.brain_id}`);
  const held = new Set(run.expected.rows.map((r) => r.key));
  for (const p of run.expected.packs) for (const r of p.rows) assert.ok(!held.has(r.key), r.key);
  // The restricted figure of the meetings pack is in no file of the brain; the decisions two of its meetings contradict are.
  for (const [path, t] of run.files) assert.doesNotMatch(t, /870 EUR/, path);
  const all = [...run.files.values()].join("\n");
  assert.match(all, /title: Prevent double bookings with Postgres row-level locks/);
  assert.match(all, /title: Build Orbit with Expo/);
  assert.match(all, /budget: 45000 EUR/);
});

test("reference brain (Git): with a map, notes carry the written space's page ids", () => {
  const page = (key) => placeholderPage(`written-space:${key}`);
  const map = Object.fromEntries(records.rows.map((r) => [r.key, { page: page(r.key), database: r.database, brain_id: r.brain_id }]));
  const mapped = makeBrain({ anchor: A, map });
  const at = (key) => mapped.files.get(join("brain", mapped.expected.rows.find((x) => x.key === key).path));
  assert.match(at("prj:kitchen"), new RegExp(`\nnotion: ${page("prj:kitchen")}\n`));
  assert.match(at("prj:harbor"), new RegExp(`\nnotion: ${page("prj:harbor")}\n`));
  // A row the user made is keyed by its own page; a row the brain made only links to it.
  assert.match(at("inb:capture-done"), new RegExp(`source_key: "notion:${page("inb:capture-done")}"`));
  assert.match(at("inb:lena-start-april"), new RegExp(`source_key: "agent:[^"]+"[\\s\\S]*\nnotion: ${page("inb:lena-start-april")}\n`));
  assert.match(at("src:harbor-kickoff"), new RegExp(`source_key: "notion:${page("src:harbor-kickoff")}"[\\s\\S]*\nnotion: ${page("src:harbor-kickoff")}\n`));
  const minutes = [...mapped.files].find(([p]) => p.endsWith("harbor-go-live-date-check-minutes.md"))[1];
  assert.match(minutes, new RegExp(`source_key: "notion:${page("mtg:harbor-go-live-date-check")}"`));
  // The pricing call's extracts (memory-0.12's) name the meeting's real page, and so does their suppression record.
  const extract = [...mapped.files].find(([p]) => p.endsWith("harbor-pricing-call-extract-v2.md"))[1];
  assert.match(extract, new RegExp(`extract_of: ${page("mtg:harbor-pricing-call")}`));
  assert.ok([...mapped.files.keys()].some((p) => p.endsWith(`${page("mtg:harbor-pricing-call")}.json`)));
  assert.equal(JSON.parse(mapped.files.get(join("brain", "brain.json"))).factories[0].notion, page("fac:harbor-api"));
  // Without a map, the same notes carry placeholders from the key.
  assert.match(text(run.expected.rows.find((x) => x.key === "prj:kitchen").path), new RegExp(`\nnotion: ${placeholderPage("prj:kitchen")}\n`));
});
