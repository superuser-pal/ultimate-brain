import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";

import { answersIn, itemsOf, renderItems } from "../eval/e2e/lib/reader.mjs";
import { agentsFor, atLeast, blocks, MAIN_PATH, releaseOf } from "../eval/e2e/lib/verdict.mjs";

export const CHECKS = { "0.23.0": "whole", "0.24.0": "short" };
export const FIRST_GATED = "0.23.0";
const BOTH = ["claude", "codex"];
const SHORT_AGENTS = ["claude"];
const KIND = {
  whole: { name: /^results-([0-9a-f]{16})\.json$/, label: "the whole run's results-<hash>.json" },
  short: { name: /^short-check-([0-9a-f]{16})\.json$/, label: "the short check's short-check-<hash>.json" },
};
const conditional = (s) => Boolean(s.setupCopy || s.trial || s.gateway || s.needs);
const candidateNumber = (version) => Number(/-rc\.(\d+)$/.exec(version ?? "")?.[1] ?? NaN);

export function checkOf(version) {
  if (version.includes("-")) return { kind: "candidate" };
  const kind = CHECKS[version];
  if (kind) return { kind };
  return atLeast(version, FIRST_GATED) ? { kind: "unknown" } : { kind: "before" };
}

export function parseReading(text) {
  const m = /^([A-Za-z0-9-]+)(?:\/(none|claude|codex))?=(.+)$/s.exec(text ?? "");
  if (!m || !m[3].trim()) return null;
  return { scenario: m[1], agent: m[2] ?? null, record: m[3].trim() };
}

export function candidateAt(tags, version) {
  const found = tags.split("\n").map((t) => t.trim()).filter(Boolean)
    .map((t) => /^v(\d+\.\d+\.\d+-rc\.\d+)$/.exec(t)?.[1]).filter((v) => v && releaseOf(v) === version);
  return found.sort((a, b) => candidateNumber(a) - candidateNumber(b)).at(-1);
}

export function readRecord(path, kind) {
  const pattern = KIND[kind].name;
  let file = path;
  if (existsSync(path) && statSync(path).isDirectory()) {
    const found = readdirSync(path).filter((n) => pattern.test(n));
    if (found.length !== 1) return { problem: `${path} holds ${found.length} ${KIND[kind].label}; give the file` };
    file = join(path, found[0]);
  }
  if (!existsSync(file)) return { problem: `no end-to-end results at ${path}` };
  const name = basename(file);
  if (!pattern.test(name)) {
    const other = kind === "whole" ? "short" : "whole";
    return { problem: KIND[other].name.test(name) ? `${name} is ${KIND[other].label}, and this release's check is ${KIND[kind].label}: one is never read as the other` : `${name} is not ${KIND[kind].label}` };
  }
  try { return { file: name, results: JSON.parse(readFileSync(file, "utf8")), answers: answersIn(dirname(file)) }; }
  catch (error) { return { problem: `${name} is not JSON: ${error.message.split("\n")[0]}` }; }
}

function recordProblems({ file, results }, kind, version) {
  const id = results.identity?.package ?? {};
  const problems = [];
  if (results.refused) problems.push(`${file} is a refused run: ${results.refused}`);
  if (results.aborted) problems.push(`${file} stopped: ${results.aborted}`);
  if (results.break) problems.push(`${file} is a planted-break run`);
  if (kind === "whole" && (results.whole !== true || results.plan?.name === "short" || results.short)) problems.push(`${file} is not a whole run's record (whole: ${results.whole}, plan ${results.plan?.name})`);
  if (kind === "short" && (results.plan?.name !== "short" || !results.short)) problems.push(`${file} is not a short check's record (plan ${results.plan?.name})`);
  if (!id.version || releaseOf(id.version) !== version || !(candidateNumber(id.version) >= 1)) problems.push(`${file} is the run of ${id.version ?? "no package"}, not a candidate of ${version}`);
  if (!id.hash || !file.includes(id.hash.slice(0, 16))) problems.push(`${file} does not carry its package's hash ${id.hash ?? "(none)"}`);
  return problems;
}

function samePackage({ file, results }, candidate, hash) {
  const id = results.identity?.package ?? {};
  const problems = [];
  if (id.version !== candidate) problems.push(`${file} is the run of ${id.version}; HEAD is the candidate ${candidate}`);
  else if (id.hash !== hash) problems.push(`${file}'s package hash ${id.hash} is not ${candidate}'s on npm, ${hash}`);
  return problems;
}

