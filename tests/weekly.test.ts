import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { recordRefusals } from "../src/lib/skill-refusals.ts";
import { area, areaRow, meeting, note, project, projectRow, snapshot, task, world, type NoteSpec } from "./assistant-world.ts";
import { runProblemLine, withRunSlot } from "../src/lib/run-slot.ts";
import { brain } from "./pull-fixture.ts";
import { weeklyTexts } from "../src/text/weekly.ts";
import { bodies, configure, decide, handedOver, homeOf, plan, prepare, proposalFiles, prose, readText, record, runWeek, select, tree, weeklyLines, withDatabases, type Judge } from "./weekly-world.ts";

const NOW = "2026-11-09T08:00:00Z";
const NEXT = "2026-11-16T08:00:00Z";
const HEALTH = "area-2m7c4h8n";
const GARDEN = "area-6p3r8t2w";
const SIGNAGE = "prj-9x4t1b7e";
const HARBOR = "prj-4k8m2q7t";
const LENA = "per-3h8w2n6c";
const REPORT = "reports/2026-11-09-weekly-review.md";
const STATE = "_weekly/state.json";
const P = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const STALLED_IDS = ["2c6v8m3q", "5w9h2k7d", "7j3n6r8x", "3d8k2w6p", "8f4m7q2v"];
const STALLED_NAMES = ["Orchard fence", "Tide charts", "Kiln repair", "Barn roof", "Seed library"];
const stalled = (count: number): NoteSpec[] => Array.from({ length: count }, (_, index) =>
  project(`prj-${STALLED_IDS[index]}`, STALLED_NAMES[index]!, HEALTH, { notion: P(index + 3) }));
const stalledRows = (count: number) => Array.from({ length: count }, (_, index) => projectRow(index + 3, `prj-${STALLED_IDS[index]}`, STALLED_NAMES[index]!));

async function busy(context: TestContext, extra: { stalled?: number; notes?: NoteSpec[] } = {}): Promise<string> {
  const root = await world(context, [
    area(HEALTH, "Health", { notion: "a0000000-0000-4000-8000-000000000001" }),
    area(GARDEN, "Garden", { notion: "a0000000-0000-4000-8000-000000000002" }),
    project(SIGNAGE, "Pinecrest signage", HEALTH, { notion: P(1) }),
    project(HARBOR, "Harbor app", HEALTH, {
      notion: P(2), updated: "2026-11-06", facts: { budget: "18000 EUR" },
      timeline: [
        { field: "budget", value: "12000 EUR", from: "2026-09", learned: "2026-09-10", source: "mtg-5t2k9w4h", assessment: "accepted" },
        { field: "budget", value: "18000 EUR", from: "2026-11", learned: "2026-11-05", source: "mtg-8c4n2p7w", assessment: "accepted" },
      ],
    }),
    ...stalled(extra.stalled ?? 0),
    note({ id: LENA, type: "person", title: "Lena Hart", updated: "2026-09-01", facts: { role: "Designer" } }),
    meeting("mtg-8c4n2p7w", "Harbor sync", "2026-11-05", { project: HARBOR }),
    meeting("mtg-5t2k9w4h", "Harbor kickoff", "2026-11-03", { project: HARBOR }),
    note({ id: "dec-2p9f6h1r", type: "decision", title: "Launch Harbor app in March", created: "2026-11-04", date: "2026-11-04", sources: ["mtg-8c4n2p7w"] }),
    note({ path: "knowledge/questions/que-7h3m9q2c.md", id: "que-7h3m9q2c", type: "question", title: "Who signs off the Harbor budget?", created: "2026-11-05", status: "open", asked_in: "mtg-8c4n2p7w" }),
    ...(extra.notes ?? []),
  ]);
  await bodies(root, {
    "knowledge/meetings/mtg-8c4n2p7w.md": "Lena Hart now leads design for Harbor.",
    "knowledge/meetings/mtg-5t2k9w4h.md": "Lena Hart presented the mockups.",
  });
  await configure(root, withDatabases);
  return root;
}

const busySnapshot = (now = NOW, parts: { stalled?: number; tasks?: ReturnType<typeof task>[] } = {}) => snapshot({
  as_of: now,
  tasks: parts.tasks ?? [
    task(1, "Send the logo proposals", { due: "2026-10-30", projects: [P(1)] }),
    task(2, "Book the venue", { status: "Waiting On", projects: [P(2)] }),
    task(3, "Draft the Harbor brief", { due: "2026-11-12", created: "2026-11-06T09:00:00Z", projects: [P(2)] }),
  ],
  projects: [projectRow(1, SIGNAGE, "Pinecrest signage"), projectRow(2, HARBOR, "Harbor app"), ...stalledRows(parts.stalled ?? 0)],
  areas: [areaRow(1, HEALTH, "Health"), areaRow(2, GARDEN, "Garden")],
});

const judge: Judge = (cluster) => cluster.signal === "overtaken"
  ? { cluster: cluster.key, kind: "contradiction", fingerprint: `contradiction:${cluster.notes[0].id}:role`, targets: [cluster.notes[0].id], evidence: cluster.evidence.map((input: { id: string }) => input.id), subject: `${cluster.notes[0].title}: role`, decide: "now leads design?" }
  : null;

const state = async (root: string) => JSON.parse(await readText(root, STATE));
const frontmatter = async (root: string, path: string) => parseFrontmatter(await readText(root, path)).attributes as Record<string, any>;
const section = (body: string, heading: string) => body.split(`## ${heading}\n`)[1]!.split("\n## ")[0]!;

