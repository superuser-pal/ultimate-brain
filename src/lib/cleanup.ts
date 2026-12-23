import { forgottenInputs, lineageOf, type Context } from "./eligibility.ts";
import { chainOf, FOLLOW_UP } from "./extract.ts";
import type { Note } from "./notes.ts";
import { importedItems, PASSAGE_REF } from "./selection.ts";
import { contextFor, inputSources, restrictionOf, restrictsClaims, type Loaded } from "./suppressions.ts";

export interface CleanupNote {
  note: string; path: string; whole: boolean; reason: "passages" | "unmapped text" | "unknown lineage";
  restricted: { line: number; text: string }[]; kept: { line: number; text: string }[];
  restricted_timeline: number[]; restricted_facts: string[];
  inputs?: string[]; asked_in?: string;
}
export interface CleanupPlan {
  input: string; latest_extract: string | null;
  notes: CleanupNote[];
  restore: { note: string; line: number; passage: string }[];
  tasks: { task: string; item: string | null; reason: "item no longer selected" | "unknown item" }[];
  documents: { note: string; sources: string[]; asked_in?: string }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export function itemInputs(item: Record<string, unknown>, input: string): string[] {
  return Array.isArray(item.inputs) ? item.inputs.map(String) : [input];
}

function askedElsewhere(notes: readonly Note[], input: string): Map<string, Map<string, string>> {
  const asked = new Map<string, Map<string, string>>();
  for (const proposal of notes) {
    const cleanup = proposal.attributes.cleanup;
    if (proposal.type !== "proposal" || proposal.attributes.status !== "pending" || !isRecord(cleanup) || cleanup.input === input || !Array.isArray(proposal.attributes.items)) continue;
    for (const item of proposal.attributes.items.filter(isRecord)) {
      if (item.kind === "restore") continue;
      const byInput = asked.get(String(item.ref)) ?? new Map<string, string>();
      for (const covered of itemInputs(item, String(cleanup.input))) byInput.set(covered, proposal.id);
      asked.set(String(item.ref), byInput);
    }
  }
  return asked;
}

function forgottenTogether(note: Note, context: Context, input: string, asked: ReadonlyMap<string, string> | undefined): string[] {
  const forgotten = forgottenInputs(context.suppressions.filter((entry) => entry.status === "active"));
  if (!forgotten.has(input)) return [input];
  return [input, ...[...forgotten].filter((other) => other !== input && asked?.has(other) !== true && restrictsClaims(restrictionOf(note, context, new Set([other]))))];
}

export function cleanupPlan(notes: readonly Note[], loaded: Loaded, input: string): CleanupPlan {
  const context = contextFor(notes, loaded);
  const sources = inputSources(notes, input);
  const latest = sources.filter((source) => source.attributes.extract === true && !sources.some((other) => other.attributes.replaces === source.id)).at(-1);
  const result: CleanupPlan = { input, latest_extract: latest?.id ?? null, notes: [], restore: [], tasks: [], documents: [] };
  const asked = askedElsewhere(notes, input);
  const chain = latest === undefined ? [] : chainOf(latest, notes);
  const chainIds = new Set([...chain, ...sources].map((source) => source.id));
  const latestPassages = new Set((Array.isArray(latest?.attributes.passages) ? (latest!.attributes.passages as { n: number; hash: string }[]) : []).map((entry) => `${entry.n}:${entry.hash}`));

  for (const note of notes) {
    if (note.type === "source" || note.type === "proposal" || note.type === "view" || note.attributes.lifecycle === "archived") continue;
    const cited = [...(Array.isArray(note.attributes.sources) ? note.attributes.sources : []), ...(typeof note.attributes.source === "string" ? [note.attributes.source] : [])].filter((value): value is string => typeof value === "string");
    const lineages = cited.map((id) => (context.sources.has(id) || !id.includes(":") ? lineageOf(id, context.sources) : id));
    const everyInput = restrictionOf(note, context);
    const inputs = restrictsClaims(restrictionOf(note, context, new Set([input]))) ? forgottenTogether(note, context, input, asked.get(note.id)) : [input];
    const restriction = restrictionOf(note, context, new Set(inputs));
    const askedIn = asked.get(note.id)?.get(input);
    const lines = note.body.split(/\r?\n/);
    const restricted: CleanupNote["restricted"] = [];
    const kept: CleanupNote["kept"] = [];
    lines.forEach((text, index) => {
      const refs = [...text.matchAll(PASSAGE_REF)];
      if (refs.length === 0) return;
      const statement = { line: index + 1, text: text.trim().slice(0, 200) };
      if (restriction.lines.has(index)) restricted.push(statement);
      else if (!everyInput.lines.has(index)) kept.push(statement);
      for (const ref of refs) if (lineageOf(ref[1]!, context.sources) === input && context.awaitingRestore?.has(`${input}|${String(latest?.attributes.transcript_hash)}|${ref[2]}`) && !context.restored?.has(`${input}|${String(latest?.attributes.transcript_hash)}|${ref[2]}|${note.id}`) && latestPassages.has(`${ref[2]}:${ref[3]}`)) result.restore.push({ note: note.id, line: index + 1, passage: `${ref[1]}#¶${ref[2]}:${ref[3]}` });
    });
    if (restrictsClaims(restriction)) {
      result.notes.push({ note: note.id, path: note.path, whole: restriction.whole, reason: restriction.whole ? (lineages.includes(null) ? "unknown lineage" : "unmapped text") : "passages", restricted, kept, restricted_timeline: [...restriction.timeline], restricted_facts: [...restriction.facts], ...(inputs.length > 1 ? { inputs } : {}), ...(askedIn === undefined ? {} : { asked_in: askedIn }) });
    }
    const independent = Array.isArray(note.attributes.lineage_cleared) && note.attributes.lineage_cleared.includes(input);
    if (note.type === "reference" && !independent && cited.some((id) => chainIds.has(id))) result.documents.push({ note: note.id, sources: cited.filter((id) => chainIds.has(id)), ...(askedIn === undefined ? {} : { asked_in: askedIn }) });
  }

  const selection = (Array.isArray(latest?.attributes.selection) ? latest!.attributes.selection : []) as { id: string; effective: string }[];
  const mapped = new Map<string, string>();
  for (const source of chain) {
    const items = source.attributes.task_items;
    if (items !== null && typeof items === "object") for (const [item, task] of Object.entries(items as Record<string, unknown>)) if (typeof task === "string") mapped.set(task, item);
  }
  for (const source of chain.length > 0 ? chain : sources) {
    for (const task of Array.isArray(source.attributes.tasks) ? source.attributes.tasks : []) {
      if (typeof task !== "string" || result.tasks.some((entry) => entry.task === task)) continue;
      const item = mapped.get(task) ?? null;
      if (item !== null && FOLLOW_UP.test(item)) continue;
      if (item === null) result.tasks.push({ task, item: null, reason: "unknown item" });
      else if (selection.find((entry) => entry.id === item)?.effective !== "use" || !(latest !== undefined && importedItems(latest.body).has(item))) result.tasks.push({ task, item, reason: "item no longer selected" });
    }
  }
  return result;
}
