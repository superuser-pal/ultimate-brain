import { execFile } from "node:child_process";
import { basename } from "node:path";
import { promisify } from "node:util";

import { isRecord } from "./input.ts";
import { scanNotes, type Note } from "./notes.ts";
import { slugify } from "./paths.ts";
import { findSecrets } from "./secret-rules.ts";

const exec = promisify(execFile);

export type ScanKind = "key" | "email" | "home-path" | "path" | "id" | "name";
export interface ScanHit { line: number; kind: ScanKind }

export interface PrivateTerms {
  home: string | null;
  paths: string[];
  ids: string[];
  owner: string[];
  repos: string[];
  names: string[];
  titles: string[];
}

export const MIN_NAME_CHARS = 3;
const NAMED_TYPES = new Set(["person", "org", "project", "area", "domain", "goal"]);
const KIND_ORDER: readonly ScanKind[] = ["key", "email", "home-path", "path", "id", "name"];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const POSIX_PATH = /(?<![\w.:/\\<>~-])(?:\/[^\s/<>"'()`,;]+){2,}\/?/g;
const DRIVE_PATH = /(?<![\w])[A-Za-z]:\\[^\s"'<>`,;]*/g;
const UNC_PATH = /\\\\[^\s\\"'<>]+\\[^\s"'<>`,;]*/g;
const TILDE = /(?<![\w<])~(?=[\\/]|$|\s)/g;
const NOTION_LINK = /(?:https?:\/\/)?(?:[\w-]+\.)*notion\.(?:so|site)(?:\/[^\s"'<>`)]*)?/gi;
const NOTION_ID = /(?<![0-9a-f])(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})(?![0-9a-f-])/gi;
const PLACEHOLDER = /<[a-z]+(?:-[a-z]+)?>/g;

interface Folded { text: string; map: number[] }

function fold(text: string): Folded {
  let out = "";
  const map: number[] = [];
  for (let index = 0; index < text.length;) {
    const char = String.fromCodePoint(text.codePointAt(index)!);
    const folded = char.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
    for (let unit = 0; unit < folded.length; unit += 1) map.push(index);
    out += folded;
    index += char.length;
  }
  map.push(text.length);
  return { text: out, map };
}

const foldWord = (value: string) => fold(value.replace(/\s+/g, " ").trim()).text;
const isWordChar = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char);

type Range = readonly [number, number];

function wordMatches(folded: string, needle: string): Range[] {
  const out: Range[] = [];
  if (needle === "") return out;
  for (let at = folded.indexOf(needle); at !== -1; at = folded.indexOf(needle, at + 1)) {
    if (!isWordChar(folded[at - 1]) && !isWordChar(folded[at + needle.length])) out.push([at, at + needle.length]);
  }
  return out;
}

function toOriginal(folded: Folded, range: Range): Range {
  const last = folded.map[range[1] - 1]!;
  let next = range[1];
  while (folded.map[next]! === last) next += 1;
  return [folded.map[range[0]]!, folded.map[next]!];
}

function maskOf(text: string, fixed: readonly string[]): Range[] {
  const folded = fold(text);
  const ranges: Range[] = [];
  for (const phrase of fixed) for (const range of wordMatches(folded.text, foldWord(phrase))) ranges.push(toOriginal(folded, range));
  for (const match of text.matchAll(PLACEHOLDER)) ranges.push([match.index, match.index + match[0].length]);
  return ranges;
}

const overlaps = (range: Range, mask: readonly Range[]) => mask.some(([start, end]) => range[0] < end && start < range[1]);
const insideFixedText = (range: Range, mask: readonly Range[]) => mask.some(([start, end]) => start <= range[0] && range[1] <= end);

function nameList(values: readonly string[]): string[] {
  return [...new Set(values.map(foldWord).filter((value) => value.length >= MIN_NAME_CHARS))].sort((a, b) => b.length - a.length);
}

function nameVariants(values: readonly string[]): string[] {
  return nameList(values.flatMap((value) => [value, slugify(value)]));
}

function nameRanges(text: string, names: readonly string[], mask: readonly Range[]): Range[] {
  const folded = fold(text);
  const out: Range[] = [];
  for (const name of names) {
    for (const range of wordMatches(folded.text, name)) {
      const original = toOriginal(folded, range);
      if (!insideFixedText(original, mask) && !overlaps(original, out)) out.push(original);
    }
  }
  return out;
}

function literalRanges(text: string, values: readonly string[], caseless: boolean): Range[] {
  const haystack = caseless ? text.toLowerCase() : text;
  const out: Range[] = [];
  for (const value of [...values].filter((entry) => entry.length >= MIN_NAME_CHARS).sort((a, b) => b.length - a.length)) {
    const needle = caseless ? value.toLowerCase() : value;
    for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + 1)) {
      const range: Range = [at, at + needle.length];
      if (!overlaps(range, out)) out.push(range);
    }
  }
  return out;
}

function regexRanges(text: string, patterns: readonly RegExp[]): Range[] {
  const out: Range[] = [];
  for (const pattern of patterns) for (const match of text.matchAll(new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`))) {
    const range: Range = [match.index, match.index + match[0].length];
    if (!overlaps(range, out)) out.push(range);
  }
  return out;
}

function replaceRanges(text: string, ranges: readonly Range[], mask: readonly Range[], placeholder: string): string {
  let out = text;
  for (const [start, end] of [...ranges].filter((range) => !insideFixedText(range, mask)).sort((a, b) => b[0] - a[0])) out = out.slice(0, start) + placeholder + out.slice(end);
  return out;
}

export function redactText(text: string, terms: PrivateTerms, fixed: readonly string[]): string {
  const steps: Array<[string, (current: string, mask: readonly Range[]) => Range[]]> = [
    ["<home>", (current) => [...(terms.home === null ? [] : literalRanges(current, [terms.home], process.platform === "win32")), ...regexRanges(current, [TILDE])]],
    ["<path>", (current) => [...literalRanges(current, terms.paths, false), ...regexRanges(current, [POSIX_PATH, DRIVE_PATH, UNC_PATH])]],
    ["<email>", (current) => regexRanges(current, [EMAIL])],
    ["<notion-link>", (current) => regexRanges(current, [NOTION_LINK])],
    ["<notion-id>", (current) => [...literalRanges(current, terms.ids, true), ...regexRanges(current, [NOTION_ID])]],
    ["<owner>", (current, mask) => nameRanges(current, nameVariants(terms.owner), mask)],
    ["<repo>", (current, mask) => nameRanges(current, nameVariants(terms.repos), mask)],
    ["<title>", (current, mask) => nameRanges(current, nameVariants(terms.titles), mask)],
  ];
  let out = text;
  for (const [placeholder, find] of steps) {
    const lines = out.split("\n").map((line) => {
      const mask = maskOf(line, fixed);
      return replaceRanges(line, find(line, mask), mask, placeholder);
    });
    out = lines.join("\n");
  }
  return out;
}

export function scanText(text: string, terms: PrivateTerms, fixed: readonly string[]): ScanHit[] {
  const names = nameVariants([...terms.owner, ...terms.repos, ...terms.names]);
  const hits: ScanHit[] = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const kinds = new Set<ScanKind>();
    if (findSecrets(line).length > 0) kinds.add("key");
    if (regexRanges(line, [EMAIL]).length > 0) kinds.add("email");
    if ((terms.home !== null && literalRanges(line, [terms.home], process.platform === "win32").length > 0) || regexRanges(line, [TILDE]).length > 0) kinds.add("home-path");
    if (literalRanges(line, terms.paths, false).length > 0 || regexRanges(line, [POSIX_PATH, DRIVE_PATH, UNC_PATH]).length > 0) kinds.add("path");
    if (literalRanges(line, terms.ids, true).length > 0 || regexRanges(line, [NOTION_ID]).length > 0) kinds.add("id");
    if (nameRanges(line, names, maskOf(line, fixed)).length > 0) kinds.add("name");
    for (const kind of KIND_ORDER) if (kinds.has(kind)) hits.push({ line: index + 1, kind });
  }
  return hits;
}

function stringsIn(value: unknown, keep: (text: string, key: string | number | null) => boolean, key: string | number | null = null): string[] {
  if (typeof value === "string") return keep(value, key) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap((entry, index) => stringsIn(entry, keep, index));
  if (isRecord(value)) return Object.entries(value).flatMap(([name, entry]) => stringsIn(entry, keep, name));
  return [];
}

const looksLikePath = (text: string, key: string | number | null) => /^(?:\/|~|\\\\|[A-Za-z]:[\\/])/.test(text) || ((key === "path" || key === "folder") && /[\\/]/.test(text));
const looksLikeId = (text: string) => /^[0-9a-f-]{16,}$/i.test(text) || /^[a-z]+:\/\//i.test(text);

const titlesOf = (note: Note) => [note.attributes.title, ...(Array.isArray(note.attributes.aliases) ? note.attributes.aliases : [])].filter((value): value is string => typeof value === "string" && value.trim() !== "");

export async function originNames(root: string): Promise<string[]> {
  let url: string;
  try {
    url = (await exec("git", ["remote", "get-url", "origin"], { cwd: root, windowsHide: true })).stdout.trim();
  } catch {
    return [];
  }
  const match = /[:/]([^/:]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url);
  return match === null ? [] : [match[1]!, match[2]!];
}

export function configTerms(config: Record<string, unknown>, home: string | null): PrivateTerms {
  return {
    home,
    paths: [...new Set(stringsIn(config, looksLikePath))],
    ids: [...new Set(stringsIn(config.notion, (text) => looksLikeId(text)))],
    owner: [],
    repos: [],
    names: [],
    titles: [],
  };
}

export async function brainTerms(root: string, config: Record<string, unknown>, home: string | null): Promise<PrivateTerms> {
  const { notes } = await scanNotes(root);
  const owner = isRecord(config.owner) ? config.owner : {};
  const ownerNote = notes.find((note) => note.id === owner.person);
  const named = (list: unknown) => (Array.isArray(list) ? list.flatMap((entry) => (isRecord(entry) && typeof entry.name === "string" ? [entry.name] : [])) : []);
  const repos = [...named(config.repos), ...named(config.factories), ...(await originNames(root))];
  return {
    ...configTerms(config, home),
    owner: [...(typeof owner.name === "string" ? [owner.name] : []), ...(ownerNote === undefined ? [] : titlesOf(ownerNote))],
    repos,
    names: [...notes.filter((note) => NAMED_TYPES.has(note.type)).flatMap(titlesOf), basename(root)],
    titles: notes.flatMap(titlesOf),
  };
}
