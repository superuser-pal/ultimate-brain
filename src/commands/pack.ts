import { homedir } from "node:os";

import { backUp, type BackupResult } from "../lib/backup.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { buildForms, DESTINATIONS, readPackContent, unsafeItems, type Destination, type LeftOut, type UnsafeItem } from "../lib/pack.ts";
import { savePack, type SavedPack } from "../lib/pack-save.ts";
import { configTerms } from "../lib/private-scan.ts";
import { isRecord } from "../lib/input.ts";
import { formatDate } from "../lib/time.ts";
import { packCommandTexts } from "../text/access.ts";
import { IDENTITY_COMMANDS } from "./init.ts";

const identityMessage = (): string => [packCommandTexts().identityFirst, ...IDENTITY_COMMANDS, packCommandTexts().identityThen].join("\n");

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
    if (unsafe.length > 0) throw new BrainError("PACK_NOT_SAFE", packCommandTexts().notSafe(unsafe.map(unsafeWords).join(", ")), unsafe);
    const { root, config } = brain!;
    const saved = forms.length === 0 ? null : await savePack(root, destination, forms, { answer: args.options.replace as string | undefined, identityMessage: identityMessage() });
    const backup = saved === null || !saved.inGit ? null : await backUp(root, isRecord(config.settings) && config.settings.push === "remind" ? "remind" : "auto", now);

    const files = forms.map(({ form, path, size, limit, unit }) => ({ form, path, size, limit, unit }));
    const leftOut = forms.flatMap((form) => form.leftOut);
    const { withheld } = content.layer;
    const told = packCommandTexts();
    const lines = [
      ...(files.length === 0 ? [told.nothing] : files.map((file) => told.file(saved!.written, file.path, file.size, file.limit, file.unit))),
      ...leftOut.map((entry) => told.leftOut(entry.form, leftOutWords(entry))),
      ...(withheld === 0 ? [] : [told.withheld(withheld)]),
      ...(saved === null ? [] : [savedWords(saved), ...backupWords(backup)]),
    ];
    return { data: { destination, made, files, left_out: leftOut, withheld, commit: saved?.commit ?? null, backup }, warnings: content.warnings, human: `${lines.join("\n")}\n` };
  },
};

const isDestination = (value: string): value is Destination => Object.hasOwn(DESTINATIONS, value);

function savedWords({ inGit, commit }: SavedPack): string {
  if (!inGit) return packCommandTexts().noGit;
  return commit === null ? packCommandTexts().alreadySaved : packCommandTexts().saved(commit);
}

function backupWords(backup: BackupResult | null): string[] {
  if (backup === null) return [];
  if (backup.state === "done") return [packCommandTexts().backedUp];
  return [backup.state === "remind" ? packCommandTexts().remind : packCommandTexts().notBackedUp(backup.reason)];
}

function leftOutWords(entry: LeftOut): string {
  const told = packCommandTexts();
  if (entry.item === "rule") return told.rule(entry.rule);
  return entry.item === "memory" ? told.memory(entry.id) : told.titled(told.items[entry.item], entry.title, entry.id);
}

function unsafeWords(entry: UnsafeItem): string {
  const told = packCommandTexts();
  const items: Readonly<Record<string, string>> = told.items;
  const kind = told.kinds[entry.kind];
  return "rule" in entry ? told.unsafeRule(entry.rule, kind) : told.unsafe(items[entry.item] ?? entry.item, entry.id, entry.path, kind);
}
