import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { area, areaRow, meeting, note, project, projectRow, snapshot, task, world, type NoteSpec } from "./assistant-world.ts";
import { runCli } from "../src/cli.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { agreeAllNotes, testPackageRoot } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";
import { configure, homeOf, plan, readText, runWeek, withDatabases } from "./weekly-world.ts";

const NOW = "2026-11-09T08:00:00Z";
const NEXT = "2026-11-16T08:00:00Z";
const HEALTH = "area-2m7c4h8n";
const REPORT = "reports/2026-11-09-weekly-review.md";
const STATE = "_weekly/state.json";
const AREA_PAGE = "a0000000-0000-4000-8000-000000000001";
const TASK = "c0000000-0000-4000-8000-000000000051";
const P = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const M = (n: number) => `e0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const goal = (id: string, title: string, extra: Record<string, unknown> = {}): NoteSpec => note({ id, type: "goal", title, path: `goals/${id}.md`, why: "Synthetic.", area: HEALTH, notion_fields: { as_of: "2026-10-01T09:00:00Z", status: "Active", archived: false }, created: "2026-09-01", ...extra });
const question = (id: string, title: string, extra: Record<string, unknown> = {}): NoteSpec => note({ id, type: "question", title, path: `knowledge/questions/${id}.md`, kind: "question", ...extra });

async function base(context: TestContext, notes: NoteSpec[] = [], modules: Record<string, boolean> = {}): Promise<string> {
  const root = await world(context, [area(HEALTH, "Health", { notion: AREA_PAGE }), project("prj-9x4t1b7e", "Pinecrest signage", HEALTH, { notion: P(1) }), ...notes], { modules });
  await configure(root, withDatabases);
  return root;
}

const live = (extra: Record<string, unknown> = {}) => ({ ...snapshot({ as_of: NOW, areas: [areaRow(1, HEALTH, "Health")], projects: [projectRow(1, "prj-9x4t1b7e", "Pinecrest signage")] }), ...extra });

function yourWeek(text: string): string {
  return text.split("## Your week\n")[1]!.split("\n## Clean-up")[0]!;
}

test("Loose ends: Inbox captures left New and meetings with no Area, 7 days or older, one count each with the oldest date", async (context) => {
  const root = await base(context);
  const snap = live({
    inbox_captures: [
      { page_id: M(1), brain_status: "New", created: "2026-10-20T09:00:00Z" },
      { page_id: M(2), brain_status: "New", created: "2026-10-30T09:00:00Z" },
      { page_id: M(3), brain_status: "New", created: "2026-11-07T09:00:00Z" },
      { page_id: M(4), brain_status: "Done", created: "2026-10-01T09:00:00Z" },
    ],
    meetings_to_review: [
      { page_id: M(5), title: "Kickoff", date: "2026-10-28", areas: [] },
      { page_id: M(6), title: "Sync", date: "2026-11-01", areas: [] },
      { page_id: M(7), title: "Review", date: "2026-10-10", areas: [AREA_PAGE] },
    ],
  });
  const week = await runWeek(root, snap, NOW);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const text = yourWeek(await readText(root, REPORT));
  assert.match(text, /\*\*Loose ends\*\*\n- 2 Inbox captures still New since 20 Oct\.\n- 2 meetings with no Area still waiting for Ready since 28 Oct\./);
});

test("Loose ends: nothing stuck, only meetings with an Area, or Notion unreachable leaves out the heading", async (context) => {
  const root = await base(context);
  const none = await plan(root, live({ inbox_captures: [], meetings_to_review: [{ page_id: M(7), title: "Review", date: "2026-10-10", areas: [AREA_PAGE] }] }), NOW);
  assert.deepEqual(none.json.data.additions?.loose_ends ?? [], []);
  const away = await runWeek(root, { as_of: NOW, notion: "unreachable", repos: [] }, NOW);
  assert.equal(away.record!.code, 0, away.record!.stdout);
  assert.equal((await readText(root, REPORT)).includes("Loose ends"), false);
});

test("Planning: a goal untouched for 21 days is named once, rotated away from next week, and left out with the module off", async (context) => {
  const goals = [goal("gol-4p9r2w6t", "Grow consulting", { updated: "2026-10-01" }), goal("gol-7m3k8q2x", "Write the book", { updated: "2026-10-05" })];
  const off = await base(context, goals);
  const offPlan = await plan(off, live({ goals: [] }), NOW);
  assert.equal(offPlan.json.data.additions?.planning ?? null, null, "Planning off: no Planning parts");

  const root = await base(context, [...goals, project("prj-3c7v9b2n", "Book outline", HEALTH, { notion: P(2), goal: "gol-7m3k8q2x", updated: "2026-10-05" })], { planning: true });
  const snap = (now: string) => live({ as_of: now, goals: [], projects: [projectRow(1, "prj-9x4t1b7e", "Pinecrest signage"), projectRow(2, "prj-3c7v9b2n", "Book outline", { last_edited: "2026-10-05T09:00:00Z" })] });
  const first = await runWeek(root, snap(NOW), NOW);
  assert.equal(first.record!.code, 0, first.record!.stdout);
  assert.match(yourWeek(await readText(root, REPORT)), /\*\*Goal with no movement:\*\* \[Grow consulting\]\(\.\.\/goals\/gol-4p9r2w6t\.md\): last moved 1 Oct \(the goal itself\)\./);
  assert.match(yourWeek(await readText(root, REPORT)), /\*\*Goals with no open work:\*\* \[Grow consulting\]\(\.\.\/goals\/gol-4p9r2w6t\.md\)\./);
  assert.equal(JSON.parse(await readText(root, STATE)).weeks["2026-W46"].goal, "gol-4p9r2w6t");
  const second = await plan(root, snap(NEXT), NEXT);
  assert.equal(second.json.data.additions.planning.goal.id, "gol-7m3k8q2x", "the same goal is not named two weeks running");
});

test("Planning: goals with no open work are capped at 3, by title; a goal with an open task is not one", async (context) => {
  const goals = ["Alpha", "Bravo", "Charlie", "Delta"].map((title, index) => goal(`gol-${"abcd"[index]}0000000`, title, { updated: "2026-11-08" }));
  const root = await base(context, [...goals, goal("gol-e0000000", "Echo", { updated: "2026-11-08" }), project("prj-e0000000", "Echo work", HEALTH, { notion: P(3), goal: "gol-e0000000", notion_fields: { as_of: "2026-11-01T09:00:00Z", status: "Done" } })], { planning: true });
  const data = (await plan(root, live({ goals: [], tasks: [task(9, "Echo step", { projects: [P(3)] })], projects: [projectRow(1, "prj-9x4t1b7e", "Pinecrest signage"), projectRow(3, "prj-e0000000", "Echo work", { status: "Done" })] }), NOW)).json.data;
  assert.deepEqual(data.additions.planning.no_open_work.map((entry: { title: string }) => entry.title), ["Alpha", "Bravo", "Charlie"]);
  assert.equal(data.additions.planning.goal, null, "every goal moved in the last 21 days");
});

test("a due expectation is one of the five Actions, first; its tick never answers it and waits for the session", async (context) => {
  const stalled = ["Orchard fence", "Tide charts", "Kiln repair", "Barn roof", "Seed library"].map((title, index) => project(`prj-${["2c6v8m3q", "5w9h2k7d", "7j3n6r8x", "3d8k2w6p", "8f4m7q2v"][index]}`, title, HEALTH, { notion: P(index + 10) }));
  const root = await base(context, [...stalled, question("que-8d2k4m6p", "Will Acme sign by 12 Nov?", { task: TASK }), meeting("mtg-6k2p8w4d", "Acme check-in", "2026-11-11")]);
  const snap = live({
    projects: [projectRow(1, "prj-9x4t1b7e", "Pinecrest signage"), ...stalled.map((spec, index) => projectRow(index + 10, String(spec.id), String(spec.title), { last_edited: "2026-09-01T09:00:00Z" }))],
    tasks: [task(51, "Will Acme sign by 12 Nov?", { due: "2026-11-12", kind: "Question", check: "Acme signed the contract" } as never)],
  });
  const week = await runWeek(root, snap, NOW);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const items = week.select!.json.data.items.filter((item: { part: string }) => item.part === "A");
  assert.equal(items.length, 5);
  assert.equal(items[0].category, "expectation");
  assert.deepEqual(items[0].expectation, { question: "que-8d2k4m6p", task: TASK, due: "2026-11-12", check: "Acme signed the contract" });
  assert.equal(week.select!.json.data.counts.actions, 5);
  const text = await readText(root, REPORT);
  assert.match(text, /- \[ \] A1 · Did \[Acme signed the contract\]\(https:\/\/www\.notion\.so\/c0000000000040008000000000000051\) happen by 12 Nov\? \(yes \/ no \/ not yet\)/);
  assert.equal(/\*\*Next:\*\*.*Will Acme sign/.test(text), false, "the Action takes the place of a Next: line");
  const state = JSON.parse(await readText(root, STATE));
  assert.deepEqual(Object.keys(state.weeks["2026-W46"].expectations), ["A1"]);
  assert.equal(state.weeks["2026-W46"].row.A1, undefined, "an expectation has no proposal");

  const page = "f0000000-0000-4000-8000-000000000001";
  await writeFile(join(root, REPORT), text.replace("view_kind: weekly_review\n", `view_kind: weekly_review\nnotion: ${page}\n`));
  const input = join(dirname(root), "ticks.json");
  const ticks = async (ticked: boolean, noteText = "", attended = true) => {
    await writeFile(input, JSON.stringify({ week: "2026-W46", page, read_at: NOW, items: [{ label: "A1", ticked, note: noteText }] }));
    return brain(["cleanup", "ticks", "--input", input, "--brain", root, "--now", NOW, "--json", ...(attended ? ["--attended"] : [])]);
  };
  const ticked = await ticks(true);
  assert.equal(ticked.code, 0, ticked.stdout);
  assert.deepEqual(ticked.json.data.results[0], { label: "A1", proposal: null, result: "ask", reason: "EXPECTATION", expectation: { question: "que-8d2k4m6p", task: TASK, due: "2026-11-12" } });
  assert.equal(ticked.json.data.done, false);
  const question_ = await readText(root, "knowledge/questions/que-8d2k4m6p.md");
  assert.equal(question_.includes("answer:"), false, "a tick never answers the question");
  const unticked = await ticks(false);
  assert.equal(unticked.json.data.results[0].result, "kept", "an unticked expectation is no answer and no rejection");

  const questionPath = join(root, "knowledge/questions/que-8d2k4m6p.md");
  const tracked = await readFile(questionPath, "utf8");
  await writeFile(questionPath, tracked.replace(`task: ${TASK}`, "task: c0000000-0000-4000-8000-000000000099"));
  assert.deepEqual((await ticks(true)).json.data.results[0], { label: "A1", proposal: null, result: "stale", reason: "EXPECTATION_CHANGED", expectation: { question: "que-8d2k4m6p", task: TASK, due: "2026-11-12" } });
  await writeFile(questionPath, tracked);

  const others = Object.keys(state.weeks["2026-W46"].row).filter((label) => !label.startsWith("U"));
  const wholeRow = async (extra: string[], attended = true) => {
    await writeFile(input, JSON.stringify({ week: "2026-W46", page, read_at: NOW, items: [{ label: "A1", ticked: true, note: "" }, ...others.map((label) => ({ label, ticked: false, note: "" }))] }));
    return brain(["cleanup", "ticks", "--input", input, "--brain", root, "--now", NOW, "--json", ...(attended ? ["--attended"] : []), ...extra]);
  };
  const rowStatus = async () => {
    await writeFile(input, JSON.stringify({ page, items: [] }));
    const rendered = await brain(["sync", "render", "--ids", week.record!.json.data.id, "--row-state", input, "--brain", root, "--now", NOW, "--json"]);
    assert.equal(rendered.code, 0, rendered.stdout);
    return rendered.json.data.items[0].properties["Brain Status"]?.value;
  };
  assert.ok(others.length > 0);
  assert.deepEqual((await wholeRow([])).json.data.results.map((r: { result: string }) => r.result), ["ask", ...others.map(() => "open")]);
  assert.equal((await wholeRow(["--not-yet", "A1"], false)).json.error.code, "USAGE", "nobody answers in an unattended run");
  const stateBefore = await readText(root, STATE);
  assert.equal((await wholeRow(["--not-yet", others[0]!])).json.error.code, "INPUT_INVALID", "a label that is no expectation");
  assert.equal(await readText(root, STATE), stateBefore);
  const notYet = await wholeRow(["--not-yet", "A1"]);
  assert.equal(notYet.code, 0, notYet.stdout);
  assert.deepEqual(notYet.json.data.results[0], { label: "A1", proposal: null, result: "already", reason: "NOT_YET", expectation: { question: "que-8d2k4m6p", task: TASK, due: "2026-11-12" } });
  assert.deepEqual(notYet.json.data.results.slice(1).map((r: { result: string }) => r.result), others.map(() => "declined"), "with nothing left to ask, the unticked item is declined");
  assert.equal(notYet.json.data.done, true);
  assert.equal(await readFile(questionPath, "utf8"), tracked, "the question stays open");
  assert.equal(JSON.parse(await readText(root, STATE)).weeks["2026-W46"].expectations.A1.handled, "not_yet");
  const later = (await wholeRow([], false)).json.data;
  assert.equal(later.results[0].reason, "NOT_YET", "a later session doesn't ask it again");
  assert.equal(later.done, true);
  await configure(root, (config) => { config.notion.databases = { ...config.notion.databases, inbox: "a1000000-0000-4000-8000-00000000000c" }; config.settings = { ...config.settings, publish: "auto" }; });
  assert.equal(await rowStatus(), "Done");
  const marked = JSON.parse(await readText(root, STATE));
  delete marked.weeks["2026-W46"].expectations.A1.handled;
  await writeFile(join(root, STATE), JSON.stringify(marked));
  assert.notEqual(await rowStatus(), "Done", "without the mark the row still waits");
  const leftUnticked = await ticks(false, "", false);
  assert.equal(leftUnticked.json.data.results[0].result, "kept");
  assert.equal(leftUnticked.json.data.done, true);
  assert.equal(await rowStatus(), "Done", "an unticked expectation is declined for this week, as ticks says");
  assert.equal(await readFile(questionPath, "utf8"), tracked, "its question stays open");
  assert.equal((await ticks(true)).json.data.results[0].result, "ask", "a tick added afterwards is asked");
  assert.notEqual(await rowStatus(), "Done");
  marked.weeks["2026-W46"].expectations.A1.handled = "not_yet";
  await writeFile(join(root, STATE), JSON.stringify(marked));
  const rerun = await runWeek(root, { ...snap, projects: (snap.projects as unknown[]).slice(0, 5) }, NOW);
  assert.equal(rerun.record!.code, 0, rerun.record!.stdout);
  assert.equal(JSON.parse(await readText(root, STATE)).weeks["2026-W46"].expectations.A1.handled, "not_yet", "a rerun of the week keeps the answer");

  const inputFile = join(dirname(root), "answer.json");
  await writeFile(inputFile, JSON.stringify({ proposals: [{ kind: "answer", title: "Did Acme sign: yes", target: "que-8d2k4m6p", answer: "Acme signed the contract on 11 Nov.", why: "The user said: yes, they signed on the 11th.", source: "mtg-6k2p8w4d", passages: ["mtg-6k2p8w4d"] }] }));
  const written = await brain(["proposal", "new", "--input", inputFile, "--brain", root, "--now", NOW, "--json"]);
  assert.equal(written.code, 0, written.stdout);
  const answer = written.json.data.created[0].id as string;
  await writeFile(inputFile, JSON.stringify({ decisions: [{ proposal: answer, action: "approve", decided_at: NOW, decided_by: "chat", note: "yes, they signed on the 11th" }] }));
  const applied = await brain(["apply", "--input", inputFile, "--brain", root, "--now", NOW, "--json"]);
  assert.equal(applied.json.data.decisions[0].result, "applied", applied.stdout);
  assert.match(await readFile(questionPath, "utf8"), /\nanswer: /, "the session's answer proposal answers the question");
  assert.deepEqual((await ticks(true)).json.data.results[0], { label: "A1", proposal: null, result: "already", reason: "ANSWERED", expectation: { question: "que-8d2k4m6p", task: TASK, due: "2026-11-12" } });
});

test("Loose ends: a capture or a meeting younger than 7 days isn't counted", async (context) => {
  const root = await base(context);
  const data = (await plan(root, live({
    inbox_captures: [{ page_id: M(1), brain_status: "New", created: "2026-11-02T09:00:00Z" }, { page_id: M(2), brain_status: "New", created: "2026-11-03T07:00:00Z" }],
    meetings_to_review: [{ page_id: M(5), title: "Kickoff", date: "2026-11-02", areas: [] }, { page_id: M(6), title: "Sync", date: "2026-11-03", areas: [] }],
  }), NOW)).json.data;
  assert.deepEqual(data.additions.loose_ends, [{ kind: "inbox", count: 1, oldest: "2026-11-02" }, { kind: "meetings", count: 1, oldest: "2026-11-02" }]);
});

test("databases you keep: at most three lines, then one count of the rest", async (context) => {
  const root = await base(context);
  const databases = ["Alder", "Birch", "Cedar", "Dogwood", "Elm"].map((title, index) => ({ id: `d0000000-0000-4000-8000-00000000002${index}`, title, parent: "" }));
  const week = await runWeek(root, live({ databases }), NOW);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  assert.match(yourWeek(await readText(root, REPORT)), /\*\*Databases in your space\*\*\n- Alder: not known to the brain: connect or ignore\?\n- Birch: [^\n]+\n- Cedar: [^\n]+\n- 2 more: ask in Claude Code or Codex\.\n/);
});

test("the database compare makes no Notion call: plan reads the snapshot and brain.json only", async (context) => {
  const root = await base(context);
  const snapPath = join(dirname(root), "snapshot-offline.json");
  await writeFile(snapPath, JSON.stringify(live({ databases: [{ id: "d0000000-0000-4000-8000-000000000002", title: "Contacts", parent: AREA_PAGE }] })));
  const opened: string[] = [];
  const store: SecureStore = {
    available: true,
    async prompt() { opened.push("token"); return { problem: "empty", copyLeft: null }; },
    async read() { opened.push("token"); return "secret_synthetic"; },
    async presence() { opened.push("token"); return "absent" as never; },
    async remove() { opened.push("token"); return { removed: "none" as never, message: "" }; },
  };
  const real = globalThis.fetch;
  globalThis.fetch = (async () => { opened.push("fetch"); throw new Error("no Notion call expected"); }) as typeof fetch;
  const out: string[] = [];
  let code: number;
  try {
    setInstalledProductRootForTests(await testPackageRoot());
    code = await runCli(["weekly", "plan", "--brain", root, "--snapshot", snapPath, "--now", NOW, "--json"], {
      io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => {} } },
      env: { PATH: process.env.PATH }, homeDirectory: homeOf(root), secureStore: store,
    });
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(code, 0, out.join(""));
  const planned = JSON.parse(await readFile(JSON.parse(out.join("")).data.file, "utf8"));
  assert.deepEqual(planned.additions.databases.map((entry: { title: string }) => entry.title), ["Contacts"]);
  assert.deepEqual(opened, [], "no fetch and no token read");
});

test("databases you keep: an unknown one and one outside an Area are named, ignored and product databases never; no list, no line", async (context) => {
  const root = await base(context);
  await configure(root, (config) => {
    config.notion.databases = { ...config.notion.databases, inbox: "d0000000-0000-4000-8000-000000000001" };
    config.databases = [
      { name: "reading", title: "Reading list", app: "notion", id: "d0000000-0000-4000-8000-000000000003", state: "known", area: HEALTH },
      { name: "recipes", title: "Recipes", app: "notion", id: "d0000000-0000-4000-8000-000000000004", state: "ignored" },
    ];
  });
  const databases = [
    { id: "d0000000-0000-4000-8000-000000000001", title: "Inbox", parent: "" },
    { id: "d0000000-0000-4000-8000-000000000002", title: "Contacts", parent: AREA_PAGE },
    { id: "d0000000-0000-4000-8000-000000000003", title: "Reading list", parent: "" },
    { id: "d0000000-0000-4000-8000-000000000004", title: "Recipes", parent: "" },
  ];
  const week = await runWeek(root, live({ databases }), NOW);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  assert.match(yourWeek(await readText(root, REPORT)), /\*\*Databases in your space\*\*\n- Contacts: not known to the brain: connect or ignore\?\n- Reading list: outside an Area\n/);
  await configure(root, (config) => { config.databases.push({ name: "contacts", title: "Contacts", app: "notion", id: "d0000000-0000-4000-8000-000000000002", state: "ignored" }); });
  assert.deepEqual((await plan(root, live({ databases }), NEXT)).json.data.additions.databases.map((entry: { title: string }) => entry.title), ["Reading list"]);
  const without = await plan(root, live(), NEXT);
  assert.deepEqual(without.json.data.additions?.databases ?? [], []);
});

test("Knowledge upkeep: a fact that expires this week and a long note changed in the window are listed; neither is edited", async (context) => {
  const long = Array.from({ length: 1_600 }, (_, index) => `word${index}`).join(" ");
  const root = await base(context, [
    note({ id: "per-3h8w2n6c", type: "person", title: "Lena Ortiz", facts: { role: "Interim lead" }, timeline: [{ field: "role", value: "Interim lead", from: "2026-10-01", learned: "2026-10-01", source: "mtg-5t2k9w4h", assessment: "accepted", expires: "2026-11-13" }], updated: "2026-11-08" }),
    note({ id: "dec-6w2k8m4p", type: "decision", title: "Long decision", date: "2026-11-08", assessment: "accepted", created: "2026-11-08", body: long }),
  ]);
  const longPath = "knowledge/decisions/dec-6w2k8m4p.md";
  await writeFile(join(root, longPath), `${await readFile(join(root, longPath), "utf8")}\n${long}\n`);
  const before = await readText(root, "knowledge/people/per-3h8w2n6c.md");
  const week = await runWeek(root, live(), NOW);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const text = yourWeek(await readText(root, REPORT));
  assert.match(text, /\*\*Knowledge upkeep\*\*\n- 1 fact expires by 13 Nov: \[Lena Ortiz\]\(\.\.\/knowledge\/people\/per-3h8w2n6c\.md\) role \(13 Nov\)\.\n- 1 note is long: \[Long decision\]/);
  assert.equal(await readText(root, "knowledge/people/per-3h8w2n6c.md"), before);
});

test("the extra lines count toward the 450 words: what doesn't fit waits for the session with one count", async (context) => {
  const goals = Array.from({ length: 3 }, (_, index) => goal(`gol-${"fgh"[index]}0000000`, `Goal ${"fgh"[index]} ${"long title words ".repeat(8)}`.trim(), { updated: "2026-10-01" }));
  const root = await base(context, goals, { planning: true });
  const databases = Array.from({ length: 3 }, (_, index) => ({ id: `d0000000-0000-4000-8000-00000000001${index}`, title: `Database ${index} ${"with a long name ".repeat(6)}`.trim(), parent: "" }));
  const words = "busy ".repeat(70).trim();
  const week = await runWeek(root, live({ goals: [], databases }), NOW, { prose: () => ({ in_short: `${words}.`, highlights: ["- Nothing new this week."], focus_first: [`1. Focus: ${words} ${words} ${words} ${words}`.slice(0, 1900)] }) });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const text = yourWeek(await readText(root, REPORT));
  const count = text.split("\n").filter((line) => !line.startsWith("- [ ] ")).join(" ").replace(/\]\([^)]*\)/g, "]").split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
  assert.ok(count <= 450, `${count} words`);
  assert.match(text, /\*\*Not shown:\*\* \d+ more notices? wait/);
});

test("Memories to review: a count only, in one line, and no line at zero; the plan names no memory, reason or date (CC-544)", async (context) => {
  const root = await base(context);
  const none = await plan(root, live(), NOW);
  assert.equal(none.json.data.additions?.memories, undefined);
  const write = async (id: string, extra: string) => {
    const path = join(root, "memories", "2026", "07", `${id}.md`);
    await import("node:fs/promises").then(({ mkdir }) => mkdir(dirname(path), { recursive: true }));
    await writeFile(path, `---\nid: ${id}\ntype: memory\ntitle: Synthetic lesson ${id}\nsummary: Synthetic lesson ${id}\nlifecycle: reviewed\nscope: general\nconfidence: verified\norigin: brain\nsources:\n  - agent:brain-query/20260701T090000Z\ncreated: 2026-07-01\nupdated: 2026-07-01\n${extra}---\nLearned in a session.\n`);
  };
  await write("mem-wwww0001", "review_on: 2026-11-01\n");
  await write("mem-wwww0002", "");
  await write("mem-wwww0003", "review_on: 2026-11-01\nreview_snoozed_until: 2026-11-20\n");
  await agreeAllNotes(root);
  await import("node:fs/promises").then(({ mkdir }) => mkdir(join(root, "_runs"), { recursive: true }));
  await writeFile(join(root, "_runs", "memory-deliveries.json"), JSON.stringify({ version: 1, since: "2026-07-01", memories: { "mem-wwww0001": { loads: { count: 3, last: "2026-10-27" } } } }));
  const week = await runWeek(root, live(), NOW);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const planned = JSON.stringify(week.plan.json.data);
  assert.equal(week.plan.json.data.additions.memories, 2);
  for (const secret of ["mem-wwww0001", "mem-wwww0002", "Synthetic lesson", "review_date", "no_delivery", "2026-10-27"]) assert.equal(planned.includes(secret), false, `${secret}: ${planned.slice(Math.max(0, planned.indexOf(secret) - 300), planned.indexOf(secret) + 100)}`);
  const text = await readText(root, REPORT);
  assert.match(yourWeek(text), /\*\*Memories to review:\*\* 2\. Say “review my memories” in Claude Code or Codex\./);
  for (const secret of ["mem-wwww", "Synthetic lesson"]) assert.equal(text.includes(secret), false, secret);
});
