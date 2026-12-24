import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { passageHash } from "../src/lib/selection.ts";
import { excludableDecision } from "./exclusion-fixture.ts";
import { fixtureCopy } from "./helpers.ts";
import { ask, refused, turnSwitch } from "./mcp-world.ts";
import { brain } from "./pull-fixture.ts";

const NOW = "2026-12-10T09:00:00Z";
const DECISION = "knowledge/decisions/2026-12-03-use-supabase-for-auth.md";
const MARIA = "knowledge/people/maria-lopez.md";
const ACME = "knowledge/orgs/acme.md";
const DOCUMENTS = "d1000000-0000-4000-8000-000000000001";
const BODY = [
  "## Where it stands", "Auth moves to Supabase ([decision](../knowledge/decisions/2026-12-03-use-supabase-for-auth.md)).",
  "## Timeline", "- 3 Dec: auth chosen.",
  "## Decisions in force", "- [Use Supabase for auth](../knowledge/decisions/2026-12-03-use-supabase-for-auth.md)",
  "## Open questions and risks", "- None",
  "## People involved", "- [Maria López](../knowledge/people/maria-lopez.md)",
  "## Gaps", "- Nothing on pricing.",
].join("\n\n");
const PERSON = [
  "## Who", "Product manager at Acme ([Maria López](../knowledge/people/maria-lopez.md)).",
  "## Agreed", "- Auth moves to Supabase, 3 Dec ([decision](../knowledge/decisions/2026-12-03-use-supabase-for-auth.md)).",
  "## Open", "- None recorded.",
  "## What they said and when", "- 3 Dec: agreed the switch.",
  "## Last contact", "- 3 Dec.",
  "## Gaps", "- Little is recorded about her priorities.",
].join("\n\n");
const ORG = [
  "## Who", "Client ([Acme](../knowledge/orgs/acme.md)).",
  "## People involved", "- [Maria López](../knowledge/people/maria-lopez.md)",
  "## Agreed", "- Auth moves to Supabase, 3 Dec ([decision](../knowledge/decisions/2026-12-03-use-supabase-for-auth.md)).",
  "## Open", "- None recorded.",
  "## What they said and when", "- 3 Dec: agreed the switch.",
  "## Last contact", "- 3 Dec.",
  "## Gaps", "- Nothing on the contract.",
].join("\n\n");

async function run(dir: string, args: string[], input?: unknown) {
  const extra: string[] = [];
  if (input !== undefined) { const file = join(dir, "..", `in-${Math.random().toString(36).slice(2)}.json`); await writeFile(file, JSON.stringify(input)); extra.push("--input", file); }
  return brain([...args, ...extra, "--brain", dir, "--now", NOW, "--json"]);
}

async function edit(dir: string, path: string, change: (text: string) => string): Promise<void> {
  const file = join(dir, path);
  await writeFile(file, change(await readFile(file, "utf8")));
}

async function newReport(dir: string, input: Record<string, unknown> = {}): Promise<{ id: string; path: string }> {
  const created = await run(dir, ["report", "new"], { title: "Auth: where we stand", question: "Where does auth stand?", body: BODY, ...input });
  assert.equal(created.code, 0, created.stdout);
  return created.json.data;
}

async function freshness(dir: string) {
  const issues = (await run(dir, ["lint"])).json.data.issues.filter((issue: { rule: string }) => issue.rule.startsWith("report-stale") || issue.rule === "report-freshness-unknown");
  const status = (await run(dir, ["status"])).json.data.report_freshness;
  return { issues, status };
}

const read = async (dir: string, id: string) => (await run(dir, ["query", "--read", id])).json.data.notes[0];

test("report new records a fingerprint per cited note, and a fresh report has no label in lint, status or query (report §5.18.1)", async (context) => {
  const dir = await fixtureCopy(context);
  const { id, path } = await newReport(dir);
  const a = parseFrontmatter(await readFile(join(dir, path), "utf8")).attributes as Record<string, any>;
  assert.deepEqual(Object.keys(a.report_inputs).sort(), ["dec-7k2m9q4x", "per-3h8w2n6c"]);
  assert.deepEqual(Object.keys(a.report_inputs["dec-7k2m9q4x"]).sort(), ["facts", "supersession", "timeline"]);
  for (const hash of Object.values(a.report_inputs["dec-7k2m9q4x"])) assert.match(String(hash), /^sha256:[0-9a-f]{64}$/);
  const { issues, status } = await freshness(dir);
  assert.deepEqual(issues, []);
  assert.deepEqual(status, []);
  assert.deepEqual((await read(dir, id)).report_freshness, { status: "fresh" });
});

