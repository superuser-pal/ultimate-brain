// The reference brain, linked (CC-424, decision 0118 §3 and §5): after `make-brain.mjs` the Git brain and the seed's rows
// describe one world in the state "the brain synced on the anchor's eve, and since then only the planted things
// happened". The baselines are written by the product's own `sync apply` and `sync record`, never by hand; these tests
// run the product's `sync render` and `sync plan` on the result. Offline: no Notion, no clock, no randomness.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "../eval/reference-brain/build.mjs";
import { placeholderPage } from "../eval/reference-brain/ids.mjs";
import { atLastSync, bodyOf, brainCli, compare, planCounts, planOf, syncedAt, writtenAt } from "../eval/reference-brain/link.mjs";
import { writeBrain } from "../eval/reference-brain/make-brain.mjs";
import { prepareReferenceBrain } from "../eval/e2e/run.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const A = "2026-12-01";
const { records } = build(A);
const temp = (name) => { const dir = mkdtempSync(join(tmpdir(), `reference-brain-${name}-`)); process.on("exit", () => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })); return dir; };
const generate = (out, ...more) => spawnSync(process.execPath, [join(ROOT, "eval/reference-brain/make-brain.mjs"), out, "--anchor", A, ...more], { encoding: "utf8" });
const tree = (dir, at = "") => readdirSync(join(dir, at), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tree(dir, join(at, e.name)) : [[join(at, e.name), readFileSync(join(dir, at, e.name), "utf8")]])).sort();

const out = temp("link");
const made = generate(out);
const brain = join(out, "brain");
const expected = made.status === 0 ? JSON.parse(readFileSync(join(out, "expected-brain.json"), "utf8")) : null;
const today = `${A}T09:00:00Z`; // the catch-up after the reset
const sha = (text) => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;

test("reference brain (linked): one command gives the finished brain, with nothing left over", () => {
  assert.equal(made.status, 0, made.stderr || made.stdout);
  assert.deepEqual(expected.link.remainder, []);
  assert.equal(expected.link.synced_at, "2026-11-30T07:15:00Z");
  assert.equal(expected.link.synced_at, syncedAt(A));
});

test("reference brain (linked): sync render --changed has nothing to send, on the day of the sync and after it", () => {
  for (const now of [syncedAt(A), today]) {
    const reply = brainCli(brain, now, ["sync", "render", "--changed"]);
    assert.equal(reply.ok, true);
    assert.deepEqual(reply.data.items.map((i) => i.id), [], now);
    assert.deepEqual(reply.data.errors, []);
    assert.deepEqual(reply.warnings ?? [], []);
  }
});

test("reference brain (linked): every row the brain publishes to has its baseline, written by sync record", () => {
  const held = records.rows.filter((r) => r.brain_id && !["Tasks", "Key Results"].includes(r.database));
  assert.equal(expected.link.recorded, held.length);
  const at = (key) => readFileSync(join(brain, expected.rows.find((r) => r.key === key).path), "utf8");
  // A project: what Notion owns came from the plan, what the brain owns from the render.
  assert.match(at("prj:kitchen"), /\nlast_synced: 2026-11-30T07:15:00Z\n/);
  assert.match(at("prj:kitchen"), /\nnotion_fields:\n {2}as_of: 2026-11-30T07:15:00Z\n {2}status: Active\n {2}priority: High\n/);
  assert.match(at("prj:kitchen"), /\n {2}Key Facts: "Budget: 14000 EUR · Drilling: only after nine"\n/);
  // A report and a workflow Document: the body baselines of cli.md §5.14.7, both sides.
  for (const key of ["doc:report-orbit-budget", "doc:harbor-go-live-checklist"]) for (const name of ["@content", "@git_body", "@notion_body"]) assert.match(at(key), new RegExp(`\\n {2}"${name}": sha256:[0-9a-f]{64}\\n`), `${key} ${name}`);
  // A row the user changed since the sync keeps the baseline of what the brain last sent.
  assert.match(at("inb:weekly-ready"), /\n {2}Brain Status: New\n/);
  assert.equal(records.rows.find((r) => r.key === "inb:weekly-ready").properties["Brain Status"].value, "Ready");
  // A Factory's baseline is on its brain.json entry.
  const factories = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).factories;
  for (const f of factories) { assert.equal(f.last_synced, "2026-11-30T07:15:00Z", f.name); assert.equal(f.published["Brain ID"], f.id); }
});

