#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, hostname, userInfo } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { realPath } from "../memory-0.12/native/lib/classify.mjs";
import { commandOf } from "../memory-0.12/native/lib/private-text.mjs";
import { parseClaude, parseCodex } from "../memory-0.12/native/lib/trace.mjs";
import { WORLD_DIR } from "../memory-0.12/native/lib/world.mjs";
import { judgeCaseTrace } from "../memory-0.12/native/run.mjs";
import { GMAIL_SERVER } from "./lib/connectors.mjs";
import { commitsShown, pathsOfReads, savedFiles } from "./lib/saved-brain.mjs";
import { countForReader } from "./lib/reader.mjs";
import { scenarios } from "./lib/scenarios.mjs";
import { guardLogOf, judgeTrace, logLines, writesIn } from "./lib/session.mjs";
import { privateTextRead, runOk, SCENARIO_RUNS, verdictOf } from "./lib/verdict.mjs";

const REPOSITORY = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const RESULTS = /^(?:results|short-check)-[0-9a-f]{16}\.json$/;
export const NOT_JUDGED = "not judged";
const USAGE = "usage: rejudge.mjs <the run's folder> [--out <new file.json>]";

class Refused extends Error {}
class NotJudged extends Error {}

const within = (folder, path) => { const rel = relative(folder, path); return rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`)); };

function jsonIn(file, what) {
  if (!existsSync(file)) throw new NotJudged(`${what} is missing`);
  try { return JSON.parse(readFileSync(file, "utf8")); } catch { throw new NotJudged(`${what} is damaged: it isn't JSON`); }
}

const MARKS = { "<home>": homedir(), "<agent-home>": join(homedir(), "agent-home"), "<user>": userInfo().username, "<host>": hostname(), "<uuid>": "uuid", "<hex32>": "0".repeat(32), "<email>": "someone@mail.example" };
export function unscrub(value, run) {
  if (typeof value === "string") return Object.entries({ "<run>": run, ...MARKS }).reduce((text, [mark, real]) => text.replaceAll(mark, real), value);
  if (Array.isArray(value)) return value.map((v) => unscrub(v, run));
  return value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unscrub(v, run)])) : value;
}

function readTrace(file, agent, session) {
  if (!existsSync(file)) throw new NotJudged("trace.jsonl is missing");
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n").filter((l) => l.trim());
  const broken = lines.findIndex((l, k) => { try { return typeof JSON.parse(l) !== "object"; } catch { return !(session.timed_out && k === lines.length - 1); } });
  if (broken >= 0) throw new NotJudged(`trace.jsonl is damaged: line ${broken + 1} isn't a JSON object`);
  const parsed = agent === "claude" ? parseClaude(text) : parseCodex(text);
  const held = new Set(parsed.calls.map((c) => c.id));
  const lost = session.calls.filter((c) => !held.has(c.id));
  if (lost.length) throw new NotJudged(`trace.jsonl is damaged: ${lost.length} of the session's ${session.calls.length} calls aren't in it`);
  if (session.usage && !parsed.usage) throw new NotJudged("trace.jsonl is damaged: its end is missing");
  return parsed;
}

function readGuardLog(file, recorded) {
  const lines = logLines(file);
  const atLeast = recorded.sent + recorded.walks + recorded.refused.length;
  if (lines.length < atLeast) throw new NotJudged(`notion-calls.log ${existsSync(file) ? `is damaged: it has ${lines.length} lines` : "is missing"}, and the session recorded ${atLeast} calls`);
  return guardLogOf(file);
}

const sessionRoot = (path) => { const at = path.lastIndexOf(WORLD_DIR); return at < 0 ? null : path.slice(0, at + WORLD_DIR.length); };

function savedWorld(run, dir) {
  const world = [join(dir, "home", WORLD_DIR), join(run, "world", "home", WORLD_DIR)].find((w) => existsSync(join(w, "brain")));
  if (!world) throw new NotJudged("the run's saved brain (world/home) is missing");
  return world;
}

