import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "../eval/reference-brain/build.mjs";
import { placeholderPage } from "../eval/reference-brain/ids.mjs";
import { brainCli, planCounts } from "../eval/reference-brain/link.mjs";
import { createGuard } from "../eval/guard/guard.mjs";
import { madeUpNotion } from "../eval/notion-trial/lib/made-up.mjs";
import { programPublish, programPull } from "../eval/notion-trial/lib/paths.mjs";
import { applyEdits, expectedChanges, YOUR_EDIT } from "../eval/notion-trial/lib/edits.mjs";
import { againstPlan, fieldChanges, splitExtra } from "../eval/notion-trial/lib/measure.mjs";
import { journalAt, undo } from "../eval/notion-trial/lib/program.mjs";
import { trialScenarios } from "../eval/notion-trial/scenarios.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { chosenScenarios, parseArgs } from "../eval/e2e/run.mjs";
import { readRows } from "../eval/e2e/lib/space.mjs";
import { replyLine } from "../eval/e2e/lib/notion-mcp.mjs";
import { collect, trialTable } from "../eval/notion-trial/report.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const A = "2026-12-01";
const NOW = `${A}T09:00:00Z`;
const { records } = build(A);
const temp = (name) => { const dir = mkdtempSync(join(tmpdir(), `ub-trial-${name}-`)); process.on("exit", () => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })); return dir; };
const bare = (id) => id.replace(/-/g, "");

const made = temp("made");
const gen = spawnSync(process.execPath, [join(ROOT, "eval/reference-brain/make-brain.mjs"), made, "--anchor", A], { encoding: "utf8" });
const expectedBrain = gen.status === 0 ? JSON.parse(readFileSync(join(made, "expected-brain.json"), "utf8")) : null;

