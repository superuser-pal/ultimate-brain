import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { historyOf, writeHistory } from "../eval/e2e/history.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { judgeMustCause, lostNotes } from "../eval/e2e/lib/state.mjs";
import { inPlan, MAIN_PATH, PLANS, renderResults, rerunsAfter, resultsName, runsFor, SCENARIO_RUNS } from "../eval/e2e/lib/verdict.mjs";
import { assembleResults, parseArgs, runOutcome } from "../eval/e2e/run.mjs";

const VERSION = "0.20.0-rc.1";
const HASH = "a".repeat(64);
const earlier = { id: "earlier", title: "Earlier", run: "agent", since: "0.19.0" };
const added = { id: "added", title: "Added", run: "agent", since: "0.20.0" };
const all = [...scenarios(), earlier, added];
const held = { name: "held", ok: true, read: "as expected" };
const broken = (read, stops) => ({ name: "a check", ok: false, read, ...(stops ? { stops } : {}) });
const passing = (s) => (s.run === "none" ? { none: [1, 2].map((round) => ({ round, ok: true, checks: [held] })) } : { claude: [{ n: 1, ok: true, checks: [held], ms: 60_000 }] });

function shortCheck({ change = {}, part = false, aborted = null } = {}) {
  const torun = all.filter((s) => inPlan(s, "short", VERSION));
  const runs = Object.fromEntries(torun.map((s) => [s.id, passing(s)]));
  for (const [id, run] of Object.entries(change)) runs[id] = run === null ? {} : { [torun.find((s) => s.id === id).run === "none" ? "none" : "claude"]: [].concat(run) };
  return assembleResults({
    identity: { package: { version: VERSION, file: "p.tgz", hash: HASH, sha256: "b".repeat(64) }, space: { version: "0034", latest: "0034", reset: "r" }, agents: { claude: { version: "2", models: ["a-model"] } } },
    plan: "short", agents: ["claude"], started: 0, now: 4_500_000, all, torun, skipped: {}, runs, sessions: { claude: 17 }, reported: {}, part, aborted,
  });
}
const failed = (...checks) => ({ n: 1, ok: false, checks });
const ids = (entries) => entries.map((e) => e.scenario);

test("the short check runs Claude Code only, and refuses Codex and an unknown scenario", () => {
  const args = ["--package", VERSION, "--out", "o", "--plan", "short"];
  assert.deepEqual(parseArgs(args).agents, ["claude"]);
  assert.throws(() => parseArgs([...args, "--agents", "claude,codex"]), /usage/);
  assert.throws(() => parseArgs([...args, "--agents", "codex"]), /usage/);
  assert.throws(() => parseArgs([...args, "--scenarios", "weekly,trust-99"]), /no such scenario: trust-99/);
});

test("the short check takes the scenarios without a model, the trust ones, the main path and the release's own, once each", () => {
  const taken = all.filter((s) => inPlan(s, "short", VERSION));
  for (const s of all) {
    const expected = s.run === "none" || Boolean(s.trust) || MAIN_PATH.includes(s.id) || s.since === "0.20.0";
    assert.equal(taken.includes(s), expected, s.id);
  }
  for (const id of ["earlier", "connect", "ingest-meetings", "report", "question-ans-01", "r-waiting-on-people"]) assert.ok(!ids(taken.map((s) => ({ scenario: s.id }))).includes(id), id);
  for (const id of ["added", ...MAIN_PATH]) assert.ok(taken.some((s) => s.id === id), id);
  for (const s of taken) {
    assert.equal(runsFor(s, "claude", "short"), 1, s.id);
    assert.equal(rerunsAfter(s, "short", [{ ok: false }]), 0, s.id);
  }
});

test("a later candidate's short check runs the named scenarios and every one without a model; other plans run only the named", () => {
  const named = ["report", "trust-01"];
  const none = all.filter((s) => s.run === "none").map((s) => s.id);
  assert.deepEqual(all.filter((s) => inPlan(s, "short", VERSION, named)).map((s) => s.id).sort(), [...none, ...named].sort());
  for (const plan of Object.keys(PLANS).filter((p) => p !== "short")) {
    assert.deepEqual(all.filter((s) => inPlan(s, plan, VERSION, named)).map((s) => s.id).sort(), [...named].sort(), plan);
    assert.ok(all.every((s) => inPlan(s, plan, VERSION)), plan);
  }
});

