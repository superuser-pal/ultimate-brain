import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { attentionOf, fingerprinted, prerequisitesOf, type Attention, type AttentionInput, type AttentionWarning } from "./attention.ts";
import { backupFacts } from "./backup.ts";
import { branchCheck } from "./branch.ts";
import { briefsNotWritten } from "./brief-failure.ts";
import { dropFolderFacts, type DropFolderFacts } from "./drop-folder.ts";
import { BrainError } from "./errors.ts";
import { orphanedTasks } from "./kept-orphans.ts";
import { modulesOf } from "./modules.ts";
import { scanNotes, type Note } from "./notes.ts";
import { notionTokenStatus } from "./notion-token.ts";
import { packsOf } from "./pack.ts";
import { expandPath, linkedRepos, workTreeTop } from "./repos.ts";
import { logLinesOf, unattendedRuns } from "./runs.ts";
import { scheduleFacts, type ScheduleFacts } from "./schedule-status.ts";
import { changedSecretScanHook } from "./secret-scan.ts";
import type { SecureStore } from "./secure-store.ts";
import { setupFinished } from "./setup.ts";
import { guardPin, homeOf, statusSkills, type StatusSkills } from "./skills-pin.ts";
import { installedProduct } from "./skills.ts";
import { loadSuppressions } from "./suppressions.ts";
import { versionCheck, type VersionResult } from "./version-check.ts";
import { ATTEMPT_PATH } from "./weekly-state.ts";
import { loadSchemas } from "./schemas.ts";
import { inLanguage } from "../text/language.ts";
import type { InBoth } from "../text/status.ts";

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
  version?: VersionResult;
  notes?: readonly Note[];
  dropFolder?: DropFolderFacts | null;
  repos?: ReadonlyArray<{ name: string; path: string; found: boolean }>;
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

function pinRefusal(root: string): string | null {
  try {
    guardPin(root, () => installedProduct().version);
    return null;
  } catch (error) {
    return error instanceof BrainError ? error.message : null;
  }
}

export function skillsMessageOf(root: string): InBoth | null {
  const message = pinRefusal(root);
  return message === null ? null : { message, english: inLanguage("en", () => pinRefusal(root)) ?? message };
}

export async function collectAttention(context: AttentionContext): Promise<Collected> {
  const { root, config, env, home, now } = context;
  const branch = context.branch ?? await branchCheck(root);
  const skills = context.skills ?? statusSkills(root, installedProduct(), homeOf(env));
  const schedule = context.schedule ?? await scheduleFacts(root, config, env, home, now, context.store, context.host);
  const backup = await backupFacts(root, branch.branch);
  const setupLines = await logLinesOf(root, "setup");
  const attempt = await weeklyAttempt(root);
  const unfinished = attempt !== null && now.getTime() - Date.parse(attempt.started) > 2 * 3_600_000 ? attempt : null;
  const dropFolder = context.dropFolder === undefined ? await dropFolderFacts(root, home, env) : context.dropFolder;
  const repos = context.repos ?? await Promise.all(linkedRepos(config).map(async (repo) => ({ name: repo.name, path: repo.path, found: (await workTreeTop(expandPath(repo.path, home))) !== null })));
  const notes = context.notes ?? (await scanNotes(root)).notes;
  const noteIds = new Set(notes.map((note) => note.id));
  const input: AttentionInput = {
    config,
    ...(context.host === undefined ? {} : { host: context.host }),
    branchWarning: branch.warning,
    backup,
    setupFinished: backup !== null && backup.upstream === null && setupFinished(config, setupLines, notes),
    suppressionProblems: loadSuppressions(root).problems.length,
    skills,
    skillsMessage: ["invalid", "incompatible", "missing"].includes(skills.state) ? skillsMessageOf(root) : null,
    version: context.version ?? await versionCheck(root, config, installedProduct()),
    schedule,
    weeklyUnfinished: unfinished,
    backlog: (await unattendedRuns(root)).backlog,
    changedHook: await changedSecretScanHook(root),
    repos,
    tasksStatusNote: context.tasksStatusNote ?? null,
    packs: await packsOf({ root, config }, now),
    captures: dropFolder === null ? [] : dropFolder.captures,
    dropFolder,
    orphanedTasks: modulesOf(config).tasks ? await orphanedTasks(root, async (id) => noteIds.has(id), now) : [],
    modules: modulesOf(config) as unknown as Record<string, boolean>,
    prerequisites: prerequisitesOf(setupLines),
    briefs: briefsNotWritten(notes),
    notionToken: await notionTokenStatus(root, config, context.store, env),
  };
  return { input, attention: attentionOf(input), all: fingerprinted(input) };
}

