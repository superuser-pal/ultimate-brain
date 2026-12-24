import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { ORG_REPORT_SECTIONS, PERSON_REPORT_SECTIONS, REPORT_SECTIONS, reportSections, sectionHeadings } from "../src/lib/report-body.ts";
import { gitBodyOf, textHash } from "../src/lib/wording.ts";
import { inLanguage } from "../src/text/language.ts";
import { approveNote, fixtureCopy, withPassages } from "./helpers.ts";
import { asIfPlanned, brain } from "./pull-fixture.ts";

const NOW = "2026-12-10T10:05:00Z";
const PAGE = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const SEED = "## Why\n\nBecause the login must be simple.\n";
const ACCEPTED = "> Purpose: decide the login.\n\n## Main content\n\nEmail login only.\n\n## Open questions\n\n- Who owns it?\n\n## Sources\n\n- [Firebase auth](notion-page:abc)\n";

async function run(dir: string, args: string[], input?: unknown) {
  const extra: string[] = [];
  if (input !== undefined) {
    const file = join(dir, "..", `input-${Math.random().toString(36).slice(2)}.json`);
    await writeFile(file, JSON.stringify(args[0] === "proposal" && args[1] === "new" ? withPassages(input) : input));
    extra.push("--input", file);
  }
  return brain([...args, ...extra, "--brain", dir, "--now", NOW, "--json"]);
}

async function promotedDocument(dir: string, body = SEED): Promise<{ id: string; path: string }> {
  await approveNote(dir, "knowledge/decisions/2026-12-03-use-supabase-for-auth.md");
  const created = await run(dir, ["note", "new"], { notes: [{ type: "reference", title: "Login page", frontmatter: { summary: "The login decision.", origin: "promoted", promoted_from: "dec-7k2m9q4x" }, body }] });
  assert.equal(created.code, 0, created.stdout);
  const { id, path } = created.json.data.created[0];
  const file = join(dir, path);
  const document = parseFrontmatter(await readFile(file, "utf8"));
  const seed = gitBodyOf({ body: document.body } as never);
  document.attributes.notion = PAGE;
  document.attributes.notion_published = { "@content": textHash(seed), "@notion_body": textHash(seed), "@git_body": textHash(seed) };
  await writeFile(file, serializeFrontmatter(document));
  return { id, path };
}

function wording(overrides: Record<string, unknown> = {}) {
  return { accepted: true, accepted_at: "2026-12-10T10:00:00Z", page_edited_at: "2026-12-10T10:00:00Z", body_markdown: ACCEPTED, unconvertible: false, pending_revision: false, pending_refresh: false, ...overrides };
}

async function plan(dir: string, rows: unknown[]) {
  const result = await run(dir, ["sync", "plan"], { as_of: NOW, rows });
  assert.equal(result.code, 0, result.stdout);
  return result.json.data;
}

