import { randomUUID } from "node:crypto";
import { mkdir, open, readFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { ensureIgnored } from "../commands/schedule.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { NOTION_PACE, ok, Reader, type NotionAnswer, type NotionSend, type ReadSummary, type ReadTiming } from "./notion-read.ts";
import { RUNS_DIR } from "./run-log.ts";
import { missingOption } from "./space-names.ts";
import { normalize } from "./sync-snapshot.ts";
import { renamedValue } from "./sync.ts";
import { formatTimestamp } from "./time.ts";

export const WRITES_PATH = `${RUNS_DIR}/notion-writes.jsonl`;
const TEXT_LIMIT = 2000;
const BRAIN_OWNED = "Last Synced";
const UUID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

export interface RenderedProperty { type: string; value: unknown; mode?: string }

export interface PublishItem {
  id: string;
  database: string;
  database_id: string;
  page_id: string | null;
  action: "create" | "update" | "trash";
  properties: Record<string, RenderedProperty>;
  body: unknown;
  sections: unknown;
  template?: unknown;
  pending_relations: unknown[];
  published: Record<string, unknown>;
}

export interface PublishRender { rendered_at: string; snapshot: string | null; items: PublishItem[] }

export type KeptReason = "CHANGED_IN_NOTION" | "NO_BASELINE" | "NOT_EMPTY" | "ABSENT" | "UNREADABLE" | "OTHER_TYPE" | "NO_OPTION";
export type Waiting = "body" | "page" | "trash" | "relations";

export interface PublishResult {
  id: string;
  database: string;
  page_id: string | null;
  action: string;
  result: "written" | "kept" | "waiting" | "differs" | "unknown" | "failed";
  how?: "updated" | "created" | "found" | "held";
  reason?: string;
  status?: number | null;
  code?: string | null;
  write?: string;
  fields?: string[];
  kept?: Array<{ property: string; reason: KeptReason }>;
  waiting?: Waiting;
  recorded?: Record<string, unknown>;
}

export interface PublishRequest {
  root: string;
  render: PublishRender;
  readFrom: string | null;
  language?: string;
  baseline: (id: string) => Record<string, unknown>;
  now: () => Date;
}

interface Staged { name: string; type: string; value: unknown; before?: unknown }
type Schema = Record<string, { id?: string; type?: string }>;

export const WRITABLE: Record<string, readonly string[]> = {
  title: ["title"], rich_text: ["rich_text"], select: ["select", "status"], status: ["status"], checkbox: ["checkbox"],
  date: ["date"], relation: ["relation"], url: ["url"], number: ["number"], multi_select: ["multi_select"], email: ["email"],
};

function inputInvalid(message: string): BrainError {
  return new BrainError("INPUT_INVALID", `--render must be the saved data of a sync render for a publication: ${message}`);
}

export function parsePublishRender(value: unknown): PublishRender {
  if (!isRecord(value) || typeof value.rendered_at !== "string" || !(value.snapshot === null || typeof value.snapshot === "string") || !Array.isArray(value.items)) throw inputInvalid("it has no rendered_at, snapshot and items");
  if (value.preview !== false) throw inputInvalid("a preview is never written to Notion");
  const items = value.items.map((item, index) => {
    const at = `items/${index}`;
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.database !== "string" || typeof item.database_id !== "string" || !(item.page_id === null || typeof item.page_id === "string")
      || !["create", "update", "trash"].includes(String(item.action)) || !isRecord(item.properties) || !isRecord(item.published)) throw inputInvalid(`${at} is not a render item`);
    if (item.action === "update" && item.page_id === null) throw inputInvalid(`${at} is an update with no page_id`);
    for (const [name, property] of Object.entries(item.properties)) if (!isRecord(property) || typeof property.type !== "string") throw inputInvalid(`${at}/properties/${name} has no type`);
    return { ...item, pending_relations: Array.isArray(item.pending_relations) ? item.pending_relations : [] } as unknown as PublishItem;
  });
  return { rendered_at: value.rendered_at, snapshot: value.snapshot as string | null, items };
}

function chunks(value: unknown): Array<Record<string, unknown>> {
  if (value === null || value === undefined || value === "") return [];
  const text = String(value);
  const out: Array<Record<string, unknown>> = [];
  for (let at = 0; at < text.length; at += TEXT_LIMIT) out.push({ type: "text", text: { content: text.slice(at, at + TEXT_LIMIT) } });
  return out;
}

function optionValue(value: unknown): Record<string, unknown> | null {
  return value === null || value === undefined || value === "" ? null : { name: String(value) };
}

