import { posix } from "node:path";

import { FROM_THE_BRAIN_MARKER, sectionLine } from "./from-the-brain.ts";
import { isRecord } from "./input.ts";
import type { Note } from "./notes.ts";
import { viewLinks } from "./report-body.ts";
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
  const mentions = mentionsOf([...local, ...keys, ...[...pages].flatMap((page) => [page, dashless(page)])], kept.map((note) => note.path));
  return {
    none: false, pages,
    has: (id) => typeof id === "string" && local.has(id),
    shared: (all) => all.filter((note) => !local.has(note.id)),
    names: (value) => mentions.test(folded(typeof value === "string" ? value : JSON.stringify(value) ?? "")),
    strip: stripper(local, kept, pages),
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

function mentionsOf(words: readonly string[], paths: readonly string[]): RegExp {
  const files = paths.map((path) => path.split("/").slice(posix.basename(path) === "project.md" ? -2 : -1).join("/"));
  return new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${[...words, ...files].map((word) => escaped(folded(word))).join("|")})(?![\\p{L}\\p{N}_-])`, "u");
}

function stripper(local: ReadonlySet<string>, kept: readonly Note[], pages: ReadonlySet<string>): LocalNotes["strip"] {
  const paths = new Set(kept.map((note) => folded(note.path)));
  const hexes = new Set([...pages].map(dashless));
  const called = new Set(kept.flatMap((note) => [...strings(note.attributes.title), note.path, note.path.replace(/\.md$/, ""), posix.basename(note.path, ".md")]).map(folded));
  const bare = new RegExp(`(?:[^\\s()<>[\\]"'\`]*/|(?<![\\p{L}\\p{N}_-]))(?:${kept.map((note) => escaped(note.path.replace(/\.md$/, ""))).join("|")})(?:\\.md)?(?![\\p{L}\\p{N}_/-])`, "giu");
  const ofLocalPage = (url: string): boolean => (url.toLowerCase().match(/[0-9a-f]{8}-?(?:[0-9a-f]{4}-?){3}[0-9a-f]{12}/g) ?? []).some((page) => hexes.has(dashless(page)));

  const isLocal = (target: string, folder: string): boolean => {
    const trimmed = target.trim();
    if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return ofLocalPage(trimmed);
    let path = trimmed.split(/[?#]/)[0]!;
    try { path = decodeURIComponent(path); } catch {}
    return [posix.join(folder, path), path.replace(/^\/+/, "")].some((place) => paths.has(folded(posix.normalize(place))));
  };
  const inPlace = (found: string, text: string): string => text + "\n".repeat(found.split("\n").length - 1);

  const stripText = (text: string, folder: string): string => {
    const labels = new Set([...text.matchAll(DEFINITION)].filter((match) => isLocal(match[2] ?? match[3] ?? "", folder)).map((match) => folded(match[1]!)));
    return text
      .replace(BODY_LINK, (link: string, _image: string, _label: string, angled: string | undefined, plain: string | undefined) => (isLocal(angled ?? plain ?? "", folder) ? inPlace(link, A_NOTE) : link))
      .replace(DEFINITION, (line: string, label: string) => (labels.has(folded(label)) ? "" : line))
      .replace(WIKILINK, (link: string, inner: string) => (called.has(folded(inner.split(/\\?[|#]/)[0]!.trim())) ? A_NOTE : link))
      .replace(labels.size === 0 ? /(?!)/g : REFERENCE, (link: string, label: string, reference: string | undefined) => (labels.has(folded(reference === undefined || reference === "" ? label : reference)) ? inPlace(link, A_NOTE) : link))
      .replace(ANGLE_TARGET, (link: string, target: string) => (isLocal(target, folder) ? A_NOTE : link))
      .replace(NOTION_URL, (url) => (ofLocalPage(url) ? A_NOTE : url))
      .replace(bare, A_NOTE);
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
    return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => { const pruned = prune(item, folder); return pruned === undefined ? [] : [[key, pruned]]; }));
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
