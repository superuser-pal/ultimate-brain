import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { serializeNewFile } from "../src/lib/frontmatter.ts";
import { fixtureCopy } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

// `brain sync wording` (cli §5.14.11, CC-459): the accepted-wording candidates of cli §5.14.7, their recorded @notion_body and `since`, by id, so the
// skill never opens a note's or a report's file for them (eligibility.md §7, §10). Synthetic brain (tests/fixtures/brain-acme).

const PAGE_A = "e2000000-0000-4000-8000-000000000001";
const PAGE_B = "e2000000-0000-4000-8000-000000000002";
const PAGE_R = "e2000000-0000-4000-8000-000000000003";
const BASELINES = { "@content": "sha256:aa", "@notion_body": "sha256:bb", "@git_body": "sha256:cc" };
const REPORT_BODY = "## Where it stands\n\n- The kiln is booked for March.\n\n## Timeline\n\n- None\n\n## Decisions in force\n\n- None\n\n## Open questions and risks\n\n- None\n\n## People involved\n\n- None\n\n## Gaps\n\n- None\n";

async function put(dir: string, path: string, attributes: Record<string, unknown>, body: string): Promise<void> {
  await mkdir(join(dir, path, ".."), { recursive: true });
  await writeFile(join(dir, path), serializeNewFile(attributes as never, body));
}

const reference = (id: string, title: string, extra: Record<string, unknown>) => ({ id, type: "reference", title, summary: title, lifecycle: "draft", area: "area-2m7c4h8n", created: "2026-11-20", updated: "2026-11-30", ...extra });
const report = (id: string, title: string, extra: Record<string, unknown>) => ({ id, type: "view", title, view_kind: "report", area: "area-2m7c4h8n", question: title, generated_from: ["dec-7k2m9q4x"], generated_at: "2026-11-30T08:00:00Z", created: "2026-11-30", updated: "2026-11-30", ...extra });

/** Two published Documents (promoted, workflow), a published report, and a reference that is no candidate. */
async function published(dir: string): Promise<void> {
  await put(dir, "knowledge/references/kiln-booking-plan.md", reference("ref-4k8m2p6q", "Kiln booking plan", { origin: "promoted", promoted_from: "dec-7k2m9q4x", notion: PAGE_A, notion_published: BASELINES, last_synced: "2026-11-30T07:15:00Z" }), "## Why\n\nThe kiln is shared.\n");
  await put(dir, "knowledge/references/glaze-workflow-notes.md", reference("ref-7t3w9x5z", "Glaze workflow notes", { origin: "workflow", notion: PAGE_B, notion_published: BASELINES, last_synced: "2026-11-30T09:00:00Z" }), "Glaze on Tuesdays.\n");
  await put(dir, "knowledge/references/supplier-list.md", reference("ref-2b6d8f1h", "Supplier list", {}), "Clay from the north depot.\n");
  await put(dir, "reports/2026-11-30-where-the-kiln-stands.md", report("vw-5c9e3g7j", "Where the kiln stands", { notion: PAGE_R, notion_published: BASELINES, last_synced: "2026-11-30T08:00:30Z" }), REPORT_BODY);
}

async function setModules(dir: string, modules: Record<string, boolean>): Promise<void> {
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  config.modules = { domains: false, orgs: true, tasks: true, planning: true, ...modules };
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
}

