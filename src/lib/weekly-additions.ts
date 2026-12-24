import { posix } from "node:path";

import type { Dismissal } from "./assistant-dismissals.ts";
import type { Snapshot, TaskRow } from "./assistant-findings.ts";
import { holdsWholeText } from "./reflect.ts";
import { isRecord } from "./input.ts";
import { noteSizeOver } from "./lint.ts";
import { modulesOf } from "./modules.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { PASSAGE_REF } from "./selection.ts";
import { addDays, isoWeek, type WeeklyState } from "./weekly-state.ts";

const LOOSE_DAYS = 7;
const GOAL_DAYS = 21;
const NO_WORK_GOALS = 3;
const DATABASE_LINES = 3;
const UPKEEP_NAMED = 3;
const EXPIRY_DAYS = 7;
const KNOWLEDGE = new Set(["person", "org", "decision", "question", "meeting", "reference", "project", "area", "goal", "domain", "factory"]);

export interface LooseEnd { kind: "inbox" | "meetings"; count: number; oldest: string }
export interface Moved { what: "goal" | "project" | "task"; title: string; date: string }
export interface GoalLine { id: string; title: string; path: string; last: Moved | null; days: number }
export interface Planning { goal: GoalLine | null; no_open_work: Array<{ id: string; title: string; path: string }> }
export interface Expectation { key: string; question: string; task: string; due: string; check: string; title: string; url: string }
export interface DatabaseNotice { id: string; title: string; kind: "unknown" | "outside" }
export interface Expiring { note: string; title: string; path: string; field: string; expires: string }
export interface ReplacedCitation { note: string; title: string; path: string; source: string; successor: string | null }
export interface LongNote { note: string; title: string; path: string; size: string }
export interface Upkeep { expiring: Expiring[]; replaced: ReplacedCitation[]; long: LongNote[] }
export interface Additions { loose_ends: LooseEnd[]; planning: Planning | null; expectations: Expectation[]; databases: DatabaseNotice[]; upkeep: Upkeep; memories?: number }

export const NO_ADDITIONS: Additions = { loose_ends: [], planning: null, expectations: [], databases: [], upkeep: { expiring: [], replaced: [], long: [] } };

export interface AdditionsInput {
  snapshot: Snapshot;
  eligible: readonly Note[];
  all: readonly Note[];
  config: Record<string, unknown>;
  state: WeeklyState | null;
  dismissals: readonly Dismissal[];
  now: Date;
  local: string;
  week: string;
  window: { from: string; to: string };
  taskOpen: (task: TaskRow) => boolean;
  leaves: (value: unknown) => boolean;
  memoriesToReview?: number;
}

const dateOf = (value: unknown): string | null => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : value instanceof Date ? value.toISOString().slice(0, 10) : null);
export const pageKey = (value: unknown): string => String(value ?? "").replaceAll("-", "").toLowerCase();
const titleOf = (note: Note): string => String(note.attributes.title ?? note.id);
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const latest = (dates: ReadonlyArray<string | null>): string | null => dates.filter((date): date is string => date !== null).sort(compareCodePoints).at(-1) ?? null;
export const taskPageUrl = (page: string): string => `https://www.notion.so/${page.replaceAll("-", "")}`;

export function expectationKey(task: string, due: string): string {
  return `expectation:notion:${task}:${due}`;
}

export const expectationQuestion = (event: string, due: string, check: string): string => `Did this happen by ${due}? ${event} · check: ${check} (yes / no / not yet)`;

