import { readFile, stat } from "node:fs/promises";
import { basename, join, resolve } from "node:path";

import { readMarker } from "./brain-marker.ts";
import { BrainError } from "./errors.ts";
import { FACTORY_PLAN, FACTORY_STATUS_MAP, FACTORY_TASK_SOURCE, hasFactoryPlan, kitBytesIfAny, kitProblems, KIT_FILE, parseKitBytes, type Kit, type TaskSource } from "./link-kit.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { queryTerms, queryTypes, queryWords, rankCandidates, retiredMemory } from "./query.ts";
import { parseMarkdownTasks, readableLinesWithIndex, statusMap } from "./repo-tasks.ts";
import { answerNote, citeLabel, contextFor, eligibleNote, nothingRestricted, publishableNote, titleWithheld, type Loaded } from "./suppressions.ts";
import type { Context } from "./eligibility.ts";
import type { LocalNotes } from "./reach.ts";
import { isMissing } from "./unreadable.ts";

type Exclusions = Parameters<typeof contextFor>[1];

export interface RecallCaller { repo: string | null; project: string | null; area: string | null; stacks: string[] }

export interface PackMemory { id: string; text: string; scope: string; confidence: string; updated: string; path: string | null; cite?: string }
export interface SearchResult extends PackMemory { score: number; superseded_by?: string }
export interface WorkItem { task: string; title: string; status: string; stopped: string | null; source: string }

export interface Pack {
  caller: RecallCaller;
  budget: number;
  tokens: number;
  work: WorkItem[];
  memories: PackMemory[];
  omitted: { memories: number; work: number };
  work_unread: string | null;
  text: string;
}

export interface Search { caller: RecallCaller; query: string; tokens: number; results: SearchResult[] }

const TEXT_LIMIT = 300;
export const NO_CALLER: RecallCaller = { repo: null, project: null, area: null, stacks: [] };

export const estimateTokens = (text: string): number => Math.ceil(Buffer.byteLength(text, "utf8") / 3);

export async function readCaller(folder: string): Promise<{ root: string; caller: RecallCaller }> {
  const root = resolve(folder);
  let directory: boolean;
  try {
    directory = (await stat(root)).isDirectory();
  } catch {
    directory = false;
  }
  if (!directory) throw new BrainError("USAGE", `--repo must be a directory: ${folder}`);
  const read = await readMarker(root, "USAGE", `.brain in ${root}`);
  if (read === null) return { root, caller: { ...NO_CALLER } };
  const marker = read.value;
  return {
    root,
    caller: {
      repo: marker.repo ?? basename(root),
      project: marker.project ?? null,
      area: marker.area ?? null,
      stacks: (marker.stacks ?? []).filter((stack): stack is string => typeof stack === "string"),
    },
  };
}

const list = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const relationTarget = (note: Note, type: string): string | null => {
  const relations = Array.isArray(note.attributes.relations) ? note.attributes.relations as Array<Record<string, unknown>> : [];
  const found = relations.find((relation) => relation.type === type && typeof relation.target === "string");
  return found === undefined ? null : found.target as string;
};

function callerAreas(caller: RecallCaller, notes: readonly Note[]): string[] {
  const areas = caller.area === null ? [] : [caller.area];
  if (caller.project !== null) {
    const project = notes.find((note) => note.id === caller.project && note.type === "project");
    if (typeof project?.attributes.area === "string") areas.push(project.attributes.area);
  }
  return areas;
}

function reachLevel(note: Note, caller: RecallCaller, areas: readonly string[]): number | null {
  const a = note.attributes;
  switch (a.scope) {
    case "general": return 3;
    case "project": return caller.project !== null && list(a.projects).includes(caller.project) ? 0 : null;
    case "area": return list(a.areas).some((area) => areas.includes(area)) ? 1 : null;
    case "stack": return list(a.stacks).some((stack) => caller.stacks.includes(stack)) ? 2 : null;
    default: return null;
  }
}

function sourcesAllLeftOut(note: Note, byId: ReadonlyMap<string, Note>, byKey: ReadonlyMap<string, Note[]>, context: Context): boolean {
  const sources = list(note.attributes.sources);
  if (sources.length === 0) return false;
  return sources.every((entry) => {
    const named = byId.has(entry) ? [byId.get(entry)!] : (byKey.get(entry) ?? []);
    return named.length > 0 && named.every((cited) => eligibleNote(cited, context) === null);
  });
}

