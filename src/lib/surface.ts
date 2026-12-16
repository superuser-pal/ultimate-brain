import { execFile } from "node:child_process";
import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { factoriesOf, factoryPath } from "./factories.ts";
import { isRecord } from "./input.ts";
import { KIT_FILE, matchesAny } from "./link-kit.ts";
import { blockRange } from "./managed-block.ts";
import { ownNames, textOf } from "./own-skills.ts";
import { expandPath, linkedRepos } from "./repos.ts";
import { comparePrecedence, parseVersion } from "./skills-range.ts";
import { byteOrder, sha256, TREES, type Manifest } from "./skills-snapshot.ts";
import { folderNames, isNoise, listFiles, readFileIfRegular, unixLines } from "./tree-files.ts";
import { insideRepository } from "./unreadable.ts";

const exec = promisify(execFile);

export const SURFACE_FIELDS: Readonly<Record<string, readonly string[]>> = {
  "status": ["schema_version", "owner", "modules", "settings.publish", "settings.push", "notion.configured", "notion.missing", "index_stale", "attention.warnings", "branch.working", "branch.on_working", "skills.state", "product.path"],
  "query --candidates": ["candidates[].id", "candidates[].type", "candidates[].title", "candidates[].summary", "candidates[].path", "candidates[].date", "candidates[].lifecycle", "candidates[].assessment", "candidates[].superseded_by", "candidates[].snippets[].text"],
  "query --read": ["notes[].id", "notes[].type", "notes[].title", "notes[].path", "notes[].date", "notes[].lifecycle", "notes[].assessment", "notes[].frontmatter", "notes[].body", "notes[].restricted", "notes[].status"],
  "recall --search": ["results"],
  "recall --list": ["memories", "rules"],
  "id new": ["ids", "type"],
  "note new --input": ["created[].id", "created[].path", "skipped"],
  "proposal new --input": ["created[].id", "created[].kind", "created[].target", "created[].path", "skipped"],
  "proposal list": ["proposals[].id", "proposals[].kind", "proposals[].title", "proposals[].target", "proposals[].status", "proposals[].path"],
  "proposal list --waiting": ["waiting[].id", "waiting[].kind", "waiting[].title", "waiting[].target", "counts.waiting"],
  "index": ["stale", "written"],
  "views": ["written", "errors"],
  "lint": ["errors", "warnings", "issues[].rule", "issues[].severity", "issues[].path", "issues[].line", "issues[].message"],
  "log": ["line", "path"],
  "log find": ["lines[].at", "lines[].op", "lines[].id", "lines[].pairs"],
  "factory list": ["factories[].id", "factories[].name", "factories[].area", "factories[].projects", "factories[].archived"],
  "factory read": ["found", "plan.items", "plan.counts", "plan.percent", "changed"],
  "database list": ["databases"],
};

export const SURFACE_PROPERTIES: Readonly<Record<string, readonly string[]>> = {
  Areas: ["Domain", "Goals", "Projects", "Meetings", "Documents", "Inbox", "Tasks", "Archived"],
  Goals: ["Why", "Deadline", "Status", "Area", "Key Results", "Projects", "Progress", "Archived"],
  Projects: ["Status", "Priority", "Dates", "Area", "Goal", "Client", "People", "Meetings", "Documents", "Inbox", "Tasks", "Key Facts", "Archived"],
  Meetings: ["Name", "Date", "Attendees", "Project", "Area", "Brain Status", "Ingested At", "Tasks"],
  People: ["Role", "Org", "Email", "Projects", "Meetings", "Sources", "Tasks"],
  Orgs: ["Relationship", "People", "Projects", "Website", "Archived"],
  Inbox: ["Name", "Kind", "Summary", "Project", "Area", "Brain Status", "Document asked", "Only keep", "Documents", "People", "Report", "Tasks"],
  Documents: ["Project", "Area", "Sources", "Origin", "Task"],
  Tasks: ["Name", "Status", "Due", "Project", "Area", "Meeting", "People", "Kind", "Factory"],
  Factories: ["Name", "Area", "Projects", "Tasks", "Workflow", "Archived"],
};

