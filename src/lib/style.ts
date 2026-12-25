import { languageOf } from "../text/language.ts";

export interface Style { preset: "standard" | "simple"; explain: string; length: string; directness: string }

const DIALS = {
  explain: ["expert", "some", "plain"],
  length: ["short", "normal", "full"],
  directness: ["answer-first", "context-first"],
} as const;
type Dial = keyof typeof DIALS;

const PRESETS: Record<Style["preset"], Record<Dial, string>> = {
  standard: { explain: "some", length: "normal", directness: "context-first" },
  simple: { explain: "plain", length: "short", directness: "answer-first" },
};

const LINES: Record<Dial, Record<string, string>> = {
  explain: {
    expert: "Don't define terms: the user knows them.",
    plain: "Use plain words and no jargon. When a term is needed, explain it with a short example the first time you use it.",
  },
  length: {
    short: "Keep answers short: show at most five items at a time, say how many more there are, and show them when the user says \"more\".",
    full: "Give full answers: the details and the reasons, not only the outcome.",
  },
  directness: {
    "answer-first": "Put the answer or the next action on the first line. In work with several steps, say where the user is (\"step 3 of 5\") in every reply.",
  },
};

const SPANISH = "Answer in Spanish, with «tú». When a skill gives a sentence, a question or a screen in English for the user, say it in Spanish: same content, order, numbers, names, `code` and Markdown. Sentences you write for a person are in Spanish too, also inside a file for `brain`: a review, a report, a proposal's title and reason. A note is in the language of the brain's `Language:` line, and a quote in its own. The product's words are in `.agents/skills/brain-query/references/words-es.md`: use those, and never translate a command, a key, an option, a mark like `Source:`, a path or a file name.";
const settingsOf = (lines: readonly string[]): string => (lines.includes(SPANISH) ? "`settings.style` and `settings.language`" : "`settings.style`");

export const STYLE_START = "<!-- ultimate-brain:style:start -->";
export const STYLE_END = "<!-- ultimate-brain:style:end -->";
const RULES_START = /^<!-- ultimate-brain:rules:start\b[^\n]*-->$/gm;
const RULES_END = "<!-- ultimate-brain:rules:end -->";

export function effectiveStyle(config: Record<string, unknown>): Style {
  const settings = isRecord(config.settings) ? config.settings : {};
  const stored = isRecord(settings.style) ? settings.style : {};
  const preset = stored.preset === "simple" ? "simple" : "standard";
  const value = (dial: Dial): string => {
    const set = stored[dial];
    return typeof set === "string" && (DIALS[dial] as readonly string[]).includes(set) ? set : PRESETS[preset][dial];
  };
  return { preset, explain: value("explain"), length: value("length"), directness: value("directness") };
}

export function styleLines(config: Record<string, unknown>): string[] {
  const style = effectiveStyle(config);
  const spoken = languageOf(config) === "es" ? [SPANISH] : [];
  return [...spoken, ...(Object.keys(DIALS) as Dial[]).flatMap((dial) => LINES[dial][style[dial]] ?? [])];
}

export function styleBlock(lines: readonly string[]): string {
  return [
    STYLE_START,
    "## How to answer me",
    "",
    `Written by \`brain\` from ${settingsOf(lines)} in \`brain.json\`; edits inside this block are overwritten. To change it, ask in this brain ("talk to me more simply", "shorter answers", "go back to normal"). It shapes your own words only: show text a command returns, such as a report, exactly as it is.`,
    "",
    ...lines.map((line) => `- ${line}`),
    STYLE_END,
  ].join("\n");
}

export function styleParagraph(lines: readonly string[]): string {
  return [
    `The user's response style, from the brain's ${settingsOf(lines)}. It shapes your own words only; show text a command returns exactly as it is.`,
    ...lines.map((line) => `- ${line}`),
  ].join("\n");
}

export type StyleAction = "created" | "updated" | "removed" | "unchanged";

export function withStyleBlock(text: string, lines: readonly string[]): { text: string; action: StyleAction } | undefined {
  const rulesStarts = [...text.matchAll(RULES_START)].map((match) => match.index!);
  const rulesEnds = lineStarts(text, RULES_END);
  if (rulesStarts.length !== 1 || rulesEnds.length !== 1 || rulesEnds[0]! < rulesStarts[0]!) return undefined;
  const rulesEnd = rulesEnds[0]! + RULES_END.length;
  const starts = lineStarts(text, STYLE_START);
  const ends = lineStarts(text, STYLE_END);
  if (starts.length > 1 || ends.length > 1 || starts.length !== ends.length) return undefined;

  if (starts.length === 0) {
    if (lines.length === 0) return { text, action: "unchanged" };
    return { text: `${text.slice(0, rulesEnd)}\n\n${styleBlock(lines)}${text.slice(rulesEnd)}`, action: "created" };
  }
  const start = starts[0]!;
  const end = ends[0]! + STYLE_END.length;
  if (end < start || start < rulesEnd) return undefined;
  if (lines.length > 0) {
    const next = `${text.slice(0, start)}${styleBlock(lines)}${text.slice(end)}`;
    return { text: next, action: next === text ? "unchanged" : "updated" };
  }
  const blankBefore = text.slice(0, start).endsWith("\n\n");
  if (text[end] === "\n") return { text: `${text.slice(0, blankBefore ? start - 1 : start)}${text.slice(end + 1)}`, action: "removed" };
  return { text: `${text.slice(0, blankBefore ? start - 2 : start)}${text.slice(end)}`, action: "removed" };
}

function lineStarts(text: string, marker: string): number[] {
  const out: number[] = [];
  let at = 0;
  for (const line of text.split("\n")) {
    if (line === marker) out.push(at);
    at += line.length + 1;
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
