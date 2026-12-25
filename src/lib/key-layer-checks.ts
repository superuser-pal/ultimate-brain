import { computeFindings, dayMonth, dayMonthYear } from "./assistant-findings.ts";
import { isRecord } from "./input.ts";
import type { KeyArea, KeyItems, KeyNote, KeyProject } from "./key-layer.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import type { PackMemory } from "./recall.ts";
import { belongsToProject } from "./views.ts";
import { findingsTexts } from "../text/findings.ts";

const DAY_MS = 86_400_000;
const SUMMARY_BEHIND_DAYS = 60;
const PERSON_QUIET_DAYS = 60;
const MEMORY_OLD_DAYS = 180;

export type LayerCheckName = "project-ended" | "project-idle" | "brief-old" | "person-quiet" | "memory-old";
export interface LayerCheck { check: LayerCheckName; id: string; text: string }
export type CheckedItems = KeyItems & { memories: PackMemory[] };

export function checkLayer(layer: CheckedItems, notes: readonly Note[], config: Record<string, unknown>, today: string): LayerCheck[] {
  const ended = layer.projects.filter((project) => isDate(project.ends) && project.ends.slice(0, 10) < today);
  const idleDays = idleProjects(notes, config, today);
  const changed = new Map(notes.map((note) => [note.id, dateOf(note.attributes.updated) ?? dateOf(note.attributes.created)]));
  const created = new Map(notes.map((note) => [note.id, dateOf(note.attributes.created)]));
  const said = findingsTexts().layer;
  const titled = [...layer.areas, ...layer.projects].sort(byTitle);

  return [
    ...[...ended].sort(byTitle).map((project) => found("project-ended", project, said.project_ended(project.title, dayMonth(project.ends!)))),
    ...[...layer.projects].sort(byTitle).filter((project) => idleDays.has(project.id) && !ended.includes(project))
      .map((project) => found("project-idle", project, said.project_idle(project.title, idleDays.get(project.id)!))),
    ...titled.filter((item) => {
      const newest = newestDate(notes.filter((note) => isReviewedDecisionOrMeeting(note) && belongsTo(note, item)).map((note) => dateOf(note.attributes.date)));
      const own = changed.get(item.id) ?? null;
      return newest !== null && own !== null && daysBetween(own, newest) >= SUMMARY_BEHIND_DAYS;
    }).map((item) => found("brief-old", item, said.brief_old(item.title))),
    ...[...layer.people].sort(byTitle).flatMap((person) => {
      const last = newestDate(notes.map((note) => namedOn(note, person.id))) ?? created.get(person.id) ?? null;
      const quiet = last === null ? 0 : daysBetween(last, today);
      return quiet >= PERSON_QUIET_DAYS ? [found("person-quiet", person, said.person_quiet(person.title, quiet))] : [];
    }),
    ...layer.memories.filter((memory) => isDate(memory.updated) && daysBetween(memory.updated, today) >= MEMORY_OLD_DAYS)
      .sort((left, right) => compareCodePoints(left.text, right.text) || compareCodePoints(left.id, right.id))
      .map((memory) => found("memory-old", memory, said.memory_old(memory.text, dayMonthYear(memory.updated)))),
  ];
}

const found = (check: LayerCheckName, item: { id: string }, text: string): LayerCheck => ({ check, id: item.id, text });

function idleProjects(notes: readonly Note[], config: Record<string, unknown>, today: string): Map<string, number> {
  const { findings } = computeFindings({
    snapshot: { as_of: `${today}T00:00:00Z`, notion: "unreachable", repos: [] },
    notes: notes.filter((note) => note.type !== "proposal"), config, dismissals: [], scope: null, signal: "project_stalled", exclude: new Set(), limit: Infinity, numberFrom: 1,
  });
  return new Map(findings.map((finding) => [finding.project!, finding.evidence.days_idle as number]));
}

const isProject = (item: KeyArea): item is KeyProject => "area" in item;
const isReviewedDecisionOrMeeting = (note: Note): boolean => (note.type === "decision" || note.type === "meeting") && note.attributes.lifecycle === "reviewed";

function belongsTo(note: Note, item: KeyArea): boolean {
  return isProject(item) ? belongsToProject(note, item) : note.attributes.area === item.id && list(note.attributes.projects).length === 0;
}

function namedOn(note: Note, person: string): string | null {
  if (!["meeting", "decision", "source"].includes(note.type)) return null;
  const { attendees, people, deciders, date, captured } = note.attributes;
  return [attendees, people, deciders].some((names) => list(names).includes(person)) ? dateOf(note.type === "source" ? captured : date) : null;
}

const LAYER_CHECKS = ["project-ended", "project-idle", "brief-old", "person-quiet", "memory-old"] as const satisfies readonly LayerCheckName[];

export interface LayerCounts { areas: number; projects: number; people: number; rules: number; memories: number }

export function countsLine({ areas, projects, people, rules, memories }: LayerCounts): string {
  return findingsTexts().layer.counts(areas, projects, people, rules, memories);
}

export function keyLayerLine(layer: (LayerCounts & { checks: readonly Pick<LayerCheck, "check">[] }) | null): string {
  const said = findingsTexts();
  if (layer === null) return said.layer.unreadable;
  const parts = LAYER_CHECKS.flatMap((name) => {
    const fired = layer.checks.filter(({ check }) => check === name).length;
    return fired === 0 ? [] : [said.layer_checks[name](fired)];
  });
  return said.layer.line(countsLine(layer), parts.join(", "));
}

const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value);
const dateOf = (value: unknown): string | null => (isDate(value) ? value.slice(0, 10) : null);
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY_MS);
const newestDate = (dates: readonly (string | null)[]): string | null => dates.reduce((newest, date) => (date !== null && (newest === null || date > newest) ? date : newest), null);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const byTitle = (left: KeyNote, right: KeyNote): number => compareCodePoints(left.title, right.title) || compareCodePoints(left.id, right.id);
