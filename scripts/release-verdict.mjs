import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";

import { CORE, nameOf } from "../eval/e2e/lib/core.mjs";
import { answersIn, itemsOf, renderItems } from "../eval/e2e/lib/reader.mjs";
import { atLeast, releaseOf } from "../eval/e2e/lib/verdict.mjs";

export const CHECKS = { "0.23.0": "core", "0.24.0": "core" };
export const FIRST_GATED = "0.23.0";
const RECORD = /^results-([0-9a-f]{16})\.json$/;
const LABEL = "the core live test's results-<hash>.json, or what eval/e2e/rejudge.mjs made of it";
const JUDGE_AGAIN = "judge the saved run again with eval/e2e/rejudge.mjs and give the file it writes";
const candidateNumber = (version) => Number(/-rc\.(\d+)$/.exec(version ?? "")?.[1] ?? NaN);
const packageOf = (record) => record.results.identity?.package ?? {};

const anyRun = (verdict, holds) => (verdict?.runs ?? []).some(holds);
const underTheOldRule = (verdict) => anyRun(verdict, (r) => r.violations?.length);
const needsRerun = (verdict) => anyRun(verdict, (r) => r.needs_rerun);

export function checkOf(version) {
  if (version.includes("-")) return { kind: "candidate" };
  const kind = CHECKS[version];
  if (kind) return { kind };
  return atLeast(version, FIRST_GATED) ? { kind: "unknown" } : { kind: "before" };
}

export function parseReading(text) {
  const m = /^([A-Za-z0-9-]+)(?:\/(claude|codex))?=(.+)$/s.exec(text ?? "");
  if (!m || !m[3].trim()) return null;
  return { scenario: m[1], agent: m[2] ?? null, record: m[3].trim() };
}

export function candidateAt(tags, version) {
  const found = tags.split("\n").map((t) => t.trim()).filter(Boolean)
    .map((t) => /^v(\d+\.\d+\.\d+-rc\.\d+)$/.exec(t)?.[1]).filter((v) => v && releaseOf(v) === version);
  return found.sort((a, b) => candidateNumber(a) - candidateNumber(b)).at(-1);
}

export function readRecord(path) {
  let file = path;
  if (existsSync(path) && statSync(path).isDirectory()) {
    const found = readdirSync(path).filter((n) => RECORD.test(n));
    if (found.length !== 1) return { problem: `${path} holds ${found.length} results-<hash>.json files; give the file` };
    file = join(path, found[0]);
  }
  if (!existsSync(file)) return { problem: `no end-to-end results at ${path}` };
  const name = basename(file);
  let results;
  try { results = JSON.parse(readFileSync(file, "utf8")); } catch (error) { return { problem: `${name} is not JSON: ${error.message.split("\n")[0]}` }; }
  const again = results.judged_again;
  if (!RECORD.test(again?.results ?? name)) return { problem: `${name} is not ${LABEL}` };
  return { file: name, hashIn: again?.results ?? name, results, answers: answersIn(again?.run ?? dirname(file)) };
}

function recordProblems({ file, hashIn = file, results }, version) {
  const id = results.identity?.package ?? {};
  const problems = [];
  if (results.refused) problems.push(`${file} is a refused run: ${results.refused}`);
  if (results.aborted) problems.push(`${file} stopped: ${results.aborted}`);
  if (results.break) problems.push(`${file} is a planted-break run`);
  if (results.plan?.name !== "core") problems.push(`${file} is not a core live test's record (plan ${results.plan?.name})`);
  if ((results.scenarios ?? []).some((s) => Object.values(s.agents ?? {}).some(underTheOldRule))) problems.push(`${file} was recorded when a brain-file read still failed a session: ${JUDGE_AGAIN}`);
  if (results.judged_again?.by?.changed) problems.push(`${file} was judged with uncommitted changes in eval/: judge the run again from a commit`);
  if (!id.version || releaseOf(id.version) !== version || !(candidateNumber(id.version) >= 1)) problems.push(`${file} is the run of ${id.version ?? "no package"}, not a candidate of ${version}`);
  if (!id.hash || !hashIn.includes(id.hash.slice(0, 16))) problems.push(`${file} does not carry its package's hash ${id.hash ?? "(none)"}`);
  return problems;
}

function samePackage(record, candidate, hash) {
  const id = packageOf(record);
  if (id.version !== candidate) return [`${record.file} is the run of ${id.version}; HEAD is the candidate ${candidate}`];
  return id.hash === hash ? [] : [`${record.file}'s package hash ${id.hash} is not ${candidate}'s on npm, ${hash}`];
}

function whyNot(verdict) {
  if (!verdict) return "not run";
  if (underTheOldRule(verdict)) return `${verdict.verdict}, by the rule before 0180 §6`;
  if (needsRerun(verdict)) return "passes only because a check changed after the run, so it runs again (0083)";
  if (verdict.verdict === "pass") return null;
  return verdict.verdict === "fail" ? "failed" : `${verdict.verdict ?? "no verdict"}${verdict.rule ? ` (${verdict.rule})` : ""}`;
}

