import { stat } from "node:fs/promises";
import { basename, join, resolve } from "node:path";

import { bm25Scores } from "./bm25.ts";
import { reportFreshness, type Freshness } from "./report-freshness.ts";
import { readMarker } from "./brain-marker.ts";
import type { CarriedText } from "./carried-text.ts";
import { isCjkTerm, withCjkNgrams } from "./cjk.ts";
import { BrainError } from "./errors.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { SEARCHABLE_KINDS } from "./searchable.ts";
import { isSessionDocument } from "./session-document.ts";
import { citeLabel, titleWithheld, type WithheldView } from "./suppressions.ts";

type SearchedKind = Extract<typeof SEARCHABLE_KINDS[number], { query: "by-default" | "when-named" }>;
export type QueryType = SearchedKind["kind"];

const SEARCHED = SEARCHABLE_KINDS.filter((entry): entry is SearchedKind => entry.query !== "never");
export const QUERY_TYPES: readonly QueryType[] = SEARCHED.map(({ kind }) => kind);
const DEFAULT_TYPES: ReadonlySet<QueryType> = new Set(SEARCHED.filter(({ query }) => query === "by-default").map(({ kind }) => kind));
export const SERVER_TYPES: ReadonlySet<QueryType> = new Set(SEARCHED.filter(({ server }) => server).map(({ kind }) => kind));

export const QUERY_STOPWORDS: ReadonlySet<string> = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "did", "do", "does", "for", "from", "has", "have", "how", "in", "is", "it", "of", "on", "or", "that", "the", "this", "to", "was", "we", "what", "when", "where", "which", "who", "why", "will", "with",
  "al", "como", "con", "de", "del", "el", "en", "es", "la", "las", "lo", "los", "para", "por", "que", "se", "su", "un", "una", "y",
]);

export interface QueryContext {
  repo: string | null;
  project: string | null;
  area: string | null;
}

export interface QuerySnippet {
  line: number;
  text: string;
  whole?: string;
}

export interface QueryCandidate {
  id: string;
  type: string;
  title: string | null;
  path: string | null;
  summary: string | null;
  lifecycle: string | null;
  assessment: string | null;
  date: string | null;
  origin?: string;
  score: number;
  snippets: QuerySnippet[];
  superseded_by?: string;
  cite?: string;
  confidence?: string;
}

export function queryWords(value: string): string[] {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 2 && !QUERY_STOPWORDS.has(word));
}

export function queryTerms(value: string): string[] {
  return withCjkNgrams(value, queryWords);
}

export interface SearchLanguage {
  terms: (question: string) => string[];
  nameWords: (name: string) => string[];
  stem: (word: string) => string;
  groups: readonly (readonly string[])[];
  whole: (term: string) => boolean;
}

export function queryTypes(value: string | undefined): ReadonlySet<QueryType> {
  if (value === undefined) return DEFAULT_TYPES;
  const types = value.split(",");
  if (types.some((type) => !QUERY_TYPES.includes(type as QueryType))) {
    throw new BrainError("USAGE", `--types must contain only: ${QUERY_TYPES.join(", ")}`);
  }
  return new Set(types as QueryType[]);
}

export async function queryContext(folder: string): Promise<QueryContext> {
  const root = resolve(folder);
  let directory: boolean;
  try {
    directory = (await stat(root)).isDirectory();
  } catch {
    directory = false;
  }
  if (!directory) throw new BrainError("USAGE", `--repo must be a directory: ${folder}`);

  const read = await readMarker(root, "USAGE", `.brain in ${root}`);
  if (read === null) return { repo: null, project: null, area: null };
  const marker = read.value;
  return {
    repo: marker.repo ?? basename(root),
    project: marker.project ?? null,
    area: marker.area ?? null,
  };
}

