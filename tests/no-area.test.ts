import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import type { Note } from "../src/lib/notes.ts";
import { changeText } from "../src/lib/weekly-record.ts";
import {
  AS_OF, area, areaPage, areaRow, daysAgo, domain, findings, keys, meeting, note, page, project, projectPage, projectRow, snapshot, stampAgo, task, taskPage, world,
} from "./assistant-world.ts";
import { brain, withPassages } from "./helpers.ts";
import { readText, runWeek } from "./weekly-world.ts";

// Decision 0120 §4 (0.19.0, CC-437): the `no_area` signal (spec/assistant.md §3.2 to §3.5, §4.1, §6.1), `findings --signal`, `place_note` as a
// set_field on a meeting (cli.md §5.6, §5.31; schema §11), and the weekly row's Needs a place line and "Put … in …" items (weekly-review.md §3.3,
// §6.1). Synthetic brains only: every name is invented.

const WORK = domain("dom-aaaaaaa1", "Work");
const CLIENTS = "area-aaaaaaa1";
const FINANCE = "area-aaaaaaa2";
const OLD = "area-aaaaaaa3";
const LAB = "area-aaaaaaa4";
const AREAS = [
  area(CLIENTS, "Clients", { domain: "dom-aaaaaaa1", notion: areaPage(1) }),
  area(FINANCE, "Finance", { domain: "dom-aaaaaaa1", notion: areaPage(2) }),
  area(OLD, "Old shop", { domain: "dom-aaaaaaa1", notion: areaPage(3), lifecycle: "archived" }),
  // An Area whose page wasn't published yet: a task can't be put in it from here (§3.4).
  area(LAB, "Lab", { domain: "dom-aaaaaaa1" }),
];
const AREA_ROWS = [areaRow(1, CLIENTS, "Clients"), areaRow(2, FINANCE, "Finance"), areaRow(3, OLD, "Old shop", { archived: true })];
const recent = { updated: daysAgo(1) };
const PROJECTS = [
  project("prj-aaaaaaa1", "Acme website", CLIENTS, { notion: projectPage(1), ...recent }),
  project("prj-aaaaaaa2", "Budget", FINANCE, { notion: projectPage(2), ...recent }),
  project("prj-aaaaaaa3", "Closing sale", OLD, { notion: projectPage(3), ...recent }),
  project("prj-aaaaaaa4", "Prototype", LAB, { notion: projectPage(4), ...recent }),
];
const PROJECT_ROWS = [projectRow(1, "prj-aaaaaaa1", "Acme website"), projectRow(2, "prj-aaaaaaa2", "Budget"), projectRow(3, "prj-aaaaaaa3", "Closing sale"), projectRow(4, "prj-aaaaaaa4", "Prototype")];
const factoryPage = (n: number) => page("d0", n);
const FACTORIES = [
  { id: "fac-aaaaaaa1", name: "acme-api", path: "/work/acme-api", area: CLIENTS, notion: factoryPage(1) },
  // brain.json may keep a Factory's page undashed (schema §12).
  { id: "fac-aaaaaaa2", name: "ledger", path: "/work/ledger", area: FINANCE, notion: factoryPage(2).replaceAll("-", "") },
];
const decision = (id: string, title: string, fields: Record<string, unknown>) => note({ id, type: "decision", title, date: daysAgo(5), created: daysAgo(5), assessment: "accepted", ...fields });
const reference = (id: string, title: string, fields: Record<string, unknown> = {}) => note({ path: `knowledge/references/${id}.md`, id, type: "reference", title, origin: "part", ...fields });
const source = (id: string, title: string, fields: Record<string, unknown>) => note({ id, type: "source", title, ...fields });

type Finding = { key: string; signal: string; subject: any; project: string | null; area: string | null; evidence: any; recommendations: Array<{ letter: string; action: string; value: unknown; label: string }> };
const byKey = (run: { json: any }): Record<string, Finding> => Object.fromEntries(run.json.data.findings.map((finding: Finding) => [finding.key, finding]));
const recs = (finding: Finding) => finding.recommendations.map((r) => `${r.letter} ${r.action} ${String(r.value)} ${r.label}`);

