import { isDeepStrictEqual } from "node:util";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { databaseId, modulesOf } from "./modules.ts";
import { loggedTitle } from "./proposal-read.ts";
import type { Note } from "./notes.ts";
import { formatDate } from "./time.ts";
import type { LogEntry } from "./log.ts";
import type { Workspace } from "./workspace.ts";
import { englishValue, propertyName, propertyValue, spaceLanguage } from "./space-names.ts";
import { staysEnglish } from "../text/language.ts";
import { spaceTexts } from "../text/space.ts";

const PROPERTIES: Readonly<Record<string, readonly string[]>> = { tasks: ["status", "due", "project", "area"], projects: ["status", "archived"], areas: ["archived"] };
const PROJECT_STATUSES = ["Planned", "Active", "On Hold", "Done", "Cancelled"];
const LABELS = { status: "Status", due: "Due", project: "Project", area: "Area", archived: "Archived", domain: "Domain" } as const;
const PAGE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const ASSISTANT_SOURCE = "agent:ultimate-assistant/";
const SET_FIELDS: Readonly<Record<string, { targets: readonly string[]; type: string }>> = { area: { targets: ["project", "decision", "question", "reference", "source", "meeting"], type: "area" }, domain: { targets: ["area"], type: "domain" } };
const TARGET_NAMES: Readonly<Record<string, string>> = { project: "project", decision: "decision", question: "question", reference: "Document", source: "source", meeting: "meeting", area: "Area" };

export function areaGroup(workspace: Workspace, target: Note): Note[] {
  const whole = (note: Note) => note.type === "reference" && note.attributes.origin === "whole" && Array.isArray(note.attributes.sources) && note.attributes.sources.length === 1;
  let source: Note | undefined;
  if (target.type === "source") source = target;
  else if (whole(target)) { const named = workspace.get(String((target.attributes.sources as unknown[])[0])); if (named?.type === "source") source = named; }
  if (source === undefined) return [target];
  const members = [source, ...workspace.notes.filter((note) => whole(note) && (note.attributes.sources as unknown[])[0] === source!.id)];
  return [target, ...members.filter((note) => note.id !== target.id)];
}

export function projectsProblem(workspace: Workspace, target: Note): string | undefined {
  if (target.type !== "decision" && target.type !== "question") return undefined;
  const projects = Array.isArray(target.attributes.projects) ? target.attributes.projects.map(String) : [];
  if (projects.length === 0) return undefined;
  const named = projects.map((id) => { const title = workspace.get(id)?.attributes.title; return typeof title === "string" ? `${title} (${id})` : id; }).join(", ");
  return staysEnglish(`${target.id} takes its Area from its project${projects.length === 1 ? "" : "s"} ${named}: move the project instead`);
}

export interface NotionWrite {
  proposal: string;
  database: string;
  page_id: string | null;
  property: string;
  payload: { type: string; value: unknown };
  expect: unknown;
  value: unknown;
  action?: "create";
  properties?: Record<string, { type: string; value: unknown }>;
}

export interface TrashWrite {
  proposal: string;
  database: string;
  page_id: string;
  action: "trash";
  expect: Record<string, string>;
}

export type PageWrite = NotionWrite | TrashWrite;

export function createTaskWrite(workspace: Workspace, id: string, title: string, projectNote: Note): NotionWrite {
  const name = taskProperty(workspace, "title") || "Name";
  const project = taskProperty(workspace, "project") || "Project";
  const area = taskProperty(workspace, "area");
  const areaPage = workspace.get(String(projectNote.attributes.area))?.attributes.notion;
  return {
    proposal: id, database: "tasks", action: "create", page_id: null, property: name, payload: { type: "title", value: title }, expect: null, value: title,
    properties: { [name]: { type: "title", value: title }, [project]: { type: "relation", value: [projectNote.attributes.notion] }, ...(area !== "" && typeof areaPage === "string" ? { [area]: { type: "relation", value: [areaPage] } } : {}) },
  };
}

