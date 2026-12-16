import { computeFindings, count, dayMonth, dayMonthYear } from "./assistant-findings.ts";
import { isRecord } from "./input.ts";
import type { KeyArea, KeyItems, KeyNote, KeyProject } from "./key-layer.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import type { PackMemory } from "./recall.ts";
import { belongsToProject } from "./views.ts";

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
  const titled = [...layer.areas, ...layer.projects].sort(byTitle);

  return [
    ...[...ended].sort(byTitle).map((project) => found("project-ended", project, `${project.title} ended on ${dayMonth(project.ends!)} and is still active.`)),
    ...[...layer.projects].sort(byTitle).filter((project) => idleDays.has(project.id) && !ended.includes(project))
      .map((project) => found("project-idle", project, `Nothing done or mentioned in ${project.title} for ${count(idleDays.get(project.id)!, "day")}.`)),
    ...titled.filter((item) => {
      const newest = newestDate(notes.filter((note) => isReviewedDecisionOrMeeting(note) && belongsTo(note, item)).map((note) => dateOf(note.attributes.date)));
      const own = changed.get(item.id) ?? null;
      return newest !== null && own !== null && daysBetween(own, newest) >= SUMMARY_BEHIND_DAYS;
    }).map((item) => found("brief-old", item, `${item.title} has newer decisions than its summary.`)),
    ...[...layer.people].sort(byTitle).flatMap((person) => {
      const last = newestDate(notes.map((note) => namedOn(note, person.id))) ?? created.get(person.id) ?? null;
      const quiet = last === null ? 0 : daysBetween(last, today);
      return quiet >= PERSON_QUIET_DAYS ? [found("person-quiet", person, `No meeting or note with ${person.title} for ${count(quiet, "day")}.`)] : [];
    }),
    ...layer.memories.filter((memory) => isDate(memory.updated) && daysBetween(memory.updated, today) >= MEMORY_OLD_DAYS)
      .sort((left, right) => compareCodePoints(left.text, right.text) || compareCodePoints(left.id, right.id))
      .map((memory) => found("memory-old", memory, `You approved "${memory.text}" on ${dayMonthYear(memory.updated)}: still true?`)),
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

const LAYER_PARTS: Readonly<Record<LayerCheckName, readonly [one: string, several: string]>> = {
  "project-ended": ["ended project still in it", "ended projects still in it"],
  "project-idle": ["idle project", "idle projects"],
  "brief-old": ["old summary", "old summaries"],
  "person-quiet": ["person not seen lately", "people not seen lately"],
  "memory-old": ["memory to confirm", "memories to confirm"],
};

export interface LayerCounts { areas: number; projects: number; people: number; rules: number; memories: number }

export function countsLine({ areas, projects, people, rules, memories }: LayerCounts): string {
  return [count(areas, "Area"), count(projects, "project"), `${people} ${people === 1 ? "person" : "people"}`, count(rules, "rule"), `${memories} ${memories === 1 ? "memory" : "memories"}`].join(", ");
}

export function keyLayerLine(layer: (LayerCounts & { checks: readonly Pick<LayerCheck, "check">[] }) | null): string {
  if (layer === null) return "Key layer: couldn't be read.";
  const parts = Object.entries(LAYER_PARTS).flatMap(([name, [one, several]]) => {
    const fired = layer.checks.filter(({ check }) => check === name).length;
    return fired === 0 ? [] : [`${fired} ${fired === 1 ? one : several}`];
  });
  return `Key layer: ${countsLine(layer)}${parts.length === 0 ? "" : `; ${parts.join(", ")}: say "show my key layer"`}.`;
}

const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value);
const dateOf = (value: unknown): string | null => (isDate(value) ? value.slice(0, 10) : null);
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY_MS);
const newestDate = (dates: readonly (string | null)[]): string | null => dates.reduce((newest, date) => (date !== null && (newest === null || date > newest) ? date : newest), null);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const byTitle = (left: KeyNote, right: KeyNote): number => compareCodePoints(left.title, right.title) || compareCodePoints(left.id, right.id);
