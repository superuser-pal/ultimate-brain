// The test space, as the end-to-end run sees it (CC-426, decision 0118 §4): its template version against the package's
// latest migration, its rows read through the guard, and the reset (CC-425's script, run as it is).
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { DATABASES } from "../../reference-brain/schema.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
export const RESET = resolve(here, "../../reference-brain/reset.mjs");

/** The number of the newest migration a package holds (`notion/migrations/NNNN-….md`), or null. */
export function latestMigration(packageDir) {
  const dir = join(packageDir, "notion", "migrations");
  if (!existsSync(dir)) return null;
  const numbers = readdirSync(dir).map((n) => /^(\d{4})-.+\.md$/.exec(n)?.[1]).filter(Boolean).sort();
  return numbers.pop() ?? null;
}

/**
 * The Template version line of a page's text (spec/setup.md §9): each block's text split at its line breaks, the
 * whitespace and inline-code backticks around a line removed, and the line exactly `Template version: NNNN`.
 */
export function templateVersionIn(texts) {
  for (const text of texts) for (const raw of String(text).split("\n")) {
    const line = raw.trim().replace(/^`+|`+$/g, "").trim();
    const m = /^Template version: (\d{4})$/.exec(line);
    if (m) return m[1];
  }
  return null;
}

/** 0118 §4, §6 step 3: the run starts only on a space at the package's latest migration. Names both versions. */
export function migrationCheck(spaceVersion, packageLatest) {
  if (!packageLatest) return { ok: false, message: "refused: the package holds no Notion migration, so the run can't tell which version the test space needs" };
  if (!spaceVersion) return { ok: false, message: `refused: the test space shows no Template version line, so it can't be shown to be at ${packageLatest}, the package's latest migration` };
  if (spaceVersion === packageLatest) return { ok: true, message: `the test space is at ${spaceVersion}, the package's latest migration` };
  const behind = spaceVersion < packageLatest;
  return {
    ok: false,
    message: behind
      ? `refused: the test space is at template version ${spaceVersion} and the package's latest migration is ${packageLatest}; the releasing agent applies ${packageLatest} to the test space through the guard first (0118 §6 step 3), then the run starts`
      : `refused: the test space is at template version ${spaceVersion}, newer than the package's latest migration ${packageLatest}; run a package that holds ${spaceVersion}`,
  };
}

const plainText = (b) => (b?.[b.type]?.rich_text ?? []).map((t) => t.plain_text).join("");

/** Reads the root page's Template version line through the guard: its blocks, and those inside callouts and columns. */
export async function readTemplateVersion(guard) {
  const texts = [];
  const walk = async (id, depth) => {
    for (let cursor; ;) {
      const page = await guard.call("GET", `/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`, undefined, "template version");
      for (const b of page.results) {
        texts.push(plainText(b));
        if (depth < 3 && b.has_children && ["callout", "column_list", "column", "toggle", "synced_block", "quote"].includes(b.type)) await walk(b.id, depth + 1);
      }
      if (!page.has_more) return;
      cursor = page.next_cursor;
    }
  };
  await walk(guard.root, 0);
  return templateVersionIn(texts);
}

/** A property value in one plain form, as reset.mjs `--check` compares it. */
export function plain(p) {
  if (!p) return null;
  if (p.type === "title" || p.type === "rich_text") return p[p.type].map((t) => t.plain_text).join("") || null;
  if (p.type === "select" || p.type === "status") return p[p.type]?.name ?? null;
  if (p.type === "multi_select") return p.multi_select.map((o) => o.name).sort();
  if (p.type === "relation") return p.relation.map((r) => r.id.replace(/-/g, "")).sort();
  if (p.type === "date") return p.date ? `${p.date.start.slice(0, 16)}|${p.date.end ?? ""}` : null;
  if (p.type === "formula") return p.formula?.[p.formula?.type] ?? null;
  if (p.type === "rollup") return null;
  return p[p.type] ?? null;
}

/**
 * Every row of the space's databases, through the guard: `{ rows: [{ page, key, database, props, edited, created }],
 * sources }`. `databases` is `databases.json` (name → database id); `map` is the reset's map (seed key → page).
 */