interface Candidate { note: Note; original: Note; level: number; supersededBy: string | null; unrestricted: boolean }

export const EVERY_REACH = "every reach";
export type ReviewCaller = RecallCaller | typeof EVERY_REACH;

function memoriesInReach(notes: readonly Note[], loaded: Exclusions, caller: ReviewCaller): Candidate[] {
  const context = contextFor(notes, loaded);
  const byId = new Map(notes.map((note) => [note.id, note]));
  const byKey = new Map<string, Note[]>();
  for (const note of notes) {
    if (note.type !== "source" || typeof note.attributes.source_key !== "string") continue;
    byKey.set(note.attributes.source_key, [...(byKey.get(note.attributes.source_key) ?? []), note]);
  }
  const areas = caller === EVERY_REACH ? [] : callerAreas(caller, notes);
  const found: Candidate[] = [];
  for (const note of notes) {
    if (note.type !== "memory") continue;
    const level = caller === EVERY_REACH ? 0 : reachLevel(note, caller, areas);
    if (level === null) continue;
    const kept = answerNote(note, context);
    if (kept === null || sourcesAllLeftOut(note, byId, byKey, context)) continue;
    found.push({ note: kept, original: note, level, supersededBy: relationTarget(note, "superseded_by"), unrestricted: nothingRestricted(note, context) });
  }
  return found;
}

const isEligible = (candidate: Candidate): boolean => candidate.note.attributes.lifecycle === "reviewed" && candidate.supersededBy === null;
const isRetired = (candidate: Candidate): boolean => candidate.supersededBy === null && retiredMemory(candidate.note);
const isHistorical = (candidate: Candidate): boolean => (candidate.supersededBy !== null && candidate.note.attributes.lifecycle !== "draft") || isRetired(candidate);

export function shownMemories(notes: readonly Note[], loaded: Exclusions, caller: ReviewCaller, superseded: boolean): Map<string, Note> {
  return new Map(memoriesInReach(notes, loaded, caller)
    .filter((candidate) => isEligible(candidate) || (superseded && isHistorical(candidate)))
    .map((candidate) => [candidate.note.id, candidate.note]));
}

const asWritten = (text: string): string => text;

export function memoryText(note: Note, carried: (text: string, path: string) => string = asWritten): string {
  const summary = typeof note.attributes.summary === "string" ? note.attributes.summary.trim() : "";
  return cutAtWord(carried(summary !== "" ? summary : firstParagraph(note.body), note.path));
}

function firstParagraph(body: string): string {
  const lines: string[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || /^#{1,6}(\s|$)/.test(line)) {
      if (lines.length > 0) break;
      continue;
    }
    lines.push(line);
  }
  return lines.join(" ");
}

const firstChars = (text: string, limit: number): string => Array.from(text).slice(0, limit).join("");

function cutAtWord(text: string): string {
  const chars = Array.from(text);
  if (chars.length <= TEXT_LIMIT) return text;
  const head = chars.slice(0, TEXT_LIMIT).join("");
  if (/\s/.test(chars[TEXT_LIMIT]!)) return head.trim();
  const space = head.search(/\s\S*$/);
  return (space <= 0 ? head : head.slice(0, space)).trim();
}

function packMemory(note: Note, carried?: (text: string, path: string) => string): PackMemory {
  const a = note.attributes;
  const withheld = titleWithheld(note);
  return { id: note.id, text: memoryText(note, carried), scope: String(a.scope), confidence: String(a.confidence), updated: String(a.updated ?? ""), path: withheld ? null : note.path, ...(withheld ? { cite: citeLabel(note) } : {}) };
}

const UNSURE = { inferred: "inferred", unverified: "unverified" };

export function memoryLine(memory: PackMemory, unsure: Readonly<Record<string, string>> = UNSURE): string {
  const label = Object.hasOwn(unsure, memory.confidence) ? ` (${unsure[memory.confidence]})` : "";
  return `- ${memory.text}${label}`;
}

