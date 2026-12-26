#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

import { BLIND as BLIND_NEW } from "../retrieval-0.24-es/blind-new.mjs";
import { BLIND as BLIND_STUDY } from "../retrieval-0.24-es/blind-study.mjs";
import { CASES } from "../retrieval-0.24-es/cases.mjs";
import { FAMILY, RULES } from "../retrieval-0.24-es/families.mjs";
import { englishSet, searcher } from "../retrieval-0.24-es/lib.mjs";
import { SHORT_ENGLISH } from "../retrieval-0.24-es/short-english.mjs";
import { SYNONYMS } from "../retrieval-0.24-es/synonyms.mjs";

const [before, after, ...brains] = process.argv.slice(2);
if (brains.length === 0) {
  console.error("Usage: node eval/speed/same-search.mjs <product folder before> <product folder after> <brain>...");
  process.exit(2);
}
const json = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const { cases, callers } = englishSet();
const memory = json("memory-0.12/cases.json");
const asked = (list) => list.map((question) => ({ question }));
const spanishOriginals = (brain) => {
  const file = join(dirname(brain), "questions.json");
  return existsSync(file) ? asked(JSON.parse(readFileSync(file, "utf8")).map(({ q }) => q)) : [];
};
const SETS = {
  "the 80 cases": cases,
  "the 50 originals": asked(json("search-0.5/questions.json").map(({ q }) => q)),
  "gateway-0.21": asked(json("gateway-0.21/cases.json").cases.flatMap(({ question, parts }) => [question, ...parts.map(({ ask }) => ask)])),
  "memory-0.12": asked((memory.cases ?? memory).map(({ question }) => question).filter(Boolean)),
  "short English": asked(SHORT_ENGLISH),
  "the Spanish cases": CASES,
  "Spanish kinds of work": [...FAMILY, ...RULES],
  "distant synonyms, both wordings": SYNONYMS.flatMap((entry) => [entry, { ...entry, question: entry.again }]),
  "both blind sets": [...BLIND_STUDY, ...BLIND_NEW],
};
const [old, now] = [await searcher(before), await searcher(after)];
let different = 0;
for (const brain of brains.map((path) => resolve(path))) {
  const notes = await now.notesOf(brain);
  const speedFile = join(brain, ".speed-brain.json");
  const own = existsSync(speedFile) ? [{}, JSON.parse(readFileSync(speedFile, "utf8"))] : undefined;
  for (const [set, questions] of Object.entries({ ...SETS, "the Spanish originals": spanishOriginals(brain) })) {
    const wrong = questions.filter(({ question, caller }, index) => {
      const from = own === undefined ? callers[caller] : own[index % 2];
      return JSON.stringify(old.search(notes, question, from)) !== JSON.stringify(now.search(notes, question, from));
    });
    different += wrong.length;
    console.log(`${basename(dirname(brain))}/${basename(brain)}, ${notes.length} notes, ${set}: ${questions.length - wrong.length} of ${questions.length} identical`);
    for (const { question } of wrong) console.log(`  DIFFERENT: ${question}`);
  }
}
process.exitCode = different === 0 ? 0 : 1;
