import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { pulledControlNames } from "./intake-controls.ts";
import { databaseId, modulesOf } from "./modules.ts";
import { databaseName, isProductOption, propertyName, propertyValue, spaceLanguage, taskOption } from "./space-names.ts";
import { staysEnglish } from "../text/language.ts";
import { spaceTexts } from "../text/space.ts";

export interface NotionAnswer {
  status: number;
  headers: unknown;
  body: unknown;
  raw?: unknown;
}

export type NotionSend = (method: "GET" | "POST" | "PATCH", path: string, body?: unknown) => Promise<NotionAnswer>;

export interface ReadTiming {
  sleep: (ms: number) => Promise<void>;
  clock: () => number;
  interval: number;
  timeout: number;
  backoff: readonly number[];
  patience: number;
}

export const NOTION_PACE: ReadTiming = {
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  clock: () => performance.now(),
  interval: 334,
  timeout: 60_000,
  backoff: [1_000, 2_000, 4_000, 8_000, 16_000],
  patience: 600_000,
};

export interface TrackedTask { page_id: string }

export interface ReadRequest {
  config: Record<string, unknown>;
  properties: Record<string, string[]>;
  since?: Readonly<Record<string, string | null>>;
  tracked: readonly TrackedTask[];
  ready: boolean;
  catchUp: boolean;
  folder: string;
}

export interface QueryCount { database: string; query: string | null; pages: number; results: number; windows: number }
export interface ReadSummary { calls: number; retries: number; waited_ms: number; ms: number; queries: QueryCount[] }

export type Schema = Record<string, { id?: string; type?: string; [key: string]: unknown }>;
export type Filter = Record<string, unknown>;
export interface Missing { property: string; options?: readonly string[] }
export type FilterOf = (schema: Schema) => { filter?: Filter; missing?: Missing } | null;

interface Query { database: string; query: string | null; filter: FilterOf; asked: string[] | null }

const DATA_SOURCE = staysEnglish("data source");
const GROUP: Record<string, string> = { "to-do": "todo", "to do": "todo", todo: "todo", "in progress": "in_progress", complete: "complete", done: "complete" };
const RETRIED = new Set([500, 502, 503, 504]);

const text = (value: unknown): string => typeof value === "string" ? value : "";
const none: FilterOf = () => ({});

function nonEmpty(name: string): FilterOf {
  return (schema) => {
    const type = schema[name]?.type;
    return type === undefined ? { missing: { property: name } } : { filter: { property: name, [type]: { is_not_empty: true } } };
  };
}

export function optionNames(property: Schema[string] | undefined): string[] {
  const type = property?.type;
  if (type !== "select" && type !== "status") return [];
  const inner = property?.[type];
  return isRecord(inner) && Array.isArray(inner.options) ? inner.options.filter(isRecord).map((option) => text(option.name)) : [];
}

export function equalsAny(name: string, wanted: readonly string[]): FilterOf {
  return (schema) => {
    const property = schema[name];
    const present = wanted.filter((option) => optionNames(property).includes(option));
    if (property?.type === undefined || present.length === 0) return { missing: { property: name, options: wanted } };
    const one = (option: string): Filter => ({ property: name, [property.type!]: { equals: option } });
    return { filter: present.length === 1 ? one(present[0]!) : { or: present.map(one) } };
  };
}

function finishedOptions(property: Schema[string] | undefined, wontDo: string, done: readonly string[]): string[] {
  if (property === undefined) return [];
  const options = optionNames(property);
  const complete = new Set<string>();
  if (property.type === "status" && isRecord(property.status)) {
    const status = property.status as { options?: unknown[]; groups?: unknown[] };
    const nameOf = new Map((status.options ?? []).filter(isRecord).map((option) => [text(option.id), text(option.name)]));
    for (const group of (status.groups ?? []).filter(isRecord)) {
      if (GROUP[text(group.name).toLowerCase()] !== "complete" || !Array.isArray(group.option_ids)) continue;
      for (const id of group.option_ids) { const name = nameOf.get(text(id)); if (name !== undefined) complete.add(name); }
    }
  } else for (const name of done) if (options.includes(name)) complete.add(name);
  if (options.includes(wontDo)) complete.add(wontDo);
  return [...complete];
}