test("no_area on a task: none when a catch-up fills it from its projects or Factories, or when it is closed or placed; otherwise proposed by its projects", async (context) => {
  const root = await world(context, [WORK, ...AREAS, ...PROJECTS], { modules: { factories: true }, factories: FACTORIES });
  const run = await findings(root, snapshot({
    tasks: [
      task(1, "Fix the header", { projects: [projectPage(1)] }), // certain: its one project's Area
      task(2, "Ship the API", { factories: [factoryPage(1)] }), // certain: its one Factory's Area
      task(3, "Align the two", { projects: [projectPage(1), projectPage(2)] }), // projects in two Areas
      task(4, "Call someone"), // neither a project nor a Factory
      task(5, "Done thing", { status: "Done" }), // closed
      task(6, "Old idea", { status: "Won't Do" }), // closed
      task(7, "Placed already", { areas: [areaPage(2)] }), // has an Area
      task(8, "Two factories", { factories: [factoryPage(1), factoryPage(2)] }), // Factories in two Areas
      task(9, "Outside project", { projects: [projectPage(9)] }), // a project outside the brain: nothing certain
      task(10, "Archived and lab", { projects: [projectPage(3), projectPage(4)] }), // an archived Area doesn't count; Lab has no page
      task(11, "Factory over project", { projects: [projectPage(1)], factories: [factoryPage(2)] }), // the project decides: certain
    ],
    projects: PROJECT_ROWS, areas: AREA_ROWS,
  }), ["--signal", "no_area", "--limit", "20"]);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(keys(run), [3, 10, 4, 9, 8].map((n) => `no_area:notion:${taskPage(n)}`), "by title; certain, closed and placed tasks have none");
  const found = byKey(run);
  const align = found[`no_area:notion:${taskPage(3)}`]!;
  assert.equal(align.subject.kind, "task");
  assert.deepEqual(align.evidence, { basis: "projects", candidates: [{ area: CLIENTS, count: 1 }, { area: FINANCE, count: 1 }], of: 2 });
  assert.deepEqual(recs(align), [`a set_task_area ${CLIENTS} put it in Clients`, `b set_task_area ${FINANCE} put it in Finance`]);
  assert.deepEqual([align.project, align.area], ["prj-aaaaaaa1", CLIENTS]);
  const two = found[`no_area:notion:${taskPage(8)}`]!;
  assert.deepEqual(two.evidence, { basis: "projects", candidates: [{ area: CLIENTS, count: 1 }, { area: FINANCE, count: 1 }], of: 2 }, "Factories count when it has no project");
  for (const n of [4, 9]) {
    const none = found[`no_area:notion:${taskPage(n)}`]!;
    assert.deepEqual(none.evidence, { basis: "none", candidates: [], of: 0 }, "a task has no related notes: step 2 isn't taken");
    assert.deepEqual(recs(none), ["a set_task_area null put it in an Area (say which)"]);
  }
  const lab = found[`no_area:notion:${taskPage(10)}`]!;
  assert.deepEqual(lab.evidence, { basis: "projects", candidates: [{ area: LAB, count: 1 }], of: 1 });
  assert.deepEqual(lab.recommendations, [], "set_task_area to an Area with no page is left out");
  const report = run.json.data.report;
  assert.match(report, /1\. Structure · "Align the two" \(task in Acme website\) · no Area, its projects are in Clients and Finance\n {3}a\) put it in Clients {2}b\) put it in Finance\n/);
  assert.match(report, /2\. Structure · "Archived and lab" \(task in Closing sale\) · no Area, its projects are in Lab\n {3}no change I can make here: skip it, or say what to do\n/);
  assert.match(report, /3\. Structure · "Call someone" \(task\) · no Area, nothing to go by\n {3}a\) put it in an Area \(say which\)\n/);
});

