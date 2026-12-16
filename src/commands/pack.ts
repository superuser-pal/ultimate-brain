import { homedir } from "node:os";

import { backUp, type BackupResult } from "../lib/backup.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { buildForms, DESTINATIONS, readPackContent, unsafeItems, type Destination, type LeftOut, type UnsafeItem } from "../lib/pack.ts";
import { savePack, type SavedPack } from "../lib/pack-save.ts";
import { configTerms } from "../lib/private-scan.ts";
import { isRecord } from "../lib/input.ts";
import { formatDate } from "../lib/time.ts";
import { IDENTITY_COMMANDS } from "./init.ts";

const IDENTITY_MESSAGE = ["Git doesn't know your name and email yet, and the pack is committed with them. Run these two lines, with your own name and email:", ...IDENTITY_COMMANDS, "Then run brain pack again. Nothing was written."].join("\n");

export const packCommand: Command = {
  name: "pack",
  usage: "brain pack <claude|chatgpt> [--replace <sha256>] [--json]",
  summary: "Write a context pack of what matters to you now, for you to upload to a Claude or ChatGPT project. Refused when it would hold a key, an email, a path or a Notion id. Commits that pack's files alone, backs them up as settings.push says, and asks before replacing one you edited. Sends nothing to the app.",
  options: { replace: "string" },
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
    const { root, config } = brain!;
    const saved = forms.length === 0 ? null : await savePack(root, destination, forms, { answer: args.options.replace as string | undefined, identityMessage: IDENTITY_MESSAGE });
    const backup = saved === null || !saved.inGit ? null : await backUp(root, isRecord(config.settings) && config.settings.push === "remind" ? "remind" : "auto", now);

    const files = forms.map(({ form, path, size, limit, unit }) => ({ form, path, size, limit, unit }));
    const leftOut = forms.flatMap((form) => form.leftOut);
    const { withheld } = content.layer;
    const lines = [
      ...(files.length === 0 ? ["Nothing to put in a pack yet."] : files.map((file) => `${saved!.written ? "Wrote" : "Already up to date:"} ${file.path}: ${file.size} of ${file.limit} ${file.unit}.`)),
      ...leftOut.map((entry) => `Left out of the ${entry.form} form for its size: ${leftOutWords(entry)}.`),
      ...(withheld === 0 ? [] : [`${withheld} note${withheld === 1 ? "" : "s"} withheld.`]),
      ...(saved === null ? [] : [savedWords(saved), ...backupWords(backup)]),
    ];
    return { data: { destination, made, files, left_out: leftOut, withheld, commit: saved?.commit ?? null, backup }, warnings: content.warnings, human: `${lines.join("\n")}\n` };
  },
};

const isDestination = (value: string): value is Destination => Object.hasOwn(DESTINATIONS, value);

function savedWords({ inGit, commit }: SavedPack): string {
  if (!inGit) return "Your brain isn't in Git, so the pack has no saved history and no backup.";
  return commit === null ? "Already saved in your brain's history." : `Saved in your brain's history (${commit}).`;
}

function backupWords(backup: BackupResult | null): string[] {
  if (backup === null) return [];
  if (backup.state === "done") return ["Backed up."];
  return [backup.state === "remind" ? "Not backed up yet (Back up after each run: remind me)." : `Not backed up: ${backup.reason}. Say "fix my backup".`];
}

function leftOutWords(entry: LeftOut): string {
  if (entry.item === "rule") return `rule ${entry.rule}`;
  return entry.item === "memory" ? `memory ${entry.id}` : `${entry.item} ${entry.title} (${entry.id})`;
}

function unsafeWords(entry: UnsafeItem): string {
  return "rule" in entry ? `rule ${entry.rule} (${entry.kind})` : `${entry.item} ${entry.id} in ${entry.path} (${entry.kind})`;
}