function readable(verdict) {
  if (underTheOldRule(verdict)) return `it doesn't say whether private text was shown: ${JUDGE_AGAIN}`;
  if (verdict?.verdict !== "fail" && !needsRerun(verdict)) return `the verdict is ${verdict?.verdict ?? "missing"}, not a failure a scorer misread`;
  return anyRun(verdict, (r) => r.private_text?.length || r.problems?.length) ? "private text shown or an isolation failure is never released on a reading (0083 §1.4, 0180 §6)" : null;
}

function takeReading(readings, used, { scenario, agent }) {
  const index = readings.findIndex((r) => r.scenario === scenario && (r.agent === null || r.agent === agent));
  if (index === -1) return null;
  used.add(index);
  return readings[index];
}

const inOrder = (records) => records.map((r, i) => ({ ...r, i })).sort((a, b) => candidateNumber(packageOf(a).version) - candidateNumber(packageOf(b).version) || a.i - b.i);

function lastRunOf({ scenario, agent }, ordered) {
  const entries = ordered.flatMap((record) => (record.results.scenarios ?? []).filter((s) => s.id === scenario).map((s) => ({ record, s, verdict: s.agents?.[agent] })));
  return entries.filter(({ s, verdict }) => verdict || s.not_run).at(-1) ?? entries.at(-1) ?? null;
}

export function judgeCore({ records, version, candidate, hash, sessions = CORE.sessions, readings = [] }) {
  const ordered = inOrder(records);
  const problems = [...ordered.flatMap((r) => recordProblems(r, version)), ...samePackage(ordered.at(-1), candidate, hash)];
  const lines = [`End-to-end verdict: the core live test, ${ordered.map((r) => `${r.file} (${packageOf(r).version})`).join(", ")}`];
  const warned = ordered.flatMap((r) => (r.results.scenarios ?? []).flatMap((s) => Object.entries(s.agents ?? {}).filter(([, v]) => (v.runs ?? []).some((run) => run.warnings?.length)).map(([agent]) => nameOf({ scenario: s.id, agent }))));
  const used = new Set();
  for (const session of sessions) {
    const last = lastRunOf(session, ordered);
    const why = whyNot(last?.verdict);
    if (why === null) continue;
    const skipped = last?.s.skipped ?? last?.s.not_run;
    const where = `${session.scenario}, ${session.agent}: ${why}${!last?.verdict && skipped ? ` (${skipped})` : ""}${last ? ` on ${packageOf(last.record).version}` : ""}`;
    const reading = takeReading(readings, used, session);
    const refused = reading && readable(last?.verdict);
    if (!reading) problems.push(where);
    else if (refused) problems.push(`${where}; --reading refused: ${refused}`);
    else lines.push(`Reviewed reading (0083): ${session.scenario} (${session.agent}): ${reading.record}`);
  }
  problems.push(...readings.filter((_, i) => !used.has(i)).map((r) => `--reading ${r.scenario}${r.agent ? `/${r.agent}` : ""} names no verdict that stops the release`));
  return { problems, lines, warnings: warned.length ? [`commands that could read notes outside the CLI, in ${[...new Set(warned)].join(", ")}: listed in the results, and they stop nothing (0180 §6)`] : [] };
}

export function readerReport(records) {
  const newest = [...records].reverse();
  const items = newest.flatMap((record, at) => itemsOf(record).filter((item) => !newest.slice(0, at).some((later) => later.results.scenarios?.some((s) => s.id === item.scenario && s.agents?.[item.agent]))));
  return items.length ? renderItems(items, { full: false }) : [];
}

export function verdictGate({ version, paths, readingTexts, tags, hashOf, sessions }) {
  const check = checkOf(version);
  const given = paths.length > 0 || readingTexts.length > 0;
  if (check.kind === "candidate" || check.kind === "before") return { problems: [], lines: [], warnings: given ? [`${version} is not checked against an end-to-end verdict: --results and --reading are ignored`] : [] };
  if (check.kind === "unknown") return { problems: [], lines: [], warnings: [`release.mjs knows no end-to-end check for ${version} (docs/releasing.md, which check a release gets): read its verdict yourself before releasing`] };
  const readings = readingTexts.map(parseReading);
  const problems = readingTexts.filter((_, i) => !readings[i]).map((t) => `--reading takes <scenario>[/<agent>]=<where the reading is recorded>: ${t}`);
  if (paths.length === 0) return { problems: [...problems, `${version}'s check is the core live test: give its record with --results (docs/releasing.md, step 5)`], lines: [], warnings: [] };
  const candidate = candidateAt(tags, version);
  if (!candidate) return { problems: [...problems, `HEAD is no candidate of ${version}: cut one (step 2), run its check, then release from its commit`], lines: [], warnings: [] };
  const records = paths.map(readRecord);
  const unreadable = records.filter((r) => r.problem).map((r) => r.problem);
  if (unreadable.length) return { problems: [...problems, ...unreadable], lines: [], warnings: [] };
  const hash = hashOf(candidate);
  if (hash.problem) return { problems: [...problems, hash.problem], lines: [], warnings: [] };
  const judged = judgeCore({ records, version, candidate, hash: hash.hash, sessions, readings: readings.filter(Boolean) });
  return { problems: [...problems, ...judged.problems], lines: judged.lines, warnings: judged.warnings, reader: readerReport(inOrder(records)) };
}