function taskQueries(config: Record<string, unknown>, catchUp: boolean): Query[] {
  const modules = modulesOf(config);
  const notion = isRecord(config.notion) ? config.notion : {};
  const tasks = isRecord(notion.tasks) ? notion.tasks : {};
  const mapped = isRecord(tasks.properties) ? tasks.properties : {};
  const name = (role: string): string => text(mapped[role]);
  if (!modules.tasks || text(tasks.database) === "") return [];
  const out: Query[] = [];
  if (modules.documents && name("document_asked") !== "") {
    const asked = name("document_asked");
    out.push({ database: "tasks", query: "asked", asked: [], filter: (schema) => schema[asked]?.type === "checkbox" ? { filter: { property: asked, checkbox: { equals: true } } } : { missing: { property: asked } } });
  }
  const linked = [name("project"), modules.factories ? name("factory") : ""].filter((role) => role !== "");
  if (catchUp && name("area") !== "" && linked.length > 0) {
    const wontDo = text(tasks.wont_do_status).trim() === "" ? taskOption(spaceLanguage(config), "Status", "Won't Do") : text(tasks.wont_do_status);
    const done = ["Done", taskOption(spaceLanguage(config), "Status", "Done")];
    out.push({
      database: "tasks", query: "no-area", asked: [], filter: (schema) => {
        const missing = [name("area"), ...linked].find((property) => schema[property]?.type !== "relation");
        if (missing !== undefined) return { missing: { property: missing } };
        const status = name("status") === "" ? undefined : schema[name("status")];
        const open = finishedOptions(status, wontDo, done).map((option) => ({ property: name("status"), [status!.type!]: { does_not_equal: option } }));
        const anyLinked = linked.map((property) => ({ property, relation: { is_not_empty: true } }));
        return { filter: { and: [{ property: name("area"), relation: { is_empty: true } }, anyLinked.length === 1 ? anyLinked[0] : { or: anyLinked }, ...open] } };
      },
    });
  }
  return out;
}

function editedSince(time: string | null | undefined, filter: FilterOf): FilterOf {
  if (typeof time !== "string") return filter;
  return (schema) => {
    const shaped = filter(schema);
    if (shaped === null || shaped.missing !== undefined) return shaped;
    const edited = { timestamp: "last_edited_time", last_edited_time: { on_or_after: time } };
    return { filter: shaped.filter === undefined ? edited : { and: [shaped.filter, edited] } };
  };
}

const REQUEST_BOXES = ["Document asked", "Refresh asked", "Refresh"];
const REQUEST_TEXTS = ["What to fix"];

const askedRequests: FilterOf = (schema) => {
  const boxes = REQUEST_BOXES.filter((name) => schema[name]?.type === "checkbox").map((name) => ({ property: name, checkbox: { equals: true } }));
  const texts = REQUEST_TEXTS.filter((name) => schema[name]?.type === "rich_text").map((name) => ({ property: name, rich_text: { is_not_empty: true } }));
  const any = [...boxes, ...texts];
  return any.length === 0 ? null : { filter: any.length === 1 ? any[0] : { or: any } };
};

export function readQueries(request: Pick<ReadRequest, "config" | "properties" | "ready" | "catchUp" | "since">): Query[] {
  const { config, properties } = request;
  const since = request.since ?? {};
  const out: Query[] = [];
  for (const database of Object.keys(properties)) {
    if (database === "tasks") continue;
    const cut = since[database];
    if (database !== "inbox") out.push({ database, query: null, filter: editedSince(cut, none), asked: properties[database]! });
    else out.push({ database, query: "ids", filter: editedSince(cut, nonEmpty("Brain ID")), asked: properties.inbox! });
    if (typeof cut === "string" && (database === "inbox" || database === "documents")) out.push({ database, query: "asked", filter: askedRequests, asked: properties[database]! });
  }
  for (const query of taskQueries(config, request.catchUp)) out.push({ ...query, asked: properties.tasks ?? [] });
  if (request.ready || request.catchUp) {
    if (databaseId(config, "meetings") !== "") out.push({ database: "meetings", query: "ready", asked: null, filter: equalsAny("Brain Status", ["Ready", "Reviewed"]) });
    if (databaseId(config, "inbox") !== "") out.push({ database: "inbox", query: "ready", asked: null, filter: equalsAny("Brain Status", ["Ready"]) });
  }
  return out;
}