test("busy: one row with Your week and Clean-up, the caps held in priority order, cited bullets, the rest queued, nothing applied", async (context) => {
  const root = await busy(context, { stalled: 5 });
  const week = await runWeek(root, busySnapshot(NOW, { stalled: 5 }), NOW, { judge });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const data = week.record!.json.data;
  assert.equal(data.path, REPORT);
  assert.equal(data.week, "2026-W46");

  const selection = week.select!.json.data;
  const { actions, doubtful, targets } = selection.counts;
  assert.deepEqual([actions, doubtful, targets], [5, 1, 1], JSON.stringify(selection.counts));
  assert.deepEqual(selection.items.map((item: any) => [item.part, item.category]), [["T", "contradiction"], ...Array(5).fill(["A", "stalled"]), ["C", "structure"]]);
  assert.equal(selection.queued.length, 1, JSON.stringify(selection.queued));
  assert.match(selection.queued[0].key, /^project_stalled:/);
  assert.equal(selection.counts.queued, selection.queued.length);
  assert.equal(selection.items.some((item: any) => item.key.startsWith("task_overdue:")), false, "an overdue task is Focus first only (§6.1)");

  const text = await readText(root, REPORT);
  const body = text.split("\n---\n")[1]!;
  assert.deepEqual(body.match(/^## .+$/gm), ["## Your week", "## Clean-up"]);
  const yours = section(body, "Your week");
  const highlights = yours.split("**Highlights**\n")[1]!.split("\n\n")[0]!.trim().split("\n");
  for (const bullet of highlights) assert.match(bullet, /^- \*\*(Decided|Changed|Open|Answered|Next):\*\* .+\]\(.+\), \d{1,2} [A-Z][a-z]{2}\)/);
  const actionLines = yours.split("\n").filter((line) => line.startsWith("- [ ] A"));
  assert.deepEqual(actionLines.map((line) => line.split(" · ")[0]), ["- [ ] A1", "- [ ] A2", "- [ ] A3", "- [ ] A4", "- [ ] A5"]);
  assert.match(yours, /\*\*Focus first\*\*\n1\. Send the logo proposals: due 30 Oct, 10 days late\./);
  assert.match(yours, /\*\*Waiting for you:\*\* 1 decision waits in the session: say \*what needs my decision\* in Claude Code or Codex\./);
  assert.match(section(body, "Clean-up"), /^\*\*For you to tick\*\*\n- \[ \] C1 · Archive Garden · recommended: yes · \[Show the change\]\(\.\.\/_proposals\/[^)]+\.md\)$/m);
  assert.equal(body.includes("Already cleaned"), false, "nothing was applied alone");
  const words = yours.split("\n").filter((line) => !line.startsWith("- [ ]")).join(" ").replace(/\]\([^)]*\)/g, "]").split(/\s+/).filter(Boolean).length;
  assert.ok(words <= 450, `${words} words`);

  const files = await proposalFiles(root);
  assert.equal(files.length, actions + doubtful + targets);
  for (const name of files) assert.equal((await frontmatter(root, `_proposals/${name}`)).status, "pending", name);
  const rowItems = [];
  for (const name of files) { const fm = await frontmatter(root, `_proposals/${name}`); if (fm.weekly !== undefined) rowItems.push(fm.weekly); }
  assert.deepEqual(rowItems, Array(actions + doubtful).fill("2026-W46"), "row items carry the week (§6.2); the contradiction stays in the session");
  const fm = await frontmatter(root, REPORT);
  assert.deepEqual([fm.type, fm.view_kind, fm.week, fm.coverage, fm.counts], ["view", "weekly_review", "2026-W46", "complete", selection.counts]);
  assert.equal(fm.title, "Weekly review · 9–15 Nov 2026");
  assert.equal(fm.generated_from.some((id: string) => id.startsWith("prp-")), false, "the proposals it links are not its sources");

  const lines = await weeklyLines(root);
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /^- 2026-11-09T08:00:00Z weekly - "" mode=unattended week=2026-W46 coverage=complete actions=5 doubtful=1 cleaned=0 targets=1 queued=1 changes=4 failed=0 published=no notes_read=3 seconds=60$/);

  const saved = await state(root);
  assert.deepEqual(saved.last_success, { week: "2026-W46", report: data.id, covered_to: NOW, covered_on_to: [], coverage: "complete" });
  assert.deepEqual(saved.weeks["2026-W46"].items, selection.items.map((item: any) => item.key));
  assert.equal(saved.weeks["2026-W46"].path, REPORT);
  assert.deepEqual(Object.keys(saved.weeks["2026-W46"].row).sort(), ["A1", "A2", "A3", "A4", "A5", "C1"]);
  assert.deepEqual(saved.queued.map((entry: any) => entry.key), selection.queued.map((entry: any) => entry.key));
  const lint = await brain(["lint", "--brain", root, "--json"]);
  const ours = lint.json.data.issues.filter((issue: any) => issue.severity === "error" && /^(reports|_weekly|_proposals)\//.test(issue.path));
  assert.deepEqual(ours, [], "the files the run wrote lint clean (the synthetic fixtures are not the point here)");
});

test("quiet: a first run with nothing to say, and a week where every finding was already shown, write nothing", async (context) => {
  const empty = await world(context, []);
  const before = await tree(empty);
  const first = await plan(empty, snapshot({ as_of: NOW }), NOW);
  assert.equal(first.code, 0, first.stdout);
  assert.equal(first.json.data.quiet, true);
  assert.deepEqual(await tree(empty), before);

  const root = await busy(context);
  const tasks = [task(2, "Book the venue", { status: "Waiting On", projects: [P(2)] })];
  const week1 = await runWeek(root, busySnapshot(NOW, { tasks }), NOW, { judge });
  assert.equal(week1.record!.code, 0, week1.record!.stdout);
  for (const name of await proposalFiles(root)) {
    const decided = await decide(root, (await frontmatter(root, `_proposals/${name}`)).id, "reject", "2026-11-10T09:00:00Z");
    assert.equal(decided.code, 0, decided.stdout);
  }
  const snapshotBefore = await tree(root);
  const week2 = await plan(root, busySnapshot(NEXT, { tasks }), NEXT);
  assert.equal(week2.code, 0, week2.stdout);
  assert.equal(week2.json.data.quiet, true, JSON.stringify({ changes: week2.json.data.changes, clusters: week2.json.data.clusters, findings: week2.json.data.findings?.filter((finding: any) => finding.repetition.show) }));
  assert.deepEqual(await tree(root), snapshotBefore, "no file, state or log line");
  assert.equal((await weeklyLines(root)).length, 1);
});

let inputs = 0;
async function inputFile(root: string, value: unknown): Promise<string> {
  const path = join(root, "..", `decide-${inputs += 1}.json`);
  await writeFile(path, JSON.stringify(value));
  return path;
}