export function notionValue(type: string, value: unknown): Record<string, unknown> {
  switch (type) {
    case "title": case "rich_text": return { [type]: chunks(value) };
    case "select": case "status": return { [type]: optionValue(value) };
    case "multi_select": return { multi_select: (Array.isArray(value) ? value : []).map((name) => ({ name: String(name) })) };
    case "checkbox": return { checkbox: value === true };
    case "date": return { date: isRecord(value) && typeof value.start === "string" ? { start: value.start, end: typeof value.end === "string" ? value.end : null } : null };
    case "relation": return { relation: (Array.isArray(value) ? value : []).map((id) => ({ id: String(id) })) };
    default: return { [type]: value === "" || value === undefined ? null : value };
  }
}

export function readValue(property: unknown): unknown {
  if (!isRecord(property)) return undefined;
  let cut = false;
  const value = normalize(property, () => { cut = true; });
  if (cut) return undefined;
  const zone = property.type === "date" && isRecord(property.date) && typeof property.date.time_zone === "string" ? property.date.time_zone : null;
  return isRecord(value) && zone !== null ? { ...value, time_zone: zone } : value;
}

const compact = (id: string): string => id.replaceAll("-", "").toLowerCase();
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const OFFSET = /(?:Z|[+-]\d{2}:\d{2})$/i;
const nothing = (value: unknown): boolean => value === undefined || value === null || value === "";

function sameMoment(a: unknown, b: unknown, readBack: boolean): boolean {
  if (nothing(a) || nothing(b)) return nothing(a) && nothing(b);
  if (typeof a !== "string" || typeof b !== "string") return isDeepStrictEqual(a, b);
  if (DATE_ONLY.test(a) || DATE_ONLY.test(b)) return a === b;
  const zoned = (time: string): string | null => OFFSET.test(time) ? time : readBack ? `${time}Z` : null;
  const left = zoned(a);
  const right = zoned(b);
  if (left === null || right === null) return a === b;
  const at = Date.parse(left);
  return Number.isFinite(at) && at === Date.parse(right);
}

const isDate = (value: unknown): value is Record<string, unknown> => isRecord(value) && "start" in value;

function fold(database: string, name: string, value: unknown): unknown {
  if (nothing(value)) return null;
  if (typeof value === "string") {
    const renamed = renamedValue(database, name, value);
    return name === "Lifecycle" ? String(renamed).toLowerCase() : renamed;
  }
  if (Array.isArray(value)) return value.map((entry) => typeof entry === "string" && UUID.test(entry) ? compact(entry) : String(entry)).sort();
  return value;
}

export function sameField(database: string, name: string, a: unknown, b: unknown, readBack = false): boolean {
  if (isDate(a) || isDate(b)) {
    if (!isDate(a) || !isDate(b)) return false;
    return sameMoment(a.start, b.start, readBack) && sameMoment(a.end, b.end, readBack) && (a.time_zone ?? null) === (b.time_zone ?? null);
  }
  return isDeepStrictEqual(fold(database, name, a), fold(database, name, b));
}

const empty = (value: unknown): boolean => value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);

function editedBefore(page: Record<string, unknown>, readFrom: string | null): boolean {
  if (readFrom === null || typeof page.last_edited_time !== "string") return false;
  const edited = Date.parse(page.last_edited_time);
  const minute = Math.floor(Date.parse(readFrom) / 60_000) * 60_000;
  return Number.isFinite(edited) && Number.isFinite(minute) && edited < minute;
}

export interface OpenWrite { write: string; note: string; event: string; at: string; page_id: string | null; sending: Record<string, unknown> | null; last: Record<string, unknown> }

export const isTaskWrite = (entry: OpenWrite): boolean => typeof entry.sending?.key === "string";

export interface WriteRecord {
  unsettled(note: string): string | null;
  open(): OpenWrite[];
  get(write: string): OpenWrite | undefined;
  all(): OpenWrite[];
  add(line: Record<string, unknown>): Promise<void>;
}

