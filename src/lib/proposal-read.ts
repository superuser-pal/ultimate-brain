import { isDeepStrictEqual } from "node:util";

import { latestOf, lineageOf, restrictedSources, type Context } from "./eligibility.ts";
import { isRecord } from "./input.ts";
import { parseLogLine, withLogTitle } from "./log.ts";
import type { Note } from "./notes.ts";
import { citedPassages, linkRefs, proposalWithheld } from "./passages.ts";
import type { Workspace } from "./workspace.ts";
import { citeLabel, contextFor, NOTE_ID, PASSAGE, passageLive, publishableNote, publishedTitle, requireSuppressions, restrictionOf, titleWithheld, type AnswerNote, type Loaded } from "./suppressions.ts";

declare const shown: unique symbol;
export type ShownAttributes = Record<string, unknown> & { readonly [shown]: true };
export interface ShownProposal { id: string; path?: string; attributes: ShownAttributes; held: boolean; rewritten: boolean }
export interface NoteLookup { get: (id: string) => Note | undefined }

export const EXCLUDED_VALUE = "a value you excluded";
export const EXCLUDED_LINE = "a line you excluded";
export const HELD_ITEM = "held: it rests on content you excluded from the brain";

const HELD_WITHOUT = ["title", "why", "before", "after", "from", "expires", "content", "answer", "answer_note", "note", "hub_body", "split_into", "links", "supersedes", "merge_into", "fingerprint", "notion_published", "revisions"];
const PAGE_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value : [value]).filter((item): item is string => typeof item === "string");
const folded = (text: string): string => text.normalize("NFC").toLowerCase();
const subjectIsId = (subject: unknown): boolean => typeof subject === "string" && NOTE_ID.test(subject);
const as = (attributes: Record<string, unknown>): ShownAttributes => attributes as ShownAttributes;

export function shownProposal(proposal: Note, notes: NoteLookup, context: Context): ShownProposal {
  const a = proposal.attributes;
  const whole: ShownProposal = { id: proposal.id, path: proposal.path, attributes: as({ ...a }), held: false, rewritten: false };
  if (context.suppressions.length === 0 || isRecord(a.cleanup)) return whole;
  const found = proposalWithheld(proposal, notes, context);
  if (found.whole) {
    const kept = Object.entries(a).filter(([key]) => !HELD_WITHOUT.includes(key) && !(key === "subject" && !subjectIsId(a.subject)));
    return { id: proposal.id, attributes: as({ ...Object.fromEntries(kept), held: true }), held: true, rewritten: true };
  }
  const { attributes, items, all } = a.kind === "review_notes" ? withoutHeldItems(a, found) : { attributes: { ...a }, items: [], all: false };
  if (all) return { id: proposal.id, attributes: as(attributes), held: true, rewritten: true };

  const names = withheldNames(namedIds(attributes, proposal.id), notes, context);
  const holds = (value: unknown): boolean => typeof value === "string" && names.texts.some((name) => repeats(value, name));
  const own = withoutExcludedText(attributes, notes, context, holds);
  const changes = listOf(attributes.changes).map((change) => (isRecord(change) && a.kind === "review_notes" ? withoutExcludedText(change, notes, context, holds) : undefined));
  const changed = changes.map((change) => change !== undefined && change.withheld.length > 0);
  const out = own.attributes;
  if (changed.includes(true)) {
    out.changes = changes.map((change, index) => (changed[index] ? { ...change!.attributes, withheld: change!.withheld } : listOf(attributes.changes)[index]));
  }
  const silent = new Set([...items, ...listOf(a.items).filter(isRecord).filter((item) => item.kind === "change" && changed[Number(item.ref)]).map((item) => String(item.item_id))]);
  if (silent.size > 0) out.items = listOf(a.items).map((item) => (isRecord(item) && silent.has(String(item.item_id)) ? Object.fromEntries(Object.entries(item).filter(([key]) => key !== "unsure" && key !== "repeat")) : item));

  const value = own.copied || changes.some((change) => change?.copied === true);
  const withheld = own.withheld.filter((key) => key !== "why");
  const title = value || holds(a.title);
  const why = a.why !== undefined && (value || holds(a.why));
  if (title) { out.title = titleFromFields(out, notes, context); withheld.push("title"); }
  if (why) { delete out.why; withheld.push("why"); }
  if (holds(a.fingerprint)) { delete out.fingerprint; withheld.push("fingerprint"); }
  if (title) withheld.push("path");
  if (holds(a.page_title)) { out.page_title = typeof a.target === "string" && notes.get(a.target) !== undefined ? nameOf(notes.get(a.target)!, context) : "the page"; withheld.push("page_title"); }
  if (withheld.length > 0) out.withheld = withheld;
  return { id: proposal.id, ...(title ? {} : { path: proposal.path }), attributes: as(out), held: false, rewritten: withheld.length > 0 || changed.includes(true) || names.any };
}

