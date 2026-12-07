import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { isRecord } from "./input.ts";
import { allowedPath, type WriteList } from "./job-table.ts";
import { RUNS_IGNORE } from "./run-log.ts";
import { STRUCTURE_END, STRUCTURE_START } from "./structure.ts";

const exec = promisify(execFile);
const MAX_PATHS = 10;

export interface Baseline {
  head: string | null;
  dirty: Map<string, string>;
  brainJson: string | null;
  agentsMd: string | null;
}

async function git(root: string, args: readonly string[]): Promise<string | null> {
  try {
    return (await exec("git", [...args], { cwd: root, maxBuffer: 64 * 1024 * 1024, windowsHide: true })).stdout;
  } catch {
    return null;
  }
}

async function readText(root: string, path: string): Promise<string | null> {
  try {
    return await readFile(join(root, path), "utf8");
  } catch {
    return null;
  }
}

async function contentHash(root: string, path: string): Promise<string> {
  try {
    return createHash("sha256").update(await readFile(join(root, path))).digest("hex");
  } catch {
    return "deleted";
  }
}

export function porcelainPaths(output: string): string[] {
  const parts = output.split("\0");
  const paths: string[] = [];
  for (let index = 0; index < parts.length; index += 1) {
    const entry = parts[index]!;
    if (entry.length < 4) continue;
    paths.push(entry.slice(3));
    if (entry[0] === "R" || entry[0] === "C") {
      const from = parts[index + 1];
      if (from !== undefined && from !== "") paths.push(from);
      index += 1;
    }
  }
  return paths;
}

async function dirtyPaths(root: string): Promise<string[]> {
  const output = await git(root, ["status", "--porcelain", "-z", "--untracked-files=all"]);
  return output === null ? [] : porcelainPaths(output).filter((path) => !path.startsWith(RUNS_IGNORE));
}

export async function takeBaseline(root: string): Promise<Baseline> {
  const head = (await git(root, ["rev-parse", "--verify", "--quiet", "HEAD"]))?.trim() || null;
  const dirty = new Map<string, string>();
  for (const path of await dirtyPaths(root)) dirty.set(path, await contentHash(root, path));
  return { head, dirty, brainJson: await readText(root, "brain.json"), agentsMd: await readText(root, "AGENTS.md") };
}

export async function changedSince(root: string, baseline: Baseline): Promise<string[]> {
  const changed = new Set<string>();
  const head = (await git(root, ["rev-parse", "--verify", "--quiet", "HEAD"]))?.trim() || null;
  if (head !== null && head !== baseline.head) {
    const range = baseline.head === null ? ["diff-tree", "--root", "-r", "--name-only", "-z", "--no-commit-id", head] : ["diff", "--name-only", "-z", `${baseline.head}..${head}`];
    for (const path of (await git(root, range) ?? "").split("\0")) if (path !== "") changed.add(path);
  }
  for (const path of await dirtyPaths(root)) {
    const before = baseline.dirty.get(path);
    if (before === undefined || before !== await contentHash(root, path)) changed.add(path);
  }
  return [...changed].sort();
}

function stripStructure(text: string | null): string | null {
  if (text === null) return null;
  const start = text.indexOf(STRUCTURE_START);
  const end = text.indexOf(STRUCTURE_END);
  if (start === -1 || end === -1 || end < start) return text;
  return text.slice(0, start) + text.slice(end);
}

function diffPaths(before: unknown, after: unknown, path: Array<string | number> = []): Array<Array<string | number>> {
  if (JSON.stringify(before) === JSON.stringify(after)) return [];
  if (Array.isArray(before) && Array.isArray(after) && before.length === after.length) {
    return before.flatMap((value, index) => diffPaths(value, after[index], [...path, index]));
  }
  if (isRecord(before) && isRecord(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((key) => diffPaths(before[key], after[key], [...path, key]));
  }
  return [path];
}

function brainJsonAllowed(list: WriteList, before: string | null, after: string | null): boolean {
  if (before === after) return true;
  let a: unknown;
  let b: unknown;
  try {
    a = JSON.parse(before ?? "null");
    b = JSON.parse(after ?? "null");
  } catch {
    return false;
  }
  return diffPaths(a, b).every((path) => path.length >= 3 && typeof path[1] === "number" && list.brainJson.some(([top, keys]) => top === path[0] && keys.includes(String(path[2]))));
}

export async function outsideWriteList(root: string, list: WriteList, baseline: Baseline): Promise<string[]> {
  const outside: string[] = [];
  for (const path of await changedSince(root, baseline)) {
    if (path === "AGENTS.md") {
      if (!list.agentsStructure || stripStructure(baseline.agentsMd) !== stripStructure(await readText(root, path))) outside.push(path);
      continue;
    }
    if (path === "brain.json") {
      if (!brainJsonAllowed(list, baseline.brainJson, await readText(root, path))) outside.push(path);
      continue;
    }
    if (!allowedPath(list, path)) outside.push(path);
  }
  return outside.slice(0, MAX_PATHS);
}
