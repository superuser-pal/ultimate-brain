import { readFileSync } from "node:fs";
import { join } from "node:path";

import { cleanupPlan, itemInputs } from "./cleanup.ts";
import { generateItemId } from "./ids.ts";
import type { Note } from "./notes.ts";
import { bodyOf, writeProposal } from "./proposals.ts";
import { contextFor, holdsText, inputSources, loadSuppressions, nothingLeftWithout, requireSuppressions, restrictionOf, restrictsClaims, suppressionFile } from "./suppressions.ts";
import type { Workspace } from "./workspace.ts";

export const CLEANUP_KINDS = ["remove", "restore", "independence"] as const;
const STANDS_ON_ITS_TEXT = new Set(["decision", "question", "concept", "reference", "memory"]);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function withoutRestricted(note: Note, lines: ReadonlySet<number>): string {
  return note.body.split(/\r?\n/).filter((_, index) => !lines.has(index)).join("\n").replace(/^\n+|\n+$/g, "");
}

function withLinesOfOtherInputs(note: Note, fix: string, own: ReadonlySet<number>, restricted: ReadonlySet<number>): string {
  const written = new Set(fix.split(/\r?\n/));
  const missing = note.body.split(/\r?\n/).filter((text, index) => restricted.has(index) && !own.has(index) && !written.has(text));
  return [fix.replace(/\n+$/, ""), ...missing].join("\n\n");
}

function summaryFrom(note: Note, restricted: ReadonlySet<number>): string {
  const first = note.body.split(/\r?\n/).find((text, index) => !restricted.has(index) && holdsText(text));
  const plain = first?.replace(/\s*\^\[[^\]]*\]/g, "").replace(/^\s*(?:[-*+>]|\d+\.)\s+/, "").trim() ?? "";
  return plain === "" ? "No summary: it rested on content you excluded." : plain.length > 200 ? `${plain.slice(0, 199)}…` : plain;
}

export interface CleanupWritten { result: "WRITTEN" | "PENDING_EXISTS" | "NOTHING_TO_CLEAN" | "TURNED_DOWN"; proposal?: string; path?: string; items?: number }

