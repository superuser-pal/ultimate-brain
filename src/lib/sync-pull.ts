import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { hostname } from "node:os";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { databaseId, modulesOf } from "./modules.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { withRecordsLock } from "./records-lock.ts";
import { processAlive, RUNS_DIR } from "./run-log.ts";
import { formatTimestamp, normalizeTimestamp } from "./time.ts";
import { brainLabel, hashOf } from "./weekly-state.ts";
import { textHash } from "./wording.ts";
import type { Workspace } from "./workspace.ts";

export const PULL_PATH = `${RUNS_DIR}/sync.json`;
export const PULL_LIMIT_MS = 3 * 3_600_000;

export interface Outcome { result: string; reason?: string; proposal?: string }
export interface ApplyOptions { record_only: boolean; skip_conflicted: boolean }
export interface Attempt { id: string; pid: number; host: string }
export interface PlanRun {
  id: string;
  options: ApplyOptions;
  started: string;
  finished: string | null;
  items: Record<string, Outcome>;
  notes: Record<string, string>;
  attempt?: Attempt;
}
export interface CutOffDatabase { id: string; whole: string }
export interface CutOff { at: string; databases: Record<string, CutOffDatabase> }
export interface Pull {
  version: 1;
  snapshot: { digest: string; as_of: string; read_from: string };
  published_at: string | null;
  plans: PlanRun[];
  cut_off?: CutOff;
}
export type PullState = { state: "missing" } | { state: "unreadable" } | { state: "read"; pull: Pull };

export interface DatabaseRead { database: string; expected: boolean; finished: boolean; since?: string }
export interface SnapshotBinding { version: 2; brain: string; read_from: string; reads: DatabaseRead[]; digest: string }

export interface Binding {
  version: 1;
  id: string;
  brain: string;
  snapshot: string | null;
  read_from: string | null;
  compared: string[];
  baseline: string | null;
  options: Record<string, unknown>;
  cut_off?: CutOff;
}

export const ALWAYS_WHOLE = new Set(["goals", "key_results", "tasks"]);
export const WHOLE_READ_EVERY_MS = 7 * 24 * 3_600_000;
const CUT_OFF_MARGIN_MS = 10 * 60_000;

const PULL_AGAIN = "read Notion again (with your Notion token saved: brain sync pull, then brain sync plan; without it: brain sync snapshot, then brain sync plan)";

export function jsonHash(value: unknown): string {
  return hashOf(JSON.parse(JSON.stringify(value)));
}

const isHash = (value: unknown): value is string => typeof value === "string" && /^sha256:[0-9a-f]{64}$/.test(value);
const isTime = (value: unknown): value is string => normalizeTimestamp(value) !== undefined;

function isOutcome(value: unknown): value is Outcome {
  return isRecord(value) && typeof value.result === "string" && (value.reason === undefined || typeof value.reason === "string") && (value.proposal === undefined || typeof value.proposal === "string");
}

function isPlanRun(value: unknown): value is PlanRun {
  return isRecord(value) && isHash(value.id) && isRecord(value.options) && typeof value.options.record_only === "boolean" && typeof value.options.skip_conflicted === "boolean"
    && isTime(value.started) && (value.finished === null || isTime(value.finished))
    && isRecord(value.items) && Object.values(value.items).every(isOutcome)
    && isRecord(value.notes) && Object.values(value.notes).every(isHash)
    && (value.attempt === undefined || (isRecord(value.attempt) && typeof value.attempt.id === "string" && Number.isInteger(value.attempt.pid) && typeof value.attempt.host === "string"));
}

function isCutOff(value: unknown): value is CutOff {
  return isRecord(value) && isTime(value.at) && isRecord(value.databases)
    && Object.values(value.databases).every((entry) => isRecord(entry) && typeof entry.id === "string" && entry.id !== "" && isTime(entry.whole));
}

function isPull(value: unknown): value is Pull {
  return isRecord(value) && value.version === 1 && isRecord(value.snapshot) && isHash(value.snapshot.digest) && isTime(value.snapshot.as_of) && isTime(value.snapshot.read_from)
    && (value.published_at === null || isTime(value.published_at)) && Array.isArray(value.plans) && value.plans.every(isPlanRun)
    && (value.cut_off === undefined || isCutOff(value.cut_off));
}

