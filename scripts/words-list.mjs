import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT, fail } from "./common.mjs";
import {
  ADDRESSES, CLEANUP_VERBS, CLEANUP_VERBS_DONE, DEFAULT_TITLES, GLOSSARY, MINUTES, MINUTES_PREFIXES, NOTE_HEADINGS, NOTION_TEXT, ORG_REPORT, PHRASES,
  REPORT, SCOPE, SELECTION, TEST_QUESTIONS, WEEKLY, WEEKLY_LABELS, WHAT_CHANGED,
} from "../src/text/words.ts";
import { weeklyTexts } from "../src/text/weekly.ts";

export const WORDS_LIST = "brain/brain-query/references/words-es.md";
const USAGE = `Usage: node --experimental-strip-types scripts/words-list.mjs <build|check>
  build   write ${WORDS_LIST} from src/text/words.ts
  check   fail when it differs`;

export const WEEKLY_LINES = ["nothing_new", "no_problem"].map((key) => ({ en: weeklyTexts.all.en[key].slice(2), es: weeklyTexts.all.es[key].slice(2) }));

export const READ_BACK = [
  ["Keeping text out", SELECTION], ["Minutes", { ...MINUTES, ...MINUTES_PREFIXES }], ["A task's Scope", SCOPE],
  ["Weekly row", WEEKLY], ["Its highlights", WEEKLY_LABELS], ["Reports", { ...REPORT, ...Object.fromEntries(Object.entries(ORG_REPORT).map(([key, word]) => [`someone_${key}`, word])) }],
  ["Clean-up items", Object.fromEntries(Object.entries({ to_do: CLEANUP_VERBS, done: CLEANUP_VERBS_DONE }).flatMap(([state, verbs]) => Object.entries(verbs).map(([key, word]) => [`${key}_${state}`, word])))],
  ["In Notion", { ...NOTION_TEXT, ...DEFAULT_TITLES }], ["A checked row's What changed", WHAT_CHANGED],
  ["Headings added to a note", NOTE_HEADINGS], ["test-questions.md", TEST_QUESTIONS],
];

export const SAID_ANYWAY = new Set([
  "you", "transcript", "proposal", "note", "source", "publish", "folder", "file", "email", "checkbox", "open question", "task / question / risk", "set it Ready",
  "weekly review", "clean-up", "refresh a report", "summary", "sync", "click / tick / untick", "page, database, property, view, template", "mobile phone", "catch-up",
  "capture, quick capture", "decision, decision log", "clean context / compacted context", "timeline, board, gallery", "credits, Tools and access",
]);

const pair = ({ en, es }) => `${en.trim()} → ${es.trim()}`;
const pairs = (words) => [...new Set(words.map(pair))].join("; ");
const earlier = (words) => words.flatMap(({ es, also = [] }) => also.map((spelling) => `${spelling} = ${es}`)).join("; ");
const phraseOf = (phrase) => (typeof phrase === "function" ? phrase("…") : phrase);

export function wordsList() {
  return [
    "# The product's words in Spanish",
    "",
    "Generated from `src/text/words.ts` by `npm run words`; never edited.",
    "",
    `Always English: ${Object.values(ADDRESSES).map((line) => `\`${line}\``).join(", ")}.`,
    "",
    "**Read back by the brain or a skill,** in either language. Write them exactly:",
    "",
    ...READ_BACK.map(([title, group]) => `- **${title}:** ${pairs(Object.values(group))}`),
    `- **The weekly review's fixed lines:** ${pairs(WEEKLY_LINES)}`,
    "",
    `**What you tell the user to say** (either works): ${pairs(Object.values(PHRASES).map(phraseOf))}`,
    "",
    `**Understood when the user says it,** never told to say: ${earlier(Object.values(PHRASES).map(phraseOf))}`,
    "",
    `**The other words:** ${pairs(GLOSSARY.filter(({ en }) => !SAID_ANYWAY.has(en)))}`,
    "",
  ].join("\n");
}

function main([mode, ...rest]) {
  if (rest.length > 0 || !["build", "check"].includes(mode)) {
    process.stderr.write(`${USAGE}\n`);
    process.exitCode = 2;
    return;
  }
  const path = join(ROOT, WORDS_LIST);
  if (mode === "build") {
    writeFileSync(path, wordsList());
    process.stdout.write(`${WORDS_LIST} written: run npm run skills once it is staged\n`);
    return;
  }
  let current;
  try { current = readFileSync(path, "utf8").replaceAll("\r\n", "\n"); } catch { current = ""; }
  if (current !== wordsList()) fail(`${WORDS_LIST} is not what src/text/words.ts gives: run npm run words, stage it, then npm run skills`);
  else process.stdout.write(`language OK: ${WORDS_LIST} is current\n`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main(process.argv.slice(2));