async function applyVerified(dir: string, planned: any, changes: Record<string, unknown> = {}, flags: string[] = []) {
  const file = join(dir, "..", `verified-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify({ verified: planned.accepted_wording.map((item: any) => ({ note: item.note, fingerprint: item.fingerprint, page_edited_at: item.page_edited_at, ...changes })) }));
  return run(dir, ["sync", "apply", "--verified", file, ...flags], planned);
}

const documentRow = (w: unknown) => ({ database: "documents", page_id: PAGE, last_edited: "2026-12-10T10:00:00Z", properties: {}, wording: w });

async function bodyOf(dir: string, path: string): Promise<string> {
  return parseFrontmatter(await readFile(join(dir, path), "utf8")).body;
}

test("an accepted Write up goes into the Git Document byte for byte, after the skill verified it", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const planned = await plan(dir, [documentRow(wording())]);
  assert.equal(planned.accepted_wording.length, 1);
  const item = planned.accepted_wording[0];
  assert.equal(item.note, document.id);
  assert.equal(item.fingerprint, textHash(ACCEPTED));
  assert.equal(item.unattended_ok, true);
  assert.deepEqual(planned.wording_waiting, []);
  const unverified = await run(dir, ["sync", "apply"], planned);
  assert.equal(unverified.json.data.accepted_wording[0].reason, "UNVERIFIED");
  assert.equal(await bodyOf(dir, document.path), `\n${SEED}`);
  const applied = await applyVerified(dir, planned);
  assert.equal(applied.code, 0, applied.stdout);
  assert.equal(applied.json.data.accepted_wording[0].result, "applied");
  assert.equal(await bodyOf(dir, document.path), `\n${ACCEPTED}`);
  const after = parseFrontmatter(await readFile(join(dir, document.path), "utf8")).attributes;
  assert.ok((after.sources as string[]).includes(`notion:${PAGE}`));
  assert.equal((after.notion_published as Record<string, string>)["@notion_body"], textHash(ACCEPTED));
  assert.equal((after.notion_published as Record<string, string>)["@git_body"], textHash(ACCEPTED));
  const lint = await run(dir, ["lint"]);
  assert.equal(lint.code, 0, lint.stdout);
  const next = await plan(dir, [documentRow(wording())]);
  assert.deepEqual(next.accepted_wording, []);
  assert.deepEqual(next.clear_accepted, [{ page_id: PAGE, note: document.id, accepted_at: "2026-12-10T10:00:00Z", page_edited_at: "2026-12-10T10:00:00Z", fingerprint: textHash(ACCEPTED) }]);
});

test("a body edited after acceptance gives no import, even when the edit made Notion equal Git", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const edited = await plan(dir, [documentRow(wording({ page_edited_at: "2026-12-10T10:01:00Z" }))]);
  assert.deepEqual(edited.accepted_wording, []);
  assert.deepEqual(edited.wording_waiting, [{ page_id: PAGE, note: document.id, reason: "EDITED_AFTER_ACCEPTANCE", accepted: true }]);
  const level = await plan(dir, [documentRow(wording({ body_markdown: SEED, page_edited_at: "2026-12-10T10:01:00Z" }))]);
  assert.equal(level.wording_waiting[0].reason, "EDITED_AFTER_ACCEPTANCE");
  assert.deepEqual(level.clear_accepted, []);
  const sameMinute = await plan(dir, [documentRow(wording({ page_edited_at: "2026-12-10T10:00:00Z" }))]);
  assert.equal(sameMinute.accepted_wording.length, 1);
});

test("fail closed: no acceptance time, no baseline, an unconvertible block, an unaccepted draft", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const undated = await plan(dir, [documentRow(wording({ accepted_at: null }))]);
  assert.equal(undated.wording_waiting[0].reason, "ACCEPTANCE_UNDATED");
  assert.deepEqual(undated.clear_accepted, []);
  const unconvertibleDraft = await plan(dir, [documentRow(wording({ accepted: false, accepted_at: null, body_markdown: null, unconvertible: true }))]);
  assert.deepEqual(unconvertibleDraft.wording_held, [{ page_id: PAGE, note: document.id, reason: "UNCONVERTIBLE_BLOCK", accepted: false }]);
  const unconvertibleAccepted = await plan(dir, [documentRow(wording({ body_markdown: null, unconvertible: true }))]);
  assert.equal(unconvertibleAccepted.wording_waiting[0].reason, "UNCONVERTIBLE_BLOCK");
  const draft = await plan(dir, [documentRow(wording({ accepted: false, accepted_at: null }))]);
  assert.deepEqual(draft.wording_held, [{ page_id: PAGE, note: document.id, reason: "UNACCEPTED_DRAFT", accepted: false }]);
  assert.deepEqual(draft.accepted_wording, []);
  const file = join(dir, document.path);
  const stored = parseFrontmatter(await readFile(file, "utf8"));
  delete (stored.attributes.notion_published as Record<string, unknown>)["@notion_body"];
  await writeFile(file, serializeFrontmatter(stored));
  const lost = await plan(dir, [documentRow(wording())]);
  assert.equal(lost.wording_waiting[0].reason, "NO_BASELINE");
  assert.deepEqual(lost.accepted_wording, []);
  const lostDraft = await plan(dir, [documentRow(wording({ accepted: false, accepted_at: null }))]);
  assert.deepEqual(lostDraft.wording_held, [{ page_id: PAGE, note: document.id, reason: "NO_BASELINE", accepted: false }]);
});

test("Git changing alone is no conflict; both changing is GIT_CHANGED; a Git body that moved after the plan fails the apply", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const file = join(dir, document.path);
  const append = async (text: string) => { const stored = parseFrontmatter(await readFile(file, "utf8")); stored.body = `${stored.body}\n${text}\n`; await writeFile(file, serializeFrontmatter(stored)); };
  await append("A line added in Git.");
  const gitOnly = await plan(dir, [documentRow(wording({ body_markdown: SEED }))]);
  assert.deepEqual(gitOnly.wording_waiting, []);
  assert.deepEqual(gitOnly.accepted_wording, []);
  assert.deepEqual(gitOnly.clear_accepted, [{ page_id: PAGE, note: document.id, accepted_at: "2026-12-10T10:00:00Z", page_edited_at: "2026-12-10T10:00:00Z", fingerprint: textHash(SEED) }]);
  const both = await plan(dir, [documentRow(wording())]);
  assert.equal(both.wording_waiting[0].reason, "GIT_CHANGED");
});

test("Git moving between plan and apply writes nothing", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const planned = await plan(dir, [documentRow(wording())]);
  const file = join(dir, document.path);
  const stored = parseFrontmatter(await readFile(file, "utf8"));
  stored.body = `${stored.body}\nEdited in Git meanwhile.\n`;
  await writeFile(file, serializeFrontmatter(stored));
  const stale = await applyVerified(dir, planned);
  assert.deepEqual([stale.json.error.code, stale.json.error.details], ["PLAN_STALE", { reason: "BASELINE_CHANGED" }]);
  const applied = await applyVerified(dir, asIfPlanned(planned));
  assert.equal(applied.code, 1);
  assert.equal(applied.json.data.accepted_wording[0].reason, "GIT_CHANGED");
  assert.match(await bodyOf(dir, document.path), /Edited in Git meanwhile/);
  assert.doesNotMatch(await bodyOf(dir, document.path), /Email login only/);
});

test("an approved Related knowledge appendix goes after the accepted wording, which stays unchanged", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const planned = await plan(dir, [documentRow(wording())]);
  assert.equal((await applyVerified(dir, planned)).code, 0);
  const appendix = "## Related knowledge\n\n- [Firebase auth](../decisions/2026-10-01-use-firebase-for-auth.md): the earlier decision this builds on.";
  const proposal = await run(dir, ["proposal", "new"], { proposals: [{ kind: "add_to_note", title: "Related knowledge for the login page", target: document.id, content: appendix, source: "src-7w3c9k5m", why: "Related knowledge for the accepted write-up" }] });
  assert.equal(proposal.code, 0, proposal.stdout);
  const id = proposal.json.data.created[0].id;
  const applied = await run(dir, ["apply"], { decisions: [{ proposal: id, action: "approve", decided_at: NOW, decided_by: "chat" }] });
  assert.equal(applied.code, 0, applied.stdout);
  const body = await bodyOf(dir, document.path);
  assert.ok(body.startsWith(`\n${ACCEPTED}`), "the accepted wording is unchanged and first");
  assert.match(body.slice(ACCEPTED.length + 1), /## Related knowledge/);
  const lint = await run(dir, ["lint"]);
  assert.equal(lint.code, 0, lint.stdout);
});

const REPORT = "## Where it stands\n\nOn track.\n\n## Timeline\n\n- Dec 1: kickoff\n\n## Decisions in force\n\nNone.\n\n## Open questions and risks\n\nNone.\n\n## People involved\n\nAlex.\n\n## Gaps\n\nNone.\n";

async function publishedReport(dir: string, input: { body: string; subject?: string } = { body: REPORT }): Promise<{ id: string; path: string }> {
  const configPath = join(dir, "brain.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  config.notion.databases.inbox = "a1000000-0000-4000-8000-00000000000c";
  config.notion.databases.documents = "d1000000-0000-4000-8000-000000000001";
  await writeFile(configPath, JSON.stringify(config, null, 2));
  const created = await run(dir, ["report", "new"], { title: "Login: where we stand", question: "Where does the login stand?", ...input });
  assert.equal(created.code, 0, created.stdout);
  const { id, path } = created.json.data;
  const file = join(dir, path);
  const document = parseFrontmatter(await readFile(file, "utf8"));
  const body = gitBodyOf({ body: document.body } as never);
  document.attributes.notion = "5c4d3e2f-1a0b-4c9d-8e7f-6a5b4c3d2e1f";
  document.attributes.notion_published = { "@content": "sha256:old", "@fixes": 0, "@notion_body": textHash(body), "@git_body": textHash(body) };
  await writeFile(file, serializeFrontmatter(document));
  return { id, path };
}

const reportRow = (page: string, w: unknown, properties: Record<string, unknown> = {}) => ({ database: "documents", page_id: page, last_edited: "2026-12-10T10:00:00Z", properties: { "Brain ID": undefined, ...properties }, wording: w });

test("a publish keeps a pending proposed refresh and an unaccepted report draft; the Refresh report button queues no full refresh", async (context) => {
  const dir = await fixtureCopy(context);
  const report = await publishedReport(dir);
  const page = "5c4d3e2f-1a0b-4c9d-8e7f-6a5b4c3d2e1f";
  const stored = parseFrontmatter(await readFile(join(dir, report.path), "utf8"));
  stored.body = `\n${REPORT.replace("On track.", "Slipping.")}`;
  await writeFile(join(dir, report.path), serializeFrontmatter(stored));
  const sent = await run(dir, ["sync", "render", "--ids", report.id]);
  assert.equal(sent.json.data.items.length, 1);

  const button = await plan(dir, [reportRow(page, wording({ accepted: false, accepted_at: null, pending_refresh: true, body_markdown: REPORT }), { "Brain ID": report.id })]);
  assert.deepEqual(button.refresh_requests, [], "the button ticks no Refresh asked, so no full refresh is queued");
  assert.deepEqual(button.wording_waiting, [{ page_id: page, note: report.id, reason: "REFRESH_PENDING", accepted: false }]);
  const planFile = join(dir, "..", "plan.json");
  await writeFile(planFile, JSON.stringify(button));
  const held = await run(dir, ["sync", "render", "--ids", report.id, "--plan", planFile]);
  assert.equal(held.json.data.items.length, 1);
  assert.equal(held.json.data.items[0].body, null);
  assert.equal(Object.hasOwn(held.json.data.items[0].properties, "Refresh asked"), false);
  assert.deepEqual(held.json.data.skipped, [{ id: report.id, reason: "WORDING_PENDING" }]);

  const draft = await plan(dir, [reportRow(page, wording({ accepted: false, accepted_at: null, body_markdown: REPORT.replace("On track.", "A draft of mine.") }), { "Brain ID": report.id })]);
  assert.deepEqual(draft.wording_held, [{ page_id: page, note: report.id, reason: "UNACCEPTED_DRAFT", accepted: false }]);
  await writeFile(planFile, JSON.stringify(draft));
  const kept = await run(dir, ["sync", "render", "--ids", report.id, "--plan", planFile]);
  assert.deepEqual(kept.json.data.skipped, [{ id: report.id, reason: "WORDING_PENDING" }]);
  assert.deepEqual(kept.json.data.items.map((item: { body: unknown }) => item.body), [null]);

  const queued = await plan(dir, [reportRow(page, wording({ accepted: false, accepted_at: null, body_markdown: REPORT.replace("On track.", "A draft of mine.") }), { "Brain ID": report.id, "Refresh asked": true })]);
  assert.equal(queued.refresh_requests[0].wording_blocked, true);
});

const ASK = "e1000000-0000-4000-8000-0000000000a1";

async function renderWith(dir: string, id: string, planned: unknown) {
  const planFile = join(dir, "..", `plan-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(planFile, JSON.stringify(planned));
  const rendered = await run(dir, ["sync", "render", "--ids", id, "--plan", planFile]);
  assert.equal(rendered.code, 0, rendered.stdout);
  return rendered.json.data;
}

test("a report held with no baseline still gets its properties; only its text waits (#221)", async (context) => {
  const dir = await fixtureCopy(context);
  const report = await publishedReport(dir);
  const page = "5c4d3e2f-1a0b-4c9d-8e7f-6a5b4c3d2e1f";
  const file = join(dir, report.path);
  const stored = parseFrontmatter(await readFile(file, "utf8"));
  Object.assign(stored.attributes, { projects: ["prj-9x4t1b7e"], area: "area-2m7c4h8n", asked_in: ASK, notion_published: { "@content": "sha256:old", "@fixes": 0, Name: stored.attributes.title } });
  await writeFile(file, serializeFrontmatter(stored));
  const planned = await plan(dir, [reportRow(page, wording({ accepted: false, accepted_at: null, body_markdown: REPORT.replace("On track.", "Notion's own words.") }), { "Brain ID": report.id })]);
  assert.deepEqual(planned.wording_held, [{ page_id: page, note: report.id, reason: "NO_BASELINE", accepted: false }]);

  const data = await renderWith(dir, report.id, planned);
  assert.deepEqual(data.skipped, [{ id: report.id, reason: "WORDING_PENDING" }], "listed as held for its body");
  assert.equal(data.items.length, 1);
  const [item] = data.items;
  assert.equal(item.action, "update");
  assert.equal(item.body, null);
  assert.equal(item.sections, null);
  assert.deepEqual(item.properties.Origin, { type: "select", value: "Report" });
  for (const name of ["Name", "Project", "Area", "Asked in", "Brain ID", "Last Synced"]) assert.ok(Object.hasOwn(item.properties, name), name);
  assert.deepEqual(item.properties["Asked in"], { type: "relation", value: [ASK] });
  assert.equal(Object.hasOwn(item.properties, "Refresh asked"), false, "a refresh is not consumed by a held body");
  assert.equal(Object.hasOwn(item.published, "@content"), false);
  assert.equal(Object.hasOwn(item.published, "@git_body"), false);
  assert.equal(item.published.Origin, "Report");

  const recorded = await run(dir, ["sync", "record"], { records: [{ id: report.id, notion: page, synced_at: NOW, published: item.published }] });
  assert.equal(recorded.code, 0, recorded.stdout);
  const after = parseFrontmatter(await readFile(file, "utf8")).attributes.notion_published as Record<string, unknown>;
  assert.equal(after["@content"], "sha256:old");
  assert.equal(Object.hasOwn(after, "@git_body"), false);
  const again = await renderWith(dir, report.id, planned);
  assert.deepEqual(again.items, []);
  assert.deepEqual(again.skipped, [{ id: report.id, reason: "WORDING_PENDING" }]);
  const free = await run(dir, ["sync", "render", "--ids", report.id]);
  assert.equal(free.json.data.items[0].body, gitBodyOf(stored as never));
});

test("a promoted Document with a pending revision gets its properties; an accepted page is left alone whole", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const configPath = join(dir, "brain.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  config.notion.databases.documents = "d1000000-0000-4000-8000-000000000001";
  await writeFile(configPath, JSON.stringify(config, null, 2));
  const file = join(dir, document.path);
  const stored = parseFrontmatter(await readFile(file, "utf8"));
  stored.attributes.projects = ["prj-9x4t1b7e"];
  await writeFile(file, serializeFrontmatter(stored));
  const free = await run(dir, ["sync", "render", "--ids", document.id]);
  assert.equal(free.json.data.items.length, 1);

  const drafted = await plan(dir, [documentRow(wording({ accepted: false, accepted_at: null, pending_revision: true }))]);
  assert.deepEqual(drafted.wording_waiting, [{ page_id: PAGE, note: document.id, reason: "REVISION_PENDING", accepted: false }]);
  const held = await renderWith(dir, document.id, drafted);
  assert.deepEqual(held.skipped, [{ id: document.id, reason: "WORDING_PENDING" }]);
  assert.equal(held.items.length, 1);
  assert.equal(held.items[0].body, null);
  assert.ok(Object.hasOwn(held.items[0].properties, "Project"));
  assert.deepEqual(held.items[0].properties, free.json.data.items[0].properties);

  const accepted = await plan(dir, [documentRow(wording({ pending_revision: true }))]);
  assert.deepEqual(accepted.accepted_wording, [], "a pending revision blocks the import, accepted or not");
  assert.deepEqual(accepted.wording_waiting, [{ page_id: PAGE, note: document.id, reason: "REVISION_PENDING", accepted: true }]);
  const whole = await renderWith(dir, document.id, accepted);
  assert.deepEqual(whole.items, []);
  assert.deepEqual(whole.skipped, [{ id: document.id, reason: "WORDING_PENDING" }]);
  const moved = { ...asIfPlanned(drafted), wording_waiting: [], wording_held: [{ page_id: PAGE, note: document.id, reason: "UNACCEPTED_DRAFT" }] };
  assert.deepEqual((await renderWith(dir, document.id, moved)).items, []);
  const importing = await plan(dir, [documentRow(wording())]);
  assert.equal(importing.accepted_wording.length, 1);
  assert.deepEqual((await renderWith(dir, document.id, importing)).items, []);
  const unrelated = { ...asIfPlanned(drafted), wording_waiting: [{ page_id: PAGE, note: "ref-0000aaaa", reason: "REVISION_PENDING", accepted: false }] };
  const asBefore = await renderWith(dir, document.id, unrelated);
  assert.deepEqual(asBefore.skipped, []);
  assert.deepEqual(asBefore.items, free.json.data.items);
});

test("a plan row whose accepted is not true or false is refused as input", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const bad = await run(dir, ["sync", "apply"], { as_of: NOW, create: [], updates: [], corrections: [], decisions: [], conflicts: [], ignored: [], wording_held: [{ page_id: PAGE, note: document.id, reason: "UNACCEPTED_DRAFT", accepted: "no" }] });
  assert.equal(bad.json.error.code, "INPUT_INVALID");
});