export function withShownProposals(notes: readonly Note[], context: Context): Note[] {
  if (context.suppressions.length === 0) return [...notes];
  const byId = new Map(notes.map((note) => [note.id, note]));
  return notes.map((note) => (note.type === "proposal" ? { ...note, attributes: shownProposal(note, byId, context).attributes, body: "", raw: "" } : note));
}

export function namedNotes(notes: readonly Note[], context: Context): Note[] {
  if (context.suppressions.length === 0) return [...notes];
  return notes.map((note) => (note.type === "proposal" ? note : { ...publishableNote(note, context), attributes: { ...publishableNote(note, context).attributes, title: nameOf(note, context) } }));
}

export function withIndexedProposals(published: readonly AnswerNote[], notes: readonly Note[], context: Context): AnswerNote[] {
  if (context.suppressions.length === 0) return [...published];
  const byId = new Map(notes.map((note) => [note.id, note]));
  return published.map((note, position) => {
    if (note.type !== "proposal" || titleWithheld(note)) return note;
    const shown = shownProposal(notes[position]!, byId, context);
    return { ...note, attributes: shown.attributes, ...(shown.path === undefined ? { titleWithheld: true as const } : {}) };
  });
}

export function shownLogLine(line: string, notes: readonly Note[], loaded: Loaded): string {
  const id = parseLogLine(line)?.id;
  if (id === undefined) return line;
  if (loaded.problems.length > 0) return withLogTitle(line, "");
  const context = contextFor(notes, loaded);
  const byId = new Map(notes.map((note) => [note.id, note]));
  const note = byId.get(id);
  if (note === undefined) return line;
  if (note.type === "proposal") {
    const shown = shownProposal(note, byId, context);
    return shown.path === undefined ? withLogTitle(line, String(shown.attributes.title ?? "")) : line;
  }
  return extractReplacedByExclusion(note, context) || titleWithheld(publishableNote(note, context)) ? withLogTitle(line, citeLabel(note)) : line;
}

export function loggedTitle(proposal: Note, workspace: Pick<Workspace, "get" | "notes" | "root">): string {
  return String(shownProposal(proposal, workspace, contextFor(workspace.notes, requireSuppressions(workspace.root))).attributes.title ?? "");
}

export function nameOf(note: Note, context: Context): string {
  if (extractReplacedByExclusion(note, context)) return citeLabel(note);
  return publishedTitle(publishableNote(note, context)) ?? note.id;
}

export function shownEntries(target: Note | undefined, field: string, before: readonly unknown[], context: Context): unknown[] {
  const live = liveEntries(target, field, context);
  return before.filter((entry) => isRecord(entry) && live.some((held) => isDeepStrictEqual(held.value, entry.value) && held.source === entry.source));
}

export function valueShown(target: Note | undefined, field: string, value: unknown, context: Context): boolean {
  if (context.suppressions.length === 0 || namesNothing(value)) return true;
  if (target === undefined) return false;
  const key = field.replace(/^facts\./, "");
  if (liveEntries(target, key, context).some((entry) => isDeepStrictEqual(entry.value, value))) return true;
  const { attributes } = publishableNote(target, context);
  const facts = isRecord(attributes.facts) ? attributes.facts : {};
  return (Object.hasOwn(facts, key) && isDeepStrictEqual(facts[key], value)) || isDeepStrictEqual(attributes[field], value);
}

