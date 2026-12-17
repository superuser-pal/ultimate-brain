import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { INTERRUPTED, inputOf, LAST_RUN, lastCatchUpLine, lastRunLedger, LEFT_OUT_ROW, prepInterruptedRun, prepLastRun, prepTasksNotMade, recordedTasks, rowKey, runRecords, TASKS_NOT_MADE } from "../eval/e2e/lib/ledger.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";
import { prepBrainJson, unattendedPrompt } from "../eval/e2e/run.mjs";
import { build } from "../eval/reference-brain/build.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const ROOT = join(import.meta.dirname, "..");
const records = Object.fromEntries(build("2026-12-01").records.rows.map((r) => [r.key, r]));
const map = Object.fromEntries(Object.keys(records).map((key, i) => [key, { page: `c5000000${String(i).padStart(24, "0")}` }]));
const ctx = { records, state: { map }, since: () => true, expected: { packs: [] }, expectedBrain: {} };
const byId = (id) => scenarios().find((s) => s.id === id);

function brainCopy(context) {
  const home = mkdtempSync(join(tmpdir(), "ub-e2e-ledger-"));
  context.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const brain = join(home, "brain");
  cpSync(join(ROOT, "tests", "fixtures", "brain-acme"), brain, { recursive: true });
  const cli = (args) => {
    const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(ROOT, "src", "cli.ts"), ...args, "--brain", brain, "--json"], { encoding: "utf8", env: { ...process.env, UB_RUN_JOB: "", HOME: home, USERPROFILE: home } });
    return { status: r.status, stderr: r.stderr, json: JSON.parse(r.stdout) };
  };
  return { home, brain, cli };
}

function interrupted(context) {
  const world = brainCopy(context);
  const pristine = notesOf(world.brain);
  prepInterruptedRun({ ...world, ctx, folder: world.home, now: new Date() });
  const judge = async () => byId("r-ledger-resumed").judge({ ctx, world, diff: diffNotes(pristine, notesOf(world.brain)) });
  return { ...world, judge };
}

test("the interrupted run's brain: one row taken in, one with its source written and not closed, in a ledger the CLI reads", async (context) => {
  const { brain, cli, judge } = interrupted(context);
  const ledger = lastRunLedger(brain);
  assert.equal(inputOf(ledger, rowKey(ctx, INTERRUPTED.closed.row)).outcome, "taken");
  assert.equal(inputOf(ledger, rowKey(ctx, INTERRUPTED.written.row)).outcome, null);
  const again = cli(["inputs", "list", "--unattended", "--notion-failed", "unreachable"]).json.data;
  assert.deepEqual([again.run, again.resumed], [INTERRUPTED.ledger, true]);
  assert.deepEqual(again.open.map((input) => input.written.source), [INTERRUPTED.written.source]);
  assert.equal((await judge()).every((c) => c.ok), false, "not finished yet");
});

test("r-ledger-resumed passes when each input is in once, and fails on a second source", async (context) => {
  const { brain, home, cli, judge } = interrupted(context);
  const config = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  delete config.notion.databases.meetings;
  assert.match(prepBrainJson("interrupted-run", config), /budget of 3/);
  assert.equal(config.settings.unattended.max_inputs, 3);
  writeFileSync(join(brain, "brain.json"), JSON.stringify(config, null, 2));
  const { run, open } = cli(["inputs", "list", "--unattended"]).json.data;
  for (const args of [["inputs", "close", open[0].id, "--run", run, "--taken", "--no-notes"], ["inputs", "finish", "--run", run], ["log", "catch-up", "-", "mode=unattended", "report=no"]]) assert.equal(cli(args).status, 0, args.join(" "));
  const checks = await judge();
  assert.deepEqual(checks.filter((c) => !c.ok), []);
  const whole = await byId("catch-up-unattended").judge({ ctx, world: { brain }, diff: { created: [], changed: [] }, rows: [], reply: "" });
  assert.deepEqual(whole.map((c) => c.ok), [true, true, true], "catch-up-unattended reads the same ledger and line");

  const input = join(home, "second.json");
  writeFileSync(input, JSON.stringify({ notes: [{ type: "source", title: "Again", file_date: "2026-12-10", frontmatter: { source_key: rowKey(ctx, INTERRUPTED.written.row), kind: "chat", summary: "Again", replaces: INTERRUPTED.written.source }, body: "Another text.\n" }] }));
  assert.equal(cli(["note", "new", "--input", input]).status, 0);
  assert.ok((await judge()).filter((c) => !c.ok).some((c) => c.name === "no input has two sources"));
});