export const SURFACE_FRONTMATTER: Readonly<Record<string, readonly string[]>> = {
  "every note": ["id", "type", "title", "created", "updated"],
  "knowledge notes": ["summary", "lifecycle", "aliases", "tags", "area", "projects", "sources", "relations", "facts", "timeline", "notion", "notion_fields"],
  area: ["domain"],
  goal: ["why"],
  project: ["goal", "client", "people"],
  person: ["org"],
  meeting: ["date", "attendees", "source", "decisions", "questions"],
  decision: ["date", "assessment", "decided_in", "deciders", "valid_from", "valid_until"],
  question: ["kind", "raised_in", "answer"],
  reference: ["origin"],
  source: ["source_key", "kind", "captured", "summary", "digest"],
  "an entry of timeline": ["field", "value", "from", "until", "learned", "source", "assessment"],
};

export type SurfaceKind = "command" | "option" | "field" | "frontmatter" | "property";
export interface SurfaceChange { release: string; kind: SurfaceKind; where: string; old: string; new: string; do: string }

export const SURFACE_CHANGES: readonly SurfaceChange[] = [];

let changesForTests: readonly SurfaceChange[] | undefined;
export function setSurfaceChangesForTests(changes: readonly SurfaceChange[] | undefined): void {
  changesForTests = changes;
}

export interface SurfaceFind { where: string; owner: "skill" | "factory"; path: string; line: number; release: string; kind: SurfaceKind; old: string; new: string; do: string }

const MAX_BYTES = 1024 * 1024;

const releaseOf = (version: string): string => {
  const { major, minor, patch } = parseVersion(version)!;
  return `${major}.${minor}.${patch}`;
};

export function changesBetween(recorded: string | null, running: string): SurfaceChange[] {
  return (changesForTests ?? SURFACE_CHANGES).filter(({ release }) => comparePrecedence(release, releaseOf(running)) <= 0 && (recorded === null || comparePrecedence(release, recorded) > 0));
}

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wholeWord = (word: string): RegExp => new RegExp(`(?<![\\w-])${escape(word)}(?![\\w-])`);

function calls(text: string, command: string): boolean {
  const words = command.split(" ");
  const firstOption = words.findIndex((word) => word.startsWith("--"));
  const name = firstOption === -1 ? words : words.slice(0, firstOption);
  return wholeWord(`brain ${name.join(" ")}`).test(text) && (firstOption === -1 || words.slice(firstOption).every((option) => wholeWord(option).test(text)));
}

export function surfaceLine(text: string, change: SurfaceChange): number | null {
  const { kind, where, old } = change;
  const name = kind === "command" ? wholeWord(`brain ${old}`) : kind === "property" ? new RegExp(escape(old)) : wholeWord(kind === "field" ? old.split(".").at(-1)!.replace(/\[\]$/, "") : old);
  const used = kind === "command"
    || (kind === "property" ? text.includes(where) : kind === "frontmatter" ? ["query", "note new", "proposal new"].some((command) => calls(text, command)) : calls(text, where));
  const at = used ? text.search(name) : -1;
  return at === -1 ? null : text.slice(0, at).split("\n").length;
}

async function textIfSmall(path: string): Promise<string | null> {
  try {
    const metadata = await lstat(path);
    if (!metadata.isFile() || metadata.size > MAX_BYTES) return null;
    const text = textOf(await readFile(path));
    return text === null || text.includes("\0") ? null : text;
  } catch {
    return null;
  }
}

interface Reading { root: string; where: string; owner: SurfaceFind["owner"]; paths: readonly string[]; text?: (path: string, text: string) => string }

async function read({ root, where, owner, paths, text: change = (_, text) => text }: Reading, lines: readonly SurfaceChange[]): Promise<SurfaceFind[]> {
  const finds: SurfaceFind[] = [];
  for (const path of [...paths].sort(byteOrder)) {
    const raw = await textIfSmall(join(root, path));
    if (raw === null) continue;
    const text = change(path, raw);
    for (const line of lines) {
      const at = surfaceLine(text, line);
      if (at !== null) finds.push({ where, owner, path, line: at, release: line.release, kind: line.kind, old: line.old, new: line.new, do: line.do });
    }
  }
  return finds;
}

function isProductCopy(root: string, folder: string, files: readonly string[], manifests: readonly Manifest[], name: string): boolean {
  return manifests.some((manifest) => {
    const skill = manifest.skills.find((entry) => entry.name === name);
    if (skill === undefined || files.length !== skill.files.length) return false;
    return skill.files.every((file) => { const bytes = readFileIfRegular(join(root, folder, file.path)); return bytes !== null && sha256(unixLines(bytes)) === file.sha256; });
  });
}