const invalid = (pointer: string, message: string): never => {
  throw new BrainError("INPUT_INVALID", `${pointer} ${message}`, [{ pointer, message }]);
};
const unknownId = (pointer: string, id: unknown): never => {
  throw new BrainError("UNKNOWN_ID", `${pointer}: no note with id ${String(id)}`, [{ pointer, message: "does not exist" }]);
};

export function notionValueProblem(database: string, property: string, value: unknown, after: boolean): string | undefined {
  if (property === "status") {
    if (value === null) return after ? staysEnglish("can't be null on status") : undefined;
    if (typeof value !== "string" || value.trim() === "") return staysEnglish("must be a non-empty string or null");
    if (database === "projects" && !PROJECT_STATUSES.includes(value)) return staysEnglish(`must be one of ${PROJECT_STATUSES.join(", ")}`);
    return undefined;
  }
  if (property === "due") return value === null || (typeof value === "string" && DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))) ? undefined : staysEnglish("must be a YYYY-MM-DD date or null");
  if (property === "project" || property === "area") {
    if (!Array.isArray(value) || value.some((id) => typeof id !== "string" || !PAGE.test(id))) return staysEnglish("must be a list of page ids (dashed, lowercase)");
    const sorted = [...new Set(value as string[])].sort();
    return isDeepStrictEqual(sorted, value) ? undefined : staysEnglish("must be sorted and without duplicates");
  }
  if (property === "archived") return typeof value === "boolean" ? undefined : staysEnglish("must be a boolean");
  return staysEnglish("is not a notion_change property");
}

export function valueInEnglish(workspace: Workspace, database: string, property: string, value: unknown): unknown {
  return englishValue(spaceLanguage(workspace.config), database, LABELS[property as keyof typeof LABELS], value);
}

export function trashWrite(workspace: Workspace, id: string, p: Record<string, unknown>): TrashWrite {
  const database = String(p.database);
  return { proposal: id, database, page_id: String(p.page), action: "trash", expect: { [propertyName(spaceLanguage(workspace.config), database, "Brain ID")]: String(p.brain_id) } };
}

export function checkNotionChange(workspace: Workspace, item: Record<string, unknown>, pointer: string): { noChange: boolean; value_before: unknown; value_after: unknown } {
  const database = item.database;
  if (typeof database !== "string" || PROPERTIES[database] === undefined) invalid(`${pointer}/database`, staysEnglish("must be tasks, projects or areas"));
  const db = database as string;
  if (typeof item.property !== "string" || !PROPERTIES[db]!.includes(item.property)) invalid(`${pointer}/property`, staysEnglish(`must be one of ${PROPERTIES[db]!.join(", ")} on ${db}`));
  const property = item.property as string;
  if (db === "tasks") {
    if (!modulesOf(workspace.config).tasks) throw new BrainError("MODULE_OFF", spaceTexts().tasks_off, [{ pointer: `${pointer}/database`, message: "the Tasks module is off" }]);
    if (taskProperty(workspace, property) === "") invalid(`${pointer}/property`, staysEnglish(`has no mapping in notion.tasks.properties.${property}`));
    if (item.target !== undefined) invalid(`${pointer}/target`, staysEnglish("a task has no note: leave target out"));
  } else if (databaseId(workspace.config, db) === "") {
    invalid(`${pointer}/database`, staysEnglish(`the ${db} database is not configured in brain.json`));
  }
  if (typeof item.page !== "string" || !PAGE.test(item.page)) invalid(`${pointer}/page`, staysEnglish("must be a Notion page id, dashed and lowercase"));
  if (typeof item.page_title !== "string" || item.page_title.trim() === "") invalid(`${pointer}/page_title`, staysEnglish("must be the row's Name"));
  const values = { value_before: valueInEnglish(workspace, db, property, item.value_before), value_after: valueInEnglish(workspace, db, property, item.value_after) };
  for (const key of ["value_before", "value_after"] as const) {
    if (!Object.hasOwn(item, key)) invalid(`${pointer}/${key}`, staysEnglish("is required"));
    const problem = notionValueProblem(db, property, values[key], key === "value_after");
    if (problem !== undefined) invalid(`${pointer}/${key}`, problem);
  }
  if (db !== "tasks") {
    if (typeof item.target !== "string") invalid(`${pointer}/target`, staysEnglish(`must be the ${db === "projects" ? "project" : "Area"} of the page`));
    const target = workspace.get(item.target as string) ?? unknownId(`${pointer}/target`, item.target);
    const type = db === "projects" ? "project" : "area";
    if (target.type !== type) invalid(`${pointer}/target`, staysEnglish(`is a ${target.type}; the ${db} database holds ${type} pages`));
    if (target.attributes.notion !== undefined && target.attributes.notion !== item.page) invalid(`${pointer}/page`, staysEnglish(`is not ${target.id}'s page (${String(target.attributes.notion)})`));
  }
  checkArea(workspace, item, pointer);
  return { ...values, noChange: isDeepStrictEqual(values.value_before, values.value_after) };
}

