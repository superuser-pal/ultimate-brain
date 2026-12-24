import { isDeepStrictEqual } from "node:util";

import { isRecord } from "./input.ts";
import { loggedTitle } from "./proposal-read.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { writeProposal } from "./proposals.ts";
import { citeLabel, contextFor, publishableNote, requireSuppressions, titleWithheld } from "./suppressions.ts";
import type { Context } from "./eligibility.ts";
import { formatDate } from "./time.ts";
import type { LogEntry } from "./log.ts";
import type { Workspace } from "./workspace.ts";
import { optionShown, propertyName } from "./space-names.ts";
import { language } from "../text/language.ts";
import { spaceTexts } from "../text/space.ts";

export interface PlannedCorrection {
  target: string;
  field: string;
  value: unknown;
  before?: unknown;
  observed_at: string;
  database: string;
  page_id: string;
  property: string;
  notion_value: unknown;
  proposal?: string;
}

export interface Withdrawn {
  proposal: string;
  reason: "SET_BACK" | "BRAIN_CHANGED" | "TASK_REOPENED" | "NOT_TRACKED" | "PAGE_BACK" | "NOTE_CHANGED" | "NOTE_BACK" | "ARCHIVED" | "PAGE_GONE";
}

export const KEY_FACTS = "Key Facts";

export function parseKeyFacts(value: unknown): Record<string, unknown> {
  if (typeof value !== "string" || value === "") return {};
  const result: Record<string, unknown> = {};
  for (const segment of value.split(" · ")) { const separator = segment.indexOf(": "); if (separator > 0) result[segment.slice(0, separator).toLowerCase().replaceAll(" ", "_")] = segment.slice(separator + 2); }
  return result;
}

export function keyFactsTextOf(facts: Record<string, unknown>): string | null {
  const keys = Object.keys(facts).sort(compareCodePoints);
  return keys.length === 0 ? null : keys.map((key) => `${key[0]!.toUpperCase()}${key.slice(1).replaceAll("_", " ")}: ${String(facts[key])}`).join(" · ");
}

export function pendingCorrections(workspace: Workspace): Map<string, Note> {
  const found = new Map<string, Note>();
  const pending = workspace.notes.filter((note) => note.type === "proposal" && note.attributes.kind === "notion_correction" && note.attributes.status === "pending")
    .sort((a, b) => compareCodePoints(String(a.attributes.created), String(b.attributes.created)) || compareCodePoints(a.id, b.id));
  for (const note of pending) { const key = `${String(note.attributes.target)}\u0000${String(note.attributes.field)}`; if (!found.has(key)) found.set(key, note); }
  return found;
}

export function planCorrection(out: { corrections: PlannedCorrection[]; withdrawn: Withdrawn[] }, waiting: Note | undefined, outcome: { edit: PlannedCorrection } | { state: "SET_BACK" | "BRAIN_CHANGED" | "none" }): void {
  if ("edit" in outcome) {
    if (waiting === undefined) { out.corrections.push(outcome.edit); return; }
    if (isDeepStrictEqual(waiting.attributes.after ?? null, outcome.edit.value ?? null)) return;
    out.corrections.push({ ...outcome.edit, proposal: waiting.id });
    return;
  }
  if (outcome.state !== "none" && waiting !== undefined) out.withdrawn.push({ proposal: waiting.id, reason: outcome.state });
}

export function brainFieldValue(note: Note, field: string): unknown {
  if (field.startsWith("facts.")) return isRecord(note.attributes.facts) ? note.attributes.facts[field.slice(6)] : undefined;
  return note.attributes[field];
}

export function namedTitle(note: Note, context: Context): string {
  const form = publishableNote(note, context);
  return titleWithheld(form) ? citeLabel(form) : String(form.attributes.title ?? note.id);
}

export function renderedValue(workspace: Workspace, value: unknown, context: Context): string {
  if (value === null || value === undefined) return spaceTexts().value.empty;
  if (Array.isArray(value)) return value.length === 0 ? spaceTexts().value.empty : value.map((item) => renderedValue(workspace, item, context)).join(", ");
  if (typeof value === "string") { const note = /^[a-z]{2,4}-[0-9a-z]{8}$/.test(value) ? workspace.get(value) : undefined; return note === undefined ? value : namedTitle(note, context); }
  return String(value);
}

const cut = (title: string): string => title.length > 120 ? `${title.slice(0, 119)}…` : title;

export interface WaitingResults {
  corrections: Array<Record<string, unknown>>;
  withdrawn: Array<Record<string, unknown>>;
  log: LogEntry[];
}

