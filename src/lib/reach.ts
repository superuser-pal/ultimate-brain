import { posix } from "node:path";

import { FROM_THE_BRAIN_MARKER, sectionLine } from "./from-the-brain.ts";
import { isRecord, type InputProblem } from "./input.ts";
import type { Note } from "./notes.ts";
import { viewLinks } from "./report-body.ts";
import { PASSAGE_REF } from "./selection.ts";
import { ANGLE_TARGET, BODY_LINK } from "./suppressions.ts";

export interface LocalNotes {
  readonly none: boolean;
  readonly pages: ReadonlySet<string>;
  readonly has: (id: unknown) => boolean;
  readonly shared: (notes: readonly Note[]) => Note[];
  readonly names: (value: unknown) => boolean;
  readonly strip: <Kind extends Note>(note: Kind) => Kind;
}

const A_NOTE = "a note";
const OWNED_VIEWS = new Set(["brief", "decision_log", "area_brief", "area_read"]);
const KEPT_KEYS = new Set([
  "id", "sources", "source", "source_key", "relations", "replaces", "checked_from", "attached_to", "generated_from", "read_from", "notion", "notion_published", "notion_fields",
]);
const DEFINITION = /^ {0,3}\[((?:\\.|[^\]\\])+)\]:[ \t]*(?:<([^>\n]*)>|(\S+))[^\n]*$/gm;
const REFERENCE = /!?\[((?:\\.|[^\]\\])*)\](?:\[((?:\\.|[^\]\\])*)\])?(?![(:])/g;
const WIKILINK = /!?\[\[([^\]\n]+?)\]\]/g;
const NOTION_URL = /https?:\/\/(?:[a-z]+\.)?notion\.(?:so|com|site)\/[^\s)>\]"']*/gi;

const folded = (text: string): string => text.normalize("NFC").toLowerCase();
const dashless = (page: string): string => page.replaceAll("-", "").toLowerCase();
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const strings = (value: unknown): string[] => (Array.isArray(value) ? value : [value]).filter((item): item is string => typeof item === "string");

export const NONE: LocalNotes = { none: true, pages: new Set(), has: () => false, shared: (notes) => [...notes], names: () => false, strip: (note) => note };

export function localNotes(notes: readonly Note[]): LocalNotes {
  const local = withTheSameText(notes);
  if (local.size === 0) return NONE;
  const kept = notes.filter((note) => local.has(note.id));
  const pages = new Set(kept.flatMap((note) => strings(note.attributes.notion)));
  const keys = kept.flatMap((note) => (note.type === "source" ? strings(note.attributes.source_key) : []));
  const words = [...new Set([...local, ...keys, ...[...pages].flatMap((page) => [page, dashless(page)])])].sort((a, b) => b.length - a.length);
  const mentions = mentionsOf(words.map(folded), "u");
  const paths = localPaths(kept, notes.filter((note) => !local.has(note.id)));
  return {
    none: false, pages,
    has: (id) => typeof id === "string" && local.has(id),
    shared: (all) => all.filter((note) => !local.has(note.id)),
    names: (value) => textsIn(value).some((text) => mentions.test(folded(text)) || paths.strip(text, "") !== text),
    strip: stripper(local, kept, pages, mentionsOf(words, "giu"), paths),
  };
}

export function restsOnLocal(view: Note, notes: readonly Note[], local: LocalNotes): boolean {
  const a = view.attributes;
  if ([a.generated_from, a.read_from, a.projects, a.area, a.project].some((value) => strings(value).some(local.has))) return true;
  if (local.names(view.body) || viewLinks(notes, view).linked.some(local.has)) return true;
  if (a.view_kind !== "area_read" || Array.isArray(a.read_from)) return false;
  const asOf = String(a.as_of).slice(0, 10);
  const areaOf = new Map(notes.map((note) => [note.id, note.attributes.area]));
  return notes.some((note) => note.type !== "view" && local.has(note.id) && [note.attributes.area, ...strings(note.attributes.projects).map((id) => areaOf.get(id))].includes(a.area) && String(note.attributes.created) <= asOf);
}

export const NAMES_LOCAL = "names a note that stays on your computer (reach: local)";

export function namingLocal(local: LocalNotes, fields: Record<string, unknown>, at: string): InputProblem[] {
  return Object.entries(fields).flatMap(([key, value]) => (Array.isArray(value) ? value.map((entry, index) => [`${at}/${key}/${index}`, entry] as const) : [[`${at}/${key}`, value] as const])
    .filter(([, entry]) => local.names(entry))
    .map(([pointer]) => ({ pointer, message: NAMES_LOCAL })));
}

function textsIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(textsIn);
  return isRecord(value) ? Object.entries(value).flatMap(([key, item]) => [key, ...textsIn(item)]) : [];
}

