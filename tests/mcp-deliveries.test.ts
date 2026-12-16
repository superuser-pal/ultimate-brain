import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { MEMORY, PROJECT, put } from "./answers-world.ts";
import { brain } from "./helpers.ts";
import { ask, desktopWorld, refused, turnSwitch } from "./mcp-world.ts";

const PRIVATE = "mem-cccc0001";
const LONG = "mem-cccc0002";
const KEPT = "mem-cccc0003";
const FILE = join("_runs", "memory-deliveries.json");

async function countingWorld(context: TestContext): Promise<string> {
  const { dir } = await desktopWorld(context);
  await writeFile(join(dir, ".gitignore"), "_runs/\n");
  return dir;
}

async function memory(dir: string, id: string, title: string, body: string, extra: Record<string, unknown> = {}): Promise<void> {
  await put(dir, `memories/2026/12/2026-12-02-${id}.md`, {
    id, type: "memory", title, summary: title, lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "acme-api",
    sources: ["agent:claude-code/2026-12-02-session"], created: "2026-12-02", updated: "2026-12-02", ...extra,
  }, body);
}

async function counts(dir: string): Promise<Record<string, unknown>> {
  if (!existsSync(join(dir, FILE))) return {};
  const { memories } = JSON.parse(await readFile(join(dir, FILE), "utf8")) as { memories: Record<string, Record<string, { count: number }>> };
  return Object.fromEntries(Object.entries(memories).map(([id, kinds]) => [id, Object.fromEntries(Object.entries(kinds).map(([kind, { count }]) => [kind, count]))]));
}

test("the server counts each memory it sent, once per call, as a search (memory.md §9.1)", async (context) => {
  const dir = await countingWorld(context);
  const found = await ask(dir, "search_brain", { question: "database" });
  assert.ok(found.notes.some((note: { note_id: string }) => note.note_id === MEMORY.general));
  assert.deepEqual(await counts(dir), { [MEMORY.general]: { searches: 1 } });
  await ask(dir, "read_note", { note_id: MEMORY.general });
  assert.deepEqual(await counts(dir), { [MEMORY.general]: { searches: 2 } });
  await ask(dir, "read_note", { note_id: MEMORY.superseded, historical: true });
  const expected = { [MEMORY.general]: { searches: 2 }, [MEMORY.superseded]: { searches: 1 } };
  assert.deepEqual(await counts(dir), expected);
  await ask(dir, "read_note", { note_id: PROJECT });
  await ask(dir, "list_current_work");
  await ask(dir, "get_current_state", { note_id: PROJECT });
  await ask(dir, "capture", { title: "The database", text: "Ask before a database migration", capture_key: "count-0001" });
  assert.deepEqual(await counts(dir), expected);
});

test("each part of a long memory is a call of its own, and a part that changed under it is none", async (context) => {
  const dir = await countingWorld(context);
  await memory(dir, LONG, "The walrus log", "walrus walrus\n".repeat(2_000));
  const first = await ask(dir, "read_note", { note_id: LONG });
  await ask(dir, first.next.tool, first.next.arguments);
  assert.deepEqual(await counts(dir), { [LONG]: { searches: 2 } });
  await memory(dir, LONG, "The walrus log", "walrus whale\n".repeat(2_000));
  assert.equal((await refused(dir, first.next.tool, first.next.arguments)).code, "ANSWER_CHANGED");
  assert.deepEqual(await counts(dir), { [LONG]: { searches: 2 } });
});

test("a memory that was withheld, stopped by the scan or in a call that failed is not counted", async (context) => {
  const dir = await countingWorld(context);
  await memory(dir, PRIVATE, "The database contact", "Mail someone@example.invalid about the database.\n");
  for (const id of [MEMORY.draft, MEMORY.otherProject, MEMORY.superseded]) assert.equal((await refused(dir, "read_note", { note_id: id })).code, "NOTE_WITHHELD");
  assert.equal((await refused(dir, "read_note", { note_id: PRIVATE })).code, "ANSWER_NOT_SAFE");
  assert.equal((await refused(dir, "read_note", { note_id: "mem-zzzzzzzz" })).code, "UNKNOWN_ID");
  await turnSwitch(dir, "off");
  await refused(dir, "read_note", { note_id: MEMORY.general });
  await turnSwitch(dir, "on");
  assert.deepEqual(await counts(dir), {});

  const found = await ask(dir, "search_brain", { question: "database" });
  assert.deepEqual(found.left_out, [{ note_id: PRIVATE, kinds: ["email"] }]);
  assert.deepEqual(await counts(dir), { [MEMORY.general]: { searches: 1 } });
});

test("a memory that stays on this computer is counted when a session recalls it, and never by the server, which doesn't send it", async (context) => {
  const dir = await countingWorld(context);
  await memory(dir, KEPT, "The walrus database", "Ask the walrus.\n", { reach: "local" });
  const found = await ask(dir, "search_brain", { question: "walrus database" });
  assert.doesNotMatch(JSON.stringify(found), /walrus|mem-cccc0003/i);
  assert.equal((await refused(dir, "read_note", { note_id: KEPT })).code, "NOTE_WITHHELD");
  assert.deepEqual(await counts(dir), { [MEMORY.general]: { searches: 1 } });

  for (const args of [["recall", "--search", "walrus"], ["query", "--candidates", "walrus", "--types", "memory"], ["query", "--read", KEPT], ["recall", "--pack"]]) {
    const { code, stdout } = await brain([...args, "--brain", dir, "--json"], dir);
    assert.equal(code, 0, stdout);
    assert.match(stdout, new RegExp(KEPT), args.join(" "));
  }
  assert.deepEqual((await counts(dir))[KEPT], { searches: 3, loads: 1 });
});

test("a count that can't be written leaves the answer as it was (memory.md §9.3)", async (context) => {
  const dir = await countingWorld(context);
  const answers = async () => [await ask(dir, "search_brain", { question: "database" }), await ask(dir, "read_note", { note_id: MEMORY.general })];
  const expected = await answers();
  assert.deepEqual(await counts(dir), { [MEMORY.general]: { searches: 2 } });

  await rm(join(dir, FILE));
  await mkdir(join(dir, FILE));
  assert.deepEqual(await answers(), expected, "a folder in its place");
  await rm(join(dir, "_runs"), { recursive: true });
  await writeFile(join(dir, "_runs"), "");
  assert.deepEqual(await answers(), expected, "a file where the folder goes");
  await rm(join(dir, "_runs"));
  await writeFile(join(dir, ".gitignore"), "node_modules/\n");
  assert.deepEqual(await answers(), expected, "no line that keeps it out of Git");
  assert.equal(existsSync(join(dir, "_runs")), false);
});
