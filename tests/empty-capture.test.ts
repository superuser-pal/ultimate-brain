import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { DEFAULT_TITLES } from "../src/lib/default-title.ts";
import { fixtureCopy, type CliRun } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

const NOW = "2026-12-10T09:00:00Z";
const INBOX = "e1000000-0000-4000-8000-00000000000f";
const row = (n: number) => `e1000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function run(dir: string, args: string[], input?: unknown): Promise<CliRun> {
  const file = join(dir, "..", "input.json");
  if (input !== undefined) await writeFile(file, JSON.stringify(input));
  return brain([...args, ...(input === undefined ? [] : ["--input", file]), "--brain", dir, "--now", NOW, "--json"]);
}

const noteNew = (dir: string, ...notes: unknown[]) => run(dir, ["note", "new"], { notes });

async function ok(pending: Promise<CliRun>) {
  const result = await pending;
  assert.equal(result.code, 0, result.stdout);
  return result.json.data;
}

const capture = (n: number, body: string, frontmatter: Record<string, unknown> = {}, id?: string) => ({
  type: "source", ...(id === undefined ? {} : { id }), title: `Capture ${n}`, file_date: "2026-12-10",
  frontmatter: { source_key: `notion:${row(n)}`, kind: "capture", ...frontmatter }, body,
});

const attachment = (parent: string, name = "scan.pdf") => ({
  type: "source", title: "Scan", file_date: "2026-12-10",
  frontmatter: { source_key: `file:sha256:${createHash("sha256").update(name).digest("hex")}`, kind: "document", file_name: name, converter: "markitdown 0.1.8", attached_to: parent }, body: "The scanned text.\n",
});

function refusedAsEmpty(result: CliRun, indexes: number[]): void {
  assert.equal(result.code, 4, result.stdout);
  assert.equal(result.json.error.code, "INPUT_INVALID");
  assert.deepEqual(result.json.error.details.map((detail: { pointer: string }) => detail.pointer), indexes.map((index) => `/notes/${index}/body`));
  for (const detail of result.json.error.details) assert.match(detail.message, /^EMPTY_CAPTURE: /);
}

async function files(dir: string): Promise<string[]> {
  return (await readdir(dir, { recursive: true })).sort();
}

test("a capture whose text is only a default name is refused, in any case and between any spaces", async (context) => {
  const dir = await fixtureCopy(context);
  const before = await files(dir);
  assert.deepEqual(DEFAULT_TITLES, ["Untitled", "Untitled capture", "New page", "Sin título", "Captura sin título", "Página nueva", "Nueva página"]);
  const bodies = DEFAULT_TITLES.flatMap((name) => [name, `${name}\n`, name.toUpperCase(), `\n  ${name}\t\n\n`, ` ${name}​\n`, `﻿${name.replace(" ", " ")}`, `${name}\u0085`]);
  refusedAsEmpty(await noteNew(dir, ...bodies.map((body, index) => capture(index, body))), bodies.map((_, index) => index));
  assert.deepEqual(await files(dir), before);
});

test("a capture with a blank text is refused, whatever its spaces and its title", async (context) => {
  const dir = await fixtureCopy(context);
  const bodies = ["", "\n", " \t\n ", " \n", "​", "⁠　﻿\n‍", "\u0085", "\n\u0085 \n"];
  refusedAsEmpty(await noteNew(dir, ...bodies.map((body, index) => capture(index, body))), bodies.map((_, index) => index));
});

test("a capture with any other text is taken in, written as given", async (context) => {
  const dir = await fixtureCopy(context);
  const bodies = ["Ask Carmen about the invoices\n", "Untitled\ncapture\n", "New\npage\n", "Untitled capture\n\nThe shed door sticks.\n", "Untitled song\n", "New pages\n", " Call​ Rosa \n", "?\n"];
  const { created } = await ok(noteNew(dir, ...bodies.map((body, index) => capture(index, body))));
  assert.equal(created.length, bodies.length);
  for (const [index, note] of created.entries()) assert.ok((await readFile(join(dir, note.path), "utf8")).endsWith(`\n${bodies[index]}`), note.path);
});

test("each empty capture of a batch is named, nothing is written, and the rest goes in without them", async (context) => {
  const dir = await fixtureCopy(context);
  const before = await files(dir);
  const batch = [capture(1, "Call Rosa\n"), capture(2, "Untitled capture\n"), capture(3, "Book the venue\n"), capture(4, "")];
  const refused = await noteNew(dir, ...batch);
  refusedAsEmpty(refused, [1, 3]);
  assert.deepEqual(await files(dir), before);
  const empty = new Set(refused.json.error.details.map((detail: { pointer: string }) => Number(detail.pointer.split("/")[2])));
  const { created } = await ok(noteNew(dir, ...batch.filter((_, index) => !empty.has(index))));
  assert.deepEqual(created.map((note: { title: string }) => note.title), ["Capture 1", "Capture 3"]);
});

test("the message leaves an empty row out and takes file_name only for a file on the row", async (context) => {
  const dir = await fixtureCopy(context);
  const { message } = (await noteNew(dir, capture(1, "Untitled\n"))).json.error.details[0];
  assert.match(message, /no text and no file is not taken in: leave it out and name it under Check/);
  assert.match(message, /real Name has that Name as its text/);
  assert.match(message, /Only if a file is on the row, .*attached_to = this capture's id, or give that file's name in frontmatter\.file_name/);
});

test("a capture with only a file is taken in: the file's source in its batch, or its name on the capture", async (context) => {
  const dir = await fixtureCopy(context);
  const together = await ok(noteNew(dir, capture(1, "Untitled capture\n", {}, "src-4c8n2k7q"), attachment("src-4c8n2k7q")));
  assert.equal(together.created.length, 2);

  const named = await ok(noteNew(dir, capture(2, "New page\n", { file_name: "plan.pdf" })));
  await ok(noteNew(dir, attachment(named.created[0].id, "plan.pdf")));

  const again = await ok(noteNew(dir, capture(2, "", { file_name: "plan-2.pdf", replaces: named.created[0].id })));
  assert.equal(again.created.length, 1);

  refusedAsEmpty(await noteNew(dir, capture(3, "Untitled\n", {}, "src-5d9p3m8r"), attachment("src-4c8n2k7q", "other.pdf")), [0]);
  refusedAsEmpty(await noteNew(dir, capture(3, "Untitled\n", { file_name: " ​" })), [0]);
});

test("unnamed captures with a file are compared by their row, in one batch or several, whatever the default name and its spaces", async (context) => {
  const dir = await fixtureCopy(context);
  const batch = await ok(noteNew(dir,
    capture(1, "Untitled capture\n", {}, "src-4c8n2k7q"), attachment("src-4c8n2k7q", "scan.pdf"),
    capture(2, "Untitled capture\n", {}, "src-5d9p3m8r"), { ...attachment("src-5d9p3m8r", "invoice.pdf"), body: "The invoice.\n" },
    capture(1, "Untitled capture\n", { file_name: "scan.pdf" })));
  assert.equal(batch.created.length, 4);
  assert.deepEqual(batch.skipped, [{ input_index: 4, reason: "DUPLICATE_SOURCE", existing: "src-4c8n2k7q" }]);
  for (const [index, body] of ["", "\n", "New page\n", "Untitled\n", "UNTITLED \n", "Untitled\n\n<empty-block/>\n"].entries()) {
    for (const n of [10 + 2 * index, 11 + 2 * index]) assert.equal((await ok(noteNew(dir, capture(n, body, { file_name: "a.pdf" })))).created.length, 1, JSON.stringify(body));
  }
});

test("an unnamed capture read again is a version only when its text changed from the one it replaces", async (context) => {
  const dir = await fixtureCopy(context);
  const read = async (n: number, body: string, replaces?: string) => ok(noteNew(dir, capture(n, body, { file_name: "scan.pdf", ...(replaces === undefined ? {} : { replaces }) })));
  await read(1, "Untitled\n");
  const first = (await read(2, "Untitled\n")).created[0].id;
  assert.deepEqual((await read(2, "Untitled\n", first)).skipped, [{ input_index: 0, reason: "DUPLICATE_SOURCE", existing: first }]);
  const named = (await read(2, "The shed invoice\n", first)).created[0].id;
  assert.equal((await read(2, "Untitled\n", named)).created.length, 1, "a name taken off again is a version");
});

test("two rows with one name and different files are two sources, each with its file, in one batch or several", async (context) => {
  const dir = await fixtureCopy(context);
  const file = (parent: string, name: string) => ({ ...attachment(parent, name), body: `The text of ${name}.\n` });
  const batch = await ok(noteNew(dir,
    capture(1, "Invoice\n", {}, "src-4c8n2k7q"), file("src-4c8n2k7q", "january.pdf"),
    capture(2, "Invoice\n", {}, "src-5d9p3m8r"), file("src-5d9p3m8r", "february.pdf")));
  assert.deepEqual([batch.created.length, batch.skipped], [4, []]);
  const third = (await ok(noteNew(dir, capture(3, "Invoice\n", { file_name: "march.pdf" })))).created[0].id;
  assert.equal((await ok(noteNew(dir, file(third, "march.pdf")))).created.length, 1);
  assert.deepEqual((await ok(noteNew(dir, capture(3, "Invoice\n", { file_name: "march.pdf" })))).skipped, [{ input_index: 0, reason: "DUPLICATE_SOURCE", existing: third }], "the same row read twice is taken once");
});

test("a named row with a file whose text was edited is the same row, and a version when it replaces the first", async (context) => {
  const dir = await fixtureCopy(context);
  const read = (body: string, replaces?: string) => ok(noteNew(dir, capture(1, body, { file_name: "january.pdf", ...(replaces === undefined ? {} : { replaces }) })));
  const first = (await read("Invoice\n")).created[0].id;
  assert.deepEqual((await read("Invoice for January\n")).skipped, [{ input_index: 0, reason: "DUPLICATE_SOURCE", existing: first }]);
  assert.deepEqual((await read("Invoice\n", first)).skipped, [{ input_index: 0, reason: "DUPLICATE_SOURCE", existing: first }]);
  assert.equal((await read("Invoice for January\n", first)).created.length, 1);
});

test("two captures with one text of their own are still one source, and so is one file on two unnamed rows", async (context) => {
  const dir = await fixtureCopy(context);
  const first = (await ok(noteNew(dir, capture(1, "Call Rosa\n")))).created[0].id;
  assert.deepEqual((await ok(noteNew(dir, capture(2, "Call Rosa\n")))).skipped, [{ input_index: 0, reason: "DUPLICATE_SOURCE", existing: first }]);
  const both = await ok(noteNew(dir, capture(3, "Untitled\n", {}, "src-4c8n2k7q"), attachment("src-4c8n2k7q"), capture(4, "Untitled\n", {}, "src-5d9p3m8r"), attachment("src-5d9p3m8r")));
  assert.equal(both.created.length, 3);
  assert.deepEqual(both.skipped, [{ input_index: 3, reason: "DUPLICATE_SOURCE", existing: both.created[1].id }]);
});

test("Notion's empty block is no text, and any other mark is", async (context) => {
  const dir = await fixtureCopy(context);
  const blank = ["<empty-block/>\n", "Untitled\n\n<empty-block/>\n", "New page\n<empty-block />\n  <empty-block/>\n"];
  refusedAsEmpty(await noteNew(dir, ...blank.map((body, index) => capture(index, body))), [0, 1, 2]);
  const text = ["#\n", "-\n", "***\n", "<br>\n", "&nbsp;\n", "Write <empty-block/> in the guide\n"];
  const { created } = await ok(noteNew(dir, ...text.map((body, index) => capture(index + 10, body))));
  assert.equal(created.length, text.length);
  assert.ok((await readFile(join(dir, created[5].path), "utf8")).endsWith(`\n${text[5]}`));
});

test("a capture that names its file is never taken for that file", async (context) => {
  const dir = await fixtureCopy(context);
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.notion.databases.inbox = INBOX;
  await writeFile(join(dir, "brain.json"), JSON.stringify(config, null, 2));
  const parent = (await ok(noteNew(dir, capture(1, "Untitled capture\n", { file_name: "scan.pdf", summary: "A scan." })))).created[0].id;

  const file = await ok(noteNew(dir, attachment(parent)));
  assert.deepEqual([file.created.length, file.skipped], [1, []], "the file is no duplicate of its capture");

  const { notes } = await ok(run(dir, ["index"]));
  const named = notes.filter((note: any) => note.type === "source" && note.fields.file_name === "scan.pdf").map((note: any) => note.id);
  assert.deepEqual(named.sort(), [parent, file.created[0].id].sort(), "the name alone finds both");
  const found = notes.filter((note: any) => note.type === "source" && note.fields.file_name === "scan.pdf" && note.fields.attached_to === parent);
  assert.deepEqual(found.map((note: any) => note.id), [file.created[0].id], "the lookup by both finds the file alone");
  assert.equal(notes.find((note: any) => note.id === parent).fields.attached_to ?? null, null);

  const withParent = await noteNew(dir, capture(2, "Call Rosa\n", { file_name: "scan.pdf", attached_to: parent }));
  assert.equal(withParent.json.error.code, "INPUT_INVALID", "file_name with attached_to finds only the file's own source");

  const check = await run(dir, ["source", "check"], { original: parent, file: "scan.pdf", title: "Scan (changed)", text: "Text.\n", changes: ["Dropped: a page"], document_asked: false });
  assert.equal(check.json.error.details[0].pointer, "/original");

  const item = (await ok(run(dir, ["sync", "render", "--ids", parent]))).items[0];
  assert.deepEqual([item.body, item.sections], [null, null], "its Inbox row gets no file line");
  assert.deepEqual((await run(dir, ["lint"])).json.data.issues.filter((issue: { severity: string }) => issue.severity === "error"), []);
});

test("a checked row, a task, minutes and a pasted note with a default name as their text are unaffected", async (context) => {
  const dir = await fixtureCopy(context);
  const original = (await ok(noteNew(dir, { type: "source", title: "Plan", frontmatter: { source_key: "agent:codex/session-1", kind: "note" }, body: "The plan.\n" }))).created[0].id;
  const others = [
    { kind: "note", checked_from: original, changes: ["Dropped: everything else"] },
    { kind: "task" },
    {},
    { kind: "note" },
  ];
  const bodies = ["Untitled\n", "New page\n", "Untitled capture\n", "untitled\n"];
  const { created } = await ok(noteNew(dir, ...others.map((frontmatter, index) => ({ type: "source", title: `Other ${index}`, frontmatter: { source_key: `notion:${row(index + 20)}`, ...frontmatter }, body: bodies[index]! }))));
  assert.equal(created.length, 4);
});

test("a report asked on an Ask row, with a default name as its title, is unaffected", async (context) => {
  const dir = await fixtureCopy(context);
  const body = ["Where it stands", "Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"].map((section) => `## ${section}\n\n- None\n`).join("\n");
  const report = await ok(run(dir, ["report", "new"], { title: "Untitled", question: "Untitled", asked_in: row(30), body }));
  assert.match(report.path, /^reports\//);
});

