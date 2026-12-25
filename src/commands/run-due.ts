import { access, mkdir, rm } from "node:fs/promises";
import { homedir, hostname } from "node:os";
import { dirname, join } from "node:path";

import { agentCommand, agentNames, readOutcome, startAgent, type ReadOutcome } from "../lib/agent-start.ts";
import { weeklyReached, type Reached } from "../lib/weekly-reached.ts";
import type { Command, CommandContext } from "../lib/command.ts";
import { leftOutBy } from "../lib/inputs-outcome.ts";
import { interruptedWrite } from "../lib/journal.ts";
import { notionAccess } from "../lib/notion-access.ts";
import {
  changeOwner, createLock, LOCK_PATH, lockIsLive, lockOf, lockText, newRunId, readRunLog, removeLockIf, unreadableLockIsHeld, updateRunLog, type Lock, type Run, type RunLog,
} from "../lib/run-log.ts";
import { codexRunPrompt, makeRunFolder, removeRunFolder, runPrompt, type RunFolder } from "../lib/run-folder.ts";
import { JOBS, JOB_NAMES, jobModel, platformOf, scheduleSetting, slotOf, type Job, type ScheduleObject, type Slot } from "../lib/schedule.ts";
import { runScheduleTest, takeRequest, withEnglishWords, writeResult } from "../lib/schedule-test.ts";
import { isRecord } from "../lib/input.ts";
import { ownSkill } from "../lib/own-skills.ts";
import { competingCopies } from "../lib/skills-competing.ts";
import { gitSlotLines, pausesOf } from "../lib/schedule-status.ts";
import { retryOf } from "../lib/run-retry.ts";
import { systemStore, tokenItem } from "../lib/secure-store.ts";
import { LOOKBACK_DAYS, dueSlots, latestSlotTime, pauseNow, slotStamp, type Pause } from "../lib/slots.ts";
import { formatTimestamp } from "../lib/time.ts";
import { weeklySettings, weeklySnapshotPath } from "../lib/weekly-state.ts";
import { checkEarlierLaunch, checkRun, keepPending, removeCheck } from "../lib/run-check.ts";
import { saveYourChanges } from "../lib/save-first.ts";
import { takeBaseline, type Baseline } from "../lib/write-list.ts";
import { staysEnglish } from "../text/language.ts";
import { runDueTexts } from "../text/schedule.ts";
import { which } from "./schedule.ts";

type Done = "nothing-scheduled" | "paused" | "locked" | "nothing-due" | "tested" | "ran";

interface RunDueData {
  done: Done;
  job: Job | null;
  slot: string | null;
  run: Run | null;
}

export const OUTCOME_IN_ENGLISH = staysEnglish("The program reads your last line, and what you give brain log: write the words Run outcome, complete, nothing, waiting and Not run, and each key and value of brain log, in English as the skill gives them, and only the sentence of the last line in the brain's language.");

export const runDueCommand: Command = {
  name: "run-due",
  usage: "brain run-due [--json]",
  summary: "Start the scheduled job that is due on this computer, record its run in _runs/, and print one line. The schedule's entry runs it every 15 minutes.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const data = await runDue(context);
    return { data, human: `${lineOf(data)}\n` };
  },
};

function lineOf(data: RunDueData): string {
  const say = runDueTexts();
  if (data.done !== "ran") return say.done[data.done];
  const run = data.run!;
  const saved = run.saved === undefined ? "" : say.saved_first;
  const checked = run.check === "outside" ? say.outside((run.paths ?? []).join(", ")) : run.check === "unknown" ? say.unchecked : "";
  return say.ran({ job: data.job!, slot: data.slot!, again: run.retry === true, outcome: run.outcome, reason: run.reason, saved, checked });
}

interface Bound {
  job: Job;
  slot: Slot;
  log: RunLog;
}

