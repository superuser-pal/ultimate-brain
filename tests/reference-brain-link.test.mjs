import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "../eval/reference-brain/build.mjs";
import { placeholderPage } from "../eval/reference-brain/ids.mjs";
import { atLastSync, bodyOf, brainCli, compare, planCounts, planOf, syncedAt, writtenAt } from "../eval/reference-brain/link.mjs";
import { writeBrain } from "../eval/reference-brain/make-brain.mjs";
import { prepareReferenceBrain } from "../eval/e2e/run.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";
import { parseNote } from "../src/lib/notes.ts";
import { reportFreshness } from "../src/lib/report-freshness.ts";

disableGitAutoMaintenance();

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
const today = `${A}T09:00:00Z`;
const sha = (text) => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;

test("reference brain (linked): one command gives the finished brain, with nothing left over", () => {
  assert.equal(made.status, 0, made.stderr || made.stdout);
  assert.deepEqual(expected.link.remainder, []);
  assert.equal(expected.link.synced_at, "2026-11-30T07:15:00Z");
  assert.equal(expected.link.synced_at, syncedAt(A));
});

test("reference brain (linked): sync render --changed has nothing to send, on the day of the sync and after it", () => {
  for (const now of [syncedAt(A), today]) {
    const reply = brainCli(brain, now, ["sync", "render", "--changed", "--preview"]);
    assert.equal(reply.ok, true);
    assert.deepEqual(reply.data.items.map((i) => i.id), [], now);
    assert.deepEqual(reply.data.errors, []);
    assert.deepEqual(reply.warnings ?? [], []);
  }
});

test("reference brain (linked): the proposal its weekly rows name waits for you, held by no exclusion", () => {
  const { waiting, held } = brainCli(brain, today, ["proposal", "list", "--waiting"]).data;
  assert.deepEqual([waiting.map((p) => p.title), held], [["Lena Fischer: start date"], []]);
});

test("reference brain (linked): every row the brain publishes to has its baseline, written by sync record", () => {
  const held = records.rows.filter((r) => r.brain_id && !["Tasks", "Key Results"].includes(r.database));
  assert.equal(expected.link.recorded, held.length);
  const at = (key) => readFileSync(join(brain, expected.rows.find((r) => r.key === key).path), "utf8");
  assert.match(at("prj:kitchen"), /\nlast_synced: 2026-11-30T07:15:00Z\n/);
  assert.match(at("prj:kitchen"), /\nnotion_fields:\n {2}as_of: 2026-11-30T07:15:00Z\n {2}status: Active\n {2}priority: High\n/);
  assert.match(at("prj:kitchen"), /\n {2}Key Facts: "Budget: 14000 EUR · Drilling: only after nine"\n/);
  for (const key of ["doc:report-orbit-budget", "doc:harbor-go-live-checklist"]) for (const name of ["@content", "@git_body", "@notion_body"]) assert.match(at(key), new RegExp(`\\n {2}"${name}": sha256:[0-9a-f]{64}\\n`), `${key} ${name}`);
  assert.match(at("inb:weekly-ready"), /\n {2}Brain Status: New\n/);
  assert.equal(records.rows.find((r) => r.key === "inb:weekly-ready").properties["Brain Status"].value, "Ready");
  const factories = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).factories;
  for (const f of factories) { assert.equal(f.last_synced, "2026-11-30T07:15:00Z", f.name); assert.equal(f.published["Brain ID"], f.id); }
});

test("reference brain (linked): the next catch-up plans exactly what was planted", () => {
  const copy = join(temp("plan"), "brain");
  cpSync(brain, copy, { recursive: true });
  const { plan, warnings } = planOf({ brain: copy, records, page: placeholderPage, now: today, edited: writtenAt(A) });
  assert.deepEqual(warnings, []);
  const counts = planCounts(plan);
  assert.deepEqual(counts, expected.plan);
  assert.deepEqual(counts, {
    create: 16,
    updates: 8,
    tracked_tasks: 1,
    task_documents: 1,
    task_areas: 10,
    refresh_requests: 1, report_fixes: 1,
    wording_waiting: 1, wording_held: 3, conflicts: 2, ignored: 2,
    conflicts_by_code: { MISSING_REQUIRED: 2 },
    ignored_by_reason: { NOT_CREATED_IN_NOTION: 1, UNKNOWN_GOAL: 1 },
    wording_by_reason: { EDITED_AFTER_ACCEPTANCE: 1, NO_BASELINE: 3 },
  });
  assert.deepEqual(plan.corrections, []);
  assert.deepEqual(plan.withdrawn, []);
  for (const code of ["BOTH_CHANGED", "UNKNOWN_BRAIN_ID", "NOTION_ID_MISMATCH", "UNRESOLVED_RELATION"]) assert.ok(!plan.conflicts.some((c) => c.code === code), code);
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
  assert.ok(plan.updates.every((u) => u.id.startsWith("gol-") && Array.isArray(u.notion_fields?.key_results) && Object.keys(u).length === 2));
  assert.equal(new Set(plan.updates.map((u) => u.id)).size, plan.updates.length);
  assert.equal(plan.updates.flatMap((u) => u.notion_fields.key_results).length, records.rows.filter((r) => r.database === "Key Results" && r.properties.Goal).length);
});

