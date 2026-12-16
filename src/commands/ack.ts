import { homedir } from "node:os";

import { acknowledgedOf, neverAcknowledged } from "../lib/attention.ts";
import { collectAttention } from "../lib/brain-attention.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { readJsonInput } from "../lib/input.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { formatTimestamp } from "../lib/time.ts";
import { tasksStatusNote } from "./status.ts";

const NEVER_FIX: Array<[RegExp, string]> = [
  [/^off-working-branch$/, 'it is about trust: say "fix my backup"'],
  [/^suppressions-unreadable$/, "restricted text stays hidden until the records are fixed: brain lint names them"],
  [/^skills-invalid$/, "the brain's skills need repair: run brain upgrade"],
  [/^backup-push-failed$/, 'your latest work may be on this computer only: say "fix my backup"'],
  [/^backup-unreadable$/, 'nobody can tell whether your work is backed up: say "fix my backup"'],
  [/^migration-open$/, 'a Notion space left halfway speaks until the migration is continued or undone: say "continue Notion migration" and its number'],
  [/^agent-sign-in$/, "scheduled runs can't sign in until it is fixed: in a terminal, run brain schedule token set, or codex login with Codex"],
  [/^run-problem:/, "a failed run speaks until the next good run of the job"],
  [/^run-missed:/, 'a missed run speaks until it runs, or until you say "skip it" (brain schedule dismiss)'],
];

export const ackCommand: Command = {
  name: "ack",
  usage: "brain ack <key> [--undo] [--tasks-schema <file|->] [--json]",
  summary: "Record that you know about one of brain status's warnings, so it stays quiet while its facts stay the same; --undo makes it speak again.",
  options: { undo: "boolean", "tasks-schema": "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, environment, now }) {
    const key = args.positionals[0];
    if (key === undefined || key.trim() === "") throw new BrainError("USAGE", "brain ack needs the warning's key, as brain status --json gives it");
    const root = brain!.root;
    const config = brain!.config;
    const acknowledged = acknowledgedOf(config);

    if (args.options.undo === true) {
      const removed = Object.hasOwn(acknowledged, key);
      if (removed) {
        delete acknowledged[key];
        await write(root, config, acknowledged);
      }
      return { data: { key, removed }, human: removed ? `${key} speaks again.\n` : `${key} wasn't acknowledged.\n` };
    }

    if (neverAcknowledged(key)) {
      const fix = NEVER_FIX.find(([pattern]) => pattern.test(key))?.[1] ?? "it can't be silenced";
      throw new BrainError("NOT_ACKNOWLEDGEABLE", `${key} can't be acknowledged: ${fix}`);
    }
    const snapshot = args.options["tasks-schema"] as string | undefined;
    const tasksNote = snapshot === undefined ? null : tasksStatusNote(config, await readJsonInput(snapshot, "ack"), now);
    const { all } = await collectAttention({
      root, config, env: environment.env ?? process.env, home: environment.homeDirectory ?? homedir(), now, tasksStatusNote: tasksNote,
      ...(environment.secureStore === undefined ? {} : { store: environment.secureStore }),
      ...(environment.hostname === undefined ? {} : { host: environment.hostname }),
    });
    const warning = all.find((candidate) => candidate.key === key);
    if (warning === undefined) throw new BrainError("UNKNOWN_WARNING", `No current warning has the key ${key}: brain status --json lists them`);
    const current = new Set(all.map((candidate) => candidate.key));
    const kept = Object.fromEntries(Object.entries(acknowledged).filter(([name]) => current.has(name)));
    const at = formatTimestamp(now);
    kept[key] = { fingerprint: warning.fingerprint, at };
    await write(root, config, kept);
    return { data: { key, fingerprint: warning.fingerprint, at }, human: `Noted: ${key} stays quiet until something about it changes.\n` };
  },
};

async function write(root: string, config: Record<string, unknown>, acknowledged: Record<string, { fingerprint: string; at: string }>): Promise<void> {
  const next: Record<string, unknown> = { ...config };
  if (Object.keys(acknowledged).length === 0) delete next.acknowledged;
  else next.acknowledged = acknowledged;
  const schemas = loadSchemas();
  if (!schemas.brain(next)) throw new BrainError("BRAIN_CONFIG_INVALID", `brain.json would be invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
  await atomicWriteFile(root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
}