async function runDue(context: CommandContext): Promise<RunDueData> {
  const root = context.brain!.root;
  const config = context.brain!.config;
  const setting = scheduleSetting(config);
  const clock = () => (context.args.options.now === undefined ? new Date() : context.now);
  const host = context.environment.hostname ?? hostname();
  const none = (done: Done): RunDueData => ({ done, job: null, slot: null, run: null });
  if (typeof setting !== "object" || setting === null) return none("nothing-scheduled");

  const home = context.environment.homeDirectory ?? homedir();
  const request = await takeRequest(home, root, context.now);
  if (request !== null) {
    const env = context.environment.env ?? process.env;
    const result = await runScheduleTest({
      root, config, setting, env, request, context: "scheduler", clock, output: process.stderr, host,
      executable: await which(agentNames(setting.agent, platformOf(env) === "win32"), env.PATH),
      store: context.environment.secureStore ?? systemStore(platformOf(env), env),
      ...(context.environment.agentProcess === undefined ? {} : { process: context.environment.agentProcess }),
    });
    await writeResult(home, root, result);
    return none("tested");
  }

  const bound: Bound[] = [];
  for (const job of JOB_NAMES) {
    const slot = slotOf(setting, job);
    const log = await readRunLog(root, job);
    if (slot !== null && slot !== "off" && log.bound !== null) bound.push({ job, slot, log });
  }
  if (bound.length === 0) return none("nothing-scheduled");

  const now = context.now;
  const pauses = pausesOf(config);
  const pause = pauseNow(pauses, now);
  if (pause !== null) {
    await recordPaused(root, bound, pause, now);
    return none("paused");
  }

  const seen = await lockText(root);
  if (seen !== null) {
    const lock = lockOf(seen);
    if (lock === null ? await unreadableLockIsHeld(root, now) : lockIsLive(lock, now, host)) return none("locked");
    await context.environment.runDueHold?.("stale-lock-seen");
    const taken = await changeOwner(root, now, async () => {
      if ((await lockText(root)) !== seen) return false;
      if (lock !== null) await markDied(root, lock, now);
      await rm(join(root, LOCK_PATH), { force: true });
      return true;
    }).catch(() => false);
    if (!taken) return none("locked");
  }

  const dueOf = async (item: Bound): Promise<{ time: Date; retry: boolean } | undefined> => {
    const log = await readRunLog(root, item.job);
    const lines = await gitSlotLines(root, item.job);
    const counted = [...log.runs.map((run) => run.slot), ...lines.map((line) => line.pairs.slot!)];
    const latest = dueSlots({ slot: item.slot, boundSince: log.bound!.since, dismissedTo: log.dismissed_to, pauses, counted }, now)[0];
    if (latest !== undefined) return { time: latest, retry: false };
    const again = await retryOf(root, log, lines, now);
    return again === null ? undefined : { time: again, retry: true };
  };
  const due: Array<{ item: Bound; time: Date; retry: boolean }> = [];
  for (const item of bound) {
    const latest = await dueOf(item);
    if (latest !== undefined) due.push({ item, ...latest });
  }
  if (due.length === 0) return none("nothing-due");
  const chosen = due.reduce((first, item) => (item.time.getTime() < first.time.getTime() ? item : first));
  const job = chosen.item.job;
  const slot = slotStamp(chosen.time);
  const started = formatTimestamp(now);
  await context.environment.runDueHold?.("due-found");
  const own = await createLock(root, { job, slot, pid: process.pid, host, started }).catch(() => null);
  if (own === null) return none("locked");
  if ((await dueOf(chosen.item))?.time.getTime() !== chosen.time.getTime()) {
    await removeLockIf(root, now, own).catch(() => false);
    return none("nothing-due");
  }

  try {
    const id = newRunId();
    const running: Run = { id, slot, started, ended: null, outcome: "running", ...(chosen.retry ? { retry: true } : {}) };
    await updateRunLog(root, job, (log) => ({ ...log, runs: [...log.runs, running] }));
    const ended = await attempt(context, setting, job, slot, id);
    let outcome = ended.outcome;
    if (job === "weekly-review" && outcome.reason === "spending-limit") outcome = { ...outcome, ...(await weeklyReached(root, started).then((reached) => ({ reached }), () => ({}))) };
    const checked = ended.baseline === undefined ? null : await checkRun(root, job, id, ended.baseline, slot, formatTimestamp(clock()));
    if (job === "catch-up" && outcome.outcome === "complete" && checked?.check === "passed") {
      const leftOut = await leftOutBy(root, running);
      if (leftOut !== null) outcome = { outcome: "failed", reason: "incomplete", ...leftOut };
    }
    const finished: Run = { ...running, ended: formatTimestamp(clock()), ...recordOf(outcome), ...(checked ?? {}), ...(ended.saved === null ? {} : { saved: ended.saved }) };
    await updateRunLog(root, job, (log) => ({ ...log, runs: log.runs.map((run) => (run.id === id ? finished : run)) }));
    return { done: "ran", job, slot, run: finished };
  } finally {
    await removeLockIf(root, clock(), own).catch(() => false);
  }
}