test("no_area's task part needs Tasks on and status and area mapped, and is left out silently; the meeting part runs brain only", async (context) => {
  const notes = [WORK, ...AREAS, ...PROJECTS, meeting("mtg-aaaaaaa1", "Kickoff call", daysAgo(10), { projects: ["prj-aaaaaaa1"] })];
  const tasks = [task(1, "Call someone")];
  const live = await findings(await world(context, notes), snapshot({ tasks, projects: PROJECT_ROWS, areas: AREA_ROWS }), ["--signal", "no_area"]);
  assert.deepEqual(keys(live), [`no_area:notion:${taskPage(1)}`, "no_area:mtg-aaaaaaa1"]);

  const unmapped = await findings(await world(context, notes, { properties: { area: "" } }), snapshot({ tasks, projects: PROJECT_ROWS, areas: AREA_ROWS }), ["--signal", "no_area"]);
  assert.equal(unmapped.code, 0, unmapped.stdout);
  assert.deepEqual(keys(unmapped), ["no_area:mtg-aaaaaaa1"]);
  assert.equal(unmapped.json.data.skipped_signals.some((entry: { signal: string }) => entry.signal === "no_area"), false, "never skipped");

  const off = await findings(await world(context, notes, { modules: { tasks: false } }), { as_of: AS_OF, notion: "live", projects: PROJECT_ROWS, areas: AREA_ROWS, repos: [] }, ["--signal", "no_area"]);
  assert.equal(off.code, 0, off.stdout);
  assert.deepEqual(keys(off), ["no_area:mtg-aaaaaaa1"]);
  assert.equal(off.json.data.skipped_signals.some((entry: { signal: string }) => entry.signal === "no_area"), false);

  const blind = await findings(await world(context, notes), { as_of: AS_OF, notion: "unreachable", repos: [] }, ["--signal", "no_area"]);
  assert.equal(blind.code, 0, blind.stdout);
  assert.deepEqual(keys(blind), ["no_area:mtg-aaaaaaa1"], "brain only: the brain's part, never the task part");
  assert.deepEqual(recs(blind.json.data.findings[0]), [`a place_note ${CLIENTS} put it in Clients`], "a brain-owned change is offered brain only");
});