export async function readPull(root: string): Promise<PullState> {
  let text: string;
  try {
    text = await readFile(join(root, PULL_PATH), "utf8");
  } catch (error) {
    return { state: (error as NodeJS.ErrnoException).code === "ENOENT" ? "missing" : "unreadable" };
  }
  try {
    const value: unknown = JSON.parse(text);
    return isPull(value) ? { state: "read", pull: value } : { state: "unreadable" };
  } catch {
    return { state: "unreadable" };
  }
}

export async function writePull(root: string, pull: Pull): Promise<void> {
  await ensureDirectory(root, RUNS_DIR);
  await atomicWriteFile(root, PULL_PATH, `${JSON.stringify(pull, null, 2)}\n`);
}

export function recordSnapshot(root: string, snapshot: { as_of: string; read_from: string; digest: string }): Promise<void> {
  return withRecordsLock(root, PULL_PATH, async () => {
    const before = await readPull(root);
    await writePull(root, {
      version: 1,
      snapshot: { digest: snapshot.digest, as_of: snapshot.as_of, read_from: snapshot.read_from },
      published_at: before.state === "read" ? before.pull.published_at : null,
      plans: [],
      ...(before.state === "read" && before.pull.cut_off !== undefined ? { cut_off: before.pull.cut_off } : {}),
    });
  });
}

export function recordPublication(root: string, now: Date): Promise<void> {
  return withRecordsLock(root, PULL_PATH, async () => {
    const before = await readPull(root);
    if (before.state === "read") await writePull(root, { ...before.pull, published_at: formatTimestamp(now) });
  });
}

export type SavePlanRun = (run: PlanRun) => Promise<void>;

const otherApply = () => new BrainError("PLAN_STALE", "Another sync apply is applying this plan: let it end, then run the same command to see its outcomes or resume it", { reason: "OTHER_APPLY" });
const entryText = (pull: Pull, id: string): string | null => {
  const entry = pull.plans.find((run) => run.id === id);
  return entry === undefined ? null : JSON.stringify(entry);
};

export function appliedWhole(run: PlanRun): boolean {
  return run.finished !== null && Object.values(run.items).every((item) => item.result !== "skipped" && item.result !== "failed");
}

export function planRunSaver(root: string, digest: string, pulled: PullState, id: string, cutOff?: CutOff): SavePlanRun {
  const seenPlans = pulled.state === "read" ? pulled.pull.plans : [];
  const seenLast = seenPlans.at(-1)?.id ?? null;
  let last = pulled.state === "read" ? entryText(pulled.pull, id) : null;
  const attempt: Attempt = { id: randomBytes(8).toString("hex"), pid: process.pid, host: hostname() };
  return (run) => withRecordsLock(root, PULL_PATH, async () => {
    const before = await readPull(root);
    if (before.state !== "read" || before.pull.snapshot.digest !== digest) throw new BrainError("PLAN_OTHER_SNAPSHOT", `A newer pull replaced this plan's while it was being applied: ${PULL_AGAIN}`);
    if (entryText(before.pull, run.id) !== last) throw otherApply();
    if (last === null && (before.pull.plans.at(-1)?.id ?? null) !== seenLast) throw new BrainError("PLAN_STALE", "Another plan of the same pull was started while this one was checked: run brain sync plan again on the same snapshot", { reason: "BASELINE_CHANGED" });
    const saved: PlanRun = { ...run, attempt };
    const known = last !== null;
    await writePull(root, { ...before.pull, plans: known ? before.pull.plans.map((entry) => (entry.id === run.id ? saved : entry)) : [...before.pull.plans, saved], ...(cutOff !== undefined && appliedWhole(run) ? { cut_off: cutOff } : {}) });
    last = JSON.stringify(saved);
  });
}

export function appliedElsewhere(run: PlanRun): boolean {
  const attempt = run.attempt;
  return attempt !== undefined && run.finished === null && attempt.host === hostname() && attempt.pid !== process.pid && processAlive(attempt.pid);
}

