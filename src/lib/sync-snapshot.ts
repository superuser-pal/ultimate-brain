import { basename } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { assertNoProblems, escapePointer, isRecord, type InputProblem } from "./input.ts";
import { compareCodePoints } from "./notes.ts";
import { cappedReply } from "./notion-read.ts";
import { readControls } from "./intake-controls.ts";
import { isReady, isReadyDatabase, ReadyRows, type SnapshotInputs } from "./ready-inputs.ts";
import { requireEveryRead, snapshotDigest, type DatabaseRead, type SnapshotBinding } from "./sync-pull.ts";
import { ENGLISH, propertyLabels } from "./notion-manifest.ts";
import { englishPage, englishRow, propertyName, taskOption } from "./space-names.ts";
import { warningTexts } from "../text/remaining.ts";
import { spaceTexts } from "../text/space.ts";
import { NOTION_TEXT, spellings } from "../text/words.ts";
import { DATABASES, parseSnapshot } from "./sync.ts";

export interface SnapshotInput {
  path: string;
  modified: string;
  value: unknown;
}

export interface SnapshotConfig {
  databases: Record<string, string>;
  taskProperties: Record<string, string>;
  factories: boolean;
  brain: string;
  language?: string;
  expected: readonly string[];
  since?: Readonly<Record<string, string | null>>;
}

export interface BuiltSnapshot {
  snapshot: SnapshotBinding & { as_of: string; rows: Row[]; inputs: SnapshotInputs };
  examples_left_out: number;
  databases: Record<string, number>;
  warnings: Array<{ code: string; message: string }>;
}

type Row = Record<string, unknown> & { database: string; page_id: string; last_edited: string | null; properties: Record<string, unknown> };

const EXAMPLES = spellings(NOTION_TEXT.example);
const READY_QUERY = "ready";
const SNAPSHOT_DATABASES = new Set<string>(DATABASES);

const compactId = (id: string): string => id.replaceAll("-", "").toLowerCase();
const blank = (value: unknown): boolean => value === undefined || value === null || (typeof value === "string" && value.trim() === "");

function databaseKeys(config: SnapshotConfig): Map<string, string> {
  const keys = new Map<string, string>();
  for (const [key, id] of Object.entries(config.databases)) if (typeof id === "string" && id !== "") keys.set(compactId(id), key === "references" ? "documents" : key);
  return keys;
}

const text = (segments: unknown): string | null => {
  if (!Array.isArray(segments)) return null;
  const joined = segments.map((segment) => isRecord(segment) ? (typeof segment.plain_text === "string" ? segment.plain_text : isRecord(segment.text) && typeof segment.text.content === "string" ? segment.text.content : "") : "").join("");
  return joined === "" ? null : joined;
};
const date = (value: unknown): unknown => isRecord(value) && typeof value.start === "string" ? { start: value.start, end: typeof value.end === "string" ? value.end : null } : null;
const optionName = (value: unknown): string | null => isRecord(value) && typeof value.name === "string" && value.name !== "" ? value.name : null;
const stringOrNull = (value: unknown): string | null => typeof value === "string" && value !== "" ? value : null;
const relationIds = (value: unknown): string[] => (Array.isArray(value) ? value : []).filter(isRecord).map((item) => String(item.id));

export function normalize(property: Record<string, unknown>, truncated: () => void): unknown {
  const type = property.type;
  switch (type) {
    case "title": case "rich_text": return text(property[type]);
    case "select": case "status": return optionName(property[type]);
    case "url": case "email": return stringOrNull(property[type]);
    case "number": return typeof property.number === "number" ? property.number : null;
    case "checkbox": return property.checkbox === true;
    case "date": return date(property.date);
    case "relation":
      if (property.has_more === true) { truncated(); return undefined; }
      return relationIds(property.relation).sort();
    case "formula": {
      const formula = property.formula; if (!isRecord(formula)) return undefined;
      if (formula.type === "string") return typeof formula.string === "string" ? formula.string : null;
      if (formula.type === "number") return typeof formula.number === "number" ? formula.number : null;
      if (formula.type === "boolean") return typeof formula.boolean === "boolean" ? formula.boolean : null;
      if (formula.type === "date") return date(formula.date);
      return undefined;
    }
    case "rollup": {
      const rollup = property.rollup; if (!isRecord(rollup)) return undefined;
      if (rollup.type === "number") return typeof rollup.number === "number" ? rollup.number : null;
      if (rollup.type === "date") return date(rollup.date);
      if (rollup.type !== "array" || !Array.isArray(rollup.array)) return undefined;
      if (!rollup.array.every((item) => isRecord(item) && item.type === "relation")) return undefined;
      if (rollup.array.some((item) => (item as Record<string, unknown>).has_more === true)) { truncated(); return undefined; }
      return [...new Set(rollup.array.flatMap((item) => relationIds((item as Record<string, unknown>).relation)))].sort();
    }
    default: return undefined;
  }
}

