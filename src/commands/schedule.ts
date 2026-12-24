import { execFile, spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { access, constants, lstat, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { homedir, userInfo } from "node:os";
import { basename, delimiter, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";

import { agentLabel, agentNames } from "../lib/agent-start.ts";
import { folderTrust, type FolderTrust } from "../lib/claude-trust.ts";
import type { Command, CommandContext, RunEnvironment, SchedulerProcess, SetupTokenProcess, Warning } from "../lib/command.ts";
import { dropRequest, emptyResult, newTestId, readResult, runScheduleTest, testLines, TEST_POLL_MS, TEST_WAIT_MS, writeRequest, type TestResult } from "../lib/schedule-test.ts";
import { SetupTokenOutput } from "../lib/setup-token-output.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { isRecord } from "../lib/input.ts";
import { JOB_TABLE, jobCost, runsPerMonth } from "../lib/job-table.ts";
import { readMyRules } from "../lib/my-rules.ts";
import { runChanges, runChangesLines } from "../lib/run-changes.ts";
import { workTreeTop } from "../lib/repos.ts";
import { RUNS_IGNORE, readRunLog, updateRunLog, writeRunLog } from "../lib/run-log.ts";
import {
  AGENTS, DAYS, DAY_ORDER, JOBS, JOB_NAMES, RUN_DUE, RUN_DUE_EVERY, entryJson, entryMatches, entryOfJson, isRunDue, jobModel, labelFor, launchAgentsDir, localAppData, ownModelOf,
  localEntries, rawPlatform, platformOf, scheduleSetting, slotOf, storedSlot, windowsTasksDir, xml,
  type Agent, type AnyEntry, type Day, type Job, type RunDueEntry, type ScheduleObject, type Slot,
} from "../lib/schedule.ts";
import { pausesOf } from "../lib/schedule-status.ts";
import { SignInUnconfirmed, TOKEN_NAME, copyLeftMessage, systemStore, tokenItem, type PromptResult, type SecureStore, type TokenProblem } from "../lib/secure-store.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { LOOKBACK_DAYS, pauseNow, type Pause } from "../lib/slots.ts";
import { formatTimestamp } from "../lib/time.ts";
import { weeklySettings } from "../lib/weekly-state.ts";

const SYSTEM_PATH = "/usr/bin:/bin:/usr/sbin:/sbin";
const NOT_SET = 'The schedule isn\'t in the brain yet: say "schedule my brain" to choose its times.';
const NO_CEILING = "Codex has no spend ceiling for a run: the weekly review stops at its own time and judgment budget (settings.weekly).";
const PER_JOB = (root: string) => JOB_NAMES.map((job) => labelFor(root, job));

export const scheduleInstallCommand: Command = {
  name: "schedule install",
  usage: "brain schedule install [<job>] [--at <HH:MM>[,<HH:MM>…]] [--days <day>[,<day>…]] [--agent claude|codex] [--model <id>] [--job-model <id>|same] [--max-budget-usd <n>] [--dry-run] [--json]",
  summary: "Keep a job's slot in settings.schedule and install this computer's one entry, which runs brain run-due every 15 minutes: a launchd agent on macOS, a Task Scheduler task on Windows, a printed cron line elsewhere. With no job, install from the schedule the brain holds.",
  options: { at: "string", model: "string", "job-model": "string", agent: "string", days: "string", "max-budget-usd": "string", "dry-run": "boolean" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const { args, brain } = context;
    const root = brain!.root;
    const dryRun = args.options["dry-run"] === true;
    const setting = scheduleSetting(brain!.config);
    const current = typeof setting === "object" ? setting : null;
    const scheduler = schedulerFor(context, root);

    if (args.positionals[0] === undefined) {
      if (["at", "model", "job-model", "agent", "days", "max-budget-usd"].some((option) => args.options[option] !== undefined)) {
        throw new BrainError("USAGE", "brain schedule install with no job installs the schedule kept in the brain and takes only --dry-run");
      }
      if (current === null) throw new BrainError("SCHEDULE_NOT_SET", NOT_SET);
      const withSlot = JOB_NAMES.filter((job) => isSlot(slotOf(current, job)));
      const warnings: Warning[] = [];
      const entry = withSlot.length === 0 ? null : await plan(context, withSlot, current.agent, warnings);
      for (const label of [labelFor(root, RUN_DUE), ...PER_JOB(root)]) await scheduler.preflight(label);
      const removed = await removeOld(scheduler, root, dryRun);
      let installed: Installed | null = null;
      if (entry !== null) installed = await scheduler.install(entry, dryRun, context.now);
      else if (dryRun ? await scheduler.find(labelFor(root, RUN_DUE)) : (await scheduler.remove(labelFor(root, RUN_DUE))).removed) removed.push(labelFor(root, RUN_DUE));
      if (!dryRun) await bindJobs(root, current, context.now);
      warnings.push(...(installed?.warnings ?? []));
      const objects = installed === null || entry === null ? [] : withSlot.map((job) => result(context, job, slotOf(current, job) as Slot, current, entry, installed!, dryRun, false));
      return {
        data: { installed: objects, removed, setting: current },
        warnings: dedupe(warnings),
        human: `${objects.map((item) => describe(item, dryRun)).join("")}${removed.map((label) => `${dryRun ? "Would remove" : "Removed"} ${label}\n`).join("")}` || "nothing to install\n",
      };
    }

    const job = readJob(args.positionals[0]);
    const agentOption = args.options.agent as string | undefined;
    if (agentOption !== undefined && !(AGENTS as readonly string[]).includes(agentOption)) throw new BrainError("USAGE", "--agent is claude or codex");
    const agent = (agentOption ?? current?.agent ?? "claude") as Agent;
    const modelOption = args.options.model as string | undefined;
    if (current !== null && agent !== current.agent && modelOption === undefined) {
      throw new BrainError("USAGE", `--agent ${agent} changes the agent of every job: give --model too, a full ${agent} model id`);
    }
    const model = modelOption ?? (current !== null && agent === current.agent ? current.model : undefined);
    readModel(agent, model);
    const jobModelOption = args.options["job-model"] as string | undefined;
    if (jobModelOption !== undefined && jobModelOption !== "same") readModel(agent, jobModelOption, "--job-model");
    const agentChanged = current !== null && agent !== current.agent;
    const ownModel = (name: Job): string | null => {
      if (name === job && jobModelOption !== undefined) return jobModelOption === "same" ? null : jobModelOption;
      return agentChanged ? null : ownModelOf(current, name);
    };
    const ownModelsRemoved = agentChanged ? JOB_NAMES.filter((name) => ownModelOf(current, name) !== null && !(name === job && jobModelOption !== undefined && jobModelOption !== "same")) : [];

    const budgetOption = args.options["max-budget-usd"] as string | undefined;
    if (budgetOption !== undefined) {
      if (agent === "codex") throw new BrainError("USAGE", "--max-budget-usd is for Claude Code only: codex exec has no spend ceiling");
      if (!(/^\d+(\.\d+)?$/.test(budgetOption) && Number(budgetOption) > 0)) throw new BrainError("USAGE", "--max-budget-usd needs a positive number, e.g. 3");
    }

    const entries = await localEntries(root, envOf(context), home(context));
    const stored = current === null ? entrySlot(entries, job) : slotOf(current, job);
    const base: Slot = isSlot(stored) ? stored : { at: [...JOBS[job].fallback.at], days: JOBS[job].fallback.days === null ? null : [...JOBS[job].fallback.days] as Day[] };
    const atOption = args.options.at as string | undefined;
    const daysOption = args.options.days as string | undefined;
    const slot: Slot = {
      at: atOption === undefined ? base.at : readTimes(atOption),
      days: daysOption !== undefined ? readDays(daysOption) : atOption === undefined ? base.days : null,
    };

    const next: ScheduleObject = { runner: "system", agent, model: model! };
    for (const other of JOB_NAMES) {
      if (other === job) {
        next[JOBS[job].key] = storedSlot(slot, ownModel(job));
        continue;
      }
      const otherSlot = current !== null ? slotOf(current, other) : entrySlot(entries, other) ?? "off";
      if (otherSlot !== null) next[JOBS[other].key] = otherSlot === "off" ? "off" : storedSlot(otherSlot, ownModel(other));
    }
    if (current?.pauses !== undefined) next.pauses = current.pauses;
    if (current?.token !== undefined) next.token = current.token;
    const ordered = orderObject(next);
    const config = budgetOption === undefined ? brain!.config : job === "weekly-review" ? withWeeklyBudget(brain!.config, Number(budgetOption)) : withCatchUpBudget(brain!.config, Number(budgetOption));
    validate(config, ordered);
    const warnings: Warning[] = [];
    const entry = await plan(context, JOB_NAMES.filter((name) => isSlot(slotOf(ordered, name))), agent, warnings);
    for (const label of [labelFor(root, RUN_DUE), ...PER_JOB(root)]) await scheduler.preflight(label);

    if (!dryRun) await writeConfig(root, withSchedule(config, ordered));
    const removed = await removeOld(scheduler, root, dryRun);
    const installed = await scheduler.install(entry, dryRun, context.now);
    if (!dryRun) await bindJobs(root, ordered, context.now);
    warnings.push(...installed.warnings);
    const data = { ...result(context, job, slot, ordered, entry, installed, dryRun, !dryRun), reinstalled: [] as string[], removed, own_models_removed: ownModelsRemoved };
    return { data, warnings: dedupe(warnings), human: describe(data, dryRun) + (data.cron === null ? "" : `${data.cron.join("\n")}\n`) };
  },
};

export const scheduleListCommand: Command = {
  name: "schedule list",
  usage: "brain schedule list [--json]",
  summary: "List the schedule kept in the brain and this brain's entries on this computer.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const setting = scheduleSetting(context.brain!.config);
    const scheduler = schedulerFor(context, context.brain!.root);
    if (scheduler.platform === "other") return { data: { setting, schedules: [] }, warnings: [notManaged()], human: "cron lines are yours: crontab -l\n" };
    const schedules = (await scheduler.list())
      .map(({ label, path, entry }) => isRunDue(entry)
        ? { job: entry.job, label, path, every: entry.every, agent: entry.agent, matches: entryMatches(entry, setting) }
        : { job: entry.job, label, path, times: entry.times, days: entry.days, agent: entry.agent, model: entry.model, prompt: entry.prompt, matches: entryMatches(entry, setting) })
      .sort((a, b) => a.job.localeCompare(b.job));
    return {
      data: { setting, schedules },
      human: schedules.map((item) => ("every" in item
        ? `run-due every ${item.every} minutes (${item.agent})`
        : `${item.job} at ${item.times.join(", ")}${item.days === null ? "" : ` on ${item.days.join(", ")}`} (${item.agent} ${item.model}), an old entry`) + `${item.matches === false ? ", not as the brain records it" : ""}\n`).join("") || "nothing scheduled on this computer\n",
    };
  },
};

export const scheduleRemoveCommand: Command = {
  name: "schedule remove",
  usage: "brain schedule remove <job> | --here [--json]",
  summary: "Keep one job's slot off in settings.schedule and remove the entry when no job has a slot, or, with --here, remove every entry of this brain on this computer and its saved token.",
  options: { here: "boolean" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const root = context.brain!.root;
    const here = context.args.options.here === true;
    const positional = context.args.positionals[0];
    if (here === (positional !== undefined)) throw new BrainError("USAGE", `remove takes a job (${JOB_NAMES.join(" or ")}) or --here`);
    const setting = scheduleSetting(context.brain!.config);
    const scheduler = schedulerFor(context, root);
    for (const label of [labelFor(root, RUN_DUE), ...PER_JOB(root)]) await scheduler.preflight(label);

    if (here) {
      const removed: string[] = [];
      for (const label of [...PER_JOB(root), labelFor(root, RUN_DUE)]) if ((await scheduler.remove(label)).removed) removed.push(label);
      for (const job of JOB_NAMES) await dropBound(root, job);
      const token = await storeOf(context).remove(tokenItem(root));
      return {
        data: { removed, setting, token_removed: token.removed },
        warnings: scheduler.platform === "other" ? [notManaged()] : [],
        human: `${removed.length === 0 ? "nothing scheduled on this computer\n" : removed.map((label) => `Removed ${label}\n`).join("")}${token.removed === "refused" ? "The saved sign-in couldn't be removed: run brain schedule token remove in a terminal.\n" : ""}`,
      };
    }

    const job = readJob(positional);
    let next = setting;
    if (setting !== null && typeof setting === "object") {
      next = orderObject({ ...setting, [JOBS[job].key]: "off" });
      validate(context.brain!.config, next);
      await writeConfig(root, withSchedule(context.brain!.config, next));
    }
    await dropBound(root, job);
    const old = await scheduler.remove(labelFor(root, job));
    const anySlot = typeof next === "object" && next !== null && JOB_NAMES.some((name) => isSlot(slotOf(next, name)));
    const one = anySlot ? { path: await scheduler.pathOf(labelFor(root, RUN_DUE)), removed: false } : await scheduler.remove(labelFor(root, RUN_DUE));
    const label = old.removed ? labelFor(root, job) : labelFor(root, RUN_DUE);
    return {
      data: { job, label, path: old.removed ? old.path : one.path, removed: old.removed || one.removed, setting: next },
      warnings: scheduler.platform === "other" ? [notManaged()] : [],
      human: scheduler.platform === "other" ? "cron lines are yours: crontab -e\n" : `The ${job} slot is off${one.removed ? "; the schedule's entry is removed" : ""}.\n`,
    };
  },
};

export const scheduleShowCommand: Command = {
  name: "schedule show",
  usage: "brain schedule show [--run <last | run id>] [--json]",
  summary: "Say in plain words what each scheduled job does, and the rules from My rules every run applies; with --run, what one run changed.",
  options: { run: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const wanted = context.args.options.run as string | undefined;
    if (wanted !== undefined) return showRun(context, wanted);
    const config = context.brain!.config;
    const setting = scheduleSetting(config);
    const object = typeof setting === "object" && setting !== null ? setting : null;
    const settings = isRecord(config.settings) ? config.settings : {};
    const unattended = isRecord(settings.unattended) ? settings.unattended : {};
    const values: Record<string, string> = {
      publish: settings.publish === "auto" ? "auto" : "ask",
      max_inputs: String(typeof unattended.max_inputs === "number" ? unattended.max_inputs : 10),
      catch_up_ceiling: object?.agent === "codex"
        ? "none with Codex"
        : typeof unattended.max_usd === "number"
          ? `Claude Code: ${unattended.max_usd} USD a run (--max-budget-usd)`
          : "none (Claude Code can have one: --max-budget-usd)",
      weekly_ceiling: object?.agent === "codex"
        ? "Codex: none, its time and judgment budget only"
        : object?.agent === "claude"
          ? `Claude Code: ${weeklySettings(config).max_usd} USD a run (--max-budget-usd)`
          : `Claude Code: ${weeklySettings(config).max_usd} USD a run (--max-budget-usd); Codex: none, its time and judgment budget only`,
    };
    const jobs = JOB_NAMES.map((job) => {
      const slot = setting === "off" ? "off" : slotOf(setting, job);
      const fill = (text: string) => text.replace(/\{(\w+)\}/g, (_, key: string) => (key === "slot" ? slotWords(slot) : values[key] ?? `{${key}}`));
      const words = JOB_TABLE[job].words;
      const list = JOB_TABLE[job].writeList;
      return {
        job,
        slot: isSlot(slot) ? { at: slot.at, days: slot.days } : "off",
        when: fill(words.when), reads: fill(words.reads), writes: fill(words.writes), writes_elsewhere: fill(words.writes_elsewhere),
        never: fill(words.never), ceiling: fill(words.ceiling), off: fill(words.off),
        write_list: [...list.folders, ...list.files, ...(list.agentsStructure ? ["AGENTS.md (its structure block)"] : []), ...list.brainJson.map(([top, keys]) => `brain.json ${top}[].${keys.join("|")}`)],
        model: object === null ? null : jobModel(object, job),
        own_model: ownModelOf(setting, job) !== null,
        cost: jobCost(job, object === null ? null : jobModel(object, job), runsPerMonth(isSlot(slot) ? slot : null)),
      };
    });
    const rules = await readMyRules(context.brain!.root);
    const paused = pauseNow(pausesOf(config), context.now);
    const human = [
      ...jobs.flatMap((item) => [
        `${item.job === "catch-up" ? "Daily catch-up" : "Weekly review"}: ${item.when}`,
        `  Reads: ${item.reads}`,
        `  May write, in the brain: ${item.writes}`,
        `  May write, elsewhere: ${item.writes_elsewhere}`,
        `  Never: ${item.never}`,
        `  Spending ceiling: ${item.ceiling}`,
        ...(item.model === null ? [] : [`  Model: ${item.model}${item.own_model ? " (this job's own)" : ""}; cost: ${item.cost.per_run_usd === null ? "not measured yet" : `about ${item.cost.per_run_usd} USD a run${item.cost.per_month_usd === null ? "" : `, ${item.cost.per_month_usd} USD in 30 days`}`}`]),
        `  To turn it off: ${item.off}`,
      ]),
      ...(rules.length === 0 ? [] : ["These rules from My rules apply to every run:", ...rules.map((rule) => `  - ${rule}`)]),
      ...(paused === null ? [] : [`Paused ${paused.until === null ? "until you resume" : `until ${paused.until}`}.`]),
    ];
    const plan = object?.token !== undefined ? "subscription" : "unknown";
    return { data: { jobs, rules, paused, plan }, human: `${human.join("\n")}\n` };
  },
};

async function showRun(context: CommandContext, wanted: string) {
  if (wanted.trim() === "") throw new BrainError("USAGE", "--run takes last or a run id");
  const { changes, unreadable } = await runChanges(context.brain!.root, wanted, context.now);
  const warnings: Warning[] = unreadable
    ? [{ code: "RUN_CHANGES_UNREADABLE", message: "Git couldn't be read, so what the run committed isn't known: this is not a run that changed nothing" }]
    : [];
  return { data: changes, warnings, human: `${runChangesLines(changes).join("\n")}\n` };
}

export const schedulePauseCommand: Command = {
  name: "schedule pause",
  usage: "brain schedule pause [--until <YYYY-MM-DD>] [--json]",
  summary: "Pause every scheduled run of this brain, on every computer once it has the commit, until a day or until resume.",
  options: { until: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const object = requireObject(context);
    const untilOption = context.args.options.until as string | undefined;
    let until: string | null = null;
    if (untilOption !== undefined) {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(untilOption);
      const day = match === null ? null : new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
      if (day === null || Number.isNaN(day.getTime()) || day.getMonth() !== Number(match![2]) - 1) throw new BrainError("USAGE", "--until needs a date, YYYY-MM-DD");
      const today = new Date(context.now.getFullYear(), context.now.getMonth(), context.now.getDate());
      if (day.getTime() < today.getTime()) throw new BrainError("USAGE", "--until is today or later");
      until = formatTimestamp(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1));
    }
    const pauses = keptPauses(object.pauses ?? [], context.now);
    const last = pauses.at(-1);
    if (last !== undefined && (last.until === null || Date.parse(last.until) > context.now.getTime())) last.until = until;
    else pauses.push({ since: formatTimestamp(context.now), until });
    const next = orderObject({ ...object, pauses });
    validate(context.brain!.config, next);
    await writeConfig(context.brain!.root, withSchedule(context.brain!.config, next));
    const paused = pauseNow(pauses, context.now);
    return { data: { pauses, paused }, human: `Scheduled runs are paused ${until === null ? "until you resume them" : `until ${untilOption}`}.\n` };
  },
};

export const scheduleResumeCommand: Command = {
  name: "schedule resume",
  usage: "brain schedule resume [--json]",
  summary: "End the pause: the slots inside it are never caught up.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const object = requireObject(context);
    const pauses = keptPauses(object.pauses ?? [], context.now);
    const last = pauses.at(-1);
    const resumed = last !== undefined && (last.until === null || Date.parse(last.until) > context.now.getTime());
    if (resumed) last!.until = formatTimestamp(context.now);
    if (resumed || pauses.length !== (object.pauses ?? []).length) {
      const next = orderObject({ ...object, pauses });
      if (pauses.length === 0) delete next.pauses;
      validate(context.brain!.config, next);
      await writeConfig(context.brain!.root, withSchedule(context.brain!.config, next));
    }
    return { data: { pauses, paused: null, resumed }, human: resumed ? "Scheduled runs are on again.\n" : "Scheduled runs weren't paused.\n" };
  },
};

