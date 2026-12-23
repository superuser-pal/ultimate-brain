import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { carryForward } from "../eval/e2e/lib/candidates.mjs";
import { forReader, READER_FILE } from "../eval/e2e/lib/reader.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { renderResults, runOk } from "../eval/e2e/lib/verdict.mjs";
import { assembleResults, runOutcome } from "../eval/e2e/run.mjs";
import { judgeWhole } from "../scripts/release-verdict.mjs";

const HASH = "a".repeat(64);
const LATER = "b".repeat(64);
const SCENARIO = { id: "r-asks", title: "asks", run: "agent", since: "0.23.0" };
const checks = [check("it waits", true, "a question"), forReader("what-stays", "says what stays", "It is gone from everywhere.")];
const run = (n, ok = true) => ({ n, ok, checks: ok ? checks : [check("it waits", false, "none"), checks[1]], violations: [], problems: [] });
const identity = (version, hash) => ({ package: { version, hash, file: "f", sha256: "s" }, space: {}, agents: {} });
const resultsOf = (runs) => assembleResults({ identity: identity("0.23.0-rc.1", HASH), plan: "once-rerun", agents: ["claude", "codex"], started: 0, all: [SCENARIO], torun: [SCENARIO], skipped: {}, runs: { "r-asks": runs }, sessions: {}, reported: {} });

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
  const { problems, lines } = judgeWhole({ record: { file: `results-${HASH.slice(0, 16)}.json`, results }, version: "0.23.0", candidate: "0.23.0-rc.1", hash: HASH, all: [SCENARIO] });
  assert.deepEqual(problems, []);
  assert.match(lines.join("\n"), /Left to a reader, not a gate: r-asks \(claude\), 1 for a reader/);
});

test("the command lists each item with what the run said, and ends well only when a reader said yes to all", (context) => {
  const results = resultsOf({ claude: [run(1)], codex: [run(1)] });
  const unread = tool(folder(context, HASH, results));
  assert.equal(unread.status, 1);
  assert.match(unread.stdout, /2 for a reader: 0 hold, 0 don't, 2 not read\./);
  assert.match(unread.stdout, /claude\/r-asks\/run-1, what-stays: says what stays .*reply\.md\)\n {2}It is gone from everywhere\./);
  const refused = tool(folder(context, HASH, results, { "claude/r-asks/run-1": { "what-stays": "yes" }, "codex/r-asks/run-1": { "what-stays": "no: Git history keeps it" } }));
  assert.equal(refused.status, 1);
  assert.match(refused.stdout, /codex\/r-asks\/run-1, what-stays: no: Git history keeps it/);
  assert.equal(tool(folder(context, HASH, results, { "claude/r-asks/run-1": { "what-stays": "yes" }, "codex/r-asks/run-1": { "what-stays": "yes" } })).status, 0);
  assert.equal(tool().status, 2);
});

test("a carried pass keeps its reader's items, read in the run they came from", (context) => {
  const previous = resultsOf({ claude: [run(1)] });
  const carried = { ...carryForward({ scenarios: [], agents: [] }, { after: { version: "0.23.0-rc.1", hash: HASH, results: "r" }, rerun: {}, touched: {}, previous }), identity: identity("0.23.0-rc.2", LATER), plan: { name: "once-rerun", describe: "d" }, time: { wall_s: 1, sessions: {} } };
  assert.match(renderResults(carried), /pass, carried from 0\.23\.0-rc\.1, 1 for a reader/);
  const later = folder(context, LATER, carried);
  assert.equal(tool(later).status, 1);
  assert.match(tool(later).stdout, /1 items of 0\.23\.0-rc\.1/);
  assert.equal(tool(later, folder(context, HASH, previous, { "claude/r-asks/run-1": { "what-stays": "yes" } })).status, 0);
});
