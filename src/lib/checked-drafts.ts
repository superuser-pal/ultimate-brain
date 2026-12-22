import { createHash } from "node:crypto";

import type { Context } from "./eligibility.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { citedTextFindings } from "./quote-check.ts";
import { KNOWLEDGE_TYPES } from "./schemas.ts";
import { PASSAGE_REF } from "./selection.ts";
import { contextFor, nothingRestricted, type Loaded } from "./suppressions.ts";
import { hashOf } from "./weekly-state.ts";

export interface CheckedMark { version: string; evidence: string; marked_at: string }
export type CheckedMarks = Record<string, CheckedMark>;
export type RefusedReason = "UNKNOWN_ID" | "NOT_A_DRAFT" | "RESTRICTED" | "NO_EVIDENCE" | "CITATION_FINDING";
export type LostReason = "GONE" | "NOT_A_DRAFT" | "CHANGED" | "EVIDENCE_CHANGED" | "RESTRICTED" | "CITATION_FINDING";

const MARKABLE = new Set([...KNOWLEDGE_TYPES].filter((type) => type !== "memory"));

export class CheckedDrafts {
  private readonly byId: Map<string, Note>;
  private readonly replacedBy = new Map<string, string>();
  private readonly context: Context;
  private readonly flagged: Set<string>;

  constructor(root: string, notes: readonly Note[], loaded: Loaded) {
    this.byId = new Map(notes.map((note) => [note.id, note]));
    for (const note of notes) if (note.type === "source" && typeof note.attributes.replaces === "string" && !this.replacedBy.has(note.attributes.replaces)) this.replacedBy.set(note.attributes.replaces, note.id);
    this.context = contextFor(notes, loaded);
    const drafts = new Set(notes.filter((note) => this.isDraft(note)).map((note) => note.path));
    this.flagged = new Set(drafts.size === 0 ? [] : citedTextFindings(root, notes, drafts).map((finding) => finding.id));
  }

  refusal(id: string): RefusedReason | null {
    const note = this.byId.get(id);
    if (note === undefined) return "UNKNOWN_ID";
    if (!this.isDraft(note)) return "NOT_A_DRAFT";
    if (!nothingRestricted(note, this.context)) return "RESTRICTED";
    if (this.cited(note).length === 0 && this.listed(note).length === 0) return "NO_EVIDENCE";
    if (this.flagged.has(id)) return "CITATION_FINDING";
    return null;
  }

  mark(id: string, at: string): CheckedMark {
    const note = this.byId.get(id)!;
    return { version: fileHash(note), evidence: this.evidence(note), marked_at: at };
  }

  lost(id: string, mark: CheckedMark): LostReason | null {
    const note = this.byId.get(id);
    if (note === undefined) return "GONE";
    if (!this.isDraft(note)) return "NOT_A_DRAFT";
    if (fileHash(note) !== mark.version) return "CHANGED";
    if (!nothingRestricted(note, this.context)) return "RESTRICTED";
    if (this.evidence(note) !== mark.evidence) return "EVIDENCE_CHANGED";
    if (this.flagged.has(id)) return "CITATION_FINDING";
    return null;
  }

  private isDraft(note: Note): boolean {
    return MARKABLE.has(note.type) && note.attributes.lifecycle === "draft";
  }

  private cited(note: Note): string[] {
    return [...new Set([...note.body.matchAll(new RegExp(PASSAGE_REF.source, "g"))].map((match) => match[0]))].sort(compareCodePoints);
  }

  private listed(note: Note): string[] {
    return Array.isArray(note.attributes.sources) ? note.attributes.sources.filter((value): value is string => typeof value === "string") : [];
  }

  private evidence(note: Note): string {
    const cited = this.cited(note);
    const inputs = [...new Set([...cited.map((ref) => /src-[0-9a-z]{8}/.exec(ref)![0]), ...this.listed(note)])].sort(compareCodePoints);
    return hashOf({ passages: cited, latest: Object.fromEntries(inputs.map((input) => [input, this.latest(input)])) });
  }

  private latest(id: string): string {
    const seen = new Set([id]);
    let current = id;
    for (let next = this.replacedBy.get(current); next !== undefined && !seen.has(next); next = this.replacedBy.get(current)) { seen.add(next); current = next; }
    return current;
  }
}

function fileHash(note: Note): string {
  return `sha256:${createHash("sha256").update(note.raw, "utf8").digest("hex")}`;
}

export function lostMarks(drafts: CheckedDrafts, marks: CheckedMarks): { kept: CheckedMarks; lost: Array<{ id: string; reason: LostReason }> } {
  const kept: CheckedMarks = {};
  const lost: Array<{ id: string; reason: LostReason }> = [];
  for (const id of Object.keys(marks).sort(compareCodePoints)) {
    const reason = drafts.lost(id, marks[id]!);
    if (reason === null) kept[id] = marks[id]!;
    else lost.push({ id, reason });
  }
  return { kept, lost };
}