function missingName(language: string, database: string, { property, options }: Missing): string {
  const name = propertyName(language, database, property);
  if (options === undefined) return name;
  const wanted = language === "en" ? options : options.filter((option) => isProductOption(language, database, property, option));
  return `${name}: ${spaceTexts().either(wanted.map((option) => String(propertyValue(language, database, property, option))))}`;
}

function incomplete(language: string, database: string, query: string | null, pages: number, status: number | null, lacks?: string): BrainError {
  const say = spaceTexts();
  const missing = lacks === DATA_SOURCE ? say.data_source : lacks;
  const why = missing !== undefined ? say.has_no(missing) : status === null || status === 0 ? say.no_answer : say.answered(status);
  return new BrainError("NOTION_READ_INCOMPLETE", say.incomplete(database, databaseName(language, database), query, pages, why), { database, query, pages, status, ...(missing === undefined ? {} : { missing: lacks }) });
}

function stuckAtLimit(language: string, database: string, query: string | null, pages: number, status: number): BrainError {
  return new BrainError("NOTION_READ_INCOMPLETE", spaceTexts().at_limit(database, databaseName(language, database), query, pages), { database, query, pages, status, reason: "limit" });
}

const BY_CREATION = [{ timestamp: "created_time", direction: "ascending" }];

export const cappedReply = (reply: unknown): boolean => isRecord(reply) && isRecord(reply.request_status) && reply.request_status.type === "incomplete";

function createdSince(filter: Filter | undefined, time: string | null): Filter | undefined {
  if (time === null) return filter;
  const created = { timestamp: "created_time", created_time: { on_or_after: time } };
  if (filter === undefined) return created;
  return Array.isArray(filter.and) ? { ...filter, and: [...filter.and, created] } : { and: [filter, created] };
}

function lastCreated(results: readonly unknown[]): string | null {
  const last = results.at(-1);
  return isRecord(last) && typeof last.created_time === "string" && last.created_time !== "" ? last.created_time : null;
}

function retryAfter(headers: unknown): number | null {
  const value = headers instanceof Headers ? headers.get("retry-after") : isRecord(headers) ? headers["retry-after"] ?? headers["Retry-After"] : undefined;
  const seconds = Number(value);
  return value === undefined || value === null || value === "" || !Number.isFinite(seconds) || seconds < 0 ? null : seconds;
}

export class Reader {
  calls = 0;
  retries = 0;
  waited = 0;
  private last = -Infinity;
  private first: number | null = null;
  private end = 0;

  private readonly send: NotionSend;
  private readonly timing: ReadTiming;

  constructor(send: NotionSend, timing: ReadTiming) {
    this.send = send;
    this.timing = timing;
  }

  get ms(): number { return this.first === null ? 0 : Math.round(this.end - this.first); }

  private async once(method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<NotionAnswer | null> {
    const gap = this.last + this.timing.interval - this.timing.clock();
    if (gap > 0) await this.timing.sleep(gap);
    this.last = this.timing.clock();
    this.first ??= this.last;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), this.timing.timeout); });
    try {
      const answer = await Promise.race([this.send(method, path, body).catch((error: unknown) => { if (error instanceof BrainError && error.code !== "NOTION_UNREACHABLE") throw error; return null; }), late]);
      if (answer !== null) this.calls += 1;
      return answer;
    } finally {
      clearTimeout(timer);
      this.end = this.timing.clock();
    }
  }

  async write(method: "POST" | "PATCH", path: string, body: unknown): Promise<NotionAnswer | null> {
    let patience = this.timing.patience;
    for (;;) {
      const answer = await this.once(method, path, body);
      if (answer === null || answer.status !== 429) return answer;
      const wait = (retryAfter(answer.headers) ?? 1) * 1000;
      if (wait > patience) return answer;
      patience -= wait;
      this.retries += 1;
      this.waited += wait;
      await this.timing.sleep(wait);
    }
  }

  async request(method: "GET" | "POST", path: string, body?: unknown): Promise<NotionAnswer | null> {
    let failures = 0;
    let patience = this.timing.patience;
    for (;;) {
      const answer = await this.once(method, path, body);
      let wait: number;
      if (answer !== null && answer.status === 429) {
        wait = (retryAfter(answer.headers) ?? 1) * 1000;
        if (wait > patience) return answer;
        patience -= wait;
      } else if (answer === null || RETRIED.has(answer.status)) {
        if (failures >= this.timing.backoff.length) return answer;
        wait = this.timing.backoff[failures]!;
        failures += 1;
      } else return answer;
      this.retries += 1;
      this.waited += wait;
      await this.timing.sleep(wait);
    }
  }
}

