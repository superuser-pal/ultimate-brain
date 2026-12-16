import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { schemaProblems } from "./assistant-dismissals.ts";
import type { TagCheck } from "./databases.ts";
import { BrainError } from "./errors.ts";
import type { Note } from "./notes.ts";
import { loadSchemas } from "./schemas.ts";

export const CONNECTED_FOLDER = "_connected";
export const PASSED_PATH = `${CONNECTED_FOLDER}/passed.json`;
export const PULL_APPS = ["gmail", "drive", "slack", "teams", "calendar"] as const;

export type PullApp = (typeof PULL_APPS)[number];

export interface SourceRule {
  app: PullApp;
  take: string;
  tag: string;
  tag_name: string;
  area: string;
  areas?: Array<{ folder: string; area: string }>;
  never?: string[];
  when: "catch-up" | "asked";
  check: TagCheck;
  updated: string;
}

export interface PassedFile {
  rule: "drive";
  key: string;
  path: string;
  digest: string;
  reason: "transient" | "duplicate" | "empty";
  at: string;
}

export interface SkippedItem {
  rule: string;
  digest: string;
  why: "never" | "same" | "failed";
}

export interface PassList {
  files: PassedFile[];
  skipped: SkippedItem[];
}

export interface Connected {
  rules: Map<PullApp, SourceRule>;
  passed: PassList | undefined;
  unreadable: ConnectedProblem[];
  strangers: ConnectedProblem[];
}

export interface ConnectedProblem {
  path: string;
  message: string;
}

export function rulePath(app: PullApp): string {
  return `${CONNECTED_FOLDER}/${app}.json`;
}

export function isPullApp(value: string): value is PullApp {
  return (PULL_APPS as readonly string[]).includes(value);
}

export function readConnected(root: string): Connected {
  const result: Connected = { rules: new Map(), passed: undefined, unreadable: [], strangers: [] };
  for (const file of filesOf(root, result)) {
    const path = `${CONNECTED_FOLDER}/${file}`;
    const app = file.replace(/\.json$/, "");
    const isRule = file.endsWith(".json") && isPullApp(app);
    if (!isRule && path !== PASSED_PATH) {
      result.strangers.push({ path, message: `${path} is not a source rule or the pass list` });
      continue;
    }
    let value: unknown;
    try {
      value = JSON.parse(readFileSync(join(root, path), "utf8"));
    } catch {
      result.unreadable.push({ path, message: `${path} isn't readable JSON` });
      continue;
    }
    const validate = loadSchemas().connected(isRule ? "rule" : "passList");
    if (!validate(value)) {
      for (const problem of schemaProblems(validate.errors)) result.unreadable.push({ path, message: `${path} ${problem.pointer || "/"}: ${problem.message}` });
    } else if (!isRule) result.passed = value as PassList;
    else if ((value as SourceRule).app !== app) result.unreadable.push({ path, message: `${path} /app: must be ${app}, the file's name` });
    else result.rules.set(app, value as SourceRule);
  }
  return result;
}

function filesOf(root: string, result: Connected): string[] {
  try {
    return readdirSync(join(root, CONNECTED_FOLDER)).sort();
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) result.unreadable.push({ path: CONNECTED_FOLDER, message: `${CONNECTED_FOLDER} can't be read` });
    return [];
  }
}

export function requireConnected(root: string): Connected {
  const connected = readConnected(root);
  const [first] = connected.unreadable;
  if (first !== undefined) throw new BrainError("CONNECTED_UNREADABLE", `${first.message}; nothing was written (brain lint lists every problem)`, connected.unreadable);
  return connected;
}

export function connectedProblems(root: string, notes: readonly Note[]): ConnectedProblem[] {
  const { rules, passed, unreadable, strangers } = readConnected(root);
  const problems = [...unreadable, ...strangers];
  const areas = new Set(notes.filter((note) => note.type === "area").map((note) => note.id));
  for (const [app, rule] of rules) {
    for (const area of new Set([rule.area, ...(rule.areas ?? []).map((entry) => entry.area)])) {
      if (!areas.has(area)) problems.push({ path: rulePath(app), message: `${rulePath(app)} names the Area ${area}, which doesn't exist` });
    }
  }
  const ruleFiles = new Set<string>([...rules.keys(), ...unreadable.map((problem) => /^_connected\/(\w+)\.json$/.exec(problem.path)?.[1] ?? "")]);
  const add = (message: string) => problems.push({ path: PASSED_PATH, message: `${PASSED_PATH} ${message}` });
  passed?.files.forEach((file, index, files) => {
    if (!ruleFiles.has(file.rule)) add(`/files/${index}: its rule ${file.rule} has no file`);
    if (files.findIndex((other) => other.key === file.key) !== index) add(`/files/${index}: the key ${file.key} is repeated`);
  });
  passed?.skipped.forEach((item, index, items) => {
    if (items.findIndex((other) => other.rule === item.rule && other.digest === item.digest) !== index) add(`/skipped/${index}: the rule and digest are repeated`);
  });
  return problems;
}

function byText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function serializePassList({ files, skipped }: PassList): string {
  const sorted = {
    files: [...files].sort((a, b) => byText(a.key, b.key)).map(({ rule, key, path, digest, reason, at }) => ({ rule, key, path, digest, reason, at })),
    skipped: [...skipped].sort((a, b) => byText(a.rule, b.rule) || byText(a.digest, b.digest)).map(({ rule, digest, why }) => ({ rule, digest, why })),
  };
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

const RULE_KEYS = ["app", "take", "tag", "tag_name", "area", "areas", "never", "when", "check", "updated"] as const;

export function orderedRule(rule: SourceRule): SourceRule {
  return Object.fromEntries(RULE_KEYS.filter((key) => rule[key] !== undefined).map((key) => [key, rule[key]])) as unknown as SourceRule;
}

export function serializeRule(rule: SourceRule): string {
  return `${JSON.stringify(orderedRule(rule), null, 2)}\n`;
}
