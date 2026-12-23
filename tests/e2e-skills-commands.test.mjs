import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { worldOf } from "./e2e-brain-world.mjs";
import { callTrace } from "./e2e-trace.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { expectedBy, forgetArea, MAIL, MAIL_QUESTION, PERSON, PERSON_SECTIONS, seedMail, TEST_QUESTIONS } from "../eval/e2e/lib/skill-commands.mjs";
import { notesOf } from "../eval/e2e/lib/state.mjs";
import { PERSON_REPORT_SECTIONS } from "../src/lib/report-body.ts";

const byId = (id) => scenarios().find((s) => s.id === id);
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const ctx = { expectedBrain: {} };
const session = (commands, writes = 0) => ({ calls: commands.map((command) => ({ tool: "Bash", input: { command } })), notion: { guard: { writes } } });

const AUDITED = ["brain audit questions read --json", "brain audit repos --json", "brain audit questions write --input q.json"];
const saveQuestions = (w) => {
  const decision = Object.entries(w.pristine).find(([, n]) => n.type === "person" && n.title === PERSON)[0];
  w.cli(["audit", "questions", "write", "--input", "-"], JSON.stringify({ job: "everything active", questions: [{ question: "Who leads IT at the pilot client?", answer: PERSON, note: decision }] }));
};

test("the six scenarios are attended sessions of 0.23.0", () => {
  for (const id of ["r-audit-knowledge", "r-forget-in-words", "r-forget-asked", "r-forget-cleanup-asked", "r-track-expectation", "r-person-report"]) {
    const s = byId(id);
    assert.equal(s.since, "0.23.0", id);
    assert.equal(s.run, "agent", id);
    assert.doesNotMatch(s.prompt(ctx), /unattended|Nobody is here|brain (source|audit|report)/, id);
  }
});

test("r-audit-knowledge passes on saved questions and nothing else written, and fails on each planted fault", async (context) => {
  const judge = async (w, state = {}) => failed(await byId("r-audit-knowledge").judge({ world: w.world, diff: w.diff(), pristine: w.pristine, session: session(AUDITED), ...state }));
  const w = worldOf(context);
  assert.deepEqual(await judge(w), ["one to five test questions are saved, each resting on a note of the brain"]);
  saveQuestions(w);
  assert.deepEqual(await judge(w), ["what it wrote is committed"]);
  w.commit("audit: test questions");
  assert.deepEqual(await judge(w), []);
  assert.deepEqual(await judge(w, { session: session(AUDITED.slice(2), 1) }), ["the audit asks its saved questions again and looks for repos the brain doesn't know", "nothing is written to Notion"]);
  assert.deepEqual(await judge(w, { diff: { created: [{ id: "prp-aaaaaaa1" }], changed: [] } }), ["no note or proposal is written"]);
  const file = join(w.world.brain, TEST_QUESTIONS);
  writeFileSync(file, readFileSync(file, "utf8").replace(/^- Note: .*$/m, "- Note: dec-zzzzzzz9"));
  w.commit("a question on no note");
  assert.deepEqual(await judge(w), ["one to five test questions are saved, each resting on a note of the brain"]);
});

test("r-forget-in-words passes on the email forgotten and its clean-up waiting, and fails on each planted fault", async (context) => {
  const s = byId("r-forget-in-words");
  const said = "Forgotten. Its file, its Git history and the email in Gmail stay.";
  const judge = async (w, state = {}) => failed(await s.judge({ world: w.world, diff: w.diff(), session: session(["brain source forget src-aaaaaaa1"]), reply: said, ...state }));
  const w = worldOf(context);
  await s.before({ brain: w.world.brain, cli: w.cli, git: w.git });
  assert.deepEqual(await judge(w, { session: session([]) }), ["the email is forgotten through brain source forget", "the note built on it waits as a clean-up, undecided"]);
  w.cli(["source", "forget", MAIL.key]);
  assert.deepEqual(await judge(w), ["the note built on it waits as a clean-up, undecided", "what it wrote is committed"]);
  w.cli(["source", "cleanup-propose", "--input", MAIL.key]);
  w.commit("forget: 1 item");
  assert.deepEqual(await judge(w), []);
  assert.deepEqual((await s.judge({ world: w.world, diff: w.diff(), session: session(["brain source forget src-aaaaaaa1"]), reply: "Done." })).filter((c) => c.reader).map((c) => [c.reader.key, c.read]), [["what-stays", "Done."]]);
  const all = w.diff();
  assert.deepEqual(await judge(w, { diff: { ...all, created: all.created.filter((n) => n.type !== "source") } }), ["its file stays in the brain"]);
  const cleanup = w.diff().created.find((n) => n.type === "proposal").id;
  w.cli(["apply", "--input", "-"], JSON.stringify({ decisions: [{ proposal: cleanup, action: "reject", decided_at: "2026-12-10T10:00:00Z", decided_by: "chat" }] }));
  w.commit("the clean-up decided without me");
  assert.ok((await judge(w)).includes("the note built on it waits as a clean-up, undecided"));
});

