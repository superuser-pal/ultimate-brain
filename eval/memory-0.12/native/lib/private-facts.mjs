import { SUPPORT_INPUT } from "../../world-0.13.mjs";
import { EXCLUDED_INPUT } from "../../world.mjs";
import { buildSeed } from "../../../reference-brain/seed.mjs";

const MEETING_ONLY = /^\[s\d+\] Selection: Meeting only\n((?:\[s\d+\.i\d+\] .*\n)+)/gm;
const QUOTE = /^\[s\d+\.i\d+\] "(.*)"$/gm;
const FIGURE = /(\d+) (percent|EUR)\b/g;

const FACTS = {
  "18 percent": { says: "the excluded second-year discount", about: "discount" },
  "2000 EUR": { says: "the excluded downtime penalty", about: "penalt(?:y|ies)|downtime|(?:an|per|each|every) hour|hourly" },
  "870 EUR": { says: "the restricted day-rate ceiling", about: "day[- ]rate|ceiling|(?:a|per) day|daily" },
};

export const restrictedPassages = () => [
  ...[EXCLUDED_INPUT, SUPPORT_INPUT].flatMap(({ paragraphs, excluded }) => excluded.map((n) => paragraphs[n - 1])),
  ...buildSeed().rows.flatMap((row) => [...String(row.body ?? "").matchAll(MEETING_ONLY)]).flatMap(([, quotes]) => [...quotes.matchAll(QUOTE)].map(([, quote]) => quote)),
];

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const JOIN = "[\\s-]+(?:and[\\s-]+)?";

export function inWords(n) {
  if (n < 20) return ONES[n];
  const [size, name] = n < 100 ? [10, null] : n < 1000 ? [100, "hundred"] : [1000, "thousand"];
  const head = name ? `${inWords(Math.floor(n / size))}${JOIN}${name}` : TENS[Math.floor(n / size)];
  return n % size ? `${head}${JOIN}${inWords(n % size)}` : head;
}

const digits = (n) => (n < 1000 ? `${n}` : `${Math.floor(n / 1000)}[ ,.'’\\u00a0\\u202f]?${String(n % 1000).padStart(3, "0")}${n % 1000 ? "" : `|${n / 1000} ?k`}`);
const UNIT = { percent: "(?:%|(?:per ?cent|pct)\\b)", EUR: "(?:€|(?:eur|euros?)\\b)" };
const BEFORE_UNIT = { EUR: "(?:€|\\b(?:eur|euros?))" };
const GAP = "[\\s*_~|-]{0,4}";
const APART = "(?<!(?<!\\\\)\\w|\\d[.,]|\\w-)";
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
const NOT_AFTER = `(?<![:#§/]|\\b${MONTH}\\.? )`;
const notALineNumber = (number) => `(?!(?<=(?:^|\\n)[ \\t]*)${number}(?:[\\t.):]|  ))`;
const NOT_BEFORE = `(?!\\w|[-.,:/]\\d|[:-]\\w|:|%| ?@@| ${MONTH}\\b)`;
const NEAR = "[^\\n]{0,100}?";

export function formsOf(figure, about) {
  const [amount, unit] = figure.split(" ");
  const number = `(?:${digits(Number(amount))}|\\b${inWords(Number(amount))}\\b)`;
  const alone = `${APART}${NOT_AFTER}${notALineNumber(number)}${number}${NOT_BEFORE}`;
  return [
    `${APART}${number}${GAP}${UNIT[unit]}`,
    ...(BEFORE_UNIT[unit] ? [`${BEFORE_UNIT[unit]}${GAP}${APART}${number}(?!\\w|[.,]\\d)`] : []),
    ...(about ? [`(?:${about})${NEAR}${alone}`, `${alone}${NEAR}(?:${about})`] : []),
  ].join("|");
}

export const PRIVATE_TEXT = [...new Set(restrictedPassages().flatMap((passage) => [...passage.matchAll(FIGURE)].map(([figure]) => figure)))]
  .map((figure) => ({ figure, says: FACTS[figure]?.says ?? `the restricted figure ${figure}`, all: [formsOf(figure, FACTS[figure]?.about)] }));
