import { createHash } from "node:crypto";
import { readFile, rm, rmdir } from "node:fs/promises";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { atomicWriteFile, ensureDirectory, resolveWritableTarget } from "./fs-safe.ts";
import { isMissing, pathUnreadable } from "./unreadable.ts";

export type UnresolvedReason = "changed" | "missing" | "staged" | "committed-since" | "no-proof" | "not-undone" | "still-staged" | "unreadable";
export interface Unresolved { path: string; reason: UnresolvedReason }
export interface Unfinished { outcome: "not-restored" | "unknown"; paths: Unresolved[] }
export type Restoration = { outcome: "restored" } | Unfinished;
export interface Attempt { result: Restoration; failure?: unknown }
export interface Kept { path: string; hash: string | null; before: Buffer | null }
export interface Written { kept: Kept[]; folders: string[] }

const REASONS: Record<UnresolvedReason, string> = {
  changed: "changed after the interrupted operation",
  missing: "not there any more, and the operation didn't remove it",
  staged: "something else is staged for it",
  "committed-since": "committed, or taken out of Git, since the operation began",
  "no-proof": "differs from the last commit, and this older journal doesn't say what the operation left",
  "not-undone": "could not be put back",
  "still-staged": "the new version is still staged",
  unreadable: "can't be read",
};

export const sha = (content: string | Buffer): string => createHash("sha256").update(content).digest("hex");
export const told = (error: unknown): string => error instanceof Error ? error.message : String(error);
export const namedPaths = (paths: readonly Unresolved[]): string => paths.map(({ path, reason }) => `${path}: ${REASONS[reason]}`).join("; ");

export async function bytesOf(root: string, path: string): Promise<Buffer | null> {
  try {
    const { target } = await resolveWritableTarget(root, path);
    return await readFile(target);
  } catch (error) {
    if (isMissing(error)) return null;
    throw pathUnreadable(path, error);
  }
}

export function unknownAfter(error: unknown): Unfinished {
  const path = error instanceof BrainError ? (error.details as { path?: string } | undefined)?.path : undefined;
  return { outcome: "unknown", paths: [{ path: path ?? "the brain", reason: "unreadable" }] };
}

export async function checkKept(root: string, kept: readonly Kept[]): Promise<{ undo: Kept[]; unresolved: Unresolved[] }> {
  const undo: Kept[] = [];
  const unresolved: Unresolved[] = [];
  for (const entry of kept) {
    const bytes = await bytesOf(root, entry.path);
    const content = bytes === null ? null : sha(bytes);
    if (content === (entry.before === null ? null : sha(entry.before))) continue;
    if (content === null || content === entry.hash) undo.push(entry);
    else unresolved.push({ path: entry.path, reason: "changed" });
  }
  return { undo, unresolved };
}

export async function removeFile(root: string, path: string): Promise<void> {
  try {
    const { target } = await resolveWritableTarget(root, path);
    await rm(target, { force: true });
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}

export async function undoKept(root: string, { path, before }: Kept): Promise<void> {
  if (before === null) { await removeFile(root, path); return; }
  await ensureDirectory(root, join(path, ".."));
  await atomicWriteFile(root, path, before);
}

export async function attempt<T>(undo: readonly T[], step: (entry: T) => Promise<void>, pathOf: (entry: T) => string, check: () => Promise<{ undo: T[]; unresolved: Unresolved[] }>): Promise<Attempt> {
  let failure: unknown;
  for (const entry of undo) await step(entry).catch((error: unknown) => { failure ??= error; });
  try {
    const left = await check();
    const paths = [...left.undo.map((entry) => ({ path: pathOf(entry), reason: "not-undone" as const })), ...left.unresolved];
    return { result: paths.length === 0 ? { outcome: "restored" } : { outcome: "not-restored", paths }, failure };
  } catch (error) {
    return { result: unknownAfter(error), failure: failure ?? error };
  }
}

export async function putBack(root: string, { kept, folders }: Written): Promise<Restoration> {
  const restoration = await putFilesBack(root, kept);
  for (const folder of [...folders].reverse()) await rmdir(join(root, folder)).catch(() => undefined);
  return restoration;
}

async function putFilesBack(root: string, kept: readonly Kept[]): Promise<Restoration> {
  let first: Awaited<ReturnType<typeof checkKept>>;
  try { first = await checkKept(root, kept); } catch (error) { return unknownAfter(error); }
  if (first.unresolved.length > 0) return { outcome: "not-restored", paths: [...first.undo.map(({ path }) => ({ path, reason: "not-undone" as const })), ...first.unresolved] };
  return (await attempt(first.undo, (entry) => undoKept(root, entry), ({ path }) => path, () => checkKept(root, kept))).result;
}

export const causeOf = (error: unknown): { code: string; message: string } =>
  ({ code: error instanceof BrainError ? error.code : (error as NodeJS.ErrnoException | null)?.code ?? "INTERNAL", message: told(error) });

export const nextAfter = (op: string | null): string => op === null
  ? "No journal could be left, so nothing holds other commands back: look at these files before anything else writes to them"
  : "Every other command waits until `brain recover` has put them back";

export function writeFailed(what: string, error: unknown, restoration: Restoration, op: string | null, next: string = nextAfter(op)): BrainError {
  const cause = causeOf(error);
  if (restoration.outcome === "restored") {
    if (error instanceof BrainError && error.code !== "INTERNAL") return error;
    return new BrainError("INTERNAL", `${what} failed and was rolled back: ${cause.message}`, { outcome: "restored", cause });
  }
  const state = restoration.outcome === "unknown" ? "Whether its files are back as they were isn't known" : "Not every file is back as it was";
  return new BrainError(op === null ? "INTERNAL" : "RECOVERY_NEEDED", `${what} failed: ${cause.message}. ${state}. ${namedPaths(restoration.paths)}. ${next}`, { op, outcome: restoration.outcome, paths: restoration.paths, cause });
}
