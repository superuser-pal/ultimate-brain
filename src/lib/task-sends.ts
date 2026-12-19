import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { ensureIgnored } from "../commands/schedule.ts";
import { BrainError } from "./errors.ts";
import { atomicWriteFile } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { isOrphan, SENDS_FILE } from "./kept-orphans.ts";
import { isTaskWrite, newWrite, readValue, type OpenWrite, type WriteRecord } from "./notion-write.ts";
import { RUNS_DIR } from "./run-log.ts";
import { record, renderQuestionTask, renderTasks } from "./sync.ts";
import { formatTimestamp } from "./time.ts";
import type { Workspace } from "./workspace.ts";

export const SENDS_PATH = SENDS_FILE;
const RECENT_MS = 10 * 60_000;
const WINDOW_MS = 10 * 60_000;
const DROPPED_CODES = new Set(["INPUT_INVALID", "UNKNOWN_ID"]);

export type Form = "meeting" | "source" | "question";
export type SendState = "ready" | "sending" | "unsure";
export interface Candidate { page_id: string; title: string | null }

export interface SendEntry {
  key: string;
  note: string;
  form: Form;
  asked: boolean;
  item: Record<string, unknown>;
  state: SendState;
  write: string | null;
  at: string | null;
  kept?: string;
  candidates?: Candidate[];
}

export interface TaskRow { page_id: string; created_time: string; properties: Record<string, unknown> }
export type TaskOutcome = "written" | "not-written" | "unsure";
export interface Judged { outcome: TaskOutcome; page_id?: string; candidates?: Candidate[] }

export interface Rendered { database_id: string; properties: Record<string, { type: string; value: unknown }>; pending_relations: unknown[] }
export type RenderedEntry = { rendered: Rendered } | { waiting: "note" } | { waiting: "relations"; pending_relations: unknown[] } | { dropped: { code: string; message: string } };

const compact = (id: string): string => id.replaceAll("-", "").toLowerCase();

export async function readSends(root: string): Promise<SendEntry[]> {
  let text: string;
  try {
    text = await readFile(join(root, SENDS_PATH), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw new BrainError("INPUT_UNREADABLE", `${SENDS_PATH} can't be read: nothing was changed`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BrainError("INPUT_UNREADABLE", `${SENDS_PATH} is not JSON: nothing was changed`);
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.sends) || !parsed.sends.every(validEntry)) throw new BrainError("INPUT_UNREADABLE", `${SENDS_PATH} is not a send list: nothing was changed`);
  return parsed.sends as SendEntry[];
}

function validEntry(entry: unknown): boolean {
  return isRecord(entry) && typeof entry.key === "string" && typeof entry.note === "string" && ["meeting", "source", "question"].includes(String(entry.form))
    && typeof entry.asked === "boolean" && isRecord(entry.item) && ["ready", "sending", "unsure"].includes(String(entry.state))
    && (entry.write === null || typeof entry.write === "string") && (entry.at === null || typeof entry.at === "string") && (entry.kept === undefined || typeof entry.kept === "string");
}

export async function writeSends(root: string, entries: readonly SendEntry[]): Promise<void> {
  await ensureIgnored(root, `${RUNS_DIR}/`);
  await mkdir(join(root, RUNS_DIR), { recursive: true });
  await atomicWriteFile(root, SENDS_PATH, `${JSON.stringify({ version: 1, sends: entries }, null, 2)}\n`);
}

export function keepEntries(existing: readonly SendEntry[], note: string, form: Form, asked: boolean, items: readonly unknown[], now: Date): { entries: SendEntry[]; kept: string[] } {
  const open = existing.filter((entry) => entry.note === note && entry.state !== "ready").map((entry) => entry.key);
  if (open.length > 0) throw new BrainError("INPUT_NOT_SETTLED", `${note} has tasks still being sent or waiting for your answer (${open.join(", ")}): settle them first, then keep its tasks again`, { id: note, keys: open });
  const kept = items.map((item, index) => ({ key: `task/${note}/${index + 1}`, note, form, asked, item: item as Record<string, unknown>, state: "ready" as const, write: null, at: null, kept: now.toISOString() }));
  return { entries: [...existing.filter((entry) => entry.note !== note), ...kept], kept: kept.map((entry) => entry.key) };
}

export function renderEntry(workspace: Workspace, entry: SendEntry): RenderedEntry {
  if (workspace.get(entry.note) === undefined) return { waiting: "note" };
  let rendered: Rendered;
  try {
    const payloads = entry.form === "question" ? renderQuestionTask(workspace, entry.note, { items: [entry.item] }) : renderTasks(workspace, entry.note, { items: [entry.item] }, entry.asked);
    rendered = payloads.items[0] as unknown as Rendered;
  } catch (error) {
    if (error instanceof BrainError && DROPPED_CODES.has(error.code)) return { dropped: { code: error.code, message: error.message } };
    throw error;
  }
  if (Array.isArray(rendered.pending_relations) && rendered.pending_relations.length > 0) return { waiting: "relations", pending_relations: rendered.pending_relations };
  return { rendered };
}

export function taskTitle(rendered: Rendered, titleName: string): string {
  const value = rendered.properties[titleName]?.value;
  return typeof value === "string" ? value : "";
}

export function backlinkOf(rendered: Rendered, config: TasksMapping): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of ["brain_id", "meeting", "meeting_url", "source"]) {
    const name = config.properties[key];
    if (typeof name !== "string" || name === "" || rendered.properties[name] === undefined) continue;
    out[name] = rendered.properties[name]!.value;
  }
  return out;
}

