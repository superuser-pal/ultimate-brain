import { createHash } from "node:crypto";
import { posix } from "node:path";

import { readDismissals } from "./assistant-dismissals.ts";
import { archivedInBrain, computeFindings, count, dayMonth, dayMonthYear, matchRows, taskStateOf, type Snapshot } from "./assistant-findings.ts";
import type { Warning } from "./command.ts";
import { BrainError } from "./errors.ts";
import { serializeNewFile } from "./frontmatter.ts";
import { generateId } from "./ids.ts";
import { assertNoProblems, isRecord, type InputProblem } from "./input.ts";
import { modulesOf } from "./modules.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { waitingProposals } from "./proposals.ts";
import { eligibleNotes, publishableNote, publishedTitle, requireSuppressions, titleWithheld, contextFor } from "./suppressions.ts";
import { formatDate, formatTimestamp } from "./time.ts";
import { isoWeek, localDate, readState } from "./weekly-state.ts";
import type { Workspace } from "./workspace.ts";

// `brain area read` and `brain area brief` (spec/cli.md §5.40; the read's text, spec/schema.md §16.3.1; decision 0121 §1 to §5). Neither calls
// Notion or the model; only `brief` writes, and only the area's own read file.

export const HIGHLIGHTS_MAX = 3;
export const HIGHLIGHT_CHARS = 160;
export const RECOMMENDATION_CHARS = 240;
const CHANGES_MAX = 40;
const SUMMARY_CHARS = 300;
const NAMED_MAX = 3;
const DAY_MS = 86_400_000;

export type ReadBy = "weekly" | "session";
export interface AreaLines { waiting: string | null; gone_quiet: string | null; next_deadline: string | null; goals: string | null; cleanup: string | null }
export interface AreaChange { id: string; type: string; title: string; path: string; date: string; summary: string }
export interface AreaProject { id: string; title: string; status: string | null; path: string }
export interface AreaReading {
  area: { id: string; title: string; path: string };
  previous: { as_of: string; by: string; inputs: string } | null;
  since: string;
  changes: AreaChange[];
  projects: AreaProject[];
  lines: AreaLines;
  inputs: string;
  changed: boolean;
}

/** The read's file, beside the area's brief: `areas/briefs/<slug of the area's file name>.read.md` (schema §16.3.1). */
export function areaReadPath(area: Note): string {
  return `areas/briefs/${posix.basename(area.path, ".md")}.read.md`;
}