function liveEntries(target: Note | undefined, field: string, context: Context): Array<Record<string, unknown>> {
  if (target === undefined) return [];
  const excluded = restrictionOf(target, context).timeline;
  return listOf(target.attributes.timeline).filter((entry, position): entry is Record<string, unknown> => isRecord(entry) && entry.field === field && !excluded.has(position));
}

function namesNothing(value: unknown): boolean {
  if (value === undefined || value === null || typeof value === "boolean") return true;
  if (Array.isArray(value)) return value.every(namesNothing);
  return typeof value === "string" && (NOTE_ID.test(value) || PAGE_ID.test(value));
}

function lineShown(target: Note | undefined, line: string, context: Context): boolean {
  const cited = citedPassages(line);
  if (cited.length > 0) return cited.every((passage) => passageLive(passage, context));
  return target !== undefined && publishableNote(target, context).body.split("\n").includes(line);
}

function withoutExcludedText(a: Record<string, unknown>, notes: NoteLookup, context: Context, holds: (value: unknown) => boolean): { attributes: Record<string, unknown>; withheld: string[]; copied: boolean } {
  const out = { ...a };
  const withheld: string[] = [];
  const target = typeof a.target === "string" ? notes.get(a.target) : undefined;
  const field = String(a.field);
  const contested = (a.kind === "update_fact" || a.kind === "contradiction") && Array.isArray(a.before);
  if (contested) {
    const entries = shownEntries(target, field, a.before as unknown[], context);
    if (entries.length < (a.before as unknown[]).length) { out.before = entries.length === 0 ? EXCLUDED_VALUE : entries; withheld.push("before"); }
  } else if (!valueShown(target, field, a.before, context)) { out.before = EXCLUDED_VALUE; withheld.push("before"); }
  if (typeof a.line_before === "string" && !lineShown(target, a.line_before, context)) { out.line_before = EXCLUDED_LINE; withheld.push("line_before"); }
  const copied = withheld.length > 0;
  if (copied && a.kind === "fix_structure") {
    for (const [key, words] of [["after", EXCLUDED_VALUE], ["line_after", EXCLUDED_LINE]] as const) if (a[key] !== undefined) { out[key] = words; withheld.push(key); }
  }
  if (a.why !== undefined && (copied || holds(a.why))) { delete out.why; withheld.push("why"); }
  return { attributes: out, withheld, copied };
}

function withoutHeldItems(a: Record<string, unknown>, found: ReturnType<typeof proposalWithheld>): { attributes: Record<string, unknown>; items: string[]; all: boolean } {
  const changes = listOf(a.changes);
  const links = listOf(a.links);
  const notes = listOf(a.notes).map(String);
  const held = [
    ...changes.flatMap((_change, index) => (found.changes.has(index) ? [{ change: index }] : [])),
    ...notes.flatMap((id) => (found.notes.has(id) ? [{ note: id }] : [])),
    ...links.flatMap((_link, index) => (found.links.has(index) ? [{ link: index }] : [])),
  ];
  if (held.length === 0) return { attributes: { ...a }, items: [], all: false };
  const out: Record<string, unknown> = { ...a, held };
  if (a.changes !== undefined) out.changes = changes.map((change, index) => (found.changes.has(index) && isRecord(change) ? Object.fromEntries(Object.entries(change).filter(([key]) => ["kind", "target", "field"].includes(key))) : change));
  if (Array.isArray(a.links)) out.links = links.map((link, index) => (found.links.has(index) && isRecord(link) ? { target: link.target, field: link.field } : link));
  const items = listOf(a.items).filter(isRecord)
    .filter((item) => (item.kind === "change" && found.changes.has(Number(item.ref))) || (item.kind === "note" && found.notes.has(String(item.ref))) || (item.kind === "link" && linkRefs(item.ref).some((index) => found.links.has(index))))
    .map((item) => String(item.item_id));
  if (Array.isArray(a.revisions)) out.revisions = a.revisions.filter((revision) => !(isRecord(revision) && items.includes(String(revision.item_id))));
  delete out.notion_published;
  const all = held.length === changes.length + notes.length + links.length;
  if (all) { delete out.title; delete out.why; delete out.fingerprint; if (!subjectIsId(a.subject)) delete out.subject; }
  return { attributes: out, items, all };
}