export interface TasksMapping { database: string; properties: Record<string, string> }

export function tasksMapping(config: Record<string, unknown>): TasksMapping {
  const tasks = (config.notion as { tasks?: { database?: unknown; properties?: unknown } } | undefined)?.tasks;
  const properties = isRecord(tasks?.properties) ? Object.fromEntries(Object.entries(tasks.properties).filter(([, value]) => typeof value === "string")) as Record<string, string> : {};
  return { database: typeof tasks?.database === "string" ? tasks.database : "", properties };
}

export function heldPages(workspace: Workspace, writes: WriteRecord): Set<string> {
  const held = new Set<string>();
  const add = (value: unknown): void => { if (typeof value === "string" && value !== "") held.add(compact(value)); };
  for (const note of workspace.notes) {
    const a = note.attributes;
    if (Array.isArray(a.tasks)) for (const page of a.tasks) add(page);
    if (isRecord(a.task_items)) for (const page of Object.values(a.task_items)) add(page);
    add(a.task);
  }
  for (const entry of writes.all()) {
    const confirmed = confirmedPage(entry);
    if (confirmed !== null) add(confirmed);
  }
  return held;
}

export function confirmedPage(entry: OpenWrite): string | null {
  const last = entry.last;
  if (last.event === "body-written" && typeof last.page_id === "string") return last.page_id;
  if ((last.event === "written" || last.event === "found") && typeof entry.page_id === "string") return entry.page_id;
  if (last.event === "settled" && last.outcome === "written" && typeof last.page_id === "string") return last.page_id;
  if (last.event === "answered" && last.answer === "yes" && typeof last.page_id === "string") return last.page_id;
  return null;
}

export function lookWindow(at: string): { created_from: string; created_to: string } {
  const sent = Date.parse(at);
  const from = Math.floor(sent / 60_000) * 60_000;
  return { created_from: formatTimestamp(new Date(from)), created_to: formatTimestamp(new Date(sent + WINDOW_MS)) };
}

export function inWindow(row: TaskRow, at: string): boolean {
  const { created_from, created_to } = lookWindow(at);
  const created = Date.parse(row.created_time);
  return Number.isFinite(created) && created >= Date.parse(created_from) && created <= Date.parse(created_to);
}

function oldEnough(at: string, now: Date): boolean {
  return now.getTime() - Date.parse(at) >= RECENT_MS;
}

export function tooSoonToResend(judging: Judging, judged: Judged, now: Date): boolean {
  return judged.outcome === "not-written" && !oldEnough(judging.at, now);
}

export function orphaned(workspace: Workspace, entry: SendEntry, now: Date): boolean {
  return isOrphan(entry, workspace.get(entry.note) !== undefined, now);
}

export function settleable(entry: OpenWrite, now: Date): "now" | "recent" | "page" {
  if (entry.last.event === "unknown" && typeof entry.page_id === "string") return "page";
  if (!Number.isFinite(Date.parse(String(entry.sending?.at ?? entry.at)))) return "recent";
  if (entry.last.event === "sending" && !oldEnough(entry.at, now)) return "recent";
  return "now";
}

