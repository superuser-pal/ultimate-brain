import { realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { answerWait, NoAnswer, runBounded } from "./bounded.ts";
import { CAPTURE_FILE, CAPTURES_FOLDER } from "./captures.ts";
import { rawPlatform } from "./schedule.ts";
import { dropFolder } from "./setup.ts";
import { staysEnglish } from "../text/language.ts";

export type Unread = "no-answer" | "not-allowed" | "missing" | "unreadable";
export type ProtectedPlace = "documents" | "desktop" | "downloads" | "icloud" | "cloud-storage" | "other-disk";

export interface QueuedFile { name: string; hash: string; modified: number }

export interface DropFolderFacts {
  path: string;
  real: string;
  directory: boolean;
  protected: ProtectedPlace | null;
  read: "yes" | "not-tried" | Unread;
  captures: string[] | null;
}

export class FolderUnread extends Error {
  readonly why: Unread;
  readonly code: string;
  constructor(why: Unread) {
    super(why);
    this.why = why;
    this.code = why;
  }
}

type Line = Record<string, unknown>;

const FROM_SOURCE = import.meta.url.endsWith(".ts");
const CHILD = fileURLToPath(new URL(FROM_SOURCE ? "./folder-child.ts" : "./folder-child.js", import.meta.url));
const REFUSED = new Set(["EPERM", "EACCES"]);
const GONE = new Set(["ENOENT", "ENOTDIR"]);

function whyOf(code: string): Unread {
  if (REFUSED.has(code)) return "not-allowed";
  return GONE.has(code) ? "missing" : "unreadable";
}

async function ask(args: readonly string[], waitMs: number, env: NodeJS.ProcessEnv, lines: Line[] = []): Promise<Line[]> {
  let failed: Unread | null = null;
  try {
    const { stdout } = await runBounded(process.execPath, [...(FROM_SOURCE ? ["--experimental-strip-types"] : []), CHILD, ...args], waitMs, { ...process.env, ...env }, (text) => {
      lines.push(...text.split("\n").filter((line) => line !== "").map((line) => JSON.parse(line) as Line));
    });
    if (stdout === "") failed = "unreadable";
  } catch (error) {
    failed = error instanceof NoAnswer ? "no-answer" : "unreadable";
  }
  const said = lines.find((line) => typeof line.error === "string");
  if (said !== undefined) failed = whyOf(String(said.error));
  else if (failed === null && !lines.some((line) => line.done === true)) failed = "unreadable";
  if (failed !== null) throw new FolderUnread(failed);
  return lines;
}

export async function queuedFiles(folder: string, leftOut: readonly string[], waitMs: number, env: NodeJS.ProcessEnv): Promise<QueuedFile[]> {
  return (await ask(["list", folder, ...leftOut], waitMs, env)).filter((line) => typeof line.name === "string") as unknown as QueuedFile[];
}

export async function realFolderWithin(folder: string, waitMs: number, env: NodeJS.ProcessEnv): Promise<string> {
  return String((await ask(["look", folder, "read"], waitMs, env)).find((line) => typeof line.real === "string")!.real);
}

export async function hashWithin(path: string, waitMs: number, env: NodeJS.ProcessEnv): Promise<string> {
  return String((await ask(["hash", path], waitMs, env)).find((line) => typeof line.hash === "string")!.hash);
}

export function protectedPlace(real: string, home: string, platform: string): ProtectedPlace | null {
  if (platform !== "darwin") return null;
  const plain = (path: string) => path.normalize("NFC").replaceAll("\\", "/").toLowerCase();
  const path = plain(real);
  const under = (folder: string) => path === folder || path.startsWith(`${folder}/`);
  const ofHome = (folder: string) => under(`${plain(home)}/${folder}`);
  if (ofHome(staysEnglish("library/mobile documents"))) return "icloud";
  if (ofHome("library/cloudstorage")) return "cloud-storage";
  if (ofHome("documents")) return "documents";
  if (ofHome("desktop")) return "desktop";
  if (ofHome("downloads")) return "downloads";
  return under("/volumes") ? "other-disk" : null;
}

export async function dropFolderFacts(root: string, home: string, env: NodeJS.ProcessEnv): Promise<DropFolderFacts | null> {
  const folder = await dropFolder(root, home);
  if (folder === null) return null;
  const scheduled = (env.UB_RUN_JOB ?? "") !== "";
  const lines: Line[] = [];
  let read: DropFolderFacts["read"] = scheduled ? "yes" : "not-tried";
  try {
    await ask(["look", folder, scheduled ? "read" : "", CAPTURES_FOLDER], answerWait(env), env, lines);
  } catch (error) {
    read = (error as FolderUnread).why;
  }
  const seen = lines.find((line) => typeof line.real === "string");
  const names = lines.find((line) => line.names !== undefined)?.names as string[] | null | undefined;
  const real = seen === undefined ? resolve(folder) : String(seen.real);
  const realHome = await realpath(home).catch(() => home);
  return {
    path: folder,
    real,
    directory: seen?.directory === true,
    protected: protectedPlace(real, realHome, rawPlatform(env)) ?? protectedPlace(real, home, rawPlatform(env)),
    read,
    captures: read === "missing" ? [] : names?.filter((name) => CAPTURE_FILE.test(name)).sort() ?? null,
  };
}