test("reference brain (linked): the next catch-up plans exactly what was planted", () => {
  const { plan, warnings } = planOf({ brain, records, page: placeholderPage, now: today, edited: writtenAt(A) });
  assert.deepEqual(warnings, []);
  const counts = planCounts(plan);
  // The counts the seed's rows give by the spec's rules (make-brain.mjs `plantedPlan`), and the same counts spelt out.
  assert.deepEqual(counts, expected.plan);
  assert.deepEqual(counts, {
    create: 16, // the people who are only in Notion so far
    updates: 8, // one per goal the brain holds that has key results, all of them in it (CC-458)
    tracked_tasks: 1, // a question still open whose task is Done
    task_documents: 1, // the task with Document asked
    task_areas: 10, // tasks with a Project or a Factory and no Area
    refresh_requests: 1, report_fixes: 1, // the report with Refresh asked and What to fix
    wording_waiting: 1, wording_held: 3, conflicts: 2, ignored: 2,
    conflicts_by_code: { MISSING_REQUIRED: 2 }, // the goal and the project with no Area
    ignored_by_reason: { NOT_CREATED_IN_NOTION: 1, UNKNOWN_GOAL: 1 }, // the document made in Notion, the key result with no goal
    wording_by_reason: { EDITED_AFTER_ACCEPTANCE: 1, NO_BASELINE: 3 }, // the accepted report; the handbook and memory-0.12's two withheld reports
  });
  // Nothing reads as an edit the brain has to ask about, and no row is lost or doubled.
  assert.deepEqual(plan.corrections, []);
  assert.deepEqual(plan.withdrawn, []);
  for (const code of ["BOTH_CHANGED", "UNKNOWN_BRAIN_ID", "NOTION_ID_MISMATCH", "UNRESOLVED_RELATION"]) assert.ok(!plan.conflicts.some((c) => c.code === code), code);
  // Each planted row is the one the plan names.
  const page = (key) => placeholderPage(key);
  const only = records.rows.filter((r) => r.database === "People" && !r.brain_id);
  assert.deepEqual(plan.create.map((c) => c.frontmatter.notion).sort(), only.map((r) => page(r.key)).sort());
  assert.deepEqual(plan.conflicts.map((c) => c.page_id).sort(), [page("goal:write-more"), page("prj:podcast")].sort());
  assert.deepEqual(plan.task_documents.map((t) => t.page_id), [page("tsk:keep-asked")]);
  assert.deepEqual(plan.refresh_requests.map((t) => t.page_id), [page("doc:report-orbit-budget")]);
  assert.deepEqual(plan.report_fixes.map((t) => t.page_id), [page("doc:report-orbit-budget")]);
  assert.deepEqual(plan.tracked_tasks.map((t) => t.page_id), [page("tsk:question-done")]);
  assert.deepEqual(plan.wording_waiting.map((t) => t.page_id), [page("doc:report-waiting")]);
  assert.deepEqual(plan.wording_held.map((t) => t.page_id).sort(), ["doc:studio-handbook", "vw:harbor-support-old", "vw:harbor-pricing-overview"].map(page).sort());
  assert.deepEqual(plan.ignored.map((t) => t.page_id).sort(), [page("doc:bare"), page(records.rows.find((r) => r.database === "Key Results" && !r.properties.Goal).key)].sort());
  // Every update is a goal's, holding all its key results; no note is behind on what Notion owns or on a baseline.
  assert.ok(plan.updates.every((u) => u.id.startsWith("gol-") && Array.isArray(u.notion_fields?.key_results) && Object.keys(u).length === 2));
  assert.equal(new Set(plan.updates.map((u) => u.id)).size, plan.updates.length);
  assert.equal(plan.updates.flatMap((u) => u.notion_fields.key_results).length, records.rows.filter((r) => r.database === "Key Results" && r.properties.Goal).length);
});

