import { createHash } from "node:crypto";
import { hostname } from "node:os";

import type { BackupFacts, BackupKey } from "./backup.ts";
import { briefWarnings, type BriefNotWritten } from "./brief-failure.ts";
import { isRecord } from "./input.ts";
import type { Orphan } from "./kept-orphans.ts";
import { leftOutWords } from "./inputs-counts.ts";
import type { ParsedLogLine } from "./log.ts";
import { packOldMessage, type PackStatus } from "./pack.ts";
import { logLinesOf } from "./runs.ts";
import { JOB_NAMES, scheduleSetting, type Job } from "./schedule.ts";
import type { ScheduleFacts } from "./schedule-status.ts";
import type { ChangedHook } from "./secret-scan.ts";
import type { NotionTokenStatus } from "./notion-token.ts";
import type { StatusSkills } from "./skills-pin.ts";
import { dayMonth, whenOf } from "./slots.ts";
import type { VersionResult } from "./version-check.ts";

export interface AttentionWarning {
  key: string;
  message: string;
  acknowledgeable: boolean;
  fingerprint: string;
}

export interface Attention {
  warnings: AttentionWarning[];
  acknowledged: Array<{ key: string; at: string }>;
  off_by_choice: Array<{ key: string; message: string }>;
}

export interface AttentionInput {
  config: Record<string, unknown>;
  host?: string;
  branchWarning: { message: string } | null;
  backup: BackupFacts | null;
  setupFinished: boolean;
  suppressionProblems: number;
  skills: Pick<StatusSkills, "state" | "drift" | "competing">;
  skillsMessage: string | null;
  version: VersionResult;
  schedule: ScheduleFacts;
  weeklyUnfinished: { week: string; started: string; mode: string } | null;
  backlog: boolean;
  changedHook: ChangedHook | null;
  repos: ReadonlyArray<{ name: string; path: string; found: boolean }>;
  tasksStatusNote: string | null;
  packs: readonly PackStatus[];
  captures: readonly string[] | null;
  orphanedTasks?: readonly Orphan[] | null;
  briefs?: readonly BriefNotWritten[];
  modules: Record<string, boolean>;
  prerequisites: Record<string, string> | null;
  notionToken?: NotionTokenStatus | null;
}

export const JOB_WORDS: Record<Job, { name: string; say: string }> = {
  "catch-up": { name: "catch-up", say: "catch up" },
  "weekly-review": { name: "weekly review", say: "weekly review" },
};

const NEVER = /^(off-working-branch|suppressions-unreadable|skills-invalid|backup-push-failed|backup-unreadable|agent-sign-in|migration-open|run-problem:.*|run-missed:.*|run-review:.*)$/;
const COMPUTER = /^(schedule-.*|secret-scan-hook|repo-not-found:.*|backup-.*|notion-token)$/;
const FACTS_ONLY = /^(backup-ahead|brief-not-written:.*)$/;

export const neverAcknowledged = (key: string): boolean => NEVER.test(key);

const PROBLEM_WORDS: Record<string, string> = {
  timeout: "ran out of time",
  exit: "stopped with an error",
  "no-outcome": "stopped with an error",
  died: "was stopped before it finished",
  "git-unreadable": "couldn't be checked for what it changed, because Git couldn't be read; check the brain in a session",
  "skill-missing": "didn't find its skill: say \"upgrade my brain\"",
  "run-folder": "couldn't make its working folders on this computer, or ~/.ultimate-brain/weekly holds a .claude folder",
  "recovery-needed": "didn't run: a write was interrupted; say \"recover\"",
  "off-working-branch": "didn't run: the brain isn't on its working branch; say \"fix my backup\"",
  "notion-token": "didn't start: a scheduled run in Codex reads Notion with your token. Without it, schedule with Claude Code, or say catch up yourself",
  "state-unreadable": "didn't start: it couldn't read the brain's state; check the brain in a session",
};

const NOT_SAVED: Record<string, string> = {
  conflicts: "they have unresolved conflicts",
  secret: "the secret scan found a key or token",
  broken: "a note or brain.json in them can't be read",
  commit: "Git refused the commit",
  hook: "the brain's secret scan hook couldn't run: the brain command isn't on its PATH",
};