function extractReplacedByExclusion(note: Note, context: Context): boolean {
  if (note.type !== "source" || !restrictedSources(context).has(note.id)) return false;
  const lineage = lineageOf(note.id, context.sources);
  return lineage !== null && latestOf(lineage, context)?.id !== note.id && context.suppressions.some((entry) => entry.input === lineage);
}

function namedIds(a: Record<string, unknown>, id: string): Set<string> {
  const ids = new Set<string>();
  const visit = (value: unknown): void => {
    for (const text of strings(value)) { const named = PASSAGE.exec(text)?.[1] ?? text; if (NOTE_ID.test(named) && named !== id) ids.add(named); }
    if (Array.isArray(value)) value.filter(isRecord).forEach((entry) => Object.values(entry).forEach(visit));
    else if (isRecord(value)) Object.values(value).forEach(visit);
  };
  Object.values(a).forEach(visit);
  return ids;
}

function withheldNames(ids: ReadonlySet<string>, notes: NoteLookup, context: Context): { any: boolean; texts: string[] } {
  const texts = new Set<string>();
  let any = false;
  for (const id of ids) {
    const note = notes.get(id);
    if (note === undefined || note.type === "proposal" || note.type === "view") continue;
    if (!extractReplacedByExclusion(note, context) && !titleWithheld(publishableNote(note, context))) continue;
    any = true;
    for (const name of [...strings(note.attributes.title), ...strings(note.attributes.aliases)]) if (name.trim() !== "") texts.add(name);
  }
  return { any, texts: [...texts] };
}

function repeats(text: string, name: string): boolean {
  const [words, sought] = [folded(text), folded(name)];
  if (words.includes(sought)) return true;
  if (!words.endsWith("…")) return false;
  const start = words.lastIndexOf(sought.slice(0, 12));
  return start >= 0 && sought.startsWith(words.slice(start, -1));
}

export function countedTitle(name: string, changes: number, notes: number, links: number, lead = "From", subject?: string): string {
  const parts = [[changes, "change", "changes"], [notes, "new note", "new notes"], [links, "link", "links"]] as const;
  const counts = parts.filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  const joined = counts.length <= 1 ? counts.join("") : `${counts.slice(0, -1).join(", ")} and ${counts.at(-1)}`;
  const title = `${lead} ${name}${subject === undefined ? "" : `, ${subject}`}: ${joined}`;
  return title.length > 120 ? `${title.slice(0, 119)}…` : title;
}

function titleFromFields(a: Record<string, unknown>, notes: NoteLookup, context: Context): string {
  const named = (id: unknown): string => { const note = typeof id === "string" ? notes.get(id) : undefined; return note === undefined ? String(id) : nameOf(note, context); };
  if (a.kind === "review_notes") return countedTitle(named(a.source), listOf(a.changes).length, listOf(a.notes).length, listOf(a.links).length);
  const about = a.target === undefined ? "" : `${named(a.target)}: `;
  if (a.field === undefined || a.after === undefined || a.kind === "fix_structure") return `${about}${String(a.kind).replaceAll("_", " ")}`;
  const after = typeof a.after === "string" ? named(a.after) : a.after === null ? "none" : typeof a.after === "object" ? JSON.stringify(a.after) : String(a.after);
  const title = `${about}${String(a.field).replace(/^facts\./, "")} → ${after}`;
  return title.length > 120 ? `${title.slice(0, 119)}…` : title;
}
