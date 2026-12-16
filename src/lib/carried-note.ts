import type { CarriedText } from "./carried-text.ts";
import { isRecord } from "./input.ts";
import { factsOf } from "./key-layer.ts";
import type { Note } from "./notes.ts";
import { titleWithheld } from "./suppressions.ts";
import { formatFactKey } from "./views.ts";

export interface CarriedSection { starts: boolean; heading: string | null; text: string }
export interface CarriedNote {
  title: string | null;
  summary: string | null;
  facts: { name: string; value: string }[];
  supersedes: string[];
  confidence: string | null;
  stance: string | null;
  source_kind: string | null;
  captured: string | null;
  status: string | null;
  priority: string | null;
  ends: string | null;
  area: string | null;
  goal: string | null;
  sections: CarriedSection[];
}

export interface Carriers { line: CarriedText; lines: CarriedText }

const HEADING = /^ {0,3}#{1,6}(?:\s+(.*?))?(?:\s+#+)?\s*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

export function carriedNote(original: Note, kept: Note, shown: (id: string) => Note | null, carry: Carriers): CarriedNote {
  const { attributes } = kept;
  const line = (value: unknown): string | null => {
    const text = typeof value === "string" || typeof value === "number" ? String(value) : "";
    return text.trim() === "" ? null : carry.line(text, original.path);
  };
  const titleOf = (id: unknown, type: string): string | null => {
    const note = typeof id === "string" ? shown(id) : null;
    return note === null || note.type !== type || note.attributes.lifecycle === "draft" || titleWithheld(note) ? null : carry.line(String(note.attributes.title ?? ""), note.path);
  };
  const isProject = kept.type === "project";
  const fields = isRecord(attributes.notion_fields) ? attributes.notion_fields : {};
  const people = new Map<string, Note>();
  for (const value of Object.values(isRecord(attributes.facts) ? attributes.facts : {})) {
    const person = typeof value === "string" ? shown(value) : null;
    if (person !== null && !titleWithheld(person)) people.set(person.id, person);
  }
  return {
    title: line(attributes.title),
    summary: line(attributes.summary),
    facts: factsOf(kept, people).map(({ key, value }) => ({
      name: formatFactKey(carry.line(key, original.path)),
      value: typeof value === "string" ? carry.line(value, original.path) : carry.line(String(value.attributes.title ?? ""), value.path),
    })),
    supersedes: (Array.isArray(attributes.relations) ? attributes.relations : []).flatMap((relation: unknown) =>
      isRecord(relation) && relation.type === "supersedes" && typeof relation.target === "string" ? [relation.target] : []),
    confidence: kept.type === "memory" ? line(attributes.confidence) : null,
    stance: line(attributes.stance),
    source_kind: kept.type === "source" ? line(attributes.kind) : null,
    captured: kept.type === "source" ? line(attributes.captured)?.slice(0, 10) ?? null : null,
    status: isProject ? line(fields.status) : null,
    priority: isProject ? line(fields.priority) : null,
    ends: isProject ? line(isRecord(fields.dates) ? fields.dates.end : null) : null,
    area: isProject ? titleOf(attributes.area, "area") : null,
    goal: isProject ? titleOf(attributes.goal, "goal") : null,
    sections: sectionsOf(original, kept, carry),
  };
}

function sectionsOf(original: Note, kept: Note, carry: Carriers): CarriedSection[] {
  const lines = kept.body.split(/\r?\n/);
  const originals = original.body.split(/\r?\n/);
  const found: { starts: boolean; heading: string | null; lines: string[] }[] = [{ starts: false, heading: null, lines: [] }];
  let fence: string | null = null;
  for (const [index, text] of lines.entries()) {
    const own = originals[index] ?? "";
    const mark = FENCE.exec(own)?.[1];
    if (fence !== null) {
      if (mark !== undefined && mark.startsWith(fence)) fence = null;
    } else if (mark !== undefined) fence = mark;
    else if (HEADING.test(own)) found.push({ starts: true, heading: text.trim() === "" ? null : carry.line(HEADING.exec(text)?.[1] ?? "", original.path), lines: [] });
    found.at(-1)!.lines.push(text);
  }
  const first = found[0]!.lines;
  while (first[0]?.trim() === "") first.shift();
  return found.filter((section) => section.lines.length > 0).map((section) => ({ starts: section.starts, heading: section.heading, text: carry.lines(section.lines.map((text) => text.trimEnd()).join("\n"), original.path) }));
}
