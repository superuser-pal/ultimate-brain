import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { ID_ALPHABET } from "./ids.ts";
import { isRecord } from "./input.ts";
import { withRecordsLock } from "./records-lock.ts";
import { RUNS_DIR } from "./run-log.ts";
import { normalizeTimestamp } from "./time.ts";
import { findingsTexts } from "../text/findings.ts";

export const LEDGER_PATH = `${RUNS_DIR}/inputs.json`;
export const MAX_LEDGERS = 30;

export const KINDS = ["meeting", "row", "request", "file", "repo-file", "pulled"] as const;
export const OUTCOMES = ["taken", "proposed", "duplicate", "dropped", "empty", "blocked", "deferred", "gone"] as const;
export const BLOCKERS = ["ROW_CONFLICTED", "TOO_FRESH", "CHECKED_FROM_UNKNOWN", "PUBLISH_ASK"] as const;
export const REASONS = ["budget", "question", "unreadable", "failed"] as const;
export const QUESTIONS = ["PRE_CHECK", "WHICH_PARTS", "NEW_VERSION", "SELECTION", "TRANSCRIPT_CHANGED", "ORIGINAL_WAITS", "EDITED_DURING_RUN", "OTHER_RUN", "OTHER", "LEFT_BY_USER"] as const;
export const STEPS = ["sync", "ticks", "minutes", "documents", "reports", "tasks", "publish", "overviews", "lint"] as const;
export const PLACE_STATES = ["listed", "not-set", "refused", "failed"] as const;
export const NOTION_REASONS = ["login", "unreachable", "not-listed"] as const;
export const FOLDER_REASONS = ["no-answer", "not-allowed"] as const;
const COUNTS = ["inputs", "left", "skipped", "open", "failed"] as const;

export type InputKind = (typeof KINDS)[number];
export type InputOutcome = (typeof OUTCOMES)[number];
export type Blocker = (typeof BLOCKERS)[number];
export type DeferReason = (typeof REASONS)[number];
export type Question = (typeof QUESTIONS)[number];
export type Step = (typeof STEPS)[number];
export type Counts = Record<(typeof COUNTS)[number], number>;

export interface PlaceState {
  state: (typeof PLACE_STATES)[number];
  reason?: (typeof NOTION_REASONS | typeof FOLDER_REASONS)[number];
  left?: number;
}

export interface ListedFacts {
  bare?: true;
  fresh?: true;
  original?: { pages: string[]; file: string | null };
  digests?: string[];
}

export interface Closing {
  outcome: InputOutcome | null;
  source?: string;
  notes?: number;
  no_notes?: true;
  proposal?: string;
  code?: Blocker | Question;
  reason?: DeferReason;
}

export interface LedgerInput extends ListedFacts, Closing {
  key: string;
  kind: InputKind;
  place: string;
  at: string;
  before: string | null;
}

export interface Ledger {
  id: string;
  mode: "attended" | "unattended";
  only: string[] | null;
  slot: string | null;
  attempts: string[];
  touched: string;
  snapshot: string | null;
  places: Record<string, PlaceState>;
  inputs: Record<string, LedgerInput>;
  steps_failed: Step[];
  finished: string | null;
  logged: boolean;
  counts: Counts | null;
}

export interface LedgerFile {
  raw: string | null;
  ledgers: Ledger[];
}

type Check = (value: unknown) => boolean;

const matches = (pattern: RegExp): Check => (value) => typeof value === "string" && pattern.test(value);
const oneOf = (values: readonly string[]): Check => (value) => typeof value === "string" && values.includes(value);
const orNull = (check: Check): Check => (value) => value === null || check(value);
const listOf = (check: Check): Check => (value) => Array.isArray(value) && value.every(check);
const isTime: Check = (value) => normalizeTimestamp(value) === value && value !== undefined;
const isCount: Check = (value) => Number.isInteger(value) && (value as number) >= 0;
const isTrue: Check = (value) => value === true;
const isHash = matches(/^sha256:[0-9a-f]{64}$/);
const idOf = (prefix: string): Check => matches(new RegExp(`^${prefix}-[0-9a-hjkmnp-tv-z]{8}$`));
const recordOf = (required: Record<string, Check>, optional: Record<string, Check> = {}): Check => (value) => isRecord(value)
  && Object.entries(required).every(([key, check]) => Object.hasOwn(value, key) && check(value[key]))
  && Object.entries(value).every(([key, item]) => Object.hasOwn(required, key) || (Object.hasOwn(optional, key) && optional[key]!(item)));
const mapOf = (key: Check, item: Check): Check => (value) => isRecord(value) && Object.entries(value).every(([name, entry]) => key(name) && item(entry));

export const isInputKey = matches(/^(?:notion:|app:|file:sha256:)[!-~]{1,300}$/);
export const isPlace = matches(/^(?:notion|drop-folder|named|repo:[a-z0-9][a-z0-9-]*|pull:(?:gmail|drive|slack|teams|calendar|database:[a-z0-9][a-z0-9-]*))$/);

