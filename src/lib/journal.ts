import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readdirSync } from "node:fs";
import { readFile, rm, rmdir } from "node:fs/promises";
import { join, posix } from "node:path";
import { promisify } from "node:util";

import { BrainError } from "./errors.ts";
import { atomicWriteFile, ensureDirectory, resolveWritableTarget } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { logAfter, type LogEntry } from "./log.ts";
import { compareCodePoints } from "./notes.ts";
import { gitUnreadable, isMissing, pathUnreadable, reasonOf } from "./unreadable.ts";
import type { Workspace } from "./workspace.ts";

const exec = promisify(execFile);
const DIR = "_journal";
const OP_ID = /^op-[0-9a-f]{8}$/;
const LEFT_BY_A_WRITE = /^\.op-[0-9a-f]{8}\.json\..+\.tmp$/;

export interface JournalEntry { path: string; hash: string | null; new: boolean; removed?: true }
export interface Journal { op: string; written: string; entries: JournalEntry[] }

export const sha = (content: string | Buffer): string => createHash("sha256").update(content).digest("hex");
export const newOpId = (): string => `op-${randomBytes(4).toString("hex")}`;

export type InterruptedWrite = "none" | "waiting" | "unknown";

export function interruptedWrite(root: string): InterruptedWrite {
  try {
    return readdirSync(join(root, DIR)).some((name) => name.endsWith(".json")) ? "waiting" : "none";
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? "none" : "unknown";
  }
}

export function refuseInterruptedWrite(root: string): void {
  const state = interruptedWrite(root);
  if (state === "waiting") throw new BrainError("RECOVERY_NEEDED", "An interrupted operation left a journal: run `brain recover` first");
  if (state === "unknown") throw new BrainError("RECOVERY_NEEDED", `${DIR}/ is there and can't be read, so an interrupted operation can't be ruled out: make it readable, then run \`brain recover\``);
}

async function git(root: string, args: string[]): Promise<string> {
  const { stdout } = await exec("git", ["--literal-pathspecs", ...args], { cwd: root, maxBuffer: 16 * 1024 * 1024 });
  return stdout;
}

export async function assertCleanTree(root: string): Promise<void> {
  let status: string;
  try {
    await git(root, ["rev-parse", "--is-inside-work-tree"]);
    status = await git(root, ["status", "--porcelain", "--", "."]);
  } catch {
    throw new BrainError("DIRTY_TREE", "The brain is not a Git work tree, so the operation cannot be journaled");
  }
  if (status.trim() !== "") throw new BrainError("DIRTY_TREE", "The brain has uncommitted changes and no journal: commit or discard them first");
}

export async function writeJournal(root: string, journal: Journal): Promise<void> {
  await ensureDirectory(root, DIR);
  await atomicWriteFile(root, `${DIR}/${journal.op}.json`, `${JSON.stringify(journal, null, 2)}\n`);
}

export async function removeJournal(root: string, op: string): Promise<boolean> {
  try {
    await rm(join(root, DIR, `${op}.json`), { force: true });
    const left = readdirSync(join(root, DIR));
    if (left.every((name) => LEFT_BY_A_WRITE.test(name))) await rm(join(root, DIR), { recursive: true, force: true });
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT";
  }
}

export async function commitWithOp(root: string, op: string, paths: string[], subject: string, trailers: readonly string[] = []): Promise<void> {
  await git(root, ["add", "-A", "--", ...paths]);
  await git(root, ["commit", "-m", `${subject}\n\n${[`Op: ${op}`, ...trailers].join("\n")}`, "--only", "--", ...paths]);
}

async function commitExists(root: string, op: string): Promise<boolean> {
  return (await readGit(root, "the brain's history", ["log", "-1", "--format=%H", "--basic-regexp", `--grep=^Op: ${op}$`])).trim() !== "";
}

export type UnresolvedReason = "changed" | "missing" | "staged" | "committed-since" | "no-proof" | "not-undone" | "unreadable";
export interface Unresolved { path: string; reason: UnresolvedReason }
export interface Unfinished { outcome: "not-restored" | "unknown"; paths: Unresolved[] }
export type Restoration = { outcome: "restored" } | Unfinished;
export interface Recovered { op: string; action: "committed" | "restored" }

interface Found { entry: JournalEntry; content: string | null; blob: string | null; head: string | null; staged: string | null }

async function readGit(root: string, what: string, args: string[]): Promise<string> {
  try { return await git(root, args); } catch (error) { throw gitUnreadable(what, error); }
}

async function blobs(root: string, what: string, args: string[], paths: readonly string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (const line of (await readGit(root, what, [...args, "-z", "--", ...paths])).split("\0")) {
    const match = /^\d+ (?:[a-z]+ )?([0-9a-f]+)(?: (\d))?\t(.+)$/s.exec(line);
    if (match !== null) found.set(match[3]!.normalize("NFC"), (match[2] ?? "0") === "0" ? match[1]! : "unmerged");
  }
  return found;
}

async function contentOf(root: string, path: string): Promise<string | null> {
  try {
    const { target } = await resolveWritableTarget(root, path);
    return sha(await readFile(target));
  } catch (error) {
    if (isMissing(error)) return null;
    throw pathUnreadable(path, error);
  }
}

