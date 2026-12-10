import { existsSync } from "node:fs";
import { readFile, rmdir, unlink } from "node:fs/promises";
import { join } from "node:path";

import { keyLayer, listReach, openingPack } from "./answers.ts";
import type { Brain } from "./brain.ts";
import type { Warning } from "./command.ts";
import { BrainError } from "./errors.ts";
import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import type { KeyArea, KeyLayer, KeyNote, KeyPerson, KeyProject } from "./key-layer.ts";
import { scanText, type PrivateTerms, type ScanKind } from "./private-scan.ts";
import { estimateTokens, memoryLine, type PackMemory } from "./recall.ts";
import { MONTHS } from "./slots.ts";
import { oneLine } from "./structure.ts";
import { formatDate } from "./time.ts";

const FOLDER = "packs";
const DROP_FOLDER = "Drop folder:";
const LEFT_OUT_LINE = "Some of my context was left out of this file for its size.";
const DATED_OPENING = /^((?:From my brain|My work in short, from my brain) on )(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})(?=\.)/m;

export type Destination = "claude" | "chatgpt";
type FormName = "full" | "short";
interface FormSpec { form: FormName; path: string; limit: number; unit: "tokens" | "characters" }

export const DESTINATIONS: Readonly<Record<Destination, { app: string; forms: readonly FormSpec[] }>> = {
  claude: { app: "Claude", forms: [{ form: "full", path: `${FOLDER}/claude.md`, limit: 40_000, unit: "tokens" }] },
  chatgpt: {
    app: "ChatGPT",
    forms: [
      { form: "full", path: `${FOLDER}/chatgpt.md`, limit: 12_000, unit: "tokens" },
      { form: "short", path: `${FOLDER}/chatgpt-short.md`, limit: 1_500, unit: "characters" },
    ],
  },
};

interface Rule { rule: number; text: string }
export interface PackContent { rules: Rule[]; memories: PackMemory[]; layer: KeyLayer; warnings: Warning[] }

type Origin = { item: "rule"; rule: number } | { item: string; id: string; path: string };
interface Part { text: string; origin: Origin | null }
type Line = readonly Part[];

type LeftOutItem = { item: "rule"; rule: number } | { item: "memory"; id: string } | { item: "area" | "project" | "person"; id: string; title: string };
export type LeftOut = { form: FormName } & LeftOutItem;
interface Item { entry: LeftOutItem; lines: readonly Line[] }
interface Section { heading: string; spaced: boolean; items: readonly Item[] }

export interface BuiltForm extends FormSpec { text: string; lines: readonly Line[]; size: number; leftOut: LeftOut[] }
export type UnsafeItem = { kind: ScanKind } & Origin;

export async function readPackContent(brain: Brain): Promise<PackContent> {
  const caller = { folder: brain.root };
  const reach = await listReach(brain, caller, { toCarry: true });
  const opening = await openingPack(brain, caller, { budget: Infinity, toCarry: true });
  const layer = await keyLayer(brain, caller);
  return {
    rules: reach.data.rules.map((text, index) => ({ rule: index + 1, text })).filter(({ text }) => !text.startsWith(DROP_FOLDER)),
    memories: opening.data.memories.filter((memory) => memory.scope === "general"),
    layer: layer.data,
    warnings: layer.warnings,
  };
}

export function buildForms(destination: Destination, content: PackContent, day: string): BuiltForm[] {
  const { rules, memories, layer } = content;
  if ([rules, memories, layer.areas, layer.projects, layer.people].every((items) => items.length === 0)) return [];
  return DESTINATIONS[destination].forms.map((spec) => fitted(spec, spec.form === "full" ? fullSections(content) : shortSections(content), writtenDay(day)));
}

function fitted(spec: FormSpec, sections: readonly Section[], day: string): BuiltForm {
  const taken = new Set<Item>();
  const leftOut: LeftOut[] = [];
  const sizeOf = (text: string) => (spec.unit === "tokens" ? estimateTokens(text) : text.length);
  const render = (closing: boolean) => (spec.form === "full" ? fullLines(sections, taken, day, closing) : shortLines(sections, taken, day));
  for (const section of sections) {
    for (const item of section.items) {
      taken.add(item);
      if (sizeOf(textOf(render(true))) <= spec.limit) continue;
      taken.delete(item);
      leftOut.push({ form: spec.form, ...item.entry });
    }
  }
  const lines = render(leftOut.length > 0);
  const text = textOf(lines);
  return { ...spec, text, lines, size: sizeOf(text), leftOut };
}

const textOf = (lines: readonly Line[]): string => `${lines.map((line) => line.map((part) => part.text).join("")).join("\n")}\n`;

