import { isRecord } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { linkMaps, reportLinksIn, type LinkMaps } from "./report-body.ts";
import { PASSAGE_REF } from "./selection.ts";
import { contextFor, viewDependencies, withheldView, type Loaded } from "./suppressions.ts";
import { hashOf } from "./weekly-state.ts";
import { LANGUAGES } from "../text/language.ts";
import { freshnessTexts } from "../text/status.ts";

export type Fingerprints = Record<string, string>;
export type ReportInputs = Record<string, Fingerprints>;
export interface ChangedEvidence { id: string; type: string; groups: Group[] }
export interface Freshness { status: "fresh" | "stale" | "unknown"; message: string | null; changed: ChangedEvidence[] }

const CITE_LABEL = /\b([a-z_]+) ([a-z]+-[0-9a-z]{8}), title withheld: awaiting cleanup\b/g;
const GROUP_ORDER = ["supersession", "facts", "timeline", "version"] as const;
type Group = (typeof GROUP_ORDER)[number];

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

interface EvidenceMaps { readonly byId: ReadonlyMap<string, Note>; readonly replacedBy: ReadonlyMap<string, Note>; readonly links: LinkMaps }

function evidenceMaps(notes: readonly Note[], links: LinkMaps = linkMaps(notes)): EvidenceMaps {
  return { byId: new Map(notes.map((note) => [note.id, note])), replacedBy: replacements(notes), links };
}

function citedEvidence({ byId, links }: EvidenceMaps, body: string, subject?: string): string[] {
  const ids = new Set(reportLinksIn(links, body, true).linked);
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
  return inputsOf(evidenceMaps(notes), body, subject);
}

function inputsOf(maps: EvidenceMaps, body: string, subject?: string): ReportInputs {
  const { byId, replacedBy } = maps;
  const passages = passagesBySource(body);
  return Object.fromEntries(citedEvidence(maps, body, subject).map((id) => [id, fingerprintsOf(byId.get(id)!, replacedBy, passages.get(id) ?? [])]));
}

function completeRecord(value: unknown): value is ReportInputs {
  return isRecord(value) && Object.values(value).every((entry) => isRecord(entry) && Object.values(entry).every((hash) => typeof hash === "string"));
}

export function reportFreshness(report: Note, notes: readonly Note[]): Freshness {
  return freshnessIn(evidenceMaps(notes), report);
}

function freshnessIn(maps: EvidenceMaps, report: Note): Freshness {
  const recorded = report.attributes.report_inputs;
  const said = freshnessTexts();
  if (!completeRecord(recorded)) return { status: "unknown", message: said.unknown, changed: [] };
  const subject = typeof report.attributes.subject === "string" ? report.attributes.subject : undefined;
  const cited = citedEvidence(maps, report.body, subject);
  if (cited.some((id) => recorded[id] === undefined)) return { status: "unknown", message: said.unknown, changed: [] };
  const { byId, replacedBy } = maps;
  const current = inputsOf(maps, report.body, subject);
  const changed: ChangedEvidence[] = [];
  for (const id of Object.keys(recorded).sort(compareCodePoints)) {
    const note = byId.get(id);
    if (note === undefined) continue;
    const now = current[id] ?? fingerprintsOf(note, replacedBy, []);
    const before = recorded[id]!;
    const groups = GROUP_ORDER.filter((group) => (before[group] ?? null) !== (now[group] ?? null));
    if (groups.length > 0) changed.push({ id, type: note.type, groups });
  }
  if (changed.length === 0) return { status: "fresh", message: null, changed };
  const words = (id: string, group: Group) => group !== "supersession" ? said.groups[group] : relationTarget(byId.get(id)!, "superseded_by") === undefined ? said.changed_supersession : said.superseded;
  const types: Readonly<Record<string, string>> = said.types;
  const parts = changed.map(({ id, type, groups }) => `${types[type] ?? type} ${id} ${groups.map((group) => words(id, group)).join(said.and)}`);
  return { status: "stale", message: said.stale(parts.join("; ")), changed };
}

export function freshnessLabel(freshness: Freshness): string | null {
  return freshness.status === "fresh" ? null : freshness.message;
}

const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const LABEL_LINE = new RegExp(`^(?:${LANGUAGES.flatMap((each) => {
  const { stale, unknown } = freshnessTexts.all[each];
  return [stale("\n").split("\n").map(literal).join("[^\\n]*"), literal(unknown)];
}).join("|")})\\n+`);

export function withoutFreshnessLine(markdown: string): string {
  return markdown.replace(LABEL_LINE, "");
}

export interface FreshnessEntry { id: string; status: "stale" | "unknown"; message: string }

export function reportFreshnessList(notes: readonly Note[], exists: (path: string) => boolean, loaded: Pick<Loaded, "suppressions"> & Partial<Pick<Loaded, "restores">>, links: LinkMaps = linkMaps(notes)): FreshnessEntry[] {
  const reports = notes.filter((note) => note.type === "view" && note.attributes.view_kind === "report");
  if (reports.length === 0) return [];
  const context = contextFor(notes, loaded);
  const dependencies = viewDependencies(notes, exists, links);
  const maps = evidenceMaps(notes, links);
  const out: FreshnessEntry[] = [];
  for (const report of reports) {
    if (withheldView(report, dependencies, context) !== null) continue;
    const freshness = freshnessIn(maps, report);
    if (freshness.status !== "fresh") out.push({ id: report.id, status: freshness.status, message: freshness.message! });
  }
  return out.sort((a, b) => compareCodePoints(a.id, b.id));
}