export const scheduleDismissCommand: Command = {
  name: "schedule dismiss",
  usage: "brain schedule dismiss <job> [--json]",
  summary: "Skip a job's missed slots so far, on this computer: they are no longer shown or caught up.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const job = readJob(context.args.positionals[0]);
    const dismissed = formatTimestamp(context.now);
    await updateRunLog(context.brain!.root, job, (log) => ({ ...log, dismissed_to: dismissed }));
    return { data: { job, dismissed_to: dismissed }, human: `Skipped the ${job}'s missed runs.\n` };
  },
};

const WHY_NOT_A_TOKEN: Record<TokenProblem, string> = {
  empty: "nothing was pasted",
  characters: "it has spaces or characters a token never has",
  "api-key": "it is an API key, which is something else",
  "too-short": "it is too short. Your computer's password isn't what is asked for",
};

export const scheduleTokenSetCommand: Command = {
  name: "schedule token set",
  usage: "brain schedule token set",
  summary: "In a terminal of your own: save the token from claude setup-token in this computer's secure store, for scheduled Claude Code runs. Running it again replaces it.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const root = context.brain!.root;
    const object = requireObject(context);
    if (object.agent !== "claude") throw new BrainError("USAGE", "The token is for scheduled Claude Code runs; with Codex, run codex login");
    const store = storeOf(context);
    if (!store.available) throw new BrainError("SECRET_STORE_UNAVAILABLE", "This system has no secure store the brain uses (the Keychain on macOS, the Credential Manager on Windows): scheduled runs use your agent's own sign-in");
    const terminal = context.environment.terminal ?? (process.stdin.isTTY === true && process.stdout.isTTY === true);
    if (!terminal) throw new BrainError("NOT_A_TERMINAL", "Run brain schedule token set in a terminal of your own, not through an agent: you paste the token there, and it never passes through the session");
    let pasted: PromptResult;
    try {
      pasted = await store.prompt(tokenItem(root));
    } catch (error) {
      throw new BrainError("SECRET_STORE_UNAVAILABLE", error instanceof SignInUnconfirmed ? error.message : `The token wasn't saved: ${error instanceof Error ? error.message : String(error)}`);
    }
    const copyLeft = pasted.copyLeft === null ? null : copyLeftMessage(pasted.copyLeft);
    if (pasted.problem !== null) {
      throw new BrainError("INPUT_INVALID", `That isn't a Claude Code sign-in token: ${WHY_NOT_A_TOKEN[pasted.problem as TokenProblem]}. Nothing was saved, and a sign-in you saved before is still the one in use. Run claude setup-token, copy all of the token it prints, then run brain schedule token set again${copyLeft === null ? "" : `. ${copyLeft}`}`, { reason: pasted.problem });
    }
    const next = orderObject({ ...object, token: TOKEN_NAME });
    validate(context.brain!.config, next);
    await writeConfig(root, withSchedule(context.brain!.config, next));
    return { data: { name: TOKEN_NAME, state: "saved", setting: next }, warnings: copyLeft === null ? [] : [{ code: "SIGN_IN_COPY_LEFT", message: copyLeft }], human: "Saved. Scheduled Claude Code runs on this computer now sign in with it.\n" };
  },
};