function fullLines(sections: readonly Section[], taken: ReadonlySet<Item>, day: string, closing: boolean): Line[] {
  const lines = [own("# My context"), BLANK, own(`From my brain on ${day}. This is a copy: my brain may have changed since.`)];
  for (const { heading, spaced, items } of sections) {
    const shown = items.filter((item) => taken.has(item));
    if (shown.length === 0) continue;
    lines.push(BLANK, own(heading));
    shown.forEach((item, index) => lines.push(...(spaced || index === 0 ? [BLANK] : []), ...item.lines));
  }
  return closing ? [...lines, BLANK, own(LEFT_OUT_LINE)] : lines;
}

function shortLines(sections: readonly Section[], taken: ReadonlySet<Item>, day: string): Line[] {
  const lines = [own(`My work in short, from my brain on ${day}.`)];
  for (const { heading, items } of sections) {
    const shown = items.filter((item) => taken.has(item));
    if (shown.length > 0) lines.push(own(heading), ...shown.flatMap((item) => item.lines));
  }
  return lines;
}

function fullSections({ rules, memories, layer }: PackContent): Section[] {
  return [
    { heading: "## My rules", spaced: false, items: rules.map(ruleItem) },
    { heading: "## What I asked my brain to remember", spaced: false, items: memories.map(memoryItem) },
    { heading: "## Areas", spaced: true, items: layer.areas.map((area) => ({ entry: entryOf("area", area), lines: described("area", area, []) })) },
    { heading: "## Active projects", spaced: true, items: layer.projects.map((project) => ({ entry: entryOf("project", project), lines: described("project", project, projectLines(project)) })) },
    { heading: "## People I work with now", spaced: false, items: layer.people.map(personItem) },
  ];
}

function shortSections({ rules, memories, layer }: PackContent): Section[] {
  const busy = new Set(layer.projects.map((project) => project.area?.id));
  return [
    {
      heading: "Active projects:", spaced: false,
      items: layer.projects.map((project) => ({ entry: entryOf("project", project), lines: [[plain("- "), named("project", project), ...(project.area === null ? [] : [plain(" ("), named("area", project.area), plain(")")])]] })),
    },
    { heading: "Areas with no active project:", spaced: false, items: layer.areas.filter((area) => !busy.has(area.id)).map((area) => ({ entry: entryOf("area", area), lines: [[plain("- "), named("area", area)]] })) },
    { heading: "Remember:", spaced: false, items: memories.map(memoryItem) },
    { heading: "My rules:", spaced: false, items: rules.map(ruleItem) },
    { heading: "People I work with now:", spaced: false, items: layer.people.map((person) => ({ entry: entryOf("person", person), lines: [nameAndRole(person)] })) },
  ];
}

const plain = (text: string): Part => ({ text, origin: null });
const own = (text: string): Line => [plain(text)];
const BLANK = own("");
const from = (item: string, { id, path }: { id: string; path: string }, text: string): Part => ({ text: oneLine(text), origin: { item, id, path } });
const named = (item: string, note: KeyNote): Part => from(item, note, note.title);
const entryOf = (item: "area" | "project" | "person", { id, title }: KeyNote): LeftOutItem => ({ item, id, title });

const ruleItem = ({ rule, text }: Rule): Item => ({ entry: { item: "rule", rule }, lines: [[plain("- "), { text: oneLine(text), origin: { item: "rule", rule } }]] });
const memoryItem = (memory: PackMemory): Item => ({ entry: { item: "memory", id: memory.id }, lines: [[from("memory", { id: memory.id, path: memory.path ?? "" }, memoryLine(memory))]] });
const nameAndRole = (person: KeyPerson): Part[] => [plain("- "), named("person", person), ...(person.role === null ? [] : [plain(" — "), from("person", person, person.role)])];

function personItem(person: KeyPerson): Item {
  const projects = person.projects.flatMap((project, index) => [plain(index === 0 ? " · " : "; "), named("project", project)]);
  return { entry: entryOf("person", person), lines: [[...nameAndRole(person), ...projects]] };
}

function described(item: "area" | "project", note: KeyArea, first: readonly Line[]): Line[] {
  const listed: Line[] = [
    ...first,
    ...note.decisions.map((decision) => [plain("- Decision "), from("decision", decision, decision.date), plain(": "), named("decision", decision), plain(" ("), from("decision", decision, decision.assessment), plain(")")]),
    ...[false, true].flatMap((risk) => note.questions.filter((question) => question.risk === risk).map((question) => [plain(risk ? "- Open risk: " : "- Open question: "), named("question", question)])),
  ];
  return [
    [plain("### "), named(item, note)],
    ...(note.summary === "" ? [] : [BLANK, [from(item, note, note.summary)]]),
    ...(listed.length === 0 ? [] : [BLANK, ...listed]),
  ];
}