type Match = "yes" | "maybe" | "no";

function backlinkMatch(row: TaskRow, backlink: Record<string, unknown>): Match {
  let maybe = false;
  for (const [name, sent] of Object.entries(backlink)) {
    if (!Object.hasOwn(row.properties, name) || row.properties[name] === undefined) { maybe = true; continue; }
    const held = row.properties[name];
    if (Array.isArray(sent)) {
      const pages = Array.isArray(held) ? held.map((page) => compact(String(page))) : [];
      if (sent.some((page) => pages.includes(compact(String(page))))) return "yes";
    } else if (typeof sent === "string" && typeof held === "string" && held.trim() === sent.trim() && sent.trim() !== "") return "yes";
  }
  return maybe ? "maybe" : "no";
}

function hasBacklink(backlink: Record<string, unknown>): boolean {
  return Object.values(backlink).some((value) => (typeof value === "string" && value.trim() !== "") || (Array.isArray(value) && value.length > 0));
}

function titleOf(row: TaskRow, titleName: string): string | null {
  const value = row.properties[titleName];
  return typeof value === "string" ? value : null;
}

export interface Judging { write: string; at: string; title: string; titleName: string; backlink: Record<string, unknown>; rows: TaskRow[] }

export function judgeAll(judgings: readonly Judging[], held: Set<string>): Map<string, Judged> {
  const out = new Map<string, Judged>();
  const free = (judging: Judging): TaskRow[] => judging.rows.filter((row) => !held.has(compact(row.page_id)) && inWindow(row, judging.at));
  const exact = (judging: Judging): TaskRow[] => free(judging).filter((row) => backlinkMatch(row, judging.backlink) === "yes" && (titleOf(row, judging.titleName) ?? "").trim() === judging.title.trim());
  for (const judging of judgings) {
    const found = exact(judging);
    if (found.length !== 1) continue;
    out.set(judging.write, { outcome: "written", page_id: found[0]!.page_id });
    held.add(compact(found[0]!.page_id));
  }
  for (const judging of judgings) {
    if (out.has(judging.write)) continue;
    if (!hasBacklink(judging.backlink)) {
      const titled = free(judging).filter((row) => (titleOf(row, judging.titleName) ?? "").trim() === judging.title.trim());
      out.set(judging.write, { outcome: "unsure", candidates: titled.map((row) => ({ page_id: row.page_id, title: titleOf(row, judging.titleName) })) });
      continue;
    }
    const same = exact(judging);
    const linked = same.length > 1 ? same : free(judging).filter((row) => backlinkMatch(row, judging.backlink) !== "no");
    if (linked.length === 0) { out.set(judging.write, { outcome: "not-written" }); continue; }
    out.set(judging.write, { outcome: "unsure", candidates: linked.map((row) => ({ page_id: row.page_id, title: titleOf(row, judging.titleName) })) });
  }
  return out;
}

export function rowFromPage(page: Record<string, unknown>): TaskRow | null {
  if (typeof page.id !== "string" || typeof page.created_time !== "string") return null;
  const properties: Record<string, unknown> = {};
  if (isRecord(page.properties)) for (const [name, property] of Object.entries(page.properties)) {
    const value = readValue(property);
    if (value !== undefined) properties[name] = value;
  }
  return { page_id: page.id, created_time: page.created_time, properties };
}

export function parseRows(value: unknown, at: string): { complete: boolean; rows: TaskRow[] } {
  if (!isRecord(value) || !Array.isArray(value.rows)) throw new BrainError("INPUT_INVALID", "--rows must be { complete, rows: [ { page_id, created_time, properties } ] }");
  const rows = value.rows.map((row, index) => {
    if (!isRecord(row) || typeof row.page_id !== "string" || typeof row.created_time !== "string" || !isRecord(row.properties)) throw new BrainError("INPUT_INVALID", `rows/${index} is not { page_id, created_time, properties }`, [{ pointer: `/rows/${index}`, message: "must be { page_id, created_time, properties }" }]);
    const taskRow: TaskRow = { page_id: row.page_id, created_time: row.created_time, properties: row.properties };
    if (!inWindow(taskRow, at)) throw new BrainError("INPUT_INVALID", `rows/${index} was created outside the window ${lookWindow(at).created_from} to ${lookWindow(at).created_to}`, [{ pointer: `/rows/${index}/created_time`, message: "is outside the window" }]);
    return taskRow;
  });
  return { complete: value.complete === true, rows };
}

