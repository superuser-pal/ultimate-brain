import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import type { Note } from "../src/lib/notes.ts";
import { citedTextFindings } from "../src/lib/quote-check.ts";
import { claimedFigures, figuresIn, holdsDay, holdsNumber } from "../src/lib/figures.ts";
import { passageHash } from "../src/lib/selection.ts";
import { brain, fixtureCopy } from "./helpers.ts";

const RULE = "quote-not-in-passage";
const INPUT = "11111111-2222-4333-8444-555555555555";
const SPOKEN = "Carlos said: we drop the old login — completely — in *March*, and we do not wait for the vendor.";
const FIGURES = "The budget is 95.000,50 € and it grew 12 %. Go-live is on 14 November 2026, after three weeks of tests with 4200 users.";

interface Issue { rule: string; severity: string; path: string; line: number; id: string; message: string }

const ref = (n: number, text: string, id = "src-qc1a3b4c"): string => `^[${id}#¶${n}:${passageHash(text)}]`;

function extract(id: string, version: number, paragraphs: Array<[number, string]>, replaces?: string): string {
  const body = paragraphs.map(([n, text]) => `<!-- passage ¶${n} item s1 -->\n${text}\n`).join("\n");
  const passages = paragraphs.map(([n, text]) => `  - n: ${n}\n    hash: "${passageHash(text)}"\n    items: [s1]\n`).join("");
  return `---\nid: ${id}\ntype: source\ntitle: Login call\nsource_key: notion:${INPUT}\nkind: minutes\nextract: true\nextract_of: ${INPUT}\nextract_version: ${version}\n${replaces === undefined ? "" : `replaces: ${replaces}\n`}transcript_hash: ${"a".repeat(64)}\nselection: []\npassages:\n${passages}content_hash: sha256:${createHash("sha256").update(body).digest("hex")}\ncaptured: 2026-12-10T10:00:00Z\ncreated: 2026-12-10\nupdated: 2026-12-10\n---\n${body}`;
}

async function world(context: TestContext, paragraphs: Array<[number, string]> = [[1, SPOKEN], [2, FIGURES]]): Promise<string> {
  const dir = await fixtureCopy(context);
  await writeFile(join(dir, "sources/notion/2026-12-10-login-call.md"), extract("src-qc1a3b4c", 1, paragraphs));
  return dir;
}

async function putNote(dir: string, body: string, { sources = "[src-qc1a3b4c]", extra = "" } = {}): Promise<string> {
  const path = "knowledge/decisions/2026-12-10-drop-the-old-login.md";
  await writeFile(join(dir, path), `---\nid: dec-qc5d6e7f\ntype: decision\ntitle: Drop the old login\nsummary: The old login goes.\nlifecycle: draft\ndate: 2026-12-10\nassessment: accepted\nsources: ${sources}\n${extra}created: 2026-12-10\nupdated: 2026-12-10\n---\n${body}\n`);
  return path;
}

async function found(dir: string, path: string): Promise<Issue[]> {
  const run = await brain(["lint", path, "--brain", dir, "--json"]);
  return (run.json.data.issues as Issue[]).filter((issue) => issue.rule === RULE);
}

async function messages(dir: string, body: string, options?: Parameters<typeof putNote>[2]): Promise<string[]> {
  return (await found(dir, await putNote(dir, body, options))).map((issue) => issue.message);
}

const REF_1 = ref(1, SPOKEN).slice(2, -1);
const REF_2 = ref(2, FIGURES).slice(2, -1);

async function inputWithNoParagraphs(dir: string, text: string): Promise<void> {
  await mkdir(join(dir, "sources/text"), { recursive: true });
  await writeFile(join(dir, "sources/text/2026-12-09-vendor-mail.md"), `---\nid: src-qc8g9h0j\ntype: source\ntitle: Vendor mail about the login\nsource_key: url:https://example.com/vendor-mail\nkind: document\ncontent_hash: sha256:${createHash("sha256").update(text).digest("hex")}\ncaptured: 2026-12-09T10:00:00Z\ncreated: 2026-12-09\nupdated: 2026-12-09\n---\n${text}`);
}