const CHECK_WORDS = {
  outside: (paths: readonly string[]) => `changed files it may not: ${paths.join(", ")}; check them in a session, then undo them or say "skip it"`,
  unknown: "couldn't be checked for what it changed, because Git couldn't be read; the next run checks it first",
};

const MODULE_NAMES: Record<string, string> = { orgs: "Orgs", documents: "Documents", reports: "Reports", tasks: "Tasks", planning: "Planning", domains: "Domains", factories: "Factories" };

export function fingerprintOf(key: string, facts: readonly string[], host: string | null): string {
  return `sha256:${createHash("sha256").update(JSON.stringify([key, ...facts, ...(host === null ? [] : [host])])).digest("hex")}`;
}

function problemWords(job: Job, input: AttentionInput): { words: string; when: string } | null {
  const facts = input.schedule;
  const last = facts.block.jobs[job].last;
  const agent = facts.block.agent === "codex" ? "Codex" : "Claude Code";
  const checked = last !== null && last.where === "here" ? checkWords(last.check, last.paths ?? []) : null;
  if (last !== null && last.where === "here" && (last.outcome === "failed" || last.outcome === "not-run") && !(last.outcome === "failed" && (last.reason === "sign-in" || last.reason === "secret-store"))) {
    const reason = last.reason ?? "exit";
    let words = PROBLEM_WORDS[reason];
    if (reason === "wrote-outside") words = `changed files it may not: ${(last.paths ?? []).join(", ")}; check them in a session`;
    if (reason === "incomplete") words = leftOutWords(last.open ?? 0, last.places ?? ["all"]);
    if (reason === "agent-not-found") words = `didn't find ${agent}: say "schedule my brain"`;
    if (reason === "skill-not-allowed") words = `didn't run: your version of ${last.skill ?? "its skill"} isn't allowed in scheduled runs yet; say "let my ${last.skill ?? "skill"} run on schedule"`;
    if (reason === "skill-duplicate") words = `didn't run: two skills are named ${last.skill ?? "alike"}; say "check my skills"`;
    if (reason === "not-saved") words = `didn't start: your changes couldn't be saved safely, because ${NOT_SAVED[last.why ?? "commit"] ?? `Git is in the middle of a ${last.why}`}: ${(last.paths ?? []).join(", ")}; save or fix them in a session`;
    if (reason === "review-needed") words = `didn't start: files a run changed and may not still wait for you: ${(last.paths ?? []).join(", ")}; check them in a session, then undo them, commit them or say "skip it"`;
    if (words === undefined) words = last.outcome === "not-run" ? "didn't run" : "stopped with an error";
    return { words: checked === null ? words : `${words}, and ${checked}`, when: last.slot };
  }
  if (last !== null && checked !== null) return { words: checked, when: last.slot };
  const line = facts.lineFailures[job];
  if (last !== null && last.outcome === "complete" && line !== null && line.failed > 0) {
    return { words: `had ${line.failed} failure${line.failed === 1 ? "" : "s"}${line.failures === "" ? "" : `: ${line.failures}`}`, when: last.slot };
  }
  if (job === "weekly-review" && input.weeklyUnfinished !== null) return { words: PROBLEM_WORDS.died!, when: input.weeklyUnfinished.started };
  return null;
}

function checkWords(check: string | undefined, paths: readonly string[]): string | null {
  if (check === "outside") return CHECK_WORDS.outside(paths);
  return check === "unknown" ? CHECK_WORDS.unknown : null;
}

function signInWarning(input: AttentionInput): string | null {
  const { block, latestLocal } = input.schedule;
  const failed = latestLocal !== null && latestLocal.outcome === "failed" && (latestLocal.reason === "sign-in" || latestLocal.reason === "secret-store") ? latestLocal.reason : null;
  const missing = block.token?.state === "missing" && block.entry.installed === true;
  if (failed === null && !missing) return null;
  if (failed === "sign-in") {
    return block.agent === "codex"
      ? "Scheduled runs can't sign in to Codex: run codex login."
      : "Scheduled runs can't sign in to Claude Code: in a terminal, in your brain's folder, run brain schedule sign-in.";
  }
  return "Scheduled runs can't read their saved sign-in on this computer: in a terminal, run brain schedule token set.";
}

