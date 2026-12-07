import { realpath } from "node:fs/promises";

import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { readMyRules } from "../lib/my-rules.ts";
import { scanNotes } from "../lib/notes.ts";
import { buildPack, listMemories, readCaller, readWork, searchMemories, trackLists } from "../lib/recall.ts";
import { styleLines } from "../lib/style.ts";
import { requireSuppressions } from "../lib/suppressions.ts";

const PACK_ONLY = ["task", "budget"] as const;
const SEARCH_ONLY = ["limit", "include-superseded"] as const;
export const RULES_BLOCK_LINE = "The brain's own rules, in AGENTS.md between its rules markers; an upgrade changes them, you don't.";

export const recallCommand: Command = {
  name: "recall",
  usage: "brain recall --pack [--repo <path>] [--task <text>] [--budget <n>] | --search <query> [--repo <path>] [--limit <n>] [--include-superseded] | --list [--repo <path>] [--json]",
  summary: "Return the opening context of approved memories and active work for a folder, search its memories, or list what the brain uses about you there.",
  options: { pack: "boolean", list: "boolean", search: "string", repo: "string", task: "string", budget: "string", limit: "string", "include-superseded": "boolean" },
  needsBrain: true,
  async run({ args, brain }) {
    const pack = args.options.pack === true;
    const listing = args.options.list === true;
    const query = args.options.search as string | undefined;
    if ([pack, listing, query !== undefined].filter(Boolean).length !== 1) throw new BrainError("USAGE", "brain recall takes exactly one of --pack, --search and --list");
    if (args.positionals.length > 0) throw new BrainError("USAGE", `Unexpected argument: ${args.positionals[0]}`);
    if (listing) {
      const other = [...PACK_ONLY, ...SEARCH_ONLY].find((name) => args.options[name] !== undefined);
      if (other !== undefined) throw new BrainError("USAGE", `--${other} doesn't go with --list`);
      const { root, caller } = await readCaller(args.options.repo as string | undefined);
      const inBrain = (await realpath(root)) === (await realpath(brain!.root));
      const scanned = await scanNotes(brain!.root);
      const loaded = requireSuppressions(brain!.root);
      const rules = await readMyRules(brain!.root);
      const data = {
        caller: { ...caller, brain: inBrain },
        style: styleLines(brain!.config),
        rules_block: RULES_BLOCK_LINE,
        rules,
        rules_apply_here: inBrain,
        memories: listMemories(scanned.notes, loaded, caller),
        track: trackLists(scanned.notes, caller, inBrain),
      };
      return { data, human: `${data.memories.length} memor${data.memories.length === 1 ? "y" : "ies"}, ${rules.length} rule${rules.length === 1 ? "" : "s"} in My rules.\n` };
    }
    const foreign = (pack ? SEARCH_ONLY : PACK_ONLY).find((name) => args.options[name] !== undefined);
    if (foreign !== undefined) throw new BrainError("USAGE", `--${foreign} doesn't go with ${pack ? "--pack" : "--search"}`);
    const budget = integer(args.options.budget as string | undefined, 800, 200, 4000, "--budget must be an integer from 200 to 4000");
    const limit = integer(args.options.limit as string | undefined, 10, 1, 50, "--limit must be an integer from 1 to 50");
    const { root, caller } = await readCaller(args.options.repo as string | undefined);
    const scanned = await scanNotes(brain!.root);
    const loaded = requireSuppressions(brain!.root);
    const warnings = scanned.problems.map((problem) => ({ code: problem.code, message: `${problem.path}: ${problem.message}`, path: problem.path }));

    if (pack) {
      const work = await readWork(root, scanned.notes, brain!.config);
      const task = args.options.task as string | undefined;
      const data = buildPack({ notes: scanned.notes, loaded, caller, work, budget, ...(task === undefined ? {} : { task }) });
      return { data, warnings, human: data.text === "" ? "Nothing to recall.\n" : `${data.text}\n` };
    }
    const data = searchMemories(scanned.notes, loaded, caller, query!, limit, args.options["include-superseded"] === true);
    return { data, warnings, human: `${data.results.length} result${data.results.length === 1 ? "" : "s"}.\n` };
  },
};

function integer(value: string | undefined, fallback: number, min: number, max: number, message: string): number {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) throw new BrainError("USAGE", message);
  return Number(value);
}