test("an accepted refreshed report is imported exactly and keeps its six sections; one that lost them is refused", async (context) => {
  const dir = await fixtureCopy(context);
  const report = await publishedReport(dir);
  const page = "5c4d3e2f-1a0b-4c9d-8e7f-6a5b4c3d2e1f";
  const refreshed = REPORT.replace("On track.", "Done and shipped.");
  const planned = await plan(dir, [reportRow(page, wording({ body_markdown: refreshed }), { "Brain ID": report.id })]);
  assert.equal(planned.accepted_wording.length, 1);
  assert.equal(planned.accepted_wording[0].kind, "report");
  const applied = await applyVerified(dir, planned);
  assert.equal(applied.code, 0, applied.stdout);
  assert.equal(await bodyOf(dir, report.path), `\n${refreshed}`);
  const reportLint = await run(dir, ["lint"]);
  assert.equal(reportLint.code, 0);
  assert.deepEqual(reportLint.json.data.issues.filter((issue: { rule: string; path: string }) => issue.rule === "unknown-key" && issue.path === report.path), [], "an imported report gains no key its view type does not declare");

  const broken = await plan(dir, [reportRow(page, wording({ body_markdown: "## Where it stands\n\nOnly this.\n" }), { "Brain ID": report.id })]);
  assert.equal(broken.wording_waiting[0].reason, "INVALID_REPORT_SHAPE");
  assert.deepEqual(broken.accepted_wording, []);
});

