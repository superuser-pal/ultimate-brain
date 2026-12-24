import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const TEXT_LIMIT = 1900;

export class Interrupted extends Error {
  constructor(after) { super(`interrupted after ${after} writes were sent`); this.name = "Interrupted"; this.after = after; }
}

export function timedCall(call, clock = () => performance.now()) {
  const spent = { calls: 0, ms: 0, chars: 0, byNote: {} };
  const wrapped = async (method, path, body, note = "", options) => {
    const start = clock();
    const reply = await call(method, path, body, note, options);
    const ms = clock() - start;
    const chars = JSON.stringify(reply ?? null).length;
    spent.calls++; spent.ms += ms; spent.chars += chars;
    const kind = (spent.byNote[note || method] ??= { calls: 0, ms: 0, chars: 0 });
    kind.calls++; kind.ms += ms; kind.chars += chars;
    return reply;
  };
  return { call: wrapped, spent };
}

const filterQuery = (ids) => (ids.length ? `?${ids.map((id) => `filter_properties=${encodeURIComponent(id)}`).join("&")}` : "");

export async function readSpace({ call, databases, properties, folder, filters = {}, extra = {}, clock = () => performance.now() }) {
  mkdirSync(folder, { recursive: true });
  const started = clock();
  const by = {};
  const seen = new Map();
  const duplicates = [];
  const edited = {};
  for (const [key, names] of Object.entries(properties)) {
    const database = databases[key];
    if (!database) { by[key] = { rows: 0, pages: 0, ms: 0, skipped: "not configured" }; continue; }
    const at = clock();
    const db = await call("GET", `/databases/${database}`, undefined, "read: database");
    const source = db.data_sources?.[0]?.id;
    const schema = await call("GET", `/data_sources/${source}`, undefined, "read: schema");
    const ids = [...names, ...(extra[key] ?? [])].filter((n) => schema.properties?.[n]).map((n) => schema.properties[n].id);
    let rows = 0, pages = 0;
    if (filters[key] === "skip") { by[key] = { rows: 0, pages: 0, ms: Math.round(clock() - at), source: bare(source), skipped: "read by id only" }; continue; }
    for (let cursor; ;) {
      const reply = await call("POST", `/data_sources/${source}/query${filterQuery(ids)}`, { page_size: 100, ...(filters[key] ? { filter: filters[key] } : {}), ...(cursor ? { start_cursor: cursor } : {}) }, "read: query");
      writeFileSync(join(folder, `${key}.${++pages}.json`), JSON.stringify(reply));
      for (const r of reply.results ?? []) {
        const id = bare(r.id);
        if (seen.has(id)) duplicates.push({ page: id, database: key, first: seen.get(id) });
        else seen.set(id, key);
        edited[id] = r.last_edited_time ?? null;
        rows++;
      }
      if (!reply.has_more) break;
      cursor = reply.next_cursor;
    }
    by[key] = { rows, pages, ms: Math.round(clock() - at), source: bare(source) };
  }
  return { by, rows: seen.size, duplicates, edited, ms: Math.round(clock() - started) };
}

const richText = (s) => { const out = []; for (let i = 0; i < s.length; i += TEXT_LIMIT) out.push({ type: "text", text: { content: s.slice(i, i + TEXT_LIMIT) } }); return out; };

export function notionValue({ type, value }) {
  if (type === "title") return { title: value == null ? [] : richText(String(value)) };
  if (type === "rich_text") return { rich_text: value == null ? [] : richText(String(value)) };
  if (type === "select") return { select: value == null ? null : { name: value } };
  if (type === "status") return { status: value == null ? null : { name: value } };
  if (type === "multi_select") return { multi_select: (value ?? []).map((name) => ({ name })) };
  if (type === "checkbox") return { checkbox: value === true };
  if (type === "number") return { number: value ?? null };
  if (type === "url") return { url: value ?? null };
  if (type === "email") return { email: value ?? null };
  if (type === "date") return { date: value?.start ? { start: value.start, end: value.end ?? null } : null };
  if (type === "relation") return { relation: (value ?? []).map((id) => ({ id })) };
  throw new Error(`a ${type} property is not one the program writes`);
}

