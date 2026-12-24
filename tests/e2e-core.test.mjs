import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { CORE, cutByLimit, expectedText, expectedTime, minutesOf, nameOf, sessionsIn, timeLimit, wholeTime } from "../eval/e2e/lib/core.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { agentsFor, ENVIRONMENT, renderResults, resultsName, runsFor, verdictOf } from "../eval/e2e/lib/verdict.mjs";
import { prepScheduled, scheduledPrompt } from "../eval/e2e/lib/scheduled.mjs";
import { rehearse, rehearseSession } from "../eval/e2e/rehearse.mjs";
import { agentRun, assembleResults, caseRun, notionLane, parseArgs, runOutcome, sessionTimes } from "../eval/e2e/run.mjs";
import { copyWorld, worldAt } from "../eval/memory-0.12/native/lib/world.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const MINUTE = 60_000;
const byId = (id) => scenarios().find((s) => s.id === id);
const POSIX = { skip: process.platform === "win32" ? "the stand-in brain and claude on PATH are shell scripts" : false };
const WANTED = ["--package", "0.23.0-rc.1", "--out", "o", "--plan", "core"];

test("the core live test's list fits its two hours, resets and setup counted, and names real sessions once each (0180 §2)", () => {
  assert.equal(CORE.limit_minutes, 120);
  const { minutes, unmeasured } = expectedTime(CORE.sessions);
  assert.ok(minutes <= CORE.limit_minutes, `the list needs ${minutes} minutes: a new scenario replaces one or fits`);
  assert.deepEqual(unmeasured, []);
  assert.deepEqual(CORE.beside, [{ what: "the Spanish retrieval test (eval/retrieval-0.24-es)", minutes: 2 }], "run by hand in the same two hours, so it counts");
  assert.equal(wholeTime().minutes, minutes + 2);
  assert.ok(wholeTime().minutes <= CORE.limit_minutes, `with what runs beside the list, ${wholeTime().minutes} minutes`);
  assert.deepEqual(sessionsIn(CORE.sessions.map(nameOf).join(",")), CORE.sessions.map(({ scenario, agent }) => ({ scenario, agent })));
  for (const s of CORE.sessions) assert.ok(Number.isInteger(s.minutes) && s.minutes >= 1 && s.minutes < CORE.session_minutes, nameOf(s));
});

test("the scheduled sessions come first, so the six minutes their wrapper needs are always free, and the three Spanish ones are on the list (CC-702)", () => {
  const scheduled = CORE.sessions.map(({ scenario }) => Boolean(byId(scenario).scheduled));
  assert.deepEqual(scheduled, [...scheduled].sort((a, b) => Number(b) - Number(a)));
  assert.deepEqual(CORE.sessions.slice(0, 2).map(({ scenario }) => scenario), ["r-scheduled-catch-up", "r-scheduled-weekly"]);
  const minutes = Object.fromEntries(CORE.sessions.map((s) => [s.scenario, s.minutes]));
  for (const id of ["r-spanish-words-1", "r-spanish-words-2", "r-spanish-row"]) {
    assert.ok(minutes[id] >= 1, id);
    assert.deepEqual([byId(id).since, byId(id).agents], ["0.24.0", ["claude"]]);
  }
});

test("a list that doesn't fit is refused before the run starts, and the time it needs is stated", () => {
  const more = scenarios().filter((s) => s.run === "agent" && agentsFor(s, ["codex"]).length).slice(0, 12).map((s) => ({ scenario: s.id, agent: "codex" }));
  assert.throws(() => parseArgs([...WANTED, "--pairs", more.map(nameOf).join(",")]), /these sessions need about 126 minutes, counting 10 for each session never measured .*, and the limit is 120: name fewer/);
  assert.equal(expectedText(expectedTime([{ scenario: "r-forget-asked", agent: "claude" }])), "about 8 minutes");
  assert.equal(minutesOf({ scenario: "r-forget-asked", agent: "codex" }), CORE.unmeasured_minutes, "a time measured in one agent isn't the other's");
});