test("no_area on a meeting: within 90 days; suggested by its projects, else by related notes with a clear lead, two tied, or none", async (context) => {
  const names = (id: string) => ({ decided_in: id });
  const root = await world(context, [
    WORK, ...AREAS, ...PROJECTS,
    meeting("mtg-aaaaaaa1", "Kickoff call", daysAgo(10), { projects: ["prj-aaaaaaa1"] }),
    meeting("mtg-aaaaaaa2", "Edge sync", daysAgo(90)),
    meeting("mtg-aaaaaaa3", "Old sync", daysAgo(91)),
    meeting("mtg-aaaaaaa4", "Next week", "2026-11-12"), // a later date counts too
    meeting("mtg-aaaaaaa5", "Placed meeting", daysAgo(3), { area: FINANCE }),
    meeting("mtg-bbbbbbb1", "Planning chat", daysAgo(4)),
    decision("dec-bbbbbbb1", "Use the blue theme", { area: CLIENTS, ...names("mtg-bbbbbbb1") }),
    decision("dec-bbbbbbb2", "Ship in March", { area: CLIENTS, ...names("mtg-bbbbbbb1") }),
    meeting("mtg-ccccccc1", "Split chat", daysAgo(4)),
    decision("dec-ccccccc1", "Hire a designer", { area: CLIENTS, ...names("mtg-ccccccc1") }),
    decision("dec-ccccccc2", "Cut the travel budget", { area: FINANCE, ...names("mtg-ccccccc1") }),
    meeting("mtg-ddddddd1", "Clear lead chat", daysAgo(4)),
    decision("dec-ddddddd1", "Renew the hosting", { area: CLIENTS, ...names("mtg-ddddddd1") }),
    decision("dec-ddddddd2", "Move the launch", { area: CLIENTS, ...names("mtg-ddddddd1") }),
    // Named in a list, not a scalar: any frontmatter field counts.
    note({ path: "knowledge/questions/que-ddddddd3.md", id: "que-ddddddd3", type: "question", title: "Who pays?", status: "open", area: FINANCE, relations: [{ type: "about", target: "mtg-ddddddd1" }] }),
    meeting("mtg-eeeeeee1", "Muddled chat", daysAgo(4)),
    decision("dec-eeeeeee1", "Pick a printer", { area: CLIENTS, ...names("mtg-eeeeeee1") }),
    decision("dec-eeeeeee2", "Pick a font", { area: CLIENTS, ...names("mtg-eeeeeee1") }),
    decision("dec-eeeeeee3", "Pay the deposit", { area: FINANCE, ...names("mtg-eeeeeee1") }),
    decision("dec-eeeeeee4", "Try the sensor", { area: LAB, ...names("mtg-eeeeeee1") }),
    meeting("mtg-fffffff1", "Lone chat", daysAgo(4)),
    decision("dec-fffffff1", "Keep the logo", { area: CLIENTS, ...names("mtg-fffffff1") }),
    decision("dec-fffffff2", "Close the shop", { area: OLD, ...names("mtg-fffffff1") }), // an archived Area doesn't count
    // A proposal naming it isn't a related note.
    note({ path: "_proposals/prp-fffffff3.md", id: "prp-fffffff3", type: "proposal", title: "x", area: CLIENTS, target: "mtg-fffffff1" }),
    // Three Areas tied at the top: no clear lead and no two-way tie, so none (0120 §7).
    meeting("mtg-hhhhhhh1", "Three-way chat", daysAgo(4)),
    decision("dec-hhhhhhh1", "Book the venue", { area: CLIENTS, ...names("mtg-hhhhhhh1") }),
    decision("dec-hhhhhhh2", "Pay the venue", { area: FINANCE, ...names("mtg-hhhhhhh1") }),
    decision("dec-hhhhhhh3", "Test the venue", { area: LAB, ...names("mtg-hhhhhhh1") }),
    // A meeting's people are its attendees; another note's its people (§3.3 step 2).
    meeting("mtg-ggggggg1", "Studio visit", daysAgo(4), { attendees: ["per-ggggggg1"] }),
    project("prj-ggggggg1", "Studio fit-out", CLIENTS, { notion: projectPage(7), people: ["per-ggggggg1"], ...recent }),
    meeting("mtg-ggggggg2", "Studio walk", daysAgo(20), { area: CLIENTS, attendees: ["per-ggggggg1"] }),
    meeting("mtg-ggggggg3", "Other walk", daysAgo(20), { area: FINANCE, attendees: ["per-ggggggg9"] }),
  ]);
  const run = await findings(root, snapshot({ projects: PROJECT_ROWS, areas: AREA_ROWS }), ["--signal", "no_area", "--limit", "20"]);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(keys(run), ["mtg-ddddddd1", "mtg-aaaaaaa2", "mtg-aaaaaaa1", "mtg-fffffff1", "mtg-eeeeeee1", "mtg-aaaaaaa4", "mtg-bbbbbbb1", "mtg-ccccccc1", "mtg-ggggggg1", "mtg-hhhhhhh1"].map((id) => `no_area:${id}`));
  assert.deepEqual(byKey(run)["no_area:mtg-hhhhhhh1"]!.evidence, { basis: "related", candidates: [{ area: CLIENTS, count: 1 }, { area: FINANCE, count: 1 }, { area: LAB, count: 1 }], of: 3 });
  assert.deepEqual(recs(byKey(run)["no_area:mtg-hhhhhhh1"]!), ["a place_note null put it in an Area (say which)"], "1, 1 and 1 of 3: a three-way tie suggests none");
  assert.deepEqual(byKey(run)["no_area:mtg-ggggggg1"]!.evidence, { basis: "related", candidates: [{ area: CLIENTS, count: 2 }], of: 2 }, "a project's people and a meeting's attendees");
  assert.deepEqual(recs(byKey(run)["no_area:mtg-ggggggg1"]!), [`a place_note ${CLIENTS} put it in Clients`]);
  const found = byKey(run);
  const kickoff = found["no_area:mtg-aaaaaaa1"]!;
  assert.deepEqual(kickoff.subject, { kind: "meeting", id: "mtg-aaaaaaa1", page_id: null, title: "Kickoff call", current: { area: null, projects: ["prj-aaaaaaa1"] } });
  assert.deepEqual([kickoff.project, kickoff.area], ["prj-aaaaaaa1", null]);
  assert.deepEqual(kickoff.evidence, { basis: "projects", candidates: [{ area: CLIENTS, count: 1 }], of: 1 });
  assert.deepEqual(recs(kickoff), [`a place_note ${CLIENTS} put it in Clients`], "offered, never given alone");
  assert.deepEqual(found["no_area:mtg-bbbbbbb1"]!.evidence, { basis: "related", candidates: [{ area: CLIENTS, count: 2 }], of: 2 });
  assert.deepEqual(recs(found["no_area:mtg-bbbbbbb1"]!), [`a place_note ${CLIENTS} put it in Clients`]);
  assert.deepEqual(recs(found["no_area:mtg-ccccccc1"]!), [`a place_note ${CLIENTS} put it in Clients`, `b place_note ${FINANCE} put it in Finance`], "two tied: both, the first by title");
  assert.deepEqual(found["no_area:mtg-ddddddd1"]!.evidence, { basis: "related", candidates: [{ area: CLIENTS, count: 2 }, { area: FINANCE, count: 1 }], of: 3 });
  assert.deepEqual(recs(found["no_area:mtg-ddddddd1"]!), [`a place_note ${CLIENTS} put it in Clients`], "2 of 3 is a clear lead");
  assert.deepEqual(found["no_area:mtg-eeeeeee1"]!.evidence, { basis: "related", candidates: [{ area: CLIENTS, count: 2 }, { area: FINANCE, count: 1 }, { area: LAB, count: 1 }], of: 4 });
  assert.deepEqual(recs(found["no_area:mtg-eeeeeee1"]!), ["a place_note null put it in an Area (say which)"], "2 of 4: no lead and no tie");
  assert.deepEqual(found["no_area:mtg-fffffff1"]!.evidence, { basis: "related", candidates: [{ area: CLIENTS, count: 1 }], of: 1 }, "one note is too few");
  assert.deepEqual(recs(found["no_area:mtg-fffffff1"]!), ["a place_note null put it in an Area (say which)"]);
  assert.deepEqual(found["no_area:mtg-aaaaaaa2"]!.evidence, { basis: "none", candidates: [], of: 0 });
  const report = run.json.data.report;
  for (const line of [
    "Kickoff call (meeting) · no Area, its projects are in Clients\n   a) put it in Clients\n",
    "Planning chat (meeting) · no Area, 2 of its 2 related notes are in Clients\n",
    "Split chat (meeting) · no Area, its related notes are split between Clients and Finance\n   a) put it in Clients  b) put it in Finance\n",
    "Clear lead chat (meeting) · no Area, 2 of its 3 related notes are in Clients\n",
    "Muddled chat (meeting) · no Area, its related notes point nowhere clearly\n   a) put it in an Area (say which)\n",
    "Edge sync (meeting) · no Area, nothing to go by\n",
    "Three-way chat (meeting) · no Area, its related notes point nowhere clearly\n",
    "Studio visit (meeting) · no Area, 2 of its 2 related notes are in Clients\n",
  ]) assert.ok(report.includes(line), `${line}\n${report}`);
});

