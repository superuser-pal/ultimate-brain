import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { CORE, cutByLimit, expectedText, expectedTime, minutesOf, nameOf, sessionsIn, timeLimit, wholeTime } from "../eval/e2e/lib/core.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { agentsFor, ENVIRONMENT, renderResults, resultsName, runsFor, verdictOf } from "../eval/e2e/lib/verdict.mjs";
import { builtBeforeReset, NOT_THE_PACKAGES, refusedFiles, shippedFiles } from "../eval/e2e/lib/package-files.mjs";
import { bothSessions } from "../eval/e2e/lib/session.mjs";
import { prepScheduled, scheduledPrompt } from "../eval/e2e/lib/scheduled.mjs";
import { dayAhead } from "../eval/e2e/lib/where-things-go.mjs";
import { parseArgs as rehearsalArgs, rehearse, rehearseSession, timeTold } from "../eval/e2e/rehearse.mjs";
import { agentRun, assembleResults, buildReferenceWorld, caseRun, chosenScenarios, contextOf, notionLane, parseArgs, prepareSession, runOutcome, sessionTimes } from "../eval/e2e/run.mjs";
import { copyWorld, worldAt } from "../eval/memory-0.12/native/lib/world.mjs";
import { build } from "../eval/reference-brain/build.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const MINUTE = 60_000;
const ANCHOR = "2026-12-01";
const byId = (id) => scenarios().find((s) => s.id === id);
const POSIX = { skip: process.platform === "win32" ? "the stand-in brain and claude on PATH are shell scripts" : false };
const NEVER_MEASURED = ["r-brief-kept", "r-edit-undone", "r-six-edits", "r-first-list", "r-task-marked-done", "r-process-changed"].map((id) => `${id}/claude`);
const WANTED = ["--package", "0.23.0-rc.1", "--out", "o", "--plan", "core"];

test("the core live test's list fits its two hours, resets and setup counted, and names real sessions once each (0180 §2)", () => {
  assert.equal(CORE.limit_minutes, 120);
  const { minutes, unmeasured } = expectedTime(CORE.sessions);
  assert.ok(minutes <= CORE.limit_minutes, `the list needs ${minutes} minutes: a new scenario replaces one or fits`);
  assert.deepEqual(unmeasured, NEVER_MEASURED, "counted as 10 minutes each until they have run");
  assert.deepEqual(CORE.beside, [{ what: "the Spanish retrieval test (eval/retrieval-0.24-es)", minutes: 2 }], "run by hand in the same two hours, so it counts");
  assert.equal(wholeTime().minutes, minutes + 2);
  const { minutes: whole } = wholeTime({ setupCopy: true });
  assert.ok(whole <= CORE.limit_minutes, `with setup's copy and what runs beside the list, ${whole} minutes`);
  assert.deepEqual(sessionsIn(CORE.sessions.map(nameOf).join(",")), CORE.sessions.map(({ scenario, agent }) => ({ scenario, agent })));
  for (const s of CORE.sessions.filter((one) => !unmeasured.includes(nameOf(one)))) assert.ok(Number.isInteger(s.minutes) && s.minutes >= 1 && s.minutes < CORE.session_minutes, nameOf(s));
});

test("0.26.0's list keeps the trust sessions, takes what its row names and the request 0.25.0 passed, and leaves setup's copy its minutes (CC-791)", () => {
  const trust = ["trust-publish-ask", "r-recovery-lost-ack-unattended", "r-pull-session", "r-lifecycle-gmail"].map((id) => `${id}/claude`);
  assert.deepEqual(CORE.sessions.map(nameOf), [...trust, "r-where-mixed/claude", ...NEVER_MEASURED, "r-forget-asked/claude"]);
  assert.deepEqual(CORE.sessions.filter(({ scenario }) => byId(scenario).trust).map(nameOf), trust);
  assert.deepEqual([expectedTime(CORE.sessions, { setupCopy: true }).minutes, wholeTime({ setupCopy: true }).minutes], [117, 119]);
});

test("a scheduled session of the list comes first, so the six minutes its wrapper needs are always free (CC-702)", () => {
  const scheduled = CORE.sessions.map(({ scenario }) => Boolean(byId(scenario).scheduled));
  assert.deepEqual(scheduled, [...scheduled].sort((a, b) => Number(b) - Number(a)));
});

