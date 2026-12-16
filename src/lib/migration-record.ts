import { readdirSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { describeErrors, loadSchemas } from "./schemas.ts";
import { assertPlainPath } from "./skills.ts";
import { formatTimestamp } from "./time.ts";
import { readFileIfRegular } from "./tree-files.ts";

type Who = "agent" | "notion-ai" | "you";
type State = "planned" | "done" | "failed" | "undone";
export interface MigrationStep { n: number; what: string; who: Who; target: string; before: unknown; undo: { by: Who; how: string } | null; state: State; at: string }
export interface MigrationRecord { format: 1; migration: string; file: string; from: string | null; started: string; ended: string | null; outcome: "applied" | "undone" | null; steps: MigrationStep[] }
type StepInput = Partial<Pick<MigrationStep, "n" | "what" | "who" | "target" | "before" | "undo" | "state">>;

const FOLDER = "_migrations";
const RECORD = /^(\d{4})\.json$/;
const MIGRATION_FILE = /^(\d{4})-.+\.md$/;
const BEFORE_CHARS = 2000;

const recordPath = (migration: string): string => `${FOLDER}/${migration}.json`;

function parseRecord(root: string, migration: string): MigrationRecord | null {
  const bytes = readFileIfRegular(join(root, recordPath(migration)));
  if (bytes === null) return null;
  let value: unknown;
  try { value = JSON.parse(bytes.toString("utf8")); } catch { return null; }
  if (!loadSchemas().migrationRecord(value)) return null;
  const record = value as MigrationRecord;
  return record.migration === migration && record.steps.every((step, index) => step.n === index + 1) ? record : null;
}

export interface RecordRead { migration: string; record: MigrationRecord | null }

export function migrationRecords(root: string): RecordRead[] {
  let names: string[];
  try { names = readdirSync(join(root, FOLDER)); } catch { return []; }
  return names.flatMap((name) => RECORD.exec(name)?.[1] ?? []).sort().map((migration) => ({ migration, record: parseRecord(root, migration) }));
}

export function openMigration(root: string): string | null {
  return migrationRecords(root).find(({ record }) => record === null || record.outcome === null)?.migration ?? null;
}

export function readMigration(root: string, migration: string): MigrationRecord | null {
  const read = migrationRecords(root).find((entry) => entry.migration === migration);
  if (read === undefined) return null;
  if (read.record === null) throw new BrainError("MIGRATION_RECORD_INVALID", `${recordPath(migration)} can't be read as a migration's record. Nothing was written over it: bring back its last good version from Git.`, { path: recordPath(migration) });
  return read.record;
}

const refuse = (message: string) => new BrainError("INPUT_INVALID", `${message} Nothing was written.`);

export async function packageMigrations(productRoot: string): Promise<Map<string, string>> {
  const files = await readdir(join(productRoot, "notion", "migrations"));
  return new Map(files.sort().flatMap((file) => { const number = MIGRATION_FILE.exec(file)?.[1]; return number === undefined ? [] : [[number, file] as const]; }));
}

export async function recordMigration(root: string, migration: string, input: unknown, options: { now: Date; productRoot: string; from: string | null }): Promise<MigrationRecord> {
  const before = isRecord(input) && isRecord(input.step) ? input.step.before : undefined;
  if (before !== undefined && (typeof before === "string" ? before : JSON.stringify(before)).length > BEFORE_CHARS) {
    throw refuse(`before is longer than ${BEFORE_CHARS} characters: leave it null, and say in undo where Notion keeps it.`);
  }
  const validate = loadSchemas().migrationInput;
  if (!validate(input)) throw refuse(`The input isn't a step or an outcome: ${describeErrors(validate.errors).join("; ").replaceAll("frontmatter: ", "")}.`);
  const { step, outcome } = input as { step?: StepInput; outcome?: "applied" | "undone" };
  const at = formatTimestamp(options.now);
  const current = readMigration(root, migration);
  const next = step === undefined ? ended(current, migration, outcome!, at) : stepped(current ?? await started(root, migration, step, at, options), step, at);
  await assertPlainPath(root, recordPath(migration));
  await ensureDirectory(root, FOLDER);
  await atomicWriteFile(root, recordPath(migration), `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

async function started(root: string, migration: string, step: StepInput, at: string, options: { productRoot: string; from: string | null }): Promise<MigrationRecord> {
  if (step.n !== undefined) throw refuse(`Migration ${migration} has no record yet, so it has no step ${step.n}.`);
  let files: Map<string, string>;
  try { files = await packageMigrations(options.productRoot); } catch { files = new Map(); }
  const file = files.get(migration);
  if (file === undefined) throw refuse(`The installed version has no Notion migration ${migration}.`);
  const open = openMigration(root);
  if (open !== null) throw refuse(`Notion migration ${open} is still open: continue it or undo it before ${migration} starts.`);
  return { format: 1, migration, file, from: options.from !== null && /^\d{4}$/.test(options.from) ? options.from : null, started: at, ended: null, outcome: null, steps: [] };
}

function stepped(record: MigrationRecord, step: StepInput, at: string): MigrationRecord {
  const open = { ...record, ended: null, outcome: null };
  if (step.n === undefined) {
    const { what, who, target, before, undo } = step as MigrationStep;
    return { ...open, steps: [...record.steps, { n: record.steps.length + 1, what, who, target, before, undo, state: "planned", at }] };
  }
  if (!record.steps.some((existing) => existing.n === step.n)) throw refuse(`Migration ${record.migration} has no step ${step.n}: it has ${record.steps.length}.`);
  return { ...open, steps: record.steps.map((existing) => (existing.n === step.n ? { ...existing, ...step, at } as MigrationStep : existing)) };
}

function ended(record: MigrationRecord | null, migration: string, outcome: "applied" | "undone", at: string): MigrationRecord {
  if (record === null) throw refuse(`Migration ${migration} has no record yet, so it has no outcome.`);
  const inTheWay = record.steps.filter(({ state, undo }) => (outcome === "applied" ? state !== "done" : state === "planned" || (undo !== null && state === "done")));
  if (inTheWay.length > 0) {
    const steps = inTheWay.map(({ n, state }) => `${n} (${state})`).join(", ");
    throw refuse(outcome === "applied" ? `Migration ${migration} is applied only when every step is done; left: ${steps}.` : `Migration ${migration} is undone only when every step that can be undone is undone, or failed; left: ${steps}.`);
  }
  return { ...record, ended: at, outcome };
}