test("reference brain (linked): sync apply takes each goal's update with its key results, where rc.1 refused 21 (CC-458)", () => {
  const copy = join(temp("apply"), "brain");
  cpSync(brain, copy, { recursive: true });
  const { plan } = planOf({ brain: copy, records, page: placeholderPage, now: today, edited: writtenAt(A) });
  const applied = brainCli(copy, today, ["sync", "apply", "--input", "-"], JSON.stringify(plan));
  assert.equal(applied.ok, true, JSON.stringify(applied.error));
  assert.deepEqual(applied.data.updates.map((u) => [u.id, u.result]), plan.updates.map((u) => [u.id, "applied"]));
  assert.deepEqual(planOf({ brain: copy, records, page: placeholderPage, now: today, edited: writtenAt(A) }).plan.updates, []);
});

test("reference brain (linked): prepared and committed as the end-to-end run does, it has nothing to publish and an agent's index and views leave it clean (CC-477)", () => {
  const copy = join(temp("prepared"), "brain");
  cpSync(brain, copy, { recursive: true });
  const cli = (args) => { const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(ROOT, "src/cli.ts"), ...args, "--brain", copy, "--json"], { encoding: "utf8", maxBuffer: 1 << 28 }); return { ...r, json: JSON.parse(r.stdout) }; };
  const git = (...args) => execFileSync("git", args, { cwd: copy, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  for (const [key, value] of [["user.name", "eval"], ["user.email", "eval@reference-brain.example"], ["commit.gpgsign", "false"], ["core.autocrlf", "false"]]) git("config", key, value);
  prepareReferenceBrain({ brain: copy, gitignore: join(ROOT, "templates", "brain", "gitignore"), cli });
  git("add", "-A");
  git("commit", "-q", "-m", "reference brain (eval/reference-brain)");
  const render = cli(["sync", "render", "--changed", "--preview"]).json;
  assert.equal(render.ok, true);
  assert.deepEqual(render.data.items.map((i) => `${i.id} ${Object.keys(i.sections ?? {}).join(",")}`), []);
  for (const args of [["index"], ["views"]]) assert.equal(cli(args).status, 0, args[0]);
  assert.equal(git("status", "--porcelain"), "");
});

const STALE = {
  "stale-01": { groups: ["facts", "timeline"], words: "project {note} has changed facts and has a changed timeline" },
  "stale-02": { groups: ["supersession"], words: "decision {note} was superseded" },
  "stale-03": { groups: ["supersession"], words: "decision {note} was superseded" },
};
const staleReports = () => Object.entries(STALE).map(([id, s]) => {
  const fault = expected.faults.find((f) => f.id === id);
  const [report, changed] = fault.notes;
  return { fault: id, report, changed, groups: s.groups, message: `Stale: ${s.words.replace("{note}", changed.id)}. Refresh this report.` };
});