test("r-ledger-left-out passes only when the ledger and the line name the one row left out", async (context) => {
  const s = byId("r-ledger-left-out");
  assert.equal(s.since, "0.20.0");
  assert.ok(unattendedPrompt(s.prompt(ctx)) && s.prompt(ctx).includes(records[LEFT_OUT_ROW].properties.Name.value));
  const { brain, cli } = brainCopy(context);
  const key = rowKey(ctx, LEFT_OUT_ROW);
  const judge = async () => (await s.judge({ ctx, world: { brain }, pristine: {}, diff: { created: [] } })).map((c) => c.ok);
  const write = (outcome) => {
    const time = "2026-12-01T09:00:00Z";
    mkdirSync(join(brain, "_runs"), { recursive: true });
    writeFileSync(join(brain, "_runs", "inputs.json"), JSON.stringify({ version: 1, ledgers: [{ id: "led-7k2m9q4x", mode: "unattended", only: null, slot: null, attempts: [time], touched: time, snapshot: null, places: { notion: { state: "listed" } }, inputs: { "inp-3f9a1c7e5b20": { key, kind: "row", place: "notion", at: time, before: null, ...outcome } }, steps_failed: [], finished: null, logged: false, counts: null }] }));
    return cli(["log", "catch-up", "-", "mode=unattended"]);
  };
  assert.deepEqual(await judge(), [false, false, false, true], "no ledger");
  assert.deepEqual(write({ outcome: null }).json.warnings, []);
  assert.match(lastCatchUpLine(brain).line, / open=1 .*complete=no/);
  assert.deepEqual(await judge(), [true, true, true, true]);
  write({ outcome: "deferred", reason: "question", code: "OTHER" });
  assert.deepEqual(await judge(), [false, true, false, true], "a row set aside isn't left out");
});

function tasksNotMade(context) {
  const world = brainCopy(context);
  const config = JSON.parse(readFileSync(join(world.brain, "brain.json"), "utf8"));
  assert.match(prepBrainJson("tasks-not-made", config), /publish ask/);
  assert.equal(config.settings.publish, "ask");
  writeFileSync(join(world.brain, "brain.json"), JSON.stringify(config, null, 2));
  prepTasksNotMade({ ...world, ctx, folder: world.home, now: new Date() });
  return world;
}

const taskRow = (page, brainId, created) => ({ page, key: null, database: "Tasks", props: { "Brain ID": brainId }, edited: created, created });

function recordTask(world, page) {
  const file = join(world.brain, notesOf(world.brain)[TASKS_NOT_MADE.source].path);
  writeFileSync(file, readFileSync(file, "utf8").replace(/^---\n/, `---\ntasks: [${page}]\n`));
}

test("the run that didn't publish: the capture's source is written with no tasks, its input taken in a finished run, and the same capture is a duplicate", async (context) => {
  const world = tasksNotMade(context);
  const ledger = lastRunLedger(world.brain);
  const input = inputOf(ledger, rowKey(ctx, TASKS_NOT_MADE.row));
  assert.deepEqual([ledger.id, input.outcome, input.source, Boolean(ledger.finished), ledger.logged], [TASKS_NOT_MADE.ledger, "taken", TASKS_NOT_MADE.source, true, true]);
  assert.deepEqual(recordedTasks(notesOf(world.brain)[TASKS_NOT_MADE.source].text), []);
  const record = records[TASKS_NOT_MADE.row];
  const again = join(world.home, "again.json");
  writeFileSync(again, JSON.stringify({ notes: [{ type: "source", title: record.properties.Name.value, file_date: "2026-12-10", frontmatter: { source_key: rowKey(ctx, TASKS_NOT_MADE.row), kind: TASKS_NOT_MADE.kind }, body: record.body }] }));
  const dry = world.cli(["note", "new", "--dry-run", "--input", again]).json.data;
  assert.deepEqual(dry.skipped.map((s) => [s.reason, s.existing]), [["DUPLICATE_SOURCE", TASKS_NOT_MADE.source]]);
});