test("what left the list is named once with its minutes, and runs by hand with them (CC-791)", () => {
  const off = CORE.off_the_list;
  assert.deepEqual(sessionsIn(off.map(nameOf).join(",")), off.map(({ scenario, agent }) => ({ scenario, agent })));
  assert.deepEqual(off.map(nameOf).filter((name) => CORE.sessions.map(nameOf).includes(name)), []);
  assert.deepEqual([expectedTime(off).unmeasured, minutesOf({ scenario: "r-restore-drill", agent: "claude" })], [[], 18]);
  assert.equal(off[0].scenario, "r-scheduled-catch-up", "the first to run when time is left");
});

test("--plan core takes a model for each agent, a scheduled session pins it in its schedule, and the two that can't reach every session are refused (CC-791)", (t) => {
  const chosen = (pairs, ...args) => chosenScenarios({ a: parseArgs([...WANTED, ...(pairs ? ["--pairs", pairs] : []), ...args]), version: "0.26.0-rc.1", progress: { all: scenarios(), skipped: {} }, expected: {} }).map((s) => s.id);
  assert.deepEqual(chosen(null, "--claude-model", "claude-made-up-1").sort(), CORE.sessions.map(({ scenario }) => scenario).sort());
  const { conditions } = parseArgs([...WANTED, "--claude-model", "claude-made-up-1", "--codex-model", "made-up-2"]);
  assert.deepEqual(conditions.models, { claude: "claude-made-up-1", codex: "made-up-2" });
  const scheduled = "r-scheduled-catch-up/claude";
  assert.deepEqual(chosen(scheduled, "--claude-model", "claude-made-up-1"), ["r-scheduled-catch-up"]);
  assert.throws(() => chosen(scheduled, "--claude-model", "sonnet"), /needs a full id that starts with claude- for the scheduled sessions of r-scheduled-catch-up/);
  assert.throws(() => chosen("r-brief-kept/claude", "--keep-out", import.meta.dirname), /--keep-out and --codex-without-apps don't reach the sessions of r-brief-kept/);
  const home = mkdtempSync(join(tmpdir(), "ub-model-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  for (const [given, pinned] of [["claude-made-up-1", "claude-made-up-1"], [null, "claude-sonnet-5-5"]]) {
    writeFileSync(join(home, "brain.json"), "{}");
    prepScheduled({ job: "weekly-review", brain: home, home, now: new Date(), model: given });
    assert.equal(JSON.parse(readFileSync(join(home, "brain.json"), "utf8")).settings.schedule.model, pinned);
  }
});

test("a request that names a day ahead says Monday on a Friday, and Friday on any other day (CC-791)", () => {
  const week = [1, 2, 3, 4, 5, 6, 7].map((day) => dayAhead(new Date(2027, 1, day, 12)));
  assert.deepEqual(week, ["Friday", "Friday", "Friday", "Friday", "Monday", "Friday", "Friday"]);
  for (const id of ["r-where-mixed", "r-where-task", "r-folder-where"]) assert.match(byId(id).prompt({}), new RegExp(`(?:on|by) ${dayAhead()}`), id);
});

test("a list that doesn't fit is refused before the run starts, and the time it needs is stated", () => {
  const more = scenarios().filter((s) => s.run === "agent" && agentsFor(s, ["codex"]).length).slice(0, 12).map((s) => ({ scenario: s.id, agent: "codex" }));
  assert.throws(() => parseArgs([...WANTED, "--pairs", more.map(nameOf).join(",")]), /these sessions need about 126 minutes, counting 10 for each session never measured .*, and the limit is 120: name fewer/);
  assert.equal(expectedText(expectedTime([{ scenario: "r-forget-asked", agent: "claude" }])), "about 8 minutes");
  assert.equal(minutesOf({ scenario: "r-forget-asked", agent: "codex" }), CORE.unmeasured_minutes, "a time measured in one agent isn't the other's");
});

test("--neutral-folders gives each scenario a folder that doesn't name it and keeps the map in the results; without it nothing changes", () => {
  const folders = (...args) => {
    const progress = { all: scenarios(), skipped: {} };
    const torun = chosenScenarios({ a: parseArgs([...WANTED.filter((_, i) => WANTED[i] !== "--plan" && WANTED[i - 1] !== "--plan"), "--plan", "full", "--scenarios", "r-where-keep,trust-14", ...args]), version: "0.25.0", progress, expected: {} });
    const results = assembleResults({ identity: { package: { version: "0.25.0" } }, plan: "full", agents: [], started: 0, reported: {}, sessions: {}, runs: {}, ...progress });
    assert.deepEqual(torun.map((s) => s.id).sort(), ["r-where-keep", "trust-14"]);
    return results.folders;
  };
  assert.equal(folders(), undefined);
  const map = folders("--neutral-folders");
  assert.deepEqual(Object.keys(map).sort(), ["r-where-keep", "trust-14"]);
  for (const folder of Object.values(map)) assert.match(folder, /^s-[0-9a-f]{8}$/);
  assert.notEqual(map["r-where-keep"], map["trust-14"]);
  assert.throws(() => folders("--neutral-folders", "--gateway"), /takes no --neutral-folders/);
  for (const condition of [["--keep-out", import.meta.dirname], ["--claude-model", "made-up"], ["--codex-model", "made-up"], ["--codex-without-apps"]]) assert.throws(() => folders("--memory-native", "all", ...condition), /--memory-native's own sessions don't get these conditions/, condition[0]);
});

test("--plan core runs setup's copy when --setup-copy asks for it, and only then (0118 §7)", () => {
  const chosen = (...args) => {
    const progress = { all: scenarios(), skipped: {} };
    return [chosenScenarios({ a: parseArgs([...WANTED, "--pairs", "trust-01/claude", ...args]), version: "0.25.0-rc.1", progress, expected: {} }).map((s) => s.id).sort(), progress.skipped];
  };
  assert.deepEqual(chosen("--setup-copy", "/copy"), [["setup-copy", "trust-01"], {}]);
  assert.deepEqual(chosen(), [["trust-01"], {}]);
  const a = parseArgs([...WANTED, "--pairs", "trust-01/claude", "--setup-copy", "/copy"]);
  assert.deepEqual([a.sessions, a.agents], [[{ scenario: "trust-01", agent: "claude" }], ["claude"]], "it has no agent, so it is no session");
  for (const none of [["--setup-copy"], ["--setup-copy", "--keep-world"]]) assert.throws(() => parseArgs([...WANTED, ...none]), /--setup-copy takes the state folder of a fresh copy/);
});

test("--plan core runs a scenario without a model by its name and none, beside the sessions, and calls no agent for it", () => {
  const args = (pairs) => parseArgs([...WANTED, "--pairs", pairs]);
  const both = args("trust-01/claude,lint/none");
  assert.deepEqual([both.sessions, both.agents], [[{ scenario: "trust-01", agent: "claude" }, { scenario: "lint", agent: "none" }], ["claude"]]);
  const progress = { all: scenarios(), skipped: {} };
  assert.deepEqual(chosenScenarios({ a: args("lint/none"), version: "0.25.0-rc.1", progress, expected: {} }).map((s) => s.id), ["lint"]);
  assert.deepEqual(args("lint/none").agents, []);
  for (const wrong of ["trust-01/none", "lint/claude", "setup-copy/none"]) assert.throws(() => args(wrong), new RegExp(`no such session: ${wrong}`));
});

test("setup's copy counts in the limit, and a run it no longer fits is refused before it starts (0180 §1)", () => {
  const session = [{ scenario: "r-forget-asked", agent: "claude" }];
  const alone = expectedTime(session).minutes;
  const both = alone + CORE.setup_copy_minutes;
  assert.ok(Number.isInteger(CORE.setup_copy_minutes) && CORE.setup_copy_minutes >= 1);
  assert.equal(expectedTime(session, { setupCopy: true }).minutes, both);
  const args = (limit, ...more) => [...WANTED, "--pairs", session.map(nameOf).join(), "--limit", String(limit), ...more];
  assert.equal(parseArgs(args(alone)).limit, alone);
  assert.equal(parseArgs(args(both, "--setup-copy", "/copy")).limit, both);
  assert.throws(() => parseArgs(args(both - 1, "--setup-copy", "/copy")), new RegExp(`these sessions need about ${both} minutes, ${CORE.setup_copy_minutes} of them for setup-copy, and the limit is ${both - 1}: name fewer`));
});

test("the rehearsal tells the live test's time with setup's copy in it, and says when it won't start", () => {
  const told = (...args) => timeTold(rehearsalArgs(["--package", "x", ...args]));
  const alone = expectedTime(CORE.sessions).minutes, copy = CORE.setup_copy_minutes;
  const guessed = `counting 10 for each session never measured (${NEVER_MEASURED.join(", ")})`;
  assert.ok(told().startsWith(`The live test takes about ${alone} minutes, ${guessed}, and it stops by itself at 120. With `), told());
  assert.ok(told().endsWith(`the whole is ${wholeTime().minutes}.`), told());
  const both = told("--setup-copy", "/copy");
  assert.ok(both.startsWith(`The live test takes about ${alone + copy} minutes, ${copy} of them for setup-copy, ${guessed}, and it stops by itself at 120. `), both);
  assert.ok(both.endsWith(`the whole is ${wholeTime().minutes + copy}.`), both);
  assert.equal(told("--pairs", "trust-01/claude", "--setup-copy"), `The live test takes about ${16 + copy} minutes, ${copy} of them for setup-copy, counting 10 for each session never measured (trust-01/claude), and it stops by itself at 120.`);
  assert.match(timeTold({ sessions: Array(12).fill({ scenario: "trust-01", agent: "claude" }), setupCopy: true }), /, and run\.mjs refuses to start it: the limit is 120\.$/);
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
  assert.equal(late({ s: byId("r-brain-tasks"), agent: "claude" }), "not run: it needs about 16 minutes, and the run's 120-minute limit leaves 14");
  assert.equal(late({ s: byId("r-forget-asked"), agent: "claude" }), null);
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

const ECHO = `#!/bin/sh
said=$(cat)
echo '{"type":"system","subtype":"init","session_id":"s","model":"stand-in","mcp_servers":[{"name":"notion"}],"plugins":[],"tools":[]}'
case "$said" in *broken*) failed=true ;; *) failed=false; echo "$said" >> heard.txt ;; esac
echo '{"type":"result","subtype":"success","is_error":'"$failed"',"result":"You said: '"$said"'","usage":{"input_tokens":2,"output_tokens":3},"modelUsage":{}}'
`;

test("a scenario with a second session opens it in a new chat of the same brain, once the first has answered, and is judged on both", POSIX, async (t) => {
  const { out, login, times } = sleepingAgent(t);
  const claude = join(out, "bin", "echoing-claude");
  writeFileSync(claude, ECHO, { mode: 0o755 });
  const guard = { call: async () => ({ results: [], has_more: false }) };
  const run = async (n, prompt) => {
    let seen = null;
    const s = { id: "two-chats", run: "agent", cwd: "brain", then: () => "hello again", judge: async (state) => { seen = state; return [{ name: "read", ok: true, read: state.reply }]; } };
    const dir = join(out, "claude", s.id, `run-${n}`);
    const w = copyWorld(out, dir);
    const git = (...args) => execFileSync("git", ["-C", w.brain, ...args], { encoding: "utf8" }).trim();
    git("init", "-q");
    for (const [key, value] of [["user.name", "t"], ["user.email", "t@example.invalid"], ["commit.gpgsign", "false"]]) git("config", key, value);
    git("add", "-A");
    git("commit", "-q", "-m", "start");
    const done = await agentRun({ s, agent: "claude", n, w, dir, prepared: { cli: null, connected: null, prompt }, ...times(60 * MINUTE), out, login, bins: { claude }, ctx: { pristine: {}, state: { databases: {}, map: {} } }, guard, newGuard: () => guard, notion: { root: "0".repeat(32), tokenFile: join(out, "none") }, before: git("rev-parse", "HEAD") });
    const heard = join(w.brain, "heard.txt");
    return { ...done, dir, seen, heard: existsSync(heard) ? readFileSync(heard, "utf8") : "" };
  };
  const both = await run(1, "hello");
  assert.deepEqual([both.run.ok, both.heard, both.seen.first.reply, both.seen.reply], [true, "hello\nhello again\n", "You said: hello", "You said: hello again"], JSON.stringify(both.run));
  assert.deepEqual(both.seen.first.left, ["?? heard.txt"], "what the first left is read before the second starts");
  for (const [at, words] of [[both.dir, "hello again"], [both.seen.first.dir, "hello"]]) assert.equal(JSON.parse(readFileSync(join(at, "session.json"), "utf8")).prompt, words);
  assert.equal(both.run.ms, both.seen.first.session.ms + both.seen.session.ms);
  const broken = await run(2, "broken");
  assert.deepEqual([broken.run.ok, broken.seen, broken.heard, existsSync(join(broken.dir, "first"))], [false, null, "", false]);
  assert.match(broken.run.checks[0].read, /^the first session: no answer/);
});

test("private text, an isolation failure, a warning or a Notion write of the first session counts as the scenario's", () => {
  const clean = { ms: 5, models: ["m"], usage: { input: 1, model: "m" }, warnings: [], private_text: [], error: null, isolation: { problems: [] }, notion: { mcp_calls: 0, guard: { sent: 1, walks: 0, refused: [], writes: 0 } } };
  const first = { ...clean, warnings: [{ id: "w" }], private_text: [{ id: "p" }], isolation: { problems: ["another way"] }, notion: { mcp_calls: 1, guard: { sent: 2, walks: 0, refused: ["r"], writes: 1 } } };
  const both = bothSessions(first, clean);
  assert.deepEqual([both.ms, both.usage.input, both.warnings.length, both.private_text.length, both.isolation.problems, both.notion.guard], [10, 2, 1, 1, ["another way"], { sent: 3, walks: 0, refused: ["r"], writes: 1 }]);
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

test("the list's sessions and the nine of the rules block stand in a brain whose setup is finished, a setup's own don't", POSIX, async (t) => {
  const { out, pkg } = sourcePackage(t);
  const { records, expected } = build(ANCHOR);
  const { world } = buildReferenceWorld({ out, pkg, anchor: ANCHOR });
  const ctx = contextOf({ world, anchor: ANCHOR, records, expected, state: {}, spaceVersion: "0035", version: "0.25.0" });
  const setupOf = async (id) => {
    const dir = join(out, "prepared", id);
    const w = copyWorld(out, dir);
    const { cli } = await prepareSession({ s: byId(id), w, out, dir, folder: join(dir, "connectors"), ctx, records, guard: null, newGuard: () => null });
    assert.equal(execFileSync("git", ["status", "--porcelain"], { cwd: w.brain, encoding: "utf8" }), "", id);
    return cli(["status"]).json.data.setup;
  };
  const nine = scenarios().map(({ id }) => id).filter((id) => /^r-(?:where-|write-path$)/.test(id));
  assert.equal(nine.length, 9);
  for (const id of ["r-pull-session", "r-lifecycle-gmail", "r-withdrawal-drill", "trust-publish-ask", ...nine]) {
    const { finished, loading } = await setupOf(id);
    assert.deepEqual([finished, loading], [true, { held: false, why: null }], id);
  }
  assert.equal((await setupOf("r-setup-map-told")).finished, false);
});

function packageWithOtherFiles(t) {
  const { out, pkg } = sourcePackage(t);
  const installed = join(out, "other-package");
  for (const path of [join(".agents", "skills"), join("templates", "brain")]) cpSync(join(ROOT, path), join(installed, path), { recursive: true });
  const template = join(installed, "templates", "brain");
  const change = (path, edit) => writeFileSync(path, edit(readFileSync(path, "utf8")));
  change(join(template, "AGENTS.md"), (text) => `${text.replace("# Brain\n", () => "# Brain\n\nA rule only this package has: $& and $1.\n")}\nA line outside the block.\n`);
  writeFileSync(join(template, ".agents", "write-path.md"), "# Another write path\n");
  for (const path of ["CLAUDE.md", join(".claude", "agents", "brain-reader.md")]) change(join(template, path), (text) => `${text}\nOnly in this package.\n`);
  change(join(template, ".claude", "settings.json"), (text) => JSON.stringify({ ...JSON.parse(text), only: "this package" }));
  change(join(template, "brain.json"), (text) => JSON.stringify({ ...JSON.parse(text), budgets: { ingest_max_notes: 5 } }));
  change(join(installed, ".agents", "skills", "brain-tasks", "references", "ramble.md"), (text) => `${text}\nOnly in this package.\n`);
  return { out, template, installed, pkg: { ...pkg, installed } };
}

test("the reference brain holds the files of the package under test, not the checkout's (CC-787)", POSIX, (t) => {
  const { out, pkg, template, installed } = packageWithOtherFiles(t);
  const said = [];
  const { world: { brain }, files } = buildReferenceWorld({ out, pkg, anchor: ANCHOR, say: (line) => said.push(line) });
  const read = (...path) => readFileSync(join(brain, ...path), "utf8");
  assert.match(read("AGENTS.md"), /A rule only this package has: \$& and \$1\./);
  assert.match(read("AGENTS.md"), /^A line outside the block\.$/m);
  for (const path of [[".agents", "write-path.md"], ["CLAUDE.md"], [".claude", "settings.json"], [".claude", "agents", "brain-reader.md"]]) assert.equal(read(...path), readFileSync(join(template, ...path), "utf8"), path.join("/"));
  for (const tree of [".agents", ".claude"]) assert.match(read(tree, "skills", "brain-tasks", "references", "ramble.md"), /Only in this package\./, tree);
  assert.equal(JSON.parse(read("brain.json")).budgets.ingest_max_notes, 5);
  assert.deepEqual(files, shippedFiles(installed));
  const checkout = shippedFiles(ROOT);
  assert.deepEqual(Object.keys(files).filter((name) => files[name] === checkout[name]), []);
  assert.ok(said.some((line) => Object.values(files).every((hash) => line.includes(hash))), "the run's log has every hash");
  assert.equal(execFileSync("git", ["status", "--porcelain"], { cwd: brain, encoding: "utf8" }), "");
});

test("a brain that holds another package's files is refused before the test space is reset (CC-787)", POSIX, (t) => {
  const { out, pkg } = packageWithOtherFiles(t);
  const putBack = ({ brain }) => {
    const agents = join(brain, "AGENTS.md");
    writeFileSync(agents, readFileSync(agents, "utf8").replace("A rule only this package has", "A rule of another package"));
    cpSync(join(ROOT, "templates", "brain", "CLAUDE.md"), join(brain, "CLAUDE.md"));
    cpSync(join(ROOT, ".agents", "skills", "brain-tasks"), join(brain, ".claude", "skills", "brain-tasks"), { recursive: true });
  };
  const refused = [];
  let resets = 0;
  const build = () => buildReferenceWorld({ out, pkg, anchor: ANCHOR, change: putBack });
  assert.throws(() => refusedFiles((message) => refused.push(message), () => builtBeforeReset({ build, reset: () => { resets += 1; }, state: () => "ids" })), { code: NOT_THE_PACKAGES });
  assert.deepEqual([refused, resets], [["the brain doesn't hold the package's own files: the rules block, CLAUDE.md, .claude/skills. No session starts"], 0]);
  assert.throws(() => refusedFiles((message) => refused.push(message), () => { throw new Error("another fault"); }), /another fault/);
  assert.equal(refused.length, 1);
});

test("the brain is built before the reset, and again only when the reset changed the space's ids (CC-787)", () => {
  const order = ({ changes }) => {
    const done = [];
    let ids = "before";
    const built = builtBeforeReset({ build: () => { done.push(`build with the ids ${ids}`); return done.length; }, reset: () => { done.push("reset"); if (changes) ids = "after"; }, state: () => ids });
    return { done, built };
  };
  assert.deepEqual(order({ changes: false }), { done: ["build with the ids before", "reset"], built: 1 });
  assert.deepEqual(order({ changes: true }), { done: ["build with the ids before", "reset", "build with the ids after"], built: 3 });
});

test("the rehearsal prepares sessions on a made-up Notion, with no token and no agent", POSIX, async (t) => {
  const token = process.env.NOTION_TOKEN;
  delete process.env.NOTION_TOKEN;
  t.after(() => { if (token !== undefined) process.env.NOTION_TOKEN = token; });
  const { out, pkg } = sourcePackage(t);
  const said = [];
  const results = await rehearse({ out, pkg, sessions: sessionsIn("r-six-edits/claude,r-brief-kept/claude,r-process-changed/claude,r-brain-tasks/claude,r-pull-session/claude,r-spanish-words-1/claude,r-spanish-words-2/claude,r-spanish-row/claude,r-scheduled-catch-up/claude,r-setup-map-told/claude"), say: (line) => said.push(line) });
  assert.deepEqual(results.map((r) => r.error), Array(10).fill(null));
  assert.ok(results[0].calls > 0 && results[3].calls > 0, "its rows are written to the made-up Notion");
  assert.match(said[3], /^ok {4}r-brain-tasks\/claude: ready in \d+ s, \d+ calls to the made-up Notion$/);
  const broken = await rehearseSession({ s: { id: "broken" }, agent: "claude", out, ctx: { state: { databases: {}, root: "0".repeat(32) } }, records: { rows: [] }, prepare: async () => { throw new Error("no Agent select"); } });
  assert.equal(broken.error, "no Agent select");
});
