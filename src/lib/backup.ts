import { execFile } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { branchCheck, type BranchStatus } from "./branch.ts";
import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { isNotePath } from "./notes.ts";
import { RUNS_DIR } from "./run-log.ts";
import { formatTimestamp, normalizeTimestamp } from "./time.ts";
import { readStatus } from "./upgrade-git.ts";

const exec = promisify(execFile);

export const PUSH_RECORD_PATH = `${RUNS_DIR}/push.json`;
export const BACKUP_KEYS = ["backup-push-failed", "backup-none", "backup-ahead", "backup-uncommitted"] as const;
export type BackupKey = (typeof BACKUP_KEYS)[number];

const NO_BACKUP = "no backup is set up";
const OFF_BRANCH = "the brain is not on its working branch";
const UNKNOWN_REASON = "the push failed";
const REASONS: ReadonlyArray<[RegExp, string]> = [
  [/\[rejected\]|non-fast-forward|fetch first/i, "your backup has changes this copy doesn't have"],
  [/Authentication failed|Permission denied|could not read (Username|Password)|\b(HTTP|error:?) 40[13]\b/i, "GitHub sign-in needed"],
  [/Could not resolve host|unable to access|timed out|timeout/i, "GitHub can't be reached; check your connection"],
];
const KNOWN_REASONS = new Set([NO_BACKUP, OFF_BRANCH, UNKNOWN_REASON, ...REASONS.map(([, reason]) => reason)]);

export interface BackupFacts {
  working: string | null;
  uncommitted: number | null;
  upstream: { name: string; commit: string } | null;
  ahead: number | null;
  push_failed: { at: string | null; reason: string } | null;
}

type PushRecord = { at: string | null; reason: string; commit: string | null };

export async function backupFacts(root: string, branch: BranchStatus | null): Promise<BackupFacts | null> {
  if (branch === null) return null;
  const { working } = branch;
  const upstream = working === null ? null : await upstreamOf(root, working);
  const ahead = upstream === null ? null : await aheadOf(root, upstream.commit, working!);
  const record = await readPushRecord(root);
  const reached = record !== null && (ahead === 0 || (upstream !== null && record.commit !== null && await contains(root, upstream.commit, record.commit)));
  return {
    working,
    uncommitted: await uncommittedNotes(root),
    upstream,
    ahead,
    push_failed: record === null || reached ? null : { at: record.at, reason: record.reason },
  };
}

export function worstBackup(warnings: ReadonlyArray<{ key: string }>): BackupKey | null {
  return BACKUP_KEYS.find((key) => warnings.some((warning) => warning.key === key)) ?? null;
}

export function pushFailureReason(gitText: string): string {
  return REASONS.find(([pattern]) => pattern.test(gitText))?.[1] ?? UNKNOWN_REASON;
}

export async function recordFailedPush(root: string, now: Date, error: unknown): Promise<void> {
  const commit = await gitOut(root, ["rev-parse", "HEAD"]);
  const origin = await gitOut(root, ["remote", "get-url", "origin"]);
  const { branch } = await branchCheck(root);
  const gitText = isRecord(error) && typeof error.stderr === "string" ? error.stderr : String(error);
  const reason = origin === null ? NO_BACKUP : branch !== null && !branch.on_working ? OFF_BRANCH : pushFailureReason(gitText);
  await ensureDirectory(root, RUNS_DIR);
  await atomicWriteFile(root, PUSH_RECORD_PATH, `${JSON.stringify({ version: 1, at: formatTimestamp(now), commit, reason }, null, 2)}\n`);
}

export async function clearFailedPush(root: string): Promise<void> {
  await rm(join(root, PUSH_RECORD_PATH), { force: true });
}

async function readPushRecord(root: string): Promise<PushRecord | null> {
  const unreadable: PushRecord = { at: null, reason: UNKNOWN_REASON, commit: null };
  try {
    const value: unknown = JSON.parse(await readFile(join(root, PUSH_RECORD_PATH), "utf8"));
    if (!isRecord(value) || value.version !== 1 || typeof value.at !== "string" || normalizeTimestamp(value.at) === undefined) return unreadable;
    if (typeof value.commit !== "string" || !/^[0-9a-f]{40,64}$/.test(value.commit) || typeof value.reason !== "string" || !KNOWN_REASONS.has(value.reason)) return unreadable;
    return { at: value.at, reason: value.reason, commit: value.commit };
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? null : unreadable;
  }
}

async function uncommittedNotes(root: string): Promise<number | null> {
  try {
    const { entries } = await readStatus(root, { prefix: "", ignoreCase: false, head: null });
    return entries.filter(({ path }) => isNotePath(path)).length;
  } catch {
    return null;
  }
}

async function upstreamOf(root: string, working: string): Promise<BackupFacts["upstream"]> {
  const ref = await gitOut(root, ["for-each-ref", "--format=%(upstream)", `refs/heads/${working}`]);
  if (ref === null || ref === "") return null;
  const commit = await gitOut(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  return commit === null || commit === "" ? null : { name: ref.replace(/^refs\/(remotes|heads)\//, ""), commit };
}

async function aheadOf(root: string, upstream: string, working: string): Promise<number | null> {
  const count = await gitOut(root, ["rev-list", "--count", `${upstream}..refs/heads/${working}`]);
  return count === null ? null : Number(count);
}

async function contains(root: string, tip: string, commit: string): Promise<boolean> {
  return (await gitOut(root, ["merge-base", "--is-ancestor", commit, tip])) !== null;
}

async function gitOut(root: string, args: string[]): Promise<string | null> {
  try {
    return (await exec("git", args, { cwd: root, encoding: "utf8" })).stdout.trim();
  } catch {
    return null;
  }
}
