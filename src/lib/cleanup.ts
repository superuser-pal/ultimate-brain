import { forgottenInputs, lineageOf, type Context } from "./eligibility.ts";
import { chainOf, FOLLOW_UP } from "./extract.ts";
import type { Note } from "./notes.ts";
import { importedItems, PASSAGE_REF } from "./selection.ts";
import { contextFor, inputSources, restrictionOf, restrictsClaims, type Loaded } from "./suppressions.ts";

export interface CleanupNote {
  note: string; path: string; whole: boolean; reason: "passages" | "unmapped text" | "unknown lineage";
  restricted: { line: number; text: string }[]; kept: { line: number; text: string }[];
  restricted_timeline: number[]; restricted_facts: string[];
  inputs?: string[]; asked_in?: string; turned_down?: string;
}
export interface CleanupPlan {
  input: string; latest_extract: string | null;
  notes: CleanupNote[];
  restore: { note: string; line: number; passage: string; turned_down?: string }[];
  tasks: { task: string; item: string | null; reason: "item no longer selected" | "unknown item" }[];
  documents: { note: string; sources: string[]; asked_in?: string; turned_down?: string }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export function itemInputs(item: Record<string, unknown>, input: string): string[] {
  return Array.isArray(item.inputs) ? item.inputs.map(String) : [input];
}

type InputsByNote = Map<string, Map<string, string>>;
interface Asked { elsewhere: InputsByNote; turnedDown: InputsByNote; own: Map<string, string[]>; refused: Map<string, string>; restores: Map<string, string> }

function record(into: InputsByNote, item: Record<string, unknown>, input: string, proposal: string): void {
  const byInput = into.get(String(item.ref)) ?? new Map<string, string>();
  for (const covered of itemInputs(item, input)) byInput.set(covered, proposal);
  into.set(String(item.ref), byInput);
}

function askedBefore(notes: readonly Note[], input: string, version: unknown): Asked {
  const asked: Asked = { elsewhere: new Map(), turnedDown: new Map(), own: new Map(), refused: new Map(), restores: new Map() };
  for (const { id, type, attributes: a } of notes) {
    if (type !== "proposal" || !isRecord(a.cleanup) || !Array.isArray(a.items)) continue;
    const about = String(a.cleanup.input);
    const earlierVersion = about === input && a.cleanup.version !== version;
    if (earlierVersion && a.status !== "pending") continue;
    const refused = a.status === "closed" && isRecord(a.decision) && a.decision.action === "reject";
    if (refused) asked.refused.set(about, id);
    const rejected = new Set((Array.isArray(a.item_decisions) ? a.item_decisions : []).filter(isRecord).filter((entry) => entry.decision === "reject").map((entry) => entry.item_id));
    for (const item of a.items.filter(isRecord)) {
      if (item.kind === "restore") { if (about === input && (refused || rejected.has(item.item_id))) asked.restores.set(`${String(item.ref)}:${String(item.n)}`, id); }
      else if (refused || rejected.has(item.item_id)) record(asked.turnedDown, item, about, id);
      else if (a.status === "pending" && about === input) asked.own.set(String(item.ref), itemInputs(item, about));
      else if (a.status === "pending") record(asked.elsewhere, item, about, id);
    }
  }
  return asked;
}

function forgottenTogether(note: Note, context: Context, input: string, asked: Asked): string[] {
  const written = asked.own.get(note.id);
  if (written !== undefined) return written;
  const forgotten = forgottenInputs(context.suppressions.filter((entry) => entry.status === "active"));
  if (!forgotten.has(input)) return [input];
  const askedOrRefused = (other: string): boolean => asked.refused.has(other) || asked.elsewhere.get(note.id)?.has(other) === true || asked.turnedDown.get(note.id)?.has(other) === true;
  return [input, ...[...forgotten].filter((other) => other !== input && !askedOrRefused(other) && restrictsClaims(restrictionOf(note, context, new Set([other]))))];
}

export function cleanupPlan(notes: readonly Note[], loaded: Loaded, input: string): CleanupPlan {
  const context = contextFor(notes, loaded);
  const sources = inputSources(notes, input);
  const latest = sources.filter((source) => source.attributes.extract === true && !sources.some((other) => other.attributes.replaces === source.id)).at(-1);
  const result: CleanupPlan = { input, latest_extract: latest?.id ?? null, notes: [], restore: [], tasks: [], documents: [] };
  const asked = askedBefore(notes, input, latest?.attributes.extract_version);
  const chain = latest === undefined ? [] : chainOf(latest, notes);
  const chainIds = new Set([...chain, ...sources].map((source) => source.id));
  const latestPassages = new Set((Array.isArray(latest?.attributes.passages) ? (latest!.attributes.passages as { n: number; hash: string }[]) : []).map((entry) => `${entry.n}:${entry.hash}`));

  for (const note of notes) {
    if (note.type === "source" || note.type === "proposal" || note.type === "view" || note.attributes.lifecycle === "archived") continue;
    const cited = [...(Array.isArray(note.attributes.sources) ? note.attributes.sources : []), ...(typeof note.attributes.source === "string" ? [note.attributes.source] : [])].filter((value): value is string => typeof value === "string");
    const lineages = cited.map((id) => (context.sources.has(id) || !id.includes(":") ? lineageOf(id, context.sources) : id));
    const everyInput = restrictionOf(note, context);
    const inputs = restrictsClaims(restrictionOf(note, context, new Set([input]))) ? forgottenTogether(note, context, input, asked) : [input];
    const restriction = restrictionOf(note, context, new Set(inputs));
    const askedIn = asked.elsewhere.get(note.id)?.get(input);
    const turnedDown = asked.refused.get(input) ?? asked.turnedDown.get(note.id)?.get(input);
    const said = { ...(askedIn === undefined ? {} : { asked_in: askedIn }), ...(turnedDown === undefined ? {} : { turned_down: turnedDown }) };
    const lines = note.body.split(/\r?\n/);
    const restricted: CleanupNote["restricted"] = [];
    const kept: CleanupNote["kept"] = [];
    lines.forEach((text, index) => {
      const refs = [...text.matchAll(PASSAGE_REF)];
      if (refs.length === 0) return;
      const statement = { line: index + 1, text: text.trim().slice(0, 200) };
      if (restriction.lines.has(index)) restricted.push(statement);
      else if (!everyInput.lines.has(index)) kept.push(statement);
      for (const ref of refs) if (lineageOf(ref[1]!, context.sources) === input && context.awaitingRestore?.has(`${input}|${String(latest?.attributes.transcript_hash)}|${ref[2]}`) && !context.restored?.has(`${input}|${String(latest?.attributes.transcript_hash)}|${ref[2]}|${note.id}`) && latestPassages.has(`${ref[2]}:${ref[3]}`)) {
        const no = asked.refused.get(input) ?? asked.restores.get(`${note.id}:${ref[2]}`);
        result.restore.push({ note: note.id, line: index + 1, passage: `${ref[1]}#¶${ref[2]}:${ref[3]}`, ...(no === undefined ? {} : { turned_down: no }) });
      }
    });
    if (restrictsClaims(restriction)) {
      result.notes.push({ note: note.id, path: note.path, whole: restriction.whole, reason: restriction.whole ? (lineages.includes(null) ? "unknown lineage" : "unmapped text") : "passages", restricted, kept, restricted_timeline: [...restriction.timeline], restricted_facts: [...restriction.facts], ...(inputs.length > 1 ? { inputs } : {}), ...said });
    }
    const independent = Array.isArray(note.attributes.lineage_cleared) && note.attributes.lineage_cleared.includes(input);
    if (note.type === "reference" && !independent && cited.some((id) => chainIds.has(id))) result.documents.push({ note: note.id, sources: cited.filter((id) => chainIds.has(id)), ...said });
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
