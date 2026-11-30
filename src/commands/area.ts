import { readSnapshot } from "./assistant.ts";
import { areaReadPath, checkBriefInput, findArea, readArea, readBody, stageRead, weekReport, type ReadBy } from "../lib/area-read.ts";
import type { Snapshot } from "../lib/assistant-findings.ts";
import type { Command, CommandContext } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { readJsonInput } from "../lib/input.ts";
import { modulesOf } from "../lib/modules.ts";
import { formatTimestamp } from "../lib/time.ts";
import { waitForIndex } from "../lib/workflow-store.ts";
import { Workspace } from "../lib/workspace.ts";

// `brain area read` and `brain area brief` (spec/cli.md §5.40; schema §16.3.1; decision 0121 §1 to §5). Neither calls Notion or the model.

async function gather({ args, brain, now }: CommandContext, usage: string) {
  const [reference] = args.positionals;
  if (reference === undefined) throw new BrainError("USAGE", `Name the Area: ${usage}`);
  const workspace = await Workspace.open(brain!);
  const area = findArea(workspace.notes, reference);
  const path = args.options.snapshot as string | undefined;
  const snapshot: Snapshot | null = path === undefined ? null : readSnapshot(await readJsonInput(path, "area read"), modulesOf(workspace.config).tasks);
  const week = weekReport(workspace.notes, args.options.week as string | undefined, now);
  return { workspace, area, ...readArea(workspace, area, { snapshot, week, now }) };
}

/** `brain area read <area> [--snapshot <file>] [--week <report>]` (spec/cli.md §5.40): what the area's read rests on. Writes nothing. */
export const areaReadCommand: Command = {
  name: "area read",
  usage: "brain area read <area> [--snapshot <file>] [--week <report>] [--json]",
  summary: "Gather what an Area's read rests on: its changes since the last read, its projects and the computed lines. Writes nothing.",
  options: { snapshot: "string", week: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const { reading, warnings } = await gather(context, "brain area read <area>");
    const lines = Object.values(reading.lines).filter((line): line is string => line !== null);
    const human = `${reading.area.title}: ${reading.changed ? "changed" : "unchanged"} since ${reading.previous?.as_of ?? "no read yet"} · ${reading.changes.length} changes · ${reading.projects.length} projects\n${lines.map((line) => `${line}\n`).join("")}`;
    return { data: reading, warnings, human };
  },
};

/** `brain area brief <area> --input <file|-> [--snapshot <file>] [--week <report>] --by weekly|session` (spec/cli.md §5.40): build and write the read. */
export const areaBriefCommand: Command = {
  name: "area brief",
  usage: "brain area brief <area> --input <file|-> [--snapshot <file>] [--week <report>] --by weekly|session [--json]",
  summary: "Build an Area's read from the model's highlights and recommendation and the computed lines, and write it unless nothing it rests on changed.",
  options: { input: "string", snapshot: "string", week: "string", by: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const { args, brain, now } = context;
    const by = args.options.by as string | undefined;
    if (by !== "weekly" && by !== "session") throw new BrainError("USAGE", "--by must be weekly or session");
    if (args.options.input === undefined) throw new BrainError("USAGE", "brain area brief needs --input <file|->");
    const input = checkBriefInput(await readJsonInput(args.options.input as string, "area brief"));
    const { workspace, area, reading, named, warnings } = await gather(context, "brain area brief <area> --input <file|-> --by weekly|session");
    const path = areaReadPath(area);
    const body = readBody(input, reading.lines, formatTimestamp(now), by as ReadBy);
    // 0121 §3: an Area with no changes and the same inputs keeps its read and its date (cli §5.40).
    if (!reading.changed) {
      const current = workspace.notes.find((note) => note.path === path)!;
      return { data: { path, markdown: current.body.trim(), as_of: reading.previous!.as_of, inputs: reading.inputs, unchanged: true }, warnings, human: `${reading.area.title}: unchanged, the read of ${reading.previous!.as_of} stays\n` };
    }
    await waitForIndex(brain!.root);
    stageRead(workspace, area, reading, named, body, by as ReadBy, now);
    const invalid = workspace.newErrors([path]);
    if (invalid.length > 0) throw new BrainError("INPUT_INVALID", `The read would add lint errors: ${invalid.map((issue) => `${issue.path} ${issue.rule}: ${issue.message}`).join("; ")}`);
    await workspace.commit([{ op: "area-read", id: "-", title: reading.area.title, pairs: [["area", area.id], ["by", by]] }], now);
    return { data: { path, markdown: body, as_of: formatTimestamp(now), inputs: reading.inputs, unchanged: false }, warnings, human: `${path}\n` };
  },
};

export const AREA_COMMANDS: readonly Command[] = [areaReadCommand, areaBriefCommand];
