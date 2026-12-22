import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

import { CLOSED_TASKS_PATH, closedConfig, closedQuery, minuteOf, parsePlan, planClosed, questionOf, readStore, recordAnswers, recordTaken, serializeStore, type ClosedInput } from "../lib/closed-tasks.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile, ensureDirectory } from "../lib/fs-safe.ts";
import { readJsonInput } from "../lib/input.ts";
import { appendLog } from "../lib/log.ts";
import { modulesOf } from "../lib/modules.ts";
import { formatTimestamp } from "../lib/time.ts";
import { Workspace } from "../lib/workspace.ts";
import type { Brain } from "../lib/brain.ts";

function requireTasks(brain: Brain): void {
  if (!modulesOf(brain.config).tasks) throw new BrainError("MODULE_OFF", "The Tasks module is off: brain modules on tasks");
}

async function inputFiles(paths: readonly string[], command: string): Promise<ClosedInput[]> {
  const files: string[] = [];
  for (const path of paths) {
    const info = await stat(path).catch((error: unknown) => { throw new BrainError("INPUT_UNREADABLE", `Cannot read input ${path}: ${error instanceof Error ? error.message : String(error)}`); });
    if (!info.isDirectory()) { files.push(path); continue; }
    const names = (await readdir(path, { withFileTypes: true })).filter((entry) => entry.isFile() && entry.name.endsWith(".json")).map((entry) => entry.name).sort();
    files.push(...names.map((name) => join(path, name)));
  }
  const inputs: ClosedInput[] = [];
  for (const file of files) inputs.push({ path: file, value: await readJsonInput(file, command) });
  return inputs;
}

function positive(value: unknown, name: string): number {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^\d+$/.test(value) || Number(value) < 1) throw new BrainError("USAGE", `--${name} must be an integer of at least 1`);
  return Number(value);
}

export const syncClosedCommand: Command = {
  name: "sync closed",
  usage: "brain sync closed [--input <file|dir> …] [--json]",
  summary: "Give the query for the tasks closed since the bookmark, then, with its replies, the pages to read and their texts. Writes nothing.",
  options: { input: "list" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    requireTasks(brain!);
    const config = closedConfig(brain!.config);
    const store = readStore(brain!.root);
    const asOf = formatTimestamp(now);
    const paths = args.options.input as string[] | undefined;
    if (config.status === "" || config.database === "") {
      return { data: { as_of: asOf, start: false, bookmark: store.bookmark, query: null, reason: "NOT_MAPPED", by_id: [], bookmark_after: null }, human: "No status mapped on the tasks database: nothing to read.\n" };
    }
    if (store.bookmark === null) {
      if (paths !== undefined) throw new BrainError("USAGE", "The first look reads nothing: record its bookmark with brain sync closed-record first");
      const after = { at: minuteOf(asOf), passed: [] };
      return { data: { as_of: asOf, start: true, bookmark: null, query: null, by_id: [], read: [], left: 0, left_out: { factory: 0, tracked_question: 0, document_asked: 0, offered: 0 }, reopened: [], gone: [], bookmark_after: after }, human: `First look: the start is ${after.at}. Record it with brain sync closed-record.\n` };
    }
    if (paths === undefined) {
      const byId = store.offers.filter((offer) => offer.answer === "waiting" || offer.answer === "accepted").map((offer) => offer.page_id);
      return { data: { as_of: asOf, start: false, bookmark: store.bookmark, query: closedQuery(config, store.bookmark.at), by_id: byId, bookmark_after: null }, human: `Query the tasks closed since ${store.bookmark.at}; read ${byId.length} offers by id.\n` };
    }
    const { notes } = await Workspace.open(brain!);
    const plan = planClosed(await inputFiles(paths, "sync closed"), { config, notes, store, now });
    return { data: plan, human: `${plan.read.length} pages to read, ${plan.left} left for the next run.\n` };
  },
};

export const syncClosedQuestionCommand: Command = {
  name: "sync closed-question",
  usage: "brain sync closed-question --plan <file> --input <file|-> [--from <n>] [--json]",
  summary: "Write the one question about the tasks you closed, at most 10 of them, the Won't Do ones first. Writes nothing.",
  options: { plan: "string", input: "string", from: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    requireTasks(brain!);
    const planPath = args.options.plan as string | undefined;
    if (planPath === undefined) throw new BrainError("USAGE", "brain sync closed-question needs --plan <file>");
    const plan = parsePlan(await readJsonInput(planPath, "sync closed-question"));
    const judged = await readJsonInput(args.options.input as string | undefined, "sync closed-question");
    const { notes } = await Workspace.open(brain!);
    const data = questionOf(plan, judged, notes, positive(args.options.from, "from"));
    return { data, human: data.text === "" ? "Nothing to offer.\n" : data.text };
  },
};

export const syncClosedRecordCommand: Command = {
  name: "sync closed-record",
  usage: "brain sync closed-record [--plan <file>] --input <file|-> [--json]",
  summary: "Record the answers about the tasks you closed and move the bookmark, or record what a yes became.",
  options: { plan: "string", input: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    requireTasks(brain!);
    const store = readStore(brain!.root);
    const input = await readJsonInput(args.options.input as string | undefined, "sync closed-record");
    const planPath = args.options.plan as string | undefined;
    let written: ReturnType<typeof recordTaken>;
    let removed = 0;
    let answers = 0;
    let taken = 0;
    if (planPath !== undefined) {
      const plan = parsePlan(await readJsonInput(planPath, "sync closed-record"));
      const result = recordAnswers(store, plan, input, now);
      written = result.store; removed = result.removed; answers = plan.read.length;
    } else {
      const { notes } = await Workspace.open(brain!);
      written = recordTaken(store, input, notes, now);
      taken = Array.isArray((input as { taken?: unknown[] }).taken) ? (input as { taken: unknown[] }).taken.length : 0;
    }
    await ensureDirectory(brain!.root, "_assistant");
    await atomicWriteFile(brain!.root, CLOSED_TASKS_PATH, serializeStore(written));
    await appendLog(brain!.root, now, [{ op: "closed-tasks", id: "-", title: "", pairs: [["answers", String(answers)], ["taken", String(taken)], ["bookmark", written.bookmark.at]] as const }]);
    const offers = { waiting: 0, accepted: 0, taken: 0, declined: 0, skipped: 0 };
    for (const offer of written.offers) offers[offer.answer] += 1;
    return {
      data: { path: CLOSED_TASKS_PATH, bookmark: written.bookmark, offers, removed },
      human: `Bookmark ${written.bookmark.at}; offers: ${Object.entries(offers).map(([key, count]) => `${count} ${key}`).join(", ")}.\n`,
    };
  },
};