export function writeCorrections(workspace: Workspace, corrections: readonly PlannedCorrection[], withdrawn: readonly Withdrawn[], now: Date): WaitingResults {
  const today = formatDate(now);
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const out: WaitingResults = { corrections: [], withdrawn: [], log: [] };
  for (const item of corrections) {
    const head = { target: item.target, field: item.field };
    const target = workspace.get(item.target);
    if (target === undefined) { out.corrections.push({ ...head, result: "failed", reason: "UNKNOWN_ID", changed: [] }); continue; }
    const property = propertyName(language(), item.database, item.property);
    const value = optionShown(language(), item.database, item.property, item.value);
    const title = cut(`${namedTitle(target, context)}: ${property} → ${renderedValue(workspace, value, context)}`);
    const fields = { after: item.value ?? null, notion_value: item.notion_value ?? null, observed_at: item.observed_at, title };
    const written = atomically(workspace, () => {
      if (item.proposal !== undefined) return updatePending(workspace, item.proposal, fields, today);
      const { id } = writeProposal(workspace, {
        kind: "notion_correction", title, target: item.target, field: item.field, ...(item.before === undefined ? {} : { before: item.before }), after: item.value ?? null,
        database: item.database, page: item.page_id, property: item.property, notion_value: item.notion_value ?? null, observed_at: item.observed_at,
        why: spaceTexts().edited_in_notion(property), source: `notion:${item.page_id}`,
      }, today);
      return { result: "written", proposal: id };
    });
    out.corrections.push({ ...head, ...written });
    if (written.result === "written" || written.result === "updated") out.log.push({ op: "proposal-new", id: String(written.proposal), title, pairs: [["kind", "notion_correction"], ["target", item.target]] });
  }
  for (const item of withdrawn) out.withdrawn.push(withdraw(workspace, item, today, out.log));
  return out;
}

export function withdraw(workspace: Workspace, item: Withdrawn, today: string, log: LogEntry[]): Record<string, unknown> {
  const head = { proposal: item.proposal, reason: item.reason };
  const proposal = workspace.get(item.proposal);
  if (proposal === undefined || proposal.type !== "proposal") return { ...head, result: "failed", reason: "UNKNOWN_ID", changed: [] };
  const result = atomically(workspace, () => {
    if (proposal.attributes.status !== "pending") return { result: "skipped", reason: "NOT_PENDING" };
    const document = workspace.edit(proposal);
    document.attributes.status = "closed";
    document.attributes.closed_reason = "withdrawn";
    document.attributes.updated = today;
    workspace.save(proposal.path, document);
    return { result: "withdrawn", proposal: proposal.id };
  });
  if (result.result === "withdrawn") log.push({ op: "apply", id: proposal.id, title: loggedTitle(proposal, workspace), pairs: [["result", "closed"]] });
  return { ...head, ...result };
}

export function updatePending(workspace: Workspace, id: string, fields: Record<string, unknown>, today: string): Record<string, unknown> {
  const proposal = workspace.get(id);
  if (proposal === undefined || proposal.type !== "proposal") return { result: "failed", reason: "UNKNOWN_ID" };
  if (proposal.attributes.status !== "pending") return { result: "skipped", reason: "NOT_PENDING" };
  const document = workspace.edit(proposal);
  Object.assign(document.attributes, fields, { updated: today });
  workspace.save(proposal.path, document);
  return { result: "updated", proposal: id };
}

export function atomically(workspace: Workspace, run: () => Record<string, unknown>): Record<string, unknown> {
  const checkpoint = workspace.checkpoint();
  try {
    const outcome = run();
    if (outcome.result === "failed" || outcome.result === "skipped") { workspace.restore(checkpoint); return { ...outcome, changed: [] }; }
    const errors = workspace.newErrors();
    if (errors.length > 0) { workspace.restore(checkpoint); return { result: "failed", reason: "INVALID_RESULT", message: errors.map((issue) => `${issue.path}: ${issue.rule}: ${issue.message}`).join("; "), changed: [] }; }
    return { ...outcome, changed: workspace.changedSince(checkpoint) };
  } catch (error) {
    workspace.restore(checkpoint);
    return { result: "failed", reason: "INVALID_RESULT", message: error instanceof Error ? error.message : String(error), changed: [] };
  }
}

export function heldByCorrections(workspace: Workspace): Map<string, Set<string>> {
  const held = new Map<string, Set<string>>();
  for (const note of workspace.notes) {
    if (note.type !== "proposal" || note.attributes.kind !== "notion_correction" || note.attributes.status !== "pending") continue;
    const target = String(note.attributes.target);
    held.set(target, (held.get(target) ?? new Set<string>()).add(String(note.attributes.property)));
  }
  return held;
}

export function settlePublished(attributes: Record<string, unknown>, property: string, notionValue: unknown): void {
  const published = isRecord(attributes.notion_published) ? { ...attributes.notion_published } : {};
  if (property.startsWith(`${KEY_FACTS}/`)) {
    const key = property.slice(KEY_FACTS.length + 1);
    const facts = parseKeyFacts(published[KEY_FACTS]);
    if (notionValue === null || notionValue === undefined) delete facts[key]; else facts[key] = notionValue;
    published[KEY_FACTS] = keyFactsTextOf(facts);
  } else {
    published[property] = notionValue ?? null;
  }
  attributes.notion_published = published;
}
