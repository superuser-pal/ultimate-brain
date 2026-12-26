import { readFileSync, readdirSync } from "node:fs";
import { join, posix } from "node:path";

import { eligible, isLive, latestExtracts, lineageOf, noteReleased, restrictedSources, type Context, type SourceInfo, type Suppression } from "./eligibility.ts";
import { BrainError } from "./errors.ts";
import type { Note } from "./notes.ts";
import { linkMaps, viewLinksIn, type LinkMaps } from "./report-body.ts";
import { PASSAGE_REF } from "./selection.ts";
import { staysEnglish } from "../text/language.ts";

export interface Restore { input: string; extract_version: number; items: { note: string; n: number }[] }
export interface Loaded { suppressions: Suppression[]; restores: Restore[]; problems: string[] }

export function loadSuppressions(root: string, overlay?: ReadonlyMap<string, string | null>): Loaded {
  const dir = join(root, "_suppressions");
  const loaded: Loaded = { suppressions: [], restores: [], problems: [] };
  let names: string[] = [];
  try { names = readdirSync(dir).filter((name) => name.endsWith(".json")).sort(); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") loaded.problems.push(staysEnglish(`_suppressions: unreadable directory (${(error as NodeJS.ErrnoException).code ?? "error"})`));
    if (overlay === undefined) return loaded;
  }
  if (overlay !== undefined) {
    const present = new Set(names);
    for (const [name, text] of overlay) if (text === null) present.delete(name); else if (name.endsWith(".json")) present.add(name);
    names = [...present].sort();
  }
  for (const name of names) {
    try {
      const text = overlay?.get(name) ?? readFileSync(join(dir, name), "utf8");
      const value = JSON.parse(text) as { input?: unknown; records?: unknown };
      const records = Array.isArray(value.records) ? (value.records as Record<string, unknown>[]) : null;
      const valid = typeof value.input === "string" && records !== null && records.every((record) => record.kind === "restore"
        ? Number.isInteger(record.extract_version) && Array.isArray(record.items) && (record.items as unknown[]).every((item) => item !== null && typeof item === "object" && typeof (item as { note?: unknown }).note === "string" && Number.isInteger((item as { n?: unknown }).n))
        : (record.kind === undefined || (record.kind === "forget" && typeof record.written === "string")) && Number.isInteger(record.version) && Array.isArray(record.passages) && (record.passages as unknown[]).every((passage) => passage !== null && typeof passage === "object" && Number.isInteger((passage as { n?: unknown }).n)) && (record.status === "active" || record.status === "reconciled"));
      if (!valid) { loaded.problems.push(staysEnglish(`_suppressions/${name}: not a suppression record`)); continue; }
      for (const record of records!) {
        if (record.kind === "restore") loaded.restores.push({ input: value.input as string, extract_version: record.extract_version as number, items: record.items as Restore["items"] });
        else loaded.suppressions.push({ ...(record as unknown as Suppression), input: value.input as string });
      }
    } catch {
      loaded.problems.push(staysEnglish(`_suppressions/${name}: unreadable`));
    }
  }
  return loaded;
}

export function suppressionFile(input: string): string {
  return staysEnglish(`_suppressions/${[...Buffer.from(input, "utf8")].map((byte) => /[A-Za-z0-9._-]/.test(String.fromCharCode(byte)) ? String.fromCharCode(byte) : `%${byte.toString(16).toUpperCase().padStart(2, "0")}`).join("")}.json`);
}

export function inputSources(notes: readonly Note[], input: string): Note[] {
  return notes.filter((note) => note.type === "source" && (note.attributes.extract_of === input || note.attributes.source_key === `notion:${input}` || note.attributes.source_key === input));
}

export function requireSuppressions(root: string): Loaded {
  const loaded = loadSuppressions(root);
  if (loaded.problems.length > 0) throw new BrainError("SUPPRESSIONS_UNREADABLE", `Suppression records cannot be read, so nothing can be treated as eligible: ${loaded.problems.join("; ")}`);
  return loaded;
}

