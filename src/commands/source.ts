import { proposeCleanup } from "../lib/cleanup-row.ts";
import { formatDate } from "../lib/time.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { lineDiff } from "../lib/diff.ts";
import { cleanupPlan } from "../lib/cleanup.ts";
import { buildExtractPlan } from "../lib/extract.ts";
import { contextFor, requireSuppressions, restrictionOf } from "../lib/suppressions.ts";
import { Workspace } from "../lib/workspace.ts";
import { readJsonInput } from "../lib/input.ts";
import { renderCheckedRow } from "../lib/source-check.ts";
import { rowInEnglish } from "../lib/space-names.ts";
import { readFile } from "node:fs/promises";
import { planForget, type ForgetTarget } from "../lib/forget.ts";

export const sourceFullTextCommand: Command = {
  name: "source full-text",
  usage: "brain source full-text <src-id> [--parts <range>[,<range>…]] [--json]",
  summary: "Retired in 0.6.0: use Keep as document on the source's Inbox row.",
  options: { parts: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run() {
    throw new BrainError("RETIRED", "brain source full-text was retired in 0.6.0: use Keep as document");
  },
};

export const sourceDiffCommand: Command = {
  name: "source diff",
  usage: "brain source diff <src-id> [--json]",
  summary: "Show the lines a new version of a source changed against the version it replaces, without context lines. Read-only.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain }) {
    const [id] = args.positionals;
    if (id === undefined) throw new BrainError("USAGE", "Name the source: brain source diff <src-id>");
    const workspace = await Workspace.open(brain!);
    const note = workspace.get(id);
    if (note === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${id}`);
    const invalid = (message: string): never => { throw new BrainError("INPUT_INVALID", message, [{ pointer: "", message }]); };
    if (note.type !== "source") invalid(`${id} is a ${note.type}, not a source`);
    const replaces = note.attributes.replaces;
    if (typeof replaces !== "string") invalid(`${id} has no replaces: it is the first version`);
    const earlier = workspace.get(replaces as string);
    if (earlier === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${String(replaces)}`);
    const context = contextFor(workspace.notes, requireSuppressions(brain!.root));
    const visible = (source: typeof note): string => {
      const restriction = restrictionOf(source, context);
      const rows = source.body.split(/\r?\n/);
      if (restriction.whole) return rows.filter((row) => /^<!-- passage ¶\d+ item [^>]*-->$/.test(row)).join("\n");
      return rows.filter((_, index) => !restriction.lines.has(index)).join("\n");
    };
    const lines = lineDiff(visible(earlier), visible(note));
    const diff = lines.join("\n");
    return {
      data: { id: note.id, replaces: earlier.id, removed: lines.filter((line) => line.startsWith("- ")).length, added: lines.filter((line) => line.startsWith("+ ")).length, diff },
      human: diff === "" ? "no lines changed\n" : `${diff}\n`,
    };
  },
};

export const sourceExtractPlanCommand: Command = {
  name: "source extract-plan",
  usage: "brain source extract-plan --page <notion-page-id> --summary <file> --transcript <file> [--previous <src-id>] [--json]",
  summary: "Map a summary's items to transcript paragraphs and show which paragraphs would enter an extract. Read-only.",
  options: { page: "string", summary: "string", transcript: "string", previous: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const page = args.options.page as string | undefined;
    const summaryPath = args.options.summary as string | undefined;
    const transcriptPath = args.options.transcript as string | undefined;
    if (page === undefined || summaryPath === undefined || transcriptPath === undefined) throw new BrainError("USAGE", "Give --page <id>, --summary <file> and --transcript <file>");
    const read = async (path: string): Promise<string> => {
      try { return (await readFile(path, "utf8")).replace(/\r\n/g, "\n"); } catch { throw new BrainError("INPUT_INVALID", `Cannot read ${path}`, [{ pointer: "", message: `Cannot read ${path}` }]); }
    };
    const workspace = await Workspace.open(brain!);
    const data = buildExtractPlan(workspace.notes, { page, summary: await read(summaryPath), transcript: await read(transcriptPath), previous: args.options.previous as string | undefined });
    return { data, human: data.ok ? `${data.passages.length} paragraph(s) would enter the extract; write ${data.write_required ? "required" : "not required"}\n` : `blocked: ${data.problems.map((problem) => `${problem.code} ${problem.id ?? ""} ${problem.reason}`).join("; ")}\n` };
  },
};

