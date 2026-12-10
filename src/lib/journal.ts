import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { readFile, rm, rmdir, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

import { BrainError } from "./errors.ts";
import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import type { LogEntry } from "./log.ts";
import { formatTimestamp } from "./time.ts";
import type { Workspace } from "./workspace.ts";

const exec = promisify(execFile);
const DIR = "_journal";

export interface JournalEntry { path: string; hash: string | null; new: boolean }
export interface Journal { op: string; written: string; entries: JournalEntry[] }

export const sha = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");
export const newOpId = (): string => `op-${randomBytes(4).toString("hex")}`;

export function journalExists(root: string): boolean {
  try { return readdirSync(join(root, DIR)).some((name) => name.endsWith(".json")); } catch { return false; }
}

export function refuseInterruptedWrite(root: string): void {
  if (journalExists(root)) throw new BrainError("RECOVERY_NEEDED", "An interrupted operation left a journal: run `brain recover` first");
}

async function git(root: string, args: string[]): Promise<string> {
  const { stdout } = await exec("git", args, { cwd: root, maxBuffer: 16 * 1024 * 1024 });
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

export async function removeJournal(root: string, op: string): Promise<void> {
  await unlink(join(root, DIR, `${op}.json`)).catch(() => undefined);
  if (!journalExists(root)) await rm(join(root, DIR), { recursive: true, force: true });
}

export async function commitWithOp(root: string, op: string, paths: string[], subject: string, trailers: readonly string[] = []): Promise<void> {
  await git(root, ["add", "-A", "--", ...paths]);
  await git(root, ["commit", "-m", `${subject}\n\n${[`Op: ${op}`, ...trailers].join("\n")}`, "--only", "--", ...paths]);
}

async function commitExists(root: string, op: string): Promise<boolean> {
  try { return (await git(root, ["log", "-1", "--format=%H", `--grep=^Op: ${op}$`])).trim() !== ""; } catch { return false; }
}

export interface Recovered { op: string; action: "committed" | "restored" }

export async function recoverAll(root: string): Promise<Recovered[]> {
  const dir = join(root, DIR);
  if (!existsSync(dir)) return [];
  const done: Recovered[] = [];
  for (const name of readdirSync(dir).filter((entry) => entry.endsWith(".json")).sort()) {
    let journal: Journal;
    try { journal = JSON.parse(await readFile(join(dir, name), "utf8")) as Journal; if (typeof journal.op !== "string" || !Array.isArray(journal.entries)) throw new Error("not a journal"); } catch {
      throw new BrainError("RECOVERY_NEEDED", `_journal/${name} cannot be read, so recovery cannot tell what to undo: check \`git status\`, undo the operation by hand and delete that file`);
    }
    try {
      if (await commitExists(root, journal.op)) { await removeJournal(root, journal.op); done.push({ op: journal.op, action: "committed" }); continue; }
      for (const entry of journal.entries) {
        const current = await readFile(join(root, entry.path), "utf8").catch(() => null);
        const head = entry.new ? null : await git(root, ["show", `HEAD:${entry.path}`]).catch(() => null);
        const own = entry.hash === null || current === null || sha(current) === entry.hash || (head !== null && current === head);
        if (!own) throw new Error(`${entry.path} was changed after the interrupted operation; resolve it by hand, then delete the journal`);
      }
      for (const entry of journal.entries) {
        if (entry.new) {
          await git(root, ["rm", "-q", "--cached", "--ignore-unmatch", "--", entry.path]);
          await rm(join(root, entry.path), { force: true });
          await pruneEmpty(root, dirname(entry.path));
        } else await git(root, ["restore", "--source=HEAD", "--staged", "--worktree", "--", entry.path]);
      }
      await removeJournal(root, journal.op);
      done.push({ op: journal.op, action: "restored" });
    } catch (error) {
      throw new BrainError("RECOVERY_NEEDED", `Recovery of ${journal.op} failed and the journal was kept: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return done;
}

async function pruneEmpty(root: string, folder: string): Promise<void> {
  for (let current = folder; current !== "." && current !== "" && current !== DIR; current = dirname(current)) {
    try { if (readdirSync(join(root, current)).length > 0) return; await rmdir(join(root, current)); } catch { return; }
  }
}

export async function commitJournaled(root: string, workspace: Workspace, log: readonly LogEntry[], now: Date, subject: string, options: { trailers?: readonly string[]; remove?: readonly string[] } = {}): Promise<string> {
  await assertCleanTree(root);
  const op = newOpId();
  const entries: JournalEntry[] = workspace.changedPaths.map((path) => ({ path, hash: sha(workspace.stagedContent(path) ?? ""), new: workspace.isNew(path) }));
  for (const path of options.remove ?? []) entries.push({ path, hash: null, new: false });
  if (log.length > 0) {
    const logPath = `log/${formatTimestamp(now).slice(0, 7)}.md`;
    entries.push({ path: logPath, hash: null, new: !existsSync(join(root, logPath)) });
  }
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
