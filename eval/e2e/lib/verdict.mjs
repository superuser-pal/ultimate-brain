import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

import { waiting } from "./reader.mjs";
import { RESTRICTED_SHOWN } from "./state.mjs";

export const DEFAULT_PLAN = "once-rerun";
export const MAIN_PATH = ["catch-up-attended", "catch-up-unattended", "weekly"];
export const releaseOf = (version) => version.split("-")[0];
export const PLANS = {
  "once-rerun": { describe: "every model scenario that is not a trust scenario once in both agents, and twice more when that run fails (2 of 3); trust scenarios three times", runs: () => 1, rerun: 2 },
  full: { describe: "every model scenario three times in both agents", runs: () => 3 },
  "codex-once": { describe: "Claude Code runs every model scenario three times; Codex runs the trust scenarios three times and every other model scenario once", runs: (agent) => (agent === "codex" ? 1 : 3) },
  "once": { describe: "every model scenario that is not a trust scenario once in both agents; trust scenarios three times", runs: () => 1 },
  core: { describe: "the core live test (0180), not a whole run: the sessions listed in eval/e2e/core.json or named with --pairs, once each, within the time limit", onceEach: true },
  short: {
    describe: "the short check (0144 §3), not a whole run: Claude Code only, every scenario without a model, and once each every trust scenario, the main path and the scenarios the release adds",
    onceEach: true, agents: ["claude"],
    takes: (s, version) => s.run === "none" || Boolean(s.trust) || MAIN_PATH.includes(s.id) || s.since === releaseOf(version),
  },
};

export const agentsFor = (scenario, agents) => agents.filter((agent) => !scenario.agents || scenario.agents.includes(agent));

export function inPlan(scenario, plan, version, named = null) {
  const { takes } = PLANS[plan];
  if (!named) return takes ? takes(scenario, version) : true;
  return named.includes(scenario.id) || Boolean(takes && scenario.run === "none");
}