test("no_area on Documents and sources: archived Documents, minutes, attachments and older sources never; projects and goals are never subjects", async (context) => {
  const root = await world(context, [
    WORK, ...AREAS, ...PROJECTS,
    reference("ref-aaaaaaa1", "Pricing notes", { projects: ["prj-aaaaaaa2"] }),
    reference("ref-aaaaaaa2", "Old guide", { lifecycle: "archived" }),
    reference("ref-aaaaaaa3", "Shelved guide", { path: "archive/knowledge/references/ref-aaaaaaa3.md" }),
    reference("con-aaaaaaa4", "Learned pattern", { origin: "learned" }),
    reference("ref-aaaaaaa5", "Placed guide", { area: CLIENTS }),
    source("src-aaaaaaa1", "Idea capture", { kind: "capture", captured: stampAgo(5) }),
    source("src-aaaaaaa2", "Weekly minutes", { captured: stampAgo(5) }),
    source("src-aaaaaaa3", "Attached scan", { kind: "document", captured: stampAgo(5), attached_to: "src-aaaaaaa1" }),
    source("src-aaaaaaa4", "Old note", { kind: "note", captured: stampAgo(91) }),
    source("src-aaaaaaa5", "Minutes by kind", { kind: "minutes", captured: stampAgo(5) }),
    note({ path: "goals/gol-aaaaaaa1.md", id: "gol-aaaaaaa1", type: "goal", title: "Grow revenue" }),
  ]);
  const run = await findings(root, snapshot({ projects: PROJECT_ROWS, areas: AREA_ROWS }), ["--signal", "no_area"]);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(keys(run), ["no_area:src-aaaaaaa1", "no_area:con-aaaaaaa4", "no_area:ref-aaaaaaa1"]);
  const found = byKey(run);
  assert.deepEqual(found["no_area:ref-aaaaaaa1"]!.subject, { kind: "document", id: "ref-aaaaaaa1", page_id: null, title: "Pricing notes", current: { area: null, projects: ["prj-aaaaaaa2"] } });
  assert.deepEqual(recs(found["no_area:ref-aaaaaaa1"]!), [`a place_note ${FINANCE} put it in Finance`]);
  assert.equal(found["no_area:src-aaaaaaa1"]!.subject.kind, "source");
  assert.match(run.json.data.report, /1\. Structure · Idea capture \(inbox\) · no Area, nothing to go by\n/);
  assert.match(run.json.data.report, /3\. Structure · Pricing notes \(Document\) · no Area, its projects are in Finance\n/);
});