test("items pulled from an app or a database are unaffected, whatever their text", async (context) => {
  const dir = await fixtureCopy(context);
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.settings = { ...config.settings, switches: { gmail: "on", slack: "on", drive: "on" } };
  await writeFile(join(dir, "brain.json"), JSON.stringify(config, null, 2));
  const pulled = [
    { source_key: "app:gmail/18c2f0a1b2c3d4e5", kind: "email", pulled_by: "gmail" },
    { source_key: "app:slack/C1/1765000000.000100", kind: "chat", pulled_by: "slack" },
    { source_key: "app:drive/f1", kind: "document", pulled_by: "drive", file_name: "a.pdf", converter: "verbatim" },
  ];
  for (const [index, frontmatter] of pulled.entries()) {
    const { created } = await ok(noteNew(dir, { type: "source", title: "An item", frontmatter, body: ["Untitled\n", "New page\n", ""][index]! }));
    assert.equal(created.length, 1);
  }

  await ok(run(dir, ["database", "add", "clients", "--title", "Clients", "--app", "notion", "--area", "area-2m7c4h8n", "--purpose", "Our clients", "--write", "no", "--id", row(50)]));
  const property = (name: string, id: string) => ({ name, id });
  await ok(run(dir, ["database", "connect", "clients", "--mode", "source"], { map: { title: property("Name", "title"), status: property("Stage", "s"), owner: property("Owner", "o"), tag: property("For the brain", "t") } }));
  await ok(run(dir, ["switch", "on", "database:clients"]));
  const marked = await ok(noteNew(dir, { type: "source", title: "A row", frontmatter: { source_key: `notion:${row(51)}`, kind: "row", pulled_by: "database:clients" }, body: "untitled\n" }));
  assert.equal(marked.created.length, 1);
});

test("a capture's extract keeps its own rules: a selected one is written, one with nothing selected is refused as before", async (context) => {
  const dir = await fixtureCopy(context);
  const summary = join(dir, "..", "summary.md");
  const transcript = join(dir, "..", "transcript.md");
  await writeFile(transcript, "New page\n");
  for (const args of [["init", "-q"], ["config", "user.email", "t@example.com"], ["config", "user.name", "T"], ["add", "-A"], ["commit", "-q", "-m", "fixture"]]) execFileSync("git", args, { cwd: dir });
  const extract = async (selection: string) => {
    await writeFile(summary, `## [s1] Page\nSelection: ${selection}\n- [s1.i1] Page “New page”\n`);
    return run(dir, ["source", "extract", "--page", row(40), "--title", "Page note", "--date", "2026-12-10", "--kind", "capture", "--summary", summary, "--transcript", transcript]);
  };
  const nothing = await extract("Meeting only");
  assert.equal(nothing.json.error.code, "INPUT_INVALID");
  assert.doesNotMatch(nothing.stdout, /EMPTY_CAPTURE/);
  assert.equal((await ok(extract("Use in brain"))).created.length, 1);
});
