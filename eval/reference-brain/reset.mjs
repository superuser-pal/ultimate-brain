#!/usr/bin/env node
// Seeds the one test space with the reference brain, or returns it to the seed (CC-425, decision 0118 §4).
//
//   NOTION_TOKEN=… node eval/reference-brain/reset.mjs --root <page id of the test space> [--anchor YYYY-MM-DD]
//       [--state <folder, default ~/.ub-test-space>] [--zone Europe/Madrid] [--dry-run] [--trial]
//   NOTION_TOKEN=… node eval/reference-brain/reset.mjs --check
//       reads only: the row counts, and 20 rows' properties, against the seed.
//   NOTION_TOKEN=… node eval/reference-brain/reset.mjs --pull <folder>
//       reads every row and saves each query reply as a file, for `brain sync snapshot --input <folder>`. It writes
//       nothing to Notion.
//
// Every call goes through the guard (eval/guard/guard.mjs): it proves, by walking parents up to the root, that the
// page or database a call names is inside the test space, and refuses a search. This script finds the databases by
// walking down from the root, and changes or trashes only a row of one of them. Every call is written to the state
// folder's calls.log. The token comes from the environment and is never printed. The state folder is outside this
// repository: it holds the root's id (space.json, written from --root the first time, so later runs need no --root)
// and the map from each seed key to its Notion page, which is how a reset knows a row again.

import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { build } from "./build.mjs";
import { DATABASES } from "./schema.mjs";
import { createGuard, defaultState, loadSpace } from "../guard/guard.mjs";
import { convertMarkdown } from "../e2e/lib/pull.mjs";
import { hasSections, putSectionsBack } from "./sections.mjs";

const arg = (name) => { const i = process.argv.indexOf(name); return i === -1 ? null : process.argv[i + 1]; };
const flag = (name) => process.argv.includes(name);
const STATE = arg("--state") || defaultState();
const ZONE = arg("--zone") || Intl.DateTimeFormat().resolvedOptions().timeZone;
const ANCHOR = arg("--anchor") || new Date().toLocaleDateString("en-CA", { timeZone: ZONE });
const DRY = flag("--dry-run");
const TOKEN = process.env.NOTION_TOKEN;
if (!TOKEN) { console.error("NOTION_TOKEN is not set"); process.exit(2); }
let ROOT;
try { ROOT = loadSpace(STATE, arg("--root")).root; } catch (e) { console.error(`${e.message}\nusage: reset.mjs [--root <page id of the test space>] [--anchor <day>] [--state <folder>] [--zone <tz>] [--dry-run] [--trial] [--pull <folder>] [--check]`); process.exit(2); }
const LOG = join(STATE, "calls.log");
const MAP = join(STATE, "map.json");
const same = (a, b) => String(a).replace(/-/g, "") === String(b).replace(/-/g, "");

// ---- The API: every call through the guard, every call logged ------------------------------------------------
// A test points the script at a made-up Notion on this machine; no other address is taken.
const LOCAL = /^http:\/\/127\.0\.0\.1:\d+\/v1$/.test(process.env.UB_TEST_NOTION_API || "") ? { base: process.env.UB_TEST_NOTION_API, pause: 0 } : {};
const guard = createGuard({ root: ROOT, token: TOKEN, dry: DRY, ...LOCAL, log: (line) => appendFileSync(LOG, `${new Date().toISOString()} ${line}\n`) });
const api = guard.call;
async function children(blockId) {
  const out = [];
  for (let cursor; ;) {
    const page = await api("GET", `/blocks/${blockId}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`);
    out.push(...page.results);
    if (!page.has_more) return out;
    cursor = page.next_cursor;
  }
}

