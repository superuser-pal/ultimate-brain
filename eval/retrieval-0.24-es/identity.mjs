#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { englishSet, searcher } from "./lib.mjs";
import { SHORT_ENGLISH } from "./short-english.mjs";

const product = join(dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const out = args[0];
const before = args.includes("--before") ? args[args.indexOf("--before") + 1] : undefined;
if (!out || before === undefined) {
  console.error("usage: identity.mjs <out-dir> --before <checkout>");
  process.exit(2);
}
const json = (path) => JSON.parse(readFileSync(join(product, path), "utf8"));
const { cases, callers } = englishSet();
const memory = json("eval/memory-0.12/cases.json");
const sets = {
  "the eighty cases": cases,
  "the originals": json("eval/search-0.5/questions.json").map(({ q }) => ({ question: q })),
  "gateway-0.21": json("eval/gateway-0.21/cases.json").cases.flatMap(({ question, parts }) => [question, ...parts.map(({ ask }) => ask)]).map((question) => ({ question })),
  "memory-0.12": (memory.cases ?? memory).map(({ question }) => ({ question })).filter(({ question }) => question),
  "short English questions": SHORT_ENGLISH.map((question) => ({ question })),
};
const [old, now] = [await searcher(before), await searcher(product)];
let different = 0;
for (const name of ["en", "mixed"]) {
  const notes = await now.notesOf(join(out, name, "brain"));
  for (const [set, questions] of Object.entries(sets)) {
    const wrong = questions.filter(({ question, caller }) => now.isSpanish(question)
      || JSON.stringify(old.search(notes, question, callers[caller])) !== JSON.stringify(now.search(notes, question, callers[caller])));
    different += wrong.length;
    console.log(`${name} brain, ${set}: ${questions.length - wrong.length} of ${questions.length} identical`);
    for (const { question } of wrong) console.log(`  DIFFERENT: ${question}`);
  }
}
process.exitCode = different === 0 ? 0 : 1;
