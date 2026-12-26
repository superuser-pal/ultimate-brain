import { lstat, mkdir, open, readdir, realpath, rename, stat, unlink } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";

import { answerWait } from "./bounded.ts";
import { FolderUnread, hashWithin, realFolderWithin } from "./drop-folder.ts";
import { BrainError } from "./errors.ts";
import type { Effects } from "./inputs-effects.ts";
import { isSettled } from "./inputs-effects.ts";
import { inputId, lastTouched, writeWhenFree, type Ledger } from "./inputs-ledger.ts";
import { expandPath } from "./repos.ts";
import { logLinesOf } from "./runs.ts";
import { folderNoAnswer } from "./unreadable.ts";
import { findingsTexts } from "../text/findings.ts";
import { staysEnglish } from "../text/language.ts";

const CAPTURES = "claude-desktop";
const QUEUES = [".", "meetings", CAPTURES];
const ABANDONED_CLAIM_MS = 60_000;

export interface Moved { moved: boolean; to: string }

export interface MoveRequest {
  root: string;
  folder: string | null;
  home?: string;
  env: NodeJS.ProcessEnv;
  skipped: boolean;
  job: string;
  ledgers: readonly Ledger[];
  effects: Effects;
}

const sameName = (name: string): string => name.normalize("NFC").toLowerCase();
const isMissing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === "ENOENT";
const invalid = (message: string): BrainError => new BrainError("INPUT_INVALID", message, [{ pointer: "", message }]);

async function kindOf(path: string): Promise<"missing" | "link" | "folder" | "file"> {
  try {
    const info = await lstat(path);
    return info.isSymbolicLink() ? "link" : info.isDirectory() ? "folder" : "file";
  } catch (error) {
    if (isMissing(error)) return "missing";
    throw new BrainError("INPUT_UNREADABLE", `Cannot read ${path}`);
  }
}

async function realFolder(path: string): Promise<string | null> {
  return realpath(path).catch(() => null);
}

async function namesIn(folder: string): Promise<Set<string>> {
  try {
    return new Set((await readdir(folder)).map(sameName));
  } catch (error) {
    if (isMissing(error)) return new Set();
    throw new BrainError("INPUT_UNREADABLE", `Cannot read ${folder}`);
  }
}

async function missingFor(key: string, { root, ledgers, effects }: MoveRequest): Promise<string | null> {
  const id = inputId(key);
  const ledger = lastTouched(ledgers, (entry) => entry.inputs[id] !== undefined && entry.inputs[id]!.outcome !== "gone");
  if (ledger !== undefined) {
    const input = ledger.inputs[id]!;
    if (!isSettled(input)) return staysEnglish("its input closed as taken, proposed, duplicate or dropped");
    return await effects.holds(input, ledger) ? null : staysEnglish(`what its input was closed for, as ${input.outcome}`);
  }
  if (effects.newest(key) !== null) return null;
  const hash = key.slice("file:".length);
  return (await logLinesOf(root, "meeting-file")).some((line) => line.pairs.hash === hash) ? null : staysEnglish("a source with this file's key, or a meeting-file log line with its hash");
}

