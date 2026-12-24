import { setupTokenTexts } from "../text/access.ts";
import { tokenProblem } from "./secure-store.ts";

export const TOKEN_PREFIX = "sk-ant-oat";
export const TOKEN_SHOWN = setupTokenTexts.all.en.shown;
const RUN = /sk-ant-oat[A-Za-z0-9._~+/=-]*/g;
const ALL_TOKEN_CHARACTERS = /^[A-Za-z0-9._~+/=-]+$/;
const CONTINUED = /^[A-Za-z0-9_-]+$/;
const NOT_A_WORD = /[0-9_-]|[A-Z].*[A-Z]|[a-z].*[A-Z]/;
const END_OF_SENTENCE = /^[A-Za-z][a-z]*\.$/;
const ELLIPSIS = /^(?:…|\.\.)/;
const FRAME_BEFORE = /^[\s│┃║|╭╮╰╯─━═]*/;
const FRAME_AFTER = /[\s│┃║|╭╮╰╯─━═]*$/;
const WRAPPED_WIDTH = 60;
const HIDDEN = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[ -/]*[0-Z\\^-~]|\r+(?=\n)|[\x00-\x08\x0b\x0c\x0e-\x1a\x1c-\x1f\x7f]/g;
const UNFINISHED = /\x1b(?:\][^\x07\x1b]*\x1b?|\[[0-?]*[ -/]*|[ -/]*)$/;
const COLOUR = /^\x1b\[[0-9;:]*m$/;

interface Screen {
  text: string;
  at: number[];
  end: number;
}

interface Piece {
  from: number;
  to: number;
}

interface FoundToken {
  pieces: Piece[];
  looksCut: boolean;
}

function screenOf(raw: string): Screen {
  const end = UNFINISHED.exec(raw)?.index ?? raw.length;
  const at: number[] = [];
  let text = "";
  const show = (from: number, to: number) => {
    for (let index = from; index < to; index += 1) at.push(index);
    text += raw.slice(from, to).replaceAll("\r", "\n");
  };
  let next = 0;
  for (const hidden of raw.slice(0, end).matchAll(HIDDEN)) {
    show(next, hidden.index);
    next = hidden.index + hidden[0].length;
  }
  show(next, end);
  return { text, at, end };
}

function linesOf(text: string): Piece[] {
  const lines: Piece[] = [];
  let from = 0;
  for (const line of text.split("\n")) {
    lines.push({ from, to: from + line.length });
    from += line.length + 1;
  }
  return lines;
}

function tokensIn(text: string): FoundToken[] {
  const lines = linesOf(text);
  const wide = (line: Piece) => text.slice(line.from, line.to).trimEnd().length >= WRAPPED_WIDTH;
  const inside = (line: Piece): Piece => {
    const from = line.from + FRAME_BEFORE.exec(text.slice(line.from, line.to))![0].length;
    return { from, to: from + text.slice(from, line.to).replace(FRAME_AFTER, "").length };
  };
  return [...text.matchAll(RUN)].map((run) => {
    const pieces = [{ from: run.index, to: run.index + run[0].length }];
    const first = lines.findIndex((line) => run.index >= line.from && run.index <= line.to);
    const rest = text.slice(pieces[0]!.to, lines[first]!.to);
    let looksCut = ELLIPSIS.test(rest) || run[0].endsWith("..");
    if (rest.replace(FRAME_BEFORE, "") !== "") return { pieces, looksCut };
    let filled = wide(lines[first]!);
    for (const line of lines.slice(first + 1)) {
      const piece = inside(line);
      const words = text.slice(piece.from, piece.to);
      if (!ALL_TOKEN_CHARACTERS.test(words) || END_OF_SENTENCE.test(words) || words.startsWith(TOKEN_PREFIX)) break;
      if (!filled || !CONTINUED.test(words) || !NOT_A_WORD.test(words)) looksCut = true;
      pieces.push(piece);
      filled = wide(line);
      if (!filled && !looksCut) break;
    }
    return { pieces, looksCut };
  });
}

export function tokenOf(raw: string): string | null {
  const { text } = screenOf(raw);
  const found = tokensIn(text).at(-1);
  if (found === undefined || found.looksCut) return null;
  const token = found.pieces.map(({ from, to }) => text.slice(from, to)).join("");
  return tokenProblem(token) === null ? token : null;
}

export class SetupTokenOutput {
  private raw = "";
  private shown = 0;
  private seen = false;
  private masked = new Set<number>();

  push(chunk: string): string {
    this.raw += chunk;
    if (this.seen) return "";
    const { text, at, end } = screenOf(this.raw);
    const start = text.indexOf(TOKEN_PREFIX);
    if (start !== -1) {
      this.seen = true;
      return withoutToken(this.take(at[start]!));
    }
    for (let size = Math.min(TOKEN_PREFIX.length - 1, text.length); size > 0; size -= 1) {
      if (TOKEN_PREFIX.startsWith(text.slice(text.length - size))) return withoutToken(this.take(at[text.length - size]!));
    }
    return withoutToken(this.take(end));
  }

  flush(): string {
    const { text, at } = screenOf(this.raw);
    let out = "";
    for (const { from, to } of tokensIn(text).flatMap(({ pieces }) => pieces)) {
      const [start, end] = [at[from]!, at[to - 1]! + 1];
      out += withoutToken(this.take(start));
      if (!this.masked.has(start)) out += setupTokenTexts().shown;
      this.masked.add(start);
      out += [...this.take(end).matchAll(HIDDEN)].map(([sequence]) => sequence).filter((sequence) => COLOUR.test(sequence)).join("");
    }
    return out + withoutToken(this.take(this.raw.length));
  }

  token(): string | null {
    return tokenOf(this.raw);
  }

  hid(): boolean {
    return this.masked.size > 0;
  }

  private take(until: number): string {
    const text = this.raw.slice(this.shown, until);
    this.shown = Math.max(this.shown, until);
    return text;
  }
}

function withoutToken(text: string): string {
  const unlessToken = (sequence: string) => (sequence.includes(TOKEN_PREFIX) ? "" : sequence);
  return text.replace(HIDDEN, unlessToken).replace(UNFINISHED, unlessToken);
}
