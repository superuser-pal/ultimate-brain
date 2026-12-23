import { createHash } from "node:crypto";
import { posix } from "node:path";

import { isLive, type Context } from "./eligibility.ts";
import { claimedFigures, figuresIn, holdsDay, holdsNumber, writeDatesAsDays, type Claimed, type Figures } from "./figures.ts";
import { decodePath } from "./lint-links.ts";
import type { Note } from "./notes.ts";
import { PASSAGE_REF, passageHash } from "./selection.ts";
import { contextFor, loadSuppressions, restrictionOf } from "./suppressions.ts";

export const QUOTE_RULE = "quote-not-in-passage";

export type ClaimKind = "quote" | "number" | "date";
export interface CitedFinding { path: string; id: string; bodyLine: number; kind: ClaimKind; basis: "passage" | "input" | "kept-out"; cited: string[] }

interface Evidence { readonly quotable: string; readonly figures: Figures }
interface Claims { quotes: string[][]; figures: Claimed }
type Passage = Evidence[] | "kept-out" | "unreadable";

const MIN_QUOTE_WORDS = 3;
const NOT_WRITTEN_BY_THE_BRAIN = new Set(["source", "proposal", "view"]);
const USERS_OWN = new Set(["promoted", "workflow", "session"]);
const STATES_ITS_OWN = new Set(["decision", "question", "reference", "concept", "meeting", "memory"]);
const LINK_START = "";
const LINK_END = "";
const LINK = /!?\[([^[\]]*)\]\(\s*(?:<([^>]*)>|([^)\s]+))[^)]*\)/g;
const URL_IN_TEXT = /(?<![a-z0-9+.-])([0-9+.-]*)[a-z][a-z0-9+.-]*:\/\/\S+/gi;
const QUOTED = /“([^“”]+)”|«([^«»]+)»|„([^„“”]+)[“”]|(?<![\p{L}\p{N}])"(?=\S)([^"]*[^"\s])"(?![\p{L}\p{N}])/gu;
const CUT = /[[(]?\s*(?:…|\.{3,})\s*[\])]?/;
const EDGES = /^[\s\p{P}]+|[\s\p{P}]+$/gu;

const strings = (value: unknown): string[] => (Array.isArray(value) ? value : []).filter((entry): entry is string => typeof entry === "string");

function readMentions(text: string): string {
  return text.replace(/<(?:mention-)?date\b([^<>]*)>/g, (_tag, attributes: string) => {
    const read = (name: string): string | undefined => new RegExp(`\\b${name}="([^"]*)"`).exec(attributes)?.[1];
    return [read("start"), read("end")].filter((day) => day !== undefined).join(" → ");
  });
}

function normalForm(text: string): string {
  return writeDatesAsDays(text.normalize("NFKC"))
    .toLowerCase()
    .replace(/[­​-‍﻿]/g, "")
    .replace(/\\(?=[\p{P}\p{S}])/gu, "")
    .replace(/[*`[\]]|~~|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "")
    .replace(/["“”„‟«»‘’‚‛‹›´]/g, "'")
    .replace(/\s+/g, " ")
    .replace(/ ?[‐-―−-]+ ?/g, "-")
    .replace(/ (?=[.,;:!?])/g, "");
}

function evidence(raw: string): Evidence {
  const text = readMentions(raw.replace(/\r\n/g, "\n")).replace(/<!--[\s\S]*?-->/g, " ").replace(/<\/?[a-z][^<>]*>/gi, " ").replace(LINK, "$1");
  let quotable: string | undefined;
  let figures: Figures | undefined;
  return {
    get quotable() { return (quotable ??= normalForm(text.replace(/^(?:\s*(?:[-*+>]|\d{1,2}[.)]|#{1,6})\s+)+/gm, ""))); },
    get figures() { return (figures ??= figuresIn(text.replace(/\*+|`/g, ""))); },
  };
}

function holdsQuote(text: string, pieces: readonly string[]): boolean {
  let from = 0;
  for (const piece of pieces) {
    let at = text.indexOf(piece, from);
    while (at !== -1 && (/[\p{L}\p{N}]$/u.test(text.slice(Math.max(0, at - 2), at)) || /^[\p{L}\p{N}]/u.test(text.slice(at + piece.length, at + piece.length + 2)))) at = text.indexOf(piece, at + 1);
    if (at === -1) return false;
    from = at + piece.length;
  }
  return true;
}

