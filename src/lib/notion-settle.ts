import { isRecord } from "./input.ts";
import { ok, type Reader } from "./notion-read.ts";
import { isTaskWrite, openWriteRecord, readValue, sameField, type OpenWrite } from "./notion-write.ts";

export type Placement = "sent" | "before" | "other" | "absent" | "unreadable";
export type Outcome = "written" | "not-written" | "part-written" | "edited" | "unclear" | "gone" | "duplicate";

export interface SettledWrite {
  write: string;
  id: string;
  database: string;
  page_id: string | null;
  outcome: Outcome;
  fields: Partial<Record<Placement, string[]>>;
}

export interface LeftWrite { write: string; id: string; result: "left"; reason: "RECENT" | "NOT_READ" | "NO_DATABASE" }

export interface SettleRecord { id: string; notion: string | null; published: Record<string, unknown> }

export interface Settlement { settled: Array<SettledWrite | LeftWrite>; records: SettleRecord[] }

export interface SettleRequest {
  root: string;
  now: () => Date;
  databaseIdOf: (database: string) => string | null;
}

const RECENT_MS = 10 * 60_000;
const BRAIN_OWNED = "Last Synced";
const PLACEMENTS: readonly Placement[] = ["sent", "before", "other", "absent", "unreadable"];
const UNSURE: ReadonlySet<Outcome> = new Set(["edited", "unclear", "duplicate"]);

interface SentField { before?: unknown; sent: unknown }

function oldEnough(at: unknown, now: Date): boolean {
  const age = now.getTime() - (typeof at === "string" ? Date.parse(at) : Number.NaN);
  return age >= RECENT_MS;
}

export const unsureSettlement = (entry: SettledWrite | LeftWrite): boolean => "result" in entry || UNSURE.has(entry.outcome);

function sentFields(sending: Record<string, unknown>): Record<string, SentField> {
  const fields = isRecord(sending.fields) ? sending.fields : {};
  const out: Record<string, SentField> = {};
  for (const [name, field] of Object.entries(fields)) if (isRecord(field)) out[name] = field as unknown as SentField;
  return out;
}

function place(database: string, name: string, field: SentField, properties: Record<string, unknown>): { now: unknown; is: Placement } {
  if (!Object.hasOwn(properties, name)) return { now: null, is: "absent" };
  const now = readValue(properties[name]);
  if (now === undefined) return { now: null, is: "unreadable" };
  if (sameField(database, name, now, field.sent, true)) return { now, is: "sent" };
  if ("before" in field && sameField(database, name, now, field.before)) return { now, is: "before" };
  return { now, is: "other" };
}

function outcomeOf(placed: Record<string, { is: Placement }>): Outcome {
  const judged = Object.entries(placed).filter(([name]) => name !== BRAIN_OWNED);
  const kinds = new Set((judged.length > 0 ? judged : Object.entries(placed)).map(([, field]) => field.is));
  if (kinds.has("other")) return "edited";
  if (kinds.has("absent") || kinds.has("unreadable")) return "unclear";
  if (!kinds.has("before")) return "written";
  if (!kinds.has("sent")) return "not-written";
  return "part-written";
}

function grouped(placed: Record<string, { is: Placement }>): Partial<Record<Placement, string[]>> {
  const out: Partial<Record<Placement, string[]>> = {};
  for (const kind of PLACEMENTS) {
    const names = Object.entries(placed).filter(([, field]) => field.is === kind).map(([name]) => name);
    if (names.length > 0) out[kind] = names;
  }
  return out;
}

function provenPublished(sending: Record<string, unknown>, placed: Record<string, { is: Placement }>, outcome: Outcome): Record<string, unknown> {
  const fields = sentFields(sending);
  const published = isRecord(sending.published) ? sending.published : Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.sent]));
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(published)) {
    const field = placed[key];
    if (field === undefined ? outcome === "written" : field.is === "sent") out[key] = value;
  }
  return out;
}

