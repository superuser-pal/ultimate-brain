import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";

import { compareReplies, decideFallback, FIRST_REPLY_FILE, firstReplyOf, KESSEL_ANSWER, median, NEEDED, noteArrivals, readTiming, recordFirstReply, renderTiming, SAMPLES, TIMES_FILE, TIMING } from "../eval/e2e/lib/first-reply.mjs";
import { runAgentSession } from "../eval/e2e/lib/session.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { PLANS, rerunsAfter, runsFor, takeTurns } from "../eval/e2e/lib/verdict.mjs";

const folder = (t) => { const dir = mkdtempSync(join(tmpdir(), "ub-e2e-first-")); t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })); return dir; };
const lines = (events) => events.map((e) => `${JSON.stringify(e)}\n`).join("");
const claudeSays = (text, more = {}) => ({ type: "assistant", message: { content: [{ type: "text", text }] }, ...more });
const codexSays = (text) => ({ type: "item.completed", item: { type: "agent_message", text } });
const ANSWER = "It is about a dock scheduling system for Kessel.";
const PREAMBLE = "I'll ask the brain about the Kessel proposal.";

test("the first reply is the first message that states the answer, in each agent's own events", () => {
  const claude = lines([{ type: "system" }, claudeSays(PREAMBLE), claudeSays(ANSWER, { parent_tool_use_id: "toolu_1" }), claudeSays(ANSWER), claudeSays(`${ANSWER} And more.`), { type: "result", result: ANSWER }]);
  assert.deepEqual(firstReplyOf({ agent: "claude-code", trace: claude, times: [10, 900, 5000, 9000, 12000, 12001], answer: KESSEL_ANSWER }), { ms: 9000, why: null });
  const codex = lines([{ type: "thread.started" }, codexSays(PREAMBLE), { type: "item.completed", item: { type: "command_execution", aggregated_output: ANSWER } }, codexSays(ANSWER)]);
  assert.deepEqual(firstReplyOf({ agent: "codex", trace: codex, times: [10, 900, 4000, 7000], answer: KESSEL_ANSWER }), { ms: 7000, why: null });
});

test("a time that can't be read is not measured, and nothing stands in for it", () => {
  const trace = lines([claudeSays(PREAMBLE)]);
  assert.equal(firstReplyOf({ agent: "claude-code", trace, times: [900], answer: KESSEL_ANSWER }).ms, null);
  assert.match(firstReplyOf({ agent: "claude-code", trace: lines([claudeSays(ANSWER)]), times: null, answer: KESSEL_ANSWER }).why, /not noted/);
  assert.match(firstReplyOf({ agent: "claude-code", trace: lines([claudeSays(ANSWER)]), times: [], answer: KESSEL_ANSWER }).why, /not noted/);
});

test("each line's arrival is noted while the session writes, its last ones included", async (t) => {
  const file = join(folder(t), "trace.jsonl");
  const arrivals = await noteArrivals(file);
  await pause(150);
  writeFileSync(file, lines([{ type: "system" }]));
  await pause(700);
  appendFileSync(file, lines([claudeSays(PREAMBLE), claudeSays(ANSWER)]));
  const times = await arrivals.stop();
  assert.equal(times.length, 3);
  assert.ok(times[1] - times[0] >= 400, times.join(", "));
  assert.ok(times[2] >= times[1]);
});

test("a timed session keeps its lines' arrivals beside its trace, and any other keeps none", async (t) => {
  for (const timed of [true, false]) {
    const dir = folder(t);
    const home = join(dir, "home"), brain = join(dir, "brain");
    for (const made of [join(home, "tmp"), brain, join(dir, "login", "sessions")]) mkdirSync(made, { recursive: true });
    const launch = async ({ traceFile, errFile }) => { writeFileSync(errFile, ""); writeFileSync(traceFile, lines([codexSays(ANSWER), { type: "turn.completed", usage: { input_tokens: 1, cached_input_tokens: 0, output_tokens: 1 } }])); return { exit: 0, timedOut: false, ms: 5 }; };
    const { session } = await runAgentSession({ runDir: dir, agent: "codex", login: { codex: join(dir, "login") }, bins: { codex: process.execPath }, dir: join(dir, "s"), world: { home, brain }, cwd: brain, prompt: "p", timeoutMs: 1000, notion: { root: "r", tokenFile: join(dir, "none") }, timed, launch });
    const first = recordFirstReply({ dir: join(dir, "s"), session, checks: [] });
    assert.equal(typeof first.ms === "number", timed, first.why ?? "measured");
  }
});