async function markDied(root: string, lock: Lock, now: Date): Promise<void> {
  for (const run of (await readRunLog(root, lock.job)).runs) if (run.slot === lock.slot && run.outcome === "running") await removeFolder(run.id);
  await updateRunLog(root, lock.job, (log) => ({
    ...log,
    runs: log.runs.map((run) => (run.slot === lock.slot && run.outcome === "running" ? { ...run, ended: formatTimestamp(now), outcome: "failed", reason: "died" } : run)),
  }));
}

type Ended = ReadOutcome & { paths?: string[]; open?: number; places?: string[]; skill?: string; why?: string; review?: string; reached?: Reached };

interface Attempted {
  outcome: Ended;
  baseline?: Baseline;
  saved: { commit: string; count: number } | null;
}

function recordOf(outcome: Ended): Partial<Run> {
  const out: Partial<Run> = { outcome: outcome.outcome };
  if (outcome.outcome === "complete") {
    out.nothing = outcome.nothing === true;
    out.says = outcome.says ?? "";
  }
  if (outcome.outcome === "waiting") out.says = outcome.says ?? "";
  if (outcome.reason === "notion-token") out.says = outcome.says ?? "";
  if (outcome.reason !== undefined) out.reason = outcome.reason;
  if (outcome.exit !== undefined) out.exit = outcome.exit;
  if (outcome.paths !== undefined) out.paths = outcome.paths;
  if (outcome.open !== undefined) out.open = outcome.open;
  if (outcome.places !== undefined) out.places = outcome.places;
  if (outcome.skill !== undefined) out.skill = outcome.skill;
  if (outcome.why !== undefined) out.why = outcome.why;
  if (outcome.review !== undefined) out.review = outcome.review;
  if (outcome.reached !== undefined) out.reached = outcome.reached;
  return out;
}

async function attempt(context: CommandContext, setting: ScheduleObject, job: Job, slot: string, runId: string): Promise<Attempted> {
  const root = context.brain!.root;
  const unreadable: Ended = { outcome: "not-run", reason: "state-unreadable" };
  if ((await checkEarlierLaunch(root, formatTimestamp(context.now)).catch(() => "unreadable" as const)) === "unreadable") return { outcome: unreadable, saved: null };
  const stopped = await preflight(context, setting, job);
  if ("outcome" in stopped) return { outcome: stopped, saved: null };
  const before = await saveYourChanges(root, job, context.brain!.config);
  if (!before.go) {
    const { go, saved, ...refusal } = before;
    return { outcome: { outcome: "not-run", ...refusal }, saved };
  }
  const { saved } = before;
  const baseline = await takeBaseline(root);
  if (baseline === null) return { outcome: unreadable, saved };
  try {
    await keepPending(root, job, runId, baseline);
  } catch {
    return { outcome: unreadable, saved };
  }
  const launched = await launch(context, setting, job, slot, runId, stopped);
  if (launched === null) {
    await removeCheck(root).catch(() => undefined);
    return { outcome: { outcome: "failed", reason: "run-folder" }, saved };
  }
  return { outcome: launched, baseline, saved };
}

interface Ready {
  executable: string;
  token: string | null;
}

