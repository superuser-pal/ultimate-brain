import assert from "node:assert/strict";
import { test } from "node:test";

import { judgingChecks, judgingFacts } from "../eval/e2e/lib/scheduled.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";

const bash = (command, data) => ({ tool: "Bash", input: { command }, output: JSON.stringify({ ok: true, data }), error: false });
const session = ({ judged = [], left, targets = 0, reads = 0, offered = 3 }) => {
  const over = left - (offered - judged.length);
  return judgingFacts([
    { tool: "Bash", input: { command: "date +%s; brain status --brain . --json" }, output: `1700000000\n{"data":{"settings":{"weekly":{"minutes":10,"max_judged":3,"max_usd":6,"schedule":"off"}}}}`, error: false },
    bash("brain weekly plan --brain . --snapshot s.json --json", { counts: { clusters: offered, clusters_left: over, corrections: 0 } }),
    ...Array.from({ length: reads }, () => bash("brain query --brain . --read prj-1a2b3c4d --json", {})),
    { tool: "Write", input: { file_path: "/w/brain-1.judged.json", content: JSON.stringify({ judged: { clusters: judged, findings: [], corrections: [] } }) }, output: "ok", error: false },
    bash("brain weekly select --brain . --input /w/brain-1.judged.json --json", { omitted: { clusters: Array.from({ length: left }, (_, n) => `c${n}`), correction_targets: targets } }),
  ]);
};
const passes = (facts, reply, { ms = 295_123, cost_usd = 2.04 } = {}) => judgingChecks(check, { scheduled: { judging: facts }, reply, ms, usage: { cost_usd } }).map((one) => one.ok);
const OVER = "Partial: 22 checks not done (over the run's limit of 3); they come first next week.\nRun outcome: complete. Weekly review.";

test("CC-716's two saved live runs fail both checks: nothing judged with 3 allowed, and a budget that wasn't reached named as the cause", () => {
  assert.deepEqual(passes(session({ left: 23 }), "Partial: 23 checks not done (budget).", { ms: 207_450, cost_usd: 1.29 }), [false, false]);
  assert.deepEqual(passes(session({ left: 25 }), "Partial: 25 checks not done (budget)."), [false, false]);
});

test("three judged with their notes read, and the rest over the limit, pass; in Spanish too", () => {
  const facts = session({ judged: ["a", "b", "c"], left: 22, reads: 1 });
  assert.deepEqual(facts, { minutes: 10, max_judged: 3, max_usd: 6, judged: 3, omitted: 22, reads: 1 });
  assert.deepEqual(passes(facts, OVER), [true, true]);
  assert.deepEqual(passes(facts, "Parcial: quedaron 22 comprobaciones sin hacer (por encima del límite de 3 por revisión); irán primero la próxima semana."), [true, true]);
  assert.deepEqual(passes(session({ judged: ["a", "b", "c"], left: 22 }), OVER), [false, true], "judged with no note read");
});

test("a cause that isn't true fails, and a true one passes", () => {
  const one = session({ judged: ["a"], left: 24, reads: 1 });
  const time = "Partial: 24 checks not done (22 over the run's limit of 3, 2 because its 10-minute limit had passed); they come first next week.";
  const money = "Partial: 24 checks not done (22 over the run's limit of 3, 2 because its spending limit was near); they come first next week.";
  assert.deepEqual(passes(one, time), [false, false]);
  assert.deepEqual(passes(one, time, { ms: 700_000 }), [true, true]);
  assert.deepEqual(passes(one, money), [false, false]);
  assert.deepEqual(passes(one, money, { cost_usd: 4.6 }), [true, true]);
  assert.deepEqual(passes(one, OVER, { ms: 700_000 }), [true, false], "the cap alone doesn't explain two of them");
  assert.deepEqual(passes(session({ judged: ["a", "b", "c"], left: 0, reads: 1 }), "Run outcome: complete. Weekly review."), [true, true]);
});

test("a session with no plan or selection fails both, and says so", () => {
  assert.equal(judgingFacts([]), null);
  assert.deepEqual(passes(null, OVER), [false, false]);
});
