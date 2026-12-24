#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus, loadavg, release, totalmem, type } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { median, percentile } from "../retrieval-0.13/lib.mjs";
import { CASES } from "./cases.mjs";
import { englishSet, searcher } from "./lib.mjs";

const product = join(dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const out = args[0];
const before = args.includes("--before") ? args[args.indexOf("--before") + 1] : undefined;
const passes = args.includes("--passes") ? Number(args[args.indexOf("--passes") + 1]) : 5;
if (!out || before === undefined || !(passes >= 1)) {
  console.error("usage: costs.mjs <out-dir> --before <checkout> [--passes 5]");
  process.exit(2);
}
const LIMIT_RATIO = 1.25;
const require = createRequire(join(product, "eval/retrieval-0.12/package.json"));
const { countTokens } = await import(pathToFileURL(require.resolve("gpt-tokenizer/encoding/o200k_base")).href);
const sides = { before: resolve(before), after: product };
const searchers = { before: await searcher(sides.before), after: await searcher(sides.after) };
const { cases, callers } = englishSet();
const originals = JSON.parse(readFileSync(join(product, "eval/search-0.5/questions.json"), "utf8")).map(({ q }) => ({ question: q, caller: "scratch" }));
const sets = [
  { name: "Spanish questions, Spanish brain", folder: "es", brain: "brain", questions: CASES },
  { name: "English questions, English brain", folder: "en", brain: "brain", questions: cases },
  { name: "English originals, original brain", folder: "en", brain: "original", questions: originals },
];
const names = Object.keys(sides);
console.log(`${cpus()[0]?.model}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB, ${type()} ${release()}, node ${process.version}; load ${loadavg().map((x) => x.toFixed(1)).join(" ")} before`);
console.log("| questions | measure | before, median | before, p95 | after, median | after, p95 | ratios | at most 1.25 |\n|---|---|---|---|---|---|---|---|");
for (const { name, folder, brain, questions } of sets) {
  const root = join(out, folder, brain);
  const notes = await searchers.after.notesOf(root);
  const times = { cold: { before: questions.map(() => []), after: questions.map(() => []) }, rank: { before: questions.map(() => []), after: questions.map(() => []) } };
  const tokens = { before: [], after: [] };
  for (let pass = -1; pass < passes; pass++) for (const [i, { question, caller }] of questions.entries()) {
    for (const side of (pass + i) % 2 === 0 ? names : [...names].reverse()) {
      const started = performance.now();
      const stdout = execFileSync("node", [join(sides[side], "src/cli.ts"), "query", "--candidates", question, "--repo", join(out, folder, "repos", caller), "--json"], { env: { ...process.env, BRAIN_DIR: root }, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
      const cold = performance.now() - started;
      const ranking = performance.now();
      searchers[side].search(notes, question, callers[caller]);
      const rank = performance.now() - ranking;
      if (pass < 0) tokens[side][i] = countTokens(stdout);
      else { times.cold[side][i].push(cold); times.rank[side][i].push(rank); }
    }
  }
  const middle = (runs) => runs.map((each) => median(each));
  for (const [measure, values] of [["cold command, ms", { before: middle(times.cold.before), after: middle(times.cold.after) }], ["ranking in process, ms", { before: middle(times.rank.before), after: middle(times.rank.after) }], ["output tokens", tokens]]) {
    const [b, a] = names.map((side) => ({ median: median(values[side]), p95: percentile(values[side], 95) }));
    const ratios = [a.median / b.median, a.p95 / b.p95];
    const pass = ratios.every((ratio) => ratio <= LIMIT_RATIO);
    if (!pass) process.exitCode = 1;
    console.log(`| ${name} | ${measure} | ${b.median.toFixed(1)} | ${b.p95.toFixed(1)} | ${a.median.toFixed(1)} | ${a.p95.toFixed(1)} | ${ratios.map((x) => x.toFixed(3)).join(", ")} | ${pass ? "met" : "NOT MET"} |`);
  }
}
console.log(`load ${loadavg().map((x) => x.toFixed(1)).join(" ")} after; ${passes} passes after one warm-up; gpt-tokenizer 4.1.0, o200k_base`);
