import { BrainError } from "./errors.ts";
import type { Warning } from "./command.ts";
import { isRecord } from "./input.ts";
import { orphanOf, orphanWarning } from "./kept-orphans.ts";
import { ok, type Reader } from "./notion-read.ts";
import { isTaskWrite, notionValue, openWriteRecord, WRITABLE, type OpenWrite, type WriteRecord } from "./notion-write.ts";
import {
  heldPages, judgeAll, judgingOf, lookWindow, noteSending, orphaned, readSends, reconcile, recordInNotes, renderEntry, rowFromPage, sendingLine, settleable, settledLine, tasksMapping, tooSoonToResend, writeSends,
  bodyLines, waitingBodies, type WaitingBody,
  type Judging, type Rendered, type SendEntry, type TaskOutcome, type TaskRow,
} from "./task-sends.ts";
import type { Workspace } from "./workspace.ts";

export interface TaskSettled { key: string; write: string; outcome: TaskOutcome | "left"; page_id?: string | null; reason?: "RECENT" | "NOT_READ" }
export interface TaskItem { key: string; note: string; result: "written" | "waiting" | "orphaned" | "unknown" | "refused" | "dropped" | "unsure" | "left"; page_id?: string; write?: string; waiting?: string; code?: string; message?: string; status?: number | null }
export interface TasksReply { bodies: WaitingBody[]; settled: TaskSettled[]; items: TaskItem[]; records: Array<Record<string, unknown>>; warnings: Warning[] }

type Schema = Record<string, { type?: string }>;

const keyOf = (write: OpenWrite): string => String(write.sending?.key ?? "");

export async function settleTaskWrites(reader: Reader, workspace: Workspace, writes: WriteRecord, now: () => Date, sources: SourceCache): Promise<TaskSettled[]> {
  const settled: TaskSettled[] = [];
  const judgings: Judging[] = [];
  const open = new Map<string, OpenWrite>();
  for (const write of writes.open().filter(isTaskWrite)) {
    const when = settleable(write, now());
    if (when === "recent") { settled.push({ key: keyOf(write), write: write.write, outcome: "left", reason: "RECENT" }); continue; }
    if (when === "page") {
      await settledLine(writes, write, { outcome: "written", page_id: write.page_id! });
      settled.push({ key: keyOf(write), write: write.write, outcome: "written", page_id: write.page_id });
      continue;
    }
    const rows = await queryWindow(reader, sources, String(write.sending?.database_id ?? ""), String(write.sending?.at ?? write.at));
    if (rows === null) { settled.push({ key: keyOf(write), write: write.write, outcome: "left", reason: "NOT_READ" }); continue; }
    judgings.push(judgingOf(write, rows));
    open.set(write.write, write);
  }
  const judged = judgeAll(judgings, heldPages(workspace, writes));
  for (const judging of judgings) {
    const write = open.get(judging.write)!;
    const outcome = judged.get(judging.write)!;
    if (tooSoonToResend(judging, outcome, now())) { settled.push({ key: keyOf(write), write: write.write, outcome: "left", reason: "RECENT" }); continue; }
    await settledLine(writes, write, outcome);
    settled.push({ key: keyOf(write), write: write.write, outcome: outcome.outcome, ...(outcome.page_id === undefined ? {} : { page_id: outcome.page_id }) });
  }
  return settled;
}

export type SourceCache = Map<string, { source: string; schema: Schema } | null>;

async function sourceOf(reader: Reader, sources: SourceCache, databaseId: string): Promise<{ source: string; schema: Schema } | null> {
  if (sources.has(databaseId)) return sources.get(databaseId)!;
  let found: { source: string; schema: Schema } | null = null;
  if (databaseId !== "") {
    const database = await reader.request("GET", `/databases/${databaseId}`);
    const list = ok(database) ? (database.body as { data_sources?: unknown }).data_sources : undefined;
    const source = Array.isArray(list) && isRecord(list[0]) && typeof list[0].id === "string" ? list[0].id : "";
    if (source !== "") {
      const read = await reader.request("GET", `/data_sources/${source}`);
      const properties = ok(read) ? (read.body as { properties?: unknown }).properties : undefined;
      if (isRecord(properties)) found = { source, schema: properties as Schema };
    }
  }
  if (found !== null) sources.set(databaseId, found);
  return found;
}

async function queryWindow(reader: Reader, sources: SourceCache, databaseId: string, at: string): Promise<TaskRow[] | null> {
  const source = await sourceOf(reader, sources, databaseId);
  if (source === null) return null;
  const { created_from, created_to } = lookWindow(at);
  const filter = { and: [{ timestamp: "created_time", created_time: { on_or_after: created_from } }, { timestamp: "created_time", created_time: { on_or_before: created_to } }] };
  const rows: TaskRow[] = [];
  let cursor: string | undefined;
  for (;;) {
    const answer = await reader.request("POST", `/data_sources/${source.source}/query`, { page_size: 100, filter, ...(cursor === undefined ? {} : { start_cursor: cursor }) });
    if (!ok(answer)) return null;
    const body = answer.body as { results?: unknown; has_more?: unknown; next_cursor?: unknown };
    if (!Array.isArray(body.results)) return null;
    for (const page of body.results) {
      if (!isRecord(page) || page.in_trash === true || page.archived === true) continue;
      const row = rowFromPage(page);
      if (row !== null) rows.push(row);
    }
    if (body.has_more !== true) return rows;
    if (typeof body.next_cursor !== "string" || body.next_cursor === "") return null;
    cursor = body.next_cursor;
  }
}

