// Adapted from claude-obsidian scripts/bm25-index.py (`_script_runs`, `_cjk_ngrams`) at commit 2e545563172f97f02ecaaaab376ceea1246a0583, MIT License, Copyright (c) 2026 AgriciDaniel.

const CJK: ReadonlyArray<readonly [number, number]> = [
  [0x1100, 0x11ff], [0x3040, 0x309f], [0x30a0, 0x30ff], [0x3100, 0x312f], [0x3130, 0x318f], [0x31a0, 0x31bf],
  [0x31f0, 0x31ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa960, 0xa97f], [0xac00, 0xd7af], [0xd7b0, 0xd7ff],
  [0xf900, 0xfaff], [0xff66, 0xff9f], [0x20000, 0x2fa1f], [0x30000, 0x323af],
];

const ANY_CJK = new RegExp(`[${CJK.map(([start, end]) => `\\u{${start.toString(16)}}-\\u{${end.toString(16)}}`).join("")}]`, "u");

function isCjk(char: string): boolean {
  const code = char.codePointAt(0)!;
  return CJK.some(([start, end]) => code >= start && code <= end);
}

export function isCjkTerm(term: string): boolean {
  return term.length > 0 && isCjk(term);
}

function ngrams(chars: readonly string[]): string[] {
  const out: string[] = [];
  for (const size of [1, 2, 3]) for (let i = 0; i + size <= chars.length; i++) out.push(chars.slice(i, i + size).join(""));
  return out;
}

export function withCjkNgrams(text: string, words: (text: string) => string[]): string[] {
  const normalized = text.normalize("NFKC");
  if (!ANY_CJK.test(normalized)) return words(normalized);
  const other: string[] = [];
  const grams: string[] = [];
  let run: string[] = [];
  let cjk = false;
  const flush = () => {
    if (run.length === 0) return;
    if (cjk) grams.push(...ngrams(run));
    else other.push(run.join(""));
    run = [];
  };
  for (const char of normalized) {
    const next = isCjk(char);
    if (run.length > 0 && next !== cjk) flush();
    cjk = next;
    run.push(char);
  }
  flush();
  return [...words(other.join(" ")), ...grams];
}