// ---- The space's databases, found only by walking down from the root ---------------------------------------------
async function discover() {
  const root = await api("GET", `/pages/${ROOT}`);
  if (root.in_trash) throw new Error("the root page is in the trash");
  const title = root.properties?.title?.title?.map((t) => t.plain_text).join("") || "";
  const found = {};
  const scratches = [];
  const seen = new Set();
  const walk = async (id, depth) => {
    if (depth > 4 || seen.has(id)) return;
    seen.add(id);
    for (const b of await children(id)) {
      if (b.in_trash || b.archived) continue;
      if (b.type === "child_database") {
        const db = await api("GET", `/databases/${b.id}`);
        const name = db.title?.map((t) => t.plain_text).join("");
        if (DATABASES[name] && db.data_sources?.length === 1 && !db.in_trash) {
          if (found[name]) throw new Error(`two databases named ${name} under the root`);
          found[name] = { database: b.id, source: db.data_sources[0].id };
        }
      } else if (b.type === "child_page") {
        if (b.child_page.title === "Brain Data") await walk(b.id, depth + 1);
        else if (b.child_page.title === "Scratch" && id === ROOT) scratches.push(b);
      }
      else if (b.has_children && ["column_list", "column", "callout", "synced_block", "toggle"].includes(b.type)) await walk(b.id, depth + 1);
    }
  };
  await walk(ROOT, 0);
  const missing = Object.keys(DATABASES).filter((n) => !found[n]);
  if (missing.length) throw new Error(`not found under the root: ${missing.join(", ")}`);
  const [scratch, ...extra] = [...scratches].sort((a, b) => String(a.created_time ?? "").localeCompare(String(b.created_time ?? "")));
  return { title, found, scratch: scratch?.id ?? null, extraScratch: extra.map((b) => b.id) };
}
async function rowsOf(source) {
  const out = [];
  for (let cursor; ;) {
    const page = await api("POST", `/data_sources/${source}/query`, { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }, `data source ${source}`);
    out.push(...page.results);
    if (!page.has_more) return out;
    cursor = page.next_cursor;
  }
}

// ---- A record as Notion wants it -------------------------------------------------------------------------------
const text = (s) => { const out = []; for (let i = 0; i < s.length; i += 1900) out.push({ type: "text", text: { content: s.slice(i, i + 1900) } }); return out; };
function properties(record, map, withRelations) {
  const out = {};
  for (const [name, { type, value }] of Object.entries(record.properties)) {
    if (type === "title") out[name] = { title: text(value) };
    else if (type === "text") out[name] = { rich_text: text(value) };
    else if (type === "select") out[name] = { select: { name: value } };
    else if (type === "status") out[name] = { status: { name: value } };
    else if (type === "multi_select") out[name] = { multi_select: value.map((v) => ({ name: v })) };
    else if (type === "checkbox") out[name] = { checkbox: value };
    else if (type === "number") out[name] = { number: value };
    else if (type === "email") out[name] = { email: value };
    else if (type === "url") out[name] = { url: value };
    else if (type === "date") out[name] = { date: { start: value.start, end: value.end, ...(value.start.includes("T") ? { time_zone: ZONE } : {}) } };
    else if (type === "relation") {
      const ids = value.map((k) => map[k]?.page).filter(Boolean);
      if (withRelations && ids.length === value.length) out[name] = { relation: ids.map((id) => ({ id })) };
    }
  }
  return out;
}
// The seed writes a toggle as <details>; Notion's Markdown writes it as <toggle>, its title on the next line.
// Each line inside a toggle is its own paragraph, as Notion AI writes the minutes.
export const markdown = (body) => body.replace(/<details>\n<summary>(.*?)<\/summary>\n([\s\S]*?)<\/details>/g, (_, title, inner) => `<toggle>\n${title}\n\n${inner.trim().split("\n").join("\n\n")}\n</toggle>`);
// These databases have a default page template that carries the page's views and layout (a Domain's home, a
// Factory's page). A row there is created from that template and its body is left to it, the brain's sections
// aside (sections.mjs): writing a whole body would replace the template's content.
// A body names another row's page as {{page:<seed key>}}: here it becomes that page's address in the space.
const withPages = (body, map) => body.replace(/\{\{page:([^}]+)\}\}/g, (_, key) => { if (!map[key]?.page) throw new Error(`a body names ${key}, which has no page yet`); return `https://www.notion.so/${map[key].page.replace(/-/g, "")}`; });
const TEMPLATED = new Set(["Domains", "Areas", "Goals", "Projects", "People", "Orgs", "Factories"]);
const hash = (record) => createHash("sha256").update(JSON.stringify(["2", record.properties, record.body])).digest("hex").slice(0, 16);
const WORDING_ORIGINS = new Set(["Promoted", "Workflow", "Report"]);
const readsBack = (record) => record.database === "Documents" && Boolean(record.brain_id) && WORDING_ORIGINS.has(record.properties.Origin?.value);
const bodyHash = (text) => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
// On an update, a property the seed no longer sets is emptied, so a row returns to the seed and nothing lingers.
const EMPTY = { text: { rich_text: [] }, select: { select: null }, status: null, multi_select: { multi_select: [] }, checkbox: { checkbox: false }, number: { number: null }, email: { email: null }, url: { url: null }, date: { date: null }, relation: { relation: [] } };
function cleared(record) {
  const out = {};
  for (const [name, p] of Object.entries(DATABASES[record.database].properties)) {
    const empty = EMPTY[p.type.split(":")[0]];
    if (!(name in record.properties) && empty) out[name] = empty;
  }
  return out;
}

