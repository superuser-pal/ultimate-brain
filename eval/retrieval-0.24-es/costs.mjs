#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus, loadavg, release, totalmem, type } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { median, percentile } from "../retrieval-0.13/lib.mjs";
import { CASES } from "./cases.mjs";
import { englishSet, pairedRatios, searcher } from "./lib.mjs";

const product = join(dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const out = args[0];
const before = args.includes("--before") ? args[args.indexOf("--before") + 1] : undefined;
if (!out || before === undefined) {
  console.error("usage: costs.mjs <out-dir> --before <checkout> [--try]");
  process.exit(2);
}
const trying = args.includes("--try");
const LIMIT_RATIO = 1.25;
const WIDEST = 0.1;
const MOST_PASSES = 5;
const require = createRequire(join(product, "eval/retrieval-0.12/package.json"));
const { countTokens } = await import(pathToFileURL(require.resolve("gpt-tokenizer/encoding/o200k_base")).href);
const sides = { before: resolve(before), after: product };
const searchers = { before: await searcher(sides.before), after: await searcher(sides.after) };
const { cases, callers } = englishSet();
const originals = JSON.parse(readFileSync(join(product, "eval/search-0.5/questions.json"), "utf8")).map(({ q }) => ({ question: q, caller: "scratch" }));
const notes = new Map();
const asked = async (language, folder, brain, questions) => {
  const root = join(out, folder, brain);
  notes.set(root, await searchers.after.notesOf(root));
  return questions.map(({ question, caller }) => ({ language, question, caller, root, repo: join(out, folder, "repos", caller), cold: [], rank: [], tokens: {} }));
};
const everySecond = (_, i) => i % 2 === 0;
const spanish = await asked("Spanish", "es", "brain", CASES);
const english = [...await asked("English", "en", "brain", cases), ...await asked("English", "en", "original", originals)].filter(everySecond);
const items = trying ? [spanish[0], english[0], english.at(-1)]
  : Array.from({ length: Math.max(spanish.length, english.length) }, (_, i) => [spanish[i], english[i]]).flat().filter((item) => item !== undefined);

function timed(work) {
  const started = performance.now();
  const result = work();
  return { ms: performance.now() - started, result };
}

function runPair(item, order) {
  const cold = {};
  const rank = {};
  for (const side of order) {
    const { ms, result } = timed(() => execFileSync("node", [join(sides[side], "src/cli.ts"), "query", "--candidates", item.question, "--repo", item.repo, "--json"], { env: { ...process.env, BRAIN_DIR: item.root }, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }));
    cold[side] = ms;
    item.tokens[side] = countTokens(result);
  }
  for (const side of order) rank[side] = timed(() => searchers[side].search(notes.get(item.root), item.question, callers[item.caller])).ms;
  item.cold.push(cold);
  item.rank.push(rank);
}

const middlePass = (runs) => [...runs].sort((a, b) => a.after / a.before - b.after / b.before)[Math.floor(runs.length / 2)];
const pairsOf = (language, measure) => items.filter((item) => item.language === language).map((item) => (measure === "tokens" ? item.tokens : middlePass(item[measure])));
const MEASURES = [["cold", "cold command"], ["rank", "ranking in process"], ["tokens", "output tokens"]];
const LANGUAGES = ["Spanish", "English"];

const loadBefore = loadavg();
const warm = items.slice(0, 2);
for (const item of warm) runPair(item, ["before", "after"]);
for (const item of warm) Object.assign(item, { cold: [], rank: [] });
let passes = 0;
do {
  items.forEach((item, i) => runPair(item, (passes + Math.floor(i / 2)) % 2 === 0 ? ["before", "after"] : ["after", "before"]));
  passes++;
} while (!trying && passes < MOST_PASSES && LANGUAGES.some((language) => ["cold", "rank"].some((measure) => pairedRatios(pairsOf(language, measure)).width > WIDEST)));

if (trying) {
  console.log(`it works: ${items.length} questions, each run before and after`);
  process.exit(0);
}
const load = (values) => values.map((value) => value.toFixed(1)).join(" ");
console.log(`${cpus()[0]?.model}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB, ${type()} ${release()}, node ${process.version}`);
console.log(`load ${load(loadBefore)} before, ${load(loadavg())} after; passes: ${passes}; gpt-tokenizer 4.1.0, o200k_base\n`);
console.log("| questions | measure | pairs | median, before and after | median ratio (95% interval) | ratio of the 95th percentiles | at most 1.25 |\n|---|---|---|---|---|---|---|");
for (const language of LANGUAGES) for (const [measure, name] of MEASURES) {
  const pairs = pairsOf(language, measure);
  const ratios = pairedRatios(pairs);
  const [b, a] = ["before", "after"].map((side) => pairs.map((pair) => pair[side]));
  const tail = percentile(a, 95) / percentile(b, 95);
  const met = ratios.high <= LIMIT_RATIO && tail <= LIMIT_RATIO;
  if (!met) process.exitCode = 1;
  console.log(`| ${language} | ${name} | ${pairs.length} | ${median(b).toFixed(1)}, ${median(a).toFixed(1)} | ${ratios.median.toFixed(3)} (${ratios.low.toFixed(3)} to ${ratios.high.toFixed(3)}) | ${tail.toFixed(3)} | ${met ? "met" : "NOT MET"} |`);
}