async function refreshReportStep(): Promise<string> {
  const assistant = await readFile(join(import.meta.dirname, "..", "notion/brain-assistant.md"), "utf8");
  const skill = assistant.slice(assistant.indexOf("\n### Refresh report\n"));
  const step = /^3\. .+$/m.exec(skill.slice(0, skill.indexOf("\n```\n")))?.[0];
  assert.ok(step, "the Refresh report prompt has its step 3");
  return step;
}

function refreshAsAsked(step: string, openReport: string): string {
  const listed = /H2 headings, in this order: ([^.]+)\./.exec(step)?.[1]?.split(", ");
  if (listed === undefined) assert.match(step, /under the H2 headings this report already has/, "the prompt lists its headings or keeps the open report's");
  const headings = listed ?? sectionHeadings(openReport);
  const start = /[Ss]tart the (?:"([^"]+)" text|text under the first heading) with "(As of )<today's date>([^"]*)"/.exec(step);
  assert.ok(start, "the prompt says where the date goes");
  const dated = start[1] ?? headings[0];
  assert.ok(headings.includes(dated!), `the report has the dated section ${dated}`);
  return headings.map((heading) => `## ${heading}\n\n${heading === dated ? `${start[2]}2026-12-10${start[3]}\n\n` : ""}- None\n`).join("\n");
}