function looseEnds(input: AdditionsInput): LooseEnd[] {
  if (input.snapshot.notion !== "live") return [];
  const cutoff = addDays(input.local, -LOOSE_DAYS);
  const out: LooseEnd[] = [];
  const captures = (input.snapshot.inbox_captures ?? []).filter((row) => row.brain_status === "New").map((row) => dateOf(row.created)).filter((date): date is string => date !== null && date <= cutoff).sort(compareCodePoints);
  if (captures.length > 0) out.push({ kind: "inbox", count: captures.length, oldest: captures[0]! });
  const meetings = (input.snapshot.meetings_to_review ?? []).filter((row) => row.areas.length === 0 && row.date <= cutoff).map((row) => row.date).sort(compareCodePoints);
  if (meetings.length > 0) out.push({ kind: "meetings", count: meetings.length, oldest: meetings[0]! });
  return out;
}

function activeGoal(note: Note): boolean {
  const fields = isRecord(note.attributes.notion_fields) ? note.attributes.notion_fields : {};
  return note.type === "goal" && note.attributes.lifecycle !== "archived" && !note.path.startsWith("archive/") && fields.archived !== true && fields.status !== "Achieved" && fields.status !== "Dropped";
}

function liveProject(note: Note, row: { status: string | null; archived: boolean } | undefined): boolean {
  const fields = isRecord(note.attributes.notion_fields) ? note.attributes.notion_fields : {};
  const status = row?.status ?? (typeof fields.status === "string" ? fields.status : null);
  const archived = row?.archived ?? fields.archived === true;
  return note.attributes.lifecycle !== "archived" && !note.path.startsWith("archive/") && !archived && status !== "Done" && status !== "Cancelled";
}

function planning(input: AdditionsInput): Planning | null {
  if (!modulesOf(input.config).planning) return null;
  const live = input.snapshot.notion === "live";
  const tasksOn = modulesOf(input.config).tasks;
  const tasksKnown = !tasksOn || (live && input.snapshot.tasks !== undefined);
  const goals = input.eligible.filter(activeGoal).filter(input.leaves);
  const projects = input.eligible.filter((note) => note.type === "project");
  const projectRows = new Map((input.snapshot.projects ?? []).filter((row) => row.brain_id !== null).map((row) => [row.brain_id!, row]));
  const goalRows = new Map((input.snapshot.goals ?? []).filter((row) => row.brain_id !== null).map((row) => [row.brain_id!, row]));
  const tasks = tasksOn && live ? input.snapshot.tasks ?? [] : [];
  const projectsOf = (goal: Note) => projects.filter((project) => project.attributes.goal === goal.id);
  const tasksOf = (project: Note) => {
    const page = pageKey(project.attributes.notion ?? projectRows.get(project.id)?.page_id);
    return page === "" ? [] : tasks.filter((task) => task.projects.some((id) => pageKey(id) === page));
  };
  const dismissed = new Set(input.dismissals.filter((entry) => Date.parse(entry.until) > input.now.getTime()).map((entry) => entry.key));

  const candidates: GoalLine[] = [];
  if (live && input.snapshot.goals !== undefined && tasksKnown) {
    for (const goal of goals) {
      if (dismissed.has(goalKey(goal.id))) continue;
      const moves: Moved[] = [];
      const add = (what: Moved["what"], title: string, ...dates: unknown[]) => { const date = latest(dates.map(dateOf)); if (date !== null) moves.push({ what, title, date }); };
      add("goal", titleOf(goal), goal.attributes.created, goal.attributes.updated, goalRows.get(goal.id)?.last_edited);
      for (const project of projectsOf(goal)) {
        add("project", titleOf(project), project.attributes.created, project.attributes.updated, projectRows.get(project.id)?.last_edited);
        for (const task of tasksOf(project)) add("task", task.title, task.created, task.last_edited);
      }
      const last = moves.sort((a, b) => compareCodePoints(b.date, a.date) || compareCodePoints(a.what, b.what))[0] ?? null;
      if (last === null) continue;
      const days = daysBetween(last.date, input.local);
      if (days >= GOAL_DAYS) candidates.push({ id: goal.id, title: titleOf(goal), path: goal.path, last, days });
    }
  }
  candidates.sort((a, b) => compareCodePoints(a.last!.date, b.last!.date) || compareCodePoints(a.id, b.id));
  const thisWeek = input.state?.weeks[input.week]?.goal ?? null;
  const previousWeek = isoWeek(addDays(input.local, -7));
  const previous = input.state?.weeks[previousWeek]?.goal ?? null;
  const kept = candidates.find((goal) => goal.id === thisWeek);
  const goal = kept ?? candidates.find((candidate) => candidate.id !== previous) ?? candidates[0] ?? null;

  const noWork = tasksKnown && live ? goals.filter((goal) => {
    const own = projectsOf(goal);
    return !own.some((project) => liveProject(project, projectRows.get(project.id))) && !own.some((project) => tasksOf(project).some(input.taskOpen));
  }) : [];
  const no_open_work = noWork.sort((a, b) => compareCodePoints(titleOf(a), titleOf(b)) || compareCodePoints(a.id, b.id)).slice(0, NO_WORK_GOALS).map((note) => ({ id: note.id, title: titleOf(note), path: note.path }));
  return { goal, no_open_work };
}

