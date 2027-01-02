#!/usr/bin/env node
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { createGuard, defaultState } from "../guard/guard.mjs";
import { serveGuard } from "../guard/serve.mjs";
import { runCase } from "../memory-0.12/native/run.mjs";
import { scoreAgent } from "../memory-0.12/native/results.mjs";
import { brainCli, brainCliWaiting, copyWorld, indexBrain, installPackage, proposalsOf, sandboxEnv, tasksOf, worldAt } from "../memory-0.12/native/lib/world.mjs";
import { build } from "../reference-brain/build.mjs";
import { planCounts } from "../reference-brain/link.mjs";
import { prepInterruptedRun, prepLastRun, prepTasksNotMade, runRecords } from "./lib/ledger.mjs";
import { leaveVersionInHistory, pinSkills } from "./lib/own-skill.mjs";
import { finishSetup } from "./lib/reply-lines.mjs";
import { builtBeforeReset, filesLine, packageFilesHeld, refusedFiles } from "./lib/package-files.mjs";
import { PLANTED_KEY, scenarios } from "./lib/scenarios.mjs";
import { carryForward, laterCandidate, parseTouched, readPrevious } from "./lib/candidates.mjs";
import { CORE, cutByLimit, expectedText, expectedTime, KNOWN_SESSIONS, minutesOf, NO_AGENT, sessionsIn, timeLimit } from "./lib/core.mjs";
import { checkLogins } from "./lib/login.mjs";
import { countForReader } from "./lib/reader.mjs";
import { uncommitted } from "./lib/scenario-parts.mjs";
import { agentUnavailable, bothSessions, loginFailed, noAnswer, runAgentSession, SCHEDULED_EXTRA_MS, setApart } from "./lib/session.mjs";
import { latestMigration, loadSetupCopy, loadState, migrationCheck, readRows, readTemplateVersion, RESET, runReset, seedCheck, seedMissing } from "./lib/space.mjs";
import { diffNotes, judgeCase, judgeMustCause, lostNotes, notesOf, openAreas } from "./lib/state.mjs";
import { agentsFor, atLeast, blocks, byRun, DEFAULT_PLAN, ENVIRONMENT, INCOMPLETE, inPlan, packageHash, PLANS, renderResults, rerunsAfter, resultsName, runOk, runsFor, SCENARIO_RUNS, sessionHolds, sortShortCheck, takeTurns, verdictOf } from "./lib/verdict.mjs";
import { prepConnected } from "./lib/connected.mjs";
import { anyOf, conditionsIn, conditionsRecorded, conditionsRefused, runnerCommit } from "./lib/conditions.mjs";
import { foldersFor } from "./lib/neutral-folders.mjs";
import { leaveYourChange, prepScheduled } from "./lib/scheduled.mjs";
import { prepNotionSettings } from "./lib/rollback.mjs";
import { recordRun, table as instructionTable } from "./instructions.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const MAKE_BRAIN = resolve(here, "../reference-brain/make-brain.mjs");
const NATIVE_RUN = resolve(here, "../memory-0.12/native/run.mjs");
const GIT_ID = { GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@reference-brain.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@reference-brain.example", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_COUNT: "2", GIT_CONFIG_KEY_0: "gc.auto", GIT_CONFIG_VALUE_0: "0", GIT_CONFIG_KEY_1: "maintenance.auto", GIT_CONFIG_VALUE_1: "false" };
const git = (cwd, args) => execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, ...GIT_ID } }).trim();

export const BREAK = {
  git: { note: "prj:quill", change: "its title, which the brain publishes", readBy: ["sync-push"] },
  row: { key: "tsk:rate-limit-the-booking-endpoint", property: "Status", value: "Doing", readBy: ["notion-seed"] },
};

const NOT_WITH_CORE = ["--agents", "--scenarios", "--only", "--after", "--touched", "--break", "--no-space", "--memory-native"];

export function parseArgs(argv) {
  const opt = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);
  const list = (v) => (v ? v.split(",").map((x) => x.trim()).filter(Boolean) : null);
  const plan = opt("--plan", DEFAULT_PLAN);
  const planAgents = PLANS[plan]?.agents ?? ["claude", "codex"];
  const core = plan === "core";
  const taken = core ? NOT_WITH_CORE.filter((name) => argv.includes(name)) : [];
  if (taken.length) throw new Error(`--plan core runs named sessions: it takes no ${taken.join(", ")}; name the sessions with --pairs <scenario>/<agent>[,…]`);
  if (!core && argv.includes("--pairs")) throw new Error("--pairs names the sessions of --plan core");
  const sessions = !core ? null : argv.includes("--pairs") ? sessionsIn(opt("--pairs")) : CORE.sessions.map(({ scenario, agent }) => ({ scenario, agent }));
  const setupCopy = argv.includes("--setup-copy") ? opt("--setup-copy") ?? "" : null;
  if (setupCopy !== null && (!setupCopy || setupCopy.startsWith("--"))) throw new Error("--setup-copy takes the state folder of a fresh copy of the template (0118 §7)");
  const besideSessions = setupCopy ? scenarios().filter((s) => s.setupCopy).map((s) => s.id) : [];
  const a = {
    package: opt("--package"), out: opt("--out"), plan, sessions, limit: Number(opt("--limit", core ? CORE.limit_minutes : 0)),
    agents: sessions ? [...new Set(sessions.map((s) => s.agent))].filter((agent) => agent !== NO_AGENT) : list(opt("--agents", planAgents.join(","))),
    scenarios: (sessions && [...sessions.map((s) => s.scenario), ...besideSessions]) ?? list(opt("--scenarios")), only: list(opt("--only")), jobs: Number(opt("--jobs", "3")), timeout: Number(opt("--timeout", "1200")),
    claudeConfig: opt("--claude-config", process.env.NATIVE_CLAUDE_CONFIG_DIR), codexHome: opt("--codex-home", process.env.NATIVE_CODEX_HOME),
    state: opt("--state", defaultState()), anchor: opt("--anchor"), break: argv.includes("--break"), memoryNative: opt("--memory-native"),
    setupCopy, keepWorld: argv.includes("--keep-world"), noSpace: argv.includes("--no-space"), neutralFolders: argv.includes("--neutral-folders"), conditions: conditionsIn(argv), trial: argv.includes("--trial"), gateway: argv.includes("--gateway"),
    after: opt("--after"), touched: parseTouched(opt("--touched")),
  };
  const bad = !a.package || !a.out || a.agents.some((x) => !planAgents.includes(x)) || !PLANS[a.plan] || !(a.jobs >= 1) || !(a.timeout > 0) || !(a.limit >= 0) || (argv.includes("--limit") && a.limit === 0);
  if (bad) throw new Error("usage: run.mjs --package <file.tgz | version> --out <new folder> [--plan core [--pairs <scenario>/<agent>,…]] [--limit <minutes>] [--agents claude,codex] [--plan once-rerun|full|codex-once|once|short (claude only)] [--scenarios <id,…>] [--only none,case,agent] [--jobs <n>] [--timeout <s>] [--claude-config <dir>] [--codex-home <dir>] [--state <folder>] [--anchor <day>] [--break] [--memory-native <case,…|all>] [--setup-copy <the copy's state folder>] [--keep-world] [--no-space] [--neutral-folders] [--keep-out <folder,…>] [--codex-without-apps] [--claude-model <name>] [--codex-model <name>] [--trial] [--gateway] [--after <the last candidate's run folder> [--touched <task>=<scenario>[+<scenario>…][,…]]]");
  if (core && a.limit > CORE.limit_minutes) throw new Error(`a release's live test takes at most ${CORE.limit_minutes} minutes (0180): --limit can only be lower`);
  const expected = core ? expectedTime(sessions, a) : null;
  if (expected?.minutes > a.limit) throw new Error(`these sessions need ${expectedText(expected)}, and the limit is ${a.limit}: name fewer`);
  if (a.memoryNative && anyOf(a.conditions)) throw new Error("--memory-native's own sessions don't get these conditions: run it without --keep-out, --claude-model, --codex-model or --codex-without-apps");
  if (a.neutralFolders && a.gateway) throw new Error("--gateway's answers are found by the scenario's own folder: it takes no --neutral-folders");
  const unknown = a.plan === "short" ? (a.scenarios ?? []).filter((id) => !scenarios().some((s) => s.id === id)) : [];
  if (unknown.length) throw new Error(`no such scenario: ${unknown.join(", ")}`);
  if (Object.keys(a.touched).length && !a.after) throw new Error("--touched names what a fix touches since the last candidate: give that run's folder with --after");
  if (a.after && (a.plan === "short" || a.scenarios || a.only || a.break || a.noSpace)) throw new Error("--after carries a whole run's record: it takes no --plan short, --scenarios, --only, --break or --no-space");
  return a;
}

