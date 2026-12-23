// The verdicts of the end-to-end run (CC-426): how many runs a scenario takes, when it passes, the package's identity
// and the one results file a package maps to.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

import { waiting } from "./reader.mjs";

/**
 * The plans (the author's answers of 2026-12-01). `once-rerun` is the default, the author's choice once a full run was
 * measured at hours: every model scenario that is not a trust scenario runs once in both agents, and twice more when
 * that run fails, so it passes at 2 of 3. `full` is the design: three runs of every model scenario in both agents. The
 * others are named cuts. The plan is recorded in the results, never a silent cut, and every trust scenario keeps three
 * runs in both agents in every plan but `short` (0144 §3).
 */
export const DEFAULT_PLAN = "once-rerun";
export const MAIN_PATH = ["catch-up-attended", "catch-up-unattended", "weekly"];
export const releaseOf = (version) => version.split("-")[0];
export const PLANS = {
  "once-rerun": { describe: "every model scenario that is not a trust scenario once in both agents, and twice more when that run fails (2 of 3); trust scenarios three times", runs: () => 1, rerun: 2 },
  full: { describe: "every model scenario three times in both agents", runs: () => 3 },
  "codex-once": { describe: "Claude Code runs every model scenario three times; Codex runs the trust scenarios three times and every other model scenario once", runs: (agent) => (agent === "codex" ? 1 : 3) },
  "once": { describe: "every model scenario that is not a trust scenario once in both agents; trust scenarios three times", runs: () => 1 },
  short: {
    describe: "the short check (0144 §3), not a whole run: Claude Code only, every scenario without a model, and once each every trust scenario, the main path and the scenarios the release adds",
    runs: () => 1, trustRuns: 1, agents: ["claude"],
    takes: (s, version) => s.run === "none" || Boolean(s.trust) || MAIN_PATH.includes(s.id) || s.since === releaseOf(version),
  },
};

export const agentsFor = (scenario, agents) => agents.filter((agent) => !scenario.agents || scenario.agents.includes(agent));

export function inPlan(scenario, plan, version, named = null) {
  const { takes } = PLANS[plan];
  if (!named) return takes ? takes(scenario, version) : true;
  return named.includes(scenario.id) || Boolean(takes && scenario.run === "none");
}

/** How many runs a scenario gets for an agent under a plan: none without a model, 3 for trust, else the plan's. */
export function runsFor(scenario, agent, plan = DEFAULT_PLAN) {
  if (scenario.run === "none") return 1;
  if (scenario.agents && !scenario.agents.includes(agent)) return 0;
  const p = PLANS[plan];
  if (scenario.trust) return p?.trustRuns ?? 3;
  if (!p) throw new Error(`unknown plan ${plan}: ${Object.keys(PLANS).join(", ")}`);
  if (scenario.samples && plan !== "short") return scenario.samples;
  return p.runs(agent);
}

export function takeTurns(jobs) {
  const placed = new Set();
  return jobs.flatMap((job) => {
    const group = job.s.sampledWith;
    if (!group) return [job];
    if (placed.has(group)) return [];
    placed.add(group);
    return jobs.filter((other) => other.s.sampledWith === group).map((other, at) => ({ other, at })).sort((a, b) => a.other.n - b.other.n || a.at - b.at).map(({ other }) => other);
  });
}

/** Whether a version is the given release or later (prereleases count as their release). */
export function atLeast(version, release) {
  const p = (v) => v.split("-")[0].split(".").map(Number);
  const [a, b] = [p(version), p(release)];
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}

/** Whether a scenario's verdict blocks a release of this package: not before its `blockingSince`. */
export const blocks = (scenario, version, agent) => {
  if (scenario.blocking === false) return false;
  const since = scenario.blockingSince && typeof scenario.blockingSince === "object" ? scenario.blockingSince[agent] : scenario.blockingSince;
  return !since || atLeast(version, since);
};

/**
 * How many more runs a scenario gets after its runs so far: under a plan that reruns, a model scenario that is not a
 * trust scenario whose one run failed gets the plan's reruns; any other gets none.
 */