export const scheduleTokenRemoveCommand: Command = {
  name: "schedule token remove",
  usage: "brain schedule token remove [--json]",
  summary: "Delete this computer's saved token for scheduled Claude Code runs, and stop using one.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const root = context.brain!.root;
    const result = await storeOf(context).remove(tokenItem(root));
    if (result.removed === "refused") throw new BrainError("SECRET_STORE_UNAVAILABLE", `The secure store refused to delete the token: ${result.message}`);
    const setting = scheduleSetting(context.brain!.config);
    if (typeof setting === "object" && setting !== null && setting.token !== undefined) {
      const next = orderObject({ ...setting });
      delete next.token;
      validate(context.brain!.config, next);
      await writeConfig(root, withSchedule(context.brain!.config, next));
    }
    return { data: { name: TOKEN_NAME, removed: result.removed }, human: result.removed ? "Removed the saved token.\n" : "No token was saved on this computer.\n" };
  },
};

const SIGN_IN_INTRO = (store: string) => `This signs your scheduled runs in to Claude Code for a year. Your browser opens: approve access there. There is nothing to copy: the brain keeps the token in the ${store} on this computer.\n`;
const NOT_READ = "The token couldn't be read from what claude setup-token printed. Copy the token it printed above, then paste it here.\n";
const NOT_WHOLE = "The token claude setup-token printed couldn't be read whole, so nothing was saved and it is hidden above. In another terminal, run claude setup-token, copy all of the token it prints, then paste it here.\n";
const NOT_FINISHED = "claude setup-token didn't finish, so nothing was saved. A sign-in you saved before is still the one in use. Run brain schedule sign-in again when you are ready.";
const FLUSH_MS = 300;