export const goalKey = (id: string): string => `goal_no_movement:${id}`;

export function openQuestion(note: Note | undefined): boolean {
  return note !== undefined && note.type === "question" && note.attributes.answer === undefined && note.attributes.dropped === undefined && note.attributes.lifecycle !== "archived";
}

export function followsTask(note: Note | undefined, task: string): note is Note {
  return note?.type === "question" && pageKey(note.attributes.task) === pageKey(task);
}

function expectations(input: AdditionsInput): Expectation[] {
  if (input.snapshot.notion !== "live" || !modulesOf(input.config).tasks || input.snapshot.tasks === undefined) return [];
  const byTask = new Map<string, Note>();
  for (const note of input.eligible) if (openQuestion(note) && typeof note.attributes.task === "string") byTask.set(pageKey(note.attributes.task), note);
  const out: Expectation[] = [];
  for (const task of input.snapshot.tasks) {
    if (task.due === null || isoWeek(task.due) !== input.week || !input.taskOpen(task)) continue;
    if (task.kind !== undefined && task.kind !== null && task.kind !== "Question") continue;
    const check = typeof task.check === "string" ? task.check.trim() : "";
    const question = byTask.get(pageKey(task.page_id));
    if (question === undefined || check === "" || !input.leaves(question)) continue;
    out.push({ key: expectationKey(task.page_id, task.due), question: question.id, task: task.page_id, due: task.due, check, title: titleOf(question), url: taskPageUrl(task.page_id) });
  }
  return out.sort((a, b) => compareCodePoints(a.due, b.due) || compareCodePoints(a.task, b.task));
}

function databases(input: AdditionsInput): DatabaseNotice[] {
  if (input.snapshot.notion !== "live" || input.snapshot.databases === undefined) return [];
  const notion = isRecord(input.config.notion) && isRecord(input.config.notion.databases) ? Object.values(input.config.notion.databases) : [];
  const product = new Set(notion.map(pageKey));
  const registry = Array.isArray(input.config.databases) ? input.config.databases.filter(isRecord).filter((entry) => entry.app === "notion" && typeof entry.id === "string") : [];
  const registered = new Map(registry.map((entry) => [pageKey(entry.id), entry]));
  const places = new Set([
    ...input.all.filter((note) => note.type === "area" || note.type === "project").map((note) => pageKey(note.attributes.notion)),
    ...(input.snapshot.areas ?? []).map((row) => pageKey(row.page_id)),
    ...(input.snapshot.projects ?? []).map((row) => pageKey(row.page_id)),
  ].filter((key) => key !== ""));
  const out: DatabaseNotice[] = [];
  for (const database of input.snapshot.databases) {
    const key = pageKey(database.id);
    if (product.has(key)) continue;
    const entry = registered.get(key);
    if (entry?.state === "ignored") continue;
    if (entry === undefined) out.push({ id: database.id, title: database.title, kind: "unknown" });
    else if (!places.has(pageKey(database.parent))) out.push({ id: database.id, title: database.title, kind: "outside" });
  }
  return out.sort((a, b) => compareCodePoints(a.title, b.title) || compareCodePoints(a.id, b.id));
}