export async function openWriteRecord(root: string, now: () => Date): Promise<WriteRecord> {
  const file = join(root, WRITES_PATH);
  let text = "";
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const last = new Map<string, OpenWrite>();
  const remember = (entry: Record<string, unknown>): void => {
    const write = String(entry.write);
    const known = last.get(write);
    const pageId = typeof entry.page_id === "string" ? entry.page_id : known?.page_id ?? null;
    last.set(write, {
      write, note: typeof entry.note === "string" ? entry.note : known?.note ?? "", event: String(entry.event), at: typeof entry.at === "string" ? entry.at : known?.at ?? "",
      page_id: pageId, sending: entry.event === "sending" ? entry : known?.sending ?? null, last: entry,
    });
  };
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    let entry: unknown;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isRecord(entry) || typeof entry.write !== "string" || typeof entry.event !== "string") continue;
    remember(entry);
  }
  const isOpen = (entry: OpenWrite): boolean => entry.event === "sending" || entry.event === "unknown";
  let ready = false;
  return {
    unsettled(note) {
      for (const [write, entry] of last) if (entry.note === note && isOpen(entry) && !isTaskWrite(entry)) return write;
      return null;
    },
    open() {
      return [...last.values()].filter(isOpen);
    },
    get(write) {
      return last.get(write);
    },
    all() {
      return [...last.values()];
    },
    async add(line) {
      if (!ready) {
        await ensureIgnored(root, `${RUNS_DIR}/`);
        await mkdir(join(root, RUNS_DIR), { recursive: true });
        ready = true;
      }
      const entry: Record<string, unknown> = { v: 1, ...line, at: formatTimestamp(now()) };
      const handle = await open(file, "a");
      try {
        await handle.write(`${JSON.stringify(entry)}\n`);
        await handle.sync();
      } finally {
        await handle.close();
      }
      remember(entry);
    },
  };
}

function waitingOf(item: PublishItem): Waiting | null {
  if (item.action === "trash") return "trash";
  if (item.action === "create" && (item.body !== null && item.body !== undefined || item.sections !== null && item.sections !== undefined || item.template !== undefined)) return "page";
  return null;
}

function holdBody(item: PublishItem): { properties: Record<string, RenderedProperty>; published: Record<string, unknown>; bodyWaits: boolean } {
  const properties = { ...item.properties };
  const published = { ...item.published };
  const bodyWaits = item.action === "update" && ((item.body !== null && item.body !== undefined) || (item.sections !== null && item.sections !== undefined));
  if (bodyWaits) {
    delete properties["Refresh asked"];
    delete published["@content"];
    delete published["@git_body"];
  }
  return { properties, published, bodyWaits };
}

