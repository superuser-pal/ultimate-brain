import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import type { Note } from "./notes.ts";
import { describeErrors, KNOWLEDGE_TYPES, loadSchemas } from "./schemas.ts";
import { canonical } from "./weekly-state.ts";

export const AGREED_PATH = "_agreed/state.json";
const SYSTEM_FIELDS = new Set(["id", "created", "updated", "lineage_cleared", "notion", "last_synced", "notion_fields", "notion_published"]);
const MEETING_SYSTEM_FIELDS = new Set(["source", "tasks"]);
const FACT_KEY = /^[a-z][a-z0-9_]*$/;
const NOTE_KEY = /"([a-z]+-[0-9a-z]{8})"\s*:/g;

type Hashes = Record<string, string>;
export interface Reported { hash: string | null; week: string | null }
export interface AgreedEntry { agreed?: Hashes; reported?: Record<string, Reported> }
export type AgreedNotes = Record<string, AgreedEntry>;
export type AgreedFile =
  | { kind: "missing" }
  | { kind: "unreadable"; reason: string }
  | { kind: "ready"; text: string; notes: AgreedNotes };
export interface Unmatched { field: string; hash: string | null; reported: Reported | null }

const shortHash = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex").slice(0, 16);
const bodyText = (body: string): string => body.replaceAll("\r\n", "\n").replace(/^(?:[ \t]*\n)+/, "").replace(/(?:\n[ \t]*)+$/, "");
const isReviewed = (note: Note | undefined): boolean => note !== undefined && KNOWLEDGE_TYPES.has(note.type) && note.attributes.lifecycle === "reviewed";
const sorted = <T>(values: Record<string, T>): Array<[string, T]> => Object.entries(values).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

export const isKnowledge = (note: Note | undefined): boolean => note !== undefined && KNOWLEDGE_TYPES.has(note.type);

export function parseAgreed(text: string): AgreedFile {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { kind: "unreadable", reason: "not readable JSON" };
  }
  const validate = loadSchemas().agreed;
  if (!validate(value)) return { kind: "unreadable", reason: describeErrors(validate.errors)[0] ?? "fails its schema" };
  const seen = new Set<string>();
  for (const [, id] of text.matchAll(NOTE_KEY)) {
    if (seen.has(id!)) return { kind: "unreadable", reason: `repeats the note ${id}` };
    seen.add(id!);
  }
  return { kind: "ready", text, notes: (value as { notes: AgreedNotes }).notes };
}

export function readAgreed(root: string): AgreedFile {
  let text: string;
  try {
    text = readFileSync(join(root, AGREED_PATH), "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code === "ENOENT" || code === "ENOTDIR" ? { kind: "missing" } : { kind: "unreadable", reason: code ?? "unreadable" };
  }
  return parseAgreed(text);
}

export const agreedUnreadable = (reason: string): BrainError =>
  new BrainError("AGREED_UNREADABLE", `${AGREED_PATH} can't be used (${reason}). Nothing was written. Finish the merge that left it so, or remove the file and run brain upgrade, which takes today's notes as agreed`);

export function requireAgreed(root: string): AgreedNotes | null {
  const file = readAgreed(root);
  if (file.kind === "unreadable") throw agreedUnreadable(file.reason);
  return file.kind === "ready" ? file.notes : null;
}

export function serializeEntry(entry: AgreedEntry | undefined): string {
  if (entry === undefined) return "";
  const agreed = sorted(entry.agreed ?? {}).map(([field, hash]) => `"${field}": "${hash}"`);
  const reported = sorted(entry.reported ?? {}).map(([field, { hash, week }]) => `"${field}": { "hash": ${JSON.stringify(hash)}, "week": ${JSON.stringify(week)} }`);
  const parts = [
    ...(agreed.length > 0 ? [`"agreed": { ${agreed.join(", ")} }`] : []),
    ...(reported.length > 0 ? [`"reported": { ${reported.join(", ")} }`] : []),
  ];
  return parts.length === 0 ? "" : `{ ${parts.join(", ")} }`;
}

export function serializeAgreed(notes: AgreedNotes): string {
  const lines = sorted(notes).map(([id, entry]) => `"${id}": ${serializeEntry(entry)}`);
  return `{ "version": 1, "notes": {\n${lines.length === 0 ? "" : `${lines.join(",\n")}\n`}} }\n`;
}

function isDeclared(note: Note, key: string): boolean {
  const known = loadSchemas().knownKeys(note.type);
  return known !== undefined ? known.has(key) : [...KNOWLEDGE_TYPES].some((type) => loadSchemas().knownKeys(type)!.has(key));
}

export function fieldHashes(note: Note): Hashes {
  const hashes: Hashes = { body: shortHash(bodyText(note.body)) };
  const other: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(note.attributes)) {
    if (SYSTEM_FIELDS.has(key) || (note.type === "meeting" && MEETING_SYSTEM_FIELDS.has(key))) continue;
    if (!isDeclared(note, key)) other[key] = value;
    else if (key === "facts" && isRecord(value)) {
      for (const [fact, held] of Object.entries(value)) {
        if (FACT_KEY.test(fact)) hashes[`facts.${fact}`] = shortHash(canonical(held));
        else other[`facts.${fact}`] = held;
      }
    } else hashes[key] = shortHash(canonical(value));
  }
  if (Object.keys(other).length > 0) hashes.other = shortHash(canonical(other));
  return hashes;
}

