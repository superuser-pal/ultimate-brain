import { createHash } from "node:crypto";

import { staysEnglish, type Language } from "../text/language.ts";
import { NEAR_SELECTION, NOTICE_AS_EDITED, NOTICE_OPENING } from "../text/minutes.ts";
import { MINUTES, MINUTES_PREFIXES, readPattern, SCOPE, SELECTION, wordRead } from "../text/words.ts";

export type Selection = "use" | "meeting only";
export type SelectionCode = "SELECTION_UNREADABLE" | "SELECTION_UNMAPPABLE" | "DEPENDS_ON_EXCLUDED" | "UNNUMBERED_LINE"
  | "NO_QUOTE_ENTRY" | "ORPHAN_QUOTE_ENTRY" | "DUPLICATE_FOLLOW_UP";
const EXCLUDED = staysEnglish("meeting only") as Extract<Selection, "meeting only">;
const NOT_BLOCKERS: ReadonlySet<SelectionCode> = new Set(["DEPENDS_ON_EXCLUDED", "NO_QUOTE_ENTRY", "ORPHAN_QUOTE_ENTRY", "DUPLICATE_FOLLOW_UP"]);

export interface Subject { id: string; title: string; selection: Selection; raw: string | null }
export interface Item {
  id: string; subject: string | null; explicit: Selection | null; waiting_on: boolean;
  text: string; anchors: string[]; unread?: string; depends_on: string[]; line: string;
}
export interface Problem { code: SelectionCode; id: string | null; reason: string; with?: string[] }
export interface Unnumbered { subject: string | null; text: string }
export interface Quick {
  subject: string | null; id: string | null; text: string; done: boolean;
  follow_up?: string | null; task?: boolean; recorded?: string | null;
}
export interface Scope { item: string | null; done_when: string | null; due: string | null; project: string | null; notes: string | null; problems: string[] }
export interface Summary {
  subjects: Subject[]; items: Item[]; problems: Problem[]; lines: string[]; unnumbered: Unnumbered[]; quick: Quick[]; quickItems: Item[]; scopes: Scope[];
  shape?: "lean"; readable?: LeanItem[]; orphans?: Item[];
  untagged_todos?: string[];
}
export interface LeanItem {
  id: string; subject: string | null; place: "tasks" | "subject"; prefix: "decided" | "open" | "concern" | "waiting_on" | "idea" | null;
  name: string | null; track: boolean; text: string; anchors: string[]; depends_on: string[];
}
export interface Paragraph { n: number; text: string; raw: string; hash: string }

