import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { BrainError } from "./errors.ts";
import { findingsTexts } from "../text/findings.ts";
import { staysEnglish } from "../text/language.ts";

const firstLine = (text: string): string | undefined => text.split(/\r?\n/).map((line) => line.trim()).find((line) => line !== "");

export function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

export function reasonOf(error: unknown): string {
  return (error as NodeJS.ErrnoException).code ?? staysEnglish("unknown error");
}

function gitReason(error: unknown): string {
  const { stderr, message } = error as { stderr?: unknown; message?: unknown };
  return (typeof stderr === "string" ? firstLine(stderr) : undefined) ?? firstLine(String(message)) ?? staysEnglish("unknown error");
}

export function gitUnreadable(path: string, error: unknown): BrainError {
  const reason = gitReason(error);
  return new BrainError("GIT_UNREADABLE", `Git can't read ${path} (${reason}), so nothing is known about it`, { path, reason });
}

export function pathUnreadable(path: string, error: unknown): BrainError {
  const reason = reasonOf(error);
  return new BrainError("PATH_UNREADABLE", `${path} is there and can't be read (${reason})`, { path, reason });
}

export function folderNoAnswer(path: string): BrainError {
  return new BrainError("FOLDER_NO_ANSWER", findingsTexts().files.no_answer(path), { path });
}

export function insideRepository(path: string): boolean {
  for (let folder = resolve(path); ; folder = dirname(folder)) {
    if (existsSync(join(folder, ".git"))) return true;
    if (dirname(folder) === folder) return false;
  }
}
