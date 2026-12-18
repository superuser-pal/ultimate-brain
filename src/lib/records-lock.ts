import { rm } from "node:fs/promises";
import { hostname } from "node:os";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { createExclusive, LEFT_AFTER_MS, oldEnoughToBeLeft, removeIfStill, textAt } from "./file-lock.ts";
import { isRecord } from "./input.ts";
import { processAlive, RUNS_DIR } from "./run-log.ts";

export const RECORDS_LOCK_PATH = `${RUNS_DIR}/records.lock`;
const WAITS_MS = [10, 20, 40, 80, 160, 320, 480, 640];
const HELD_OPEN = new Set(["EPERM", "EACCES", "EBUSY"]);

type Hold = (record: string) => Promise<void>;
let holdBeforeLock: Hold | undefined;

export function setRecordHoldForTests(hold: Hold | undefined): void {
  holdBeforeLock = hold;
}

export async function withRecordsLock<T>(root: string, record: string, work: () => Promise<T>): Promise<T> {
  await holdBeforeLock?.(record);
  const host = hostname();
  for (const wait of [...WAITS_MS, null]) {
    const now = new Date();
    const own = await take(root, `${JSON.stringify({ pid: process.pid, host, started: now.toISOString() })}\n`);
    if (own !== null) {
      try {
        return await work();
      } finally {
        await release(root, own);
      }
    }
    if (await clearLeft(root, now, host)) continue;
    if (wait === null) break;
    await new Promise((done) => setTimeout(done, wait));
  }
  throw new BrainError("WRITE_CONFLICT", `Another brain command is writing ${record}: run the command again`, { record });
}

async function take(root: string, text: string): Promise<string | null> {
  try {
    return await createExclusive(root, RECORDS_LOCK_PATH, text);
  } catch (error) {
    if (HELD_OPEN.has(String((error as NodeJS.ErrnoException).code))) return null;
    throw error;
  }
}

async function release(root: string, own: string): Promise<void> {
  if ((await textAt(root, RECORDS_LOCK_PATH)) === own) await rm(join(root, RECORDS_LOCK_PATH), { force: true }).catch(() => undefined);
}

async function clearLeft(root: string, now: Date, host: string): Promise<boolean> {
  const seen = await textAt(root, RECORDS_LOCK_PATH);
  if (seen === null) return true;
  if (!(await isLeft(root, seen, now, host))) return false;
  return removeIfStill(root, RECORDS_LOCK_PATH, now, seen).catch(() => false);
}

async function isLeft(root: string, text: string, now: Date, host: string): Promise<boolean> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return oldEnoughToBeLeft(root, RECORDS_LOCK_PATH, now);
  }
  if (!isRecord(value) || typeof value.pid !== "number" || typeof value.host !== "string" || typeof value.started !== "string") return oldEnoughToBeLeft(root, RECORDS_LOCK_PATH, now);
  return value.host !== host || !processAlive(value.pid) || now.getTime() - Date.parse(value.started) >= LEFT_AFTER_MS;
}
