import { execFile } from "node:child_process";
import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";

import { isRecord } from "./input.ts";
import { databaseId, MODULES, missingFor, modulesOf, TASKS_FACTORY } from "./modules.ts";
import type { ParsedLogLine } from "./log.ts";
import { scanNotes, type Note } from "./notes.ts";
import { slugify } from "./paths.ts";
import { scheduledBrains } from "./schedule.ts";
import { expandPath, workTreeTop } from "./repos.ts";
import { logLinesOf } from "./runs.ts";

const exec = promisify(execFile);

const RULES_END = "<!-- ultimate-brain:rules:end -->";
const CORE_DATABASES = ["areas", "projects", "meetings", "people", "inbox"];
const RECORDED = ["notion-mcp", "minutes-prompt", "brain-assistant", "seeding", "first-value", "schedule", "notion-token"] as const;
const ORDER: ReadonlyArray<readonly [item: string, what: string]> = [
  ["git_identity", "set your Git identity"],
  ["remote", "add a private remote"],
  ["drop_folder", "create the drop folder"],
  ["language", "say the language of your notes"],
  ["notion-mcp", "connect your agent to Notion"],
  ["databases", "connect Notion"],
  ["minutes-prompt", "paste the minutes prompt"],
  ["brain-assistant", "set up Notion Brain Assistant"],
  ["owner_person", "set your identities"],
  ["seeding", "seed your work"],
  ["first-value", "check first value"],
  ["schedule", "choose the schedule"],
];
const FIRST_VALUE_CHECKS = ["tasks", "report", "organised", "answer"] as const;

export interface SetupChecks {
  git_identity: boolean;
  remote: boolean;
  databases: boolean;
  drop_folder: boolean;
  language: boolean;
  owner_person: boolean;
}

export type FirstValueOutcome = "pass" | "fail" | "unsuitable" | "skip" | null;

export type FirstValue = { at: string } & Record<(typeof FIRST_VALUE_CHECKS)[number], FirstValueOutcome>;

export type SetupReportAnswer = "sent" | "declined" | null;

const REPORT_ANSWERS: readonly string[] = ["sent", "declined"];

export interface SetupStatus {
  checks: SetupChecks;
  recorded: Record<(typeof RECORDED)[number], string | null>;
  first_value: FirstValue | null;
  template_version: string | null;
  required: { done: number; total: number };
  next: string | null;
  finished: boolean;
  report: SetupReportAnswer;
  drop_folder: DropFolderProposal;
}

export interface OtherBrain {
  brain: string;
  folder: string;
}

export interface DropFolderProposal {
  proposed: string;
  exists: boolean;
  default_read_by: string | null;
  others: OtherBrain[];
}

const DEFAULT_DROP_FOLDER = "brain-dropbox";

export async function setupStatus(root: string, config: Record<string, unknown>, notes: readonly Note[], home?: string, env: NodeJS.ProcessEnv = {}): Promise<SetupStatus> {
  const rules = await myRules(root);
  const checks: SetupChecks = {
    git_identity: (await gitValue(root, ["config", "--get", "user.name"])) !== "" && (await gitValue(root, ["config", "--get", "user.email"])) !== "",
    remote: await ownRemote(root),
    databases: databasesConnected(config),
    drop_folder: await dropFolderExists(rules, root, home),
    language: rules.some((line) => line.startsWith("Language:")),
    owner_person: ownerPerson(config, notes),
  };

  const lines = await logLinesOf(root, "setup");
  const latest = new Map<string, (typeof lines)[number]>();
  for (const line of lines) if (line.pairs.step !== undefined) latest.set(line.pairs.step, line);
  const firstValueLine = latest.get("first-value");
  const firstValue = firstValueLine === undefined ? null : firstValueOf(firstValueLine.timestamp, firstValueLine.pairs);
  const tasksOff = !modulesOf(config).tasks;
  const recorded = Object.fromEntries(RECORDED.map((step) => {
    const line = latest.get(step);
    if (line === undefined) return [step, null];
    if (step === "first-value") return [step, line.pairs.result === "done" && firstValuePasses(firstValue!, tasksOff) ? line.timestamp : null];
    if (step === "schedule" && line.pairs.reason === "schedule-unsupported") return [step, null];
    return [step, line.pairs.result === "done" || line.pairs.result === "declined" ? line.timestamp : null];
  })) as SetupStatus["recorded"];
  const taken = stepsTaken(latest.get("prerequisites")?.pairs);

  const doneOf = (item: string): boolean => item in checks ? checks[item as keyof SetupChecks] : recorded[item as keyof SetupStatus["recorded"]] !== null;
  const items = ORDER.map(([item]) => item).filter((item) => taken[item as keyof typeof taken] !== false);
  const required = [...Object.keys(checks), "notion-mcp", ...(["minutes-prompt", "brain-assistant"] as const).filter((step) => taken[step])];

  const notion = isRecord(config.notion) ? config.notion : {};
  return {
    checks,
    recorded,
    first_value: firstValue,
    template_version: typeof notion.template_version === "string" ? notion.template_version : null,
    required: { done: required.filter(doneOf).length, total: required.length },
    next: items.find((item) => !doneOf(item)) ?? null,
    finished: finishedBy(lines, config, checks.owner_person),
    report: reportAnswer(latest.get("finished")?.pairs.report),
    drop_folder: await dropFolderProposal(root, home ?? homedir(), env),
  };
}

