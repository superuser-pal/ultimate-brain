import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

import { answerWait, NoAnswer, runBounded } from "./bounded.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { formatTimestamp } from "./time.ts";
import { staysEnglish } from "../text/language.ts";
import { folderNoAnswer, gitUnreadable, insideRepository, isMissing, pathUnreadable } from "./unreadable.ts";

const exec = promisify(execFile);

export interface LinkedRepo { name: string; path: string; area: string; patterns: string[]; never_read?: string[]; project?: string; projects?: string[]; commit: string; kit?: { sha256: string } }

export interface RepoFile { path: string; status: "added" | "modified"; commit: string; committed_at: string; sha256: string; bytes: number }

export function linkedRepos(config: Record<string, unknown>): LinkedRepo[] {
  return Array.isArray(config.repos) ? config.repos.filter(isRecord) as unknown as LinkedRepo[] : [];
}

export function projectsOf(placement: { project?: string; projects?: string[] }): string[] {
  return placement.projects ?? (placement.project === undefined ? [] : [placement.project]);
}

export function findRepo(config: Record<string, unknown>, name: string): LinkedRepo {
  const repo = linkedRepos(config).find((entry) => entry.name === name);
  if (repo === undefined) throw new BrainError("REPO_NOT_FOUND", `No linked repo named ${name} in brain.json repos`);
  return repo;
}

export function isAbsoluteOrHome(path: string): boolean {
  return /^(\/|~\/|[A-Za-z]:[\\/])/.test(path);
}

export function expandPath(path: string, home = homedir()): string {
  return path === "~" ? home : path.startsWith("~/") ? join(home, path.slice(2)) : path;
}

