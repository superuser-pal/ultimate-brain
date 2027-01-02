import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT, fail } from "./common.mjs";

export const BASELINE = "scripts/word-budget-baseline.json";
const RULES = "templates/brain/AGENTS.md";
const SKILLS = ".agents/skills";
const BLOCK = /<!-- ultimate-brain:rules:start\b[^>]*-->[\s\S]*?<!-- ultimate-brain:rules:end -->/;
export const BLOCK_CAP = 2720;
const RAISE = "run `node scripts/word-budget.mjs update` and name the reason in the PR (decision 0139 §2)";

const USAGE = `Usage: node scripts/word-budget.mjs <command>
  table    print the words each operation loads: the rules block, its skill's main file and, not gated, the skill's references
  update   write the current numbers to ${BASELINE}; a PR that raises one names its reason`;

export function words(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

function operationRows(block) {
  const lines = block.split(/\r?\n/);
  const start = lines.indexOf("## Operations");
  const rows = [];
  for (const line of start === -1 ? [] : lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    if (line.startsWith("|")) rows.push(line.split("|").slice(1, -1).map((cell) => cell.trim()));
  }
  return rows.slice(2).map(([operation, cell = ""]) => ({ operation, skill: /^`([^`]+)`/.exec(cell)?.[1] ?? null }));
}

function referenceWords(folder) {
  if (!existsSync(folder)) return 0;
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .reduce((sum, entry) => sum + words(readFileSync(join(entry.parentPath, entry.name), "utf8")), 0);
}

export function measure(root = ROOT) {
  const block = BLOCK.exec(readFileSync(resolve(root, RULES), "utf8"))?.[0];
  if (block === undefined) throw new Error(`${RULES} has no rules block`);
  const rows = operationRows(block);
  if (rows.length === 0) throw new Error(`${RULES} has no Operations table`);
  const operations = rows.map(({ operation, skill }) => {
    if (skill === null) throw new Error(`${RULES}: "${operation}" names no skill`);
    const folder = resolve(root, SKILLS, skill);
    const main = join(folder, "SKILL.md");
    if (!existsSync(main)) throw new Error(`${RULES}: "${operation}" names ${skill}, which ${SKILLS}/ lacks`);
    return { operation, skill, words: words(readFileSync(main, "utf8")), references: referenceWords(join(folder, "references")) };
  });
  return { block: words(block), operations };
}

export function baselineOf({ block, operations }) {
  return { block, operations: operations.map(({ operation, skill, words }) => ({ operation, skill, words })) };
}

export function readBaseline(root = ROOT) {
  return JSON.parse(readFileSync(resolve(root, BASELINE), "utf8"));
}

export function capProblem(blockWords) {
  return blockWords > BLOCK_CAP ? `the rules block: ${blockWords} words, over its cap of ${BLOCK_CAP} (decision 0196): cut something, or record the reason for a higher cap in a decision (0133 §8)` : null;
}

export function problems(baseline, current) {
  const found = [];
  const cap = capProblem(current.block);
  if (cap !== null) found.push(cap);
  if (current.block > baseline.block) found.push(`the rules block: ${current.block} words, baseline ${baseline.block}: ${RAISE}`);
  for (const { operation, skill, words } of current.operations) {
    const allowed = baseline.operations.find((row) => row.operation === operation && row.skill === skill);
    if (allowed === undefined) found.push(`"${operation}" (${skill}) is not in ${BASELINE}: ${RAISE}`);
    else if (words > allowed.words) found.push(`"${operation}" (${skill}): ${words} words, baseline ${allowed.words}: ${RAISE}`);
  }
  return found;
}

function table() {
  const { block, operations } = measure();
  const lines = operations.map(({ operation, skill, words, references }) => `| ${operation} | ${block} | ${skill}: ${words} | ${references} |`);
  process.stdout.write(`${["| Operation | Block | Skill | References (not gated) |", "|---|---|---|---|", ...lines].join("\n")}\n`);
}

function update() {
  const current = baselineOf(measure());
  writeFileSync(resolve(ROOT, BASELINE), `${JSON.stringify(current, null, 2)}\n`);
  process.stdout.write(`${BASELINE}: rules block ${current.block} words, ${current.operations.length} operations\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, ...rest] = process.argv.slice(2);
  try {
    if (name === "table" && rest.length === 0) table();
    else if (name === "update" && rest.length === 0) update();
    else fail(USAGE);
  } catch (error) {
    fail(error.message);
  }
}