async function findAll(root: string, entries: readonly JournalEntry[]): Promise<Found[]> {
  const paths = entries.map((entry) => entry.path);
  const head = await blobs(root, "the last commit", ["ls-tree", "HEAD"], paths);
  const index = await blobs(root, "the staging area", ["ls-files", "-s"], paths);
  const found: Found[] = [];
  for (const entry of entries) {
    const content = await contentOf(root, entry.path);
    const blob = content === null ? null : (await readGit(root, entry.path, ["hash-object", "--", entry.path])).trim();
    const key = entry.path.normalize("NFC");
    found.push({ entry, content, blob, head: head.get(key) ?? null, staged: index.get(key) ?? null });
  }
  return found;
}

async function stagedByTheWrite(root: string, { entry, content, blob, staged }: Found): Promise<boolean> {
  if (staged === null || entry.hash === null) return staged === null && entry.removed === true;
  if (staged === "unmerged") return false;
  if (content === entry.hash && staged === blob) return true;
  return sha(await readGit(root, entry.path, ["cat-file", "blob", staged])) === entry.hash;
}

async function judge(root: string, found: Found): Promise<"as-committed" | "to-undo" | UnresolvedReason> {
  const { entry, content, blob, head, staged } = found;
  if (blob === head && staged === head) return "as-committed";
  if (entry.hash === null && entry.removed !== true) return "no-proof";
  if ((head === null) !== entry.new) return "committed-since";
  if (blob !== head && content !== entry.hash) return content === null ? "missing" : "changed";
  return staged === head || await stagedByTheWrite(root, found) ? "to-undo" : "staged";
}

function unknownAfter(error: unknown): Unfinished {
  const path = error instanceof BrainError ? (error.details as { path?: string } | undefined)?.path : undefined;
  return { outcome: "unknown", paths: [{ path: path ?? "the brain", reason: "unreadable" }] };
}

async function check(root: string, journal: Journal): Promise<{ undo: Found[]; unresolved: Unresolved[] }> {
  const undo: Found[] = [];
  const unresolved: Unresolved[] = [];
  for (const found of await findAll(root, journal.entries)) {
    const verdict = await judge(root, found);
    if (verdict === "to-undo") undo.push(found);
    else if (verdict !== "as-committed") unresolved.push({ path: found.entry.path, reason: verdict });
  }
  return { undo, unresolved };
}

async function undoPath(root: string, { entry: { path }, head }: Found): Promise<void> {
  if (head !== null) { await git(root, ["restore", "--source=HEAD", "--staged", "--worktree", "--", path]); return; }
  await git(root, ["rm", "-q", "-f", "--cached", "--ignore-unmatch", "--", path]);
  await rm(join(root, path), { force: true });
  await pruneEmpty(root, posix.dirname(path));
}

async function restore(root: string, journal: Journal, undo: readonly Found[]): Promise<{ result: Restoration; failure?: unknown }> {
  let failure: unknown;
  try { for (const found of undo) await undoPath(root, found); } catch (error) { failure = error; }
  try {
    const left = await check(root, journal);
    const paths = [...left.undo.map(({ entry }) => ({ path: entry.path, reason: "not-undone" as const })), ...left.unresolved];
    return { result: paths.length === 0 ? { outcome: "restored" } : { outcome: "not-restored", paths }, failure };
  } catch (error) {
    return { result: unknownAfter(error), failure: failure ?? error };
  }
}

const REASONS: Record<UnresolvedReason, string> = {
  changed: "changed after the interrupted operation",
  missing: "not there any more, and the operation didn't remove it",
  staged: "something else is staged for it",
  "committed-since": "committed, or taken out of Git, since the operation began",
  "no-proof": "differs from the last commit, and this older journal doesn't say what the operation left",
  "not-undone": "could not be put back",
  unreadable: "can't be read",
};

const told = (error: unknown): string => error instanceof Error ? error.message : String(error);

function stopped(op: string | null, result: Unfinished, sentence: string): BrainError {
  return new BrainError("RECOVERY_NEEDED", sentence, { op, outcome: result.outcome, paths: result.paths });
}

function unresolvedError(op: string, result: Unfinished, start: string, failure?: unknown): BrainError {
  const why = failure === undefined ? "" : ` (${told(failure)})`;
  const named = result.paths.map(({ path, reason }) => `${path}: ${REASONS[reason]}`).join("; ");
  const next = result.outcome === "unknown"
    ? "Make it readable, then run `brain recover` again"
    : `Copy out what you want to keep, put each file back with \`git restore --source=HEAD --staged --worktree -- <path>\` (or remove it when the last commit doesn't have it) and run \`brain recover\` again; or delete ${DIR}/${op}.json to leave every file as it is now`;
  return stopped(op, result, `${start}${why}. The journal was kept. ${named}. ${next}`);
}