const REPORT_KINDS: Array<{ kind: string; subject?: string; sections: readonly string[] }> = [
  { kind: "a general", sections: REPORT_SECTIONS },
  { kind: "a person's", subject: "per-3h8w2n6c", sections: PERSON_REPORT_SECTIONS },
  { kind: "an organisation's", subject: "org-6d1f9z3k", sections: ORG_REPORT_SECTIONS },
];

for (const { kind, subject, sections } of REPORT_KINDS) test(`${kind} report refreshed as the Refresh report prompt says is accepted and imported`, async (context) => {
  const dir = await fixtureCopy(context);
  const page = "5c4d3e2f-1a0b-4c9d-8e7f-6a5b4c3d2e1f";
  const body = sections.map((section) => `## ${section}\n\n- None\n`).join("\n");
  const report = await publishedReport(dir, { body, ...(subject === undefined ? {} : { subject }) });
  const refreshed = refreshAsAsked(await refreshReportStep(), await bodyOf(dir, report.path));
  const planned = await plan(dir, [reportRow(page, wording({ body_markdown: refreshed }), { "Brain ID": report.id })]);
  assert.deepEqual(planned.wording_waiting, []);
  assert.equal(planned.accepted_wording.length, 1);
  assert.equal((await applyVerified(dir, planned)).code, 0);
  assert.equal(await bodyOf(dir, report.path), `\n${refreshed}`);

  const other = REPORT_KINDS.find((candidate) => candidate.kind !== kind)!.sections;
  const wrong = other.map((section) => `## ${section}\n\n- None\n`).join("\n");
  const refused = await plan(dir, [reportRow(page, wording({ body_markdown: wrong }), { "Brain ID": report.id })]);
  assert.equal(refused.wording_waiting[0].reason, "INVALID_REPORT_SHAPE");
});

for (const { kind, subject, sections } of REPORT_KINDS) test(`${kind} report written in one language comes back from Notion while the setting is the other, and a mix is refused`, async (context) => {
  const page = "5c4d3e2f-1a0b-4c9d-8e7f-6a5b4c3d2e1f";
  const written = (headings: readonly string[], line = "- x") => headings.map((heading) => `## ${heading}\n\n${line}\n`).join("\n");
  const spanish = inLanguage("es", () => reportSections(subject));
  for (const { from, to, headings } of [{ from: "es", to: "en", headings: spanish }, { from: "en", to: "es", headings: sections }]) {
    const dir = await fixtureCopy(context);
    const speak = async (value: string) => assert.equal((await run(dir, ["config", "set", "settings.language", JSON.stringify(value)])).code, 0);
    await speak(from);
    const report = await publishedReport(dir, { body: written(headings), ...(subject === undefined ? {} : { subject }) });
    await speak(to);
    const accepted = written(headings, "- y");
    const planned = await plan(dir, [reportRow(page, wording({ body_markdown: accepted }), { "Brain ID": report.id })]);
    assert.deepEqual(planned.wording_waiting, []);
    assert.equal((await applyVerified(dir, planned)).json.data.accepted_wording[0].result, "applied");
    assert.equal(await bodyOf(dir, report.path), `\n${accepted}`);

    const mixed = written([sections[0]!, ...spanish.slice(1)]);
    const refused = await plan(dir, [reportRow(page, wording({ body_markdown: mixed }), { "Brain ID": report.id })]);
    assert.equal(refused.wording_waiting[0].reason, "INVALID_REPORT_SHAPE");
    const stored = await run(dir, ["report", "new"], { title: "Mixed", question: "Mixed?", body: mixed, ...(subject === undefined ? {} : { subject }) });
    assert.equal(stored.json.error.code, "INPUT_INVALID");
    assert.ok(stored.json.error.details[0].message.includes((to === "es" ? spanish : sections).join(", ")), "the refusal names the headings to write");
  }
});

