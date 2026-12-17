import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";

import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { JOB_TABLE } from "./job-table.ts";
import { RUNS_DIR, updateRunLog } from "./run-log.ts";
import { JOB_NAMES, type Job } from "./schedule.ts";
import { isMissing } from "./unreadable.ts";
import { baselineOf, everyOutside, MAX_PATHS, storedBaseline, type Baseline } from "./write-list.ts";

export const CHECK_PATH = `${RUNS_DIR}/check.json`;

export type CheckResult = "passed" | "outside" | "unknown";
export type CheckFile =
  | { version: 1; job: Job; run: string; state: "pending"; baseline: Baseline }
  | { version: 1; job: Job; run: string; state: "review"; paths: string[] };
export type CheckRead = { found: "none" } | { found: "unreadable" } | { found: "file"; file: CheckFile };
export interface Checked { check: CheckResult; paths?: string[] }

export async function readCheck(root: string): Promise<CheckRead> {
  let text: string;
  try {
    text = await readFile(join(root, CHECK_PATH), "utf8");
  } catch (error) {
    return isMissing(error) ? { found: "none" } : { found: "unreadable" };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { found: "unreadable" };
  }
  if (!isRecord(value) || value.version !== 1 || typeof value.run !== "string" || !JOB_NAMES.includes(value.job as Job)) return { found: "unreadable" };
  const job = value.job as Job;
  if (value.state === "pending") {
    const baseline = baselineOf(value.baseline);
    return baseline === null ? { found: "unreadable" } : { found: "file", file: { version: 1, job, run: value.run, state: "pending", baseline } };
  }
  if (value.state === "review" && Array.isArray(value.paths) && value.paths.every((path) => typeof path === "string")) {
    return { found: "file", file: { version: 1, job, run: value.run, state: "review", paths: value.paths as string[] } };
  }
  return { found: "unreadable" };
}

async function writeCheck(root: string, file: CheckFile): Promise<void> {
  const stored = file.state === "pending" ? { ...file, baseline: storedBaseline(file.baseline) } : file;
  await ensureDirectory(root, RUNS_DIR);
  await atomicWriteFile(root, CHECK_PATH, `${JSON.stringify(stored, null, 2)}\n`);
}

export const keepPending = (root: string, job: Job, run: string, baseline: Baseline): Promise<void> =>
  writeCheck(root, { version: 1, job, run, state: "pending", baseline });

export const removeCheck = (root: string): Promise<void> => rm(join(root, CHECK_PATH), { force: true });

export async function checkRun(root: string, job: Job, run: string, baseline: Baseline): Promise<Checked> {
  const outside = await everyOutside(root, JOB_TABLE[job].writeList, baseline);
  if (outside === null) return { check: "unknown" };
  const write = outside.length === 0 ? removeCheck(root) : writeCheck(root, { version: 1, job, run, state: "review", paths: outside });
  await write.catch(() => undefined);
  return outside.length === 0 ? { check: "passed" } : { check: "outside", paths: outside.slice(0, MAX_PATHS) };
}

export async function checkEarlierLaunch(root: string): Promise<"checked" | "unreadable"> {
  const read = await readCheck(root);
  if (read.found === "none") return "checked";
  if (read.found === "unreadable") return "unreadable";
  const { file } = read;
  if (file.state === "review") return "checked";
  const checked = await checkRun(root, file.job, file.run, file.baseline);
  await updateRunLog(root, file.job, (log) => ({
    ...log,
    runs: log.runs.map((run) => (run.id === file.run ? { ...run, ...checked } : run)),
  }));
  return checked.check === "unknown" ? "unreadable" : "checked";
}