export function contextFor(notes: readonly Note[], loaded: Pick<Loaded, "suppressions"> & Partial<Pick<Loaded, "restores">>, awaitingRestore?: Set<string>): Context {
  const sources = new Map<string, SourceInfo>();
  for (const note of notes) {
    if (note.type === "meeting" && typeof note.attributes.source === "string") sources.set(note.id, { id: note.id, replaces: note.attributes.source, derived: true });
    if (note.type !== "source") continue;
    const a = note.attributes;
    const passages = Array.isArray(a.passages) ? (a.passages as { n: number; hash: string }[]).map((entry) => `${entry.n}:${entry.hash}`) : undefined;
    sources.set(note.id, {
      id: note.id,
      ...(typeof a.extract_of === "string" ? { extract_of: a.extract_of } : {}),
      ...(typeof a.source_key === "string" ? { source_key: a.source_key } : {}),
      ...(typeof a.replaces === "string" ? { replaces: a.replaces } : {}),
      ...(typeof a.checked_from === "string" ? { checked_from: a.checked_from } : {}),
      ...(typeof a.transcript_hash === "string" ? { transcript_hash: a.transcript_hash } : {}),
      ...(typeof a.extract_version === "number" ? { extract_version: a.extract_version } : {}),
      ...(passages === undefined ? {} : { passages }),
    });
  }
  const awaiting = new Set(awaitingRestore ?? []);
  const restored = new Set<string>();
  const context: Context = { sources, suppressions: loaded.suppressions, awaitingRestore: awaiting, restored };
  let withheld: Set<string> | undefined;
  context.withheldPaths = () => (withheld ??= withheldNotePaths(notes, context));
  const latest = latestExtracts(context);
  for (const [input, info] of latest) {
    const version = info.extract_version ?? 0;
    const removed = new Set(loaded.suppressions.filter((entry) => entry.input === input && entry.version < version).flatMap((entry) => entry.passages.map((passage) => `${passage.transcript_hash}|${passage.n}`)));
    for (const entry of info.passages ?? []) {
      const n = entry.split(":")[0]!;
      if (removed.has(`${info.transcript_hash}|${n}`)) awaiting.add(`${input}|${info.transcript_hash}|${n}`);
    }
    for (const entry of (loaded.restores ?? []).filter((candidate) => candidate.input === input && candidate.extract_version <= version)) {
      for (const item of entry.items) {
        const removedAfter = loaded.suppressions.some((s) => s.input === input && s.version > entry.extract_version && s.version <= version && s.passages.some((p) => p.n === item.n && p.transcript_hash === info.transcript_hash));
        if (!removedAfter) restored.add(`${input}|${info.transcript_hash}|${item.n}|${item.note}`);
      }
    }
  }
  return context;
}