export async function settleWrites(reader: Reader, request: SettleRequest, settled: Settlement): Promise<void> {
  const record = await openWriteRecord(request.root, request.now);
  const sources = new Map<string, { source: string; brainId: string } | null>();

  async function sourceOf(databaseId: string): Promise<{ source: string; brainId: string } | null> {
    if (sources.has(databaseId)) return sources.get(databaseId)!;
    let found: { source: string; brainId: string } | null = null;
    const database = await reader.request("GET", `/databases/${databaseId}`);
    const list = ok(database) ? (database.body as { data_sources?: unknown }).data_sources : undefined;
    const source = Array.isArray(list) && isRecord(list[0]) && typeof list[0].id === "string" ? list[0].id : "";
    if (source !== "") {
      const read = await reader.request("GET", `/data_sources/${source}`);
      const properties = ok(read) ? (read.body as { properties?: unknown }).properties : undefined;
      const brainId = isRecord(properties) && isRecord(properties["Brain ID"]) ? properties["Brain ID"].type : undefined;
      if (brainId === "rich_text" || brainId === "title") found = { source, brainId };
    }
    sources.set(databaseId, found);
    return found;
  }

  for (const open of record.open().filter((entry) => !isTaskWrite(entry))) {
    const left = (reason: LeftWrite["reason"]): void => { settled.settled.push({ write: open.write, id: open.note, result: "left", reason }); };
    const sending = open.sending;
    if (sending === null) { left("NOT_READ"); continue; }
    if (open.event === "sending" && !oldEnough(open.at, request.now())) { left("RECENT"); continue; }
    const done = await settleOne(open, sending);
    if (typeof done === "string") { left(done); continue; }
    const { outcome, pageId, placed } = done;
    await record.add({ write: open.write, event: "settled", page_id: pageId, outcome, fields: placed });
    const database = String(sending.database ?? "");
    settled.settled.push({ write: open.write, id: open.note, database, page_id: pageId, outcome, fields: grouped(placed) });
    const create = sending.action === "create";
    const recordable = create ? outcome === "written" : ["written", "part-written", "edited", "unclear"].includes(outcome);
    const published = recordable ? provenPublished(sending, placed, outcome) : {};
    if (recordable && Object.keys(published).length > 0) settled.records.push({ id: open.note, notion: pageId, published });
  }

  async function settleOne(open: OpenWrite, sending: Record<string, unknown>): Promise<{ outcome: Outcome; pageId: string | null; placed: Record<string, { now: unknown; is: Placement }> } | LeftWrite["reason"]> {
    const database = String(sending.database ?? "");
    const fields = sentFields(sending);
    if (open.page_id === null) {
      const databaseId = typeof sending.database_id === "string" ? sending.database_id : request.databaseIdOf(database);
      if (databaseId === null) return "NO_DATABASE";
      const source = await sourceOf(databaseId);
      if (source === null) return "NOT_READ";
      const look = await reader.request("POST", `/data_sources/${source.source}/query`, { page_size: 10, filter: { property: "Brain ID", [source.brainId]: { equals: open.note } } });
      if (!ok(look) || !Array.isArray((look.body as { results?: unknown }).results) || (look.body as { has_more?: unknown }).has_more === true) return "NOT_READ";
      const pages = ((look.body as { results: unknown[] }).results).filter((page): page is Record<string, unknown> => isRecord(page) && page.in_trash !== true && page.archived !== true);
      if (pages.length === 0 && !oldEnough(sending.at, request.now())) return "RECENT";
      if (pages.length === 0) return { outcome: "not-written", pageId: null, placed: Object.fromEntries(Object.keys(fields).map((name) => [name, { now: null, is: "before" as const }])) };
      if (pages.length > 1) return { outcome: "duplicate", pageId: null, placed: {} };
      const page = pages[0]!;
      const placed = placeAll(database, fields, isRecord(page.properties) ? page.properties : {});
      return { outcome: outcomeOf(placed), pageId: String(page.id), placed };
    }
    const answer = await reader.request("GET", `/pages/${open.page_id}`);
    const code = answer !== null && isRecord(answer.body) ? answer.body.code : undefined;
    if (answer !== null && (answer.status === 404 || (answer.status === 400 && code === "object_not_found"))) return { outcome: "gone", pageId: open.page_id, placed: {} };
    if (!ok(answer)) return "NOT_READ";
    const page = answer.body as Record<string, unknown>;
    if (page.in_trash === true || page.archived === true) return { outcome: "gone", pageId: open.page_id, placed: {} };
    const placed = placeAll(database, fields, isRecord(page.properties) ? page.properties : {});
    return { outcome: outcomeOf(placed), pageId: open.page_id, placed };
  }
}

function placeAll(database: string, fields: Record<string, SentField>, properties: Record<string, unknown>): Record<string, { now: unknown; is: Placement }> {
  return Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, place(database, name, field, properties)]));
}

export function settledLines(settled: ReadonlyArray<SettledWrite | LeftWrite>): string {
  const lines: string[] = [];
  for (const entry of settled) {
    if ("result" in entry) { lines.push(entry.reason === "NO_DATABASE" ? `${entry.id}: needs you: a page made for it may be in Notion, but its database is no longer in brain.json, so it can't be looked up; set the database again` : `${entry.id}: a write not confirmed is left for the next run (${entry.reason === "RECENT" ? "sent less than 10 minutes ago" : "Notion couldn't be read"})`); continue; }
    if (entry.outcome === "written" || entry.outcome === "not-written" || entry.outcome === "part-written") continue;
    const named = [...(entry.fields.other ?? []).map((name) => `${name} is yours`), ...(entry.fields.absent ?? []).map((name) => `${name} is absent`), ...(entry.fields.unreadable ?? []).map((name) => `${name} can't be read whole`)];
    lines.push(`${entry.id}: a write not confirmed was read back: ${entry.outcome}${named.length > 0 ? `, ${named.join(", ")}, kept` : ""}`);
  }
  return lines.map((line) => `${line}\n`).join("");
}