async function json(dir: string, value: unknown): Promise<string> {
  const file = join(dir, "..", `quote-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify(value));
  return file;
}

test("a quote that matches gives no finding, whatever its case, spacing, marks and dashes", async (context) => {
  const dir = await world(context);
  for (const quote of ['"We drop the old login - completely - in March,"', "“we  drop the OLD login”", "«do not wait for the vendor»", "„we drop the old login“"]) {
    assert.deepEqual(await messages(dir, `Carlos: ${quote}. ${ref(1, SPOKEN)}`), [], quote);
  }
});

test("a quote with a changed word is a warning that names the note, the line and the reference only", async (context) => {
  const dir = await world(context);
  const path = await putNote(dir, `## Decision\n\nCarlos: "we drop the old login in zebra". ${ref(1, SPOKEN)}`);
  const issues = await found(dir, path);
  assert.deepEqual(issues.map(({ severity, path: at, id, message }) => ({ severity, at, id, message })), [{ severity: "warning", at: path, id: "dec-qc5d6e7f", message: `a quote on this line is not in ${REF_1}` }]);
  const lines = (await readFile(join(dir, path), "utf8")).split("\n");
  assert.match(lines[issues[0]!.line - 1]!, /zebra/);
});

test("a quote is matched by whole words", async (context) => {
  const dir = await world(context);
  assert.deepEqual(await messages(dir, `"we drop the old log" ${ref(1, SPOKEN)}`), [`a quote on this line is not in ${REF_1}`]);
});

test("a cut quote is checked piece by piece, in order, and a dropped negation is no finding", async (context) => {
  const dir = await world(context);
  assert.deepEqual(await messages(dir, `"we drop the old login … in March" ${ref(1, SPOKEN)}`), []);
  assert.deepEqual(await messages(dir, `"we do [...] wait for the vendor" ${ref(1, SPOKEN)}`), []);
  assert.deepEqual(await messages(dir, `"in March ... we drop the old login" ${ref(1, SPOKEN)}`), [`a quote on this line is not in ${REF_1}`]);
});

test("a two-word quoted title, a linked title, an inch mark and code are not quotes to check", async (context) => {
  const dir = await world(context);
  for (const text of ['The "Login Zebra" plan', '"[Use Supabase for our auth](2026-12-03-use-supabase-for-auth.md)" stays', 'A 24" screen beside the new blue 27" one', 'Run `echo "one two three four"` first']) {
    assert.deepEqual(await messages(dir, `${text}. ${ref(1, SPOKEN)}`), [], text);
  }
});

test("with several references one passage that holds the quote is enough", async (context) => {
  const dir = await world(context);
  assert.deepEqual(await messages(dir, `"we drop the old login" ${ref(2, FIGURES)} ${ref(1, SPOKEN)}`), []);
});

test("a reference that can't be read exactly is passage-ref's, and gives no finding here", async (context) => {
  const dir = await world(context);
  for (const marker of ["^[src-qc1a3b4c#¶1:00000000]", "^[src-qc1a3b4c#¶9:00000000]", "^[src-7w3c9k5m#¶1:00000000]"]) {
    assert.deepEqual(await messages(dir, `"never said by anyone here" ${marker}`), [], marker);
  }
});

test("an amount in another digit grouping, a date in another form and the same percentage give no finding", async (context) => {
  const dir = await world(context);
  for (const text of ["Budget: EUR 95,000.50", "Budget: €95 000,50", "It grew 12%", "Go-live 2026-11-14", "Go-live November 14th, 2026", "Go-live el 14 de noviembre de 2026", "Go-live 14/11/2026", "Tests take 3 weeks", "4,200 users"]) {
    assert.deepEqual(await messages(dir, `${text} ${ref(2, FIGURES)}`), [], text);
  }
});

test("an amount, a percentage, a long number or a date that differs is a warning without its value", async (context) => {
  const dir = await world(context);
  for (const [text, kind] of [["Budget: 96,000.50 EUR", "number"], ["Budget: 95,000.50 USD", "number"], ["It grew 13 percent", "number"], ["4300 users", "number"], ["Go-live 2026-11-15", "date"], ["Go-live 14 October 2026", "date"]]) {
    assert.deepEqual(await messages(dir, `${text} ${ref(2, FIGURES)}`), [`a ${kind} on this line is not in ${REF_2}`], text);
  }
});

test("a sum with the inferred mark is skipped, and so is the as-of stamp", async (context) => {
  const dir = await world(context);
  assert.deepEqual(await messages(dir, `The total is 190,001 EUR. ${ref(2, FIGURES)} ^[inferred]`), []);
  assert.deepEqual(await messages(dir, `It grew 12% (as of 2026-12-12). ${ref(2, FIGURES)}`), []);
});