export interface Restriction { whole: boolean; lines: Set<number>; timeline: Set<number>; facts: Set<string>; summary: boolean }
const NONE = (): Restriction => ({ whole: false, lines: new Set(), timeline: new Set(), facts: new Set(), summary: false });
const CONTENT = /^(?!\s*$)/;
const CONTENT_LENIENT = /^(?!#{1,6}\s|<!--|\s*$)/;
const INPUT_REF = /^(?:(?:src|mtg)-[0-9a-z]{8}|(?:notion|url|file):.+)$/;

function namesInput(id: string, context: Context): boolean {
  return context.sources.has(id) || INPUT_REF.test(id);
}

export function restrictionOf(note: Note, context: Context, only?: ReadonlySet<string>): Restriction {
  const result = NONE();
  if (note.type === "proposal" || note.type === "view") return result;
  const inScope = context.suppressions.filter((entry) => only === undefined || only.has(entry.input));
  const active = new Set(inScope.filter((entry) => entry.status === "active").map((entry) => entry.input));
  const pending = (context.awaitingRestore?.size ?? 0) > 0;
  if (note.type === "source") {
    result.whole = restrictedSources(context).has(note.id);
    if (!result.whole && pending && note.attributes.extract === true) {
      const input = note.attributes.extract_of;
      const lines = note.body.split(/\r?\n/);
      let hidden = false;
      lines.forEach((text, index) => {
        const marker = /^<!-- passage ¶(\d+) item [^>]*-->$/.exec(text);
        if (marker !== null) hidden = context.awaitingRestore!.has(`${String(input)}|${String(note.attributes.transcript_hash)}|${marker[1]}`);
        if (hidden) result.lines.add(index);
      });
    }
    return result;
  }
  const sources = [...(Array.isArray(note.attributes.sources) ? note.attributes.sources : []), ...(typeof note.attributes.source === "string" ? [note.attributes.source] : [])].filter((value): value is string => typeof value === "string");
  const cleared = Array.isArray(note.attributes.lineage_cleared) ? (note.attributes.lineage_cleared as string[]) : [];
  const claim = { entries: [], lineage_cleared: cleared, note: note.id };
  const required = new Set<string>();
  const ever = new Set(inScope.map((entry) => entry.input));
  const restsOnScope = (entries: readonly { source: string }[]): boolean => only === undefined || entries.some((entry) => {
    const lineage = lineageOf(entry.source, context.sources);
    return lineage === null ? [...active].some((input) => !cleared.includes(input)) : only.has(lineage);
  });
  const addLineage = (id: string) => {
    if (!namesInput(id, context)) return;
    const lineage = lineageOf(id, context.sources);
    if (lineage === null) for (const input of active) required.add(input);
    else if (ever.has(lineage)) required.add(lineage);
  };
  sources.forEach(addLineage);
  const bodyLines = note.body.split(/\r?\n/).map((text) => ({ text, refs: [...text.matchAll(PASSAGE_REF)] }));
  for (const line of bodyLines) for (const ref of line.refs) addLineage(ref[1] ?? "");

  const timeline = Array.isArray(note.attributes.timeline) ? (note.attributes.timeline as Record<string, unknown>[]) : [];
  timeline.forEach((entry, index) => {
    if (typeof entry.source !== "string") return;
    const passage = typeof entry.passage === "string" ? /^(src-[0-9a-z]{8})#¶(\d+):([0-9a-f]{8})$/.exec(entry.passage) : null;
    addLineage(passage?.[1] ?? entry.source);
    if (passage === null && !namesInput(entry.source, context)) return;
    const entries = [{ source: passage?.[1] ?? entry.source, ...(passage === null ? {} : { passage: { n: Number(passage[2]), hash: passage[3]! } }) }];
    if (!eligible({ ...claim, entries }, context) && restsOnScope(entries)) result.timeline.add(index);
  });
  const facts = note.attributes.facts !== null && typeof note.attributes.facts === "object" ? (note.attributes.facts as Record<string, unknown>) : {};
  let unsupportedFact = false;
  for (const [key, value] of Object.entries(facts)) {
    const support = timeline.flatMap((entry, index) => entry.field === key && entry.assessment === "accepted" && String(entry.value) === String(value) ? [index] : []);
    if (support.length === 0) unsupportedFact = true;
    else if (support.every((index) => result.timeline.has(index))) result.facts.add(key);
  }

  for (const [index, line] of bodyLines.entries()) {
    if (line.refs.length === 0) continue;
    const entries = line.refs.map((match) => ({ source: match[1] ?? "", passage: { n: Number(match[2]), hash: match[3] ?? "" } }));
    if (!eligible({ ...claim, entries }, context) && restsOnScope(entries)) result.lines.add(index);
  }
  if (required.size === 0) return result;
  const activeNeeded = [...required].filter((input) => active.has(input));
  result.summary = [...required].some((input) => !cleared.includes(input));
  const resolved = { ...context, suppressions: context.suppressions.filter((entry) => activeNeeded.includes(entry.input)) };
  const releasedActive = activeNeeded.length === 0 || noteReleased({ lineage_cleared: cleared }, resolved);
  const releasedAll = [...required].every((input) => cleared.includes(input));
  const strict = activeNeeded.length > 0 && !releasedActive;
  if (!strict && releasedAll) return result;
  const unmapped = bodyLines.some((line) => line.refs.length === 0 && (strict ? CONTENT : CONTENT_LENIENT).test(line.text));
  if (unmapped || unsupportedFact) result.whole = true;
  return result;
}

function nothingLeft(note: Note, restriction: Restriction): boolean {
  if (restriction.lines.size === 0 && restriction.timeline.size === 0) return false;
  if (note.body.split(/\r?\n/).some((text, index) => !restriction.lines.has(index) && CONTENT_LENIENT.test(text))) return false;
  const facts = note.attributes.facts !== null && typeof note.attributes.facts === "object" ? Object.keys(note.attributes.facts as Record<string, unknown>) : [];
  return facts.every((key) => restriction.facts.has(key));
}

export function holdsText(line: string): boolean {
  return CONTENT_LENIENT.test(line);
}

export function nothingLeftWithout(note: Note, restriction: Restriction): boolean {
  if (note.body.split(/\r?\n/).some((text, index) => !restriction.lines.has(index) && CONTENT_LENIENT.test(text))) return false;
  const timeline = Array.isArray(note.attributes.timeline) ? note.attributes.timeline : [];
  if (timeline.some((_, index) => !restriction.timeline.has(index))) return false;
  const facts = note.attributes.facts !== null && typeof note.attributes.facts === "object" ? Object.keys(note.attributes.facts as Record<string, unknown>) : [];
  return facts.every((key) => restriction.facts.has(key));
}

export function eligibleNote(note: Note, context: Context): Note | null {
  const restriction = restrictionOf(note, context);
  if (restriction.whole || nothingLeft(note, restriction)) return null;
  return partlyRestricted(note, restriction);
}

function partlyRestricted(note: Note, restriction: Restriction): Note {
  if (restriction.lines.size === 0 && restriction.timeline.size === 0 && restriction.facts.size === 0 && !restriction.summary) return note;
  const body = note.body.split(/(\r?\n)/).map((text, index) => index % 2 === 0 && restriction.lines.has(index / 2) ? " ".repeat(text.length) : text).join("");
  const attributes = { ...note.attributes };
  if (restriction.summary || restriction.lines.size > 0 || restriction.timeline.size > 0) { delete attributes.summary; delete attributes.aliases; }
  if (Array.isArray(attributes.timeline)) attributes.timeline = attributes.timeline.filter((_, index) => !restriction.timeline.has(index));
  if (attributes.facts !== null && typeof attributes.facts === "object") attributes.facts = Object.fromEntries(Object.entries(attributes.facts).filter(([key]) => !restriction.facts.has(key)));
  return { ...note, body, attributes };
}

export function eligibleNotes(notes: readonly Note[], loaded: Pick<Loaded, "suppressions"> & Partial<Pick<Loaded, "restores">>): AnswerNote[] {
  const context = contextFor(notes, loaded);
  return notes.flatMap((note) => { const kept = answerNote(note, context); return kept === null ? [] : [kept]; });
}

export function indexNotes(notes: readonly Note[], loaded: Pick<Loaded, "suppressions"> & Partial<Pick<Loaded, "restores">>, views?: { exists: (path: string) => boolean }): AnswerNote[] {
  const context = contextFor(notes, loaded);
  const dependencies = views === undefined ? undefined : viewDependencies(notes, views.exists);
  return notes.map((note) => {
    if (note.type === "view" && dependencies !== undefined && withheldView(note, dependencies, context) !== null) return withheldViewForm(note);
    const published = publishableNote(note, context);
    return note.type === "source" && fileNameWithheld(note, context) ? withoutFileName(published) : published;
  });
}

function fileNameWithheld(source: Note, context: Context): boolean {
  const restriction = restrictionOf(source, context);
  return restriction.whole || hasRestrictedClaim(restriction);
}

function withoutFileName(source: AnswerNote): AnswerNote {
  const { file_name: _withheld, ...attributes } = source.attributes;
  return { ...source, attributes };
}

export function publishableNote(note: Note, context: Context): AnswerNote {
  const restriction = restrictionOf(note, context);
  if (restriction.whole) {
    const attributes = { ...note.attributes };
    delete attributes.summary;
    delete attributes.aliases;
    if ("facts" in attributes) attributes.facts = {};
    if ("timeline" in attributes) attributes.timeline = [];
    const stripped = { ...note, attributes, body: "" };
    return note.type === "source" ? stripped : awaitingCleanup(stripped);
  }
  const kept = partlyRestricted(note, restriction);
  return withoutWithheldLinks(note.type !== "source" && hasRestrictedClaim(restriction) ? awaitingCleanup(kept) : kept, context);
}

export function publishedTitle(note: Note): string | undefined {
  if (titleWithheld(note)) return citeLabel(note);
  return typeof note.attributes.title === "string" ? note.attributes.title : undefined;
}

export function restsOnExcluded(source: unknown, text: string | null, context: Context): boolean {
  if (context.suppressions.length === 0) return false;
  const sources = typeof source === "string" ? [source] : [];
  const claims = text === null ? [] : text.split(/\r?\n/).filter((line) => [...line.matchAll(PASSAGE_REF)].length > 0);
  if (claims.length > 0) {
    const body = claims.join("\n");
    const note: Note = { id: "", type: "decision", path: "", attributes: { sources }, body, raw: body };
    return restrictionOf(note, context).lines.size > 0;
  }
  return sources.some((id) => restrictedSources(context).has(id));
}

export const PASSAGE = /^(src-[0-9a-z]{8})#¶(\d+):([0-9a-f]{8})$/;

export function passageLive(passage: string, context: Context): boolean {
  const ref = PASSAGE.exec(passage);
  if (ref !== null) return isLive({ source: ref[1]!, passage: { n: Number(ref[2]), hash: ref[3]! } }, { entries: [] }, context);
  if (!namesInput(passage, context)) return true;
  return isLive({ source: passage }, { entries: [] }, context);
}

export interface Support { source: unknown; passages: unknown; text: string | null }

export function withheldSupport(support: Support, context: Context): boolean {
  if (context.suppressions.length === 0) return false;
  if (support.passages === undefined) {
    if (restsOnExcluded(support.source, support.text, context)) return true;
    return typeof support.source !== "string" || !passageLive(support.source, context);
  }
  if (support.text !== null && citesPassage(support.text) && restsOnExcluded(support.source, support.text, context)) return true;
  if (!Array.isArray(support.passages) || support.passages.length === 0) return true;
  return support.passages.some((passage) => typeof passage !== "string" || !passageLive(passage, context));
}

export function citesPassage(text: string): boolean {
  return [...text.matchAll(PASSAGE_REF)].length > 0;
}

function stamp(value: unknown): number {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value) ? Date.parse(value) : Number.NaN;
}

