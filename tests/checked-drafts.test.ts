import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { excludableDecision } from "./exclusion-fixture.ts";
import { approveNote, brain, fixtureCopy } from "./helpers.ts";

const NOW = "2026-12-14T09:00:00Z";
const RLS = "knowledge/references/row-level-security.md";
const CARLOS = "knowledge/people/carlos-ruiz.md";
const STATE = "_weekly/state.json";

async function run(dir: string, args: string[], input?: unknown) {
  const extra: string[] = [];
  if (input !== undefined) {
    const file = join(dir, "..", `in-${Math.random().toString(36).slice(2)}.json`);
    await writeFile(file, JSON.stringify(input));
    extra.push("--input", file);
  }
  return brain([...args, ...extra, "--brain", dir, "--now", NOW, "--json"]);
}

async function mark(dir: string, drafts: string[]) {
  const result = await run(dir, ["weekly", "mark-checked"], { drafts });
  assert.equal(result.code, 0, result.stdout + result.stderr);
  return result.json.data;
}

const checked = async (dir: string) => (await run(dir, ["weekly", "checked"])).json.data;

async function edit(dir: string, path: string, change: (text: string) => string): Promise<void> {
  const file = join(dir, path);
  const before = await readFile(file, "utf8");
  const after = change(before);
  assert.notEqual(after, before, path);
  await writeFile(file, after);
}

async function draft(dir: string, path: string, id: string, frontmatter: string, body: string): Promise<void> {
  await mkdir(join(dir, path, ".."), { recursive: true });
  await writeFile(join(dir, path), `---\nid: ${id}\ntype: concept\ntitle: ${id}\nsummary: A synthetic draft.\nlifecycle: draft\n${frontmatter}created: 2026-12-03\nupdated: 2026-12-03\n---\n\n${body}\n`);
}

test("mark-checked records a draft's mark in the weekly state, bound to its file and evidence, and checked reads it (upkeep §2)", async (context) => {
  const dir = await fixtureCopy(context);
  assert.deepEqual(await checked(dir), { checked: [], lost: [] });
  const data = await mark(dir, ["per-9t2c6m4a", "con-1s6t8e2b"]);
  assert.deepEqual(data, { marked: ["per-9t2c6m4a", "con-1s6t8e2b"], refused: [], dropped: [] });
  const state = JSON.parse(await readFile(join(dir, STATE), "utf8"));
  assert.deepEqual(Object.keys(state.checked), ["con-1s6t8e2b", "per-9t2c6m4a"]);
  for (const entry of Object.values(state.checked) as Array<Record<string, string>>) {
    assert.match(entry.version!, /^sha256:[0-9a-f]{64}$/);
    assert.match(entry.evidence!, /^sha256:[0-9a-f]{64}$/);
    assert.equal(entry.marked_at, NOW);
  }
  assert.deepEqual(await checked(dir), { checked: [{ id: "con-1s6t8e2b", marked_at: NOW }, { id: "per-9t2c6m4a", marked_at: NOW }], lost: [] });
  const lint = await run(dir, ["lint"]);
  assert.ok(!JSON.stringify(lint.json.data.issues).includes(STATE), "the state with marks passes its schema");
});