test("no_area ranks last among structure findings; --signal, --scope, --exclude and assistant dismiss take its keys", async (context) => {
  const root = await world(context, [
    WORK, ...AREAS, ...PROJECTS,
    area("area-aaaaaaa5", "Spare", { notion: areaPage(5) }), // no Domain, nothing active
    meeting("mtg-aaaaaaa1", "Kickoff call", daysAgo(10), { projects: ["prj-aaaaaaa1"] }),
    meeting("mtg-aaaaaaa2", "Edge sync", daysAgo(20)),
  ]);
  const snap = snapshot({ projects: PROJECT_ROWS, areas: [...AREA_ROWS, areaRow(5, "area-aaaaaaa5", "Spare")] });
  const all = await findings(root, snap, ["--limit", "30"]);
  assert.equal(all.code, 0, all.stdout);
  assert.deepEqual(keys(all).slice(-4), ["area_no_domain:area-aaaaaaa5", "area_empty:area-aaaaaaa5", "no_area:mtg-aaaaaaa2", "no_area:mtg-aaaaaaa1"]);

  const only = await findings(root, snap, ["--signal", "no_area"]);
  assert.deepEqual(keys(only), ["no_area:mtg-aaaaaaa2", "no_area:mtg-aaaaaaa1"]);
  assert.equal(only.json.data.total, 2);
  assert.equal((await findings(root, snap, ["--signal", "no_such_signal"])).json.error.code, "USAGE");

  // Scope: its projects, their Areas and Domains, and its suggested Areas.
  assert.deepEqual(keys(await findings(root, snap, ["--signal", "no_area", "--scope", CLIENTS])), ["no_area:mtg-aaaaaaa1"]);
  assert.deepEqual(keys(await findings(root, snap, ["--signal", "no_area", "--scope", "dom-aaaaaaa1"])), ["no_area:mtg-aaaaaaa1"]);
  assert.deepEqual(keys(await findings(root, snap, ["--signal", "no_area", "--scope", FINANCE])), []);

  const exclude = join(dirname(root), "exclude.json");
  await writeFile(exclude, JSON.stringify(["mtg-aaaaaaa1"]));
  const rest = await findings(root, snap, ["--signal", "no_area", "--exclude", exclude]);
  assert.deepEqual([keys(rest), rest.json.data.excluded], [["no_area:mtg-aaaaaaa2"], 1]);

  const input = join(dirname(root), "dismiss.json");
  await writeFile(input, JSON.stringify({ dismissals: [{ key: "no_area:mtg-aaaaaaa2", reason: "a personal call" }, { key: `no_area:notion:${taskPage(1)}`, reason: "" }] }));
  const dismissed = await brain(["assistant", "dismiss", "--brain", root, "--input", input, "--now", AS_OF, "--json"]);
  assert.equal(dismissed.code, 0, dismissed.stdout);
  const after = await findings(root, snap, ["--signal", "no_area"]);
  assert.deepEqual([keys(after), after.json.data.dismissed], [["no_area:mtg-aaaaaaa1"], 1]);
  await writeFile(input, JSON.stringify({ dismissals: [{ key: "no_area:mtg-zzzzzzz9", reason: "" }] }));
  assert.equal((await brain(["assistant", "dismiss", "--brain", root, "--input", input, "--now", AS_OF, "--json"])).json.error.code, "UNKNOWN_ID");
  await writeFile(input, JSON.stringify({ dismissals: [{ key: "no_area:prj-aaaaaaa1", reason: "" }] }));
  assert.equal((await brain(["assistant", "dismiss", "--brain", root, "--input", input, "--now", AS_OF, "--json"])).json.error.code, "INPUT_INVALID", "a project is never its subject");
});