export async function readRows(guard, { databases, map }) {
  const keyOf = new Map(Object.entries(map).filter(([k]) => k !== "__root").map(([k, v]) => [v.page.replace(/-/g, ""), k]));
  const rows = [];
  const sources = {};
  const nameOf = (key) => Object.keys(DATABASES).find((n) => n.toLowerCase().replace(/ /g, "_") === key) ?? key;
  for (const [key, database] of Object.entries(databases)) {
    const name = nameOf(key);
    const db = await guard.call("GET", `/databases/${database}`, undefined, "read state");
    const source = db.data_sources?.[0]?.id;
    sources[name] = source;
    for (let cursor; ;) {
      const page = await guard.call("POST", `/data_sources/${source}/query`, { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }, "read state");
      for (const r of page.results) {
        const id = r.id.replace(/-/g, "");
        rows.push({ page: id, key: keyOf.get(id) ?? null, database: name, props: Object.fromEntries(Object.entries(r.properties).map(([k, v]) => [k, plain(v)])), edited: r.last_edited_time, created: r.created_time });
      }
      if (!page.has_more) break;
      cursor = page.next_cursor;
    }
  }
  return { rows, sources };
}

/** Runs the reset (CC-425's reset.mjs) with the anchor; returns its counts line and exit. Every call goes through its guard. */
export function runReset({ anchor, token, state, extra = [] }) {
  const r = spawnSync(process.execPath, [RESET, "--anchor", anchor, ...(state ? ["--state", state] : []), ...extra], { encoding: "utf8", env: { ...process.env, NOTION_TOKEN: token }, maxBuffer: 1 << 26 });
  const last = r.stdout.trim().split("\n").pop() ?? "";
  const counts = Object.fromEntries([...last.matchAll(/(created|updated|unchanged|trashed) (\d+)/g)].map((m) => [m[1], Number(m[2])]));
  return { exit: r.status, line: last, counts, stderr: r.stderr.slice(-800) };
}

/** The test space's state folder files the run reads: the map, the database ids and the root. */
export function loadState(state) {
  const read = (n) => JSON.parse(readFileSync(join(state, n), "utf8"));
  return { map: read("map.json"), databases: read("databases.json"), root: read("space.json").root };
}

/**
 * The seed is written for one template version (notion-records.json `template_version`): a space behind it lacks a
 * property or option the reset writes, and the reset would stop half-way. The run refuses first, naming both.
 */
export function seedCheck(spaceVersion, seedVersion) {
  if (!seedVersion || (spaceVersion && spaceVersion >= seedVersion)) return { ok: true, message: `the seed is for ${seedVersion}; the test space is at ${spaceVersion}` };
  return { ok: false, message: `refused: the reference brain's seed is for template version ${seedVersion} and the test space is at ${spaceVersion ?? "an unknown version"}; the space takes ${seedVersion}'s migration through the guard before the reset (0118 §6 step 3), or the reset would stop half-way` };
}

/** Every property the seed's schema writes, by database, that the space's data source lacks: `[ "Tasks · People" ]`. */
export async function seedMissing(guard, databases) {
  const missing = [];
  for (const [name, spec] of Object.entries(DATABASES)) {
    const id = databases[name.toLowerCase().replace(/ /g, "_")];
    if (!id) { missing.push(`${name} (no database)`); continue; }
    const db = await guard.call("GET", `/databases/${id}`, undefined, "seed check");
    const ds = await guard.call("GET", `/data_sources/${db.data_sources[0].id}`, undefined, "seed check");
    for (const [prop, p] of Object.entries(spec.properties)) {
      const there = ds.properties?.[prop];
      if (!there) { missing.push(`${name} · ${prop}`); continue; }
      const options = (there.status ?? there.select ?? there.multi_select)?.options?.map((o) => o.name);
      if (p.type === "status" && options) for (const o of p.options ?? []) if (!options.includes(o)) missing.push(`${name} · ${prop} · ${o}`);
    }
  }
  return missing;
}