export const scheduleSignInCommand: Command = {
  name: "schedule sign-in",
  usage: "brain schedule sign-in [--json]",
  summary: "In a terminal of your own: run claude setup-token, take the token from what it prints and keep it in this computer's secure store, for scheduled Claude Code runs. One command, nothing to copy.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const root = context.brain!.root;
    const object = requireObject(context);
    if (object.agent !== "claude") throw new BrainError("USAGE", "The sign-in is for scheduled Claude Code runs; with Codex, run codex login");
    const store = storeOf(context);
    if (!store.available) throw new BrainError("SECRET_STORE_UNAVAILABLE", "This system has no secure store the brain uses (the Keychain on macOS, the Credential Manager on Windows): scheduled runs use your agent's own sign-in");
    const terminal = context.environment.terminal ?? (process.stdin.isTTY === true && process.stdout.isTTY === true);
    if (!terminal) throw new BrainError("NOT_A_TERMINAL", "Run brain schedule sign-in in a terminal of your own, not through an agent: the token never passes through the session");
    const env = envOf(context);
    const platform = platformOf(env);
    const claude = await which(agentNames("claude", platform === "win32"), env.PATH);
    if (claude === null) throw new BrainError("AGENT_NOT_FOUND", "No claude on PATH: install Claude Code, then run brain schedule sign-in again");
    const screen = context.environment.terminalOutput ?? process.stderr;
    screen.write(SIGN_IN_INTRO(platform === "win32" ? "Credential Manager" : "Keychain"));

    const output = new SetupTokenOutput();
    const errors = new SetupTokenOutput();
    const flush = () => { show(output.flush()); show(errors.flush()); };
    let timer: NodeJS.Timeout | null = null;
    const show = (text: string) => { if (text !== "") screen.write(text); };
    let code: number | null;
    try {
      code = await (context.environment.setupToken ?? systemSetupToken(platform)).run(claude, env, (chunk, from) => {
        show((from === "errors" ? errors : output).push(chunk));
        if (timer !== null) clearTimeout(timer);
        timer = setTimeout(flush, FLUSH_MS);
      });
    } catch {
      code = null;
    } finally {
      if (timer !== null) clearTimeout(timer);
      flush();
    }
    if (code !== 0) throw new BrainError("SIGN_IN_NOT_FINISHED", NOT_FINISHED);

    const item = tokenItem(root);
    let token = output.token() ?? errors.token();
    if (token === null || store.save === undefined) {
      screen.write(output.hid() || errors.hid() ? NOT_WHOLE : NOT_READ);
      return savedFromPaste(context, object, store, "pasted");
    }
    try {
      await store.save(item, token);
    } catch (error) {
      throw new BrainError("SECRET_STORE_UNAVAILABLE", error instanceof SignInUnconfirmed ? error.message : `The token wasn't saved: ${error instanceof Error ? error.message : String(error)}. A sign-in you saved before is still the one in use`);
    } finally {
      token = null;
    }
    return savedToken(context, object, "output", null);
  },
};

async function savedFromPaste(context: CommandContext, object: ScheduleObject, store: SecureStore, read: "pasted" | null) {
  let pasted: PromptResult;
  try {
    pasted = await store.prompt(tokenItem(context.brain!.root));
  } catch (error) {
    throw new BrainError("SECRET_STORE_UNAVAILABLE", error instanceof SignInUnconfirmed ? error.message : `The token wasn't saved: ${error instanceof Error ? error.message : String(error)}`);
  }
  const copyLeft = pasted.copyLeft === null ? null : copyLeftMessage(pasted.copyLeft);
  if (pasted.problem !== null) {
    throw new BrainError("INPUT_INVALID", `That isn't a Claude Code sign-in token: ${WHY_NOT_A_TOKEN[pasted.problem as TokenProblem]}. Nothing was saved, and a sign-in you saved before is still the one in use. Run claude setup-token, copy all of the token it prints, then run brain schedule token set again${copyLeft === null ? "" : `. ${copyLeft}`}`, { reason: pasted.problem });
  }
  return savedToken(context, object, read, copyLeft);
}

