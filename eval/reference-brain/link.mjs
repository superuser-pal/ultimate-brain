#!/usr/bin/env node
// Links the two sides of the reference brain (CC-424, decision 0118 §3 and §5): after it, the Git brain is in the state
// "synced yesterday at 07:15", for the rows of notion-records.json. It hand-builds no baseline: the product writes them.
//
//   node eval/reference-brain/link.mjs <out-dir> --anchor YYYY-MM-DD [--map <map.json>]
//
// <out-dir> is what make-brain.mjs wrote (make-brain.mjs runs this as its last step, so one command gives the finished
// brain). The steps, each one the product's own command (spec/cli.md §5.14), on <out-dir>/brain:
//   1. `sync snapshot`, `sync plan` on the rows the brain had read by then (`heldAtLastSync`) and `sync apply` of that plan
//      (`notion_fields`, body baselines), then `views`, so step 2 renders every brief (CC-477); a view's id is ids.mjs's.
//   2. A pull with no rows, then `sync render --changed` with its plan: every rendered property of every item is compared with the seed's row of the same page
//      (the rules are in `compare`, below). What agrees goes to `sync record`, which writes `notion_published`,
//      `last_synced` and a Factory entry's `published`.
//   3. `sync render --changed` again: what it still selects is part of the remainder.
// It returns, and prints, the remainder: every row, note or property that does not agree. An empty one means both
// outputs describe one world. Deterministic: `--now` is the anchor's eve at 07:15 UTC; no clock, no randomness.
// It reads and writes no Notion and no brain but <out-dir>/brain.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./build.mjs";
import { idFor, pageUrls, placeholderPage } from "./ids.mjs";
import { DATABASES, MIRRORS } from "./schema.mjs";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "cli.ts");
const sha = (text) => `sha256:${createHash("sha256").update(text).digest("hex")}`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A seed database's key in brain.json: `notion.databases`, or `tasks` for `notion.tasks.database` (cli.md §5.14.1). */
export const databaseKey = (name) => name.toLowerCase().replace(/ /g, "_");
/** The database ids of a space nobody wrote: placeholders from the key, as a page's is (ids.mjs). */
export const placeholderDatabases = () => Object.fromEntries(Object.keys(DATABASES).map((name) => [databaseKey(name), placeholderPage(`database:${databaseKey(name)}`)]));

const dayBefore = (anchor, days) => new Date(Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7) - 1, +anchor.slice(8, 10)) - days * 86400000).toISOString().slice(0, 10);
/** When the brain last synced: the anchor's eve at 07:15 UTC, the Last Synced the seed gives its rows (build.mjs). */
export const syncedAt = (anchor) => `${dayBefore(anchor, 1)}T07:15:00Z`;
/** When the space was written: the anchor's day. Notion sets every page's last edit then (README, "What it can't set"). */
export const writtenAt = (anchor) => `${anchor}T06:00:00Z`;

/** Runs one `brain` command on the brain at `brain`, at `now`, and returns its JSON envelope. */
export function brainCli(brain, now, args, input) {
  const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...args, "--brain", brain, "--json", "--now", now], { encoding: "utf8", input, maxBuffer: 1 << 28 });
  let reply;
  try { reply = JSON.parse(run.stdout); } catch { throw new Error(`brain ${args.join(" ")} gave no JSON (exit ${run.status}): ${run.stderr || run.stdout}`); }
  return reply;
}

export function writeViews(brain, now) {
  const reply = brainCli(brain, now, ["views"]);
  if (!reply.ok) throw new Error(`brain views: ${JSON.stringify(reply.error ?? reply.data?.errors)}`);
  const first = /^---\nid: vw-[0-9a-z]{8}\n/;
  for (const path of reply.data.created) {
    const file = join(brain, path);
    const text = readFileSync(file, "utf8");
    if (!first.test(text)) throw new Error(`brain views created ${path} with no id line first`);
    writeFileSync(file, text.replace(first, `---\nid: ${idFor("vw", `view:${path}`)}\n`));
  }
  return { written: reply.data.written, created: reply.data.created };
}

// ---- The seed's rows as Notion holds them --------------------------------------------------------------------------

/** A seed time is wall-clock time with no zone (build.mjs); the space of the offline run is on UTC. */
const zoned = (start) => (/T\d\d:\d\d:\d\d$/.test(start) ? `${start}Z` : start);
/** The page body a record gives, as Markdown that ends with one newline (cli.md §5.14.7), page links resolved. */
export const bodyOf = (record, page) => { const text = pageUrls(record.body, page).replace(/\s+$/, ""); return text === "" ? "" : `${text}\n`; };

