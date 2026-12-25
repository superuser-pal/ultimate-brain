import { isRecord } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { ENGLISH, label, notionManifest } from "./notion-manifest.ts";
import { briefTexts } from "../text/status.ts";

export const BRIEF_FAILURE_REASONS = ["SECTION_NOT_FOUND", "TEMPLATE_NOT_APPLIED", "WRITE_REFUSED"] as const;
export type BriefFailureReason = typeof BRIEF_FAILURE_REASONS[number];
const SECTION_TYPES = new Set(["area", "project"]);
const HASH = /^sha256:[0-9a-f]{64}$/;
const NOTION_CODE = /^[a-z_]{1,64}$/;

export interface BriefFailure { hash: string; reason: BriefFailureReason; notion_code?: string }

export function briefFailureOf(value: unknown): BriefFailure | null {
  if (!isRecord(value) || typeof value.hash !== "string" || !HASH.test(value.hash)) return null;
  if (!BRIEF_FAILURE_REASONS.includes(value.reason as BriefFailureReason)) return null;
  if (Object.keys(value).some((key) => !["hash", "reason", "notion_code"].includes(key))) return null;
  if (value.notion_code !== undefined && (value.reason !== "WRITE_REFUSED" || typeof value.notion_code !== "string" || !NOTION_CODE.test(value.notion_code))) return null;
  return value as unknown as BriefFailure;
}

export function mergeBriefFailure(type: string, merged: Record<string, unknown>, incoming: Record<string, unknown>): Record<string, unknown> {
  const failure = incoming["@content_failed"];
  if (failure !== undefined && failure !== null) {
    if (!SECTION_TYPES.has(type) || briefFailureOf(failure) === null || typeof incoming["@content"] === "string") throw new Error("INVALID_RESULT");
    return withoutKey(merged, "@content");
  }
  if (typeof incoming["@content"] === "string") {
    return withoutKey(merged, "@content_failed");
  }
  return merged;
}

function withoutKey(value: Record<string, unknown>, key: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([name]) => name !== key));
}

export function sectionsHeld(published: Record<string, unknown>, hash: string | undefined): boolean {
  return hash !== undefined && briefFailureOf(published["@content_failed"])?.hash === hash;
}

export interface BriefNotWritten { id: string; type: string; title: string; reason: BriefFailureReason; notion_code: string | null }

export function briefsNotWritten(notes: readonly Note[]): BriefNotWritten[] {
  const out: BriefNotWritten[] = [];
  for (const note of notes) {
    if (!SECTION_TYPES.has(note.type) || !isRecord(note.attributes.notion_published)) continue;
    const failure = briefFailureOf(note.attributes.notion_published["@content_failed"]);
    if (failure === null) continue;
    out.push({ id: note.id, type: note.type, title: typeof note.attributes.title === "string" ? note.attributes.title : note.id, reason: failure.reason, notion_code: failure.notion_code ?? null });
  }
  return out.sort((a, b) => compareCodePoints(a.id, b.id));
}

function sectionName(key: string, spaceLanguage: string): string {
  const section = notionManifest().pages.flatMap((page) => page.sections).find((entry) => entry.key === key);
  if (section === undefined) throw new Error(`notion/manifest.json has no section ${key}`);
  return label(section, spaceLanguage);
}

function fixOf(reason: BriefFailureReason, codes: string, spaceLanguage: string): string {
  const { fix } = briefTexts();
  const name = (key: string) => sectionName(key, spaceLanguage);
  if (reason === "SECTION_NOT_FOUND") return fix.SECTION_NOT_FOUND(name("area_brain_brief"), name("project_brief"));
  if (reason === "TEMPLATE_NOT_APPLIED") return fix.TEMPLATE_NOT_APPLIED(name("project_brief"), name("decision_log"));
  return fix.WRITE_REFUSED(codes);
}

export function briefWarnings(briefs: readonly BriefNotWritten[], spaceLanguage: string = ENGLISH): Array<{ key: string; message: string; facts: string[] }> {
  const said = briefTexts();
  return BRIEF_FAILURE_REASONS.flatMap((reason) => {
    const pages = briefs.filter((brief) => brief.reason === reason);
    if (pages.length === 0) return [];
    const shown = pages.slice(0, 3).map((brief) => brief.title).join(", ");
    const titles = pages.length > 3 ? said.and_more(shown, pages.length - 3) : shown;
    const codes = [...new Set(pages.map((brief) => brief.notion_code ?? said.no_code))].join(", ");
    const count = pages.length === 1 ? said.one_page : said.pages(pages.length);
    return [{ key: `brief-not-written:${reason.toLowerCase().replace(/_/g, "-")}`, message: said.not_written(count, titles, fixOf(reason, codes, spaceLanguage)), facts: pages.map((brief) => brief.id) }];
  });
}