async function claimName(folder: string, name: string): Promise<string> {
  const taken = await namesIn(folder);
  const extension = extname(name);
  const stem = name.slice(0, name.length - extension.length);
  for (let number = 1; ; number += 1) {
    const free = number === 1 ? name : `${stem}-${number}${extension}`;
    if (taken.has(sameName(free))) continue;
    try {
      await (await open(join(folder, free), "wx")).close();
      return free;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
}

async function isAbandonedClaim(path: string): Promise<boolean> {
  const info = await lstat(path);
  return info.isFile() && info.size === 0 && Date.now() - info.mtimeMs > ABANDONED_CLAIM_MS;
}

async function claimOwnName(folder: string, name: string): Promise<string> {
  try {
    await (await open(join(folder, name), "wx")).close();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    if (!await isAbandonedClaim(join(folder, name))) throw new BrainError("DESTINATION_TAKEN", `${basename(folder)}/ already has a file named ${name}: nothing was moved, and the capture still waits`);
  }
  return name;
}

export async function renameOntoClaim(from: string, claimed: string, renameFile: typeof rename = rename): Promise<void> {
  try {
    await writeWhenFree(() => renameFile(from, claimed));
  } catch (error) {
    if (await stat(claimed).then(({ size }) => size === 0, () => false)) await unlink(claimed).catch(() => undefined);
    throw error;
  }
}

async function answeringFolder(folder: string, env: NodeJS.ProcessEnv): Promise<string | null> {
  try {
    return await realFolderWithin(folder, answerWait(env), env);
  } catch (error) {
    const why = error instanceof FolderUnread ? error.why : "unreadable";
    if (why === "missing") return null;
    throw why === "no-answer" ? folderNoAnswer(folder) : new BrainError("INPUT_UNREADABLE", `Cannot read ${folder}`);
  }
}

export async function moveFromQueue(given: string, request: MoveRequest): Promise<Moved> {
  const folder = request.folder === null ? null : await answeringFolder(request.folder, request.env);
  if (folder === null) throw new BrainError("INPUT_UNREADABLE", "This brain's drop folder isn't set, or isn't there: nothing was moved");
  const asked = resolve(folder, expandPath(given, request.home));
  const name = basename(asked);
  const parent = await realFolder(dirname(asked));
  const goal = request.skipped ? "skipped" : "processed";
  const done = join(folder, goal);
  if (parent === null || ![...QUEUES, goal].some((queue) => join(folder, queue) === parent)) {
    throw new BrainError("OUTSIDE_ROOT", `${given} is not at the top level of the drop folder, of its meetings/ or of its claude-desktop/: nothing was moved`);
  }
  const isCapture = parent === join(folder, CAPTURES);
  if (request.job !== "" && (isCapture || request.skipped)) {
    throw new BrainError("NOT_IN_A_JOB", `Nothing was moved: a capture, and a file you skip, follow the user's answer, and the scheduled job ${request.job} is running. Leave it for a session with the user.`, { command: "inputs move", job: request.job });
  }
  const file = join(parent, name);
  const kind = await kindOf(file);
  if (parent === done || kind === "missing") {
    const there = parent === done ? kind !== "missing" : (await namesIn(done)).has(sameName(name));
    if (there) return { moved: false, to: `${goal}/${name}` };
    throw new BrainError("INPUT_UNREADABLE", `There is no ${given} in the drop folder: nothing was moved`);
  }
  if (kind === "link") throw new BrainError("OUTSIDE_ROOT", `${given} is a link, not a file of the drop folder: nothing was moved`);
  if (kind === "folder") throw invalid(staysEnglish(`${given} is a folder: nothing was moved`));
  const place = await kindOf(done);
  if (place === "link") throw new BrainError("OUTSIDE_ROOT", `The drop folder's ${goal}/ is a link: nothing was moved`);
  if (place === "file") throw invalid(staysEnglish(`${goal} in the drop folder is a file, not a folder: nothing was moved`));

  if (!request.skipped) await requireTakenIn(given, file, request);
  try {
    await mkdir(done, { recursive: true });
    const free = await (isCapture ? claimOwnName : claimName)(done, name);
    await renameOntoClaim(file, join(done, free));
    return { moved: true, to: `${goal}/${free}` };
  } catch (error) {
    if (error instanceof BrainError && error.code === "DESTINATION_TAKEN") throw error;
    throw new BrainError("WRITE_CONFLICT", findingsTexts().files.not_moved(given));
  }
}

async function requireTakenIn(given: string, file: string, request: MoveRequest): Promise<void> {
  const key = await hashWithin(file, answerWait(request.env), request.env).then((hash) => `file:sha256:${hash}`, (error: unknown) => {
    if (error instanceof FolderUnread && error.why === "no-answer") throw folderNoAnswer(given);
    throw new BrainError("INPUT_UNREADABLE", `Cannot read ${given}: nothing was moved`);
  });
  const missing = await missingFor(key, request);
  if (missing !== null) throw new BrainError("INPUT_NOT_SETTLED", `The brain hasn't taken in ${given}, so it stays where it is. Missing: ${missing}`, { id: inputId(key), missing });
}
