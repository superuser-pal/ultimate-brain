import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";

import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { JOB_TABLE } from "./job-table.ts";
import { bytesOf } from "./restoration.ts";
import { readRunLog, RUNS_DIR, updateRunLog } from "./run-log.ts";
import { JOB_NAMES, type Job } from "./schedule.ts";
import { isMissing } from "./unreadable.ts";
import { git, GitFailure } from "./upgrade-git.ts";
import { baselineOf, everyOutside, MAX_PATHS, storedBaseline, type Baseline } from "./write-list.ts";

export const CHECK_PATH = `${RUNS_DIR}/check.json`;
export const REVIEW_PATH = `${RUNS_DIR}/review.json`;

export type CheckResult = "passed" | "outside" | "unknown";
export interface CheckFile { version: 1; job: Job; run: string; state: "pending"; baseline: Baseline }
export type CheckRead = { found: "none" } | { found: "unreadable" } | { found: "file"; file: CheckFile };
export interface Checked { check: CheckResult; paths?: string[] }
export interface Review { job: Job; run: string; slot: string; at: string; head: string | null; paths: string[] }
export interface OpenReview { review: Review; waiting: string[] }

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
  if (!isRecord(value) || value.version !== 1 || typeof value.run !== "string" || !JOB_NAMES.includes(value.job as Job) || value.state !== "pending") return { found: "unreadable" };
  const baseline = baselineOf(value.baseline);
  return baseline === null ? { found: "unreadable" } : { found: "file", file: { version: 1, job: value.job as Job, run: value.run, state: "pending", baseline } };
}

export async function keepPending(root: string, job: Job, run: string, baseline: Baseline): Promise<void> {
  await ensureDirectory(root, RUNS_DIR);
  await atomicWriteFile(root, CHECK_PATH, `${JSON.stringify({ version: 1, job, run, state: "pending", baseline: storedBaseline(baseline) }, null, 2)}\n`);
}

export const removeCheck = (root: string): Promise<void> => rm(join(root, CHECK_PATH), { force: true });

const isReview = (value: unknown): value is Review =>
  isRecord(value) && JOB_NAMES.includes(value.job as Job) && typeof value.run === "string" && typeof value.slot === "string" && typeof value.at === "string"
  && (value.head === null || typeof value.head === "string") && Array.isArray(value.paths) && value.paths.every((path) => typeof path === "string");

export async function readReviews(root: string): Promise<Review[]> {
  let text: string;
  try {
    text = await readFile(join(root, REVIEW_PATH), "utf8");
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
  const value: unknown = JSON.parse(text);
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.reviews) || !value.reviews.every(isReview)) throw new Error(`${REVIEW_PATH} can't be read`);
  return value.reviews;
}

async function writeReviews(root: string, reviews: readonly Review[]): Promise<void> {
  if (reviews.length === 0) {
    await rm(join(root, REVIEW_PATH), { force: true });
    return;
  }
  await ensureDirectory(root, RUNS_DIR);
  await atomicWriteFile(root, REVIEW_PATH, `${JSON.stringify({ version: 1, reviews }, null, 2)}\n`);
}

export async function openReviews(root: string): Promise<OpenReview[]> {
  const open: OpenReview[] = [];
  for (const review of await readReviews(root)) {
    const dismissed = (await readRunLog(root, review.job)).dismissed_to;
    if (dismissed !== null && Date.parse(dismissed) >= Date.parse(review.at)) continue;
    const waiting: string[] = [];
    for (const path of review.paths) if ((await blobNow(root, path)) !== (await blobAt(root, review.head, path))) waiting.push(path);
    if (waiting.length > 0) open.push({ review, waiting });
  }
  return open;
}

async function blobNow(root: string, path: string): Promise<string | null> {
  if ((await bytesOf(root, path)) === null) return null;
  return (await git(root, ["hash-object", "--", path], { literal: true })).stdout.toString("utf8").trim();
}

async function blobAt(root: string, head: string | null, path: string): Promise<string | null> {
  if (head === null) return null;
  try {
    return (await git(root, ["rev-parse", "--verify", "--quiet", `${head}:${path}`])).stdout.toString("utf8").trim();
  } catch (error) {
    if (error instanceof GitFailure && error.exitCode === 1) return null;
    throw error;
  }
}

export async function keepOpen(root: string, open: readonly OpenReview[]): Promise<void> {
  if (open.length !== (await readReviews(root)).length) await writeReviews(root, open.map(({ review }) => review));
}

export async function checkRun(root: string, job: Job, run: string, baseline: Baseline, slot: string, at: string): Promise<Checked> {
  const outside = await everyOutside(root, JOB_TABLE[job].writeList, baseline);
  if (outside === null) return { check: "unknown" };
  const settle = async () => {
    if (outside.length > 0) await writeReviews(root, [...(await readReviews(root)).filter((review) => review.run !== run), { job, run, slot, at, head: baseline.head, paths: outside }]);
    await removeCheck(root);
  };
  await settle().catch(() => undefined);
  return outside.length === 0 ? { check: "passed" } : { check: "outside", paths: outside.slice(0, MAX_PATHS) };
}

export async function checkEarlierLaunch(root: string, at: string): Promise<"checked" | "unreadable"> {
  const read = await readCheck(root);
  if (read.found === "none") return "checked";
  if (read.found === "unreadable") return "unreadable";
  const { file } = read;
  const slot = (await readRunLog(root, file.job)).runs.find((run) => run.id === file.run)?.slot ?? at;
  const checked = await checkRun(root, file.job, file.run, file.baseline, slot, at);
  await updateRunLog(root, file.job, (log) => ({
    ...log,
    runs: log.runs.map((run) => (run.id === file.run ? { ...run, ...checked } : run)),
  }));
  return checked.check === "unknown" ? "unreadable" : "checked";
}