export function resolveSetField(workspace: Workspace, item: Record<string, unknown>, fields: Record<string, unknown>, pointer: string): { noChange: boolean } {
  const spec = typeof item.field === "string" ? SET_FIELDS[item.field] : undefined;
  if (spec === undefined) invalid(`${pointer}/field`, staysEnglish("must be area (a project, decision, question, Document, source or meeting) or domain (an Area)"));
  const target = workspace.get(String(item.target)) ?? unknownId(`${pointer}/target`, item.target);
  if (!spec!.targets.includes(target.type)) invalid(`${pointer}/field`, staysEnglish(`${String(item.field)} is set on a ${spec!.targets.map((type) => TARGET_NAMES[type]).join(", ")}, and ${target.id} is a ${TARGET_NAMES[target.type] ?? target.type}`));
  if (item.field === "area") { const problem = projectsProblem(workspace, target); if (problem !== undefined) invalid(`${pointer}/target`, problem); }
  const after = typeof item.after === "string" ? workspace.get(item.after) : undefined;
  if (after === undefined) unknownId(`${pointer}/after`, item.after);
  if (after!.type !== spec!.type) invalid(`${pointer}/after`, staysEnglish(`is a ${after!.type}; ${String(item.field)} names a ${spec!.type}`));
  const current = target.attributes[item.field as string];
  if (item.before !== undefined && !isDeepStrictEqual(item.before, current)) {
    throw new BrainError("BEFORE_MISMATCH", `${pointer}/before is ${JSON.stringify(item.before)}, but ${target.id} ${String(item.field)} is ${current === undefined ? "absent" : JSON.stringify(current)}`, [{ pointer: `${pointer}/before`, message: "differs from the note's current value" }]);
  }
  if (current === undefined) delete fields.before;
  else fields.before = current;
  checkArea(workspace, item, pointer);
  if (fields.area === undefined) {
    const home = target.type === "area" ? target.id : target.attributes.area;
    if (typeof home === "string") fields.area = home;
  }
  return { noChange: areaGroup(workspace, target).every((note) => isDeepStrictEqual(note.attributes[item.field as string], item.after)) };
}

function checkArea(workspace: Workspace, item: Record<string, unknown>, pointer: string): void {
  if (item.area === undefined) return;
  const area = typeof item.area === "string" ? workspace.get(item.area) : undefined;
  if (area === undefined) unknownId(`${pointer}/area`, item.area);
  if (area!.type !== "area") invalid(`${pointer}/area`, staysEnglish(`is a ${area!.type}, not an Area`));
}