test("same-week rerun: unchanged is quiet; with a new change it rewrites the same file in place, with no duplicate item and the counts kept", async (context) => {
  const root = await busy(context);
  const week1 = await runWeek(root, busySnapshot(), NOW, { judge });
  assert.equal(week1.record!.code, 0, week1.record!.stdout);
  const first = await frontmatter(root, REPORT);
  const proposalsBefore = await proposalFiles(root);
  const labels = (await state(root)).weeks["2026-W46"].row;

  const later = "2026-11-09T10:00:00Z";
  const unchanged = await tree(root);
  const rerun = await plan(root, busySnapshot(later), later);
  assert.equal(rerun.json.data.quiet, true, "the same inputs as this week's report");
  assert.deepEqual(await tree(root), unchanged);

  await writeFile(join(root, "knowledge/decisions/dec-6r2w8k4m.md"), "---\nid: dec-6r2w8k4m\ntype: decision\ntitle: Move the Harbor demo to Friday\nsummary: Synthetic.\nlifecycle: reviewed\ndate: 2026-11-09\ncreated: 2026-11-09\nupdated: 2026-11-09\n---\n");
  const week1b = await runWeek(root, busySnapshot(later), later, { judge });
  assert.equal(week1b.plan.json.data.quiet, false);
  assert.equal(week1b.record!.code, 0, week1b.record!.stdout);
  assert.equal(week1b.record!.json.data.path, REPORT, "the same file");
  assert.equal(week1b.record!.json.data.id, first.id, "the same id");
  assert.deepEqual(await proposalFiles(root), proposalsBefore, "no new proposal");
  const again = week1b.select!.json.data;
  assert.deepEqual(again.items.map((item: any) => [item.key, item.because, item.write]), week1.select!.json.data.items.map((item: any) => [item.key, "this_week", false]));
  assert.deepEqual(again.counts, week1.select!.json.data.counts, "the week's counts are kept, not doubled");
  const fm = await frontmatter(root, REPORT);
  assert.deepEqual([fm.window.from, fm.window.to, fm.created], [first.window.from, later, first.created]);
  assert.ok((await readText(root, REPORT)).includes("Move the Harbor demo to Friday"));
  assert.equal((await readText(root, REPORT)).match(/## Clean-up/g)!.length, 1);
  assert.deepEqual((await state(root)).weeks["2026-W46"].row, labels, "each label keeps its proposal and base");
  assert.equal((await weeklyLines(root)).length, 2);
});

test("repeated finding: shown ones are counted, not items; new evidence and a newly overdue task are items again; a dismissed and a rejected one stay out", async (context) => {
  const root = await busy(context);
  const week1 = await runWeek(root, busySnapshot(), NOW, { judge });
  assert.equal(week1.record!.code, 0, week1.record!.stdout);
  assert.deepEqual(week1.select!.json.data.items.map((item: any) => item.key), [`contradiction:${LENA}:role`, `project_stalled:${SIGNAGE}`, `area_empty:${GARDEN}`]);

  const stalledRow = (await proposalFiles(root)).find((name) => name.includes("pinecrest"))!;
  const id = (await frontmatter(root, `_proposals/${stalledRow}`)).id;
  const rejected = await decide(root, id, "reject", "2026-11-10T09:00:00Z");
  assert.equal(rejected.code, 0, rejected.stdout);
  assert.equal((await brain(["assistant", "dismiss", "--brain", root, "--json", "--now", "2026-11-10T09:00:00Z", "--input", await inputFile(root, { dismissals: [{ key: `area_empty:${GARDEN}`, reason: "keeping it for spring" }] })])).code, 0);

  const tasks = [
    task(1, "Send the logo proposals", { due: "2026-11-02", projects: [P(1)] }),
    task(2, "Book the venue", { status: "Waiting On", projects: [P(2)] }),
    task(3, "Draft the Harbor brief", { due: "2026-11-12", created: "2026-11-06T09:00:00Z", projects: [P(2)] }),
  ];
  const week2 = await runWeek(root, busySnapshot(NEXT, { tasks }), NEXT, { judge });
  assert.equal(week2.record!.code, 0, week2.record!.stdout);
  const items = week2.select!.json.data.items;
  const byKey = Object.fromEntries(items.map((item: any) => [item.key, item]));
  const shownAgain = Object.fromEntries(week2.plan.json.data.findings.map((finding: any) => [finding.key, finding.repetition.because]));
  assert.equal(shownAgain[`task_overdue:notion:c0000000-0000-4000-8000-000000000001`], "evidence");
  assert.equal(shownAgain[`task_overdue:notion:c0000000-0000-4000-8000-000000000003`], "new");
  assert.match(section(await readText(root, "reports/2026-11-16-weekly-review.md"), "Your week"), /\*\*Focus first\*\*\n1\. (Send the logo proposals|Draft the Harbor brief): /);
  const contradiction = byKey[`contradiction:${LENA}:role`];
  assert.deepEqual([contradiction?.because, contradiction?.write, contradiction?.part], ["critical", false, "T"]);
  assert.match(contradiction.proposal, /^prp-/);
  assert.equal(byKey[`project_stalled:${SIGNAGE}`], undefined, "rejected: held 30 days");
  assert.equal(byKey[`area_empty:${GARDEN}`], undefined, "dismissed");
  assert.equal(week2.select!.json.data.queued.some((entry: any) => [`project_stalled:${SIGNAGE}`, `area_empty:${GARDEN}`].includes(entry.key)), false);
  assert.ok(await readFile(join(root, "reports/2026-11-16-weekly-review.md"), "utf8"));
});

test("missed week: four weeks since the last review, the 6 most consequential changes, the rest counted", async (context) => {
  const decisions = Array.from({ length: 10 }, (_, index) => {
    const date = `2026-11-${String(16 + index).padStart(2, "0")}`;
    return note({ id: `dec-${"abcdefghjk"[index]}${"2m4n6p8q".slice(0, 7)}`, type: "decision", title: `Synthetic decision ${index + 1}`, created: date, date });
  });
  const root = await busy(context);
  const week1 = await runWeek(root, busySnapshot(), NOW, { judge });
  assert.equal(week1.record!.code, 0, week1.record!.stdout);
  for (const spec of decisions) {
    const { path, ...attributes } = spec;
    const { stringify } = await import("yaml");
    await writeFile(join(root, path), `---\n${stringify(attributes, { lineWidth: 0, flowCollectionPadding: false })}---\n`);
  }
  const later = "2026-12-07T08:00:00Z";
  const week5 = await runWeek(root, busySnapshot(later), later, { judge });
  assert.equal(week5.record!.code, 0, week5.record!.stdout);
  const planned = week5.plan.json.data;
  assert.equal(planned.window.from, NOW, "from the last success");
  assert.equal(planned.changes.filter((change: any) => change.bullet).length, 6);
  const body = await readText(root, "reports/2026-12-07-weekly-review.md");
  assert.match(body, /\n28 days since the last review\. Covered: 10 changes from 0 meetings and 0 sources\. 4 not shown: 4 decided\./);
  assert.equal(section(body, "Your week").split("**Highlights**\n")[1]!.split("\n\n")[0]!.trim().split("\n").length, 6);
  assert.match(body, new RegExp(`Covered: ${planned.changes.length} changes`));
  assert.match(body, new RegExp(`${planned.changes.length - 6} not shown`));
});

test("partial: clusters beyond the budget are omitted honestly, the limits hold, and next week judges them first", async (context) => {
  const ivo = note({ id: "per-8d4f2j6k", type: "person", title: "Ivo Brand", updated: "2026-09-01", facts: { role: "Engineer" } });
  const root = await busy(context, { notes: [ivo] });
  await bodies(root, {
    "knowledge/meetings/mtg-8c4n2p7w.md": "Ivo Brand now leads the backend.",
    "knowledge/meetings/mtg-5t2k9w4h.md": "Ivo Brand reviewed the API.",
  });
  await configure(root, (config) => { config.settings = { ...config.settings, weekly: { max_judged: 1 } }; });
  const week1 = await runWeek(root, busySnapshot(), NOW, { judge });
  assert.equal(week1.record!.code, 0, week1.record!.stdout);
  const planned = week1.plan.json.data;
  assert.equal(planned.clusters.length, 1);
  assert.equal(planned.clusters_left.length, 1);
  const left = planned.clusters_left[0];
  const selection = week1.select!.json.data;
  assert.equal(selection.coverage, "partial");
  assert.deepEqual(selection.omitted.clusters, [left]);
  const fm = await frontmatter(root, REPORT);
  assert.deepEqual([fm.coverage, fm.omitted.clusters], ["partial", 1]);
  assert.deepEqual(selection.omitted.why, { cap: 1, time: 0, money: 0 });
  assert.equal(week1.record!.json.data.partial, "Partial: 1 check not done (over the run's limit of 1); they come first next week.");
  assert.ok((await readText(root, REPORT)).includes(week1.record!.json.data.partial));
  assert.ok(selection.counts.actions <= 5 && selection.counts.doubtful <= 10 && selection.counts.targets <= 5);
  assert.deepEqual((await state(root)).carry.clusters, [left]);

  const week2 = await plan(root, busySnapshot(NEXT), NEXT);
  assert.equal(week2.json.data.clusters[0]?.key, left, "the omitted cluster is judged first next week");
});

test("the boundary day: a change dated on the last review's day is reported once, and one added after it is not missed", async (context) => {
  const covered = note({ id: "dec-4h7k2m9p", type: "decision", title: "Pick the Harbor colours", created: "2026-11-09", date: "2026-11-09" });
  const root = await busy(context, { notes: [covered] });
  const week1 = await runWeek(root, busySnapshot(), NOW, { judge });
  assert.equal(week1.record!.code, 0, week1.record!.stdout);
  assert.ok(week1.plan.json.data.changes.some((change: any) => change.key === "decided:dec-4h7k2m9p"));
  assert.deepEqual((await state(root)).last_success.covered_on_to, ["decided:dec-4h7k2m9p"]);
  await writeFile(join(root, "knowledge/decisions/dec-9q3t6w2y.md"), "---\nid: dec-9q3t6w2y\ntype: decision\ntitle: Hire a second tester\nsummary: Synthetic.\nlifecycle: reviewed\ndate: 2026-11-09\ncreated: 2026-11-09\nupdated: 2026-11-09\n---\n");
  const week2 = await plan(root, busySnapshot(NEXT), NEXT);
  const keys = week2.json.data.changes.map((change: any) => change.key);
  assert.equal(keys.includes("decided:dec-4h7k2m9p"), false, "not checked twice");
  assert.equal(keys.includes("decided:dec-9q3t6w2y"), true, "not missed");
});

test("record checks the shape: a highlight without its label, a dead link, too many words, too many highlights, and an unattended publish without settings.publish auto write nothing", async (context) => {
  const root = await busy(context);
  const prepared = await prepare(root, busySnapshot(), NOW, { judge });
  const before = await tree(root);
  const base = { input_hash: prepared.plan.json.data.input_hash, proposals: prepared.proposals, in_short: "One decision this week.", focus_first: ["- No overdue, stalled or blocked work."], cleaned: [], mode: "attended", publish: false, failures: [], notes_read: 1, seconds: 5 };
  const ok = "- **Decided:** Launch Harbor app in March ([decision](../knowledge/decisions/dec-2p9f6h1r.md), 4 Nov).";

  const noLabel = await record(root, { ...base, highlights: ["- Launch Harbor app in March ([decision](../knowledge/decisions/dec-2p9f6h1r.md), 4 Nov)."] }, NOW);
  assert.equal(noLabel.json.error.code, "INPUT_INVALID");
  const dead = await record(root, { ...base, highlights: ["- **Decided:** Launch Harbor app in March ([decision](../knowledge/decisions/dec-0000zzzz.md), 4 Nov)."] }, NOW);
  assert.equal(dead.json.error.code, "INPUT_INVALID", dead.stdout);
  assert.match(dead.json.error.message, /dec-0000zzzz/);
  const tooMany = await record(root, { ...base, highlights: Array.from({ length: 7 }, () => ok) }, NOW);
  assert.equal(tooMany.json.error.code, "INPUT_INVALID", tooMany.stdout);
  const long = await record(root, { ...base, highlights: [ok, ...Array.from({ length: 5 }, () => `- **Open:** ${"word ".repeat(90).trim()} ([q](../knowledge/questions/que-7h3m9q2c.md), 5 Nov).`)] }, NOW);
  assert.equal(long.json.error.code, "WEEKLY_TOO_LONG", long.stdout);
  assert.equal(long.code, 4);
  const notCleaned = await record(root, { ...base, highlights: [ok], cleaned: [{ proposal: prepared.proposals[0]!.proposal, tidy: "pair_half", title: "Add the pair", commit: "op-00000000" }] }, NOW);
  assert.equal(notCleaned.json.error.code, "INPUT_INVALID", notCleaned.stdout);
  const { input_hash: _hash, ...embeddedBase } = base;
  const otherPlan = await record(root, { ...embeddedBase, plan: prepared.plan.json.data, selection: { ...prepared.select!.json.data, input_hash: `sha256:${"0".repeat(64)}` }, highlights: [ok] }, NOW);
  assert.equal(otherPlan.json.error.code, "INPUT_INVALID", otherPlan.stdout);
  assert.ok(otherPlan.json.error.details.some((detail: any) => detail.pointer === "/selection/input_hash"), JSON.stringify(otherPlan.json.error.details));
  const asked = await record(root, { ...base, highlights: [ok], mode: "unattended", publish: true }, NOW);
  assert.equal(asked.json.error.code, "INPUT_INVALID", asked.stdout);
  assert.ok(asked.json.error.details.some((detail: any) => detail.pointer === "/publish" && /settings\.publish/.test(detail.message)), JSON.stringify(asked.json.error.details));
  await configure(root, (config) => { config.settings = { ...config.settings, publish: "ask" }; });
  const askedExplicitly = await record(root, { ...base, highlights: [ok], mode: "unattended", publish: true }, NOW);
  assert.equal(askedExplicitly.json.error.code, "INPUT_INVALID", askedExplicitly.stdout);
  const brainJson = (lines: string[]) => lines.filter((line) => !line.startsWith("brain.json "));
  assert.deepEqual(brainJson(await tree(root)), brainJson(before), "nothing written");
});

test("Notion not read: the header says brain only, and the run is not quiet", async (context) => {
  const root = await busy(context);
  const snap = { as_of: NOW, notion: "unreachable", repos: [] };
  const week = await runWeek(root, snap, NOW, { judge });
  assert.equal(week.plan.json.data.quiet, false);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  assert.match(await readText(root, REPORT), /\nWeek of 9 Nov 2026 · first review, last 7 days · Notion not read: brain only\n/);
});

test("a failed scheduled run is the header's line 3", async (context) => {
  const root = await busy(context);
  await configure(root, (config) => {
    config.settings = { ...(config.settings ?? {}), schedule: { runner: "system", agent: "claude", model: "claude-sonnet-5-5", catch_up: { at: ["07:30"] }, weekly_review: "off" } };
  });
  await mkdir(join(root, "_runs"), { recursive: true });
  await writeFile(join(root, "_runs", "catch-up.json"), JSON.stringify({ version: 1, job: "catch-up", bound: { since: "2026-11-05T00:00:00Z", slot: { at: ["07:30"], days: null } }, dismissed_to: null, runs: [{ id: "run-a1b2c3d4", slot: "2026-11-07T06:30:00Z", started: "2026-11-07T06:30:05Z", ended: "2026-11-07T08:30:05Z", outcome: "failed", reason: "timeout" }] }));
  const week = await runWeek(root, busySnapshot(), NOW, { judge });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const header = (await readText(root, REPORT)).split("\n## ")[0]!.split("\n").filter((line) => line !== "" && !line.startsWith("---") && !line.startsWith("#"));
  const line3 = header.find((line) => line.startsWith("Scheduled runs: "));
  assert.ok(line3 !== undefined, header.join("\n"));
  assert.match(line3!, /^Scheduled runs: the catch-up at .+ ran out of time\.$/);
  assert.equal(header.indexOf(line3!), header.findIndex((line) => line.startsWith("Covered: ")) + 1, "line 3 follows the two header lines");
  assert.match(header.at(-1)!, /^Key layer: \d+ Areas?, \d+ projects?, \d+ (person|people), \d+ rules?, \d+ memor(y|ies)(; .+: say "show my key layer")?\.$/);
});

test("runProblemLine orders sign-in, problems and missed runs, keeps three parts and counts the rest; withRunSlot only marks the scheduled job's line", () => {
  assert.equal(runProblemLine([{ key: "backlog", message: "Backlog growing." }]), null);
  const line = runProblemLine([
    { key: "run-missed:catch-up", message: "The catch-up didn't run on Sat 21 Nov at 07:30: say \"catch up\" to run it now, or \"skip it\"." },
    { key: "repo-not-found:x", message: "Not a run." },
    { key: "run-problem:weekly-review", message: "The weekly review at Mon 16 Nov 08:00 ran out of time." },
    { key: "agent-sign-in", message: "Scheduled runs can't sign in to Codex: run codex login." },
    { key: "run-missed:weekly-review", message: "The weekly review didn't run on Mon 23 Nov at 08:00." },
  ]);
  assert.equal(line, "Scheduled runs: scheduled runs can't sign in to Codex: run codex login; the weekly review at Mon 16 Nov 08:00 ran out of time; the catch-up didn't run on Sat 21 Nov at 07:30: say \"catch up\" to run it now, or \"skip it\"; and 1 more.");

  const slot = "2026-11-21T06:30:00Z";
  const env = { UB_RUN_JOB: "weekly-review", UB_RUN_SLOT: slot };
  const pairs = [["mode", "unattended"], ["proposals", 2]] as const;
  assert.deepEqual(withRunSlot("weekly", pairs, env), [["mode", "unattended"], ["proposals", 2], ["slot", slot]]);
  assert.deepEqual(withRunSlot("catch-up", pairs, env), [...pairs], "another job's slot is not this line's");
  assert.deepEqual(withRunSlot("weekly", [["mode", "attended"]], env), [["mode", "attended"]]);
  assert.deepEqual(withRunSlot("weekly", pairs, { ...env, UB_RUN_SLOT: "monday" }), [...pairs]);
  assert.deepEqual(withRunSlot("ingest", pairs, env), [...pairs]);
});

test("a damaged state file fails plan with WEEKLY_STATE_UNREADABLE, and lint names it", async (context) => {
  const root = await busy(context);
  assert.equal((await runWeek(root, busySnapshot(), NOW, { judge })).record!.code, 0);
  const saved = await state(root);
  saved.shown.push(saved.shown[0]);
  await writeFile(join(root, STATE), JSON.stringify(saved));
  const planned = await plan(root, busySnapshot(NEXT), NEXT);
  assert.equal(planned.json.error.code, "WEEKLY_STATE_UNREADABLE");
  assert.equal(planned.code, 5);
  const lint = await brain(["lint", "--brain", root, "--json"]);
  assert.ok(lint.json.data.issues.some((issue: any) => issue.rule === "weekly-state" && issue.path === STATE && /repeats the key/.test(issue.message)), JSON.stringify(lint.json.data.issues));
});

const INBOX = "a1000000-0000-4000-8000-00000000000c";
const PAGE = "6c5d4e3f-2a1b-4c0d-9e8f-7a6b5c4d3e2f";
const IN_SESSION = "decide in Claude Code or Codex: *what needs my decision*";
const renderIds = async (root: string, id: string, now = NOW) => (await brain(["sync", "render", "--ids", id, "--brain", root, "--json", "--now", now])).json.data;
const renderChanged = async (root: string, now = NOW) => (await brain(["sync", "render", "--changed", "--brain", root, "--json", "--now", now])).json.data;
const recordPage = async (root: string, id: string, published: unknown, now = NOW) => brain(["sync", "record", "--brain", root, "--json", "--now", now, "--input", await inputFile(root, { records: [{ id, notion: PAGE, synced_at: now, published }] })]);

async function inboxOnly(context: TestContext): Promise<string> {
  const root = await busy(context);
  await configure(root, (config) => {
    config.notion.databases = { ...config.notion.databases, inbox: INBOX };
    config.modules = { ...config.modules, documents: false, reports: false };
    config.settings = { ...config.settings, publish: "auto" };
  });
  return root;
}

test("publishing: a busy week is one Inbox row, Kind Weekly, with Documents and Reports off; its decision lines point to the session, never to a Review row", async (context) => {
  const root = await inboxOnly(context);
  const week = await runWeek(root, busySnapshot(), NOW, { judge, mode: "unattended", publish: true });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  assert.match((await weeklyLines(root))[0]!, / published=yes /);
  const id = week.record!.json.data.id;

  const rendered = await renderIds(root, id);
  assert.deepEqual([rendered.errors, rendered.skipped, rendered.items.length], [[], [], 1]);
  const first = rendered.items[0];
  assert.deepEqual([first.database, first.database_id, first.action, first.page_id], ["inbox", INBOX, "create", null]);
  assert.deepEqual(first.properties, {
    Name: { type: "title", value: "Week of 9 Nov 2026" },
    Kind: { type: "select", value: "Weekly" },
    "Brain Status": { type: "select", value: "New" },
    "Brain ID": { type: "rich_text", value: id },
  });
  assert.match(first.body, /^- \[ \] A1 · Set Pinecrest signage On Hold \(.+\)\n\tYour note:$/m);
  assert.match(first.body, /^- \[ \] C1 · Archive Garden · recommended: yes\n\t<details>\n\t<summary>Show the change<\/summary>\n\t\tArchived: no → yes\n\t<\/details>\n\tYour note:$/m);
  assert.match(first.body, /^\*\*Waiting for you:\*\* 1 decision waits in the session: say \*what needs my decision\* in Claude Code or Codex\.$/m);
  assert.equal(/_proposals\/|Review/.test(first.body), false, "no brain path and no Review row in Notion");
  assert.match(await readText(root, REPORT), /^- \[ \] C1 · .+ · \[Show the change\]\(\.\.\/_proposals\/[^)]+\)$/m, "in Git, the item links its proposal file");

  const changed = await renderChanged(root);
  assert.deepEqual(changed.items.filter((item: any) => item.id === id).map((item: any) => [item.database, item.action]), [["inbox", "create"]]);
  assert.equal(changed.items.some((item: any) => item.database === "documents"), false);

  assert.equal((await recordPage(root, id, first.published)).code, 0);
  assert.equal((await renderChanged(root)).items.some((item: any) => item.id === id), false, "nothing changed since the publish");
  const planned = await brain(["sync", "plan", "--brain", root, "--json", "--input", await inputFile(root, { as_of: NOW, rows: [{ database: "inbox", page_id: PAGE, last_edited: NOW, properties: { "Brain ID": id, "Document asked": true } }] })]);
  assert.equal(planned.code, 0, planned.stdout);
  const data = planned.json.data;
  assert.deepEqual([data.create, data.updates, data.corrections, data.conflicts, data.document_requests], [[], [], [], [], []]);
  assert.deepEqual(data.ignored.map((entry: any) => [entry.brain_id, entry.reason]), [[id, "MODULE_OFF"]], "Document asked follows the Documents module");
});

test("publishing: a same-week rerun updates the week's Inbox row in place, and the row turns Done after its last decision", async (context) => {
  const root = await inboxOnly(context);
  const week = await runWeek(root, busySnapshot(), NOW, { judge, mode: "unattended", publish: true });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const id = week.record!.json.data.id;
  const first = (await renderIds(root, id)).items[0];
  assert.equal((await recordPage(root, id, first.published)).code, 0);

  const later = "2026-11-09T10:00:00Z";
  await writeFile(join(root, "knowledge/decisions/dec-6r2w8k4m.md"), "---\nid: dec-6r2w8k4m\ntype: decision\ntitle: Move the Harbor demo to Friday\nsummary: Synthetic.\nlifecycle: reviewed\ndate: 2026-11-09\ncreated: 2026-11-09\nupdated: 2026-11-09\n---\n");
  const rerun = await runWeek(root, busySnapshot(later), later, { judge, mode: "unattended", publish: true });
  assert.equal(rerun.record!.code, 0, rerun.record!.stdout);
  assert.equal(rerun.record!.json.data.id, id);
  const blind = await renderChanged(root, later);
  assert.deepEqual([blind.items.some((item: any) => item.id === id), blind.skipped.filter((entry: any) => entry.id === id).map((entry: any) => entry.reason)], [false, ["ROW_STATE_REQUIRED"]]);
  const rowState = await inputFile(root, [{ page: PAGE, items: [{ label: "A1", ticked: true, note: "" }, { label: "C1", ticked: false, note: "Keep it for spring" }] }]);
  const updated = (await brain(["sync", "render", "--changed", "--row-state", rowState, "--brain", root, "--json", "--now", later])).json.data.items.filter((item: any) => item.id === id);
  assert.equal(updated.length, 1, "one row for the week");
  assert.deepEqual([updated[0].database, updated[0].action, updated[0].page_id], ["inbox", "update", PAGE]);
  assert.match(updated[0].body, /Move the Harbor demo to Friday/, "the new report goes out");
  assert.match(updated[0].body, /^- \[x\] A1 · /m, "the tick is kept");
  assert.match(updated[0].body, /^\tYour note: Keep it for spring$/m, "the note is kept");
  assert.deepEqual(Object.keys(updated[0].properties).sort(), ["Last Synced"], "Name, Kind, Brain Status and Brain ID are unchanged");
  assert.equal((await recordPage(root, id, updated[0].published, later)).code, 0);

  const ids = Object.entries((await state(root)).weeks["2026-W46"].row).filter(([label]) => !label.startsWith("U")).map(([, slot]: [string, any]) => slot.proposal as string);
  assert.equal(ids.length, 2, JSON.stringify(ids));
  for (const [index, proposal] of ids.entries()) {
    const decided = await decide(root, proposal, "reject", "2026-11-10T09:00:00Z");
    assert.equal(decided.code, 0, decided.stdout);
    const row = (await renderChanged(root, "2026-11-10T09:30:00Z")).items.filter((item: any) => item.id === id);
    if (index < ids.length - 1) { assert.deepEqual(row, [], "still New while an item waits"); continue; }
    assert.equal(row.length, 1);
    assert.deepEqual([row[0].action, row[0].properties["Brain Status"], row[0].body], ["update", { type: "select", value: "Done" }, null]);
  }
});

test("publishing: a week whose decisions are already terminal at its first publish arrives Done", async (context) => {
  const root = await inboxOnly(context);
  const week = await runWeek(root, busySnapshot(), NOW, { judge, mode: "unattended", publish: true });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  for (const [, slot] of Object.entries((await state(root)).weeks["2026-W46"].row) as Array<[string, any]>) assert.equal((await decide(root, slot.proposal, "reject", "2026-11-09T09:00:00Z")).code, 0);
  const first = (await renderIds(root, week.record!.json.data.id)).items[0];
  assert.deepEqual([first.action, first.properties["Brain Status"]], ["create", { type: "select", value: "Done" }]);
});

test("publishing: a weekly review kept as a 0.15.x Documents row is history, never rendered again", async (context) => {
  const root = await inboxOnly(context);
  await configure(root, (config) => { config.modules = { ...config.modules, documents: true, reports: true }; config.notion.databases = { ...config.notion.databases, documents: "a1000000-0000-4000-8000-00000000000d" }; });
  const week = await runWeek(root, busySnapshot(), NOW, { judge, mode: "unattended", publish: true });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const id = week.record!.json.data.id;
  assert.equal((await recordPage(root, id, { Name: "Weekly review · 9–15 Nov 2026", Origin: "Report", "Brain ID": id, "@content": "sha256:old" })).code, 0);
  assert.equal((await renderChanged(root)).items.some((item: any) => item.id === id), false, "--changed leaves it out silently");
  const named = await renderIds(root, id);
  assert.deepEqual([named.items, named.errors, named.skipped], [[], [], [{ id, reason: "HISTORY" }]]);
});

test("status: unattended.weekly from the log line and the attempt marker, weekly_snapshot and settings.weekly", async (context) => {
  const root = await busy(context);
  const none = (await brain(["status", "--brain", root, "--json"])).json.data;
  assert.equal(none.unattended.weekly, null);
  assert.deepEqual(none.settings.weekly, { minutes: 10, max_judged: 30, max_usd: 6, schedule: "off" });
  assert.match(none.weekly_snapshot, /[\\/]\.ultimate-brain[\\/]weekly[\\/]brain-[0-9a-f]{8}\.json$/);
  assert.equal(none.weekly_snapshot.startsWith("~"), false, "the expanded home path");

  assert.equal((await runWeek(root, busySnapshot(), NOW, { judge })).record!.code, 0);
  await writeFile(join(root, "_weekly/attempt.json"), JSON.stringify({ week: "2026-W47", started: "2026-11-16T08:00:00Z", mode: "unattended" }));
  const fresh = (await brain(["status", "--brain", root, "--json", "--now", "2026-11-16T09:00:00Z"])).json.data.unattended.weekly;
  assert.deepEqual(fresh, { last: NOW, week: "2026-W46", coverage: "complete", decisions: 2, actions: 1, doubtful: 1, cleaned: 0, failed: 0, failures: [], report: REPORT, unfinished: null });
  const stuck = (await brain(["status", "--brain", root, "--json", "--now", "2026-11-16T10:30:00Z"])).json.data.unattended.weekly;
  assert.deepEqual(stuck.unfinished, { week: "2026-W47", started: "2026-11-16T08:00:00Z", mode: "unattended" });
  assert.match(await readFile(join(root, ".gitignore"), "utf8"), /^_weekly\/attempt\.json$/m, "the marker is never committed");
});

async function scheduleEnv(context: TestContext, platform: string) {
  const root = await mkdtemp(join(tmpdir(), "weekly-schedule-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  await mkdir(bin);
  for (const name of ["claude", "brain"]) {
    await writeFile(join(bin, name), "#!/bin/sh\n");
    await chmod(join(bin, name), 0o755);
  }
  const agents = join(root, "LaunchAgents");
  return { agents, bin, env: { PATH: bin, UB_LAUNCH_AGENTS_DIR: agents, UB_SCHEDULE_PLATFORM: platform } as NodeJS.ProcessEnv, home: root };
}

async function schedule(dir: string, args: string[], env: NodeJS.ProcessEnv, home: string) {
  const out: string[] = [];
  const code = await runCli(["schedule", ...args, "--brain", dir, "--json"], { io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } }, env, homeDirectory: home });
  return { code, json: JSON.parse(out.join("")) };
}

test("schedule install weekly-review: Monday 08:00 by default, its budget cap kept in settings.weekly.max_usd, the one run-due entry as a plist and as a cron line", { skip: process.platform === "win32" ? "the fake commands are shell scripts; the Windows entries are tested in tests/schedule.test.ts" : false }, async (context) => {
  const root = await busy(context);
  const skill = join(root, ".claude/skills/brain-weekly-review");
  const { env, home, bin } = await scheduleEnv(context, "darwin");
  assert.ok((await readFile(join(skill, "SKILL.md"), "utf8")).includes("name: brain-weekly-review"));

  const installed = await schedule(root, ["install", "weekly-review", "--model", "claude-sonnet-5-5"], env, home);
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  const data = installed.json.data;
  assert.match(data.label, /^eu\.ultimate-brain\.brain-[0-9a-f]{8}\.run-due$/);
  assert.deepEqual([data.times, data.days, data.prompt], [["08:00"], ["mon"], "weekly review unattended"]);
  assert.deepEqual(data.command, [join(bin, "brain"), "run-due", "--brain", await realpath(root)]);
  assert.deepEqual(installed.json.warnings.map((warning: any) => warning.code), ["FOLDER_TRUST"]);
  const status = (await brain(["status", "--brain", root, "--json"])).json.data;
  assert.equal(basename(status.weekly_snapshot), `${data.label.split(".")[2]}.json`);

  const capped = await schedule(root, ["install", "weekly-review", "--model", "claude-sonnet-5-5", "--max-budget-usd", "1.5", "--at", "07:30", "--days", "sun"], env, home);
  assert.equal(capped.code, 0, JSON.stringify(capped.json));
  const config = JSON.parse(await readFile(join(root, "brain.json"), "utf8"));
  assert.deepEqual([config.settings.weekly.max_usd, config.settings.schedule.weekly_review], [1.5, { at: ["07:30"], days: ["sun"] }]);
  assert.equal((await schedule(root, ["install", "catch-up", "--model", "claude-sonnet-5-5", "--max-budget-usd", "2"], env, home)).code, 0);
  const ceilings = JSON.parse(await readFile(join(root, "brain.json"), "utf8")).settings;
  assert.deepEqual([ceilings.unattended.max_usd, ceilings.weekly.max_usd], [2, 1.5]);
  assert.equal((await schedule(root, ["install", "weekly-review", "--model", "claude-sonnet-5-5", "--max-budget-usd", "0"], env, home)).json.error.code, "USAGE");

  const linux = await scheduleEnv(context, "linux");
  const cron = await schedule(root, ["install", "weekly-review", "--model", "claude-sonnet-5-5"], linux.env, linux.home);
  assert.equal(cron.code, 0, JSON.stringify(cron.json));
  assert.deepEqual(cron.json.warnings.map((warning: any) => warning.code), ["FOLDER_TRUST"]);
  assert.match(cron.json.data.cron[0], /^\*\/15 \* \* \* \* mkdir -p .+ 'run-due' '--brain' .+ >> "\$HOME\/\.ultimate-brain\/logs\/eu\.ultimate-brain\..+\.run-due\.log" 2>&1$/);
});

test("upgrade adds the attempt marker and the run log to an older brain's .gitignore, once", async (context) => {
  const root = await world(context, []);
  const ignore = join(root, ".gitignore");
  const shipped = await readFile(ignore, "utf8");
  assert.match(shipped, /^_runs\/$/m, "a new brain ignores the run log");
  await writeFile(ignore, shipped.replace(/^_weekly\/attempt\.json\n/m, "").replace(/# The weekly review.*\n/, "").replace(/^_runs\/\n/m, "").replace(/# the local run log.*\n/, ""));
  const run = await brain(["upgrade", "--brain", root, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  assert.ok(run.json.data.files.some((entry: any) => entry.path === ".gitignore" && entry.action === "updated"), JSON.stringify(run.json.data.files));
  assert.match(await readFile(ignore, "utf8"), /^_weekly\/attempt\.json$/m);
  assert.match(await readFile(ignore, "utf8"), /^_runs\/$/m);
  const again = await brain(["upgrade", "--brain", root, "--json"]);
  assert.equal(again.json.data.files.some((entry: any) => entry.path === ".gitignore"), false);
});

test("the hand-off files: plan prints a summary and saves the plan beside the snapshot; select and record go by input_hash; record removes them", async (context) => {
  const root = await busy(context);
  const folder = join(homeOf(root), ".ultimate-brain", "weekly");
  const planned = await plan(root, busySnapshot(), NOW);
  const summary = planned.summary;
  assert.deepEqual(Object.keys(summary).sort(), ["as_of", "counts", "file", "input_hash", "local_date", "notion", "quiet", "report", "week", "window"]);
  assert.equal(planned.stdout.includes('"clusters":['), false, "the plan itself is not printed");
  assert.equal(dirname(summary.file), folder, "beside the snapshot, outside the brain");
  assert.equal(summary.file.startsWith(`${root}/`), false);
  assert.deepEqual(summary.counts, { changes: 4, findings: planned.json.data.findings.length, findings_shown: planned.json.data.findings.filter((finding: any) => finding.repetition.show).length, clusters: 1, clusters_left: 0, corrections: 0, pending: 0, earlier_open: 0, cleanup: 0, done: 0, carry: 0 });
  const status = (await brain(["status", "--brain", root, "--json"], homeOf(root))).json.data;
  assert.equal(summary.file, status.weekly_snapshot.replace(/\.json$/, ".plan.json"));

  const quotes = await handedOver(root, planned.json.data.clusters);
  const judged = { clusters: [`overtaken:${LENA}`], quotes, findings: [], corrections: [] };
  const stale = await select(root, { input_hash: `sha256:${"0".repeat(64)}`, judged }, NOW);
  assert.equal(stale.json.error.code, "INPUT_INVALID");
  assert.match(stale.json.error.message, /another plan/);
  const embedded = await select(root, { plan: planned.json.data, judged }, NOW);
  assert.equal(embedded.code, 0, "embedding the plan still works");
  const selected = await select(root, { input_hash: summary.input_hash, judged }, NOW);
  assert.equal(selected.code, 0, selected.stdout);
  const selectionFile = join(folder, basename(summary.file).replace(".plan.json", ".selection.json"));
  assert.deepEqual(JSON.parse(await readFile(selectionFile, "utf8")), selected.json.data);
  assert.equal(selected.json.data.input_hash, summary.input_hash);

  await plan(root, busySnapshot(), NOW);
  await assert.rejects(readFile(selectionFile));
  const noSelection = await record(root, { input_hash: summary.input_hash, proposals: [], in_short: "Nothing new in your notes this week.", highlights: ["- Nothing new this week."], focus_first: ["- No overdue, stalled or blocked work."], cleaned: [], mode: "attended", publish: false, failures: [], notes_read: 0, seconds: 1 }, NOW);
  assert.equal(noSelection.json.error.code, "INPUT_INVALID");
  assert.match(noSelection.json.error.message, /no saved selection/);

  const week = await runWeek(root, busySnapshot(), NOW, { judge });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  await assert.rejects(readFile(summary.file), "record removes the plan file");
  await assert.rejects(readFile(selectionFile), "and the selection file");
  await assert.rejects(readFile(selectionFile.replace(".selection.", ".evidence.")), "and the evidence file");
  assert.equal((await tree(root)).some((line) => /\.(?:plan|selection|evidence)\.json/.test(line)), false, "never in the brain");

  const quiet = await plan(root, busySnapshot("2026-11-09T09:00:00Z"), "2026-11-09T09:00:00Z");
  assert.deepEqual([quiet.json.data.quiet, quiet.json.data.file], [true, null]);
  await assert.rejects(readFile(summary.file), "a quiet plan writes no file");
});

test("skills you tried to change are named in one line after the waiting line, and make no week of their own (§3.2)", async (context) => {
  const root = await busy(context);
  await recordRefusals(root, ["brain-old"], new Date("2026-10-01T08:00:00Z"));
  await recordRefusals(root, ["brain-catch-up", "brain-ingest", "brain-catch-up"], new Date(NOW));
  const week = await runWeek(root, busySnapshot(), NOW, { judge });
  assert.deepEqual(week.plan.json.data.skill_refusals, [{ skill: "brain-catch-up", count: 2 }, { skill: "brain-ingest", count: 1 }]);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const text = await readText(root, REPORT);
  assert.match(text, /\*\*Waiting for you:\*\*[^\n]*\n\*\*Skills you tried to change:\*\* brain-catch-up \(2 times\), brain-ingest \(once\)\. To keep a change, say \*make brain-catch-up my own\* in Claude Code or Codex\.\n/);

  const quiet = await world(context, []);
  await recordRefusals(quiet, ["brain-ingest"], new Date(NOW));
  assert.equal((await plan(quiet, snapshot({ as_of: NOW }), NOW)).json.data.quiet, true);
});

test("weekly record keeps the checked marks of drafts in the state (CC-666, upkeep §2)", async (context) => {
  const root = await busy(context);
  const mark = { version: `sha256:${"a".repeat(64)}`, evidence: `sha256:${"b".repeat(64)}`, marked_at: "2026-11-08T09:00:00Z" };
  await mkdir(join(root, "_weekly"), { recursive: true });
  await writeFile(join(root, STATE), `${JSON.stringify({ version: 1, last_success: null, weeks: {}, shown: [], queued: [], carry: { clusters: [] }, corrections: { checked_on: null, done_on_date: [], open: [] }, checked: { [LENA]: mark } }, null, 2)}\n`);
  const week = await runWeek(root, busySnapshot(), NOW, { judge });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  assert.deepEqual((await state(root)).checked, { [LENA]: mark });
});

const later = (seconds: number): string => new Date(Date.parse(NOW) + seconds * 1000).toISOString();
async function selectInScheduledRun(root: string, input: unknown, now: string): Promise<any> {
  const path = join(homeOf(root), "scheduled-judged.json");
  await writeFile(path, JSON.stringify(input));
  const out: string[] = [];
  await runCli(["weekly", "select", "--brain", root, "--input", path, "--now", now, "--json"], { io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } }, env: { UB_RUN_JOB: "weekly-review" }, homeDirectory: homeOf(root) });
  return JSON.parse(out.join(""));
}

test("a run judges up to its limit: select refuses to stop at 100 seconds, and names what is left (CC-716)", async (context) => {
  const root = await busy(context);
  const planned = (await plan(root, busySnapshot(), NOW)).json.data;
  assert.ok(planned.clusters.length > 0);
  const none = { input_hash: planned.input_hash, judged: { clusters: [], findings: [], corrections: [] } };
  const early = await select(root, none, later(100));
  assert.equal(early.json.error.code, "INPUT_INVALID");
  assert.match(early.json.error.message, /must be judged before you select \(100 of 600 seconds used since the plan\)/);
  assert.ok(early.json.error.message.includes(planned.clusters[0].key));
  const recorded = await record(root, { input_hash: planned.input_hash, proposals: [], ...prose(planned), cleaned: [], mode: "unattended", publish: false, failures: [], notes_read: 0, seconds: 100 }, later(100));
  assert.match(recorded.json.error.message, /no saved selection/, "nothing was saved to go on with");
  const timed = await select(root, none, later(600));
  assert.deepEqual(timed.json.data.omitted.why, { cap: 0, time: planned.clusters.length, money: 0 });
  const all = await select(root, { ...none, judged: { ...none.judged, clusters: planned.clusters.map((cluster: any) => cluster.key), quotes: await handedOver(root, planned.clusters) } }, later(100));
  assert.deepEqual([all.json.data.coverage, all.json.data.omitted.why], ["complete", { cap: 0, time: 0, money: 0 }]);
});

test("money stops the judging only in a scheduled run, from three quarters of the user's limit (CC-716)", async (context) => {
  const root = await busy(context);
  await configure(root, (config) => { config.settings = { ...config.settings, weekly: { max_usd: 4 } }; });
  const planned = (await plan(root, busySnapshot(), NOW)).json.data;
  const spent = (spent_usd: number) => ({ input_hash: planned.input_hash, judged: { clusters: [], findings: [], corrections: [], spent_usd } });
  assert.match((await select(root, spent(3.5), later(100))).json.error.message, /only for a scheduled weekly review/);
  assert.match((await selectInScheduledRun(root, spent(2.99), later(100))).error.message, /2\.99 USD isn't near the limit of 4/);
  assert.deepEqual((await selectInScheduledRun(root, spent(3), later(100))).data.omitted.why, { cap: 0, time: 0, money: planned.clusters.length });
});

test("the Partial line names each true cause, in both languages (CC-716)", async () => {
  const limit = { max_judged: 3, minutes: 10 };
  const both = { cap: 22, time: 2, money: 0 };
  assert.equal(weeklyTexts.all.en.header.partial(24, both, limit), "Partial: 24 checks not done (22 over the run's limit of 3, 2 because its 10-minute limit had passed); they come first next week.");
  assert.equal(weeklyTexts.all.es.header.partial(24, both, limit), "Parcial: quedaron 24 comprobaciones sin hacer (22 por encima del límite de 3 por revisión, 2 porque se acabó su límite de 10 min); irán primero la próxima semana.");
  assert.equal(weeklyTexts.all.en.header.partial(1, { cap: 0, time: 0, money: 1 }, limit), "Partial: 1 check not done (because its spending limit was near); they come first next week.");
  assert.equal(weeklyTexts.all.es.header.partial(1, { cap: 0, time: 0, money: 1 }, limit), "Parcial: quedó 1 comprobación sin hacer (porque su límite de gasto estaba cerca); irán primero la próxima semana.");
});