// ---- Run ---------------------------------------------------------------------------------------------------------
const { title, found, scratch, extraScratch } = await discover();
console.log(`space: ${title} · ${Object.keys(found).length} databases found under the root · anchor ${ANCHOR} · zone ${ZONE}${DRY ? " · dry run" : ""}`);
const sources = new Set(Object.values(found).map((f) => f.source.replace(/-/g, "")));
// The database ids a brain's brain.json names (make-brain.mjs --databases), kept beside the map.
if (!DRY && !arg("--pull") && !flag("--check")) writeFileSync(join(STATE, "databases.json"), JSON.stringify(Object.fromEntries(Object.entries(found).map(([name, f]) => [name.toLowerCase().replace(/ /g, "_"), f.database])), null, 1) + "\n");
const inside = (page) => page.parent?.type === "data_source_id" && sources.has(page.parent.data_source_id.replace(/-/g, ""));

if (arg("--pull")) {
  // The databases `brain sync snapshot` takes (spec/cli.md §5.14.1); Meetings and Factories are not among them.
  const out = arg("--pull");
  mkdirSync(out, { recursive: true });
  let rows = 0;
  for (const name of Object.keys(found).filter((n) => !["Meetings", "Factories"].includes(n))) {
    let n = 0;
    for (let cursor; ;) {
      const page = await api("POST", `/data_sources/${found[name].source}/query`, { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }, `data source ${found[name].source}`);
      writeFileSync(join(out, `${name.toLowerCase().replace(/ /g, "_")}-${String(++n).padStart(2, "0")}.json`), JSON.stringify(page));
      rows += page.results.length;
      if (!page.has_more) break;
      cursor = page.next_cursor;
    }
  }
  console.log(`${rows} rows read into ${out} · ${guard.calls()} calls · nothing written to Notion`);
  process.exit(0);
}

if (flag("--trial")) {
  // Three throwaway pages in the Inbox, to see how a body, a toggle and a to-do come back. Trashed at the end.
  const samples = ["## In one line\n---\nA trial page.\n\n## Quick follow-ups\n---\n- [ ] An open follow-up [q1]\n- [x] A ticked one [q2]\n\n- **Decided:** bold works [s1.i2]\n\n<details>\n<summary>For the brain</summary>\nAttendees: A, B\n[s1] Selection: Use in brain\n[s1.i1] \"A quote\"\n</details>\n", "Find out something [s1.i4]\n<details>\n<summary>Scope</summary>\nDone when: it is written down.\nDue:\nProject: Trial\nNotes:\n</details>\n", ""];
  for (const [i, body] of samples.entries()) {
    const page = await api("POST", "/pages", { parent: { type: "data_source_id", data_source_id: found.Inbox.source }, properties: { Name: { title: text(`TRIAL ${i + 1} · delete me`) }, "Brain Status": { select: { name: "New" } } }, ...(body ? { markdown: markdown(body), markdown_version: "v2" } : {}) }, "Inbox (trial)");
    const back = await api("GET", `/pages/${page.id}/markdown`);
    console.log(`--- trial ${i + 1} sent ---\n${markdown(body)}\n--- came back ---\n${back.markdown}`);
    await api("PATCH", `/pages/${page.id}`, { in_trash: true }, `trial page ${page.id}`);
  }
  console.log(`trial pages trashed · ${guard.calls()} calls`);
  process.exit(0);
}

const { records, expected } = build(ANCHOR);
const map = existsSync(MAP) ? JSON.parse(readFileSync(MAP, "utf8")) : {};
if (map.__root && !same(map.__root, ROOT)) throw new Error(`the state folder ${STATE} belongs to another space; pass another --state`);
map.__root = ROOT;
const save = () => { if (!DRY) writeFileSync(MAP, JSON.stringify(map, null, 1) + "\n"); };
const stats = { created: 0, updated: 0, unchanged: 0, trashed: 0, read_back: 0 };
const createdOrUpdatedKeys = new Set();
const createdKeys = new Set();
const sections = { set_back: 0, removed: 0, matched: 0, not_found: 0 };
const TEMPLATE_READS = 7;
const betweenTemplateReads = () => new Promise((r) => setTimeout(r, LOCAL.base ? 0 : 5000));