export function compactDatabaseId(id: string): string {
  return id.replaceAll("-", "").toLowerCase();
}

function configuredId(config: Record<string, unknown>, database: string): string {
  const notion = isRecord(config.notion) ? config.notion : {};
  const tasks = isRecord(notion.tasks) ? notion.tasks : {};
  return compactDatabaseId(database === "tasks" ? (typeof tasks.database === "string" ? tasks.database : "") : databaseId(config, database));
}

export function cutOffOf(config: Record<string, unknown>, pulled: PullState, database: string, readAt: string): string | null {
  if (pulled.state !== "read" || pulled.pull.cut_off === undefined || ALWAYS_WHOLE.has(database)) return null;
  const { at, databases } = pulled.pull.cut_off;
  const entry = databases[database];
  const id = configuredId(config, database);
  if (entry === undefined || id === "" || compactDatabaseId(entry.id) !== id) return null;
  return Date.parse(readAt) - Date.parse(entry.whole) > WHOLE_READ_EVERY_MS ? null : at;
}

export function cutOffs(config: Record<string, unknown>, pulled: PullState, databases: readonly string[], readAt: string): Record<string, string | null> {
  return Object.fromEntries(databases.map((database) => [database, cutOffOf(config, pulled, database, readAt)]));
}

function wholeMinute(ms: number): string {
  return formatTimestamp(new Date(Math.floor(ms / 60_000) * 60_000));
}

export function nextCutOff(config: Record<string, unknown>, previous: CutOff | undefined, snapshot: { read_from: string; reads: readonly DatabaseRead[] }, asking: ReadonlyArray<string | null>): CutOff {
  const times = [Date.parse(snapshot.read_from) - CUT_OFF_MARGIN_MS, ...asking.filter((time): time is string => time !== null).map((time) => Date.parse(time))];
  const databases: Record<string, CutOffDatabase> = {};
  for (const read of snapshot.reads) {
    if (read.database === "tasks") continue;
    const id = configuredId(config, read.database);
    if (id === "") continue;
    const before = previous?.databases[read.database];
    const whole = read.since === undefined ? snapshot.read_from : before !== undefined && compactDatabaseId(before.id) === id ? before.whole : undefined;
    if (whole !== undefined) databases[read.database] = { id, whole };
  }
  return { at: wholeMinute(Math.min(...times)), databases };
}

export function expectedDatabases(config: Record<string, unknown>): string[] {
  const modules = modulesOf(config);
  const notion = isRecord(config.notion) ? config.notion : {};
  const databases = isRecord(notion.databases) ? notion.databases : {};
  const tasks = isRecord(notion.tasks) ? notion.tasks : {};
  const filled = (value: unknown): boolean => typeof value === "string" && value !== "";
  const documentAsked = isRecord(tasks.properties) && filled(tasks.properties.document_asked);
  const expected: Array<[string, boolean]> = [
    ["areas", filled(databases.areas)],
    ["projects", filled(databases.projects)],
    ["people", filled(databases.people)],
    ["inbox", filled(databases.inbox)],
    ["domains", modules.domains && filled(databases.domains)],
    ["orgs", modules.orgs && filled(databases.orgs)],
    ["documents", modules.documents && databaseId(config, "documents") !== ""],
    ["goals", modules.planning && filled(databases.goals)],
    ["key_results", modules.planning && filled(databases.key_results)],
    ["tasks", modules.tasks && modules.documents && documentAsked && filled(tasks.database)],
  ];
  return expected.filter(([, on]) => on).map(([name]) => name).sort(compareCodePoints);
}

export function requireEveryRead(expected: readonly string[], reads: readonly DatabaseRead[]): void {
  const finished = new Set(reads.filter((read) => read.finished).map((read) => read.database));
  const missing = expected.filter((name) => !finished.has(name));
  if (missing.length > 0) throw new BrainError("SNAPSHOT_INCOMPLETE", `Notion was not read in full: no finished read of ${missing.join(", ")}. Read every expected database to its last page and run brain sync snapshot again.`, { missing });
}

export function snapshotDigest(snapshot: Record<string, unknown>): string {
  const { digest: _digest, ...rest } = snapshot;
  return jsonHash(rest);
}