async function savedToken(context: CommandContext, object: ScheduleObject, read: "output" | "pasted" | null, copyLeft: string | null) {
  const next = orderObject({ ...object, token: TOKEN_NAME });
  validate(context.brain!.config, next);
  await writeConfig(context.brain!.root, withSchedule(context.brain!.config, next));
  const signIn = read !== null;
  return {
    data: { name: TOKEN_NAME, state: "saved", setting: next, ...(signIn ? { read } : {}) },
    warnings: copyLeft === null ? [] : [{ code: "SIGN_IN_COPY_LEFT", message: copyLeft }],
    human: `Saved. Scheduled Claude Code runs on this computer now sign in with it.${signIn ? ' Back in your chat, say "test my schedule".' : ""}\n`,
  };
}

function systemSetupToken(platform: "darwin" | "win32" | "other"): SetupTokenProcess {
  return {
    run(claude, env, output) {
      return new Promise((resolvePromise, reject) => {
        const child = platform === "darwin"
          ? spawn("/usr/bin/script", ["-q", "/dev/null", "/bin/sh", "-c", 'stty cols 1000 2>/dev/null; exec "$0" setup-token', claude], { env, stdio: ["inherit", "pipe", "pipe"] })
          : platform === "win32" && /\.(cmd|bat)$/i.test(claude)
            ? spawn(env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `""${claude}" setup-token"`], { env, stdio: ["inherit", "pipe", "pipe"], windowsVerbatimArguments: true })
            : spawn(claude, ["setup-token"], { env, stdio: ["inherit", "pipe", "pipe"] });
        child.stdout!.setEncoding("utf8");
        child.stdout!.on("data", (chunk: string) => output(chunk, "output"));
        child.stderr!.setEncoding("utf8");
        child.stderr!.on("data", (chunk: string) => output(chunk, "errors"));
        child.on("error", reject);
        child.on("close", (code) => resolvePromise(code));
      });
    },
  };
}

export const scheduleTestCommand: Command = {
  name: "schedule test",
  usage: "brain schedule test [--result] [--json]",
  summary: "Start the brain's agent the way the schedule does, through the computer's scheduler, and say whether it signs in, has its tools, reaches Notion and reaches the backup. It changes nothing. With --result, read the last test's answer.",
  options: { result: "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const root = context.brain!.root;
    const env = envOf(context);
    const object = requireObject(context);
    if (!JOB_NAMES.some((job) => isSlot(slotOf(object, job)))) throw new BrainError("SCHEDULE_NOT_SET", NOT_SET);
    const answer = (result: TestResult, warnings: Warning[] = []) => ({ data: result, warnings, human: `${testLines(result).join("\n")}\n` });
    if (context.args.options.result === true) return answer((await readResult(home(context), root)) ?? emptyResult({ id: "", asked: "" }, "scheduler", "none"));

    const request = { id: newTestId(), asked: formatTimestamp(context.now) };
    const platform = platformOf(env);
    const emulated = env.UB_LAUNCH_AGENTS_DIR !== undefined || env.UB_WINDOWS_TASKS_DIR !== undefined;
    if (platform === "other" || emulated) {
      const result = await runScheduleTest({
        root, config: context.brain!.config, setting: object, env, request, context: "direct", clock: () => context.now, output: { write: () => undefined },
        executable: await which(agentNames(object.agent, platform === "win32"), env.PATH), store: storeOf(context),
        ...(context.environment.agentProcess === undefined ? {} : { process: context.environment.agentProcess }),
        ...(context.environment.hostname === undefined ? {} : { host: context.environment.hostname }),
      });
      return answer(result, [{ code: "TEST_NOT_THROUGH_SCHEDULER", message: "This test ran from here, not through your computer's scheduler: it shows the sign-in, the tools, Notion and the backup, not that the scheduler starts it." }]);
    }

    const scheduler = schedulerFor(context, root);
    const label = labelFor(root, RUN_DUE);
    if (!(await scheduler.find(label))) throw new BrainError("SCHEDULE_NOT_INSTALLED", 'The schedule isn\'t installed on this computer yet: say "schedule my brain".');
    await writeRequest(home(context), root, request);
    try {
      await scheduler.fire(label);
    } catch (error) {
      await dropRequest(home(context), root);
      const refused = emptyResult(request, "scheduler", "not-started", "not-started");
      refused.checks["sign-in"].says = messageOf(error);
      return answer(refused);
    }
    const waitMs = Number(env.UB_SCHEDULE_TEST_WAIT_MS ?? TEST_WAIT_MS);
    const deadline = Date.now() + (Number.isFinite(waitMs) && waitMs >= 0 ? waitMs : TEST_WAIT_MS);
    for (;;) {
      const result = await readResult(home(context), root);
      if (result !== null && result.id === request.id) return answer(result);
      if (Date.now() >= deadline) break;
      await sleep(Math.min(TEST_POLL_MS, Math.max(0, deadline - Date.now())));
    }
    return answer(emptyResult(request, "scheduler", "waiting", "waiting"));
  },
};

export const SCHEDULE_COMMANDS: readonly Command[] = [
  scheduleInstallCommand, scheduleListCommand, scheduleRemoveCommand, scheduleShowCommand, schedulePauseCommand, scheduleResumeCommand, scheduleDismissCommand,
  scheduleTokenSetCommand, scheduleTokenRemoveCommand, scheduleSignInCommand, scheduleTestCommand,
];

interface EntryPlan {
  label: string;
  entry: RunDueEntry;
  command: string[];
  path: string[];
  trust: FolderTrust | null;
}

function isSlot(value: Slot | "off" | null): value is Slot {
  return value !== null && value !== "off";
}

function slotWords(slot: Slot | "off" | null): string {
  if (!isSlot(slot)) return "off";
  const days = slot.days === null ? "every day" : `on ${slot.days.map((day) => day[0]!.toUpperCase() + day.slice(1)).join(", ")}`;
  return `${days} at ${slot.at.join(", ")}`;
}

async function plan(context: CommandContext, jobs: readonly Job[], agent: Agent, warnings: Warning[]): Promise<EntryPlan> {
  const root = context.brain!.root;
  const env = envOf(context);
  for (const job of jobs) {
    if (!(await exists(join(root, ".claude", "skills", JOBS[job].skill, "SKILL.md")))) {
      throw new BrainError("SKILL_MISSING", `This brain has no ${JOBS[job].skill} skill for the ${job} job; run brain upgrade with a version that ships it`);
    }
  }
  const windows = platformOf(env) === "win32";
  const executable = await which(agentNames(agent, windows), env.PATH);
  if (executable === null) {
    throw new BrainError("AGENT_NOT_FOUND", `No ${agent} on PATH: install ${agentLabel(agent)}, then schedule again`);
  }
  if (agent === "codex" && (await workTreeTop(root)) === null) {
    throw new BrainError("BRAIN_NOT_GIT", `${root} is not a Git working tree, and codex exec runs only inside one`);
  }
  const brainBin = await which(windows ? ["brain.cmd", "brain.exe"] : ["brain"], env.PATH);
  if (brainBin === null) throw new BrainError("BRAIN_CLI_NOT_FOUND", "Install the brain command first: npm install -g ultimate-brain.");
  const trust = agent === "claude" ? await folderTrust(root, env, home(context), windows) : null;
  if (trust === "not-trusted") warnings.push({ code: "FOLDER_TRUST", message: `Open Claude Code in ${root} once and accept the trust dialog, or the scheduled run can't use the brain's allow rules.` });
  if (trust === "unknown") warnings.push({ code: "FOLDER_TRUST", message: `It couldn't be checked whether Claude Code trusts ${root}: open Claude Code there once and accept the trust dialog if it asks, or the scheduled run can't use the brain's allow rules.` });
  if (agent === "codex" && jobs.includes("weekly-review")) warnings.push({ code: "NO_SPEND_CEILING", message: NO_CEILING });
  const path = unique([dirname(brainBin), dirname(process.execPath), dirname(executable)]);
  const entry: RunDueEntry = { brain: root, job: RUN_DUE, every: RUN_DUE_EVERY, agent };
  return { label: labelFor(root, RUN_DUE), entry, command: [brainBin, "run-due", "--brain", root], path, trust };
}