export function notionTokenWarning(token: NotionTokenStatus | null): { message: string; facts: string[] } | null {
  if (token === null || token.name === null) return null;
  if (token.refused !== null) {
    return { message: "Notion stopped accepting the brain's token, so the brain reads and writes Notion through your agent until it is fixed: in Notion, make a new secret for your integration, then in a terminal run brain notion token set.", facts: ["refused", token.refused] };
  }
  if (token.state === "missing") return { message: "Your Notion token isn't saved on this computer, so the brain reads and writes Notion through your agent here: in a terminal, run brain notion token set.", facts: ["missing"] };
  return null;
}

function backupWarnings({ backup, setupFinished }: AttentionInput): Array<{ key: BackupKey; message: string; facts: string[] }> {
  if (backup === null) return [];
  const out: ReturnType<typeof backupWarnings> = [];
  const { working, push_failed: failed, upstream, ahead, uncommitted, unreadable } = backup;
  if (failed !== null) out.push({ key: "backup-push-failed", message: `Not backed up: ${failed.reason}. Say "fix my backup".`, facts: [] });
  if (unreadable.length > 0) out.push({ key: "backup-unreadable", message: 'Can\'t tell whether your brain is backed up: its history couldn\'t be read. Say "fix my backup".', facts: [] });
  if (working !== null && upstream === null && !unreadable.includes("upstream") && setupFinished) out.push({ key: "backup-none", message: 'Your brain has no backup on this computer: say "fix my backup".', facts: [] });
  if (upstream !== null && ahead !== null && ahead > 0) out.push({ key: "backup-ahead", message: `${ahead} change${ahead === 1 ? "" : "s"} not backed up yet: say "fix my backup".`, facts: [upstream.commit] });
  if (uncommitted !== null && uncommitted > 0) {
    out.push({ key: "backup-uncommitted", message: `${uncommitted} changed note${uncommitted === 1 ? "" : "s"} not saved in your brain's history yet, so no backup has ${uncommitted === 1 ? "it" : "them"}: say "save my changes".`, facts: [] });
  }
  return out;
}

