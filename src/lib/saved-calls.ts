import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

import { isRecord } from "./input.ts";
import type { NotionAnswer, NotionSend, ReadTiming } from "./notion-read.ts";
import { formatTimestamp } from "./time.ts";
import { canonical } from "./weekly-state.ts";

const PAGE_SIZES = [100, 25, 5, 1] as const;
const ASKED_AT_MOST = 3;
const WEEKLY_REPLY_TOKENS = "1000000";
const ASKED = "asked.json";
const SHOWN_WHOLE_ROWS = 2;
const WRITES = /^API-(?:post-page|patch-page|patch-block-children|update-a-block|delete-a-block|update-page-markdown)$/;
const SHORTENED = /^API-(?:query-data-source|post-search|retrieve-a-data-source|retrieve-a-database)$/;

export interface NotionToolCall { tool: string; input: Record<string, unknown> }
interface CallRecord { run: string; tool: string; input: Record<string, unknown>; bytes: number | null; too_large: boolean }
interface SavedReply { status: number; body: Record<string, unknown>; modified: Date }
interface SavedCall { replies: SavedReply[]; tooLargeAt: number | null }

export const callsOf = (replies: string): string => join(dirname(replies), "calls");

const refused = (body: Record<string, unknown>): boolean => body.object === "error" || body.object === undefined;
const notFound = (body: Record<string, unknown>): boolean => body.object === "error" && body.code === "object_not_found";

export const isWrite = (tool: string): boolean => WRITES.test(tool);

export function shortReply(tool: string, text: string, path: string, asked: boolean): string | null {
  const write = isWrite(tool);
  if (!asked && !write && !SHORTENED.test(tool)) return null;
  const body = objectIn(text);
  if (body === null || refused(body)) return null;
  if (!asked && !write && Array.isArray(body.results) && body.results.length <= SHOWN_WHOLE_ROWS && body.has_more !== true) return null;
  const facts = body.object === "list" && Array.isArray(body.results)
    ? { rows: body.results.length, has_more: body.has_more === true, next_cursor: body.next_cursor ?? null }
    : { id: body.id, ...(Array.isArray(body.data_sources) ? { data_sources: body.data_sources.filter(isRecord).map((source) => source.id) } : {}), ...(body.truncated === true ? { truncated: true } : {}), ...(Array.isArray(body.unknown_block_ids) && body.unknown_block_ids.length > 0 ? { unknown_block_ids: body.unknown_block_ids } : {}) };
  const short = JSON.stringify({ object: body.object, ...facts, saved_whole_in: path });
  return (asked || write) && short.length >= text.length ? null : short;
}

export async function programAsked(replies: string, call: NotionToolCall, run: string): Promise<boolean> {
  const folder = callsOf(replies);
  const key = keyOf(call);
  const asked = objectIn(await readFile(join(folder, ASKED), "utf8").catch(() => "")) ?? {};
  if (!Object.keys(asked).some((name) => name.slice(0, name.lastIndexOf(" ")) === key)) return false;
  for (const name of (await readdir(folder).catch(() => [])).filter((entry) => entry !== ASKED && entry.endsWith(".json"))) {
    const record = objectIn(await readFile(join(folder, name), "utf8").catch(() => "")) as CallRecord | null;
    if (record?.run === run && !record.too_large && typeof record.tool === "string" && isRecord(record.input) && keyOf({ tool: record.tool, input: record.input }) === key) return false;
  }
  return true;
}

