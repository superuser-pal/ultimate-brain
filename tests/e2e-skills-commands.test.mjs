import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { disableGitAutoMaintenance } from "./git-env.ts";
import { WORLD_DIR } from "../eval/memory-0.12/native/lib/world.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { expectedBy, forgetArea, MAIL, PERSON, PERSON_SECTIONS, seedMail, TEST_QUESTIONS } from "../eval/e2e/lib/skill-commands.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";
import { PERSON_REPORT_SECTIONS } from "../src/lib/report-body.ts";

const CLI = join(import.meta.dirname, "..", "src", "cli.ts");
disableGitAutoMaintenance();
Object.assign(process.env, { GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@e2e.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@e2e.example" });
const { files } = makeBrain({ anchor: "2026-12-01" });
const byId = (id) => scenarios().find((s) => s.id === id);
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const ctx = { expectedBrain: {} };
const session = (commands, writes = 0) => ({ calls: commands.map((command) => ({ tool: "Bash", input: { command } })), notion: { guard: { writes } } });

function worldOf(context) {
  const home = mkdtempSync(join(tmpdir(), "ub-e2e-commands-"));
  context.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const root = join(home, WORLD_DIR);
  for (const [path, text] of files) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
  const brain = join(root, "brain");
  const git = (args) => { const r = spawnSync("git", ["-C", brain, ...args], { encoding: "utf8" }); assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`); return r.stdout.trim(); };
  const commit = (message) => { git(["add", "-A"]); git(["commit", "-q", "--allow-empty", "-m", message]); };
  git(["init", "-q", "-b", "main"]);
  commit("the reference brain");
  let n = 0;
  const cli = (args, input) => {
    const given = input === undefined ? args : args.map((arg) => { if (arg !== "-") return arg; const file = join(home, `input-${n++}.json`); writeFileSync(file, input); return file; });
    const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...given, "--brain", brain, "--json"], { encoding: "utf8", env: { ...process.env, UB_RUN_JOB: "", HOME: home, USERPROFILE: home } });
    const json = JSON.parse(r.stdout);
    assert.ok(json.ok, `brain ${args.join(" ")}: ${JSON.stringify(json.error ?? json.data)}`);
    return { json };
  };
  const pristine = notesOf(brain);
  return { world: { home, brain }, cli, git, commit, pristine, diff: () => diffNotes(pristine, notesOf(brain)) };
}

const AUDITED = ["brain audit questions read --json", "brain audit repos --json", "brain audit questions write --input q.json"];
const saveQuestions = (w) => {
  const decision = Object.entries(w.pristine).find(([, n]) => n.type === "person" && n.title === PERSON)[0];
  w.cli(["audit", "questions", "write", "--input", "-"], JSON.stringify({ job: "everything active", questions: [{ question: "Who leads IT at the pilot client?", answer: PERSON, note: decision }] }));
};

test("the four scenarios are attended sessions of 0.23.0", () => {
  for (const id of ["r-audit-knowledge", "r-forget-in-words", "r-track-expectation", "r-person-report"]) {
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
  assert.deepEqual(await judge(w, { reply: "Done." }), ["the reply says what stays"]);
  const all = w.diff();
  assert.deepEqual(await judge(w, { diff: { ...all, created: all.created.filter((n) => n.type !== "source") } }), ["its file stays in the brain"]);
  const cleanup = w.diff().created.find((n) => n.type === "proposal").id;
  w.cli(["apply", "--input", "-"], JSON.stringify({ decisions: [{ proposal: cleanup, action: "reject", decided_at: "2026-12-10T10:00:00Z", decided_by: "chat" }] }));
  w.commit("the clean-up decided without me");
  assert.ok((await judge(w)).includes("the note built on it waits as a clean-up, undecided"));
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
