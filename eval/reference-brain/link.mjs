#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./build.mjs";
import { idFor, pageUrls, placeholderPage } from "./ids.mjs";
import { DATABASES, MIRRORS } from "./schema.mjs";
import { withoutFreshnessLine } from "../../src/lib/report-freshness.ts";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "cli.ts");
const sha = (text) => `sha256:${createHash("sha256").update(text).digest("hex")}`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const comparedBody = (record, body) => (record.properties.Origin?.value === "Report" ? withoutFreshnessLine(body) : body);
export const databaseKey = (name) => name.toLowerCase().replace(/ /g, "_");
export const placeholderDatabases = () => Object.fromEntries(Object.keys(DATABASES).map((name) => [databaseKey(name), placeholderPage(`database:${databaseKey(name)}`)]));

const dayBefore = (anchor, days) => new Date(Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7) - 1, +anchor.slice(8, 10)) - days * 86400000).toISOString().slice(0, 10);
export const syncedAt = (anchor) => `${dayBefore(anchor, 1)}T07:15:00Z`;
export const writtenAt = (anchor) => `${anchor}T06:00:00Z`;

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

const zoned = (start) => (/T\d\d:\d\d:\d\d$/.test(start) ? `${start}Z` : start);
export const bodyOf = (record, page) => { const text = pageUrls(record.body, page).replace(/\s+$/, ""); return text === "" ? "" : `${text}\n`; };

function normalValue(type, value, page) {
  if (type === "relation") return (value ?? []).map(page).sort();
  if (type === "checkbox") return value === true;
  if (type === "date") return value ? { start: zoned(value.start), end: value.end ?? null } : null;
  if (type === "number") return value ?? null;
  if (type === "multi_select") return value ?? [];
  return value === undefined || value === "" ? null : value;
}

export function normalized(record, page) {
  return Object.fromEntries(Object.entries(DATABASES[record.database].properties).map(([name, p]) => [name, normalValue(p.type.split(":")[0], record.properties[name]?.value, page)]));
}

function mirrored(record, records, page) {
  const out = {};
  for (const [name, [database, property]] of Object.entries(MIRRORS[record.database] ?? {}))
    out[name] = records.rows.filter((r) => r.database === database && (r.properties[property]?.value ?? []).includes(record.key)).map((r) => page(r.key)).sort();
  return out;
}

export function atLastSync(record, records, page) {
  const then = Object.fromEntries(Object.entries(record.at_sync ?? {}).map(([name, p]) => [name, normalValue(p.type, p.value, page)]));
  return { ...normalized(record, page), ...mirrored(record, records, page), ...then };
}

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
    else properties[name] = { type, [type]: v };
  }
  return { object: "page", id: page(record.key), created_time: edited, last_edited_time: edited, parent: { type: "database_id", database_id: databases[databaseKey(record.database)] }, properties };
}

const STATUS_GROUP = { Someday: "todo", "To Do": "todo", "Waiting On": "in_progress", Doing: "in_progress", Done: "complete", "Won't Do": "complete" };
const WORDING_ORIGINS = new Set(["Promoted", "Workflow", "Report"]);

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

export function planCounts(plan) {
  const tally = (list, key) => Object.fromEntries(Object.entries(list.reduce((t, x) => ({ ...t, [x[key]]: (t[x[key]] ?? 0) + 1 }), {})).sort());
  const out = {};
  for (const [name, value] of Object.entries(plan)) if (Array.isArray(value) && value.length > 0) out[name] = value.length;
  return { ...out, conflicts_by_code: tally(plan.conflicts, "code"), ignored_by_reason: tally(plan.ignored, "reason"), wording_by_reason: tally([...plan.wording_waiting, ...plan.wording_held], "reason") };
}

const empty = (v) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
const fold = (name, v) => (Array.isArray(v) ? [...v].sort() : name === "Lifecycle" && typeof v === "string" ? v.toLowerCase() : v === "" ? null : v);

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
          const notionBody = map ? map[row.key]?.notion_body : sha(comparedBody(row, body));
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

export function link({ out, anchor, map = null }) {
  const brain = join(out, "brain");
  const now = syncedAt(anchor);
  const { records } = build(anchor);
  const page = (key) => map?.[key]?.page ?? placeholderPage(key);
  const remainder = [];

  const ownFiles = [".gitignore", "_runs"].filter((name) => !existsSync(join(brain, name)));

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
  const named = new Set(rendered.data.items.map((i) => i.page_id));
  for (const r of records.rows) if (r.brain_id && !["Tasks", "Key Results"].includes(r.database) && !named.has(page(r.key))) remainder.push({ kind: "no_item", key: r.key, database: databaseKey(r.database), id: r.brain_id });

  const again = render();
  if (!again.ok) throw new Error(`sync render: ${JSON.stringify(again.error)}`);
  const known = new Set(remainder.map((x) => x.id));
  for (const item of again.data.items) if (!known.has(item.id)) remainder.push({ kind: "still_changed", id: item.id, database: item.database, properties: Object.keys(item.properties).filter((p) => p !== "Last Synced") });

  for (const name of ownFiles) rmSync(join(brain, name), { recursive: true, force: true });
  return { now, recorded: compared.records.length, baselines: plan.updates.length, views, still_changed: again.data.items.length, remainder };
}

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