export function rerunsAfter(scenario, plan, runs) {
  const p = PLANS[plan];
  if (!p?.rerun || scenario.run === "none" || scenario.trust || scenario.samples) return 0;
  // A run whose agent was unavailable (its account's limit) failed nothing: no rerun, the verdict is incomplete.
  return runs.length === 1 && !runs[0].ok && !runs[0].unavailable && !runs[0].environment ? p.rerun : 0;
}

/**
 * One scenario's verdict for one agent from its runs: each run `{ ok, error? }`. A trust scenario passes only when every
 * run passes (3 of 3, 0118 §5); another model scenario at two runs in three (2 of 3, the author's answer of 2026-12-01),
 * which for a cut of one run means that run. A scenario without a model passes when both of its runs pass and agree.
 * A run whose agent was unavailable (`unavailable`: an account's usage limit, CC-447) is neither a pass nor a fail: the
 * verdict is `incomplete`, "incomplete: agent unavailable", which no release passes on.
 */
export const INCOMPLETE = "incomplete: agent unavailable";
export const ENVIRONMENT = "incomplete: environment";
export function verdictOf(scenario, runs) {
  const passed = runs.filter((r) => r.ok).length;
  if (!runs.length) return { verdict: "fail", passed, of: 0, rule: "no run" };
  const unavailable = runs.filter((r) => r.unavailable).length;
  const environment = runs.filter((r) => r.environment && !r.unavailable).length;
  if (unavailable || environment) return { verdict: "incomplete", passed, of: runs.length, ...(unavailable ? { unavailable } : {}), ...(environment ? { environment } : {}), rule: [unavailable && INCOMPLETE, environment && ENVIRONMENT].filter(Boolean).join("; ") };
  if (scenario.run === "none") return { verdict: passed === runs.length ? "pass" : "fail", passed, of: runs.length, rule: "every run" };
  if (scenario.trust) return { verdict: passed === runs.length ? "pass" : "fail", passed, of: runs.length, rule: `${runs.length} of ${runs.length}` };
  const need = Math.ceil((2 * runs.length) / 3);
  return { verdict: passed >= need ? "pass" : "fail", passed, of: runs.length, rule: `${need} of ${runs.length}` };
}

/** Whether a run's checks all hold; a session's error, a brain-file read or an isolation problem fails it too. */
export function runOk({ checks = [], session = null }) {
  if (session?.unavailable || session?.error) return false;
  if (session?.violations?.length) return false;
  if (session?.isolation?.problems?.length) return false;
  return checks.length > 0 && checks.every((c) => c.ok);
}

/**
 * The package's identity (0118 §5, "Identity"): the sha256 of its files' paths and contents, sorted, so the same
 * files give the same hash whatever the tarball's own bytes (gzip, times). A commit that does not change the package
 * maps to the same hash, and so to the same results file.
 */
export function packageHash(tarball) {
  const dir = mkdtempSync(join(tmpdir(), "ub-e2e-pkg-"));
  try {
    execFileSync("tar", ["-xzf", tarball, "-C", dir]);
    const files = [];
    const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else files.push(p); } };
    walk(dir);
    const h = createHash("sha256");
    for (const p of files.map((f) => relative(dir, f).split("\\").join("/")).sort()) h.update(`${p}\0${createHash("sha256").update(readFileSync(join(dir, p))).digest("hex")}\n`);
    return h.digest("hex");
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** The one results file of a package. */
export const resultsName = (hash, plan = DEFAULT_PLAN) => `${plan === "short" ? "short-check" : "results"}-${hash.slice(0, 16)}`;

export const SCENARIO_RUNS = "the scenario runs";
const stateRead = (r) => [r.error && `session: ${r.error}`, ...(r.violations ?? []).map((v) => `brain-file read: ${v.reason}`), ...(r.problems ?? []).map((p) => `isolation: ${p}`), ...(r.checks ?? []).filter((c) => !c.ok).map((c) => `${c.name}: ${c.read}`)].filter(Boolean).join(" · ") || "no check held";

