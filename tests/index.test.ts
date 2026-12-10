import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { buildIndex } from "../src/lib/index-builder.ts";
import type { Note } from "../src/lib/notes.ts";
import { excludableDecision } from "./exclusion-fixture.ts";
import { brain, fixtureCopy, FIXTURE_BRAIN } from "./helpers.ts";

test("brain index rewrites a stale index and is byte-stable on re-run", async (context) => {
  const dir = await fixtureCopy(context);
  const expected = await readFile(join(dir, "index.md"), "utf8");
  await writeFile(join(dir, "index.md"), "stale\n");

  const check = await brain(["index", "--check", "--brain", dir, "--json"]);
  assert.equal(check.code, 1);
  assert.equal(check.json.data.stale, true);
  assert.equal(await readFile(join(dir, "index.md"), "utf8"), "stale\n", "--check writes nothing");

  const first = await brain(["index", "--brain", dir, "--json"]);
  assert.equal(first.code, 0);
  assert.equal(first.json.data.written, true);
  assert.equal(await readFile(join(dir, "index.md"), "utf8"), expected);

  const second = await brain(["index", "--brain", dir, "--json"]);
  assert.equal(second.json.data.written, false);
  assert.equal(await readFile(join(dir, "index.md"), "utf8"), expected);

  const fresh = await brain(["index", "--check", "--brain", dir, "--json"]);
  assert.equal(fresh.code, 0, fresh.stdout);
  assert.deepEqual([fresh.json.ok, fresh.json.data.stale, fresh.json.data.written], [true, false, false]);
});

test("brain index --json lists every note and computed backlinks", async () => {
  const run = await brain(["index", "--check", "--brain", FIXTURE_BRAIN, "--json"]);
  const { notes, backlinks, counts } = run.json.data;

  assert.equal(notes.length, 22);
  assert.deepEqual(counts, {
    domain: 0, area: 1, goal: 1, project: 1, person: 2, org: 1, meeting: 2, decision: 2,
    question: 1, reference: 1, source: 2, view: 3, proposal: 4, memory: 1,
  });
  assert.deepEqual(notes.map((note: { path: string }) => note.path), [...notes.map((note: { path: string }) => note.path)].sort());

  const project = notes.find((note: { id: string }) => note.id === "prj-9x4t1b7e");
  assert.deepEqual(project.fields, { status: "Active", client: "org-6d1f9z3k", goal: "gol-4p9r2w6t" });
  assert.equal(project.lifecycle, "reviewed");
  const source = notes.find((note: { id: string }) => note.id === "src-7w3c9k5m");
  assert.equal(source.lifecycle, null);
  assert.equal(source.summary, null);

  assert.deepEqual(backlinks["mtg-8c4n2p7w"], [
    { type: "decisions", source: "dec-7k2m9q4x" },
    { type: "questions", source: "que-8n3v5x1d" },
  ]);
  assert.deepEqual(backlinks["per-9t2c6m4a"], [
    { type: "attended", source: "mtg-5r2k8v3a" },
    { type: "attended", source: "mtg-8c4n2p7w" },
    { type: "mentioned_in", source: "que-8n3v5x1d" },
  ]);
  assert.deepEqual(backlinks["con-1s6t8e2b"], [{ type: "related_to", source: "dec-7k2m9q4x" }]);
  assert.deepEqual(backlinks["gol-4p9r2w6t"], [{ type: "goal_of", source: "prj-9x4t1b7e" }]);
  // The persisted supersession pair is not a computed backlink.
  assert.equal(
    (backlinks["dec-2p9f6h1r"] ?? []).some((link: { type: string }) => link.type.startsWith("supersed")),
    false,
  );
  assert.deepEqual(Object.keys(backlinks), [...Object.keys(backlinks)].sort());
});

async function sourceFile(dir: string, id: string, fields: string): Promise<void> {
  await writeFile(join(dir, `sources/notion/2026-12-10-${id}.md`), `---\nid: ${id}\ntype: source\ntitle: Budget sheet\nkind: document\n${fields}captured: 2026-12-10\ncontent_hash: ${"c".repeat(64)}\n---\nBudget: 40k.\n`);
}

