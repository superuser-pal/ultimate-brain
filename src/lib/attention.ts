import { createHash } from "node:crypto";
import { hostname } from "node:os";

import { saidPushReason, type BackupFacts, type BackupKey } from "./backup.ts";
import { briefWarnings, type BriefNotWritten } from "./brief-failure.ts";
import type { DropFolderFacts } from "./drop-folder.ts";
import { isRecord } from "./input.ts";
import type { Orphan } from "./kept-orphans.ts";
import { leftOutWords, saidFailures } from "./inputs-counts.ts";
import type { ParsedLogLine } from "./log.ts";
import { packOldMessage, type PackStatus } from "./pack.ts";
import { logLinesOf } from "./runs.ts";
import { JOB_NAMES, scheduleSetting, type Job } from "./schedule.ts";
import type { ScheduleFacts } from "./schedule-status.ts";
import type { ChangedHook } from "./secret-scan.ts";
import type { NotionTokenStatus } from "./notion-token.ts";
import type { StatusSkills } from "./skills-pin.ts";
import type { VersionResult } from "./version-check.ts";
import { atClock, dayMonth, weekdayDay } from "../text/dates.ts";
import { inLanguage, language, staysEnglish } from "../text/language.ts";
import { weeklySettings } from "./weekly-state.ts";
import { attentionTexts, signInStep, type InBoth } from "../text/status.ts";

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

type Said = Pick<InBoth, "message"> & Partial<InBoth>;

export interface AttentionInput {
  config: Record<string, unknown>;
  host?: string;
  branchWarning: Said | null;
  backup: BackupFacts | null;
  setupFinished: boolean;
  suppressionProblems: number;
  skills: Pick<StatusSkills, "state" | "drift" | "competing">;
  skillsMessage: Said | null;
  version: VersionResult;
  schedule: ScheduleFacts;
  weeklyUnfinished: { week: string; started: string; mode: string } | null;
  backlog: boolean;
  changedHook: ChangedHook | null;
  repos: ReadonlyArray<{ name: string; path: string; found: boolean }>;
  tasksStatusNote: string | null;
  packs: readonly PackStatus[];
  captures: readonly string[] | null;
  dropFolder?: Pick<DropFolderFacts, "real" | "protected"> | null;
  orphanedTasks?: readonly Orphan[] | null;
  briefs?: readonly BriefNotWritten[];
  modules: Record<string, boolean>;
  prerequisites: Record<string, string> | null;
  notionToken?: NotionTokenStatus | null;
}

const NEVER = /^(off-working-branch|suppressions-unreadable|skills-invalid|backup-push-failed|backup-unreadable|agent-sign-in|migration-open|run-problem:.*|run-missed:.*|run-review:.*)$/;
const COMPUTER = /^(schedule-.*|drop-folder-protected|secret-scan-hook|repo-not-found:.*|backup-.*|notion-token)$/;
const FACTS_ONLY = /^(backup-ahead|brief-not-written:.*)$/;

export const neverAcknowledged = (key: string): boolean => NEVER.test(key);

const inThisLanguage = ({ message, english }: Said): string => (language() === "en" ? english ?? message : message);

function whenOf(stamp: string): string {
  const at = new Date(stamp);
  return `${weekdayDay(at)} ${atClock(at)}`;
}

export function fingerprintOf(key: string, facts: readonly string[], host: string | null): string {
  return `sha256:${createHash("sha256").update(JSON.stringify([key, ...facts, ...(host === null ? [] : [host])])).digest("hex")}`;
}