test("the mark goes when the note changes, when it is reviewed, and when its source has a newer version; the next mark-checked drops it", async (context) => {
  const dir = await fixtureCopy(context);
  await draft(dir, "knowledge/concepts/auth-move.md", "con-4m8q2x7c", "sources: [src-7w3c9k5m]\n", "Switch auth from Firebase to Supabase.");
  await mark(dir, ["per-9t2c6m4a", "con-1s6t8e2b", "con-4m8q2x7c"]);
  await edit(dir, CARLOS, (text) => text.replace("Owns the auth migration plan", "Owns the auth plan"));
  await approveNote(dir, RLS);
  const source = await readFile(join(dir, "sources/notion/2026-12-03-acme-sync-notion-minutes.md"), "utf8");
  await writeFile(join(dir, "sources/notion/2026-12-04-acme-sync-notion-minutes-v2.md"), source.replace("id: src-7w3c9k5m", "id: src-9q4m2k7x\nreplaces: src-7w3c9k5m"));
  assert.deepEqual(await checked(dir), { checked: [], lost: [
    { id: "con-1s6t8e2b", reason: "NOT_A_DRAFT" },
    { id: "con-4m8q2x7c", reason: "EVIDENCE_CHANGED" },
    { id: "per-9t2c6m4a", reason: "CHANGED" },
  ] });
  const again = await mark(dir, ["per-9t2c6m4a"]);
  assert.deepEqual(again.marked, ["per-9t2c6m4a"]);
  assert.deepEqual(again.dropped, [{ id: "con-1s6t8e2b", reason: "NOT_A_DRAFT" }, { id: "con-4m8q2x7c", reason: "EVIDENCE_CHANGED" }]);
  const state = JSON.parse(await readFile(join(dir, STATE), "utf8"));
  assert.deepEqual(Object.keys(state.checked), ["per-9t2c6m4a"]);
});

test("mark-checked refuses an unknown id, a note that isn't a draft, a draft with no evidence and one with a citation finding, and marks the rest", async (context) => {
  const dir = await fixtureCopy(context);
  await draft(dir, "knowledge/concepts/bare.md", "con-2b6n8v4c", "", "Nothing cites anything here.");
  await draft(dir, "knowledge/concepts/misquoted.md", "con-7h3k9m2q", "sources: [src-7w3c9k5m]\n", "The sync said “we ship the mobile app next Friday afternoon” to everyone.");
  const data = await mark(dir, ["dec-zzzzzzzz", "prj-9x4t1b7e", "con-2b6n8v4c", "con-7h3k9m2q", "per-9t2c6m4a"]);
  assert.deepEqual(data.marked, ["per-9t2c6m4a"]);
  assert.deepEqual(data.refused, [
    { id: "dec-zzzzzzzz", reason: "UNKNOWN_ID" },
    { id: "prj-9x4t1b7e", reason: "NOT_A_DRAFT" },
    { id: "con-2b6n8v4c", reason: "NO_EVIDENCE" },
    { id: "con-7h3k9m2q", reason: "CITATION_FINDING" },
  ]);
  const repeated = await run(dir, ["weekly", "mark-checked"], { drafts: ["per-9t2c6m4a", "per-9t2c6m4a"] });
  assert.equal(repeated.json.error.code, "INPUT_INVALID");
});

test("a draft resting on a passage you exclude is refused, and its mark is lost as RESTRICTED, naming nothing of it", async (context) => {
  const dir = await fixtureCopy(context);
  const { note, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e", true);
  assert.deepEqual((await mark(dir, [note.id])).marked, [note.id]);
  await exclude();
  const read = await checked(dir);
  assert.deepEqual(read, { checked: [], lost: [{ id: note.id, reason: "RESTRICTED" }] });
  const refused = await mark(dir, [note.id]);
  assert.deepEqual(refused.refused, [{ id: note.id, reason: "RESTRICTED" }]);
  assert.deepEqual(Object.keys(refused.refused[0]), ["id", "reason"]);
});

test("a state written before 0.23.0, with no marks, reads as no checked draft, and other weekly writes keep the marks", async (context) => {
  const dir = await fixtureCopy(context);
  await mark(dir, ["per-9t2c6m4a"]);
  const done = await run(dir, ["weekly", "corrections", "done"], { claims: [] });
  assert.equal(done.code, 0, done.stdout);
  assert.deepEqual(Object.keys(JSON.parse(await readFile(join(dir, STATE), "utf8")).checked), ["per-9t2c6m4a"]);
  const state = JSON.parse(await readFile(join(dir, STATE), "utf8"));
  delete state.checked;
  await writeFile(join(dir, STATE), `${JSON.stringify(state, null, 2)}\n`);
  assert.deepEqual(await checked(dir), { checked: [], lost: [] });
});