// What is there now. A page the map does not know is not in the seed: it goes to the trash. So does a page the map
// knows under a key the seed no longer has (a row an earlier seed wrote), and its key leaves the map.
const seedKeys = new Set(records.rows.map((r) => r.key));
const known = new Map(Object.entries(map).filter(([k]) => k !== "__root" && seedKeys.has(k)).map(([k, v]) => [v.page.replace(/-/g, ""), k]));
const live = new Set();
const edited = new Map(); // page → Notion's last edited time, as read now
for (const [name, f] of Object.entries(found)) {
  for (const page of await rowsOf(f.source)) {
    if (!inside(page)) throw new Error(`a row of ${name} is not inside the space: ${page.id}`);
    const id = page.id.replace(/-/g, "");
    edited.set(id, page.last_edited_time);
    if (known.has(id)) live.add(id);
    else if (flag("--check")) stats.trashed++; // counted, never trashed: a check only reads
    else { await api("PATCH", `/pages/${page.id}`, { in_trash: true }, `${name} row not in the seed`); stats.trashed++; }
  }
}
for (const [key, v] of Object.entries(map)) if (key !== "__root" && !live.has(v.page.replace(/-/g, ""))) delete map[key];

if (flag("--check")) {
  // Reads only: each database's row count, and every property of 20 rows spread over the seed, against the seed.
  const plain = (p) => p.type === "title" || p.type === "rich_text" ? p[p.type].map((t) => t.plain_text).join("") || null
    : p.type === "select" || p.type === "status" ? p[p.type]?.name ?? null
    : p.type === "multi_select" ? p.multi_select.map((o) => o.name).sort()
    : p.type === "relation" ? p.relation.map((r) => r.id.replace(/-/g, "")).sort()
    : p.type === "date" ? (p.date ? `${p.date.start.slice(0, 16)}|${p.date.end ?? ""}` : null) : p[p.type];
  const want = (record, name) => { const { type, value } = record.properties[name];
    return type === "relation" ? value.map((k) => map[k].page.replace(/-/g, "")).sort() : type === "multi_select" ? [...value].sort() : type === "date" ? `${value.start.slice(0, 16)}|${value.end ?? ""}` : value; };
  const wrong = stats.trashed ? [`${stats.trashed} rows are not in the seed`] : [];
  for (const name of Object.keys(found)) {
    const seeded = records.rows.filter((r) => r.database === name).length, there = [...known.values()].filter((k) => map[k]?.database === name && live.has(map[k].page.replace(/-/g, ""))).length;
    if (seeded !== there) wrong.push(`${name}: ${there} rows, the seed has ${seeded}`);
  }
  const step = Math.floor(records.rows.length / 20);
  const sample = records.rows.filter((_, i) => i % step === 0).slice(0, 20);
  for (const record of sample) {
    const page = await api("GET", `/pages/${map[record.key].page}`);
    for (const name of Object.keys(record.properties)) {
      const got = JSON.stringify(plain(page.properties[name])), expect = JSON.stringify(want(record, name));
      if (got !== expect) wrong.push(`${record.key} · ${name}: ${got}, the seed has ${expect}`);
    }
  }
  console.log(wrong.length ? wrong.join("\n") : `the ${Object.keys(found).length} databases hold the seed's ${records.rows.length} rows, and ${sample.length} sampled rows equal the seed in every property`);
  process.exit(wrong.length ? 1 : 0);
}

const plainTitle = (prop) => (prop?.title ?? []).map((t) => t.plain_text ?? t.text?.content ?? "").join("");
const madeRow = (record, f) => async () => {
  const mine = new Set(Object.entries(map).filter(([k]) => k !== "__root").map(([, v]) => v.page.replace(/-/g, "")));
  const title = Object.entries(record.properties).find(([, p]) => p.type === "title");
  return (await rowsOf(f.source)).find((p) => !mine.has(p.id.replace(/-/g, "")) && !p.in_trash && (!title || plainTitle(p.properties?.[title[0]]) === title[1].value)) ?? null;
};
const madeScratch = async () => (await children(ROOT)).find((b) => b.type === "child_page" && b.child_page?.title === "Scratch") ?? null;