test("--plan core runs its list or the sessions --pairs names, once each, and its limit can only go down", () => {
  const whole = parseArgs(WANTED);
  assert.deepEqual([whole.sessions.length, whole.agents, whole.limit], [CORE.sessions.length, ["claude"], 120]);
  const named = parseArgs([...WANTED, "--pairs", "weekly/codex, trust-01/claude", "--limit", "45"]);
  assert.deepEqual([named.sessions, named.agents, named.scenarios, named.limit], [[{ scenario: "weekly", agent: "codex" }, { scenario: "trust-01", agent: "claude" }], ["codex", "claude"], ["weekly", "trust-01"], 45]);
  for (const s of scenarios().filter((one) => one.run !== "none")) for (const agent of agentsFor(s, ["claude", "codex"])) assert.equal(runsFor(s, agent, "core"), 1, `${s.id} ${agent}`);
  assert.equal(resultsName("a".repeat(64), "core"), `results-${"a".repeat(16)}`);
  const refused = (why, ...args) => assert.throws(() => parseArgs([...WANTED, ...args]), why);
  refused(/no such session: weekly$/, "--pairs", "weekly");
  refused(/no such session: nothing\/claude/, "--pairs", "nothing/claude");
  refused(/no such session: lint\/claude/, "--pairs", "lint/claude");
  refused(/no such session: weekly\/gemini/, "--pairs", "weekly/gemini");
  refused(/named twice, and a session runs once: weekly\/claude/, "--pairs", "weekly/claude,weekly/claude");
  refused(/--pairs takes/, "--pairs", "");
  refused(/at most 120 minutes \(0180\): --limit can only be lower/, "--limit", "240");
  refused(/usage/, "--limit", "0");
  refused(/takes no --agents, --after/, "--agents", "claude", "--after", "x");
  assert.throws(() => parseArgs(["--package", "x", "--out", "o", "--pairs", "weekly/claude"]), /--pairs names the sessions of --plan core/);
  assert.equal(parseArgs(["--package", "x", "--out", "o", "--limit", "30"]).limit, 30, "another plan takes a limit too");
  assert.equal(parseArgs(["--package", "x", "--out", "o"]).limit, 0);
});

test("a session starts only when its minutes fit before the limit, with the last reset kept free, and one that overruns is cut there", () => {
  let now = 0;
  const limit = timeLimit({ minutes: 120, reserve: 3, started: 0, now: () => now });
  now = 100 * MINUTE;
  assert.equal(limit.skip(16), null);
  assert.equal(limit.timeout(25 * MINUTE), 17 * MINUTE);
  assert.equal(limit.timeout(25 * MINUTE, 6 * MINUTE), 11 * MINUTE, "a scheduled session's own extra time is inside the limit");
  assert.equal(limit.timeout(5 * MINUTE), 5 * MINUTE);
  now = 105 * MINUTE;
  assert.equal(limit.skip(16), "not run: it needs about 16 minutes, and the run's 120-minute limit leaves 12");
  assert.equal(limit.left(), 15 * MINUTE);
  now = 130 * MINUTE;
  assert.equal(limit.timeout(MINUTE), 1_000);
  assert.deepEqual([timeLimit({}).skip(500), timeLimit({}).timeout(7), timeLimit({}).left()], [null, 7, Infinity]);
  const cut = { timed_out: true, private_text: [], isolation: { problems: [] } };
  assert.equal(cutByLimit({ session: cut, given: 5, allowed: 9 }), true);
  assert.equal(cutByLimit({ session: cut, given: 9, allowed: 9 }), false, "its own time limit is a failure");
  assert.equal(cutByLimit({ session: { ...cut, private_text: [{}] }, given: 5, allowed: 9 }), false, "private text shown stays a failure");
});