function carryProblem(scenario, verdict, results, candidate, hash) {
  const from = verdict.carried_from;
  if (!from?.version || !from?.hash) return "carried from no candidate";
  if (!results.after) return `carried from ${from.version} in a record that follows no candidate`;
  if (releaseOf(from.version) !== releaseOf(candidate) || !(candidateNumber(from.version) < candidateNumber(candidate) || (from.version === candidate && from.hash === hash))) return `carried from ${from.version}, not an earlier candidate of ${releaseOf(candidate)}`;
  if (scenario.run === "none" && from.hash !== hash) return `carried from ${from.version}, but a scenario without a model runs on every new candidate (0135 §2)`;
  const touching = Object.entries(results.touched ?? {}).filter(([, ids]) => ids.includes(scenario.id)).map(([task]) => task);
  if (touching.length) return `carried from ${from.version}, but ${touching.join(", ")} touches it since (0135 §3)`;
  return null;
}

function readable(verdict) {
  if (verdict.verdict !== "fail") return `the verdict is ${verdict.verdict ?? "missing"}, not a failure a scorer misread`;
  if (verdict.carried_from) return "a carried verdict is read on its own candidate";
  const mechanical = (verdict.runs ?? []).some((r) => r.violations?.length || r.problems?.length);
  return mechanical ? "a no-file-read or isolation failure is never released on a reading (0083 §1.4)" : null;
}

function takeReading(readings, used, scenario, agent) {
  const index = readings.findIndex((r) => r.scenario === scenario && (r.agent === null || r.agent === agent));
  if (index === -1) return null;
  used.add(index);
  return readings[index];
}

function wanted(all, version, kind) {
  return all.filter((s) => !s.since || atLeast(version, s.since))
    .filter((s) => kind === "whole" || s.run === "none" || (agentsFor(s, SHORT_AGENTS).length > 0 && (s.trust || MAIN_PATH.includes(s.id) || s.since === version)));
}

function judgeVerdict({ scenario, agent, verdict, readings, used, lines, problems, accept }) {
  const where = `${scenario.id}, ${agent}`;
  if (!verdict) { problems.push(`${where}: no verdict`); return; }
  const why = accept(verdict);
  if (why === null) return;
  const reading = takeReading(readings, used, scenario.id, agent);
  if (!reading) { problems.push(`${where}: ${why}`); return; }
  const refused = readable(verdict);
  if (refused) problems.push(`${where}: ${why}; --reading refused: ${refused}`);
  else lines.push(`Reviewed reading (0083): ${scenario.id} (${agent}): ${reading.record}`);
}

export function judgeWhole({ record, version, candidate, hash, all, readings = [] }) {
  const problems = [...recordProblems(record, "whole", version), ...samePackage(record, candidate, hash)];
  const lines = [`End-to-end verdict: ${record.file}, ${candidate}`];
  const used = new Set();
  const { results } = record;
  for (const scenario of wanted(all, version, "whole")) {
    const at = results.scenarios?.find((s) => s.id === scenario.id);
    if (!at) { problems.push(`${scenario.id}: no verdict`); continue; }
    if (at.skipped) { if (!conditional(scenario)) problems.push(`${scenario.id}: skipped (${at.skipped})`); continue; }
    for (const agent of scenario.run === "none" ? ["none"] : agentsFor(scenario, BOTH)) {
      if (!blocks(scenario, version, agent)) continue;
      judgeVerdict({
        scenario, agent, verdict: at.agents?.[agent], readings, used, lines, problems,
        accept: (v) => v.verdict !== "pass" ? (v.verdict === "fail" ? "failed" : `${v.verdict}${v.rule ? ` (${v.rule})` : ""}`) : v.carried_from ? carryProblem(scenario, v, results, candidate, hash) : null,
      });
    }
  }
  problems.push(...unused(readings, used));
  return { problems, lines };
}

