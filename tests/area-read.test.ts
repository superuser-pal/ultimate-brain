import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { passageHash } from "../src/lib/selection.ts";
import { AS_OF, area, areaPage, areaRow, daysAgo, domain, findings, meeting, note, page, project, projectPage, projectRow, snapshot, task, world } from "./assistant-world.ts";
import { excludableDecision } from "./exclusion-fixture.ts";
import { approveNote, fixtureCopy, type CliRun } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

const NOW = AS_OF;
const WORK = domain("dom-aaaaaaa1", "Work");
const CLIENTS = "area-aaaaaaa1";
const FINANCE = "area-aaaaaaa2";
const OLD = "area-aaaaaaa3";
const READ = "areas/briefs/area-aaaaaaa1.read.md";
const BRIEF = "areas/briefs/area-aaaaaaa1.md";
const WEEK_REPORT = "reports/2026-11-02-weekly-review.md";

const quiet = { created: daysAgo(40), updated: daysAgo(40), notion_fields: { status: "Active" } };
const goal = (id: string, title: string, areaId: string, fields: Record<string, unknown>) => note({ path: `goals/${id}.md`, id, type: "goal", title, why: "Synthetic.", area: areaId, ...fields });
const decision = (id: string, title: string, projectId: string, day: string) => note({ id, type: "decision", title, projects: [projectId], date: day, created: day, updated: day, assessment: "accepted", sources: ["mtg-aaaaaaa1"] });
const proposal = (id: string, target: string, fields: Record<string, unknown> = {}) => note({
  path: `_proposals/2026-11-02-${id}.md`, id, type: "proposal", title: `Change ${id}`, created: "2026-11-02", updated: "2026-11-02",
  kind: "set_field", target, field: "summary", before: "Synthetic.", after: "Changed.", why: "w", source: "mtg-aaaaaaa1", status: "pending", ...fields,
});

const NOTES = [
  WORK,
  area(CLIENTS, "Clients", { domain: "dom-aaaaaaa1", notion: areaPage(1) }),
  area(FINANCE, "Finance", { domain: "dom-aaaaaaa1", notion: areaPage(2) }),
  area(OLD, "Old shop", { domain: "dom-aaaaaaa1", lifecycle: "archived" }),
  project("prj-aaaaaaa1", "Acme website", CLIENTS, { notion: projectPage(1), updated: daysAgo(1), notion_fields: { status: "Active", dates: { end: daysAgo(-3) } } }),
  project("prj-aaaaaaa2", "Beta portal", CLIENTS, { notion: projectPage(2), ...quiet }),
  project("prj-aaaaaaa3", "Cedar app", CLIENTS, { notion: projectPage(3), ...quiet }),
  project("prj-aaaaaaa4", "Delta site", CLIENTS, { notion: projectPage(4), ...quiet }),
  project("prj-aaaaaaa5", "Echo shop", CLIENTS, { notion: projectPage(5), ...quiet }),
  project("prj-aaaaaaa6", "Ledger", FINANCE, { notion: projectPage(6), updated: daysAgo(1), notion_fields: { status: "Active" } }),
  project("prj-aaaaaaa7", "Old thing", CLIENTS, { notion: projectPage(7), created: daysAgo(40), updated: daysAgo(40), notion_fields: { status: "Done", archived: true } }),
  goal("gol-aaaaaaa1", "Grow revenue", CLIENTS, { notion_fields: { status: "Active", progress: 0.4, key_results: [
    { name: "Sign three clients", kind: "Number", due: daysAgo(-10), done: false },
    { name: "A closed result", kind: "Milestone", due: daysAgo(-1), done: true },
  ] } }),
  goal("gol-aaaaaaa2", "Hire a designer", CLIENTS, { notion_fields: { status: "Not Started" } }),
  goal("gol-aaaaaaa3", "Old goal", CLIENTS, { notion_fields: { status: "Achieved", progress: 1 } }),
  meeting("mtg-aaaaaaa1", "Kickoff call", daysAgo(30), { projects: ["prj-aaaaaaa6"], updated: daysAgo(30) }),
  decision("dec-aaaaaaa1", "Use a static site", "prj-aaaaaaa1", daysAgo(2)),
  decision("dec-aaaaaaa2", "Pay on receipt", "prj-aaaaaaa6", daysAgo(2)),
  decision("dec-aaaaaaa3", "An older call", "prj-aaaaaaa1", daysAgo(30)),
  proposal("prp-aaaaaaa1", "prj-aaaaaaa1"),
  proposal("prp-aaaaaaa2", "prj-aaaaaaa6"),
  proposal("prp-aaaaaaa4", "prj-aaaaaaa3", { status: "applied", weekly: "2026-W45", decision: { action: "approve", decided_at: "2026-11-02T08:00:00Z", decided_by: "cleanup" } }),
  proposal("prp-aaaaaaa5", "dec-aaaaaaa1", { weekly: "2026-W45" }),
  proposal("prp-aaaaaaa6", "prj-aaaaaaa6", { weekly: "2026-W45" }),
];