/** One typed value of a record in the normalized form of cli.md §5.14.1; `undefined` (the row doesn't carry it) is empty. */
function normalValue(type, value, page) {
  if (type === "relation") return (value ?? []).map(page).sort();
  if (type === "checkbox") return value === true;
  if (type === "date") return value ? { start: zoned(value.start), end: value.end ?? null } : null;
  if (type === "number") return value ?? null;
  if (type === "multi_select") return value ?? [];
  return value === undefined || value === "" ? null : value;
}

/** One record's properties as Notion holds them, normalized: every property of its database, the ones it writes. */
export function normalized(record, page) {
  return Object.fromEntries(Object.entries(DATABASES[record.database].properties).map(([name, p]) => [name, normalValue(p.type.split(":")[0], record.properties[name]?.value, page)]));
}

/**
 * The side of a two-way relation that Notion fills (schema.mjs MIRRORS): the pages of the rows that name this one.
 * An Inbox row's Documents are the Documents rows whose Sources hold it.
 */
function mirrored(record, records, page) {
  const out = {};
  for (const [name, [database, property]] of Object.entries(MIRRORS[record.database] ?? {}))
    out[name] = records.rows.filter((r) => r.database === database && (r.properties[property]?.value ?? []).includes(record.key)).map((r) => page(r.key)).sort();
  return out;
}

/** What the row held when the brain last synced: what it holds now, but for the properties its `at_sync` names. */
export function atLastSync(record, records, page) {
  const then = Object.fromEntries(Object.entries(record.at_sync ?? {}).map(([name, p]) => [name, normalValue(p.type, p.value, page)]));
  return { ...normalized(record, page), ...mirrored(record, records, page), ...then };
}

/** The same row as one page of a Notion data source query reply, which `brain sync snapshot` reads (cli.md §5.14.10). */
export function pageObject(record, page, databases, edited) {
  const values = normalized(record, page);
  const properties = {};
  for (const [name, p] of Object.entries(DATABASES[record.database].properties)) {
    const type = p.type.split(":")[0];
    const v = values[name];
    if (type === "title") properties[name] = { type: "title", title: v === null ? [] : [{ plain_text: v }] };
    else if (type === "text") properties[name] = { type: "rich_text", rich_text: v === null ? [] : [{ plain_text: v }] };
    else if (type === "select" || type === "status") properties[name] = { type, [type]: v === null ? null : { name: v } };
    else if (type === "multi_select") properties[name] = { type, multi_select: v.map((name) => ({ name })) };
    else if (type === "relation") properties[name] = { type, relation: v.map((id) => ({ id })), has_more: false };
    else properties[name] = { type, [type]: v }; // checkbox, date, number, email, url
  }
  return { object: "page", id: page(record.key), created_time: edited, last_edited_time: edited, parent: { type: "database_id", database_id: databases[databaseKey(record.database)] }, properties };
}

const STATUS_GROUP = { Someday: "todo", "To Do": "todo", "Waiting On": "in_progress", Doing: "in_progress", Done: "complete", "Won't Do": "complete" };
const WORDING_ORIGINS = new Set(["Promoted", "Workflow", "Report"]);

/**
 * The files a sync skill would save from the space the records describe, for `brain sync snapshot`: one query reply per
 * snapshot database (Meetings and Factories are none, cli.md §5.14.1) and one rows file with the tracked tasks, read by
 * page id, and the `wording` of each Document whose body may be written in Notion (§5.14.7). `tracked` is `sync tracked`'s
 * list. `edited` is every page's last edit.
 */
