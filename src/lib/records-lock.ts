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

export const PUBLISH_LOCK_PATH = `${RUNS_DIR}/publish.lock`;

export async function withRecordsLock<T>(root: string, record: string, work: () => Promise<T>): Promise<T> {
  await holdBeforeLock?.(record);
  return withLockFile(root, RECORDS_LOCK_PATH, WAITS_MS, work, `Another brain command is writing ${record}: run the command again`, record);
}

export function withPublishLock<T>(root: string, work: () => Promise<T>): Promise<T> {
  return withLockFile(root, PUBLISH_LOCK_PATH, [], work, "Another brain sync publish is writing to Notion: run the command again once it ends", PUBLISH_LOCK_PATH);
}

async function withLockFile<T>(root: string, lock: string, waits: readonly number[], work: () => Promise<T>, message: string, record: string): Promise<T> {
  const host = hostname();
  let waited = 0;
  for (let cleared = 0; cleared <= waits.length + 1;) {
    const now = new Date();
    const own = await take(root, lock, `${JSON.stringify({ pid: process.pid, host, started: now.toISOString() })}\n`);
    if (own !== null) {
      try {
        return await work();
      } finally {
        await release(root, lock, own);
      }
    }
    if (await clearLeft(root, lock, now, host)) {
      cleared += 1;
      continue;
    }
    const wait = waits[waited];
    if (wait === undefined) break;
    waited += 1;
    await new Promise((done) => setTimeout(done, wait));
  }
  throw new BrainError("WRITE_CONFLICT", message, { record });
}

async function take(root: string, lock: string, text: string): Promise<string | null> {
  try {
    return await createExclusive(root, lock, text);
  } catch (error) {
    if (HELD_OPEN.has(String((error as NodeJS.ErrnoException).code))) return null;
    throw error;
  }
}

async function release(root: string, lock: string, own: string): Promise<void> {
  if ((await textAt(root, lock)) === own) await rm(join(root, lock), { force: true }).catch(() => undefined);
}

async function clearLeft(root: string, lock: string, now: Date, host: string): Promise<boolean> {
  const seen = await textAt(root, lock);
  if (seen === null) return true;
  if (!(await isLeft(root, lock, seen, now, host))) return false;
  return removeIfStill(root, lock, now, seen).catch(() => false);
}

async function isLeft(root: string, lock: string, text: string, now: Date, host: string): Promise<boolean> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return oldEnoughToBeLeft(root, lock, now);
  }
  if (!isRecord(value) || typeof value.pid !== "number" || typeof value.host !== "string" || typeof value.started !== "string") return oldEnoughToBeLeft(root, lock, now);
  return value.host !== host || !processAlive(value.pid) || now.getTime() - Date.parse(value.started) >= LEFT_AFTER_MS;
}