async function wording(dir: string) {
  const run = await brain(["sync", "wording", "--brain", dir, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  assert.equal(run.json.ok, true);
  return { data: run.json.data, stdout: run.stdout };
}

/** Only ids, page ids, timestamps, recorded hashes and reason codes: the keys of cli §5.14.11, and none of a note's text. */
function holdsNoText(data: Record<string, unknown>, stdout: string, texts: string[]): void {
  assert.deepEqual(Object.keys(data).sort(), ["candidates", "no_since", "since"]);
  for (const item of data.candidates as Array<Record<string, unknown>>) assert.deepEqual(Object.keys(item).sort(), ["id", "kind", "notion_body", "page_id"]);
  for (const item of data.no_since as Array<Record<string, unknown>>) assert.deepEqual(Object.keys(item).sort(), ["id", "reason"]);
  for (const text of texts) assert.equal(stdout.includes(text), false, `the output holds "${text}"`);
}

test("with Documents and Reports on: every candidate by id, and since is the earliest last_synced minus 2 minutes", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  await setModules(dir, { documents: true, reports: true });
  const { data, stdout } = await wording(dir);
  assert.deepEqual(data.candidates, [
    { id: "ref-4k8m2p6q", kind: "document", page_id: PAGE_A, notion_body: "sha256:bb" },
    { id: "ref-7t3w9x5z", kind: "document", page_id: PAGE_B, notion_body: "sha256:bb" },
    { id: "vw-5c9e3g7j", kind: "report", page_id: PAGE_R, notion_body: "sha256:bb" },
  ]);
  assert.deepEqual(data.no_since, []);
  // 07:15:00 is the earliest; Notion rounds edit times down to the minute (cli §5.14.7).
  assert.equal(data.since, "2026-11-30T07:13:00Z");
  holdsNoText(data, stdout, ["Kiln booking plan", "The kiln is shared", "Glaze on Tuesdays", "Where the kiln stands", "booked for March", "Supplier list"]);
  const human = await brain(["sync", "wording", "--brain", dir]);
  assert.equal(human.code, 0, human.stdout);
  assert.equal(human.stdout, `since 2026-11-30T07:13:00Z\nref-4k8m2p6q document ${PAGE_A}\nref-7t3w9x5z document ${PAGE_B}\nvw-5c9e3g7j report ${PAGE_R}\n`);
});

test("with Reports off a report is no candidate, and since comes from the Documents alone", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  await put(dir, "reports/2026-11-29-an-older-report.md", report("vw-6n2r8s4v", "An older report", { notion: "e2000000-0000-4000-8000-000000000004", notion_published: BASELINES, last_synced: "2026-11-29T06:00:00Z" }), REPORT_BODY);
  await setModules(dir, { documents: true, reports: false });
  const { data } = await wording(dir);
  assert.deepEqual(data.candidates.map((item: { id: string }) => item.id), ["ref-4k8m2p6q", "ref-7t3w9x5z"]);
  assert.equal(data.since, "2026-11-30T07:13:00Z");
});

test("with Documents off it is MODULE_OFF, and Reports on alone counts as off", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  for (const modules of [{ documents: false, reports: false }, { documents: false, reports: true }]) {
    await setModules(dir, modules);
    const run = await brain(["sync", "wording", "--brain", dir, "--json"]);
    assert.notEqual(run.code, 0, JSON.stringify(modules));
    assert.equal(run.json.error.code, "MODULE_OFF");
  }
});

test("a candidate with no last_synced leaves no since: a never-published Document, and a date that is no timestamp", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  await put(dir, "knowledge/references/studio-handbook.md", reference("ref-3a5b7c9d", "Studio handbook", { origin: "promoted", promoted_from: "dec-7k2m9q4x" }), "Doors open at nine.\n");
  await put(dir, "knowledge/references/firing-log.md", reference("ref-9h2j4k6m", "Firing log", { origin: "promoted", promoted_from: "dec-7k2m9q4x", notion: "e2000000-0000-4000-8000-000000000005", notion_published: BASELINES, last_synced: "2026-11-30" }), "Cone six.\n");
  const { data, stdout } = await wording(dir);
  assert.equal(data.since, null);
  assert.deepEqual(data.no_since, [{ id: "ref-3a5b7c9d", reason: "no_last_synced" }, { id: "ref-9h2j4k6m", reason: "no_last_synced" }]);
  assert.deepEqual(data.candidates.find((item: { id: string }) => item.id === "ref-3a5b7c9d"), { id: "ref-3a5b7c9d", kind: "document", page_id: null, notion_body: null });
  holdsNoText(data, stdout, ["Studio handbook", "Doors open at nine", "Firing log", "Cone six"]);
  const human = await brain(["sync", "wording", "--brain", dir]);
  assert.match(human.stdout, /^no since: 2 candidates without a baseline\n/);
  assert.match(human.stdout, /\nref-3a5b7c9d document -\n/);
});

