import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { notionMigrations, notionMigrationsLine } from "../src/lib/notion-migrations.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const FILE = "0034-documents-origin-session-and-tasks-for-the-brain.md";
const MIGRATION = `notion/migrations/${FILE}`;

test("migration 0034 is 0.23.0's one migration, the newest, its version in TEMPLATE.md and the manifest", async () => {
  const files = (await readdir(join(root, "notion/migrations"))).filter((f) => /^\d{4}-/.test(f)).sort();
  assert.equal(files.at(-1), FILE);
  const migration = await read(MIGRATION);
  const order = ["## Part A · ", "### A1 · ", "## Part B · ", "## The last steps", "### L1 · ", "## What this migration doesn't do", "## Verify"];
  const at = order.map((h) => migration.indexOf(h));
  at.forEach((i, n) => assert.ok(i >= 0, `${order[n]} is there`));
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in order");
  assert.match(migration, /Needs migration 0033\./);
  assert.match(migration, /change it to `Template version: 0034`/);
  assert.match((await read("notion/migrations/README.md")), new RegExp(`^\\| \\[0034\\]\\(${FILE.replace(/\./g, "\\.")}\\) \\| 0\\.23\\.0's one migration\\.`, "m"));
  assert.equal((await read("notion/TEMPLATE.md")).match(/\| \*\*Template version\*\* \| `(\d{4})` \|/)?.[1], "0034");
  assert.equal(JSON.parse(await read("notion/manifest.json")).template_version, "0034");
});

test("A1 adds Session to Documents' Origin with every option kept, says its undo, and Verify reads Session back", async () => {
  const migration = await read(MIGRATION);
  const step = migration.slice(migration.indexOf("### A1 · "), migration.indexOf("## Part B · "));
  assert.match(step, /\(agent\)/);
  assert.match(step, /\*\*Already done\?\*\* Origin has an option \*\*Session\*\*/);
  assert.match(step, /every existing option, each with its id, name and colour, in its current order, and \*\*Session\*\*/);
  assert.match(step, /never send Session alone/);
  assert.match(step, /\*\*Undo:\*\*/);
  assert.match(step, /\*\*Read back:\*\* Origin holds Kept, Learned, Report, Promoted, Workflow and Session/);
  assert.match(migration.slice(migration.indexOf("## Verify")), /- \[ \] \*\(API\)\* Documents' Origin holds Session/);
  assert.match(migration.slice(migration.indexOf("### L1 · ")), /\*\*Undo:\*\*/);
});

test("the design, the manifest, the build prompts and the reference brain carry Session", async () => {
  const manifest = JSON.parse(await read("notion/manifest.json"));
  const origin = manifest.databases.find((d: { key: string }) => d.key === "documents").properties.find((p: { key: string }) => p.key === "origin");
  assert.deepEqual(origin.options.map((o: { labels: { en: string } }) => o.labels.en), ["Kept", "Learned", "Report", "Promoted", "Workflow", "Session"]);
  assert.match(await read("docs/notion-space-design.md"), /\| Origin \| Select: Kept, Learned, Report, Promoted, Workflow, Session /);
  for (const path of ["notion/prompts/02-databases.md", "notion/modules/documents.md"]) assert.match(await read(path), /Origin \(select: Kept, Learned, Report, Promoted, Workflow, Session\)/, path);
  assert.match(await read("eval/reference-brain/schema.mjs"), /Origin: \{ type: "select", options: \[[^\]]*"Session"\] \}/);
});

test("brain upgrade names 0034 to a space at 0033, and nothing to a space at 0034", async () => {
  const at0033 = await notionMigrations(root, { notion: { template_version: "0033" } });
  assert.deepEqual(at0033.newer, [FILE]);
  const at0034 = await notionMigrations(root, { notion: { template_version: "0034" } });
  assert.deepEqual(at0034.newer, []);
  assert.match(notionMigrationsLine(root, at0034), /your space has every migration \(template 0034\)/);
});