function notCurrent(reason: string, message: string): BrainError {
  return new BrainError("SNAPSHOT_NOT_CURRENT", `${message}: ${PULL_AGAIN}`, { reason });
}

export function requireRecordedSnapshot(input: unknown, digest: string, pulled: PullState): { pull: Pull; snapshot: SnapshotBinding } {
  if (pulled.state !== "read" || !isRecord(input) || input.digest !== digest || pulled.pull.snapshot.digest !== digest) throw notCurrent("NOT_RECORDED", "This snapshot is not this computer's newest pull");
  return { pull: pulled.pull, snapshot: input as unknown as SnapshotBinding };
}

export function requireNothingPublishedSince(pull: Pull, matched: readonly Note[]): void {
  const readFrom = pull.snapshot.read_from;
  const since = (value: unknown): boolean => { const time = normalizeTimestamp(value); return time !== undefined && time >= readFrom; };
  if (since(pull.published_at) || matched.some((note) => since(note.attributes.last_synced))) throw notCurrent("PUBLISHED_SINCE", "The brain published to Notion after this snapshot was read");
}

export function baselineOf(workspace: Workspace, compared: readonly string[], plans: readonly PlanRun[]): string {
  const hashes = (notes: ReadonlyArray<readonly [string, Note | undefined]>) => Object.fromEntries(notes.map(([id, note]) => [id, note === undefined ? null : textHash(note.raw)]));
  const byId = new Map(workspace.notes.map((note) => [note.id, note]));
  const pending = workspace.notes.filter((note) => note.type === "proposal" && ["notion_correction", "tracked_task", "orphan"].includes(String(note.attributes.kind)) && note.attributes.status === "pending");
  return jsonHash({ notes: hashes(compared.map((id) => [id, byId.get(id)] as const)), pending: hashes(pending.map((note) => [note.id, note] as const)), plan: plans.at(-1)?.id ?? null });
}

export function planId(plan: Record<string, unknown>): string {
  const { id: _id, ...binding } = isRecord(plan.binding) ? plan.binding : {};
  return jsonHash({ ...plan, binding });
}

export function bindPlan<T extends object>(plan: T, binding: Omit<Binding, "version" | "id">): T & { binding: Binding } {
  const unsigned = { ...plan, binding: { version: 1 as const, ...binding } };
  const { version, ...rest } = unsigned.binding;
  return { ...plan, binding: { version, id: planId(unsigned), ...rest } };
}

function isBinding(value: unknown): value is Binding {
  if (!isRecord(value) || value.version !== 1 || !isHash(value.id) || typeof value.brain !== "string" || !isRecord(value.options)) return false;
  if (!Array.isArray(value.compared) || !value.compared.every((id) => typeof id === "string")) return false;
  if (value.cut_off !== undefined && !isCutOff(value.cut_off)) return false;
  return isHash(value.snapshot) && isTime(value.read_from) && isHash(value.baseline);
}

function planInvalid(reason: string, message: string, details: Record<string, unknown> = {}): BrainError {
  return new BrainError("PLAN_INVALID", message, { reason, ...details });
}

export function requireOwnPlan(plan: Record<string, unknown>, root: string): Binding {
  if (plan.binding === undefined) throw planInvalid("NO_BINDING", `This plan is from before 0.20.0: ${PULL_AGAIN}`);
  const binding = plan.binding;
  if (isRecord(binding) && isRecord(binding.options) && (binding.options.review_transition === true || binding.options.questions_transition === true)) throw planInvalid("TRANSITION_PLAN", "This plan is the 0.16.0 Notion migration's one read of Review or Questions, which this version no longer applies: a brain still on that migration runs it with the latest 0.16.x");
  if (!isBinding(binding) || planId(plan) !== binding.id) throw planInvalid("EDITED", "This plan was changed after sync plan made it: save sync plan's data again as it came, or plan again");
  if (binding.brain !== brainLabel(root)) throw planInvalid("OTHER_BRAIN", "This plan was made for another brain, or another copy of it: pull in this brain");
  return binding;
}

export function fullyApplied(run: PlanRun): boolean {
  return run.finished !== null && Object.values(run.items).every((item) => item.result !== "failed");
}