export function taskProperty(workspace: Workspace, property: string): string {
  const notion = isRecord(workspace.config.notion) ? workspace.config.notion : {};
  const tasks = isRecord(notion.tasks) ? notion.tasks : {};
  const properties = isRecord(tasks.properties) ? tasks.properties : {};
  return typeof properties[property] === "string" ? properties[property] : "";
}

export function shownValue(value: unknown, workspace: Workspace, noteIds = false, title: NoteTitle = (note) => note.attributes.title): string {
  if (value === null || value === undefined) return spaceTexts().value.none;
  if (typeof value === "boolean") return value ? spaceTexts().value.yes : spaceTexts().value.no;
  if (Array.isArray(value)) return value.length === 0 ? spaceTexts().value.none : value.map((id) => titleOfPage(workspace, String(id), title)).join(", ");
  if (noteIds && typeof value === "string") { const note = workspace.get(value); return String((note === undefined ? undefined : title(note)) ?? value); }
  return String(value);
}

type NoteTitle = (note: Note) => unknown;

function titleOfPage(workspace: Workspace, page: string, title: NoteTitle): string {
  const note = workspace.notes.find((candidate) => candidate.attributes.notion === page);
  const shown = note === undefined ? undefined : title(note);
  return typeof shown === "string" ? shown : page;
}

const cut = (title: string) => (title.length > 120 ? `${title.slice(0, 119)}…` : title);

export function defaultTitle(workspace: Workspace, fields: Record<string, unknown>): string {
  if (fields.kind === "notion_change") return cut(`${String(fields.page_title)}: ${LABELS[fields.property as keyof typeof LABELS]} → ${shownValue(fields.value_after, workspace)}`);
  const target = workspace.get(String(fields.target));
  return cut(`${String(target?.attributes.title ?? fields.target)}: ${LABELS[fields.field as keyof typeof LABELS]} → ${shownValue(fields.after, workspace, true)}`);
}

export function duplicateOf(workspace: Workspace, fields: Record<string, unknown>): Note | undefined {
  return workspace.notes.find((note) => {
    if (note.type !== "proposal" || note.attributes.kind !== fields.kind) return false;
    const a = note.attributes;
    if (fields.kind === "notion_change") return ["pending", "approved", "edited"].includes(String(a.status)) && a.page === fields.page && a.property === fields.property && isDeepStrictEqual(a.value_after, fields.value_after);
    return a.status === "pending" && a.target === fields.target && a.field === fields.field && a.after === fields.after;
  });
}

export function notionWrite(workspace: Workspace, id: string, p: Record<string, unknown>, value: unknown): NotionWrite | { reason: "NOT_MAPPED"; message: string } {
  const database = String(p.database);
  const property = String(p.property);
  const name = database === "tasks" ? taskProperty(workspace, property) : LABELS[property as keyof typeof LABELS];
  if (name === "") return { reason: "NOT_MAPPED", message: staysEnglish(`notion.tasks.properties.${property} is empty: the Tasks mapping no longer has this property`) };
  const notion = isRecord(workspace.config.notion) ? workspace.config.notion : {};
  const tasks = isRecord(notion.tasks) ? notion.tasks : {};
  const payload = property === "status"
    ? { type: database === "tasks" && tasks.status_type === "status" ? "status" : "select", value }
    : property === "due" ? { type: "date", value: value === null ? null : { start: value, end: null } }
      : property === "archived" ? { type: "checkbox", value }
        : { type: "relation", value };
  const space = spaceLanguage(workspace.config);
  const said = (held: unknown): unknown => propertyValue(space, database, name, held);
  return { proposal: id, database, page_id: String(p.page), property: propertyName(space, database, name), payload: { ...payload, value: said(payload.value) }, expect: said(p.value_before), value: said(value) };
}

