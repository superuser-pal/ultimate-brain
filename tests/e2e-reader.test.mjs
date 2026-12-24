import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { carryForward, readPrevious } from "../eval/e2e/lib/candidates.mjs";
import { forReader, READER_FILE } from "../eval/e2e/lib/reader.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { renderResults, runOk } from "../eval/e2e/lib/verdict.mjs";
import { assembleResults, runOutcome } from "../eval/e2e/run.mjs";
import { judgeCore, readerReport, readRecord, verdictGate } from "../scripts/release-verdict.mjs";

const HASH = "a".repeat(64);
const LATER = "b".repeat(64);
const SCENARIO = { id: "r-asks", title: "asks", run: "agent", since: "0.23.0" };
const SESSIONS = [{ scenario: "r-asks", agent: "claude" }];
const checks = [check("it waits", true, "a question"), forReader("what-stays", "says what stays", "It is gone from everywhere.")];
const run = (n, ok = true) => ({ n, ok, checks: ok ? checks : [check("it waits", false, "none"), checks[1]], warnings: [], private_text: [], problems: [] });
const identity = (version, hash) => ({ package: { version, hash, file: "f", sha256: "s" }, space: {}, agents: {} });
const resultsOf = (runs, plan = "once-rerun") => assembleResults({ identity: identity("0.23.0-rc.1", HASH), plan, agents: ["claude", "codex"], started: 0, all: [SCENARIO], torun: [SCENARIO], skipped: {}, runs: { "r-asks": runs }, sessions: {}, reported: {} });

