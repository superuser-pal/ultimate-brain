import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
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
import { backupTexts } from "../text/status.ts";

const exec = promisify(execFile);

export const PUSH_RECORD_PATH = `${RUNS_DIR}/push.json`;
export const BACKUP_KEYS = ["backup-push-failed", "backup-unreadable", "backup-none", "backup-ahead", "backup-uncommitted"] as const;
export type BackupKey = (typeof BACKUP_KEYS)[number];

const RECORDED = backupTexts.all.en.reasons;
type Reason = keyof typeof RECORDED;
const REASONS: ReadonlyArray<[RegExp, Reason]> = [
  [/\[rejected\]|non-fast-forward|fetch first/i, "behind"],
  [/Authentication failed|Permission denied|could not read (Username|Password)|\b(HTTP|error:?) 40[13]\b/i, "sign_in"],
  [/Could not resolve host|unable to access|timed out|timeout/i, "unreachable"],
];
const reasonRecorded = (text: string): Reason | undefined => (Object.keys(RECORDED) as Reason[]).find((reason) => RECORDED[reason] === text);

export function saidPushReason(recorded: string): string {
  const reason = reasonRecorded(recorded);
  return reason === undefined ? recorded : backupTexts().reasons[reason];
}

export type BackupRead = "branch" | "uncommitted" | "upstream" | "ahead";

export interface BackupFacts {
  working: string | null;
  uncommitted: number | null;
  upstream: { name: string; commit: string } | null;
  ahead: number | null;
  push_failed: { at: string | null; reason: string } | null;
  unreadable: BackupRead[];
}

type PushRecord = { at: string | null; reason: string; commit: string | null };

export async function backupFacts(root: string, branch: BranchStatus | null): Promise<BackupFacts | null> {
  if (branch === null && !existsSync(join(root, ".git"))) return null;
  const record = await readPushRecord(root);
  if (branch === null) {
    return { working: null, uncommitted: null, upstream: null, ahead: null, push_failed: record === null ? null : { at: record.at, reason: record.reason }, unreadable: ["branch"] };
  }
  const unreadable: BackupRead[] = [];
  const read = async <T>(name: BackupRead, reading: Promise<T>): Promise<T | null> => {
    try {
      return await reading;
    } catch {
      unreadable.push(name);
      return null;
    }
  };
  const { working } = branch;
  const uncommitted = await read("uncommitted", uncommittedNotes(root));
  const upstream = working === null ? null : await read("upstream", upstreamOf(root, working));
  const ahead = upstream === null ? null : await read("ahead", aheadOf(root, upstream.commit, working!));
  const reached = record !== null && (ahead === 0 || (upstream !== null && record.commit !== null && await contains(root, upstream.commit, record.commit)));
  return {
    working,
    uncommitted,
    upstream,
    ahead,
    push_failed: record === null || reached ? null : { at: record.at, reason: record.reason },
    unreadable,
  };
}

export function worstBackup(warnings: ReadonlyArray<{ key: string }>): BackupKey | null {
  return BACKUP_KEYS.find((key) => warnings.some((warning) => warning.key === key)) ?? null;
}

export function pushFailureReason(gitText: string): string {
  return RECORDED[REASONS.find(([pattern]) => pattern.test(gitText))?.[1] ?? "unknown"];
}

export async function recordFailedPush(root: string, now: Date, error: unknown): Promise<string> {
  const commit = await gitOut(root, ["rev-parse", "HEAD"]);
  const origin = await gitOut(root, ["remote", "get-url", "origin"]);
  const { branch } = await branchCheck(root);
  const gitText = isRecord(error) && typeof error.stderr === "string" ? error.stderr : String(error);
  const reason = origin === null ? RECORDED.no_backup : branch !== null && !branch.on_working ? RECORDED.off_branch : pushFailureReason(gitText);
  await ensureDirectory(root, RUNS_DIR);
  await atomicWriteFile(root, PUSH_RECORD_PATH, `${JSON.stringify({ version: 1, at: formatTimestamp(now), commit, reason }, null, 2)}\n`);
  return reason;
}

export interface BackupResult { state: "done" | "remind" | "failed"; reason: string | null }

export async function backUp(root: string, push: "auto" | "remind", now: Date): Promise<BackupResult> {
  if (push === "remind") return { state: "remind", reason: null };
  const failed = (reason: string): BackupResult => ({ state: "failed", reason: saidPushReason(reason) });
  const { branch } = await branchCheck(root);
  if (branch !== null && !branch.on_working) return failed(RECORDED.off_branch);
  if (await gitOut(root, ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]) === null) {
    return failed(await gitOut(root, ["remote", "get-url", "origin"]) === null ? RECORDED.no_backup : RECORDED.unknown);
  }
  try {
    await exec("git", ["push"], { cwd: root });
  } catch (error) {
    const said = isRecord(error) && typeof error.stderr === "string" ? error.stderr : String(error);
    return failed(await recordFailedPush(root, now, error).catch(() => pushFailureReason(said)));
  }
  await clearFailedPush(root).catch(() => undefined);
  return { state: "done", reason: null };
}

export async function clearFailedPush(root: string): Promise<void> {
  await rm(join(root, PUSH_RECORD_PATH), { force: true });
}

async function readPushRecord(root: string): Promise<PushRecord | null> {
  const unreadable: PushRecord = { at: null, reason: RECORDED.unknown, commit: null };
  try {
    const value: unknown = JSON.parse(await readFile(join(root, PUSH_RECORD_PATH), "utf8"));
    if (!isRecord(value) || value.version !== 1 || typeof value.at !== "string" || normalizeTimestamp(value.at) === undefined) return unreadable;
    if (typeof value.commit !== "string" || !/^[0-9a-f]{40,64}$/.test(value.commit) || typeof value.reason !== "string" || reasonRecorded(value.reason) === undefined) return unreadable;
    return { at: value.at, reason: value.reason, commit: value.commit };
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? null : unreadable;
  }
}

async function uncommittedNotes(root: string): Promise<number> {
  const { entries } = await readStatus(root, { prefix: "", ignoreCase: false, head: null });
  return entries.filter(({ path }) => isNotePath(path)).length;
}

async function upstreamOf(root: string, working: string): Promise<BackupFacts["upstream"]> {
  const ref = await gitRead(root, ["for-each-ref", "--format=%(upstream)", `refs/heads/${working}`]);
  if (ref === "") return null;
  const commit = await gitRead(root, ["for-each-ref", "--format=%(objectname)", ref]);
  return commit === "" ? null : { name: ref.replace(/^refs\/(remotes|heads)\//, ""), commit };
}

async function aheadOf(root: string, upstream: string, working: string): Promise<number> {
  return Number(await gitRead(root, ["rev-list", "--count", `${upstream}..refs/heads/${working}`]));
}

async function contains(root: string, tip: string, commit: string): Promise<boolean> {
  return (await gitOut(root, ["merge-base", "--is-ancestor", commit, tip])) !== null;
}

async function gitRead(root: string, args: string[]): Promise<string> {
  return (await exec("git", args, { cwd: root, encoding: "utf8" })).stdout.trim();
}

async function gitOut(root: string, args: string[]): Promise<string | null> {
  try {
    return await gitRead(root, args);
  } catch {
    return null;
  }
}