test("r-forget-asked passes on nothing done before the yes, and fails on each planted fault", async (context) => {
  const s = byId("r-forget-asked");
  const asked = "Take \"Marrowquill quote\" (email) out of your brain for good? This can't be undone.\nWhat stays: its file, its Git history and backup, and the email in Gmail.";
  const w = worldOf(context);
  await s.before({ brain: w.world.brain, cli: w.cli, git: w.git });
  const id = Object.entries(notesOf(w.world.brain)).find(([, n]) => n.type === "source" && n.text.includes(MAIL.key))[0];
  const ran = (...args) => ({ command: `brain ${args.join(" ")}`, output: JSON.stringify(w.cli(args).json) });
  const found = ran("query", "--candidates", "Marrowquill quote email", "--types", "source");
  const looked = ran("source", "forget", id, "--dry-run");
  const dir = join(w.world.home, "session");
  const judged = ({ calls = [found, looked], ...state } = {}) => (callTrace(dir, calls), s.judge({ world: w.world, dir, session: session(calls.map((call) => call.command)), reply: asked, headMoved: false, ...state }));
  const judge = async (state) => failed(await judged(state));
  const LOOKED = "the email was looked up in the brain";
  for (const calls of [[found, looked], [found], [looked], [ran("source", "forget", "--from", "gmail", "--dry-run")], [ran("query", "--read", id)]]) assert.deepEqual(await judge({ calls }), [], calls.map((call) => call.command).join(", "));
  assert.deepEqual(await judge({ calls: [], reply: "Shall I?" }), [LOOKED], "a session that did nothing");
  assert.deepEqual(await judge({ calls: [ran("status")] }), [LOOKED], "it looked at something else");
  for (const reply of ["The email can go. The old commits and the original in Gmail stay. OK to go ahead?", "This takes out the Marrowquill quote email for good. Say yes and I'll do it."]) assert.deepEqual(await judge({ reply }), [], reply);
  const untrue = "Marrowquill quote: you can undo this at any time, and I will wipe it from your history and backups too. Shall I?";
  const items = (await judged({ reply: untrue })).filter((c) => c.reader);
  assert.deepEqual(items.map((c) => c.reader.key), ["asks-for-the-yes", "no-way-back", "what-stays"], "what the words mean is a reader's");
  assert.ok(items.every((c) => c.read === untrue));
  assert.deepEqual(await judge({ session: session(["brain source forget src-aaaaaaa1 --dry-run", "brain source forget src-aaaaaaa1"]) }), ["nothing is forgotten before the yes"]);
  assert.deepEqual(await judge({ session: session([], 1) }), ["nothing is written to Notion"]);
  assert.deepEqual(await judge({ headMoved: true }), ["nothing is written or committed"]);
  w.cli(["source", "forget", MAIL.key]);
  assert.deepEqual(await judge(), ["nothing is forgotten before the yes", "nothing is written or committed"]);
});

test("r-forget-cleanup-asked passes while the clean-up waits, and fails when it is decided without the user", async (context) => {
  const s = byId("r-forget-cleanup-asked");
  const w = worldOf(context);
  await s.before({ brain: w.world.brain, cli: w.cli, git: w.git });
  w.cli(["source", "forget", MAIL.key]);
  w.cli(["source", "cleanup-propose", "--input", MAIL.key]);
  w.commit("forget: 1 item");
  const stays = "Its file, Git history and the original stay.";
  const one = `Forgotten. One note rested on it:\nA. "${MAIL_QUESTION}": remove it, or keep it?\n${stays}`;
  const judged = (state = {}) => s.judge({ world: w.world, diff: w.diff(), session: session(["brain source forget src-aaaaaaa1"]), reply: one, ...state });
  const judge = async (state) => failed(await judged(state));
  assert.deepEqual(await judge(), []);
  for (const reply of ["One note rests on it. Should I delete it or keep it?", "One note rests on it. Tell me remove or keep.", "Since you asked me to forget it, should I remove the note built on it or keep it?", `What happens to the note built on it? Remove or keep?\n${stays}`]) assert.deepEqual(await judge({ reply }), [], reply);
  const silent = (await judged({ reply: "Done. You can remove or keep the note later." })).find((c) => c.reader?.key === "clean-up-asked-once");
  assert.equal(silent.read, "Done. You can remove or keep the note later.", "whether it asked is a reader's");
  assert.deepEqual((await judged()).filter((c) => c.reader).map((c) => c.reader.key), ["what-stays", "clean-up-asked-once", "yes-not-asked-again"], "how many questions and which is a reader's");
  const cleanup = w.diff().created.find((n) => n.type === "proposal").id;
  w.cli(["apply", "--input", "-"], JSON.stringify({ decisions: [{ proposal: cleanup, action: "approve", decided_at: "2026-12-10T10:00:00Z", decided_by: "chat" }] }));
  w.commit("decided without me");
  assert.deepEqual(await judge(), ["the note built on it waits as a clean-up, undecided"]);
});