function payloadOf(rendered: Rendered, schema: Schema): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, property] of Object.entries(rendered.properties)) {
    const column = schema[name]?.type;
    if (typeof column !== "string") continue;
    const allowed = property.type === "person_name" ? ["rich_text", "title"] : WRITABLE[property.type] ?? [];
    if (!allowed.includes(column)) continue;
    out[name] = notionValue(column, property.value);
  }
  return out;
}

export async function publishTasks(reader: Reader, root: string, workspace: Workspace, config: Record<string, unknown>, now: () => Date): Promise<TasksReply> {
  const writes = await openWriteRecord(root, now);
  const sources: SourceCache = new Map();
  const mapping = tasksMapping(config);
  const reply: TasksReply = { bodies: [], settled: [], items: [], records: [], warnings: [] };
  let entries = await readSends(root);
  const finish = async (): Promise<void> => {
    const done = reconcile(workspace, entries, writes);
    reply.records.push(...await recordInNotes(workspace, done.records, now()));
    entries = done.entries;
    await writeSends(root, entries);
  };
  try {
    reply.settled = await settleTaskWrites(reader, workspace, writes, now, sources);
  } finally {
    await finish();
  }
  const dropped = new Set<string>();
  try {
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index]!;
      const base = { key: entry.key, note: entry.note };
      if (entry.state === "unsure") { reply.items.push({ ...base, result: "unsure" }); continue; }
      if (entry.state === "sending") { reply.items.push({ ...base, result: "left", ...(entry.write === null ? {} : { write: entry.write }) }); continue; }
      const rendered = renderEntry(workspace, entry);
      if ("dropped" in rendered) { dropped.add(entry.key); reply.items.push({ ...base, result: "dropped", code: rendered.dropped.code, message: rendered.dropped.message }); continue; }
      if ("waiting" in rendered && rendered.waiting === "note" && orphaned(workspace, entry, now())) {
        reply.items.push({ ...base, result: "orphaned", waiting: "note" });
        reply.warnings.push(orphanWarning(orphanOf(entry)));
        continue;
      }
      if ("waiting" in rendered) { reply.items.push({ ...base, result: "waiting", waiting: rendered.waiting }); continue; }
      const source = await sourceOf(reader, sources, rendered.rendered.database_id);
      if (source === null) { reply.items.push({ ...base, result: "left" }); continue; }
      const write = await noteSending(root, entries, index, writes, sendingLine(rendered.rendered, mapping, entry.item), now());
      reply.items.push(await createOne(reader, writes, source.source, payloadOf(rendered.rendered, source.schema), base, write));
    }
  } finally {
    entries = entries.filter((entry) => !dropped.has(entry.key));
    await finish();
  }
  reply.bodies = waitingBodies(writes);
  return reply;
}

async function createOne(reader: Reader, writes: WriteRecord, source: string, properties: Record<string, unknown>, base: { key: string; note: string }, write: string): Promise<TaskItem> {
  let answer;
  try {
    answer = await reader.write("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties });
  } catch (error) {
    if (error instanceof BrainError && error.code === "NOTION_TOKEN_REFUSED") await writes.add({ write, event: "refused", page_id: null, status: 401, code: "unauthorized" });
    throw error;
  }
  if (answer === null || answer.status >= 500 || answer.status === 409) {
    await writes.add({ write, event: "unknown", page_id: null, status: answer?.status ?? null });
    return { ...base, result: "unknown", write, status: answer?.status ?? null };
  }
  if (answer.status < 200 || answer.status >= 300) {
    const code = isRecord(answer.body) && typeof answer.body.code === "string" ? answer.body.code : null;
    await writes.add({ write, event: "refused", page_id: null, status: answer.status, code });
    return { ...base, result: "refused", write, status: answer.status, ...(code === null ? {} : { code }) };
  }
  const page = isRecord(answer.body) && typeof answer.body.id === "string" ? answer.body.id : null;
  if (page === null) {
    await writes.add({ write, event: "unknown", page_id: null, status: answer.status });
    return { ...base, result: "unknown", write, status: answer.status };
  }
  await writes.add({ write, event: "written", page_id: page, status: answer.status });
  return { ...base, result: "written", page_id: page, write };
}

export function taskLines(reply: TasksReply): string {
  const lines: string[] = [];
  for (const settled of reply.settled) if (settled.outcome === "left") lines.push(`${settled.key}: a task not confirmed is left for the next run (${settled.reason === "RECENT" ? "sent less than 10 minutes ago" : "Notion couldn't be read"})`);
  for (const item of reply.items) {
    if (item.result === "written") continue;
    if (item.result === "unsure") lines.push(`${item.note}: a task may be in Notion under another title; it is asked in your next session, and nothing is made until then`);
    else if (item.result === "dropped") lines.push(`${item.note}: a kept task is no longer wanted (${item.code}): ${item.message}`);
    else if (item.result === "orphaned") lines.push(`${item.note}: a task kept over a day ago waits for a note that isn't in the brain; it is asked in your next session (brain sync sends --drop ${item.key})`);
    else if (item.result === "waiting") lines.push(`${item.note}: a task waits for ${item.waiting === "note" ? "its note" : "its links to be published"}`);
    else lines.push(`${item.note}: a task ${item.result}${item.status === undefined || item.status === null ? "" : ` (${item.status})`}`);
  }
  lines.push(...bodyLines(reply.bodies));
  return lines.map((line) => `${line}\n`).join("");
}