export function requireApplicable(binding: Binding, pulled: PullState, options: ApplyOptions, workspace: Workspace): PlanRun | undefined {
  if (pulled.state !== "read") throw new BrainError("PLAN_OTHER_SNAPSHOT", `This computer has no readable record of the pull this plan was made from: ${PULL_AGAIN}`);
  if (pulled.pull.snapshot.digest !== binding.snapshot) throw new BrainError("PLAN_OTHER_SNAPSHOT", "This plan was made from an older pull: run brain sync plan on the newest snapshot");
  const plans = pulled.pull.plans;
  const at = plans.findIndex((run) => run.id === binding.id);
  if (at === -1) {
    if (baselineOf(workspace, binding.compared, plans) !== binding.baseline) throw new BrainError("PLAN_STALE", "The brain changed since this plan was made, or another plan of the same pull was started: run brain sync plan again on the same snapshot", { reason: "BASELINE_CHANGED" });
    return undefined;
  }
  const run = plans[at]!;
  if (fullyApplied(run)) throw new BrainError("PLAN_APPLIED", `This plan was fully applied at ${run.finished}: its outcomes stand, and a new edit needs a new pull`, { plan: run.id, finished: run.finished });
  if (at !== plans.length - 1) throw new BrainError("PLAN_STALE", "A later plan of the same pull was started: use that one", { reason: "OTHER_PLAN" });
  if (appliedElsewhere(run)) throw otherApply();
  if (run.options.record_only !== options.record_only || run.options.skip_conflicted !== options.skip_conflicted) throw planInvalid("OTHER_OPTIONS", "This plan was started with other options: run it with the same --record-only and --skip-conflicted", { options: run.options });
  return run;
}

export function pullRequired(reason: string, message: string): BrainError {
  return new BrainError("PULL_REQUIRED", message, { reason });
}

function requireWithinLimit(time: string, now: Date, what: string): void {
  const age = Date.parse(formatTimestamp(now)) - Date.parse(time);
  if (age < 0 || age > PULL_LIMIT_MS) throw pullRequired("TOO_OLD", `${what} is ${age < 0 ? "dated after now" : "more than 3 hours old"}: ${PULL_AGAIN}`);
}

export function requirePublishable(binding: Binding, pulled: PullState, now: Date): void {
  if (pulled.state !== "read") throw pullRequired("NO_RECORD", `This computer has no readable record of a pull: ${PULL_AGAIN}`);
  const { snapshot, plans } = pulled.pull;
  if (binding.snapshot !== snapshot.digest) throw pullRequired("OTHER_SNAPSHOT", `This plan is not from the newest pull: ${PULL_AGAIN}`);
  requireWithinLimit(snapshot.read_from, now, "The read of Notion");
  const last = plans.at(-1);
  if (last === undefined) return;
  if (last.id !== binding.id) throw pullRequired("OTHER_PLAN", "Another plan of the same pull was started last: publish with that one");
  if (last.finished === null) throw pullRequired("APPLY_UNFINISHED", "The plan's apply stopped halfway: run brain sync apply on it again, then publish");
}

export function requireSamePull(earlier: { rendered_at: string; snapshot: string | null }, pulled: PullState, now: Date): void {
  if (pulled.state === "unreadable" || (pulled.state === "missing" && earlier.snapshot !== null)) throw pullRequired("NO_RECORD", `This computer has no readable record of a pull: ${PULL_AGAIN}`);
  if (earlier.snapshot !== (pulled.state === "read" ? pulled.pull.snapshot.digest : null)) throw pullRequired("OTHER_SNAPSHOT", "A newer pull was made since that render: render --changed with the newest pull's plan");
  if (pulled.state === "read" && earlier.snapshot !== null) requireWithinLimit(pulled.pull.snapshot.read_from, now, "The read of Notion");
  else requireWithinLimit(earlier.rendered_at, now, "The earlier render");
}

export function outcomesOf(pulled: PullState, binding: Binding): Record<string, Outcome> {
  return pulled.state === "read" ? pulled.pull.plans.find((run) => run.id === binding.id)?.items ?? {} : {};
}
