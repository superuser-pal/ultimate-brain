import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { lstat, readdir, readFile, rmdir } from "node:fs/promises";
import { join, posix, relative, sep } from "node:path";

import { BrainError } from "./errors.ts";
import { atomicCreateFile, atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { removeFile, sha, type Kept, type Written } from "./restoration.ts";
import { isMissing } from "./unreadable.ts";
import { recoveryTexts } from "../text/upgrade.ts";

export type Action = "created" | "updated" | "removed" | "skipped";
export interface Change { path: string; action: Action; content?: string | Buffer; planned?: string | Buffer }

const NOISE = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

export const isNoise = (path: string): boolean => NOISE.has(path.slice(path.lastIndexOf("/") + 1));

export function unixLines(bytes: Buffer): Buffer {
  return bytes.includes("\r\n") ? Buffer.from(bytes.toString("latin1").replaceAll("\r\n", "\n"), "latin1") : bytes;
}

export const sameButLineEndings = (a: Buffer, b: Buffer): boolean => a.equals(b) || unixLines(a).equals(unixLines(b));

export async function writeChanges(root: string, changes: readonly Change[], { kept, folders }: Written): Promise<void> {
  for (const { path, action, content, planned } of changes) {
    const hash = action === "removed" ? null : sha(content!);
    if (hash !== null) {
      folders.push(...missingFolders(root, posix.dirname(path)));
      await ensureDirectory(root, posix.dirname(path));
    }
    if (action === "created") {
      const entry: Kept = { path, hash, before: null };
      kept.push(entry);
      try {
        await atomicCreateFile(root, path, content!);
      } catch (error) {
        if ((error instanceof BrainError && error.code === "WRITE_CONFLICT") || isAbsent(join(root, path))) kept.pop();
        throw error;
      }
      await mergeOtherCase(root, entry, kept);
      continue;
    }
    const before = await bytesIfAny(join(root, path));
    if (planned !== undefined && !holds(before, planned)) throw new BrainError("WRITE_CONFLICT", recoveryTexts().changed_since_read(path));
    if (hash === null) await removeFile(root, path);
    else await atomicWriteFile(root, path, content!);
    kept.push({ path, hash, before });
  }
}

const holds = (bytes: Buffer | null, planned: string | Buffer): boolean =>
  bytes !== null && (typeof planned === "string" ? bytes.toString("utf8") === planned : bytes.equals(planned));

async function mergeOtherCase(root: string, created: Kept, kept: Kept[]): Promise<void> {
  const removed = kept.find((entry) => entry.hash === null && entry.path !== created.path && entry.path.toLowerCase() === created.path.toLowerCase());
  if (removed === undefined || await bytesIfAny(join(root, removed.path)) === null) return;
  removed.hash = created.hash;
  kept.splice(kept.indexOf(created), 1);
}

function isAbsent(path: string): boolean {
  try { lstatSync(path); return false; } catch (error) { return isMissing(error); }
}

function missingFolders(root: string, folder: string): string[] {
  const missing: string[] = [];
  for (let current = folder; current !== "." && current !== "" && !existsSync(join(root, current)); current = posix.dirname(current)) missing.unshift(current);
  return missing;
}

export async function bytesIfAny(path: string): Promise<Buffer | null> {
  try { return await readFile(path); } catch (error) { if (isMissing(error)) return null; throw error; }
}

export async function pruneEmpty(folder: string, self: boolean): Promise<void> {
  let entries;
  try { entries = await readdir(folder, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) if (entry.isDirectory()) await pruneEmpty(join(folder, entry.name), true);
  if (self) await rmdir(folder).catch(() => undefined);
}

export async function listFiles(folder: string): Promise<string[]> {
  const files: string[] = [];
  async function visit(current: string): Promise<void> {
    let entries;
    try { entries = await readdir(current, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) await visit(path);
      else files.push(relative(folder, path).split(sep).join("/"));
    }
  }
  await visit(folder);
  return files;
}

export function listFilesSync(folder: string, prefix = ""): string[] {
  let entries;
  try { entries = readdirSync(join(folder, prefix), { withFileTypes: true }); } catch { return []; }
  return entries.flatMap((entry) => (entry.isDirectory() ? listFilesSync(folder, `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`]));
}

export async function readOptionalBuffer(path: string): Promise<Buffer | null> {
  try {
    if (!(await lstat(path)).isFile()) return null;
    return await readFile(path);
  } catch {
    return null;
  }
}

export function readFileIfRegular(path: string): Buffer | null {
  try { return lstatSync(path).isFile() ? readFileSync(path) : null; } catch { return null; }
}

export function folderNames(path: string): string[] {
  if (!existsSync(path)) return [];
  try { return readdirSync(path, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name); } catch { return []; }
}