/** An area is archived by its `notion_fields.archived` or its `lifecycle` (cli §5.40). */
function areaArchived(note: Note): boolean {
  return (isRecord(note.attributes.notion_fields) && note.attributes.notion_fields.archived === true) || note.attributes.lifecycle === "archived";
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const titleKey = (title: string): string => title.normalize("NFC").toLowerCase();
const byTitle = (a: { title: string; id: string }, b: { title: string; id: string }): number =>
  compareCodePoints(titleKey(a.title), titleKey(b.title)) || compareCodePoints(a.id, b.id);
const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

/** The area `<area>` names: an `area-` id, or a title trimmed and compared ignoring case; none, or an archived one, is UNKNOWN_ID, and a title two
 *  live Areas share is INPUT_INVALID (cli §5.40). */
export function findArea(notes: readonly Note[], reference: string): Note {
  const wanted = reference.trim();
  const areas = notes.filter((note) => note.type === "area");
  const byId = areas.find((note) => note.id === wanted);
  const named = byId === undefined ? areas.filter((note) => text(note.attributes.title).trim().toLowerCase() === wanted.toLowerCase()) : [byId];
  const live = named.filter((note) => !areaArchived(note)).sort((a, b) => compareCodePoints(a.id, b.id));
  if (live[0] === undefined) throw new BrainError("UNKNOWN_ID", named.length > 0 ? `${reference} is an archived Area: it has no read` : `No Area ${reference}`);
  // A read must never land on the wrong Area: a title two live Areas share names neither (cli §5.40).
  if (live.length > 1) throw new BrainError("INPUT_INVALID", `${live.length} live Areas are titled ${reference.trim()}: ${live.map((note) => note.id).join(" and ")}; name one by its id`);
  return live[0];
}

/** The weekly report the Clean-up line reads: `--week`'s path, else the report of the ISO week of `--now` (cli §5.40), or none. */
export function weekReport(notes: readonly Note[], path: string | undefined, now: Date): Note | null {
  const isWeekly = (note: Note | undefined): note is Note => note?.type === "view" && note.attributes.view_kind === "weekly_review";
  if (path !== undefined) {
    const wanted = posix.normalize(path.replaceAll("\\", "/")).replace(/^\.\//, "");
    const report = notes.find((note) => note.path === wanted);
    if (!isWeekly(report)) throw new BrainError("INPUT_INVALID", `--week ${path} is not a weekly review (view_kind weekly_review)`);
    return report;
  }
  // The week of the run's local date, as the weekly review names its report (weekly-review.md §2).
  const week = isoWeek(localDate(now));
  return notes.find((note) => isWeekly(note) && note.attributes.week === week) ?? null;
}

/** What the area's read rests on (cli §5.40 `area read`), in the form the exclusion rule leaves the notes (§5.9). */
export function readArea(workspace: Workspace, area: Note, options: { snapshot: Snapshot | null; week: Note | null; now: Date }): { reading: AreaReading; named: string[]; warnings: Warning[] } {
  const { now } = options;
  const warnings: Warning[] = [];
  const all = workspace.notes;
  const byId = new Map(all.map((note) => [note.id, note]));
  const loaded = requireSuppressions(workspace.root);
  // A note restricted whole, or in the awaiting-cleanup form, is not given; a restricted line is cut (eligibility.md, schema §16.3.1).
  const shown = eligibleNotes(all, loaded).filter((note) => !titleWithheld(note));
  const shownById = new Map(shown.map((note) => [note.id, note]));
  const today = formatDate(now);
  const live = options.snapshot !== null && options.snapshot.notion === "live" ? options.snapshot : null;
  if (live === null) warnings.push({ code: "NO_SNAPSHOT", message: "no live Notion snapshot: meetings to review, overdue tasks and task deadlines count nothing" });

  // A note belongs to the area by its own `area` or the area of one of its projects (schema §16.3).
  const belongs = (note: Note): boolean => note.attributes.area === area.id || list(note.attributes.projects).some((id) => byId.get(id)?.attributes.area === area.id);
  const targetBelongs = (id: unknown): boolean => {
    if (typeof id !== "string") return false;
    const target = byId.get(id);
    return target !== undefined && (target.id === area.id || belongs(target));
  };

  const read = all.find((note) => note.path === areaReadPath(area));
  const previous = read !== undefined && read.type === "view" && read.attributes.view_kind === "area_read" && read.attributes.area === area.id
    ? { as_of: text(read.attributes.as_of), by: text(read.attributes.by), inputs: text(read.attributes.inputs) }
    : null;
  const since = previous?.as_of || formatTimestamp(new Date(now.getTime() - 7 * DAY_MS));

  // changes: dated by the day, so a note changed on the day of `since` is given (a date can't say whether it came before that time).
  const changedOn = (note: Note): string => text(note.attributes.updated) || text(note.attributes.created);
  const changes: AreaChange[] = shown
    .filter((note) => !["view", "proposal", "memory"].includes(note.type) && note.id !== area.id && belongs(note) && changedOn(note) !== "" && changedOn(note) >= since.slice(0, 10))
    .sort((a, b) => compareCodePoints(changedOn(b), changedOn(a)) || compareCodePoints(a.id, b.id))
    .slice(0, CHANGES_MAX)
    .map((note) => {
      const summary = text(note.attributes.summary).trim();
      return { id: note.id, type: note.type, title: text(note.attributes.title), path: note.path, date: changedOn(note), summary: summary !== "" ? summary : note.body.trim().slice(0, SUMMARY_CHARS) };
    });

  const projectNotes = shown.filter((note) => note.type === "project" && note.attributes.area === area.id);
  const projects: AreaProject[] = projectNotes
    .filter((note) => !(isRecord(note.attributes.notion_fields) && note.attributes.notion_fields.archived === true) && note.attributes.lifecycle !== "archived" && !note.path.startsWith("archive/"))
    .map((note) => ({ id: note.id, title: text(note.attributes.title), status: isRecord(note.attributes.notion_fields) && typeof note.attributes.notion_fields.status === "string" ? note.attributes.notion_fields.status : null, path: note.path }))
    .sort(byTitle);

  const named = new Set<string>();
  const lines: AreaLines = {
    waiting: waitingLine(workspace, live, area, all, targetBelongs, belongs, today),
    gone_quiet: goneQuietLine(workspace, options.snapshot, now, area, shownById, named),
    next_deadline: nextDeadlineLine(workspace, live, area, all, shown, belongs, today, named),
    goals: goalsLine(shown, area, named),
    cleanup: cleanupLine(workspace, options.week, targetBelongs),
  };

  // The changes are not hashed: `since` moves with each read, so a quiet week after a week with changes keeps that read (0121 §3, cli §5.40).
  const inputs = `sha256:${createHash("sha256").update(JSON.stringify([projects.map((project) => [project.id, project.status]), lines]), "utf8").digest("hex")}`;
  const context = contextFor(all, loaded);
  const areaTitle = publishedTitle(publishableNote(area, context)) ?? area.id;
  return {
    reading: { area: { id: area.id, title: areaTitle, path: area.path }, previous, since, changes, projects, lines, inputs, changed: changes.length > 0 || previous === null || previous.inputs !== inputs },
    named: [...named],
    warnings,
  };
}

/** The pages of the brain's notes as the assistant matches them (assistant.md §2.1): a note's `notion`, else its row's by Brain ID. */
function pagesOf(notes: readonly Note[], rows: ReadonlyArray<{ page_id: string; brain_id: string | null }>): Map<string, Note> {
  const { rowOf } = matchRows(rows, notes);
  const byPage = new Map<string, Note>();
  for (const note of notes) {
    const page = text(note.attributes.notion) || rowOf.get(note.id)?.page_id;
    if (page !== undefined && page !== "" && !byPage.has(page)) byPage.set(page, note);
  }
  return byPage;
}

interface TaskView { title: string; due: string | null; open: boolean; belongs: boolean }

/** The live snapshot's tasks as the read sees them: open or not, and whether each belongs to the area (schema §16.3.1). */
function tasksOf(workspace: Workspace, live: Snapshot | null, area: Note, all: readonly Note[], belongs: (note: Note) => boolean): TaskView[] {
  if (live === null || !modulesOf(workspace.config).tasks) return [];
  const projectPages = pagesOf(all.filter((note) => note.type === "project"), live.projects ?? []);
  const areaPages = pagesOf(all.filter((note) => note.type === "area"), live.areas ?? []);
  const state = taskStateOf(live, workspace.config);
  return (live.tasks ?? []).map((task) => {
    const open = !["done", "dropped"].includes(state(task.status));
    const inArea = task.areas.some((page) => areaPages.get(page)?.id === area.id) || task.projects.some((page) => { const project = projectPages.get(page); return project !== undefined && belongs(project); });
    return { title: task.title, due: task.due, open, belongs: inArea };
  });
}

/** Waiting on you: meetings to review, tasks overdue, proposals waiting in a session; a zero part is left out, the line when all are (schema §16.3.1). */
function waitingLine(workspace: Workspace, live: Snapshot | null, area: Note, all: readonly Note[], targetBelongs: (id: unknown) => boolean, belongs: (note: Note) => boolean, today: string): string | null {
  const areaPages = live === null ? new Map<string, Note>() : pagesOf(all.filter((note) => note.type === "area"), live.areas ?? []);
  const meetings = (live?.meetings_to_review ?? []).filter((row) => row.date <= today && row.areas.some((page) => areaPages.get(page)?.id === area.id)).length;
  const overdue = tasksOf(workspace, live, area, all, belongs).filter((task) => task.belongs && task.open && task.due !== null && task.due < today).length;
  const proposals = waitingProposals(workspace, undefined).waiting.filter((proposal) => targetBelongs(proposal.target)).length;
  const parts = [
    meetings > 0 ? `${count(meetings, "meeting")} to review` : null,
    overdue > 0 ? `${count(overdue, "task")} overdue` : null,
    proposals > 0 ? `${count(proposals, "proposal")} waiting` : null,
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? null : `Waiting on you: ${parts.join(" · ")}`;
}

/** `a; b; c; and n more`: the first three, then how many are left (schema §16.3.1). */
function firstThree(items: readonly string[]): string {
  const shownItems = items.slice(0, NAMED_MAX);
  return items.length > NAMED_MAX ? [...shownItems, `and ${items.length - NAMED_MAX} more`].join("; ") : shownItems.join("; ");
}

/** Gone quiet: the area's projects the assistant's `project_stalled` names (assistant.md §3.3), on the same snapshot and less the dismissed ones, by title (schema §16.3.1). */
function goneQuietLine(workspace: Workspace, snapshot: Snapshot | null, now: Date, area: Note, shown: ReadonlyMap<string, Note>, named: Set<string>): string | null {
  // Brain only without a snapshot, as the assistant runs when Notion is unreachable (assistant.md §2.3).
  const input: Snapshot = snapshot ?? { as_of: formatTimestamp(now), notion: "unreachable", repos: [] };
  // With the assistant's dismissals: a project_stalled you dismissed is not listed (cli §5.40, assistant.md §3.5).
  const store = readDismissals(workspace.root);
  if (store.problems.length > 0) throw new BrainError("DISMISSALS_UNREADABLE", `${store.problems[0]}; run brain lint to see it`);
  const result = computeFindings({ snapshot: input, notes: workspace.notes, config: workspace.config, dismissals: store.entries, scope: null, signal: "project_stalled", exclude: new Set(), limit: Number.MAX_SAFE_INTEGER, numberFrom: 1 });
  const stalled = result.findings
    .filter((finding) => finding.area === area.id && finding.project !== null && shown.has(finding.project))
    .map((finding) => ({ id: finding.project!, title: text(shown.get(finding.project!)!.attributes.title) }))
    .sort(byTitle);
  if (stalled.length === 0) return null;
  for (const project of stalled.slice(0, NAMED_MAX)) named.add(project.id);
  return `Gone quiet: ${firstThree(stalled.map((project) => project.title))}`;
}

/** Whether a project is live (assistant.md §3.1): not archived, and not Done or Cancelled, by its live row when there is one. */
function liveProject(note: Note, row: { status: string | null; archived: boolean } | undefined): boolean {
  const fields = isRecord(note.attributes.notion_fields) ? note.attributes.notion_fields : {};
  const status = row !== undefined ? row.status : typeof fields.status === "string" ? fields.status : null;
  return !archivedInBrain(note, row?.archived) && status !== "Done" && status !== "Cancelled";
}

/** A goal that isn't archived and whose status passes `statuses` (Not Started or Active for Goals; anything but Achieved or Dropped for key results). */
function goalIn(note: Note, statuses: (status: unknown) => boolean): boolean {
  const fields = isRecord(note.attributes.notion_fields) ? note.attributes.notion_fields : {};
  return fields.archived !== true && note.attributes.lifecycle !== "archived" && !note.path.startsWith("archive/") && statuses(fields.status);
}

/** Next deadline: the nearest date on or after today among open tasks, live projects' end dates and open key results (schema §16.3.1). */
function nextDeadlineLine(workspace: Workspace, live: Snapshot | null, area: Note, all: readonly Note[], shown: readonly Note[], belongs: (note: Note) => boolean, today: string, named: Set<string>): string | null {
  const candidates: Array<{ date: string; rank: number; title: string; id: string | null }> = [];
  for (const task of tasksOf(workspace, live, area, all, belongs)) {
    if (task.belongs && task.open && task.due !== null && task.due >= today) candidates.push({ date: task.due, rank: 0, title: task.title, id: null });
  }
  const { rowOf } = matchRows(live?.projects ?? [], all.filter((note) => note.type === "project"));
  for (const project of shown.filter((note) => note.type === "project" && note.attributes.area === area.id)) {
    const fields = isRecord(project.attributes.notion_fields) ? project.attributes.notion_fields : {};
    const end = isRecord(fields.dates) ? text(fields.dates.end) : "";
    if (end !== "" && end >= today && liveProject(project, rowOf.get(project.id))) candidates.push({ date: end, rank: 1, title: text(project.attributes.title), id: project.id });
  }
  for (const goal of shown.filter((note) => note.type === "goal" && note.attributes.area === area.id && goalIn(note, (status) => status !== "Achieved" && status !== "Dropped"))) {
    const fields = isRecord(goal.attributes.notion_fields) ? goal.attributes.notion_fields : {};
    for (const result of Array.isArray(fields.key_results) ? fields.key_results : []) {
      if (!isRecord(result) || result.done === true) continue;
      const due = text(result.due);
      if (due !== "" && due >= today) candidates.push({ date: due, rank: 2, title: text(result.name), id: goal.id });
    }
  }
  candidates.sort((a, b) => compareCodePoints(a.date, b.date) || a.rank - b.rank || compareCodePoints(titleKey(a.title), titleKey(b.title)));
  const next = candidates[0];
  if (next === undefined) return null;
  if (next.id !== null) named.add(next.id);
  return `Next deadline: ${next.title} · ${dayMonth(next.date)}`;
}

/** Goals: the area's goals Not Started or Active and not archived, with their progress as a whole percentage, by title (schema §16.3.1). */
function goalsLine(shown: readonly Note[], area: Note, named: Set<string>): string | null {
  const goals = shown
    .filter((note) => note.type === "goal" && note.attributes.area === area.id && goalIn(note, (status) => status === "Not Started" || status === "Active"))
    .map((note) => ({ id: note.id, title: text(note.attributes.title), progress: isRecord(note.attributes.notion_fields) ? note.attributes.notion_fields.progress : undefined }))
    .sort(byTitle);
  if (goals.length === 0) return null;
  for (const goal of goals.slice(0, NAMED_MAX)) named.add(goal.id);
  // A goal with no progress in its snapshot shows no percentage rather than a made-up 0%.
  return `Goals: ${firstThree(goals.map((goal) => (typeof goal.progress === "number" ? `${goal.title} · ${Math.round(goal.progress * 100)}%` : goal.title)))}`;
}

const ITEM = /^- \[[ xX]\] ([UC])(\d+) · /;

/** Clean-up: this week's Already cleaned (U) and For you to tick (C) items whose target belongs to the area, from the week's report (schema §16.3.1). */
function cleanupLine(workspace: Workspace, report: Note | null, targetBelongs: (id: unknown) => boolean): string | null {
  if (report === null) return null;
  let row: Record<string, { proposal: string }> = {};
  try {
    const state = readState(workspace.root);
    row = state?.weeks[text(report.attributes.week)]?.row ?? {};
  } catch {
    // An unreadable state maps no label to its proposal: the line is left out, and `brain lint` reports the file.
  }
  const lines = report.body.split("\n");
  const start = lines.findIndex((line) => line.trimEnd() === "## Clean-up");
  let cleaned = 0;
  let waiting = 0;
  if (start >= 0) {
    for (const line of lines.slice(start + 1)) {
      if (line.startsWith("## ")) break;
      const match = ITEM.exec(line);
      if (match === null) continue;
      const slot = row[`${match[1]}${match[2]}`];
      if (slot === undefined || !targetBelongs(workspace.get(slot.proposal)?.attributes.target)) continue;
      if (match[1] === "U") cleaned += 1;
      else waiting += 1;
    }
  }
  const parts = [cleaned > 0 ? `${cleaned} cleaned` : null, waiting > 0 ? `${waiting} ${waiting === 1 ? "waits" : "wait"} for you in this week's review` : null].filter((part): part is string => part !== null);
  return parts.length === 0 ? null : `Clean-up: ${parts.join(" · ")}`;
}

export interface BriefInput { highlights: string[]; recommendation: string | null }

/** `area brief`'s input (cli §5.40): one to three highlights of one line and at most 160 characters; a recommendation of one line and at most 240, or null. */
export function checkBriefInput(value: unknown): BriefInput {
  const problems: InputProblem[] = [];
  if (!isRecord(value)) assertNoProblems([{ pointer: "", message: "must be an object with highlights and recommendation" }]);
  const input = value as Record<string, unknown>;
  for (const key of Object.keys(input)) if (key !== "highlights" && key !== "recommendation") problems.push({ pointer: `/${key}`, message: "is not a field of the input" });
  const highlights = input.highlights;
  if (!Array.isArray(highlights) || highlights.length === 0 || highlights.length > HIGHLIGHTS_MAX) {
    problems.push({ pointer: "/highlights", message: `must hold one to ${HIGHLIGHTS_MAX} highlights` });
  } else {
    highlights.forEach((highlight, index) => {
      if (typeof highlight !== "string" || highlight.trim() === "") problems.push({ pointer: `/highlights/${index}`, message: "must be a non-empty string" });
      else if (/[\r\n]/.test(highlight)) problems.push({ pointer: `/highlights/${index}`, message: "must be one line" });
      else if (highlight.length > HIGHLIGHT_CHARS) problems.push({ pointer: `/highlights/${index}`, message: `must be at most ${HIGHLIGHT_CHARS} characters` });
    });
  }
  const recommendation = input.recommendation;
  if (!Object.hasOwn(input, "recommendation")) problems.push({ pointer: "/recommendation", message: "is required: a sentence, or null" });
  else if (recommendation !== null) {
    if (typeof recommendation !== "string" || recommendation.trim() === "") problems.push({ pointer: "/recommendation", message: "must be a non-empty string, or null" });
    else if (/[\r\n]/.test(recommendation)) problems.push({ pointer: "/recommendation", message: "must be one line" });
    else if (recommendation.length > RECOMMENDATION_CHARS) problems.push({ pointer: "/recommendation", message: `must be at most ${RECOMMENDATION_CHARS} characters` });
  }
  assertNoProblems(problems);
  return { highlights: (highlights as string[]).map((highlight) => highlight.trim()), recommendation: recommendation === null ? null : (recommendation as string).trim() };
}

/** The read's body (schema §16.3.1): As of, Highlights, Recommendation, then the computed lines that have something to show. */
export function readBody(input: BriefInput, lines: AreaLines, asOf: string, by: ReadBy): string {
  return [
    `As of ${dayMonthYear(asOf)} · from ${by === "weekly" ? "the weekly review" : "a session"}`,
    "Highlights:",
    ...input.highlights.map((highlight) => `- ${highlight}`),
    `Recommendation: ${input.recommendation ?? "None."}`,
    ...[lines.waiting, lines.gone_quiet, lines.next_deadline, lines.goals, lines.cleanup].filter((line): line is string => line !== null),
  ].join("\n");
}

/** Stage the read's file, replaced whole; it keeps its id and created date when it has them (schema §16.3.1). */
export function stageRead(workspace: Workspace, area: Note, reading: AreaReading, named: readonly string[], body: string, by: ReadBy, now: Date): string {
  const path = areaReadPath(area);
  const current = workspace.notes.find((note) => note.path === path);
  const id = current?.type === "view" && typeof current.id === "string" && current.id.startsWith("vw-") ? current.id : generateId("vw", workspace.ids());
  const attributes = {
    id,
    type: "view",
    title: `${reading.area.title} — read`,
    view_kind: "area_read",
    area: area.id,
    as_of: formatTimestamp(now),
    by,
    inputs: reading.inputs,
    generated_from: [...new Set([area.id, ...named])].sort(compareCodePoints),
    generated_at: formatTimestamp(now),
    created: current !== undefined && typeof current.attributes.created === "string" ? current.attributes.created : formatDate(now),
    updated: formatDate(now),
  };
  workspace.write(path, serializeNewFile(attributes, `${body}\n`));
  return path;
}

/** The read's text as the publish sends it first in the Area brain brief (cli §5.14.4): its body without the blank line before it. */
export function readMarkdown(read: Note): string {
  return read.body.trim();
}