const SNAPSHOT = {
  ...snapshot({
    tasks: [
      task(1, "Send the quote", { projects: [projectPage(1)], due: daysAgo(2) }),
      task(2, "Pay the invoice", { areas: [areaPage(2)], due: daysAgo(2) }),
      task(3, "An old one", { projects: [projectPage(1)], due: daysAgo(5), status: "Done" }),
      task(4, "Call the printer", { areas: [areaPage(1)], due: daysAgo(-3) }),
      task(5, "Dropped idea", { areas: [areaPage(1)], due: daysAgo(-1), status: "Won't Do" }),
    ],
    projects: [1, 2, 3, 4, 5, 6].map((n) => projectRow(n, `prj-aaaaaaa${n}`, ["", "Acme website", "Beta portal", "Cedar app", "Delta site", "Echo shop", "Ledger"][n]!)).concat([projectRow(7, "prj-aaaaaaa7", "Old thing", { status: "Done", archived: true })]),
    areas: [areaRow(1, CLIENTS, "Clients"), areaRow(2, FINANCE, "Finance")],
  }),
  meetings_to_review: [
    { page_id: page("d0", 1), title: "Client sync", date: daysAgo(1), areas: [areaPage(1)] },
    { page_id: page("d0", 2), title: "Budget review", date: daysAgo(1), areas: [areaPage(2)] },
    { page_id: page("d0", 3), title: "Not held yet", date: daysAgo(-1), areas: [areaPage(1)] },
  ],
};

const LINES = {
  waiting: "Waiting on you: 1 meeting to review · 1 task overdue · 1 proposal waiting",
  gone_quiet: "Gone quiet: Beta portal; Cedar app; Delta site; and 1 more",
  next_deadline: "Next deadline: Call the printer · 9 Nov",
  goals: "Goals: Grow revenue · 40%; Hire a designer",
  cleanup: "Clean-up: 1 cleaned · 1 waits for you in this week's review",
};

async function weekReport(root: string): Promise<void> {
  await mkdir(join(root, "reports"), { recursive: true });
  await mkdir(join(root, "_weekly"), { recursive: true });
  const frontmatter = [
    "id: vw-aaaaaaa1", "type: view", "title: Weekly review · 2–8 Nov 2026", "view_kind: weekly_review", "week: 2026-W45",
    "window: {from: 2026-10-26T08:00:00Z, to: 2026-11-02T08:00:00Z}", "coverage: complete", "omitted: {clusters: 0, correction_targets: 0}",
    "counts: {actions: 0, doubtful: 2, cleaned: 1, targets: 0, queued: 0}", "generated_from: []", "generated_at: 2026-11-02T08:00:00Z", "created: 2026-11-02", "updated: 2026-11-02",
  ].join("\n");
  const body = [
    "Week of 2 Nov 2026 · changes since Mon 26 Oct 08:00 · Notion read live", "Covered: 3 changes.", "", "## Your week", "**In short:** Quiet.", "",
    "**Waiting for you:** nothing waits in the session.", "", "## Clean-up", "**Already cleaned**", "- [ ] U1 · Archived the draft \"Old list\" (never reviewed) · tick to undo", "",
    "**For you to tick**",
    "- [ ] C1 · Set the summary of Use a static site · recommended: yes · [Show the change](../_proposals/2026-11-02-prp-aaaaaaa5.md)",
    "- [ ] C2 · Set the summary of Ledger · recommended: yes · [Show the change](../_proposals/2026-11-02-prp-aaaaaaa6.md)", "",
  ].join("\n");
  await writeFile(join(root, WEEK_REPORT), `---\n${frontmatter}\n---\n\n${body}`);
  const slot = (proposal: string) => ({ proposal, base: [] });
  await writeFile(join(root, "_weekly/state.json"), `${JSON.stringify({
    version: 1,
    last_success: { week: "2026-W45", report: "vw-aaaaaaa1", covered_to: "2026-11-02T08:00:00Z", covered_on_to: [], coverage: "complete" },
    weeks: { "2026-W45": { report: "vw-aaaaaaa1", path: WEEK_REPORT, window_from: "2026-10-26T08:00:00Z", window_skip: [], input_hash: `sha256:${"0".repeat(64)}`, counts: { actions: 0, doubtful: 2, cleaned: 1, targets: 0, queued: 0 }, items: [], row: { U1: slot("prp-aaaaaaa4"), C1: slot("prp-aaaaaaa5"), C2: slot("prp-aaaaaaa6") }, carried_to: null } },
    shown: [], queued: [], carry: { clusters: [] }, corrections: { checked_on: null, done_on_date: [], open: [] },
  }, null, 2)}\n`);
}

