import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import { BLOCK_CAP, capProblem, measure, words } from "../scripts/word-budget.mjs";

const root = resolve(import.meta.dirname, "..");
const read = (path) => readFileSync(resolve(root, path), "utf8").replaceAll("\r\n", "\n");
const BLOCK = /<!-- ultimate-brain:rules:start\b[^>]*-->[\s\S]*?<!-- ultimate-brain:rules:end -->/;

function tableAfter(text, heading) {
  const start = text.indexOf(`\n${heading}\n`);
  assert.ok(start >= 0, `has ${heading}`);
  const lines = text.slice(start + heading.length + 2).split("\n");
  const first = lines.findIndex((line) => line.startsWith("|"));
  const rows = [];
  for (const line of lines.slice(first)) {
    if (!line.startsWith("|")) break;
    rows.push(line.split("|").slice(1, -1).map((cell) => cell.trim()));
  }
  return rows.slice(2);
}

const block = BLOCK.exec(read("templates/brain/AGENTS.md"))[0];
const spec = read("spec/capture-and-review.md");
const manifest = JSON.parse(read("notion/manifest.json"));
const designed = manifest.databases.filter((database) => database.retired === undefined).map((database) => database.labels.en);
const named = (rows, label) => rows.some((row) => row.some((cell) => new RegExp(`(^|[^\\p{L}])${label}([^\\p{L}]|$)`, "u").test(cell)));

test("the block's routing table is capture-and-review §17.1's, row for row, and both name the same databases (0133 §1)", () => {
  const inBlock = tableAfter(block, "## Where things go");
  const inSpec = tableAfter(spec, "### 17.1 The routing table (normative)");
  assert.ok(inBlock.length >= 11);
  assert.deepEqual(inBlock, inSpec);
  assert.deepEqual(designed.filter((label) => named(inBlock, label)), designed.filter((label) => named(inSpec, label)));
});

test("every database of the design is in the routing table or on §17.2's list of databases with no row (0134 §7)", () => {
  const routed = tableAfter(spec, "### 17.1 The routing table (normative)");
  const unrouted = tableAfter(spec, "### 17.2 Databases with no row");
  const missing = designed.filter((label) => !named(routed, label) && !named(unrouted, label));
  assert.deepEqual(missing, []);
  assert.ok(named(routed, "Tasks") && named(routed, "Inbox") && named(routed, "Documents") && named(routed, "Key Results"));
  assert.ok(!named(routed, "Made up database"));
});

test("the product block is as long as its cap, and the cap fails one word over (0196 §4)", () => {
  assert.equal(BLOCK_CAP, 2720);
  const { block: count } = measure(root);
  assert.equal(count, words(block));
  assert.equal(count, BLOCK_CAP);
  assert.equal(capProblem(2720), null);
  assert.match(capProblem(2721), /2721 words, over its cap of 2720/);
});

test("a row of the operations keeps the examples that decide which skill opens (CC-787)", () => {
  const rows = block.split("\n").filter((line) => line.startsWith("| "));
  for (const [example, skill] of [
    ["a to-do, a project, a goal, an idea, a plan to save, several at once", "brain-tasks"],
    ["(databases, properties, views)", "brain-connect-notion"],
    ['research on the web ("research this")', "brain-query"],
  ]) assert.ok(rows.some((row) => row.includes(example) && row.includes(`\`${skill}\``)), example);
});

test("several things in one message are one list, a maybe beside them included, and a maybe alone is offered nothing, in the block, the skill and the spec (CC-787)", () => {
  const skill = (path) => read(`brain/brain-tasks/${path}`);
  const place = skill("references/where-things-go.md");
  const assistant = read("spec/assistant.md");
  assert.match(block, /^- \*\*Several things in one message,\*\* asked for or only mentioned: one numbered list, each with its place, and one yes \(`brain-tasks`\)\. A maybe or an idea beside something to place is on it too, as an Inbox capture; a remark isn't\.$/m);
  assert.match(place, /\*\*A maybe or an idea beside something to place is an item:\*\* an Inbox capture/);
  assert.match(assistant, /\*\*A maybe or an idea beside something to place is an item,\*\* as an Inbox capture/);
  for (const text of [block, place, assistant]) assert.match(text, /rainstorming, a maybe on its own/);
  const row = skill("SKILL.md").split("\n").find((line) => line.startsWith("| two or more things in one message"));
  assert.ok(row.includes("(references/where-things-go.md)") && row.includes("(references/ramble.md)") && !row.includes("review.md"));
});

test("the absorbed lines are gone, so the block says each thing once (0133 §1)", () => {
  for (const gone of ["Know where things go", "Ask when a request reads two ways", "Volatile status (task state, project status, priority) lives in Notion", "and turn your thoughts into tasks, projects and captures"]) assert.ok(!block.includes(gone), gone);
  assert.match(block, /^\| put what they ask for or settle where it goes \(below\): a to-do, a project, a goal, an idea, a plan to save, several at once; list and do their tasks for the brain \| `brain-tasks`, in this session \|$/m);
  assert.match(block, /^\| review the structure of your work: what's overdue, stalled, missing a next step or misplaced \| `brain-tasks` \(delegated to the sub-agent: say `report only`\) \|$/m);
});
