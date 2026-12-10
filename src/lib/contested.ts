import type { Context } from "./eligibility.ts";
import { isRecord } from "./input.ts";
import type { Note } from "./notes.ts";
import { restrictionOf } from "./suppressions.ts";

export interface ContestedEntry { value: unknown; source: unknown }

export interface ContestedField { entries: ContestedEntry[]; positions: ReadonlySet<number> }

export function heldOnlyAsContested(note: Note, field: string, context: Context): ContestedField | undefined {
  const { facts, timeline } = note.attributes;
  if (isRecord(facts) && Object.hasOwn(facts, field)) return undefined;
  const excluded = restrictionOf(note, context).timeline;
  const entries: ContestedEntry[] = [];
  const positions = new Set<number>();
  (Array.isArray(timeline) ? timeline : []).forEach((entry: unknown, position) => {
    if (!isRecord(entry) || entry.field !== field || entry.assessment !== "contested" || excluded.has(position)) return;
    entries.push({ value: entry.value, source: entry.source });
    positions.add(position);
  });
  return entries.length === 0 ? undefined : { entries, positions };
}
