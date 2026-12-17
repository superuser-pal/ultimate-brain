import { randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { ID_ALPHABET } from "./ids.ts";
import { isRecord } from "./input.ts";
import type { Job, Slot } from "./schedule.ts";

export const RUNS_DIR = "_runs";
export const RUNS_IGNORE = "_runs/";
export const MAX_RUNS = 30;
export const SAYS_CHARS = 200;
export const LOCK_HOURS = 3;

export type Outcome = "running" | "complete" | "waiting" | "failed" | "not-run" | "paused";
export type FailReason = "sign-in" | "secret-store" | "agent-not-found" | "skill-missing" | "skill-duplicate" | "skill-not-allowed" | "run-folder" | "timeout" | "exit" | "no-outcome" | "died" | "wrote-outside" | "git-unreadable" | "incomplete";

export interface Run {
  id: string;
  slot: string;
  started: string;
  ended: string | null;
  outcome: Outcome;
  nothing?: boolean;
  says?: string;
  reason?: string;
  exit?: number;
  paths?: string[];
  open?: number;
  places?: string[];
  skill?: string;
  check?: "passed" | "outside" | "unknown";
  saved?: { commit: string; count: number };
  why?: string;
  review?: string;
}

export interface RunLog {
  version: 1;
  job: Job;
  bound: { since: string; slot: Slot } | null;
  dismissed_to: string | null;
  runs: Run[];
}

export interface Lock {
  job: Job;
  slot: string;
  pid: number;
  host: string;
  started: string;
}

export const runLogPath = (job: Job) => `${RUNS_DIR}/${job}.json`;
export const LOCK_PATH = `${RUNS_DIR}/lock`;
export const LOCK_CHANGE_PATH = `${RUNS_DIR}/lock.change`;

export function emptyRunLog(job: Job): RunLog {
  return { version: 1, job, bound: null, dismissed_to: null, runs: [] };
}

export async function readRunLog(root: string, job: Job): Promise<RunLog> {
  let value: unknown;
  try {
    value = JSON.parse(await readFile(join(root, runLogPath(job)), "utf8"));
  } catch {
    return emptyRunLog(job);
  }
  if (!isRecord(value) || value.version !== 1) return emptyRunLog(job);
  const bound = isRecord(value.bound) && typeof value.bound.since === "string" && isRecord(value.bound.slot) && Array.isArray(value.bound.slot.at)
    ? { since: value.bound.since, slot: { at: value.bound.slot.at.map(String), days: Array.isArray(value.bound.slot.days) ? value.bound.slot.days.map(String) : null } as Slot }
    : null;
  const runs = Array.isArray(value.runs) ? value.runs.filter((run): run is Run => isRecord(run) && typeof run.id === "string" && typeof run.slot === "string" && typeof run.started === "string" && typeof run.outcome === "string") : [];
  return { version: 1, job, bound, dismissed_to: typeof value.dismissed_to === "string" ? value.dismissed_to : null, runs };
}

export async function writeRunLog(root: string, log: RunLog): Promise<void> {
  await ensureDirectory(root, RUNS_DIR);
  const trimmed: RunLog = { ...log, runs: log.runs.slice(-MAX_RUNS) };
  await atomicWriteFile(root, runLogPath(log.job), `${JSON.stringify(trimmed, null, 2)}\n`);
}

export async function updateRunLog(root: string, job: Job, change: (log: RunLog) => RunLog): Promise<RunLog> {
  const next = change(await readRunLog(root, job));
  await writeRunLog(root, next);
  return next;
}

export function newRunId(): string {
  const bytes = randomBytes(8);
  return `run-${[...bytes].map((byte) => ID_ALPHABET[byte % ID_ALPHABET.length]).join("")}`;
}

export function cutSays(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= SAYS_CHARS) return clean;
  const head = clean.slice(0, SAYS_CHARS - 1);
  const space = head.lastIndexOf(" ");
  return `${(space > 0 ? head.slice(0, space) : head).trimEnd()}…`;
}

export async function readLock(root: string): Promise<Lock | null> {
  const text = await lockText(root);
  return text === null ? null : lockOf(text);
}

export async function lockText(root: string): Promise<string | null> {
  try {
    return await readFile(join(root, LOCK_PATH), "utf8");
  } catch {
    return null;
  }
}

export function lockOf(text: string): Lock | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(value) || typeof value.job !== "string" || typeof value.slot !== "string" || typeof value.pid !== "number" || typeof value.host !== "string" || typeof value.started !== "string") return null;
  return value as unknown as Lock;
}

export async function lockExists(root: string): Promise<boolean> {
  try {
    await readFile(join(root, LOCK_PATH));
    return true;
  } catch {
    return false;
  }
}

export async function unreadableLockIsHeld(root: string, now: Date): Promise<boolean> {
  try {
    return now.getTime() - (await stat(join(root, LOCK_PATH))).mtimeMs < LOCK_HOURS * 3_600_000;
  } catch {
    return true;
  }
}

export function lockIsLive(lock: Lock, now: Date, host: string = hostname(), alive: (pid: number) => boolean = processAlive): boolean {
  return lock.host === host && alive(lock.pid) && now.getTime() - Date.parse(lock.started) < LOCK_HOURS * 3_600_000;
}

export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

export async function createLock(root: string, lock: Lock): Promise<string | null> {
  const text = `${JSON.stringify(lock, null, 2)}\n`;
  await mkdir(join(root, RUNS_DIR), { recursive: true });
  try {
    await writeFile(join(root, LOCK_PATH), text, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return null;
    throw error;
  }
  return (await lockText(root)) === text ? text : null;
}

export async function changeOwner(root: string, now: Date, change: () => Promise<boolean>): Promise<boolean> {
  const path = join(root, LOCK_CHANGE_PATH);
  try {
    await mkdir(join(root, RUNS_DIR), { recursive: true });
    await writeFile(path, `${JSON.stringify({ pid: process.pid, started: now.toISOString() })}\n`, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") await removeLeftChange(path, now);
    return false;
  }
  try {
    return await change();
  } finally {
    await rm(path, { force: true });
  }
}

async function removeLeftChange(path: string, now: Date): Promise<void> {
  try {
    if (now.getTime() - (await stat(path)).mtimeMs >= LOCK_HOURS * 3_600_000) await rm(path, { force: true });
  } catch {
    return;
  }
}

export function removeLockIf(root: string, now: Date, text: string): Promise<boolean> {
  return changeOwner(root, now, async () => {
    if ((await lockText(root)) !== text) return false;
    await rm(join(root, LOCK_PATH), { force: true });
    return true;
  });
}
