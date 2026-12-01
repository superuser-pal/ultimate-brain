#!/usr/bin/env node

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { applyCommand } from "./commands/apply.ts";
import { assistantDismissCommand, assistantFindingsCommand } from "./commands/assistant.ts";
import { indexCommand } from "./commands/index.ts";
import { initCommand } from "./commands/init.ts";
import { statusCommand } from "./commands/status.ts";
import { configGetCommand, configSetCommand, configUnsetCommand } from "./commands/config.ts";
import { idNewCommand } from "./commands/id.ts";
import { lintCommand } from "./commands/lint.ts";
import { logCommand } from "./commands/log.ts";
import { modulesListCommand, modulesOffCommand, modulesOnCommand } from "./commands/modules.ts";
import { noteNewCommand } from "./commands/note.ts";
import { linkCommand } from "./commands/link.ts";
import { upgradeCommand } from "./commands/upgrade.ts";
import { proposalBacklogCommand, proposalReviseCommand, proposalSettleCommand, proposalListCommand, proposalNewCommand } from "./commands/proposal.ts";
import { reportFixCommand, reportNewCommand } from "./commands/report.ts";
import { scheduleInstallCommand, scheduleListCommand, scheduleRemoveCommand } from "./commands/schedule.ts";
import { repoAddCommand, repoChangesCommand, repoHealthCommand, repoKitCheckCommand, repoKitWriteCommand, repoNewCommand, repoRecordCommand, repoRefreshCommand, repoShowCommand, repoTasksCommand, repoUnlinkCommand } from "./commands/repo.ts";
import { recoverCommand, sourceExtractCommand } from "./commands/extract.ts";
import { sourceCheckCommand, sourceCleanupPlanCommand, sourceCleanupProposeCommand, sourceDiffCommand, sourceExtractPlanCommand, sourceFullTextCommand } from "./commands/source.ts";
import { minutesCheckCommand, minutesRowCommand } from "./commands/minutes.ts";
import { queryCommand } from "./commands/query.ts";
import { reflectCommand } from "./commands/reflect.ts";
import { recallCommand } from "./commands/recall.ts";
import { questionDropCommand } from "./commands/question.ts";
import { syncApplyCommand, syncPlanCommand, syncSnapshotCommand, syncRecordCommand, syncRenderCommand, syncTasksCommand, syncTrackedCommand, syncWordingCommand } from "./commands/sync.ts";
import { viewsCommand } from "./commands/views.ts";
import { WEEKLY_COMMANDS } from "./commands/weekly.ts";
import { CLEANUP_COMMANDS } from "./commands/cleanup.ts";
import { FACTORY_COMMANDS } from "./commands/factory.ts";
import { AREA_COMMANDS } from "./commands/area.ts";
import { WORKFLOW_COMMANDS } from "./commands/workflow.ts";
import { runCommand, type CliIo, type Command, type RunEnvironment } from "./lib/command.ts";
import { exitCodeFor } from "./lib/errors.ts";
import { installedProduct } from "./lib/skills.ts";

export type { CliIo, OutputWriter } from "./lib/command.ts";

export type CommandHandler = (args: readonly string[], io: CliIo) => number | Promise<number>;