test("the snapshot's task factories: optional, page ids only", async (context) => {
  const root = await world(context, [WORK, ...AREAS]);
  const bad = await findings(root, snapshot({ tasks: [task(1, "Ship the API", { factories: ["not-a-page"] })], areas: AREA_ROWS }));
  assert.equal(bad.json.error.code, "INPUT_INVALID");
  assert.equal((await findings(root, snapshot({ tasks: [task(1, "Ship the API", { factories: [factoryPage(1)] })], areas: AREA_ROWS }))).code, 0);
});

test("place_note: a meeting whose people point to one Area has it proposed, written only after a yes, and its finding is gone", async (context) => {
  const root = await world(context, [
    WORK, ...AREAS, ...PROJECTS,
    // Its attendees are the people of two notes in Clients (a project's people, another meeting's attendees).
    meeting("mtg-aaaaaaa1", "Kickoff call", daysAgo(10), { attendees: ["per-ggggggg1"], source: "src-aaaaaaa9" }),
    source("src-aaaaaaa9", "Kickoff call minutes", { captured: stampAgo(10) }),
    project("prj-ggggggg1", "Studio fit-out", CLIENTS, { notion: projectPage(7), people: ["per-ggggggg1"], ...recent }),
    meeting("mtg-ggggggg2", "Studio walk", daysAgo(20), { area: CLIENTS, attendees: ["per-ggggggg1"], source: "src-ggggggg9" }),
  ]);
  const snap = snapshot({ projects: PROJECT_ROWS, areas: AREA_ROWS });
  const path = "knowledge/meetings/mtg-aaaaaaa1.md";
  const area = async () => (parseFrontmatter(await readFile(join(root, path), "utf8")).attributes as Record<string, unknown>).area;
  const first = await findings(root, snap, ["--signal", "no_area"]);
  const [finding] = first.json.data.findings;
  assert.deepEqual([finding.key, finding.evidence.basis, finding.recommendations[0].action, finding.recommendations[0].value], ["no_area:mtg-aaaaaaa1", "related", "place_note", CLIENTS]);
  assert.equal(await area(), undefined, "findings writes nothing");

  // §6.1: place_note is a set_field on the meeting's area.
  const input = join(dirname(root), "proposal.json");
  await writeFile(input, JSON.stringify(withPassages({ proposals: [{ kind: "set_field", target: "mtg-aaaaaaa1", field: "area", after: finding.recommendations[0].value, why: "no Area, 2 of its 2 related notes are in Clients", source: "agent:ultimate-assistant/20261106T100000Z", finding: finding.key }] })));
  const created = await brain(["proposal", "new", "--brain", root, "--input", input, "--now", AS_OF, "--json"]);
  assert.equal(created.code, 0, created.stdout);
  const id = created.json.data.created[0].id;
  assert.equal(created.json.data.created[0].title, "Kickoff call: Area → Clients");
  assert.equal(await area(), undefined, "a proposal waits for the yes");

  const decide = join(dirname(root), "decide.json");
  await writeFile(decide, JSON.stringify({ decisions: [{ proposal: id, action: "approve", decided_at: "2026-11-06T10:05:00Z", decided_by: "chat" }] }));
  const applied = await brain(["apply", "--brain", root, "--input", decide, "--now", "2026-11-06T10:05:00Z", "--json"]);
  assert.equal(applied.code, 0, applied.stdout);
  assert.equal(await area(), CLIENTS);
  assert.deepEqual(keys(await findings(root, snap, ["--signal", "no_area"])), []);

  // A meeting is the only new target: a person still can't take an area.
  await writeFile(input, JSON.stringify(withPassages({ proposals: [{ kind: "set_field", target: "src-aaaaaaa9", field: "domain", after: CLIENTS, why: "x", source: "agent:ultimate-assistant/20261106T100000Z" }] })));
  assert.equal((await brain(["proposal", "new", "--brain", root, "--input", input, "--now", AS_OF, "--json"])).json.error.code, "INPUT_INVALID");
});