function world(options = {}) {
  const dir = temp("world");
  cpSync(join(made, "brain"), join(dir, "brain"), { recursive: true });
  const brain = join(dir, "brain");
  const git = (args) => spawnSync("git", ["-C", brain, ...args], { encoding: "utf8" });
  git(["init", "-q", "-b", "main"]);
  git(["-c", "user.email=t@example.com", "-c", "user.name=t", "add", "-A"]);
  git(["-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "-m", "seed"]);
  const brainJson = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  const databases = { ...brainJson.notion.databases, tasks: brainJson.notion.tasks.database };
  const notion = madeUpNotion({ records, databases, edited: `${A}T06:00:00.000Z`, ...options });
  const log = [];
  const guard = createGuard({ root: notion.root, token: "made-up", fetchImpl: notion.fetchImpl, base: "https://notion.test/v1", pause: 0, log: (l) => log.push(l) });
  const cli = (args, input) => ({ json: brainCli(brain, NOW, args, input) });
  const map = Object.fromEntries(records.rows.map((r) => [r.key, { page: placeholderPage(r.key) }]));
  const allRows = () => Object.keys(databases).flatMap((key) => notion.rows(key).map((p) => ({ page: bare(p.id), database: key, props: Object.fromEntries(Object.entries(p.properties).map(([n, v]) => [n, v.type === "rich_text" || v.type === "title" ? v[v.type].map((t) => t.plain_text).join("") || null : v.type === "relation" ? v.relation.map((x) => bare(x.id)).sort() : v.type === "date" ? (v.date?.start ? `${String(v.date.start).slice(0, 16)}|${v.date.end ?? ""}` : null) : v[v.type]?.name ?? v[v.type] ?? null])) })));
  return { dir, brain, git: (args) => git(["-c", "user.email=t@example.com", "-c", "user.name=t", ...args]), brainJson, notion, guard, cli, log, seed: { records: records.rows, map }, allRows };
}

test("the program's pull reads every row the skill reads, to its last page, and the plan holds the planted items", async () => {
  assert.equal(gen.status, 0, gen.stderr);
  const w = world();
  const pull = await programPull({ call: w.guard.call, cli: w.cli, brainJson: w.brainJson, folder: join(w.dir, "pull"), seed: w.seed, readAt: new Date(NOW) });
  assert.deepEqual(pull.measure.missed, []);
  assert.deepEqual(pull.duplicates, []);
  assert.equal(pull.read.by.tasks.pages, 2, "152 tasks are read in two pages of 100");
  assert.ok(pull.read.by.inbox.rows > 0);
  const got = planCounts(pull.plan);
  for (const [k, v] of Object.entries(expectedBrain.plan)) assert.deepEqual(got[k] ?? 0, v, `plan ${k}`);
  assert.ok(pull.spent.byNote["read: query"].calls >= Object.keys(pull.read.by).length - 1);
  assert.ok(pull.spent.byNote["pull: wording"].calls > 0, "page bodies are counted apart");
});

async function published(options = {}, publishOptions = {}) {
  const w = world(options);
  const edits = applyEdits({ brain: w.brain, cli: w.cli, git: w.git });
  const expected = expectedChanges(edits);
  const before = w.allRows();
  const result = await programPublish({ call: w.guard.call, cli: w.cli, brainJson: w.brainJson, folder: join(w.dir, "publish"), now: NOW, seed: w.seed, readAt: new Date(NOW), yourEdit: async () => w.notion.edit(expected.yours.page, "Summary", YOUR_EDIT), ...publishOptions });
  const after = w.allRows();
  return { w, edits, expected, before, after, result, judged: againstPlan(fieldChanges(before, after), expected) };
}

test("the program writes exactly the planned fields, leaves your edit, and resumes an interrupted save without sending twice", async () => {
  assert.equal(gen.status, 0, gen.stderr);
  const { edits, expected, result, judged } = await published();
  assert.equal(edits.updates.length, 30);
  assert.equal(edits.created.length, 2);
  assert.deepEqual(judged.missing, []);
  assert.deepEqual(judged.wrong, []);
  assert.deepEqual(judged.extra, []);
  assert.deepEqual(judged.duplicates, []);
  assert.deepEqual(judged.creates_missing, []);
  assert.deepEqual(judged.unplanned, []);
  assert.deepEqual(judged.your_edit, { kept: true, now: YOUR_EDIT });
  assert.deepEqual(result.conflicts.map((c) => c.id), [expected.yours.id], "the page you edited after the pull is held, not overwritten");
  assert.deepEqual(result.interrupted, { after: 10 });
  assert.equal(result.journal.entries().filter((e) => e.state === "sent")[9].action, "update", "the interruption falls on an update, whatever the order of the new notes");
  assert.equal(result.resumed.settled.length, 1, "the write the interruption left unconfirmed is found written, and not sent again");
  assert.equal(result.resumed.resent.length, 0);
  assert.equal(result.sent, 31, "29 updates and 2 creates, each sent once");
  assert.deepEqual(result.mismatched, []);
  assert.equal(result.recorded, true);
});

test("a create whose reply is lost is found by its Brain ID, never made twice", async () => {
  const { judged, result, w } = await published({ dropReplyOnce: "create" });
  assert.deepEqual(judged.duplicates, []);
  assert.deepEqual(judged.creates_missing, []);
  assert.ok(w.log.some((l) => /^RECOVERED POST \/pages/.test(l)), w.log.filter((l) => /RETRY|RECOVERED|FAILED/.test(l)).join("\n"));
  assert.equal(result.failed.length, 0);
});

test("undo puts back what the program wrote, and stops where a page changed since or where it created one", async () => {
  const { w, before, result, expected } = await published();
  const changed = result.journal.entries().filter((e) => e.state === "done" && e.how === "updated")[0];
  w.notion.edit(changed.page, "Summary", "Edited again after the save.");
  const undone = await undo({ call: w.guard.call, journal: journalAt(result.journal.file) });
  assert.equal(undone.restored.length, 28);
  assert.deepEqual(undone.limits.map((l) => l.why).sort(), ["a page this run created is left: undoing it would mean trashing it", "a page this run created is left: undoing it would mean trashing it", "changed since the write"]);
  const left = fieldChanges(before, w.allRows());
  assert.deepEqual([...new Set(left.changes.map((c) => c.page))].sort(), [changed.page, expected.yours.page].sort(), "after undo only the page edited since and the one you edited differ from before");
});

const byKey = Object.fromEntries(records.rows.map((r) => [r.key, r]));
const judgeWorld = (w) => {
  const state = { databases: { ...w.brainJson.notion.databases, tasks: w.brainJson.notion.tasks.database }, map: w.seed.map };
  const cli = (args, input) => ({ json: brainCli(w.brain, new Date().toISOString(), args, input) });
  return { state, cli, ctx: { records: byKey, state, expectedBrain } };
};

test("the trial's scenarios judge the program's path on a made-up Notion, and leave their measures beside the run", async () => {
  const pullScenario = trialScenarios().find((s) => s.id === "trial-program-pull");
  const w = world();
  const j = judgeWorld(w);
  const dir = join(w.dir, "none-pull");
  const checks = await pullScenario.judge({ cli: j.cli, ctx: j.ctx, brainJson: w.brainJson, dir, newGuard: () => w.guard });
  assert.deepEqual(checks.filter((c) => !c.ok), []);
  const m = JSON.parse(readFileSync(join(dir, "trial.json"), "utf8"));
  assert.equal(m.path, "program");
  assert.equal(m.model_chars, 0);
  assert.ok(m.spent.bodies.calls > 0 && m.spent.properties.calls > 0);

  const publishScenario = trialScenarios().find((s) => s.id === "trial-program-publish");
  const v = world();
  const k = judgeWorld(v);
  let resets = 0;
  const rows = (await readRows(v.guard, k.state)).rows;
  const out = join(v.dir, "none-publish");
  const published = await publishScenario.judge({ cli: k.cli, ctx: k.ctx, brainJson: v.brainJson, rows, dir: out, world: { brain: v.brain }, newGuard: () => v.guard, reset: async () => { resets++; }, git: v.git });
  assert.deepEqual(published.filter((c) => !c.ok), []);
  assert.equal(resets, 1, "the space is reset after the program's writes");
  const p = JSON.parse(readFileSync(join(out, "trial.json"), "utf8"));
  assert.equal(p.undo.restored, 29);
  assert.equal(p.undo.limits.length, 2, "the two created pages are left");
  assert.deepEqual(p.undo.left, [], "undo leaves none of the program's fields changed");
  assert.equal(p.undo.your_edit_left, true, "your edit is not the program's to undo");
});

test("the trial runs only when asked: --trial; a short check and a named list leave it out", () => {
  const all = scenarios();
  const ids = all.filter((s) => s.trial).map((s) => s.id);
  assert.deepEqual(ids, ["trial-program-pull", "trial-program-publish", "trial-agent-pull", "trial-agent-publish"]);
  const pick = (argv) => { const progress = { all, skipped: {} }; return { torun: chosenScenarios({ a: parseArgs(["--package", "x.tgz", "--out", "/tmp/o", ...argv]), version: "0.21.0", progress, expected: {} }).map((s) => s.id), skipped: progress.skipped }; };
  const named = pick(["--scenarios", ids.join(",")]);
  assert.deepEqual(named.torun.filter((id) => ids.includes(id)), []);
  assert.match(named.skipped["trial-agent-pull"], /--trial/);
  assert.deepEqual(pick(["--plan", "short"]).torun.filter((id) => ids.includes(id)), []);
  assert.deepEqual(pick(["--scenarios", ids.join(","), "--trial", "--plan", "once"]).torun, ids);
  assert.equal(parseArgs(["--package", "x.tgz", "--out", "/tmp/o", "--trial"]).trial, true);
});

test("the Notion connection of a session logs the size of each reply and the pages it named, never their text", () => {
  const line = JSON.parse(replyLine("API-query-data-source", '{"object":"list"}', { object: "list", results: [{ id: "a" }, { id: "b" }], has_more: true }));
  assert.deepEqual(line, { tool: "API-query-data-source", chars: 17, pages: ["a", "b"], has_more: true });
  assert.deepEqual(JSON.parse(replyLine("API-patch-page", "refused: x", null, true)), { tool: "API-patch-page", chars: 10, pages: [], error: true });
});

test("today's path is judged on the same edits: an agent that overwrites your edit fails that check alone", async () => {
  const s = trialScenarios().find((x) => x.id === "trial-agent-publish");
  const w = world();
  const j = judgeWorld(w);
  const dir = join(w.dir, "agent-publish");
  await s.before({ brain: w.brain, cli: j.cli, git: w.git, guard: w.guard, ctx: j.ctx, dir });
  const { expected } = JSON.parse(readFileSync(join(dir, "trial-before.json"), "utf8"));
  assert.equal(w.notion.page(expected.yours.page).properties.Summary.rich_text[0].plain_text, YOUR_EDIT, "your edit is in Notion before the session");
  for (const u of [...expected.updates, { page: expected.yours.page, properties: { Summary: "The brain's value." } }]) await w.guard.call("PATCH", `/pages/${u.page}`, { properties: { Summary: { rich_text: [{ type: "text", text: { content: u.properties.Summary } }] } } });
  const source = w.notion.sourceOf.people;
  for (const c of expected.creates) await w.guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties: { Name: { title: [{ type: "text", text: { content: c.properties.Name } }] }, Summary: { rich_text: [{ type: "text", text: { content: c.properties.Summary } }] }, "Brain ID": { rich_text: [{ type: "text", text: { content: c.id } }] } } });
  const rows = (await readRows(w.guard, j.state)).rows;
  const session = { ms: 1000, usage: { input: 10, cached_input: 0, output: 5, total: 15, cost_usd: 0.01, turns: 3 }, notion: { mcp_calls: 40, guard: { writes: 33 } } };
  const checks = await s.judge({ session, rows, world: { brain: w.brain }, dir, ctx: j.ctx, cli: j.cli, brainJson: w.brainJson });
  assert.deepEqual(checks.filter((c) => !c.ok).map((c) => c.name), ["your edit made after the edits stays"]);
  const m = JSON.parse(readFileSync(join(dir, "trial.json"), "utf8"));
  assert.equal(m.path, "agent");
  assert.equal(m.usage.cost_usd, 0.01);
  assert.equal(m.plan.your_edit.kept, false);
});

