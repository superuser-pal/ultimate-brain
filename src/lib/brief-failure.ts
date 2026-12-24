import { isRecord } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";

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

const FIX: Record<BriefFailureReason, (codes: string) => string> = {
  SECTION_NOT_FOUND: () => 'each page has toggle headings but none named "Area brain brief" or "Project brief"; name one so, then say "write the brief again".',
  TEMPLATE_NOT_APPLIED: () => 'the template\'s toggles never appeared on the new page; add "Project brief" and "Decision log" toggle headings, then say "write the brief again".',
  WRITE_REFUSED: (codes) => `Notion refused the write (${codes}); say "write the brief again", and if it fails again, say "check my Notion space".`,
};

export function briefWarnings(briefs: readonly BriefNotWritten[]): Array<{ key: string; message: string; facts: string[] }> {
  return BRIEF_FAILURE_REASONS.flatMap((reason) => {
    const pages = briefs.filter((brief) => brief.reason === reason);
    if (pages.length === 0) return [];
    const shown = pages.slice(0, 3).map((brief) => brief.title).join(", ");
    const titles = pages.length > 3 ? `${shown} and ${pages.length - 3} more` : shown;
    const codes = [...new Set(pages.map((brief) => brief.notion_code ?? "no code"))].join(", ");
    const count = pages.length === 1 ? "1 Notion page" : `${pages.length} Notion pages`;
    return [{ key: `brief-not-written:${reason.toLowerCase().replace(/_/g, "-")}`, message: `The brief on ${count} wasn't written (${titles}): ${FIX[reason](codes)}`, facts: pages.map((brief) => brief.id) }];
  });
}
