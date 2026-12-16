import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { ownNames } from "./own-skills.ts";
import { RUNS_DIR } from "./run-log.ts";
import { byteOrder } from "./skills-snapshot.ts";
import { formatTimestamp } from "./time.ts";

export const REFUSALS_PATH = `${RUNS_DIR}/skill-refusals.jsonl`;
const KEPT = 200;
const SHOWN = 3;

async function readLines(root: string): Promise<string[]> {
  try { return (await readFile(join(root, REFUSALS_PATH), "utf8")).split("\n").filter((line) => line !== ""); } catch { return []; }
}

export async function recordRefusals(root: string, skills: readonly string[], now: Date): Promise<void> {
  try {
    const lines = [...await readLines(root), ...skills.map((skill) => JSON.stringify({ at: formatTimestamp(now), skill }))];
    await ensureDirectory(root, RUNS_DIR);
    await atomicWriteFile(root, REFUSALS_PATH, `${lines.slice(-KEPT).join("\n")}\n`);
  } catch { return; }
}

export interface SkillRefusal { skill: string; count: number }

export async function refusalsSince(root: string, from: string): Promise<SkillRefusal[]> {
  const own = ownNames(root);
  const counts = new Map<string, number>();
  for (const line of await readLines(root)) {
    let value: unknown;
    try { value = JSON.parse(line); } catch { continue; }
    if (!isRecord(value) || typeof value.at !== "string" || typeof value.skill !== "string" || !/^[\w.-]+$/.test(value.skill) || value.at < from || own.has(value.skill)) continue;
    counts.set(value.skill, (counts.get(value.skill) ?? 0) + 1);
  }
  return [...counts].map(([skill, count]) => ({ skill, count })).sort((a, b) => b.count - a.count || byteOrder(a.skill, b.skill)).slice(0, SHOWN);
}
