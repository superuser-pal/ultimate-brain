import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";

import { databasesOf, type DatabaseEntry } from "./databases.ts";
import { isRecord } from "./input.ts";
import { modulesOf } from "./modules.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { STYLE_END, STYLE_START } from "./style.ts";
import { titleWithheld } from "./suppressions.ts";

export const STRUCTURE_START = "<!-- ultimate-brain:structure:start -->";
export const STRUCTURE_END = "<!-- ultimate-brain:structure:end -->";
const RULES_START = /^<!-- ultimate-brain:rules:start\b[^\n]*-->$/gm;
const RULES_END = "<!-- ultimate-brain:rules:end -->";

const INTRO = "Written by `brain index` from your Domain, Area and Project notes (active Projects only); edits inside this block are overwritten. Use it to place what you write. It never authorises a new Domain, Area or Project, and it is not a source for an answer.";
const LOOKUP = "When the user names a Domain, Area or Project to ask about or work on, use `brain query --place \"<their words>\" --brain . --json` first and read its briefs. Use brain-query to say which place it found, ask when several match, or search when none does. Read its tasks from Notion every time you state a task or status, including in this session.";
const DATABASES = "Databases you keep (write to one only where its line says \"may write\", and only after the user's yes; never create a database outside an Area or a Project: brain database add; a notion id below is the database's: retrieve it, then query its data source):";
const STATE_WORDS: Readonly<Record<string, string>> = {
  known: "known only, never read",
  source: "connected: the rows you mark come in",
  reference: "connected: read when asked, nothing kept",
};

export type StructureAction = "created" | "updated" | "removed" | "unchanged";

export function structureBlock(notes: readonly Note[], config: Record<string, unknown>): string | undefined {
  const domainsOn = modulesOf(config).domains;
  const seen = new Set<string>();
  const unique = notes.filter((note) => !seen.has(note.id) && seen.add(note.id));
  const domains = domainsOn ? sorted(unique.filter((note) => note.type === "domain" && live(note))) : [];
  const areas = sorted(unique.filter((note) => note.type === "area" && live(note)));
  const projects = sorted(unique.filter((note) => note.type === "project" && live(note) && activeOrUnsynced(note)));
  const databases = databaseLines(unique, config);
  if (domains.length === 0 && areas.length === 0 && projects.length === 0 && databases.length === 0) return undefined;

  const domainIds = new Set(domains.map((note) => note.id));
  const areaIds = new Set(areas.map((note) => note.id));
  const projectsOf = (area: string) => projects.filter((project) => project.attributes.area === area);
  const areaLines = (list: readonly Note[], indent: string) => list.flatMap((area) => [
    `${indent}${entry(area)}`,
    ...projectsOf(area.id).map((project) => `${indent}  ${entry(project)}`),
  ]);

  const lines: string[] = [];
  if (domainsOn) {
    for (const domain of domains) {
      lines.push(entry(domain), ...areaLines(areas.filter((area) => area.attributes.domain === domain.id), "  "));
    }
    const homeless = areas.filter((area) => typeof area.attributes.domain !== "string" || !domainIds.has(area.attributes.domain));
    if (homeless.length > 0) lines.push("- No domain", ...areaLines(homeless, "  "));
  } else {
    lines.push(...areaLines(areas, ""));
  }
  const orphans = projects.filter((project) => typeof project.attributes.area !== "string" || !areaIds.has(project.attributes.area));
  if (orphans.length > 0) lines.push("- No area", ...orphans.map((project) => `  ${entry(project)}`));

  return [STRUCTURE_START, "## Your structure", "", INTRO, ...paragraph(lines), ...paragraph(databases.length === 0 ? [] : [DATABASES, ...databases]), "", LOOKUP, STRUCTURE_END].join("\n");
}

function paragraph(lines: readonly string[]): string[] {
  return lines.length === 0 ? [] : ["", ...lines];
}

function databaseLines(notes: readonly Note[], config: Record<string, unknown>): string[] {
  const lines = databasesOf(config).filter((database) => database.id !== undefined && database.state !== "ignored").map((database) => databaseLine(notes, database));
  const tasks = record(record(config.notion).tasks).database;
  if (modulesOf(config).tasks && typeof tasks === "string" && tasks !== "") lines.push(`- Tasks — notion ${tasks} · your tasks (0018) · may write: the tasks an ingest creates (capture-and-review §6)`);
  return lines;
}

function databaseLine(notes: readonly Note[], database: DatabaseEntry): string {
  const placeId = String(database.area ?? database.project);
  const place = notes.find((note) => note.id === placeId);
  const placeTitle = place === undefined ? placeId : shownTitle(place);
  const tab = database.sheet === undefined ? "" : ` · tab ${oneLine(database.sheet)}`;
  const write = database.write === "yes" ? "may write" : "read-only";
  return `- ${oneLine(String(database.title))} (${database.name}) — ${database.app} ${database.id}${tab} · under ${placeTitle} — ${placeId} · ${STATE_WORDS[database.state]} · ${write} · ${oneLine(String(database.purpose))}`;
}

