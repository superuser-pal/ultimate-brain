import type { Job } from "./schedule.ts";
import { weeklyTexts } from "../text/weekly.ts";

const UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const JOB_OF_OP: Record<string, Job> = { "catch-up": "catch-up", weekly: "weekly-review" };

function slotOfJob(env: NodeJS.ProcessEnv, job: Job): string | null {
  const slot = env.UB_RUN_SLOT;
  return env.UB_RUN_JOB !== job || slot === undefined || !UTC.test(slot) || Number.isNaN(Date.parse(slot)) ? null : slot;
}

export const catchUpSlot = (env: NodeJS.ProcessEnv): string | null => slotOfJob(env, "catch-up");

export function withRunSlot<T extends ReadonlyArray<readonly [string, string | number]>>(op: string, pairs: T, env: NodeJS.ProcessEnv): Array<readonly [string, string | number]> {
  const job = JOB_OF_OP[op];
  const unattended = pairs.some(([key, value]) => key === "mode" && value === "unattended");
  const slot = job === undefined ? null : slotOfJob(env, job);
  if (slot === null || !unattended) return [...pairs];
  return [...pairs.filter(([key]) => key !== "slot"), ["slot", slot]];
}

const RUN_KEYS = /^(agent-sign-in|run-problem:.+|run-missed:.+)$/;
const ORDER = ["agent-sign-in", "run-problem:", "run-missed:"];
const PARTS = 3;

export function runProblemLine(warnings: ReadonlyArray<{ key: string; message: string }>): string | null {
  const group = (key: string) => ORDER.findIndex((prefix) => key === prefix || key.startsWith(prefix));
  const parts = warnings
    .filter((warning) => RUN_KEYS.test(warning.key))
    .map((warning, index) => ({ warning, index }))
    .sort((a, b) => group(a.warning.key) - group(b.warning.key) || a.index - b.index)
    .map(({ warning }) => warning.message.trim().replace(/\.$/, ""))
    .map((message) => message.charAt(0).toLowerCase() + message.slice(1));
  if (parts.length === 0) return null;
  const more = parts.length - PARTS;
  return weeklyTexts().header.runs(parts.slice(0, PARTS).join("; "), more);
}