export interface WithheldView { readonly cause: "dependency" | "stale" | "unreadable"; readonly rebuild: "refresh" | "views" }

export interface ViewDependencies {
  readonly byId: ReadonlyMap<string, Note>;
  readonly links: (view: Note) => { linked: readonly string[]; gone: boolean };
  readonly captured: () => ReadonlyMap<string, number>;
}

export function viewDependencies(notes: readonly Note[], exists: (path: string) => boolean, maps: LinkMaps = linkMaps(notes)): ViewDependencies {
  const cache = new Map<string, { linked: readonly string[]; gone: boolean }>();
  const byId = new Map(notes.map((note) => [note.id, note]));
  let captured: ReadonlyMap<string, number> | undefined;
  return {
    byId,
    captured: () => captured ??= capturedTimes(byId.values()),
    links: (view) => { let links = cache.get(view.id); if (links === undefined) { links = viewLinksIn(maps, view, exists); cache.set(view.id, links); } return links; },
  };
}

function capturedTimes(notes: Iterable<Note>): ReadonlyMap<string, number> {
  const captured = new Map<string, number>();
  for (const note of notes) {
    const key = `${String(note.attributes.extract_of)}\u0000${String(note.attributes.extract_version)}`;
    if (note.type === "source" && typeof note.attributes.extract_of === "string" && typeof note.attributes.extract_version === "number" && !captured.has(key)) captured.set(key, stamp(note.attributes.captured));
  }
  return captured;
}