test("a resolved date mention is compared by its day, as text or as the old tag", async (context) => {
  for (const mention of ["2026-11-14T10:30:00.000+01:00", '<mention-date start="2026-11-14" startTime="10:30" timeZone="Etc/GMT-1"/>', '<mention-date start="2026-11-13" end="2026-11-14"/>', "2026-11-13 → 2026-11-14"]) {
    const text = `The call is on ${mention} at the office.`;
    const dir = await world(context, [[1, text]]);
    assert.deepEqual(await messages(dir, `The call is on 14 November 2026. ${ref(1, text)}`), [], mention);
    assert.equal((await messages(dir, `The call is on 16 November 2026. ${ref(1, text)}`)).length, 1, mention);
  }
});

test("the input's own title and date are part of it", async (context) => {
  const dir = await world(context);
  assert.deepEqual(await messages(dir, `Agreed on 10 December 2026 in 2026. ${ref(1, SPOKEN)}`), []);
});

test("an input with no paragraph identities is read whole for a line with no reference", async (context) => {
  const dir = await world(context);
  await inputWithNoParagraphs(dir, "Hello,\n\n> we close the old API in May\n\nThe fee is 1,200 EUR.\n");
  const sources = "[src-qc8g9h0j]";
  assert.deepEqual(await messages(dir, 'They wrote "we close the old API in May", on 9 December 2026, for €1.200.', { sources }), []);
  assert.deepEqual(await messages(dir, 'Their "vendor mail about the login" is clear.', { sources }), []);
  assert.deepEqual(await messages(dir, 'They wrote "we close the old API in June", for 1,300 EUR, by 2026-12-30.', { sources }),
    ["date", "number", "quote"].map((kind) => `a ${kind} on this line is not in src-qc8g9h0j, which this note cites`));
});

test("a meeting in sources leads to its minutes, its date and its attendees", async (context) => {
  const dir = await world(context);
  const options = { sources: "[mtg-8c4n2p7w]" };
  assert.deepEqual(await messages(dir, "Agreed on 3 December 2026.", options), []);
  assert.deepEqual(await messages(dir, "Agreed on 4 December 2026.", options), ["a date on this line is not in mtg-8c4n2p7w, which this note cites"]);
});

test("a line with no reference is not compared when its inputs can't all be read, or it isn't the input's statement", async (context) => {
  const dir = await world(context);
  await inputWithNoParagraphs(dir, "Nothing to see.\n");
  const wrong = 'It is "seven words that nobody ever said", 9,999 EUR.';
  for (const sources of ["[src-qc8g9h0j, src-qc1a3b4c]", "[src-qc8g9h0j, dec-7k2m9q4x]", "[src-qc8g9h0j, src-00000000]"]) assert.deepEqual(await messages(dir, wrong, { sources }), [], sources);
  const sources = "[src-qc8g9h0j]";
  assert.equal((await messages(dir, wrong, { sources })).length, 2);
  for (const body of [`## ${wrong}`, `${wrong} ^[ambiguous]`, `${wrong} See [auth](2026-12-03-use-supabase-for-auth.md).`, `${wrong}\nSource: user-correction:prp-4n8c2w7t`, `\`\`\`\n${wrong}\n\`\`\``, `<!-- ${wrong} -->`]) {
    assert.deepEqual(await messages(dir, body, { sources }), [], body);
  }
  await writeFile(join(dir, "sources/text/2026-12-09-vendor-mail.md"), `${await readFile(join(dir, "sources/text/2026-12-09-vendor-mail.md"), "utf8")}Edited by hand.\n`);
  assert.deepEqual(await messages(dir, wrong, { sources }), []);
});