export function plainValue(p) {
  if (!p) return null;
  if (p.type === "title" || p.type === "rich_text") return p[p.type].map((t) => t.plain_text ?? t.text?.content ?? "").join("") || null;
  if (p.type === "select" || p.type === "status") return p[p.type]?.name ?? null;
  if (p.type === "multi_select") return p.multi_select.map((o) => o.name).sort();
  if (p.type === "relation") return p.relation.map((r) => bare(r.id)).sort();
  if (p.type === "date") return p.date?.start ? `${String(p.date.start).slice(0, 16)}|${p.date.end ?? ""}` : null;
  if (p.type === "checkbox") return p.checkbox === true;
  return p[p.type] ?? null;
}

export const wantedPlain = (prop) => plainValue({ type: prop.type, ...notionValue(prop) });

function resolveModes(properties, current) {
  const out = {};
  const left = [];
  for (const [name, prop] of Object.entries(properties)) {
    if (prop.mode === "if_empty") {
      const now = plainValue(current?.[name]);
      if (now !== null && !(Array.isArray(now) && now.length === 0)) { left.push(name); continue; }
      out[name] = { type: prop.type, value: prop.value };
    } else if (prop.mode === "add") {
      const now = plainValue(current?.[name]) ?? [];
      out[name] = { type: prop.type, value: [...new Set([...now, ...(prop.value ?? []).map(bare)])] };
    } else out[name] = { type: prop.type, value: prop.value };
  }
  return { properties: out, left };
}

const payload = (properties) => Object.fromEntries(Object.entries(properties).map(([name, prop]) => [name, notionValue(prop)]));

export function sameValues(properties, page) {
  return Object.entries(properties).filter(([name, prop]) => JSON.stringify(wantedPlain(prop)) !== JSON.stringify(plainValue(page?.properties?.[name]))).map(([name]) => name);
}