export async function publishItems(send: NotionSend, request: PublishRequest, results: PublishResult[], timing: ReadTiming = NOTION_PACE, shared?: Reader): Promise<ReadSummary> {
  const reader = shared ?? new Reader(send, timing);
  const record = await openWriteRecord(request.root, request.now);
  const sources = new Map<string, { source: string; schema: Schema } | null>();

  async function sourceOf(databaseId: string): Promise<{ source: string; schema: Schema } | null> {
    if (sources.has(databaseId)) return sources.get(databaseId)!;
    let found: { source: string; schema: Schema } | null = null;
    const database = await reader.request("GET", `/databases/${databaseId}`);
    const list = ok(database) ? (database.body as { data_sources?: unknown }).data_sources : undefined;
    const source = Array.isArray(list) && isRecord(list[0]) && typeof list[0].id === "string" ? list[0].id : "";
    if (source !== "") {
      const read = await reader.request("GET", `/data_sources/${source}`);
      const properties = ok(read) ? (read.body as { properties?: unknown }).properties : undefined;
      if (isRecord(properties)) found = { source, schema: properties as Schema };
    }
    sources.set(databaseId, found);
    return found;
  }

  for (const item of request.render.items) results.push(await one(item));
  return { calls: reader.calls, retries: reader.retries, waited_ms: Math.round(reader.waited), ms: reader.ms, queries: [] };

  async function one(item: PublishItem): Promise<PublishResult> {
    const base = { id: item.id, database: item.database, page_id: item.page_id, action: item.action };
    const whole = waitingOf(item);
    if (whole !== null) return { ...base, result: "waiting", waiting: whole };
    const { properties, published, bodyWaits } = holdBody(item);
    if (!Object.keys(properties).some((name) => name !== BRAIN_OWNED)) return { ...base, result: "waiting", waiting: bodyWaits ? "body" : "relations" };
    const unsettled = record.unsettled(item.id);
    if (unsettled !== null) return { ...base, result: "failed", reason: "UNSETTLED", write: unsettled };
    const source = await sourceOf(item.database_id);
    if (source === null) return { ...base, result: "failed", reason: "NOT_READ" };
    const done = item.action === "create" ? await create(item, properties, source, published) : await update(item, properties, source.schema, published);
    if (done.result === "written") done.recorded = recordable(published, done.kept ?? []);
    if (bodyWaits && done.result === "written") done.waiting = "body";
    return done;
  }

  function recordable(published: Record<string, unknown>, kept: ReadonlyArray<{ property: string; reason: KeptReason }>): Record<string, unknown> {
    const out = { ...published };
    for (const { property, reason } of kept) if (reason !== "NOT_EMPTY") delete out[property];
    return out;
  }

  function stage(database: string, properties: Record<string, RenderedProperty>, schema: Schema, decide: (name: string, property: RenderedProperty, type: string) => { value: unknown; before?: unknown } | KeptReason): { staged: Staged[]; kept: Array<{ property: string; reason: KeptReason }> } {
    const staged: Staged[] = [];
    const kept: Array<{ property: string; reason: KeptReason }> = [];
    for (const [name, property] of Object.entries(properties)) {
      const column = schema[name];
      if (column === undefined || typeof column.type !== "string") { kept.push({ property: name, reason: "ABSENT" }); continue; }
      if (!(WRITABLE[property.type] ?? []).includes(column.type)) { kept.push({ property: name, reason: "OTHER_TYPE" }); continue; }
      if (missingOption(request.language ?? "en", database, name, column, property.value)) { kept.push({ property: name, reason: "NO_OPTION" }); continue; }
      const decided = decide(name, property, column.type);
      if (typeof decided === "string") kept.push({ property: name, reason: decided });
      else staged.push({ name, type: column.type, value: decided.value, ...("before" in decided ? { before: decided.before } : {}) });
    }
    return { staged, kept };
  }

  async function update(item: PublishItem, properties: Record<string, RenderedProperty>, schema: Schema, published: Record<string, unknown>): Promise<PublishResult> {
    const base = { id: item.id, database: item.database, page_id: item.page_id, action: item.action };
    const answer = await reader.request("GET", `/pages/${item.page_id}`);
    const code = answer !== null && isRecord(answer.body) ? answer.body.code : undefined;
    if (answer !== null && (answer.status === 404 || (answer.status === 400 && code === "object_not_found"))) return { ...base, result: "failed", reason: "GONE", status: answer.status };
    const status = answer === null ? null : answer.status;
    if (!ok(answer)) return { ...base, result: "failed", reason: "NOT_READ", status };
    const page = answer.body as Record<string, unknown>;
    if (page.in_trash === true || page.archived === true) return { ...base, result: "failed", reason: "GONE", status: answer.status };
    const current = isRecord(page.properties) ? page.properties : {};
    const baseline = request.baseline(item.id);
    const { staged, kept } = stage(item.database, properties, schema, (name, property) => {
      if (!Object.hasOwn(current, name)) return "ABSENT";
      const now = readValue(current[name]);
      if (now === undefined) return "UNREADABLE";
      if (name === BRAIN_OWNED) return { value: property.value, before: now };
      if (property.mode === "if_empty") return empty(now) ? { value: property.value, before: now } : "NOT_EMPTY";
      if (property.mode === "add") {
        const have = Array.isArray(now) ? now.map(String) : [];
        const added = (Array.isArray(property.value) ? property.value : []).map(String).filter((id) => !have.some((page) => compact(page) === compact(id)));
        return { value: [...have, ...added], before: now };
      }
      if (Object.hasOwn(baseline, name)) return sameField(item.database, name, now, baseline[name]) ? { value: property.value, before: now } : "CHANGED_IN_NOTION";
      return editedBefore(page, request.readFrom) ? { value: property.value, before: now } : "NO_BASELINE";
    });
    if (!staged.some((field) => field.name !== BRAIN_OWNED)) return { ...base, result: "kept", kept };
    const owned = staged.filter((field) => field.name !== BRAIN_OWNED);
    if (owned.every((field) => sameField(item.database, field.name, field.before, field.value, true))) return { ...base, result: "written", how: "held", fields: [], kept };
    return send_(item, "PATCH", `/pages/${item.page_id}`, { properties: payload(staged) }, staged, kept, "updated", recordable(published, kept));
  }

  async function create(item: PublishItem, properties: Record<string, RenderedProperty>, source: { source: string; schema: Schema }, published: Record<string, unknown>): Promise<PublishResult> {
    const base = { id: item.id, database: item.database, page_id: null, action: item.action };
    const brainId = source.schema["Brain ID"]?.type;
    if (brainId !== "rich_text" && brainId !== "title") return { ...base, result: "failed", reason: "NOT_READ" };
    const look = await reader.request("POST", `/data_sources/${source.source}/query`, { page_size: 10, filter: { property: "Brain ID", [brainId]: { equals: item.id } } });
    const lookStatus = look === null ? null : look.status;
    if (!ok(look) || !Array.isArray((look.body as { results?: unknown }).results) || (look.body as { has_more?: unknown }).has_more === true) return { ...base, result: "failed", reason: "NOT_READ", status: lookStatus };
    const pages = ((look.body as { results: unknown[] }).results).filter((page): page is Record<string, unknown> => isRecord(page) && page.in_trash !== true && page.archived !== true);
    const { staged, kept } = stage(item.database, properties, source.schema, (_name, property) => ({ value: property.value }));
    if (pages.length > 1) return { ...base, result: "failed", reason: "DUPLICATE_PAGES" };
    if (pages.length === 1) {
      const page = pages[0]!;
      const pageId = String(page.id);
      const held = isRecord(page.properties) ? page.properties : {};
      const differs = staged.filter((field) => field.name !== BRAIN_OWNED && !sameField(item.database, field.name, readValue(held[field.name]), field.value, true));
      if (differs.length > 0) return { ...base, page_id: pageId, result: "failed", reason: "FOUND", fields: differs.map((field) => field.name) };
      const write = newWrite();
      await record.add({ write, event: "found", note: item.id, database: item.database, page_id: pageId, action: "create", rendered_at: request.render.rendered_at, snapshot: request.render.snapshot });
      return { ...base, page_id: pageId, result: "written", how: "found", write, fields: [], kept };
    }
    return send_(item, "POST", "/pages", { parent: { type: "data_source_id", data_source_id: source.source }, properties: payload(staged) }, staged, kept, "created", recordable(published, kept));
  }

  async function send_(item: PublishItem, method: "POST" | "PATCH", path: string, body: unknown, staged: Staged[], kept: Array<{ property: string; reason: KeptReason }>, how: "created" | "updated", published: Record<string, unknown>): Promise<PublishResult> {
    const base = { id: item.id, database: item.database, page_id: item.page_id, action: item.action };
    const write = newWrite();
    const fields = Object.fromEntries(staged.map((field) => [field.name, { ...("before" in field ? { before: field.before ?? null } : {}), sent: field.value }]));
    await record.add({ write, event: "sending", note: item.id, database: item.database, database_id: item.database_id, page_id: item.page_id, action: item.action, rendered_at: request.render.rendered_at, snapshot: request.render.snapshot, fields, published });
    let answer: NotionAnswer | null;
    try {
      answer = await reader.write(method, path, body);
    } catch (error) {
      if (error instanceof BrainError && error.code === "NOTION_TOKEN_REFUSED") await record.add({ write, event: "refused", page_id: item.page_id, status: 401, code: "unauthorized" });
      throw error;
    }
    if (answer === null || answer.status >= 500 || answer.status === 409) {
      await record.add({ write, event: "unknown", page_id: item.page_id, status: answer?.status ?? null });
      return { ...base, result: "unknown", reason: answer === null ? "NO_ANSWER" : answer.status === 409 ? "CONFLICT" : "SERVER_ERROR", status: answer?.status ?? null, write };
    }
    if (answer.status < 200 || answer.status >= 300) {
      const code = isRecord(answer.body) && typeof answer.body.code === "string" ? answer.body.code : null;
      await record.add({ write, event: "refused", page_id: item.page_id, status: answer.status, code });
      return { ...base, result: "failed", reason: "REFUSED", status: answer.status, code, write };
    }
    const pageId = item.page_id ?? (isRecord(answer.body) && typeof answer.body.id === "string" ? answer.body.id : null);
    const back = pageId === null ? null : await reader.request("GET", `/pages/${pageId}`);
    if (pageId === null || !ok(back)) {
      await record.add({ write, event: "unknown", page_id: pageId, status: answer.status });
      return { ...base, page_id: pageId, result: "unknown", reason: "NOT_READ_BACK", status: answer.status, write };
    }
    const held = isRecord((back.body as { properties?: unknown }).properties) ? (back.body as { properties: Record<string, unknown> }).properties : {};
    const after = Object.fromEntries(staged.map((field) => [field.name, readValue(held[field.name]) ?? null]));
    const differs = staged.filter((field) => field.name !== BRAIN_OWNED && !sameField(item.database, field.name, after[field.name], field.value, true)).map((field) => field.name);
    await record.add({ write, event: differs.length === 0 ? "written" : "differs", page_id: pageId, status: answer.status, fields: Object.fromEntries(Object.entries(after).map(([name, value]) => [name, { after: value }])) });
    const names = staged.map((field) => field.name);
    if (differs.length > 0) return { ...base, page_id: pageId, result: "differs", fields: differs, kept, write };
    return { ...base, page_id: pageId, result: "written", how, write, fields: names, kept };
  }
}

function payload(staged: readonly Staged[]): Record<string, unknown> {
  return Object.fromEntries(staged.map((field) => [field.name, notionValue(field.type, field.value)]));
}

export function newWrite(): string {
  return `w-${randomUUID().replaceAll("-", "").slice(0, 16)}`;
}