function inputOption(options: Record<string, unknown>): string {
  const page = options.page as string | undefined;
  const input = options.input as string | undefined;
  if ((page === undefined) === (input === undefined)) throw new BrainError("USAGE", "Give --page <notion-page-id> or --input <input>");
  return (page ?? input)!;
}

export const sourceCleanupPlanCommand: Command = {
  name: "source cleanup-plan",
  usage: "brain source cleanup-plan (--page <notion-page-id> | --input <input>) [--json]",
  summary: "List the notes, Tasks and Documents affected by an input's active suppressions, and the claims that stay. Read-only.",
  options: { page: "string", input: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const page = inputOption(args.options);
    const workspace = await Workspace.open(brain!);
    const plan = cleanupPlan(workspace.notes, requireSuppressions(brain!.root), page);
    return { data: plan, human: `${plan.notes.length} note(s), ${plan.tasks.length} Task(s), ${plan.documents.length} Document(s) affected\n` };
  },
};

export const sourceCleanupProposeCommand: Command = {
  name: "source cleanup-propose",
  usage: "brain source cleanup-propose (--page <notion-page-id> | --input <input>) [--again] [--json]",
  summary: "Write the exclusion cleanup row of an input: Remove, Restore and Keep/Remove items for what its suppressions restrict.",
  options: { page: "string", input: "string", again: "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const page = inputOption(args.options);
    const workspace = await Workspace.open(brain!);
    const data = proposeCleanup(workspace, page, formatDate(now), args.options.again === true);
    if (data.result === "WRITTEN") await workspace.commit([{ op: "cleanup-propose", id: data.proposal!, title: page }], now);
    return { data, human: `${data.result}${data.proposal === undefined ? "" : ` ${data.proposal}`}\n` };
  },
};

export const sourceCheckCommand: Command = {
  name: "source check",
  usage: "brain source check --input <file|-> [--json]",
  summary: "Render the Inbox row of a changed document, for you to check before it goes in. Writes nothing.",
  options: { input: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const input = args.options.input as string | undefined;
    if (input === undefined) throw new BrainError("USAGE", "source check needs --input");
    const workspace = await Workspace.open(brain!);
    const data = renderCheckedRow(workspace, await readJsonInput(input, "source check"));
    const row = rowInEnglish(workspace.config, data.database, data.properties);
    return { data, human: `checked row: ${String(row.Name)} (changed from ${String((row["Changed from"] as string[])[0])})\n` };
  },
};

export const sourceForgetCommand: Command = {
  name: "source forget",
  usage: "brain source forget (<src-id|key> | --from <switch>) [--dry-run] [--json]",
  summary: "Leave out for good an item pulled from a connected app, or every item of one app: out of answers, packs, views and reports, and never pulled again.",
  options: { from: "string", "dry-run": "boolean" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, now }) {
    const from = args.options.from as string | undefined;
    const item = args.positionals[0];
    if ((from === undefined) === (item === undefined)) throw new BrainError("USAGE", "Give a pulled source's id or key, or --from <switch>");
    const target: ForgetTarget = from === undefined ? { item: item! } : { from };
    const dryRun = args.options["dry-run"] === true;
    const workspace = await Workspace.open(brain!);
    const data = planForget(workspace, target, now, dryRun);
    if (!dryRun && data.forgotten.length > 0) await workspace.commit([{ op: "source-forget", id: "-", title: "", pairs: [["inputs", data.forgotten.length], ["sources", data.forgotten.reduce((sum, entry) => sum + entry.sources.length, 0)]] }], now);
    const count = data.forgotten.length;
    return { data, human: `${dryRun ? "dry run: " : ""}${count} ${count === 1 ? "item" : "items"} forgotten${data.already.length > 0 ? `, ${data.already.length} already` : ""}\n` };
  },
};
