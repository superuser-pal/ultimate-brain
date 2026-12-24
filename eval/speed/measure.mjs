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
  "status-line": ["status-line"],
  status: ["status", "--json"],
};

const { values, positionals: brains } = parseArgs({
  allowPositionals: true,
  options: { runs: { type: "string", default: "10" }, bin: { type: "string", default: join(import.meta.dirname, "../../bin/brain.js") }, only: { type: "string" } },
});
const runs = Number(values.runs);
if (brains.length === 0 || !Number.isInteger(runs) || runs < 1) {
  console.error('Usage: node eval/speed/measure.mjs <brain>... [--runs 10] [--bin <brain.js>] [--only "query --candidates,status"]');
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

console.log(`${cpus()[0]?.model.trim()}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB, ${process.platform} ${process.arch}, Node ${process.versions.node}, ${runs} runs each in a new process\n`);
console.log("| Brain | Command | Median ms | p95 ms | Peak memory MB | Load before and after |\n|---|---|---|---|---|---|");
try {
  for (const brain of brains.map((path) => resolve(path))) for (const name of chosen) {
    const times = [];
    let memory = 0;
    const before = load();
    for (let run = 0; run < runs; run += 1) {
      const args = ["--import", hook, resolve(values.bin), ...COMMANDS[name], ...(name === "--version" ? [] : ["--brain", brain])];
      const start = performance.now();
      const { status, stderr, error } = spawnSync(process.execPath, args, { cwd: brain, encoding: "utf8", input: "", maxBuffer: 2 ** 30, env: { ...process.env, SPEED_MEMORY_FILE: memoryFile } });
      times.push(performance.now() - start);
      if (status !== 0) throw new Error(`brain ${name} ended with ${status ?? error?.message}: ${stderr.slice(0, 500)}`);
      memory = Math.max(memory, Number(readFileSync(memoryFile, "utf8")) / 1024);
    }
    times.sort((a, b) => a - b);
    console.log(`| ${basename(brain)} | \`${name}\` | ${Math.round(share(times, 0.5))} | ${Math.round(share(times, 0.95))} | ${Math.round(memory)} | ${before} · ${load()} |`);
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