test("a scheduled session starts only when its minutes fit beside the six its wrapper takes off, and the list still starts every session", () => {
  let now = 0;
  const progress = { limit: { reached: false } };
  const { late, timeFor } = sessionTimes({ limit: timeLimit({ minutes: 120, reserve: 3, started: 0, now: () => now }), progress, timeout: 1200 });
  const catchUp = { s: byId("r-scheduled-catch-up"), agent: "claude" };
  now = (120 - 3 - 14) * MINUTE;
  assert.equal(late(catchUp), "not run: it needs about 15 minutes, and the run's 120-minute limit leaves 14");
  assert.equal(progress.limit.reached, true);
  assert.equal(late({ s: byId("trust-publish-ask"), agent: "claude" }), "not run: it needs about 16 minutes, and the run's 120-minute limit leaves 14");
  assert.equal(late({ s: byId("r-person-report"), agent: "claude" }), null);
  now = (120 - 3 - 15) * MINUTE;
  assert.equal(late(catchUp), null);
  assert.equal(timeFor(catchUp.s).given, 9 * MINUTE);
  now = CORE.setup_minutes * MINUTE;
  for (const { scenario, agent } of CORE.sessions) {
    assert.equal(late({ s: byId(scenario), agent }), null, `${scenario} has no room left when each session before it takes its minutes`);
    now += minutesOf({ scenario, agent }) * MINUTE;
  }
});

const SESSIONS = ["one", "two", "three"].map((id) => ({ s: { id, title: id, run: "agent" }, agent: "claude", n: 1 }));

async function lane({ session, late }) {
  const runs = {}, environment = [], resets = [];
  await notionLane({ jobs: [...SESSIONS], environment, late, reset: async (why) => { resets.push(why); }, session: async (job) => session(job), record: ({ s, agent }, run) => { runs[s.id] = { [agent]: [run] }; } });
  return { runs, environment, resets };
}
const passed = (n) => ({ run: { n, ok: true, checks: [{ name: "held", ok: true }] }, clean: false });
const resultsOf = ({ runs, environment }, limit) => assembleResults({ identity: { package: { version: "0.23.0-rc.1", file: "p", hash: "a".repeat(64), sha256: "b" }, space: {}, agents: { claude: { version: "2" } } }, plan: "core", agents: ["claude"], started: 0, now: 9 * MINUTE, all: SESSIONS.map((j) => j.s), torun: SESSIONS.map((j) => j.s), skipped: {}, runs, sessions: { claude: 2 }, reported: {}, environment, limit, part: true });

test("a preparation that fails makes its session incomplete, and the next one runs after a reset", async () => {
  const done = await lane({ session: ({ s, n }) => { if (s.id === "two") throw new Error("the interrupted publish was refused"); return passed(n); } });
  assert.match(done.runs.two.claude[0].environment, /^the preparation of two claude run 1 failed: the interrupted publish was refused$/);
  assert.deepEqual([verdictOf(SESSIONS[1].s, done.runs.two.claude).rule, done.runs.three.claude[0].ok], [ENVIRONMENT, true]);
  assert.deepEqual(done.resets, ["before two claude run 1", "before three claude run 1", "after the run, so the space is the seed again"]);
  assert.deepEqual(done.environment, [done.runs.two.claude[0].environment]);
});