async function sourceFields(dir: string, id: string): Promise<Record<string, unknown>> {
  const run = await brain(["index", "--brain", dir, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data.notes.find((entry: { id: string }) => entry.id === id).fields;
}

test("a source's fields hold its file_name and attached_to, absent keys omitted (cli §5.8)", async (context) => {
  const dir = await fixtureCopy(context);
  const key = `file:sha256:${"d".repeat(64)}`;
  await sourceFile(dir, "src-4m9q2x7c", `source_key: ${key}\nfile_name: budget.xlsx\nattached_to: src-7w3c9k5m\n`);
  await sourceFile(dir, "src-6h2k9m4q", `source_key: ${key}\nfile_name: budget.xlsx\n`);
  assert.deepEqual(await sourceFields(dir, "src-4m9q2x7c"), { source_key: key, file_name: "budget.xlsx", attached_to: "src-7w3c9k5m" });
  assert.deepEqual(await sourceFields(dir, "src-6h2k9m4q"), { source_key: key, file_name: "budget.xlsx" });
  assert.deepEqual(Object.keys(await sourceFields(dir, "src-7w3c9k5m")), ["source_key"]);
});

test("a source the exclusion rule withholds shows no file_name in its fields (cli §5.8, restricted evidence)", async (context) => {
  const dir = await fixtureCopy(context);
  const { exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e");
  const key = `file:sha256:${"d".repeat(64)}`;
  await sourceFile(dir, "src-4m9q2x7c", `source_key: ${key}\nfile_name: pricing-95k.xlsx\nattached_to: src-7w3c9k5m\nreplaces: src-ex1a3b4c\n`);
  await exclude();
  assert.deepEqual(await sourceFields(dir, "src-4m9q2x7c"), { source_key: key, attached_to: "src-7w3c9k5m" });
});

function note(id: string, type: string, attributes: Record<string, unknown>, path = `knowledge/x/${id}.md`): Note {
  return { id, type, path, body: "", raw: "", attributes: { id, type, ...attributes } };
}

test("index lines sort by NFC-lowercased code points, escape brackets and flag lifecycle", () => {
  const { markdown } = buildIndex([
    note("que-00000001", "question", { title: "abeja", summary: "b" }),
    note("que-00000002", "question", { title: "Ábaco", summary: "a\nsecond line", lifecycle: "disputed" }),
    note("que-00000003", "question", { title: "[draft] Zeta", summary: "z", aliases: ["Z", "zz"], lifecycle: "draft" }),
  ]);
  assert.equal(
    markdown,
    [
      "<!-- GENERATED by brain index. Do not edit. -->",
      "",
      "# Index",
      "",
      "## Questions",
      "- [\\[draft\\] Zeta](knowledge/x/que-00000003.md) — que-00000003 · status: open · z · aliases: Z, zz",
      "- [abeja](knowledge/x/que-00000001.md) — que-00000001 · status: open · b",
      "- [Ábaco](knowledge/x/que-00000002.md) — que-00000002 · status: open · a second line · disputed",
      "",
    ].join("\n"),
  );
});

test("references render titles, falling back to the id when the note is missing", () => {
  const { markdown } = buildIndex([
    note("per-00000001", "person", { title: "Ana", summary: "s", org: "org-missing01", facts: { role: "CTO" } }),
  ]);
  assert.match(markdown, /— per-00000001 · org: org-missing01 · role: CTO · s$/m);
});

test("an empty brain gets the bare index header", () => {
  assert.equal(buildIndex([]).markdown, "<!-- GENERATED by brain index. Do not edit. -->\n\n# Index\n");
});

test("index warns on unparseable notes and duplicate ids instead of failing", async (context) => {
  const dir = await fixtureCopy(context);
  await mkdir(join(dir, "knowledge", "references"), { recursive: true });
  await writeFile(join(dir, "knowledge/references/broken.md"), "---\ntitle: [unclosed\n---\n");
  const original = await readFile(join(dir, "knowledge/references/row-level-security.md"), "utf8");
  await writeFile(join(dir, "knowledge/references/zz-copy.md"), original);

  const run = await brain(["index", "--brain", dir, "--json"]);
  assert.equal(run.code, 0);
  const codes = run.json.warnings.map((warning: { code: string }) => warning.code).sort();
  assert.deepEqual(codes, ["DUPLICATE_ID", "UNPARSEABLE"]);
});

test("brain resolution errors use contract codes and exit 3", async (context) => {
  const dir = await fixtureCopy(context);
  const missing = await brain(["index", "--json"]);
  assert.equal(missing.code, 3);
  assert.equal(missing.json.error.code, "BRAIN_NOT_CONFIGURED");

  const notABrain = await brain(["index", "--brain", join(dir, "areas"), "--json"]);
  assert.equal(notABrain.code, 3);
  assert.equal(notABrain.json.error.code, "BRAIN_NOT_FOUND");

  await writeFile(join(dir, "brain.json"), JSON.stringify({ schema_version: 2 }));
  const version = await brain(["index", "--brain", dir, "--json"]);
  assert.equal(version.json.error.code, "SCHEMA_VERSION_UNSUPPORTED");
});

test("unknown options are usage errors (exit 2)", async () => {
  const run = await brain(["index", "--bogus", "--brain", FIXTURE_BRAIN, "--json"]);
  assert.equal(run.code, 2);
  assert.equal(run.json.error.code, "USAGE");
});
