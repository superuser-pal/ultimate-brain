import { isRecord, unknownKeys, type InputProblem } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { modulesOf } from "./modules.ts";
import { writeProposal } from "./proposals.ts";
import { contextFor, requireSuppressions } from "./suppressions.ts";
import { formatDate, normalizeTimestamp } from "./time.ts";
import type { LogEntry } from "./log.ts";
import type { Workspace } from "./workspace.ts";
import { taskProperty } from "./notion-change.ts";
import { taskStatusInEnglish } from "./space-names.ts";
import { atomically, namedTitle, updatePending, type Withdrawn } from "./notion-corrections.ts";
import { trackedTexts } from "../text/status.ts";

export interface TaskRow {
  database: "tasks";
  page_id: string;
  last_edited: string | null;
  properties: Record<string, unknown>;
  status_group?: string | null;
  gone?: true;
  unreadable?: true;
}

export type TaskState = "done" | "dropped" | "gone" | "unreadable";

export interface PlannedTrackedTask {
  question: string;
  page_id: string;
  page_title?: string;
  state: TaskState;
  status: string | null;
  observed_at: string | null;
  proposal?: string;
}

export function taskRowProblems(value: Record<string, unknown>, pointer: string): InputProblem[] {
  const problems = unknownKeys(value, ["database", "page_id", "last_edited", "properties", "status_group", "gone", "unreadable"], pointer);
  if (typeof value.page_id !== "string" || value.page_id === "") problems.push({ pointer: `${pointer}/page_id`, message: "must be a non-empty string" });
  if (!isRecord(value.properties)) problems.push({ pointer: `${pointer}/properties`, message: "must be an object" });
  if (value.status_group !== undefined && value.status_group !== null && !["todo", "in_progress", "complete"].includes(String(value.status_group))) problems.push({ pointer: `${pointer}/status_group`, message: "must be todo, in_progress, complete or null" });
  if (value.gone !== undefined && value.gone !== true) problems.push({ pointer: `${pointer}/gone`, message: "must be true when present" });
  if (value.unreadable !== undefined && value.unreadable !== true) problems.push({ pointer: `${pointer}/unreadable`, message: "must be true when present" });
  if (value.gone === true && value.unreadable === true) problems.push({ pointer: `${pointer}/unreadable`, message: "a page is either in the trash or unreadable, not both" });
  if (value.unreadable === true) {
    if (value.last_edited !== null) problems.push({ pointer: `${pointer}/last_edited`, message: "must be null on an unreadable page" });
    if (isRecord(value.properties) && Object.keys(value.properties).length > 0) problems.push({ pointer: `${pointer}/properties`, message: "must be empty on an unreadable page" });
  } else if (normalizeTimestamp(value.last_edited) === undefined) problems.push({ pointer: `${pointer}/last_edited`, message: "must be an ISO 8601 UTC timestamp" });
  return problems;
}

export function parseTaskRow(value: Record<string, unknown>): TaskRow {
  return { ...(value as unknown as TaskRow), last_edited: value.last_edited === null ? null : normalizeTimestamp(value.last_edited)! };
}

function isOpen(note: Note): boolean {
  return note.type === "question" && note.attributes.answer === undefined && note.attributes.dropped === undefined && note.attributes.lifecycle !== "archived";
}

function trackedByPage(workspace: Workspace): Map<string, Note> {
  const out = new Map<string, Note>();
  for (const note of workspace.notes) if (isOpen(note) && typeof note.attributes.task === "string" && !out.has(note.attributes.task)) out.set(note.attributes.task, note);
  return out;
}

export function trackedQuestions(workspace: Workspace): Array<{ question: string; page_id: string; title: string }> {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  return workspace.notes.filter((note) => isOpen(note) && typeof note.attributes.task === "string")
    .sort((a, b) => compareCodePoints(a.id, b.id))
    .map((note) => ({ question: note.id, page_id: String(note.attributes.task), title: namedTitle(note, context) }));
}

interface TasksConfig { title: string; status: string; wontDo: string }
function tasksConfig(config: Record<string, unknown>): TasksConfig {
  const notion = isRecord(config.notion) ? config.notion : {};
  const tasks = isRecord(notion.tasks) ? notion.tasks : {};
  const properties = isRecord(tasks.properties) ? tasks.properties : {};
  const text = (value: unknown) => typeof value === "string" ? value : "";
  return { title: text(properties.title), status: text(properties.status), wontDo: typeof tasks.wont_do_status === "string" && tasks.wont_do_status.trim() !== "" ? tasks.wont_do_status : "Won't Do" };
}

const fold = (value: string) => value.trim().toLowerCase();

export function taskState(row: TaskRow, config: Record<string, unknown>): { state: TaskState; status: string | null } | null {
  if (row.gone === true) return { state: "gone", status: null };
  if (row.unreadable === true) return { state: "unreadable", status: null };
  const mapping = tasksConfig(config);
  const status = mapping.status === "" ? undefined : row.properties[mapping.status];
  if (typeof status !== "string" || status.trim() === "") return null;
  const english = taskStatusInEnglish(config, status);
  if (fold(english) === fold(mapping.wontDo)) return { state: "dropped", status };
  if (row.status_group === "complete" || ((row.status_group === undefined || row.status_group === null) && fold(english) === "done")) return { state: "done", status };
  return null;
}

