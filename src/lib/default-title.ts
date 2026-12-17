export const DEFAULT_TITLES: readonly string[] = ["Untitled", "Untitled capture", "New page"];

const EMPTY_BLOCK_LINE = /^[^\S\n]*<empty-block\s*\/>[^\S\n]*$/gm;

export function visibleText(text: string): string {
  return text.replace(/\p{Cf}/gu, "").replace(EMPTY_BLOCK_LINE, "").replace(/[\p{Zs}\t\u0085]+/gu, " ").trim().toLowerCase();
}

const NO_TEXT: ReadonlySet<string> = new Set(["", ...DEFAULT_TITLES.map(visibleText)]);

export const isNoText = (text: string | null | undefined): boolean => NO_TEXT.has(visibleText(text ?? ""));
