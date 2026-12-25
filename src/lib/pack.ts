import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { packTexts } from "../text/access.ts";
import { dayMonthYear, monthRead } from "../text/dates.ts";
import { inLanguage, LANGUAGES, type Language } from "../text/language.ts";
import { viewTexts } from "../text/written.ts";
import { wholeKeyLayer } from "./answers.ts";
import type { Brain } from "./brain.ts";
import type { Warning } from "./command.ts";
import { BrainError } from "./errors.ts";
import type { KeyArea, KeyLayer, KeyNote, KeyPerson, KeyProject, KeyRule } from "./key-layer.ts";
import { scanText, type PrivateTerms, type ScanKind } from "./private-scan.ts";
import { estimateTokens, memoryLine, type PackMemory } from "./recall.ts";
import { optionShown, spaceLanguage } from "./space-names.ts";
import { oneLine } from "./structure.ts";
import { formatDate } from "./time.ts";

const FOLDER = "packs";
const DAY = "\u0000";
const OPENINGS = LANGUAGES.flatMap((language) => [packTexts.all[language].opening(DAY), packTexts.all[language].shortOpening(DAY)].map((line) => ({ language, start: line.slice(0, line.indexOf(DAY)) })));
const DATED_OPENING = new RegExp(`^(${OPENINGS.map(({ start }) => start).join("|")})(\\d{1,2}) ([A-Za-z][a-z]{2}) (\\d{4})(?=\\.)`, "m");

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

export interface PackContent { rules: KeyRule[]; memories: PackMemory[]; layer: KeyLayer; warnings: Warning[]; space?: string }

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
  const { data, warnings } = await wholeKeyLayer(brain, { folder: brain.root });
  return { ...data, warnings, space: spaceLanguage(brain.config) };
}

export function buildForms(destination: Destination, content: PackContent, day: string): BuiltForm[] {
  const { rules, memories, layer } = content;
  if ([rules, memories, layer.areas, layer.projects, layer.people].every((items) => items.length === 0)) return [];
  return DESTINATIONS[destination].forms.map((spec) => fitted(spec, spec.form === "full" ? fullSections(content) : shortSections(content), dayMonthYear(day)));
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
  const lines = [own(packTexts().title), BLANK, own(packTexts().opening(day))];
  for (const { heading, spaced, items } of sections) {
    const shown = items.filter((item) => taken.has(item));
    if (shown.length === 0) continue;
    lines.push(BLANK, own(heading));
    shown.forEach((item, index) => lines.push(...(spaced || index === 0 ? [BLANK] : []), ...item.lines));
  }
  return closing ? [...lines, BLANK, own(packTexts().leftOut)] : lines;
}

function shortLines(sections: readonly Section[], taken: ReadonlySet<Item>, day: string): Line[] {
  const lines = [own(packTexts().shortOpening(day))];
  for (const { heading, items } of sections) {
    const shown = items.filter((item) => taken.has(item));
    if (shown.length > 0) lines.push(own(heading), ...shown.flatMap((item) => item.lines));
  }
  return lines;
}

function fullSections({ rules, memories, layer, space = "en" }: PackContent): Section[] {
  const heading = packTexts().full;
  return [
    { heading: heading.rules, spaced: false, items: rules.map(ruleItem) },
    { heading: heading.memories, spaced: false, items: memories.map(memoryItem) },
    { heading: heading.areas, spaced: true, items: layer.areas.map((area) => ({ entry: entryOf("area", area), lines: described("area", area, []) })) },
    { heading: heading.projects, spaced: true, items: layer.projects.map((project) => ({ entry: entryOf("project", project), lines: described("project", project, projectLines(project, space)) })) },
    { heading: heading.people, spaced: false, items: layer.people.map(personItem) },
  ];
}

function shortSections({ rules, memories, layer }: PackContent): Section[] {
  const heading = packTexts().short;
  const busy = new Set(layer.projects.map((project) => project.area?.id));
  return [
    {
      heading: heading.projects, spaced: false,
      items: layer.projects.map((project) => ({ entry: entryOf("project", project), lines: [[plain("- "), named("project", project), ...(project.area === null ? [] : [plain(" ("), named("area", project.area), plain(")")])]] })),
    },
    { heading: heading.areas, spaced: false, items: layer.areas.filter((area) => !busy.has(area.id)).map((area) => ({ entry: entryOf("area", area), lines: [[plain("- "), named("area", area)]] })) },
    { heading: heading.memories, spaced: false, items: memories.map(memoryItem) },
    { heading: heading.rules, spaced: false, items: rules.map(ruleItem) },
    { heading: heading.people, spaced: false, items: layer.people.map((person) => ({ entry: entryOf("person", person), lines: [nameAndRole(person)] })) },
  ];
}