export function rankCandidates(
  notes: readonly Note[],
  tokens: readonly string[],
  types: ReadonlySet<string>,
  context: QueryContext,
  eligible: (note: Note) => Note | null,
  boostOf: (note: Note) => number = (note) => boost(note, context),
): QueryCandidate[] {
  const searched = notes
    .filter((note) => types.has(note.type))
    .flatMap((note) => { const kept = eligible(note); return kept === null ? [] : [kept]; });
  const scores = bm25Scores(searched.map(documentTerms), tokens, isCjkTerm);
  const ranked = searched
    .map((note, index) => ({ note, score: round4(scores[index]! + boostOf(note)) }))
    .filter((entry) => entry.score !== 0)
    .map(({ note, score }) => ({ candidate: candidateFor(note, tokens, score), updated: stringValue(note.attributes.updated) ?? "" }))
    .sort((left, right) => right.candidate.score - left.candidate.score
      || compareCodePoints(right.updated, left.updated)
      || compareCodePoints(left.candidate.id, right.candidate.id))
    .map((entry) => entry.candidate);
  return belowSuperseders(ranked);
}

function belowSuperseders(ranked: readonly QueryCandidate[]): QueryCandidate[] {
  const ids = new Set(ranked.map((candidate) => candidate.id));
  const next = new Map<string, string>();
  for (const candidate of ranked) if (candidate.superseded_by !== undefined && ids.has(candidate.superseded_by)) next.set(candidate.id, candidate.superseded_by);
  for (const id of [...next.keys()]) if (onCycle(id, next)) next.delete(id);
  const list = [...ranked];
  for (;;) {
    const at = new Map(list.map((candidate, index) => [candidate.id, index]));
    const from = list.findIndex((candidate, index) => next.has(candidate.id) && at.get(next.get(candidate.id)!)! > index);
    if (from === -1) return list;
    const [old] = list.splice(from, 1);
    list.splice(at.get(next.get(old!.id)!)!, 0, old!);
  }
}

function onCycle(start: string, next: ReadonlyMap<string, string>): boolean {
  const seen = new Set<string>();
  for (let id = next.get(start); id !== undefined && !seen.has(id); id = next.get(id)) {
    if (id === start) return true;
    seen.add(id);
  }
  return false;
}

function documentTerms(note: Note): string[] {
  const title = [...stringsOf([note.attributes.title]), ...stringsOf(note.attributes.aliases)].flatMap(queryTerms);
  const summary = stringsOf([note.attributes.summary]).flatMap(queryTerms);
  const other = otherFrontmatterStrings(note.attributes).flatMap(queryTerms);
  return [...title, ...title, ...title, ...summary, ...summary, ...other, ...queryTerms(note.body)];
}

function supersededBy(note: Note): string | null {
  const relations = Array.isArray(note.attributes.relations) ? note.attributes.relations as unknown[] : [];
  for (const relation of relations) {
    if (typeof relation !== "object" || relation === null) continue;
    const { type, target } = relation as Record<string, unknown>;
    if (type === "superseded_by" && typeof target === "string") return target;
  }
  return null;
}

function boost(note: Note, context: QueryContext): number {
  if (context.project !== null && (note.id === context.project || stringsOf(note.attributes.projects).includes(context.project))) return 3;
  if (context.area !== null && note.attributes.area === context.area) return 2;
  return 0;
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function candidateFor(note: Note, tokens: readonly string[], score: number): QueryCandidate {
  const target = supersededBy(note);
  return {
    id: note.id,
    type: note.type,
    title: stringValue(note.attributes.title),
    path: titleWithheld(note) ? null : note.path,
    summary: stringValue(note.attributes.summary),
    lifecycle: stringValue(note.attributes.lifecycle),
    assessment: stringValue(note.attributes.assessment),
    date: stringValue(note.attributes.date),
    ...(note.type === "reference" ? { origin: stringValue(note.attributes.origin) ?? "part" } : {}),
    score,
    snippets: tokens.length === 0 ? [] : snippets(note, tokens),
    ...(target === null ? {} : { superseded_by: target }),
    ...(titleWithheld(note) ? { cite: citeLabel(note) } : {}),
  };
}

function snippets(note: Note, tokens: readonly string[]): QuerySnippet[] {
  const offset = note.raw.slice(0, note.raw.length - note.body.length).split(/\r?\n/).length;
  const found: QuerySnippet[] = [];
  for (const [index, text] of note.body.split(/\r?\n/).entries()) {
    const terms = queryTerms(text);
    if (!tokens.some((token) => matches(terms, token))) continue;
    found.push({ line: offset + index, text: text.trim().slice(0, 200) });
    if (found.length === 3) break;
  }
  return found;
}

function otherFrontmatterStrings(attributes: Record<string, unknown>): string[] {
  return Object.entries(attributes)
    .flatMap(([key, value]) => ["title", "aliases", "summary"].includes(key) ? [] : frontmatterStrings(value));
}

function frontmatterStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(frontmatterStrings);
  if (typeof value !== "object" || value === null) return [];
  return Object.values(value).flatMap(frontmatterStrings);
}

function stringsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function matches(terms: readonly string[], token: string, whole: (term: string) => boolean = isCjkTerm): boolean {
  return whole(token) ? terms.includes(token) : terms.some((term) => term.startsWith(token));
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export const VOCABULARY: readonly (readonly string[])[] = [
  ["budget", "money", "spend"],
  ["launch", "live"],
  ["approve", "sign"],
  ["release", "deployment", "deploy"],
  ["invoice", "bill"],
  ["backup", "copies"],
  ["conference", "talk"],
  ["sms", "text"],
  ["postpone", "move"],
  ["hourly", "hour"],
  ["designer", "design"],
  ["reply", "answer", "response"],
];

export function stem(word: string): string {
  if (!/^[a-z]+$/.test(word) || word.length < 4) return word;
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (/(?:sses|xes|zes|ches|shes)$/.test(w)) w = w.slice(0, -2);
  else if (w.endsWith("s") && !/(?:ss|us|is)$/.test(w)) w = w.slice(0, -1);
  const vowel = (rest: string) => rest.length >= 3 && /[aeiouy]/.test(rest);
  if (w.endsWith("ing") && vowel(w.slice(0, -3))) w = undouble(w.slice(0, -3));
  else if (w.endsWith("ed") && w.length - 2 >= 4 && vowel(w.slice(0, -2))) w = undouble(w.slice(0, -2));
  if (w.length >= 5 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}

function undouble(w: string): string {
  return /([b-df-hj-np-tv-z])\1$/.test(w) && !/(?:ll|ss|zz)$/.test(w) ? w.slice(0, -1) : w;
}

export const ENGLISH: SearchLanguage = { terms: queryTerms, nameWords: queryWords, stem, groups: VOCABULARY, whole: () => false };

export interface UnresolvedSubject {
  id: string;
  type: string;
  title: string | null;
  cite?: string;
}

export interface Unresolved {
  subjects: UnresolvedSubject[];
  more: number;
}

function bm25Index(docs: readonly (readonly string[])[], asked: readonly string[], exact: (term: string) => boolean, norm: (term: string) => string) {
  const K1 = 1.5;
  const B = 0.75;
  const n = docs.length;
  const avg = docs.reduce((sum, terms) => sum + terms.length, 0) / (n || 1) || 1;
  const raw = new Map<string, Map<number, number>>();
  const countsByTerm = new Map<string, Map<number, number> | null>();
  const countsFor = (term: string): Map<number, number> | null => {
    const key = norm(term);
    if (!asked.some((word) => matches([key], word, exact))) return null;
    let counts = raw.get(key);
    if (counts === undefined) { counts = new Map(); raw.set(key, counts); }
    return counts;
  };
  docs.forEach((terms, doc) => {
    for (const term of terms) {
      let counts = countsByTerm.get(term);
      if (counts === undefined) { counts = countsFor(term); countsByTerm.set(term, counts); }
      if (counts !== null) counts.set(doc, (counts.get(doc) ?? 0) + 1);
    }
  });
  const vocab = [...raw.keys()];
  const prefixed = new Map<string, string[]>();
  const words = (term: string): string[] => {
    let found = prefixed.get(term);
    if (found === undefined) { found = exact(term) ? (raw.has(term) ? [term] : []) : vocab.filter((word) => word.startsWith(term)); prefixed.set(term, found); }
    return found;
  };
  const cache = new Map<string, Float64Array>();
  const idfs = new Map<string, number>();
  const contribution = (group: readonly string[]): Float64Array => {
    const key = group.join("\u0000");
    const known = cache.get(key);
    if (known !== undefined) return known;
    const freq = new Float64Array(n);
    for (const word of new Set(group.flatMap(words))) for (const [doc, count] of raw.get(word)!) freq[doc] += count;
    let df = 0;
    for (const f of freq) if (f > 0) df++;
    const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
    idfs.set(key, idf);
    const weights = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const f = freq[i]!;
      if (f !== 0) weights[i] = (idf * f * (K1 + 1)) / (f + K1 * (1 - B + (B * docs[i]!.length) / avg));
    }
    cache.set(key, weights);
    return weights;
  };
  const sum = (groups: readonly (readonly string[])[]): number[] => {
    const parts = groups.map(contribution);
    return docs.map((_, i) => { let score = 0; for (const part of parts) { const w = part[i]!; if (w !== 0) score += w; } return score; });
  };
  return Object.assign(sum, { idf: (group: readonly string[]): number => { contribution(group); return idfs.get(group.join("\u0000"))!; } });
}

type Bm25Sums = ReturnType<typeof bm25Index>;

const CONFIDENCE = new Set(["verified", "inferred", "unverified"]);

const SUBJECT_TYPES = new Set(["project", "area", "org", "person"]);
const LINKS = ["projects", "project", "area", "client", "org", "people", "attendees"];

function links(note: Note): string[] {
  return LINKS.flatMap((field) => { const value = note.attributes[field]; return typeof value === "string" ? [value] : stringsOf(value); });
}

interface SubjectName { id: string; type: string; words: string[] }

function subjectNames(searched: readonly Note[], norm: (term: string) => string, nameWords: (name: string) => string[]): SubjectName[] {
  return searched.filter((note) => SUBJECT_TYPES.has(note.type) && !titleWithheld(note)).flatMap((note) =>
    [...stringsOf([note.attributes.title]), ...stringsOf(note.attributes.aliases)]
      .map((name) => [...new Set(nameWords(name).map(norm))]).filter((words) => words.length > 0)
      .map((words) => ({ id: note.id, type: note.type, words })));
}

function subjectNotes(ids: readonly string[], searched: readonly Note[], byId: ReadonlyMap<string, Note>): Set<string> {
  const related = new Set(ids.filter((id) => byId.has(id)));
  const linking = (targets: ReadonlySet<string>) => searched.filter((note) => links(note).some((id) => targets.has(id)));
  const first = linking(new Set(related));
  for (const note of first) related.add(note.id);
  const projects = new Set(first.filter((note) => note.type === "project").map((note) => note.id));
  if (projects.size > 0) for (const note of linking(projects)) related.add(note.id);
  for (const id of [...related]) {
    const note = byId.get(id)!;
    for (const source of [...stringsOf([note.attributes.source]), ...stringsOf(note.attributes.sources)]) if (byId.has(source)) related.add(source);
  }
  return related;
}

export function searchCandidates(
  notes: readonly Note[],
  tokens: readonly string[],
  types: ReadonlySet<string>,
  context: QueryContext,
  eligible: (note: Note) => Note | null,
  snippetsFor: { first: number; carry?: CarriedText } = { first: 50 },
  language: SearchLanguage = ENGLISH,
): { candidates: QueryCandidate[]; unresolved: Unresolved | null } {
  const searched = notes
    .filter((note) => types.has(note.type))
    .flatMap((note) => { const kept = eligible(note); return kept === null ? [] : [kept]; });
  const stems = new Map<string, string>();
  const norm = (term: string): string => { let found = stems.get(term); if (found === undefined) { found = isCjkTerm(term) ? term : language.stem(term); stems.set(term, found); } return found; };
  const whole = (term: string): boolean => isCjkTerm(term) || language.whole(term);
  const groups = tokens.map((token) => {
    const own = norm(token);
    if (isCjkTerm(token)) return [own];
    const group = language.groups.find((words) => words.some((word) => norm(word) === own));
    return group === undefined ? [own] : [...new Set([own, ...group.map(norm)])];
  });
  const sums = bm25Index(searched.map(documentTerms), groups.flat(), whole, norm);
  const scores = sums(groups);
  const byId = new Map(searched.map((note) => [note.id, note]));

  const words = new Set(tokens.filter((token) => !isCjkTerm(token)).map(norm));
  const names = subjectNames(searched, norm, language.nameWords);
  const named = names.filter((name) => name.words.every((word) => words.has(word)));
  const specific = named.filter((name) => !named.some((other) => other.words.length > name.words.length && name.words.every((word) => other.words.includes(word))));
  const resolved = [...new Set(specific.map((name) => name.id))];
  if (resolved.length === 0 && context.project !== null && byId.has(context.project)) resolved.push(context.project);
  const subjectWords = new Set(specific.flatMap((name) => name.words));
  const attributes = groups.filter((group) => !subjectWords.has(group[0]!));
  const attributeScores = attributes.length > 0 ? sums(attributes) : searched.map(() => 0);
  const related = resolved.length > 0 ? subjectNotes(resolved, searched, byId) : new Set<string>();

  const ranked = searched
    .map((note, index) => {
      const subject = related.has(note.id) ? attributeScores[index]! : 0;
      return { note, score: round4(scores[index]! + subject + boost(note, context)) };
    })
    .filter((entry) => entry.score !== 0)
    .map(({ note, score }) => ({ candidate: candidateFor(note, [], score), updated: stringValue(note.attributes.updated) ?? "" }))
    .sort((left, right) => right.candidate.score - left.candidate.score
      || compareCodePoints(right.updated, left.updated)
      || compareCodePoints(left.candidate.id, right.candidate.id))
    .map((entry) => entry.candidate);
  const terms = groups.flat();
  const ordered = belowSuperseders(ranked);
  const candidates = ordered.map((candidate, rank) => {
    const note = byId.get(candidate.id)!;
    const shown = rank < snippetsFor.first ? { ...candidate, snippets: searchSnippets(note, terms, groups, { norm, whole }, snippetsFor.carry) } : candidate;
    const confidence = note.type === "memory" ? note.attributes.confidence : undefined;
    return typeof confidence === "string" && CONFIDENCE.has(confidence) ? { ...shown, confidence } : shown;
  });
  const orgsOnly = specific.length > 0 && specific.every((name) => name.type === "org");
  const unresolved = resolved.length === 0 || orgsOnly ? unresolvedSubjects(searched, byId, names, words, groups, sums, ordered, context, orgsOnly ? specific : []) : null;
  return { candidates, unresolved };
}

function unresolvedSubjects(searched: readonly Note[], byId: ReadonlyMap<string, Note>, names: readonly SubjectName[], words: ReadonlySet<string>,
  groups: readonly (readonly string[])[], sums: Bm25Sums, ranked: readonly QueryCandidate[], context: QueryContext, orgs: readonly SubjectName[]): Unresolved | null {
  const nameWords = new Set(names.flatMap((name) => name.words));
  let asked: string[];
  let open: string[];
  if (orgs.length > 0) {
    const ids = new Set(orgs.map((name) => name.id));
    asked = [...new Set(orgs.flatMap((name) => name.words))];
    open = searched.filter((note) => note.type === "project" && links(note).some((id) => ids.has(id))).map((note) => note.id);
  } else {
    asked = [...words].filter((word) => nameWords.has(word));
    if (asked.length > 0) open = [...new Set(names.filter((name) => name.type === "project" && asked.every((word) => name.words.includes(word))).map((name) => name.id))];
    else if (context.project === null && context.area !== null) open = searched.filter((note) => note.type === "project" && note.attributes.area === context.area).map((note) => note.id);
    else return null;
  }
  if (open.length < 2) return null;
  const attributes = groups.filter((group) => !asked.includes(group[0]!));
  if (attributes.length === 0) return null;
  const items = attributes.map((group) => ({ scores: sums([group]), weight: sums.idf(group) }));
  const at = new Map(searched.map((note, index) => [note.id, index]));
  const rank = new Map(ranked.map((candidate, index) => [candidate.id, index]));
  const held = open.flatMap((id) => {
    let covered = 0;
    let best = Infinity;
    let holds: number[] = [];
    for (const note of subjectNotes([id], searched, byId)) {
      const own = items.flatMap((item, index) => (item.scores[at.get(note)!]! > 0 ? [index] : []));
      const weight = own.reduce((total, index) => total + items[index]!.weight, 0);
      const place = rank.get(note) ?? Infinity;
      if (weight > covered || (weight === covered && place < best)) { covered = weight; best = place; holds = own; }
    }
    return covered > 0 ? [{ id, covered, best, holds }] : [];
  });
  const top = held.reduce<(typeof held)[number] | null>((most, entry) => (most === null || entry.covered > most.covered
    || (entry.covered === most.covered && (entry.best < most.best || (entry.best === most.best && compareCodePoints(entry.id, most.id) < 0))) ? entry : most), null);
  const found = top === null ? [] : held.filter((entry) => 2 * entry.holds.filter((index) => top.holds.includes(index)).length >= top.holds.length);
  if (found.length < 2) return null;
  const subjects = found.sort((a, b) => a.best - b.best || compareCodePoints(a.id, b.id)).slice(0, 5).map(({ id }) => {
    const note = byId.get(id)!;
    return titleWithheld(note) ? { id, type: note.type, title: null, cite: citeLabel(note) } : { id, type: note.type, title: stringValue(note.attributes.title) };
  });
  return { subjects, more: found.length - subjects.length };
}

interface Matching { norm: (term: string) => string; whole: (term: string) => boolean }

function searchSnippets(note: Note, terms: readonly string[], groups: readonly (readonly string[])[], by: Matching, carry?: CarriedText): QuerySnippet[] {
  const given = (text: string, cut: (text: string) => string): Omit<QuerySnippet, "line"> => {
    if (carry === undefined) return { text: cut(text) };
    const whole = carry(text, note.path);
    return { text: cut(whole), whole };
  };
  const lineTerms = (text: string) => queryTerms(text).map(by.norm);
  const hitWords = (words: readonly string[]) => terms.some((term) => matches(words, term, by.whole));
  const offset = note.raw.slice(0, note.raw.length - note.body.length).split(/\r?\n/).length;
  const facts: QuerySnippet[] = [];
  const kept = note.attributes.facts;
  if (typeof kept === "object" && kept !== null && !Array.isArray(kept)) {
    const raw = note.raw.split(/\r?\n/);
    const factsAt = raw.findIndex((line) => /^facts:/.test(line));
    let blockEnd = factsAt + 1;
    while (blockEnd < raw.length && /^\s/.test(raw[blockEnd]!)) blockEnd++;
    for (const [name, value] of Object.entries(kept)) {
      if (typeof value === "object" && value !== null) continue;
      if (!hitWords(lineTerms(`${name} ${String(value)}`))) continue;
      const at = raw.findIndex((line, index) => index > factsAt && index < blockEnd && new RegExp(`^\\s+${name.replace(/[^\w]/g, "\\$&")}:`).test(line));
      facts.push({ line: (at === -1 ? factsAt : at) + 1, ...given(`facts.${name}: ${String(value)}`, (fact) => fact.slice(0, 200)) });
    }
  }
  const lines = note.body.split(/\r?\n/).flatMap((text, index) => {
    const words = lineTerms(text);
    if (!hitWords(words)) return [];
    return [{ index, text, items: groups.filter((group) => group.some((term) => matches(words, term, by.whole))).length }];
  }).sort((a, b) => b.items - a.items || a.index - b.index);
  const factCount = Math.min(facts.length, lines.length > 0 ? 2 : 3);
  const body = lines.slice(0, 3 - factCount).sort((a, b) => a.index - b.index);
  return [...facts.slice(0, factCount), ...body.map(({ index, text }) => ({ line: offset + index, ...given(text.trim(), (line) => around(line, terms, by)) }))];
}

function around(text: string, terms: readonly string[], by: Matching): string {
  if (text.length <= 200) return text;
  const word = /[\p{L}\p{N}]+/gu;
  let start = 0;
  for (let m = word.exec(text); m !== null; m = word.exec(text)) {
    if (terms.some((term) => matches(queryTerms(m![0]).map(by.norm), term, by.whole))) { start = m.index; break; }
  }
  if (start + 200 <= text.length && start < 80) return `${text.slice(0, 199)}…`;
  let from = Math.max(0, start - 80);
  const space = text.indexOf(" ", from);
  if (from > 0 && space !== -1 && space < start) from = space + 1;
  return `${from > 0 ? "…" : ""}${text.slice(from, from + 198)}${from + 198 < text.length ? "…" : ""}`.slice(0, 200);
}

export type ReadNote =
  | { id: string; status: "withheld"; reason: "unknown" | "restricted" | "not_eligible"; cause?: WithheldView["cause"]; rebuild?: WithheldView["rebuild"] }
  | { id: string; status: "ok"; type: string; title: string | null; path: string | null; cite?: string; lifecycle: string | null; assessment: string | null; date: string | null;
      restricted: boolean; superseded_by?: string; historical?: true; retired_on?: string; report_freshness?: { status: Freshness["status"]; message?: string }; frontmatter: Record<string, unknown>; body: string };

function freshnessOf(report: Note, notes: readonly Note[]): { status: Freshness["status"]; message?: string } {
  const freshness = reportFreshness(report, notes);
  return freshness.message === null ? { status: freshness.status } : { status: freshness.status, message: freshness.message };
}

export function retiredMemory(note: Note): boolean {
  return note.type === "memory" && note.attributes.lifecycle === "archived" && typeof note.attributes.retired_on === "string";
}

export function readIds(value: string): string[] {
  const ids = [...new Set(value.split(",").map((id) => id.trim()))];
  if (ids.some((id) => id === "") || ids.length > 20) throw new BrainError("USAGE", "--read takes 1 to 20 note ids separated by commas");
  return ids;
}

export function readNotes(notes: readonly Note[], ids: readonly string[], eligible: (note: Note) => Note | null,
  viewWithheld: (view: Note) => WithheldView | null): ReadNote[] {
  const byId = new Map(notes.map((note) => [note.id, note]));
  return ids.map((id): ReadNote => {
    const note = byId.get(id);
    if (note === undefined) return { id, status: "withheld", reason: "unknown" };
    if (note.type === "proposal") return { id, status: "withheld", reason: "not_eligible" };
    const view = note.type === "view" ? viewWithheld(note) : null;
    if (view !== null) return { id, status: "withheld", reason: "restricted", cause: view.cause, rebuild: view.rebuild };
    const kept = eligible(note);
    if (kept === null) return { id, status: "withheld", reason: note.type === "memory" || isSessionDocument(note) ? "not_eligible" : "restricted" };
    const target = supersededBy(note);
    const withheld = titleWithheld(kept);
    return {
      id, status: "ok", type: note.type, title: stringValue(kept.attributes.title), path: withheld ? null : note.path,
      ...(withheld ? { cite: citeLabel(kept) } : {}),
      lifecycle: stringValue(kept.attributes.lifecycle), assessment: stringValue(kept.attributes.assessment), date: stringValue(kept.attributes.date),
      restricted: kept !== note,
      ...(target === null ? {} : { superseded_by: target }),
      ...(note.type === "memory" && target !== null ? { historical: true as const } : {}),
      ...(target === null && retiredMemory(note) ? { historical: true as const, retired_on: String(note.attributes.retired_on) } : {}),
      ...(note.type === "view" && note.attributes.view_kind === "report" ? { report_freshness: freshnessOf(note, notes) } : {}),
      frontmatter: kept.attributes, body: kept.body,
    };
  });
}
