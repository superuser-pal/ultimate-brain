import { countDeliveries, findCandidates, readInFull } from "../lib/answers.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { queryTypes, readIds } from "../lib/query.ts";
import { printedTexts } from "../text/printed.ts";

export const queryCommand: Command = {
  name: "query",
  usage: "brain query --candidates <question> [--limit <n>] [--types <t>[,<t>…]] [--repo <path>] | --read <id>[,<id>…] [--historical] [--repo <path>] [--json]",
  summary: "Return ranked note candidates for the brain-query skill, or the full text of notes as retrieval may use it.",
  options: { candidates: "string", read: "string", limit: "string", types: "string", repo: "string", historical: "boolean" },
  needsBrain: true,
  async run({ args, brain, now }) {
    const question = args.options.candidates as string | undefined;
    const read = args.options.read as string | undefined;
    if (question === undefined && read === undefined) {
      throw new BrainError("USAGE", "brain query requires --candidates or --read; use the brain-query skill to answer questions");
    }
    if (question !== undefined && read !== undefined) throw new BrainError("USAGE", "brain query takes one of --candidates and --read");
    if (args.positionals.length > 0) throw new BrainError("USAGE", `Unexpected argument: ${args.positionals[0]}`);
    const foreign = read === undefined ? undefined : (["limit", "types"] as const).find((name) => args.options[name] !== undefined);
    if (foreign !== undefined) throw new BrainError("USAGE", `--${foreign} doesn't go with --read`);
    const historical = args.options.historical === true;
    if (historical && read === undefined) throw new BrainError("USAGE", "--historical doesn't go with --candidates");
    const limit = parseLimit(args.options.limit as string | undefined);
    const types = queryTypes(args.options.types as string | undefined);
    const ids = read === undefined ? [] : readIds(read);
    const caller = { folder: (args.options.repo as string | undefined) ?? process.cwd() };

    if (read !== undefined) {
      const answer = await readInFull(brain!, caller, { ids, historical });
      await countDeliveries(brain!, "searches", answer.data.notes, now);
      const withheld = answer.data.notes.filter((note) => note.status === "withheld").length;
      return { ...answer, human: printedTexts().query.read(answer.data.notes.length - withheld, withheld) };
    }
    const answer = await findCandidates(brain!, caller, { question: question!, types, limit });
    await countDeliveries(brain!, "searches", answer.data.candidates, now);
    return { ...answer, human: printedTexts().query.candidates(answer.data.candidates.length) };
  },
};

function parseLimit(value: string | undefined): number {
  if (value === undefined) return 10;
  if (!/^[1-9]\d*$/.test(value) || Number(value) > 50) {
    throw new BrainError("USAGE", "--limit must be an integer from 1 to 50");
  }
  return Number(value);
}
