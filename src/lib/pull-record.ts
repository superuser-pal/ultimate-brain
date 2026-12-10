import type { PassedFile, PassList, SkippedItem } from "./connected.ts";
import { assertNoProblems, isRecord, unknownKeys, type InputProblem } from "./input.ts";
import type { LogEntry } from "./log.ts";
import { UNREAD_KINDS, type PlannedItem, type PullPlan } from "./pull-plan.ts";
import { withoutKeys } from "./pulled-keys.ts";

const LISTS = ["taken", "never", "same", "failed"] as const;
const REASONS = ["transient", "duplicate", "empty"];
const DIGEST = /^sha256:[0-9a-f]{64}$/;

export interface PullResult {
  plan: PullPlan;
  taken: string[];
  never: string[];
  same: string[];
  failed: string[];
  passed: Array<{ key: string; reason: PassedFile["reason"] }>;
}

function isCount(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) >= 0;
}

function planProblems(plan: unknown, rule: string): InputProblem[] {
  if (!isRecord(plan)) return [{ pointer: "/plan", message: "must be the data of pull plan" }];
  const problems: InputProblem[] = [];
  const check = (key: string, valid: boolean) => { if (!valid) problems.push({ pointer: `/plan/${key}`, message: "is not what pull plan returned" }); };
  if (plan.rule !== rule) problems.push({ pointer: "/plan/rule", message: `must be ${rule}` });
  check("refused", typeof plan.refused === "boolean");
  for (const key of ["untagged", "listed", "left_out", "duplicate", "passed", "taken", "left"]) check(key, isCount(plan[key]));
  if (plan.refused === true) check("untagged", plan.untagged !== 0);
  check("repeated", Array.isArray(plan.repeated));
  check("unread", isRecord(plan.unread) && Object.entries(plan.unread).every(([kind, count]) => (UNREAD_KINDS as readonly string[]).includes(kind) && isCount(count)));
  check("stale", Array.isArray(plan.stale) && plan.stale.every((digest) => typeof digest === "string" && DIGEST.test(digest)));
  const isItem = (item: unknown) => isRecord(item) && typeof item.key === "string" && (plan.rule !== "drive" || typeof item.path === "string") && [item.digest, item.never_digest].every((digest) => typeof digest === "string" && DIGEST.test(digest));
  check("batches", Array.isArray(plan.batches) && plan.batches.every((batch) => isRecord(batch) && Array.isArray(batch.items) && batch.items.every(isItem)));
  return problems;
}

export function plannedItems(plan: PullPlan): Map<string, PlannedItem> {
  return new Map(plan.batches.flatMap((batch) => batch.items).map((item) => [item.key, item]));
}

export function checkResult(input: unknown, rule: string, sourceKeys: ReadonlySet<string>): PullResult {
  if (!isRecord(input)) assertNoProblems([{ pointer: "", message: "must be an object with the plan" }]);
  const record = input as Record<string, unknown>;
  assertNoProblems([...unknownKeys(record, ["plan", ...LISTS, "passed"], ""), ...planProblems(record.plan, rule)]);
  const plan = record.plan as unknown as PullPlan;
  const planned = plannedItems(plan);
  const given = new Set<string>();
  const problems: InputProblem[] = [];
  const checkKey = (key: unknown, pointer: string) => {
    if (typeof key !== "string" || !planned.has(key)) problems.push({ pointer, message: "is not an item of the plan" });
    else if (given.has(key)) problems.push({ pointer, message: "is given twice" });
    else given.add(key);
  };
  const listOf = (name: string): unknown[] => {
    const value = record[name] ?? [];
    if (Array.isArray(value)) return value;
    problems.push({ pointer: `/${name}`, message: "must be a list" });
    return [];
  };
  for (const name of LISTS) listOf(name).forEach((key, index) => {
    checkKey(key, `/${name}/${index}`);
    if (name === "taken" && planned.has(String(key)) && !sourceKeys.has(String(key))) problems.push({ pointer: `/taken/${index}`, message: "has no source in the brain: write it with note new first" });
  });
  listOf("passed").forEach((entry, index) => {
    const pointer = `/passed/${index}`;
    if (rule !== "drive") problems.push({ pointer, message: "goes only with drive" });
    else if (!isRecord(entry)) problems.push({ pointer, message: "must be an object with key and reason" });
    else {
      problems.push(...unknownKeys(entry, ["key", "reason"], pointer));
      checkKey(entry.key, `${pointer}/key`);
      if (!REASONS.includes(String(entry.reason))) problems.push({ pointer: `${pointer}/reason`, message: `must be one of ${REASONS.join(", ")}` });
    }
  });
  assertNoProblems(problems);
  return { plan, taken: [], never: [], same: [], failed: [], passed: [], ...record } as PullResult;
}

export function updatedPassList(before: PassList, result: PullResult, at: string, liveRules: ReadonlySet<string>): { list: PassList; skippedAdded: number } {
  const { plan } = result;
  const items = plannedItems(plan);
  const passedFiles = result.passed.map(({ key, reason }): PassedFile => ({ rule: "drive", key, path: withoutKeys(items.get(key)!.path!), digest: items.get(key)!.digest, reason, at }));
  const passedKeys = new Set(passedFiles.map((file) => file.key));
  const settled = new Set([...result.taken, ...result.never, ...result.same, ...passedKeys].map((key) => items.get(key)!.digest));
  const stale = new Set(plan.refused ? [] : plan.stale);
  const kept = before.skipped.filter((entry) => liveRules.has(entry.rule) && !(entry.rule === plan.rule && (stale.has(entry.digest) || (entry.why === "failed" && settled.has(entry.digest)))));
  const added = [
    ...result.never.map((key): SkippedItem => ({ rule: plan.rule, digest: items.get(key)!.never_digest, why: "never" })),
    ...result.same.map((key): SkippedItem => ({ rule: plan.rule, digest: items.get(key)!.digest, why: "same" })),
    ...result.failed.map((key): SkippedItem => ({ rule: plan.rule, digest: items.get(key)!.digest, why: "failed" })),
  ].filter((entry) => !kept.some((other) => other.rule === entry.rule && other.digest === entry.digest && other.why === entry.why));
  const replaced = new Set(added.map((entry) => entry.digest));
  return {
    list: {
      files: [...before.files.filter((file) => !passedKeys.has(file.key)), ...passedFiles],
      skipped: [...kept.filter((entry) => entry.rule !== plan.rule || !replaced.has(entry.digest)), ...added],
    },
    skippedAdded: added.length,
  };
}

export function pullLogEntry(result: PullResult): LogEntry {
  const { plan } = result;
  const unread = UNREAD_KINDS.flatMap((kind) => (plan.unread[kind] === undefined ? [] : [`${kind}:${plan.unread[kind]}`])).join(",");
  const pairs: Array<readonly [string, string | number]> = plan.refused
    ? [["rule", plan.rule], ["listed", plan.listed], ["untagged", plan.untagged], ["refused", "yes"]]
    : [
      ["rule", plan.rule], ["listed", plan.listed], ["taken", result.taken.length], ["duplicate", plan.duplicate + result.same.length], ["passed", plan.passed + result.passed.length],
      ["left_out", plan.left_out + result.never.length], ["repeated", plan.repeated.length], ...(unread === "" ? [] : [["unread", unread] as const]), ["left", plan.left], ["failed", result.failed.length], ["refused", "no"],
    ];
  return { op: "pull", id: "-", title: "", pairs };
}
