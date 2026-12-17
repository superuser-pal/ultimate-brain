import type { Command } from "../lib/command.ts";
import { readJsonInput } from "../lib/input.ts";
import { checkNotionSpace } from "../lib/notion-check.ts";

const checkCommand: Command = {
  name: "notion check",
  usage: "brain notion check --input <file|-> [--remove <page>.<tab|view>]... [--json]",
  summary: "Report where a snapshot of a Notion space differs from the product's design, what that holds back, and what in it is yours.",
  options: { input: "string", remove: "list" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const input = await readJsonInput(args.options.input as string | undefined, "notion check");
    const data = checkNotionSpace(input, brain!.config, (args.options.remove as string[] | undefined) ?? []);
    return { data, human: `${data.lines.length === 0 ? "The Notion space matches the design." : data.lines.join("\n")}\n` };
  },
};

export const NOTION_COMMANDS: readonly Command[] = [checkCommand];