export function fixValueProblem(workspace: Workspace, p: Record<string, unknown>, value: unknown): string | undefined {
  if (p.kind === "notion_change") {
    const problem = notionValueProblem(String(p.database), String(p.property), value, true);
    return problem === undefined ? undefined : staysEnglish(`the fix's value ${problem}`);
  }
  const spec = SET_FIELDS[String(p.field)];
  const note = typeof value === "string" ? workspace.get(value) : undefined;
  return note !== undefined && note.type === spec?.type ? undefined : staysEnglish(`${String(value)} must be an existing ${spec?.type ?? "note"}`);
}

export interface SettleResult {
  proposal: string;
  result: "applied" | "closed" | "skipped" | "failed";
  reason?: string;
  changed: string[];
}

export function parseSettleInput(input: unknown): Array<{ proposal: string; result: "applied" | "stale" }> {
  const problems: Array<{ pointer: string; message: string }> = [];
  if (!isRecord(input) || !Array.isArray(input.settled)) throw new BrainError("INPUT_INVALID", "settle input needs a settled list", [{ pointer: "/settled", message: "must be a list" }]);
  for (const key of Object.keys(input)) if (key !== "settled") problems.push({ pointer: `/${key}`, message: "unknown key" });
  input.settled.forEach((item, index) => {
    const pointer = `/settled/${index}`;
    if (!isRecord(item)) { problems.push({ pointer, message: "must be an object" }); return; }
    for (const key of Object.keys(item)) if (key !== "proposal" && key !== "result") problems.push({ pointer: `${pointer}/${key}`, message: "unknown key" });
    if (typeof item.proposal !== "string") problems.push({ pointer: `${pointer}/proposal`, message: "must be a proposal id" });
    if (item.result !== "applied" && item.result !== "stale") problems.push({ pointer: `${pointer}/result`, message: "must be applied or stale" });
  });
  if (problems.length > 0) throw new BrainError("INPUT_INVALID", `${problems.length} problem${problems.length === 1 ? "" : "s"} in input: ${problems.map((p) => `${p.pointer} ${p.message}`).join("; ")}`, problems);
  return input.settled as Array<{ proposal: string; result: "applied" | "stale" }>;
}

export function settle(workspace: Workspace, items: ReadonlyArray<{ proposal: string; result: "applied" | "stale" }>, now: Date): { settled: SettleResult[]; log: LogEntry[] } {
  const settled: SettleResult[] = [];
  const log: LogEntry[] = [];
  for (const item of items) {
    const note = workspace.get(item.proposal);
    if (note === undefined || note.type !== "proposal") { settled.push({ proposal: item.proposal, result: "failed", reason: "UNKNOWN_ID", changed: [] }); continue; }
    const status = String(note.attributes.status);
    if (status === "applied" || status === "closed") { settled.push({ proposal: item.proposal, result: "skipped", reason: "ALREADY_TERMINAL", changed: [] }); continue; }
    const awaiting = note.attributes.kind === "notion_change" || note.attributes.kind === "new_task" || (note.attributes.kind === "orphan" && note.attributes.orphan === "no_note");
    if (!awaiting || (status !== "approved" && status !== "edited")) { settled.push({ proposal: item.proposal, result: "failed", reason: "NOT_AWAITING", changed: [] }); continue; }
    const start = workspace.checkpoint();
    const document = workspace.edit(note);
    const result = item.result === "applied" ? "applied" : "closed";
    document.attributes.status = result;
    if (result === "closed") document.attributes.closed_reason = "stale";
    document.attributes.updated = formatDate(now);
    workspace.save(note.path, document);
    if (workspace.newErrors().length > 0) {
      workspace.restore(start);
      settled.push({ proposal: item.proposal, result: "failed", reason: "INVALID_RESULT", changed: [] });
      continue;
    }
    settled.push({ proposal: item.proposal, result, changed: workspace.changedSince(start) });
    log.push({ op: "apply", id: note.id, title: loggedTitle(note, workspace), pairs: [["result", result]] });
  }
  return { settled, log };
}