test("a kept-out passage gives one finding whether or not it holds the quote, and none for a number or a date", async (context) => {
  const dir = await world(context);
  await writeFile(join(dir, "sources/notion/2026-12-11-login-call.md"), extract("src-qc2a3b4c", 2, [[2, FIGURES]], "src-qc1a3b4c"));
  await mkdir(join(dir, "_suppressions"), { recursive: true });
  const record = join(dir, "_suppressions", `${INPUT}.json`);
  await writeFile(record, JSON.stringify({ input: INPUT, records: [{ version: 2, passages: [{ extract_of: INPUT, transcript_hash: "a".repeat(64), n: 1 }], full_copies: [], status: "active" }] }));
  const held = await messages(dir, `"we drop the old login" ${ref(1, SPOKEN)}`);
  const guessed = await messages(dir, `"we drop the old zebra" ${ref(1, SPOKEN)}`);
  assert.deepEqual(held, [`a quote on this line was not compared: ${REF_1} is kept out of the brain`]);
  assert.deepEqual(guessed, held);
  assert.deepEqual(await messages(dir, `It costs 7,777 EUR on 2026-01-01. ${ref(1, SPOKEN)}`), []);
  assert.deepEqual(await messages(dir, `It grew 13%. ${ref(2, FIGURES)}`), [`a number on this line is not in ${REF_2}`]);
  await writeFile(record, "{");
  assert.deepEqual(await messages(dir, `"we drop the old zebra" ${ref(1, SPOKEN)}`), []);
});

async function keepOutFirstPassage(dir: string): Promise<void> {
  await writeFile(join(dir, "sources/notion/2026-12-11-login-call.md"), extract("src-qc2a3b4c", 2, [[2, FIGURES]], "src-qc1a3b4c"));
  await mkdir(join(dir, "_suppressions"), { recursive: true });
  await writeFile(join(dir, "_suppressions", `${INPUT}.json`), JSON.stringify({ input: INPUT, records: [{ version: 2, passages: [{ extract_of: INPUT, transcript_hash: "a".repeat(64), n: 1 }], full_copies: [], status: "active" }] }));
}

test("the title and date of a restricted meeting don't count on a line with a reference", async (context) => {
  const dir = await world(context);
  await writeFile(join(dir, "knowledge/meetings/2026-12-08-quiet-plan.md"), `---\nid: mtg-qc3k4m5n\ntype: meeting\ntitle: Quiet plan for zebras\nsummary: A call.\nlifecycle: draft\ndate: 2026-12-08\nattendees: []\nsource: src-qc1a3b4c\nsources: [src-qc1a3b4c]\ncreated: 2026-12-08\nupdated: 2026-12-08\n---\nThe old login goes. ${ref(1, SPOKEN)}\n\nIt grew. ${ref(2, FIGURES)}\n`);
  const line = `"Quiet plan for zebras", on 8 December 2026. ${ref(2, FIGURES)}`;
  const options = { sources: "[src-qc1a3b4c, mtg-qc3k4m5n]" };
  assert.deepEqual(await messages(dir, line, options), []);
  await keepOutFirstPassage(dir);
  assert.deepEqual(await messages(dir, line, options), [`a date on this line is not in ${REF_2}`, `a quote on this line is not in ${REF_2}`]);
});

test("a meeting's line with no reference is not compared while one of its attendees is restricted", async (context) => {
  const dir = await world(context);
  await inputWithNoParagraphs(dir, "Nothing to see.\n");
  await writeFile(join(dir, "knowledge/people/dana-zebra.md"), `---\nid: per-qc6p7q8r\ntype: person\ntitle: Dana Zebra\nsummary: A guest.\nlifecycle: draft\naliases: [Dana of the North]\nsources: [src-qc1a3b4c]\ncreated: 2026-12-08\nupdated: 2026-12-08\n---\nThey drop the login. ${ref(1, SPOKEN)}\n\nIt grew. ${ref(2, FIGURES)}\n`);
  const path = "knowledge/meetings/2026-12-09-vendor-call.md";
  const meeting = (quote: string): Promise<void> => writeFile(join(dir, path), `---\nid: mtg-qc9s0t1v\ntype: meeting\ntitle: Vendor call\nsummary: A call.\nlifecycle: draft\ndate: 2026-12-09\nattendees: [per-qc6p7q8r]\nsource: src-qc8g9h0j\nsources: [src-qc8g9h0j]\ncreated: 2026-12-09\nupdated: 2026-12-09\n---\nWith "${quote}".\n`);
  await meeting("Dana of the North");
  assert.deepEqual(await found(dir, path), []);
  await meeting("Dana of the South");
  assert.equal((await found(dir, path)).length, 1);
  await keepOutFirstPassage(dir);
  for (const quote of ["Dana of the North", "Dana of the South"]) {
    await meeting(quote);
    assert.deepEqual(await found(dir, path), [], quote);
  }
});

