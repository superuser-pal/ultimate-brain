import { mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, posix, win32 } from "node:path";
import { fileURLToPath } from "node:url";

import type { Job } from "./schedule.ts";

export interface RunFolder {
  path: string;
  files: string;
  limits: string;
  replies: string;
  hooked: boolean;
}

export interface Launcher {
  node: string;
  script: string;
}

export const NOTION_TOOLS = "mcp__notion__.*";
export const REPLY_COMMAND = ["run-due", "reply", "--into"] as const;

interface ReplyHook {
  matcher: string;
  hooks: Array<{ type: "command"; command: string; args: string[]; timeout: number }>;
}

export interface Limits {
  permissions: { blockWritesOutsideWorkingDirectories: true; allow?: string[] };
  hooks?: { PostToolUse: ReplyHook[] };
}

export function thisLauncher(): Launcher {
  return { node: process.execPath, script: fileURLToPath(new URL("../../bin/brain.js", import.meta.url)) };
}

function saveRule(files: string): string | null {
  const drive = /^([A-Za-z]):\\(.*)$/s.exec(files);
  const path = drive === null ? files : `/${drive[1]!.toLowerCase()}/${drive[2]!.replaceAll("\\", "/")}`;
  return /^\/[^/]/.test(path) && !/[*?[\]\\\u0000-\u001f]/.test(path) ? `Edit(/${path}/**)` : null;
}

const hookSafe = (path: string): boolean => path !== "" && !/[$\u0000-\u001f]/.test(path);

const pathsOf = (folder: string) => (/^[A-Za-z]:\\|^\\\\/.test(folder) ? win32 : posix);

export function repliesOf(files: string): string {
  return pathsOf(files).join(files, "notion", "replies");
}

export function limitsFor(files: string, launcher: Launcher = thisLauncher()): Limits {
  const rule = saveRule(files);
  const replies = repliesOf(files);
  const permissions = { blockWritesOutsideWorkingDirectories: true as const, ...(rule === null ? {} : { allow: [rule] }) };
  if (rule === null || ![launcher.node, launcher.script, replies].every(hookSafe)) return { permissions };
  const hook = { type: "command" as const, command: launcher.node, args: [launcher.script, ...REPLY_COMMAND, replies], timeout: 120 };
  return { permissions, hooks: { PostToolUse: [{ matcher: NOTION_TOOLS, hooks: [hook] }] } };
}

export const TOKEN_UNREADABLE = "If it stops with NOTION_TOKEN_NOT_IN_USE, read nothing through your agent, and end with Run outcome: waiting. Notion couldn't be read: the brain couldn't read its Notion token on this computer, so nothing was read or published; in a terminal, run brain notion token set.";

const DROP_FOLDER = "List the drop folder with brain inputs list, without --only or --file, never with ls.";

export function runPrompt(job: Job, prompt: string, folder: Pick<RunFolder, "files" | "replies" | "hooked">): string {
  if (!folder.hooked) return prompt;
  const notion = pathsOf(folder.files).join(folder.files, "notion");
  const lines = job === "catch-up" ? [
    `Each Notion reply is saved for you by the product, in ${folder.replies}, and the result of each call names its file.`,
    `Copy each to the name brain-sync step 3 gives, in ${notion}, with brain run-due reply --name <name> <file>.`,
    "Never write a reply with the file tools.",
    DROP_FOLDER,
  ] : [
    "The product saves each Notion reply of this run and shows you one line of a long one.",
    "Read Notion for the week with brain weekly snapshot: make each call it names, exactly as given and all of them side by side, then run it again until it names none.",
    `Do the same with brain sync pull --output ${pathsOf(folder.files).join(folder.files, "pull", "snapshot.json")} when you publish, then run brain sync plan --input ${pathsOf(folder.files).join(folder.files, "pull", "snapshot.json")} --output ${pathsOf(folder.files).join(folder.files, "pull", "plan.json")}: brain sync render --plan takes that file.`,
    "Never copy or retype a Notion reply or a plan; only what you publish goes to Notion, through its tools.",
    "Every step runs, the publication included, whatever it costs; only the judging gets shorter.",
    "End with the Run outcome line and write nothing after it.",
  ];
  return `${prompt}. ${lines.join(" ")}`;
}

export function codexRunPrompt(job: Job, prompt: string, files: string): string {
  const pull = pathsOf(files).join(files, "pull", "snapshot.json");
  const lines = [
    `Notion's databases are read by the product: run brain sync pull --output ${pull}${job === "catch-up" ? " --catch-up" : ""}, and never save, copy or retype a Notion reply yourself.`,
    "If it stops with NOTION_READ_INCOMPLETE, nothing read in it counts: plan and publish nothing from it, and name the database in the run's report.",
    TOKEN_UNREADABLE,
    ...(job === "catch-up" ? [DROP_FOLDER] : []),
  ];
  return `${prompt}. ${lines.join(" ")}`;
}

export async function makeRunFolder(runId: string, launcher: Launcher = thisLauncher()): Promise<RunFolder> {
  const folder = await runFolderOf(runId);
  await mkdir(folder.path, { mode: 0o700 });
  try {
    await mkdir(folder.files, { mode: 0o700 });
    await mkdir(join(folder.files, "notion"), { mode: 0o700 });
    await mkdir(folder.replies, { mode: 0o700 });
    const limits = limitsFor(folder.files, launcher);
    await writeFile(folder.limits, `${JSON.stringify(limits)}\n`, { mode: 0o600 });
    return { ...folder, hooked: limits.hooks !== undefined };
  } catch (error) {
    await removeRunFolder(runId);
    throw error;
  }
}

export async function removeRunFolder(runId: string): Promise<string | null> {
  if (!/^run-[0-9a-z]{8}$/.test(runId)) return null;
  const { path } = await runFolderOf(runId);
  try {
    await rm(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    return null;
  } catch {
    return path;
  }
}

async function runFolderOf(runId: string): Promise<RunFolder> {
  const path = join(await realpath(tmpdir()), `ultimate-brain-${runId}`);
  const files = join(path, "files");
  return { path, files, limits: join(path, "limits.json"), replies: repliesOf(files), hooked: false };
}