export function judgeShort({ records, version, candidate, hash, all, readings = [] }) {
  const problems = records.flatMap((r) => recordProblems(r, "short", version));
  const ordered = records.map((r, i) => ({ ...r, i })).sort((a, b) => candidateNumber(a.results.identity?.package?.version) - candidateNumber(b.results.identity?.package?.version) || a.i - b.i);
  const last = ordered.at(-1);
  problems.push(...samePackage(last, candidate, hash));
  if (!ordered.some((r) => r.results.short && !r.results.short.part)) problems.push("no whole short check among the records: give the first candidate's short-check-<hash>.json, then each part after it");
  const lines = [`End-to-end verdict: the short check, ${ordered.map((r) => `${r.file} (${r.results.identity?.package?.version})`).join(", ")}`];
  const used = new Set();
  for (const r of ordered) for (const stop of r.results.short?.stops ?? []) if (!stop.scenario && r === last) problems.push(`${r.file}: ${stop.why.join("; ")} · ${stop.read}`);
  for (const scenario of wanted(all, version, "short")) {
    const ran = ordered.filter((r) => r.results.scenarios?.some((s) => s.id === scenario.id && !s.skipped && Object.keys(s.agents ?? {}).length || r.results.short?.stops?.some((x) => x.scenario === scenario.id)));
    const latest = ran.at(-1);
    if (!latest) {
      const skipped = ordered.flatMap((r) => r.results.scenarios ?? []).find((s) => s.id === scenario.id && s.skipped);
      if (!(skipped && conditional(scenario))) problems.push(`${scenario.id}: not run in the short check${skipped ? ` (${skipped.skipped})` : ""}`);
      continue;
    }
    const at = latest.results.scenarios.find((s) => s.id === scenario.id);
    for (const agent of scenario.run === "none" ? ["none"] : agentsFor(scenario, SHORT_AGENTS)) {
      const stops = latest.results.short.stops.filter((x) => x.scenario === scenario.id && (x.agent === agent || x.agent === null));
      judgeVerdict({
        scenario, agent, verdict: at?.agents?.[agent], readings, used, lines, problems,
        accept: () => stops.length ? `stops the release on ${latest.results.identity.package.version}: ${stops.map((x) => x.why.join("; ")).join("; ")}` : null,
      });
    }
  }
  problems.push(...unused(readings, used));
  return { problems, lines };
}

export function readerReport(records) {
  const newest = [...records].reverse();
  const items = newest.flatMap((record, at) => itemsOf(record).filter((item) => !newest.slice(0, at).some((later) => later.results.scenarios?.some((s) => s.id === item.scenario && s.agents?.[item.agent]))));
  return items.length ? renderItems(items, { full: false }) : [];
}

function unused(readings, used) {
  return readings.filter((_, i) => !used.has(i)).map((r) => `--reading ${r.scenario}${r.agent ? `/${r.agent}` : ""} names no verdict that stops the release`);
}

export function verdictGate({ version, paths, readingTexts, tags, hashOf, all }) {
  const check = checkOf(version);
  const given = paths.length > 0 || readingTexts.length > 0;
  if (check.kind === "candidate" || check.kind === "before") return { problems: [], lines: [], warnings: given ? [`${version} is not checked against an end-to-end verdict: --results and --reading are ignored`] : [] };
  if (check.kind === "unknown") return { problems: [], lines: [], warnings: [`release.mjs knows no end-to-end check for ${version} (docs/releasing.md, which check a release gets): read its verdict yourself before releasing`] };
  const readings = readingTexts.map(parseReading);
  const problems = readingTexts.filter((_, i) => !readings[i]).map((t) => `--reading takes <scenario>[/<agent>]=<where the reading is recorded>: ${t}`);
  if (paths.length === 0) return { problems: [...problems, `${version}'s check is ${check.kind === "whole" ? "the whole end-to-end run" : "the short check"}: give its record with --results (docs/releasing.md, step 5)`], lines: [], warnings: [] };
  if (check.kind === "whole" && paths.length > 1) return { problems: [...problems, "the whole run's record is one file, the latest candidate's results-<hash>.json: give one --results"], lines: [], warnings: [] };
  const candidate = candidateAt(tags, version);
  if (!candidate) return { problems: [...problems, `HEAD is no candidate of ${version}: cut one (step 2), run its check, then release from its commit`], lines: [], warnings: [] };
  const records = paths.map((p) => readRecord(p, check.kind));
  const unreadable = records.filter((r) => r.problem).map((r) => r.problem);
  if (unreadable.length) return { problems: [...problems, ...unreadable], lines: [], warnings: [] };
  const hash = hashOf(candidate);
  if (hash.problem) return { problems: [...problems, hash.problem], lines: [], warnings: [] };
  const good = readings.filter(Boolean);
  const judged = check.kind === "whole"
    ? judgeWhole({ record: records[0], version, candidate, hash: hash.hash, all, readings: good })
    : judgeShort({ records, version, candidate, hash: hash.hash, all, readings: good });
  const ordered = records.map((r, i) => ({ ...r, i })).sort((a, b) => candidateNumber(a.results.identity?.package?.version) - candidateNumber(b.results.identity?.package?.version) || a.i - b.i);
  return { problems: [...problems, ...judged.problems], lines: judged.lines, warnings: [], reader: readerReport(ordered) };
}