export function withheldView(view: Note, dependencies: ViewDependencies, context: Context): WithheldView | null {
  const rebuild = view.attributes.view_kind === "report" || view.attributes.view_kind === "weekly_review" ? "refresh" : "views";
  const verdict = judgeView(view, dependencies, context, new Set());
  return verdict === null ? null : { cause: verdict, rebuild };
}

function judgeView(view: Note, dependencies: ViewDependencies, context: Context, judging: Set<string>): WithheldView["cause"] | null {
  judging.add(view.id);
  const from = view.attributes.generated_from;
  const provenance = Array.isArray(from) && from.every((id) => typeof id === "string") ? from as string[] : null;
  const links = dependencies.links(view);
  if (links.gone) return "dependency";
  const subject = view.attributes.view_kind === "report" && typeof view.attributes.subject === "string" ? [view.attributes.subject] : [];
  for (const id of new Set([...(provenance ?? []), ...links.linked, ...subject])) {
    const note = dependencies.byId.get(id);
    if (view.attributes.view_kind === "weekly_review" && note?.type === "proposal") continue;
    if (note === undefined || !dependencyEligible(note, dependencies, context, judging)) return "dependency";
  }
  if (view.attributes.view_kind !== "report") return provenance === null ? "unreadable" : null;
  const written = stamp(view.attributes.generated_at);
  const captured = dependencies.captured();
  let unreadable = provenance === null || Number.isNaN(written);
  for (const record of context.suppressions) {
    const time = record.kind === "forget" ? stamp(record.written) : captured.get(`${record.input}\u0000${String(record.version)}`) ?? Number.NaN;
    if (Number.isNaN(time)) unreadable = true;
    else if (!Number.isNaN(written) && !(written > time)) return "stale";
  }
  return unreadable ? "unreadable" : null;
}