export function proposeCleanup(workspace: Workspace, input: string, today: string, again = false): CleanupWritten {
  const loaded = requireSuppressions(workspace.root);
  const waiting = workspace.notes.find((note) => note.type === "proposal" && note.attributes.status === "pending" && isRecord(note.attributes.cleanup) && note.attributes.cleanup.input === input);
  if (waiting !== undefined) return { result: "PENDING_EXISTS", proposal: waiting.id, path: waiting.path };
  const plan = cleanupPlan(workspace.notes, loaded, input);
  const asks = (entry: { asked_in?: string; turned_down?: string }): boolean => entry.asked_in === undefined && (again || entry.turned_down === undefined);
  const taken = new Set<string>();
  const fresh = () => { const id = generateItemId(taken); taken.add(id); return id; };
  const items: Array<Record<string, unknown>> = [];
  for (const entry of plan.notes) if (asks(entry)) items.push({ item_id: fresh(), kind: entry.whole ? "independence" : "remove", ref: entry.note, ...(entry.inputs === undefined ? {} : { inputs: entry.inputs }) });
  const restores = new Set<string>();
  for (const entry of plan.restore.filter(asks)) {
    const n = Number(/#¶(\d+):/.exec(entry.passage)?.[1]);
    if (restores.has(`${entry.note}:${n}`)) continue;
    restores.add(`${entry.note}:${n}`);
    items.push({ item_id: fresh(), kind: "restore", ref: entry.note, n });
  }
  for (const entry of plan.documents) if (asks(entry) && !items.some((item) => item.kind !== "restore" && item.ref === entry.note)) items.push({ item_id: fresh(), kind: "independence", ref: entry.note });
  if (items.length === 0) {
    const elsewhere = workspace.get([...plan.notes, ...plan.documents].find((entry) => entry.asked_in !== undefined)?.asked_in ?? "");
    if (elsewhere !== undefined) return { result: "PENDING_EXISTS", proposal: elsewhere.id, path: elsewhere.path };
    const refused = workspace.get([...plan.notes, ...plan.restore, ...plan.documents].find((entry) => entry.turned_down !== undefined)?.turned_down ?? "");
    return refused === undefined ? { result: "NOTHING_TO_CLEAN" } : { result: "TURNED_DOWN", proposal: refused.id, path: refused.path };
  }
  const source = plan.latest_extract ?? inputSources(workspace.notes, input).sort((a, b) => String(b.attributes.captured ?? "").localeCompare(String(a.attributes.captured ?? "")))[0]?.id;
  if (source === undefined) return { result: "NOTHING_TO_CLEAN" };
  const latest = workspace.get(source);
  const title = `Exclusion cleanup: ${String(latest?.attributes.title ?? input)}: ${items.length} ${items.length === 1 ? "item" : "items"}`;
  const written = writeProposal(workspace, {
    kind: "review_notes", title: title.length > 120 ? `${title.slice(0, 119)}…` : title, notes: [], links: [], items,
    why: "You excluded content from this input. Decide what happens to what already rests on it.", source,
    cleanup: { input, ...(typeof latest?.attributes.extract_version === "number" ? { version: latest.attributes.extract_version } : {}), tasks: plan.tasks },
  }, today);
  return { result: "WRITTEN", proposal: written.id, path: written.path, items: items.length };
}

function restoredAlready(workspace: Workspace, input: string, note: string, n: number): boolean {
  return records(workspace, input).restores.some((entry) => entry.items.some((item) => item.note === note && item.n === n));
}

interface FileRecords { text: string; file: { input: string; records: Array<Record<string, unknown>> }; restores: Array<{ items: Array<{ note: string; n: number }> }> }
const recordsPath = suppressionFile;

function records(workspace: Workspace, input: string): FileRecords {
  const staged = workspace.stagedContent(recordsPath(input));
  let text = staged;
  if (text === undefined) { try { text = readFileSync(join(workspace.root, recordsPath(input)), "utf8"); } catch { text = JSON.stringify({ input, records: [] }); } }
  const file = JSON.parse(text) as FileRecords["file"];
  return { text, file, restores: file.records.filter((record) => record.kind === "restore") as unknown as FileRecords["restores"] };
}

export class CleanupSkip extends Error {
  readonly code: string;
  constructor(code: string, message = code) { super(message); this.code = code; }
}

export function acceptCleanupItem(workspace: Workspace, proposal: Note, entry: Record<string, unknown>, fix: string | undefined, today: string): void {
  const cleanup = isRecord(proposal.attributes.cleanup) ? proposal.attributes.cleanup : {};
  const input = String(cleanup.input);
  const note = workspace.get(String(entry.ref));
  if (note === undefined) throw new CleanupSkip("UNKNOWN_ID", `No note ${String(entry.ref)}`);
  if (entry.kind === "restore") {
    const file = records(workspace, input).file;
    const version = typeof cleanup.version === "number" ? cleanup.version : Number((file.records.filter((record) => record.kind !== "restore").at(-1) ?? {}).version ?? 1);
    if (!restoredAlready(workspace, input, note.id, Number(entry.n))) {
      const open = file.records.find((record) => record.kind === "restore" && record.extract_version === version);
      const item = { note: note.id, n: Number(entry.n) };
      if (open !== undefined) (open.items as unknown[]).push(item);
      else file.records.push({ kind: "restore", extract_version: version, items: [item], written: `${today}T00:00:00Z` });
      workspace.writeText(recordsPath(input), `${JSON.stringify(file, null, 2)}\n`);
    }
    return;
  }
  const inputs = itemInputs(entry, input);
  const document = workspace.edit(note);
  const cleared = (list: unknown): string[] => (Array.isArray(list) ? list.filter((value): value is string => typeof value === "string") : []);
  if (entry.kind === "independence") {
    const word = fix?.trim().toLowerCase() ?? "remove";
    if (word === "keep") document.attributes.lineage_cleared = [...new Set([...cleared(document.attributes.lineage_cleared), ...inputs])];
    else if (word === "remove") { if (document.attributes.lifecycle !== "archived") document.attributes.lifecycle = "archived"; }
    else throw new CleanupSkip("UNREADABLE_PROPOSED", "this item takes the word Keep or Remove");
    document.attributes.updated = today;
    workspace.save(note.path, document);
    return;
  }
  if (document.attributes.lifecycle === "archived") return;
  const scope = new Set(inputs);
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const before = restrictionOf(note, context, scope);
  if (fix === undefined && STANDS_ON_ITS_TEXT.has(note.type) && before.lines.size + before.timeline.size > 0 && nothingLeftWithout(note, before)) {
    document.attributes.lifecycle = "archived";
    document.attributes.updated = today;
    workspace.save(note.path, document);
    return;
  }
  const timeline = Array.isArray(document.attributes.timeline) ? (document.attributes.timeline as unknown[]).filter((_, index) => !before.timeline.has(index)) : undefined;
  if (timeline !== undefined) document.attributes.timeline = timeline;
  if (isRecord(document.attributes.facts)) document.attributes.facts = Object.fromEntries(Object.entries(document.attributes.facts).filter(([key]) => !before.facts.has(key)));
  document.body = bodyOf(fix === undefined ? withoutRestricted(note, before.lines) : withLinesOfOtherInputs(note, fix, before.lines, restrictionOf(note, context).lines));
  document.attributes.updated = today;
  workspace.save(note.path, document, ["body"]);
  const written = workspace.get(note.id)!;
  const contextAfter = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const after = restrictionOf(written, contextAfter, scope);
  if (after.lines.size > 0 || after.timeline.size > 0 || after.facts.size > 0) throw new CleanupSkip("STILL_RESTRICTED", "the text still holds statements that rest on excluded content");
  const again = workspace.edit(written);
  if (before.summary && again.attributes.summary !== undefined) again.attributes.summary = summaryFrom(written, restrictionOf(written, contextAfter).lines);
  again.attributes.lineage_cleared = [...new Set([...cleared(again.attributes.lineage_cleared), ...inputs])];
  workspace.save(note.path, again);
}

export function reconcile(workspace: Workspace, input: string, now: string): boolean {
  const { file } = records(workspace, input);
  const active = file.records.filter((record) => record.kind !== "restore" && record.status === "active");
  if (active.length === 0) return false;
  const all = loadSuppressions(workspace.root);
  const restores = [...all.restores.filter((entry) => entry.input !== input), ...file.records.filter((record) => record.kind === "restore").map((record) => ({ input, extract_version: record.extract_version as number, items: record.items as Array<{ note: string; n: number }> }))];
  const context = contextFor(workspace.notes, { suppressions: all.suppressions, restores });
  const open = workspace.notes.some((note) => {
    if (note.type === "source" || note.type === "proposal" || note.type === "view" || note.attributes.lifecycle === "archived") return false;
    return restrictsClaims(restrictionOf(note, context, new Set([input])));
  });
  if (open) return false;
  for (const record of active) { record.status = "reconciled"; record.reconciled_at = now; }
  workspace.writeText(recordsPath(input), `${JSON.stringify(file, null, 2)}\n`);
  return true;
}
