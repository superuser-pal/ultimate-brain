import { tokenProblem } from "./secure-store.ts";

export const TOKEN_PREFIX = "sk-ant-oat";
export const TOKEN_SHOWN = "(the token: kept, not shown)";
const RUN = /sk-ant-oat[A-Za-z0-9._~+/=-]*/g;
const CONTINUED = /^[A-Za-z0-9_-]+$/;
const NOT_A_WORD = /[0-9_-]|[A-Z].*[A-Z]|[a-z].*[A-Z]/;
const FRAME = /[\s│┃║|╭╮╰╯─━═]/g;
const WRAPPED_WIDTH = 60;

export function plainText(raw: string): string {
  return raw
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b[@-_]/g, "")
    .replace(/\r\n?/g, "\n");
}

export function tokenPieces(raw: string): string[] | null {
  const lines = plainText(raw).split("\n");
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index]!;
    const found = [...line.matchAll(RUN)].at(-1);
    if (found === undefined) continue;
    const pieces = [found[0]];
    const rest = line.slice(found.index! + found[0].length).replace(FRAME, "");
    if (rest === "" && line.trimEnd().length >= WRAPPED_WIDTH) {
      for (let next = index + 1; next < lines.length; next += 1) {
        const piece = lines[next]!.replace(FRAME, "");
        if (!CONTINUED.test(piece) || !NOT_A_WORD.test(piece)) break;
        pieces.push(piece);
        if (lines[next]!.trimEnd().length < WRAPPED_WIDTH) break;
      }
    }
    return pieces;
  }
  return null;
}

export function tokenOf(raw: string): string | null {
  const pieces = tokenPieces(raw);
  if (pieces === null) return null;
  const token = pieces.join("");
  return tokenProblem(token) === null ? token : null;
}

export class SetupTokenOutput {
  private raw = "";
  private shown = 0;
  private seen = false;

  push(chunk: string): string {
    this.raw += chunk;
    if (this.seen) return "";
    const from = Math.max(0, this.shown - TOKEN_PREFIX.length);
    const at = this.raw.indexOf(TOKEN_PREFIX, from);
    if (at !== -1) {
      this.seen = true;
      return this.take(at);
    }
    let held = 0;
    for (let size = Math.min(TOKEN_PREFIX.length - 1, this.raw.length); size > 0; size -= 1) {
      if (TOKEN_PREFIX.startsWith(this.raw.slice(this.raw.length - size))) {
        held = size;
        break;
      }
    }
    return this.take(this.raw.length - held);
  }

  flush(): string {
    const pieces = tokenPieces(this.raw) ?? [];
    let text = this.raw.slice(this.shown);
    this.shown = this.raw.length;
    text = text.replace(RUN, TOKEN_SHOWN);
    for (const piece of pieces.slice(1)) {
      text = text.replace(new RegExp(`(^|[^A-Za-z0-9._~+/=-])${escape(piece)}(?=$|[^A-Za-z0-9._~+/=-])`, "gm"), `$1${TOKEN_SHOWN}`);
    }
    return text;
  }

  token(): string | null {
    return tokenOf(this.raw);
  }

  private take(until: number): string {
    const text = this.raw.slice(this.shown, until);
    this.shown = until;
    return text;
  }
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
