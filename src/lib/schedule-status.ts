import { allLogLines, logLinesOf } from "./runs.ts";
import type { ParsedLogLine } from "./log.ts";
import { openReviews } from "./run-check.ts";
import { lockIsLive, readLock, readRunLog, type Run } from "./run-log.ts";
import {
  JOB_NAMES, RUN_DUE, entryMatches, isRunDue, labelFor, localEntries, platformOf, scheduleSetting, slotOf,
  type Job, type Platform, type Slot,
} from "./schedule.ts";
import { TOKEN_NAME, systemStore, tokenItem, type Presence, type SecureStore } from "./secure-store.ts";
import { missedSlots, pauseNow, slotStamp, type Pause } from "./slots.ts";
import { runDueTexts } from "../text/schedule.ts";

export type LastRun =
  | (Omit<Run, "id"> & { where: "here" })
  | { slot: string; at: string; outcome: "complete"; failed: number; where: "git" };

export interface JobStatus {
  slot: Slot | "off" | null;
  installed: boolean | null;
  matches: boolean | null;
  bound: string | null;
  last: LastRun | null;
  missed: string[];
  running: { slot: string; started: string } | null;
}

export interface ScheduleBlock {
  recorded: boolean;
  runner: string | null;
  agent: "claude" | "codex" | null;
  model: string | null;
  platform: Platform;
  paused: Pause | null;
  token: { name: string; state: Presence } | null;
  entry: { label: string; installed: boolean | null; matches: boolean | null; old: string[] };
  jobs: Record<Job, JobStatus>;
}

export interface ScheduleFacts {
  block: ScheduleBlock;
  latestLocal: (Run & { job: Job }) | null;
  lineFailures: Record<Job, { failed: number; failures: string } | null>;
  reviews?: Array<{ job: Job; run: string; slot: string; paths: string[] }>;
  offer?: boolean;
}

export const OFFER_AFTER_CATCH_UPS = 3;

export async function scheduleOffered(root: string, config: Record<string, unknown>): Promise<boolean> {
  return offeredIn(config, await allLogLines(root));
}

function offeredIn(config: Record<string, unknown>, lines: readonly ParsedLogLine[]): boolean {
  if (scheduleSetting(config) !== null) return false;
  if (lines.some((line) => line.op === "upgrade")) return true;
  return lines.filter((line) => line.op === "catch-up" && line.pairs.mode !== "unattended").length >= OFFER_AFTER_CATCH_UPS;
}

const OP: Record<Job, string> = { "catch-up": "catch-up", "weekly-review": "weekly" };

function slotLinesIn(lines: readonly ParsedLogLine[], job: Job) {
  return lines.filter((line) => line.op === OP[job] && line.pairs.mode === "unattended" && typeof line.pairs.slot === "string" && !Number.isNaN(Date.parse(line.pairs.slot)));
}

export async function gitSlotLines(root: string, job: Job) {
  return slotLinesIn(await logLinesOf(root, OP[job]), job);
}

export function pausesOf(config: Record<string, unknown>): Pause[] {
  const setting = scheduleSetting(config);
  return typeof setting === "object" && setting !== null && Array.isArray(setting.pauses) ? setting.pauses : [];
}