function quotesIn(line: string): string[][] {
  const straightPairs = (line.match(/"/g) ?? []).length % 2 === 0;
  const found: string[][] = [];
  for (const match of line.matchAll(QUOTED)) {
    if (match[4] !== undefined && !straightPairs) continue;
    const quote = (match[1] ?? match[2] ?? match[3] ?? match[4])!.trim();
    const insideLabel = line.lastIndexOf(LINK_START, match.index) > line.lastIndexOf(LINK_END, match.index);
    const onlyALink = quote.startsWith(LINK_START) && quote.indexOf(LINK_END) === quote.length - 1;
    if (insideLabel || onlyALink) continue;
    const pieces = quote.replaceAll(LINK_START, "").replaceAll(LINK_END, "").split(CUT).map((piece) => normalForm(piece).replace(EDGES, "")).filter((piece) => piece !== "");
    const words = pieces.flatMap((piece) => piece.split(" ")).filter((word) => /[\p{L}\p{N}]/u.test(word));
    if (words.length >= MIN_QUOTE_WORDS) found.push(pieces);
  }
  return found;
}

function claimsOf(line: string): Claims {
  const text = line.replace(/\^\[[^\]]*\]/g, " ").replace(/\(as of [^)]*\)/gi, " ");
  const marked = readMentions(text).replace(LINK, (_link, label: string, angled?: string, bare?: string) => (/^[a-z][a-z0-9+.-]*:/i.test(angled ?? bare ?? "") ? label : `${LINK_START}${label}${LINK_END}`));
  const quotes = quotesIn(marked.replace(/`([^`]*)`/g, (_code, inner: string) => (/["“”«»„]/.test(inner) ? " " : inner)));
  const figures = claimedFigures(marked.replace(/`[^`]*`/g, " ").replace(/[^]*/g, " ").replace(URL_IN_TEXT, "$1 ").replace(/\*+/g, ""));
  return { quotes, figures };
}

function missingKinds(claims: Claims, evidences: readonly Evidence[]): ClaimKind[] {
  const missing: ClaimKind[] = [];
  if (claims.quotes.some((pieces) => !evidences.some((entry) => holdsQuote(entry.quotable, pieces)))) missing.push("quote");
  if (claims.figures.numbers.some((figure) => !evidences.some((entry) => holdsNumber(entry.figures, figure)))) missing.push("number");
  if (claims.figures.days.some((readings) => !evidences.some((entry) => holdsDay(entry.figures, readings)))) missing.push("date");
  return missing;
}

