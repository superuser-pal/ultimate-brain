import { posix } from "node:path";

import { LANGUAGES } from "../text/language.ts";
import { ORG_REPORT, PERSON_REPORT, REPORT, said, type Word, type Words } from "../text/words.ts";
import type { Note } from "./notes.ts";

const english = (headings: Words): string[] => Object.values(headings).map(({ en }) => en);
export const REPORT_SECTIONS = english(REPORT);
export const PERSON_REPORT_SECTIONS = english(PERSON_REPORT);
export const ORG_REPORT_SECTIONS = english(ORG_REPORT);

function headingsFor(subject: unknown): readonly Word[] {
  if (typeof subject === "string" && subject.startsWith("per-")) return Object.values(PERSON_REPORT);
  if (typeof subject === "string" && subject.startsWith("org-")) return Object.values(ORG_REPORT);
  return Object.values(REPORT);
}

export const reportSections = (subject?: unknown): readonly string[] => headingsFor(subject).map(said);

export function sectionHeadings(body: string): string[] {
  const headings: string[] = [];
  let fence: string | undefined;
  for (const line of body.split("\n")) {
    const open = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence !== undefined) { if (open !== undefined && open[0] === fence[0] && open.length >= fence.length) fence = undefined; continue; }
    if (open !== undefined) { fence = open; continue; }
    const heading = /^## (.+?)\s*$/.exec(line)?.[1];
    if (heading !== undefined) headings.push(heading);
  }
  return headings;
}

export function hasReportShape(body: string, subject?: unknown): boolean {
  const headings = sectionHeadings(body);
  const wanted = headingsFor(subject);
  return body.startsWith("## ") && headings.length === wanted.length && LANGUAGES.some((language) => headings.every((heading, index) => heading === wanted[index]![language]));
}

export interface LinkMaps {
  readonly byPage: ReadonlyMap<string, string>;
  readonly byPath: ReadonlyMap<string, string>;
}

export function linkMaps(notes: readonly Note[]): LinkMaps {
  let byPage: ReadonlyMap<string, string> | undefined;
  let byPath: ReadonlyMap<string, string> | undefined;
  return {
    get byPage() { return byPage ??= new Map(notes.filter((note) => typeof note.attributes.notion === "string").map((note) => [String(note.attributes.notion).replaceAll("-", "").toLowerCase(), note.id])); },
    get byPath() { return byPath ??= new Map(notes.map((note) => [note.path, note.id])); },
  };
}

export function reportLinks(workspace: { notes: readonly Note[] }, body: string, resolveMentions = false): { linked: string[]; broken: string[] } {
  return reportLinksIn(linkMaps(workspace.notes), body, resolveMentions);
}

export function reportLinksIn(maps: LinkMaps, body: string, resolveMentions = false): { linked: string[]; broken: string[] } {
  const linked = new Set<string>();
  const broken: string[] = [];
  for (const match of body.matchAll(/\]\(\s*<?([^)\s>]+)>?\s*\)/g)) {
    const target = match[1]!;
    if (resolveMentions && /^notion-page:/i.test(target)) { const id = /^notion-page:([0-9a-f-]+)$/i.exec(target) === null ? undefined : maps.byPage.get(target.slice("notion-page:".length).replaceAll("-", "").toLowerCase()); if (id === undefined) broken.push(target); else linked.add(id); continue; }
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) continue;
    let decoded = target.split(/[?#]/)[0]!;
    try { decoded = decodeURIComponent(decoded); } catch {}
    const id = maps.byPath.get(posix.normalize(posix.join("reports", decoded)));
    if (id === undefined) broken.push(target); else linked.add(id);
  }
  return { linked: [...linked], broken };
}

export function viewLinks(notes: readonly Note[], view: Note, exists: (path: string) => boolean = () => false): { linked: string[]; gone: boolean } {
  return viewLinksIn(linkMaps(notes), view, exists);
}

export function viewLinksIn(maps: LinkMaps, view: Note, exists: (path: string) => boolean): { linked: string[]; gone: boolean } {
  const linked = new Set<string>();
  let gone = false;
  for (const match of view.body.matchAll(/\]\(\s*<?([^)\s>]+)>?\s*\)/g)) {
    const target = match[1]!;
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) continue;
    let decoded = target.split(/[?#]/)[0]!;
    try { decoded = decodeURIComponent(decoded); } catch {}
    const path = posix.normalize(posix.join(posix.dirname(view.path), decoded));
    const id = maps.byPath.get(path);
    if (id !== undefined) { linked.add(id); continue; }
    if (!/\.md$/i.test(path)) continue;
    if (path.startsWith("../") || path === ".." || posix.isAbsolute(path) || !exists(path)) gone = true;
  }
  return { linked: [...linked], gone };
}
