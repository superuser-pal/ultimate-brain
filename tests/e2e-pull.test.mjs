// The sync-pull scenario's rows file (CC-447): the tracked tasks and the Documents' wording, read through the guard
// as the brain-sync skill reads them, beside the query replies reset.mjs --pull saves. Offline: the reference brain is
// generated and linked, the query replies come from the seed (link.mjs snapshotFiles), and a fake guard answers the
// page reads from the seed's rows, in the form Notion's Markdown read gives them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "../eval/reference-brain/build.mjs";
import { placeholderPage } from "../eval/reference-brain/ids.mjs";
import { bodyOf, brainCli, planCounts, snapshotFiles, writtenAt } from "../eval/reference-brain/link.mjs";
import { Refused } from "../eval/guard/guard.mjs";
import { convertMarkdown, pulledRows, withoutComputedProgress } from "../eval/e2e/lib/pull.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const A = "2026-12-01";
const today = `${A}T09:00:00Z`;
const { records } = build(A);
const temp = (name) => { const dir = mkdtempSync(join(tmpdir(), `ub-e2e-pull-${name}-`)); process.on("exit", () => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })); return dir; };
const bare = (id) => id.replace(/-/g, "");

/** A body as Notion's Markdown read gives it back: no blank line between blocks, a toggle's children indented by a tab. */
const asNotionReads = (text) => text.replace(/<details>\n<summary>(.*?)<\/summary>\n([\s\S]*?)\n<\/details>/g, (_, t, inner) => `<details>\n<summary>${t}</summary>\n${inner.split("\n").map((l) => `\t${l}`).join("\n")}\n</details>`).replace(/\n{2,}/g, "\n");

const STATUS_GROUP = { Someday: "To-do", "To Do": "To-do", "Waiting On": "In progress", Doing: "In progress", Done: "Complete", "Won't Do": "Complete" };
const TASKS_DB = placeholderPage("database:tasks"), TASKS_SOURCE = placeholderPage("source:tasks");

/** A fake guard over the seed's rows: pages by id, their Markdown, the Tasks database and its Status groups. */
function fakeGuard({ trashed = new Set(), missing = new Set(), extra = {} } = {}) {
  const byPage = new Map(records.rows.map((r) => [bare(placeholderPage(r.key)), r]));
  const calls = [];
  const call = async (method, path, body, note) => {
    calls.push(`${method} ${path}`);
    const [, kind, id, tail] = path.split("?")[0].split("/");
    if (kind === "databases" && bare(id) === bare(TASKS_DB)) return { object: "database", id, data_sources: [{ id: TASKS_SOURCE }] };
    if (kind === "data_sources" && bare(id) === bare(TASKS_SOURCE)) {
      const options = Object.keys(STATUS_GROUP).map((name, i) => ({ id: `o${i}`, name }));
      const groups = ["To-do", "In progress", "Complete"].map((g) => ({ name: g, option_ids: options.filter((o) => STATUS_GROUP[o.name] === g).map((o) => o.id) }));
      return { object: "data_source", properties: { Status: { type: "status", status: { options, groups } } } };
    }
    const r = byPage.get(bare(id ?? ""));
    if (kind !== "pages" || !r || missing.has(r.key)) throw new Refused(`${id} can't be shown to be inside the test space (GET /pages/${id}: 404 object_not_found)`);
    if (tail === "markdown") return { object: "page_markdown", id, markdown: extra[r.key] ?? asNotionReads(bodyOf(r, placeholderPage)) };
    const p = r.properties;
    const at = p["Accepted at"]?.value?.start;
    return { object: "page", id, last_edited_time: `${A}T06:00:00.000Z`, in_trash: trashed.has(r.key), properties: {
      Name: { type: "title", title: [{ plain_text: p.Name.value }] },
      ...(p.Status ? { Status: { type: "status", status: { name: p.Status.value } } } : {}),
      Accepted: { type: "checkbox", checkbox: p.Accepted?.value === true },
      "Accepted at": { type: "date", date: at ? { start: /T\d\d:\d\d:\d\d$/.test(at) ? `${at}.000+00:00` : at } : null },
    } };
  };
  return { call, calls };
}