export function noteRecord(workspace: Workspace, entry: { note: string; form?: Form; item?: Record<string, unknown> }, page: string): Record<string, unknown> {
  const note = workspace.get(entry.note);
  if (note?.type === "question") return { id: entry.note, task: page };
  const out: Record<string, unknown> = { id: entry.note, tasks: [page] };
  const item = entry.item ?? {};
  const itemKey = typeof item.item === "string" ? item.item : typeof item.follow_up === "string" ? item.follow_up : undefined;
  if (itemKey !== undefined && note?.type === "source") out.task_items = { [itemKey]: page };
  return out;
}

export interface Reconciled { entries: SendEntry[]; records: Array<Record<string, unknown>>; removed: Array<{ key: string; page_id: string }>; }

export function reconcile(workspace: Workspace, entries: readonly SendEntry[], writes: WriteRecord): Reconciled {
  const records: Array<Record<string, unknown>> = [];
  const removed: Array<{ key: string; page_id: string }> = [];
  const kept: SendEntry[] = [];
  const byKey = new Map(entries.map((entry) => [entry.key, entry]));
  for (const write of writes.all()) {
    const key = write.sending?.key;
    if (typeof key !== "string" || byKey.has(key)) continue;
    const page = confirmedPage(write);
    if (page !== null && !recordedAlready(workspace, write.note, page)) records.push(noteRecord(workspace, { note: write.note }, page));
  }
  for (const entry of entries) {
    if (entry.state === "ready" || entry.write === null) { kept.push(entry); continue; }
    const write = writes.get(entry.write);
    if (write === undefined) { kept.push({ ...entry, state: "ready", write: null, at: null }); continue; }
    const page = confirmedPage(write);
    if (page !== null) {
      if (!recordedAlready(workspace, entry.note, page)) records.push(noteRecord(workspace, entry, page));
      removed.push({ key: entry.key, page_id: page });
      continue;
    }
    const last = write.last;
    if (last.event === "refused" || (last.event === "settled" && last.outcome === "not-written") || (last.event === "answered" && last.answer === "no")) { kept.push({ key: entry.key, note: entry.note, form: entry.form, asked: entry.asked, item: entry.item, state: "ready", write: null, at: null, ...(entry.kept === undefined ? {} : { kept: entry.kept }) }); continue; }
    if (last.event === "settled" && last.outcome === "unsure") { kept.push({ ...entry, state: "unsure", candidates: Array.isArray(last.candidates) ? last.candidates as Candidate[] : [] }); continue; }
    kept.push({ ...entry, state: "sending" });
  }
  return { entries: kept, records, removed };
}

function recordedAlready(workspace: Workspace, noteId: string, page: string): boolean {
  const a = workspace.get(noteId)?.attributes;
  if (a === undefined) return true;
  const pages = [...(Array.isArray(a.tasks) ? a.tasks : []), a.task].filter((value) => typeof value === "string").map((value) => compact(String(value)));
  return pages.includes(compact(page));
}

export async function recordInNotes(workspace: Workspace, records: ReadonlyArray<Record<string, unknown>>, now: Date): Promise<Array<Record<string, unknown>>> {
  if (records.length === 0) return [];
  const done = record(workspace, { records: records.map((entry) => ({ ...entry, synced_at: formatTimestamp(now) })) });
  await workspace.commit([], now);
  return done.records;
}

export async function noteSending(root: string, entries: SendEntry[], index: number, writes: WriteRecord, line: Record<string, unknown>, now: Date): Promise<string> {
  const write = newWrite();
  entries[index] = { ...entries[index]!, state: "sending", write, at: formatTimestamp(now) };
  await writeSends(root, entries);
  await writes.add({ ...line, write, event: "sending", key: entries[index]!.key, note: entries[index]!.note, database: "tasks", page_id: null, action: "create" });
  return write;
}

