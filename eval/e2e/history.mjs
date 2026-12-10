#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { releaseOf } from "./lib/verdict.mjs";

const HISTORY = fileURLToPath(new URL("./history/", import.meta.url));

function verdictEntry({ verdict, passed, of, runs = [] }) {
  const seconds = runs.filter((r) => typeof r.ms === "number").map((r) => Math.round(r.ms / 1000));
  return { verdict, passed, of, ...(seconds.length ? { seconds } : {}) };
}

function scenarioEntry(scenario) {
  const agents = Object.entries(scenario.agents);
  return agents.length ? Object.fromEntries(agents.map(([agent, v]) => [agent, verdictEntry(v)])) : { not_run: true };
}

function runEntry({ identity, plan, time, short, aborted, scenarios }) {
  return {
    package: identity.package.version, hash: identity.package.hash, plan: plan.name,
    ...(short?.part ? { part: true } : {}), ...(aborted ? { stopped: true } : {}),
    minutes: Math.round(time.wall_s / 60),
    agents: Object.fromEntries(Object.entries(identity.agents).map(([agent, { version, models }]) => [agent, { version, models }])),
    scenarios: Object.fromEntries(scenarios.filter((s) => !s.skipped).map((s) => [s.id, scenarioEntry(s)])),
  };
}

export function historyOf(results) {
  const refused = results.find((r) => !r.scenarios);
  if (refused) throw new Error(`the run on ${refused.identity?.package?.version ?? "an unknown package"} has no scenarios: it refused to start`);
  const versions = [...new Set(results.map((r) => releaseOf(r.identity.package.version)))];
  if (versions.length !== 1) throw new Error(`one release per file: ${versions.join(", ") || "no results given"}`);
  return { version: versions[0], runs: results.map(runEntry) };
}

export function writeHistory(files, folder = HISTORY) {
  const history = historyOf(files.map((f) => JSON.parse(readFileSync(resolve(f), "utf8"))));
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `${history.version}.json`);
  writeFileSync(file, JSON.stringify(history, null, 2) + "\n");
  return file;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error("usage: history.mjs <results.json>… (every run the release used, oldest first)");
    process.exit(1);
  }
  console.log(writeHistory(files));
}