export function journalAt(file) {
  const read = () => (existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
  return {
    file,
    add: (entry) => appendFileSync(file, `${JSON.stringify({ ...entry, at: new Date().toISOString() })}\n`),
    entries: read,
    open: () => {
      const last = new Map();
      for (const e of read()) last.set(e.id, e);
      return [...last.values()].filter((e) => e.state === "intent" || e.state === "sent");
    },
    last: () => { const last = new Map(); for (const e of read()) last.set(e.id, e); return last; },
  };
}

const beforeOf = (names, page) => Object.fromEntries(names.map((n) => [n, page?.properties?.[n] ?? null]));

export function leftToAgent(item) {
  if (item.action === "trash") return "trash";
  if (item.template) return "template";
  if (item.body != null || item.sections != null) return "page body";
  return null;
}

async function findByBrainId({ call, item }) {
  const brainId = item.properties?.["Brain ID"]?.value;
  if (!brainId) return null;
  const db = await call("GET", `/databases/${item.database_id}`, undefined, "write: look up");
  const source = db.data_sources?.[0]?.id;
  const found = await call("POST", `/data_sources/${source}/query`, { page_size: 10, filter: { property: "Brain ID", rich_text: { equals: brainId } } }, "write: look up");
  return { source, page: (found.results ?? []).find((r) => !r.in_trash && !r.archived) ?? null, count: (found.results ?? []).length };
}

export async function publish({ call, items, edited, journal, stopAfter = null }) {
  const out = { written: [], created: [], found: [], conflicts: [], mismatched: [], left: [], waiting: [], failed: [], sent: 0 };
  const open = new Map(journal.open().map((e) => [e.id, e]));
  const settled = journal.last();
  for (const item of items) {
    if (["done", "conflict"].includes(settled.get(item.id)?.state)) continue;
    const why = leftToAgent(item);
    if (why) { out.left.push({ id: item.id, why }); continue; }
    if (!Object.keys(item.properties ?? {}).length) { out.waiting.push(item.id); continue; }
    if (open.has(item.id)) { out.failed.push({ id: item.id, reason: "OPEN_IN_JOURNAL" }); continue; }
    try {
      if (item.action === "create") {
        const look = await findByBrainId({ call, item });
        if (look?.page) { out.found.push({ id: item.id, page: bare(look.page.id) }); journal.add({ id: item.id, page: bare(look.page.id), state: "done", how: "found" }); continue; }
        const properties = item.properties;
        journal.add({ id: item.id, page: null, state: "intent", action: "create", database_id: item.database_id, intended: properties });
        const recover = async () => (await findByBrainId({ call, item }))?.page ?? null;
        const made = await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: look.source }, properties: payload(properties) }, "write: create", { recover });
        out.sent++;
        journal.add({ id: item.id, page: bare(made.id), state: "sent", action: "create", intended: properties });
        if (stopAfter !== null && out.sent >= stopAfter) throw new Interrupted(out.sent);
        const off = sameValues(properties, made);
        if (off.length) out.mismatched.push({ id: item.id, page: bare(made.id), properties: off });
        journal.add({ id: item.id, page: bare(made.id), state: "done", how: "created" });
        out.created.push({ id: item.id, page: bare(made.id), published: item.published });
        continue;
      }
      const page = await call("GET", `/pages/${item.page_id}`, undefined, "write: read first");
      const pulled = edited?.[bare(item.page_id)];
      if (pulled !== undefined && page.last_edited_time !== pulled) {
        out.conflicts.push({ id: item.id, page: bare(item.page_id), pulled, now: page.last_edited_time });
        journal.add({ id: item.id, page: bare(item.page_id), state: "conflict", pulled, now: page.last_edited_time });
        continue;
      }
      const { properties, left } = resolveModes(item.properties, page.properties);
      if (!Object.keys(properties).length) { out.left.push({ id: item.id, why: "nothing to write after if_empty", properties: left }); continue; }
      journal.add({ id: item.id, page: bare(item.page_id), state: "intent", action: "update", intended: properties, before: beforeOf(Object.keys(properties), page) });
      const reply = await call("PATCH", `/pages/${item.page_id}`, { properties: payload(properties) }, "write: update");
      out.sent++;
      journal.add({ id: item.id, page: bare(item.page_id), state: "sent", action: "update", intended: properties, before: beforeOf(Object.keys(properties), page), written: reply.last_edited_time });
      if (stopAfter !== null && out.sent >= stopAfter) throw new Interrupted(out.sent);
      const off = sameValues(properties, reply);
      if (off.length) out.mismatched.push({ id: item.id, page: bare(item.page_id), properties: off });
      journal.add({ id: item.id, page: bare(item.page_id), state: "done", how: "updated", written: reply.last_edited_time });
      out.written.push({ id: item.id, page: bare(item.page_id), published: item.published });
    } catch (e) {
      if (e instanceof Interrupted) throw Object.assign(e, { partial: out });
      out.failed.push({ id: item.id, reason: String(e.message).slice(0, 160) });
      journal.add({ id: item.id, page: item.page_id ? bare(item.page_id) : null, state: "failed", reason: String(e.message).slice(0, 160) });
    }
  }
  return out;
}