export interface TaskPlanOut {
  tracked_tasks: PlannedTrackedTask[];
  withdrawn: Withdrawn[];
  ignored: Array<Record<string, unknown>>;
}

function trackedProposals(workspace: Workspace, question: string, page: string): Note[] {
  return workspace.notes.filter((note) => note.type === "proposal" && note.attributes.kind === "tracked_task" && note.attributes.target === question && note.attributes.page === page)
    .sort((a, b) => compareCodePoints(String(a.attributes.created), String(b.attributes.created)) || compareCodePoints(a.id, b.id));
}

const keptOpen = (note: Note): boolean => note.attributes.status === "closed" && note.attributes.closed_reason === undefined && isRecord(note.attributes.decision) && note.attributes.decision.action === "reject";

function passedForAnotherReason(workspace: Workspace, row: TaskRow): boolean {
  const asked = taskProperty(workspace, "document_asked"); const area = taskProperty(workspace, "area");
  const areas = area === "" ? undefined : row.properties[area];
  return (asked !== "" && row.properties[asked] === true) || (Array.isArray(areas) && areas.length === 0);
}

export function planTaskRows(workspace: Workspace, rows: readonly TaskRow[], out: TaskPlanOut): void {
  if (!modulesOf(workspace.config).tasks) {
    for (const row of rows) out.ignored.push({ database: "tasks", page_id: row.page_id, brain_id: null, reason: "MODULE_OFF" });
    return;
  }
  const tracked = trackedByPage(workspace);
  const withdrawn = new Set<string>();
  const titleName = tasksConfig(workspace.config).title;
  for (const row of rows) {
    const question = tracked.get(row.page_id);
    if (question === undefined && passedForAnotherReason(workspace, row)) continue;
    if (question === undefined) { out.ignored.push({ database: "tasks", page_id: row.page_id, brain_id: null, reason: "NOT_TRACKED" }); continue; }
    const proposals = trackedProposals(workspace, question.id, row.page_id);
    const waiting = proposals.find((note) => note.attributes.status === "pending");
    const read = taskState(row, workspace.config);
    if (read === null) {
      if (waiting !== undefined) { out.withdrawn.push({ proposal: waiting.id, reason: "TASK_REOPENED" }); withdrawn.add(waiting.id); }
      continue;
    }
    const observed = row.last_edited;
    const same = (note: Note) => note.attributes.task_state === read.state && (note.attributes.task_edited ?? null) === observed;
    if (proposals.some((note) => (note.attributes.status === "pending" || keptOpen(note)) && same(note))) continue;
    const title = titleName === "" ? undefined : row.properties[titleName];
    out.tracked_tasks.push({
      question: question.id, page_id: row.page_id, ...(typeof title === "string" && title.trim() !== "" ? { page_title: title } : {}),
      state: read.state, status: read.status, observed_at: observed, ...(waiting === undefined ? {} : { proposal: waiting.id }),
    });
  }
  for (const note of workspace.notes) {
    if (note.type !== "proposal" || note.attributes.kind !== "tracked_task" || note.attributes.status !== "pending" || withdrawn.has(note.id)) continue;
    if (tracked.get(String(note.attributes.page))?.id !== note.attributes.target) out.withdrawn.push({ proposal: note.id, reason: "NOT_TRACKED" });
  }
}

function stateWords(state: TaskState, status: string | null): { title: string; why: string } {
  const said = trackedTexts();
  if (state === "gone" || state === "unreadable") return said[state];
  return { title: said.status.title(String(status)), why: said.status.why(String(status)) };
}

export function writeTrackedTasks(workspace: Workspace, items: readonly PlannedTrackedTask[], now: Date, log: LogEntry[]): Array<Record<string, unknown>> {
  const today = formatDate(now);
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const results: Array<Record<string, unknown>> = [];
  for (const item of items) {
    const head = { question: item.question, page_id: item.page_id };
    const question = workspace.get(item.question);
    if (question === undefined || question.type !== "question") { results.push({ ...head, result: "failed", reason: "UNKNOWN_ID", changed: [] }); continue; }
    const questionTitle = namedTitle(question, context);
    const pageTitle = item.page_title ?? questionTitle;
    const words = stateWords(item.state, item.status);
    const title = cut(trackedTexts().title(questionTitle, words.title));
    const state = { page_title: pageTitle, task_state: item.state, task_status: item.status, task_edited: item.observed_at, title, why: trackedTexts().why(pageTitle, words.why) };
    const written = atomically(workspace, () => {
      if (item.proposal !== undefined) return updatePending(workspace, item.proposal, state, today);
      const { id } = writeProposal(workspace, { kind: "tracked_task", target: question.id, page: item.page_id, ...state, source: `notion:${item.page_id}` }, today);
      return { result: "written", proposal: id };
    });
    results.push({ ...head, ...written });
    if (written.result === "written" || written.result === "updated") log.push({ op: "proposal-new", id: String(written.proposal), title, pairs: [["kind", "tracked_task"], ["target", question.id]] });
  }
  return results;
}

const cut = (title: string): string => title.length > 120 ? `${title.slice(0, 119)}…` : title;