function dependencyEligible(note: Note, dependencies: ViewDependencies, context: Context, judging: Set<string>): boolean {
  if (note.type === "proposal" || note.type === "memory") return false;
  if (note.type === "view") return judging.has(note.id) || judgeView(note, dependencies, context, judging) === null;
  return nothingRestricted(note, context);
}

export function nothingRestricted(note: Note, context: Context): boolean {
  const restriction = restrictionOf(note, context);
  return !(restrictsClaims(restriction) || restriction.summary);
}

export function restrictsClaims(restriction: Restriction): boolean {
  return restriction.whole || hasRestrictedClaim(restriction);
}

function withheldViewForm(view: Note): AnswerNote {
  const attributes = { ...view.attributes };
  delete attributes.title;
  delete attributes.summary;
  delete attributes.aliases;
  return { ...view, attributes, titleWithheld: true };
}

export type AnswerNote = Note & { readonly titleWithheld?: true };

const CONTENT_FREE = new Set([
  "id", "type", "created", "updated", "reach", "lifecycle", "assessment", "date", "valid_from", "valid_until", "lineage_cleared", "area", "projects", "sources",
  "relations", "facts", "timeline", "notion", "last_synced", "notion_fields",
  "domain", "org", "goal", "client", "people", "attendees", "source", "decisions", "questions", "tasks", "passage", "decided_in", "deciders", "workflow",
  "kind", "raised_in", "dropped", "task", "origin", "promoted_from", "scope", "areas", "stacks", "confidence", "stance",
  "source_key", "pulled_by", "keys_removed", "content_hash", "captured", "origin_edited", "attached_to", "extract", "extract_of", "extract_version", "transcript_hash", "selection",
  "passages", "replaces", "task_items", "repo", "commit", "converter", "notion_text", "notion_parts",
]);
const FREE_TEXT = new Set(["title", "summary", "aliases", "tags", "why", "digest", "only_keep", "keep", "file_name", "repo_path", "notion_published", "answer"]);
export const NOTE_ID = /^(?:area|dom|gol|prj|per|org|mtg|dec|que|con|ref|src|mem|prp|vw)-[0-9a-z]{8}$/;
const DATE = /^\d{4}-\d{2}(?:-\d{2}(?:T[0-9:.]+Z)?)?$/;
const FIXED_SECTIONS: Readonly<Record<string, readonly string[]>> = { decision: ["## Decision", "## Context", "## Consequences", "## Sources"] };
const HEADING = /^ {0,3}#{1,6}(?:\s|$)/;

function contentFree(value: unknown): boolean {
  if (value === null || typeof value === "number" || typeof value === "boolean") return true;
  if (typeof value === "string") return NOTE_ID.test(value) || DATE.test(value);
  if (Array.isArray(value)) return value.every(contentFree);
  if (typeof value === "object") return Object.values(value as Record<string, unknown>).every(contentFree);
  return false;
}

