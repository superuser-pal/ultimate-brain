import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { isRecord, readJsonInput } from "../lib/input.ts";
import { migrationRecords, readMigration, recordMigration, type MigrationRecord } from "../lib/migration-record.ts";
import { installedProduct } from "../lib/skills.ts";
import { migrationTexts } from "../text/upgrade.ts";

function numberOf(value: string | undefined, command: string): string {
  if (value === undefined || !/^\d{4}$/.test(value)) throw new BrainError("USAGE", `brain migration ${command} needs a migration's number, four digits such as 0034`);
  return value;
}

const doneOf = (record: MigrationRecord) => record.steps.filter((step) => step.state === "done").length;
const stateOf = (outcome: MigrationRecord["outcome"]) => outcome ?? "open";

const recordCommand: Command = {
  name: "migration record",
  usage: "brain migration record <NNNN> --input <file|-> [--json]",
  summary: "Record a step of a Notion migration, or its outcome, so it can be continued or undone.",
  options: { input: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, now }) {
    const migration = numberOf(args.positionals[0], "record");
    const input = await readJsonInput(args.options.input as string | undefined, "migration record");
    const { notion } = brain!.config;
    const from = isRecord(notion) && typeof notion.template_version === "string" ? notion.template_version : null;
    const data = await recordMigration(brain!.root, migration, input, { now, productRoot: installedProduct().root, from });
    return { data, human: migrationTexts().recorded(migration, doneOf(data), data.steps.length, stateOf(data.outcome)) };
  },
};

const showCommand: Command = {
  name: "migration show",
  usage: "brain migration show [<NNNN>] [--json]",
  summary: "Show the record of a Notion migration, or list every one.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain }) {
    const root = brain!.root;
    const say = migrationTexts();
    if (args.positionals[0] !== undefined) {
      const migration = numberOf(args.positionals[0], "show");
      const record = readMigration(root, migration);
      if (record === null) throw new BrainError("INPUT_INVALID", `Notion migration ${migration} has no record in this brain.`);
      return { data: record, human: `${[say.head(migration, record.file, stateOf(record.outcome)), ...record.steps.map((step) => say.step(step.n, step.what, step.state))].join("\n")}\n` };
    }
    const migrations = migrationRecords(root).map(({ migration }) => readMigration(root, migration)!).map((record) => ({ migration: record.migration, outcome: record.outcome, done: doneOf(record), steps: record.steps.length }));
    return { data: { migrations }, human: migrations.length === 0 ? say.no_record : `${migrations.map((entry) => say.listed(entry.migration, stateOf(entry.outcome), entry.done, entry.steps)).join("\n")}\n` };
  },
};

export const MIGRATION_COMMANDS: readonly Command[] = [recordCommand, showCommand];