export async function readWork(root: string, notes: readonly Note[], config: Record<string, unknown>): Promise<{ work: WorkItem[]; unread: string | null }> {
  let bytes: Buffer | null;
  try {
    bytes = await kitBytesIfAny(root);
  } catch {
    return { work: [], unread: KIT_FILE };
  }
  if (bytes === null) return { work: [], unread: null };
  const read = parseKitBytes(bytes);
  const problems = [...read.problems, ...(read.kit === null ? [] : await kitProblems(read.kit, { notes, config, repos: [] }))];
  if (problems.length > 0) return { work: [], unread: KIT_FILE };
  const kit = read.kit as Kit;
  if (hasFactoryPlan(kit)) return readFactoryPlan(root);
  const source = kit.tasks?.source;
  if (kit.tasks?.mode !== "tracked-in-repo" || source?.kind !== "markdown") return { work: [], unread: null };
  let text: string;
  try {
    text = await readFile(join(root, source.path), "utf8");
  } catch {
    return { work: [], unread: source.path };
  }
  return { work: activeItems(text, source, statusMap(kit)), unread: null };
}

async function readFactoryPlan(root: string): Promise<{ work: WorkItem[]; unread: string | null }> {
  let text: string;
  try {
    text = await readFile(join(root, FACTORY_PLAN), "utf8");
  } catch (error) {
    return { work: [], unread: isMissing(error) ? null : FACTORY_PLAN };
  }
  return { work: activeItems(text, FACTORY_TASK_SOURCE, new Map(Object.entries(FACTORY_STATUS_MAP))), unread: null };
}

function activeItems(text: string, source: Extract<TaskSource, { kind: "markdown" }>, map: ReturnType<typeof statusMap>): WorkItem[] {
  const items = parseMarkdownTasks(text, source, map);
  const lines = readableLinesWithIndex(text);
  const isItem = lines.map((entry) => parseMarkdownTasks(entry.line, source, map).length === 1);
  const itemPositions = lines.flatMap((_, position) => isItem[position] ? [position] : []);
  const work: WorkItem[] = [];
  items.forEach((item, index) => {
    if (item.meaning !== "in_progress" && item.meaning !== "review") return;
    work.push({ task: item.key, title: item.title, status: item.raw, stopped: stoppedLine(lines, isItem, itemPositions[index]!), source: source.path });
  });
  return work;
}

