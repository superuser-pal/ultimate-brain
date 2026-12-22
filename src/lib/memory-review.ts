import { createHash } from "node:crypto";

import type { DeliveryHistory } from "./memory-deliveries.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { NO_CALLER, listMemories, shownMemories } from "./recall.ts";
import type { contextFor } from "./suppressions.ts";
import { addDays } from "./weekly-state.ts";

export const INACTIVE_DAYS = 90;
export const KEEP_DAYS = 30;

export type ReviewReason = "no_delivery" | "review_date";
export interface ReviewCandidate { note: Note; reasons: ReviewReason[] }
export interface ReviewEntry { id: string; text: string; confidence: string; path: string | null; cite?: string; version: string; reasons: ReviewReason[]; review_on?: string }

type Exclusions = Parameters<typeof contextFor>[1];

const day = (value: unknown): string | null => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

export const memoryVersion = (raw: string): string => createHash("sha256").update(raw, "utf8").digest("hex");

export function reviewReasons(note: Note, history: DeliveryHistory | null, today: string): ReviewReason[] {
  const reasons: ReviewReason[] = [];
  const cutoff = addDays(today, -INACTIVE_DAYS);
  const created = day(note.attributes.created);
  if (history !== null && history.since <= cutoff && created !== null && created <= cutoff) {
    const last = history.last.get(note.id);
    if (last === undefined || last <= cutoff) reasons.push("no_delivery");
  }
  const reviewOn = day(note.attributes.review_on);
  if (reviewOn !== null && reviewOn <= today) reasons.push("review_date");
  return reasons;
}

export const pausedOn = (note: Note, today: string): boolean => {
  const until = day(note.attributes.review_snoozed_until);
  return until !== null && until > today;
};

export function eligibleForTheBrain(notes: readonly Note[], loaded: Exclusions): Map<string, Note> {
  return shownMemories(notes, loaded, NO_CALLER, false);
}

export function reviewCandidates(notes: readonly Note[], loaded: Exclusions, history: DeliveryHistory | null, today: string): ReviewCandidate[] {
  const raw = new Map(notes.map((note) => [note.id, note]));
  const created = (note: Note) => day(note.attributes.created) ?? "";
  return [...eligibleForTheBrain(notes, loaded).values()]
    .map((note) => raw.get(note.id)!)
    .filter((note) => !pausedOn(note, today))
    .map((note) => ({ note, reasons: reviewReasons(note, history, today) }))
    .filter(({ reasons }) => reasons.length > 0)
    .sort((a, b) => compareCodePoints(created(a.note), created(b.note)) || compareCodePoints(a.note.id, b.note.id));
}

export function reviewEntries(notes: readonly Note[], loaded: Exclusions, history: DeliveryHistory | null, today: string): ReviewEntry[] {
  const listed = new Map(listMemories(notes, loaded, NO_CALLER).map((memory) => [memory.id, memory]));
  return reviewCandidates(notes, loaded, history, today).map(({ note, reasons }) => {
    const { id, text, confidence, path, cite } = listed.get(note.id)!;
    const reviewOn = day(note.attributes.review_on);
    return { id, text, confidence, path, ...(cite === undefined ? {} : { cite }), version: memoryVersion(note.raw), reasons, ...(reviewOn === null ? {} : { review_on: reviewOn }) };
  });
}

export const keepUntil = (today: string): string => addDays(today, KEEP_DAYS);
