import { posix } from "node:path";

import type { Note } from "./notes.ts";

export const REPORT_SECTIONS = ["Where it stands", "Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"];
export const PERSON_REPORT_SECTIONS = ["Who", "Agreed", "Open", "What they said and when", "Last contact", "Gaps"];
export const ORG_REPORT_SECTIONS = ["Who", "People involved", "Agreed", "Open", "What they said and when", "Last contact", "Gaps"];

export function reportSections(subject?: unknown): readonly string[] {
  if (typeof subject !== "string") return REPORT_SECTIONS;
  if (subject.startsWith("per-")) return PERSON_REPORT_SECTIONS;
  if (subject.startsWith("org-")) return ORG_REPORT_SECTIONS;
  return REPORT_SECTIONS;
}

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
  const sections = reportSections(subject);
  return body.startsWith("## ") && headings.length === sections.length && headings.every((heading, index) => heading === sections[index]);
}

export function reportLinks(workspace: { notes: readonly Note[] }, body: string, resolveMentions = false): { linked: string[]; broken: string[] } {
  const byPage = new Map(workspace.notes.filter((note) => typeof note.attributes.notion === "string").map((note) => [String(note.attributes.notion).replaceAll("-", "").toLowerCase(), note.id]));
  const byPath = new Map(workspace.notes.map((note) => [note.path, note.id]));
  const linked = new Set<string>();
  const broken: string[] = [];
  for (const match of body.matchAll(/\]\(\s*<?([^)\s>]+)>?\s*\)/g)) {
    const target = match[1]!;
    if (resolveMentions && /^notion-page:/i.test(target)) { const id = /^notion-page:([0-9a-f-]+)$/i.exec(target) === null ? undefined : byPage.get(target.slice("notion-page:".length).replaceAll("-", "").toLowerCase()); if (id === undefined) broken.push(target); else linked.add(id); continue; }
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) continue;
    let decoded = target.split(/[?#]/)[0]!;
    try { decoded = decodeURIComponent(decoded); } catch {}
    const id = byPath.get(posix.normalize(posix.join("reports", decoded)));
    if (id === undefined) broken.push(target); else linked.add(id);
  }
  return { linked: [...linked], broken };
}

export function viewLinks(notes: readonly Note[], view: Note, exists: (path: string) => boolean = () => false): { linked: string[]; gone: boolean } {
  const byPath = new Map(notes.map((note) => [note.path, note.id]));
  const linked = new Set<string>();
  let gone = false;
  for (const match of view.body.matchAll(/\]\(\s*<?([^)\s>]+)>?\s*\)/g)) {
    const target = match[1]!;
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) continue;
    let decoded = target.split(/[?#]/)[0]!;
    try { decoded = decodeURIComponent(decoded); } catch {}
    const path = posix.normalize(posix.join(posix.dirname(view.path), decoded));
    const id = byPath.get(path);
    if (id !== undefined) { linked.add(id); continue; }
    if (!/\.md$/i.test(path)) continue;
    if (path.startsWith("../") || path === ".." || posix.isAbsolute(path) || !exists(path)) gone = true;
  }
  return { linked: [...linked], gone };
}
