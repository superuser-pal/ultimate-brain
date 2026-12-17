import type { Note } from "./notes.ts";

export const MARKITDOWN_TABLES = "> Converted by MarkItDown, which doesn't keep a PDF's tables: a table in the original reads as lines of values here.";
const COMMENTS_ONLY = /^\s*(?:<!--[\s\S]*?-->\s*)+$/;
const BLOCK_LINE = /^(?:\s*(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\||<)| {2,}|\t)/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const FENCE = /^\s*(```|~~~)/;
const FULL_SHARE = 0.75;
const WIDTH_PERCENTILE = 0.9;

type Line = { text: string; kind: "code" | "blank" | "block" | "text" };

export function isPdfSource(source: Note | undefined): boolean {
  return source?.type === "source" && typeof source.attributes.file_name === "string" && /\.pdf$/i.test(source.attributes.file_name);
}

export function garbledLineCount(count: number): string {
  return count === 1 ? "1 line the scan couldn't read is left out here; the brain keeps it." : `${count} lines the scan couldn't read are left out here; the brain keeps them.`;
}

const LEADERS = /[.·…_-](?:\s*[.·…_-])+/gu;
const CONTENTS_ENTRY = /[.·…_-](?:\s*[.·…_-])+\s*(?:\p{N}+|[ivxlcdm]+|[IVXLCDM]+)$/u;
const NUMERIC = /^(?=.*\p{N})[\p{N}\s.,;:()[\]%+\-/$€£#]+$/u;
const SHORTEST_GARBLED = 6;

function garbled(text: string): boolean {
  if (text.includes("\uFFFD")) return true;
  const kept = text.replace(LEADERS, " ");
  const shown = [...kept.replace(/\s+/g, "")];
  if (shown.length < SHORTEST_GARBLED || NUMERIC.test(kept)) return false;
  return shown.filter((character) => /[\p{L}\p{N}]/u.test(character)).length * 2 < shown.length;
}

function linesOf(text: string): { lines: Line[]; left: number } {
  const lines: Line[] = [];
  let fence: string | null = null;
  let left = 0;
  for (const raw of text.split("\n")) {
    const marker = FENCE.exec(raw)?.[1];
    if (marker !== undefined) { fence = fence === null ? marker : fence === marker ? null : fence; lines.push({ text: raw, kind: "code" }); continue; }
    if (fence !== null) { lines.push({ text: raw, kind: "code" }); continue; }
    const line = raw.replaceAll("\f", "").replace(/\s+$/, "");
    if (COMMENTS_ONLY.test(line)) continue;
    if (line === "") { lines.push({ text: "", kind: "blank" }); continue; }
    if (BLOCK_LINE.test(line) || RULE.test(line) || CONTENTS_ENTRY.test(line)) { lines.push({ text: line, kind: "block" }); continue; }
    if (garbled(line)) { left += 1; continue; }
    lines.push({ text: line, kind: "text" });
  }
  return { lines, left };
}

function widthOf(lines: readonly Line[]): number {
  const lengths = lines.filter((line) => line.kind === "text").map((line) => [...line.text].length).sort((a, b) => a - b);
  return lengths.length === 0 ? 0 : lengths[Math.ceil(lengths.length * WIDTH_PERCENTILE) - 1]!;
}

export function pdfDocumentMarkdown(text: string, converter: unknown, tail = ""): string {
  const { lines, left } = linesOf(text);
  const full = widthOf(lines) * FULL_SHARE;
  const out: string[] = [];
  let joinable = false;
  for (const line of lines) {
    if (line.kind === "blank" && (out.length === 0 || out.at(-1) === "")) { joinable = false; continue; }
    if (line.kind === "text" && joinable) {
      const previous = out.at(-1)!;
      out[out.length - 1] = /\p{L}-$/u.test(previous) ? `${previous}${line.text}` : `${previous} ${line.text}`;
    } else out.push(line.text);
    joinable = line.kind === "text" && [...line.text].length >= full;
  }
  while (out.at(-1) === "") out.pop();
  const opening = typeof converter === "string" && converter.startsWith("markitdown") ? [MARKITDOWN_TABLES, ""] : [];
  const page = `${[...opening, ...out].join("\n")}\n${tail}`;
  return left > 0 ? `${page.replace(/\n+$/, "")}\n\n${garbledLineCount(left)}\n` : page;
}