test("a typo fix in a cited decision's body, or a new updated date, leaves the report fresh", async (context) => {
  const dir = await fixtureCopy(context);
  const { id } = await newReport(dir);
  await edit(dir, DECISION, (text) => text.replace("Use Supabase for authentication", "Use Supabase for authentification").replace("updated: 2026-12-04", "updated: 2026-12-09"));
  assert.deepEqual((await freshness(dir)).issues, []);
  assert.deepEqual((await read(dir, id)).report_freshness, { status: "fresh" });
});

test("a change to a cited note's facts makes the report stale, named by id and group, never by the old value", async (context) => {
  const dir = await fixtureCopy(context);
  const { id } = await newReport(dir);
  await edit(dir, MARIA, (text) => text.replace(/role: [^\n]+\n/, "role: Head of Product\n"));
  const { issues, status } = await freshness(dir);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].rule, "report-stale");
  assert.equal(issues[0].severity, "warning");
  assert.equal(issues[0].message, "Stale: person per-3h8w2n6c has changed facts. Refresh this report.");
  assert.deepEqual(status, [{ id, status: "stale", message: issues[0].message }]);
  assert.deepEqual((await read(dir, id)).report_freshness, { status: "stale", message: issues[0].message });
  assert.ok(!issues[0].message.includes("Product manager"), "the prior value is never printed");
});

test("a cited decision that is then superseded makes the report stale, and it stays readable", async (context) => {
  const dir = await fixtureCopy(context);
  const { id } = await newReport(dir);
  await edit(dir, DECISION, (text) => text.replace("assessment: accepted", "assessment: superseded\nvalid_until: 2026-12-09").replace("relations:\n", "relations:\n  - type: superseded_by\n    target: dec-9z9z9z9z\n"));
  const note = await read(dir, id);
  assert.equal(note.status, "ok", "a stale report is never withheld");
  assert.equal(note.report_freshness.status, "stale");
  assert.equal(note.report_freshness.message, "Stale: decision dec-7k2m9q4x was superseded. Refresh this report.");
});

test("a refresh records the new evidence and clears the label", async (context) => {
  const dir = await fixtureCopy(context);
  const { id } = await newReport(dir);
  await edit(dir, MARIA, (text) => text.replace(/role: [^\n]+\n/, "role: Head of Product\n"));
  assert.equal((await freshness(dir)).issues.length, 1);
  const refreshed = await run(dir, ["report", "new"], { refresh: id, body: BODY });
  assert.equal(refreshed.code, 0, refreshed.stdout);
  assert.deepEqual((await freshness(dir)).issues, []);
});

test("a report made before 0.23.0, with no record, reads Can't tell; refresh to track.", async (context) => {
  const dir = await fixtureCopy(context);
  const { id, path } = await newReport(dir);
  await edit(dir, path, (text) => text.replace(/report_inputs:\n(?: {2}[^\n]*\n)+/, ""));
  const { issues, status } = await freshness(dir);
  assert.deepEqual(issues.map((issue: { rule: string; message: string }) => [issue.rule, issue.message]), [["report-freshness-unknown", "Can't tell; refresh to track."]]);
  assert.deepEqual(status, [{ id, status: "unknown", message: "Can't tell; refresh to track." }]);
  assert.equal((await read(dir, id)).status, "ok");
});