test("a candidate with no baseline leaves no since: a missing @notion_body, a null one, and no notion_published at all", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  const synced = "2026-11-30T10:00:00Z";
  await put(dir, "knowledge/references/a.md", reference("ref-5m7n9p2q", "A", { origin: "promoted", promoted_from: "dec-7k2m9q4x", notion: "e2000000-0000-4000-8000-000000000006", notion_published: { "@content": "sha256:aa", "@git_body": "sha256:cc" }, last_synced: synced }), "A.\n");
  await put(dir, "knowledge/references/b.md", reference("ref-6p8q2r4s", "B", { origin: "promoted", promoted_from: "dec-7k2m9q4x", notion: "e2000000-0000-4000-8000-000000000007", notion_published: { ...BASELINES, "@notion_body": null }, last_synced: synced }), "B.\n");
  await put(dir, "reports/2026-11-28-c.md", report("vw-7q9r3s5t", "C", { notion: "e2000000-0000-4000-8000-000000000008", last_synced: synced }), REPORT_BODY);
  const { data } = await wording(dir);
  assert.equal(data.since, null);
  assert.deepEqual(data.no_since, [{ id: "ref-5m7n9p2q", reason: "no_baseline" }, { id: "ref-6p8q2r4s", reason: "no_baseline" }, { id: "vw-7q9r3s5t", reason: "no_baseline" }]);
  assert.equal(data.candidates.length, 6);
  // The recorded hash is given only when it is a string: the date-mention check compares with it (cli §5.14.7, "A page read before").
  const body = (id: string) => data.candidates.find((item: { id: string }) => item.id === id).notion_body;
  assert.deepEqual([body("ref-5m7n9p2q"), body("ref-6p8q2r4s"), body("vw-7q9r3s5t")], [null, null, null]);
});

test("a report that brain query --read withholds is still listed by id, with none of its text", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  // No generated_at: the read can't show the report is safe and withholds it (cli §5.13.1, cause "unreadable").
  const withheld = report("vw-8r2s4t6v", "Who waits on the kiln", { notion: "e2000000-0000-4000-8000-000000000009", notion_published: BASELINES, last_synced: "2026-11-30T07:30:00Z" });
  delete (withheld as Record<string, unknown>).generated_at;
  await put(dir, "reports/2026-11-30-who-waits-on-the-kiln.md", withheld, REPORT_BODY.replace("The kiln is booked for March.", "Three potters wait on the kiln."));
  const read = await brain(["query", "--read", "vw-8r2s4t6v", "--brain", dir, "--json"]);
  assert.equal(read.code, 0, read.stdout);
  assert.equal(read.json.data.notes[0].status, "withheld");
  const { data, stdout } = await wording(dir);
  assert.deepEqual(data.candidates.find((item: { id: string }) => item.id === "vw-8r2s4t6v"), { id: "vw-8r2s4t6v", kind: "report", page_id: "e2000000-0000-4000-8000-000000000009", notion_body: "sha256:bb" });
  assert.equal(data.since, "2026-11-30T07:13:00Z");
  holdsNoText(data, stdout, ["Who waits on the kiln", "Three potters wait"]);
});

test("with no candidate there is no since and nothing to select", async (context) => {
  const dir = await fixtureCopy(context);
  const { data } = await wording(dir);
  assert.deepEqual(data, { since: null, no_since: [], candidates: [] });
  const human = await brain(["sync", "wording", "--brain", dir]);
  assert.equal(human.stdout, "no candidates\n");
});