export async function setupFinished(root: string, config: Record<string, unknown>, lines: readonly ParsedLogLine[]): Promise<boolean> {
  const notes = lines.length === 0 && databasesConnected(config) ? (await scanNotes(root)).notes : [];
  return finishedBy(lines, config, ownerPerson(config, notes));
}

function reportAnswer(value: string | undefined): SetupReportAnswer {
  return value !== undefined && REPORT_ANSWERS.includes(value) ? value as SetupReportAnswer : null;
}

function finishedBy(lines: readonly ParsedLogLine[], config: Record<string, unknown>, hasOwnerPerson: boolean): boolean {
  return lines.some((line) => line.pairs.step === "finished") || (lines.length === 0 && databasesConnected(config) && hasOwnerPerson);
}

export function stepsTaken(pairs: Readonly<Record<string, string>> | undefined): { "minutes-prompt": boolean; "brain-assistant": boolean } {
  if (pairs?.credits === undefined) {
    const notionAi = pairs?.notion_ai !== "no";
    return { "minutes-prompt": notionAi, "brain-assistant": notionAi };
  }
  return { "minutes-prompt": (pairs.meetings ?? "").split(",").map((entry) => entry.trim()).includes("notion-ai"), "brain-assistant": pairs.credits === "yes" };
}

export function setupLine(setup: SetupStatus): string | null {
  if (setup.finished) return null;
  const what = ORDER.find(([item]) => item === setup.next)?.[1];
  return `Setup: ${setup.required.done} of ${setup.required.total} done · ${what === undefined ? "" : `next: ${what} · `}say "set up my brain"`;
}

function firstValueOf(at: string, pairs: Readonly<Record<string, string>>): FirstValue {
  const outcome = (check: (typeof FIRST_VALUE_CHECKS)[number]): FirstValueOutcome => {
    const value = pairs[check];
    if (value === undefined) return null;
    if (value === "pass" || value === "fail" || value === "unsuitable" || (value === "skip" && check === "tasks")) return value;
    return "fail";
  };
  return { at, tasks: outcome("tasks"), report: outcome("report"), organised: outcome("organised"), answer: outcome("answer") };
}

function firstValuePasses(firstValue: FirstValue, tasksOff: boolean): boolean {
  return firstValue.report === "pass" && firstValue.organised === "pass" && firstValue.answer === "pass"
    && (firstValue.tasks === "pass" || (tasksOff && firstValue.tasks === "skip"));
}

async function gitValue(root: string, args: string[]): Promise<string> {
  try {
    return (await exec("git", args, { cwd: root, encoding: "utf8" })).stdout.trim();
  } catch {
    return "";
  }
}

async function ownRemote(root: string): Promise<boolean> {
  const top = await workTreeTop(root);
  if (top === null || top !== await realpath(root)) return false;
  return (await gitValue(root, ["remote", "get-url", "origin"])) !== "";
}