export function currentWarnings(input: AttentionInput): Array<{ key: string; message: string; facts: string[] }> {
  const out: Array<{ key: string; message: string; facts: string[] }> = [];
  const add = (key: string, message: string, facts: string[] = []) => out.push({ key, message, facts });
  const { block } = input.schedule;
  const signIn = signInWarning(input);
  if (signIn !== null) add("agent-sign-in", signIn);
  const notion = notionTokenWarning(input.notionToken ?? null);
  if (notion !== null) add("notion-token", notion.message, notion.facts);
  for (const job of JOB_NAMES) {
    const problem = problemWords(job, input);
    if (problem !== null) add(`run-problem:${job}`, `The ${JOB_WORDS[job].name} at ${whenOf(problem.when)} ${problem.words}.`, [problem.when]);
  }
  for (const review of input.schedule.reviews ?? []) {
    const last = block.jobs[review.job].last;
    if (last !== null && last.where === "here" && (last.slot === review.slot || last.reason === "review-needed")) continue;
    add(`run-review:${review.job}`, `The ${JOB_WORDS[review.job].name} at ${whenOf(review.slot)} changed files it may not: ${review.paths.slice(0, 10).join(", ")}; check them in a session, then undo them or say "skip it".`, [review.run]);
  }
  for (const job of JOB_NAMES) {
    const missed = block.jobs[job].missed;
    if (missed.length === 0) continue;
    const more = missed.length > 1 ? ` (and ${missed.length - 1} earlier)` : "";
    add(`run-missed:${job}`, `The ${JOB_WORDS[job].name} didn't run on ${whenOf(missed[0]!)}${more}: say "${JOB_WORDS[job].say}" to run it now, or "skip it".`, [...missed]);
  }
  if (input.branchWarning !== null) add("off-working-branch", input.branchWarning.message);
  if (input.suppressionProblems > 0) add("suppressions-unreadable", `${input.suppressionProblems} suppression records can't be read, so restricted text stays hidden until they are fixed: brain lint names them.`);
  if (["invalid", "incompatible", "missing"].includes(input.skills.state)) add("skills-invalid", input.skillsMessage ?? `The brain's skills are ${input.skills.state}: run brain upgrade.`, [input.skills.state]);
  out.push(...backupWarnings(input));
  for (const job of JOB_NAMES) {
    const last = block.jobs[job].last;
    if (last !== null && last.outcome === "waiting") add(`run-waiting:${job}`, `The ${JOB_WORDS[job].name} needs you: ${last.says ?? ""}`.trimEnd(), [last.slot]);
  }
  for (const job of JOB_NAMES) {
    const status = block.jobs[job];
    if (typeof status.slot === "object" && status.slot !== null && status.installed === false) add(`schedule-not-installed:${job}`, 'Your schedule isn\'t installed on this computer: say "schedule my brain".');
  }
  if (block.entry.matches === false) add("schedule-mismatch", 'Your schedule on this computer doesn\'t match the brain\'s: say "schedule my brain".');
  if (scheduleSetting(input.config) === "on") add("schedule-not-recorded", 'Your schedule isn\'t in the brain yet: say "schedule my brain".');
  if (input.schedule.offer === true) add("schedule-offer", 'Your brain can run its catch-up and weekly review on its own: say "schedule my brain", or "no schedule".');
  if (block.entry.old.length > 0) add("schedule-old-entries", 'Your schedule still uses its old entries on this computer: say "schedule my brain" to update them.', [...block.entry.old]);
  if (input.changedHook !== null) add("secret-scan-hook", `The brain's secret scan hook was changed in this clone, so brain upgrade leaves it as it is: ${input.changedHook.path}.`, [input.changedHook.digest]);
  for (const repo of input.repos) if (!repo.found) add(`repo-not-found:${repo.name}`, `The linked repo ${repo.name} isn't at its path on this computer.`, [repo.path]);
  const { check, message: mismatch } = input.version;
  if (check.state === "migration_open") add("migration-open", mismatch!, [check.open_migration!]);
  else if (mismatch !== null && !["invalid", "incompatible", "missing"].includes(input.skills.state)) {
    add("version-mismatch", mismatch, [check.state, check.running, check.recorded ?? "", check.template ?? "", check.newest_migration ?? ""]);
  }
  if (input.skills.state === "drift") add("skills-drift", `${input.skills.drift.length} skill file${input.skills.drift.length === 1 ? " differs" : "s differ"} from the pinned snapshot: run brain upgrade to restore ${input.skills.drift.length === 1 ? "it" : "them"}.`, [...input.skills.drift]);
  if (input.skills.competing.length > 0) add("skills-competing", `${input.skills.competing.length} competing skill copies; see data.skills.competing and remove them.`, [String(input.skills.competing.length)]);
  if (input.backlog) add("backlog", "Backlog growing: run more often or raise the budget.");
  if (input.tasksStatusNote !== null) add("tasks-status", input.tasksStatusNote);
  for (const pack of input.packs) if (pack.old === true) add(`pack-old:${pack.destination}`, packOldMessage(pack), [pack.destination, pack.made ?? ""]);
  const waiting = input.captures?.length ?? 0;
  if (waiting > 0) add("captures-waiting", `${waiting} capture${waiting === 1 ? "" : "s"} from Claude Desktop ${waiting === 1 ? "waits" : "wait"} for you: say "show my captures".`, [...input.captures!]);
  const orphans = input.orphanedTasks ?? [];
  if (orphans.length > 0) {
    const titles = orphans.slice(0, 3).map((orphan) => `"${orphan.title ?? "(no title)"}"`).join(", ") + (orphans.length > 3 ? ` and ${orphans.length - 3} more` : "");
    add("tasks-orphaned", `${orphans.length} task${orphans.length === 1 ? "" : "s"} the brain kept for Notion ${orphans.length === 1 ? "waits" : "wait"} for a note that was never saved (${titles}): in a session, say "drop it" to let ${orphans.length === 1 ? "it" : "them"} go.`, orphans.map((orphan) => orphan.key));
  }
  for (const brief of briefWarnings(input.briefs ?? [])) add(brief.key, brief.message, brief.facts);
  return out;
}