test("the Refresh report prompt names a section only some reports have under a condition", async () => {
  const everywhere = REPORT_SECTIONS.filter((section) => REPORT_KINDS.every(({ sections }) => sections.includes(section)));
  const some = [...new Set(REPORT_KINDS.flatMap(({ sections }) => sections))].filter((section) => !everywhere.includes(section) && section.length > 5);
  for (const sentence of (await refreshReportStep()).split(/(?<=\.) /)) {
    for (const section of some) if (sentence.includes(section)) assert.match(sentence, /^If the report has /, sentence);
  }
});

test("a snapshot row with a malformed wording object is refused", async (context) => {
  const dir = await fixtureCopy(context);
  await promotedDocument(dir);
  const bad = await run(dir, ["sync", "plan"], { as_of: NOW, rows: [documentRow({ accepted: "yes", accepted_at: "tomorrow", page_edited_at: "now" })] });
  assert.notEqual(bad.code, 0);
  assert.match(bad.stdout, /wording/);
});

test("a report row on another Notion page than the report's is a mismatch, not wording", async (context) => {
  const dir = await fixtureCopy(context);
  const report = await publishedReport(dir);
  const planned = await plan(dir, [reportRow("0f0f0f0f-1111-4222-8333-444455556666", wording(), { "Brain ID": report.id })]);
  assert.deepEqual(planned.accepted_wording, []);
  assert.equal(planned.conflicts[0].code, "NOTION_ID_MISMATCH");
});

test("a Notion mention in a report resolves to the note published as that page; an unknown one is refused", async (context) => {
  const dir = await fixtureCopy(context);
  const report = await publishedReport(dir);
  const page = "5c4d3e2f-1a0b-4c9d-8e7f-6a5b4c3d2e1f";
  const knownPage = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
  const withMention = (id: string) => REPORT.replace("Alex.", `[Maria](notion-page:${id}).`);
  const unknown = await plan(dir, [reportRow(page, wording({ body_markdown: withMention("11111111-2222-4333-8444-555566667777") }), { "Brain ID": report.id })]);
  assert.equal(unknown.wording_waiting[0].reason, "INVALID_REPORT_SHAPE");
  const file = join(dir, "knowledge/people/maria-lopez.md");
  const maria = parseFrontmatter(await readFile(file, "utf8"));
  maria.attributes.notion = knownPage;
  await writeFile(file, serializeFrontmatter(maria));
  const known = await plan(dir, [reportRow(page, wording({ body_markdown: withMention(knownPage) }), { "Brain ID": report.id })]);
  assert.equal(known.accepted_wording.length, 1);
  assert.equal((await applyVerified(dir, known)).code, 0);
  assert.deepEqual(parseFrontmatter(await readFile(join(dir, report.path), "utf8")).attributes.generated_from, ["per-3h8w2n6c"]);
});

test("accepted text that starts with blank lines round-trips: the next Notion edit is not a false GIT_CHANGED", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const leading = `\n\n${ACCEPTED}`;
  const planned = await plan(dir, [documentRow(wording({ body_markdown: leading }))]);
  assert.equal((await applyVerified(dir, planned)).code, 0);
  assert.equal(await bodyOf(dir, document.path), `\n${leading}`);
  const again = await plan(dir, [documentRow(wording({ body_markdown: `${leading}More.\n`, accepted_at: "2026-12-10T10:02:00Z", page_edited_at: "2026-12-10T10:02:00Z" }))]);
  assert.deepEqual(again.wording_waiting, []);
  assert.equal(again.accepted_wording.length, 1);
});

test("a never-published Document that already equals Notion gets its baselines recorded", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const file = join(dir, document.path);
  const stored = parseFrontmatter(await readFile(file, "utf8"));
  delete stored.attributes.notion_published;
  await writeFile(file, serializeFrontmatter(stored));
  const planned = await plan(dir, [documentRow(wording({ accepted: false, accepted_at: null, body_markdown: SEED }))]);
  assert.deepEqual(planned.wording_waiting, []);
  assert.deepEqual(planned.wording_held, []);
  assert.deepEqual(planned.updates.find((update: { id: string }) => update.id === document.id)?.published, { "@notion_body": textHash(SEED), "@git_body": textHash(SEED) });
});

test("a malformed wording item in a plan is refused as input, not as a crash", async (context) => {
  const dir = await fixtureCopy(context);
  await promotedDocument(dir);
  const base = { as_of: NOW, create: [], updates: [], corrections: [], decisions: [], conflicts: [], ignored: [] };
  for (const bad of [{ accepted_wording: [null] }, { accepted_wording: [{ page_id: PAGE, kind: "document", note: "ref-00000000", fingerprint: "x", markdown: 7, base: "y" }] }, { accepted_wording: [{ page_id: PAGE, kind: "document", note: "ref-00000000", fingerprint: "x", markdown: "m", base: "y", verified: "yes" }] }, { clear_accepted: ["x"] }, { clear_accepted: [{ page_id: PAGE, note: "ref-00000000" }] }, { accepted_wording: [{ page_id: PAGE, kind: "folder", note: "ref-00000000", fingerprint: "x", markdown: "m", base: "y", accepted_at: "2026-12-10T10:00:00Z", page_edited_at: "2026-12-10T10:00:00Z", unattended_ok: true, diff: { added: 0, removed: 0 } }] }]) {
    const result = await run(dir, ["sync", "apply"], { ...base, ...bad });
    assert.equal(result.code, 4, result.stdout);
    assert.equal(result.json.error.code, "INPUT_INVALID");
  }
});