function result(context: CommandContext, job: Job, slot: Slot, setting: ScheduleObject, entry: EntryPlan, installed: Installed, dryRun: boolean, settingWritten: boolean) {
  return {
    job, label: entry.label, platform: rawPlatform(envOf(context)), path: installed.path,
    times: slot.at, days: slot.days, agent: setting.agent, model: jobModel(setting, job), prompt: JOBS[job].prompt, command: entry.command, trust: entry.trust,
    setting, setting_written: settingWritten, written: installed.written, replaced: installed.replaced, loaded: installed.loaded, cron: installed.cron, dry_run: dryRun,
  };
}

async function removeOld(scheduler: Scheduler, root: string, dryRun: boolean): Promise<string[]> {
  const removed: string[] = [];
  for (const label of PER_JOB(root)) {
    if (dryRun ? await scheduler.find(label) : (await scheduler.remove(label)).removed) removed.push(label);
  }
  return removed;
}

async function bindJobs(root: string, setting: ScheduleObject, now: Date): Promise<void> {
  for (const job of JOB_NAMES) {
    const slot = slotOf(setting, job);
    const log = await readRunLog(root, job);
    if (!isSlot(slot)) {
      if (log.bound !== null) await writeRunLog(root, { ...log, bound: null });
      continue;
    }
    if (log.bound !== null && JSON.stringify(log.bound.slot) === JSON.stringify(slot)) continue;
    await writeRunLog(root, { ...log, bound: { since: formatTimestamp(now), slot } });
  }
  await ensureIgnored(root, RUNS_IGNORE);
}

async function dropBound(root: string, job: Job): Promise<void> {
  const log = await readRunLog(root, job);
  if (log.bound !== null) await writeRunLog(root, { ...log, bound: null });
}

export async function ensureIgnored(root: string, line: string): Promise<void> {
  let text: string | null = null;
  try {
    text = await readFile(join(root, ".gitignore"), "utf8");
  } catch {
    text = null;
  }
  if (text !== null && text.split(/\r?\n/).some((entry) => entry.trim() === line)) return;
  await atomicWriteFile(root, ".gitignore", text === null ? `${line}\n` : `${text}${text === "" || text.endsWith("\n") ? "" : "\n"}${line}\n`);
}

function keptPauses(pauses: readonly Pause[], now: Date): Pause[] {
  return pauses.filter((pause) => pause.until === null || now.getTime() - Date.parse(pause.until) <= LOOKBACK_DAYS * 86_400_000).map((pause) => ({ ...pause }));
}

function requireObject(context: CommandContext): ScheduleObject {
  const setting = scheduleSetting(context.brain!.config);
  if (typeof setting !== "object" || setting === null) throw new BrainError("SCHEDULE_NOT_SET", NOT_SET);
  return setting;
}

function storeOf(context: CommandContext): SecureStore {
  return context.environment.secureStore ?? systemStore(platformOf(envOf(context)), envOf(context));
}

function describe(result: { job: string; times: string[]; days: string[] | null }, dryRun: boolean): string {
  return `${dryRun ? "Would schedule" : "Scheduled"} ${result.job} at ${result.times.join(", ")}${result.days === null ? "" : ` on ${result.days.join(", ")}`}\n`;
}

interface Installed {
  path: string | null;
  written: boolean;
  replaced: boolean;
  loaded: boolean;
  cron: string[] | null;
  warnings: Warning[];
}

interface Scheduler {
  platform: "darwin" | "win32" | "other";
  preflight(label: string): Promise<void>;
  install(plan: EntryPlan, dryRun: boolean, now: Date): Promise<Installed>;
  find(label: string): Promise<boolean>;
  pathOf(label: string): Promise<string | null>;
  remove(label: string): Promise<{ path: string | null; removed: boolean }>;
  list(): Promise<Array<{ label: string; path: string; entry: AnyEntry }>>;
  fire(label: string): Promise<void>;
}

function schedulerFor(context: CommandContext, root: string): Scheduler {
  switch (platformOf(envOf(context))) {
    case "darwin": return launchd(context, root);
    case "win32": return taskScheduler(context, root);
    default: return cron(root);
  }
}

function launchd(context: CommandContext, root: string): Scheduler {
  const env = envOf(context);
  const agents = launchAgentsDir(env, home(context));
  const logs = join(home(context), "Library", "Logs", "ultimate-brain");
  const unloaded = env.UB_LAUNCH_AGENTS_DIR !== undefined && env.UB_LAUNCHCTL === undefined;
  const runner = processOf(context.environment);
  const uid = `gui/${process.getuid?.() ?? 0}`;
  const fileOf = (label: string) => join(agents, `${label}.plist`);
  return {
    platform: "darwin",
    async preflight(label) {
      await refuseInside(root, agents);
      await refuseInside(root, logs);
      await refuseLink(fileOf(label));
    },
    async install(item, dryRun) {
      const file = fileOf(item.label);
      const replaced = await exists(file);
      const warnings: Warning[] = [];
      let loaded = false;
      if (!dryRun) {
        await mkdir(agents, { recursive: true });
        if (!unloaded) await mkdir(logs, { recursive: true });
        const path = unique([...item.path, ...SYSTEM_PATH.split(":")]).join(":");
        await writeFile(file, plist(item, path, join(logs, `${item.label}.log`)));
        if (!unloaded) {
          await runner.launchctl(["bootout", `${uid}/${item.label}`]).catch(() => undefined);
          try {
            await runner.launchctl(["bootstrap", uid, file]);
            loaded = true;
          } catch (error) {
            warnings.push({ code: "SCHEDULE_NOT_LOADED", message: `launchctl bootstrap failed: ${messageOf(error)}` });
          }
        }
      }
      return { path: file, written: !dryRun, replaced, loaded, cron: null, warnings };
    },
    find: (label) => exists(fileOf(label)),
    pathOf: async (label) => fileOf(label),
    fire: (label) => runner.launchctl(["kickstart", `${uid}/${label}`]),
    async remove(label) {
      const file = fileOf(label);
      if (!(await exists(file))) return { path: file, removed: false };
      if (!unloaded) await runner.launchctl(["bootout", `${uid}/${label}`]).catch(() => undefined);
      await rm(file);
      return { path: file, removed: true };
    },
    list: () => localEntries(root, env, home(context)),
  };
}