async function readJournal(root: string, name: string): Promise<Journal> {
  try {
    const journal = JSON.parse(await readFile(join(root, DIR, name), "utf8")) as Journal;
    if (!isJournal(journal) || name !== `${journal.op}.json`) throw new Error("not a journal");
    return journal;
  } catch {
    const path = `${DIR}/${name}`;
    throw stopped(null, { outcome: "unknown", paths: [{ path, reason: "unreadable" }] }, `${path} cannot be read, so recovery cannot tell what to undo: check \`git status\`, undo the operation by hand and delete that file`);
  }
}

function isJournal(value: unknown): value is Journal {
  if (!isRecord(value) || typeof value.op !== "string" || !OP_ID.test(value.op) || typeof value.written !== "string" || !Array.isArray(value.entries)) return false;
  return value.entries.every((entry) => isRecord(entry) && isBrainPath(entry.path) && typeof entry.new === "boolean"
    && (entry.removed === undefined || (entry.removed === true && entry.hash === null))
    && (entry.hash === null || (typeof entry.hash === "string" && /^[0-9a-f]{64}$/.test(entry.hash))));
}

function isBrainPath(path: unknown): boolean {
  return typeof path === "string" && path !== "" && !/^\/|\\|^[A-Za-z]:/.test(path) && path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

async function waitingJournals(root: string): Promise<Journal[]> {
  let names: string[];
  try {
    names = readdirSync(join(root, DIR)).filter((name) => name.endsWith(".json")).sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw stopped(null, { outcome: "unknown", paths: [{ path: `${DIR}/`, reason: "unreadable" }] }, `${DIR}/ is there and can't be read (${reasonOf(error)}), so recovery can't tell whether an operation was interrupted. Nothing was changed: make it readable, then run \`brain recover\` again`);
  }
  const journals: Journal[] = [];
  for (const name of names) journals.push(await readJournal(root, name));
  return journals.sort((a, b) => compareCodePoints(a.written, b.written));
}

export async function recoverAll(root: string): Promise<Recovered[]> {
  const plans: Array<{ journal: Journal; undo: Found[] | null }> = [];
  for (const journal of await waitingJournals(root)) {
    const start = `Recovery of ${journal.op} changed nothing`;
    let checked: Awaited<ReturnType<typeof check>> | null;
    try {
      checked = await commitExists(root, journal.op) ? null : await check(root, journal);
    } catch (error) {
      throw unresolvedError(journal.op, unknownAfter(error), start, error);
    }
    if (checked !== null && checked.unresolved.length > 0) throw unresolvedError(journal.op, { outcome: "not-restored", paths: checked.unresolved }, start);
    plans.push({ journal, undo: checked?.undo ?? null });
  }
  const done: Recovered[] = [];
  for (const { journal, undo } of plans) {
    if (undo !== null) {
      const { result, failure } = await restore(root, journal, undo);
      if (result.outcome !== "restored") throw unresolvedError(journal.op, result, `Recovery of ${journal.op} could not finish`, failure);
    }
    if (!await removeJournal(root, journal.op)) {
      const path = `${DIR}/${journal.op}.json`;
      throw stopped(journal.op, { outcome: "unknown", paths: [{ path, reason: "unreadable" }] }, `${undo === null ? `${journal.op} is committed` : `Every file of ${journal.op} is as the last commit has it`}, but ${path} can't be removed: make ${DIR}/ writable, then run \`brain recover\` again`);
    }
    done.push({ op: journal.op, action: undo === null ? "committed" : "restored" });
  }
  return done;
}

async function pruneEmpty(root: string, folder: string): Promise<void> {
  for (let current = folder; current !== "." && current !== "" && current !== DIR; current = posix.dirname(current)) {
    try { if (readdirSync(join(root, current)).length > 0) return; await rmdir(join(root, current)); } catch { return; }
  }
}

export const stagedEntries = (workspace: Workspace): JournalEntry[] =>
  workspace.changedPaths.map((path) => ({ path, hash: sha(workspace.stagedContent(path)!), new: workspace.isNew(path) }));

export async function logEntry(root: string, now: Date, log: readonly LogEntry[]): Promise<JournalEntry> {
  const { path, content, isNew } = await logAfter(root, now, log);
  return { path, hash: sha(content), new: isNew };
}

export async function commitJournaled(root: string, workspace: Workspace, log: readonly LogEntry[], now: Date, subject: string, options: { trailers?: readonly string[]; remove?: readonly string[] } = {}): Promise<string> {
  await assertCleanTree(root);
  const op = newOpId();
  const entries = stagedEntries(workspace);
  for (const path of options.remove ?? []) entries.push({ path, hash: null, new: false, removed: true });
  if (log.length > 0) entries.push(await logEntry(root, now, log));
  await writeJournal(root, { op, written: now.toISOString(), entries });
  try {
    await workspace.commit(log, now);
    for (const path of options.remove ?? []) await rm(join(root, path), { force: true });
    await commitWithOp(root, op, entries.map((entry) => entry.path), subject, options.trailers);
  } catch (error) {
    try { await recoverAll(root); } catch {}
    throw error instanceof BrainError ? error : new BrainError("INTERNAL", `The write failed and was rolled back: ${error instanceof Error ? error.message : String(error)}`);
  }
  await removeJournal(root, op);
  return op;
}
