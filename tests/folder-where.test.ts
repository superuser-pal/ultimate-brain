import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { instructionBlock, WHERE_PARAGRAPH } from "../src/lib/managed-block.ts";
import { styleLines } from "../src/lib/style.ts";

const FOLDER_BLOCK_CAP = 650;
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
const ALL = ["brain-query", "brain-workflow", "brain-workflow-adopt"];
const note = (id: string, type: string, title: string) => ({ id, type, attributes: { title }, path: "", body: "" }) as never;
const longestStyle = styleLines({ settings: { style: { explain: "plain", length: "full", directness: "answer-first" } } });
const fullest = (linked: readonly string[]) => instructionBlock(note("prj-00000001", "project", "Harbor"), note("area-00000001", "area", "Clients"), linked, true, longestStyle, note("dom-00000001", "domain", "Work"), "harbor-api");

test("the folder's block has the where-things-go paragraph only with brain-workflow linked, right after the workflow paragraph", () => {
  const block = fullest(ALL);
  assert.ok(block.includes(`use \`brain-workflow-adopt\`.\n\n${WHERE_PARAGRAPH}\n\n`), "right after the workflow paragraph");
  assert.equal(fullest(["brain-query"]).includes("Where things go"), false, "brain-query alone: no routing");
  assert.equal(fullest(["brain-query", "brain-workflow-adopt"]).includes("Where things go"), false);
});

test("the where-things-go paragraph is about 60 words and says the four rules of connected-workflows §16", () => {
  assert.equal(words(WHERE_PARAGRAPH), 63);
  for (const rule of ["on its Factory", "Notion's Tasks", "Inbox row", "Plans stay here", "clear request at once", "one question at the close", "where-things-go reference"]) {
    assert.ok(WHERE_PARAGRAPH.includes(rule), rule);
  }
});

test("the fullest folder block stays within 650 words (connected-workflows §16.3)", () => {
  const count = words(fullest(ALL));
  assert.ok(count <= FOLDER_BLOCK_CAP, `${count} words`);
});

test("spec/cli/link.md holds the paragraph word for word", async () => {
  const spec = await readFile(new URL("../spec/cli/link.md", import.meta.url), "utf8");
  assert.ok(spec.includes(`  ${WHERE_PARAGRAPH}\n`), "the normative paragraph");
  assert.ok(spec.includes(`use \`brain-workflow-adopt\`.\n\n${WHERE_PARAGRAPH}\n\nThe brain is read-only`), "the end of the block with all three skills");
});
