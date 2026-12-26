import { AGREED_PATH } from "./agreed.ts";
import type { Job } from "./schedule.ts";
import { jobTexts } from "../text/schedule.ts";

export interface JobWords {
  when: string;
  reads: string;
  writes: string;
  writes_elsewhere: string;
  never: string;
  ceiling: string;
  off: string;
}

export interface WriteList {
  folders: readonly string[];
  files: readonly string[];
  agentsStructure: boolean;
  brainJson: ReadonlyArray<readonly [string, readonly string[]]>;
}

export interface JobEntry {
  readonly words: JobWords;
  writeList: WriteList;
}

const NOTE_FOLDERS = ["domains/", "areas/", "goals/", "projects/", "archive/", "knowledge/"];

export const JOB_TABLE: Record<Job, JobEntry> = {
  "catch-up": {
    get words() { return jobTexts()["catch-up"]; },
    writeList: {
      folders: [...NOTE_FOLDERS, "sources/", "reports/", "_proposals/", "_suppressions/", "_journal/", "log/"],
      files: ["index.md", AGREED_PATH, "_connected/passed.json"],
      agentsStructure: true,
      brainJson: [["repos", ["commit"]], ["factories", ["overview", "notion", "last_synced", "published"]], ["databases", ["check"]]],
    },
  },
  "weekly-review": {
    get words() { return jobTexts()["weekly-review"]; },
    writeList: {
      folders: [...NOTE_FOLDERS, "reports/", "_proposals/", "_journal/", "log/"],
      files: ["index.md", "_weekly/state.json", AGREED_PATH],
      agentsStructure: true,
      brainJson: [],
    },
  },
};

export function allowedPath(list: WriteList, path: string): boolean {
  return list.folders.some((folder) => path.startsWith(folder)) || list.files.includes(path);
}

export interface RunCost {
  job: Job;
  model: string;
  per_run_usd: number;
  measured: string;
}

export const RUN_COSTS: readonly RunCost[] = [
  { job: "weekly-review", model: "claude-sonnet-5-5", per_run_usd: 1.93, measured: "0.24.0" },
];

export function belowKnownCost(job: Job, model: string | null, limit: number, table: readonly RunCost[] = RUN_COSTS): RunCost | null {
  const costs = table.filter((cost) => cost.job === job);
  const known = costs.find((cost) => cost.model === model) ?? costs.sort((a, b) => b.per_run_usd - a.per_run_usd)[0];
  return known !== undefined && limit < known.per_run_usd ? known : null;
}

export interface JobCost {
  per_run_usd: number | null;
  per_month_usd: number | null;
  measured: string | null;
}

export function jobCost(job: Job, model: string | null, runsPerMonth: number | null, table: readonly RunCost[] = RUN_COSTS): JobCost {
  const found = model === null ? undefined : table.find((cost) => cost.job === job && cost.model === model);
  if (found === undefined) return { per_run_usd: null, per_month_usd: null, measured: null };
  return { per_run_usd: found.per_run_usd, per_month_usd: runsPerMonth === null ? null : Math.round(found.per_run_usd * runsPerMonth * 100) / 100, measured: found.measured };
}

export function runsPerMonth(slot: { at: readonly string[]; days: readonly string[] | null } | null): number | null {
  if (slot === null) return null;
  return Math.round(((slot.at.length * (slot.days === null ? 7 : slot.days.length)) * 30) / 7);
}