test("reference brain (linked): sync apply takes each goal's update with its key results, where rc.1 refused 21 (CC-458)", () => {
  const copy = join(temp("apply"), "brain");
  cpSync(brain, copy, { recursive: true });
  const { plan } = planOf({ brain: copy, records, page: placeholderPage, now: today, edited: writtenAt(A) });
  const empty = Object.fromEntries(Object.entries(plan).map(([k, v]) => [k, Array.isArray(v) ? [] : v]));
  const applied = brainCli(copy, today, ["sync", "apply", "--input", "-"], JSON.stringify({ ...empty, updates: plan.updates }));
  assert.equal(applied.ok, true, JSON.stringify(applied.error));
  assert.deepEqual(applied.data.updates.map((u) => [u.id, u.result]), plan.updates.map((u) => [u.id, "applied"]));
  // Applied, the same rows plan no update.
  assert.deepEqual(planOf({ brain: copy, records, page: placeholderPage, now: today, edited: writtenAt(A) }).plan.updates, []);
});

test("reference brain (linked): prepared and committed as the end-to-end run does, it has nothing to publish and an agent's index and views leave it clean (CC-477)", () => {
  const copy = join(temp("prepared"), "brain");
  cpSync(brain, copy, { recursive: true });
  const cli = (args) => { const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(ROOT, "src/cli.ts"), ...args, "--brain", copy, "--json"], { encoding: "utf8", maxBuffer: 1 << 28 }); return { ...r, json: JSON.parse(r.stdout) }; };
  const env = { ...process.env, GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@reference-brain.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@reference-brain.example", GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: "1" };
  const git = (...args) => execFileSync("git", args, { cwd: copy, encoding: "utf8", env });
  git("init", "-q", "-b", "main");
  prepareReferenceBrain({ brain: copy, gitignore: join(ROOT, "templates", "brain", "gitignore"), cli });
  git("add", "-A");
  git("commit", "-q", "-m", "reference brain (eval/reference-brain)");
  const render = cli(["sync", "render", "--changed"]).json;
  assert.equal(render.ok, true);
  assert.deepEqual(render.data.items.map((i) => `${i.id} ${Object.keys(i.sections ?? {}).join(",")}`), []);
  for (const args of [["index"], ["views"]]) assert.equal(cli(args).status, 0, args[0]);
  assert.equal(git("status", "--porcelain"), "");
});

test("reference brain (linked): two runs on one anchor give the same bytes on disk", () => {
  const again = temp("link-again");
  assert.equal(generate(again).status, 0);
  assert.deepEqual(tree(again), tree(out));
});

test("reference brain (linked): with the map of a written space, the baselines hold that space's page ids", () => {
  const page = (key) => placeholderPage(`written-space:${key}`);
  const map = Object.fromEntries(records.rows.map((r) => [r.key, { page: page(r.key), database: r.database, brain_id: r.brain_id }]));
  const compared = records.rows.filter((r) => r.database === "Documents" && r.brain_id && ["Promoted", "Workflow", "Report"].includes(r.properties.Origin?.value));
  for (const r of compared) map[r.key].notion_body = sha(bodyOf(r, page));
  map["doc:report-harbor-go-live"].notion_body = sha("The report as Notion gave it back.\n");
  delete map["doc:report-orbit-budget"].notion_body;
  const dir = temp("link-map");
  const { linked, expected: mapped } = writeBrain({ out: dir, anchor: A, map });
  const orbit = records.rows.find((r) => r.key === "doc:report-orbit-budget").brain_id;
  assert.deepEqual(linked.remainder, [{ kind: "no_read_back", id: orbit, key: "doc:report-orbit-budget", database: "documents" }]);
  const noteOf = (key) => readFileSync(join(dir, "brain", mapped.rows.find((r) => r.key === key).path), "utf8");
  assert.match(noteOf("doc:report-harbor-go-live"), new RegExp(`\\n {2}"@notion_body": ${map["doc:report-harbor-go-live"].notion_body}\\n`));
  assert.match(noteOf("doc:harbor-pilot-plan"), new RegExp(`\\n {2}"@notion_body": ${map["doc:harbor-pilot-plan"].notion_body}\\n`));
  assert.doesNotMatch(noteOf("doc:report-orbit-budget"), /"@notion_body"/);
  const kitchen = readFileSync(join(dir, "brain", mapped.rows.find((r) => r.key === "prj:kitchen").path), "utf8");
  assert.match(kitchen, new RegExp(`\\n {2}Area: \\[${page("area:home")}\\]\\n`));
  // A report's body names its project by the page of that space, and so does the row it is compared with.
  const report = records.rows.find((r) => r.key === "doc:report-orbit-budget");
  assert.match(report.body, /\(\{\{page:prj:orbit\}\}\)/);
  assert.match(bodyOf(report, page), new RegExp(`\\(https://www\\.notion\\.so/${page("prj:orbit").replaceAll("-", "")}\\)`));
  assert.deepEqual(brainCli(join(dir, "brain"), today, ["sync", "render", "--changed"]).data.items.map((i) => i.id), [orbit]);
});

