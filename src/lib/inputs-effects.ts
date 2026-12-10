import { readFileSync } from "node:fs";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import type { Ledger, LedgerInput } from "./inputs-ledger.ts";
import { pageKey, textDigest } from "./inputs-places.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { reviewedIds, unreviewedDrafts } from "./proposals.ts";
import { KNOWLEDGE_TYPES } from "./reflect.ts";
import { logLinesOf } from "./runs.ts";
import type { Workspace } from "./workspace.ts";

const PASSED_PATH = "_connected/passed.json";
const SETTLED = new Set(["taken", "proposed", "duplicate", "dropped"]);

export const isSettled = (input: LedgerInput): boolean => input.outcome !== null && SETTLED.has(input.outcome);

const keyOf = (source: Note): string => {
  const key = String(source.attributes.source_key ?? "");
  return key.startsWith("notion:") ? pageKey(key.slice("notion:".length)) : key;
};
const capturedOf = (source: Note): string => String(source.attributes.captured ?? "");
const byAge = (a: Note, b: Note): number => compareCodePoints(capturedOf(a), capturedOf(b)) || compareCodePoints(a.id, b.id);

export class Effects {
  private readonly workspace: Workspace;
  private readonly sources: Map<string, Note>;
  private readonly replaced: Set<string>;
  private readonly reviewed: ReadonlyMap<string, string>;
  private readonly notes: readonly Note[];

  constructor(workspace: Workspace) {
    this.workspace = workspace;
    this.notes = workspace.notes;
    this.sources = new Map(this.notes.filter((note) => note.type === "source").map((note) => [note.id, note]));
    this.replaced = new Set([...this.sources.values()].map((source) => String(source.attributes.replaces ?? "")));
    this.reviewed = reviewedIds(workspace);
  }

  private withKey(key: string): Note[] {
    return [...this.sources.values()].filter((source) => keyOf(source) === key).sort(byAge);
  }

  private follows(source: Note, earlier: string): boolean {
    const seen = new Set<string>();
    for (let id = source.attributes.replaces; typeof id === "string" && !seen.has(id); id = this.sources.get(id)?.attributes.replaces) {
      if (id === earlier) return true;
      seen.add(id);
    }
    return false;
  }

  private newestOf(sources: readonly Note[]): Note | undefined {
    const ends = sources.filter((source) => !sources.some((other) => other.attributes.replaces === source.id));
    return ends.at(-1) ?? sources.at(-1);
  }

  newest(key: string): string | null {
    return this.newestOf(this.withKey(key))?.id ?? null;
  }

  private since(input: Pick<LedgerInput, "key" | "before">): Note[] {
    const sources = this.withKey(input.key);
    if (input.before === null) return sources;
    const before = this.sources.get(input.before);
    return sources.filter((source) => this.follows(source, input.before!) || (before !== undefined && capturedOf(source) > capturedOf(before)));
  }

  written(input: Pick<LedgerInput, "key" | "before">): { source: string; notes: number } | null {
    const source = this.newestOf(this.since(input));
    return source === undefined ? null : { source: source.id, notes: this.restingOn(source).notes };
  }

  private family(source: Note): Note[] {
    return [source, ...[...this.sources.values()].filter((other) => other.attributes.attached_to === source.id)];
  }

  private restingOn(source: Note): { notes: number; proposals: number } {
    const sources = new Set(this.family(source).map((member) => member.id));
    const meetings = this.notes.filter((note) => note.type === "meeting" && sources.has(String(note.attributes.source))).map((note) => note.id);
    const origins = new Set([...sources, ...meetings]);
    const rests = (note: Note) => meetings.includes(note.id) || (Array.isArray(note.attributes.sources) && note.attributes.sources.some((id) => origins.has(String(id))));
    return {
      notes: this.notes.filter((note) => KNOWLEDGE_TYPES.has(note.type) && rests(note)).length,
      proposals: this.notes.filter((note) => note.type === "proposal" && origins.has(String(note.attributes.source))).length,
    };
  }