export const ok = (answer: NotionAnswer | null): answer is NotionAnswer => answer !== null && answer.status >= 200 && answer.status < 300 && isRecord(answer.body);
export const statusOf = (answer: NotionAnswer | null): number | null => answer?.status ?? null;

function filterQuery(schema: Schema, asked: string[] | null, controls: readonly unknown[]): string {
  if (asked === null) return "";
  const ids = [...new Set([...asked.map((name) => schema[name]?.id), ...controls])].filter((id): id is string => typeof id === "string" && id !== "");
  return ids.length === 0 ? "" : `?${ids.map((id) => `filter_properties=${encodeURIComponent(id)}`).join("&")}`;
}

function titleText(property: unknown): string | null {
  if (!isRecord(property) || !Array.isArray(property[text(property.type)])) return null;
  const joined = (property[text(property.type)] as unknown[]).filter(isRecord).map((part) => text(part.plain_text)).join("");
  return joined === "" ? null : joined;
}

export function statusGroups(property: Schema[string] | undefined): Map<string, string | null> {
  const out = new Map<string, string | null>();
  if (property?.type !== "status" || !isRecord(property.status)) return out;
  const status = property.status as { options?: unknown[]; groups?: unknown[] };
  const nameOf = new Map((status.options ?? []).filter(isRecord).map((option) => [text(option.id), text(option.name)]));
  for (const group of (status.groups ?? []).filter(isRecord)) for (const id of Array.isArray(group.option_ids) ? group.option_ids : []) {
    const name = nameOf.get(text(id));
    if (name !== undefined) out.set(name, GROUP[text(group.name).toLowerCase()] ?? null);
  }
  return out;
}

export interface OpenSource { source: string; schema: Schema; columns: Schema; controls?: readonly unknown[] }
export interface PageCount { pages: number; results: number; windows: number }

export class ReadStopped extends Error {
  readonly why: "answer" | "source" | "limit";
  readonly status: number | null;
  readonly pages: number;

  constructor(why: ReadStopped["why"], status: number | null, pages = 0) {
    super(why);
    this.why = why;
    this.status = status;
    this.pages = pages;
  }
}

export async function openSource(reader: Reader, id: string): Promise<OpenSource> {
  const db = await reader.request("GET", `/databases/${id}`);
  if (!ok(db)) throw new ReadStopped("answer", statusOf(db));
  const sources = (db.body as { data_sources?: unknown }).data_sources;
  const source = Array.isArray(sources) && isRecord(sources[0]) ? text(sources[0].id) : "";
  if (source === "") throw new ReadStopped("source", db.status);
  const read = await reader.request("GET", `/data_sources/${source}`);
  if (!ok(read)) throw new ReadStopped("answer", statusOf(read));
  const properties = (read.body as { properties?: unknown }).properties;
  const whole = isRecord(read.raw) ? read.raw.properties : properties;
  return { source, schema: (isRecord(properties) ? properties : {}) as Schema, columns: (isRecord(whole) ? whole : {}) as Schema };
}

export async function readRows(reader: Reader, { source, schema, controls = [] }: OpenSource, asked: string[] | null, shaped: Filter | undefined, onPage: (reply: { results: unknown[] }, answer: NotionAnswer, page: number) => Promise<void> | void): Promise<PageCount> {
  const path = staysEnglish(`/data_sources/${source}/query${filterQuery(schema, asked, controls)}`);
  const count: PageCount = { pages: 0, results: 0, windows: 0 };
  for (let from: string | null = null; ;) {
    count.windows += 1;
    const filter = createdSince(shaped, from);
    let capped = false;
    let last: string | null = null;
    let status = 0;
    for (let cursor: string | null = null; ;) {
      const answer = await reader.request("POST", path, { page_size: 100, sorts: BY_CREATION, ...(filter === undefined ? {} : { filter }), ...(cursor === null ? {} : { start_cursor: cursor }) });
      if (!ok(answer) || answer.body === null || !Array.isArray((answer.body as { results?: unknown }).results)) throw new ReadStopped("answer", statusOf(answer), count.pages);
      const reply = answer.body as { results: unknown[]; has_more?: unknown; next_cursor?: unknown };
      count.pages += 1;
      count.results += reply.results.length;
      capped ||= cappedReply(reply);
      if (reply.results.length > 0) last = lastCreated(reply.results);
      status = answer.status;
      await onPage(reply, answer, count.pages);
      if (reply.has_more !== true) break;
      cursor = text(reply.next_cursor);
      if (cursor === "") throw new ReadStopped("answer", answer.status, count.pages);
    }
    if (!capped) return count;
    if (last === null || last === from) throw new ReadStopped("limit", status, count.pages);
    from = last;
  }
}