test("--skip-conflicted does not echo a clear_accepted entry for a conflicted row", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const planned = await plan(dir, [documentRow(wording({ body_markdown: SEED }))]);
  assert.deepEqual(planned.clear_accepted, [{ page_id: PAGE, note: document.id, accepted_at: "2026-12-10T10:00:00Z", page_edited_at: "2026-12-10T10:00:00Z", fingerprint: textHash(SEED) }]);
  planned.conflicts.push({ database: "documents", page_id: PAGE, brain_id: document.id, code: "BOTH_CHANGED", message: "x" });
  const skipped = await run(dir, ["sync", "apply", "--skip-conflicted"], asIfPlanned(planned));
  assert.deepEqual(skipped.json.data.clear_accepted, []);
  const attended = await run(dir, ["sync", "apply"], asIfPlanned(planned));
  assert.deepEqual(attended.json.data.clear_accepted, [{ page_id: PAGE, note: document.id, accepted_at: "2026-12-10T10:00:00Z", page_edited_at: "2026-12-10T10:00:00Z", fingerprint: textHash(SEED) }]);
});

test("a malformed Notion mention is unresolved; a report item must match its note's kind", async (context) => {
  const dir = await fixtureCopy(context);
  const report = await publishedReport(dir);
  const page = "5c4d3e2f-1a0b-4c9d-8e7f-6a5b4c3d2e1f";
  const planned = await plan(dir, [reportRow(page, wording({ body_markdown: REPORT.replace("Alex.", "[Missing](notion-page:not-a-page).") }), { "Brain ID": report.id })]);
  assert.equal(planned.wording_waiting[0].reason, "INVALID_REPORT_SHAPE");
  const valid = await plan(dir, [reportRow(page, wording({ body_markdown: REPORT.replace("On track.", "Shipped.") }), { "Brain ID": report.id })]);
  const item = valid.accepted_wording[0];
  item.kind = "document";
  const applied = await applyVerified(dir, asIfPlanned(valid));
  assert.equal(applied.json.data.accepted_wording[0].reason, "KIND_MISMATCH");
  assert.match(await bodyOf(dir, report.path), /On track/);
});

test("Adopt Notion: from an accepted no-baseline row, the skill's item is imported like any accepted wording and records both baselines; an unaccepted one is not adoptable", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const file = join(dir, document.path);
  const stored = parseFrontmatter(await readFile(file, "utf8"));
  delete stored.attributes.notion_published;
  await writeFile(file, serializeFrontmatter(stored));
  const unaccepted = await plan(dir, [documentRow(wording({ accepted: false, accepted_at: null }))]);
  assert.deepEqual(unaccepted.wording_held, [{ page_id: PAGE, note: document.id, reason: "NO_BASELINE", accepted: false }]);
  assert.deepEqual(unaccepted.accepted_wording, []);
  const accepted = await plan(dir, [documentRow(wording())]);
  const adopt = { page_id: PAGE, kind: "document", note: document.id, accepted_at: "2026-12-10T10:00:00Z", page_edited_at: "2026-12-10T10:00:00Z", fingerprint: textHash(ACCEPTED), markdown: ACCEPTED, base: textHash(SEED), unattended_ok: false, diff: { added: 12, removed: 2 } };
  assert.deepEqual(accepted.wording_waiting, [{ page_id: PAGE, note: document.id, reason: "NO_BASELINE", accepted: true, adopt }]);
  const verified = join(dir, "..", "adopt.json");
  await writeFile(verified, JSON.stringify({ verified: [{ note: document.id, fingerprint: adopt.fingerprint, page_edited_at: adopt.page_edited_at, adopt: true }] }));
  const applied = await run(dir, ["sync", "apply", "--verified", verified], accepted);
  assert.equal(applied.code, 0, applied.stdout);
  assert.equal(await bodyOf(dir, document.path), `\n${ACCEPTED}`);
  const level = await plan(dir, [documentRow(wording({ accepted: false, accepted_at: null, body_markdown: ACCEPTED }))]);
  assert.deepEqual(level.wording_held, []);
});

test("a row-8 clear is dropped when its baseline update failed or its note is gone", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const planned = await plan(dir, [documentRow(wording({ body_markdown: SEED }))]);
  assert.equal(planned.clear_accepted.length, 1);
  const gone = { ...asIfPlanned(planned), updates: [{ id: "ref-00000000", published: { "@notion_body": "x" } }], clear_accepted: [{ page_id: PAGE, note: "ref-00000000", accepted_at: "2026-12-10T10:00:00Z", page_edited_at: "2026-12-10T10:00:00Z", fingerprint: textHash(SEED) }, ...planned.clear_accepted] };
  const applied = await run(dir, ["sync", "apply"], gone);
  assert.deepEqual(applied.json.data.clear_accepted.map((item: { note: string }) => item.note), [document.id]);
});

test("an emptied accepted page waits instead of failing the whole plan; text without a final newline fails closed", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const emptied = await plan(dir, [documentRow(wording({ body_markdown: "" }))]);
  assert.deepEqual(emptied.accepted_wording, []);
  assert.deepEqual(emptied.wording_waiting, [{ page_id: PAGE, note: document.id, reason: "EMPTY_BODY", accepted: true }]);
  const unterminated = await plan(dir, [documentRow(wording({ body_markdown: "No newline at the end" }))]);
  assert.equal(unterminated.wording_waiting[0].reason, "UNCONVERTIBLE_BLOCK");
  const draft = await plan(dir, [documentRow(wording({ accepted: false, accepted_at: null, body_markdown: "No newline at the end" }))]);
  assert.deepEqual(draft.wording_held, [{ page_id: PAGE, note: document.id, reason: "UNCONVERTIBLE_BLOCK", accepted: false }]);
});

test("an acceptance younger than two minutes is not unattended_ok; --record-only skips the import but keeps the baseline update", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const young = await plan(dir, [documentRow(wording({ accepted_at: "2026-12-10T10:04:00Z", page_edited_at: "2026-12-10T10:04:00Z" }))]);
  assert.equal(young.accepted_wording[0].unattended_ok, false);
  const old = await plan(dir, [documentRow(wording())]);
  assert.equal(old.accepted_wording[0].unattended_ok, true);
  const recordOnly = await applyVerified(dir, old, {}, ["--record-only"]);
  assert.equal(recordOnly.json.data.accepted_wording[0].reason, "RECORD_ONLY");
  assert.equal(await bodyOf(dir, document.path), `\n${SEED}`);
});