  taken(input: LedgerInput, noNotes: boolean): { source: string; notes: number } | { missing: string } {
    const source = this.newestOf(this.since(input));
    if (source === undefined) return { missing: "a source with this input's key, written since the listing" };
    const waiting = this.family(source).flatMap((member) => unreviewedDrafts(this.workspace, member, this.reviewed).drafts.map((note) => note.id));
    if (waiting.length > 0) return { missing: `a review_notes that holds ${[...new Set(waiting)].join(", ")}` };
    const resting = this.restingOn(source);
    if (!noNotes && resting.notes + resting.proposals === 0) return { missing: `a note or a proposal that rests on ${source.id}, or --no-notes` };
    return { source: source.id, notes: noNotes ? 0 : resting.notes };
  }

  proposed(input: LedgerInput, id: string, ledger: Ledger): string | null {
    const proposal = this.workspace.get(id);
    if (proposal === undefined || proposal.type !== "proposal") throw new BrainError("UNKNOWN_ID", `No proposal with id ${id}`);
    const sources = new Set(this.withKey(input.key).map((source) => source.id));
    const origin = String(proposal.attributes.source);
    const ofMeeting = this.notes.some((note) => note.type === "meeting" && note.id === origin && sources.has(String(note.attributes.source)));
    if (!sources.has(origin) && !ofMeeting) return "a proposal whose source is this input's source or its meeting";
    if (String(proposal.attributes.created) < ledger.attempts[0]!.slice(0, 10)) return "a proposal created on the day of the listing or later";
    return null;
  }

  duplicate(input: LedgerInput, id: string): string | null {
    if (!this.sources.has(id)) throw new BrainError("UNKNOWN_ID", `No source with id ${id}`);
    return this.since(input).some((source) => source.id === id) ? "a source that wasn't written for this input since the listing" : null;
  }

  async dropped(input: LedgerInput): Promise<string | null> {
    if (input.kind === "pulled") {
      const rule = input.place.slice("pull:".length);
      return droppedDigests(this.workspace.root, rule).some((digest) => input.digests?.includes(digest)) ? null : "the item in _connected/passed.json: run brain pull record first";
    }
    if (input.kind !== "file") return "a pulled item, or a file you marked a meeting";
    const hash = input.key.slice("file:".length);
    return (await logLinesOf(this.workspace.root, "meeting-file")).some((line) => line.pairs.hash === hash) ? null : "a meeting-file log line with this file's hash";
  }

  originals(original: NonNullable<LedgerInput["original"]>): number {
    const pages = new Set(original.pages.map(pageKey));
    const rows = [...this.sources.values()].filter((source) => typeof source.attributes.notion === "string" && pages.has(pageKey(source.attributes.notion)) && source.attributes.attached_to === undefined);
    const parents = new Set(rows.map((source) => source.id));
    const named = original.file === null ? rows : [...this.sources.values()].filter((source) => parents.has(String(source.attributes.attached_to)) && typeof source.attributes.file_name === "string" && textDigest(source.attributes.file_name) === original.file);
    return named.filter((source) => !this.replaced.has(source.id)).length;
  }

  async holds(input: LedgerInput, ledger: Ledger): Promise<boolean> {
    if (input.outcome === "taken") return "source" in this.taken(input, input.no_notes === true);
    if (input.outcome === "dropped") return await this.dropped(input) === null;
    if (input.outcome === "proposed") return this.workspace.get(input.proposal!)?.type === "proposal" && this.proposed(input, input.proposal!, ledger) === null;
    if (input.outcome === "duplicate") return this.sources.has(input.source!) && this.duplicate(input, input.source!) === null;
    return true;
  }
}

function droppedDigests(root: string, rule: string): string[] {
  const unreadable = () => new BrainError("CONNECTED_UNREADABLE", `${PASSED_PATH} can't be read; nothing was written`);
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(join(root, PASSED_PATH), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw unreadable();
  }
  if (!isRecord(value) || !Array.isArray(value.files) || !Array.isArray(value.skipped)) throw unreadable();
  const entries = [...value.files, ...value.skipped];
  if (!entries.every((entry) => isRecord(entry) && typeof entry.rule === "string" && typeof entry.digest === "string")) throw unreadable();
  return entries.filter((entry) => entry.rule === rule && entry.why !== "failed").map((entry) => entry.digest);
}
