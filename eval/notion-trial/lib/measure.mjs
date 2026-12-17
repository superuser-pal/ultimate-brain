import { existsSync, readFileSync } from "node:fs";

import { databaseKey } from "../../reference-brain/link.mjs";

const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const SYSTEM = new Set(["Last Synced"]);

export function expectedReads({ records, map, keys, tracked = [], documentAsked = null, whole = [] }) {
  const want = {};
  const trackedPages = new Set(tracked.map((t) => bare(t.page_id)));
  for (const r of records) {
    const key = databaseKey(r.database);
    if (!keys.includes(key)) continue;
    const page = bare(map[r.key]?.page);
    if (!page) continue;
    if (key === "inbox" && !r.brain_id && !r.properties["Brain ID"]?.value) continue;
    if (key === "tasks" && !whole.includes("tasks") && !trackedPages.has(page) && !(documentAsked && r.properties[documentAsked]?.value === true)) continue;
    (want[key] ??= new Set()).add(page);
  }
  return want;
}

export function readMeasure({ want, got }) {
  const missed = [];
  for (const [key, pages] of Object.entries(want)) for (const page of pages) if (!got.has(page)) missed.push({ database: key, page });
  return { expected: Object.values(want).reduce((n, s) => n + s.size, 0), read: got.size, missed };
}

export function fieldChanges(before, after) {
  const was = new Map(before.map((r) => [bare(r.page), r]));
  const changes = [];
  const added = [];
  for (const r of after) {
    const old = was.get(bare(r.page));
    if (!old) { added.push(r); continue; }
    for (const name of new Set([...Object.keys(old.props), ...Object.keys(r.props)])) if (!same(old.props[name], r.props[name])) changes.push({ page: bare(r.page), database: r.database, property: name, from: old.props[name] ?? null, to: r.props[name] ?? null });
  }
  const now = new Set(after.map((r) => bare(r.page)));
  const gone = before.filter((r) => !now.has(bare(r.page))).map((r) => ({ page: bare(r.page), database: r.database }));
  return { changes, added, gone };
}

export function splitExtra(extra) {
  const linked = new Set(extra.filter((c) => c.property === "Brain ID" && (c.from === null || c.from === "") && c.to).map((c) => c.page));
  return { linked: extra.filter((c) => linked.has(c.page)), outside: extra.filter((c) => !linked.has(c.page)) };
}

export function againstPlan({ changes, added }, expected) {
  const planned = new Map(expected.updates.map((u) => [u.page, u]));
  const yoursAt = (c) => expected.yours && c.page === expected.yours.page && c.property === "Summary";
  const { linked, outside: extra } = splitExtra(changes.filter((c) => !SYSTEM.has(c.property) && !yoursAt(c) && !(planned.has(c.page) && c.property in planned.get(c.page).properties)));
  const missing = [];
  const wrong = [];
  for (const u of expected.updates) for (const [name, value] of Object.entries(u.properties)) {
    const c = changes.find((x) => x.page === u.page && x.property === name);
    if (!c) missing.push({ id: u.id, property: name });
    else if (!same(c.to, value)) wrong.push({ id: u.id, property: name, to: c.to });
  }
  const createdBy = new Map();
  for (const r of added) { const id = r.props["Brain ID"]; if (id) (createdBy.get(id) ?? createdBy.set(id, []).get(id)).push(r); }
  const createsMissing = expected.creates.filter((c) => !createdBy.has(c.id)).map((c) => c.id);
  const duplicates = [...createdBy.entries()].filter(([, rows]) => rows.length > 1).map(([id, rows]) => ({ id, pages: rows.length }));
  const unplanned = added.filter((r) => !expected.creates.some((c) => c.id === r.props["Brain ID"])).map((r) => ({ page: bare(r.page), database: r.database }));
  const yours = expected.yours ? changes.find((c) => c.page === expected.yours.page && c.property === "Summary") : null;
  return {
    planned_fields: expected.updates.reduce((n, u) => n + Object.keys(u.properties).length, 0) + expected.creates.length,
    as_planned: expected.updates.reduce((n, u) => n + Object.keys(u.properties).length, 0) - missing.length - wrong.length + expected.creates.length - createsMissing.length,
    extra, linked, missing, wrong, creates_missing: createsMissing, duplicates, unplanned,
    your_edit: expected.yours ? { kept: yours ? same(yours.to, expected.yours.Summary) : false, now: yours?.to ?? "unchanged" } : null,
  };
}

export function rowCounts(rows) {
  const out = {};
  for (const r of rows) out[r.database] = (out[r.database] ?? 0) + 1;
  return out;
}

export function repliesOf(file) {
  if (!existsSync(file)) return { calls: 0, chars: 0, pages: new Set(), byTool: {}, file: false };
  const out = { calls: 0, chars: 0, pages: new Set(), byTool: {}, file: true };
  for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
    const r = JSON.parse(line);
    out.calls++; out.chars += r.chars;
    const t = (out.byTool[r.tool] ??= { calls: 0, chars: 0 });
    t.calls++; t.chars += r.chars;
    for (const p of r.pages ?? []) out.pages.add(bare(p));
  }
  return out;
}

const BODY_TOOLS = new Set(["API-retrieve-page-markdown", "API-update-page-markdown", "API-get-block-children", "API-patch-block-children", "API-update-a-block", "API-delete-a-block", "API-retrieve-a-block"]);
export const isBodyTool = (tool) => BODY_TOOLS.has(tool);

export function splitBodies(byTool) {
  const out = { properties: { calls: 0, chars: 0 }, bodies: { calls: 0, chars: 0 } };
  for (const [tool, v] of Object.entries(byTool)) { const side = isBodyTool(tool) ? out.bodies : out.properties; side.calls += v.calls; side.chars += v.chars; }
  return out;
}

export function usageOf(session) {
  const u = session?.usage;
  if (!u) return null;
  return { input: u.input, cached_input: u.cached_input, output: u.output, total: u.total, cost_usd: u.cost_usd ?? null, turns: u.turns ?? null };
}
