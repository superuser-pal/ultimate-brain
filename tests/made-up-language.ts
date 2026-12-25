import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { Texts } from "../src/text/language.ts";
import * as words from "../src/text/words.ts";

const TEXTS = join(import.meta.dirname, "..", "src", "text");
const [OPEN, CLOSE] = ["⟦", "⟧"];
type Value = string | readonly string[] | ((...given: unknown[]) => string) | { [key: string]: Value };

const marked = (text: string): string => text.split("\n").map((line) => (/\p{L}/u.test(line) ? `${OPEN}${line}${CLOSE}` : line)).join("\n");

function sentencesIn(given: unknown): string[] {
  if (typeof given === "string") return /\p{L}{2,}\s+\p{L}{2,}/u.test(given) ? [given] : [];
  if (given === null || typeof given !== "object") return [];
  return Object.values(given).flatMap(sentencesIn);
}

const exposed = (text: string, given: readonly unknown[]): string =>
  [...new Set(given.flatMap(sentencesIn))].sort((a, b) => b.length - a.length).reduce((said, inside) => said.replaceAll(inside, `${CLOSE}${inside}${OPEN}`), marked(text));

function made(value: Value): Value {
  if (typeof value === "string") return marked(value);
  if (typeof value === "function") return (...given) => exposed(value(...given), given);
  if (Array.isArray(value)) return value.map(marked);
  return Object.fromEntries(Object.entries(value).map(([key, inside]) => [key, made(inside)]));
}

export async function speakMadeUp(): Promise<string[]> {
  const names: string[] = [];
  for (const file of readdirSync(TEXTS).sort()) {
    const area: Record<string, unknown> = await import(pathToFileURL(join(TEXTS, file)).href);
    for (const [name, value] of Object.entries(area)) {
      const all = typeof value === "function" ? (value as Partial<Texts<never>>).all as { es: { [key: string]: Value } } | undefined : undefined;
      if (all === undefined) continue;
      Object.assign(all.es, made(all.es));
      names.push(name);
    }
  }
  return names;
}

function spanishWords(value: unknown, found: string[] = []): string[] {
  if (value === null || typeof value !== "object") return found;
  if ("en" in value && "es" in value && typeof value.es === "string") found.push(value.es);
  else for (const inside of Object.values(value)) spanishWords(inside, found);
  return found;
}
const WORDS = [...new Set(spanishWords(words))].sort((a, b) => b.length - a.length);

function outsideMarks(text: string): string {
  let depth = 0;
  let out = "";
  for (const char of text) {
    if (char === "\n") { depth = 0; out += char; }
    else if (char === OPEN) { depth += 1; out += " "; }
    else if (char === CLOSE) depth -= 1;
    else if (depth <= 0) out += char;
  }
  return out;
}

const bounded = (text: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu");

export function unmarked(text: string, content: readonly string[]): string[] {
  const known = [...content].sort((a, b) => b.length - a.length).filter((each) => /\p{L}/u.test(each));
  let left = outsideMarks(text).replace(/`[^`]*`/g, " ").replace(/\]\([^)]*\)/g, "] ").replace(/<!--.*?-->/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/\b[a-z]{2,5}-[0-9a-z]{8}\b/g, " ");
  for (const each of [...known, ...WORDS]) left = left.replace(bounded(each), " ");
  left = left.replace(/\S*[\\/]\S*/g, " ").replace(/\S+\.(?:md|json|txt|yml)\b/g, " ");
  return left.split("\n").filter((line) => /\p{L}{3,}/u.test(line)).map((line) => line.trim().replace(/\s+/g, " "));
}