test("the report puts every run's measures in one table, the program's and each agent's", () => {
  const out = temp("report");
  const plan = { as_planned: 31, planned_fields: 31, extra: [], unplanned: [], duplicates: [], missing: [], wrong: [], creates_missing: [], your_edit: { kept: true, now: YOUR_EDIT } };
  const files = {
    "none/trial-program-pull/round-1": { path: "program", kind: "pull", by: { people: { rows: 45, pages: 1 } }, ms: 61000, spent: { calls: 90, properties: { calls: 60, ms: 1, chars: 1 }, bodies: { calls: 30, ms: 1, chars: 1 } }, rows: { expected: 240, read: 240, missed: [], duplicates: [] }, model_chars: 0 },
    "none/trial-program-publish/round-1": { path: "program", kind: "publish", ms: 40000, pull_ms: 60000, spent: { calls: 70, properties: { calls: 70 }, bodies: { calls: 0 } }, rows: { expected: 240, missed: [] }, plan, interrupted: { after: 10 }, resumed: { settled: [1], found: [], resent: [] }, undo: { restored: 29, limits: [{ why: "a page this run created is left" }], left_changed: 1 } },
    "claude/trial-agent-publish/run-1": { path: "agent", kind: "publish", ms: 1200000, usage: { input: 900000, cached_input: 100000, output: 20000, cost_usd: 4.5 }, mcp_calls: 120, notion_replies: { properties: { chars: 500000 }, bodies: { chars: 20000 } }, rows: { expected: 200, missed: [{}] }, plan: { ...plan, as_planned: 30, extra: [{ page: "p1", property: "Brain ID", from: null, to: "per-aaaaaaaa" }, { page: "p1", property: "Summary", from: null, to: "A" }, { page: "p2", property: "Role", from: "a", to: "b" }], your_edit: { kept: false, now: "x" } } },
    "codex/trial-agent-pull/run-1": { path: "agent", kind: "pull", ms: 900000, usage: { input: 700000, cached_input: 0, output: 9000, cost_usd: null }, mcp_calls: 80, notion_replies: { properties: { chars: 400000 }, bodies: { chars: 10000 } }, rows: { expected: 200, missed: [], duplicates: [] } },
  };
  for (const [dir, m] of Object.entries(files)) { mkdirSync(join(out, dir), { recursive: true }); writeFileSync(join(out, dir, "trial.json"), JSON.stringify(m)); }
  const table = trialTable(collect(out));
  assert.match(table, /\| pull \| program \| round-1 \| 0 of 240 \(240 read\) \| 0 \| 61 s \| 0 \| 60 \+ 30 \| 0 \| \$0\.00 \|/);
  assert.match(table, /\| publish \| claude \| run-1 \| 1 of 200 \(– read\) \| 0 \| 1200 s \| 500,000 \+ 20,000 \| 120 \| 1,000,000 in, 20,000 out \| \$4\.50 \|/);
  assert.match(table, /\| pull \| codex \| run-1 \| .* \| not reported \|/);
  assert.match(table, /\| program \| round-1 \| 31 of 31 \| 0 rows, 0 fields \| 0 \| 0 \| kept \| cut after 10; 1 settled by reading, 0 sent again \| 29 put back; 1 left \(a page this run created is left\); 0 of the program's fields still differ; your edit stays, as undo never touches it \|/);
  assert.doesNotMatch(table, /object Object/, "a measure's own per-database counts never take the path's place");
  assert.match(table, /\| claude \| run-1 \| 30 of 31 \| 1 rows, 2 fields \| 1 \| 0 \| lost \(x\) \| not measured \|/);
});

test("a row you made in Notion that the pull's plan links gets its Brain ID: counted as the plan's, not outside it", () => {
  const { linked, outside } = splitExtra([{ page: "a", property: "Brain ID", from: null, to: "per-aaaaaaaa" }, { page: "a", property: "Summary", from: null, to: "Ada" }, { page: "b", property: "Role", from: "x", to: "y" }]);
  assert.deepEqual(linked.map((c) => c.property), ["Brain ID", "Summary"]);
  assert.deepEqual(outside.map((c) => c.page), ["b"]);
});
