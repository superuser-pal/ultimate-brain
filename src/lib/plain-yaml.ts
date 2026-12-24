export type PlainValue = string | number | boolean | null | PlainValue[] | { [key: string]: PlainValue };
type Line = { indent: number; text: string };

const HAND_BACK = Symbol("hand back");
type Read<T> = T | typeof HAND_BACK;

const MAX_DEPTH = 12;
const UNUSUAL_CHARACTER = /[^\S \n]|[\0-\x08\x0e-\x1f\x7f-\x9f]/;
const KEY = /^([A-Za-z_][A-Za-z0-9_]{0,99}):(?: (.+))?$/;
const PLAIN_START = /^[\p{L}\p{N}^/(¿¡$]/u;
const UNSAFE_IN_PLAIN = /: | #|[: ]$/;
const FLOW_CHARACTER = /["'[\]{}]/;
const DOUBLE_QUOTED = /^"(?:[^"\\]|\\["\\nt])*"$/;
const SHORT_INTEGER = /^[0-9]{1,15}$/;
const OTHER_NUMBER = /^(?:[0-9]+|0o[0-7]+|0x[0-9a-fA-F]+|[0-9]+\.[0-9]*|[0-9]+(?:\.[0-9]*)?[eE][-+]?[0-9]+)$/;
const WORDS: ReadonlyMap<string, boolean | null> = new Map<string, boolean | null>([
  ["true", true], ["True", true], ["TRUE", true],
  ["false", false], ["False", false], ["FALSE", false],
  ["null", null], ["Null", null], ["NULL", null],
]);

export function readPlainYaml(source: string): Record<string, PlainValue> | null {
  if (UNUSUAL_CHARACTER.test(source)) return null;
  const lines: Line[] = [];
  for (const raw of source.split("\n")) {
    const text = raw.trimStart();
    if (text !== "") lines.push({ indent: raw.length - text.length, text });
  }
  if (lines.length === 0 || lines[0]!.indent !== 0) return null;
  let at = 0;

  const mapping = (indent: number, depth: number): Read<{ [key: string]: PlainValue }> => {
    const found: { [key: string]: PlainValue } = {};
    while (at < lines.length && lines[at]!.indent === indent) {
      const pair = KEY.exec(lines[at]!.text);
      if (pair === null) return HAND_BACK;
      const key = pair[1]!;
      if (key === "__proto__" || WORDS.has(key) || Object.hasOwn(found, key)) return HAND_BACK;
      at += 1;
      const value = pair[2] === undefined ? nested(indent, depth) : inline(pair[2]);
      if (value === HAND_BACK) return HAND_BACK;
      found[key] = value;
    }
    return endsHere(indent) ? found : HAND_BACK;
  };

  const nested = (indent: number, depth: number): Read<PlainValue> => {
    const next = lines[at];
    if (next === undefined) return null;
    const isItem = next.text.startsWith("- ");
    if (next.indent < indent || (next.indent === indent && !isItem)) return null;
    if (depth === MAX_DEPTH) return HAND_BACK;
    return isItem ? sequence(next.indent, depth + 1) : mapping(next.indent, depth + 1);
  };

  const sequence = (indent: number, depth: number): Read<PlainValue[]> => {
    const found: PlainValue[] = [];
    while (at < lines.length && lines[at]!.indent === indent && lines[at]!.text.startsWith("- ")) {
      const text = lines[at]!.text.slice(2);
      let value: Read<PlainValue>;
      if (KEY.test(text)) {
        lines[at] = { indent: indent + 2, text };
        value = mapping(indent + 2, depth + 1);
      } else {
        at += 1;
        value = inline(text);
      }
      if (value === HAND_BACK) return HAND_BACK;
      found.push(value);
    }
    return endsHere(indent) ? found : HAND_BACK;
  };

  const endsHere = (indent: number): boolean => at === lines.length || lines[at]!.indent <= indent;

  const read = mapping(0, 0);
  return read === HAND_BACK || at !== lines.length ? null : read;
}

function inline(text: string): Read<PlainValue> {
  if (text.startsWith("[")) return shortList(text);
  if (text.startsWith('"')) return quoted(text);
  return plain(text);
}

function quoted(text: string): Read<string> {
  if (!DOUBLE_QUOTED.test(text)) return HAND_BACK;
  return text.includes("\\") ? JSON.parse(text) as string : text.slice(1, -1);
}

function plain(text: string): Read<PlainValue> {
  if (!PLAIN_START.test(text) || UNSAFE_IN_PLAIN.test(text)) return HAND_BACK;
  if (WORDS.has(text)) return WORDS.get(text)!;
  if (SHORT_INTEGER.test(text)) return Number(text);
  return OTHER_NUMBER.test(text) ? HAND_BACK : text;
}

function shortList(text: string): Read<PlainValue[]> {
  if (!text.endsWith("]")) return HAND_BACK;
  const inner = text.slice(1, -1).trim();
  if (inner === "") return [];
  if (FLOW_CHARACTER.test(inner)) return HAND_BACK;
  const values: PlainValue[] = [];
  for (const part of inner.split(",")) {
    const value = plain(part.trim());
    if (value === HAND_BACK) return HAND_BACK;
    values.push(value);
  }
  return values;
}