function problemWords(job: Job, input: AttentionInput): { words: string; when: string } | null {
  const said = attentionTexts();
  const problems: Readonly<Record<string, string>> = said.problems;
  const notSaved: Readonly<Record<string, string>> = said.not_saved;
  const facts = input.schedule;
  const last = facts.block.jobs[job].last;
  const agent = facts.block.agent === "codex" ? "Codex" : staysEnglish("Claude Code");
  const checked = last !== null && last.where === "here" ? checkWords(last.check, last.paths ?? []) : null;
  if (last !== null && last.where === "here" && (last.outcome === "failed" || last.outcome === "not-run") && !(last.outcome === "failed" && (last.reason === "sign-in" || last.reason === "secret-store"))) {
    const reason = last.reason ?? "exit";
    let words = problems[reason];
    if (reason === "wrote-outside") words = said.wrote_outside((last.paths ?? []).join(", "));
    if (reason === "incomplete") words = leftOutWords(last.open ?? 0, last.places ?? ["all"]);
    if (reason === "spending-limit") words = said.spending_limit(job, last.reached, String(Math.ceil((weeklySettings(input.config).max_usd * 4) / 3)));
    if (reason === "not-published") words = said.not_published(last.reached);
    if (reason === "agent-not-found") words = said.agent_not_found(agent);
    if (reason === "skill-not-allowed") words = said.skill_not_allowed(last.skill ?? said.its_skill, last.skill ?? said.skill);
    if (reason === "skill-duplicate") words = said.skill_duplicate(last.skill ?? said.alike);
    if (reason === "not-saved") words = said.changes_not_saved(notSaved[last.why ?? "commit"] ?? said.git_busy(String(last.why)), (last.paths ?? []).join(", "));
    if (reason === "review-needed") words = said.review_needed((last.paths ?? []).join(", "));
    if (words === undefined) words = last.outcome === "not-run" ? said.did_not_run : said.problems.exit;
    const line = facts.lineFailures[job];
    if (reason === "not-published" && line !== null && line.failed > 0) words = said.and_also(words, said.had_failures(line.failed, saidFailures(line.failures)));
    return { words: checked === null ? words : said.and_also(words, checked), when: last.slot };
  }
  if (last !== null && checked !== null) return { words: checked, when: last.slot };
  const line = facts.lineFailures[job];
  if (last !== null && last.outcome === "complete" && line !== null && line.failed > 0) {
    return { words: said.had_failures(line.failed, saidFailures(line.failures)), when: last.slot };
  }
  if (job === "weekly-review" && input.weeklyUnfinished !== null) return { words: said.problems.died, when: input.weeklyUnfinished.started };
  return null;
}

function checkWords(check: string | undefined, paths: readonly string[]): string | null {
  if (check === "outside") return attentionTexts().outside(paths.join(", "));
  return check === "unknown" ? attentionTexts().unchecked : null;
}

function signInWarning(input: AttentionInput): string | null {
  const { block, latestLocal } = input.schedule;
  const failed = latestLocal !== null && latestLocal.outcome === "failed" && (latestLocal.reason === "sign-in" || latestLocal.reason === "secret-store") ? latestLocal.reason : null;
  const missing = block.token?.state === "missing" && block.entry.installed === true;
  if (failed === null && !missing) return null;
  if (failed === "sign-in") return signInStep(block.agent);
  return attentionTexts().saved_sign_in;
}

export function notionTokenWarning(token: NotionTokenStatus | null): { message: string; facts: string[] } | null {
  if (token === null || token.name === null) return null;
  if (token.refused !== null) {
    return { message: attentionTexts().token_refused, facts: ["refused", token.refused] };
  }
  if (token.state === "missing") return { message: attentionTexts().token_missing, facts: ["missing"] };
  return null;
}

function backupWarnings({ backup, setupFinished }: AttentionInput): Array<{ key: BackupKey; message: string; facts: string[] }> {
  if (backup === null) return [];
  const said = attentionTexts();
  const out: ReturnType<typeof backupWarnings> = [];
  const { working, push_failed: failed, upstream, ahead, uncommitted, unreadable } = backup;
  if (failed !== null) out.push({ key: "backup-push-failed", message: said.push_failed(saidPushReason(failed.reason)), facts: [] });
  if (unreadable.length > 0) out.push({ key: "backup-unreadable", message: said.backup_unreadable, facts: [] });
  if (working !== null && upstream === null && !unreadable.includes("upstream") && setupFinished) out.push({ key: "backup-none", message: said.no_backup, facts: [] });
  if (upstream !== null && ahead !== null && ahead > 0) out.push({ key: "backup-ahead", message: said.ahead(ahead), facts: [upstream.commit] });
  if (uncommitted !== null && uncommitted > 0) {
    out.push({ key: "backup-uncommitted", message: said.uncommitted(uncommitted), facts: [] });
  }
  return out;
}