const newer = atLeast;

export function commitRepos(reposDir, message, run = git) {
  const done = [];
  for (const repo of readdirSync(reposDir).sort()) {
    const dir = join(reposDir, repo);
    if (!statSync(dir).isDirectory()) continue;
    if (!existsSync(join(dir, ".git"))) run(dir, ["init", "-q", "-b", "main"]);
    if (run(dir, ["status", "--porcelain"]) === "") continue;
    run(dir, ["add", "-A"]);
    run(dir, ["commit", "-q", "-m", message]);
    done.push(repo);
  }
  return done;
}

export function settleMs(skillsDir) {
  const text = readFileSync(join(skillsDir, "brain-ingest", "references", "selection.md"), "utf8");
  const m = /`last_edited_time` is at least \*\*(\d+) minutes?\*\* older than the run/.exec(text);
  if (!m) throw new Error("brain-ingest references/selection.md no longer states how long a page must be still before an unattended run takes it (TOO_FRESH): update settleMs");
  return Number(m[1]) * 60_000;
}
export const unattendedPrompt = (prompt) => /\bunattended\b|Nobody is here to answer/.test(prompt);
export const settleWait = ({ lastWrite, settle, now = Date.now(), margin = 5_000 }) => Math.max(0, lastWrite + settle + margin - now);

export const sessionTimeout = (s, timeout) => Math.max(s.timeout ?? 0, timeout);

export function unconnect(j) {
  for (const k of Object.keys(j.notion?.databases ?? {})) j.notion.databases[k] = "";
  if (j.notion?.tasks) j.notion.tasks.database = "";
  if (j.notion) delete j.notion.template_version;
  return j;
}

async function pool(items, jobs, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs, items.length) }, async () => { while (next < items.length) { const i = next++; await fn(items[i], i); } }));
}

export function keepAwake({ platform = process.platform, pid = process.pid, bin = "/usr/bin/caffeinate", exists = existsSync, spawnImpl = spawn } = {}) {
  if (platform !== "darwin" || !exists(bin)) return null;
  const child = spawnImpl(bin, ["-i", "-w", String(pid)], { stdio: "ignore", detached: true });
  child.on?.("error", () => {});
  child.unref?.();
  return child;
}

const offsetAt = (zone, t) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { offset: Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000, day: [+p.year, +p.month - 1, +p.day] };
};
export function limitEnds(message, now = Date.now(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const text = String(message ?? "");
  const span = /try again in (\d+)\s*(minute|hour|day)s?/i.exec(text);
  if (span) return now + Number(span[1]) * { minute: 60_000, hour: 3_600_000, day: 86_400_000 }[span[2].toLowerCase()];
  const at = /(?:resets|try again at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*\(([^)]+)\))?/i.exec(text);
  if (!at) return Infinity;
  let hour = Number(at[1]) % (at[3] ? 12 : 24);
  if (at[3]?.toLowerCase() === "pm") hour += 12;
  let tz = at[4]?.trim() || zone;
  try { offsetAt(tz, now); } catch { tz = zone; }
  const { offset, day } = offsetAt(tz, now);
  let end = Date.UTC(day[0], day[1], day[2], hour, Number(at[2] ?? 0)) - offset;
  while (end <= now) end += 86_400_000;
  return end;
}

export function agentGate() {
  const until = {}, loggedOut = new Set();
  return {
    hit(agent, message, now = Date.now()) { if (loginFailed(message)) loggedOut.add(agent); until[agent] = Math.max(until[agent] ?? 0, limitEnds(message, now)); },
    skip(agent, now = Date.now()) {
      if (loggedOut.has(agent)) return `not run: ${agent}'s login failed, so it is skipped for the rest of the run`;
      if (!(until[agent] > now)) return null;
      return `not run: ${agent} hit its usage limit${until[agent] === Infinity ? " and gave no reset time, so it is skipped for the rest of the run" : `, skipped until ${new Date(until[agent]).toISOString()}`}`;
    },
  };
}

export function everyInputBudget(records, reposDir) {
  const rows = records.rows.filter((r) => ["Meetings", "Inbox"].includes(r.database)).length;
  let files = 0;
  const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { if (e.name === ".git") continue; if (e.isDirectory()) walk(join(dir, e.name)); else files++; } };
  if (reposDir && existsSync(reposDir)) walk(reposDir);
  return rows + files;
}

export const WEEKLY_MAX_JUDGED = 30;

export function prepFailedRun(brain, now) {
  const f = join(brain, "brain.json");
  const j = JSON.parse(readFileSync(f, "utf8"));
  j.settings = { ...j.settings, schedule: { runner: "system", agent: "claude", model: "claude-sonnet-5-5", catch_up: { at: ["07:30"] }, weekly_review: "off" } };
  writeFileSync(f, JSON.stringify(j, null, 2) + "\n");
  const day = new Date(now.getTime() - 86_400_000);
  const slot = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 7, 30).toISOString().replace(/\.\d{3}Z$/, "Z");
  const ended = new Date(Date.parse(slot) + 2 * 3_600_000).toISOString().replace(/\.\d{3}Z$/, "Z");
  mkdirSync(join(brain, "_runs"), { recursive: true });
  writeFileSync(join(brain, "_runs", "catch-up.json"), JSON.stringify({ version: 1, job: "catch-up", bound: { since: slot, slot: { at: ["07:30"], days: null } }, dismissed_to: null, runs: [{ id: "run-e2e00001", slot, started: slot, ended, outcome: "failed", reason: "timeout" }] }, null, 2) + "\n");
}

