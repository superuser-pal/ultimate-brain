import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Warning } from "./command.ts";
import { isRecord } from "./input.ts";
import { RUNS_DIR } from "./run-log.ts";
import { warningTexts } from "../text/remaining.ts";
import { sendsTexts } from "../text/space.ts";

export const SENDS_FILE = `${RUNS_DIR}/sends.json`;
const ORPHAN_MS = 24 * 60 * 60 * 1000;

export interface Orphan { key: string; note: string; title: string | null; kept: string | null }

interface KeptEntry { key: string; note: string; state: string; item: Record<string, unknown>; kept?: string }

export function isOrphan(entry: KeptEntry, noteThere: boolean, now: Date): boolean {
  if (entry.state !== "ready" || noteThere) return false;
  const kept = entry.kept === undefined ? Number.NaN : Date.parse(entry.kept);
  return !Number.isFinite(kept) || now.getTime() - kept >= ORPHAN_MS;
}

export function orphanOf(entry: KeptEntry): Orphan {
  return { key: entry.key, note: entry.note, title: typeof entry.item.title === "string" ? entry.item.title : null, kept: entry.kept ?? null };
}

export function orphanWarning(entry: { note: string; title: string | null; key: string }): Warning {
  return { code: "TASK_ORPHANED", id: entry.note, message: warningTexts().orphan(entry.title ?? sendsTexts().no_title, entry.note, entry.key) };
}

export async function orphanedTasks(root: string, noteThere: (id: string) => Promise<boolean>, now: Date): Promise<Orphan[] | null> {
  let text: string;
  try {
    text = await readFile(join(root, SENDS_FILE), "utf8");
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? [] : null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.sends)) return null;
  const entries = parsed.sends as unknown[];
  if (!entries.every((entry) => isRecord(entry) && typeof entry.key === "string" && typeof entry.note === "string" && typeof entry.state === "string" && isRecord(entry.item))) return null;
  const out: Orphan[] = [];
  for (const entry of entries as KeptEntry[]) {
    if (entry.state === "ready" && isOrphan(entry, await noteThere(entry.note), now)) out.push(orphanOf(entry));
  }
  return out;
}