test("reference brain (linked): a row that says something else than the brain is left over, by name", () => {
  const page = placeholderPage;
  const wrong = structuredClone(records);
  const row = (key) => wrong.rows.find((r) => r.key === key);
  row("prj:kitchen").properties["Key Facts"].value = "Budget: 15000 EUR";
  row("prj:kitchen").properties.People.value.push("per:theo"); // only in Notion: the brain can't name him
  row("doc:report-orbit-budget").body += "\nA line added in Notion.\n";
  row("inb:email-done").properties.Summary.value = "Something else.";
  delete row("mtg:quill-planning").properties.Area; // if empty: the brain would have filled it
  wrong.rows.splice(wrong.rows.findIndex((r) => r.key === "per:dana"), 1);
  const fresh = [
    { id: row("prj:kitchen").brain_id, page_id: page("prj:kitchen"), database: "projects", action: "update", properties: {}, body: null, sections: { "Project brief": "" }, published: { "Key Facts": "Budget: 14000 EUR · Drilling: only after nine", People: [page("per:bram"), page("per:petra")], "@content": "sha256:x" } },
    { id: row("doc:report-orbit-budget").brain_id, page_id: page("doc:report-orbit-budget"), database: "documents", action: "update", properties: {}, body: bodyOf(records.rows.find((r) => r.key === "doc:report-orbit-budget"), page), sections: null, published: { "@content": "sha256:y", "@git_body": "sha256:z", "@fixes": 0 } },
    { id: row("inb:email-done").brain_id, page_id: page("inb:email-done"), database: "inbox", action: "update", properties: { Kind: { mode: "if_empty" }, Area: { mode: "if_empty" } }, body: null, sections: null, published: { Summary: "Taken in.", Kind: "Note", Area: [] } },
    { id: row("mtg:quill-planning").brain_id, page_id: page("mtg:quill-planning"), database: "meetings", action: "update", properties: { Area: { mode: "if_empty" }, Attendees: { mode: "add" } }, body: null, sections: null, published: { Area: [page("area:studio-ops")], Attendees: [page("per:felix")] } },
    { id: "per-00000000", page_id: page("per:dana"), database: "people", action: "update", properties: { Name: { value: "Dana Whitlock" } }, body: null, sections: null, published: {} },
    { id: "src-00000000", page_id: null, database: "inbox", action: "create", properties: { Name: { value: "A note with no row" } }, body: "", sections: null, published: {} },
  ];
  const { records: toRecord, remainder } = compare({ items: fresh, records: wrong, page, now: syncedAt(A) });
  assert.deepEqual(remainder.map((x) => [x.kind, x.key ?? x.title, x.property ?? null]), [
    ["property", "prj:kitchen", "Key Facts"], ["property", "prj:kitchen", "People"], ["body", "doc:report-orbit-budget", null],
    ["property", "inb:email-done", "Summary"], ["property", "mtg:quill-planning", "Area"], ["no_row", "Dana Whitlock", null], ["no_row", "A note with no row", null],
  ]);
  // What agreed is still recorded, and only that: a body that differs gives no body baseline at all.
  assert.deepEqual(toRecord.map((r) => Object.keys(r.published)), [["@content"], ["@fixes"], ["Kind", "Area"], ["Attendees"]]);
  // The same row as it was at the last sync, where the seed says it changed since.
  assert.equal(atLastSync(records.rows.find((r) => r.key === "inb:weekly-ready"), records, page)["Brain Status"], "New");
  assert.deepEqual(atLastSync(records.rows.find((r) => r.key === "inb:email-lena-s-notice-period"), records, page).Documents, [page("doc:developer-role-description")]);
});