export async function recordCall(replies: string, call: NotionToolCall, run: string, saved: { path: string; bytes: number } | null): Promise<boolean> {
  const folder = callsOf(replies);
  const record: CallRecord = { run, ...call, bytes: saved?.bytes ?? null, too_large: saved === null };
  const name = saved === null ? `large-${process.pid}-${process.hrtime.bigint()}.json` : `${basename(saved.path).replace(/\.[a-z]+$/, "")}.json`;
  try {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeFile(join(folder, name), JSON.stringify(record), { flag: "wx", mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

function objectIn(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

function keyOf({ tool, input }: NotionToolCall): string {
  const { page_size: _size, filter_properties: asked, ...rest } = Object.fromEntries(Object.entries(input).filter(([name, value]) => value !== null && value !== undefined && name !== "Notion-Version").map(([name, value]) => [name, typeof value === "string" && /^\s*[[{]/.test(value) ? jsonOr(value) : value]));
  return canonical({ tool, ...rest, ...(asked === undefined ? {} : { filter_properties: (Array.isArray(asked) ? asked : [asked]).map(String).sort() }) });
}

function jsonOr(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function toolCall(method: string, path: string, body: unknown): NotionToolCall | null {
  const [route, query = ""] = path.split("?");
  const [, kind, id, rest] = /^\/([a-z_]+)(?:\/([^/]+))?(?:\/([a-z]+))?$/.exec(route!) ?? [];
  const given = isRecord(body) ? body : {};
  const asked = new URLSearchParams(query);
  if (method === "GET" && kind === "databases") return { tool: "API-retrieve-a-database", input: { database_id: id } };
  if (method === "GET" && kind === "data_sources") return { tool: "API-retrieve-a-data-source", input: { data_source_id: id } };
  if (method === "GET" && kind === "pages") return { tool: "API-retrieve-a-page", input: { page_id: id } };
  if (method === "GET" && kind === "blocks" && rest === undefined) return { tool: "API-retrieve-a-block", input: { block_id: id } };
  if (method === "GET" && kind === "blocks") return { tool: "API-get-block-children", input: { block_id: id, page_size: 100 } };
  if (method === "POST" && kind === "search") return { tool: "API-post-search", input: given };
  if (method !== "POST" || kind !== "data_sources" || rest !== "query") return null;
  const properties = asked.getAll("filter_properties");
  return { tool: "API-query-data-source", input: { data_source_id: id, ...(properties.length === 0 ? {} : { filter_properties: properties }), ...given } };
}

const EXPECTED: Readonly<Record<string, string>> = {
  "API-retrieve-a-database": "database", "API-retrieve-a-data-source": "data_source", "API-retrieve-a-page": "page", "API-retrieve-a-block": "block",
  "API-get-block-children": "list", "API-post-search": "list", "API-query-data-source": "list",
};
const compact = (id: unknown): string => String(id ?? "").replaceAll("-", "").toLowerCase();

function whole({ tool, input }: NotionToolCall, body: Record<string, unknown>): boolean {
  if (body.object !== EXPECTED[tool]) return false;
  if (body.object !== "list") return typeof body.id === "string" && Object.values(input).some((id) => compact(id) === compact(body.id));
  if (!Array.isArray(body.results) || !body.results.every(isRecord) || typeof body.has_more !== "boolean") return false;
  if (body.has_more && (typeof body.next_cursor !== "string" || body.next_cursor === "")) return false;
  if (tool !== "API-query-data-source") return true;
  return body.results.every((page) => typeof page.id === "string" && (!isRecord(page.parent) || typeof page.parent.data_source_id !== "string" || compact(page.parent.data_source_id) === compact(input.data_source_id)));
}

async function readCalls(replies: string, run: string): Promise<{ calls: Map<string, SavedCall>; saved: number }> {
  const folder = callsOf(replies);
  const names = (await readdir(folder).catch(() => [])).filter((name) => name !== ASKED && name.endsWith(".json")).sort();
  const calls = new Map<string, SavedCall>();
  let saved = 0;
  for (const name of names) {
    const record = objectIn(await readFile(join(folder, name), "utf8").catch(() => "")) as CallRecord | null;
    if (record === null || record.run !== run || typeof record.tool !== "string" || !isRecord(record.input)) continue;
    const call = { tool: record.tool, input: record.input };
    const entry = calls.get(keyOf(call)) ?? { replies: [], tooLargeAt: null };
    calls.set(keyOf(call), entry);
    if (record.too_large) {
      const size = typeof record.input.page_size === "number" ? record.input.page_size : PAGE_SIZES[0];
      entry.tooLargeAt = Math.min(entry.tooLargeAt ?? Infinity, size);
      continue;
    }
    const path = join(replies, name);
    const text = await readFile(path, "utf8").catch(() => "");
    const body = objectIn(text);
    if (Buffer.byteLength(text, "utf8") !== record.bytes || body === null || !(whole(call, body) || notFound(body))) continue;
    saved += 1;
    entry.replies.push({ status: notFound(body) ? 404 : 200, body, modified: (await stat(path)).mtime });
  }
  return { calls, saved };
}

const NO_WAIT: ReadTiming = { sleep: async () => undefined, clock: () => 0, interval: 0, timeout: 60_000, backoff: [], patience: 0 };

class CallNeeded extends Error {}

export class SavedReplies {
  readonly timing = NO_WAIT;
  readonly needed = new Map<string, NotionToolCall>();
  readonly unanswered = new Map<string, NotionToolCall>();
  oldest: Date | null = null;
  private readonly replies: string;
  private readonly calls: Map<string, SavedCall>;
  private readonly asked: Record<string, number>;
  readonly saved: number;

  private constructor(replies: string, calls: Map<string, SavedCall>, saved: number, asked: Record<string, number>) {
    this.replies = replies;
    this.calls = calls;
    this.saved = saved;
    this.asked = asked;
  }

  static async open(replies: string, run: string): Promise<SavedReplies> {
    const { calls, saved } = await readCalls(replies, run);
    const asked = objectIn(await readFile(join(callsOf(replies), ASKED), "utf8").catch(() => "")) ?? {};
    return new SavedReplies(replies, calls, saved, Object.fromEntries(Object.entries(asked).filter((entry): entry is [string, number] => typeof entry[1] === "number")));
  }

  readonly send: NotionSend = async (method, path, body): Promise<NotionAnswer> => {
    const call = toolCall(method, path, body);
    if (call === null) throw new Error(`no Notion tool answers ${method} ${path}`);
    const key = keyOf(call);
    const known = this.calls.get(key);
    const reply = known?.replies.at(-1);
    if (reply !== undefined) {
      if (this.oldest === null || reply.modified < this.oldest) this.oldest = reply.modified;
      return { status: reply.status, headers: {}, body: reply.body };
    }
    const tooLargeAt = known?.tooLargeAt ?? null;
    const size = tooLargeAt === null ? undefined : PAGE_SIZES.find((candidate) => candidate < tooLargeAt);
    if ((tooLargeAt !== null && (size === undefined || call.input.page_size === undefined)) || (this.asked[`${key} ${size ?? ""}`] ?? 0) >= ASKED_AT_MOST) {
      this.unanswered.set(key, call);
      return { status: 0, headers: {}, body: null };
    }
    this.needed.set(key, size === undefined ? call : { ...call, input: { ...call.input, page_size: size } });
    throw new CallNeeded();
  };

  async ask(): Promise<NotionToolCall[]> {
    const calls = [...this.needed.entries()];
    if (calls.length === 0) return [];
    const asked = { ...this.asked };
    for (const [key, call] of calls) {
      const tooLargeAt = this.calls.get(key)?.tooLargeAt ?? null;
      const counted = `${key} ${tooLargeAt === null ? "" : call.input.page_size}`;
      asked[counted] = (asked[counted] ?? 0) + 1;
    }
    await mkdir(callsOf(this.replies), { recursive: true, mode: 0o700 });
    await writeFile(join(callsOf(this.replies), ASKED), JSON.stringify(asked), { mode: 0o600 });
    return calls.map(([, call]) => ({ tool: call.tool, input: call.input }));
  }
}

export interface RunReplies { replies: string; run: string; files: string }

export function repliesOfRun(env: NodeJS.ProcessEnv): RunReplies | null {
  const { UB_RUN_JOB: job, UB_RUN_ID: run, UB_RUN_FOLDER: files, UB_RUN_REPLIES: replies } = env;
  return job !== "weekly-review" || !run || !files || !replies ? null : { files, replies, run };
}

export function savingEnvironment(replies: string): NodeJS.ProcessEnv {
  return { UB_RUN_REPLIES: replies, MAX_MCP_OUTPUT_TOKENS: WEEKLY_REPLY_TOKENS };
}

export const firstReadAt = (saved: SavedReplies, now: Date): string => formatTimestamp(saved.oldest ?? now);