function withTheSameText(notes: readonly Note[]): Set<string> {
  const byKey = new Map(notes.filter((note) => note.type === "source").map((note) => [note.attributes.source_key, note.id]));
  const follows = new Map<string, string[]>();
  const follow = (from: string, to: string) => follows.set(from, [...(follows.get(from) ?? []), to]);
  const same = (note: Note, others: unknown) => {
    for (const other of strings(others)) { const id = byKey.get(other) ?? other; follow(note.id, id); follow(id, note.id); }
  };
  for (const note of notes) {
    const a = note.attributes;
    if (note.type === "meeting") same(note, a.source);
    if (note.type === "source") {
      same(note, a.replaces);
      same(note, a.checked_from);
      for (const parent of strings(a.attached_to)) follow(parent, note.id);
    }
    if (note.type === "reference" && a.origin === "whole") same(note, strings(a.sources)[0]);
    if (note.type === "reference" && a.origin === "promoted") same(note, a.promoted_from);
  }
  const ids = new Set(notes.map((note) => note.id));
  const local = new Set(notes.filter((note) => Object.hasOwn(note.attributes, "reach")).map((note) => note.id));
  for (const id of local) for (const next of follows.get(id) ?? []) if (ids.has(next)) local.add(next);
  for (const note of notes) {
    if (note.type === "view" && OWNED_VIEWS.has(String(note.attributes.view_kind)) && [note.attributes.project, note.attributes.area].some((owner) => local.has(String(owner)))) local.add(note.id);
  }
  return local;
}

const SAYS_NOTHING_ALONE = new Set(["project.md", "brief.md", "decision-log.md"]);
const DELIMITERS = "\\s\"'`<>()[\\]{}|,;=*“”‘’«»—–…";
const WORD = new RegExp(`[^${DELIMITERS}]+`, "g");
const WEB_ADDRESS = /^[a-z][a-z0-9+.-]+:\/\//i;

