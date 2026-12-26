#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { cpus, loadavg, tmpdir, totalmem } from "node:os";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const COMMANDS = {
  "--version": ["--version"],
  "query --candidates": ["query", "--candidates", "What is the budget for the website migration?", "--json"],
  "recall --search": ["recall", "--search", "budget for the website migration", "--json"],
  "recall --pack": ["recall", "--pack", "--json"],
  status: ["status", "--json"],
  "status-line": ["status-line", "--json"],
  lint: ["lint", "--json"],
};

const { values, positionals: brains } = parseArgs({
  allowPositionals: true,
  options: { runs: { type: "string", default: "10" }, bin: { type: "string", default: join(import.meta.dirname, "../../bin/brain.js") }, before: { type: "string" }, only: { type: "string" } },
});
const runs = Number(values.runs);
if (brains.length === 0 || !Number.isInteger(runs) || runs < 1) {
  console.error('Usage: node eval/speed/measure.mjs <brain>... [--runs 10] [--bin <brain.js>] [--before <brain.js>] [--only "query --candidates,status"]');
  process.exit(2);
}
const chosen = values.only?.split(",") ?? Object.keys(COMMANDS);
const unknown = chosen.filter((name) => !Object.hasOwn(COMMANDS, name));
if (unknown.length > 0) {
  console.error(`No such command: ${unknown.join(", ")}`);
  process.exit(2);
}

const folder = mkdtempSync(join(tmpdir(), "speed-measure-"));
const memoryFile = join(folder, "memory");
const hook = new URL("./peak-memory.mjs", import.meta.url).href;
const share = (sorted, part) => sorted[Math.max(0, Math.ceil(sorted.length * part) - 1)];
const load = () => process.platform === "win32" ? "not given by Windows" : loadavg()[0].toFixed(1);

function timed(bin, brain, name) {
  const args = ["--import", hook, resolve(bin), ...COMMANDS[name], ...(name === "--version" ? [] : ["--brain", brain])];
  const start = performance.now();
  const { status, stderr, error } = spawnSync(process.execPath, args, { cwd: brain, encoding: "utf8", input: "", maxBuffer: 2 ** 30, env: { ...process.env, SPEED_MEMORY_FILE: memoryFile } });
  const ms = performance.now() - start;
  const foundErrors = name === "lint" && status === 1;
  if (status !== 0 && !foundErrors) throw new Error(`brain ${name} ended with ${status ?? error?.message}: ${stderr.slice(0, 500)}`);
  return { ms, memory: Number(readFileSync(memoryFile, "utf8")) / 1024 };
}

const sorted = (list) => [...list].sort((a, b) => a - b);
const middle = (list) => share(sorted(list), 0.5);

function measureOne(brain, name) {
  const before = load();
  const results = Array.from({ length: runs }, () => timed(values.bin, brain, name));
  const times = sorted(results.map(({ ms }) => ms));
  const memory = Math.max(...results.map((result) => result.memory));
  return [Math.round(share(times, 0.5)), Math.round(share(times, 0.95)), Math.round(memory), `${before} · ${load()}`];
}

function measurePairs(brain, name) {
  const before = load();
  const pairs = Array.from({ length: runs }, (_, run) => {
    if (run % 2 === 0) {
      const old = timed(values.before, brain, name).ms;
      return { old, now: timed(values.bin, brain, name).ms };
    }
    const now = timed(values.bin, brain, name).ms;
    return { old: timed(values.before, brain, name).ms, now };
  });
  const ratios = sorted(pairs.map(({ old, now }) => now / old));
  return [Math.round(middle(pairs.map(({ old }) => old))), Math.round(middle(pairs.map(({ now }) => now))), middle(ratios).toFixed(2), `${ratios[0].toFixed(2)} to ${ratios.at(-1).toFixed(2)}`, `${before} · ${load()}`];
}

const columns = values.before === undefined ? ["Median ms", "p95 ms", "Peak memory MB"] : ["Before, median ms", "After, median ms", "After ÷ before, median of pairs", "Lowest to highest"];
console.log(`${cpus()[0]?.model.trim()}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB, ${process.platform} ${process.arch}, Node ${process.versions.node}, ${runs} ${values.before === undefined ? "runs" : "pairs"} of each command, each run in a new process\n`);
console.log(`| Brain | Command | ${columns.join(" | ")} | Load before and after |\n|${"---|".repeat(columns.length + 3)}`);
try {
  for (const brain of brains.map((path) => resolve(path))) for (const name of chosen) {
    const cells = values.before === undefined ? measureOne(brain, name) : measurePairs(brain, name);
    console.log(`| ${basename(brain)} | \`${name}\` | ${cells.join(" | ")} |`);
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