const pick = (properties: Record<string, unknown>, names: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(names.filter((name) => name !== "" && Object.hasOwn(properties, name)).map((name) => [name, properties[name]]));

function reportRow(properties: Record<string, unknown>): Record<string, unknown> | undefined {
  const asks = properties["Refresh asked"] === true || properties.Refresh === true || !blank(properties["What to fix"]);
  return asks ? pick(properties, ["brain_id", "refresh_asked", "what_to_fix"].flatMap((key) => propertyLabels("documents", key))) : undefined;
}

function shape(database: string, properties: Record<string, unknown>, config: SnapshotConfig): Record<string, unknown> | undefined {
  const brainId = properties["Brain ID"];
  const isReport = typeof brainId === "string" && brainId.startsWith("vw-");
  if (database === "inbox") {
    if (blank(brainId)) return undefined;
    if (isReport) { const report = reportRow(properties); if (report !== undefined) return report; }
    return properties["Document asked"] === true ? pick(properties, ["Brain ID", "Document asked", "Only keep"]) : pick(properties, ["Brain ID"]);
  }
  if (database === "documents") return isReport ? reportRow(properties) : properties;
  if (database === "tasks") {
    const name = (key: string): string => config.taskProperties[key] ?? "";
    const filled = (key: string): boolean => { const value = properties[name(key)]; return Array.isArray(value) && value.length > 0; };
    const area = properties[name("area")];
    const keys: string[] = [];
    if (name("document_asked") !== "" && properties[name("document_asked")] === true) keys.push("title", "document_asked", "project", "area");
    if (name("area") !== "" && Array.isArray(area) && area.length === 0 && (filled("project") || (config.factories && filled("factory")))) keys.push("title", "status", "area", "project", ...(config.factories ? ["factory"] : []));
    return keys.length === 0 ? undefined : pick(properties, [...new Set(keys)].map(name));
  }
  return properties;
}

function finishedGroup(row: Row, config: SnapshotConfig, language: string): { status_group?: string } {
  if (language === ENGLISH || row.database !== "tasks" || (row.status_group !== undefined && row.status_group !== null)) return {};
  return row.properties[config.taskProperties.status ?? ""] === taskOption(language, "Status", "Done") ? { status_group: "complete" } : {};
}

const isReply = (value: unknown): value is { results: unknown[]; has_more?: unknown } => isRecord(value) && value.object === "list" && Array.isArray(value.results);
const isRows = (value: unknown): value is { rows: unknown[] } => isRecord(value) && Object.keys(value).length === 1 && Array.isArray(value.rows);

interface ReplyName { database: string; query: string | null; page: number }

function replyName(path: string): ReplyName | undefined {
  const match = /^([a-z_]+)(?:\.([a-z0-9-]+))?\.([1-9]\d*)\.json$/.exec(basename(path));
  const known = match !== null && (SNAPSHOT_DATABASES.has(match[1]!) || (match[1] === "meetings" && match[2] === READY_QUERY));
  return !known ? undefined : { database: match[1]!, query: match[2] ?? null, page: Number(match[3]) };
}

class Reads {
  private readonly named = new Map<string, { database: string; query: string | null; pages: Array<{ page: number; more: boolean }> }>();
  private readonly unnamed = new Map<string, boolean>();

  addNamed(name: ReplyName, more: boolean): void {
    const key = `${name.database}.${name.query ?? ""}`;
    const query = this.named.get(key) ?? { database: name.database, query: name.query, pages: [] };
    query.pages.push({ page: name.page, more });
    this.named.set(key, query);
  }

  addUnnamed(database: string, more: boolean): void {
    this.unnamed.set(database, (this.unnamed.get(database) ?? false) || !more);
  }

  problems(): InputProblem[] {
    const problems: InputProblem[] = [];
    for (const { database, query, pages } of this.named.values()) {
      const sorted = [...pages].sort((a, b) => a.page - b.page);
      const finished = sorted.every((entry, index) => entry.page === index + 1 && entry.more === (index < sorted.length - 1));
      if (!finished) problems.push({ pointer: "", message: `INCOMPLETE_READ: the ${query === null ? "" : `${query} `}query of the ${database} database did not finish: save its pages 1 to the last, one file each (follow next_cursor until it is null)` });
    }
    for (const [database, done] of this.unnamed) if (!done) problems.push({ pointer: "", message: `INCOMPLETE_READ: every saved reply of the ${database} database has has_more true: save its last page (follow next_cursor until it is null)` });
    return problems;
  }

  ready(): string[] {
    return [...this.named.values()].filter((read) => read.query === READY_QUERY && isReadyDatabase(read.database)).map((read) => read.database).sort(compareCodePoints);
  }

  finished(expected: readonly string[], since: Readonly<Record<string, string | null>> = {}): DatabaseRead[] {
    const databases = new Set([...[...this.named.values()].filter((read) => read.query !== READY_QUERY).map((read) => read.database), ...this.unnamed.keys()]);
    return [...databases].sort(compareCodePoints).map((database) => {
      const time = since[database];
      return { database, expected: expected.includes(database), finished: true, ...(typeof time === "string" ? { since: time } : {}) };
    });
  }
}

export function buildSnapshot(inputs: readonly SnapshotInput[], config: SnapshotConfig, asOf: string): BuiltSnapshot {
  const problems: InputProblem[] = [];
  const warnings: BuiltSnapshot["warnings"] = [];
  const language = config.language ?? ENGLISH;
  const keys = databaseKeys(config);
  const fromReplies = new Map<string, Row>();
  const reads = new Reads();
  const readyRows = new ReadyRows();
  let readFrom = asOf;
  const extra: Array<{ row: Row; pointer: string }> = [];
  let examples = 0;
  const heldPages = new Map<string, string>();

  for (const input of inputs) {
    const at = `${input.path}#`;
    if (isRows(input.value)) {
      try { parseSnapshot({ as_of: asOf, rows: structuredClone(input.value.rows) }); }
      catch (error) {
        const details = (error as { details?: unknown }).details;
        if (Array.isArray(details)) problems.push(...(details as InputProblem[]).map((problem) => ({ pointer: `${at}${problem.pointer}`, message: problem.message })));
        else throw error;
        continue;
      }
      input.value.rows.forEach((given, index) => {
        const row = structuredClone(given) as Row;
        const { row: english, twice } = englishRow(language, row.database === "references" ? "documents" : row.database, row.properties);
        const { properties, unclear } = readControls(row.database, row.properties, english);
        problems.push(...[...twice, ...unclear.map((names) => names.at(-1)!).filter((name) => !twice.includes(name))].map((name) => ({ pointer: `${at}/rows/${index}/properties/${escapePointer(name)}`, message: "is the same property as another one of this row, under its other name" })));
        extra.push({ row: { ...row, properties, ...finishedGroup(row, config, language) }, pointer: `${at}/rows/${index}` });
      });
      continue;
    }
    if (!isReply(input.value)) { problems.push({ pointer: at, message: "is neither a Notion query reply (\"object\": \"list\" with results) nor a rows file ({ \"rows\": [...] } only)" }); continue; }
    const more = input.value.has_more === true || cappedReply(input.value);
    const name = replyName(input.path);
    if (name !== undefined) reads.addNamed(name, more);
    if (input.modified < readFrom) readFrom = input.modified;
    input.value.results.forEach((page, index) => {
      const p = `${at}/results/${index}`;
      if (!isRecord(page) || page.object !== "page") return problems.push({ pointer: p, message: "must be a page object" });
      if (typeof page.id !== "string" || page.id === "") return problems.push({ pointer: `${p}/id`, message: "must be a non-empty string" });
      if (typeof page.last_edited_time !== "string") return problems.push({ pointer: `${p}/last_edited_time`, message: "must be a timestamp" });
      if (!isRecord(page.properties)) return problems.push({ pointer: `${p}/properties`, message: "must be an object" });
      const parent = isRecord(page.parent) ? page.parent.database_id : undefined;
      if (typeof parent !== "string" || parent === "") return problems.push({ pointer: `${p}/parent`, message: "has no database_id" });
      const database = keys.get(compactId(parent));
      if (database === undefined) return problems.push({ pointer: `${p}/parent/database_id`, message: "is no database in brain.json notion.databases or notion.tasks.database" });
      if (!SNAPSHOT_DATABASES.has(database) && name?.database !== "meetings") return problems.push({ pointer: `${p}/parent/database_id`, message: `is the ${database} database, which is not a snapshot database` });
      if (name === undefined) reads.addUnnamed(database, more);
      else if (name.database !== database) return problems.push({ pointer: `${p}/parent/database_id`, message: `is the ${database} database, and the file is named as a page of ${name.database}` });
      if (page.in_trash === true || page.archived === true) return;
      const held = englishPage(language, database, page.properties);
      const inEnglish: Record<string, unknown> = {};
      let title: string | null = null;
      for (const [name, value] of Object.entries(held)) {
        if (!isRecord(value)) continue;
        const normalized = normalize(value, () => database !== "meetings" && warnings.push({ code: "RELATION_TRUNCATED", message: warningTexts().relation_cut(String(page.id), propertyName(language, database, name)) }));
        if (value.type === "title") title = typeof normalized === "string" ? normalized : null;
        if (normalized !== undefined) inEnglish[name] = normalized;
      }
      if (title !== null && EXAMPLES.some((mark) => title.startsWith(mark))) { examples += 1; return; }
      const given = Object.fromEntries(Object.entries(page.properties).filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1])).map(([name, value]) => [name, normalize(value, () => {})]));
      const { properties, unclear } = readControls(database, given, inEnglish);
      if (isReadyDatabase(database)) {
        if (unclear.length > 0 && (isReady(database, properties) || (properties["Document asked"] === true && !blank(properties["Brain ID"])))) {
          heldPages.set(compactId(page.id), spaceTexts().control_held(page.id, unclear));
          delete properties["Document asked"];
        }
        const problem = readyRows.add(database, { ...page, properties: held }, properties, title, p, unclear.length > 0);
        if (problem !== undefined) return problems.push(problem);
      }
      if (database === "meetings") return;
      const shaped = shape(database, properties, config);
      if (shaped === undefined) return;
      const row: Row = { database, page_id: page.id, last_edited: page.last_edited_time, properties: shaped };
      const key = compactId(page.id);
      const seen = fromReplies.get(key);
      if (seen === undefined) { fromReplies.set(key, row); return; }
      if (seen.database !== database) return problems.push({ pointer: p, message: `page ${page.id} is in two databases` });
      const order = Date.parse(row.last_edited!) - Date.parse(seen.last_edited!);
      if (order > 0) fromReplies.set(key, row);
      else if (order === 0 && !isDeepStrictEqual(seen, row)) problems.push({ pointer: p, message: `page ${page.id} gives two different rows with the same last_edited_time` });
    });
  }

  problems.push(...reads.problems());

  const rows = new Map(fromReplies);
  const extraPages = new Set<string>();
  for (const { row, pointer } of extra) {
    if (row.database === "references") row.database = "documents";
    const key = compactId(row.page_id);
    if (extraPages.has(key)) { problems.push({ pointer, message: `page ${row.page_id} is twice in the rows files` }); continue; }
    extraPages.add(key);
    const base = fromReplies.get(key);
    if (base === undefined) { rows.set(key, row); continue; }
    if (base.database !== row.database) { problems.push({ pointer: `${pointer}/database`, message: `page ${row.page_id} is a ${base.database} row in a query reply` }); continue; }
    const joinsTask = row.database === "tasks";
    const joinsWording = (row.database === "documents" || row.database === "inbox") && row.wording !== undefined;
    if (!joinsTask && !joinsWording) { problems.push({ pointer, message: `page ${row.page_id} also came from a query reply: only a tracked task or a wording object joins it` }); continue; }
    if (row.unreadable === true) { problems.push({ pointer: `${pointer}/unreadable`, message: `page ${row.page_id} was read by a query: it can't be unreadable` }); continue; }
    const clashes = Object.keys(row.properties).filter((name) => Object.hasOwn(base.properties, name) && !isDeepStrictEqual(base.properties[name], row.properties[name]));
    if (clashes.length > 0) { problems.push(...clashes.map((name) => ({ pointer: `${pointer}/properties/${escapePointer(name)}`, message: `differs from the value the query reply gives page ${row.page_id}` }))); continue; }
    const later = row.last_edited !== null && Date.parse(row.last_edited) > Date.parse(base.last_edited!) ? row.last_edited : base.last_edited;
    rows.set(key, { ...base, ...row, database: base.database, page_id: base.page_id, last_edited: later, properties: { ...base.properties, ...row.properties } });
  }

  assertNoProblems(problems);
  warnings.push(...[...heldPages.values()].map((message) => ({ code: "CONTROL_HELD", message })));
  const finished = reads.finished(config.expected, config.since);
  requireEveryRead(config.expected, finished);
  const sorted = [...rows.values()].sort((a, b) => a.database === b.database ? (a.page_id < b.page_id ? -1 : a.page_id > b.page_id ? 1 : 0) : a.database < b.database ? -1 : 1);
  const unsigned = { version: 2 as const, brain: config.brain, as_of: asOf, read_from: readFrom, reads: finished, rows: sorted, inputs: { databases: reads.ready(), rows: readyRows.ready() } };
  parseSnapshot(structuredClone(unsigned));
  const snapshot = { ...unsigned, digest: snapshotDigest(unsigned) };
  const databases: Record<string, number> = {};
  for (const row of sorted) databases[row.database] = (databases[row.database] ?? 0) + 1;
  return { snapshot, examples_left_out: examples, databases, warnings };
}