function mentionsOf(words: readonly string[], flags: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(escaped).join("|")})(?![\\p{L}\\p{N}])`, flags);
}

interface LocalPaths { names: (target: string, folder: string) => boolean; passes: (target: string, folder: string) => boolean; strip: (text: string, folder: string) => string }

const percentEncoded = (char: string): string => [...Buffer.from(char, "utf8")].map((byte) => `%${byte.toString(16).padStart(2, "0")}`).join("");

function localPaths(kept: readonly Note[], shared: readonly Note[]): LocalPaths {
  const own = new Set(kept.map((note) => folded(note.path)));
  const projects = kept.filter((note) => note.type === "project").map((note) => posix.dirname(folded(note.path)));
  const ending = (path: string, segments: number): string => path.split("/").slice(-segments).join("/");
  const inShared = new Set(shared.flatMap((note) => [1, 2].map((segments) => ending(folded(note.path), segments))));
  const endings = [...new Set([...own].flatMap((path) => {
    const telling = [1, 2].map((segments) => ending(path, segments)).find((name) => !SAYS_NOTHING_ALONE.has(name) && !inShared.has(name));
    return telling === undefined ? [path] : [telling, path];
  }))];
  const whole = [...own].map((path) => path.replace(/\.md$/, ""));
  const spelled = [...new Set(endings.flatMap((name) => [name, name.normalize("NFD")]))].map((name) => [...name].map((char) => (char === "/" ? "(?:[\\\\/]|%2f|%5c)+" : /[a-z0-9]/.test(char) ? char : `(?:${escaped(char)}|${percentEncoded(char)})`)).join(""));
  const written = new RegExp(`(?:[^${DELIMITERS}]*[\\\\/])?(?<![\\p{L}\\p{N}_-])(?:${spelled.join("|")})(?![\\p{L}\\p{N}_-])`, "giu");

  const spellings = (target: string): string[] => {
    let path = target.split(/[?#]/)[0]!.replace(/(?::\d+)+$/, "");
    try { path = decodeURIComponent(path); } catch {}
    return [...new Set([path, path.replace(/\\(?=[^\p{L}\p{N}\s\\/])/gu, "")].flatMap((text) => [text, text.slice(text.lastIndexOf(":") + 1), text.replace(/^[_~]+/, "")]))]
      .map((text) => folded(posix.normalize(text.replaceAll("\\", "/"))).replace(/\/+$/, ""));
  };
  const places = (path: string, folder: string): string[] => [folded(posix.join(folder, path)), path.replace(/^(?:\.{0,2}\/)+/, "")];
  const names = (target: string, folder: string): boolean => spellings(target).some((path) => {
    if (endings.some((name) => `/${path}`.endsWith(`/${name}`))) return true;
    if (!path.includes("/")) return path.endsWith(".md") && own.has(folded(posix.join(folder, path)));
    return places(path, folder).some((place) => own.has(place) || own.has(`${place}.md`) || own.has(`${place}/project.md`)) || whole.some((name) => `/${path}`.endsWith(`/${name}`));
  });
  const passes = (target: string, folder: string): boolean => spellings(target).some((path) => path.includes("/")
    && [...places(path, folder), path].some((place) => projects.some((project) => `/${place}/`.includes(`/${project}/`))));
  return {
    names, passes,
    strip: (text, folder) => text.replace(written, A_NOTE).replace(WORD, (word) => {
      const bare = word.replace(/[.:!?_~]+$/, "");
      return names(bare, folder) || passes(bare, folder) ? `${A_NOTE}${word.slice(bare.length)}` : word;
    }),
  };
}

function stripper(local: ReadonlySet<string>, kept: readonly Note[], pages: ReadonlySet<string>, mentions: RegExp, paths: LocalPaths): LocalNotes["strip"] {
  const hexes = new Set([...pages].map(dashless));
  const called = new Set(kept.flatMap((note) => [...strings(note.attributes.title), note.path, note.path.replace(/\.md$/, ""), posix.basename(note.path, ".md")]).map(folded));
  const ofLocalPage = (url: string): boolean => (url.toLowerCase().match(/[0-9a-f]{8}-?(?:[0-9a-f]{4}-?){3}[0-9a-f]{12}/g) ?? []).some((page) => hexes.has(dashless(page)));

  const isLocal = (target: string, folder: string): boolean => {
    const trimmed = target.trim();
    return ofLocalPage(trimmed) || trimmed.replace(mentions, "") !== trimmed || paths.names(trimmed, WEB_ADDRESS.test(trimmed) ? "" : folder);
  };
  const stripWords = (text: string, folder: string): string => paths.strip(text
    .replace(PASSAGE_REF, (ref: string, source: string) => (local.has(source) ? "" : ref))
    .replace(mentions, A_NOTE), folder);
  const stripAroundLinks = (text: string, folder: string): string => {
    let out = "";
    let from = 0;
    for (const link of text.matchAll(BODY_LINK)) {
      const start = link.index + link[0].indexOf(link[3] ?? link[4] ?? "", link[1]!.length + link[2]!.length + 3);
      out += stripWords(text.slice(from, start), folder);
      from = start + (link[3] ?? link[4] ?? "").length;
      out += text.slice(start, from);
    }
    return out + stripWords(text.slice(from), folder);
  };
  const inPlace = (found: string, text: string): string => text + "\n".repeat(found.split("\n").length - 1);

  const stripText = (text: string, folder: string): string => {
    const labels = new Set([...text.matchAll(DEFINITION)].filter((match) => isLocal(match[2] ?? match[3] ?? "", folder)).map((match) => folded(match[1]!)));
    return stripAroundLinks(text
      .replace(BODY_LINK, (link: string, _image: string, _label: string, angled: string | undefined, plain: string | undefined) => (isLocal(angled ?? plain ?? "", folder) ? inPlace(link, A_NOTE) : link))
      .replace(DEFINITION, (line: string, label: string) => (labels.has(folded(label)) ? "" : line))
      .replace(WIKILINK, (link: string, inner: string) => (called.has(folded(inner.split(/\\?[|#]/)[0]!.trim())) ? A_NOTE : link))
      .replace(labels.size === 0 ? /(?!)/g : REFERENCE, (link: string, label: string, reference: string | undefined) => (labels.has(folded(reference === undefined || reference === "" ? label : reference)) ? inPlace(link, A_NOTE) : link))
      .replace(ANGLE_TARGET, (link: string, target: string) => (isLocal(target, folder) ? A_NOTE : link))
      .replace(NOTION_URL, (url) => (ofLocalPage(url) ? A_NOTE : url)), folder);
  };
  const stripSection = (body: string, folder: string): string => {
    const rows = body.split("\n");
    const at = rows.indexOf(FROM_THE_BRAIN_MARKER);
    if (at < 0) return body;
    return rows.map((row, index) => { const line = index > at ? sectionLine(row) : null; return line !== null && isLocal(line.link, folder) ? "" : row; }).join("\n");
  };
  const prune = (value: unknown, folder: string): unknown => {
    if (typeof value === "string") return local.has(value) ? undefined : stripText(value, folder);
    if (Array.isArray(value)) return value.flatMap((item) => {
      const pruned = prune(item, folder);
      const lost = pruned === undefined || (isRecord(item) && isRecord(pruned) && Object.keys(pruned).length < Object.keys(item).length);
      return lost ? [] : [pruned];
    });
    if (!isRecord(value)) return value;
    return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => { const pruned = stripText(key, folder) === key ? prune(item, folder) : undefined; return pruned === undefined ? [] : [[key, pruned]]; }));
  };

  return (note) => {
    const folder = posix.dirname(note.path);
    const attributes = Object.fromEntries(Object.entries(note.attributes).flatMap(([key, value]) => {
      const pruned = KEPT_KEYS.has(key) ? value : prune(value, folder);
      return pruned === undefined ? [] : [[key, pruned]];
    }));
    const body = stripText(stripSection(note.body, folder), folder);
    return body === note.body && JSON.stringify(attributes) === JSON.stringify(note.attributes) ? note : { ...note, attributes, body };
  };
}