function databasesConnected(config: Record<string, unknown>): boolean {
  if (CORE_DATABASES.some((key) => databaseId(config, key) === "")) return false;
  const on = modulesOf(config);
  return MODULES.every((module) => !on[module] || missingFor(config, module).every((piece) => piece === TASKS_FACTORY));
}

function ownerPerson(config: Record<string, unknown>, notes: readonly Note[]): boolean {
  const person = isRecord(config.owner) ? config.owner.person : undefined;
  return typeof person === "string" && person !== "" && notes.some((note) => note.id === person && note.type === "person");
}

async function myRules(root: string): Promise<string[]> {
  let text: string;
  try {
    text = await readFile(join(root, "AGENTS.md"), "utf8");
  } catch {
    return [];
  }
  const lines = text.split(/\r?\n/);
  const end = lines.findIndex((line) => line.trim() === RULES_END);
  if (end === -1) return [];
  const rest = lines.slice(end + 1).join("\n").replace(/<!--[\s\S]*?(?:-->|$)/g, (comment) => comment.replace(/[^\n]/g, ""));
  return rest.split("\n").map((line) => line.trimStart());
}

function dropFolderOf(rules: readonly string[], root: string, home?: string): string | null {
  const line = rules.find((candidate) => candidate.startsWith("Drop folder:"));
  if (line === undefined) return null;
  const path = line.slice("Drop folder:".length).replaceAll("`", "").trim();
  return path === "" ? null : resolve(root, expandPath(path, home));
}

export async function dropFolder(root: string, home?: string): Promise<string | null> {
  return dropFolderOf(await myRules(root), root, home);
}

async function dropFolderExists(rules: readonly string[], root: string, home?: string): Promise<boolean> {
  const path = dropFolderOf(rules, root, home);
  return path !== null && await isDirectory(path);
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

async function canonical(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch {
    return resolve(path);
  }
}

async function dropFolderProposal(root: string, home: string, env: NodeJS.ProcessEnv): Promise<DropFolderProposal> {
  const others = await otherBrains(root, home, env);
  const read = new Set(others.map((other) => other.folder));
  const slug = slugify(basename(root)) || "brain";
  const seen = new Set<string>();
  let defaultReadBy: string | null = null;
  for (let n = 0; ; n += 1) {
    const name = n === 0 ? DEFAULT_DROP_FOLDER : `${slug}${n === 1 ? "" : `-${n}`}-dropbox`;
    if (seen.has(name)) continue;
    seen.add(name);
    const folder = await canonical(join(home, "Documents", name));
    if (n === 0) defaultReadBy = others.find((other) => other.folder === folder)?.brain ?? null;
    if (read.has(folder)) continue;
    return { proposed: `~/Documents/${name}/`, exists: await isDirectory(folder), default_read_by: defaultReadBy, others };
  }
}

async function otherBrains(root: string, home: string, env: NodeJS.ProcessEnv): Promise<OtherBrain[]> {
  const self = await canonical(root);
  const candidates = [await defaultBrain(home), ...await scheduledBrains(env, home)].filter((brain): brain is string => brain !== null);
  const found = new Map<string, OtherBrain>();
  for (const candidate of candidates) {
    const brain = await canonical(candidate);
    if (brain === self || found.has(brain) || !await isDirectory(brain)) continue;
    const path = dropFolderOf(await myRules(brain), brain, home);
    if (path === null) continue;
    found.set(brain, { brain, folder: await canonical(path) });
  }
  return [...found.values()].sort((a, b) => a.brain.localeCompare(b.brain));
}

async function defaultBrain(home: string): Promise<string | null> {
  const path = join(home, ".config", "ultimate-brain", "config.json");
  try {
    const parsed: unknown = JSON.parse(await readFile(path, "utf8"));
    if (!isRecord(parsed) || typeof parsed.brain !== "string" || parsed.brain.trim() === "") return null;
    return resolve(dirname(path), expandPath(parsed.brain, home));
  } catch {
    return null;
  }
}