export function fieldLine(note: Note, field: string): number {
  const lines = note.raw.split(/\r?\n/);
  const end = lines.indexOf("---", 1);
  if (field === "body") {
    const first = lines.findIndex((line, index) => index > end && line.trim() !== "");
    return first === -1 ? 1 : first + 1;
  }
  let inFacts = false;
  let factsLine = 1;
  for (let index = 1; index < end; index += 1) {
    const line = lines[index]!;
    const key = /^([^\s#-][^:]*):/.exec(line)?.[1];
    if (key !== undefined) inFacts = key === "facts";
    if (key === "facts") factsLine = index + 1;
    if (key !== undefined && (key === field || (field === "other" && !isDeclared(note, key)))) return index + 1;
    if (key === undefined && inFacts) {
      const fact = /^\s+([^:]+):/.exec(line)?.[1];
      if (fact !== undefined && (`facts.${fact}` === field || (field === "other" && !FACT_KEY.test(fact)))) return index + 1;
    }
  }
  return field.startsWith("facts.") && fieldHashes(note)[field] !== undefined ? factsLine : 1;
}

const fieldsOf = (...values: Array<Record<string, unknown> | undefined>): string[] => [...new Set(values.flatMap((value) => Object.keys(value ?? {})))].sort();

export function unmatchedFields(note: Note, entry: AgreedEntry | undefined): Unmatched[] {
  if (entry?.agreed === undefined && !isReviewed(note)) return [];
  const now = fieldHashes(note);
  const agreed = entry?.agreed;
  const fields = agreed === undefined ? ["lifecycle"] : fieldsOf(agreed, now).filter((field) => agreed[field] !== now[field]);
  return fields.map((field) => {
    const hash = now[field] ?? null;
    const reported = entry?.reported?.[field];
    return { field, hash, reported: reported !== undefined && reported.hash === hash ? reported : null };
  });
}

export function wholeEntry(note: Note): AgreedEntry {
  return { agreed: fieldHashes(note) };
}

function edited(entry: AgreedEntry): { agreed: Hashes; reported: Record<string, Reported>; set(field: string, hash: string | undefined): void } {
  const agreed = { ...entry.agreed };
  const reported = { ...entry.reported };
  return {
    agreed, reported,
    set(field, hash) {
      if (hash === undefined) delete agreed[field]; else agreed[field] = hash;
      delete reported[field];
    },
  };
}

const compact = ({ agreed, reported }: { agreed: Hashes; reported: Record<string, Reported> }): AgreedEntry => ({ agreed, ...(Object.keys(reported).length === 0 ? {} : { reported }) });

export function entryAfterWrite(entry: AgreedEntry | undefined, before: Note | undefined, after: Note, decided: readonly string[] = []): AgreedEntry | undefined {
  if (isReviewed(after) && !isReviewed(before)) return wholeEntry(after);
  if (!isReviewed(after) && (isReviewed(before) || before?.attributes.lifecycle !== after.attributes.lifecycle || decided.includes("lifecycle"))) return undefined;
  if (entry?.agreed === undefined) return isReviewed(after) && decided.includes("lifecycle") ? wholeEntry(after) : entry;
  const was = fieldHashes(before!);
  const now = fieldHashes(after);
  const next = edited(entry);
  for (const field of fieldsOf(was, now, Object.fromEntries(decided.map((name) => [name, true])))) {
    if (decided.includes(field)) next.set(field, now[field]);
    else if (was[field] === now[field]) continue;
    else if (was[field] === entry.agreed[field]) next.set(field, now[field]);
    else if (entry.reported?.[field]?.hash === (was[field] ?? null)) next.reported[field] = { ...entry.reported[field]!, hash: now[field] ?? null };
  }
  return compact(next);
}

export function entryAfterUndo(entry: AgreedEntry | undefined, earlier: AgreedEntry | undefined, before: Note, after: Note): AgreedEntry | undefined {
  if (entry?.agreed === undefined || earlier?.agreed === undefined) return earlier;
  const was = fieldHashes(before);
  const now = fieldHashes(after);
  const next = edited(entry);
  for (const field of fieldsOf(was, now)) {
    if (was[field] === now[field]) continue;
    next.set(field, earlier.agreed[field]);
    const reported = earlier.reported?.[field];
    if (reported !== undefined) next.reported[field] = reported;
  }
  return compact(next);
}

export function entryAfterMark(entry: AgreedEntry | undefined, note: Note, fields: readonly string[]): AgreedEntry | undefined {
  if (entry?.agreed === undefined) return wholeEntry(note);
  if (fields.includes("lifecycle") && !isReviewed(note)) return undefined;
  const now = fieldHashes(note);
  const next = edited(entry);
  for (const field of fields) next.set(field, now[field]);
  return compact(next);
}

export function entryAfterReport(entry: AgreedEntry | undefined, named: ReadonlyArray<{ field: string; hash: string | null }>, week: string): AgreedEntry {
  return { ...entry, reported: { ...entry?.reported, ...Object.fromEntries(named.map(({ field, hash }) => [field, { hash, week }])) } };
}

function baselineEntry(committed: Note, working: Note): AgreedEntry {
  const agreed = fieldHashes(committed);
  const now = fieldHashes(working);
  const reported = Object.fromEntries(fieldsOf(agreed, now).filter((field) => agreed[field] !== now[field]).map((field) => [field, { hash: now[field] ?? null, week: null }]));
  return compact({ agreed, reported });
}

export function baselineNotes(working: readonly Note[], uncommitted: ReadonlySet<string> = new Set(), committed: readonly Note[] = []): AgreedNotes {
  const committedById = new Map(committed.map((note) => [note.id, note]));
  const notes: AgreedNotes = {};
  for (const note of working) {
    const other = uncommitted.has(note.path) ? committedById.get(note.id) : undefined;
    if (isReviewed(note) || isReviewed(other)) notes[note.id] = baselineEntry(other ?? note, note);
  }
  for (const note of committed) if (isReviewed(note) && notes[note.id] === undefined) notes[note.id] = wholeEntry(note);
  return notes;
}
