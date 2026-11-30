#!/usr/bin/env node
// Turns the seed into the records a writer sends to Notion, and into what the tests expect (CC-424, 0118 §3, §5).
//
//   node eval/reference-brain/build.mjs --anchor 2026-12-01 --out /tmp/reference-brain
//
// It writes notion-records.json (one record per row, with its seed key) and expected.json (counts, coverage and the
// planted faults). The anchor is the day of the reset: every date in the seed is an offset from it, so "due
// yesterday" is always yesterday. The same anchor gives the same bytes: there is no clock and no randomness here.
// It reads and writes no Notion and no brain.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { idFor } from "./ids.mjs";
import { DATABASES } from "./schema.mjs";
import { buildSeed } from "./seed.mjs";

/**
 * The Brain ID a seed row carries, or null for a row the brain doesn't hold. It is the id of the record the brain keeps
 * for the row (ids.mjs, the same function make-brain.mjs names its notes with): the database's prefix and the row's own
 * key, unless the row's `id` names another prefix or another row's key (a task carries its meeting's or question's id).
 */
export function brainId(db, key, row = {}) {
  if (!row.synced) return null;
  const prefix = row.id?.prefix ?? DATABASES[db].prefix;
  if (!prefix) throw new Error(`${key}: a ${db} row needs an id prefix`);
  return idFor(prefix, row.id?.key ?? key);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function dates(anchor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) throw new Error("--anchor takes a day as YYYY-MM-DD");
  const base = Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7) - 1, +anchor.slice(8, 10));
  const at = (d) => new Date(base + d * 86400000);
  const iso = (d) => at(d).toISOString().slice(0, 10);
  const human = (x) => `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
  return {
    iso,
    // A time is the wall-clock time in the space's own zone: the writer adds the zone, the seed names none.
    // `on` is a day memory-0.12's world fixes (its pricing call): the same day whatever the anchor.
    value: (v) => (v.on ? { start: v.on, end: null } : { start: v.t ? `${iso(v.d)}T${v.t}:00` : iso(v.d), end: v.end === undefined ? null : iso(v.end) }),
    // A page body: `{iso:<offset>}` is that day, and `{{note:<key>|<text>}}` names a note with no page, by its text. A
    // `{{page:<key>}}` stays: it is the row's Notion address, which the writer of the space fills (ids.mjs `pageUrls`).
    body: (text) => text.replace(/\{iso:(-?\d+)\}/g, (_, d) => iso(+d)).replace(/\{\{note:[^|}]+\|([^}]*)\}\}/g, "$1"),
    name: (text) => text
      .replace(/\{monday:(-?\d+)\}/g, (_, d) => { const x = at(+d); return human(new Date(x.getTime() - ((x.getUTCDay() + 6) % 7) * 86400000)); })
      .replace(/\{date:(-?\d+)\}/g, (_, d) => human(at(+d))),
  };
}

// Every problem in a seed, as text. An empty list means the seed fits the schema.
export function problems(seed) {
  const out = [];
  const byKey = new Map(seed.rows.map((r) => [r.key, r]));
  const order = Object.keys(DATABASES);
  for (const row of seed.rows) {
    const schema = DATABASES[row.db];
    if (!schema) { out.push(`${row.key}: no database ${row.db}`); continue; }
    if (!row.props.Name) out.push(`${row.key}: no Name`);
    for (const [name, value] of Object.entries(row.props)) {
      const p = schema.properties[name];
      if (!p) { out.push(`${row.key}: ${row.db} has no property ${name}`); continue; }
      const [type, target] = p.type.split(":");
      if (type === "select" || type === "status") { if (!p.options.includes(value)) out.push(`${row.key}: ${name} has no option ${value}`); }
      else if (type === "multi_select") { for (const v of value) if (!p.options.includes(v)) out.push(`${row.key}: ${name} has no option ${v}`); }
      else if (type === "relation") {
        const list = Array.isArray(value) ? value : [value];
        if (p.limit && list.length > p.limit) out.push(`${row.key}: ${name} takes ${p.limit} page`);
        for (const v of list) {
          const to = byKey.get(String(v).slice(1));
          if (!String(v).startsWith("@") || !to) out.push(`${row.key}: ${name} points to no row ${v}`);
          else if (to.db !== target) out.push(`${row.key}: ${name} points to ${to.db}, not ${target}`);
          else if (to.db !== row.db && order.indexOf(to.db) > order.indexOf(row.db)) out.push(`${row.key}: ${name} points forward to ${to.db}`);
        }
      } else if (type === "date") { if (typeof value !== "object" || !(Number.isInteger(value.d) || /^\d{4}-\d{2}-\d{2}$/.test(value.on ?? ""))) out.push(`${row.key}: ${name} is not a day offset`); }
      else if (type === "number") { if (typeof value !== "number") out.push(`${row.key}: ${name} is not a number`); }
      else if (type === "checkbox") { if (value !== true) out.push(`${row.key}: ${name} is written only when ticked`); }
      else if (typeof value !== "string") out.push(`${row.key}: ${name} is not text`);
    }
  }
  // A body names a page only of a database written before its own, so the writer knows the address when it writes.
  for (const row of seed.rows) for (const [, key] of row.body.matchAll(/\{\{page:([^}]+)\}\}/g)) {
    const to = byKey.get(key);
    if (!to) out.push(`${row.key}: its body names no row ${key}`);
    else if (order.indexOf(to.db) >= order.indexOf(row.db)) out.push(`${row.key}: its body names ${key}, which is written later`);
  }
  for (const row of seed.rows) for (const name of Object.keys(row.was ?? {})) if (!DATABASES[row.db]?.properties[name]) out.push(`${row.key}: was names no property ${name}`);
  for (const f of seed.faults) for (const k of f.rows) if (!byKey.has(k)) out.push(`fault ${f.id}: no row ${k}`);
  return out;
}

export function build(anchor) {
  const seed = buildSeed();
  const bad = problems(seed);
  if (bad.length) throw new Error(`the seed does not fit the schema:\n${bad.join("\n")}`);
  const when = dates(anchor);
  const order = Object.keys(DATABASES);
  const rows = [...seed.rows].sort((a, b) => order.indexOf(a.db) - order.indexOf(b.db));
  const records = rows.map((row) => {
    const schema = DATABASES[row.db].properties;
    const typed = (props) => {
      const out = {};
      for (const [name, value] of Object.entries(props)) {
        const type = schema[name].type.split(":")[0];
        out[name] = { type, value: type === "date" ? when.value(value) : type === "relation" ? (Array.isArray(value) ? value : [value]).map((v) => v.slice(1)) : type === "title" ? when.name(value) : value };
      }
      return out;
    };
    const properties = typed(row.props);
    const id = brainId(row.db, row.key, row);
    if (id) properties["Brain ID"] = { type: "text", value: id };
    if (id && schema["Last Synced"]) properties["Last Synced"] = { type: "date", value: when.value({ d: -1, t: "07:15" }) };
    // `at_sync`: what a property held when the brain last synced, where the row has changed since. No writer sends it.
    return { key: row.key, database: row.db, brain_id: id, properties, body: when.body(row.body), ...(row.was ? { at_sync: typed(row.was) } : {}) };
  });
  // A row's own record is its alone; a task that carries another row's id (its meeting's) must name a row that has it.
  const own = rows.filter((r) => r.synced && !r.id?.key).map((r) => brainId(r.db, r.key, r));
  if (new Set(own).size !== own.length) throw new Error("two rows share a Brain ID");
  for (const r of rows.filter((r) => r.synced && r.id?.key)) if (!own.includes(brainId(r.db, r.key, r))) throw new Error(`${r.key}: carries the id of ${r.id.key}, which no row holds`);

  const counts = Object.fromEntries(order.map((db) => [db, records.filter((r) => r.database === db).length]));
  // Coverage: for each database, how many rows carry each option of each select, and each pair worth seeing together.
  const coverage = {};
  for (const db of order) for (const [name, p] of Object.entries(DATABASES[db].properties)) {
    if (!p.options) continue;
    const tally = Object.fromEntries([...p.options, "(empty)"].map((o) => [o, 0]));
    for (const r of records.filter((r) => r.database === db)) {
      const v = r.properties[name]?.value;
      if (v === undefined) tally["(empty)"]++; else for (const o of [].concat(v)) tally[o]++;
    }
    coverage[`${db} · ${name}`] = tally;
  }
  const pair = (db, a, b) => {
    const t = {};
    for (const r of records.filter((r) => r.database === db)) { const k = `${r.properties[a]?.value ?? "(empty)"} × ${r.properties[b]?.value ?? "(empty)"}`; t[k] = (t[k] || 0) + 1; }
    return Object.fromEntries(Object.entries(t).sort());
  };
  const pairs = { "Tasks · Status × Kind": pair("Tasks", "Status", "Kind"), "Inbox · Kind × Brain Status": pair("Inbox", "Kind", "Brain Status"), "Documents · Origin × Lifecycle": pair("Documents", "Origin", "Lifecycle"), "Projects · Status × Priority": pair("Projects", "Status", "Priority") };
  const id = (k) => { const r = records.find((r) => r.key === k); return r.brain_id; };
  const faults = seed.faults.map((f) => ({ ...f, brain_ids: f.rows.map(id).filter(Boolean) }));
  return {
    records: { anchor, owner: seed.owner, template_version: "0031", databases: order, rows: records },
    expected: { anchor, total: records.length, counts, coverage, pairs, faults },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i === -1 ? null : process.argv[i + 1]; };
  const anchor = arg("--anchor"), out = arg("--out");
  if (!anchor || !out) { console.error("usage: build.mjs --anchor <YYYY-MM-DD> --out <folder outside this repo>"); process.exit(2); }
  const { records, expected } = build(anchor);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "notion-records.json"), JSON.stringify(records, null, 1) + "\n");
  writeFileSync(join(out, "expected.json"), JSON.stringify(expected, null, 1) + "\n");
  console.log(`${expected.total} rows`);
  for (const [db, n] of Object.entries(expected.counts)) console.log(`  ${db}: ${n}`);
  console.log(`${expected.faults.length} planted faults`);
}
