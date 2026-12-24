import { readFileSync } from "node:fs";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { forgottenInputs, lineageOf } from "./eligibility.ts";
import type { Note } from "./notes.ts";
import { contextFor, requireSuppressions, suppressionFile, type Loaded } from "./suppressions.ts";
import { stageViews, viewTargets } from "./views-write.ts";
import type { Workspace } from "./workspace.ts";

export const FORGET_SWITCHES = ["gmail", "drive", "slack", "teams", "calendar"] as const;
const DATABASE_SWITCH = /^database:[^\s]+$/;
const SOURCE_ID = /^src-[0-9a-z]{8}$/;

export interface Forgotten { input: string; file: string; sources: string[] }
export interface ForgetResult { forgotten: Forgotten[]; already: string[]; views: string[]; dry_run: boolean }

export type ForgetTarget = { item: string } | { from: string };

function pulled(note: Note): boolean {
  return note.type === "source" && typeof note.attributes.pulled_by === "string";
}

function chosenSources(notes: readonly Note[], target: ForgetTarget): Note[] {
  if ("from" in target) {
    if (!(FORGET_SWITCHES as readonly string[]).includes(target.from) && !DATABASE_SWITCH.test(target.from)) throw new BrainError("USAGE", `--from takes ${FORGET_SWITCHES.join(", ")} or database:<name>`);
    return notes.filter((note) => pulled(note) && note.attributes.pulled_by === target.from);
  }
  if (SOURCE_ID.test(target.item)) {
    const note = notes.find((candidate) => candidate.id === target.item);
    if (note === undefined || note.type !== "source") throw new BrainError("UNKNOWN_ID", `No source ${target.item}`);
    if (!pulled(note)) throw new BrainError("INPUT_INVALID", `${target.item} wasn't pulled from a connected app: use Meeting only for a meeting or a capture, or reach for a note`, [{ pointer: "/id", message: "not a pulled source" }]);
    return [note];
  }
  const found = notes.filter((note) => pulled(note) && note.attributes.source_key === target.item);
  if (found.length === 0) throw new BrainError("UNKNOWN_ID", `No pulled source has the key ${target.item}`);
  return found;
}

export function planForget(workspace: Workspace, target: ForgetTarget, now: Date, dryRun: boolean): ForgetResult {
  const loaded = requireSuppressions(workspace.root);
  const notes = workspace.notes;
  const context = contextFor(notes, loaded);
  const inputs = new Set<string>();
  for (const note of chosenSources(notes, target)) {
    const input = lineageOf(note.id, context.sources);
    if (input === null) throw new BrainError("INPUT_INVALID", `${note.id} has no input the brain can trace, so it can't be forgotten safely`, [{ pointer: "/id", message: "unknown lineage" }]);
    inputs.add(input);
  }
  const known = forgottenInputs(loaded.suppressions);
  const written = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  const result: ForgetResult = { forgotten: [], already: [], views: [], dry_run: dryRun };
  const appended: Loaded["suppressions"] = [];
  for (const input of [...inputs].sort()) {
    if (known.has(input)) { result.already.push(input); continue; }
    const sources = notes.filter((note) => note.type === "source" && lineageOf(note.id, context.sources) === input).map((note) => note.id).sort();
    const file = suppressionFile(input);
    const record = { kind: "forget" as const, version: 0, passages: [], full_copies: sources, written, status: "active" as const };
    const existing = workspace.stagedContent(file) ?? (workspace.exists(file) ? readFileSync(join(workspace.root, file), "utf8") : undefined);
    const document = existing === undefined ? { input, records: [] as unknown[] } : JSON.parse(existing) as { input: string; records: unknown[] };
    document.records.push(record);
    workspace.writeText(file, `${JSON.stringify(document, null, 2)}\n`);
    appended.push({ ...record, input });
    result.forgotten.push({ input, file, sources });
  }
  if (result.forgotten.length === 0) return result;
  const after = { ...loaded, suppressions: [...loaded.suppressions, ...appended] };
  const views = stageViews(workspace, viewTargets(notes.filter((note) => note.type === "project"), notes.filter((note) => note.type === "area")), now, false, after);
  if (views.errors.length > 0) throw new BrainError("INPUT_INVALID", `A view has invalid markers: ${views.errors.map((entry) => entry.path).join(", ")}`);
  result.views = [...views.created, ...views.written];
  return result;
}
