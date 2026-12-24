import type { Context } from "./eligibility.ts";
import { isRecord, type InputProblem } from "./input.ts";
import type { Note } from "./notes.ts";
import { PASSAGE_REF } from "./selection.ts";
import { PASSAGE, restrictionOf, withheldSupport } from "./suppressions.ts";
import type { Workspace } from "./workspace.ts";

const CLEANUP_KINDS = new Set(["remove", "restore", "independence"]);
const NOTE_ID = /^[a-z]{2,4}-[0-9a-hjkmnp-tv-z]{8}$/;
const NO_INPUT_KEY = /^(?:agent:[a-z0-9-]+\/\S+|notion-edit|user-correction:prp-[0-9a-hjkmnp-tv-z]{8})$/;
const SOURCE_KEY = /^(?:notion:[0-9a-f-]{32,36}|url:https:\/\/\S+|file:sha256:[0-9a-f]{64}|app:(?:gmail|drive|slack|teams|calendar|sheets)\/\S+)$/;

export interface Withheld { whole: boolean; changes: Set<number>; notes: Set<string>; links: Set<number> }

export function proposedText(p: Record<string, unknown>): string | null {
  for (const value of [p.content, p.answer, p.line_after, isRecord(p.note) ? p.note.body : undefined]) if (typeof value === "string") return value;
  if (p.kind === "split_note") return [p.hub_body, ...(Array.isArray(p.split_into) ? p.split_into.map((item) => (isRecord(item) ? item.body : undefined)) : [])].filter((value): value is string => typeof value === "string").join("\n\n");
  return null;
}

export function linkRefs(ref: unknown): number[] {
  return Array.isArray(ref) ? ref.map(Number) : [Number(ref)];
}

export function itemPassages(p: Record<string, unknown>, kind: "change" | "note" | "link", ref: unknown): unknown {
  const entry = (Array.isArray(p.items) ? p.items : []).filter(isRecord).find((item) => item.kind === kind && (kind === "link" ? linkRefs(item.ref).includes(Number(ref)) : item.ref === ref));
  return entry?.passages;
}

export function proposalWithheld(proposal: Note, workspace: Pick<Workspace, "get">, context: Context): Withheld {
  const a = proposal.attributes;
  const out: Withheld = { whole: false, changes: new Set(), notes: new Set(), links: new Set() };
  if (context.suppressions.length === 0 || a.kind === "notion_change" || a.kind === "notion_correction" || a.kind === "tracked_task" || a.kind === "orphan" || isRecord(a.cleanup)) return out;
  if (a.kind !== "review_notes") {
    out.whole = withheldSupport({ source: a.source, passages: a.passages, text: proposedText(a) }, context);
    return out;
  }
  if ((Array.isArray(a.items) ? a.items : []).filter(isRecord).some((item) => CLEANUP_KINDS.has(String(item.kind)))) return out;
  (Array.isArray(a.changes) ? a.changes : []).filter(isRecord).forEach((change, index) => {
    const text = change.kind === "update_body" || change.kind === "add_to_note" ? String(change.content ?? "") : change.kind === "replace_line" ? String(change.line_after ?? "") : null;
    if (withheldSupport({ source: a.source, passages: itemPassages(a, "change", index), text }, context)) out.changes.add(index);
  });
  for (const id of (Array.isArray(a.notes) ? a.notes : []).map(String)) {
    const note = workspace.get(id);
    const restriction = note === undefined ? null : restrictionOf(note, context);
    const restricted = restriction !== null && (restriction.whole || restriction.lines.size > 0 || restriction.timeline.size > 0 || restriction.facts.size > 0);
    const passages = itemPassages(a, "note", id);
    if (restricted || (passages !== undefined && withheldSupport({ source: a.source, passages, text: null }, context))) out.notes.add(id);
  }
  (Array.isArray(a.links) ? a.links : []).filter(isRecord).forEach((_link, index) => {
    if (withheldSupport({ source: a.source, passages: itemPassages(a, "link", index), text: null }, context)) out.links.add(index);
  });
  return out;
}

export function citedPassages(text: string): string[] {
  return [...text.matchAll(PASSAGE_REF)].map((match) => `${match[1]}#¶${match[2]}:${match[3]}`);
}

export function passageProblems(workspace: Workspace, value: unknown, pointer: string, text: string | null): { problems: InputProblem[]; unknown: string[] } {
  const problems: InputProblem[] = [];
  const unknown: string[] = [];
  if (!Array.isArray(value) || value.length === 0) return { problems: [{ pointer, message: "is required: the passages the change rests on, at least one (eligibility.md §9.1)" }], unknown };
  value.forEach((passage, index) => {
    const at = `${pointer}/${index}`;
    if (typeof passage !== "string") { problems.push({ pointer: at, message: "must be a string" }); return; }
    if (value.indexOf(passage) !== index) { problems.push({ pointer: at, message: `${passage} is listed twice` }); return; }
    const ref = PASSAGE.exec(passage);
    if (ref !== null) {
      const source = workspace.get(ref[1]!);
      if (source === undefined) { unknown.push(ref[1]!); return; }
      const held = Array.isArray(source.attributes.passages) ? (source.attributes.passages as Array<{ n?: unknown; hash?: unknown }>) : [];
      if (source.type !== "source" || !held.some((entry) => String(entry.n) === ref[2] && entry.hash === ref[3])) problems.push({ pointer: at, message: `${passage} names no paragraph of ${ref[1]}` });
      return;
    }
    if (NOTE_ID.test(passage)) { if (workspace.get(passage) === undefined) unknown.push(passage); return; }
    if (!SOURCE_KEY.test(passage) && !NO_INPUT_KEY.test(passage)) problems.push({ pointer: at, message: `${passage} is not a passage reference, a source, a source key or a note id` });
  });
  if (text !== null && problems.length === 0) {
    for (const cited of citedPassages(text)) if (!value.includes(cited)) problems.push({ pointer, message: `the text cites ${cited}, which is not among the passages` });
  }
  return { problems, unknown };
}
