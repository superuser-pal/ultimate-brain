import type { CarriedSection } from "../lib/carried-note.ts";
import { estimateTokens } from "../lib/recall.ts";

export const PART_WORDS = 1_500;
export const PART_TOKENS = 4_500;
export const MOST_SECTIONS = 50;

const WORD = /\S+/g;

export const wordsIn = (text: string): number => text.match(WORD)?.length ?? 0;
const fits = (text: string): boolean => wordsIn(text) <= PART_WORDS && estimateTokens(text) <= PART_TOKENS;

export interface Part { text: string; end: number; wholeLines: string }

export function partAt(whole: string, at: number): Part {
  let end = at;
  while (end < whole.length) {
    const next = lineEnd(whole, end);
    if (!fits(whole.slice(at, next))) break;
    end = next;
  }
  if (end < whole.length && whole.slice(at, end).trim() === "") end = cutInLine(whole, at, lineEnd(whole, end));
  const from = at === 0 ? 0 : whole.lastIndexOf("\n", at - 1) + 1;
  return { text: whole.slice(at, end), end, wholeLines: whole.slice(from, at === end ? end : lineEnd(whole, end - 1)) };
}

function lineEnd(whole: string, at: number): number {
  const newline = whole.indexOf("\n", at);
  return newline === -1 ? whole.length : newline + 1;
}

function cutInLine(whole: string, at: number, end: number): number {
  let best = at;
  for (const word of whole.slice(at, end).matchAll(WORD)) {
    const after = at + word.index + word[0].length;
    if (!fits(whole.slice(at, after))) break;
    best = after;
  }
  if (best > at) return best;
  let cut = at;
  let bytes = 0;
  for (const character of whole.slice(at, end)) {
    bytes += Buffer.byteLength(character, "utf8");
    if (bytes > PART_TOKENS * 3) break;
    cut += character.length;
  }
  return cut;
}

export function textOfSections(sections: readonly CarriedSection[]): string {
  return sections.map((section) => section.text).join("\n");
}

export function startsOf(sections: readonly CarriedSection[]): { heading: string | null; words: number; at: number }[] {
  let at = 0;
  return sections.flatMap((section) => {
    const start = { heading: section.heading, words: wordsIn(section.text), at };
    at += section.text.length + 1;
    return section.starts ? [start] : [];
  });
}