function hasRestrictedClaim(restriction: Restriction): boolean {
  return restriction.lines.size > 0 || restriction.timeline.size > 0 || restriction.facts.size > 0;
}

function awaitingCleanup(note: Note): AnswerNote {
  const attributes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(note.attributes)) {
    if (key === "answer" && typeof value === "string" && NOTE_ID.test(value)) attributes[key] = value;
    else if (FREE_TEXT.has(key)) continue;
    else if (CONTENT_FREE.has(key) || contentFree(value)) attributes[key] = value;
  }
  if (Array.isArray(attributes.timeline)) {
    attributes.timeline = (attributes.timeline as unknown[]).map((entry) => {
      if (entry === null || typeof entry !== "object" || !("note" in entry)) return entry;
      const { note: _note, ...rest } = entry as Record<string, unknown>;
      return rest;
    });
  }
  const fixed = FIXED_SECTIONS[note.type] ?? [];
  let comment = false;
  const body = note.body.split(/(\r?\n)/).map((text, index) => {
    if (index % 2 === 1) return text;
    const opens = !comment && text.trimStart().startsWith("<!--");
    const hidden = comment || opens || (HEADING.test(text) && !fixed.includes(text.trimEnd()));
    if (opens || comment) comment = !text.includes("-->", opens ? text.indexOf("<!--") + 4 : 0);
    return hidden ? " ".repeat(text.length) : text;
  }).join("");
  return { ...note, attributes, body, titleWithheld: true };
}

function withheldNotePaths(notes: readonly Note[], context: Context): Set<string> {
  const paths = new Set<string>();
  if (context.suppressions.length === 0) return paths;
  for (const note of notes) {
    if (note.type === "source" || note.type === "proposal" || note.type === "view") continue;
    const restriction = restrictionOf(note, context);
    if (restriction.whole || hasRestrictedClaim(restriction) || nothingLeft(note, restriction)) paths.add(note.path);
  }
  return paths;
}

export const BODY_LINK = /(!?)\[((?:\\.|[^\]\\])*)\]\(\s*(?:<([^>\n]*)>|([^)\s]+))(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?\s*\)/g;
const LINK_DEFINITION = /^ {0,3}\[(?:\\.|[^\]\\])+\]:[ \t]*(?:<([^>\n]*)>|(\S+))(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?[ \t]*$/gm;
export const ANGLE_TARGET = /<([^>\s:]+\.md(?:[?#][^>\s]*)?)>/gi;

export function withoutWithheldLinks<T extends Note>(note: T, context: Context): T {
  const withheld = context.withheldPaths?.();
  if (withheld === undefined || withheld.size === 0) return note;
  const folder = posix.dirname(note.path);
  const names = (target: string): boolean => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) return false;
    let decoded = target.split(/[?#]/)[0]!;
    try { decoded = decodeURIComponent(decoded); } catch {}
    return withheld.has(posix.normalize(posix.join(folder, decoded)));
  };
  const body = note.body
    .replace(BODY_LINK, (link, _image: string, text: string, angled: string | undefined, bare: string | undefined) => names((angled ?? bare ?? "").trim()) ? text : link)
    .replace(LINK_DEFINITION, (line, angled: string | undefined, bare: string | undefined) => names((angled ?? bare ?? "").trim()) ? " ".repeat(line.length) : line)
    .replace(ANGLE_TARGET, (link, target: string) => names(target) ? "" : link);
  return body === note.body ? note : { ...note, body };
}

export function answerNote(note: Note, context: Context): AnswerNote | null {
  const restriction = restrictionOf(note, context);
  if (restriction.whole || nothingLeft(note, restriction)) return null;
  const kept = partlyRestricted(note, restriction);
  return withoutWithheldLinks(hasRestrictedClaim(restriction) ? awaitingCleanup(kept) : kept, context);
}

export function titleWithheld(note: Note): boolean {
  return (note as AnswerNote).titleWithheld === true;
}

export function citeLabel(note: Note): string {
  return staysEnglish(`${note.type} ${note.id}, title withheld: awaiting cleanup`);
}
