import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { garbledLineCount, MARKITDOWN_TABLES, pdfDocumentMarkdown } from "../src/lib/pdf-document.ts";
import { fixtureCopy } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

const NOW = "2026-12-17T09:00:00Z";
const AREA = "area-2m7c4h8n";
const DOCUMENTS_DB = "a1000000-0000-4000-8000-00000000000c";
const PAGE = "c5430000-0000-4000-8000-0000000000a1";
const sha = (text: string) => `sha256:${createHash("sha256").update(text).digest("hex")}`;

const LONG = [
  "Harbor depot plan",
  "",
  "The pilot depots open in April and the crews move in after the safety checks are",
  "signed, so the first deliveries reach the north quay by the second week of May.",
  "",
  "\fThe budget for the second phase is held until the council confirms the co-",
  "ordinated warranty on the water tap repair, which the supplier expects soon.",
  "",
  "Depot   Crews   Opens",
  "North   4       April",
  "South   3       May",
  "",
].join("\n");
const LONG_PAGE = [
  MARKITDOWN_TABLES,
  "",
  "Harbor depot plan",
  "",
  "The pilot depots open in April and the crews move in after the safety checks are signed, so the first deliveries reach the north quay by the second week of May.",
  "",
  "The budget for the second phase is held until the council confirms the co-ordinated warranty on the water tap repair, which the supplier expects soon.",
  "",
  "Depot   Crews   Opens",
  "North   4       April",
  "South   3       May",
  "",
].join("\n");

const READ = [
  "# Harbor depot plan",
  "",
  "The pilot depots open in April and the crews move in after the safety checks are",
  "<!-- page 2 -->",
  "signed, so the first deliveries reach the north quay by the second week of May.",
  "",
  "<!-- page 3 -->",
  "",
  "| Depot | Crews | Opens |",
  "|---|---|---|",
  "| North | 4 | April |",
  "| South | 3 | May |",
  "",
  "```",
  "<!-- page 4 -->",
  "```",
  "",
].join("\n");
const READ_PAGE = [
  "# Harbor depot plan",
  "",
  "The pilot depots open in April and the crews move in after the safety checks are signed, so the first deliveries reach the north quay by the second week of May.",
  "",
  "| Depot | Crews | Opens |",
  "|---|---|---|",
  "| North | 4 | April |",
  "| South | 3 | May |",
  "",
  "```",
  "<!-- page 4 -->",
  "```",
  "",
].join("\n");

const SCAN = [
  "Dear Ana,",
  "",
  "Thank you for the quick answer on the depot plan. We can confirm the crews and the",
  "trucks for the second week of May, and we will send the signed copy on Monday.",
  "",
  "Kind regards,",
  "Ben Ortiz",
  "~/;,_ .-= ~~",
  "b.ortiz@examp1e.c0m",
  "��q",
  "",
  "---",
  "",
].join("\n");
const SCAN_PAGE = [
  "Dear Ana,",
  "",
  "Thank you for the quick answer on the depot plan. We can confirm the crews and the trucks for the second week of May, and we will send the signed copy on Monday.",
  "",
  "Kind regards,",
  "Ben Ortiz",
  "b.ortiz@examp1e.c0m",
  "",
  "---",
  "",
  garbledLineCount(2),
  "",
].join("\n");

test("a long PDF converted by MarkItDown reads as paragraphs, with no page break shown, and names the tables it can't keep (cli §5.14.4)", () => {
  assert.equal(pdfDocumentMarkdown(LONG, "markitdown 0.1.8"), LONG_PAGE);
  assert.ok(!pdfDocumentMarkdown(LONG, "markitdown 0.1.8").includes("\f"));
});

test("MarkItDown's own text of a synthetic two-page PDF reads as four paragraphs and the table's lines, its page break gone", async () => {
  const converted = await readFile(join(import.meta.dirname, "fixtures", "pdf-document", "markitdown-depots.md"), "utf8");
  assert.equal(converted.split("\f").length, 2, "MarkItDown 0.1.8 separates the two pages with a form feed");
  assert.equal(pdfDocumentMarkdown(converted, "markitdown 0.1.8"), [
    MARKITDOWN_TABLES,
    "",
    "Harbor depot plan",
    "",
    "The pilot depots open in April and the crews move in after the safety checks are signed, so the first deliveries reach the north quay by the second week of May. The south depot follows once the council confirms the warranty on the water tap repair.",
    "",
    "Each crew keeps its own rota for the first month. The rota is shared with the depot leads every Friday, and a change after Friday waits for the next week unless a lead agrees to it.",
    "",
    "Depot   Crews   Opens",
    "North   4       April",
    "South   3       May",
    "",
    "The budget for the second phase is held until the warranty is confirmed, and the supplier expects that before the end of the quarter.",
    "",
  ].join("\n"));
});

test("a PDF read by the agent loses its page markers, keeps its table as a table, and keeps code as it is", () => {
  const page = pdfDocumentMarkdown(READ, "claude-read claude-opus-5-5");
  assert.equal(page, READ_PAGE);
  assert.ok(!page.includes(MARKITDOWN_TABLES));
});

test("a scan's garbled lines are left out and counted; short lines, a misread address and a rule stay", () => {
  assert.equal(pdfDocumentMarkdown(SCAN, "claude-read claude-opus-5-5"), SCAN_PAGE);
  assert.equal(garbledLineCount(1), "1 line the scan couldn't read is left out here; the brain keeps it.");
});

