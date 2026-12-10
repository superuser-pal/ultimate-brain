import { homedir } from "node:os";

import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { buildForms, DESTINATIONS, readPackContent, unsafeItems, writePack, type Destination, type LeftOut, type UnsafeItem } from "../lib/pack.ts";
import { configTerms } from "../lib/private-scan.ts";
import { formatDate } from "../lib/time.ts";

export const packCommand: Command = {
  name: "pack",
  usage: "brain pack <claude|chatgpt> [--json]",
  summary: "Write a context pack of what matters to you now, for you to upload to a Claude or ChatGPT project. Refused when it would hold a key, an email, a path or a Notion id. Sends nothing.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, environment, now }) {
    const destination = args.positionals[0];
    if (destination === undefined || !isDestination(destination)) throw new BrainError("USAGE", `brain pack needs a destination: ${Object.keys(DESTINATIONS).join(" or ")}`);
    const content = await readPackContent(brain!);
    const made = formatDate(now);
    const forms = buildForms(destination, content, made);
    const unsafe = unsafeItems(forms, configTerms(brain!.config, environment.homeDirectory ?? homedir()));
    if (unsafe.length > 0) throw new BrainError("PACK_NOT_SAFE", `The pack would hold something private, so nothing was written: ${unsafe.map(unsafeWords).join(", ")}. Correct it, then make the pack again`, unsafe);
    if (forms.length > 0) await writePack(brain!.root, forms);

    const files = forms.map(({ form, path, size, limit, unit }) => ({ form, path, size, limit, unit }));
    const leftOut = forms.flatMap((form) => form.leftOut);
    const { withheld } = content.layer;
    const lines = [
      ...(files.length === 0 ? ["Nothing to put in a pack yet."] : files.map((file) => `Wrote ${file.path}: ${file.size} of ${file.limit} ${file.unit}.`)),
      ...leftOut.map((entry) => `Left out of the ${entry.form} form for its size: ${leftOutWords(entry)}.`),
      ...(withheld === 0 ? [] : [`${withheld} note${withheld === 1 ? "" : "s"} withheld.`]),
    ];
    return { data: { destination, made, files, left_out: leftOut, withheld }, warnings: content.warnings, human: `${lines.join("\n")}\n` };
  },
};

const isDestination = (value: string): value is Destination => Object.hasOwn(DESTINATIONS, value);

function leftOutWords(entry: LeftOut): string {
  if (entry.item === "rule") return `rule ${entry.rule}`;
  return entry.item === "memory" ? `memory ${entry.id}` : `${entry.item} ${entry.title} (${entry.id})`;
}

function unsafeWords(entry: UnsafeItem): string {
  return "rule" in entry ? `rule ${entry.rule} (${entry.kind})` : `${entry.item} ${entry.id} in ${entry.path} (${entry.kind})`;
}