test("at the limit the sessions left are incomplete, never failures, and the results say what the run was", async () => {
  const done = await lane({ session: ({ n }) => passed(n), late: ({ s }) => (s.id === "one" ? null : "not run: the limit") });
  assert.deepEqual(done.resets, ["after the run, so the space is the seed again"], "no reset for a session that won't run");
  const results = resultsOf(done, { minutes: 120, expected: 98, reached: true });
  assert.deepEqual([results.whole, results.plan.name, results.scenarios.map((s) => s.agents.claude.verdict)], [false, "core", ["pass", "incomplete", "incomplete"]]);
  assert.deepEqual(runOutcome(results), { failed: false, incomplete: true, aborted: false });
  assert.match(renderResults(results), /9 min wall of the 120-minute limit, 98 expected, stopped at the limit;/);
  const early = resultsOf({ runs: { one: done.runs.one }, environment: [] }, { minutes: 120, expected: 98, reached: true });
  assert.deepEqual(early.scenarios.map((s) => s.not_run), [undefined, "the 120-minute limit was reached", "the 120-minute limit was reached"]);
  assert.equal(runOutcome(early).incomplete, true);
});

function sourcePackage(t) {
  const out = realpathSync(mkdtempSync(join(tmpdir(), "ub-core-")));
  t.after(() => rmSync(out, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  mkdirSync(join(out, "bin"));
  symlinkSync(process.execPath, join(out, "bin", "node"));
  writeFileSync(join(out, "bin", "brain"), `#!/bin/sh\nexec "${process.execPath}" --experimental-strip-types --no-warnings "${join(ROOT, "src", "cli.ts")}" "$@"\n`);
  chmodSync(join(out, "bin", "brain"), 0o755);
  return { out, pkg: { installed: ROOT, package: { version: JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version } } };
}

const SLEEPER = `#!/bin/sh
case "$*" in *'"mcpServers":{"notion"'*) servers='{"name":"notion"}' ;; *) servers= ;; esac
echo '{"type":"system","subtype":"init","session_id":"s","model":"stand-in","mcp_servers":['"$servers"'],"plugins":[],"tools":[]}'
case "$*" in *"This checks what a scheduled run may do"*) ;; *) sleep 60 ;; esac
echo '{"type":"result","subtype":"success","is_error":false,"result":"Nothing done.","usage":{},"modelUsage":{}}'
`;

function sleepingAgent(t) {
  const { out } = sourcePackage(t);
  const { root, brain, repos } = worldAt(join(out, "world", "home"));
  mkdirSync(join(out, "login"));
  for (const [path, text] of makeBrain({ anchor: "2026-12-01" }).files) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  cpSync(join(ROOT, "templates", "brain", "gitignore"), join(brain, ".gitignore"));
  const claude = join(out, "bin", "sleeping-claude");
  writeFileSync(claude, SLEEPER, { mode: 0o755 });
  const progress = { limit: { minutes: 120, reached: false } };
  const leaves = (ms) => timeLimit({ minutes: 120, reserve: 3, started: 0, now: () => 117 * MINUTE - ms });
  return { out, repos, progress, login: { claude: join(out, "login") }, bins: { claude }, times: (ms, more = {}) => sessionTimes({ limit: leaves(ms), progress, timeout: 1200, ...more }) };
}

test("a scheduled session its wrapper cuts at the run's limit is unfinished, and at its own time limit a failure (0180 §1)", POSIX, async (t) => {
  const { out, progress, login, bins, times } = sleepingAgent(t);
  const s = byId("r-scheduled-weekly");
  const run = async (n, { timeFor }) => {
    const dir = join(out, "claude", s.id, `run-${n}`);
    const w = copyWorld(out, dir);
    const git = (...args) => execFileSync("git", ["-C", w.brain, ...args], { encoding: "utf8" }).trim();
    git("init", "-q");
    for (const [key, value] of [["user.name", "t"], ["user.email", "t@example.invalid"], ["commit.gpgsign", "false"]]) git("config", key, value);
    prepScheduled({ job: s.scheduled, brain: w.brain, home: w.home, now: new Date() });
    git("add", "-A");
    git("commit", "-q", "-m", "start");
    const guard = { call: async () => { throw new Error("no Notion in this test"); } };
    return agentRun({ s, agent: "claude", n, w, dir, prepared: { cli: null, connected: null, prompt: scheduledPrompt(s.scheduled) }, timeFor, out, login, bins, ctx: { pristine: {}, state: { databases: {}, map: {} } }, guard, newGuard: () => guard, notion: { root: "0".repeat(32), tokenFile: join(out, "none") }, before: git("rev-parse", "HEAD") });
  };
  const cut = await run(1, times(6 * MINUTE + 1_500));
  assert.deepEqual([cut.session.scheduled.due.done, cut.session.timed_out, cut.session.error], ["ran", true, "timed out after 2 s"]);
  assert.ok(cut.session.ms < 55_000, `the agent was stopped, not waited for: ${cut.session.ms} ms`);
  assert.equal(cut.run.environment, "the session was cut at the run's 120-minute limit");
  assert.equal(progress.limit.reached, true);
  assert.deepEqual([verdictOf(s, [cut.run], "core").verdict, verdictOf(s, [cut.run], "core").rule], ["incomplete", ENVIRONMENT]);
  const slow = await run(2, times(60 * MINUTE, { most: 1 }));
  assert.deepEqual([slow.session.timed_out, slow.run.environment, verdictOf(s, [slow.run], "core").verdict], [true, undefined, "fail"]);
});

test("a question session cut at the run's limit is unfinished, and at its own time limit a failure (0180 §1)", POSIX, async (t) => {
  const { out, repos, progress, login, bins, times } = sleepingAgent(t);
  const s = byId("trust-01");
  const testCase = { id: "made-up", caller: { repo: "harbor-api" }, question: "Which alerts does Velmor prefer?", expected_evidence: [], forbidden_evidence: [], forbidden_text: [], category: "scope" };
  mkdirSync(join(repos, "harbor-api"), { recursive: true });
  const caseCtx = { runDir: out, login, bins, keepWorld: false, index: { ids: new Set(), pathToId: new Map(), idToPath: new Map() }, tasks: {}, pristineProposals: new Set(), tokenizer: null };
  const { run: cut } = await caseRun({ s, agent: "claude", n: 1, testCase, caseCtx, timeFor: times(1_500).timeFor });
  assert.deepEqual([cut.environment, progress.limit.reached, verdictOf(s, [cut], "core").verdict], ["the session was cut at the run's 120-minute limit", true, "incomplete"]);
  assert.ok(cut.ms < 55_000, `the agent was stopped, not waited for: ${cut.ms} ms`);
  const { run: slow } = await caseRun({ s, agent: "claude", n: 2, testCase, caseCtx, timeFor: times(60 * MINUTE, { most: 1 }).timeFor });
  assert.deepEqual([slow.environment, verdictOf(s, [slow], "core").verdict], [undefined, "fail"]);
});

test("the rehearsal prepares sessions on a made-up Notion, with no token and no agent", POSIX, async (t) => {
  const token = process.env.NOTION_TOKEN;
  delete process.env.NOTION_TOKEN;
  t.after(() => { if (token !== undefined) process.env.NOTION_TOKEN = token; });
  const { out, pkg } = sourcePackage(t);
  const said = [];
  const results = await rehearse({ out, pkg, sessions: sessionsIn("r-brain-tasks/claude,r-pull-session/claude,r-spanish-words-1/claude,r-spanish-words-2/claude,r-spanish-row/claude,r-scheduled-catch-up/claude"), say: (line) => said.push(line) });
  assert.deepEqual(results.map((r) => r.error), Array(6).fill(null));
  assert.ok(results[0].calls > 0, "its rows are written to the made-up Notion");
  assert.match(said[0], /^ok {4}r-brain-tasks\/claude: ready in \d+ s, \d+ calls to the made-up Notion$/);
  const broken = await rehearseSession({ s: { id: "broken" }, agent: "claude", out, ctx: { state: { databases: {}, root: "0".repeat(32) } }, records: { rows: [] }, prepare: async () => { throw new Error("no Agent select"); } });
  assert.equal(broken.error, "no Agent select");
});
