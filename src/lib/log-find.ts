import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Warning } from "./command.ts";
import { BrainError } from "./errors.ts";
import { ID_PREFIXES } from "./ids.ts";
import { parseLogLine, type ParsedLogLine } from "./log.ts";
import { samePage } from "./minutes-check.ts";
import { staysEnglish } from "../text/language.ts";
import { warningTexts } from "../text/remaining.ts";

const BRAIN_ID = new RegExp(`^(?:${ID_PREFIXES.join("|")}|fac)-[0-9a-hjkmnp-tv-z]{8}$`);
const PAGE_ID = /^[0-9a-f]{8}(-?)[0-9a-f]{4}\1[0-9a-f]{4}\1[0-9a-f]{4}\1[0-9a-f]{12}$/i;
const HASH = /^(?:sha256:)?[0-9a-f]{12,64}$/i;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const WEEK = /^\d{4}-W\d{2}$/;
const CODES = /^[a-z][a-z0-9_-]*(?:,[a-z][a-z0-9_-]*)*$/;
const COUNT = /^\d+$/;
const OP_WHATEVER_THE_SPACING = /^\s*-\s*\S+\s+(\S+)/;

type Form = (value: string) => boolean;
const isId: Form = (value) => BRAIN_ID.test(value) || PAGE_ID.test(value);
const isHash: Form = (value) => HASH.test(value);
const isCount: Form = (value) => COUNT.test(value);
const isCodeOrCount: Form = (value) => CODES.test(value) || COUNT.test(value);

const keysOf = (keys: string, form: Form): Array<[string, Form]> => keys.split(" ").map((key) => [key, form]);

export const SHOWN_KEYS: ReadonlyMap<string, Form> = new Map([
  ...keysOf(staysEnglish("page target area factory"), isId),
  ...keysOf(staysEnglish("hash commit sha"), isHash),
  ...keysOf("slot", (value) => TIMESTAMP.test(value)),
  ...keysOf("week", (value) => WEEK.test(value)),
  ...keysOf(staysEnglish("step result reason mode kind status state by tidy coverage published outcome action refused credits meetings notion_ai custom_agents agent mentions tidy_capture write_up refresh_report report organised answer tasks complete"), isCodeOrCount),
  ...keysOf(staysEnglish("items passing pages created proposals notes documents examples inputs left skipped waiting failed notes_read seconds actions doubtful cleaned targets queued changes applied declined open stale undone restored finished clusters findings shown drafted converted dropped files listed taken duplicate passed left_out repeated untagged"), isCount),
]);

export interface FoundLine {
  at: string;
  op: string;
  id: string | null;
  pairs: Record<string, string>;
}

export async function findLogLines(root: string, op: string, filters: ReadonlyArray<readonly [string, string]>): Promise<{ lines: FoundLine[]; warnings: Warning[] }> {
  const lines: FoundLine[] = [];
  const warnings: Warning[] = [];
  for (const file of await monthFiles(root)) {
    const path = `log/${file}`;
    const text = await readFile(join(root, "log", file), "utf8").catch(() => unreadable(path));
    for (const [index, raw] of text.split(/\r?\n/).entries()) {
      if (OP_WHATEVER_THE_SPACING.exec(raw)?.[1] !== op) continue;
      const parsed = parseLogLine(raw);
      if (parsed === null || !TIMESTAMP.test(parsed.timestamp)) {
        warnings.push({ code: "LOG_LINE_UNREADABLE", message: warningTexts().log_line(path, index + 1), path });
        continue;
      }
      const line = shown(parsed);
      if (filters.every(([key, value]) => Object.hasOwn(line.pairs, key) && sameValue(line.pairs[key]!, value))) lines.push(line);
    }
  }
  return { lines, warnings };
}

async function monthFiles(root: string): Promise<string[]> {
  try {
    return (await readdir(join(root, "log"))).filter((entry) => /^\d{4}-\d{2}\.md$/.test(entry)).sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    return unreadable("log");
  }
}

function unreadable(path: string): never {
  throw new BrainError("LOG_UNREADABLE", `${path} can't be read, so what it logged is unknown`, { path });
}

function shown({ timestamp, op, id, pairs }: ParsedLogLine): FoundLine {
  return {
    at: timestamp,
    op,
    id: BRAIN_ID.test(id) ? id : null,
    pairs: Object.fromEntries(Object.entries(pairs).filter(([key, value]) => SHOWN_KEYS.get(key)?.(value) === true)),
  };
}

function sameValue(left: string, right: string): boolean {
  return PAGE_ID.test(left) && PAGE_ID.test(right) ? samePage(left, right) : left === right;
}
