import { appendFile, mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { openBrain } from "../src/lib/brain.ts";
import { baselineOf, bindPlan, bindTransition, expectedDatabases, readPull } from "../src/lib/sync-pull.ts";
import { brainLabel } from "../src/lib/weekly-state.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { brain as cli, type CliRun } from "./helpers.ts";

type Json = Record<string, any>;

const TRANSITION = ["decisions", "review_pending", "review_decisions", "review_held", "review_revisions", "review_row_revisions", "review_untouched"];
const EMPTY_REPLY = JSON.stringify({ object: "list", results: [], has_more: false, next_cursor: null });

const UNDATED_RENDER = "2027-06-01T09:00:00Z";
const secondBefore = (time: number): string => new Date(time - 1000).toISOString();

const isObject = (value: unknown): value is Json => value !== null && typeof value === "object" && !Array.isArray(value);
const optionOf = (args: readonly string[], name: string): string | undefined => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
const withOption = (args: readonly string[], name: string, value: string): string[] => args.includes(name) ? args.map((arg, index) => args[index - 1] === name ? value : arg) : [...args, name, value];
const readJson = async (path: string | undefined): Promise<unknown> => path === undefined || path === "-" ? undefined : readFile(path, "utf8").then(JSON.parse).catch(() => undefined);

async function inFolder<T>(work: (folder: string) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), "brain-pull-"));
  try {
    return await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

export async function emptyReplies(dir: string, folder: string, readAt: string, except: readonly string[] = []): Promise<string> {
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8")) as Json;
  for (const database of expectedDatabases(config)) {
    if (except.includes(database)) continue;
    const path = join(folder, `${database}.empty.1.json`);
    await writeFile(path, EMPTY_REPLY);
    await utimes(path, new Date(readAt), new Date(readAt));
  }
  return folder;
}

export async function ignoreRuns(dir: string): Promise<void> {
  await appendFile(join(dir, ".gitignore"), "_runs/\n");
}

export function asIfPlanned<T extends object>(edited: T): Omit<T, "binding"> {
  const { binding: _binding, ...plan } = edited as T & { binding?: unknown };
  return plan;
}

export async function pull(dir: string, asOf: string, rows: readonly unknown[], output: string): Promise<CliRun> {
  return inFolder(async (folder) => {
    const replies = await emptyReplies(dir, join(folder, "replies"), asOf);
    const rowsFile = join(folder, "rows.json");
    await writeFile(rowsFile, JSON.stringify({ rows }));
    return cli(["sync", "snapshot", "--brain", dir, "--now", asOf, "--input", replies, "--input", rowsFile, "--output", output, "--json"]);
  });
}

async function bindByHand(dir: string, plan: Json, now: string, folder: string): Promise<Json> {
  const brain = await openBrain({ brainFlag: dir, env: {} });
  if (TRANSITION.some((key) => Array.isArray(plan[key]) && plan[key].length > 0)) return bindTransition(brain.root, plan, { review_transition: true, questions_transition: false });
  await pull(dir, now, [], join(folder, "snapshot.json"));
  const pulled = await readPull(brain.root);
  if (pulled.state !== "read") return plan;
  const compared = [...new Set((Array.isArray(plan.updates) ? plan.updates : []).map((item: Json) => String(item.id)))].sort();
  return bindPlan(plan, {
    brain: brainLabel(brain.root), snapshot: pulled.pull.snapshot.digest, read_from: pulled.pull.snapshot.read_from, compared,
    baseline: baselineOf(await Workspace.open(brain), compared, pulled.pull.plans), options: { review_transition: false, questions_transition: false },
  });
}

export async function emptyPlan(dir: string, now: string, output: string): Promise<void> {
  const snapshot = `${output}.snapshot`;
  const read = await pull(dir, now, [], snapshot);
  if (read.code !== 0) throw new Error(read.stdout);
  const planned = await cli(["sync", "plan", "--brain", dir, "--input", snapshot, "--json"]);
  if (planned.code !== 0) throw new Error(planned.stdout);
  await writeFile(output, JSON.stringify(planned.json.data));
}

async function recordASecondEarlier(args: readonly string[], run: (args: readonly string[]) => Promise<CliRun>): Promise<CliRun> {
  const given = await readJson(optionOf(args, "--input"));
  if (!isObject(given) || !Array.isArray(given.records)) return run(args);
  const earlier = (time: unknown): unknown => typeof time === "string" && Number.isFinite(Date.parse(time)) ? secondBefore(Date.parse(time)) : time;
  const records = given.records.map((entry) => isObject(entry) && !String(entry.id).startsWith("fac-") ? { ...entry, synced_at: earlier(entry.synced_at) } : entry);
  const now = optionOf(args, "--now") ?? given.records.find((entry) => isObject(entry) && typeof entry.synced_at === "string")?.synced_at;
  return inFolder(async (folder) => {
    const own = join(folder, "records.json");
    await writeFile(own, JSON.stringify({ ...given, records }));
    const moved = withOption(args, "--input", own);
    return run(now === undefined ? moved : withOption(moved, "--now", String(earlier(now))));
  });
}

export const brain: typeof cli = async (args, ...rest) => {
  const dir = optionOf(args, "--brain");
  const transition = args.includes("--review-transition") || args.includes("--questions-transition");
  if (args[0] !== "sync" || dir === undefined || transition || !["plan", "apply", "render", "record"].includes(args[1] ?? "")) return cli(args, ...rest);
  if (args[1] === "record") return recordASecondEarlier(args, (moved) => cli(moved, ...rest));
  return inFolder(async (folder) => {
    const now = optionOf(args, "--now") ?? UNDATED_RENDER;
    const own = join(folder, "input.json");
    if (args[1] === "plan") {
      const given = await readJson(optionOf(args, "--input"));
      if (!isObject(given) || Object.keys(given).sort().join() !== "as_of,rows" || !Array.isArray(given.rows)) return cli(args, ...rest);
      const read = await pull(dir, given.as_of, given.rows, own).catch(() => undefined);
      return cli(read?.code === 0 ? withOption(args, "--input", own) : args, ...rest);
    }
    const option = args[1] === "apply" ? "--input" : "--plan";
    const given = await readJson(optionOf(args, option));
    if (isObject(given) && given.binding === undefined && given.question_status === undefined) {
      await writeFile(own, JSON.stringify(await bindByHand(dir, given, now, folder)));
      return cli(withOption(args, option, own), ...rest);
    }
    const chosen = ["--plan", "--first", "--preview", "--pending", "--skip-conflicted"].some((name) => args.includes(name));
    if (args[1] === "apply" || chosen) return cli(args, ...rest);
    await emptyPlan(dir, now, own);
    return cli(withOption(withOption(args, "--now", now), "--plan", own), ...rest);
  });
};