test("the median, the threshold and the smallest number of samples", () => {
  assert.equal(median([9, 1, 5]), 5);
  assert.equal(median([1, 2, 3, 10]), 2.5);
  const s = (...values) => values.map((v) => v * 1000);
  const fast = compareReplies({ on: s(20, 21, 22, 23, 90), off: s(18, 18, 19, 20, 20) });
  assert.deepEqual([fast.decision, fast.on, fast.off], ["not slower", 22_000, 19_000], "one long session doesn't move the median");
  assert.equal(compareReplies({ on: s(24, 24, 24, 24, 24), off: s(19, 19, 19, 19, 19) }).decision, "not slower", "exactly 5 s is not more than 5 s");
  assert.equal(compareReplies({ on: s(25, 25, 25, 25), off: s(19, 19, 19, 19) }).decision, "slower");
  assert.equal(compareReplies({ on: s(47, 47, 47, 47), off: s(40, 40, 40, 40) }).decision, "not slower", "20 % of 40 s is the larger limit");
  assert.equal(compareReplies({ on: s(49, 49, 49, 49), off: s(40, 40, 40, 40) }).decision, "slower");
  assert.equal(compareReplies({ on: s(49, 49, 49), off: s(40, 40, 40, 40) }).decision, "undecided");
});

test("one form for both agents: a slower one ships the fallback, an unmeasured one leaves it open", () => {
  const by = (claude, codex) => decideFallback({ claude: { decision: claude }, codex: { decision: codex } });
  assert.equal(by("not slower", "not slower"), "keep");
  assert.equal(by("slower", "not slower"), "fallback");
  assert.equal(by("undecided", "slower"), "fallback");
  assert.equal(by("not slower", "undecided"), "undecided");
});

function savedRun(out, agent, side, n, seconds, { passed = true } = {}) {
  const dir = join(out, agent, TIMING[side], `run-${n}`);
  mkdirSync(dir, { recursive: true });
  const say = agent === "codex" ? codexSays : claudeSays;
  writeFileSync(join(dir, "trace.jsonl"), lines([say(PREAMBLE), say(seconds === null ? "Nothing found." : ANSWER)]));
  writeFileSync(join(dir, TIMES_FILE), JSON.stringify([800, (seconds ?? 1) * 1000]));
  return recordFirstReply({ dir, session: { agent: agent === "codex" ? "codex" : "claude-code", ms: 60_000 }, checks: [{ ok: passed }] });
}

test("the command prints both medians and the decision, and counts neither a failed session nor an unmeasured one", (t) => {
  const out = folder(t);
  for (const agent of ["claude", "codex"]) for (let n = 1; n <= SAMPLES; n++) { savedRun(out, agent, "on", n, 20 + n); savedRun(out, agent, "off", n, 19 + n); }
  const tool = () => spawnSync(process.execPath, [join(import.meta.dirname, "..", "eval", "e2e", "lib", "first-reply.mjs"), out], { encoding: "utf8" });
  const good = tool();
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /\| claude \| 23\.0 s \(5 of 5\) \| 22\.0 s \(5 of 5\) \| 1\.0 s \| 5\.0 s \| not slower \|/);
  assert.match(good.stdout, /the read stays after every first reply/);
  savedRun(out, "codex", "on", 1, null);
  assert.equal(JSON.parse(readFileSync(join(out, "codex", TIMING.on, "run-1", FIRST_REPLY_FILE), "utf8")).ms, null);
  assert.equal(readTiming(out).codex.counted.on, NEEDED);
  assert.equal(readTiming(out).codex.decision, "not slower");
  savedRun(out, "codex", "on", 2, 1, { passed: false });
  const open = tool();
  assert.equal(open.status, 1);
  assert.match(open.stdout, /codex, r-brain-tasks-timing run-1: not measured, no message states the answer/);
  assert.match(open.stdout, /codex, r-brain-tasks-timing run-2: its checks failed/);
  assert.match(open.stdout, /undecided/);
  for (let n = 1; n <= SAMPLES; n++) savedRun(out, "claude", "on", n, 40);
  assert.match(renderTiming(readTiming(out)), /the fallback ships/);
  assert.equal(decideFallback(readTiming(folder(t))), "undecided", "no run decides nothing");
});

test("the two timing scenarios run five times in every plan but the short and the core one, taking turns, with no rerun", () => {
  const pair = scenarios().filter((s) => Object.values(TIMING).includes(s.id));
  assert.equal(pair.length, 2);
  for (const s of pair) {
    assert.equal(s.timed, true);
    for (const plan of Object.keys(PLANS)) for (const agent of ["claude", "codex"]) assert.equal(runsFor(s, agent, plan), ["short", "core"].includes(plan) ? 1 : SAMPLES, `${s.id} ${plan}`);
    assert.equal(rerunsAfter(s, "once-rerun", [{ ok: false }]), 0);
  }
  const jobs = (s, agent, count) => Array.from({ length: count }, (_, i) => ({ s, agent, n: i + 1 }));
  const other = { id: "other" };
  const order = takeTurns([...jobs(other, "claude", 1), ...pair.flatMap((s) => jobs(s, "claude", 2)), ...jobs({ id: "last" }, "claude", 1)]).map(({ s, n }) => `${s.id} ${n}`);
  assert.deepEqual(order, ["other 1", `${TIMING.on} 1`, `${TIMING.off} 1`, `${TIMING.on} 2`, `${TIMING.off} 2`, "last 1"]);
});