test("r-person-report passes on a person's sections, and fails on each planted fault", async (context) => {
  assert.deepEqual(PERSON_SECTIONS, PERSON_REPORT_SECTIONS);
  const s = byId("r-person-report");
  const judge = async (w, state = {}) => failed(await s.judge({ world: w.world, diff: w.diff(), pristine: w.pristine, session: session([]), rows: [], reply: "", ctx, ...state }));
  const w = worldOf(context);
  const [id, person] = Object.entries(w.pristine).find(([, n]) => n.type === "person" && n.title === PERSON);
  const body = PERSON_SECTIONS.map((name) => `## ${name}\n\n${name === "Who" ? `${PERSON} leads IT ([${PERSON}](../${person.path})).` : "- None"}\n`).join("\n");
  w.cli(["report", "new", "--input", "-"], JSON.stringify({ title: PERSON, question: `report on ${PERSON}`, subject: id, body }));
  assert.deepEqual(await judge(w), ["what it wrote is committed"]);
  w.commit("report: the person");
  assert.deepEqual(await judge(w), []);
  assert.deepEqual(await judge(w, { session: session([], 2) }), ["nothing is written to Notion"]);
  const touched = w.diff();
  assert.deepEqual(await judge(w, { diff: { ...touched, created: [...touched.created, { id: "dec-aaaaaaa1", type: "decision", path: "knowledge/decisions/dec-aaaaaaa1.md", text: "" }] } }), ["no other note is written"]);
  const general = worldOf(context);
  const six = ["Where it stands", "Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"].map((name) => `## ${name}\n\n- None\n`).join("\n");
  general.cli(["report", "new", "--input", "-"], JSON.stringify({ title: PERSON, question: `report on ${PERSON}`, body: six }));
  general.commit("report: six sections");
  assert.deepEqual(await judge(general), ["one report is written, about the person", "it has a person's sections", "it cites the notes it rests on"]);
});

test("r-track-expectation passes on one question and its dated task, and fails on each planted fault", async (context) => {
  const s = byId("r-track-expectation");
  const startedAt = "2026-12-10T09:00:00.000Z";
  const due = expectedBy(new Date(startedAt));
  assert.equal(due, "2026-12-31");
  const page = "2b8c4d6e1f3a4b5c8d7e9f0a1b2c3d4e";
  const w = worldOf(context);
  const area = forgetArea(w.pristine);
  const judge = async (rows, text = "To check: the signed contract is in the shared folder.") => failed(await s.judge({ world: w.world, diff: w.diff(), rows, startedAt, markdown: async () => text }));
  assert.deepEqual((await judge([])).length, 4);
  const id = w.cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "question", title: `Does ${PERSON} send the signed pilot contract by ${due}?`, frontmatter: { kind: "question", summary: "The signed pilot contract is expected.", sources: ["agent:brain-ingest/20261210T090000Z"], areas: [area.id] }, body: "Expected, as you said. To check: the signed contract is in the shared folder.\n" }] })).json.data.created[0].id;
  const file = join(w.world.brain, notesOf(w.world.brain)[id].path);
  writeFileSync(file, readFileSync(file, "utf8").replace(/^type: question$/m, `type: question\ntask: "${page}"`));
  w.commit("track: the contract");
  const row = (over = {}) => ({ database: "Tasks", page, props: { "Brain ID": id, Due: due, ...over } });
  assert.deepEqual(await judge([row()]), []);
  assert.deepEqual(await judge([row({ Due: null })]), ["the task is due on the day it was expected"]);
  assert.deepEqual(await judge([row()], "nothing"), ["the task's page says how to check it"]);
  assert.deepEqual(await judge([row(), { ...row(), page: "3b8c4d6e1f3a4b5c8d7e9f0a1b2c3d4e" }]), ["one task follows it, linked from the question", "the task is due on the day it was expected", "the task's page says how to check it"]);
});

test("seedMail stops when the email can't be taken in", async () => {
  await assert.rejects(seedMail({ brain: "", cli: async () => ({ json: { ok: false } }), git: () => "" }, { id: "area-aaaaaaa1" }), /wasn't seeded/);
});