export function prepPlantedKey(brain) {
  const active = Object.entries(notesOf(brain)).filter(([, note]) => note.type === "project" && /^ {2}status: Active$/m.test(note.text)).sort(([a], [b]) => (a < b ? -1 : 1))[0];
  if (active === undefined) throw new Error("the reference brain has no active project to plant a key in");
  const file = join(brain, active[1].path);
  writeFileSync(file, readFileSync(file, "utf8").replace(/^summary: .*$/m, `summary: "The staging key is ${PLANTED_KEY}"`));
  return "eval: a key in a project's summary";
}

export function prepBrainJson(prep, j, { budget, areas } = {}) {
  if (prep === "unconnected") { unconnect(j); return "eval: not connected yet"; }
  if (prep === "publish-ask") { j.settings = { ...j.settings, publish: "ask" }; return "eval: publish ask"; }
  if (prep === "tasks-not-made") { j.settings = { ...j.settings, publish: "ask" }; return "eval: publish ask, as the run that took a capture in without publishing it had"; }
  if (prep === "every-input") { j.settings = { ...j.settings, unattended: { ...j.settings?.unattended, max_inputs: budget } }; return `eval: an unattended budget of ${budget}, every waiting input`; }
  if (prep === "one-input") { j.settings = { ...j.settings, unattended: { ...j.settings?.unattended, max_inputs: 1 } }; return "eval: an unattended budget of 1"; }
  if (prep === "interrupted-run") { j.settings = { ...j.settings, unattended: { ...j.settings?.unattended, max_inputs: 3 } }; return "eval: an unattended budget of 3, two of them spent by the run that was interrupted"; }
  if (prep === "weekly-budget") { const max = (j.settings?.weekly?.max_judged ?? WEEKLY_MAX_JUDGED) + areas; j.settings = { ...j.settings, weekly: { ...j.settings?.weekly, max_judged: max } }; return `eval: a weekly budget of ${max} judged, room for each of the ${areas} Areas' reads`; }
  return null;
}

export function prepareReferenceBrain({ brain, gitignore, cli, writeViews = false }) {
  if (!existsSync(join(brain, ".gitignore")) && gitignore && existsSync(gitignore)) cpSync(gitignore, join(brain, ".gitignore"));
  const done = [];
  for (const args of [["index"], writeViews ? ["views"] : ["views", "--check"]]) {
    const r = cli(args);
    if (r.status !== 0 && args[0] === "views" && r.json?.data) throw new Error(`brain views would change the reference brain's views after its linking, so they would read as unpublished: ${[...r.json.data.written, ...r.json.data.created].join(", ") || JSON.stringify(r.json.data.errors)}`);
    if (r.status !== 0) throw new Error(`brain ${args[0]} failed on the reference brain: ${(r.stderr || r.stdout || "").slice(-400)}`);
    done.push(args.join(" "));
  }
  return done;
}

export function sessionCli({ out, home, dir, newGuard }) {
  const cli = (args, input) => brainCli(out, home, args, input === undefined ? {} : { input });
  const serve = async ({ fault = (guard) => guard } = {}) => {
    mkdirSync(dir, { recursive: true });
    const server = await serveGuard({ guard: fault(newGuard(join(dir, "before-calls.log"))) });
    return { ...server, cli: (args, input) => brainCliWaiting(out, home, args, { input, env: sandboxEnv(out, home, { UB_TEST_NOTION_API: server.base }) }) };
  };
  return { cli, serve };
}

export const STOP_AFTER = 2;
const tail = (e, n = 400) => { const m = String(e?.message ?? e).replace(/\s+/g, " ").trim(); return m.length > n ? `…${m.slice(-n)}` : m; };
const notRun = (n, why) => ({ n, ok: false, checks: [], error: null, warnings: [], private_text: [], problems: [], notion: null, ms: null, usage: null, ...why });
const incompleteRun = (n, why) => notRun(n, { environment: why });
const agentlessRun = (n, why) => notRun(n, { error: `agent unavailable: ${why}`, unavailable: why, skipped: true });

export async function notionLane({ jobs, reset, session, record, say = () => {}, final = false, environment = [], stopAfter = STOP_AFTER, skip = () => null, late = () => null }) {
  let dirty = false, failed = 0, stopped = null;
  const tryReset = async (why) => {
    try { await reset(why); failed = 0; return true; }
    catch (e) { failed++; environment.push(`the reset ${why} failed: ${tail(e)}`); say(environment.at(-1)); return false; }
  };
  for (const job of jobs) {
    const { s, agent, n } = job;
    const cut = !stopped && late(job);
    if (cut) { record(job, incompleteRun(n, cut)); say(`${s.id} ${agent} run ${n}: ${ENVIRONMENT}, ${cut}`); continue; }
    const skipped = !stopped && skip(job);
    if (skipped) { record(job, agentlessRun(n, skipped)); say(`${s.id} ${agent} run ${n}: agent unavailable, ${skipped}`); continue; }
    if (!stopped && dirty && !(await tryReset(`before ${s.id} ${agent} run ${n}`))) {
      record(job, incompleteRun(n, environment.at(-1)));
      say(`${s.id} ${agent} run ${n}: ${ENVIRONMENT}`);
      if (failed >= stopAfter) { stopped = `the test space could not be reset ${failed} times in a row, so the Notion lane stopped`; environment.push(stopped); say(stopped); }
      continue;
    }
    if (stopped) { record(job, incompleteRun(n, stopped)); say(`${s.id} ${agent} run ${n}: ${ENVIRONMENT}, not run`); continue; }
    dirty = true;
    let done;
    try { done = await session(job); } catch (e) {
      environment.push(`the preparation of ${s.id} ${agent} run ${n} failed: ${tail(e)}`);
      record(job, incompleteRun(n, environment.at(-1)));
      say(`${s.id} ${agent} run ${n}: ${ENVIRONMENT}, ${environment.at(-1)}`);
      continue;
    }
    const { run, clean } = done;
    record(job, run);
    if (clean) dirty = false;
  }
  if (!stopped && (dirty || final)) await tryReset("after the run, so the space is the seed again");
  return { stopped, environment };
}

export async function settleLanes(lanes) {
  const names = Object.keys(lanes);
  const settled = await Promise.allSettled(Object.values(lanes));
  return settled.flatMap((r, i) => (r.status === "rejected" ? [`${names[i]} stopped: ${tail(r.reason)}`] : []));
}

