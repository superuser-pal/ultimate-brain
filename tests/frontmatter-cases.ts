export type Random = () => number;

export function seeded(seed: number): Random {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)]!;

export const VALUES = [
  "", "0", "1", "-1", "+1", "007", "00", "123456789012345", "1234567890123456", "12345678901234567890", "1.5", "1.", ".5", "-.5", "1e5", "1E+5", "1.5e-3", "1e", "0x1F", "0xZZ", "0o17", "0o8", "0b11", "1_000", "1,000",
  ".inf", "-.inf", ".nan", "Infinity", "NaN", "٣", "²", "½",
  "2026-12-24", "2026-12-24T10:00:00Z", "2026-12-24 10:00:00", "2026-02", "12:30", "12:30:45",
  "true", "True", "TRUE", "tRUE", "false", "False", "FALSE", "null", "Null", "NULL", "nULL", "~", "yes", "no", "on", "off", "y", "n",
  "local", "shared", "\"local\"", "'local'", "local ", " local", "local # why", "local#why", "local #", "# local", "local:", "local: x", "local:x", "local :x", ": local", ":local",
  "\"a\\nb\"", "\"a\\tb\"", "\"a\\\\b\"", "\"a\\\"b\"", "\"a\\/b\"", "\"\\u00e9\"", "\"\\x41\"", "\"\\e\"", "\"\\q\"", "\"a", "a\"", "\"a\" b", "\"a\" # c", "\"a\"#c", "\"\"", "\"a: b\"", "\"#\"", "\" a \"", "\"a\"\"b\"",
  "'a'", "'it''s'", "'a", "''", "'a' b",
  "[]", "[ ]", "[a]", "[a, b]", "[a,b]", "[ a , b ]", "[a, ]", "[, a]", "[a,, b]", "[a", "a]", "[a]]", "[[a], b]", "[a, [b]]", "[a, {b: c}]", "[a: b]", "[a:b]", "[a:, b]", "[a:]", "[\"a\", b]", "[\"a, b\"]", "['a']", "[1, true, null, x]", "[1.5]", "[007, 0x1]", "[~]", "[-]", "[- a]", "[a # c]", "[a#c]", "[#c]", "[a, #c]", "[a] b", "[a] # c", "[*x]", "[&x a]", "[!!str 1]", "[a  b]", "[?a]", "[? a]", "[2026-12-24]", "[a-b, prj-1x2y3z4w]", "[http://a.b/c?d=e]",
  "{}", "{a: b}", "{a}", "{a: b", "&x a", "&x", "*x", "*missing", "!!str 1", "!!int \"1\"", "!!binary aGk=", "!t a", "!", "|", ">", "|-", ">+2", "| # c", "- a", "-", "- ", "-a", "? a", "?", "?a", "%a", "@a", "`a`", ", a", "= a", "<< a", "...", "---", "--- a", "a ---",
  "Reunión en España", "¿Cuándo?", "¡Ya!", "日本語", "e\u0301", "a\u00a0b", "\u00a0a", "a\u00a0", "\ufeffa", "a\u200bb", "a\u2028b", "a\u0085b", "a\u0000b", "a\u0007b", "a\u007fb", "😀 a", "a 😀", "\t", "a\tb", "\ta", "a\t", "a\t# c", "a\r", "a\\nb", "a\\", "(a) b", "/a/b", "$5", "€5", "^[src-1#¶2:ab]", "«a»", "“a”", "a, b", "a [b] {c}", "a & b * c", "a | b > c", "a ! b % c", "a - b", "a ? b", "a 'b' \"c\"", "x".repeat(1100), "constructor", "__proto__", "toString",
] as const;

