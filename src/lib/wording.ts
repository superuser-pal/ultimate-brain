import { createHash } from "node:crypto";

import { lineDiff } from "./diff.ts";
import { isRecord, unknownKeys, type InputProblem } from "./input.ts";
import type { Note } from "./notes.ts";
import { withoutFreshnessLine } from "./report-freshness.ts";
import { hasReportShape, reportLinks } from "./report-body.ts";
import { normalizeTimestamp } from "./time.ts";
import type { Workspace } from "./workspace.ts";

export interface Wording {
  accepted: boolean;
  accepted_at: string | null;
  page_edited_at: string;
  body_markdown: string | null;
  unconvertible: boolean;
  pending_revision: boolean;
  pending_refresh: boolean;
}

export interface AcceptedWording {
  page_id: string; kind: "document" | "report"; note: string; accepted_at: string; page_edited_at: string;
  fingerprint: string; markdown: string; base: string; unattended_ok: boolean; diff: { added: number; removed: number };
}
export type HeldReason = "UNACCEPTED_DRAFT" | "UNCONVERTIBLE_BLOCK" | "NO_BASELINE";
export type WaitingReason = "EMPTY_BODY" | "REVISION_PENDING" | "REFRESH_PENDING" | "EDITED_AFTER_ACCEPTANCE" | "GIT_CHANGED" | "UNCONVERTIBLE_BLOCK" | "INVALID_REPORT_SHAPE" | "ACCEPTANCE_UNDATED" | "NO_BASELINE";

export interface WordingPlan {
  accepted_wording: AcceptedWording[];
  wording_waiting: Array<{ page_id: string; note: string; reason: WaitingReason; accepted?: boolean; adopt?: AcceptedWording }>;
  wording_held: Array<{ page_id: string; note: string; reason: HeldReason; accepted?: boolean }>;
  clear_accepted: Array<{ page_id: string; note: string; accepted_at: string; page_edited_at: string; fingerprint: string }>;
  updates: Array<Record<string, unknown>>;
}

const UNATTENDED_AGE_MS = 2 * 60 * 1000;

export function textHash(text: string): string { return `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`; }

export function gitBodyOf(note: Note): string { return note.body.startsWith("\n") ? note.body.slice(1) : note.body; }

export function parseWording(value: unknown, pointer: string, problems: InputProblem[]): Wording | undefined {
  if (!isRecord(value)) { problems.push({ pointer, message: "must be an object" }); return undefined; }
  problems.push(...unknownKeys(value, ["accepted", "accepted_at", "page_edited_at", "body_markdown", "unconvertible", "pending_revision", "pending_refresh"], pointer));
  for (const key of ["accepted", "unconvertible", "pending_revision", "pending_refresh"]) if (typeof value[key] !== "boolean") problems.push({ pointer: `${pointer}/${key}`, message: "must be true or false" });
  const acceptedAt = value.accepted_at === null ? null : normalizeTimestamp(value.accepted_at);
  if (acceptedAt === undefined) problems.push({ pointer: `${pointer}/accepted_at`, message: "must be an ISO 8601 UTC timestamp or null" });
  const editedAt = normalizeTimestamp(value.page_edited_at);
  if (editedAt === undefined) problems.push({ pointer: `${pointer}/page_edited_at`, message: "must be an ISO 8601 UTC timestamp" });
  if (value.body_markdown !== null && typeof value.body_markdown !== "string") problems.push({ pointer: `${pointer}/body_markdown`, message: "must be a string or null" });
  if (problems.some((problem) => problem.pointer.startsWith(pointer))) return undefined;
  return { accepted: value.accepted as boolean, accepted_at: acceptedAt as string | null, page_edited_at: editedAt!, body_markdown: value.body_markdown as string | null, unconvertible: value.unconvertible as boolean, pending_revision: value.pending_revision as boolean, pending_refresh: value.pending_refresh as boolean };
}

const minute = (timestamp: string): string => timestamp.slice(0, 16);

export function planWording(workspace: Workspace, asOf: string, pageId: string, note: Note, w: Wording, out: WordingPlan): void {
  const kind = note.type === "view" ? "report" : "document";
  const ref = { page_id: pageId, note: note.id };
  const waiting = (reason: WaitingReason) => out.wording_waiting.push({ ...ref, reason, accepted: w.accepted });
  const held = (reason: HeldReason) => out.wording_held.push({ ...ref, reason, accepted: false });
  const pending = w.pending_revision ? "REVISION_PENDING" as const : w.pending_refresh ? "REFRESH_PENDING" as const : undefined;
  if (w.unconvertible || w.body_markdown === null) { if (w.accepted) waiting("UNCONVERTIBLE_BLOCK"); else held("UNCONVERTIBLE_BLOCK"); return; }
  if (w.accepted && w.body_markdown.trim() === "") { waiting("EMPTY_BODY"); return; }
  if (w.body_markdown !== "" && !w.body_markdown.endsWith("\n")) { if (w.accepted) waiting("UNCONVERTIBLE_BLOCK"); else held("UNCONVERTIBLE_BLOCK"); return; }
  if (w.accepted && w.accepted_at === null) { waiting("ACCEPTANCE_UNDATED"); return; }
  if (pending !== undefined) { waiting(pending); return; }
  if (w.accepted && minute(w.page_edited_at) > minute(w.accepted_at!)) { waiting("EDITED_AFTER_ACCEPTANCE"); return; }
  const markdown = kind === "report" ? withoutFreshnessLine(w.body_markdown) : w.body_markdown;
  if (w.accepted && kind === "report") {
    const links = reportLinks(workspace, markdown, true);
    if (!hasReportShape(markdown, note.attributes.subject) || links.broken.length > 0) { waiting("INVALID_REPORT_SHAPE"); return; }
  }
  const n = textHash(markdown); const git = gitBodyOf(note); const g = textHash(git);
  const published = isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {};
  const sn = typeof published["@notion_body"] === "string" ? published["@notion_body"] : undefined;
  const sg = typeof published["@git_body"] === "string" ? published["@git_body"] : undefined;
  if (n === g) {
    if (sn !== n || sg !== g) out.updates.push({ id: note.id, published: { "@notion_body": n, "@git_body": g } });
    if (w.accepted) out.clear_accepted.push({ ...ref, accepted_at: w.accepted_at!, page_edited_at: w.page_edited_at, fingerprint: n });
    return;
  }
  const toImport = (base: string, unattendedOk: boolean): AcceptedWording => {
    const lines = lineDiff(git, markdown);
    return { ...ref, kind, accepted_at: w.accepted_at!, page_edited_at: w.page_edited_at, fingerprint: n, markdown, base, unattended_ok: unattendedOk, diff: { added: lines.filter((line) => line.startsWith("+ ")).length, removed: lines.filter((line) => line.startsWith("- ")).length } };
  };
  if (sn === undefined || sg === undefined) { if (w.accepted) out.wording_waiting.push({ ...ref, reason: "NO_BASELINE", accepted: true, adopt: toImport(g, false) }); else held("NO_BASELINE"); return; }
  if (!w.accepted) { if (n !== sn) held("UNACCEPTED_DRAFT"); return; }
  if (n === sn) { out.clear_accepted.push({ ...ref, accepted_at: w.accepted_at!, page_edited_at: w.page_edited_at, fingerprint: n }); return; }
  if (g !== sg) { waiting("GIT_CHANGED"); return; }
  out.accepted_wording.push(toImport(sg, Date.parse(asOf) - Date.parse(w.accepted_at!) >= UNATTENDED_AGE_MS));
}