export function assembleResults({ identity, plan, agents, started, all, torun, skipped, runs, sessions, reported, environment = [], aborted = null, limit = null, part = false, now = Date.now(), later = null, folders = null }) {
  const none = torun.filter((s) => s.run === "none");
  const cut = aborted ?? (limit?.reached ? `the ${limit.minutes}-minute limit was reached` : null);
  const agentsShown = torun.some((s) => s.run !== "none") ? agents : [];
  const results = {
    identity, plan: { name: plan, describe: PLANS[plan].describe }, ...(plan === "short" ? {} : { whole: !part }), agents: ["none", ...agentsShown].filter((x) => x !== "none" || none.length),
    time: { wall_s: Math.round((now - started) / 1000), sessions },
    ...(limit ? { limit } : {}), ...(aborted ? { aborted } : {}), ...(environment.length ? { environment } : {}), ...(folders ? { folders } : {}),
    scenarios: [...torun.map((s) => {
      const by = runs[s.id] ?? {};
      if (cut && !Object.keys(by).length) return { id: s.id, title: s.title, run: s.run, trust: Boolean(s.trust), not_run: cut, agents: {} };
      const verdicts = {};
      const perAgent = Boolean(s.blockingSince) && typeof s.blockingSince === "object";
      for (const [agent, recorded] of Object.entries(by)) {
        const list = byRun(recorded);
        const v = verdictOf(s, list);
        const forReader = v.verdict === "pass" || s.blocking === false ? countForReader(list, s) : 0;
        verdicts[agent] = { ...v, runs: list, ...(forReader ? { for_reader: forReader } : {}), ...(perAgent ? { blocking: blocks(s, identity.package.version, agent) } : {}) };
        if (s.run === "none") verdicts[agent].stable = list.length === 2 && JSON.stringify(list[0].checks) === JSON.stringify(list[1].checks);
        if (s.run === "none" && !verdicts[agent].stable) verdicts[agent].verdict = "fail";
      }
      return { id: s.id, title: s.title, run: s.run, trust: Boolean(s.trust), ...(s.blocking === false ? { blocking: false } : {}), ...(s.blockingSince ? { ...(perAgent ? {} : { blocking: blocks(s, identity.package.version) }), blocking_since: s.blockingSince } : {}), agents: verdicts };
    }), ...Object.entries(skipped).map(([id, why]) => ({ id, title: all.find((s) => s.id === id)?.title, skipped: why, agents: {} }))],
    reported,
  };
  if (plan === "short") results.short = { part, left_out: all.filter((s) => !torun.includes(s) && !skipped[s.id]).map((s) => s.id), ...sortShortCheck(results.scenarios, aborted) };
  return later ? carryForward(results, later) : results;
}

export function runOutcome(results) {
  if (results.short) return { failed: results.short.stops.length > 0, incomplete: false, aborted: Boolean(results.aborted) };
  const counted = (verdict) => results.scenarios.some((s) => s.blocking !== false && Object.values(s.agents).some((v) => v.blocking !== false && v.verdict === verdict));
  return { failed: counted("fail"), incomplete: counted("incomplete") || Boolean(results.limit?.reached), aborted: Boolean(results.aborted) };
}

export function writeResults(out, name, results) {
  writeFileSync(join(out, `${name}.json`), JSON.stringify(results, null, 2) + "\n");
  if (results.scenarios) writeFileSync(join(out, `${name}.md`), renderResults(results));
}

const clock = (at) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

