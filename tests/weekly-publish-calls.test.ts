import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { isWrite } from "../src/lib/saved-calls.ts";
import { renderForSpace } from "../src/lib/space-names.ts";

const ROOT = join(import.meta.dirname, "..");
const calls = () => readFile(join(ROOT, "brain/brain-weekly-review/references/publish-calls.md"), "utf8");
const READS = ["API-retrieve-page-markdown", "API-get-block-children"];

test("the weekly's publish calls name only tools they load first, and every write among them has a one-line reply (CC-716)", async () => {
  const text = await calls();
  const [loaded] = /Load the tools once[^\n]*/.exec(text)!;
  const named = (part: string) => new Set(part.match(/API-[a-z-]+/g));
  assert.deepEqual([...named(text)].sort(), [...named(loaded)].sort());
  for (const tool of named(text)) assert.equal(isWrite(tool), !READS.includes(tool), tool);
});

test("the calls hold in a Spanish space: they take every name from render, which gives the row's and the Area's in Spanish (CC-716)", async () => {
  const text = await calls();
  assert.match(text, /\*\*Every name comes from render\.\*\* Its `properties`, their options, and the toggle's name in `sections` are already in the space's own language: copy them as they stand/);
  for (const name of ["Brain Status", "Brain ID", "Kind", "Weekly", "Summary"]) assert.ok(!text.includes(`"${name}"`), `${name} is given as if every space had it`);
  const pending_relations: Array<Record<string, unknown>> = [];
  const row = renderForSpace("es", { database: "inbox", properties: { "Brain Status": { type: "select", value: "New" }, Kind: { type: "select", value: "Weekly" }, "Last Synced": { type: "date", value: { start: "2026-11-09" } } }, sections: null, pending_relations });
  assert.deepEqual(Object.entries(row.properties).find(([name]) => name === "Estado del cerebro")?.[1], { type: "select", value: "Nuevo" });
  assert.ok(!["Brain Status", "Kind", "Last Synced"].some((name) => Object.hasOwn(row.properties, name)), Object.keys(row.properties).join(", "));
  const area = renderForSpace("es", { database: "areas", properties: { "Last Synced": { type: "date", value: { start: "2026-11-09" } } }, sections: { "Area brain brief": "As of" }, pending_relations });
  assert.deepEqual(Object.keys(area.sections!), ["Resumen del área"]);
  assert.ok(!Object.hasOwn(area.properties, "Last Synced"));
});

test("no weekly file sends a scheduled run to another skill for its writes, but for a section that can't be written (CC-716)", async () => {
  const skill = await readFile(join(ROOT, "brain/brain-weekly-review/SKILL.md"), "utf8");
  assert.match(skill, /with the calls in \[references\/publish-calls\.md\]\(references\/publish-calls\.md\)/);
  const outside = [...(await calls()).matchAll(/\]\((\.\.\/\.\.\/[^)]+)\)/g)].map((match) => match[1]);
  assert.deepEqual(outside, ["../../brain-sync/references/writes.md"]);
});
