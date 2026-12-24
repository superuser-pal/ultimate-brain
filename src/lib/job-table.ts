import { AGREED_PATH } from "./agreed.ts";
import type { Job } from "./schedule.ts";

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
  words: JobWords;
  writeList: WriteList;
}

const NOTE_FOLDERS = ["domains/", "areas/", "goals/", "projects/", "archive/", "knowledge/"];

export const JOB_TABLE: Record<Job, JobEntry> = {
  "catch-up": {
    words: {
      when: "{slot}",
      reads: "the Notion rows you set Ready, New meetings with a transcript, the drop folder, your linked repos' changes, the ticks of a Ready Weekly row, the rows you marked in each connected Notion database in source mode whose switch is on (only their mapped properties); no pull from your email, chat, file or sheet apps",
      writes: "notes (domains/, areas/, goals/, projects/, archive/, knowledge/, sources/, reports/), _proposals/, _suppressions/, _agreed/state.json, _journal/ while a write runs, index.md, log/, AGENTS.md inside its structure block, and in brain.json only repos[].commit, a Factory's overview, notion, last_synced and published, and a connected database's check; _connected/passed.json",
      writes_elsewhere: "Notion, only with settings.publish: auto (now {publish}); a drop-folder file moved to processed/",
      never: "applies a change you haven't decided; writes a memory, My rules or a setting; changes a skill; touches a linked repo's files; creates a branch; writes to a database of yours, or offers to connect one",
      ceiling: "{catch_up_ceiling}; at most {max_inputs} inputs a run",
      off: "\"stop the daily catch-up\" (brain schedule remove catch-up)",
    },
    writeList: {
      folders: [...NOTE_FOLDERS, "sources/", "reports/", "_proposals/", "_suppressions/", "_journal/", "log/"],
      files: ["index.md", AGREED_PATH, "_connected/passed.json"],
      agentsStructure: true,
      brainJson: [["repos", ["commit"]], ["factories", ["overview", "notion", "last_synced", "published"]], ["databases", ["check"]]],
    },
  },
  "weekly-review": {
    words: {
      when: "{slot}",
      reads: "what changed in the brain this week, your Notion tasks and projects, the Weekly rows",
      writes: "reports/ (the week's report), _proposals/, _weekly/state.json, _agreed/state.json, the notes the clean-up changes alone and their views (domains/, areas/ with areas/briefs/ and its reads, goals/, projects/, archive/, knowledge/), _journal/ while a write runs, index.md, log/, AGENTS.md inside its structure block; nothing in brain.json, sources/ or _suppressions/",
      writes_elsewhere: "its snapshot under ~/.ultimate-brain/weekly/; Notion (the week's row and Area reads), only with settings.publish: auto (now {publish})",
      never: "applies a proposal other than a mechanical clean-up item; reads or applies a tick; ingests; asks you anything",
      ceiling: "{weekly_ceiling}",
      off: "\"stop the weekly review\" (brain schedule remove weekly-review)",
    },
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

export const RUN_COSTS: readonly RunCost[] = [];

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
