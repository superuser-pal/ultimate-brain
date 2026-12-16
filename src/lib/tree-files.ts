import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { lstat, readdir, readFile, rmdir, unlink } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";

import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";

export type Action = "created" | "updated" | "removed" | "skipped";
export interface Change { path: string; action: Action; content?: string | Buffer }
export interface Written { path: string; before: Buffer | null; after: Buffer | null }

const NOISE = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

export const isNoise = (path: string): boolean => NOISE.has(path.slice(path.lastIndexOf("/") + 1));

export function unixLines(bytes: Buffer): Buffer {
  return bytes.includes("\r\n") ? Buffer.from(bytes.toString("latin1").replaceAll("\r\n", "\n"), "latin1") : bytes;
}

export const sameButLineEndings = (a: Buffer, b: Buffer): boolean => a.equals(b) || unixLines(a).equals(unixLines(b));

export async function writeChanges(root: string, written: readonly Change[]): Promise<Written[]> {
  const done: Array<{ change: Change; before: Buffer | null }> = [];
  try {
    for (const change of written) {
      const before = change.action === "created" ? null : await readOptionalBuffer(join(root, change.path));
      if (change.action === "removed") await unlink(join(root, change.path));
      else {
        await ensureDirectory(root, dirname(change.path));
        await atomicWriteFile(root, change.path, change.content!);
      }
      done.push({ change, before });
    }
    return done.map(({ change, before }) => ({ path: change.path, before, after: change.action === "removed" ? null : Buffer.from(change.content!) }));
  } catch (error) {
    for (const { change, before } of done.reverse()) {
      if (before === null) await unlink(join(root, change.path)).catch(() => undefined);
      else {
        await ensureDirectory(root, dirname(change.path)).catch(() => undefined);
        await atomicWriteFile(root, change.path, before).catch(() => undefined);
      }
    }
    throw error;
  }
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