export function snapshotFiles({ records, page, databases, tracked = [], edited, read = bodyOf }) {
  const files = new Map();
  for (const name of Object.keys(DATABASES)) {
    if (name === "Meetings" || name === "Factories") continue;
    const results = records.rows.filter((r) => r.database === name).map((r) => pageObject(r, page, databases, edited));
    files.set(`${databaseKey(name)}.1.json`, { object: "list", results, has_more: false, next_cursor: null });
  }
  const byPage = new Map(records.rows.map((r) => [page(r.key), r]));
  const rows = [];
  for (const t of tracked) {
    const r = byPage.get(t.page_id);
    if (!r) { rows.push({ database: "tasks", page_id: t.page_id, last_edited: null, properties: {}, unreadable: true }); continue; }
    const status = r.properties.Status?.value ?? null;
    rows.push({ database: "tasks", page_id: t.page_id, last_edited: edited, properties: { Name: r.properties.Name.value, Status: status }, status_group: status === null ? null : STATUS_GROUP[status] });
  }
  for (const r of records.rows.filter((r) => r.database === "Documents" && r.brain_id && WORDING_ORIGINS.has(r.properties.Origin?.value))) {
    const at = r.properties["Accepted at"]?.value;
    rows.push({ database: "documents", page_id: page(r.key), last_edited: edited, properties: { "Brain ID": r.brain_id }, wording: {
      accepted: r.properties.Accepted?.value === true, accepted_at: at ? zoned(at.start) : null, page_edited_at: edited,
      body_markdown: read(r, page), unconvertible: false, pending_revision: false, pending_refresh: false,
    } });
  }
  files.set("rows.json", { rows });
  return files;
}

/** Runs the product's `sync snapshot` and `sync plan` on the records, as a catch-up at `now` would. Returns the plan. */
export function planOf({ brain, records, page, now, edited, read = bodyOf, tracked = brainCli(brain, now, ["sync", "tracked"]).data.tracked }) {
  const databases = databasesOf(brain);
  const work = mkdtempSync(join(tmpdir(), "reference-brain-link-"));
  try {
    for (const [name, value] of snapshotFiles({ records, page, databases, tracked, edited, read })) {
      writeFileSync(join(work, name), JSON.stringify(value));
      utimesSync(join(work, name), new Date(now), new Date(now));
    }
    const out = join(work, "snapshot");
    const snap = brainCli(brain, now, ["sync", "snapshot", "--input", work, "--output", out]);
    if (!snap.ok) throw new Error(`sync snapshot: ${JSON.stringify(snap.error)}`);
    const plan = brainCli(brain, now, ["sync", "plan", "--input", out]);
    if (!plan.ok) throw new Error(`sync plan: ${JSON.stringify(plan.error)}`);
    return { plan: plan.data, snapshot: snap.data, warnings: snap.warnings ?? [] };
  } finally { rmSync(work, { recursive: true, force: true }); }
}

function databasesOf(brain) {
  const notion = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).notion;
  return { ...notion.databases, tasks: notion.tasks.database };
}

/** A plan as counts: each array's length, and the conflicts and ignored rows by code. What a test holds a plan to. */
export function planCounts(plan) {
  const tally = (list, key) => Object.fromEntries(Object.entries(list.reduce((t, x) => ({ ...t, [x[key]]: (t[x[key]] ?? 0) + 1 }), {})).sort());
  const out = {};
  for (const [name, value] of Object.entries(plan)) if (Array.isArray(value) && value.length > 0) out[name] = value.length;
  return { ...out, conflicts_by_code: tally(plan.conflicts, "code"), ignored_by_reason: tally(plan.ignored, "reason"), wording_by_reason: tally([...plan.wording_waiting, ...plan.wording_held], "reason") };
}

// ---- Comparing what the brain would publish with what the seed's row holds -----------------------------------------

const empty = (v) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
// Relations compare as sorted lists, Lifecycle whatever its case, and an empty text is null (cli.md §5.14, three-way comparison).
const fold = (name, v) => (Array.isArray(v) ? [...v].sort() : name === "Lifecycle" && typeof v === "string" ? v.toLowerCase() : v === "" ? null : v);

/**
 * Compares each render item with the seed's row of the same page, as the row was at the last sync (a record's
 * `at_sync` says where it has changed since). For every key of the item's `published` (cli.md §5.14.4: B, the new
 * baseline once a write succeeds):
 * - a property agrees when the row holds the same normalized value (§5.14.1): relations as sorted page ids, dates as
 *   `{start, end}`, an empty text as null, Lifecycle whatever its case;
 * - an *if empty* property agrees too when the row already holds something: the skill would have written nothing;
 * - an *add* relation agrees when the row holds every page the brain names;
 * - `@content` of a `body` agrees when the row's page body is that text; with it go `@git_body` and `@notion_body`, the
 *   hash of that text as Notion gives it back (§5.14.7);
 * - `@content` of `sections` (a project's Project brief and Decision log toggles, an area's Area brain brief; each "Brief" before 0.19.0) is taken as rendered: a record has
 *   no toggle, and the text inside one is `brain views`' to write (README, "What the linking can't compare");
 * - any other `@` key (`@fixes`) is the brain's own count, taken as rendered.
 * An item with no row (a `create`) and a property that differs go to the remainder. Returns the records to pass to
 * `sync record`, each with only what agreed, and the remainder.
 */