async function yourSkillFolders(root: string, old: Manifest | null, shipped: Manifest): Promise<Array<{ name: string; paths: string[] }>> {
  const own = ownNames(root);
  const folders: Array<{ name: string; paths: string[] }> = [];
  for (const tree of TREES) {
    for (const name of folderNames(join(root, tree)).sort(byteOrder)) {
      const folder = `${tree}/${name}`;
      const files = (await listFiles(join(root, folder))).filter((path) => !isNoise(path));
      const products = old === null ? shipped.skills.some((skill) => skill.name === name) : isProductCopy(root, folder, files, [old, shipped], name);
      if (own.has(name) || !products) folders.push({ name, paths: files.map((path) => `${folder}/${path}`) });
    }
  }
  return folders;
}

function withoutBlock(path: string, text: string): string {
  if (path !== "AGENTS.md" && path !== "CLAUDE.md") return text;
  try {
    const range = blockRange(text);
    return range === undefined ? text : `${text.slice(0, range.start)}${text.slice(range.start, range.end).replace(/[^\n]/g, "")}${text.slice(range.end)}`;
  } catch {
    return text;
  }
}

async function jsonIn(path: string): Promise<{ value: unknown } | null | "unreadable"> {
  let text: string;
  try { text = await readFile(path, "utf8"); } catch (error) { return (error as NodeJS.ErrnoException).code === "ENOENT" ? null : "unreadable"; }
  try { return { value: JSON.parse(text.startsWith("﻿") ? text.slice(1) : text) }; } catch { return "unreadable"; }
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : []);

async function filesOf(folder: string): Promise<string[] | null> {
  try {
    return (await exec("git", ["ls-files", "-z"], { cwd: folder, maxBuffer: 256 * 1024 * 1024 })).stdout.split("\0").filter(Boolean);
  } catch {
    if (insideRepository(folder)) return null;
    const trees = await Promise.all(TREES.map(async (tree) => (await listFiles(join(folder, tree))).map((path) => `${tree}/${path}`)));
    return ["AGENTS.md", "CLAUDE.md", "TASKS.md", ...trees.flat()];
  }
}

export interface SurfaceCheck { finds: SurfaceFind[]; notChecked: string[] }

export async function checkSurface(input: { root: string; config: Record<string, unknown>; old: Manifest | null; shipped: Manifest; recorded: string | null; running: string; home?: string }): Promise<SurfaceCheck> {
  const lines = changesBetween(input.recorded, input.running);
  if (lines.length === 0) return { finds: [], notChecked: [] };
  const finds: SurfaceFind[] = [];
  const notChecked: string[] = [];
  for (const { name, paths } of await yourSkillFolders(input.root, input.old, input.shipped)) finds.push(...await read({ root: input.root, where: name, owner: "skill", paths }, lines));
  for (const factory of factoriesOf(input.config)) {
    if (factory.archived === true) continue;
    const stored = factoryPath(input.config, factory);
    const folder = stored === undefined ? undefined : expandPath(stored, input.home);
    const kit = folder !== undefined && await isReadableFolder(folder) ? await jsonIn(join(folder, KIT_FILE)) : "unreadable";
    if (folder === undefined || kit === "unreadable") { notChecked.push(factory.name); continue; }
    const entry = factory.repo === undefined ? undefined : linkedRepos(input.config).find((repo) => repo.name === factory.repo);
    const neverRead = [...strings(isRecord(kit?.value) ? kit.value.never_read : undefined), ...strings(entry?.never_read)];
    const marker = await jsonIn(join(folder, ".brain"));
    const skills = marker !== null && marker !== "unreadable" && isRecord(marker.value) && isRecord(marker.value.skills) ? strings(marker.value.skills.names) : [];
    const linked = skills.flatMap((name) => TREES.map((tree) => `${tree}/${name}/`));
    const listed = await filesOf(folder);
    if (listed === null) { notChecked.push(factory.name); continue; }
    const paths = listed.filter((path) => !isNoise(path) && !matchesAny(neverRead, path) && !linked.some((prefix) => path.startsWith(prefix)));
    finds.push(...await read({ root: folder, where: factory.name, owner: "factory", paths, text: withoutBlock }, lines));
  }
  return { finds, notChecked: notChecked.sort(byteOrder) };
}

async function isReadableFolder(path: string): Promise<boolean> {
  try { await readdir(path); return true; } catch { return false; }
}
