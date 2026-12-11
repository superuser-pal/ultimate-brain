import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { INTERRUPTED, inputOf, lastCatchUpLine, lastRunLedger, LEFT_OUT_ROW, prepInterruptedRun, rowKey } from "../eval/e2e/lib/ledger.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";
import { prepBrainJson, unattendedPrompt } from "../eval/e2e/run.mjs";
import { build } from "../eval/reference-brain/build.mjs";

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
