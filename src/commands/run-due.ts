import { access, mkdir } from "node:fs/promises";
import { homedir, hostname } from "node:os";
import { dirname, join } from "node:path";

import { agentCommand, agentNames, readOutcome, startAgent, type ReadOutcome } from "../lib/agent-start.ts";
import type { Command, CommandContext } from "../lib/command.ts";
import { leftOutBy } from "../lib/inputs-outcome.ts";
import { JOB_TABLE } from "../lib/job-table.ts";
import { interruptedWrite } from "../lib/journal.ts";
import { notionAccess } from "../lib/notion-token.ts";
import {
  createLock, lockExists, lockIsLive, newRunId, readLock, readRunLog, removeLock, unreadableLockIsHeld, updateRunLog, type Run, type RunLog,
} from "../lib/run-log.ts";
import { codexRunPrompt, makeRunFolder, removeRunFolder, runPrompt, type RunFolder } from "../lib/run-folder.ts";
import { JOBS, JOB_NAMES, platformOf, scheduleSetting, slotOf, type Job, type ScheduleObject, type Slot } from "../lib/schedule.ts";
import { ownSkill } from "../lib/own-skills.ts";
import { competingCopies } from "../lib/skills-competing.ts";
import { gitSlotLines, pausesOf } from "../lib/schedule-status.ts";
import { systemStore, tokenItem } from "../lib/secure-store.ts";
import { LOOKBACK_DAYS, dueSlots, latestSlotTime, pauseNow, slotStamp, type Pause } from "../lib/slots.ts";
import { formatTimestamp } from "../lib/time.ts";
import { weeklySettings, weeklySnapshotPath } from "../lib/weekly-state.ts";
import { takeBaseline, outsideWriteList } from "../lib/write-list.ts";
import { which } from "./schedule.ts";

type Done = "nothing-scheduled" | "paused" | "locked" | "nothing-due" | "ran";

interface RunDueData {
  done: Done;
  job: Job | null;
  slot: string | null;
  run: Run | null;
}

const LINES: Record<Exclude<Done, "ran">, string> = {
  "nothing-scheduled": "Nothing scheduled here.",
  paused: "Paused.",
  locked: "Another run is going.",
  "nothing-due": "Nothing due.",
};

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
  if (data.done !== "ran") return LINES[data.done];
  const run = data.run!;
  return `Ran the ${data.job} for ${data.slot}: ${run.outcome}${run.reason === undefined ? "" : ` (${run.reason})`}.`;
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

  if (await lockExists(root)) {
    const lock = await readLock(root);
    if (lock === null ? await unreadableLockIsHeld(root, now) : lockIsLive(lock, now, host)) return none("locked");
    if (lock !== null) {
      for (const run of (await readRunLog(root, lock.job)).runs) if (run.slot === lock.slot && run.outcome === "running") await removeFolder(run.id);
      await updateRunLog(root, lock.job, (log) => ({
        ...log,
        runs: log.runs.map((run) => (run.slot === lock.slot && run.outcome === "running" ? { ...run, ended: formatTimestamp(now), outcome: "failed", reason: "died" } : run)),
      }));
    }
    await removeLock(root);
  }

  const due: Array<{ job: Job; slot: Slot; time: Date }> = [];
  for (const item of bound) {
    const log = await readRunLog(root, item.job);
    const counted = [...log.runs.map((run) => run.slot), ...(await gitSlotLines(root, item.job)).map((line) => line.pairs.slot!)];
    const latest = dueSlots({ slot: item.slot, boundSince: log.bound!.since, dismissedTo: log.dismissed_to, pauses, counted }, now)[0];
    if (latest !== undefined) due.push({ job: item.job, slot: item.slot, time: latest });
  }
  if (due.length === 0) return none("nothing-due");
  const chosen = due.reduce((first, item) => (item.time.getTime() < first.time.getTime() ? item : first));
  const slot = slotStamp(chosen.time);
  const started = formatTimestamp(now);
  if (!(await createLock(root, { job: chosen.job, slot, pid: process.pid, host, started }))) return none("locked");

  try {
    const id = newRunId();
    const running: Run = { id, slot, started, ended: null, outcome: "running" };
    await updateRunLog(root, chosen.job, (log) => ({ ...log, runs: [...log.runs, running] }));
    const baseline = await takeBaseline(root);
    const ended = await attempt(context, setting, chosen.job, slot, id);
    let outcome = ended;
    if (outcome.outcome === "complete" || outcome.outcome === "waiting" || (outcome.outcome === "failed" && (outcome.reason === "exit" || outcome.reason === "no-outcome"))) {
      const outside = await outsideWriteList(root, JOB_TABLE[chosen.job].writeList, baseline);
      if (outside === null) outcome = { outcome: "failed", reason: "git-unreadable" };
      else if (outside.length > 0) outcome = { outcome: "failed", reason: "wrote-outside", paths: outside };
    }
    if (chosen.job === "catch-up" && outcome.outcome === "complete") {
      const leftOut = await leftOutBy(root, running);
      if (leftOut !== null) outcome = { outcome: "failed", reason: "incomplete", ...leftOut };
    }
    const finished: Run = { ...running, ended: formatTimestamp(clock()), ...recordOf(outcome) };
    await updateRunLog(root, chosen.job, (log) => ({ ...log, runs: log.runs.map((run) => (run.id === id ? finished : run)) }));
    return { done: "ran", job: chosen.job, slot, run: finished };
  } finally {
    await removeLock(root);
  }
}

export const CODEX_NEEDS_TOKEN = "A scheduled run in Codex reads Notion with your token. Without it, schedule with Claude Code, or say catch up yourself.";

type Ended = ReadOutcome & { paths?: string[]; open?: number; places?: string[]; skill?: string };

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
  return out;
}

async function attempt(context: CommandContext, setting: ScheduleObject, job: Job, slot: string, runId: string): Promise<Ended> {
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
    return { outcome: "failed", reason: "notion-token", says: CODEX_NEEDS_TOKEN };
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
  const budget = job === "weekly-review" && setting.agent === "claude" ? weeklySettings(context.brain!.config).max_usd : undefined;
  const weekly = dirname(weeklySnapshotPath(root, context.environment.homeDirectory ?? homedir()));
  const folder = await runFolder(runId, setting.agent === "claude" ? weekly : null);
  if (folder === null) return { outcome: "failed", reason: "run-folder" };
  const command = agentCommand({
    agent: setting.agent, executable, model: setting.model, prompt: setting.agent === "claude" ? runPrompt(job, JOBS[job].prompt, folder) : codexRunPrompt(job, JOBS[job].prompt, folder.files), ...(budget === undefined ? {} : { budget }),
    limits: folder.limits, folders: [folder.files, weekly],
  });
  try {
    const running = startAgent({
      agent: setting.agent, command, root, job, slot, runId, folder: folder.files, token, env, output: process.stderr,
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
  if (left !== null) process.stderr.write(`The run's folder couldn't be removed: ${left}\n`);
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
