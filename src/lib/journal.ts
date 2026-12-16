import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { readFile, rm, rmdir } from "node:fs/promises";
import { join, posix } from "node:path";
import { promisify } from "node:util";

import { BrainError } from "./errors.ts";
import { atomicCreateFile, atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { appendLog, logAfter, logPath, type LogEntry } from "./log.ts";
import { compareCodePoints } from "./notes.ts";
import { attempt, bytesOf, checkKept, namedPaths, putBack, removeFile, sha, told, undoKept, unknownAfter, writeFailed, type Attempt, type Kept, type Unfinished, type Unresolved, type UnresolvedReason } from "./restoration.ts";
import { gitUnreadable, isMissing, reasonOf } from "./unreadable.ts";
import type { Workspace } from "./workspace.ts";

const exec = promisify(execFile);
const DIR = "_journal";
const OP_ID = /^op-[0-9a-f]{8}$/;
const LEFT_BY_A_WRITE = /^(?:\.gitignore|\.(?:op-[0-9a-f]{8}\.json|\.gitignore)\..+\.tmp)$/;

export interface JournalEntry { path: string; hash: string | null; new: boolean; removed?: true }
export interface Journal { op: string; written: string; entries: JournalEntry[] }
interface KeptJournal { op: string; written: string; kept: Kept[] }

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

async function writeJournal(root: string, journal: Journal | { op: string; written: string; kept: unknown[] }): Promise<void> {
  await ensureDirectory(root, DIR);
  await atomicWriteFile(root, `${DIR}/.gitignore`, "*\n");
  await atomicWriteFile(root, `${DIR}/${journal.op}.json`, `${JSON.stringify(journal, null, 2)}\n`);
}

async function removeJournal(root: string, op: string): Promise<boolean> {
  try {
    await rm(join(root, DIR, `${op}.json`), { force: true });
    const left = readdirSync(join(root, DIR));
    if (left.every((name) => LEFT_BY_A_WRITE.test(name))) await rm(join(root, DIR), { recursive: true, force: true });
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT";
  }
}

async function commitWithOp(root: string, op: string, paths: string[], subject: string, trailers: readonly string[] = []): Promise<void> {
  await git(root, ["add", "-A", "--", ...paths]);
  await git(root, ["commit", "-m", `${subject}\n\n${[`Op: ${op}`, ...trailers].join("\n")}`, "--only", "--", ...paths]);
}

async function commitExists(root: string, op: string): Promise<boolean> {
  return (await readGit(root, "the brain's history", ["log", "-1", "--format=%H", "--basic-regexp", `--grep=^Op: ${op}$`])).trim() !== "";
}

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

async function findAll(root: string, entries: readonly JournalEntry[]): Promise<Found[]> {
  const paths = entries.map((entry) => entry.path);
  const head = await blobs(root, "the last commit", ["ls-tree", "HEAD"], paths);
  const index = await blobs(root, "the staging area", ["ls-files", "-s"], paths);
  const found: Found[] = [];
  for (const entry of entries) {
    const bytes = await bytesOf(root, entry.path);
    const content = bytes === null ? null : sha(bytes);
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
  await removeFile(root, path);
  await pruneEmpty(root, posix.dirname(path));
}

function stopped(op: string | null, result: Unfinished, sentence: string): BrainError {
  return new BrainError("RECOVERY_NEEDED", sentence, { op, outcome: result.outcome, paths: result.paths });
}

function unresolvedError(journal: Journal | KeptJournal, result: Unfinished, start: string, failure?: unknown): BrainError {
  const why = failure === undefined ? "" : ` (${told(failure)})`;
  const back = "kept" in journal
    ? "remove each file and run `brain recover` again, which puts back its earlier text"
    : "put each file back with `git restore --source=HEAD --staged --worktree -- <path>` (or remove it when the last commit doesn't have it) and run `brain recover` again";
  const next = result.outcome === "unknown"
    ? "Make it readable, then run `brain recover` again"
    : `Copy out what you want to keep, ${back}; or delete ${DIR}/${journal.op}.json to leave every file as it is now`;
  return stopped(journal.op, result, `${start}${why}. The journal was kept. ${namedPaths(result.paths)}. ${next}`);
}

async function readJournal(root: string, name: string): Promise<Journal | KeptJournal> {
  try {
    const value: unknown = JSON.parse(await readFile(join(root, DIR, name), "utf8"));
    if (!isRecord(value) || typeof value.op !== "string" || !OP_ID.test(value.op) || typeof value.written !== "string" || name !== `${value.op}.json`) throw new Error("not a journal");
    const { op, written } = value;
    if (Array.isArray(value.entries) && value.entries.every(isEntry)) return { op, written, entries: value.entries };
    if (Array.isArray(value.kept)) return { op, written, kept: value.kept.map(keptOf) };
    throw new Error("not a journal");
  } catch {
    const path = `${DIR}/${name}`;
    throw stopped(null, { outcome: "unknown", paths: [{ path, reason: "unreadable" }] }, `${path} cannot be read, so recovery cannot tell what to undo: check \`git status\`, undo the operation by hand and delete that file`);
  }
}

function isEntry(entry: unknown): entry is JournalEntry {
  return isRecord(entry) && isBrainPath(entry.path) && typeof entry.new === "boolean"
    && (entry.removed === undefined || (entry.removed === true && entry.hash === null)) && isHash(entry.hash);
}

const isHash = (value: unknown): value is string | null => value === null || (typeof value === "string" && /^[0-9a-f]{64}$/.test(value));

function keptOf(entry: unknown): Kept {
  if (!isRecord(entry) || !isBrainPath(entry.path) || !isHash(entry.hash)) throw new Error("not a journal");
  const { path, hash, before, before_base64: coded } = entry;
  if (typeof coded === "string") return { path, hash, before: Buffer.from(coded, "base64") };
  if (before !== null && typeof before !== "string") throw new Error("not a journal");
  return { path, hash, before: before === null ? null : Buffer.from(before) };
}

function savedKept({ path, hash, before }: Kept): Record<string, unknown> {
  if (before === null) return { path, hash, before };
  const text = before.toString("utf8");
  return { path, hash, ...(Buffer.from(text).equals(before) ? { before: text } : { before_base64: before.toString("base64") }) };
}

function isBrainPath(path: unknown): path is string {
  return typeof path === "string" && path !== "" && !/^\/|\\|^[A-Za-z]:/.test(path) && path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

async function waitingJournals(root: string): Promise<Array<Journal | KeptJournal>> {
  let names: string[];
  try {
    names = readdirSync(join(root, DIR)).filter((name) => name.endsWith(".json")).sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw stopped(null, { outcome: "unknown", paths: [{ path: `${DIR}/`, reason: "unreadable" }] }, `${DIR}/ is there and can't be read (${reasonOf(error)}), so recovery can't tell whether an operation was interrupted. Nothing was changed: make it readable, then run \`brain recover\` again`);
  }
  const journals: Array<Journal | KeptJournal> = [];
  for (const name of names) journals.push(await readJournal(root, name));
  return journals.sort((a, b) => compareCodePoints(a.written, b.written));
}

interface Plan { unresolved: Unresolved[]; undo: () => Promise<Attempt> }

async function planFor(root: string, journal: Journal | KeptJournal): Promise<Plan | null> {
  if ("kept" in journal) {
    const { undo, unresolved } = await checkKept(root, journal.kept);
    const step = async (entry: Kept) => { await undoKept(root, entry); if (entry.before === null) await pruneEmpty(root, posix.dirname(entry.path)); };
    return { unresolved, undo: () => attempt(undo, step, ({ path }) => path, () => checkKept(root, journal.kept)) };
  }
  if (await commitExists(root, journal.op)) return null;
  const { undo, unresolved } = await check(root, journal);
  return { unresolved, undo: () => attempt(undo, (found) => undoPath(root, found), ({ entry }) => entry.path, () => check(root, journal)) };
}

export async function recoverAll(root: string): Promise<Recovered[]> {
  const plans: Array<{ journal: Journal | KeptJournal; plan: Plan | null }> = [];
  for (const journal of await waitingJournals(root)) {
    const start = `Recovery of ${journal.op} changed nothing`;
    let plan: Plan | null;
    try { plan = await planFor(root, journal); } catch (error) { throw unresolvedError(journal, unknownAfter(error), start, error); }
    if (plan !== null && plan.unresolved.length > 0) throw unresolvedError(journal, { outcome: "not-restored", paths: plan.unresolved }, start);
    plans.push({ journal, plan });
  }
  const done: Recovered[] = [];
  for (const { journal, plan } of plans) {
    if (plan !== null) {
      const { result, failure } = await plan.undo();
      if (result.outcome !== "restored") throw unresolvedError(journal, result, `Recovery of ${journal.op} could not finish`, failure);
    }
    if (!await removeJournal(root, journal.op)) {
      const path = `${DIR}/${journal.op}.json`;
      throw stopped(journal.op, { outcome: "unknown", paths: [{ path, reason: "unreadable" }] }, `${plan === null ? `${journal.op} is committed` : `Every file of ${journal.op} is back as it was`}, but ${path} can't be removed: make ${DIR}/ writable, then run \`brain recover\` again`);
    }
    done.push({ op: journal.op, action: plan === null ? "committed" : "restored" });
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

export interface Journaled { entries: JournalEntry[]; now: Date; subject: string; trailers?: readonly string[]; what?: string }

export async function writeJournaled(root: string, { entries, now, subject, trailers, what = "The write" }: Journaled, write: () => Promise<unknown>): Promise<string> {
  const op = newOpId();
  await writeJournal(root, { op, written: now.toISOString(), entries });
  try {
    await write();
    await commitWithOp(root, op, entries.map((entry) => entry.path), subject, trailers);
  } catch (error) {
    if (await stands(root, op, what, error)) return op;
    throw writeFailed(what, error, { outcome: "restored" }, null);
  }
  await removeJournal(root, op);
  return op;
}

async function stands(root: string, op: string, what: string, error: unknown): Promise<boolean> {
  let done: Recovered[];
  try {
    done = await recoverAll(root);
  } catch (stop) {
    throw writeFailed(what, error, stop instanceof BrainError ? stop.details as Unfinished : unknownAfter(stop), op);
  }
  const own = done.find((entry) => entry.op === op);
  if (own === undefined) throw writeFailed(what, error, { outcome: "unknown", paths: [{ path: `${DIR}/${op}.json`, reason: "missing" }] }, null);
  return own.action === "committed";
}

export interface FileWrite { path: string; content: string; isNew: boolean; replaces?: Buffer }
export interface WriteOptions { log?: readonly LogEntry[]; now?: Date; remove?: readonly string[]; journaled?: boolean; commit?: () => Promise<void> }

export async function writeAllOrNone(root: string, files: readonly FileWrite[], { log = [], now = new Date(), remove = [], journaled = false, commit }: WriteOptions = {}): Promise<void> {
  const kept: Kept[] = [];
  const folders: string[] = [];
  const before = (path: string) => bytesIfAny(join(root, path));
  try {
    for (const { path, content, isNew, replaces } of files) {
      const folder = posix.dirname(path);
      folders.push(...missingFolders(root, folder));
      await ensureDirectory(root, folder);
      const entry: Kept = { path, hash: sha(content), before: isNew ? null : await before(path) };
      if (replaces !== undefined && entry.before?.equals(replaces) !== true) throw new BrainError("BRAIN_CHANGED", `${path} changed after it was checked, so it was not replaced: run the command again`, { path });
      if (isNew) {
        kept.push(entry);
        await atomicCreateFile(root, path, content).catch((error: unknown) => { if (error instanceof BrainError && error.code === "WRITE_CONFLICT") kept.pop(); throw error; });
      } else {
        await atomicWriteFile(root, path, content);
        kept.push(entry);
      }
    }
    for (const path of remove) {
      const entry: Kept = { path, hash: null, before: await before(path) };
      await removeFile(root, path);
      kept.push(entry);
    }
    if (log.length > 0) {
      const path = logPath(now);
      const earlier = await before(path);
      kept.push({ path, hash: sha((await logAfter(root, now, log)).content), before: earlier });
      await appendLog(root, now, log);
    }
    await commit?.();
  } catch (error) {
    if (journaled) throw error;
    const restoration = await putBack(root, kept);
    for (const folder of folders.reverse()) await rmdir(join(root, folder)).catch(() => undefined);
    const op = restoration.outcome === "restored" ? null : await keepEvidence(root, now, kept);
    throw writeFailed("The write", error, restoration, op);
  }
}

function missingFolders(root: string, folder: string): string[] {
  const missing: string[] = [];
  for (let current = folder; current !== "." && current !== "" && !existsSync(join(root, current)); current = posix.dirname(current)) missing.unshift(current);
  return missing;
}

async function keepEvidence(root: string, now: Date, kept: readonly Kept[]): Promise<string | null> {
  const op = newOpId();
  try {
    await writeJournal(root, { op, written: now.toISOString(), kept: kept.map(savedKept) });
    return op;
  } catch {
    return null;
  }
}

async function bytesIfAny(path: string): Promise<Buffer | null> {
  try { return await readFile(path); } catch (error) { if (isMissing(error)) return null; throw error; }
}

export async function commitJournaled(root: string, workspace: Workspace, log: readonly LogEntry[], now: Date, subject: string, options: { trailers?: readonly string[]; remove?: readonly string[] } = {}): Promise<string> {
  await assertCleanTree(root);
  const remove = options.remove ?? [];
  const entries = stagedEntries(workspace);
  for (const path of remove) entries.push({ path, hash: null, new: false, removed: true });
  if (log.length > 0) entries.push(await logEntry(root, now, log));
  return writeJournaled(root, { entries, now, subject, trailers: options.trailers }, () => workspace.commit(log, now, { remove, journaled: true }));
}
