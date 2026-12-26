#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { cpus, loadavg, totalmem } from "node:os";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const LIMIT_MS = 3000;
const ENGLISH = "What is the budget for the website migration?";
const SPANISH = "¿Cuál es el presupuesto de la migración del sitio web?";
const SEARCHES = [["query", "--candidates", ENGLISH], ["query", "--candidates", SPANISH], ["recall", "--search", ENGLISH], ["recall", "--search", SPANISH], ["recall", "--pack"]];

const { values, positionals: brains } = parseArgs({ allowPositionals: true, options: { runs: { type: "string", default: "10" }, before: { type: "string" } } });
const runs = Number(values.runs);
if (brains.length === 0 || !Number.isInteger(runs) || runs < 1) {
  console.error("Usage: node eval/speed/search.mjs <brain>... [--runs 10] [--before <product folder>]");
  process.exit(2);
}
const builds = { ...(values.before === undefined ? {} : { before: resolve(values.before) }), after: resolve(import.meta.dirname, "../..") };
const names = Object.keys(builds);
const load = () => process.platform === "win32" ? "not given by Windows" : loadavg()[0].toFixed(1);
const share = (list, part) => [...list].sort((a, b) => a - b)[Math.max(0, Math.ceil(list.length * part) - 1)];

function timed(product, brain, search) {
  const start = performance.now();
  const { status, stderr, error } = spawnSync(process.execPath, [join(product, "bin/brain.js"), ...search, "--brain", brain, "--json"], { cwd: brain, encoding: "utf8", input: "", maxBuffer: 2 ** 30 });
  const ms = performance.now() - start;
  if (status !== 0) throw new Error(`brain ${search.join(" ")} ended with ${status ?? error?.message}: ${stderr.slice(0, 500)}`);
  return ms;
}

console.log(`${cpus()[0]?.model.trim()}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB, ${process.platform} ${process.arch}, Node ${process.versions.node}, ${runs} runs of each search, each a new process, builds in turn; load ${load()} before\n`);
console.log(`| Brain | Search | Build | Median ms | p95 ms | Within ${LIMIT_MS} ms | Load after |\n|---|---|---|---|---|---|---|`);
for (const brain of brains.map((path) => resolve(path))) for (const search of SEARCHES) {
  const times = Object.fromEntries(names.map((name) => [name, []]));
  for (let run = 0; run < runs; run += 1) for (const name of run % 2 === 0 ? names : names.toReversed()) times[name].push(timed(builds[name], brain, search));
  for (const name of names) {
    const p95 = share(times[name], 0.95);
    console.log(`| ${basename(brain)} | \`${search.join(" ")}\` | ${name} | ${Math.round(share(times[name], 0.5))} | ${Math.round(p95)} | ${p95 <= LIMIT_MS ? "yes" : "no"} | ${load()} |`);
  }
}