export function compare({ items, records, page, map = null, now }) {
  const byPage = new Map(records.rows.map((r) => [page(r.key), r]));
  const out = [], remainder = [];
  for (const item of items) {
    const row = item.page_id ? byPage.get(item.page_id) : undefined;
    if (!row || item.action !== "update") { remainder.push({ kind: "no_row", id: item.id, type: item.type, database: item.database, title: item.properties.Name?.value ?? null }); continue; }
    if (row.brain_id !== item.id) { remainder.push({ kind: "brain_id", id: item.id, key: row.key, notion: row.brain_id }); continue; }
    const n = atLastSync(row, records, page);
    const published = {};
    for (const [name, b] of Object.entries(item.published)) {
      if (name === "@content") {
        if (item.body === null) { if (item.sections !== null) published[name] = b; continue; }
        const body = bodyOf(row, page);
        if (body.trimEnd() !== item.body.trimEnd()) { remainder.push({ kind: "body", id: item.id, key: row.key, database: item.database, notion: body, brain: item.body }); continue; }
        if (Object.hasOwn(item.published, "@git_body")) {
          const notionBody = map ? map[row.key]?.notion_body : sha(body);
          if (!notionBody) { remainder.push({ kind: "no_read_back", id: item.id, key: row.key, database: item.database }); continue; }
          Object.assign(published, { [name]: b, "@git_body": item.published["@git_body"], "@notion_body": notionBody });
        } else published[name] = b;
        continue;
      }
      if (name === "@git_body") continue;
      if (name.startsWith("@")) { published[name] = b; continue; }
      if (!Object.hasOwn(n, name)) { remainder.push({ kind: "property", id: item.id, key: row.key, database: item.database, property: name, notion: "(the schema has no such property)", brain: b }); continue; }
      const mode = item.properties[name]?.mode;
      const [nv, bv] = [fold(name, n[name]), fold(name, b)];
      const agrees = same(nv, bv) || (empty(nv) && empty(bv)) || (mode === "if_empty" && !empty(nv)) || (mode === "add" && Array.isArray(nv) && bv.every((id) => nv.includes(id)));
      if (agrees) published[name] = b;
      else remainder.push({ kind: "property", id: item.id, key: row.key, database: item.database, property: name, ...(mode ? { mode } : {}), notion: n[name], brain: b });
    }
    out.push({ id: item.id, notion: item.page_id, synced_at: now, published });
  }
  return { records: out, remainder };
}

const heldAtLastSync = (records) => ({ ...records, rows: records.rows.filter((r) => r.database !== "Key Results" && (r.database !== "People" || r.brain_id)) });

const EXECUTED = ["create", "updates", "corrections", "withdrawn", "tracked_tasks", "accepted_wording"];