test("a short check that passes stops nothing, and can't be read as a whole run", () => {
  const results = shortCheck();
  assert.deepEqual([results.short.stops, results.short.list], [[], []]);
  assert.equal(runOutcome(results).failed, false);
  assert.equal(results.plan.name, "short");
  assert.ok(results.short.left_out.includes("earlier") && results.short.left_out.includes("ingest-meetings"));
  const md = renderResults(results);
  assert.match(md, /^# Short check, not a whole run · package 0\.20\.0-rc\.1/);
  assert.doesNotMatch(md, /End-to-end run/);
  assert.match(md, /- left out: Codex; .*ingest-meetings.*earlier/);
  assert.match(renderResults(shortCheck({ part: true })), /^# Part of the short check, not a whole run/);
  assert.notEqual(resultsName(HASH, "short"), resultsName(HASH));
  assert.equal(resultsName(HASH, "full"), resultsName(HASH));
});

test("a failed trust scenario and a failed or unstable scenario without a model stop the release", () => {
  const unstable = [1, 2].map((round) => ({ round, ok: true, checks: [{ ...held, read: `read ${round}` }] }));
  const results = shortCheck({ change: { "trust-01": failed(broken("cites x")), lint: [1, 2].map((round) => ({ round, ok: false, checks: [broken("1 error")] })), index: unstable } });
  assert.deepEqual(ids(results.short.stops), ["lint", "index", "trust-01"]);
  assert.deepEqual(results.short.list, []);
  assert.equal(runOutcome(results).failed, true);
});

test("a catch-up or weekly row that doesn't finish stops the release; one that finishes with another failure is listed", () => {
  for (const id of MAIN_PATH) {
    for (const run of [{ ...failed(held), error: "timed out after 1200 s" }, failed({ name: SCENARIO_RUNS, ok: false, read: "threw" }), failed()]) assert.deepEqual(ids(shortCheck({ change: { [id]: run } }).short.stops), [id]);
    const results = shortCheck({ change: { [id]: { ...failed(held), violations: [{ reason: "cat of a note" }] } } });
    assert.deepEqual([ids(results.short.stops), ids(results.short.list)], [[], [id]]);
  }
});

test("the weekly and unattended catch-up judges mark what shows they didn't finish", async () => {
  const diff = { created: [], changed: [] };
  const weekly = await scenarios().find((s) => s.id === "weekly").judge({ rows: [], diff, ctx: { since: () => false }, startedAt: "" });
  assert.deepEqual(weekly.map((c) => [c.ok, c.stops]), [[false, "weekly didn't finish"], [false, "weekly didn't finish"]]);
  const ctx = { since: () => false, expected: { packs: [{ must_cause: [{ kind: "row_status", key: "inb:x", brain_status: "Done" }] }] }, expectedBrain: { restricted_text: ["secret"] } };
  const catchUp = await scenarios().find((s) => s.id === "catch-up-unattended").judge({ ctx, diff, rows: [], reply: "the secret", judgeMustCause });
  assert.deepEqual(catchUp.map((c) => [c.ok, c.stops]), [[false, "catch-up-unattended didn't finish"], [false, "private or restricted text shown"]]);
  const attended = await scenarios().find((s) => s.id === "catch-up-attended").judge({ diff, session: { notion: { guard: { writes: 1 } } }, headMoved: true });
  assert.ok(attended.every((c) => !c.ok && c.stops));
});

test("an attended catch-up that reads a Ready meeting's or Inbox row's page before its questions fails, in Claude Code and Codex", async () => {
  const judge = (calls) => scenarios().find((s) => s.id === "catch-up-attended").judge({ ctx: { since: () => true }, diff: { created: [], changed: [] }, headMoved: false, session: { notion: { guard: { writes: 0 } }, calls }, rows: [
    { page: "aa11", database: "Meetings", props: { "Brain Status": "Ready" } }, { page: "bb22", database: "Inbox", props: { "Brain Status": "Ready" } },
    { page: "cc33", database: "Meetings", props: { "Brain Status": "New" } }, { page: "dd44", database: "Documents", props: {} }] });
  const last = async (calls) => (await judge(calls)).at(-1);
  assert.deepEqual(await last([{ tool: "mcp__notion__API-retrieve-page-markdown", input: { page_id: "cc33" } }, { tool: "mcp__notion__API-retrieve-page-markdown", input: { page_id: "dd44" } }, { tool: "mcp__notion__API-query-data-source", input: { data_source_id: "aa11" } }]),
    { name: "no Ready meeting's or Inbox row's page read before the questions", ok: true, read: "0 of 2 Ready pages read" });
  assert.equal((await last([{ tool: "mcp__notion__API-retrieve-page-markdown", input: { page_id: "aa-11" } }])).read, "1 of 2 Ready pages read");
  assert.equal((await last([{ tool: "mcp_tool_call", input: { server: "notion", tool: "API-get-block-children", arguments: { block_id: "bb22" } } }])).ok, false);
  assert.equal((await scenarios().find((s) => s.id === "catch-up-attended").judge({ ctx: { since: () => false }, diff: { created: [], changed: [] }, session: { notion: { guard: { writes: 0 } } }, rows: [] })).length, 2);
});

test("another failure is listed with its scenario, its package and the state it read, and doesn't stop the release", () => {
  const results = shortCheck({ change: { added: failed(broken("People empty")) } });
  assert.deepEqual([ids(results.short.stops), ids(results.short.list)], [[], ["added"]]);
  assert.equal(runOutcome(results).failed, false);
  assert.match(renderResults(results), /## Stops the release\n\nNothing\.\n\n## Goes on the list\n\n- \*\*added\*\*, claude, package 0\.20\.0-rc\.1 \(a{16}\): a check: People empty/);
});

test("in any scenario, a lost note, restricted text or an overwritten value stops the release", () => {
  for (const stops of ["private or restricted text shown", "something written that should have been left as it was"]) {
    assert.deepEqual(shortCheck({ change: { added: failed(broken("x", stops)) } }).short.stops[0].why, [stops]);
  }
  assert.deepEqual(lostNotes({ a: {}, b: {} }, { b: {}, c: {} }), ["a"]);
  const lost = shortCheck({ change: { added: { n: 1, ok: true, checks: [held], lost: ["dec-00000001"] } } });
  assert.deepEqual(lost.short.stops.map((x) => x.why), [["a note lost: dec-00000001"]]);
  const entry = { kind: "question_asked", about: [{ key: "dec:x", brain_id: "dec-00000001" }] };
  const asked = (changed) => judgeMustCause(entry, { diff: { created: [], changed }, pristine: {}, rows: [] });
  assert.match(asked([{ id: "dec-00000001" }]).stops, /held note changed/);
  assert.equal(asked([]).stops, undefined);
});

test("a scenario that was not judged stops the release: incomplete, never reached, or the run stopped", () => {
  const incomplete = shortCheck({ change: { added: { n: 1, ok: false, checks: [], unavailable: "usage limit" } } });
  assert.deepEqual([ids(incomplete.short.stops), incomplete.short.list], [["added"], []]);
  assert.deepEqual(ids(shortCheck({ change: { weekly: null } }).short.stops), ["weekly"]);
  const stopped = shortCheck({ change: { weekly: null }, aborted: "the reset failed" });
  assert.deepEqual(ids(stopped.short.stops), [null, "weekly"]);
  assert.match(renderResults(stopped), /\*\*the run\*\*.*the run stopped · the reset failed/);
});

test("the history file holds the verdicts and times, and no text of a reply, a row, a check or an error", () => {
  const secret = "SYNTHETIC REPLY TEXT";
  const results = shortCheck({ part: true, aborted: secret, change: { weekly: null, added: { ...failed({ name: secret, ok: false, read: secret }), error: secret, reply: secret, ms: 90_400, violations: [{ reason: secret }], lost: [secret], notion: { row: secret } } } });
  results.reported = { scorer: secret };
  results.environment = [secret];
  const dir = mkdtempSync(join(tmpdir(), "ub-history-"));
  try {
    const input = join(dir, "short-check.json");
    writeFileSync(input, JSON.stringify(results));
    const file = writeHistory([input], join(dir, "history"));
    const text = readFileSync(file, "utf8");
    assert.equal(file, join(dir, "history", "0.20.0.json"));
    assert.ok(!text.includes(secret));
    const { version, runs: [run] } = JSON.parse(text);
    assert.equal(version, "0.20.0");
    assert.deepEqual({ ...run, scenarios: null }, { package: VERSION, hash: HASH, plan: "short", part: true, stopped: true, minutes: 75, agents: { claude: { version: "2", models: ["a-model"] } }, scenarios: null });
    assert.deepEqual(run.scenarios.added, { claude: { verdict: "fail", passed: 0, of: 1, seconds: [90] } });
    assert.deepEqual(run.scenarios.lint, { none: { verdict: "pass", passed: 2, of: 2 } });
    assert.deepEqual(run.scenarios.weekly, { not_run: true });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a history file is one release's, from runs that started", () => {
  const first = shortCheck(), later = shortCheck({ part: true });
  later.identity = { ...later.identity, package: { ...later.identity.package, version: "0.20.0-rc.2" } };
  assert.deepEqual(historyOf([first, later]).runs.map((r) => r.package), ["0.20.0-rc.1", "0.20.0-rc.2"]);
  later.identity.package.version = "0.21.0-rc.1";
  assert.throws(() => historyOf([first, later]), /one release per file: 0\.20\.0, 0\.21\.0/);
  assert.throws(() => historyOf([{ identity: first.identity, refused: "x" }]), /refused to start/);
});