test("readable lines a garbled-line rule could mistake stay: dot leaders, numbers and short lines; only what the scan couldn't read is counted (cli §5.14.4 step 4)", () => {
  const text = [
    "Contents",
    "",
    "Introduction ................................ 3",
    "Methods ........................ 7",
    "Annex · · · · · · · · 12",
    "Terms ____________ 15",
    "",
    "(1,2)",
    "12",
    "12 / 3.5 %",
    "€ 1.250,00 (2026)",
    "",
    "?!",
    "",
    "~/;,_ .-= ~~",
    "",
  ].join("\n");
  assert.equal(pdfDocumentMarkdown(text, "claude-read claude-opus-5-5"), [
    "Contents",
    "",
    "Introduction ................................ 3",
    "Methods ........................ 7",
    "Annex · · · · · · · · 12",
    "Terms ____________ 15",
    "",
    "(1,2)",
    "12",
    "12 / 3.5 %",
    "€ 1.250,00 (2026)",
    "",
    "?!",
    "",
    garbledLineCount(1),
    "",
  ].join("\n"));
});

test("the count of lines left out ends the page, after its From the brain section", () => {
  const tail = "\n## From the brain\n\nThe depots open in April.\n";
  const page = pdfDocumentMarkdown(SCAN, "claude-read claude-opus-5-5", tail);
  assert.ok(page.endsWith(`The depots open in April.\n\n${garbledLineCount(2)}\n`), page);
  assert.equal(pdfDocumentMarkdown("Budget\n", "claude-read claude-opus-5-5", tail), `Budget\n${tail}`);
});

async function run(dir: string, args: string[], input?: unknown) {
  const extra: string[] = [];
  if (input !== undefined) {
    const file = join(dirname(dir), `input-${Math.random().toString(36).slice(2)}.json`);
    await writeFile(file, JSON.stringify(input));
    extra.push("--input", file);
  }
  return brain([...args, ...extra, "--brain", dir, "--now", NOW, "--json"]);
}

async function keptPdf(context: TestContext, body: string, converter: string, fileName = "ops-plan.pdf") {
  const dir = await fixtureCopy(context);
  const set = await brain(["config", "set", "notion.databases.documents", JSON.stringify(DOCUMENTS_DB), "--brain", dir, "--json"]);
  assert.equal(set.code, 0, set.stdout);
  const created = await run(dir, ["note", "new"], { notes: [
    { type: "source", id: "src-5a4a3a2a", title: fileName, file_date: "2026-12-16", frontmatter: { source_key: `file:${sha(body)}`, kind: "document", file_name: fileName, converter, summary: "The depot plan." }, body },
    { type: "reference", title: "Ops plan (whole)", frontmatter: { summary: "The depot plan, whole.", origin: "whole", area: AREA, sources: ["src-5a4a3a2a"] }, body },
  ] });
  assert.equal(created.code, 0, created.stdout);
  const [source, document] = created.json.data.created as Array<{ id: string; path: string }>;
  return { dir, source: source!, document: document! };
}
const itemOf = async (dir: string, id: string, args = ["--ids", id]) => ((await run(dir, ["sync", "render", ...args])).json.data.items as Array<{ id: string; action: string; body: string | null; published: Record<string, unknown> }>).find((item) => item.id === id);

test("render sends a new Document kept from a PDF as a document, and the files and the citations stay as they were", async (context) => {
  const { dir, source, document } = await keptPdf(context, READ, "claude-read claude-opus-5-5");
  const files = await Promise.all([source.path, document.path].map((path) => readFile(join(dir, path), "utf8")));
  const item = await itemOf(dir, document.id);
  assert.equal(item?.action, "create");
  assert.equal(item?.body, READ_PAGE);
  assert.equal(item?.published["@content"], sha(READ_PAGE));
  assert.deepEqual(await Promise.all([source.path, document.path].map((path) => readFile(join(dir, path), "utf8"))), files);
  assert.ok(parseFrontmatter(files[0]!).body.includes("<!-- page 2 -->"), "the source keeps its markers");
  const cite = (quote: string) => ({ type: "decision", title: `Depots ${quote.length}`, frontmatter: { summary: "s", date: "2026-12-17", assessment: "accepted", sources: [source.id] }, body: `"${quote}"\n` });
  const cited = await run(dir, ["note", "new", "--dry-run"], { notes: [cite("signed, so the first deliveries reach the north quay"), cite("the depots close in June")] });
  assert.equal(cited.code, 0, cited.stdout);
  const warned = (cited.json.warnings as Array<{ code: string; message?: string }>).filter((warning) => warning.code === "QUOTE_NOT_IN_PASSAGE");
  assert.equal(warned.length, 1, JSON.stringify(cited.json.warnings));
});

test("a Document published before keeps its page until its text changes, then gets the new form; a file that isn't a PDF renders as before", async (context) => {
  const { dir, document } = await keptPdf(context, LONG, "markitdown 0.1.8");
  const first = await itemOf(dir, document.id);
  const before = sha(`\n${LONG}`);
  const recorded = await run(dir, ["sync", "record"], { records: [{ id: document.id, notion: PAGE, synced_at: NOW, published: { ...first!.published, "@content": before } }] });
  assert.equal(recorded.code, 0, recorded.stdout);
  const quiet = await itemOf(dir, document.id, ["--changed"]);
  assert.ok(quiet === undefined || quiet.body === null, JSON.stringify(quiet));
  const path = join(dir, document.path);
  const file = parseFrontmatter(await readFile(path, "utf8"));
  file.body = `${file.body}\nThe south depot opens a week later.\n`;
  await writeFile(path, serializeFrontmatter(file));
  const refreshed = await itemOf(dir, document.id, ["--changed"]);
  assert.equal(refreshed?.body, `${LONG_PAGE}\nThe south depot opens a week later.\n`);

  const word = await keptPdf(context, LONG, "markitdown 0.1.8", "ops-plan.docx");
  assert.equal((await itemOf(word.dir, word.document.id))?.body?.replace(/^\n/, ""), LONG);
});