/** Links the brain at `<out>/brain` to the seed's rows. Returns `{ now, recorded, baselines, remainder }`. */
export function link({ out, anchor, map = null }) {
  const brain = join(out, "brain");
  const now = syncedAt(anchor);
  const { records } = build(anchor);
  const page = (key) => map?.[key]?.page ?? placeholderPage(key);
  const remainder = [];

  const ownFiles = [".gitignore", "_runs"].filter((name) => !existsSync(join(brain, name)));

  // 1. What Notion owns, and the body baselines of the pages already in step, from the product's own plan.
  // A goal's Key Results are left out (README): the next plan brings them in, one update per goal.
  const { plan } = planOf({ brain, records: heldAtLastSync(records), page, now, edited: now, tracked: [] });
  const more = EXECUTED.filter((name) => name !== "updates" && plan[name].length > 0);
  if (more.length) throw new Error(`the plan of the last sync would apply more than updates: ${more.join(", ")}`);
  for (const u of plan.updates) for (const key of Object.keys(u)) if (!["id", "notion_fields", "published"].includes(key)) remainder.push({ kind: "plan_update", id: u.id, property: key, notion: u[key] });
  const applied = brainCli(brain, now, ["sync", "apply", "--input", "-"], JSON.stringify(plan));
  if (!applied.ok || applied.data.updates.some((u) => u.result === "failed")) throw new Error(`sync apply: ${JSON.stringify(applied.error ?? applied.data.updates.filter((u) => u.result === "failed"))}`);
  const record = (entries) => {
    const reply = brainCli(brain, now, ["sync", "record", "--input", "-"], JSON.stringify({ records: entries }));
    if (!reply.ok || reply.data.records.some((r) => r.result === "failed")) throw new Error(`sync record: ${JSON.stringify(reply.error ?? reply.data.records.filter((r) => r.result === "failed"))}`);
  };
  const byId = new Map(records.rows.filter((r) => r.brain_id).map((r) => [r.brain_id, r.key]));
  const recordReadBacks = () => {
    const entries = [];
    for (const u of map ? plan.updates : []) {
      if (!u.published || !Object.hasOwn(u.published, "@notion_body")) continue;
      const key = byId.get(u.id);
      const hash = map[key]?.notion_body;
      if (!hash) remainder.push({ kind: "no_read_back", id: u.id, key, database: "documents" });
      entries.push({ id: u.id, notion: page(key), synced_at: now, published: hash ? { "@notion_body": hash } : { "@notion_body": null, "@git_body": null } });
    }
    if (entries.length) record(entries);
  };
  const views = writeViews(brain, now);

  // 2. What the brain publishes, compared with the rows; what agrees is recorded by the product.
  const { plan: behind } = planOf({ brain, records: { rows: [] }, page, now, edited: now, tracked: [] });
  const render = () => brainCli(brain, now, ["sync", "render", "--changed", "--plan", "-"], JSON.stringify(behind));
  recordReadBacks();
  const rendered = render();
  if (!rendered.ok) throw new Error(`sync render: ${JSON.stringify(rendered.error)}`);
  for (const e of rendered.data.errors) remainder.push({ kind: "render_error", ...e });
  for (const w of rendered.warnings ?? []) remainder.push({ kind: "render_warning", ...w });
  const compared = compare({ items: rendered.data.items, records, page, map, now });
  remainder.push(...compared.remainder);
  record(compared.records);
  // A row the brain is said to hold, in a database it publishes to, that no item named.
  const named = new Set(rendered.data.items.map((i) => i.page_id));
  for (const r of records.rows) if (r.brain_id && !["Tasks", "Key Results"].includes(r.database) && !named.has(page(r.key))) remainder.push({ kind: "no_item", key: r.key, database: databaseKey(r.database), id: r.brain_id });

  // 3. What is still to publish after that.
  const again = render();
  if (!again.ok) throw new Error(`sync render: ${JSON.stringify(again.error)}`);
  const known = new Set(remainder.map((x) => x.id));
  for (const item of again.data.items) if (!known.has(item.id)) remainder.push({ kind: "still_changed", id: item.id, database: item.database, properties: Object.keys(item.properties).filter((p) => p !== "Last Synced") });

  for (const name of ownFiles) rmSync(join(brain, name), { recursive: true, force: true });
  return { now, recorded: compared.records.length, baselines: plan.updates.length, views, still_changed: again.data.items.length, remainder };
}

/** The remainder as counts by kind, database and property, for a short report. */
export function remainderCounts(remainder) {
  const t = {};
  for (const x of remainder) { const k = [x.kind, x.database, x.property].filter(Boolean).join(" · "); t[k] = (t[k] ?? 0) + 1; }
  return Object.fromEntries(Object.entries(t).sort());
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const arg = (name) => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1]; };
  const out = args[0], anchor = arg("--anchor"), mapFile = arg("--map");
  if (!out || out.startsWith("--") || !anchor || !/^\d{4}-\d{2}-\d{2}$/.test(anchor)) {
    console.error("usage: link.mjs <out-dir> --anchor YYYY-MM-DD [--map <map.json>] [--remainder <file>]");
    process.exit(2);
  }
  const result = link({ out, anchor, map: mapFile ? JSON.parse(readFileSync(mapFile, "utf8")) : null });
  if (arg("--remainder")) writeFileSync(arg("--remainder"), JSON.stringify(result.remainder, null, 1) + "\n");
  console.log(JSON.stringify({ now: result.now, recorded: result.recorded, baselines: result.baselines, still_changed: result.still_changed, remainder: remainderCounts(result.remainder) }, null, 1));
  process.exit(result.remainder.length ? 1 : 0);
}
