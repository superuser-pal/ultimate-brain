#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { words } from "../../scripts/word-budget.mjs";
import { parseClaude, parseCodex } from "../memory-0.12/native/lib/trace.mjs";
import { WORLD_DIR } from "../memory-0.12/native/lib/world.mjs";

export const BASELINE = fileURLToPath(new URL("instructions-baseline.json", import.meta.url));
const RESULTS = /^(?:results|short-check)-[0-9a-f]{16}\.json$/;
const AGENTS = ["claude", "codex"];
const RULES = "AGENTS.md";
export const WRITE_PATH = ".agents/write-path.md";
const WRITE_PATH_NAMED = /(?:^|[^A-Za-z0-9_-])\.agents[\\/]write-path\.md(?![A-Za-z0-9_-]|\.[A-Za-z0-9])/;
const SKILL_PATH = /(?:^|[^A-Za-z0-9_-])\.(?:agents|claude|codex)[\\/]skills[\\/]([A-Za-z0-9._-]+)[\\/]([^\s'"`;|&()<>*?$]+)/g;
const RAISE = "run `node eval/e2e/instructions.mjs update <run> --raise` and name the reason in the PR";
const USAGE = `usage: instructions.mjs <table | check | update [--raise]> <the run's folder>`;

class Refused extends Error {}

const inSkill = (rest) => {
  const parts = rest.split(/[\\/]/).filter(Boolean);
  return parts.length && !parts.includes("..") && !parts.includes(".") ? parts.join("/") : null;
};

function namedIn(text) {
  const found = WRITE_PATH_NAMED.test(String(text ?? "")) ? [WRITE_PATH] : [];
  for (const [, skill, rest] of String(text ?? "").matchAll(SKILL_PATH)) {
    const file = inSkill(rest.replace(/[.,:]+$/, ""));
    if (file && /\.[A-Za-z0-9]+$/.test(file)) found.push(`${skill}/${file}`);
  }
  return found;
}

export function filesRead(parsed, { inBrain }) {
  const files = new Set(inBrain ? [RULES] : []);
  for (const call of parsed.calls) {
    if (call.tool === "Skill" && typeof call.input?.skill === "string" && /^[A-Za-z0-9._-]+$/.test(call.input.skill)) files.add(`${call.input.skill}/SKILL.md`);
    else if (call.tool === "Read") for (const f of namedIn(call.input?.file_path)) files.add(f);
    else if (["Bash", "PowerShell", "shell"].includes(call.tool)) for (const f of namedIn(call.input?.command)) files.add(f);
  }
  return [...files];
}

function wordsIn(brain, file) {
  const candidates = file === RULES || file === WRITE_PATH ? [join(brain, file)] : [".agents", ".claude"].map((tree) => join(brain, tree, "skills", ...file.split("/")));
  const found = candidates.find((path) => existsSync(path) && statSync(path).isFile());
  return found ? words(readFileSync(found, "utf8")) : null;
}

function resultsOf(run) {
  const found = existsSync(run) ? readdirSync(run).filter((name) => RESULTS.test(name)) : [];
  if (found.length !== 1) throw new Refused(`refused: ${run} has ${found.length ? `${found.length} results files` : "no results file"}, and a saved run has one`);
  try { return JSON.parse(readFileSync(join(run, found[0]), "utf8")); } catch { throw new Refused(`refused: ${found[0]} is damaged: it isn't JSON`); }
}

function sessionAt(dir, agent) {
  const traceFile = join(dir, "trace.jsonl");
  if (!existsSync(traceFile)) return null;
  const text = readFileSync(traceFile, "utf8");
  const parsed = agent === "claude" ? parseClaude(text) : parseCodex(text);
  let saved = {};
  try { saved = JSON.parse(readFileSync(join(dir, "session.json"), "utf8")); } catch { saved = {}; }
  const inBrain = saved.caller ? false : /[\\/]brain[\\/]?$/.test(String(saved.cwd ?? ""));
  return { parsed, inBrain };
}

export function measureRun(run) {
  const results = resultsOf(run);
  if (!Array.isArray(results.scenarios)) throw new Refused(`refused: the results hold no scenarios${results.refused ? `: the run refused to start (${results.refused})` : ""}`);
  const brain = join(run, "world", "home", WORLD_DIR, "brain");
  if (!existsSync(brain)) throw new Refused("refused: the run's saved brain (world/home) is missing");
  const sessions = [];
  for (const s of results.scenarios) for (const agent of AGENTS) for (const recorded of s.agents?.[agent]?.runs ?? []) {
    const one = sessionAt(join(run, agent, s.id, `run-${recorded.n}`), agent);
    if (!one) continue;
    const files = filesRead(one.parsed, one).map((file) => ({ file, words: wordsIn(brain, file) }));
    const counted = files.filter((f) => f.words !== null);
    sessions.push({ scenario: s.id, agent, n: recorded.n, files: counted, not_counted: files.filter((f) => f.words === null).map((f) => f.file), words: counted.reduce((sum, f) => sum + f.words, 0) });
  }
  const rows = [];
  for (const session of sessions) {
    const at = rows.findIndex((r) => r.scenario === session.scenario && r.agent === session.agent);
    const row = { scenario: session.scenario, agent: session.agent, files: session.files.length, words: session.words };
    if (at < 0) rows.push(row);
    else if (row.words > rows[at].words) rows[at] = row;
  }
  return { package: results.identity?.package?.version ?? null, plan: results.plan?.name ?? null, sessions, rows };
}

export const totalOf = (rows) => ({ files: rows.reduce((sum, r) => sum + r.files, 0), words: rows.reduce((sum, r) => sum + r.words, 0) });

const sameRow = (a) => (b) => a.scenario === b.scenario && a.agent === b.agent;

export function compare(baseline, rows) {
  const problems = [];
  const lower = [];
  for (const row of rows) {
    const allowed = baseline.rows.find(sameRow(row));
    const name = `${row.scenario}, ${row.agent}`;
    if (!allowed) problems.push(`${name} is not in the baseline: ${RAISE}`);
    else if (row.files > allowed.files || row.words > allowed.words) problems.push(`${name}: ${row.files} files, ${row.words} words; baseline ${allowed.files} files, ${allowed.words} words: ${RAISE}`);
    else if (row.files < allowed.files || row.words < allowed.words) lower.push(`${name}: ${row.files} files, ${row.words} words; baseline ${allowed.files} files, ${allowed.words} words`);
  }
  return { problems, lower };
}

export function updated(baseline, rows, { raise = false, from = null } = {}) {
  const raised = compare(baseline, rows).problems.filter((p) => !/is not in the baseline/.test(p));
  if (raised.length && !raise) throw new Refused(`refused: update would raise ${raised.length} row${raised.length === 1 ? "" : "s"} (${raised.map((p) => p.split(":")[0]).join("; ")}); pass --raise and name the reason in the PR`);
  const kept = baseline.rows.filter((b) => !rows.some(sameRow(b)));
  const all = [...kept, ...rows.map(({ scenario, agent, files, words: w }) => ({ scenario, agent, files, words: w }))]
    .sort((a, b) => a.scenario.localeCompare(b.scenario) || a.agent.localeCompare(b.agent));
  return { from: from ?? baseline.from ?? null, total: totalOf(all), rows: all };
}

export function table(rows) {
  const total = totalOf(rows);
  return [
    "| Scenario | Agent | Files | Words |",
    "|---|---|---|---|",
    ...rows.map((r) => `| ${r.scenario} | ${r.agent} | ${r.files} | ${r.words} |`),
    `| **Total** | | ${total.files} | ${total.words} |`,
  ].join("\n") + "\n";
}

export function readBaseline(file = BASELINE) {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { from: null, total: { files: 0, words: 0 }, rows: [] };
}

export function recordRun(run, { baseline = BASELINE } = {}) {
  const measured = measureRun(run);
  const { problems, lower } = compare(readBaseline(baseline), measured.rows);
  writeFileSync(join(run, "instructions.json"), `${JSON.stringify({ ...measured, check: { problems, lower } }, null, 2)}\n`);
  return { ...measured, problems, lower };
}

export function main(argv, { print = console.log, fail = console.error, baseline = BASELINE } = {}) {
  try {
    const rest = [...argv];
    const raiseAt = rest.indexOf("--raise");
    const raise = raiseAt >= 0;
    if (raise) rest.splice(raiseAt, 1);
    const [command, folder] = rest;
    if (rest.length !== 2 || !["table", "check", "update"].includes(command) || (raise && command !== "update")) throw new Refused(USAGE);
    const run = resolve(folder);
    const measured = measureRun(run);
    if (command === "table") { print(table(measured.rows)); return 0; }
    const before = readBaseline(baseline);
    if (command === "update") {
      const next = updated(before, measured.rows, { raise, from: `${measured.package ?? "?"}, ${measured.plan ?? "?"}` });
      writeFileSync(baseline, `${JSON.stringify(next, null, 2)}\n`);
      print(`instructions-baseline.json: ${next.rows.length} rows, ${next.total.files} files, ${next.total.words} words`);
      return 0;
    }
    const { problems, lower } = compare(before, measured.rows);
    print(table(measured.rows));
    for (const line of lower) print(`below the baseline, \`update\` lowers it: ${line}`);
    for (const line of problems) fail(line);
    return problems.length ? 1 : 0;
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    fail(e.message);
    return 3;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2));