const isInput = recordOf(
  { key: isInputKey, kind: oneOf(KINDS), place: isPlace, at: isTime, before: orNull(idOf("src")), outcome: orNull(oneOf(OUTCOMES)) },
  {
    bare: isTrue, fresh: isTrue, digests: listOf(isHash), original: recordOf({ pages: listOf(matches(/^[!-~]{1,100}$/)), file: orNull(isHash) }),
    source: idOf("src"), notes: isCount, no_notes: isTrue, proposal: idOf("prp"), code: oneOf([...BLOCKERS, ...QUESTIONS]), reason: oneOf(REASONS),
  },
);
const isLedger = recordOf({
  id: idOf("led"), mode: oneOf(["attended", "unattended"]), only: orNull(listOf(isPlace)), slot: orNull(isTime),
  attempts: (value) => listOf(isTime)(value) && (value as unknown[]).length > 0, touched: isTime, snapshot: orNull(isHash),
  places: mapOf(isPlace, recordOf({ state: oneOf(PLACE_STATES) }, { reason: oneOf([...NOTION_REASONS, ...FOLDER_REASONS]), left: isCount })),
  inputs: mapOf(matches(/^inp-[0-9a-f]{12}$/), isInput),
  steps_failed: listOf(oneOf(STEPS)), finished: orNull(isTime), logged: (value) => typeof value === "boolean",
  counts: orNull(recordOf(Object.fromEntries(COUNTS.map((name) => [name, isCount])))),
});
const isLedgerFile = recordOf({ version: (value) => value === 1, ledgers: listOf(isLedger) });

export function inputId(key: string): string {
  return `inp-${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
}

export function newLedgerId(): string {
  return `led-${[...randomBytes(8)].map((byte) => ID_ALPHABET[byte & 31]).join("")}`;
}

async function readRaw(root: string): Promise<string | null> {
  try {
    return await readFile(join(root, LEDGER_PATH), "utf8");
  } catch {
    return null;
  }
}

export async function readLedgers(root: string): Promise<LedgerFile> {
  const raw = await readRaw(root);
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    return { raw, ledgers: isLedgerFile(value) ? (value as { ledgers: Ledger[] }).ledgers : [] };
  } catch {
    return { raw, ledgers: [] };
  }
}

export function ledgerFileReadable(raw: string | null): boolean {
  if (raw === null) return true;
  try {
    return isLedgerFile(JSON.parse(raw));
  } catch {
    return false;
  }
}

const HELD_OPEN =new Set(["EPERM", "EACCES", "EBUSY"]);
const WAITS_MS = [20, 60, 180];
const conflict = () => new BrainError("WRITE_CONFLICT", findingsTexts().files.ledger_changed);

export async function writeWhenFree(write: () => Promise<void>, platform: NodeJS.Platform = process.platform): Promise<void> {
  for (const wait of [...WAITS_MS, null]) {
    try {
      return await write();
    } catch (error) {
      if (platform !== "win32" || !HELD_OPEN.has(String((error as NodeJS.ErrnoException).code))) throw error;
      if (wait === null) throw conflict();
      await new Promise((done) => setTimeout(done, wait));
    }
  }
}

export async function writeLedgers(root: string, read: LedgerFile, ledgers: readonly Ledger[]): Promise<void> {
  const value = { version: 1, ledgers: ledgers.slice(-MAX_LEDGERS) };
  if (!isLedgerFile(value)) throw new Error("Refusing to write a run ledger of another shape");
  await ensureDirectory(root, RUNS_DIR);
  await withRecordsLock(root, LEDGER_PATH, () => writeWhenFree(async () => {
    if (await readRaw(root) !== read.raw) throw conflict();
    await atomicWriteFile(root, LEDGER_PATH, `${JSON.stringify(value, null, 2)}\n`);
  }));
}

export async function updateLedger(root: string, read: LedgerFile, ledger: Ledger): Promise<void> {
  await writeLedgers(root, read, read.ledgers.map((entry) => (entry.id === ledger.id ? ledger : entry)));
}

export function requireOpenLedger(file: LedgerFile, id: string): Ledger {
  const ledger = file.ledgers.find((entry) => entry.id === id);
  if (ledger === undefined) throw new BrainError("LEDGER_NOT_OPEN", "This run has no ledger that can be read: run brain inputs list");
  if (ledger.logged) throw new BrainError("LEDGER_NOT_OPEN", "This run's log line closed its ledger: run brain inputs list for a new one");
  return ledger;
}

export function lastTouched(ledgers: readonly Ledger[], wanted: (ledger: Ledger) => boolean): Ledger | undefined {
  return ledgers.filter(wanted).reduce<Ledger | undefined>((latest, ledger) => (latest === undefined || ledger.touched >= latest.touched ? ledger : latest), undefined);
}