function readableLines(body: string): Array<[number, string]> {
  const out: Array<[number, string]> = [];
  let fence: string | null = null;
  body.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, "")).split(/\r?\n/).forEach((line, index) => {
    const marker = /^\s*(```|~~~)/.exec(line)?.[1];
    if (marker !== undefined) fence = fence === null ? marker : fence === marker ? null : fence;
    else if (fence === null && /[\d"“«„]/.test(line)) out.push([index + 1, line]);
  });
  return out;
}

class CitedText {
  private readonly byId = new Map<string, Note>();
  private readonly byPath = new Map<string, Note>();
  private readonly context: Context;
  private readonly passages = new Map<string, Map<string, Evidence>>();
  private readonly inputs = new Map<string, Evidence[] | null>();

  constructor(notes: readonly Note[], suppressions: ReturnType<typeof loadSuppressions>) {
    for (const note of notes) {
      if (!this.byId.has(note.id)) this.byId.set(note.id, note);
      this.byPath.set(note.path, note);
    }
    this.context = contextFor(notes, suppressions);
  }

  passage(id: string, n: string, hash: string, note: Note): Passage {
    const source = this.byId.get(id);
    if (source?.type !== "source" || source.attributes.extract !== true) return "unreadable";
    const listed = (Array.isArray(source.attributes.passages) ? source.attributes.passages : []) as Array<{ n?: unknown; hash?: unknown } | null>;
    if (!listed.some((entry) => String(entry?.n) === n && entry?.hash === hash)) return "unreadable";
    if (this.context.suppressions.length > 0 && !isLive({ source: id, passage: { n: Number(n), hash } }, { entries: [], note: note.id }, this.context)) return "kept-out";
    const text = this.passagesOf(source).get(`${n}:${hash}`);
    return text === undefined ? "unreadable" : [text, ...this.storedWith(source)];
  }

  inputsOf(note: Note): Evidence[] | null {
    const cited = strings(note.attributes.sources);
    if (cited.length === 0) return null;
    const all = cited.map((id) => this.input(id));
    return all.some((entry) => entry === null) ? null : all.flatMap((entry) => entry!);
  }

  meetingsOf(note: Note): Evidence[] {
    return [note, ...strings(note.attributes.sources).map((id) => this.byId.get(id))]
      .flatMap((entry) => (entry?.type !== "meeting" || this.restricted(entry) ? [] : this.storedWith(entry)));
  }

  statesAnotherNote(note: Note, line: string): boolean {
    const own = new Set(strings(note.attributes.sources));
    return [...line.matchAll(LINK)].some((match) => {
      const target = posix.normalize(posix.join(posix.dirname(note.path), decodePath((match[2] ?? match[3] ?? "").split(/[?#]/)[0]!)));
      const linked = this.byPath.get(target);
      return linked !== undefined && linked.id !== note.id && STATES_ITS_OWN.has(linked.type) && !own.has(linked.id);
    });
  }

  attendeesReadable(note: Note): boolean {
    return note.type !== "meeting" || !this.attendees(note).some((person) => this.restricted(person));
  }

  private passagesOf(source: Note): Map<string, Evidence> {
    let found = this.passages.get(source.id);
    if (found === undefined) {
      found = new Map();
      const parts = source.body.replace(/\r\n/g, "\n").split(/<!-- passage ¶(\d+) item [^>]*-->\n/);
      for (let index = 1; index < parts.length; index += 2) found.set(`${parts[index]}:${passageHash(parts[index + 1] ?? "")}`, evidence(parts[index + 1] ?? ""));
      this.passages.set(source.id, found);
    }
    return found;
  }

  private input(id: string): Evidence[] | null {
    if (!this.inputs.has(id)) this.inputs.set(id, this.readInput(id));
    return this.inputs.get(id)!;
  }

  private readInput(id: string): Evidence[] | null {
    const cited = this.byId.get(id);
    if (cited === undefined || (cited.type !== "source" && cited.type !== "meeting") || this.restricted(cited)) return null;
    if (this.context.suppressions.length > 0 && !isLive({ source: id }, { entries: [] }, this.context)) return null;
    if (!this.attendeesReadable(cited)) return null;
    const texts = cited.type === "meeting" ? this.storedWith(cited) : [];
    const seen = new Set<string>();
    let next: unknown = cited.type === "meeting" ? cited.attributes.source : id;
    if (typeof next !== "string") return null;
    while (typeof next === "string" && !seen.has(next)) {
      seen.add(next);
      const source = this.byId.get(next);
      if (source?.type !== "source" || source.attributes.extract === true || source.body.trim() === "" || this.restricted(source)) return null;
      if (source.attributes.content_hash !== `sha256:${createHash("sha256").update(source.body, "utf8").digest("hex")}`) return null;
      texts.push(evidence(source.body), ...this.storedWith(source));
      next = source.attributes.replaces;
    }
    return texts;
  }

  private storedWith(note: Note): Evidence[] {
    const date = note.type === "meeting" ? String(note.attributes.date ?? "") : /(?:^|\/)(\d{4}-\d{2}-\d{2})-[^/]*$/.exec(note.path)?.[1] ?? "";
    const people = this.attendees(note).filter((person) => !this.restricted(person)).flatMap((person) => [person.attributes.title, ...strings(person.attributes.aliases)]);
    return [note.attributes.title, date, ...people].filter((text): text is string => typeof text === "string" && text !== "").map(evidence);
  }

  private attendees(note: Note): Note[] {
    return note.type === "meeting" ? strings(note.attributes.attendees).flatMap((id) => this.byId.get(id) ?? []) : [];
  }

  private restricted(note: Note): boolean {
    if (this.context.suppressions.length === 0) return false;
    const found = restrictionOf(note, this.context);
    return found.whole || found.summary || found.lines.size > 0 || found.timeline.size > 0 || found.facts.size > 0;
  }
}

export function citedTextFindings(root: string, notes: readonly Note[], only?: ReadonlySet<string>): CitedFinding[] {
  const suppressions = loadSuppressions(root);
  if (suppressions.problems.length > 0) return [];
  const texts = new CitedText(notes, suppressions);
  const findings: CitedFinding[] = [];
  for (const note of notes) {
    if (NOT_WRITTEN_BY_THE_BRAIN.has(note.type) || note.attributes.origin === "whole" || only?.has(note.path) === false) continue;
    const usersText = USERS_OWN.has(String(note.attributes.origin)) || /^Source: user-correction:/m.test(note.body);
    for (const [bodyLine, line] of readableLines(note.body)) {
      if (line.includes("^[inferred]")) continue;
      const add = (kinds: readonly ClaimKind[], basis: CitedFinding["basis"], cited: string[]): void => {
        for (const kind of kinds) findings.push({ path: note.path, id: note.id, bodyLine, kind, basis, cited });
      };
      const refs = [...line.matchAll(PASSAGE_REF)];
      if (refs.length === 0) {
        if (usersText || /^\s*#{1,6}\s|^Source: /.test(line) || line.includes("^[ambiguous]") || texts.statesAnotherNote(note, line) || !texts.attendeesReadable(note)) continue;
        const inputs = texts.inputsOf(note);
        if (inputs !== null) add(missingKinds(claimsOf(line), [...inputs, ...texts.meetingsOf(note)]), "input", strings(note.attributes.sources));
        continue;
      }
      const read = refs.map((ref) => ({ cited: ref[0].slice(2, -1), passage: texts.passage(ref[1]!, ref[2]!, ref[3]!, note) }));
      if (read.some(({ passage }) => passage === "unreadable")) continue;
      const keptOut = read.filter(({ passage }) => passage === "kept-out");
      const missing = missingKinds(claimsOf(line), [...read.flatMap(({ passage }) => (typeof passage === "string" ? [] : passage)), ...texts.meetingsOf(note)]);
      if (keptOut.length > 0) add(missing.filter((kind) => kind === "quote"), "kept-out", [...new Set(keptOut.map(({ cited }) => cited))]);
      else add(missing, "passage", [...new Set(read.map(({ cited }) => cited))]);
    }
  }
  return findings;
}

export function citedTextMessage({ kind, basis, cited }: CitedFinding): string {
  const named = cited.join(", ");
  if (basis === "kept-out") return `a ${kind} on this line was not compared: ${named} is kept out of the brain`;
  return `a ${kind} on this line is not in ${named}${basis === "input" ? ", which this note cites" : ""}`;
}