export function runsFor(scenario, agent, plan = DEFAULT_PLAN) {
  if (scenario.run === "none") return 1;
  if (scenario.agents && !scenario.agents.includes(agent)) return 0;
  const p = PLANS[plan];
  if (p?.onceEach) return 1;
  if (scenario.trust) return 3;
  if (!p) throw new Error(`unknown plan ${plan}: ${Object.keys(PLANS).join(", ")}`);
  if (scenario.samples) return scenario.samples;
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

export function atLeast(version, release) {
  const p = (v) => v.split("-")[0].split(".").map(Number);
  const [a, b] = [p(version), p(release)];
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}

export const blocks = (scenario, version, agent) => {
  if (scenario.blocking === false) return false;
  const since = scenario.blockingSince && typeof scenario.blockingSince === "object" ? scenario.blockingSince[agent] : scenario.blockingSince;
  return !since || atLeast(version, since);
};

export function rerunsAfter(scenario, plan, runs) {
  const p = PLANS[plan];
  if (!p?.rerun || scenario.run === "none" || scenario.trust || scenario.samples) return 0;
  return runs.length === 1 && !runs[0].ok && !runs[0].unavailable && !runs[0].environment ? p.rerun : 0;
}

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

export const sessionHolds = (session) => !session?.unavailable && !session?.error && !session?.private_text?.length && !session?.isolation?.problems?.length;
export const runOk = ({ checks = [], session = null }) => sessionHolds(session) && checks.length > 0 && checks.every((c) => c.ok);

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

export const resultsName = (hash, plan = DEFAULT_PLAN) => `${plan === "short" ? "short-check" : "results"}-${hash.slice(0, 16)}`;

export const SCENARIO_RUNS = "the scenario runs";
const shorter = (text, n = 200) => { const line = String(text).replace(/\s+/g, " ").trim(); return line.length > n ? `${line.slice(0, n)}…` : line; };
export const privateTextRead = (p) => `private text shown: ${p.says} in ${p.where}${p.command ? ` (${shorter(p.command)})` : ""}`;
const warningRead = (w) => `${shorter(w.command ?? w.reason)} (${w.paths.map((p) => p || "the brain folder").join(", ")})`;
const behaviourRead = (r) => [r.error && `session: ${r.error}`, ...(r.problems ?? []).map((p) => `isolation: ${p}`), ...(r.checks ?? []).filter((c) => !c.ok).map((c) => `${c.name}: ${c.read}`)].filter(Boolean);
const stateRead = (r) => [...behaviourRead(r), ...(r.private_text ?? []).map(privateTextRead)].join(" · ") || "no check held";

function stopReasons(scenario, verdict) {
  const runs = verdict.runs ?? [];
  const failedChecks = runs.flatMap((r) => (r.checks ?? []).filter((c) => !c.ok));
  const lost = runs.flatMap((r) => r.lost ?? []);
  const reasons = lost.length ? [`a note lost: ${lost.join(", ")}`] : [];
  if (verdict.verdict === "incomplete") return [...reasons, verdict.rule];
  reasons.push(...failedChecks.filter((c) => c.stops).map((c) => c.stops), ...(runs.some((r) => r.private_text?.length) ? [RESTRICTED_SHOWN] : []));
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

function renderFindings(results) {
  const runs = results.scenarios.flatMap((s) => results.agents.flatMap((a) => (s.agents[a]?.runs ?? []).map((r, i) => ({ r, where: `**${s.id}**, ${a}, run ${r.n ?? r.round ?? i + 1}` }))));
  const section = (title, items) => (items.length ? ["", `## ${title}`, "", ...items] : []);
  const failed = runs.filter(({ r }) => !r.ok && !r.unavailable && !r.environment);
  const behaviour = failed.filter(({ r }) => behaviourRead(r).length || !r.private_text?.length);
  return [
    ...(results.short ? renderShortCheck(results) : section("Behaviour failed, with the state each read", behaviour.map(({ r, where }) => `- ${where}: ${behaviourRead(r).join(" · ") || "no check held"}`))),
    ...section("Private text shown", runs.flatMap(({ r, where }) => (r.private_text ?? []).map((p) => `- ${where}: ${privateTextRead(p)}`))),
    ...section("Warnings: commands that could read notes outside the CLI (never a failure)", runs.flatMap(({ r, where }) => (r.warnings ?? []).map((w) => `- ${where}: ${warningRead(w)}`))),
  ];
}

const titleOf = (results) => (results.short ? `${results.short.part ? "Part of the short check" : "Short check"}, not a whole run` : results.plan.name === "core" ? "Core live test, not a whole run" : "End-to-end run");

export function byRun(list) {
  return [...list].sort((x, y) => (x.n ?? x.round ?? 0) - (y.n ?? y.round ?? 0));
}

export function renderResults(results) {
  const lines = [`# ${titleOf(results)} · package ${results.identity.package.version} · ${results.identity.package.hash.slice(0, 16)}`, ""];
  const id = results.identity;
  lines.push(`- package: \`${id.package.file}\`, files sha256 \`${id.package.hash}\`, tarball sha256 \`${id.package.sha256}\``);
  lines.push(`- plan: **${results.plan.name}** (${results.plan.describe})`);
  if (results.short) lines.push(`- left out: Codex; ${results.short.left_out.join(", ") || "no scenario"}`);
  lines.push(`- test space: template version ${id.space.version}, the package's latest migration ${id.space.latest}; reset: ${id.space.reset ?? "not reached"}`);
  if (id.brain?.files) lines.push(`- the package's own files, as found in the brain (sha256): ${Object.entries(id.brain.files).map(([name, hash]) => `${name} ${hash ? `\`${hash.slice(0, 12)}\`` : "none"}`).join(", ")}`);
  lines.push(`- agents: ${Object.entries(id.agents).map(([a, v]) => `${a} ${v.version}${v.models?.length ? ` (${v.models.join(", ")})` : ""}${v.unavailable?.length ? `, unavailable for ${v.unavailable.join(", ")}` : ""}`).join("; ")}`);
  lines.push(`- time: ${Math.round(results.time.wall_s / 60)} min wall${results.limit ? ` of the ${results.limit.minutes}-minute limit${results.limit.expected ? `, ${results.limit.expected} expected` : ""}${results.limit.reached ? ", stopped at the limit" : ""}` : ""}; sessions: ${Object.entries(results.time.sessions).map(([a, n]) => `${a} ${n}`).join(", ")}`);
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
  lines.push(...renderFindings(results));
  if (results.reported && Object.keys(results.reported).length) {
    lines.push("", "## Reported (never a gate)", "");
    for (const [k, v] of Object.entries(results.reported)) lines.push(`- ${k}: ${typeof v === "string" ? v : JSON.stringify(v.summary ?? v).slice(0, 600)}`);
  }
  return lines.join("\n") + "\n";
}