export function acknowledgedOf(config: Record<string, unknown>): Record<string, { fingerprint: string; at: string }> {
  const value = config.acknowledged;
  if (!isRecord(value)) return {};
  const out: Record<string, { fingerprint: string; at: string }> = {};
  for (const [key, entry] of Object.entries(value)) if (isRecord(entry) && typeof entry.fingerprint === "string" && typeof entry.at === "string") out[key] = { fingerprint: entry.fingerprint, at: entry.at };
  return out;
}

export function fingerprinted(input: AttentionInput): AttentionWarning[] {
  const host = input.host ?? hostname();
  return currentWarnings(input).map(({ key, message, facts }) => ({
    key,
    message,
    acknowledgeable: !neverAcknowledged(key),
    fingerprint: fingerprintOf(key, FACTS_ONLY.test(key) ? facts : [message, ...facts], COMPUTER.test(key) ? host : null),
  }));
}

export function attentionOf(input: AttentionInput): Attention {
  const acknowledged = acknowledgedOf(input.config);
  const warnings: AttentionWarning[] = [];
  const quiet: Array<{ key: string; at: string }> = [];
  for (const warning of fingerprinted(input)) {
    const entry = acknowledged[warning.key];
    if (warning.acknowledgeable && entry !== undefined && entry.fingerprint === warning.fingerprint) quiet.push({ key: warning.key, at: entry.at });
    else warnings.push(warning);
  }
  return { warnings, acknowledged: quiet, off_by_choice: offByChoice(input) };
}

function offByChoice(input: AttentionInput): Array<{ key: string; message: string }> {
  const out: Array<{ key: string; message: string }> = [];
  const setting = scheduleSetting(input.config);
  const jobWords: Record<Job, string> = { "catch-up": "Daily catch-up", "weekly-review": "Weekly review" };
  for (const job of JOB_NAMES) {
    if (setting === "off" || input.schedule.block.jobs[job].slot === "off") out.push({ key: `schedule:${job}`, message: `${jobWords[job]}: off by your choice.` });
  }
  const paused = input.schedule.block.paused;
  if (paused !== null) {
    const until = paused.until === null ? "until you resume them" : `until ${dayMonth(new Date(Date.parse(paused.until) - 1).toISOString()).replace(/^\w+ /, "")}`;
    out.push({ key: "paused", message: `Scheduled runs: paused by you ${until}.` });
  }
  for (const [name, on] of Object.entries(input.modules)) if (!on) out.push({ key: `module:${name}`, message: `${MODULE_NAMES[name] ?? name}: off by your choice.` });
  const settings = isRecord(input.config.settings) ? input.config.settings : {};
  if (settings.gh === "off") out.push({ key: "gh", message: "The GitHub CLI: off by your choice." });
  if (settings.markitdown === "off") out.push({ key: "markitdown", message: "MarkItDown: off by your choice." });
  const prerequisites = input.prerequisites;
  if (prerequisites?.credits === "no") out.push({ key: "notion-credits", message: "Notion Brain Assistant: not set up (no Notion credits)." });
  if (prerequisites !== null && prerequisites.meetings !== undefined && !prerequisites.meetings.split(",").map((entry) => entry.trim()).includes("notion-ai")) {
    out.push({ key: "minutes-prompt", message: "The minutes prompt: not set up (your meetings don't use Notion AI)." });
  }
  return out;
}

export function prerequisitesOf(setupLines: readonly ParsedLogLine[]): Record<string, string> | null {
  return setupLines.filter((line) => line.pairs.step === "prerequisites").at(-1)?.pairs ?? null;
}