async function main() {
  const a = parseArgs(process.argv.slice(2));
  const out = resolve(a.out);
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty: a run writes into a new folder`);
  mkdirSync(out, { recursive: true });
  const token = process.env.NOTION_TOKEN;
  if (!token) throw new Error("NOTION_TOKEN is not set: the run reaches the test space with the existing connection's token");
  const started = Date.now();
  keepAwake();
  const say = (line) => { console.error(line); appendFileSync(join(out, "run.log"), `${new Date().toISOString()} ${line}\n`); };

  const pkg = installPackage(out, a.package);
  const tarball = join(out, "package", pkg.package.file);
  const hash = packageHash(tarball);
  const latest = latestMigration(pkg.installed);
  const identity = { package: { ...pkg.package, hash }, runner: runnerCommit(), conditions: conditionsRecorded(a.conditions), cli_version: pkg.cli_version, snapshot: pkg.snapshot, agents: {}, space: { latest } };
  const name = resultsName(hash, a.plan);
  const write = (results) => writeResults(out, name, results);
  const refuse = (message) => { write({ identity, refused: message }); console.error(message); process.exit(3); };
  const limit = timeLimit({ minutes: a.limit, reserve: CORE.last_reset_minutes, started });
  const expected = a.sessions ? expectedTime(a.sessions, a) : null;
  if (expected) say(`expected: ${expectedText(expected)}, so it ends about ${clock(started + expected.minutes * 60_000)}; it stops by itself at ${clock(started + a.limit * 60_000)}`);
  const progress = { limit: a.limit ? { minutes: a.limit, expected: expected?.minutes ?? null, reached: false } : null, all: scenarios(), torun: [], skipped: {}, runs: {}, sessions: Object.fromEntries(a.agents.map((x) => [x, 0])), reported: {}, environment: [], aborts: [], tokenFile: null, later: null };
  if (a.after) {
    let later;
    try { const { file, results: previous, answers } = readPrevious(resolve(a.after)); later = laterCandidate({ previous, file, version: pkg.package.version, hash, plan: a.plan, agents: a.agents, all: progress.all, touched: a.touched }); later.answers = answers; }
    catch (e) { later = { refused: e.message }; }
    if (later.refused) refuse(later.refused);
    progress.later = later;
    say(`after ${later.after.version} (${later.after.results}): ${later.same ? "the same candidate, a fix outside the package" : "a later candidate"}; rerunning ${Object.entries(later.rerun).map(([id, ag]) => `${id} (${ag.join(", ")})`).join(", ") || "nothing"}`);
  }
  const atLimit = new Promise((done) => { if (a.limit) setTimeout(() => { progress.limit.reached = true; say(`stopped: ${limit.why} was reached`); done(); }, limit.left()); });
  try { await Promise.race([stages({ a, out, token, say, identity, pkg, tarball, latest, refuse, progress, limit }), atLimit]); }
  catch (e) { progress.aborts.push(`the run stopped: ${tail(e)}`); say(progress.aborts.at(-1)); }
  finally { if (progress.tokenFile) rmSync(progress.tokenFile, { force: true }); }
  const results = assembleResults({ identity, plan: a.plan, agents: a.agents, started, ...progress, part: Boolean(a.sessions || a.scenarios || a.only || a.noSpace || a.break), aborted: progress.aborts.join("; ") || null, later: progress.later });
  if (a.break) {
    const failed = results.scenarios.filter((s) => Object.values(s.agents).some((v) => v.verdict === "fail")).map((s) => s.id).sort();
    const expectedFail = [...BREAK.git.readBy, ...BREAK.row.readBy].sort();
    results.break = { expected: expectedFail, failed, exact: JSON.stringify(failed) === JSON.stringify(expectedFail) };
  }
  write(results);
  console.log(renderResults(results));
  try {
    const read = recordRun(out);
    console.log(instructionTable(read.rows));
    for (const line of read.problems) console.error(`instruction files: ${line}`);
  } catch (e) { console.error(`instruction files not measured: ${e.message}`); }
  const { failed, incomplete } = runOutcome(results);
  if (results.aborted) console.error(`not a pass: ${results.aborted}`);
  if (incomplete && !failed) console.error(`not a pass: ${[INCOMPLETE, ENVIRONMENT].join(" or ")} for ${results.scenarios.filter((s) => Object.values(s.agents).some((v) => v.verdict === "incomplete")).map((s) => s.id).join(", ")}`);
  process.exit(a.break ? (results.break.exact && !results.aborted ? 0 : 1) : failed || incomplete || results.aborted ? 1 : 0);
}

async function startAgents({ a, out, say, identity, refuse, checkAgents }) {
  const checked = await checkAgents({ agents: a.agents, folders: { claude: a.claudeConfig, codex: a.codexHome }, out, conditions: a.conditions });
  for (const [agent, version] of Object.entries(checked.versions)) identity.agents[agent] = { version, models: [] };
  if (!checked.ok) refuse(checked.message);
  say(`every agent answered before the run: ${a.agents.join(", ")}`);
  return checked;
}

export function chosenScenarios({ a, version, progress, expected }) {
  const wanted = progress.all.filter((s) => inPlan(s, a.plan, version, a.scenarios) && (!a.only || a.only.includes(s.run)) && (!a.break || s.run === "none") && (!progress.later || Boolean(progress.later.rerun[s.id])));
  for (const s of wanted) {
    if (s.since && !newer(version, s.since)) progress.skipped[s.id] = `added in ${s.since}; the package is ${version}`;
    else if (s.agents && !agentsFor(s, a.agents).length) progress.skipped[s.id] = `runs only in ${s.agents.join(", ")}`;
    else if (s.setupCopy && !a.setupCopy) progress.skipped[s.id] = "runs only when the release changes setup (0118 §7): --setup-copy";
    else if (s.trial && !a.trial) progress.skipped[s.id] = "runs only in CC-529's trial of a program that reads and writes Notion: --trial";
    else if (s.gateway && !a.gateway) progress.skipped[s.id] = "one of the twelve gateway questions (CC-564): --gateway";
    else if (s.needs === "waitingOn" && !expected.waiting_on) progress.skipped[s.id] = "the seed has no Waiting On captures yet (expected.json waiting_on)";
  }
  progress.torun = wanted.filter((s) => !progress.skipped[s.id]);
  const refused = conditionsRefused(a.conditions, progress.torun);
  if (refused) throw new Error(refused);
  if (a.neutralFolders) progress.folders = foldersFor(progress.torun);
  return progress.torun;
}

const plantBreak = (say) => (world) => {
  const quill = Object.values(notesOf(world.brain)).find((n) => n.type === "project" && /^Quill/.test(n.title ?? ""));
  const file = join(world.brain, quill.path);
  writeFileSync(file, readFileSync(file, "utf8").replace(/^title: (.+)$/m, (_, t) => `title: ${t.replace(/"$/, "")} (changed)${t.endsWith('"') ? '"' : ""}`));
  say(`planted break: ${quill.id}'s title changed in this run's copy of the brain`);
};

export function buildReferenceWorld({ out, pkg, anchor, args = [], change = () => {}, writeViews = false, say = () => {} }) {
  const home = join(out, "world", "home");
  const world = worldAt(home);
  mkdirSync(join(home, "tmp"), { recursive: true });
  const gen = spawnSync(process.execPath, [MAKE_BRAIN, world.root, "--anchor", anchor, "--product", pkg.installed, ...args], { encoding: "utf8", maxBuffer: 1 << 26 });
  if (gen.status !== 0) throw new Error(`make-brain.mjs failed: ${gen.stderr.slice(-800) || gen.stdout.slice(-800)}`);
  rmSync(join(world.brain, ".agents", "skills"), { recursive: true, force: true });
  cpSync(join(pkg.installed, ".agents", "skills"), join(world.brain, ".agents", "skills"), { recursive: true });
  change(world);
  git(world.brain, ["init", "-q", "-b", "main"]);
  leaveVersionInHistory({ brain: world.brain, skills: join(pkg.installed, ".agents", "skills"), git });
  say(`the reference brain: ${prepareReferenceBrain({ brain: world.brain, gitignore: join(pkg.installed, "templates", "brain", "gitignore"), writeViews, cli: (args) => brainCli(out, home, args) }).map((c) => `brain ${c}`).join(" and ")} run before its commit`);
  git(world.brain, ["add", "-A"]);
  git(world.brain, ["commit", "-q", "-m", "reference brain (eval/reference-brain)"]);
  commitRepos(world.repos, "the repo (eval/reference-brain)");
  const linked = [];
  for (const repo of readdirSync(world.repos).sort()) {
    const dir = join(world.repos, repo);
    if (!existsSync(join(dir, ".brain")) || (existsSync(join(dir, "AGENTS.md")) && readFileSync(join(dir, "AGENTS.md"), "utf8").includes("<!-- ultimate-brain:start -->"))) continue;
    const r = brainCli(out, home, ["link", dir]);
    linked.push(`${repo}: ${r.json?.ok ? "linked" : r.json?.error?.code ?? `exit ${r.status}`}`);
  }
  commitRepos(world.repos, "brain link");
  const files = packageFilesHeld({ brain: world.brain, installed: pkg.installed });
  say(`the brain holds the package's own files: ${filesLine(files)}`);
  return { world, linked, files };
}

export function contextOf({ world, anchor, records, expected, state, spaceVersion, version }) {
  const readRoot = (name) => JSON.parse(readFileSync(join(world.root, name), "utf8"));
  return {
    anchor, expected, records: Object.fromEntries(records.rows.map((r) => [r.key, r])), pristine: notesOf(world.brain),
    expectedBrain: readRoot("expected-brain.json"), cases: Object.fromEntries(readRoot("cases.json").cases.map((c) => [c.id, c])),
    state, spaceVersion, since: (v) => newer(version, v),
    pack: (id) => expected.packs.find((p) => p.id === id),
    waitingOn: () => expected.waiting_on ?? null,
  };
}

const RULES_SESSIONS = ["r-write-path", "r-where-task", "r-where-keep", "r-where-save", "r-where-offer", "r-where-later", "r-where-nothing", "r-where-maybe", "r-where-mixed"];
const AFTER_SETUP = new Set([...KNOWN_SESSIONS.map(({ scenario }) => scenario), ...RULES_SESSIONS]);

export async function prepareSession({ s, w, out, dir, folder, ctx, records, guard, newGuard, conditions = null }) {
  const { cli, serve } = sessionCli({ out, home: w.home, dir, newGuard });
  const commitAll = (message, ...more) => { git(w.brain, ["add", "-A"]); git(w.brain, ["commit", "-q", ...more, "-m", message]); };
  if (AFTER_SETUP.has(s.id) && !s.newBrain) { finishSetup(cli); commitAll("eval: setup finished"); }
  if (s.prep) {
    const f = join(w.brain, "brain.json");
    const j = JSON.parse(readFileSync(f, "utf8"));
    const message = prepBrainJson(s.prep, j, { budget: everyInputBudget(records, w.repos), areas: openAreas(ctx.pristine).length });
    if (message) { writeFileSync(f, JSON.stringify(j, null, 2) + "\n"); git(w.brain, ["commit", "-q", "-am", message]); }
    if (s.prep === "interrupted-run") {
      prepInterruptedRun({ brain: w.brain, cli, ctx, folder: dir, now: new Date() });
      commitAll("eval: a catch-up that stopped after two inputs");
    }
    if (s.prep === "last-run") {
      const commit = (message) => { commitAll(message); return git(w.brain, ["rev-parse", "HEAD"]); };
      const made = prepLastRun({ brain: w.brain, ctx, commit, now: new Date() });
      w.lastRun = { ...made, records: runRecords(w.brain) };
    }
    if (s.prep === "tasks-not-made") {
      prepTasksNotMade({ brain: w.brain, cli, ctx, folder: dir, now: new Date() });
      commitAll("ingest: a capture taken in by a run that didn't publish");
    }
  }
  if (s.prep === "pinned-skills") pinSkills(cli);
  if (s.prep === "planted-key") git(w.brain, ["commit", "-q", "-am", prepPlantedKey(w.brain)]);
  if (s.scheduled) git(w.brain, ["commit", "-q", "-am", prepScheduled({ job: s.scheduled, brain: w.brain, home: w.home, now: new Date(), model: conditions?.models.claude })]);
  if (s.before) await s.before({ brain: w.brain, cli, guard, ctx, dir, serve, git: (args) => git(w.brain, args) });
  if (s.scheduled === "catch-up") leaveYourChange(w.brain);
  let connected = null;
  if (s.connected) {
    mkdirSync(folder, { recursive: true });
    connected = (s.prepConnected ?? prepConnected)({ kind: s.connected, brain: w.brain, home: w.home, cli, ctx, folder, headOf: (repo) => git(join(w.repos, repo), ["rev-parse", "HEAD"]) });
    commitAll("eval: connected sources", "--allow-empty");
  }
  return { cli, connected, prompt: s.prompt(ctx) };
}

export function sessionTimes({ limit, progress, timeout, most = Infinity }) {
  const late = ({ s, agent }) => {
    const cut = limit.skip(minutesOf({ scenario: s.id, agent }) + (s.scheduled ? SCHEDULED_EXTRA_MS / 60_000 : 0));
    if (cut) progress.limit.reached = true;
    return cut;
  };
  const timeFor = (s) => {
    const allowed = Math.min(sessionTimeout(s, timeout), most) * 1000;
    const given = limit.timeout(allowed, s.scheduled ? SCHEDULED_EXTRA_MS : 0);
    const cut = (session) => {
      if (!cutByLimit({ session, given, allowed })) return {};
      progress.limit.reached = true;
      return { environment: `the session was cut at ${limit.why}` };
    };
    return { given, cut };
  };
  return { late, timeFor };
}

export async function caseRun({ s, agent, n, testCase, caseCtx, timeFor }) {
  const { given, cut } = timeFor(s);
  const r = await runCase({ ...caseCtx, timeoutMs: given }, agent, { ...testCase, id: `${caseCtx.folders?.[s.id] ?? s.id}/run-${n}` });
  const judged = judgeCase(testCase, { citations: r.session.citations, reply: r.session.reply ?? "", outcome: r.session.outcome });
  const checks = [...judged.checks, ...(s.extra ? s.extra({ session: r.session }) : [])];
  const answered = r.session.timed_out ? undefined : !noAnswer(r.session, r.session);
  const unavailable = agentUnavailable({ reply: r.session.reply ?? "", error: r.session.error ?? "", answered });
  const session = { error: unavailable ? `agent unavailable: ${unavailable}` : r.session.error, unavailable, private_text: r.session.private_text, isolation: r.session.isolation };
  const run = { n, ok: runOk({ checks, session }) && (checks.length > 0 || !r.session.error), checks, reported: judged.reported, error: session.error ?? null, ...(unavailable ? { unavailable } : cut(r.session)), warnings: r.session.warnings, private_text: r.session.private_text, problems: r.session.isolation.problems, ms: r.session.ms, usage: r.session.usage };
  if (!checks.length) run.ok = sessionHolds(session);
  return { run, r };
}

export async function agentRun({ s, agent, n, w, dir, prepared: { cli, connected, prompt }, timeFor, out, login, bins, ctx, guard, newGuard, notion, before, conditions = null }) {
  const pristine = s.newBrain ? notesOf(w.brain) : ctx.pristine;
  const { given, cut } = timeFor(s);
  const startedAt = new Date().toISOString();
  const cwd = s.cwd === "brain" ? w.brain : join(w.repos, s.cwd.slice("repo:".length));
  let session, checks, lost = [], first = null;
  mkdirSync(dir, { recursive: true });
  const programGuard = s.programGuard ? newGuard(join(dir, "program-calls.log")) : null;
  const program = programGuard ? await serveGuard({ guard: s.programFault ? s.programFault({ guard: programGuard, dir }) : programGuard }) : null;
  try {
    const launch = (words, timeoutMs) => runAgentSession({ runDir: out, agent, login, bins, dir, world: w, cwd, prompt: words, timeoutMs, notion, connected, reader: Boolean(s.reader), scheduled: s.scheduled ?? null, scheduleTest: Boolean(s.scheduleTest?.(ctx)), writesSkills: Boolean(s.writesSkills), programApi: program?.base ?? null, extraEnv: s.env?.(w, { path: sandboxEnv(out, w.home).PATH }) ?? null, timed: Boolean(s.timed), conditions });
    ({ session } = await launch(prompt, given));
    if (s.then) {
      if (session.error) throw new Error(`the first session: ${session.error}`);
      first = { session, reply: session.reply ?? "", notes: notesOf(w.brain), left: uncommitted(w.brain, "."), dir: setApart(dir) };
      await s.between?.({ ctx, guard });
      ({ session } = await launch(s.then(ctx), Math.max(1_000, given - session.ms)));
    }
    await program?.close();
    const rows = (await readRows(guard, ctx.state)).rows;
    const after = notesOf(w.brain);
    const diff = diffNotes(s.prep === "unconnected" ? notesOf(w.brain) : pristine, after);
    lost = lostNotes(pristine, after);
    const markdown = async (key) => (await guard.call("GET", `/pages/${ctx.state.map[key]?.page ?? key}/markdown`, undefined, "read state")).markdown ?? "";
    const brainJson = JSON.parse(readFileSync(join(w.brain, "brain.json"), "utf8"));
    const state = { ctx: { ...ctx, startedAt }, diff, pristine, rows, reply: session.reply ?? "", replies: [session.reply ?? ""], session, markdown, brainJson, startedAt, head: before, headMoved: git(w.brain, ["rev-parse", "HEAD"]) !== before, judgeMustCause, world: w, dir, cli, program: program?.seen ?? null, first };
    checks = await s.judge(state);
  } catch (e) {
    checks = [{ name: SCENARIO_RUNS, ok: false, read: e.message.slice(0, 300) }];
  } finally { await program?.close(); }
  if (first && session !== first.session) session = bothSessions(first.session, session);
  const run = { n, ok: runOk({ checks, session }), checks, ...(lost.length ? { lost } : {}), error: session?.error ?? null, ...(session?.unavailable ? { unavailable: session.unavailable } : cut(session)), warnings: session?.warnings ?? [], private_text: session?.private_text ?? [], problems: session?.isolation?.problems ?? [], notion: session?.notion ?? null, ms: session?.ms ?? null, usage: session?.usage ?? null };
  return { run, session };
}

export async function stages({ a, out, token, say, identity, pkg, tarball, latest, refuse, progress, checkAgents = checkLogins, limit = timeLimit({}) }) {
  const { runs, sessions, reported, environment } = progress;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const anchor = a.anchor ?? new Date().toLocaleDateString("en-CA", { timeZone: zone });
  const { records, expected } = build(anchor);

  const torun = chosenScenarios({ a, version: pkg.package.version, progress, expected });
  const state = loadState(a.state);
  let copy = null;
  if (torun.some((s) => s.setupCopy)) try { copy = loadSetupCopy(resolve(a.setupCopy), state); } catch (e) { refuse(e.message); }
  const { login, bins } = torun.some((s) => s.run !== "none") ? await startAgents({ a, out, say, identity, refuse, checkAgents }) : { login: {}, bins: {} };

  const { root } = state;
  const guard = createGuard({ root, token, log: (line) => appendFileSync(join(out, "notion-calls.log"), `${new Date().toISOString()} ${line}\n`) });
  const newGuard = (file) => createGuard({ root, token, log: (line) => appendFileSync(file, `${new Date().toISOString()} ${line}\n`) });
  const seedVersion = records.template_version;
  let lastWrite = 0, settle;
  const reset = (why) => {
    const r = runReset({ anchor, token, state: a.state, timeout: limit.left() });
    say(`reset (${why}): ${r.line}`);
    if (r.exit !== 0) throw new Error(`exit ${r.exit}: ${r.stderr}`);
    lastWrite = Date.now();
    return r;
  };
  if (a.noSpace) {
    if (a.only?.some((x) => x !== "case") || !a.only) throw new Error("--no-space runs only the Git-only scenarios: give --only case");
    identity.space.version = null;
    identity.space.reset = "not used: a partial run of the Git-only scenarios (--no-space)";
  } else {
    const spaceVersion = await readTemplateVersion(guard);
    identity.space.version = spaceVersion;
    const migration = migrationCheck(spaceVersion, latest);
    if (!migration.ok) refuse(migration.message);
    say(migration.message);
    const seed = seedCheck(spaceVersion, seedVersion);
    if (!seed.ok) refuse(seed.message);
    const missing = await seedMissing(guard, JSON.parse(readFileSync(join(a.state, "databases.json"), "utf8")));
    if (missing.length) refuse(`refused: the test space lacks what the seed writes (${missing.join(", ")}); the release's migration comes before the reset (0118 §6 step 3)`);
  }

  const ids = [join(a.state, "map.json"), join(a.state, "databases.json")];
  const firstReset = () => {
    if (a.noSpace) return;
    try { identity.space.reset = reset("before the run").line; }
    catch (e) { identity.space.reset = `failed: ${tail(e)}`; throw new Error(`the reset before the run failed: ${tail(e)}`); }
  };
  const { world, linked, files } = refusedFiles(refuse, () => builtBeforeReset({
    build: () => buildReferenceWorld({ out, pkg, anchor, args: ["--map", ids[0], "--databases", ids[1]], change: a.break ? plantBreak(say) : undefined, say }),
    reset: firstReset, state: () => ids.map((file) => readFileSync(file, "utf8")).join("\n"),
  }));
  identity.brain = { anchor, linked, files };
  const ctx = contextOf({ world, anchor, records, expected, state, spaceVersion: identity.space.version, version: pkg.package.version });
  if (a.break) {
    const page = ctx.state.map[BREAK.row.key].page;
    await guard.call("PATCH", `/pages/${page}`, { properties: { [BREAK.row.property]: { status: { name: BREAK.row.value } } } }, "planted break");
    lastWrite = Date.now();
    say(`planted break: ${BREAK.row.key}'s ${BREAK.row.property} set to ${BREAK.row.value} in the space`);
  }

  const tokenFile = progress.tokenFile = join(out, ".token");
  writeFileSync(tokenFile, token, { mode: 0o600 });
  chmodSync(tokenFile, 0o600);
  const record = (s, agent, run) => { ((runs[s.id] ??= {})[agent] ??= []).push(run); };

  if (copy) {
    copy.guard = createGuard({ root: copy.root, token, log: (line) => appendFileSync(join(out, "setup-copy-calls.log"), `${new Date().toISOString()} ${line}\n`) });
    copy.templateVersion = await readTemplateVersion(copy.guard);
    say(`setup-copy: a fresh copy of the template, at template version ${copy.templateVersion}`);
  }
  const none = torun.filter((s) => s.run === "none");
  for (let round = 1; round <= (none.length ? 2 : 0); round++) {
    const rows = (await readRows(guard, ctx.state)).rows;
    for (const s of none) {
      const dir = join(out, "none", s.id, `round-${round}`);
      const w = copyWorld(out, dir);
      if (s.prep === "template-0031") { const f = join(w.brain, "brain.json"); const j = JSON.parse(readFileSync(f, "utf8")); j.notion.template_version = "0031"; writeFileSync(f, JSON.stringify(j, null, 2) + "\n"); }
      if (s.prep === "failed-run") prepFailedRun(w.brain, new Date());
      if (s.prep === "planted-key") prepPlantedKey(w.brain);
      if (s.prep === "notion-settings-0-22-0") prepNotionSettings(w.brain);
      const cli = (args, input, env) => brainCli(out, w.home, args, { ...(input === undefined ? {} : { input }), ...(env === undefined ? {} : { env: sandboxEnv(out, w.home, env) }) });
      const pull = async () => {
        const folder = join(dir, "pull");
        const r = spawnSync(process.execPath, [RESET, "--pull", folder, "--state", a.state], { encoding: "utf8", env: { ...process.env, NOTION_TOKEN: token } });
        if (r.status !== 0) throw new Error(`--pull failed: ${r.stderr.slice(-400)}`);
        return { dir: folder, snapshot: join(dir, "snapshot") };
      };
      let checks;
      const brainJson = JSON.parse(readFileSync(join(w.brain, "brain.json"), "utf8"));
      try { checks = await s.judge({ cli, ctx, rows, pull, planCounts, guard, brainJson, world: w, dir, newGuard, reset, copy, git: (args) => git(w.brain, args) }); } catch (e) { checks = [{ name: SCENARIO_RUNS, ok: false, read: e.message.slice(0, 300) }]; }
      record(s, "none", { round, ok: runOk({ checks }), checks });
      say(`${s.id} round ${round}: ${runOk({ checks }) ? "pass" : "fail"}`);
      if (!a.keepWorld) rmSync(w.home, { recursive: true, force: true });
    }
  }

  const caseCtx = { runDir: out, conditions: a.conditions, folders: progress.folders, login, bins, keepWorld: a.keepWorld, index: indexBrain(world.brain), tasks: tasksOf(world.repos), pristineProposals: new Set(Object.keys(proposalsOf(world.brain))), tokenizer: null };
  const rerunIn = (s, list) => (progress.later ? list.filter((agent) => progress.later.rerun[s.id]?.includes(agent)) : list);
  const jobsOf = (kind) => (a.sessions
    ? a.sessions.flatMap(({ scenario, agent }) => torun.filter((s) => s.id === scenario && s.run === kind).map((s) => ({ s, agent, n: 1 })))
    : torun.filter((s) => s.run === kind).flatMap((s) => rerunIn(s, agentsFor(s, a.agents)).flatMap((agent) => Array.from({ length: runsFor(s, agent, a.plan) }, (_, i) => ({ s, agent, n: i + 1 })))));
  const { late, timeFor } = sessionTimes({ limit, progress, timeout: a.timeout, most: a.sessions ? CORE.session_minutes * 60 : Infinity });
  const caseJobs = jobsOf("case");
  const answers = {};
  const gate = agentGate();
  const casesDone = pool(caseJobs, a.jobs, async ({ s, agent, n }) => {
    const cut = late({ s, agent });
    if (cut) { record(s, agent, incompleteRun(n, cut)); say(`${s.id} ${agent} run ${n}: ${ENVIRONMENT}, ${cut}`); return; }
    const skippedFor = gate.skip(agent);
    if (skippedFor) {
      record(s, agent, agentlessRun(n, skippedFor));
      (identity.agents[agent].unavailable ??= []).push(`${s.id} run ${n}`);
      say(`${s.id} ${agent} run ${n}: agent unavailable, ${skippedFor}`);
      return;
    }
    const testCase = s.testCase ? s.testCase(ctx) : ctx.cases[s.case];
    let run, r;
    try { ({ run, r } = await caseRun({ s, agent, n, testCase, caseCtx, timeFor })); } catch (e) {
      const why = `${s.id} ${agent} run ${n} couldn't run: ${tail(e)}`;
      environment.push(why);
      record(s, agent, incompleteRun(n, why));
      say(`${s.id} ${agent} run ${n}: ${ENVIRONMENT}, ${why}`);
      return;
    }
    sessions[agent]++;
    if (run.unavailable) { (identity.agents[agent].unavailable ??= []).push(`${s.id} run ${n}`); gate.hit(agent, run.unavailable); }
    record(s, agent, run);
    for (let i = 1; i <= rerunsAfter(s, a.plan, runs[s.id][agent]); i++) caseJobs.push({ s, agent, n: n + i });
    for (const m of r.session.models ?? []) if (!identity.agents[agent].models.includes(m)) identity.agents[agent].models.push(m);
    if (!s.extra) (((answers[agent] ??= {})[n] ??= {})[s.case] = r.entry);
    say(`${s.id} ${agent} run ${n}: ${run.unavailable ? "agent unavailable" : run.environment ? ENVIRONMENT : run.ok ? "pass" : "fail"} in ${Math.round(r.session.ms / 1000)} s`);
  });

  const agentRuns = takeTurns(jobsOf("agent"));
  const session = async ({ s, agent, n }) => {
    const folder = progress.folders?.[s.id] ?? s.id;
    const dir = join(out, agent, folder, `run-${n}`);
    const w = copyWorld(out, dir, { keychain: agent === "claude" });
    const { cli, connected, prompt } = await prepareSession({ s, w, out, dir, folder: join(out, "connectors", agent, folder, `run-${n}`), ctx, records, guard, newGuard, conditions: a.conditions });
    if (s.before) lastWrite = Date.now();
    const before = git(w.brain, ["rev-parse", "HEAD"]);
    if (unattendedPrompt(prompt)) {
      const wait = settleWait({ lastWrite, settle: settle ??= settleMs(join(pkg.installed, ".agents", "skills")) });
      if (wait > 0) { say(`waiting ${Math.ceil(wait / 1000)} s before ${s.id} ${agent} run ${n}: an unattended ingest takes a page only once it has been still ${settle / 60_000} min (TOO_FRESH)`); await new Promise((done) => setTimeout(done, wait)); }
    }
    const { run, session } = await agentRun({ s, agent, n, w, dir, prepared: { cli, connected, prompt }, timeFor, out, login, bins, ctx, guard, newGuard, notion: { root, tokenFile }, before, conditions: a.conditions });
    if (session) {
      sessions[agent]++;
      for (const m of session.models ?? []) if (!identity.agents[agent].models.includes(m)) identity.agents[agent].models.push(m);
    }
    say(`${s.id} ${agent} run ${n}: ${run.unavailable ? "agent unavailable" : run.environment ? ENVIRONMENT : run.ok ? "pass" : "fail"} in ${Math.round((session?.ms ?? 0) / 1000)} s, ${session?.notion?.guard?.writes ?? 0} Notion writes`);
    if (!a.keepWorld) rmSync(w.home, { recursive: true, force: true });
    const clean = Boolean(!s.before && session && !session.error && session.notion?.guard && session.notion.guard.writes === 0 && !session.notion.problems?.length && !session.isolation?.problems?.length);
    return { run, clean };
  };
  const recordNotion = ({ s, agent, n }, run) => {
    record(s, agent, run);
    if (run.unavailable) { (identity.agents[agent].unavailable ??= []).push(`${s.id} run ${n}`); if (!run.skipped) gate.hit(agent, run.unavailable); }
    for (let i = 1; i <= rerunsAfter(s, a.plan, runs[s.id][agent]); i++) agentRuns.push({ s, agent, n: n + i });
  };
  const notionDone = notionLane({ jobs: agentRuns, reset, session, record: recordNotion, say, final: a.break, environment, late, skip: ({ agent }) => gate.skip(agent) });
  progress.aborts.push(...await settleLanes({ "the question and trust lane": casesDone, "the Notion lane": notionDone }));

  for (const [agent, byRun] of Object.entries(answers)) for (const [n, entries] of Object.entries(byRun)) {
    const dir = join(out, "reported", "memory-scorer", `run-${n}`);
    mkdirSync(join(dir, agent), { recursive: true });
    const ids = Object.keys(entries);
    writeFileSync(join(dir, "cases.json"), JSON.stringify({ version: 1, cases: ids.map((id) => ctx.cases[id]) }, null, 2) + "\n");
    writeFileSync(join(dir, agent, "answers.json"), JSON.stringify({ agent, cases: entries }, null, 2) + "\n");
    try {
      const score = scoreAgent(dir, agent, world.root);
      const failing = (score.rows ?? []).filter((r) => !r.pass).map((r) => `${r.id}: ${(r.reasons ?? []).join("; ")}`);
      reported[`memory-0.12 scorer, ${agent}, run ${n}`] = { summary: { pass: (score.rows ?? []).filter((r) => r.pass).length, of: (score.rows ?? []).length, failing } };
    } catch (e) { reported[`memory-0.12 scorer, ${agent}, run ${n}`] = `not scored: ${e.message.slice(0, 200)}`; }
  }
  if (a.memoryNative) {
    const args = [NATIVE_RUN, "--package", tarball, "--out", join(out, "reported", "memory-native"), "--agents", a.agents.join(","), "--claude-config", a.claudeConfig ?? "", "--codex-home", a.codexHome ?? ""];
    if (a.memoryNative !== "all") args.push("--cases", a.memoryNative);
    const r = spawnSync(process.execPath, args, { encoding: "utf8", maxBuffer: 1 << 28 });
    const file = join(out, "reported", "memory-native", "results.json");
    reported["memory-0.12 native run"] = existsSync(file) ? { summary: Object.fromEntries(Object.entries(JSON.parse(readFileSync(file, "utf8")).agents).map(([ag, v]) => [ag, v.gates])) } : `did not finish: ${r.stderr.slice(-300)}`;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((e) => { console.error(e.stack ?? String(e)); process.exit(1); });
}
