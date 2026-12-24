import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT, fail } from "./common.mjs";
import {
  ADDRESSES, CLEANUP_VERBS, CLEANUP_VERBS_DONE, DEFAULT_TITLES, GLOSSARY, MINUTES, MINUTES_PREFIXES, NOTION_TEXT, ORG_REPORT, PHRASES,
  REPORT, SCOPE, SELECTION, WEEKLY, WEEKLY_LABELS,
} from "../src/text/words.ts";

export const WORDS_LIST = "brain/brain-query/references/words-es.md";
const USAGE = `Usage: node --experimental-strip-types scripts/words-list.mjs <build|check>
  build   write ${WORDS_LIST} from src/text/words.ts
  check   fail when it differs`;

const READ_BACK = [
  ["Selection", SELECTION], ["Minutes", MINUTES], ["Prefixes in the minutes", MINUTES_PREFIXES], ["A task's Scope", SCOPE],
  ["Weekly row", WEEKLY], ["Labels of its highlights", WEEKLY_LABELS],
  ["Report", REPORT], ["Report on a person or an organisation", ORG_REPORT],
  ["Clean-up, to do", CLEANUP_VERBS], ["Clean-up, done", CLEANUP_VERBS_DONE], ["In Notion", NOTION_TEXT], ["Untitled pages", DEFAULT_TITLES],
];

const pair = ({ en, es }) => `"${en}" → «${es}»`;
const phraseOf = (phrase) => (typeof phrase === "function" ? phrase("…") : phrase);

export function wordsList() {
  return [
    "# The product's words in Spanish",
    "",
    "For a brain whose `AGENTS.md` says to answer in Spanish. Generated from `src/text/words.ts` by `npm run words`; never edited.",
    "",
    `Never translate a command, a key, a file name, what you write to a file for \`brain\`, or these: ${Object.values(ADDRESSES).map((line) => `\`${line}\``).join(", ")}.`,
    "",
    "## Words the brain reads back",
    "",
    "Write them exactly so. It reads the English ones too.",
    "",
    ...READ_BACK.map(([title, group]) => `- **${title}:** ${Object.values(group).map(pair).join("; ")}`),
    "",
    "## What you tell the user to say",
    "",
    "The user may say either.",
    "",
    ...Object.values(PHRASES).map((phrase) => `- ${pair(phraseOf(phrase))}`),
    "",
    "## The other words",
    "",
    "| English | Say | Not |",
    "|---|---|---|",
    ...GLOSSARY.map(({ en, es, not }) => `| ${en} | ${es} | ${not ?? ""} |`),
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