function projectLines(project: KeyProject): Line[] {
  const mine = (text: string) => from("project", project, text);
  const state = [project.status === null ? [] : [`Status: ${project.status}`], project.priority === null ? [] : [`Priority: ${project.priority}`]].flat();
  return [
    ...(project.area === null ? [] : [[plain("- Area: "), named("area", project.area)]]),
    ...(project.goal === null ? [] : [[plain("- Goal: "), named("goal", project.goal)]]),
    ...(state.length === 0 ? [] : [[plain("- "), mine(state.join(" · "))]]),
    ...(project.ends === null ? [] : [[plain("- Ends: "), mine(project.ends)]]),
    ...project.facts.map(({ key, value }) => [plain("- "), mine(key), plain(": "), typeof value === "string" ? mine(value) : named("person", value)]),
  ];
}

export function unsafeItems(forms: readonly BuiltForm[], terms: PrivateTerms): UnsafeItem[] {
  const found = new Map<string, UnsafeItem>();
  for (const { text, lines } of forms) {
    for (const { line, kind } of scanText(text, terms, [])) {
      const parts = lines[line - 1]!.filter((part) => part.origin !== null);
      const holding = parts.filter((part) => scanText(part.text, terms, []).some((hit) => hit.kind === kind));
      for (const { origin } of holding.length > 0 ? holding : parts) {
        const unsafe = { kind, ...origin! };
        found.set(JSON.stringify(unsafe), unsafe);
      }
    }
  }
  return [...found.values()];
}

export async function writePack(root: string, forms: readonly BuiltForm[]): Promise<void> {
  const isNew = !existsSync(join(root, FOLDER));
  const earlier = await Promise.all(forms.map(({ path }) => bytesIfAny(join(root, path))));
  await ensureDirectory(root, FOLDER);
  let written = 0;
  try {
    for (const { path, text } of forms) {
      await atomicWriteFile(root, path, text);
      written += 1;
    }
  } catch (error) {
    for (const [index, { path }] of forms.slice(0, written).entries()) {
      const bytes = earlier[index]!;
      if (bytes === null) await unlink(join(root, path)).catch(() => undefined);
      else await atomicWriteFile(root, path, bytes).catch(() => undefined);
    }
    if (isNew) await rmdir(join(root, FOLDER)).catch(() => undefined);
    throw error;
  }
}

async function bytesIfAny(path: string): Promise<Buffer | null> {
  try {
    return await readFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export interface PackStatus { destination: Destination; made: string | null; old: boolean | null }

export async function packsOf(brain: Brain, now: Date): Promise<PackStatus[]> {
  const textOfFile = (path: string) => readFile(join(brain.root, path), "utf8").catch(() => null);
  const out: PackStatus[] = [];
  let content: Promise<PackContent | null> | undefined;
  for (const destination of Object.keys(DESTINATIONS) as Destination[]) {
    const files = await Promise.all(DESTINATIONS[destination].forms.map(({ path }) => textOfFile(path)));
    if (files[0] === null || files[0] === undefined) continue;
    const made = madeOn(files[0]);
    const current = await (content ??= contentUnlessRefused(brain));
    const built = current === null ? null : buildForms(destination, current, made ?? formatDate(now));
    out.push({ destination, made, old: built === null ? null : files.some((file, index) => file !== null && undated(file) !== undated(built[index]?.text ?? "")) });
  }
  return out;
}

async function contentUnlessRefused(brain: Brain): Promise<PackContent | null> {
  try {
    return await readPackContent(brain);
  } catch (error) {
    if (error instanceof BrainError) return null;
    throw error;
  }
}

const undated = (text: string): string => text.replace(/\r\n/g, "\n").replace(DATED_OPENING, "$1");

function madeOn(text: string): string | null {
  const [, , day, month, year] = DATED_OPENING.exec(text) ?? [];
  const index = MONTHS.indexOf(month ?? "");
  if (index === -1) return null;
  const iso = `${year}-${String(index + 1).padStart(2, "0")}-${day!.padStart(2, "0")}`;
  const time = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(time.getTime()) || formatDate(time) !== iso ? null : iso;
}

function dayAndMonth(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`;
}

const writtenDay = (iso: string): string => `${dayAndMonth(iso)} ${iso.slice(0, 4)}`;

export function packOldMessage({ destination, made }: PackStatus): string {
  const { app } = DESTINATIONS[destination];
  return `Your context pack for ${app}${made === null ? "" : `, made on ${dayAndMonth(made)},`} is older than what your brain holds now: say "make my context pack for ${app}".`;
}