const out = temp("brain");
const made = spawnSync(process.execPath, [join(ROOT, "eval/reference-brain/make-brain.mjs"), out, "--anchor", A], { encoding: "utf8" });
const brain = join(out, "brain");
const expectedBrain = made.status === 0 ? JSON.parse(readFileSync(join(out, "expected-brain.json"), "utf8")) : null;
const brainJson = made.status === 0 ? JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")) : null;
const cli = (args) => ({ json: brainCli(brain, today, args), stderr: "" });
const databases = () => ({ ...brainJson.notion.databases, tasks: TASKS_DB });
// readRows' rows of the Documents: their page, Brain ID and Origin (state.mjs `plain`).
const rows = records.rows.filter((r) => r.database === "Documents").map((r) => ({ page: bare(placeholderPage(r.key)), key: r.key, database: "Documents", props: { "Brain ID": r.brain_id ?? null, Origin: r.properties.Origin?.value ?? null } }));

/** What reset.mjs --pull saves: the query replies alone. */
function pulled(dir) {
  mkdirSync(dir, { recursive: true });
  for (const [name, value] of snapshotFiles({ records, page: placeholderPage, databases: databases(), tracked: [], edited: writtenAt(A) })) if (!name.endsWith("-rows.json")) writeFileSync(join(dir, name), JSON.stringify(value));
  return { dir, snapshot: join(dir, "..", "snapshot") };
}

test("sync-pull: with the rows file read through the guard, the plan holds exactly the planted items (CC-447)", async () => {
  assert.equal(made.status, 0, made.stderr || made.stdout);
  const s = scenarios().find((x) => x.id === "sync-pull");
  const guard = fakeGuard();
  const ctx = { expectedBrain, state: { databases: databases() } };
  const checks = await s.judge({ cli, ctx, rows, pull: async () => pulled(join(temp("round"), "pull")), planCounts, guard, brainJson });
  assert.deepEqual(checks.filter((c) => !c.ok), [], JSON.stringify(checks.filter((c) => !c.ok)));
  assert.ok(checks.some((c) => c.name === "plan tracked_tasks" && c.ok));
  assert.ok(checks.some((c) => c.name === "plan wording_held" && c.ok));
  // Every read went through the guard: the tracked task, the Status groups and each wording page with its Markdown.
  const wording = rows.filter((r) => r.props["Brain ID"] && ["Promoted", "Workflow", "Report"].includes(r.props.Origin)).length;
  assert.equal(guard.calls.filter((c) => c.endsWith("/markdown")).length, wording);
  assert.ok(guard.calls.some((c) => c.startsWith("GET /data_sources/")));
});

test("sync-pull: without the rows file the plan misses the tracked task and the wording, as the first run found", async () => {
  assert.equal(made.status, 0);
  const dir = pulled(join(temp("bare"), "pull"));
  const snap = cli(["sync", "snapshot", "--input", dir.dir, "--output", dir.snapshot]);
  assert.ok(snap.json.ok, JSON.stringify(snap.json.error));
  const got = planCounts(cli(["sync", "plan", "--input", dir.snapshot]).json.data);
  assert.equal(got.tracked_tasks, undefined);
  assert.equal(got.wording_held, undefined);
  assert.equal(expectedBrain.plan.tracked_tasks, 1);
});