test("weekly: one suggested Area is a tickable Put … in … item; none or two are one counted Needs a place line", async (context) => {
  const NOW = "2026-11-09T08:00:00Z";
  const root = await world(context, [
    WORK, ...AREAS, ...PROJECTS,
    meeting("mtg-aaaaaaa1", "Kickoff call", "2026-11-02", { projects: ["prj-aaaaaaa1"], attendees: [], source: "src-aaaaaaa9" }),
    source("src-aaaaaaa9", "Kickoff call minutes", { captured: "2026-11-02T09:00:00Z" }),
    meeting("mtg-aaaaaaa2", "Edge sync", "2026-11-03"),
    meeting("mtg-aaaaaaa3", "Split sync", "2026-11-03", { projects: ["prj-aaaaaaa1", "prj-aaaaaaa2"] }),
  ]);
  const week = await runWeek(root, snapshot({ as_of: NOW, projects: PROJECT_ROWS, areas: AREA_ROWS }), NOW);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const items = week.select!.json.data.items.filter((item: any) => item.key.startsWith("no_area:"));
  assert.deepEqual(items.map((item: any) => [item.part, item.key, item.kind]), [["C", "no_area:mtg-aaaaaaa1", "No Area"]]);
  const body = await readText(root, week.record!.json.data.path);
  assert.match(body, /\n- \[ \] C1 · Put "Kickoff call" in Clients · recommended: yes \(no Area \(synthetic\)\) · \[Show the change\]\(\.\.\/_proposals\/[^)]+\)\n/);
  assert.match(body, /\n\*\*Needs a place\*\*\n- 2 rows have no Area and no one Area I can suggest: say \*place them\* in Claude Code or Codex\.\n/);
  assert.ok(!body.includes("Nothing to clean up this week."));
});

test("weekly words a task's placement as Put … in …, by the Area's title", () => {
  const notes = [{ id: CLIENTS, type: "area", path: "areas/x.md", attributes: { title: "Clients", notion: areaPage(1) } }] as unknown as Note[];
  const get = (id: string) => notes.find((candidate) => candidate.id === id);
  const placement = { kind: "notion_change", database: "tasks", page: taskPage(1), page_title: "Call someone", property: "area", value_before: [], value_after: [areaPage(1)], finding: `no_area:notion:${taskPage(1)}` };
  assert.equal(changeText(placement, get, notes), 'Put "Call someone" in Clients');
  // The same change from another finding keeps the Notion change's words.
  assert.equal(changeText({ ...placement, finding: `task_no_project:notion:${taskPage(1)}` }, get, notes), "Set the area of Call someone to Clients");
});
