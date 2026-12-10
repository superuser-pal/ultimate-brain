import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { attentionOf, fingerprinted, prerequisitesOf, type Attention, type AttentionInput, type AttentionWarning } from "./attention.ts";
import { branchCheck } from "./branch.ts";
import { BrainError } from "./errors.ts";
import { modulesOf } from "./modules.ts";
import { expandPath, linkedRepos, workTreeTop } from "./repos.ts";
import { unattendedRuns } from "./runs.ts";
import { scheduleFacts, type ScheduleFacts } from "./schedule-status.ts";
import { changedSecretScanHook } from "./secret-scan.ts";
import type { SecureStore } from "./secure-store.ts";
import { guardPin, homeOf, statusSkills, type StatusSkills } from "./skills-pin.ts";
import { installedProduct } from "./skills.ts";
import { loadSuppressions } from "./suppressions.ts";
import { ATTEMPT_PATH } from "./weekly-state.ts";
import { loadSchemas } from "./schemas.ts";

export interface AttentionContext {
  root: string;
  config: Record<string, unknown>;
  env: NodeJS.ProcessEnv;
  home: string;
  now: Date;
  store?: SecureStore;
  host?: string;
  tasksStatusNote?: string | null;
  skills?: StatusSkills;
  branch?: Awaited<ReturnType<typeof branchCheck>>;
  schedule?: ScheduleFacts;
}

export interface Collected {
  input: AttentionInput;
  attention: Attention;
  all: AttentionWarning[];
}

export async function weeklyAttempt(root: string): Promise<{ week: string; started: string; mode: string } | null> {
  try {
    const value = JSON.parse(await readFile(join(root, ATTEMPT_PATH), "utf8"));
    return loadSchemas().weekly("attempt")(value) ? value as { week: string; started: string; mode: string } : null;
  } catch {
    return null;
  }
}

export function skillsMessageOf(root: string): string | null {
  try {
    guardPin(root, () => installedProduct().version);
    return null;
  } catch (error) {
    return error instanceof BrainError ? error.message : null;
  }
}

export async function collectAttention(context: AttentionContext): Promise<Collected> {
  const { root, config, env, home, now } = context;
  const branch = context.branch ?? await branchCheck(root);
  const skills = context.skills ?? statusSkills(root, installedProduct(), homeOf(env));
  const schedule = context.schedule ?? await scheduleFacts(root, config, env, home, now, context.store, context.host);
  const attempt = await weeklyAttempt(root);
  const unfinished = attempt !== null && now.getTime() - Date.parse(attempt.started) > 2 * 3_600_000 ? attempt : null;
  const repos = await Promise.all(linkedRepos(config).map(async (repo) => ({ name: repo.name, path: repo.path, found: (await workTreeTop(expandPath(repo.path, home))) !== null })));
  const input: AttentionInput = {
    config,
    ...(context.host === undefined ? {} : { host: context.host }),
    branchWarning: branch.warning,
    suppressionProblems: loadSuppressions(root).problems.length,
    skills,
    skillsMessage: ["invalid", "incompatible", "missing"].includes(skills.state) ? skillsMessageOf(root) : null,
    schedule,
    weeklyUnfinished: unfinished,
    backlog: (await unattendedRuns(root)).backlog,
    changedHook: await changedSecretScanHook(root),
    repos,
    tasksStatusNote: context.tasksStatusNote ?? null,
    modules: modulesOf(config) as unknown as Record<string, boolean>,
    prerequisites: await prerequisitesOf(root),
  };
  return { input, attention: attentionOf(input), all: fingerprinted(input) };
}