async function git(path: string, args: string[], input?: string): Promise<string> {
  const child = exec("git", ["-C", path, ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (input !== undefined) child.child.stdin?.end(input);
  return (await child).stdout;
}

async function gitBytes(path: string, args: string[]): Promise<Buffer> {
  const { stdout } = await exec("git", ["-C", path, ...args], { encoding: "buffer", maxBuffer: 256 * 1024 * 1024 });
  return stdout;
}

async function readWorkTreeTop(path: string): Promise<string> {
  const { code, stdout, stderr } = await runBounded("git", ["-C", path, "rev-parse", "--show-toplevel"], answerWait(process.env));
  if (code !== 0) throw Object.assign(new Error(staysEnglish(`git rev-parse ended with ${code}`)), { stderr });
  return realpath(stdout.trim());
}

export async function workTreeTop(path: string): Promise<string | null> {
  try {
    return await readWorkTreeTop(path);
  } catch {
    return null;
  }
}

export function folderKey(path: string, home?: string): string {
  const expanded = resolve(expandPath(path, home));
  let real = expanded;
  try { real = realpathSync.native(expanded); } catch {}
  return process.platform === "win32" ? real.toLowerCase() : real;
}

export async function openRepo(repo: LinkedRepo, home?: string): Promise<string> {
  const path = expandPath(repo.path, home);
  const notFound = new BrainError("REPO_NOT_FOUND", `${repo.path} is not the top of a Git working tree`);
  let top: string | null = null;
  let failure: unknown;
  try {
    top = await readWorkTreeTop(path);
  } catch (error) {
    if (error instanceof NoAnswer) throw folderNoAnswer(repo.path);
    failure = error;
  }
  let real: string;
  try {
    real = await realpath(path);
  } catch (error) {
    throw isMissing(error) ? notFound : pathUnreadable(repo.path, error);
  }
  if (top === null) throw insideRepository(real) ? gitUnreadable(repo.path, failure) : notFound;
  if (real !== top) throw notFound;
  return top;
}

export async function resolveCommit(path: string, rev: string): Promise<string> {
  try {
    return (await git(path, ["rev-parse", "--verify", "--quiet", `${rev}^{commit}`])).trim();
  } catch {
    throw new BrainError("REPO_COMMIT_UNKNOWN", `${rev} is not a commit in this repo`);
  }
}

export async function assertAncestor(path: string, ancestor: string, commit: string): Promise<void> {
  try {
    await git(path, ["merge-base", "--is-ancestor", ancestor, commit]);
  } catch {
    throw new BrainError("REPO_COMMIT_UNKNOWN", `${ancestor} is not an ancestor of ${commit}`);
  }
}

const pathspecs = (patterns: readonly string[]) => ["--", ...patterns.map((pattern) => `:(glob)${pattern}`)];

export async function repoChanges(path: string, patterns: readonly string[], from: string, to: string): Promise<{ files: RepoFile[]; deleted: string[] }> {
  const changed = new Map<string, "added" | "modified">();
  const deleted: string[] = [];
  const base = from === "" ? (await git(path, ["hash-object", "-t", "tree", "--stdin"], "")).trim() : from;
  const fields = (await git(path, ["diff", "--name-status", "-z", "--no-renames", "--diff-filter=AMDT", base, to, ...pathspecs(patterns)])).split("\0").filter(Boolean);
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const status = fields[i]![0]; const file = fields[i + 1]!;
    if (status === "D") deleted.push(file);
    else changed.set(file, status === "A" ? "added" : "modified");
  }

  const last = new Map<string, { commit: string; time: number }>();
  const range = from === "" ? [to] : [`${from}..${to}`];
  const log = await git(path, ["log", "-z", "--no-renames", "--format=%x01%H %ct", "--name-only", ...range, ...pathspecs(patterns)]);
  for (const block of log.split("\x01").filter(Boolean)) {
    const [head, ...names] = block.split("\0");
    const [header, firstName] = head!.split("\n") as [string, string | undefined];
    const [commit, time] = header.split(" ") as [string, string];
    for (const name of [firstName, ...names].map((name) => name?.replace(/^\n/, "")).filter((name): name is string => name !== undefined && name !== "")) {
      if (!last.has(name)) last.set(name, { commit, time: Number(time) });
    }
  }

  const files: RepoFile[] = [];
  for (const [file, status] of changed) {
    const bytes = await gitBytes(path, ["cat-file", "blob", `${to}:${file}`]);
    const touched = last.get(file);
    if (touched === undefined) throw new Error(`git log names no commit for ${file}`);
    files.push({ path: file, status, commit: touched.commit, committed_at: formatTimestamp(new Date(touched.time * 1000)), sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length });
  }
  files.sort((a, b) => a.committed_at.localeCompare(b.committed_at) || (last.get(a.path)!.time - last.get(b.path)!.time) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  deleted.sort();
  return { files, deleted };
}

export async function filesAtHead(path: string): Promise<string[]> {
  try {
    return (await git(path, ["ls-tree", "-r", "-z", "--name-only", "HEAD"])).split("\0").filter(Boolean);
  } catch {
    return [];
  }
}

export async function fileAtHead(path: string, file: string): Promise<Buffer | null> {
  try {
    return await gitBytes(path, ["cat-file", "blob", `HEAD:${file}`]);
  } catch {
    return null;
  }
}

export async function modeAtHead(path: string, file: string): Promise<string | null> {
  try {
    const out = await git(path, ["ls-tree", "-z", "HEAD", "--", file]);
    return out === "" ? null : out.split(" ", 1)[0]!;
  } catch {
    return null;
  }
}

export async function blameAtHead(path: string, file: string): Promise<Date[]> {
  const dates: Date[] = [];
  const times = new Map<string, number>();
  let commit = "";
  for (const line of (await git(path, ["blame", "--porcelain", "HEAD", "--", file])).split("\n")) {
    const head = /^([0-9a-f]{40,64}) \d+ (\d+)/.exec(line);
    if (head !== null) commit = head[1]!;
    else if (line.startsWith("committer-time ")) times.set(commit, Number(line.slice("committer-time ".length)));
    else if (line.startsWith("\t")) dates.push(new Date(times.get(commit)! * 1000));
  }
  return dates;
}

export async function lastTouched(path: string, file: string): Promise<Date | null> {
  try {
    const out = (await git(path, ["log", "-1", "--format=%ct", "HEAD", "--", file])).trim();
    return out === "" ? null : new Date(Number(out) * 1000);
  } catch {
    return null;
  }
}

export async function fileDirty(path: string, file: string): Promise<boolean> {
  return (await git(path, ["status", "--porcelain", "--", file])).trim() !== "";
}

export async function isDirty(path: string): Promise<boolean> {
  return (await git(path, ["status", "--porcelain"])).trim() !== "";
}

export async function headCommit(path: string): Promise<string> {
  return resolveCommit(path, "HEAD");
}