export function sendingLine(rendered: Rendered, mapping: TasksMapping, item: Record<string, unknown>): Record<string, unknown> {
  const titleName = mapping.properties.title ?? "Name";
  return {
    database_id: rendered.database_id, title: titleName, backlink: backlinkOf(rendered, mapping), ...(isRecord(item.body) ? { body: item.body } : {}),
    fields: Object.fromEntries(Object.entries(rendered.properties).map(([name, property]) => [name, { sent: property.value }])),
  };
}

export function judgingOf(write: OpenWrite, rows: TaskRow[]): Judging {
  const sending = write.sending ?? {};
  const titleName = typeof sending.title === "string" ? sending.title : "Name";
  const fields = isRecord(sending.fields) ? sending.fields : {};
  const sentTitle = isRecord(fields[titleName]) ? (fields[titleName] as { sent?: unknown }).sent : "";
  return { write: write.write, at: String(sending.at ?? write.at), title: typeof sentTitle === "string" ? sentTitle : "", titleName, backlink: isRecord(sending.backlink) ? sending.backlink : {}, rows };
}

export async function settledLine(writes: WriteRecord, write: OpenWrite, judged: Judged): Promise<void> {
  await writes.add({ write: write.write, event: "settled", key: write.sending?.key, page_id: judged.page_id ?? null, outcome: judged.outcome, ...(judged.candidates === undefined ? {} : { candidates: judged.candidates }) });
}

export function listing(entries: readonly SendEntry[], writes: WriteRecord, now: Date, isOrphan: (entry: SendEntry) => boolean = () => false): Array<Record<string, unknown>> {
  return entries.map((entry) => {
    const title = typeof entry.item.title === "string" ? entry.item.title : null;
    const out: Record<string, unknown> = { key: entry.key, note: entry.note, form: entry.form, state: entry.state, title };
    if (entry.write !== null) out.write = entry.write;
    if (entry.candidates !== undefined) out.candidates = entry.candidates;
    if (isOrphan(entry)) out.orphaned = true;
    const write = entry.write === null ? undefined : writes.get(entry.write);
    if (entry.state === "sending" && write !== undefined && (write.last.event === "sending" || write.last.event === "unknown") && settleable(write, now) === "now") {
      out.look = { database_id: String(write.sending?.database_id ?? ""), ...lookWindow(String(write.sending?.at ?? write.at)) };
    }
    return out;
  });
}


export interface WaitingBody { write: string; key: string; note: string; page_id: string; done_when?: string; notes?: string }

export function bodyOf(write: OpenWrite): { done_when?: string; notes?: string } | null {
  const body = write.sending?.body;
  if (!isRecord(body)) return null;
  const out: { done_when?: string; notes?: string } = {};
  if (typeof body.done_when === "string") out.done_when = body.done_when;
  if (typeof body.notes === "string") out.notes = body.notes;
  return Object.keys(out).length === 0 ? null : out;
}

export function waitingBodies(writes: WriteRecord): WaitingBody[] {
  const out: WaitingBody[] = [];
  for (const write of writes.all()) {
    const body = bodyOf(write);
    const page = confirmedPage(write);
    if (!isTaskWrite(write) || body === null || page === null || write.last.event === "body-written") continue;
    out.push({ write: write.write, key: String(write.sending?.key), note: write.note, page_id: page, ...body });
  }
  return out;
}

export function bodyLines(bodies: readonly WaitingBody[]): string[] {
  return bodies.map((body) => `${body.note}: the Scope of a task made in Notion waits to be written in a session (brain sync sends --body-written ${body.write} once it is)`);
}

export function checkBodies(items: unknown, keep: boolean): void {
  if (!Array.isArray(items)) return;
  items.forEach((item, index) => {
    if (!isRecord(item) || item.body === undefined) return;
    const pointer = `/items/${index}/body`;
    if (!keep) throw new BrainError("INPUT_INVALID", "a task's body is kept only with --keep: write the body of a task made at once yourself", [{ pointer, message: "goes with --keep" }]);
    const body = item.body;
    const fields = isRecord(body) ? Object.entries(body) : [];
    if (!isRecord(body) || fields.length === 0 || fields.some(([key, value]) => !["done_when", "notes"].includes(key) || typeof value !== "string" || value.trim() === "")) {
      throw new BrainError("INPUT_INVALID", "a task's body holds done_when, notes or both, each a non-empty string", [{ pointer, message: "must be { done_when?, notes? } with at least one" }]);
    }
  });
}