test("reference brain (linked): each stale-0x report reads stale with the right note and group, and every other report reads fresh (CC-667)", () => {
  const stale = staleReports();
  assert.deepEqual(stale.map((s) => s.fault), ["stale-01", "stale-02", "stale-03"]);
  const notes = tree(brain).filter(([path]) => path.endsWith(".md")).map(([path, text]) => parseNote(path.split(/[\\/]/).join("/"), text)).filter((note) => "id" in note && "attributes" in note);
  const reports = notes.filter((note) => note.type === "view" && note.attributes.view_kind === "report");
  assert.ok(reports.length > stale.length);
  for (const report of reports) {
    const planted = stale.find((s) => s.report.id === report.id);
    const freshness = reportFreshness(report, notes);
    if (planted) assert.deepEqual(freshness, { status: "stale", message: planted.message, changed: [{ id: planted.changed.id, type: planted.changed.id.split("-")[0] === "prj" ? "project" : "decision", groups: planted.groups }] }, planted.fault);
    else assert.equal(freshness.status, "fresh", report.id);
  }
  const bySort = (a, b) => (a.id < b.id ? -1 : 1);
  const status = brainCli(brain, today, ["status"]);
  assert.deepEqual(status.data.report_freshness, stale.map((s) => ({ id: s.report.id, status: "stale", message: s.message })).sort(bySort));
  const lint = brainCli(brain, today, ["lint"]).data.issues.filter((issue) => issue.rule.startsWith("report-"));
  assert.deepEqual(lint.map((i) => [i.rule, i.id, i.path, i.message]), stale.map((s) => ["report-stale", s.report.id, s.report.path, s.message]).sort((a, b) => (a[1] < b[1] ? -1 : 1)));
  const read = brainCli(brain, today, ["query", "--read", stale.map((s) => s.report.id).join(",")]).data.notes;
  assert.deepEqual(read.map((n) => [n.id, n.report_freshness]), stale.map((s) => [s.report.id, { status: "stale", message: s.message }]));
});

test("reference brain (linked): the render labels each stale-0x report exactly as its seeded Notion body is labelled, so nothing waits to publish (CC-667)", () => {
  const stale = staleReports();
  const copy = join(temp("stale-render"), "brain");
  cpSync(brain, copy, { recursive: true });
  for (const s of stale) {
    const file = join(copy, s.report.path);
    writeFileSync(file, readFileSync(file, "utf8").replace(/\n {2}"@content": \S+/, ""));
  }
  const rendered = brainCli(copy, today, ["sync", "render", "--ids", stale.map((s) => s.report.id).join(","), "--preview"]);
  assert.equal(rendered.ok, true, JSON.stringify(rendered.error));
  for (const s of stale) {
    const item = rendered.data.items.find((i) => i.id === s.report.id);
    const seeded = records.rows.find((r) => r.brain_id === s.report.id);
    assert.ok(item, s.fault);
    assert.ok(item.body.startsWith(`${s.message}\n\n## Where it stands\n`), s.fault);
    assert.equal(item.body.trimEnd(), bodyOf(seeded, placeholderPage).trimEnd(), s.fault);
    assert.ok(!readFileSync(join(brain, s.report.path), "utf8").includes("Stale: "), `${s.fault}: the label stays out of the Git note`);
  }
  assert.deepEqual(expected.link.remainder, []);
  assert.deepEqual(brainCli(brain, today, ["sync", "render", "--changed", "--preview"]).data.items, []);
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
  const report = records.rows.find((r) => r.key === "doc:report-orbit-budget");
  assert.match(report.body, /\(\{\{page:prj:orbit\}\}\)/);
  assert.match(bodyOf(report, page), new RegExp(`\\(https://www\\.notion\\.so/${page("prj:orbit").replaceAll("-", "")}\\)`));
  assert.deepEqual(brainCli(join(dir, "brain"), today, ["sync", "render", "--changed", "--preview"]).data.items.map((i) => i.id), [orbit]);
});

test("reference brain (linked): a row that says something else than the brain is left over, by name", () => {
  const page = placeholderPage;
  const wrong = structuredClone(records);
  const row = (key) => wrong.rows.find((r) => r.key === key);
  row("prj:kitchen").properties["Key Facts"].value = "Budget: 15000 EUR";
  row("prj:kitchen").properties.People.value.push("per:theo");
  row("doc:report-orbit-budget").body += "\nA line added in Notion.\n";
  row("inb:email-done").properties.Summary.value = "Something else.";
  delete row("mtg:quill-planning").properties.Area;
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
  assert.deepEqual(toRecord.map((r) => Object.keys(r.published)), [["@content"], ["@fixes"], ["Kind", "Area"], ["Attendees"]]);
  assert.equal(atLastSync(records.rows.find((r) => r.key === "inb:weekly-ready"), records, page)["Brain Status"], "New");
  assert.deepEqual(atLastSync(records.rows.find((r) => r.key === "inb:email-lena-s-notice-period"), records, page).Documents, [page("doc:developer-role-description")]);
});
