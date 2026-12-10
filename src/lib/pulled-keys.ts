import { isRecord } from "./input.ts";
import { SECRET_RULES } from "./secret-rules.ts";

const PRIVATE_KEY = "private-key";
const END_MARKER = /-----END (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/g;

export interface RemovedKeys {
  rule: string;
  count: number;
  to_end?: true;
}

export class KeyRemoval {
  private readonly counts = new Map<string, number>();
  private toEnd = false;

  text(value: string): string {
    return this.withoutBlocks(value).split("\n").map((line) => this.withoutTokens(line)).join("\n");
  }

  strings(value: unknown): unknown {
    if (typeof value === "string") return this.text(value);
    if (Array.isArray(value)) return value.map((entry) => this.strings(entry));
    if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, this.strings(entry)]));
    return value;
  }

  get total(): number {
    return [...this.counts.values()].reduce((sum, count) => sum + count, 0);
  }

  get removed(): RemovedKeys[] {
    return [...this.counts].sort(([a], [b]) => (a < b ? -1 : 1)).map(([rule, count]) => ({ rule, count, ...(rule === PRIVATE_KEY && this.toEnd ? { to_end: true as const } : {}) }));
  }

  private note(rule: string): string {
    this.counts.set(rule, (this.counts.get(rule) ?? 0) + 1);
    return `[key removed: ${rule}]`;
  }

  private withoutBlocks(value: string): string {
    const begin = new RegExp(SECRET_RULES.find((rule) => rule.id === PRIVATE_KEY)!.pattern);
    const end = new RegExp(END_MARKER);
    let out = "";
    let position = 0;
    for (let start = begin.exec(value); start !== null; start = begin.exec(value)) {
      out += value.slice(position, start.index) + this.note(PRIVATE_KEY);
      end.lastIndex = begin.lastIndex;
      if (end.exec(value) === null) {
        this.toEnd = true;
        return out;
      }
      position = end.lastIndex;
      begin.lastIndex = position;
    }
    return out + value.slice(position);
  }

  private withoutTokens(line: string): string {
    return SECRET_RULES.filter((rule) => rule.id !== PRIVATE_KEY).reduce((text, { id, pattern }) => text.replace(pattern, () => this.note(id)), line);
  }
}

export function withoutKeys(value: string): string {
  return new KeyRemoval().text(value);
}