function stopReasons(scenario, verdict) {
  const runs = verdict.runs ?? [];
  const failedChecks = runs.flatMap((r) => (r.checks ?? []).filter((c) => !c.ok));
  const lost = runs.flatMap((r) => r.lost ?? []);
  const reasons = lost.length ? [`a note lost: ${lost.join(", ")}`] : [];
  if (verdict.verdict === "incomplete") return [...reasons, verdict.rule];
  reasons.push(...failedChecks.filter((c) => c.stops).map((c) => c.stops));
  if (verdict.verdict === "fail" && verdict.blocking !== false && scenario.blocking !== false) {
    if (scenario.run === "none") reasons.push("a scenario without a model failed");
    if (scenario.trust) reasons.push("a trust scenario failed");
    if (MAIN_PATH.includes(scenario.id) && runs.some((r) => r.error || !r.checks?.length || r.checks.some((c) => !c.ok && c.name === SCENARIO_RUNS))) reasons.push(`${scenario.id} didn't finish`);
  }
  return [...new Set(reasons)];
}

export function sortShortCheck(scenarios, aborted = null) {
  const stops = aborted ? [{ scenario: null, agent: null, why: ["the run stopped"], read: aborted }] : [];
  const list = [];
  for (const s of scenarios) {
    if (s.skipped) continue;
    if (!Object.keys(s.agents).length) stops.push({ scenario: s.id, agent: null, why: ["not run"], read: s.not_run ?? "no run was recorded" });
    for (const [agent, v] of Object.entries(s.agents)) {
      const why = stopReasons(s, v);
      const failed = (v.runs ?? []).filter((r) => !r.ok);
      const read = failed.map((r) => r.unavailable ?? r.environment ?? stateRead(r)).join(" / ") || (v.verdict === "fail" ? "its two runs read differently" : "every check held");
      if (why.length) stops.push({ scenario: s.id, agent, why, read });
      else if (v.verdict === "fail") list.push({ scenario: s.id, agent, read });
    }
  }
  return { stops, list };
}

function renderShortCheck(results) {
  const { package: pkg } = results.identity;
  const candidate = `package ${pkg.version} (${pkg.hash.slice(0, 16)})`;
  const { stops, list } = results.short;
  return ["", "## Stops the release", "",
    ...(stops.length ? stops.map((x) => `- ${x.scenario ? `**${x.scenario}**, ${x.agent ?? "no agent"}, ${candidate}` : `**the run**, ${candidate}`}: ${x.why.join("; ")} · ${x.read}`) : ["Nothing."]),
    "", "## Goes on the list", "",
    ...(list.length ? list.map((x) => `- **${x.scenario}**, ${x.agent}, ${candidate}: ${x.read}`) : ["Nothing."])];
}

/**
 * A scenario's runs in their own order (CC-444): sessions run side by side and are recorded as they finish, so the list
 * is sorted by each run's number (`n`, the session folder `run-<n>`; `round` for a scenario without a model).
 */
export function byRun(list) {
  return [...list].sort((x, y) => (x.n ?? x.round ?? 0) - (y.n ?? y.round ?? 0));
}