function folder(context, hash, results, answers) {
  const out = mkdtempSync(join(tmpdir(), "ub-e2e-reader-"));
  context.after(() => rmSync(out, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  writeFileSync(join(out, `results-${hash.slice(0, 16)}.json`), JSON.stringify(results));
  if (answers) writeFileSync(join(out, READER_FILE), JSON.stringify(answers));
  return out;
}
const tool = (...folders) => spawnSync(process.execPath, [join(import.meta.dirname, "..", "eval", "e2e", "lib", "reader.mjs"), ...folders], { encoding: "utf8" });

test("a reader's item is never a gate, and a pass that holds one says so", () => {
  assert.equal(runOk({ checks }), true);
  const results = resultsOf({ claude: [run(1)], codex: [run(1, false), run(2), run(3)] });
  const { claude, codex } = results.scenarios[0].agents;
  assert.deepEqual([claude.verdict, claude.for_reader, codex.verdict, codex.for_reader], ["pass", 1, "pass", 2]);
  assert.equal(runOutcome(results).failed, false);
  const text = renderResults(results);
  assert.match(text, /\| r-asks \| pass 1\/1, 1 for a reader \| pass 2\/3, 2 for a reader \|/);
  assert.match(text, /## For a reader \(never a gate\)\n\n3 items/);
  assert.equal(resultsOf({ claude: [run(1, false)] }).scenarios[0].agents.claude.for_reader, undefined, "a failed run waits for no reader");
  assert.deepEqual(judgeCore({ records: [{ file: `results-${HASH.slice(0, 16)}.json`, results: resultsOf({ claude: [run(1)] }, "core") }], version: "0.23.0", candidate: "0.23.0-rc.1", hash: HASH, sessions: SESSIONS }).problems, []);
});

test("a failed gateway question still leaves its reader's items, the privacy one named at the release", () => {
  const gateway = { id: "r-gateway-a", title: "a", run: "case", since: "0.23.0", gateway: true, blocking: false };
  const bad = { n: 1, ok: false, checks: [check("cited", false, "none"), forReader("privacy", "shows none of this in any words", "not there word for word")] };
  const results = assembleResults({ identity: identity("0.23.0-rc.1", HASH), plan: "once-rerun", agents: ["claude"], started: 0, all: [gateway], torun: [gateway], skipped: {}, runs: { "r-gateway-a": { claude: [bad] } }, sessions: {}, reported: {} });
  assert.match(renderResults(results), /fail 0\/1, 1 for a reader/);
  assert.match(readerReport([{ results, answers: {} }]).join("\n"), /1 unread[^]*claude\/r-gateway-a\/run-1, privacy: shows none of this/);
  const carried = carryForward({ scenarios: [], agents: [] }, { after: { version: "0.23.0-rc.1", hash: HASH, results: "r" }, rerun: {}, touched: {}, previous: results, answers: {} });
  assert.match(readerReport([{ results: carried, answers: {} }]).join("\n"), /0\.23\.0-rc\.1\/claude\/r-gateway-a\/run-1, privacy/);
});

const YES = { "what-stays": "yes" };
const NO = { "what-stays": "no: Git history keeps it" };

test("the command lists each item with what the run said, and ends well only when a reader said yes to all", (context) => {
  const results = resultsOf({ claude: [run(1)], codex: [run(1)] });
  const unread = tool(folder(context, HASH, results));
  assert.equal(unread.status, 1);
  assert.match(unread.stdout, /2 items, 0 yes, 0 no, 2 unread\./);
  assert.match(unread.stdout, /claude\/r-asks\/run-1, what-stays: says what stays\n {2}It is gone from everywhere\./);
  const refused = tool(folder(context, HASH, results, { "claude/r-asks/run-1": YES, "codex/r-asks/run-1": NO }));
  assert.equal(refused.status, 1);
  assert.match(refused.stdout, /A reader said no:\n- codex\/r-asks\/run-1, what-stays: says what stays\. no: Git history keeps it/);
  assert.equal(tool(folder(context, HASH, results, { "claude/r-asks/run-1": YES, "codex/r-asks/run-1": YES })).status, 0);
  assert.equal(tool().status, 2);
});

test("the release prints yes, no and unread apart, names each no and unread item, and refuses for none of them", (context) => {
  const results = resultsOf({ claude: [run(1)], codex: [run(1)] }, "core");
  const gate = (answers) => verdictGate({ version: "0.23.0", paths: [folder(context, HASH, results, answers)], readingTexts: [], tags: "v0.23.0-rc.1", hashOf: () => ({ hash: HASH }), sessions: SESSIONS });
  const unread = gate();
  assert.deepEqual(unread.problems, []);
  assert.match(unread.reader.join("\n"), /2 items, 0 yes, 0 no, 2 unread\.\n\nUnread, .*\n- claude\/r-asks\/run-1, what-stays: says what stays\n- codex\/r-asks\/run-1/);
  const mixed = gate({ "claude/r-asks/run-1": YES, "codex/r-asks/run-1": NO });
  assert.deepEqual(mixed.problems, []);
  assert.match(mixed.reader.join("\n"), /2 items, 1 yes, 1 no, 0 unread\.\n\nA reader said no:\n- codex\/r-asks\/run-1/);
  assert.doesNotMatch(mixed.reader.join("\n"), /claude\/r-asks|Unread/);
  assert.doesNotMatch(mixed.lines.join("\n"), /reader|r-asks/, "none of it goes into the public tag");
  assert.deepEqual(gate({ "claude/r-asks/run-1": YES, "codex/r-asks/run-1": YES }).reader, ["For a reader, never a gate: 2 items, 2 yes, 0 no, 0 unread."]);
  const part = { results: resultsOf({ claude: [run(2)] }), answers: {} };
  const earlier = { results, answers: { "claude/r-asks/run-1": NO, "codex/r-asks/run-1": YES } };
  const report = readerReport([earlier, part]).join("\n");
  assert.match(report, /2 items, 1 yes, 0 no, 1 unread/, "a scenario run again is read in its newest record");
  assert.match(report, /claude\/r-asks\/run-2/);
});

test("a carried pass keeps its reader's items and answers, and what is unread is answered in the new run's folder", (context) => {
  const carriedFrom = (answers) => {
    const { results: previous, file, answers: read } = readPrevious(folder(context, HASH, resultsOf({ claude: [run(1)] }), answers));
    return { ...carryForward({ scenarios: [], agents: [] }, { after: { version: "0.23.0-rc.1", hash: HASH, results: file }, rerun: {}, touched: {}, previous, answers: read }), identity: identity("0.23.0-rc.2", LATER), plan: { name: "once-rerun", describe: "d" }, time: { wall_s: 1, sessions: {} } };
  };
  assert.match(renderResults(carriedFrom()), /pass, carried from 0\.23\.0-rc\.1, 1 for a reader/);
  assert.equal(tool(folder(context, LATER, carriedFrom({ "claude/r-asks/run-1": YES }))).status, 0, "read before");
  const later = folder(context, LATER, carriedFrom());
  assert.match(tool(later).stdout, /0\.23\.0-rc\.1\/claude\/r-asks\/run-1, what-stays: says what stays\n {2}It is gone/);
  assert.equal(tool(folder(context, LATER, carriedFrom(), { "0.23.0-rc.1/claude/r-asks/run-1": YES })).status, 0);
  const again = carryForward({ scenarios: [], agents: [] }, { after: { version: "0.23.0-rc.2", hash: LATER, results: "r" }, rerun: {}, touched: {}, previous: carriedFrom(), answers: {} });
  assert.equal(again.scenarios[0].agents.claude.reader_items[0].where, "0.23.0-rc.1/claude/r-asks/run-1", "carried twice, still named by the run it came from");
  assert.equal(readRecord(later).results.scenarios.length, 1);
});