function shownTitle(note: Note): string {
  return titleWithheld(note) ? "(title withheld: awaiting cleanup)" : oneLine(String(note.attributes.title ?? ""));
}

function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export function withStructureBlock(text: string, block: string | undefined): { text: string; action: StructureAction } | undefined {
  const rulesStarts = [...text.matchAll(RULES_START)].map((match) => match.index!);
  const rulesEnds = lineStarts(text, RULES_END);
  if (rulesStarts.length !== 1 || rulesEnds.length !== 1 || rulesEnds[0]! < rulesStarts[0]!) return undefined;
  let after = rulesEnds[0]! + RULES_END.length;
  const styleStarts = lineStarts(text, STYLE_START);
  const styleEnds = lineStarts(text, STYLE_END);
  if (styleStarts.length > 1 || styleEnds.length > 1 || styleStarts.length !== styleEnds.length) return undefined;
  if (styleStarts.length === 1) {
    if (styleStarts[0]! < after || styleEnds[0]! < styleStarts[0]!) return undefined;
    after = styleEnds[0]! + STYLE_END.length;
  }
  const starts = lineStarts(text, STRUCTURE_START);
  const ends = lineStarts(text, STRUCTURE_END);
  if (starts.length > 1 || ends.length > 1 || starts.length !== ends.length) return undefined;

  if (starts.length === 0) {
    if (block === undefined) return { text, action: "unchanged" };
    return { text: `${text.slice(0, after)}\n\n${block}${text.slice(after)}`, action: "created" };
  }
  const start = starts[0]!;
  const end = ends[0]! + STRUCTURE_END.length;
  if (end < start || start < after) return undefined;
  if (block !== undefined) {
    const next = `${text.slice(0, start)}${block}${text.slice(end)}`;
    return { text: next, action: next === text ? "unchanged" : "updated" };
  }
  const blankBefore = text.slice(0, start).endsWith("\n\n");
  if (text[end] === "\n") return { text: `${text.slice(0, blankBefore ? start - 1 : start)}${text.slice(end + 1)}`, action: "removed" };
  return { text: `${text.slice(0, blankBefore ? start - 2 : start)}${text.slice(end)}`, action: "removed" };
}

export interface PlannedStructure {
  before: string | null;
  after: string | undefined;
  action: StructureAction | "skipped";
  warn: boolean;
}

export async function planStructure(root: string, notes: readonly Note[], config: Record<string, unknown>): Promise<PlannedStructure> {
  const symlink = await isSymlink(join(root, "AGENTS.md"));
  return planStructureText(await readAgentsMarkdown(root), structureBlock(notes, config), symlink);
}

export function planStructureText(before: string | null, block: string | undefined, symlink = false): PlannedStructure {
  if (before === null) return { before, after: undefined, action: "skipped", warn: symlink && block !== undefined };
  const written = withStructureBlock(before, block);
  if (written === undefined) {
    const hasBlock = lineStarts(before, STRUCTURE_START).length > 0 || lineStarts(before, STRUCTURE_END).length > 0;
    return { before, after: undefined, action: "skipped", warn: block !== undefined || hasBlock };
  }
  return { before, after: written.text, action: written.action, warn: false };
}

export function structureStale(plan: PlannedStructure): boolean {
  return plan.action !== "unchanged" && plan.action !== "skipped";
}

export async function readAgentsMarkdown(root: string): Promise<string | null> {
  const path = join(root, "AGENTS.md");
  if (await isSymlink(path)) return null;
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && (error.code === "ENOENT" || error.code === "ENOTDIR" || error.code === "EISDIR")) return null;
    throw error;
  }
}

async function isSymlink(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isSymbolicLink();
  } catch {
    return false;
  }
}

export function live(note: Note): boolean {
  const notionFields = note.attributes.notion_fields;
  const archived = typeof notionFields === "object" && notionFields !== null && (notionFields as Record<string, unknown>).archived === true;
  return note.attributes.lifecycle !== "archived" && !archived;
}

export function activeOrUnsynced(project: Note): boolean {
  const notionFields = project.attributes.notion_fields;
  const status = typeof notionFields === "object" && notionFields !== null ? (notionFields as Record<string, unknown>).status : undefined;
  return status === undefined || status === null || status === "Active";
}

function entry(note: Note): string {
  const notion = typeof note.attributes.notion === "string" && note.attributes.notion !== "" ? ` · Notion ${note.attributes.notion}` : "";
  return `- ${shownTitle(note)} — ${note.id}${notion}`;
}

function sorted(notes: readonly Note[]): Note[] {
  const key = (note: Note) => (titleWithheld(note) ? "" : String(note.attributes.title ?? "")).normalize("NFC").toLowerCase();
  return [...notes].sort((a, b) => compareCodePoints(key(a), key(b)) || compareCodePoints(a.id, b.id));
}

export function oneLine(value: string): string {
  return value.replace(/[ \t]*(?:\r\n|\r|\n)[ \t]*/g, " ").trim();
}

function lineStarts(text: string, marker: string): number[] {
  const out: number[] = [];
  let at = 0;
  for (const line of text.split("\n")) {
    if (line === marker) out.push(at);
    at += line.length + 1;
  }
  return out;
}