test("the rows file: a trashed task is gone, a task Notion can't find is unreadable, a proposal toggle is reported", async () => {
  assert.equal(made.status, 0);
  const tracked = cli(["sync", "tracked"]).json.data.tracked;
  assert.equal(tracked.length >= 1, true);
  const key = records.rows.find((r) => bare(placeholderPage(r.key)) === bare(tracked[0].page_id)).key;
  const gone = await pulledRows({ cli, guard: fakeGuard({ trashed: new Set([key]) }), brainJson, databases: databases(), rows: [] });
  assert.equal(gone.rows[0].gone, true);
  assert.equal(gone.rows[0].status_group, { "To-do": "todo", "In progress": "in_progress", Complete: "complete" }[STATUS_GROUP[records.rows.find((r) => r.key === key).properties.Status.value]]);
  const lost = await pulledRows({ cli, guard: fakeGuard({ missing: new Set([key]) }), brainJson, databases: databases(), rows: [] });
  assert.deepEqual(lost.rows[0], { database: "tasks", page_id: tracked[0].page_id, last_edited: null, properties: {}, unreadable: true });
  const doc = rows.find((r) => r.key === "doc:studio-handbook");
  const revised = await pulledRows({ cli, guard: fakeGuard({ extra: { "doc:studio-handbook": "## Hours\nCore hours 10:00 to 16:00.\n<details>\n<summary>Proposed revision</summary>\n\tCore hours 9:00 to 15:00.\n</details>\n" } }), brainJson, databases: databases(), rows: [doc] });
  const w = revised.rows.find((r) => r.database === "documents").wording;
  assert.equal(w.pending_revision, true);
  assert.equal(w.body_markdown, "## Hours\n\nCore hours 10:00 to 16:00.\n", "the proposal toggle is left out of the body");
});

test("the skill's conversion of a Markdown read: blocks, lists, toggles, dates, mentions, and what it can't convert", () => {
  assert.equal(convertMarkdown("## Go-live\nDana confirmed April.\n- [ ] Pilot\n- [ ] Tablets\n## Next\nNothing.").body_markdown, "## Go-live\n\nDana confirmed April.\n\n- [ ] Pilot\n- [ ] Tablets\n\n## Next\n\nNothing.\n");
  assert.equal(convertMarkdown("Met on <mention-date start=\"2026-11-14\"/>, again <mention-date start=\"2026-11-14\" startTime=\"10:30\" timeZone=\"Etc/GMT-1\"/>.").body_markdown, "Met on 2026-11-14, again 2026-11-14T10:30:00.000+01:00.\n");
  assert.equal(convertMarkdown("See <mention-page url=\"https://www.notion.so/0123456789abcdef0123456789abcdef\">Harbor</mention-page>.").body_markdown, "See [Harbor](notion-page:01234567-89ab-cdef-0123-456789abcdef).\n");
  assert.equal(convertMarkdown("").body_markdown, "");
  assert.deepEqual(convertMarkdown("<table>\n<tr><td>a</td></tr>\n</table>"), { body_markdown: null, unconvertible: true, pending_revision: false, pending_refresh: false });
  assert.equal(convertMarkdown("At <mention-date start=\"2026-11-14\" startTime=\"10:30\" timeZone=\"Europe/Madrid\"/>").unconvertible, true, "a named zone is never worked out from memory");
});

test("sync-pull sets aside only the goals' Progress the space computes", () => {
  const plan = { updates: [
    { id: "gol-aaaaaaaa", notion_fields: { as_of: "x", status: "Active", progress: 0.5, archived: false } },
    { id: "gol-aaaaaaaa", notion_fields: { as_of: "x", status: "Active", archived: false, key_results: [{ page_id: "k" }] } },
    { id: "gol-bbbbbbbb", notion_fields: { as_of: "x", status: "Active", progress: 0.2, archived: false }, published: { Name: "x" } },
    { id: "prj-cccccccc", notion_fields: { as_of: "x", status: "Active" } },
  ] };
  const { plan: kept, aside } = withoutComputedProgress(plan);
  assert.equal(aside, 1);
  assert.deepEqual(kept.updates.map((u) => u.id), ["gol-aaaaaaaa", "gol-bbbbbbbb", "prj-cccccccc"]);
});