function findingsOn(line: string): string[] {
  const body = "Nothing to see.\n";
  const source = { id: "src-qc8g9h0j", type: "source", path: "sources/text/2026-12-09-mail.md", attributes: { title: "Mail", content_hash: `sha256:${createHash("sha256").update(body).digest("hex")}` }, body, raw: body } as unknown as Note;
  const note = { id: "ref-qc2w3x4y", type: "reference", path: "knowledge/references/line.md", attributes: { origin: "learned", sources: [source.id] }, body: `${line}\n`, raw: "" } as unknown as Note;
  return citedTextFindings("/no-such-brain", [source, note]).map((finding) => finding.kind);
}

test("a long unbroken line costs about what the same length of words does", () => {
  const cost = (filler: string): number => Math.min(...[1, 2, 3].map(() => {
    const start = process.cpuUsage();
    assert.deepEqual(findingsOn(`${filler} 9,999 EUR`), ["number"]);
    const { user, system } = process.cpuUsage(start);
    return Math.max(user + system, 1000);
  }));
  const size = 60_000;
  const words = cost("abcd ".repeat(size / 5));
  for (const run of ["a", "aB3+", "a.", "a-"]) assert.ok(cost(run.repeat(size / run.length)) < words * 50, run);
});

test("a URL is not read for numbers, and the text before it is", () => {
  assert.deepEqual(findingsOn("See https://example.com/9999 and (https://example.com/2026-01-01)"), []);
  assert.deepEqual(findingsOn("9999-https://example.com/a"), ["number"]);
});

test("an excluded input with no paragraph identities is never compared", async (context) => {
  const dir = await world(context);
  await inputWithNoParagraphs(dir, "The fee is 1,200 EUR.\n");
  await mkdir(join(dir, "_suppressions"), { recursive: true });
  const path = join(dir, "sources/text/2026-12-09-vendor-mail.md");
  await writeFile(path, (await readFile(path, "utf8")).replace("url:https://example.com/vendor-mail", `notion:${INPUT}`));
  assert.equal((await messages(dir, "It costs 1,300 EUR.", { sources: "[src-qc8g9h0j]" })).length, 1);
  await writeFile(join(dir, "_suppressions", `${INPUT}.json`), JSON.stringify({ input: INPUT, records: [{ version: 1, passages: [], full_copies: ["src-qc8g9h0j"], status: "active" }] }));
  for (const amount of ["1,200", "1,300"]) assert.deepEqual(await messages(dir, `It costs ${amount} EUR.`, { sources: "[src-qc8g9h0j]" }), [], amount);
});

test("no finding holds the quote, the value or the passage", async (context) => {
  const dir = await world(context);
  const path = await putNote(dir, `"we drop the purple login", 96,123 EUR, 2026-11-15. ${ref(1, SPOKEN)} ${ref(2, FIGURES)}`);
  const issues = await found(dir, path);
  assert.equal(issues.length, 3);
  const said = issues.map((issue) => issue.message).join("\n");
  for (const text of ["purple", "login", "96", "EUR", "2026", "vendor", "budget", "Carlos"]) assert.ok(!said.includes(text), text);
});

test("note new refuses a new draft with a wrong quote, whole batch, and says only the line and the reference", async (context) => {
  const dir = await world(context);
  const item = (title: string, body: string) => ({ type: "decision", title, frontmatter: { summary: "s", date: "2026-12-10", assessment: "accepted", sources: ["src-qc1a3b4c"] }, body });
  const good = item("Good quote", `"we drop the old login" ${ref(1, SPOKEN)}`);
  const bad = item("Bad quote", `## Decision\n\nCarlos: "we drop the purple login". ${ref(1, SPOKEN)}`);
  const refused = await brain(["note", "new", "--input", await json(dir, { notes: [good, bad] }), "--brain", dir, "--json"]);
  assert.equal(refused.json.error.code, "INPUT_INVALID");
  assert.deepEqual(refused.json.error.details, [{ pointer: "/notes/1/body", message: `${RULE}: line 3 of the body: a quote is not in ${REF_1}` }]);
  assert.ok(!refused.stdout.includes("purple"));
  await assert.rejects(readFile(join(dir, "knowledge/decisions/2026-12-10-good-quote.md")));
  const written = await brain(["note", "new", "--input", await json(dir, { notes: [good] }), "--brain", dir, "--json"]);
  assert.equal(written.code, 0, written.stdout);
});