export async function scheduleFacts(root: string, config: Record<string, unknown>, env: NodeJS.ProcessEnv, home: string, now: Date, store?: SecureStore, host?: string): Promise<ScheduleFacts> {
  const setting = scheduleSetting(config);
  const object = typeof setting === "object" && setting !== null ? setting : null;
  const platform = platformOf(env);
  const entries = await localEntries(root, env, home);
  const runDue = entries.find((file) => isRunDue(file.entry)) ?? null;
  const entry = {
    label: labelFor(root, RUN_DUE),
    installed: platform === "other" ? null : runDue !== null,
    matches: platform === "other" || runDue === null ? null : entryMatches(runDue.entry, setting) === null ? null : entryMatches(runDue.entry, setting)! && runDue.entry.brain === root,
    old: entries.filter((file) => !isRunDue(file.entry)).map((file) => file.label),
  };
  const pauses = pausesOf(config);
  const token = object?.token === TOKEN_NAME
    ? { name: TOKEN_NAME, state: platform === "other" ? "unavailable" as const : await (store ?? systemStore(platform, env)).presence(tokenItem(root)) }
    : null;
  const lock = await readLock(root);
  const live = lock !== null && lockIsLive(lock, now, host);
  const jobs = {} as Record<Job, JobStatus>;
  const lineFailures = {} as Record<Job, { failed: number; failures: string } | null>;
  let latestLocal: (Run & { job: Job }) | null = null;
  const logLines = await allLogLines(root).catch(() => [] as ParsedLogLine[]);
  for (const job of JOB_NAMES) {
    const slot = slotOf(setting, job);
    const perJob = entries.find((file) => file.entry.job === job)?.entry ?? null;
    const log = await readRunLog(root, job);
    const lines = slotLinesIn(logLines, job);
    const localLast = [...log.runs].reduce<Run | null>((latest, run) => (latest === null || Date.parse(run.slot) >= Date.parse(latest.slot) ? run : latest), null);
    const gitLast = lines.reduce<(typeof lines)[number] | null>((latest, line) => (latest === null || Date.parse(line.pairs.slot!) >= Date.parse(latest.pairs.slot!) ? line : latest), null);
    let last: LastRun | null = null;
    if (localLast !== null && (gitLast === null || Date.parse(localLast.slot) >= Date.parse(gitLast.pairs.slot!))) {
      const { id: _id, ...rest } = localLast;
      last = { ...rest, ...(rest.reason === "notion-token" ? { says: runDueTexts().codex_needs_token } : {}), where: "here" };
    } else if (gitLast !== null) {
      last = { slot: gitLast.pairs.slot!, at: gitLast.timestamp, outcome: "complete", failed: Number(gitLast.pairs.failed ?? 0) || 0, where: "git" };
    }
    const sameSlot = last === null ? undefined : lines.filter((line) => Date.parse(line.pairs.slot!) === Date.parse(last!.slot)).at(-1);
    lineFailures[job] = sameSlot === undefined ? null : { failed: Number(sameSlot.pairs.failed ?? 0) || 0, failures: sameSlot.pairs.failures ?? "" };
    for (const run of log.runs) if (latestLocal === null || Date.parse(run.started) >= Date.parse(latestLocal.started)) latestLocal = { ...run, job };
    const installed = platform === "other" ? null : runDue !== null ? typeof slot === "object" && slot !== null : perJob !== null;
    const matches = platform === "other" ? null : runDue !== null ? entry.matches : perJob === null ? null : entryMatches(perJob, setting);
    const counted = [...log.runs.map((run) => run.slot), ...lines.map((line) => line.pairs.slot!)];
    const missed = log.bound === null || entry.installed !== true || slot === null || slot === "off"
      ? []
      : missedSlots({ slot, boundSince: log.bound.since, dismissedTo: log.dismissed_to, pauses, counted }, now).map(slotStamp);
    jobs[job] = {
      slot,
      installed,
      matches,
      bound: log.bound?.since ?? null,
      last,
      missed,
      running: live && lock!.job === job ? { slot: lock!.slot, started: lock!.started } : null,
    };
  }
  return {
    block: {
      recorded: object !== null,
      runner: object === null ? null : object.runner ?? "system",
      agent: object === null ? null : object.agent,
      model: object === null ? null : object.model,
      platform,
      paused: pauseNow(pauses, now),
      token,
      entry,
      jobs,
    },
    latestLocal,
    lineFailures,
    reviews: (await openReviews(root).catch(() => [])).map(({ review, waiting }) => ({ job: review.job, run: review.run, slot: review.slot, paths: waiting })),
    offer: offeredIn(config, logLines),
  };
}