export const KEYS = [
  "id", "type", "reach", "lifecycle", "a", "b", "_c", "a1", "A", "é", "a-b", "a b", "a.b", "1", "1a", "true", "null", "Null", "~", "\"a\"", "'a'", "\"reach\"", "? a", "- a", "&x a", "*x", "!!str a", "<<", "__proto__", "constructor", "hasOwnProperty", "[a]", "{a: b}", "", "a ", "reach ", "reach\u00a0", "k".repeat(100), "k".repeat(101), "k".repeat(1030),
] as const;

const INDENTS = ["", "", "", "  ", "  ", "    ", " ", "   ", "      ", "\t", "\u00a0", "\u3000"] as const;
const WHOLE_LINES = ["", "", " ", "   ", "\t", "\u00a0", "# note", "  # note", "...", "  continued", "- a", "- ", "-", "  - a", "    - a", "- a: 1", "  - a: b", "- - a", "-  a", "-\ta", "}", "]", "%YAML 1.1", "\"a\": 1", "a:b", "a", "a : b", "a:  b", "a:\tb"] as const;
const NASTY = ["\"", "'", ":", ": ", " #", "#", "-", "- ", "[", "]", "{", "}", ",", "&", "*", "!", "|", ">", "%", "@", "`", "?", "\\", "\n", "\n\n", "\n ", "\n  ", "\n- ", " ", "  ", "\t", "\r", "\r\n", "\u00a0", "\ufeff", "\u2028", "\u0085", "\u0000", "é", "e\u0301", "語", "😀", "0", ".", "e", "~", "null", "---", "...", "<<"] as const;

export function madeUp(random: Random): string {
  const rare = random() < 0.4;
  const key = () => rare ? pick(random, KEYS) : pick(random, KEYS.slice(0, 9));
  const line = (): string => {
    const roll = random();
    if (roll < 0.12) return pick(random, WHOLE_LINES);
    const indent = pick(random, rare ? INDENTS : INDENTS.slice(0, 6));
    if (roll < 0.3) return `${indent}- ${pick(random, VALUES)}`;
    if (roll < 0.4) return `${indent}- ${key()}: ${pick(random, VALUES)}`;
    if (roll < 0.55) return `${indent}${key()}:`;
    return `${indent}${key()}: ${pick(random, VALUES)}`;
  };
  const ending = random() < 0.05 ? "\r\n" : "\n";
  return Array.from({ length: 1 + Math.floor(random() * 7) }, line).map((text) => `${text}${ending}`).join("");
}

export function wellFormed(random: Random, indent = "", depth = 0): string {
  const step = pick(random, [" ", "  ", "  ", "   ", "    "]);
  const keys = new Set(Array.from({ length: 1 + Math.floor(random() * 4) }, () => pick(random, ["id", "type", "reach", "facts", "timeline", "_x", "a1", "constructor"])));
  return [...keys].map((key) => {
    const roll = random();
    if (depth < 4 && roll < 0.2) return `${indent}${key}:\n${wellFormed(random, indent + step, depth + 1)}`;
    if (depth < 4 && roll < 0.35) {
      const own = indent + pick(random, ["", step]);
      const items = Array.from({ length: 1 + Math.floor(random() * 3) }, () => random() < 0.5 ? `${own}- ${pick(random, VALUES)}\n` : `${own}- ${wellFormed(random, `${own}  `, depth + 1).slice(own.length + 2)}`);
      return `${indent}${key}:\n${items.join("")}`;
    }
    if (roll < 0.42) return `${indent}${key}:\n`;
    return `${indent}${key}: ${pick(random, VALUES)}\n${random() < 0.05 ? "\n" : ""}`;
  }).join("");
}

export function damaged(random: Random, source: string): string {
  let text = source;
  for (let edits = 1 + Math.floor(random() * 3); edits > 0; edits -= 1) {
    const at = Math.floor(random() * (text.length + 1));
    const removed = random() < 0.5 ? 0 : Math.floor(random() * 6);
    text = text.slice(0, at) + (random() < 0.75 ? pick(random, NASTY) : "") + text.slice(at + removed);
  }
  return text;
}