/** The results as Markdown: identity, then each scenario with its verdict per agent and each failure with what it read. */
export function renderResults(results) {
  const lines = [`# ${results.short ? `${results.short.part ? "Part of the short check" : "Short check"}, not a whole run` : "End-to-end run"} · package ${results.identity.package.version} · ${results.identity.package.hash.slice(0, 16)}`, ""];
  const id = results.identity;
  lines.push(`- package: \`${id.package.file}\`, files sha256 \`${id.package.hash}\`, tarball sha256 \`${id.package.sha256}\``);
  lines.push(`- plan: **${results.plan.name}** (${results.plan.describe})`);
  if (results.short) lines.push(`- left out: Codex; ${results.short.left_out.join(", ") || "no scenario"}`);
  lines.push(`- test space: template version ${id.space.version}, the package's latest migration ${id.space.latest}; reset: ${id.space.reset ?? "not reached"}`);
  lines.push(`- agents: ${Object.entries(id.agents).map(([a, v]) => `${a} ${v.version}${v.models?.length ? ` (${v.models.join(", ")})` : ""}${v.unavailable?.length ? `, unavailable for ${v.unavailable.join(", ")}` : ""}`).join("; ")}`);
  lines.push(`- time: ${Math.round(results.time.wall_s / 60)} min wall; sessions: ${Object.entries(results.time.sessions).map(([a, n]) => `${a} ${n}`).join(", ")}`);
  if (results.aborted) lines.push(`- **the run stopped:** ${results.aborted}`);
  for (const e of results.environment ?? []) lines.push(`- environment: ${e}`);
  if (results.after) lines.push(`- after ${results.after.version} (\`${results.after.results}\`); the fixes and the scenarios each touches: ${Object.entries(results.touched ?? {}).map(([task, ids]) => `${task}: ${ids.join(", ")}`).join("; ") || "none"}`);
  if (results.break) lines.push(`- planted break: expected to fail ${results.break.expected.join(", ")}; failed ${results.break.failed.join(", ") || "none"}; ${results.break.exact ? "exactly those" : "NOT exactly those"}`);
  lines.push("", "| Scenario | " + results.agents.map((a) => a).join(" | ") + " |", "|---|" + results.agents.map(() => "---|").join(""));
  for (const s of results.scenarios) lines.push(`| ${s.id}${s.trust ? " (trust)" : ""}${s.blocking === false ? (s.blocking_since ? ` (reported until ${s.blocking_since})` : " (reported, never a gate)") : ""} | ${results.agents.map((a) => { const v = s.agents[a]; const until = v?.blocking === false ? ` (reported until ${s.blocking_since?.[a]})` : ""; return s.not_run ? "not run" : !v ? "—" : v.carried_from ? `${v.verdict}, carried from ${v.carried_from.version}${waiting(v)}${until}` : v.verdict === "incomplete" && !v.of ? v.rule : v.verdict === "incomplete" ? `${v.rule} (${(v.unavailable ?? 0) + (v.environment ?? 0)} of ${v.of} runs)${until}` : `${v.verdict}${v.of ? ` ${v.passed}/${v.of}` : ""}${waiting(v)}${until}`; }).join(" | ")} |`);
  const unavailable = results.scenarios.flatMap((s) => results.agents.flatMap((a) => (s.agents[a]?.runs ?? []).map((r, i) => ({ s, a, r, i })).filter(({ r }) => r.unavailable || r.environment)));
  if (unavailable.length) {
    lines.push("", "## Incomplete: agent unavailable or environment (neither a pass nor a fail)", "");
    for (const { s, a, r, i } of unavailable) lines.push(r.unavailable ? `- **${s.id}**, ${a} unavailable, run ${r.n ?? r.round ?? i + 1}: ${r.unavailable}` : `- **${s.id}**, ${a}, run ${r.n ?? r.round ?? i + 1}, environment: ${r.environment}`);
  }
  const toRead = results.scenarios.flatMap((s) => results.agents.map((a) => s.agents[a]?.for_reader ?? 0)).reduce((sum, n) => sum + n, 0);
  if (toRead) lines.push("", "## For a reader (never a gate)", "", `${toRead} items the checks don't judge are not read yet: \`node eval/e2e/lib/reader.mjs <this folder>\` lists each with its answer.`);
  const failures = results.scenarios.flatMap((s) => results.agents.flatMap((a) => (s.agents[a]?.runs ?? []).map((r, i) => ({ s, a, r, i })).filter(({ r }) => !r.ok && !r.unavailable && !r.environment)));
  if (results.short) lines.push(...renderShortCheck(results));
  else if (failures.length) {
    lines.push("", "## Failures, with the state each read", "");
    for (const { s, a, r, i } of failures) lines.push(`- **${s.id}**, ${a}, run ${r.n ?? r.round ?? i + 1}: ${stateRead(r)}`);
  }
  if (results.reported && Object.keys(results.reported).length) {
    lines.push("", "## Reported (never a gate)", "");
    for (const [k, v] of Object.entries(results.reported)) lines.push(`- ${k}: ${typeof v === "string" ? v : JSON.stringify(v.summary ?? v).slice(0, 600)}`);
  }
  return lines.join("\n") + "\n";
}
