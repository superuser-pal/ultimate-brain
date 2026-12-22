import { isRecord } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { reportLinks } from "./report-body.ts";
import { PASSAGE_REF } from "./selection.ts";
import { contextFor, viewDependencies, withheldView, type Loaded } from "./suppressions.ts";
import { hashOf } from "./weekly-state.ts";

export type Fingerprints = Record<string, string>;
export type ReportInputs = Record<string, Fingerprints>;
export interface ChangedEvidence { id: string; type: string; groups: string[] }
export interface Freshness { status: "fresh" | "stale" | "unknown"; message: string | null; changed: ChangedEvidence[] }

export const UNKNOWN_FRESHNESS = "Can't tell; refresh to track.";
const CITE_LABEL = /\b([a-z_]+) ([a-z]+-[0-9a-z]{8}), title withheld: awaiting cleanup\b/g;
const GROUP_WORDS: Readonly<Record<string, string>> = { facts: "has changed facts", timeline: "has a changed timeline", version: "has a newer source version or other cited passages" };
const GROUP_ORDER = ["supersession", "facts", "timeline", "version"];

const held = (value: unknown): { present: boolean; value: unknown } => (value === undefined ? { present: false, value: null } : { present: true, value });

function relationTarget(note: Note, type: string): string | undefined {
  const relations = Array.isArray(note.attributes.relations) ? note.attributes.relations : [];
  const found = relations.filter(isRecord).filter((relation) => relation.type === type && typeof relation.target === "string").map((relation) => String(relation.target)).sort(compareCodePoints);
  return found.length === 0 ? undefined : found.join(",");
}

function latestSource(note: Note, replacedBy: ReadonlyMap<string, Note>): string {
  let current = note;
  const seen = new Set([note.id]);
  for (let next = replacedBy.get(current.id); next !== undefined && !seen.has(next.id); next = replacedBy.get(current.id)) { seen.add(next.id); current = next; }
  return current.id;
}

function fingerprintsOf(note: Note, replacedBy: ReadonlyMap<string, Note>, passages: readonly string[]): Fingerprints {
  const a = note.attributes;
  const supersession = { superseded_by: held(relationTarget(note, "superseded_by")), ...(note.type === "decision" ? { assessment: held(a.assessment === "superseded" ? a.assessment : undefined), valid_until: held(a.valid_until) } : {}) };
  const out: Fingerprints = { facts: hashOf(held(a.facts)), timeline: hashOf(held(a.timeline)), supersession: hashOf(supersession) };
  if (note.type === "source") out.version = hashOf({ latest: latestSource(note, replacedBy), passages: [...passages].sort(compareCodePoints) });
  return out;
}

export function citedEvidence(notes: readonly Note[], body: string, subject?: string): string[] {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const ids = new Set(reportLinks({ notes }, body, true).linked);
  for (const match of body.matchAll(CITE_LABEL)) if (byId.get(match[2]!)?.type === match[1]) ids.add(match[2]!);
  for (const match of body.matchAll(new RegExp(PASSAGE_REF.source, "g"))) if (byId.has(match[1]!)) ids.add(match[1]!);
  if (subject !== undefined && byId.has(subject)) ids.add(subject);
  return [...ids].filter((id) => { const type = byId.get(id)!.type; return type !== "memory" && type !== "proposal" && type !== "view"; }).sort(compareCodePoints);
}

function passagesBySource(body: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const match of body.matchAll(new RegExp(PASSAGE_REF.source, "g"))) out.set(match[1]!, [...new Set([...(out.get(match[1]!) ?? []), `¶${match[2]}:${match[3]}`])]);
  return out;
}

function replacements(notes: readonly Note[]): Map<string, Note> {
  const out = new Map<string, Note>();
  for (const note of notes) if (note.type === "source" && typeof note.attributes.replaces === "string" && !out.has(note.attributes.replaces)) out.set(note.attributes.replaces, note);
  return out;
}

export function reportInputs(notes: readonly Note[], body: string, subject?: string): ReportInputs {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const replacedBy = replacements(notes);
  const passages = passagesBySource(body);
  return Object.fromEntries(citedEvidence(notes, body, subject).map((id) => [id, fingerprintsOf(byId.get(id)!, replacedBy, passages.get(id) ?? [])]));
}

function completeRecord(value: unknown): value is ReportInputs {
  return isRecord(value) && Object.values(value).every((entry) => isRecord(entry) && Object.values(entry).every((hash) => typeof hash === "string"));
}

export function reportFreshness(report: Note, notes: readonly Note[]): Freshness {
  const recorded = report.attributes.report_inputs;
  if (!completeRecord(recorded)) return { status: "unknown", message: UNKNOWN_FRESHNESS, changed: [] };
  const subject = typeof report.attributes.subject === "string" ? report.attributes.subject : undefined;
  const cited = citedEvidence(notes, report.body, subject);
  if (cited.some((id) => recorded[id] === undefined)) return { status: "unknown", message: UNKNOWN_FRESHNESS, changed: [] };
  const byId = new Map(notes.map((note) => [note.id, note]));
  const current = reportInputs(notes, report.body, subject);
  const changed: ChangedEvidence[] = [];
  for (const id of Object.keys(recorded).sort(compareCodePoints)) {
    const note = byId.get(id);
    if (note === undefined) continue;
    const now = current[id] ?? fingerprintsOf(note, replacements(notes), []);
    const before = recorded[id]!;
    const groups = GROUP_ORDER.filter((group) => (before[group] ?? null) !== (now[group] ?? null));
    if (groups.length > 0) changed.push({ id, type: note.type, groups });
  }
  if (changed.length === 0) return { status: "fresh", message: null, changed };
  const words = (id: string, group: string) => group !== "supersession" ? GROUP_WORDS[group]! : relationTarget(byId.get(id)!, "superseded_by") === undefined ? "has a changed supersession" : "was superseded";
  const parts = changed.map(({ id, type, groups }) => `${type} ${id} ${groups.map((group) => words(id, group)).join(" and ")}`);
  return { status: "stale", message: `Stale: ${parts.join("; ")}. Refresh this report.`, changed };
}

export function freshnessLabel(freshness: Freshness): string | null {
  return freshness.status === "fresh" ? null : freshness.message;
}

const LABEL_LINE = /^(?:Stale: [^\n]*Refresh this report\.|Can't tell; refresh to track\.)\n+/;

export function withoutFreshnessLine(markdown: string): string {
  return markdown.replace(LABEL_LINE, "");
}

export interface FreshnessEntry { id: string; status: "stale" | "unknown"; message: string }

export function reportFreshnessList(notes: readonly Note[], exists: (path: string) => boolean, loaded: Pick<Loaded, "suppressions"> & Partial<Pick<Loaded, "restores">>): FreshnessEntry[] {
  const reports = notes.filter((note) => note.type === "view" && note.attributes.view_kind === "report");
  if (reports.length === 0) return [];
  const context = contextFor(notes, loaded);
  const dependencies = viewDependencies(notes, exists);
  const out: FreshnessEntry[] = [];
  for (const report of reports) {
    if (withheldView(report, dependencies, context) !== null) continue;
    const freshness = reportFreshness(report, notes);
    if (freshness.status !== "fresh") out.push({ id: report.id, status: freshness.status, message: freshness.message! });
  }
  return out.sort((a, b) => compareCodePoints(a.id, b.id));
}
