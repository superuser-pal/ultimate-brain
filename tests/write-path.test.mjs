import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import { measure, words } from "../scripts/word-budget.mjs";

const root = resolve(import.meta.dirname, "..");
const read = (path) => readFileSync(resolve(root, path), "utf8").replaceAll("\r\n", "\n");
const FILE = ".agents/write-path.md";
const MOVED = ["## Write path", "## Product files and findings"];
const ELSEWHERE = ["brain-howto", "brain-workflow", "brain-workflow-adopt"];
const THROUGH_REFERENCES = { "brain-query": ["memory.md", "report.md"] };

const block = /<!-- ultimate-brain:rules:start\b[^>]*-->\n([\s\S]*?)<!-- ultimate-brain:rules:end -->/.exec(read("templates/brain/AGENTS.md"))[1];
const file = read(`templates/brain/${FILE}`);

function sections(text) {
  return Object.fromEntries(text.split(/^(?=## )/m).slice(1).map((part) => [part.slice(0, part.indexOf("\n")), part.trimEnd()]));
}

test("the write path's file and the rules block hold the same two sections, byte for byte (0139 §3)", () => {
  const inBlock = sections(block);
  const inFile = sections(file);
  assert.deepEqual(Object.keys(inFile), MOVED);
  for (const heading of MOVED) assert.equal(inFile[heading], inBlock[heading], heading);
});

test("the block keeps every section through the trial, and its first working rule points to the file (0139 §3, 0172)", () => {
  assert.deepEqual(Object.keys(sections(block)), ["## Operations", "## How to work", "## Where things go", "## How to reply", "## Write path", "## Product files and findings", "## Trust rules", "## Reading notes"]);
  assert.match(sections(block)["## How to work"], /^## How to work\n\n- \*\*Before your first write in a session,\*\* with or without a skill, read `\.agents\/write-path\.md` in full/);
});

test("each skill that writes in the brain's folder loads the file, and the others don't name it (cli.md §5.15 step 2b)", () => {
  for (const skill of readdirSync(resolve(root, "brain"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)) {
    const texts = THROUGH_REFERENCES[skill]?.map((name) => read(`brain/${skill}/references/${name}`)) ?? [read(`brain/${skill}/SKILL.md`)];
    for (const text of texts) assert.equal(/\bread (?:the brain's )?`(?:<brain path>\/)?\.agents\/write-path\.md`/.test(text), !ELSEWHERE.includes(skill), skill);
  }
});

test("the sections' words, which leave the block if the trial holds, are most of the file (0139 §3)", () => {
  const moved = MOVED.reduce((sum, heading) => sum + words(sections(block)[heading]), 0);
  assert.ok(words(file) - moved < 50, `${words(file)} words, ${moved} of them the block's`);
  assert.ok(moved < measure(root).block);
});