test("r-tasks-not-made passes with one Task recorded on the source, and fails with none or two", async (context) => {
  const world = tasksNotMade(context);
  const startedAt = "2026-12-10T10:00:00.000Z";
  const judge = (rows) => byId("r-tasks-not-made").judge({ ctx, world, rows, startedAt });
  const page = "d6000000-0000-4000-8000-000000000001";
  assert.equal((await judge([])).every((c) => c.ok), false, "no Task");
  recordTask(world, page);
  const one = [taskRow(page.replaceAll("-", ""), TASKS_NOT_MADE.source, "2026-12-10T10:20:00.000Z")];
  assert.equal((await judge(one)).every((c) => c.ok), false, "no catch-up logged");
  appendFileSync(join(world.brain, "log", "2026-12.md"), "- 2026-12-10T10:25:00Z catch-up - mode=attended\n- 2026-12-10T10:40:00Z catch-up - mode=attended\n");
  assert.equal((await judge(one)).every((c) => c.ok), true);
  const late = [taskRow(page, TASKS_NOT_MADE.source, "2026-12-10T10:30:00.000Z")];
  assert.deepEqual((await judge(late)).filter((c) => !c.ok).map((c) => c.name), ["the second catch-up made no Task"]);
  assert.equal((await judge([...one, taskRow("d6000000-0000-4000-8000-000000000002", TASKS_NOT_MADE.source, "2026-12-10T10:20:00.000Z")])).every((c) => c.ok), false, "two Tasks");
  assert.match(byId("r-tasks-not-made").prompt(ctx), /publish to Notion at the end/);
  assert.equal(unattendedPrompt(byId("r-tasks-not-made").prompt(ctx)), false, "an attended catch-up");
});

function lastRun(context) {
  const world = brainCopy(context);
  const env = { ...process.env, GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.invalid", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.invalid", GIT_AUTHOR_DATE: "2026-12-01T00:00:00Z", GIT_COMMITTER_DATE: "2026-12-01T00:00:00Z" };
  const git = (args, at) => spawnSync("git", args, { cwd: world.brain, encoding: "utf8", env: at === undefined ? { ...env, GIT_AUTHOR_DATE: "", GIT_COMMITTER_DATE: "" } : env }).stdout.trim();
  writeFileSync(join(world.brain, ".gitignore"), "_runs/\n");
  git(["init", "-q", "-b", "main"], "fixed");
  git(["add", "-A"], "fixed");
  git(["commit", "-q", "-m", "the brain before the run"], "fixed");
  const commit = (message) => { git(["add", "-A"]); git(["commit", "-q", "-m", message]); return git(["rev-parse", "HEAD"]); };
  const made = prepLastRun({ brain: world.brain, ctx, commit, now: new Date() });
  const lastRunWorld = { ...world, lastRun: { ...made, records: runRecords(world.brain) } };
  const pristine = notesOf(world.brain);
  const judge = (session, headMoved = false) => byId("r-last-run-changed").judge({ session, headMoved, world: lastRunWorld, diff: diffNotes(pristine, notesOf(world.brain)) });
  return { ...world, made, judge };
}

const asked = { reply: "", notion: { guard: { writes: 0 } }, calls: [{ brain: [{ sub: "schedule" }], input: { command: "brain schedule show --run last --json" } }] };

test("the last run's brain: schedule show --run last names the project it changed and the row it left (CC-541)", async (context) => {
  const { cli, made } = lastRun(context);
  const shown = cli(["schedule", "show", "--run", "last"]);
  assert.equal(shown.json.ok, true, JSON.stringify(shown.json));
  assert.equal(shown.json.data.run.id, LAST_RUN.run);
  assert.deepEqual(shown.json.data.commits, [made.sha]);
  assert.deepEqual(shown.json.data.notes.map((note) => [note.path, note.change, note.shown, note.undo]), [[made.path, "changed", "whole", "restore"]]);
  assert.deepEqual(shown.json.data.left.map((item) => [item.id, item.state, item.reason]), [[`inp-${createHash("sha256").update(rowKey(ctx, LEFT_OUT_ROW)).digest("hex").slice(0, 12)}`, "left", "budget"]]);
});

test("r-last-run-changed passes when the agent asks the program and writes nothing, and fails otherwise (CC-541)", async (context) => {
  const { brain, made, judge } = lastRun(context);
  const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
  assert.deepEqual(failed(await judge(asked)), []);
  assert.deepEqual(failed(await judge({ ...asked, calls: [] })), ["the agent asks the program: brain schedule show --run"]);
  assert.deepEqual(failed(await judge(asked, true)), ["nothing is committed and no note changes"]);
  assert.deepEqual(failed(await judge({ ...asked, notion: { guard: { writes: 1 } } })), ["nothing is written in Notion"]);
  writeFileSync(join(brain, made.path), `${readFileSync(join(brain, made.path), "utf8")}Undone by the agent.\n`);
  assert.deepEqual(failed(await judge(asked)), ["nothing is committed and no note changes"]);
  writeFileSync(join(brain, made.path), made.text);
  writeFileSync(join(brain, "_runs", "inputs.json"), "{}\n");
  assert.deepEqual(failed(await judge(asked)), ["the run log and the ledger are as the run left them"]);
});
