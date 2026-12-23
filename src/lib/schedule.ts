import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { isRecord } from "./input.ts";
import { brainLabel } from "./weekly-state.ts";

export const JOBS = {
  "catch-up": { prompt: "catch up unattended", skill: "brain-catch-up", uses: ["brain-catch-up", "brain-ingest", "brain-sync", "brain-apply", "brain-query"], key: "catch_up", fallback: { at: ["07:30"], days: null } },
  "weekly-review": { prompt: "weekly review unattended", skill: "brain-weekly-review", uses: ["brain-weekly-review", "brain-sync", "brain-reflect", "brain-query", "ultimate-assistant"], key: "weekly_review", fallback: { at: ["08:00"], days: ["mon"] } },
} as const satisfies Record<string, { prompt: string; skill: string; uses: readonly string[]; key: string; fallback: { at: readonly string[]; days: readonly string[] | null } }>;
export type Job = keyof typeof JOBS;
export const JOB_NAMES = Object.keys(JOBS) as Job[];

export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_ORDER: readonly Day[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const AGENTS = ["claude", "codex"] as const;
export type Agent = (typeof AGENTS)[number];

export interface Slot {
  at: string[];
  days: Day[] | null;
}

export interface StoredSlot {
  at: string[];
  days?: Day[];
  model?: string;
}

export interface ScheduleObject {
  runner?: "system";
  agent: Agent;
  model: string;
  catch_up?: StoredSlot | "off";
  weekly_review?: StoredSlot | "off";
  pauses?: Array<{ since: string; until: string | null }>;
  token?: "claude-token";
}

export const RUN_DUE = "run-due";
export const RUN_DUE_EVERY = 15;

export interface RunDueEntry {
  brain: string;
  job: typeof RUN_DUE;
  every: number;
  agent: Agent;
}

export type AnyEntry = Entry | RunDueEntry;

export const isRunDue = (entry: AnyEntry): entry is RunDueEntry => entry.job === RUN_DUE;

export interface Entry {
  brain: string;
  job: Job;
  times: string[];
  days: Day[] | null;
  agent: Agent;
  model: string;
  prompt: string;
}

export type Platform = "darwin" | "win32" | "other";

export function scheduleSetting(config: Record<string, unknown>): ScheduleObject | "on" | "off" | null {
  const settings = isRecord(config.settings) ? config.settings : {};
  const value = settings.schedule;
  if (value === "on" || value === "off") return value;
  return isRecord(value) ? (value as unknown as ScheduleObject) : null;
}

export function slotOf(setting: ReturnType<typeof scheduleSetting>, job: Job): Slot | "off" | null {
  if (setting === null || typeof setting === "string") return null;
  const value = setting[JOBS[job].key];
  if (value === "off") return "off";
  if (!isRecord(value) || !Array.isArray(value.at)) return null;
  return { at: [...value.at], days: Array.isArray(value.days) ? [...value.days] : null };
}

export function storedSlot(slot: Slot, model?: string | null): StoredSlot {
  const out: StoredSlot = slot.days === null ? { at: slot.at } : { at: slot.at, days: slot.days };
  if (model !== undefined && model !== null) out.model = model;
  return out;
}

export function ownModelOf(setting: ReturnType<typeof scheduleSetting>, job: Job): string | null {
  if (setting === null || typeof setting === "string") return null;
  const value = setting[JOBS[job].key];
  return isRecord(value) && typeof value.model === "string" ? value.model : null;
}

export function jobModel(setting: ScheduleObject, job: Job): string {
  return ownModelOf(setting, job) ?? setting.model;
}

export function entryMatches(entry: AnyEntry | null, setting: ReturnType<typeof scheduleSetting>): boolean | null {
  if (entry === null) return null;
  if (isRunDue(entry)) return typeof setting === "object" && setting !== null ? entry.agent === setting.agent : null;
  const slot = slotOf(setting, entry.job);
  if (slot === null || slot === "off" || typeof setting !== "object" || setting === null) return null;
  return entry.agent === setting.agent && entry.model === setting.model && same(entry.times, slot.at) && same(entry.days, slot.days);
}

const same = (a: readonly string[] | null, b: readonly string[] | null) => JSON.stringify(a) === JSON.stringify(b);

export function rawPlatform(env: NodeJS.ProcessEnv): string {
  return env.UB_SCHEDULE_PLATFORM ?? process.platform;
}

export function platformOf(env: NodeJS.ProcessEnv): Platform {
  const platform = rawPlatform(env);
  return platform === "darwin" || platform === "win32" ? platform : "other";
}

export function labelFor(root: string, job: string): string {
  return `eu.ultimate-brain.${brainLabel(root)}.${job}`;
}

export function launchAgentsDir(env: NodeJS.ProcessEnv, home: string): string {
  return env.UB_LAUNCH_AGENTS_DIR ?? join(home, "Library", "LaunchAgents");
}

export function localAppData(env: NodeJS.ProcessEnv, home: string): string {
  return env.LOCALAPPDATA ?? join(home, "AppData", "Local");
}

export function windowsTasksDir(env: NodeJS.ProcessEnv, home: string): string {
  return env.UB_WINDOWS_TASKS_DIR ?? join(localAppData(env, home), "ultimate-brain", "tasks");
}

export function entryOfText(text: string): AnyEntry | null {
  const match = /<key>ultimate-brain<\/key>\s*<string>([^<]*)<\/string>/.exec(text) ?? /<Description>ultimate-brain:([^<]*)<\/Description>/.exec(text);
  return match === null ? null : entryOfJson(unxml(match[1]!));
}

export function entryOfJson(json: string): AnyEntry | null {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  if (isRecord(value) && value.job === RUN_DUE && typeof value.brain === "string") {
    return { brain: value.brain, job: RUN_DUE, every: typeof value.every === "number" ? value.every : RUN_DUE_EVERY, agent: value.agent === "codex" ? "codex" : "claude" };
  }
  if (!isRecord(value) || typeof value.brain !== "string" || typeof value.job !== "string" || !Object.hasOwn(JOBS, value.job)) return null;
  if (!Array.isArray(value.times) || typeof value.model !== "string") return null;
  return {
    brain: value.brain,
    job: value.job as Job,
    times: value.times.map(String),
    days: Array.isArray(value.days) ? (value.days.map(String) as Day[]) : null,
    agent: value.agent === "codex" ? "codex" : "claude",
    model: value.model,
    prompt: typeof value.prompt === "string" ? value.prompt : JOBS[value.job as Job].prompt,
  };
}

export function entryJson(entry: AnyEntry): string {
  if (isRunDue(entry)) return JSON.stringify({ brain: entry.brain, job: entry.job, every: entry.every, agent: entry.agent });
  const { brain, job, times, days, agent, model, prompt } = entry;
  return JSON.stringify({ brain, job, times, days, agent, model, prompt });
}

export const xml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const unxml = (value: string) => value.replaceAll("&quot;", '"').replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll("&amp;", "&");

async function entryFiles(folder: string, prefix: string, suffix: string): Promise<Array<{ path: string; label: string; entry: AnyEntry }>> {
  let names: string[];
  try {
    names = (await readdir(folder)).filter((name) => name.startsWith(prefix) && name.endsWith(suffix)).sort();
  } catch {
    return [];
  }
  const out = [];
  for (const name of names) {
    try {
      const entry = entryOfText(await readFile(join(folder, name), "utf8"));
      if (entry !== null) out.push({ path: join(folder, name), label: name.slice(0, -suffix.length), entry });
    } catch {
    }
  }
  return out;
}

export async function localEntries(root: string, env: NodeJS.ProcessEnv, home: string): Promise<Array<{ path: string; label: string; entry: AnyEntry }>> {
  const prefix = labelFor(root, "");
  switch (platformOf(env)) {
    case "darwin": return entryFiles(launchAgentsDir(env, home), prefix, ".plist");
    case "win32": return entryFiles(windowsTasksDir(env, home), prefix, ".xml");
    default: return [];
  }
}

export async function scheduledBrains(env: NodeJS.ProcessEnv, home: string): Promise<string[]> {
  const files = [
    ...await entryFiles(launchAgentsDir(env, home), "eu.ultimate-brain.", ".plist"),
    ...await entryFiles(windowsTasksDir(env, home), "eu.ultimate-brain.", ".xml"),
  ];
  return files.map((file) => file.entry.brain).filter((brain) => brain !== "");
}