test("a batch with an empty capture and a wrong quote is refused for each, with its own pointer and message", async (context) => {
  const dir = await world(context);
  const capture = { type: "source", title: "Untitled", file_date: "2026-12-10", frontmatter: { source_key: "notion:22222222-3333-4444-8555-666666666666", kind: "capture" }, body: "" };
  const draft = { type: "decision", title: "Bad quote", frontmatter: { summary: "s", date: "2026-12-10", assessment: "accepted", sources: ["src-qc1a3b4c"] }, body: `"we drop the purple login" ${ref(1, SPOKEN)}` };
  const refusal = async (notes: unknown[]): Promise<Array<{ pointer: string; message: string }>> => {
    const run = await brain(["note", "new", "--input", await json(dir, { notes }), "--brain", dir, "--json"]);
    assert.equal(run.json.error.code, "INPUT_INVALID", run.stdout);
    await assert.rejects(readFile(join(dir, "knowledge/decisions/2026-12-10-bad-quote.md")));
    return run.json.error.details;
  };
  const first = await refusal([draft, capture]);
  assert.deepEqual(first.map(({ pointer }) => pointer), ["/notes/1/body"]);
  assert.match(first[0]!.message, /^EMPTY_CAPTURE: /);
  const filled = await refusal([draft, { ...capture, body: "Call the vendor.\n" }]);
  assert.deepEqual(filled, [{ pointer: "/notes/0/body", message: `${RULE}: line 1 of the body: a quote is not in ${REF_1}` }]);
});

test("note new writes a draft with a wrong number, or a wrong quote on a line with no reference, and warns", async (context) => {
  const dir = await world(context);
  await inputWithNoParagraphs(dir, "Nothing to see.\n");
  const item = (title: string, source: string, body: string) => ({ type: "decision", title, frontmatter: { summary: "s", date: "2026-12-10", assessment: "accepted", sources: [source] }, body });
  const run = await brain(["note", "new", "--input", await json(dir, { notes: [item("Wrong number", "src-qc1a3b4c", `It grew 13%. ${ref(2, FIGURES)}`), item("No reference", "src-qc8g9h0j", '"nobody ever said this"')] }), "--brain", dir, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  assert.equal((run.json.warnings as Array<{ code: string }>).filter((warning) => warning.code === "QUOTE_NOT_IN_PASSAGE").length, 2);
});

const same = (claim: string, text: string): boolean => {
  const claimed = claimedFigures(claim);
  const figures = figuresIn(text);
  assert.ok(claimed.numbers.length + claimed.days.length > 0, `${claim} is checked`);
  return claimed.numbers.every((figure) => holdsNumber(figures, figure)) && claimed.days.every((readings) => holdsDay(figures, readings));
};

test("figures: written forms that are the same value", () => {
  for (const [claim, text] of [
    ["80k EUR", "80.000 €"], ["€1.5M", "1,500,000 euros"], ["2 million euros", "2M€"], ["1.234 km", "1234 km"], ["$4,000", "USD 4000"], ["1,00,000 INR", "₹100000"],
    ["5%", "between 5-10%"], ["90 minutes", "90 min"], ["1 week", "a week"], ["5000 people", "five thousand people"], ["95 000 EUR", "EUR95000"],
    ["14 Nov 2026", "14. November 2026"], ["2026-11-14", "14 novembre 2026"], ["2026-11-14", "on the 14th of November"], ["14 November 2026", "14–16 November 2026"], ["3/4/2026", "April 3, 2026"], ["3/4/2026", "March 4, 2026"],
    ["2026-11-14", "14/11/26"], ["in 2025", "2025,2026"],
  ] as const) assert.ok(same(claim, text), `${claim} = ${text}`);
});

test("figures: values that differ", () => {
  for (const [claim, text] of [
    ["95 EUR", "95,000 EUR"], ["80k EUR", "90k EUR"], ["80 mil euros", "90 mil euros"], ["12 weeks", "12 months"], ["1,5 %", "15 %"], ["5 million", "6 million"],
    ["2026-11-14", "2026-11-04"], ["14 November 2026", "14 November 2027"], ["14 November 2026", "14 December"],
  ] as const) assert.ok(!same(claim, text), `${claim} ≠ ${text}`);
});

test("figures: small plain numbers, codes, times and versions are not checked", () => {
  for (const text of ["5 people", "CC-5170", "at 10:30", "version 0.20.0", "1080p", "Q4", "step 3", "the 3rd"]) {
    const claimed = claimedFigures(text);
    assert.equal(claimed.numbers.length + claimed.days.length, 0, text);
  }
});