async function preflight(context: CommandContext, setting: ScheduleObject, job: Job): Promise<Ended | Ready> {
  const root = context.brain!.root;
  const env = context.environment.env ?? process.env;
  if (interruptedWrite(root) !== "none") return { outcome: "not-run", reason: "recovery-needed" };
  if (!(await exists(join(root, ".claude", "skills", JOBS[job].skill, "SKILL.md")))) return { outcome: "failed", reason: "skill-missing" };
  const uses = JOBS[job].uses;
  const twice = competingCopies({ treeRoot: root, names: uses, home: undefined, brainRoot: root, brainSettings: null }).find((copy) => copy.kind === "duplicate");
  if (twice !== undefined) return { outcome: "not-run", reason: "skill-duplicate", skill: twice.name };
  const notAllowed = uses.find((name) => ownSkill(root, name)?.unattended === false);
  if (notAllowed !== undefined) return { outcome: "not-run", reason: "skill-not-allowed", skill: notAllowed };
  const executable = await which(agentNames(setting.agent, platformOf(env) === "win32"), env.PATH);
  if (executable === null) return { outcome: "failed", reason: "agent-not-found" };
  if (setting.agent === "codex" && (await notionAccess(root, context.brain!.config as Record<string, unknown>, context.environment.secureStore, env)).path === "agent") {
    return { outcome: "failed", reason: "notion-token", says: runDueTexts().codex_needs_token };
  }
  let token: string | null = null;
  if (setting.agent === "claude" && setting.token !== undefined) {
    const store = context.environment.secureStore ?? systemStore(platformOf(env), env);
    try {
      token = await store.read(tokenItem(root));
    } catch {
      token = null;
    }
    if (token === null || token === "") return { outcome: "failed", reason: "secret-store" };
  }
  return { executable, token };
}

async function launch(context: CommandContext, setting: ScheduleObject, job: Job, slot: string, runId: string, ready: Ready): Promise<Ended | null> {
  const root = context.brain!.root;
  const env = context.environment.env ?? process.env;
  const { executable } = ready;
  let { token } = ready;
  const budget = setting.agent !== "claude" ? undefined : job === "weekly-review" ? weeklySettings(context.brain!.config).max_usd : catchUpCeiling(context.brain!.config);
  const weekly = dirname(weeklySnapshotPath(root, context.environment.homeDirectory ?? homedir()));
  const folder = await runFolder(runId, setting.agent === "claude" ? weekly : null);
  if (folder === null) return null;
  const command = agentCommand({
    agent: setting.agent, executable, model: jobModel(setting, job), prompt: withEnglishWords(setting.agent === "claude" ? runPrompt(job, JOBS[job].prompt, folder) : codexRunPrompt(job, JOBS[job].prompt, folder.files), OUTCOME_IN_ENGLISH), ...(budget === undefined ? {} : { budget }),
    limits: folder.limits, folders: [folder.files, weekly],
  });
  try {
    const running = startAgent({
      agent: setting.agent, command, root, job, slot, runId, folder: folder.files, token, ...(job === "weekly-review" && folder.hooked ? { savedReplies: folder.replies } : {}), env, output: process.stderr,
      ...(context.environment.agentProcess === undefined ? {} : { process: context.environment.agentProcess }),
    });
    token = null;
    return readOutcome(await running);
  } catch {
    return { outcome: "failed", reason: "agent-not-found" };
  } finally {
    await removeFolder(runId);
  }
}

export function catchUpCeiling(config: Record<string, unknown>): number | undefined {
  const settings = isRecord(config.settings) ? config.settings : {};
  const unattended = isRecord(settings.unattended) ? settings.unattended : {};
  return typeof unattended.max_usd === "number" && unattended.max_usd > 0 ? unattended.max_usd : undefined;
}

async function runFolder(runId: string, weekly: string | null): Promise<RunFolder | null> {
  try {
    if (weekly !== null) {
      await mkdir(weekly, { recursive: true });
      if (await exists(join(weekly, ".claude"))) return null;
    }
    return await makeRunFolder(runId);
  } catch {
    return null;
  }
}

async function removeFolder(runId: string): Promise<void> {
  const left = await removeRunFolder(runId);
  if (left !== null) process.stderr.write(runDueTexts().folder_left(left));
}

async function recordPaused(root: string, bound: readonly Bound[], pause: Pause, now: Date): Promise<void> {
  for (const item of bound) {
    const since = new Date(Math.max(Date.parse(item.log.bound!.since), now.getTime() - LOOKBACK_DAYS * 86_400_000));
    const latest = latestSlotTime(item.slot, since, now);
    if (latest === null || latest.getTime() < Date.parse(pause.since)) continue;
    const slot = slotStamp(latest);
    if (item.log.runs.some((run) => Date.parse(run.slot) === latest.getTime())) continue;
    const stamp = formatTimestamp(now);
    await updateRunLog(root, item.job, (log) => ({ ...log, runs: [...log.runs, { id: newRunId(), slot, started: stamp, ended: stamp, outcome: "paused" }] }));
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
