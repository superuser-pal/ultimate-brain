import { isRecord } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { isReport, wordingDocument } from "./sync.ts";
import { formatTimestamp, normalizeTimestamp } from "./time.ts";

/**
 * `brain sync wording` (cli §5.14.11, CC-459): the accepted-wording candidates of cli §5.14.7 and their `since`, so the skill
 * never opens a note's or a report's file for them. Administrative (eligibility.md §7): ids, page ids, timestamps and reason
 * codes, recorded hashes, never a note's text, and every candidate whatever an answer surface withholds.
 */

export interface WordingCandidate { id: string; kind: "document" | "report"; page_id: string | null; notion_body: string | null }
export interface NoSince { id: string; reason: "no_last_synced" | "no_baseline" }
export interface WordingCandidates { since: string | null; no_since: NoSince[]; candidates: WordingCandidate[] }

/** Notion rounds edit times down to the minute, so a draft written seconds after a publish can look older (cli §5.14.7). */
const SLACK_MS = 2 * 60 * 1000;

/** The same tests as `sync plan`'s, so the two never disagree on which notes carry accepted wording. */
function kindOf(note: Note, reports: boolean): WordingCandidate["kind"] | null {
  if (wordingDocument(note)) return "document";
  if (reports && isReport(note)) return "report";
  return null;
}

/** With Documents on (the caller checks); reports only with Reports on. */
export function wordingCandidates(notes: readonly Note[], reports: boolean): WordingCandidates {
  const candidates: WordingCandidate[] = [];
  const noSince: NoSince[] = [];
  let earliest: number | null = null;
  for (const note of notes) {
    const kind = kindOf(note, reports);
    if (kind === null) continue;
    const published = isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {};
    const notionBody = typeof published["@notion_body"] === "string" ? published["@notion_body"] : null;
    candidates.push({ id: note.id, kind, page_id: typeof note.attributes.notion === "string" && note.attributes.notion !== "" ? note.attributes.notion : null, notion_body: notionBody });
    const synced = normalizeTimestamp(note.attributes.last_synced);
    if (synced === undefined) noSince.push({ id: note.id, reason: "no_last_synced" });
    else if (notionBody === null || typeof published["@git_body"] !== "string") noSince.push({ id: note.id, reason: "no_baseline" });
    if (synced !== undefined) { const at = Date.parse(synced); if (earliest === null || at < earliest) earliest = at; }
  }
  candidates.sort((a, b) => compareCodePoints(a.id, b.id));
  noSince.sort((a, b) => compareCodePoints(a.id, b.id));
  const since = candidates.length === 0 || noSince.length > 0 || earliest === null ? null : formatTimestamp(new Date(earliest - SLACK_MS));
  return { since, no_since: noSince, candidates };
}