test("module off: a Document with wording is ignored; the apply refuses a page id that is not the note's own", async (context) => {
  const dir = await fixtureCopy(context);
  const document = await promotedDocument(dir);
  const planned = await plan(dir, [documentRow(wording())]);
  const item = planned.accepted_wording[0];
  item.page_id = "0f0f0f0f-1111-4222-8333-444455556666";
  const mismatch = await applyVerified(dir, asIfPlanned(planned));
  assert.equal(mismatch.json.data.accepted_wording[0].reason, "NOTION_ID_MISMATCH");
  item.page_id = PAGE;
  const changed = await applyVerified(dir, asIfPlanned(planned), { page_edited_at: "2026-12-10T10:09:00Z" });
  assert.equal(changed.json.data.accepted_wording[0].reason, "UNVERIFIED");
  const configPath = join(dir, "brain.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  config.modules = { documents: false };
  await writeFile(configPath, JSON.stringify(config, null, 2));
  const off = await plan(dir, [documentRow(wording())]);
  assert.deepEqual(off.accepted_wording, []);
  assert.equal(off.ignored[0].reason, "MODULE_OFF");
  void document;
});

test("report new still accepts a notion-page link as before; only the wording import resolves mentions", async (context) => {
  const dir = await fixtureCopy(context);
  const created = await run(dir, ["report", "new"], { title: "Login: mentions", question: "Where does it stand?", body: REPORT.replace("Alex.", "[Someone](notion-page:11111111-2222-4333-8444-555566667777).") });
  assert.equal(created.code, 0, created.stdout);
});

test("sync record: a null in published removes the old baseline, so a refreshed report whose read-back failed is held (row 9)", async (context) => {
  const dir = await fixtureCopy(context);
  const report = await publishedReport(dir);
  const page = "5c4d3e2f-1a0b-4c9d-8e7f-6a5b4c3d2e1f";
  const recordFile = join(dir, "..", "record.json");
  await writeFile(recordFile, JSON.stringify({ records: [{ id: report.id, notion: page, synced_at: NOW, published: { "@git_body": textHash("refreshed\n"), "@notion_body": null } }] }));
  const recorded = await brain(["sync", "record", "--input", recordFile, "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(recorded.code, 0, recorded.stdout);
  const published = parseFrontmatter(await readFile(join(dir, report.path), "utf8")).attributes.notion_published as Record<string, unknown>;
  assert.equal(Object.hasOwn(published, "@notion_body"), false, "the old baseline is gone");
  assert.equal(published["@git_body"], textHash("refreshed\n"));
  const draft = await plan(dir, [reportRow(page, wording({ accepted: false, accepted_at: null, body_markdown: REPORT.replace("On track.", "Another text.") }), { "Brain ID": report.id })]);
  assert.deepEqual(draft.wording_held, [{ page_id: page, note: report.id, reason: "NO_BASELINE", accepted: false }]);
});

test("sync record: a null on an ordinary property is kept as a real empty baseline; only an @-key with null is removed", async (context) => {
  const dir = await fixtureCopy(context);
  const report = await publishedReport(dir);
  const file = join(dir, report.path);
  const stored = parseFrontmatter(await readFile(file, "utf8"));
  (stored.attributes.notion_published as Record<string, unknown>)["Summary"] = null;
  await writeFile(file, serializeFrontmatter(stored));
  const recordFile = join(dir, "..", "record2.json");
  await writeFile(recordFile, JSON.stringify({ records: [{ id: report.id, notion: "5c4d3e2f-1a0b-4c9d-8e7f-6a5b4c3d2e1f", synced_at: NOW, published: { "@notion_body": null, "Name": "Renamed" } }] }));
  const recorded = await brain(["sync", "record", "--input", recordFile, "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(recorded.code, 0, recorded.stdout);
  const published = parseFrontmatter(await readFile(file, "utf8")).attributes.notion_published as Record<string, unknown>;
  assert.equal(Object.hasOwn(published, "@notion_body"), false);
  assert.equal(Object.hasOwn(published, "Summary"), true, "the empty Summary baseline survives an unrelated record");
  assert.equal(published["Summary"], null);
  assert.equal(published["Name"], "Renamed");
});

test("a workflow Document's accepted wording returns like a promoted one's (connected-workflows.md §6.3)", async (context) => {
  const dir = await fixtureCopy(context);
  const created = await run(dir, ["note", "new"], { notes: [{ type: "reference", title: "Rate limit plan", frontmatter: { summary: "The plan.", origin: "workflow", workflow: { id: "wf-3k7m2p9q", artifact: "art-2p8k4m6n" } }, body: SEED }] });
  assert.equal(created.code, 0, created.stdout);
  const { path } = created.json.data.created[0];
  const file = join(dir, path);
  const document = parseFrontmatter(await readFile(file, "utf8"));
  const seed = gitBodyOf({ body: document.body } as never);
  document.attributes.notion = PAGE;
  document.attributes.notion_published = { "@content": textHash(seed), "@notion_body": textHash(seed), "@git_body": textHash(seed) };
  await writeFile(file, serializeFrontmatter(document));
  const planned = await plan(dir, [documentRow(wording())]);
  assert.equal(planned.accepted_wording.length, 1);
  const applied = await applyVerified(dir, planned);
  assert.equal(applied.json.data.accepted_wording[0].result, "applied", applied.stdout);
  assert.equal(await bodyOf(dir, path), `\n${ACCEPTED}`);
});
