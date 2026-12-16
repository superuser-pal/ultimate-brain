import type { CarriedText } from "./carried-text.ts";
import { isRecord } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { activeOrUnsynced, live } from "./structure.ts";
import { NOTE_ID } from "./suppressions.ts";
import { belongsToProject, currentDecisions, formatFactKey, RECENT_DECISIONS, unansweredQuestions } from "./views.ts";

export interface KeyNote { id: string; path: string; title: string }
export interface KeyDecision extends KeyNote { date: string; assessment: string }
export interface KeyQuestion extends KeyNote { risk: boolean }
export interface KeyFact { key: string; value: string | KeyNote }
export interface KeyArea extends KeyNote { summary: string; decisions: KeyDecision[]; questions: KeyQuestion[] }
export interface KeyProject extends KeyArea {
  area: KeyNote | null;
  goal: KeyNote | null;
  status: string | null;
  priority: string | null;
  ends: string | null;
  facts: KeyFact[];
}
export interface KeyPerson extends KeyNote { role: string | null; projects: KeyNote[] }
export interface KeyItems { areas: KeyArea[]; projects: KeyProject[]; people: KeyPerson[] }
export interface KeyLayer extends KeyItems { withheld: number }
export interface KeyRule { rule: number; text: string }

const DROP_FOLDER = "Drop folder:";
const PRIORITIES = ["High", "Medium", "Low"];

export function selectKeyLayer(notes: readonly Note[], eligible: (note: Note) => boolean, config: Record<string, unknown>, carried: CarriedText): KeyLayer {
  const owner = isRecord(config.owner) && typeof config.owner.person === "string" ? config.owner.person : null;
  const byId = new Map<string, Note>();
  for (const note of notes) if (!byId.has(note.id)) byId.set(note.id, note);
  const unique = [...byId.values()];
  const withheld = [...idsIn(select(unique, owner, carried))].filter((id) => !eligible(byId.get(id)!)).length;
  return { ...select(unique.filter(eligible), owner, carried), withheld };
}

export function keyRules(lines: readonly string[]): KeyRule[] {
  return lines.map((text, index) => ({ rule: index + 1, text })).filter(({ text }) => !text.startsWith(DROP_FOLDER));
}

function idsIn({ areas, projects, people }: KeyItems): Set<string> {
  const notes: KeyNote[] = [...people, ...[...areas, ...projects].flatMap((item) => [item, ...item.decisions, ...item.questions])];
  return new Set(notes.map((note) => note.id));
}

function select(notes: readonly Note[], owner: string | null, carried: CarriedText): KeyItems {
  const keyNote = (note: Note): KeyNote => ({ id: note.id, path: note.path, title: carried(title(note), note.path) });
  const carriedScalar = (value: unknown, note: Note): string | null => {
    const text = scalar(value);
    return text === null ? null : carried(text, note.path);
  };
  const byId = new Map(notes.map((note) => [note.id, note]));
  const agreed = notes.filter((note) => note.attributes.lifecycle !== "draft");
  const areaNotes = agreed.filter((note) => note.type === "area" && live(note)).sort(byTitle);
  const projectNotes = agreed.filter((note) => note.type === "project" && live(note) && activeOrUnsynced(note))
    .sort((left, right) => priorityRank(left) - priorityRank(right) || byTitle(left, right));
  const areaIds = new Set(areaNotes.map((note) => note.id));

  const described = (note: Note, belongs: (candidate: Note) => boolean): KeyArea => ({
    ...keyNote(note),
    summary: carriedScalar(note.attributes.summary, note) ?? "",
    decisions: currentDecisions(notes, belongs).filter(yoursAndReviewed).slice(0, RECENT_DECISIONS)
      .map((decision) => ({ ...keyNote(decision), date: carriedScalar(decision.attributes.date, decision) ?? "", assessment: carriedScalar(decision.attributes.assessment, decision) ?? "" })),
    questions: unansweredQuestions(notes, belongs).filter(yoursAndReviewed).map((question) => ({ ...keyNote(question), risk: question.attributes.kind === "risk" })),
  });

  return {
    areas: areaNotes.map((area) => described(area, (note) => note.attributes.area === area.id && list(note.attributes.projects).length === 0)),
    projects: projectNotes.map((project) => {
      const fields = record(project.attributes.notion_fields);
      const area = byId.get(String(project.attributes.area));
      const goal = byId.get(String(project.attributes.goal));
      return {
        ...described(project, (note) => belongsToProject(note, project)),
        area: area !== undefined && areaIds.has(area.id) ? keyNote(area) : null,
        goal: goal?.type === "goal" && goal.attributes.lifecycle !== "draft" ? keyNote(goal) : null,
        status: carriedScalar(fields.status, project),
        priority: carriedScalar(fields.priority, project),
        ends: carriedScalar(record(fields.dates).end, project),
        facts: factsOf(project, byId).map(({ key, value }) => ({ key: formatFactKey(carried(key, project.path)), value: typeof value === "string" ? carried(value, project.path) : keyNote(value) })),
      };
    }),
    people: notes
      .filter((note) => note.type === "person" && reviewed(note) && note.id !== owner)
      .sort(byTitle)
      .map((person) => ({
        ...keyNote(person),
        role: carriedScalar(record(person.attributes.facts).role, person),
        projects: projectNotes.filter((project) => list(project.attributes.people).includes(person.id)).map(keyNote),
      }))
      .filter((person) => person.projects.length > 0),
  };
}

export function factsOf(note: Note, byId: ReadonlyMap<string, Note>): Array<{ key: string; value: string | Note }> {
  return Object.entries(record(note.attributes.facts)).sort(([left], [right]) => compareCodePoints(left, right)).flatMap(([key, value]): Array<{ key: string; value: string | Note }> => {
    if (typeof value !== "string" || !NOTE_ID.test(value)) return [{ key, value: String(value) }];
    const person = byId.get(value);
    return person?.type === "person" ? [{ key, value: person }] : [];
  });
}

const reviewed = (note: Note): boolean => note.attributes.lifecycle === "reviewed";
const SOMEONE_ELSES = new Map([["decision", ["fact", "conclusion"]], ["question", ["recommendation"]]]);
const yoursAndReviewed = (note: Note): boolean => reviewed(note) && !(SOMEONE_ELSES.get(note.type) ?? []).includes(String(note.attributes.stance));
const title = (note: Note): string => String(note.attributes.title ?? "");
const byTitle = (left: Note, right: Note): number => compareCodePoints(title(left), title(right)) || compareCodePoints(left.id, right.id);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const record = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});
const scalar = (value: unknown): string | null => ((typeof value === "string" && value.trim() !== "") || typeof value === "number" ? String(value) : null);

function priorityRank(project: Note): number {
  const rank = PRIORITIES.indexOf(String(record(project.attributes.notion_fields).priority));
  return rank === -1 ? PRIORITIES.length : rank;
}
