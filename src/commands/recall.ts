import { countDeliveries, findMemories, listReach, openingPack } from "../lib/answers.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";

const PACK_ONLY = ["task", "budget"] as const;
const SEARCH_ONLY = ["limit", "include-superseded"] as const;

export const recallCommand: Command = {
  name: "recall",
  usage: "brain recall --pack [--repo <path>] [--task <text>] [--budget <n>] | --search <query> [--repo <path>] [--limit <n>] [--include-superseded] | --list [--repo <path>] [--json]",
  summary: "Return the opening context of approved memories and active work for a folder, search its memories, or list what the brain uses about you there.",
  options: { pack: "boolean", list: "boolean", search: "string", repo: "string", task: "string", budget: "string", limit: "string", "include-superseded": "boolean" },
  needsBrain: true,
  async run({ args, brain, now }) {
    const pack = args.options.pack === true;
    const listing = args.options.list === true;
    const query = args.options.search as string | undefined;
    if ([pack, listing, query !== undefined].filter(Boolean).length !== 1) throw new BrainError("USAGE", "brain recall takes exactly one of --pack, --search and --list");
    if (args.positionals.length > 0) throw new BrainError("USAGE", `Unexpected argument: ${args.positionals[0]}`);
    const caller = { folder: (args.options.repo as string | undefined) ?? process.cwd() };
    if (listing) {
      const other = [...PACK_ONLY, ...SEARCH_ONLY].find((name) => args.options[name] !== undefined);
      if (other !== undefined) throw new BrainError("USAGE", `--${other} doesn't go with --list`);
      const answer = await listReach(brain!, caller);
      const { memories, rules } = answer.data;
      return { ...answer, human: `${memories.length} memor${memories.length === 1 ? "y" : "ies"}, ${rules.length} rule${rules.length === 1 ? "" : "s"} in My rules.\n` };
    }
    const foreign = (pack ? SEARCH_ONLY : PACK_ONLY).find((name) => args.options[name] !== undefined);
    if (foreign !== undefined) throw new BrainError("USAGE", `--${foreign} doesn't go with ${pack ? "--pack" : "--search"}`);
    const budget = integer(args.options.budget as string | undefined, 800, 200, 4000, "--budget must be an integer from 200 to 4000");
    const limit = integer(args.options.limit as string | undefined, 10, 1, 50, "--limit must be an integer from 1 to 50");

    if (pack) {
      const task = args.options.task as string | undefined;
      const answer = await openingPack(brain!, caller, { budget, ...(task === undefined ? {} : { task }) });
      await countDeliveries(brain!, "loads", answer.data.memories, now);
      return { ...answer, human: answer.data.text === "" ? "Nothing to recall.\n" : `${answer.data.text}\n` };
    }
    const answer = await findMemories(brain!, caller, { query: query!, limit, includeSuperseded: args.options["include-superseded"] === true });
    await countDeliveries(brain!, "searches", answer.data.results, now);
    const count = answer.data.results.length;
    return { ...answer, human: `${count} result${count === 1 ? "" : "s"}.\n` };
  },
};

function integer(value: string | undefined, fallback: number, min: number, max: number, message: string): number {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) throw new BrainError("USAGE", message);
  return Number(value);
}