export function currentWarnings(input: AttentionInput): Array<{ key: string; message: string; facts: string[] }> {
  const said = attentionTexts();
  const out: Array<{ key: string; message: string; facts: string[] }> = [];
  const add = (key: string, message: string, facts: string[] = []) => out.push({ key, message, facts });
  const skillStates: Readonly<Record<string, string>> = said.skill_states;
  const { block } = input.schedule;
  const signIn = signInWarning(input);
  if (signIn !== null) add("agent-sign-in", signIn);
  const notion = notionTokenWarning(input.notionToken ?? null);
  if (notion !== null) add("notion-token", notion.message, notion.facts);
  for (const job of JOB_NAMES) {
    const problem = problemWords(job, input);
    if (problem !== null) add(`run-problem:${job}`, said.run_problem(said.jobs[job], whenOf(problem.when), problem.words), [problem.when]);
  }
  for (const review of input.schedule.reviews ?? []) {
    const last = block.jobs[review.job].last;
    if (last !== null && last.where === "here" && (last.slot === review.slot || last.reason === "review-needed")) continue;
    add(`run-review:${review.job}`, said.run_review(said.jobs[review.job], whenOf(review.slot), review.paths.slice(0, 10).join(", ")), [review.run]);
  }
  for (const job of JOB_NAMES) {
    const missed = block.jobs[job].missed;
    if (missed.length === 0) continue;
    const more = missed.length > 1 ? said.earlier(missed.length - 1) : "";
    add(`run-missed:${job}`, said.run_missed(said.jobs[job], whenOf(missed[0]!), more, said.say[job]), [...missed]);
  }
  if (input.branchWarning !== null) add("off-working-branch", inThisLanguage(input.branchWarning));
  if (input.suppressionProblems > 0) add("suppressions-unreadable", said.suppressions(input.suppressionProblems));
  if (["invalid", "incompatible", "missing"].includes(input.skills.state)) add("skills-invalid", input.skillsMessage !== null ? inThisLanguage(input.skillsMessage) : said.skills_invalid(skillStates[input.skills.state] ?? input.skills.state), [input.skills.state]);
  out.push(...backupWarnings(input));
  for (const job of JOB_NAMES) {
    const last = block.jobs[job].last;
    if (last !== null && last.outcome === "waiting") add(`run-waiting:${job}`, said.run_waiting(said.jobs[job], last.says ?? "").trimEnd(), [last.slot]);
  }
  for (const job of JOB_NAMES) {
    const status = block.jobs[job];
    if (typeof status.slot === "object" && status.slot !== null && status.installed === false) add(`schedule-not-installed:${job}`, said.not_installed);
  }
  if (block.entry.matches === false) add("schedule-mismatch", said.mismatch);
  if (scheduleSetting(input.config) === "on") add("schedule-not-recorded", said.not_recorded);
  if (input.schedule.offer === true) add("schedule-offer", said.offer);
  if (block.entry.old.length > 0) add("schedule-old-entries", said.old_entries, [...block.entry.old]);
  const folder = input.dropFolder ?? null;
  if (folder !== null && folder.protected !== null && block.entry.installed === true) add("drop-folder-protected", said.drop_folder_protected(said.protected_places[folder.protected]), [folder.real]);
  if (input.changedHook !== null) add("secret-scan-hook", said.changed_hook(input.changedHook.path), [input.changedHook.digest]);
  for (const repo of input.repos) if (!repo.found) add(`repo-not-found:${repo.name}`, said.repo_not_found(repo.name), [repo.path]);
  const { check } = input.version;
  const mismatch = input.version.message === null ? null : inThisLanguage({ ...input.version, message: input.version.message });
  if (check.state === "migration_open") add("migration-open", mismatch!, [check.open_migration!]);
  else if (mismatch !== null && !["invalid", "incompatible", "missing"].includes(input.skills.state)) {
    add("version-mismatch", mismatch, [check.state, check.running, check.recorded ?? "", check.template ?? "", check.newest_migration ?? ""]);
  }
  if (input.skills.state === "drift") add("skills-drift", said.skills_drift(input.skills.drift.length), [...input.skills.drift]);
  if (input.skills.competing.length > 0) add("skills-competing", said.skills_competing(input.skills.competing.length), [String(input.skills.competing.length)]);
  if (input.backlog) add("backlog", said.backlog);
  if (input.tasksStatusNote !== null) add("tasks-status", input.tasksStatusNote);
  for (const pack of input.packs) if (pack.old === true) add(`pack-old:${pack.destination}`, packOldMessage(pack), [pack.destination, pack.made ?? ""]);
  const waiting = input.captures?.length ?? 0;
  if (waiting > 0) add("captures-waiting", said.captures(waiting), [...input.captures!]);
  const orphans = input.orphanedTasks ?? [];
  if (orphans.length > 0) {
    const titles = orphans.slice(0, 3).map((orphan) => said.quoted(orphan.title ?? said.no_title)).join(", ") + (orphans.length > 3 ? said.and_more(orphans.length - 3) : "");
    add("tasks-orphaned", said.orphaned(orphans.length, titles), orphans.map((orphan) => orphan.key));
  }
  const spaceLanguage = isRecord(input.config.notion) && typeof input.config.notion.language === "string" ? input.config.notion.language : undefined;
  for (const brief of briefWarnings(input.briefs ?? [], spaceLanguage)) add(brief.key, brief.message, brief.facts);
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
  const english = language() === "en" ? null : inLanguage("en", () => currentWarnings(input));
  return currentWarnings(input).map(({ key, message, facts }, index) => ({
    key,
    message,
    acknowledgeable: !neverAcknowledged(key),
    fingerprint: fingerprintOf(key, FACTS_ONLY.test(key) ? facts : [english === null ? message : english[index]!.message, ...facts], COMPUTER.test(key) ? host : null),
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
  const said = attentionTexts();
  const modules: Readonly<Record<string, string>> = said.modules;
  for (const job of JOB_NAMES) {
    if (setting === "off" || input.schedule.block.jobs[job].slot === "off") out.push({ key: `schedule:${job}`, message: said.off(said.daily_jobs[job]) });
  }
  const paused = input.schedule.block.paused;
  if (paused !== null) {
    const until = paused.until === null ? said.until_resumed : said.until_day(dayMonth(new Date(Date.parse(paused.until) - 1)));
    out.push({ key: "paused", message: said.paused(until) });
  }
  for (const [name, on] of Object.entries(input.modules)) if (!on) out.push({ key: `module:${name}`, message: said.off(modules[name] ?? name) });
  const settings = isRecord(input.config.settings) ? input.config.settings : {};
  if (settings.gh === "off") out.push({ key: "gh", message: said.github_cli });
  if (settings.markitdown === "off") out.push({ key: "markitdown", message: said.markitdown });
  const prerequisites = input.prerequisites;
  if (prerequisites?.credits === "no") out.push({ key: "notion-credits", message: said.no_credits });
  if (prerequisites !== null && prerequisites.meetings !== undefined && !prerequisites.meetings.split(",").map((entry) => entry.trim()).includes("notion-ai")) {
    out.push({ key: "minutes-prompt", message: said.no_minutes_prompt });
  }
  return out;
}

export function prerequisitesOf(setupLines: readonly ParsedLogLine[]): Record<string, string> | null {
  return setupLines.filter((line) => line.pairs.step === "prerequisites").at(-1)?.pairs ?? null;
}