function taskScheduler(context: CommandContext, root: string): Scheduler {
  const env = envOf(context);
  const tasks = windowsTasksDir(env, home(context));
  const logs = join(localAppData(env, home(context)), "ultimate-brain", "logs");
  const testing = env.UB_WINDOWS_TASKS_DIR !== undefined;
  const runner = processOf(context.environment);
  const copyOf = (label: string) => join(tasks, `${label}.xml`);
  return {
    platform: "win32",
    async preflight(label) {
      await refuseInside(root, tasks);
      await refuseInside(root, logs);
      await refuseLink(copyOf(label));
    },
    async install(item, dryRun, now) {
      const copy = copyOf(item.label);
      const task = taskXml(item, env, join(logs, `${item.label}.log`), now);
      if (dryRun) return { path: copy, written: false, replaced: await exists(copy), loaded: false, cron: null, warnings: [] };
      if (testing) {
        const replaced = await exists(copy);
        await mkdir(tasks, { recursive: true });
        await writeFile(copy, task);
        return { path: copy, written: true, replaced, loaded: false, cron: null, warnings: [] };
      }
      await mkdir(logs, { recursive: true });
      let output: string;
      try {
        output = await runner.powershell([
          "$ErrorActionPreference = 'Stop'",
          `$existed = $null -ne (Get-ScheduledTask -TaskPath '\\' -TaskName ${psQuote(item.label)} -ErrorAction SilentlyContinue)`,
          `Register-ScheduledTask -TaskName ${psQuote(item.label)} -Xml ${psQuote(task)} -Force | Out-Null`,
          "if ($existed) { 'replaced' } else { 'created' }",
        ].join("\n"));
      } catch (error) {
        return { path: copy, written: false, replaced: false, loaded: false, cron: null, warnings: [{ code: "SCHEDULE_NOT_LOADED", message: `Register-ScheduledTask failed: ${messageOf(error)}` }] };
      }
      await mkdir(tasks, { recursive: true });
      await writeFile(copy, task);
      return { path: copy, written: true, replaced: output.trim().split(/\r?\n/).includes("replaced"), loaded: true, cron: null, warnings: [] };
    },
    find: (label) => exists(copyOf(label)),
    pathOf: async (label) => copyOf(label),
    fire: async (label) => {
      await runner.powershell(["$ErrorActionPreference = 'Stop'", `Start-ScheduledTask -TaskPath '\\' -TaskName ${psQuote(label)}`].join("\n"));
    },
    async remove(label) {
      const copy = copyOf(label);
      const hadCopy = await exists(copy);
      let unregistered = false;
      if (!testing) {
        const output = await runner.powershell([
          `$task = Get-ScheduledTask -TaskPath '\\' -TaskName ${psQuote(label)} -ErrorAction SilentlyContinue`,
          `if ($null -ne $task) { Unregister-ScheduledTask -TaskPath '\\' -TaskName ${psQuote(label)} -Confirm:$false; 'removed' }`,
        ].join("\n")).catch(() => "");
        unregistered = output.trim().split(/\r?\n/).includes("removed");
      }
      if (hadCopy) await rm(copy);
      return { path: copy, removed: hadCopy || unregistered };
    },
    async list() {
      if (testing) return localEntries(root, env, home(context));
      const output = await runner.powershell([
        `$tasks = @(Get-ScheduledTask -TaskPath '\\' -TaskName ${psQuote(`${labelFor(root, "")}*`)} -ErrorAction SilentlyContinue)`,
        "ConvertTo-Json -Compress -InputObject @($tasks | ForEach-Object { [pscustomobject]@{ name = $_.TaskName; description = $_.Description } })",
      ].join("\n")).catch(() => "[]");
      let parsed: unknown;
      try {
        parsed = JSON.parse(output.trim() || "[]");
      } catch {
        parsed = [];
      }
      const out = [];
      for (const task of Array.isArray(parsed) ? parsed : [parsed]) {
        if (task === null || typeof task !== "object") continue;
        const { name, description } = task as { name?: unknown; description?: unknown };
        if (typeof name !== "string" || typeof description !== "string" || !description.startsWith("ultimate-brain:")) continue;
        const entry = entryOfJson(description.slice("ultimate-brain:".length));
        if (entry !== null) out.push({ label: name, path: copyOf(name), entry });
      }
      return out;
    },
  };
}

function cron(root: string): Scheduler {
  return {
    platform: "other",
    async preflight() {},
    async install(item) {
      const log = `$HOME/.ultimate-brain/logs/${item.label}.log`;
      const path = unique([...item.path, ...SYSTEM_PATH.split(":")]).join(":");
      const line = `*/${RUN_DUE_EVERY} * * * * mkdir -p "$HOME/.ultimate-brain/logs" && cd ${shellQuote(root)} && PATH=${shellQuote(path)} ${item.command.map(shellQuote).join(" ")} >> "${log}" 2>&1`;
      return { path: null, written: false, replaced: false, loaded: false, cron: [line], warnings: [] };
    },
    find: async () => false,
    pathOf: async () => null,
    fire: async () => { throw new Error("cron lines are yours"); },
    remove: async () => ({ path: null, removed: false }),
    list: async () => [],
  };
}

function plist(item: EntryPlan, path: string, log: string): string {
  const string = (value: string) => `<string>${xml(value)}</string>`;
  const pairs: Array<readonly [string, string]> = [
    ["Label", string(item.label)],
    ["ProgramArguments", `<array>\n${item.command.map((part) => `    ${string(part)}\n`).join("")}  </array>`],
    ["WorkingDirectory", string(item.entry.brain)],
    ["EnvironmentVariables", `<dict>\n    <key>PATH</key>\n    ${string(path)}\n  </dict>`],
    ["StartInterval", `<integer>${RUN_DUE_EVERY * 60}</integer>`],
    ["StandardOutPath", string(log)],
    ["StandardErrorPath", string(log)],
    ["RunAtLoad", "<false/>"],
    ["ultimate-brain", string(entryJson(item.entry))],
  ];
  const body = `<dict>\n${pairs.map(([key, value]) => `  <key>${xml(key)}</key>\n  ${value}\n`).join("")}</dict>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${body}\n</plist>\n`;
}