/** Registered commands, in help order. */
export const COMMANDS: readonly Command[] = [
  initCommand, statusCommand, configGetCommand, configSetCommand, configUnsetCommand, idNewCommand, indexCommand, lintCommand, logCommand, noteNewCommand, proposalNewCommand, proposalListCommand, proposalBacklogCommand, proposalReviseCommand, proposalSettleCommand, sourceFullTextCommand, sourceDiffCommand, sourceExtractPlanCommand, sourceCleanupPlanCommand, sourceCleanupProposeCommand, sourceCheckCommand, sourceExtractCommand, minutesCheckCommand, minutesRowCommand, recoverCommand, reportNewCommand, reportFixCommand, repoAddCommand, repoChangesCommand, repoRecordCommand, repoKitCheckCommand, repoKitWriteCommand, repoRefreshCommand, repoShowCommand, repoHealthCommand, repoTasksCommand, repoUnlinkCommand, repoNewCommand, questionDropCommand, applyCommand,
  assistantFindingsCommand, assistantDismissCommand,
  syncTrackedCommand, syncWordingCommand, syncSnapshotCommand, syncPlanCommand, syncApplyCommand, syncRenderCommand, syncTasksCommand, syncRecordCommand, viewsCommand, linkCommand, queryCommand, reflectCommand, recallCommand, upgradeCommand, modulesListCommand, modulesOnCommand, modulesOffCommand,
  scheduleInstallCommand, scheduleListCommand, scheduleRemoveCommand, ...WEEKLY_COMMANDS, ...CLEANUP_COMMANDS, ...WORKFLOW_COMMANDS, ...FACTORY_COMMANDS, ...AREA_COMMANDS,
];

export const HELP_TEXT = `Usage: brain <command> [options]

Operate an Ultimate Brain repository. Contract: spec/cli.md.

Global options:
  --brain <path>    Brain directory (else BRAIN_DIR, else ~/.config/ultimate-brain/config.json)
  --json            Print one JSON document on stdout
  --now <time>      Use this ISO 8601 UTC time as "now"
  -h, --help        Show help
  --version         Print the installed version

Commands:
${COMMANDS.map((command) => `  ${command.name.padEnd(16)}${command.summary.split(". ")[0]!.replace(/\.$/, "")}`).join("\n")}
`;

export interface CliOptions extends RunEnvironment {
  /** Extra or replacement handlers, keyed by command path (tests). */
  commands?: ReadonlyMap<string, CommandHandler>;
  io?: CliIo;
}

const defaultIo: CliIo = {
  stdout: process.stdout,
  stderr: process.stderr,
};

export async function runCli(args: readonly string[], options: CliOptions = {}): Promise<number> {
  const io = options.io ?? defaultIo;
  const [first] = args;

  if (first === undefined || first === "help" || first === "--help" || first === "-h") {
    io.stdout.write(HELP_TEXT);
    return 0;
  }

  // spec/cli.md §3.1: --version ignores any command and every other option but --json.
  if (args.includes("--version")) {
    const { version } = installedProduct();
    io.stdout.write(args.includes("--json")
      ? `${JSON.stringify({ ok: true, command: "version", brain: null, data: { version }, warnings: [] })}\n`
      : `${version}\n`);
    return 0;
  }

  const handlers = new Map<string, CommandHandler>();
  for (const command of COMMANDS) {
    handlers.set(command.name, (rest, commandIo) => runCommand(command, rest, commandIo, options));
  }
  // `modules list` is `modules` (§5.20): an alias, kept out of the help.
  handlers.set("modules list", (rest, commandIo) => runCommand(modulesListCommand, rest, commandIo, options));
  for (const [name, handler] of options.commands ?? []) handlers.set(name, handler);

  // Longest command path first, so "note new" wins over "note" and "repo kit check" over "repo kit".
  for (const words of [3, 2, 1]) {
    const name = args.slice(0, words).join(" ");
    const handler = args.length >= words ? handlers.get(name) : undefined;
    if (handler !== undefined) return handler(args.slice(words), io);
  }

  const message = `Unknown command: ${first}`;
  if (args.includes("--json")) {
    io.stdout.write(`${JSON.stringify({ ok: false, command: first, brain: null, error: { code: "USAGE", message } })}\n`);
  } else {
    io.stderr.write(`${message}\nRun "brain --help" for usage.\n`);
  }
  return exitCodeFor("USAGE");
}

const entryPoint = process.argv[1];

if (entryPoint !== undefined && isEntryPoint(entryPoint)) {
  process.exitCode = await runCli(process.argv.slice(2));
}

function isEntryPoint(entryPoint: string): boolean {
  try {
    return realpathSync(entryPoint) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}
