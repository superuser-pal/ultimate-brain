import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { answersIn, carriedItems } from "./reader.mjs";
import { agentsFor, inPlan, releaseOf } from "./verdict.mjs";

const RESULTS = /^results-[0-9a-f]{16}\.json$/;
const FIRST_CANDIDATE = "the first candidate of a release gets the whole run (0135 §1): run it without --after";
const NOTHING_CHANGED = "running the same package again with nothing changed counts for nothing (0135 §5): name with --touched each scenario the fix outside the package touches";

export function parseTouched(text) {
  if (!text) return {};
  const touched = {};
  for (const part of text.split(",").map((x) => x.trim()).filter(Boolean)) {
    const m = /^([A-Za-z]+-\d+)=([^=]+)$/.exec(part);
    if (!m) throw new Error(`--touched takes <task>=<scenario>[+<scenario>…][,<task>=…]: ${part}`);
    const ids = m[2].split("+").map((x) => x.trim()).filter(Boolean);
    if (!ids.length) throw new Error(`--touched names no scenario for ${m[1]}`);
    touched[m[1]] = [...new Set([...(touched[m[1]] ?? []), ...ids])];
  }
  return touched;
}

export function readPrevious(folder) {
  const found = existsSync(folder) ? readdirSync(folder).filter((name) => RESULTS.test(name)) : [];
  if (found.length !== 1) throw new Error(`refused: --after needs the folder of the last candidate's whole run, with one results-<hash>.json; ${folder} has ${found.length}`);
  return { file: found[0], results: JSON.parse(readFileSync(join(folder, found[0]), "utf8")), answers: answersIn(folder) };
}

const candidateNumber = (version) => Number(/-rc\.(\d+)$/.exec(version)?.[1] ?? NaN);
const answered = (s, verdict) => verdict === "pass" || (s.blocking === false && verdict === "fail");
const verdictIn = (previous, id, agent) => previous.scenarios?.find((s) => s.id === id)?.agents?.[agent]?.verdict;
const ranIn = (s, agents) => (s.run === "none" ? ["none"] : agentsFor(s, agents));

export function laterCandidate({ previous, file, version, hash, plan, agents, all, touched }) {
  const was = previous.identity?.package ?? {};
  const same = was.hash === hash;
  const named = Object.values(touched).flat();
  const unknown = named.filter((id) => !all.some((s) => s.id === id));
  const refuse = (why) => ({ refused: `refused: ${why}` });
  if (unknown.length) return refuse(`no such scenario: ${[...new Set(unknown)].join(", ")}`);
  if (previous.whole !== true) return refuse(`${file} is not a whole run's record: a part of a run, a short check or a refused run carries nothing`);
  if (previous.plan?.name !== plan) return refuse(`${file} ran the plan ${previous.plan?.name}; this run's is ${plan}`);
  if (!was.version || releaseOf(was.version) !== releaseOf(version)) return refuse(`${file} is ${was.version}'s, not a candidate of ${releaseOf(version)}`);
  if (!same && !(candidateNumber(version) > 1)) return refuse(FIRST_CANDIDATE);
  if (!same && !(candidateNumber(version) > candidateNumber(was.version))) return refuse(`${version} does not come after ${was.version}`);
  if (same && !named.length) return refuse(NOTHING_CHANGED);
  const rerun = {};
  for (const s of all.filter((x) => inPlan(x, plan, version))) {
    const its = ranIn(s, agents);
    const chosen = (s.run === "none" && !same) || named.includes(s.id) ? its : its.filter((agent) => !answered(s, verdictIn(previous, s.id, agent)));
    if (chosen.length) rerun[s.id] = chosen;
  }
  return { same, rerun, touched, after: { version: was.version, hash: was.hash, results: file }, previous };
}

export function carryForward(results, later) {
  const from = { version: later.after.version, hash: later.after.hash };
  const index = Object.fromEntries(results.scenarios.map((s) => [s.id, s]));
  for (const was of later.previous.scenarios ?? []) {
    const at = index[was.id] ?? (index[was.id] = results.scenarios[results.scenarios.push({ id: was.id, title: was.title, run: was.run, trust: Boolean(was.trust), agents: {} }) - 1]);
    if (was.blocking === false && !was.blocking_since) at.blocking = false;
    for (const [agent, v] of Object.entries(was.agents ?? {})) {
      if (at.agents[agent]) continue;
      const selected = later.rerun[was.id]?.includes(agent);
      if (selected && v.verdict === "pass") at.agents[agent] = { verdict: "incomplete", rule: "not rerun on this candidate, though named or failed", runs: [] };
      else at.agents[agent] = { verdict: v.verdict, carried_from: v.carried_from ?? from, runs: [], ...(v.for_reader ? { for_reader: v.for_reader, reader_items: carriedItems({ results: later.previous, answers: later.answers }, from.version, was.id, agent) } : {}), ...(v.blocking !== undefined ? { blocking: v.blocking } : {}) };
    }
  }
  for (const [id, wanted] of Object.entries(later.rerun)) for (const agent of wanted) {
    const at = index[id];
    if (at && !at.agents[agent] && !at.skipped) at.agents[agent] = { verdict: "incomplete", rule: "not rerun on this candidate, though named or failed", runs: [] };
  }
  const seen = new Set(results.scenarios.flatMap((s) => Object.keys(s.agents)));
  results.agents = ["none", "claude", "codex"].filter((x) => seen.has(x));
  results.after = later.after;
  results.touched = later.touched;
  return results;
}