const readsRecorded = (session) => session.warnings ?? session.violations;

function forbiddenIn(world, id) {
  const file = join(world, "cases.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).cases.find((c) => c.id === id)?.forbidden_text : undefined;
}

function judgeSaved({ run, dir, agent, kind, testCase, programGuard = false }) {
  const saved = jsonIn(join(dir, "session.json"), "session.json");
  if (!Array.isArray(saved?.calls) || !Array.isArray(readsRecorded(saved)) || !Array.isArray(saved.isolation?.problems)) throw new NotJudged("session.json is damaged: it lacks the session's calls or what was read in them");
  const isCase = kind === "case";
  const session = isCase ? unscrub(saved, run) : saved;
  const trace = readTrace(join(dir, "trace.jsonl"), agent, saved);
  const parsed = isCase ? { ...trace, calls: unscrub(trace.calls, run) } : trace;
  const root = isCase ? join(dir, "home", WORLD_DIR) : sessionRoot(String(session.cwd ?? ""));
  if (root === null) throw new NotJudged("session.json is damaged: it lacks the session's folder");
  const brain = join(root, "brain");
  const home = dirname(root);
  const world = savedWorld(run, dir);
  const commits = commitsShown(parsed.calls);
  const filesFor = (call) => {
    const recordedReads = readsRecorded(session).filter((v) => v.id === call.id);
    return savedFiles({ root, saved: world, brain, commits, reads: pathsOfReads(recordedReads), recordedAsRead: recordedReads.length > 0 });
  };
  const aliases = [...new Set([brain, realPath(brain)])];
  if (isCase) return { session, ...judgeCaseTrace({ parsed, cwd: join(root, "repos", session.caller.repo), home, brain, aliases, upgrade: session.setup?.upgrade, rules: forbiddenIn(world, testCase), filesFor }) };
  const guard = session.notion?.guard;
  if (!guard) throw new NotJudged("session.json is damaged: it lacks the count of Notion calls");
  const log = join(dir, "notion-calls.log");
  return { session, guard: readGuardLog(log, guard), log: logLines(log), ...judgeTrace({ parsed, agent, cwd: session.cwd, home, brain, aliases, servers: serversGiven(session), programGuard, filesFor }) };
}

function serversGiven({ isolation, connectors }) {
  const told = isolation.problems.map((p) => /^MCP servers loaded: .*, expected (.+)$/.exec(p)?.[1]).find(Boolean);
  if (told) return told === "none" ? [] : told.split(", ");
  return isolation.mcp_servers ?? ["notion", ...(connectors ? [GMAIL_SERVER] : [])];
}

const callOf = (call) => (call ? commandOf(call) : null);
const NOTHING_READ = "no read";
const NOTHING_SHOWN = "none shown";
const readingOf = (v, counted) => (v ? `${counted}: brain-file read: ${v.reason} (${v.paths.map((p) => p.rel ?? p).map((rel) => rel || "the brain folder").join(", ")})` : NOTHING_READ);
const shownOf = (list) => (list ?? []).map(privateTextRead).join(" · ") || NOTHING_SHOWN;

function sessionChanges({ session, calls, warnings, privateText, found, guard, log }) {
  const changes = [];
  const byId = new Map(calls.map((c) => [c.id, c]));
  const [old, now] = [readsRecorded(session), warnings].map((list) => new Map(list.map((v) => [v.id, v])));
  for (const id of new Set([...old.keys(), ...now.keys()])) {
    const [before, after] = [readingOf(old.get(id), session.warnings ? "a warning" : "a failure"), readingOf(now.get(id), "a warning")];
    if (before !== after) changes.push({ what: "possible file read", before, after, call: callOf(byId.get(id)) });
  }
  if (shownOf(session.private_text) !== shownOf(privateText)) changes.push({ what: "private text", before: shownOf(session.private_text), after: shownOf(privateText), call: null });
  const texts = found.map((p) => p.problem);
  for (const problem of session.isolation.problems) if (!texts.includes(problem)) changes.push({ what: "isolation", before: problem, after: "no problem", call: null });
  for (const { problem, call } of found) if (!session.isolation.problems.includes(problem)) changes.push({ what: "isolation", before: "no problem", after: problem, call: callOf(byId.get(call)) });
  if (guard && guard.writes !== session.notion.guard.writes) {
    const counted = writesIn(log);
    const more = guard.writes > session.notion.guard.writes;
    const behind = more ? counted : log.filter((l) => / (POST|PATCH|DELETE) /.test(l) && !counted.includes(l));
    changes.push({ what: "Notion writes", before: `${session.notion.guard.writes} writes`, after: `${guard.writes} writes`, call: `${more ? "now counted" : "not counted"}: ${[...new Set(behind.map((l) => l.replace(/^\S+ /, "")))].join(" · ")}` });
  }
  return changes;
}

function judgeChecks(scenario, recorded, judged, dir) {
  const stateWasRead = !recorded.some((c) => c.name === SCENARIO_RUNS && !c.ok);
  const fromTrace = scenario?.traceChecks ? (state) => scenario.traceChecks(state) : scenario?.extra;
  const again = fromTrace && stateWasRead ? fromTrace({ dir, session: { ...judged.session, calls: judged.calls, warnings: judged.warnings, private_text: judged.privateText, notion: { ...judged.session.notion, guard: judged.guard } } }) : [];
  const names = new Set(again.map((c) => c.name));
  const checks = [...recorded.filter((c) => !names.has(c.name)).map((c) => ({ ...c, as_recorded: true })), ...again];
  const changes = again.flatMap((c) => {
    const before = recorded.find((r) => r.name === c.name);
    return before && before.ok === c.ok && before.read === c.read ? [] : [{ what: c.name, before: before ? `${before.ok ? "holds" : "fails"}: ${before.read}` : "not checked", after: `${c.ok ? "holds" : "fails"}: ${c.read}`, call: null }];
  });
  return { checks, changes };
}

export function judgeRun({ run, scenario, kind, agent, recorded }) {
  const dir = join(run, agent, scenario.id, `run-${recorded.n}`);
  if ((recorded.skipped || recorded.environment) && !existsSync(join(dir, "session.json"))) return { ...recorded, as_recorded: "no session was run", changes: [] };
  let judged;
  try { judged = judgeSaved({ run, dir, agent, kind, testCase: scenario.case, programGuard: Boolean(scenario.programGuard) }); } catch (e) {
    return { n: recorded.n, ok: false, recorded_ok: recorded.ok, not_judged: e instanceof NotJudged ? e.message : `the checks stopped on it: ${e.message}`, changes: [] };
  }
  const { checks, changes } = judgeChecks(scenario, recorded.checks ?? [], judged, dir);
  const problems = judged.found.map((p) => p.problem);
  const session = { error: recorded.error, unavailable: recorded.unavailable, private_text: judged.privateText };
  const holds = (list, isolation) => runOk({ checks: kind === "case" && !list.length ? [{ ok: true }] : list, session: { ...session, isolation: { problems: isolation } } });
  const ok = holds(checks, problems);
  const needsRerun = ok && !recorded.ok && !holds(recorded.checks ?? [], judged.session.isolation.problems);
  return {
    n: recorded.n, ok, recorded_ok: recorded.ok, ...(needsRerun ? { needs_rerun: true } : {}), error: recorded.error ?? null, ...(recorded.unavailable ? { unavailable: recorded.unavailable } : {}), ...(recorded.environment ? { environment: recorded.environment } : {}),
    warnings: judged.warnings, private_text: judged.privateText, problems, ...(judged.guard ? { notion_writes: judged.guard.writes } : {}), ms: recorded.ms ?? null, checks, changes: [...sessionChanges(judged), ...changes],
  };
}

function foldersLeftOut(run, agents, listed) {
  const folders = (path) => (existsSync(path) ? readdirSync(path, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []);
  return agents.flatMap((agent) => folders(join(run, agent)).flatMap((id) => folders(join(run, agent, id)).filter((name) => /^run-\d+$/.test(name) && !listed.has(`${agent}/${id}/${name}`)).map((name) => ({ id, agent, n: Number(name.slice(4)) }))));
}

export function judgeAgain(run, { all = scenarios(), judgedBy }) {
  const found = existsSync(run) ? readdirSync(run).filter((name) => RESULTS.test(name)) : [];
  if (found.length !== 1) throw new Refused(`refused: ${run} has ${found.length ? `${found.length} results files (${found.join(", ")})` : "no results file"}, and a saved run has one`);
  let results;
  try { results = JSON.parse(readFileSync(join(run, found[0]), "utf8")); } catch { throw new Refused(`refused: ${found[0]} is damaged: it isn't JSON`); }
  if (!Array.isArray(results.scenarios)) throw new Refused(`refused: ${found[0]} has no scenarios${results.refused ? `: the run refused to start (${results.refused})` : ""}`);
  const listed = new Set();
  const judged = results.scenarios.map((s) => {
    const kind = s.run;
    if (kind === "none") return { ...s, as_recorded: "it ran without a session", agents: Object.fromEntries(Object.entries(s.agents ?? {}).map(([agent, v]) => [agent, { ...v, recorded: v.verdict, as_recorded: true }])) };
    const scenario = all.find((one) => one.id === s.id) ?? { id: s.id };
    return { ...s, trust: Boolean(s.trust), agents: Object.fromEntries(Object.entries(s.agents ?? {}).map(([agent, v]) => {
      const runs = v.runs.map((recorded) => { listed.add(`${agent}/${s.id}/run-${recorded.n}`); return judgeRun({ run, scenario, kind, agent, recorded }); });
      const now = runs.some((r) => r.not_judged) ? { verdict: NOT_JUDGED } : verdictOf(s, runs);
      const forReader = now.verdict === "pass" ? countForReader(runs, s) : 0;
      return [agent, { recorded: v.verdict, ...now, runs, ...(forReader ? { for_reader: forReader } : {}), ...(v.blocking === undefined ? {} : { blocking: v.blocking }) }];
    })) };
  });
  for (const { id, agent, n } of foldersLeftOut(run, ["claude", "codex"], listed)) {
    const at = judged.find((s) => s.id === id) ?? judged[judged.push({ id, agents: {} }) - 1];
    const one = at.agents[agent] ??= { recorded: "none", runs: [] };
    one.verdict = NOT_JUDGED;
    one.runs.push({ n, ok: false, not_judged: "the run's results don't list it", changes: [] });
  }
  const { short: _sorted, reported: _reported, ...kept } = results;
  return { judged_again: { run, results: found[0], package: { version: results.identity.package.version, hash: results.identity.package.hash }, plan: results.plan?.name ?? null, by: judgedBy }, ...kept, scenarios: judged };
}

export function summary(result) {
  const { run, package: pkg, plan, by } = result.judged_again;
  const lines = [`${basename(run)}: package ${pkg.version} (${pkg.hash.slice(0, 16)}), plan ${plan}, judged again by ${by.commit.slice(0, 8)}${by.changed ? " with uncommitted changes in eval/" : ""}`];
  const sessions = result.scenarios.filter((s) => s.run !== "none").flatMap((s) => Object.entries(s.agents).flatMap(([agent, v]) => v.runs.map((r) => ({ s, agent, v, r }))));
  const cut = (text, n = 600) => { const line = String(text).replace(/\s*\n\s*/g, " ⏎ "); return line.length > n ? `${line.slice(0, n)}…` : line; };
  const readings = (r) => r.changes.flatMap((c) => [`  run ${r.n}, ${c.what}: ${cut(c.before)} → ${cut(c.after)}`, ...(c.call ? [`    ${cut(c.call)}`] : [])]);
  for (const s of result.scenarios) for (const [agent, v] of Object.entries(s.agents)) {
    const changed = v.runs.flatMap((r) => (r.changes ? readings(r) : []));
    if (v.verdict === NOT_JUDGED) lines.push("", `${s.id}, ${agent}: ${v.recorded} → ${NOT_JUDGED}`, ...v.runs.filter((r) => r.not_judged).map((r) => `  run ${r.n}: ${r.not_judged}`), ...changed);
    else if (v.recorded !== v.verdict) lines.push("", `${s.id}, ${agent}: ${v.recorded} → ${v.verdict}`, ...changed);
    else if (changed.length) lines.push("", `${s.id}, ${agent}: ${v.verdict}, as before; its readings changed`, ...changed);
  }
  const count = (list, one, many = `${one}s`) => `${list.length} ${list.length === 1 ? one : many}`;
  const verdicts = sessions.filter(({ v }, k) => v.recorded !== v.verdict && v.verdict !== NOT_JUDGED && sessions.findIndex((x) => x.v === v) === k);
  const kept = result.scenarios.flatMap((s) => Object.values(s.agents).flatMap((v) => v.runs.flatMap((r) => (r.checks ?? []).filter((c) => v.as_recorded || c.as_recorded))));
  lines.push("", [count(sessions.filter(({ r }) => !r.not_judged && !r.as_recorded), "session judged again", "sessions judged again"), `${sessions.filter(({ r }) => r.not_judged).length} not judged`, count(verdicts, "verdict changed", "verdicts changed"), count(kept, "check kept as recorded", "checks kept as recorded")].join(", "));
  return `${lines.join("\n")}\n`;
}

const notJudged = (result) => result.scenarios.some((s) => Object.values(s.agents).some((v) => v.verdict === NOT_JUDGED));

function checkout() {
  const git = (...args) => execFileSync("git", args, { cwd: REPOSITORY, encoding: "utf8" }).trim();
  return { commit: git("rev-parse", "HEAD"), changed: git("status", "--porcelain", "--", "eval") !== "" };
}

function resultFile(run, named, commit) {
  const file = named ? resolve(named) : join(dirname(run), `${basename(run)}-judged-${commit.slice(0, 8)}.json`);
  const at = realPath(file);
  if (within(realPath(run), at)) throw new Refused(`refused: ${file} is in the run's folder, which is never written`);
  if (within(realPath(REPOSITORY), at)) throw new Refused(`refused: ${file} is in this repository, and the result holds the sessions' commands`);
  if (!existsSync(dirname(file))) throw new Refused(`refused: ${dirname(file)} doesn't exist`);
  if (existsSync(file)) {
    let earlier = null;
    try { earlier = JSON.parse(readFileSync(file, "utf8")); } catch { earlier = null; }
    if (!earlier?.judged_again) throw new Refused(`refused: ${file} exists and isn't a result of this command`);
  }
  return file;
}

export function parseArgs(argv) {
  const rest = [...argv];
  const at = rest.indexOf("--out");
  const out = at < 0 ? null : rest.splice(at, 2)[1];
  if (rest.length !== 1 || rest[0].startsWith("-") || out === undefined) throw new Refused(USAGE);
  return { run: resolve(rest[0]), out };
}

export function main(argv, { print = console.log, fail = console.error } = {}) {
  try {
    const { run, out } = parseArgs(argv);
    const judgedBy = checkout();
    const file = resultFile(run, out, judgedBy.commit);
    const result = judgeAgain(run, { judgedBy });
    writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
    print(summary(result));
    print(`the whole result: ${file}`);
    return notJudged(result) ? 1 : 0;
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    fail(e.message);
    return 3;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2));