export const SUBJECT = /^(?:#{1,6}\s*)?\[(s\d+)\]\s*(.*)$/;
export const ITEM = /^(?:[-*+]\s+|\d+[.)]\s+)?(?:\[[ xX]\]\s+)?\[(s\d+\.i\d+)\]\s*(.*)$/;
export const TODO = /^(?:[-*+]|\d+[.)])\s+\[([ xX])\](?:\s+(.*))?$/;
export const TICKED = /^(?:[-*+]|\d+[.)])\s+\[[xX]\]/;
export const LIST = /^(?:[-*+]|\d+[.)])\s+/;
export const QUICK = staysEnglish(`(?:quick follow[- ]?ups|${readPattern(MINUTES.quick_follow_ups)})`);
const QUICK_GROUP = new RegExp(`^${QUICK}`, "i");
const GROUP = new RegExp(staysEnglish(`^#{0,6}\\s*(${QUICK}|tasks|my actions)\\s*(?:\\([^)]*\\))?\\s*:?$`), "i");
export const SECTION = /^#{0,6}\s*(highlights|decisions|other commitments|open questions|concerns raised|attendees|projects|commitments|ideas to explore)\s*(?:\([^)]*\))?\s*:?$/i;
const { scope: SCOPE_TITLE, ...SCOPE_FIELDS } = SCOPE;
const SCOPE_SUMMARY = new RegExp(`^${readPattern(SCOPE_TITLE)}$`, "i");
export const SCOPE_FIELD = new RegExp(`^(?:[-*+]\\s+)?[*_]*(${readPattern(...Object.values(SCOPE_FIELDS))})[*_]*\\s*:[*_]*\\s*(.*)$`, "i");
const ABSENT = /^(?:none|n\/a|-|—)?$/i;
export const SELECTION_LABEL = readPattern(SELECTION.selection);
export const SELECTION_LINE = new RegExp(`^(?:[-*+]\\s+)?${SELECTION_LABEL}\\s*:\\s*(.*)$`, "i");
export const QUOTE = /[“"]([^“”"]+)[”"]|«([^«»]+)»|„([^„“”"]+)[“”"]|‹([^‹›]+)›/g;
export const DEPENDS = new RegExp(`\\(\\s*${readPattern(SELECTION.depends_on)}\\s+((?:\\[[^\\]]+\\](?:\\s*,\\s*)?)+)\\s*\\)\\s*$`, "i");
export const TRACK = new RegExp(`^${readPattern(MINUTES_PREFIXES.track).replaceAll(": ", "\\s*:\\s*")}\\s*[—–-]\\s*`, "i");
export const CONTROL = readPattern(SELECTION.meeting_only, SELECTION.use_in_brain);
export const TOKEN = new RegExp(`^(${CONTROL})\\s*:\\s*`, "i");

export function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function passageHash(text: string): string {
  return sha(normalize(text)).slice(0, 8);
}

export function importedItems(body: string): Set<string> {
  return new Set([...body.matchAll(/<!-- passage ¶\d+ item ([^>]*?)\s*-->/g)].flatMap((match) => (match[1] ?? "").split(",").map((id) => id.trim()).filter((id) => id !== "")));
}

export function extractPassages(body: string): { n: number; text: string }[] {
  const parts = body.split(/<!-- passage ¶(\d+) item [^>]*-->\n/);
  const result: { n: number; text: string }[] = [];
  for (let index = 1; index < parts.length; index += 2) result.push({ n: Number(parts[index]), text: normalize(parts[index + 1] ?? "") });
  return result;
}

export const PASSAGE_REF = /\^\[(src-[0-9a-z]{8})#¶(\d+):([0-9a-f]{8})\]/g;

function sha(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

const USE_IN_BRAIN = new RegExp(`^${readPattern(SELECTION.use_in_brain)}$`, "i");
const MEETING_ONLY = new RegExp(`^${readPattern(SELECTION.meeting_only)}$`, "i");

const QUOTED_VALUE = /^(?:“([^“”"]+)”|"([^“”"]+)"|«([^«»]+)»)$/;

export function selectionOf(raw: string): Selection | null {
  const written = normalize(raw.replace(/[*_`]/g, ""));
  const value = normalize(QUOTED_VALUE.exec(written)?.slice(1).find((inner) => inner !== undefined) ?? written);
  return USE_IN_BRAIN.test(value) ? "use" : MEETING_ONLY.test(value) ? EXCLUDED : null;
}

const TOKENS = [SELECTION.meeting_only.en, SELECTION.use_in_brain.en].map((token) => token.toLowerCase());
const NOTICE_TEXT = /all\s+subjects\s+included\s+unless\s+marked\s+[«"“]?meeting\s+only\.?[»"”]?\.?(?:\s*(?:mark|set)\s+[«"“]?(?:reviewed|ready)[»"”]?(?:\s*\(\s*inbox:\s*ready\s*\))?\s+to\s+confirm\.?|\s*(?=\n|<|$))/gi;
const SPANISH_NOTICE = new RegExp(NOTICE_AS_EDITED, "gi");
const LEAD = /^[\s[({"'“”‘’«»„‹›*_>•–—-]+/;
const PHRASE_START = /^(?:meeting[\s-]*only|use[\s-]+in[\s-]+(?:the[\s-]+)?brain)/i;
const PHRASE_BRACKETED = /[[({][^\])}]*(?:meeting[\s-]*only|use[\s-]+in[\s-]+(?:the[\s-]+)?brain)[^\])}]*[\])}]/i;

const folded = (text: string): string => text.normalize("NFKD").replace(/[\p{M}*`~]/gu, "").replace(/[\s_-]+/g, " ").replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "").toLowerCase();
const near = (text: string, words: readonly string[], most: number): boolean => words.some((word) => Math.abs(word.length - text.length) <= most && distance(text, word) <= most);
const SPANISH_TOKENS = [SELECTION.meeting_only.es, SELECTION.use_in_brain.es].map(folded);
const joined = (text: string): string => folded(text).replace(/[^\p{L}]/gu, "");
const [MEETING_WORD, ...REST_OF_MEETING_ONLY] = folded(SELECTION.meeting_only.es).split(" ");
const PHRASES = [...[SELECTION.meeting_only, SELECTION.use_in_brain].flatMap(({ en, es }) => [en, es]), `${MEETING_WORD} ${REST_OF_MEETING_ONLY.at(-1)}`].map(joined);
const ORDINARY = new Set(["meetingsonly", "meltingonly"]);
const LONGEST_PHRASE = 5;
const SELECTION_LABELS = [SELECTION.selection.en, SELECTION.selection.es].map(folded);
const SPANISH_PHRASE = new RegExp(`(?<!\\p{L})${NEAR_SELECTION.phrase}(?!\\p{L})`, "u");
const SPANISH_PHRASE_START = new RegExp(`^${NEAR_SELECTION.phrase}(?!\\p{L})`, "u");
const SPANISH_WHOLE_PART = new RegExp(`^(?:${NEAR_SELECTION.phrase}|${NEAR_SELECTION.other_words})$`, "u");
const SPANISH_LABEL = new RegExp(`(?<!\\p{L})(?:${NEAR_SELECTION.label})(?!\\p{L})`, "iu");
const ORDINARY_SELECTION = new RegExp(`^${NEAR_SELECTION.ordinary_after_selection}(?: |$)`);
const NEAR_DEPENDS = new RegExp(`\\(\\s*${NEAR_SELECTION.depends}(?!\\p{L})[^)]*(?<!\\p{L})s\\d`, "iu");
const BETWEEN_PARTS = /[:;=|()[\]{}—–.!?]|\s-\s/;
const PART_ENDS = /[:;=|()[\]{}—–.!?,/]|\s-\s/;
const ANY_QUOTE = "(?:(?!['‘’‚‛])[\\p{Quotation_Mark}\\p{Pi}\\p{Pf}❛-❠❮❯〈〉《》⟨⟩⟪⟫״〃ʺˮ]|(?<=^|\\s)\u030b|<<|>>|′′|'')";
const QUOTE_MARKS = new RegExp(`(?:${ANY_QUOTE}|['‘’‚‛\`´]|(?<=^|\\s)\u0301)+`, "u");
const UNREAD_MARK = new RegExp(ANY_QUOTE, "u");
const NESTED_STRAIGHT = /“[^“”]*"[^“”]*”/;
const SINGLE_BESIDE_A_QUOTE = /\|[\s,;.]*(?:(?:y|e|and|&)\s+)?['‘’‚‛`´\u0301]\S|(?:^|[\s(,;])['‘‚‛`\u0301][^|]*['’`´\u0301][\s,;.]*\|/;
const CLOSING_BRACKETS = /(?:\s*[[({][^\])}]*[\])}][\s.,;:!?]*)+$/;
const IN_BRACKETS = /[[({]([^\])}]*)[\])}]/g;

function oneSlipFromAControl(words: readonly string[]): boolean {
  const written = joined(words.join(" "));
  return near(written, PHRASES, 1) && !ORDINARY.has(written);
}

const wordCounts = Array.from({ length: LONGEST_PHRASE }, (_, index) => index + 1);
function startsWithControl(text: string): boolean {
  const words = folded(text).split(" ");
  return wordCounts.some((count) => oneSlipFromAControl(words.slice(0, count)));
}
function endsWithControl(text: string): boolean {
  const words = folded(text).split(" ");
  return wordCounts.some((count) => oneSlipFromAControl(words.slice(-count)));
}

function startsNearSpanishToken(text: string): boolean {
  const words = text.split(" ");
  return SPANISH_PHRASE_START.test(text) || words.slice(0, 5).some((_, index) => near(words.slice(0, index + 1).join(" "), SPANISH_TOKENS, 2));
}

export function nearSelectionLine(text: string): boolean {
  const [label = "", ...rest] = folded(text.replace(/[:=—–]/g, " ")).split(" ");
  const value = folded(rest.join(" "));
  return near(label, SELECTION_LABELS, 2) && (startsWithControl(value) || startsNearSpanishToken(value) || near(value, TOKENS, 3) || TOKENS.some((token) => value.startsWith(token)));
}

const AFTER_THE_LAST_QUOTE = /(?:“[^“”"]+[”"]|"[^“”"]+"|«[^«»]+»)[^\p{Quotation_Mark}\p{Pi}\p{Pf}❛-❠❮❯〈〉《》⟨⟩⟪⟫״〃ʺˮ`´<>]*$/u;

function isControl(part: string): boolean {
  const label = folded(part.split(/[:—–]|\s-\s/)[0] ?? "");
  return oneSlipFromAControl([label]) || near(label, TOKENS, 2) || near(label, SPANISH_TOKENS, 2) || SPANISH_WHOLE_PART.test(label) || nearSelectionLine(part);
}

export function quotesControl(text: string): boolean {
  const parts = text.split(QUOTE_MARKS);
  return parts.length > 1 && parts.some(isControl);
}

export function controlInMarks(text: string): boolean {
  const parts = text.split(QUOTE_MARKS).slice(1);
  if (AFTER_THE_LAST_QUOTE.test(text)) parts.pop();
  return parts.some(isControl);
}

export function endsInControl(text: string): boolean {
  return withoutQuotes(text).split(PART_ENDS).some((part) => endsWithControl(part) || endsLoosely(part));
}

const LOOSE_ENDING = new RegExp(`(?<!\\p{L})${NEAR_SELECTION.phrase}$`, "u");
const endsLoosely = (text: string): boolean => LOOSE_ENDING.test(folded(text));

const SPANISH_LAST_WORDS = SPANISH_TOKENS.map((token) => token.split(" ").at(-1)!);
const languageOf = (text: string): Language => (folded(text).split(/[^\p{L}]+/u).some((word) => near(word, SPANISH_LAST_WORDS, 2)) ? "es" : "en");
const TOGGLE = MINUTES.for_the_brain;

export function markedOnItem(line: string, id: string, lean: boolean): string {
  const only = SELECTION.meeting_only[languageOf(line)];
  return staysEnglish(`a control in quotation marks is not read: ${line.slice(0, 80)} — write ${lean ? `${only}: [${id}] "…" in the ${TOGGLE.en} toggle` : `[${id}] ${only}: …`}, with no quotation marks around the words`);
}

export function titleControl(line: string, id: string, lean: boolean): string {
  const language = languageOf(line);
  const choice = `${SELECTION.selection[language]}: ${SELECTION.meeting_only[language]}`;
  return staysEnglish(`a selection token in a subject title is not a control: ${line.slice(0, 80)} — to leave the subject out, write ${lean ? `[${id}] ${choice} in the ${TOGGLE[language]} toggle` : `${choice} on the line under it`}; to keep it, take those words out of the title`);
}

const INSTRUCTION = new RegExp(`((?:[^\\s]+\\s+){6,}(?:${SELECTION_LABEL}):\\s*)(?:${CONTROL})\\.(?=\\s+\\p{L})`, "giu");
const separateParts = (text: string): string[] => text.replace(INSTRUCTION, "$1").split(BETWEEN_PARTS).map(folded);

export function holdsControl(text: string): boolean {
  const body = folded(text);
  if (quotesControl(text) || (!ID_IN_LINE.test(text) && (startsWithControl(text) || endsWithControl(text.replace(CLOSING_BRACKETS, "")) || endsLoosely(text.replace(CLOSING_BRACKETS, ""))))) return true;
  if (startsNearSpanishToken(body) || nearSelectionLine(text) || PHRASE_START.test(text.replace(/^[^\p{L}\p{N}]+/u, ""))) return true;
  if (!ID_IN_LINE.test(text) && separateParts(text).includes(TOKENS[0]!)) return true;
  if (body.startsWith(NOTICE_OPENING) && SPANISH_PHRASE.test(body)) return true;
  if ([...text.matchAll(IN_BRACKETS)].some((match) => SPANISH_PHRASE.test(folded(match[1] ?? "")))) return true;
  if (separateParts(text).some((part) => near(part, SPANISH_TOKENS, 3) || SPANISH_WHOLE_PART.test(part))) return true;
  const [label, ...rest] = body.split(/[^\p{L}]+/u);
  return label === folded(SELECTION.selection.es) && (!ORDINARY_SELECTION.test(rest.join(" ")) || SPANISH_PHRASE.test(body));
}

export const withoutQuotes = (text: string): string => text.replace(QUOTE, " | ");
export const anchorsOf = (text: string): string[] => [...text.matchAll(QUOTE)].map((match) => normalize(match.slice(1).find((inner) => inner !== undefined) ?? ""));

export function nearDependsOn(text: string): boolean {
  const unmarked = text.split(QUOTE_MARKS).join("").trim();
  return NEAR_DEPENDS.test(withoutQuotes(text)) || NEAR_DEPENDS.test(unmarked) || DEPENDS.test(unmarked);
}

export function unreadQuote(text: string, line: string): { unread?: string } {
  const outside = withoutQuotes(text.replaceAll("|", " "));
  const cut = [...text.matchAll(QUOTE)].some((match) => match[1] !== undefined && /^\s/.test(match[1]) !== /\s$/.test(match[1]));
  return cut || UNREAD_MARK.test(outside) || NESTED_STRAIGHT.test(text) || SINGLE_BESIDE_A_QUOTE.test(outside) ? { unread: normalize(line) } : {};
}

export function controlLike(text: string): boolean {
  const body = text.replace(LEAD, "");
  return PHRASE_START.test(body) || PHRASE_BRACKETED.test(text) || /^selection\b/i.test(body) || holdsControl(text);
}

export function mixedScript(text: string): boolean {
  return text.replace(QUOTE, " ").split(/\s+/).slice(0, 8).some((word) => /\p{Script=Latin}/u.test(word) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(word));
}
export const ID_IN_LINE = /\[s\d+(?:\.i\d+)?\]/i;
const TOKEN_WORDS = /\b(meeting|brain|only|private|confidential|exclude|excluded|secret|skip)\b/i;

function distance(left: string, right: string): number {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  let twoBack: number[] = [];
  for (let i = 1; i <= left.length; i += 1) {
    const before = [...row];
    let diagonal = row[0]!; row[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const above = row[j]!;
      const swapped = i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1] ? twoBack[j - 2]! + 1 : Infinity;
      row[j] = Math.min(above + 1, row[j - 1]! + 1, diagonal + (left[i - 1] === right[j - 1] ? 0 : 1), swapped);
      diagonal = above;
    }
    twoBack = before;
  }
  return row[right.length]!;
}

function looksLikeSpanishToken(rest: string): boolean {
  const label = /^([^:]{2,45}?)\s*:/.exec(rest.normalize("NFC").replace(/[*`~]/g, "").replace(/[\s_-]+/g, " "))?.[1];
  return label !== undefined && (SPANISH_LABEL.test(label) || near(folded(label), SPANISH_TOKENS, 3));
}

export function looksLikeToken(rest: string): boolean {
  if (looksLikeSpanishToken(rest)) return true;
  const prefix = /^([A-Za-z][A-Za-z _-]{1,30}?)\s*:/.exec(rest);
  if (prefix === null || /^track\b/i.test(prefix[1]!)) return false;
  const word = normalize(prefix[1]!.replace(/[-_]/g, " ")).toLowerCase();
  return TOKEN_WORDS.test(word) || TOKENS.some((token) => distance(word, token) <= 3);
}

const ESCAPE = /\\([!-/:-@[-`{-~])/g;

export function summaryLines(markdown: string): string[] {
  return markdown.normalize("NFKC").replace(/[\p{Cf}\u00ad]/gu, "").replace(ESCAPE, "$1").replace(NOTICE_TEXT, "").replace(SPANISH_NOTICE, "\n").replace(/&gt;/g, ">").replace(/&lt;/g, "<")
    .replace(/<details>/gi, "\n<details>\n").replace(/<\/details>/gi, "\n</details>\n").replace(/<\/summary>/gi, "</summary>\n").split("\n");
}

export function foldLine(rawLine: string): string | null {
  const line = normalize(rawLine.replace(/\*\*/g, "")).replace(/^(?:>\s*)+/, "").replace(/^[_*]+(?=\S)|(?<=\S)[_*]+$/g, "").trim();
  return line === "" || /^[^\p{L}\p{N}\[]*$/u.test(line) ? null : line;
}

export interface ToggleContext {
  lastItem: string | null; quick: boolean; subject: string | null;
  ends: (line: string) => boolean;
  endsUnclosed: (line: string, bare: string) => boolean;
  isItem: (line: string) => boolean;
}

export class ScopeToggles {
  private readonly toggles: boolean[] = [];
  private scope: { entry: Scope; field: keyof typeof SCOPE_FIELDS | null; seen: Set<string>; closed: boolean } | null = null;
  private readonly scoped = new Set<string>();
  private opened = -1;

  private readonly rawLines: readonly string[];
  private readonly scopes: Scope[];
  private readonly problems: Problem[];

  constructor(rawLines: readonly string[], scopes: Scope[], problems: Problem[]) {
    this.rawLines = rawLines;
    this.scopes = scopes;
    this.problems = problems;
  }

  reset(): void {
    this.toggles.length = 0;
    this.scope = null;
  }

  private closes(from: number): boolean {
    let depth = 1;
    for (let index = from + 1; index < this.rawLines.length; index += 1) {
      if (/<details>/i.test(this.rawLines[index]!)) depth += 1;
      else if (/<\/details>/i.test(this.rawLines[index]!) && (depth -= 1) === 0) return true;
    }
    return false;
  }

  read(index: number, input: string, at: ToggleContext): string | null {
    let line = input;
    const open = /^<details>\s*(.*)$/i.exec(line);
    if (open !== null) {
      this.toggles.push(false);
      this.opened = index;
      const rest = open[1] ?? "";
      if (rest === "") return null;
      line = rest;
    }
    const summaryTag = /^<summary>\s*(.*?)\s*<\/summary>\s*(.*)$/i.exec(line);
    if (summaryTag !== null && this.toggles.length > 0 && !this.toggles.includes(true)) {
      if (SCOPE_SUMMARY.test(normalize((summaryTag[1] ?? "").replace(/[*_`]/g, "")))) {
        this.toggles[this.toggles.length - 1] = true;
        if (!at.quick) {
          const entry: Scope = { item: at.lastItem, done_when: null, due: null, project: null, notes: null, problems: [] };
          if (at.lastItem === null) entry.problems.push(staysEnglish("a Scope with no item line directly above it"));
          else if (this.scoped.has(at.lastItem)) entry.problems.push(staysEnglish(`a second Scope for ${at.lastItem}`));
          else this.scoped.add(at.lastItem);
          this.scopes.push(entry);
          this.scope = { entry, field: null, seen: new Set(), closed: this.closes(this.opened) };
        }
      }
      if ((summaryTag[2] ?? "") === "") return null;
      line = summaryTag[2] ?? "";
    }
    if (/^<\/details>$/i.test(line)) {
      if (this.toggles.pop() === true) this.scope = null;
      return null;
    }
    const bare = line.replace(/[*_]/g, "").trim();
    if (this.toggles.includes(true) && (at.ends(line) || (this.scope !== null && !this.scope.closed && at.endsUnclosed(line, bare)))) {
      while (this.toggles.includes(true)) this.toggles.pop();
      this.scope = null;
    }
    if (!this.toggles.includes(true)) return line;
    const scope = this.scope;
    if (scope === null) return null;
    if (at.isItem(line)) { this.problems.push({ code: "SELECTION_UNREADABLE", id: at.subject, reason: staysEnglish(`an item line inside a Scope: ${line.slice(0, 60)}`) }); return null; }
    const field = SCOPE_FIELD.exec(line);
    if (field !== null) {
      const key = wordRead(SCOPE_FIELDS, field[1] ?? "")!;
      if (scope.seen.has(key)) { scope.entry.problems.push(staysEnglish(`${SCOPE_FIELDS[key].en} given twice`)); scope.field = null; return null; }
      scope.seen.add(key);
      scope.field = key;
      const value = normalize(field[2] ?? "");
      if (ABSENT.test(value)) return null;
      if (key === "due" && !isDate(value)) { scope.entry.problems.push(staysEnglish(`Due is not a date (YYYY-MM-DD): ${value}`)); return null; }
      scope.entry[key] = value;
    } else if (scope.field === null) {
      if (scope.seen.size === 0) scope.entry.problems.push(staysEnglish(`text before the first field: ${line.slice(0, 60)}`));
    } else if (scope.field === "due") scope.entry.problems.push(staysEnglish(`Due continues on another line: ${line.slice(0, 60)}`));
    else {
      const key = scope.field;
      const text = line.replace(LIST, "");
      scope.entry[key] = scope.entry[key] === null ? text : `${scope.entry[key]}\n${text}`;
    }
    return null;
  }
}

export function parseSummary(markdown: string): Summary {
  const subjects: Subject[] = [];
  const items: Item[] = [];
  const problems: Problem[] = [];
  const lines: string[] = [];
  const unnumbered: Unnumbered[] = [];
  const quick: Quick[] = [];
  const scopes: Scope[] = [];
  const quickItems: Item[] = [];
  let current: Subject | null = null;
  let group: "quick" | "other" | null = null;
  let lastItem: string | null = null;
  const rawLines = summaryLines(markdown);
  const toggles = new ScopeToggles(rawLines, scopes, problems);
  for (const [index, rawLine] of rawLines.entries()) {
    const folded = foldLine(rawLine);
    if (folded === null) continue;
    const line = toggles.read(index, folded, {
      lastItem, quick: group === "quick", subject: current?.id ?? null,
      ends: (text) => text.startsWith("#") || SUBJECT.test(text) || SELECTION_LINE.test(text) || nearSelectionLine(text),
      endsUnclosed: (text, bare) => ITEM.test(text) || GROUP.test(bare) || SECTION.test(bare) || (LIST.test(text) && !SCOPE_FIELD.test(text)),
      isItem: (text) => ITEM.test(text),
    });
    if (line === null) continue;
    const bare = line.replace(/[*_]/g, "").trim();
    const groupLine = GROUP.exec(bare);
    if (groupLine !== null) {
      group = QUICK_GROUP.test(groupLine[1] ?? "") ? "quick" : "other";
      lastItem = null;
      continue;
    }
    if (line.startsWith("#") || SECTION.test(bare)) { group = null; lastItem = null; }
    const item = ITEM.exec(line);
    if (group === "quick") {
      const todo = TODO.exec(line);
      const bullet = /^(?:[-*+]|\d+[.)])\s+(.+)$/.exec(line);
      const text = item !== null ? null : todo !== null ? todo[2] ?? "" : bullet !== null && !SELECTION_LINE.test(line) ? bullet[1] ?? "" : null;
      if (item !== null) quick.push({ subject: current?.id ?? null, id: item[1] ?? null, text: item[2] ?? "", done: TICKED.test(line) });
      else if (text !== null) {
        quick.push({ subject: current?.id ?? null, id: null, text, done: todo !== null && (todo[1] ?? " ") !== " " });
        if (controlLike(text) || mixedScript(text)) problems.push({ code: "SELECTION_UNREADABLE", id: current?.id ?? null, reason: staysEnglish(`a control in Quick follow-ups: ${text.slice(0, 60)}`) });
        continue;
      }
    }
    const subject = SUBJECT.exec(line);
    const choice = SELECTION_LINE.exec(line);
    if (item !== null) {
      lines.push(line);
      let rest = item[2] ?? "";
      let explicit: Selection | null = null;
      const token = TOKEN.exec(rest);
      if (token !== null) { explicit = selectionOf(token[1] ?? ""); rest = rest.slice(token[0].length); }
      const waiting = TRACK.exec(rest);
      if (waiting !== null) rest = rest.slice(waiting[0].length);
      const depends = DEPENDS.exec(rest);
      const dependsOn = depends === null ? [] : [...(depends[1] ?? "").matchAll(/\[([^\]]+)\]/g)].map((match) => match[1] ?? "");
      if (depends !== null) rest = rest.slice(0, depends.index).trim();
      const anchors = anchorsOf(rest);
      const text = normalize(rest.replace(QUOTE, ""));
      const entry = { id: item[1] ?? "", subject: current?.id ?? null, explicit, waiting_on: waiting !== null, text, anchors, ...unreadQuote(rest, line), depends_on: dependsOn, line };
      if (group === "quick") quickItems.push(entry);
      else { items.push(entry); lastItem = item[1] ?? null; }
      if (controlInMarks(rest)) problems.push({ code: "SELECTION_UNREADABLE", id: item[1] ?? null, reason: markedOnItem(line, item[1] ?? "", false) });
      else if ((token === null && looksLikeToken(rest)) || controlLike(text) || mixedScript(rest) || quotesControl(rest) || endsInControl(rest) || holdsControl(withoutQuotes(rest)) || nearDependsOn(rest)) problems.push({ code: "SELECTION_UNREADABLE", id: item[1] ?? null, reason: staysEnglish(`unreadable item token: ${rest.slice(0, 40)}`) });
    } else if (subject !== null) {
      lines.push(line);
      current = { id: subject[1] ?? "", title: normalize(subject[2] ?? ""), selection: "use", raw: null };
      group = null;
      lastItem = null;
      subjects.push(current);
      if (controlLike(current.title) || endsInControl(current.title) || mixedScript(current.title)) problems.push({ code: "SELECTION_UNREADABLE", id: current.id, reason: titleControl(line, current.id, false) });
    } else if (choice !== null && current !== null) {
      lines.push(line);
      const value = selectionOf(choice[1] ?? "");
      if (current.raw !== null) problems.push({ code: "SELECTION_UNREADABLE", id: current.id, reason: staysEnglish("two Selection lines for one subject") });
      current.raw = normalize(choice[1] ?? "");
      if (value === null) problems.push({ code: "SELECTION_UNREADABLE", id: current.id, reason: staysEnglish(`unreadable selection: ${current.raw}`) });
      else current.selection = value;
    } else {
      if (controlLike(line) || mixedScript(line)) problems.push({ code: "SELECTION_UNREADABLE", id: current?.id ?? null, reason: staysEnglish(`unreadable selection control: ${line.slice(0, 60)}`) });
      else if (ID_IN_LINE.test(line)) problems.push({ code: "SELECTION_UNREADABLE", id: current?.id ?? null, reason: staysEnglish(`a line with an id that is not an item: ${line.slice(0, 60)}`) });
      const bullet = /^(?:[-*+]|\d+[.)])\s+(.+)$/.exec(line);
      if (bullet !== null) unnumbered.push({ subject: current?.id ?? null, text: bullet[1] ?? "" });
    }
  }
  const subjectIds = new Set(subjects.map((entry) => entry.id));
  for (const entry of [...items, ...quickItems]) {
    const named = `s${/^s(\d+)\./i.exec(entry.id)?.[1] ?? "?"}`;
    if (entry.subject !== null ? named !== entry.subject : subjectIds.has(named)) problems.push({ code: "SELECTION_UNREADABLE", id: entry.id, reason: staysEnglish(`item ${entry.id} is not under its subject ${named}`) });
  }
  const seen = new Set<string>();
  for (const id of [...subjects.map((entry) => entry.id), ...items.map((entry) => entry.id), ...quickItems.map((entry) => entry.id)]) {
    if (seen.has(id)) problems.push({ code: "SELECTION_UNMAPPABLE", id, reason: staysEnglish("duplicate id") });
    seen.add(id);
  }
  return { subjects, items, problems, lines, unnumbered, quick, quickItems, scopes };
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function paragraphs(transcript: string): { paragraphs: Paragraph[]; transcript_hash: string } {
  const list = transcript.split(/\n\s*\n/).map((raw) => raw.replace(/^\s+|\s+$/g, "")).filter((raw) => raw !== "")
    .map((raw, index) => { const text = normalize(raw); return { n: index + 1, text, raw, hash: sha(text).slice(0, 8) }; });
  return { paragraphs: list, transcript_hash: sha(list.map((entry) => entry.text).join("\n\n")) };
}

export interface Mapping {
  item: string; effective: Selection; explicit: Selection | null;
  passages: number[]; imported: boolean; context_excluded: boolean;
}

export interface Quote { item: string; anchor: string | null; result: "shortened" | "unplaced"; stretches?: string[]; reason: string }

function stretches(words: string[], paras: Paragraph[]): { text: string; n: number }[] {
  for (let length = Math.min(12, words.length); length >= 6; length -= 1) {
    for (let start = 0; start + length <= words.length; start += 1) {
      const text = words.slice(start, start + length).join(" ");
      const hits = paras.filter((entry) => entry.text.includes(text));
      if (hits.length === 1) return [...stretches(words.slice(0, start), paras), { text, n: hits[0]!.n }, ...stretches(words.slice(start + length), paras)];
    }
  }
  return [];
}

export interface Plan {
  mappings: Mapping[];
  copied: { n: number; text: string; hash: string; items: string[] }[];
  uncovered: number;
  problems: Problem[];
  unnumbered: Unnumbered[];
  quotes: Quote[];
  unplaced_items: string[];
  quick: Quick[];
  scopes: Scope[];
  ok: boolean;
}

function effectiveOf(item: Item, subjects: Map<string, Subject>): Selection {
  return item.explicit ?? (item.subject === null ? "use" : subjects.get(item.subject)?.selection ?? "use");
}

export function planExtract(summary: Summary, transcript: string): Plan {
  const { paragraphs: paras } = paragraphs(transcript);
  const problems = [...summary.problems];
  for (const line of summary.unnumbered) problems.push({ code: "UNNUMBERED_LINE", id: null, reason: staysEnglish(`list line without an id: ${line.text.slice(0, 80)}`) });
  const subjects = new Map(summary.subjects.map((entry) => [entry.id, entry]));
  const byId = new Map(summary.items.map((entry) => [entry.id, entry]));
  const orphans = summary.orphans ?? [];
  const quickIds = new Set([...summary.quickItems, ...orphans].map((entry) => entry.id));
  const all = [...summary.items, ...[...summary.quickItems, ...orphans].filter((entry) => effectiveOf(entry, subjects) === EXCLUDED)];
  for (const entry of all) byId.set(entry.id, entry);
  const passages = new Map<string, number[]>();
  const broken = new Set<string>();
  const quotes: Quote[] = [];
  const unplaced: string[] = [];
  for (const item of all) {
    const found: number[] = [];
    const included = effectiveOf(item, subjects) === "use";
    if (item.anchors.length === 0) {
      if (included) quotes.push({ item: item.id, anchor: null, result: "unplaced", reason: staysEnglish("no quote") });
      else { broken.add(item.id); problems.push({ code: "SELECTION_UNMAPPABLE", id: item.id, reason: staysEnglish("no anchor") }); }
    }
    if (!included && item.unread !== undefined) { broken.add(item.id); problems.push({ code: "SELECTION_UNMAPPABLE", id: item.id, reason: staysEnglish(`a quote that can't be read, in an item to leave out: ${item.unread.slice(0, 120)} — write each of its quotes as "…", and no other quotation mark on the line`) }); }
    for (const anchor of item.anchors) {
      const hits = paras.filter((entry) => entry.text.includes(anchor));
      if (hits.length === 1) { found.push(hits[0]?.n ?? 0); continue; }
      if (!included) { broken.add(item.id); problems.push({ code: "SELECTION_UNMAPPABLE", id: item.id, reason: hits.length === 0 ? staysEnglish(`anchor not in the transcript: ${anchor}`) : staysEnglish(`anchor in ${hits.length} paragraphs: ${anchor}`) }); continue; }
      const parts = hits.length === 0 ? stretches(anchor.split(" "), paras) : [];
      if (parts.length > 0) { found.push(...parts.map((part) => part.n)); quotes.push({ item: item.id, anchor, result: "shortened", stretches: parts.map((part) => part.text), reason: staysEnglish("not found word for word") }); }
      else quotes.push({ item: item.id, anchor, result: "unplaced", reason: hits.length === 0 ? staysEnglish("not in the transcript") : staysEnglish(`in ${hits.length} paragraphs`) });
    }
    if (included && found.length === 0) unplaced.push(item.id);
    passages.set(item.id, [...new Set(found)].sort((a, b) => a - b));
    for (const target of item.depends_on) {
      if (!byId.has(target) && !subjects.has(target) && !quickIds.has(target)) { broken.add(item.id); problems.push({ code: "SELECTION_UNMAPPABLE", id: item.id, reason: staysEnglish(`depends on unknown id ${target}`) }); }
    }
  }
  for (const item of all) {
    const path = new Set<string>();
    const walk = (id: string): boolean => {
      if (path.has(id)) return true;
      const node = byId.get(id);
      if (node === undefined) return false;
      path.add(id);
      const cyclic = node.depends_on.some(walk);
      path.delete(id);
      return cyclic;
    };
    if (walk(item.id) && !broken.has(item.id)) { broken.add(item.id); problems.push({ code: "SELECTION_UNMAPPABLE", id: item.id, reason: staysEnglish("depends on cycle") }); }
  }
  const effective = (id: string): Selection => {
    const item = byId.get(id);
    return item !== undefined ? effectiveOf(item, subjects) : subjects.get(id)?.selection ?? "use";
  };
  const mappings: Mapping[] = all.map((item) => {
    const effectiveSel = effectiveOf(item, subjects);
    const reaches = (target: string, seen: Set<string>): boolean => {
      if (seen.has(target)) return false;
      seen.add(target);
      if (quickIds.has(target)) return true;
      if (!(byId.has(target) || subjects.has(target))) return false;
      return effective(target) === EXCLUDED || (byId.get(target)?.depends_on ?? []).some((next) => reaches(next, seen));
    };
    const excludedContext = item.depends_on.filter((target) => reaches(target, new Set([item.id])));
    let imported = effectiveSel === "use" && !unplaced.includes(item.id);
    let contextExcluded = false;
    if (imported && excludedContext.length > 0) {
      if (item.explicit === "use") contextExcluded = true;
      else { imported = false; problems.push({ code: "DEPENDS_ON_EXCLUDED", id: item.id, reason: staysEnglish("depends on excluded context"), with: excludedContext }); }
    }
    return { item: item.id, effective: effectiveSel, explicit: item.explicit, passages: passages.get(item.id) ?? [], imported, context_excluded: contextExcluded };
  });
  const citers = new Map<number, Mapping[]>();
  for (const mapping of mappings) for (const n of mapping.passages) citers.set(n, [...(citers.get(n) ?? []), mapping]);
  const copied: Plan["copied"] = [];
  for (const entry of paras) {
    const list = citers.get(entry.n) ?? [];
    if (list.length === 0) continue;
    const useful = list.filter((mapping) => mapping.imported);
    if (useful.length > 0 && /<!--\s*passage\b/i.test(entry.raw)) {
      for (const mapping of useful) { broken.add(mapping.item); problems.push({ code: "SELECTION_UNMAPPABLE", id: mapping.item, reason: staysEnglish(`¶${entry.n} contains the reserved text "<!-- passage"`) }); }
    } else if (useful.length === list.length) copied.push({ n: entry.n, text: entry.raw, hash: entry.hash, items: list.map((mapping) => mapping.item) });
    else if (useful.length > 0) {
      const excluded = list.filter((mapping) => !mapping.imported).map((mapping) => mapping.item);
      for (const mapping of useful) {
        broken.add(mapping.item);
        problems.push({ code: "SELECTION_UNMAPPABLE", id: mapping.item, reason: staysEnglish("shares a paragraph with excluded content"), with: excluded });
      }
    }
  }
  const covered = new Set(citers.keys());
  const ok = problems.every((problem) => NOT_BLOCKERS.has(problem.code));
  return { mappings, copied: ok ? copied : copied.filter((entry) => entry.items.every((id) => !broken.has(id))), uncovered: paras.filter((entry) => !covered.has(entry.n)).length, problems, unnumbered: summary.unnumbered, quotes, unplaced_items: unplaced, quick: summary.quick, scopes: summary.scopes, ok };
}

export function extractBody(plan: Plan): string {
  return plan.copied.map((entry) => staysEnglish(`<!-- passage ¶${entry.n} item ${entry.items.join(",")} -->\n${entry.text}`)).join("\n\n") + "\n";
}