function upkeep(input: AdditionsInput): Upkeep {
  const from = input.window.from.slice(0, 10);
  const to = input.window.to.slice(0, 10);
  const changed = (note: Note) => [dateOf(note.attributes.created), dateOf(note.attributes.updated)].some((date) => date !== null && date >= from && date <= to);
  const knowledge = input.eligible.filter((note) => KNOWLEDGE.has(note.type) && note.attributes.lifecycle !== "archived" && !note.path.startsWith("archive/")).filter(input.leaves);
  const expiring: Expiring[] = [];
  const until = addDays(input.local, EXPIRY_DAYS);
  for (const note of knowledge) {
    const facts = isRecord(note.attributes.facts) ? note.attributes.facts : {};
    const timeline = Array.isArray(note.attributes.timeline) ? note.attributes.timeline.filter(isRecord) : [];
    for (const field of Object.keys(facts).sort(compareCodePoints)) {
      const entry = timeline.filter((candidate) => candidate.field === field && candidate.assessment === "accepted" && JSON.stringify(candidate.value) === JSON.stringify(facts[field])).at(-1);
      const expires = dateOf(entry?.expires);
      if (entry === undefined || expires === null || entry.until !== undefined || expires < input.local || expires > until) continue;
      expiring.push({ note: note.id, title: titleOf(note), path: note.path, field, expires });
    }
  }
  expiring.sort((a, b) => compareCodePoints(a.expires, b.expires) || compareCodePoints(a.note, b.note) || compareCodePoints(a.field, b.field));

  const eligibleIds = new Set(input.eligible.map((note) => note.id));
  const successor = new Map<string, Note>();
  for (const note of input.all) if (note.type === "source" && typeof note.attributes.replaces === "string" && !successor.has(note.attributes.replaces)) successor.set(note.attributes.replaces, note);
  const latestOf = (id: string): Note | null => { let current = successor.get(id) ?? null; const seen = new Set([id]); while (current !== null && successor.has(current.id) && !seen.has(current.id)) { seen.add(current.id); current = successor.get(current.id)!; } return current; };
  const replaced: ReplacedCitation[] = [];
  for (const note of knowledge) {
    if (note.type === "meeting") continue;
    const cited = [...new Set([...note.body.matchAll(new RegExp(PASSAGE_REF.source, "g"))].map((match) => match[1]!))].sort(compareCodePoints);
    for (const source of cited) {
      const next = latestOf(source);
      if (next === null) continue;
      const fresh = changed(note) || [dateOf(next.attributes.captured), dateOf(next.attributes.created)].some((date) => date !== null && date >= from && date <= to);
      if (fresh) replaced.push({ note: note.id, title: titleOf(note), path: note.path, source, successor: eligibleIds.has(next.id) ? next.id : null });
    }
  }
  replaced.sort((a, b) => compareCodePoints(a.note, b.note) || compareCodePoints(a.source, b.source));

  const long: LongNote[] = [];
  for (const note of knowledge) {
    if (!changed(note) || holdsWholeText(note)) continue;
    const size = noteSizeOver(note.body);
    if (size !== null) long.push({ note: note.id, title: titleOf(note), path: note.path, size });
  }
  long.sort((a, b) => compareCodePoints(a.note, b.note));
  return { expiring, replaced, long };
}

export function computeAdditions(input: AdditionsInput): Additions {
  const memories = input.memoriesToReview ?? 0;
  return { loose_ends: looseEnds(input), planning: planning(input), expectations: expectations(input), databases: databases(input), upkeep: upkeep(input), ...(memories > 0 ? { memories } : {}) };
}