export async function readNotion(send: NotionSend, request: ReadRequest, timing: ReadTiming = NOTION_PACE, shared?: Reader): Promise<ReadSummary> {
  const reader = shared ?? new Reader(send, timing);
  const queries = readQueries(request);
  const language = spaceLanguage(request.config);
  const counts: QueryCount[] = [];
  const schemas = new Map<string, OpenSource>();
  const stopped = (error: unknown, database: string, query: string | null): unknown => !(error instanceof ReadStopped) ? error
    : error.why === "limit" ? stuckAtLimit(language, database, query, error.pages, error.status!)
      : incomplete(language, database, query, error.pages, error.status, error.why === "source" ? DATA_SOURCE : undefined);

  async function sourceOf(database: string, query: string | null): Promise<OpenSource> {
    const known = schemas.get(database);
    if (known !== undefined) return known;
    const id = database === "tasks" ? text((request.config.notion as { tasks?: { database?: string } }).tasks?.database) : databaseId(request.config, database);
    const opened = await openSource(reader, id).catch((error: unknown) => { throw stopped(error, database, query); });
    const found = { ...opened, controls: pulledControlNames(database, Object.keys(opened.columns)).map((name) => opened.columns[name]?.id) };
    schemas.set(database, found);
    return found;
  }

  for (const query of queries) {
    const source = await sourceOf(query.database, query.query);
    const shaped = query.filter(source.schema);
    if (shaped === null) continue;
    if (shaped.missing !== undefined) throw incomplete(language, query.database, query.query, 0, null, missingName(language, query.database, shaped.missing));
    const count = await readRows(reader, source, query.asked, shaped.filter, async (reply, answer, page) => {
      await writeFile(join(request.folder, `${query.database}${query.query === null ? "" : `.${query.query}`}.${page}.json`), JSON.stringify(answer.raw ?? reply));
    }).catch((error: unknown) => { throw stopped(error, query.database, query.query); });
    counts.push({ database: query.database, query: query.query, ...count });
  }

  if (request.tracked.length > 0) {
    const notion = request.config.notion as { tasks?: { properties?: Record<string, unknown> } };
    const titleName = text(notion.tasks?.properties?.title) || "Name";
    const statusName = text(notion.tasks?.properties?.status);
    const groups = statusName === "" ? new Map<string, string | null>() : statusGroups((await sourceOf("tasks", null)).schema[statusName]);
    const rows: unknown[] = [];
    for (const task of request.tracked) {
      const answer = await reader.request("GET", `/pages/${task.page_id}`);
      const code = isRecord(answer?.body) ? answer.body.code : undefined;
      if (answer !== null && (answer.status === 404 || (answer.status === 400 && code === "object_not_found"))) { rows.push({ database: "tasks", page_id: task.page_id, last_edited: null, properties: {}, unreadable: true }); continue; }
      if (!ok(answer)) continue;
      const page = answer.body as { last_edited_time?: unknown; properties?: Record<string, unknown>; in_trash?: unknown; archived?: unknown };
      const status = statusName === "" ? undefined : page.properties?.[statusName];
      const chosen = isRecord(status) ? (isRecord(status.status) ? status.status : isRecord(status.select) ? status.select : null) : null;
      const name = chosen === null ? null : text(chosen.name) || null;
      rows.push({
        database: "tasks", page_id: task.page_id, last_edited: page.last_edited_time,
        properties: { [titleName]: titleText(page.properties?.[titleName]), ...(statusName === "" ? {} : { [statusName]: name }) },
        status_group: isRecord(status) && status.type === "status" && name !== null ? groups.get(name) ?? null : null,
        ...(page.in_trash === true || page.archived === true ? { gone: true } : {}),
      });
    }
    if (rows.length > 0) await writeFile(join(request.folder, "tracked.json"), JSON.stringify({ rows }));
  }

  return { calls: reader.calls, retries: reader.retries, waited_ms: Math.round(reader.waited), ms: reader.ms, queries: counts };
}