export function nextQuarterHour(now: Date): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), Math.floor(now.getMinutes() / 15) * 15 + 15);
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}:00`;
}

function taskXml(item: EntryPlan, env: NodeJS.ProcessEnv, log: string, now: Date): string {
  const path = `${item.path.join(";")};%PATH%`;
  const run = `"${item.command[0]}" ${item.command.slice(1).map((part) => `"${part}"`).join(" ")}`;
  const args = `/d /s /c "set "PATH=${path}" && ${run} >> "${log}" 2>&1"`;
  return [
    '<?xml version="1.0" encoding="UTF-16"?>',
    '<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">',
    "  <RegistrationInfo>",
    `    <Description>ultimate-brain:${xml(entryJson(item.entry))}</Description>`,
    "  </RegistrationInfo>",
    "  <Triggers>",
    "    <TimeTrigger>",
    `      <StartBoundary>${nextQuarterHour(now)}</StartBoundary>`,
    "      <Enabled>true</Enabled>",
    "      <Repetition>",
    `        <Interval>PT${RUN_DUE_EVERY}M</Interval>`,
    "      </Repetition>",
    "    </TimeTrigger>",
    "  </Triggers>",
    "  <Principals>",
    '    <Principal id="Author">',
    `      <UserId>${xml(userId(env))}</UserId>`,
    "      <LogonType>InteractiveToken</LogonType>",
    "      <RunLevel>LeastPrivilege</RunLevel>",
    "    </Principal>",
    "  </Principals>",
    "  <Settings>",
    "    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>",
    "    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>",
    "    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>",
    "    <StartWhenAvailable>true</StartWhenAvailable>",
    "    <Enabled>true</Enabled>",
    "    <WakeToRun>false</WakeToRun>",
    "    <ExecutionTimeLimit>PT2H30M</ExecutionTimeLimit>",
    "  </Settings>",
    '  <Actions Context="Author">',
    "    <Exec>",
    "      <Command>%SystemRoot%\\System32\\cmd.exe</Command>",
    `      <Arguments>${xml(args)}</Arguments>`,
    `      <WorkingDirectory>${xml(item.entry.brain)}</WorkingDirectory>`,
    "    </Exec>",
    "  </Actions>",
    "</Task>",
    "",
  ].join("\n");
}

function userId(env: NodeJS.ProcessEnv): string {
  const name = env.USERNAME ?? userInfo().username;
  return env.USERDOMAIN === undefined || env.USERDOMAIN === "" ? name : `${env.USERDOMAIN}\\${name}`;
}

function orderObject(value: ScheduleObject): ScheduleObject {
  const out: ScheduleObject = { runner: value.runner ?? "system", agent: value.agent, model: value.model };
  if (value.catch_up !== undefined) out.catch_up = value.catch_up;
  if (value.weekly_review !== undefined) out.weekly_review = value.weekly_review;
  if (value.pauses !== undefined) out.pauses = value.pauses;
  if (value.token !== undefined) out.token = value.token;
  return out;
}

function withSchedule(config: Record<string, unknown>, schedule: ScheduleObject): Record<string, unknown> {
  const settings = isRecord(config.settings) ? config.settings : {};
  return { ...config, settings: { ...settings, schedule } };
}

function withCatchUpBudget(config: Record<string, unknown>, budget: number): Record<string, unknown> {
  const settings = isRecord(config.settings) ? config.settings : {};
  const unattended = isRecord(settings.unattended) ? settings.unattended : {};
  return { ...config, settings: { ...settings, unattended: { ...unattended, max_usd: budget } } };
}

function withWeeklyBudget(config: Record<string, unknown>, budget: number): Record<string, unknown> {
  const settings = isRecord(config.settings) ? config.settings : {};
  const weekly = isRecord(settings.weekly) ? settings.weekly : {};
  return { ...config, settings: { ...settings, weekly: { ...weekly, max_usd: budget } } };
}

function validate(config: Record<string, unknown>, schedule: ScheduleObject): void {
  const schemas = loadSchemas();
  if (!schemas.brain(withSchedule(config, schedule))) {
    throw new BrainError("BRAIN_CONFIG_INVALID", `settings.schedule would make brain.json invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
  }
}

async function writeConfig(root: string, config: Record<string, unknown>): Promise<void> {
  await atomicWriteFile(root, "brain.json", `${JSON.stringify(config, null, 2)}\n`);
}

function entrySlot(entries: ReadonlyArray<{ entry: AnyEntry }>, job: Job): Slot | null {
  const found = entries.find((file) => file.entry.job === job)?.entry;
  return found === undefined || isRunDue(found) ? null : { at: found.times, days: found.days };
}

function readJob(value: string | undefined): Job {
  if (value === undefined || !Object.hasOwn(JOBS, value)) throw new BrainError("USAGE", `A job is needed: ${JOB_NAMES.join(" or ")}`);
  return value as Job;
}

function readModel(agent: Agent, model: string | undefined, option = "--model"): void {
  if (model === undefined) throw new BrainError("USAGE", `${option} needs a full ${agent === "claude" ? "Claude model id, e.g. claude-sonnet-5-5" : "Codex model name"}: a schedule pins its model (decision 0051)`);
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(model) || (agent === "claude" && !/^claude-[a-z0-9][a-z0-9.-]*$/.test(model))) {
    throw new BrainError("USAGE", `${option} needs a full ${agent === "claude" ? "Claude model id, e.g. claude-sonnet-5-5, never an alias like sonnet" : "Codex model name"}: a schedule pins its model (decision 0051)`);
  }
}

function readTimes(value: string): string[] {
  if (value.trim() === "") throw new BrainError("USAGE", "--at needs one or more times, e.g. 07:00,13:00");
  const times = value.split(",").map((part) => part.trim());
  for (const time of times) {
    const match = /^(\d{2}):(\d{2})$/.exec(time);
    if (match === null || Number(match[1]) > 23 || Number(match[2]) > 59) throw new BrainError("USAGE", `Not a time from 00:00 to 23:59: ${time}`);
  }
  return unique(times).sort();
}

function readDays(value: string): Day[] {
  const days = value.split(",").map((part) => part.trim().toLowerCase());
  for (const day of days) if (!DAYS.includes(day as Day)) throw new BrainError("USAGE", `Unknown day: ${day} (use ${DAY_ORDER.join(", ")})`);
  return DAY_ORDER.filter((day) => days.includes(day));
}

const shellQuote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;
const psQuote = (value: string) => `'${value.replaceAll("'", "''")}'`;
const unique = <T>(values: readonly T[]) => [...new Set(values)];
const pad = (value: number) => String(value).padStart(2, "0");
const notManaged = (): Warning => ({ code: "SCHEDULE_NOT_MANAGED", message: "cron lines are yours: crontab -l" });
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error)).trim();

function dedupe(warnings: readonly Warning[]): Warning[] {
  const seen = new Set<string>();
  return warnings.filter((warning) => {
    const key = `${warning.code}\n${warning.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function envOf(context: CommandContext): NodeJS.ProcessEnv {
  return context.environment.env ?? process.env;
}

function home(context: CommandContext): string {
  return context.environment.homeDirectory ?? homedir();
}

function processOf(environment: RunEnvironment): SchedulerProcess {
  if (environment.scheduler !== undefined) return environment.scheduler;
  const env = environment.env ?? process.env;
  const run = promisify(execFile);
  return {
    async launchctl(args) {
      await run(env.UB_LAUNCHCTL ?? (await which(["launchctl"], env.PATH)) ?? "/bin/launchctl", [...args]);
    },
    async powershell(script) {
      const encoded = Buffer.from(script, "utf16le").toString("base64");
      const exe = join(env.SystemRoot ?? env.SYSTEMROOT ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
      try {
        return (await run(exe, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], { windowsHide: true })).stdout;
      } catch (error) {
        const stderr = (error as { stderr?: unknown }).stderr;
        throw new Error(typeof stderr === "string" && stderr.trim() !== "" ? stderr.trim() : messageOf(error));
      }
    },
  };
}

export async function which(names: readonly string[], path: string | undefined): Promise<string | null> {
  for (const dir of (path ?? "").split(delimiter).filter(Boolean)) {
    for (const name of names) {
      const candidate = resolve(dir, name);
      try {
        await access(candidate, constants.X_OK);
        return candidate;
      } catch {
      }
    }
  }
  return null;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function refuseLink(file: string): Promise<void> {
  try {
    if ((await lstat(file)).isSymbolicLink()) throw new BrainError("OUTSIDE_ROOT", `${file} is a symbolic link; remove it, then schedule again`);
  } catch (error) {
    if (error instanceof BrainError) throw error;
  }
}

async function refuseInside(root: string, folder: string): Promise<void> {
  const brain = await realpath(root);
  let existing = resolve(folder);
  const rest: string[] = [];
  for (;;) {
    try {
      existing = await realpath(existing);
      break;
    } catch {
      const parent = dirname(existing);
      if (parent === existing) break;
      rest.unshift(basename(existing));
      existing = parent;
    }
  }
  const target = join(existing, ...rest);
  const inside = relative(brain, target);
  if (!isAbsolute(inside) && inside !== ".." && !inside.startsWith(`..${sep}`)) {
    throw new BrainError("OUTSIDE_ROOT", `${folder} is inside the brain; a schedule writes nothing there`);
  }
}