export function hasAdditions(additions: Additions, previousGoal: string | null = null): boolean {
  const { upkeep: u, planning: p } = additions;
  return additions.loose_ends.length + additions.expectations.length + additions.databases.length + u.expiring.length + u.replaced.length + u.long.length + (additions.memories ?? 0) > 0
    || (p !== null && ((p.goal !== null && p.goal.id !== previousGoal) || p.no_open_work.length > 0));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const shortDate = (date: string): string => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const link = (title: string, path: string) => `[${title}](${posix.relative("reports", path)})`;
const named = <T>(items: readonly T[], show: (item: T) => string): string => {
  const shown = items.slice(0, UPKEEP_NAMED).map(show).join(", ");
  return items.length > UPKEEP_NAMED ? `${shown} and ${items.length - UPKEEP_NAMED} more` : shown;
};

export interface Block { heading: string; lines: string[] }

export function additionBlocks(additions: Additions): Block[] {
  const blocks: Block[] = [];
  const loose = additions.loose_ends.slice(0, 3).map((entry) => entry.kind === "inbox"
    ? `- ${plural(entry.count, "Inbox capture", "Inbox captures")} still New since ${shortDate(entry.oldest)}.`
    : `- ${plural(entry.count, "meeting", "meetings")} with no Area still waiting for Ready since ${shortDate(entry.oldest)}.`);
  if (loose.length > 0) blocks.push({ heading: "**Loose ends**", lines: loose });
  const p = additions.planning;
  if (p !== null && p.goal !== null) {
    const last = p.goal.last!;
    const what = last.what === "goal" ? "the goal itself" : `${last.what} ${last.title}`;
    blocks.push({ heading: "", lines: [`**Goal with no movement:** ${link(p.goal.title, p.goal.path)}: last moved ${shortDate(last.date)} (${what}).`] });
  }
  if (p !== null && p.no_open_work.length > 0) blocks.push({ heading: "", lines: [`**Goals with no open work:** ${p.no_open_work.map((goal) => link(goal.title, goal.path)).join(", ")}.`] });
  const shown = additions.databases.slice(0, DATABASE_LINES).map((notice) => `- ${notice.title}: ${notice.kind === "unknown" ? "not known to the brain: connect or ignore?" : "outside an Area"}`);
  if (shown.length > 0) blocks.push({ heading: "**Databases in your space**", lines: [...shown, ...(additions.databases.length > DATABASE_LINES ? [`- ${additions.databases.length - DATABASE_LINES} more: ask in Claude Code or Codex.`] : [])] });
  const u = additions.upkeep;
  const upkeepLines = [
    ...(u.expiring.length === 0 ? [] : [`- ${plural(u.expiring.length, "fact expires", "facts expire")} by ${shortDate(u.expiring.at(-1)!.expires)}: ${named(u.expiring, (entry) => `${link(entry.title, entry.path)} ${entry.field.replaceAll("_", " ")} (${shortDate(entry.expires)})`)}.`]),
    ...(u.replaced.length === 0 ? [] : [`- ${plural(new Set(u.replaced.map((entry) => entry.note)).size, "note cites", "notes cite")} an earlier source version: ${named([...new Map(u.replaced.map((entry) => [entry.note, entry])).values()], (entry) => link(entry.title, entry.path))}.`]),
    ...(u.long.length === 0 ? [] : [`- ${plural(u.long.length, "note is", "notes are")} long: ${named(u.long, (entry) => link(entry.title, entry.path))}.`]),
  ];
  if (upkeepLines.length > 0) blocks.push({ heading: "**Knowledge upkeep**", lines: upkeepLines });
  if ((additions.memories ?? 0) > 0) blocks.push({ heading: "", lines: [`**Memories to review:** ${additions.memories}. Say “review my memories” in Claude Code or Codex.`] });
  return blocks;
}