export async function resume({ call, journal, items }) {
  const out = { settled: [], resent: [], conflicts: [], created: [], found: [] };
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const e of journal.open()) {
    const item = byId.get(e.id);
    if (e.action === "create") {
      const look = item ? await findByBrainId({ call, item }) : null;
      if (look?.page) { out.found.push({ id: e.id, page: bare(look.page.id), count: look.count }); journal.add({ id: e.id, page: bare(look.page.id), state: "done", how: "found on resume" }); continue; }
      const made = await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: look.source }, properties: payload(e.intended) }, "write: create");
      out.created.push({ id: e.id, page: bare(made.id) });
      journal.add({ id: e.id, page: bare(made.id), state: "done", how: "created on resume" });
      continue;
    }
    const page = await call("GET", `/pages/${e.page}`, undefined, "resume: read first");
    const off = sameValues(e.intended, page);
    if (!off.length) { out.settled.push({ id: e.id, page: e.page }); journal.add({ id: e.id, page: e.page, state: "done", how: "found written on resume" }); continue; }
    const untouched = Object.entries(e.before ?? {}).every(([name, was]) => JSON.stringify(plainValue(was)) === JSON.stringify(plainValue(page.properties?.[name])));
    if (!untouched) { out.conflicts.push({ id: e.id, page: e.page, properties: off }); journal.add({ id: e.id, page: e.page, state: "conflict", how: "changed by someone else before the resume" }); continue; }
    await call("PATCH", `/pages/${e.page}`, { properties: payload(e.intended) }, "resume: update");
    out.resent.push({ id: e.id, page: e.page });
    journal.add({ id: e.id, page: e.page, state: "done", how: "sent on resume" });
  }
  return out;
}

export async function undo({ call, journal }) {
  const out = { restored: [], kept: [], limits: [] };
  const intents = new Map();
  for (const e of journal.entries()) if (e.state === "intent") intents.set(e.id, e);
  for (const [id, last] of journal.last()) {
    if (last.state !== "done") continue;
    const intent = intents.get(id);
    if (!intent) { out.kept.push({ id, why: "found, not written by this run" }); continue; }
    if (intent.action === "create") { out.limits.push({ id, page: last.page, why: "a page this run created is left: undoing it would mean trashing it" }); continue; }
    const page = await call("GET", `/pages/${last.page}`, undefined, "undo: read first");
    const changed = sameValues(intent.intended, page);
    if (changed.length) { out.limits.push({ id, page: last.page, why: "changed since the write", properties: changed }); continue; }
    const back = Object.fromEntries(Object.entries(intent.before).map(([name, was]) => [name, was ? stripForWrite(was) : null]).filter(([, v]) => v));
    await call("PATCH", `/pages/${last.page}`, { properties: back }, "undo: update");
    out.restored.push({ id, page: last.page, properties: Object.keys(back) });
  }
  return out;
}

function stripForWrite(p) {
  if (p.type === "title" || p.type === "rich_text") return { [p.type]: p[p.type].map((t) => ({ type: "text", text: { content: t.plain_text ?? t.text?.content ?? "" }, ...(t.href ? { href: t.href } : {}) })) };
  if (p.type === "relation") return { relation: p.relation.map((r) => ({ id: r.id })) };
  if (p.type === "date") return { date: p.date ? { start: p.date.start, end: p.date.end ?? null, ...(p.date.time_zone ? { time_zone: p.date.time_zone } : {}) } : null };
  if (p.type === "select" || p.type === "status") return { [p.type]: p[p.type] ? { name: p[p.type].name } : null };
  if (p.type === "multi_select") return { multi_select: p.multi_select.map((o) => ({ name: o.name })) };
  return { [p.type]: p[p.type] ?? null };
}

const dashed = (id) => { const b = bare(id); return `${b.slice(0, 8)}-${b.slice(8, 12)}-${b.slice(12, 16)}-${b.slice(16, 20)}-${b.slice(20)}`; };

export function records({ journal, items, now }) {
  const byId = new Map(items.map((i) => [i.id, i]));
  return [...journal.last()].filter(([id, e]) => e.state === "done" && byId.has(id) && e.page).map(([id, e]) => ({ id, notion: dashed(e.page), synced_at: now, published: byId.get(id).published }));
}