function stoppedLine(lines: ReadonlyArray<{ line: string }>, isItem: readonly boolean[], position: number): string | null {
  for (let next = position + 1; next < lines.length; next += 1) {
    const line = lines[next]!.line;
    if (isItem[next] || /^#{1,6}\s/.test(line)) return null;
    if (line.startsWith("**Stopped:**")) return firstChars(line.slice("**Stopped:**".length).trim(), TEXT_LIMIT).trim();
  }
  return null;
}

function workLine(item: WorkItem): string {
  return `- Work ${item.task} (${item.status}): ${item.title}${item.stopped === null ? "" : ` — stopped: ${item.stopped}`}`;
}

function framing(caller: RecallCaller): string {
  if (caller.repo === null) return "Brain context for this folder.";
  return caller.project === null ? `Brain context for ${caller.repo}.` : `Brain context for ${caller.repo} (${caller.project}).`;
}

function overlap(taskTokens: ReadonlySet<string>, text: string): number {
  return new Set(queryWords(text).filter((word) => taskTokens.has(word))).size;
}

export interface PackInput {
  notes: readonly Note[];
  loaded: Loaded;
  caller: RecallCaller;
  work: { work: WorkItem[]; unread: string | null };
  budget: number;
  task?: string;
  carried?: (text: string, path: string) => string;
  local?: LocalNotes;
}

export function buildPack(input: PackInput): Pack {
  const taskTokens = input.task === undefined ? null : new Set(queryWords(input.task));
  const ranked = memoriesInReach(input.notes, input.loaded, input.caller)
    .filter(({ note }) => input.local?.has(note.id) !== true)
    .filter(isEligible)
    .filter(({ unrestricted }) => unrestricted || input.carried === undefined)
    .map((candidate) => ({ candidate, memory: input.carried === undefined ? packMemory(candidate.note) : packMemory(input.local?.strip(candidate.original) ?? candidate.original, input.carried) }))
    .map((entry) => ({ ...entry, relevance: taskTokens === null ? 0 : overlap(taskTokens, entry.memory.text) }))
    .sort((left, right) => left.candidate.level - right.candidate.level
      || right.relevance - left.relevance
      || compareCodePoints(right.memory.updated, left.memory.updated)
      || compareCodePoints(left.memory.id, right.memory.id))
    .map((entry) => entry.memory);

  const lines = [framing(input.caller)];
  const fits = (line: string): boolean => estimateTokens([...lines, line].join("\n")) <= input.budget;
  const work: WorkItem[] = [];
  const memories: PackMemory[] = [];
  const omitted = { memories: 0, work: 0 };
  for (const item of input.work.work) {
    const line = workLine(item);
    if (fits(line)) { lines.push(line); work.push(item); } else omitted.work += 1;
  }
  for (const memory of ranked) {
    const line = memoryLine(memory);
    if (fits(line)) { lines.push(line); memories.push(memory); } else omitted.memories += 1;
  }
  const text = lines.length === 1 ? "" : lines.join("\n");
  return { caller: input.caller, budget: input.budget, tokens: estimateTokens(text), work, memories, omitted, work_unread: input.work.unread, text };
}

const AREA_MATCH = "\u0000";
const MEMORY_TYPES = queryTypes("memory");

function scored(candidates: readonly Candidate[], query: string, caller: RecallCaller, areas: readonly string[]): SearchResult[] {
  const byId = new Map(candidates.map((candidate) => [candidate.note.id, candidate]));
  const notes = candidates.map(({ note }) => {
    const attributes = { ...note.attributes };
    delete attributes.area;
    if (list(note.attributes.areas).some((area) => areas.includes(area))) attributes.area = AREA_MATCH;
    return { ...note, attributes };
  });
  return rankCandidates(notes, queryTerms(query), MEMORY_TYPES, { repo: caller.repo, project: caller.project, area: AREA_MATCH }, (note) => note)
    .map((candidate) => {
      const found = byId.get(candidate.id)!;
      const result: SearchResult = { ...packMemory(found.note), score: candidate.score };
      if (found.supersededBy !== null) result.superseded_by = found.supersededBy;
      return result;
    });
}

export function searchMemories(notes: readonly Note[], loaded: Loaded, caller: RecallCaller, query: string, limit: number, includeSuperseded: boolean): Search {
  const inReach = memoriesInReach(notes, loaded, caller);
  const areas = callerAreas(caller, notes);
  const eligible = scored(inReach.filter(isEligible), query, caller, areas);
  const superseded = includeSuperseded
    ? scored(inReach.filter((candidate) => candidate.supersededBy !== null && candidate.note.attributes.lifecycle !== "draft"), query, caller, areas)
    : [];
  const results = [...eligible, ...superseded].slice(0, limit);
  return { caller, query, tokens: estimateTokens(results.map((result) => result.text).join("\n")), results };
}

export interface ListedMemory extends PackMemory { projects?: string[]; areas?: string[]; stacks?: string[] }

export function listMemories(notes: readonly Note[], loaded: Exclusions, caller: ReviewCaller): ListedMemory[] {
  return memoriesInReach(notes, loaded, caller)
    .filter(isEligible)
    .map(({ note }) => {
      const listed: ListedMemory = packMemory(note);
      const reach = ({ project: "projects", area: "areas", stack: "stacks" } as const)[String(note.attributes.scope) as "project" | "area" | "stack"];
      if (reach !== undefined) listed[reach] = list(note.attributes[reach]);
      return listed;
    })
    .sort((a, b) => compareCodePoints(b.updated, a.updated) || compareCodePoints(a.id, b.id));
}

const archivedArea = (note: Note): boolean => (typeof note.attributes.notion_fields === "object" && note.attributes.notion_fields !== null && (note.attributes.notion_fields as Record<string, unknown>).archived === true)
  || note.attributes.lifecycle === "archived" || note.path.startsWith("archive/");

export interface TrackList { area: string; title: string | null; cite?: string; track: string[] }

export function trackLists(notes: readonly Note[], loaded: Loaded, caller: RecallCaller, inBrain: boolean): TrackList[] {
  const context = contextFor(notes, loaded);
  const wanted = inBrain ? null : new Set(callerAreas(caller, notes));
  return notes
    .filter((note) => note.type === "area" && !archivedArea(note) && list(note.attributes.track).length > 0 && (wanted === null || wanted.has(note.id)))
    .map((note): TrackList => titleWithheld(publishableNote(note, context))
      ? { area: note.id, title: null, cite: citeLabel(note), track: [] }
      : { area: note.id, title: String(note.attributes.title ?? ""), track: list(note.attributes.track) })
    .sort((a, b) => compareCodePoints(a.title ?? "", b.title ?? "") || compareCodePoints(a.area, b.area));
}