const plain = (text: string): Part => ({ text, origin: null });
const own = (text: string): Line => [plain(text)];
const BLANK = own("");
const from = (item: string, { id, path }: { id: string; path: string }, text: string): Part => ({ text: oneLine(text), origin: { item, id, path } });
const named = (item: string, note: KeyNote): Part => from(item, note, note.title);
const entryOf = (item: "area" | "project" | "person", { id, title }: KeyNote): LeftOutItem => ({ item, id, title });

const ruleItem = ({ rule, text }: KeyRule): Item => ({ entry: { item: "rule", rule }, lines: [[plain("- "), { text: oneLine(text), origin: { item: "rule", rule } }]] });
const memoryItem = (memory: PackMemory): Item => ({ entry: { item: "memory", id: memory.id }, lines: [[from("memory", { id: memory.id, path: memory.path ?? "" }, memoryLine(memory, packTexts().unsure))]] });
const nameAndRole = (person: KeyPerson): Part[] => [plain("- "), named("person", person), ...(person.role === null ? [] : [plain(" — "), from("person", person, person.role)])];

function personItem(person: KeyPerson): Item {
  const projects = person.projects.flatMap((project, index) => [plain(index === 0 ? " · " : "; "), named("project", project)]);
  return { entry: entryOf("person", person), lines: [[...nameAndRole(person), ...projects]] };
}

function described(item: "area" | "project", note: KeyArea, first: readonly Line[]): Line[] {
  const listed: Line[] = [
    ...first,
    ...note.decisions.map((decision) => [plain(packTexts().decision), from("decision", decision, decision.date), plain(": "), named("decision", decision), plain(" ("), from("decision", decision, assessmentSaid(decision.assessment)), plain(")")]),
    ...[false, true].flatMap((risk) => note.questions.filter((question) => question.risk === risk).map((question) => [plain(risk ? packTexts().openRisk : packTexts().openQuestion), named("question", question)])),
  ];
  return [
    [plain("### "), named(item, note)],
    ...(note.summary === "" ? [] : [BLANK, [from(item, note, note.summary)]]),
    ...(listed.length === 0 ? [] : [BLANK, ...listed]),
  ];
}

const assessmentSaid = (assessment: string): string => (viewTexts().assessment as Readonly<Record<string, string>>)[assessment] ?? assessment;

function projectLines(project: KeyProject, space: string): Line[] {
  const mine = (text: string) => from("project", project, text);
  const state = [project.status === null ? [] : [packTexts().status(optionShown(space, "projects", "Status", project.status))], project.priority === null ? [] : [packTexts().priority(optionShown(space, "projects", "Priority", project.priority))]].flat();
  return [
    ...(project.area === null ? [] : [[plain(packTexts().area), named("area", project.area)]]),
    ...(project.goal === null ? [] : [[plain(packTexts().goal), named("goal", project.goal)]]),
    ...(state.length === 0 ? [] : [[plain("- "), mine(state.join(" · "))]]),
    ...(project.ends === null ? [] : [[plain(packTexts().ends), mine(project.ends)]]),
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

export interface PackStatus { destination: Destination; made: string | null; old: boolean | null }

export async function packsOf(brain: Brain, now: Date): Promise<PackStatus[]> {
  const textOfFile = (path: string) => readFile(join(brain.root, path), "utf8").catch(() => null);
  const out: PackStatus[] = [];
  const contents = new Map<Language, Promise<PackContent | null>>();
  const contentIn = (written: Language) => {
    if (!contents.has(written)) contents.set(written, inLanguage(written, () => contentUnlessRefused(brain)));
    return contents.get(written)!;
  };
  for (const destination of Object.keys(DESTINATIONS) as Destination[]) {
    const files = await Promise.all(DESTINATIONS[destination].forms.map(({ path }) => textOfFile(path)));
    if (files[0] === null || files[0] === undefined) continue;
    const made = madeOn(files[0]);
    const written = languageWritten(files[0]);
    const current = await contentIn(written);
    const built = current === null ? null : inLanguage(written, () => buildForms(destination, current, made ?? formatDate(now)));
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

export const undated = (text: string): string => text.replace(/\r\n/g, "\n").replace(DATED_OPENING, "$1");

function languageWritten(text: string): Language {
  const start = DATED_OPENING.exec(text)?.[1];
  return OPENINGS.find((opening) => opening.start === start)?.language ?? "en";
}

function madeOn(text: string): string | null {
  const [, , day, month, year] = DATED_OPENING.exec(text) ?? [];
  const number = monthRead(month ?? "");
  if (number === undefined) return null;
  const iso = `${year}-${String(number).padStart(2, "0")}-${day!.padStart(2, "0")}`;
  const time = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(time.getTime()) || formatDate(time) !== iso ? null : iso;
}

export function packOldMessage({ destination, made }: PackStatus): string {
  return packTexts().old(DESTINATIONS[destination].app, made);
}