async function file(root: string, name: string, value: unknown): Promise<string> {
  const path = join(dirname(root), `${name}-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(path, JSON.stringify(value));
  return path;
}

async function areaRead(root: string, args: readonly string[], snap: unknown = SNAPSHOT, now = NOW): Promise<CliRun> {
  const extra = snap === null ? [] : ["--snapshot", await file(root, "snapshot", snap)];
  return brain(["area", "read", ...args, ...extra, "--brain", root, "--now", now, "--json"]);
}

async function areaBrief(root: string, args: readonly string[], input: unknown, snap: unknown = SNAPSHOT, now = NOW): Promise<CliRun> {
  const extra = snap === null ? [] : ["--snapshot", await file(root, "snapshot", snap)];
  return brain(["area", "brief", ...args, "--input", await file(root, "brief", input), ...extra, "--brain", root, "--now", now, "--json"]);
}

const INPUT = { highlights: ["Acme website moved to a static site."], recommendation: "Beta portal and Cedar app look like one project." };
const logLines = async (root: string) => (await readFile(join(root, "log/2026-11.md"), "utf8")).split("\n").filter((line) => line.includes(" area-read "));

test("area read gathers the changes since the last read, the projects and the five computed lines; it writes nothing", async (context) => {
  const root = await world(context, NOTES);
  await weekReport(root);
  const run = await areaRead(root, [CLIENTS]);
  assert.equal(run.code, 0, run.stdout);
  const data = run.json.data;
  assert.deepEqual(data.area, { id: CLIENTS, title: "Clients", path: "areas/area-aaaaaaa1.md" });
  assert.equal(data.previous, null);
  assert.equal(data.since, "2026-10-30T10:00:00Z", "with no read yet, 7 days before --now");
  assert.deepEqual(data.changes.map((change: { id: string }) => change.id), ["prj-aaaaaaa1", "dec-aaaaaaa1"], "newest first; Finance's decision, an older one and proposals are not the area's changes");
  assert.deepEqual(data.changes[1], { id: "dec-aaaaaaa1", type: "decision", title: "Use a static site", path: "knowledge/decisions/dec-aaaaaaa1.md", date: daysAgo(2), summary: "Synthetic." });
  assert.deepEqual(data.projects.map((p: { title: string; status: string }) => `${p.title} ${p.status}`), ["Acme website Active", "Beta portal Active", "Cedar app Active", "Delta site Active", "Echo shop Active"], "by title; an archived project is left out");
  assert.deepEqual(data.lines, LINES);
  assert.match(data.inputs, /^sha256:[0-9a-f]{64}$/);
  assert.equal(data.changed, true, "no read yet");
  assert.deepEqual(run.json.warnings, []);
  await assert.rejects(readFile(join(root, READ), "utf8"), "read writes nothing");

  const stalled = await findings(root, SNAPSHOT, ["--signal", "project_stalled", "--scope", CLIENTS, "--limit", "20"]);
  assert.deepEqual(stalled.json.data.findings.map((finding: { subject: { title: string } }) => finding.subject.title).sort(), ["Beta portal", "Cedar app", "Delta site", "Echo shop"]);

  const byTitle = await areaRead(root, ["  clients "]);
  assert.equal(byTitle.code, 0, byTitle.stdout);
  assert.equal(byTitle.json.data.inputs, data.inputs);
});

test("area brief writes the read whole, first in its own file, and logs it; with the same inputs it writes nothing and keeps its date", async (context) => {
  const root = await world(context, NOTES);
  await weekReport(root);
  const first = await areaBrief(root, [CLIENTS, "--by", "weekly"], INPUT);
  assert.equal(first.code, 0, first.stdout);
  const markdown = [
    "As of 6 Nov 2026 · from the weekly review",
    "Highlights:",
    "- Acme website moved to a static site.",
    "Recommendation: Beta portal and Cedar app look like one project.",
    ...Object.values(LINES),
  ].join("\n");
  assert.deepEqual(first.json.data, { path: READ, markdown, as_of: NOW, inputs: first.json.data.inputs, unchanged: false });
  const text = await readFile(join(root, READ), "utf8");
  const { attributes, body } = parseFrontmatter(text);
  assert.match(String(attributes.id), /^vw-/);
  assert.deepEqual({ ...attributes, id: "vw" }, {
    id: "vw", type: "view", title: "Clients — read", view_kind: "area_read", area: CLIENTS, as_of: NOW, by: "weekly", inputs: first.json.data.inputs,
    generated_from: [CLIENTS, "gol-aaaaaaa1", "gol-aaaaaaa2", "prj-aaaaaaa2", "prj-aaaaaaa3", "prj-aaaaaaa4"], read_from: ["dec-aaaaaaa1", "prj-aaaaaaa1"], generated_at: NOW, created: "2026-11-06", updated: "2026-11-06",
  }, "the notes its lines name; the fourth quiet project is not named");
  assert.equal(body, `\n${markdown}\n`);
  assert.deepEqual(await logLines(root), [`- ${NOW} area-read - "Clients" area=${CLIENTS} by=weekly`]);
  const lint = await brain(["lint", "--brain", root, "--json"]);
  assert.deepEqual(lint.json.data.issues.filter((issue: { path: string }) => issue.path === READ), [], "lint accepts the read");

  const later = "2026-11-06T11:00:00Z";
  const reread = await areaRead(root, [CLIENTS], SNAPSHOT, later);
  assert.deepEqual(reread.json.data.previous, { as_of: NOW, by: "weekly", inputs: first.json.data.inputs });
  assert.equal(reread.json.data.since, NOW);
  assert.deepEqual(reread.json.data.changes, []);
  assert.equal(reread.json.data.inputs, first.json.data.inputs, "the changes are not hashed");
  assert.equal(reread.json.data.changed, false);
  const second = await areaBrief(root, [CLIENTS, "--by", "session"], { highlights: ["Something else."], recommendation: null }, SNAPSHOT, later);
  assert.equal(second.code, 0, second.stdout);
  assert.deepEqual(second.json.data, { path: READ, markdown, as_of: NOW, inputs: first.json.data.inputs, unchanged: true });
  assert.equal(await readFile(join(root, READ), "utf8"), text, "the read keeps its text and date");
  assert.equal((await logLines(root)).length, 1, "an unchanged read logs nothing");
});

test("the week after a read that had changes, a quiet week keeps it and its date; a changed line with no changes rewrites it, Nothing new", async (context) => {
  const root = await world(context, [
    WORK,
    area(CLIENTS, "Clients", { domain: "dom-aaaaaaa1", notion: areaPage(1) }),
    project("prj-aaaaaaa1", "Acme website", CLIENTS, { notion: projectPage(1), updated: daysAgo(1), notion_fields: { status: "Active" } }),
    goal("gol-aaaaaaa1", "Grow revenue", CLIENTS, { notion_fields: { status: "Active", progress: 0.4 } }),
  ]);
  const first = await areaBrief(root, [CLIENTS, "--by", "weekly"], INPUT, null);
  assert.equal(first.code, 0, first.stdout);
  const read = await areaRead(root, [CLIENTS], null);
  assert.equal(read.json.data.changes.length, 0, "the read is dated today: its own week's changes are behind it");
  const written = await readFile(join(root, READ), "utf8");

  const nextWeek = "2026-11-13T10:00:00Z";
  const quiet = await areaRead(root, [CLIENTS], null, nextWeek);
  assert.deepEqual(quiet.json.data.changes, []);
  assert.equal(quiet.json.data.changed, false, "the week before had changes; this one has none and the same lines");
  const kept = await areaBrief(root, [CLIENTS, "--by", "weekly"], { highlights: ["Nothing new."], recommendation: null }, null, nextWeek);
  assert.equal(kept.json.data.unchanged, true, kept.stdout);
  assert.equal(kept.json.data.as_of, NOW, "last week's date");
  assert.equal(await readFile(join(root, READ), "utf8"), written, "the file and its date as they were");

  const overdue = { ...snapshot({ tasks: [task(1, "Send the quote", { projects: [projectPage(1)], due: "2026-11-10" })], projects: [projectRow(1, "prj-aaaaaaa1", "Acme website")], areas: [areaRow(1, CLIENTS, "Clients")], as_of: nextWeek }), meetings_to_review: [] };
  const moved = await areaRead(root, [CLIENTS], overdue, nextWeek);
  assert.deepEqual(moved.json.data.changes, []);
  assert.equal(moved.json.data.lines.waiting, "Waiting on you: 1 task overdue");
  assert.equal(moved.json.data.changed, true);
  const rewritten = await areaBrief(root, [CLIENTS, "--by", "weekly"], { highlights: ["Nothing new."], recommendation: null }, overdue, nextWeek);
  assert.equal(rewritten.json.data.unchanged, false, rewritten.stdout);
  assert.equal(rewritten.json.data.markdown, "As of 13 Nov 2026 · from the weekly review\nHighlights:\n- Nothing new.\nRecommendation: None.\nWaiting on you: 1 task overdue\nGoals: Grow revenue · 40%");
});

test("Gone quiet leaves out a project_stalled you dismissed; an unreadable dismissals file is refused", async (context) => {
  const root = await world(context, NOTES);
  await mkdir(join(root, "_assistant"), { recursive: true });
  await writeFile(join(root, "_assistant/dismissals.json"), `${JSON.stringify({ version: 1, dismissals: [{ key: "project_stalled:prj-aaaaaaa2", reason: "paused on purpose", dismissed_at: "2026-11-01T10:00:00Z", until: "2026-12-01T10:00:00Z" }] }, null, 2)}\n`);
  const run = await areaRead(root, [CLIENTS]);
  assert.equal(run.code, 0, run.stdout);
  assert.equal(run.json.data.lines.gone_quiet, "Gone quiet: Cedar app; Delta site; Echo shop", "Beta portal was dismissed");
  await writeFile(join(root, "_assistant/dismissals.json"), "{ not json");
  assert.equal((await areaRead(root, [CLIENTS])).json.error.code, "DISMISSALS_UNREADABLE");
});

test("area brief and area read refuse a bad input, no --by, an unknown or archived Area, a title two live Areas share and a --week that isn't a weekly review", async (context) => {
  const root = await world(context, NOTES);
  const refused = async (input: unknown, pointer: string) => {
    const run = await areaBrief(root, [CLIENTS, "--by", "weekly"], input);
    assert.equal(run.json.error.code, "INPUT_INVALID", JSON.stringify(input));
    assert.ok(run.json.error.details.some((problem: { pointer: string }) => problem.pointer === pointer), `${pointer}: ${run.stdout}`);
  };
  await refused({ highlights: [], recommendation: null }, "/highlights");
  await refused({ highlights: ["a", "b", "c", "d"], recommendation: null }, "/highlights");
  await refused({ highlights: [" "], recommendation: null }, "/highlights/0");
  await refused({ highlights: ["one\ntwo"], recommendation: null }, "/highlights/0");
  await refused({ highlights: ["x".repeat(161)], recommendation: null }, "/highlights/0");
  await refused({ highlights: ["ok"], recommendation: "" }, "/recommendation");
  await refused({ highlights: ["ok"], recommendation: "one\ntwo" }, "/recommendation");
  await refused({ highlights: ["ok"], recommendation: "x".repeat(241) }, "/recommendation");
  await refused({ highlights: ["ok"] }, "/recommendation");
  await refused({ highlights: ["ok"], recommendation: null, extra: 1 }, "/extra");
  const edge = await areaBrief(root, [CLIENTS, "--by", "weekly"], { highlights: ["x".repeat(160), "b", "c"], recommendation: "y".repeat(240) });
  assert.equal(edge.code, 0, `the caps are inclusive: ${edge.stdout}`);

  assert.equal((await areaBrief(root, [CLIENTS], INPUT)).json.error.code, "USAGE", "no --by");
  assert.equal((await areaBrief(root, [CLIENTS, "--by", "daily"], INPUT)).json.error.code, "USAGE");
  assert.equal((await areaRead(root, ["area-zzzzzzz9"])).json.error.code, "UNKNOWN_ID");
  assert.equal((await areaRead(root, ["Nowhere"])).json.error.code, "UNKNOWN_ID");
  const archived = await areaRead(root, [OLD]);
  assert.equal(archived.json.error.code, "UNKNOWN_ID", "an archived Area has no read");
  assert.equal((await areaRead(root, ["Old shop"])).json.error.code, "UNKNOWN_ID");
  assert.equal((await areaRead(root, [CLIENTS, "--week", "areas/area-aaaaaaa1.md"])).json.error.code, "INPUT_INVALID");
  const twin = await world(context, [WORK, area(CLIENTS, "Clients", { domain: "dom-aaaaaaa1" }), area(FINANCE, "clients", { domain: "dom-aaaaaaa1" }), area(OLD, "Finance", { lifecycle: "archived" }), area("area-aaaaaaa4", "Finance")]);
  const shared = await areaRead(twin, ["Clients"], null);
  assert.equal(shared.json.error.code, "INPUT_INVALID", "a read never lands on the wrong Area");
  assert.match(shared.json.error.message, new RegExp(`${CLIENTS} and ${FINANCE}`));
  assert.equal((await areaRead(twin, [CLIENTS], null)).code, 0, "by id it is one Area");
  assert.equal((await areaRead(twin, ["Finance"], null)).json.data.area.id, "area-aaaaaaa4", "an archived Area doesn't share its title");
  assert.equal((await brain(["area", "read", "--brain", root, "--json"])).json.error.code, "USAGE");
});

test("each computed line is left out with nothing to show; without a live snapshot Notion's parts count nothing and NO_SNAPSHOT is warned once", async (context) => {
  const root = await world(context, [
    WORK,
    area(CLIENTS, "Clients", { domain: "dom-aaaaaaa1", notion: areaPage(1) }),
    project("prj-aaaaaaa1", "Acme website", CLIENTS, { notion: projectPage(1), updated: daysAgo(1), notion_fields: { status: "Active", dates: { end: daysAgo(1) } } }),
    goal("gol-aaaaaaa3", "Old goal", CLIENTS, { notion_fields: { status: "Achieved", progress: 1 } }),
    goal("gol-aaaaaaa4", "Archived goal", CLIENTS, { notion_fields: { status: "Active", archived: true, progress: 0.5, key_results: [{ name: "Late result", kind: "Number", due: daysAgo(-2), done: false }] } }),
    proposal("prp-aaaaaaa1", "prj-aaaaaaa1"),
  ]);
  const empty = { ...snapshot({ projects: [projectRow(1, "prj-aaaaaaa1", "Acme website")], areas: [areaRow(1, CLIENTS, "Clients")] }), meetings_to_review: [] };
  const live = await areaRead(root, [CLIENTS], empty);
  assert.equal(live.code, 0, live.stdout);
  assert.deepEqual(live.json.data.lines, { waiting: "Waiting on you: 1 proposal waiting", gone_quiet: null, next_deadline: null, goals: null, cleanup: null },
    "a zero part is left out; a past end date, an Achieved goal and an archived goal's key result are none; no report for the week, no Clean-up");

  const withTasks = { ...snapshot({ tasks: [task(1, "Late", { areas: [areaPage(1)], due: daysAgo(3) })], projects: [projectRow(1, "prj-aaaaaaa1", "Acme website")], areas: [areaRow(1, CLIENTS, "Clients")] }), meetings_to_review: [{ page_id: page("d0", 1), title: "Sync", date: daysAgo(1), areas: [areaPage(1)] }] };
  assert.equal((await areaRead(root, [CLIENTS], withTasks)).json.data.lines.waiting, "Waiting on you: 1 meeting to review · 1 task overdue · 1 proposal waiting");
  for (const snap of [null, { as_of: AS_OF, notion: "unreachable", repos: [] }]) {
    const blind = await areaRead(root, [CLIENTS], snap);
    assert.equal(blind.code, 0, blind.stdout);
    assert.equal(blind.json.data.lines.waiting, "Waiting on you: 1 proposal waiting");
    assert.deepEqual(blind.json.warnings.map((warning: { code: string }) => warning.code), ["NO_SNAPSHOT"]);
  }

  const bare = await world(context, [WORK, area(CLIENTS, "Clients", { domain: "dom-aaaaaaa1" })]);
  const brief = await areaBrief(bare, [CLIENTS, "--by", "session"], { highlights: ["Nothing new."], recommendation: null }, null);
  assert.equal(brief.code, 0, brief.stdout);
  assert.equal(brief.json.data.markdown, "As of 6 Nov 2026 · from a session\nHighlights:\n- Nothing new.\nRecommendation: None.");
  assert.deepEqual(brief.json.warnings.map((warning: { code: string }) => warning.code), ["NO_SNAPSHOT"]);
});

test("Clean-up reads only this week's report: an earlier week's clean-up is never shown under a later As of", async (context) => {
  const root = await world(context, NOTES);
  await weekReport(root);
  const nextWeek = "2026-11-10T10:00:00Z";
  assert.equal((await areaRead(root, [CLIENTS], SNAPSHOT, nextWeek)).json.data.lines.cleanup, null);
  assert.equal((await areaRead(root, [CLIENTS, "--week", WEEK_REPORT], SNAPSHOT, nextWeek)).json.data.lines.cleanup, LINES.cleanup, "--week names it");
  const finance = await areaRead(root, [FINANCE]);
  assert.equal(finance.json.data.lines.cleanup, "Clean-up: 1 waits for you in this week's review");
});

test("Clean-up: no weekly state leaves the line out, and one that can't be read is WEEKLY_STATE_UNREADABLE", async (context) => {
  const root = await world(context, NOTES);
  await weekReport(root);
  const state = join(root, "_weekly/state.json");
  await rm(state);
  const without = await areaRead(root, [CLIENTS]);
  assert.deepEqual([without.code, without.json.data?.lines.cleanup], [0, null], without.stdout);
  await writeFile(state, "{ not json");
  const damaged = await areaRead(root, [CLIENTS]);
  assert.deepEqual([damaged.code, damaged.json.error?.code], [5, "WEEKLY_STATE_UNREADABLE"], damaged.stdout);
  assert.equal((await areaBrief(root, [CLIENTS, "--by", "session"], INPUT)).json.error?.code, "WEEKLY_STATE_UNREADABLE");
  await rm(state);
  await mkdir(state);
  assert.equal((await areaRead(root, [CLIENTS])).json.error?.code, "WEEKLY_STATE_UNREADABLE");
});

test("a restricted note is left out of what the read rests on, and the read never names it", async (context) => {
  const dir = await fixtureCopy(context);
  const now = "2026-12-10T09:00:00Z";
  const { note: whole, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e", "unmapped");
  const secret = "Pricing was 95,000.";
  const made = await brain(["note", "new", "--input", await file(dir, "note", { notes: [{ type: "decision", title: "Price set at 95,000", frontmatter: { summary: "Price set at 95,000.", date: "2026-12-04", assessment: "accepted", projects: ["prj-9x4t1b7e"], sources: ["mtg-8c4n2p7w"] }, body: `Vendor stays Acme. ^[src-ex1a3b4c#¶1:${passageHash("A live paragraph.")}]\n\nThe price is set at 95,000. ^[src-ex1a3b4c#¶2:${passageHash(secret)}]\n` }] }), "--brain", dir, "--now", now, "--json"]);
  assert.equal(made.code, 0, made.stdout);
  const part = made.json.data.created[0] as { id: string; path: string };
  const ids = (run: CliRun) => run.json.data.changes.map((change: { id: string }) => change.id);
  const before = await brain(["area", "read", "area-2m7c4h8n", "--brain", dir, "--now", now, "--json"]);
  assert.equal(before.code, 0, before.stdout);
  assert.ok(ids(before).includes(whole.id) && ids(before).includes(part.id), "given while their evidence is live");
  await approveNote(dir, whole.path);
  await approveNote(dir, part.path);
  await exclude();
  const after = await brain(["area", "read", "area-2m7c4h8n", "--brain", dir, "--now", now, "--json"]);
  assert.equal(after.code, 0, after.stdout);
  assert.ok(!ids(after).includes(whole.id), "restricted whole: not given");
  assert.ok(!ids(after).includes(part.id), "with a restricted claim (the awaiting-cleanup form): not given");
  for (const text of ["Pricing", "95,000", "Price set"]) assert.ok(!after.stdout.includes(text), `nothing of them is in what the read rests on: "${text}"`);
  const brief = await brain(["area", "brief", "area-2m7c4h8n", "--input", await file(dir, "brief", { highlights: ["Launch moved."], recommendation: null }), "--by", "session", "--brain", dir, "--now", now, "--json"]);
  assert.equal(brief.code, 0, brief.stdout);
  const read = await readFile(join(dir, "areas/briefs/clients.read.md"), "utf8");
  for (const id of [whole.id, part.id]) assert.ok(!read.includes(id), "the read rests nothing on them");
});

test("render: the Area brain brief holds the read, then the facts; without a read, the facts alone; a project's sections are Project brief and Decision log", async (context) => {
  const dir = await fixtureCopy(context);
  const now = "2026-12-10T09:00:00Z";
  const run = (args: string[]) => brain([...args, "--brain", dir, "--now", now, "--json"]);
  const facts = (await run(["sync", "render", "--ids", "area-2m7c4h8n"])).json.data.items[0];
  assert.deepEqual(Object.keys(facts.sections), ["Area brain brief"], "the area's own toggle only");
  const factsText: string = facts.sections["Area brain brief"];
  assert.match(factsText, /^## Projects\n/);

  const input = await file(dir, "brief", { highlights: ["Launch moved to February."], recommendation: null });
  const written = await run(["area", "brief", "area-2m7c4h8n", "--input", input, "--by", "session"]);
  assert.equal(written.code, 0, written.stdout);
  const rendered = (await run(["sync", "render", "--ids", "area-2m7c4h8n,prj-9x4t1b7e"])).json.data.items;
  const areaItem = rendered.find((item: { id: string }) => item.id === "area-2m7c4h8n");
  assert.equal(areaItem.sections["Area brain brief"], `${written.json.data.markdown}\n\n${factsText}`, "the read first, one blank line, then the facts");
  assert.notEqual(areaItem.published["@content"], facts.published["@content"], "a new read publishes the area at the next render");
  const projectItem = rendered.find((item: { id: string }) => item.id === "prj-9x4t1b7e");
  assert.deepEqual(Object.keys(projectItem.sections), ["Project brief", "Decision log"]);
  assert.ok(!JSON.stringify(projectItem).includes("Launch moved to February"), "no other page gets the read");

  const oldHash = `sha256:${createHash("sha256").update(JSON.stringify({ Brief: factsText })).digest("hex")}`;
  const old = await run(["sync", "record", "--input", await file(dir, "record", { records: [{ id: "area-2m7c4h8n", notion: areaItem.page_id, synced_at: now, published: { ...areaItem.published, "@content": oldHash } }] })]);
  assert.equal(old.code, 0, old.stdout);
  const resent = (await run(["sync", "render", "--changed"])).json.data.items.find((item: { id: string }) => item.id === "area-2m7c4h8n");
  assert.deepEqual(Object.keys(resent.sections), ["Area brain brief"], "a page still holding Brief gets the new key's content");

  const record = await run(["sync", "record", "--input", await file(dir, "record", { records: [{ id: "area-2m7c4h8n", notion: areaItem.page_id, synced_at: now, published: areaItem.published }] })]);
  assert.equal(record.code, 0, record.stdout);
  const changed = async () => (await run(["sync", "render", "--changed"])).json.data.items.find((item: { id: string }) => item.id === "area-2m7c4h8n");
  assert.equal(await changed(), undefined);
  const projectFile = join(dir, "projects/acme-website/project.md");
  await writeFile(projectFile, (await readFile(projectFile, "utf8")).replace(/^updated: .*$/m, "updated: 2026-12-15"));
  const next = await brain(["area", "brief", "area-2m7c4h8n", "--input", await file(dir, "brief", { highlights: ["Launch confirmed."], recommendation: null }), "--by", "weekly", "--brain", dir, "--now", "2026-12-17T09:00:00Z", "--json"]);
  assert.equal(next.json.data.unchanged, false, next.stdout);
  assert.match((await changed()).sections["Area brain brief"], /^As of 17 Dec 2026 · from the weekly review\nHighlights:\n- Launch confirmed\.\n/);
});

test("brain views leaves the read and its date as they are, and the Documents module off changes only the facts", async (context) => {
  const root = await world(context, NOTES);
  await weekReport(root);
  assert.equal((await brain(["views", "--brain", root, "--now", NOW, "--json"])).code, 0);
  assert.equal((await areaBrief(root, [CLIENTS, "--by", "weekly"], INPUT)).code, 0);
  const read = await readFile(join(root, READ), "utf8");
  const decisionPath = join(root, "knowledge/decisions/dec-aaaaaaa1.md");
  await writeFile(decisionPath, (await readFile(decisionPath, "utf8")).replace("title: Use a static site", "title: Use a static site generator"));
  const views = await brain(["views", "--brain", root, "--now", "2026-11-07T09:00:00Z", "--json"]);
  assert.equal(views.code, 0, views.stdout);
  assert.ok(views.json.data.written.includes(BRIEF), "the facts are rebuilt");
  assert.ok(![...views.json.data.written, ...views.json.data.created, ...views.json.data.unchanged].includes(READ), "the read is no target of brain views");
  assert.equal(await readFile(join(root, READ), "utf8"), read, "the read and its date are as they were");
  assert.equal((await brain(["views", "--check", "--brain", root, "--json"])).code, 0);

  const config = JSON.parse(await readFile(join(root, "brain.json"), "utf8"));
  config.modules = { ...config.modules, documents: false };
  await writeFile(join(root, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  assert.equal((await brain(["views", "--brain", root, "--now", "2026-11-07T09:00:00Z", "--json"])).code, 0);
  assert.equal(await readFile(join(root, READ), "utf8"), read);
  assert.doesNotMatch(await readFile(join(root, BRIEF), "utf8"), /## Documents/);
  const again = await areaRead(root, [CLIENTS]);
  assert.equal(again.code, 0, again.stdout);
  assert.deepEqual(again.json.data.lines, LINES, "the computed lines don't depend on the Documents module");
});

const LINES_ES = {
  waiting: "Te espera a ti: 1 reunión por revisar · 1 tarea atrasada · 1 propuesta pendiente",
  gone_quiet: "Sin movimiento: Beta portal; Cedar app; Delta site; y 1 más",
  next_deadline: "Próxima fecha límite: Call the printer · 9 nov",
  goals: "Objetivos: Grow revenue · 40%; Hire a designer",
  cleanup: "Limpieza: 1 ya limpio · 1 te espera en la revisión de esta semana",
};

test("in Spanish the read is Spanish, a change of language alone rewrites none, and a week's report is counted in either language", async (context) => {
  const root = await world(context, NOTES);
  await weekReport(root);
  const speak = (value: string) => brain(["config", "set", "settings.language", JSON.stringify(value), "--brain", root]);
  const english = (await areaRead(root, [CLIENTS])).json.data;
  await speak("es");
  const spanish = (await areaRead(root, [CLIENTS])).json.data;
  assert.deepEqual(spanish.lines, LINES_ES, "the week's report is an English one");
  assert.equal(spanish.inputs, english.inputs, "the fingerprint is of the English lines");

  const written = await areaBrief(root, [CLIENTS, "--by", "weekly"], { ...INPUT, recommendation: null });
  assert.equal(written.code, 0, written.stdout);
  assert.equal(written.json.data.markdown, [
    "Datos del 6 nov 2026 · de la revisión semanal", "Lo más importante:", "- Acme website moved to a static site.", "Recomendación: Ninguna.", ...Object.values(LINES_ES),
  ].join("\n"));
  const saved = await readFile(join(root, READ), "utf8");
  assert.equal(parseFrontmatter(saved).attributes.title, "Clients — lectura");

  const report = await readFile(join(root, WEEK_REPORT), "utf8");
  await writeFile(join(root, WEEK_REPORT), report.replace("## Clean-up", "## Limpieza"));
  await speak("en");
  const later = await areaRead(root, [CLIENTS], SNAPSHOT, "2026-11-06T11:00:00Z");
  assert.deepEqual(later.json.data.lines, LINES, "the week's report is a Spanish one");
  assert.equal(later.json.data.changed, false);
  assert.equal(await readFile(join(root, READ), "utf8"), saved);
});
