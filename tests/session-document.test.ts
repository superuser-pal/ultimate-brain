import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { holdsWholeText, reflectedNotes } from "../src/lib/reflect.ts";
import { isSessionDocument } from "../src/lib/session-document.ts";
import type { Note } from "../src/lib/notes.ts";
import { brain, fixtureCopy, withPassages } from "./helpers.ts";

const NOW = "2026-12-22T09:00:00Z";
const PROJECT = "prj-9x4t1b7e";
const MTG = "mtg-5r2k8v3a";
const PLAN = "Kickoff plan for the zephyrine rollout.\n\n1. Agree the scope.\n2. Book the zephyrine workshop.\n";

async function run(dir: string, args: string[], input?: unknown) {
  if (input === undefined) return brain([...args, "--brain", dir, "--now", NOW, "--json"]);
  const file = join(dir, "..", `input-${args.join("-")}.json`);
  await writeFile(file, JSON.stringify(input));
  return brain([...args, "--input", file, "--brain", dir, "--now", NOW, "--json"]);
}

async function saved(dir: string): Promise<{ id: string; path: string }> {
  const created = await run(dir, ["note", "new"], { notes: [{ type: "reference", title: "Zephyrine kickoff plan", frontmatter: { origin: "session", summary: "The kickoff plan agreed in a session.", projects: [PROJECT] }, body: PLAN }] });
  assert.equal(created.code, 0, created.stdout);
  return created.json.data.created[0];
}

test("a Session Document is written reviewed, with no sources, and one that names a source is refused (0133 §3)", async (context) => {
  const dir = await fixtureCopy(context);
  const { path } = await saved(dir);
  const { attributes } = parseFrontmatter(await readFile(join(dir, path), "utf8"));
  assert.equal(attributes.origin, "session");
  assert.equal(attributes.lifecycle, "reviewed");
  assert.equal(attributes.sources, undefined);
  const refused = await run(dir, ["note", "new"], { notes: [{ type: "reference", title: "Another plan", frontmatter: { origin: "session", summary: "A plan.", sources: [MTG] }, body: "A plan.\n" }] });
  assert.equal(refused.json.error.code, "INPUT_INVALID");
  assert.match(JSON.stringify(refused.json.error), /names no source/);
  const lint = await run(dir, ["lint"]);
  assert.deepEqual(lint.json.data.issues.filter((issue: { severity: string }) => issue.severity === "error"), []);
});

test("brain query neither finds nor reads a Session Document: the brain doesn't answer from its own prose", async (context) => {
  const dir = await fixtureCopy(context);
  const { id } = await saved(dir);
  for (const types of [[], ["--types", "reference"]]) {
    const found = await run(dir, ["query", "--candidates", "zephyrine kickoff", ...types]);
    assert.equal(found.code === 0 || found.code === 1, true, found.stdout);
    assert.equal(found.json.data.candidates.some((candidate: { id: string }) => candidate.id === id), false);
  }
  const read = await run(dir, ["query", "--read", id]);
  assert.deepEqual(read.json.data.notes, [{ id, status: "withheld", reason: "not_eligible" }]);
});

test("sync render publishes it with Origin Session, its body on create only", async (context) => {
  const dir = await fixtureCopy(context);
  const { id, path } = await saved(dir);
  const configured = await run(dir, ["config", "set", "notion.databases.documents", '"10000000-0000-4000-8000-0000000000d1"']);
  assert.equal(configured.code, 0, configured.stdout);
  const created = await run(dir, ["sync", "render", "--preview", "--ids", id]);
  assert.equal(created.code, 0, created.stdout);
  const item = created.json.data.items.find((candidate: { id: string }) => candidate.id === id);
  assert.ok(item, created.stdout.slice(0, 1500));
  assert.equal(item.action, "create");
  assert.equal(item.database, "documents");
  assert.equal(item.properties.Origin.value, "Session");
  assert.notEqual(item.body, null);
  const file = join(dir, path);
  const text = await readFile(file, "utf8");
  await writeFile(file, text.replace("lifecycle: reviewed\n", "lifecycle: reviewed\nnotion: 10000000-0000-4000-8000-0000000000e1\nnotion_published:\n  Name: An older name\n").replace("2. Book", "2. Hire"));
  const updated = await run(dir, ["sync", "render", "--preview", "--ids", id]);
  assert.equal(updated.code, 0, updated.stdout);
  const again = updated.json.data.items.find((candidate: { id: string }) => candidate.id === id);
  assert.equal(again.action, "update");
  assert.equal(again.body, null);
});

test("its body is yours: an update_body or a replace_line on it is refused", async (context) => {
  const dir = await fixtureCopy(context);
  const { id } = await saved(dir);
  for (const proposal of [{ kind: "update_body", target: id, content: "A new plan." }, { kind: "replace_line", target: id, line_before: "1. Agree the scope.", line_after: "1. Agree the budget." }]) {
    const refused = await run(dir, ["proposal", "new"], withPassages({ proposals: [{ title: "A change", why: "said so", source: MTG, ...proposal }] }));
    assert.equal(refused.json.error?.code ?? refused.json.data?.errors?.[0]?.code, "INPUT_INVALID", refused.stdout);
    assert.match(refused.stdout, /Session Document|whole or promoted Document/);
  }
});

test("reflection and the weekly checks treat it as text kept as it is", () => {
  const note = { id: "ref-00000001", type: "reference", path: "knowledge/references/plan.md", attributes: { id: "ref-00000001", type: "reference", origin: "session" }, body: "", raw: "" } as Note;
  assert.equal(isSessionDocument(note), true);
  assert.equal(holdsWholeText(note), true);
  assert.equal(isSessionDocument({ ...note, attributes: { ...note.attributes, origin: "promoted" } }), false);
});

test("a Session Document is never told it has no sources, by note new or by lint; another note is (CC-683)", async (context) => {
  const dir = await fixtureCopy(context);
  const noted = async (type: string, title: string, frontmatter: Record<string, string>) => (await run(dir, ["note", "new"], { notes: [{ type, title, frontmatter: { ...frontmatter, summary: "A plan." }, body: PLAN }] })).json;
  const session = await noted("reference", "Zephyrine kickoff plan", { origin: "session" });
  const plain = await noted("org", "Zephyrine Partners", {});
  const codes = (reply: { warnings?: { code: string }[] }) => (reply.warnings ?? []).map(({ code }) => code);
  assert.equal(codes(session).includes("NO_SOURCES"), false, JSON.stringify(session));
  assert.ok(codes(plain).includes("NO_SOURCES"), JSON.stringify(plain));
  const flagged = (await run(dir, ["lint"])).json.data.issues.filter((issue: { rule: string }) => issue.rule === "no-sources").map((issue: { path: string }) => issue.path);
  assert.equal(flagged.includes(session.data.created[0].path), false);
  assert.ok(flagged.includes(plain.data.created[0].path));
});

test("reflection leaves a Session Document out, and keeps the same text without that origin (CC-683)", () => {
  const note = (id: string, origin?: string) => ({ id, type: "reference", path: `knowledge/references/${id}.md`, attributes: { id, type: "reference", title: id, lifecycle: "reviewed", ...(origin === undefined ? {} : { origin }) }, body: PLAN, raw: PLAN }) as unknown as Note;
  const read = reflectedNotes([note("ref-00000001", "session"), note("ref-00000002")], { suppressions: [] } as never);
  assert.deepEqual(read.map(({ id }) => id), ["ref-00000002"]);
});
