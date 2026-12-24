import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { median } from "../retrieval-0.13/lib.mjs";

export const LIMIT = 10;
export const GATES = { fact: 18, paraphrase: 18 };
export const EVERYTHING = (note) => note;

export async function searcher(checkout) {
  const load = (path) => import(pathToFileURL(join(resolve(checkout), "src/lib", path)).href);
  const query = await load("query.ts");
  const { scanNotes } = await load("notes.ts");
  const spanish = existsSync(join(resolve(checkout), "src/lib/spanish.ts")) ? await load("spanish.ts") : null;
  const types = query.queryTypes(undefined);
  const isSpanish = (question) => spanish !== null && spanish.languageOf(question) === spanish.SPANISH;
  const search = (notes, question, caller = {}) => {
    const context = { repo: null, project: caller.project ?? null, area: caller.area ?? null };
    const language = spanish?.languageOf(question);
    const tokens = language === undefined ? query.queryTerms(question) : language.terms(question);
    return { tokens, ...query.searchCandidates(notes, tokens, types, context, EVERYTHING, ...(language === undefined ? [] : [undefined, language])) };
  };
  return { load, isSpanish, search, notesOf: async (brain) => (await scanNotes(brain)).notes };
}

export const englishSet = () => JSON.parse(readFileSync(new URL("../retrieval-0.13/cases.json", import.meta.url), "utf8"));

export function scoreCase(c, found, ids) {
  const top = found.candidates.slice(0, LIMIT).map(({ id }) => id);
  if (c.kind === "clarify") {
    const seen = c.subjects.filter(({ evidence }) => evidence.some((key) => top.includes(ids[key]))).length;
    const named = c.subjects.filter(({ key }) => found.unresolved?.subjects.some(({ id }) => id === ids[key])).length;
    return { ok: seen >= 2 || named >= 2, rank: null };
  }
  const ranks = c.sets.filter((set) => set.every((key) => top.includes(ids[key]))).map((set) => Math.max(...set.map((key) => top.indexOf(ids[key]))) + 1);
  return { ok: ranks.length > 0, rank: ranks.length > 0 ? Math.min(...ranks) : null };
}

export function auditCase(c, notes, ids) {
  if (c.sets === undefined) return c.subjects.flatMap(({ key, evidence }) => [key, ...evidence]).filter((key) => !notes.has(ids[key])).map((key) => `${c.id}: no note ${key}`);
  if (!c.fact) return [`${c.id}: no fact to check`];
  return c.sets.flat().flatMap((key) => {
    const note = notes.get(ids[key]);
    if (note === undefined) return [`${c.id}: no note ${key}`];
    return new RegExp(c.fact, "i").test(note.raw) ? [] : [`${c.id}: ${key} does not hold /${c.fact}/`];
  });
}

export function tally(rows) {
  const ranked = rows.filter(({ rank }) => rank !== null);
  return { found: rows.filter(({ ok }) => ok).length, of: rows.length, first: ranked.filter(({ rank }) => rank === 1).length, mrr: ranked.reduce((sum, { rank }) => sum + 1 / rank, 0) / (rows.length || 1) };
}

export function pairedRatios(pairs) {
  const ratios = pairs.map(({ before, after }) => after / before).sort((a, b) => a - b);
  const n = ratios.length;
  const reach = 0.98 * Math.sqrt(n);
  const low = ratios[Math.max(0, Math.floor(n / 2 - reach))];
  const high = ratios[Math.min(n - 1, Math.ceil(n / 2 + reach))];
  return { median: median(ratios), low, high, width: high - low };
}