// Create or update, database by database, so a relation's target is always there. A self relation waits.
const later = [];
for (const record of records.rows) {
  const f = found[record.database];
  const h = hash(record);
  const entry = map[record.key];
  const selfRelation = Object.entries(record.properties).some(([n, p]) => p.type === "relation" && DATABASES[record.database].properties[n].type === `relation:${record.database}`);
  // A row is left alone when the seed still gives the same content and nothing has touched the page since the last
  // reset: Notion's last edited time is the one this script read at the end of that run.
  const at = entry && edited.get(entry.page.replace(/-/g, ""));
  if (entry && entry.hash === h && (entry.edited === undefined || entry.edited === at)) { entry.edited = at; stats.unchanged++; continue; }
  if (entry) {
    await api("PATCH", `/pages/${entry.page}`, { properties: { ...cleared(record), ...properties(record, map, true) } }, `${record.database} ${record.key}`);
    if (!TEMPLATED.has(record.database)) await api("PATCH", `/pages/${entry.page}/markdown`, { type: "replace_content", replace_content: { new_str: markdown(withPages(record.body, map)) }, markdown_version: "v2" }, `${record.database} ${record.key} body`);
    entry.hash = h; entry.brain_id = record.brain_id; stats.updated++; createdOrUpdatedKeys.add(record.key);
  } else {
    const page = await api("POST", "/pages", { parent: { type: "data_source_id", data_source_id: f.source }, properties: properties(record, map, true), ...(TEMPLATED.has(record.database) ? { template: { type: "default" } } : record.body ? { markdown: markdown(withPages(record.body, map)), markdown_version: "v2" } : {}) }, `${record.database} ${record.key}`, { recover: madeRow(record, f) });
    map[record.key] = { page: page.id, database: record.database, brain_id: record.brain_id, hash: h };
    stats.created++; createdOrUpdatedKeys.add(record.key); createdKeys.add(record.key);
    if (selfRelation) later.push(record);
  }
  if ((stats.created + stats.updated) % 20 === 0) { save(); console.log(`  ${stats.created} created, ${stats.updated} updated…`); }
}
if (!DRY) for (const record of later) await api("PATCH", `/pages/${map[record.key].page}`, { properties: properties(record, map, true) }, `${record.database} ${record.key} relations`);
for (const record of records.rows.filter((r) => hasSections(r.database))) {
  const isNew = createdKeys.has(record.key);
  if (DRY && isNew) continue;
  const counts = await putSectionsBack({ api, children, page: map[record.key].page, record, tries: isNew ? TEMPLATE_READS : 1, wait: betweenTemplateReads });
  for (const name of Object.keys(sections)) sections[name] += counts[name];
}
// What Notion now gives as each row's last edited time (a write to one row can touch the row it links to).
if (!DRY && stats.created + stats.updated + stats.trashed + sections.set_back + sections.removed > 0) {
  const pages = new Map(Object.entries(map).filter(([k]) => k !== "__root").map(([, v]) => [v.page.replace(/-/g, ""), v]));
  for (const f of Object.values(found)) for (const page of await rowsOf(f.source)) { const v = pages.get(page.id.replace(/-/g, "")); if (v) v.edited = page.last_edited_time; }
}
if (!DRY) for (const record of records.rows.filter(readsBack)) {
  const entry = map[record.key];
  if (!entry || (entry.notion_body !== undefined && !createdOrUpdatedKeys.has(record.key))) continue;
  const md = await api("GET", `/pages/${entry.page}/markdown`, undefined, `${record.database} ${record.key} body, read back`);
  const back = convertMarkdown(md.markdown);
  entry.notion_body = back.unconvertible || md.truncated || (md.unknown_block_ids?.length ?? 0) > 0 ? null : bodyHash(back.body_markdown);
  stats.read_back++;
}
save();

// Scratch: the one page for a fact check about Notion itself (0118 §2). A reset leaves it there and empty.
let scratchLeft = 0;
for (const extra of extraScratch) await api("PATCH", `/pages/${extra}`, { in_trash: true }, "Scratch, a second page of that name, trashed");
if (extraScratch.length) console.log(`Scratch: ${extraScratch.length} more page${extraScratch.length === 1 ? "" : "s"} named Scratch trashed; the oldest kept`);
if (scratch) for (const b of await children(scratch)) { await api("DELETE", `/blocks/${b.id}`, null, "Scratch, emptied"); scratchLeft++; }
else await api("POST", "/pages", { parent: { type: "page_id", page_id: ROOT }, properties: { title: { title: text("Scratch") } } }, "Scratch, created", { recover: madeScratch });
console.log(`Scratch: ${scratch ? `${scratchLeft} blocks removed` : "created"}`);
console.log(`${expected.total} rows in the seed · created ${stats.created} · updated ${stats.updated} · unchanged ${stats.unchanged} · trashed ${stats.trashed} · ${stats.read_back} bodies read back · brain sections: ${sections.set_back} set back, ${sections.removed} removed, ${sections.matched} already the seed's, ${sections.not_found} not found · ${guard.calls()} calls · log ${LOG}`);
