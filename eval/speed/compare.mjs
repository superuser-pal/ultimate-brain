#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const [before, after, ...brains] = process.argv.slice(2);
if (brains.length === 0) {
  console.error("Usage: node eval/speed/compare.mjs <product folder before> <product folder after> <brain>...");
  process.exit(2);
}

function calls(brain) {
  const { project, area } = JSON.parse(readFileSync(join(brain, ".speed-brain.json"), "utf8"));
  const questions = ["What is the budget for the website migration?", "¿Cuál es la decisión del presupuesto de diseño?", "reunión con el proveedor", "delivery review supplier", "日本語 budget", "zzzz", "conference reply", project, area];
  return [
    ...questions.map((question) => ["query", "--candidates", question, "--limit", "50"]),
    ["query", "--candidates", "budget report", "--types", "view,memory,decision"],
    ...questions.slice(0, 4).map((question) => ["recall", "--search", question]),
    ["recall", "--pack"], ["recall", "--list"], ["recall", "--key-layer"], ["status"], ["status-line"], ["lint"],
  ];
}

function run(product, brain, args) {
  rmSync(join(brain, "_runs", "memory-deliveries.json"), { force: true });
  const root = resolve(product);
  const { status, stdout, stderr, error } = spawnSync(process.execPath, [join(root, "bin", "brain.js"), ...args, "--json", "--brain", brain, "--now", "2026-12-24T12:00:00Z"], { encoding: "utf8", maxBuffer: 2 ** 30 });
  if (error !== undefined || stdout === "") throw new Error(`brain ${args.join(" ")} printed nothing: ${error?.message ?? stderr.slice(0, 500)}`);
  return `exit ${status}\n${stdout}${stderr}`.replaceAll(JSON.stringify(root).slice(1, -1), "<product>").replaceAll(root, "<product>");
}

let same = 0;
const different = [];
for (const brain of brains.map((path) => resolve(path))) for (const args of calls(brain)) {
  if (run(before, brain, args) === run(after, brain, args)) same += 1;
  else different.push(`${basename(brain)}: brain ${args.join(" ")}`);
}
console.log(`${same} of ${same + different.length} outputs are the same`);
for (const line of different) console.log(`different: ${line}`);
process.exitCode = different.length === 0 ? 0 : 1;