test("a withheld report is never only stale: it follows the withheld path, with no freshness label", async (context) => {
  const dir = await fixtureCopy(context);
  const { note, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e");
  const { id } = await newReport(dir, { body: BODY.replace("- Nothing on pricing.", `- Pricing ([call](../${note.path})).`) });
  await edit(dir, MARIA, (text) => text.replace(/role: [^\n]+\n/, "role: Head of Product\n"));
  assert.equal((await read(dir, id)).report_freshness.status, "stale");
  await exclude();
  const withheld = await read(dir, id);
  assert.equal(withheld.status, "withheld");
  assert.equal(withheld.report_freshness, undefined);
  const { issues, status } = await freshness(dir);
  assert.deepEqual(issues, []);
  assert.deepEqual(status, []);
});

test("a person report has the person sections, records its subject and tracks it; a wrong shape or a memory link is refused", async (context) => {
  const dir = await fixtureCopy(context);
  const wrong = await run(dir, ["report", "new"], { title: "Maria", question: "Everything about Maria", subject: "per-3h8w2n6c", body: BODY });
  assert.notEqual(wrong.code, 0);
  assert.equal(wrong.json.error.code, "INPUT_INVALID");
  assert.match(JSON.stringify(wrong.json.error), /Who, Agreed, Open, What they said and when, Last contact, Gaps/);
  const memory = await run(dir, ["report", "new"], { title: "Maria", question: "Everything about Maria", subject: "per-3h8w2n6c", body: PERSON.replace("- None recorded.", "- [API](../memories/2026/12/2026-12-04-acme-api-shares-the-production-database.md)") });
  assert.notEqual(memory.code, 0);
  assert.match(JSON.stringify(memory.json.error), /is a memory: a report cites knowledge notes, never a memory/);
  const { id, path } = await newReport(dir, { title: "Maria López", question: "Everything about Maria", subject: "per-3h8w2n6c", body: PERSON });
  const a = parseFrontmatter(await readFile(join(dir, path), "utf8")).attributes as Record<string, any>;
  assert.equal(a.subject, "per-3h8w2n6c");
  assert.ok(a.report_inputs["per-3h8w2n6c"]);
  const moved = await run(dir, ["report", "new"], { refresh: id, subject: "per-9t2c6m4a", body: PERSON });
  assert.notEqual(moved.code, 0);
  assert.match(JSON.stringify(moved.json.error), /keeps the report's subject/);
  const again = await run(dir, ["report", "new"], { refresh: id, body: PERSON.replace("3 Dec.", "3 Dec, at the sync.") });
  assert.equal(again.code, 0, again.stdout);
  assert.equal(parseFrontmatter(await readFile(join(dir, path), "utf8")).attributes.subject, "per-3h8w2n6c", "a refresh keeps the subject");
});

test("an organisation report has People involved after Who; an unknown subject is UNKNOWN_ID and one of another type INPUT_INVALID", async (context) => {
  const dir = await fixtureCopy(context);
  const { path } = await newReport(dir, { title: "Acme", question: "Everything about Acme", subject: "org-6d1f9z3k", body: ORG });
  assert.equal(parseFrontmatter(await readFile(join(dir, path), "utf8")).attributes.subject, "org-6d1f9z3k");
  const unknown = await run(dir, ["report", "new"], { title: "X", question: "X", subject: "org-0000zzzz", body: ORG });
  assert.equal(unknown.json.error.code, "UNKNOWN_ID");
  const person = await run(dir, ["report", "new"], { title: "X", question: "X", subject: "per-6d1f9z3k", body: PERSON });
  assert.equal(person.json.error.code, "UNKNOWN_ID");
  const typed = await run(dir, ["report", "new"], { title: "X", question: "X", subject: "dec-7k2m9q4x", body: PERSON });
  assert.equal(typed.json.error.code, "INPUT_INVALID");
});

test("a withheld subject is refused, and a report whose subject is later restricted is withheld whole", async (context) => {
  const dir = await fixtureCopy(context);
  const { exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e");
  await edit(dir, MARIA, (text) => `${text.trimEnd()}\n\nMentioned the price. ^[src-ex1a3b4c#¶2:${passageHash("Pricing was 95,000.")}]\n`);
  const unlinked = PERSON.replace("([Maria López](../knowledge/people/maria-lopez.md))", "(per the notes)");
  const { id } = await newReport(dir, { title: "Maria López", question: "Everything about Maria", subject: "per-3h8w2n6c", body: unlinked });
  assert.equal((await read(dir, id)).status, "ok");
  await exclude();
  const withheld = await read(dir, id);
  assert.equal(withheld.status, "withheld", "the subject is a dependency of the report");
  const refused = await run(dir, ["report", "new"], { title: "Maria again", question: "Everything about Maria", subject: "per-3h8w2n6c", body: unlinked });
  assert.equal(refused.json.error.code, "INPUT_INVALID");
  assert.match(JSON.stringify(refused.json.error), /per-3h8w2n6c is withheld/);
});

test("sync render puts the label above the report's body; a label-only change selects it and keeps Refresh asked", async (context) => {
  const dir = await fixtureCopy(context);
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.notion.databases.documents = DOCUMENTS;
  config.modules = { ...config.modules, documents: true, reports: true };
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const { id } = await newReport(dir);
  const first = (await run(dir, ["sync", "render", "--ids", id])).json.data.items[0];
  assert.ok(String(first.body).startsWith("## Where it stands"));
  const recorded = await run(dir, ["sync", "record"], { records: [{ id, notion: "e1000000-0000-4000-8000-000000000001", synced_at: NOW, published: first.published }] });
  assert.equal(recorded.code, 0, recorded.stdout);
  await edit(dir, MARIA, (text) => text.replace(/role: [^\n]+\n/, "role: Head of Product\n"));
  const changed = (await run(dir, ["sync", "render", "--changed"])).json.data.items.find((item: { id: string }) => item.id === id);
  assert.ok(changed !== undefined, "the label alone selects the report");
  assert.ok(String(changed.body).startsWith("Stale: person per-3h8w2n6c has changed facts. Refresh this report.\n\n## Where it stands"));
  assert.equal(changed.properties?.["Refresh asked"], undefined, "freshness alone doesn't clear Refresh asked");
});

test("the local server's read_note gives a report the same freshness as query --read: fresh, stale, unknown and withheld (CC-666)", async (context) => {
  const dir = await fixtureCopy(context);
  await turnSwitch(dir, "on");
  const { note, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e");
  const { id } = await newReport(dir);
  const { id: other, path: otherPath } = await newReport(dir, { title: "Pricing: where we stand", body: BODY.replace("- Nothing on pricing.", `- Pricing ([call](../${note.path})).`) });
  const same = async (report: string) => {
    const served = await ask(dir, "read_note", { note_id: report });
    assert.deepEqual(served.report_freshness, (await read(dir, report)).report_freshness);
    assert.equal(served.kind, "view");
    return served.report_freshness;
  };
  assert.deepEqual(await same(id), { status: "fresh" });
  await edit(dir, MARIA, (text) => text.replace(/role: [^\n]+\n/, "role: Head of Product\n"));
  assert.deepEqual(await same(id), { status: "stale", message: "Stale: person per-3h8w2n6c has changed facts. Refresh this report." });
  await edit(dir, otherPath, (text) => text.replace(/report_inputs:\n(?: {2}[^\n]*\n)+/, ""));
  assert.deepEqual(await same(other), { status: "unknown", message: "Can't tell; refresh to track." });
  await exclude();
  assert.equal((await read(dir, other)).status, "withheld");
  const refusal = await refused(dir, "read_note", { note_id: other });
  assert.equal(refusal.code, "NOTE_WITHHELD");
  assert.equal(refusal.reason, "not_eligible");
  assert.equal(refusal.report_freshness, undefined);
  const found = await ask(dir, "search_brain", { question: "where we stand" });
  assert.ok(!JSON.stringify(found).includes("vw-"), "search_brain never returns a report");
});

test("read_note withholds a report that rests on a note that stays on your computer (CC-666, eligibility.md §18)", async (context) => {
  const dir = await fixtureCopy(context);
  await turnSwitch(dir, "on");
  const { id } = await newReport(dir);
  assert.equal((await ask(dir, "read_note", { note_id: id })).report_freshness.status, "fresh");
  await edit(dir, MARIA, (text) => text.replace("lifecycle: ", "reach: local\nlifecycle: "));
  const refusal = await refused(dir, "read_note", { note_id: id });
  assert.equal(refusal.code, "NOTE_WITHHELD");
  assert.equal(refusal.reason, "not_eligible");
});
