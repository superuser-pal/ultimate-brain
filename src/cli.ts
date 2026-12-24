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
import { logCommand, logFindCommand } from "./commands/log.ts";
import { mineCommand } from "./commands/mine.ts";
import { modulesListCommand, modulesOffCommand, modulesOnCommand } from "./commands/modules.ts";
import { noteNewCommand } from "./commands/note.ts";
import { linkCommand } from "./commands/link.ts";
import { upgradeCommand } from "./commands/upgrade.ts";
import { proposalBacklogCommand, proposalReviseCommand, proposalSettleCommand, proposalListCommand, proposalNewCommand } from "./commands/proposal.ts";
import { reportFixCommand, reportNewCommand } from "./commands/report.ts";
import { SCHEDULE_COMMANDS } from "./commands/schedule.ts";
import { runDueCommand } from "./commands/run-due.ts";
import { runReplyCommand } from "./commands/run-reply.ts";
import { ackCommand } from "./commands/ack.ts";
import { packCommand } from "./commands/pack.ts";
import { problemReportCommand } from "./commands/problem-report.ts";
import { STATUS_LINE_COMMANDS } from "./commands/status-line.ts";
import { repoAddCommand, repoChangesCommand, repoHealthCommand, repoKitCheckCommand, repoKitWriteCommand, repoNewCommand, repoRecordCommand, repoRefreshCommand, repoShowCommand, repoTasksCommand, repoUnlinkCommand } from "./commands/repo.ts";
import { recoverCommand, sourceExtractCommand } from "./commands/extract.ts";
import { sourceCheckCommand, sourceCleanupPlanCommand, sourceCleanupProposeCommand, sourceDiffCommand, sourceExtractPlanCommand, sourceForgetCommand, sourceFullTextCommand } from "./commands/source.ts";
import { minutesCheckCommand, minutesRowCommand } from "./commands/minutes.ts";
import { queryCommand } from "./commands/query.ts";
import { reflectCommand } from "./commands/reflect.ts";
import { recallCommand } from "./commands/recall.ts";
import { questionDropCommand } from "./commands/question.ts";
import { syncSendsCommand } from "./commands/sync-sends.ts";
import { syncClosedCommand, syncClosedQuestionCommand, syncClosedRecordCommand } from "./commands/sync-closed.ts";
import { syncApplyCommand, syncPlanCommand, syncSnapshotCommand, syncPullCommand, syncPublishCommand, syncRecordCommand, syncRenderCommand, syncTasksCommand, syncTrackedCommand, syncPropertiesCommand, syncWordingCommand } from "./commands/sync.ts";
import { viewsCommand } from "./commands/views.ts";
import { WEEKLY_COMMANDS } from "./commands/weekly.ts";
import { CLEANUP_COMMANDS } from "./commands/cleanup.ts";
import { FACTORY_COMMANDS } from "./commands/factory.ts";
import { AREA_COMMANDS } from "./commands/area.ts";
import { WORKFLOW_COMMANDS } from "./commands/workflow.ts";
import { INPUTS_COMMANDS } from "./commands/inputs.ts";
import { SECRETS_COMMANDS } from "./commands/secrets.ts";
import { SKILLS_COMMANDS } from "./commands/skills.ts";
import { MIGRATION_COMMANDS } from "./commands/migration.ts";
import { NOTION_COMMANDS } from "./commands/notion.ts";
import { SWITCH_COMMANDS } from "./commands/switch.ts";
import { DATABASE_COMMANDS } from "./commands/database.ts";
import { PULL_COMMANDS } from "./commands/pull.ts";
import { AUDIT_COMMANDS } from "./commands/audit.ts";
import { MEMORY_COMMANDS } from "./commands/memory.ts";
import { runCommand, type CliIo, type Command, type RunEnvironment } from "./lib/command.ts";
import { exitCodeFor } from "./lib/errors.ts";
import { setCommandTable } from "./lib/command-table.ts";
import { installedProduct } from "./lib/skills.ts";

export type { CliIo, OutputWriter } from "./lib/command.ts";

export type CommandHandler = (args: readonly string[], io: CliIo) => number | Promise<number>;

export const COMMANDS: readonly Command[] = [
  initCommand,
  statusCommand,
  configGetCommand,
  configSetCommand,
  configUnsetCommand,
  idNewCommand,
  indexCommand,
  lintCommand,
  logCommand,
  logFindCommand,
  noteNewCommand,
  proposalNewCommand,
  proposalListCommand,
  proposalBacklogCommand,
  proposalReviseCommand,
  proposalSettleCommand,
  sourceFullTextCommand,
  sourceDiffCommand,
  sourceExtractPlanCommand,
  sourceCleanupPlanCommand,
  sourceCleanupProposeCommand,
  sourceCheckCommand,
  sourceExtractCommand,
  sourceForgetCommand,
  minutesCheckCommand,
  minutesRowCommand,
  recoverCommand,
  reportNewCommand,
  reportFixCommand,
  repoAddCommand,
  repoChangesCommand,
  repoRecordCommand,
  repoKitCheckCommand,
  repoKitWriteCommand,
  repoRefreshCommand,
  repoShowCommand,
  repoHealthCommand,
  repoTasksCommand,
  repoUnlinkCommand,
  repoNewCommand,
  questionDropCommand,
  applyCommand,
  mineCommand,
  assistantFindingsCommand,
  assistantDismissCommand,
  syncTrackedCommand,
  syncWordingCommand,
  syncPropertiesCommand,
  syncSnapshotCommand,
  syncPullCommand,
  syncPublishCommand,
  syncPlanCommand,
  syncApplyCommand,
  syncRenderCommand,
  syncTasksCommand,
  syncSendsCommand,
  syncRecordCommand,
  syncClosedCommand,
  syncClosedQuestionCommand,
  syncClosedRecordCommand,
  viewsCommand,
  linkCommand,
  queryCommand,
  reflectCommand,
  recallCommand,
  upgradeCommand,
  modulesListCommand,
  modulesOnCommand,
  modulesOffCommand,
  ...SCHEDULE_COMMANDS,
  runDueCommand,
  runReplyCommand,
  ackCommand,
  ...STATUS_LINE_COMMANDS,
  problemReportCommand,
  packCommand,
  ...WEEKLY_COMMANDS,
  ...CLEANUP_COMMANDS,
  ...WORKFLOW_COMMANDS,
  ...FACTORY_COMMANDS,
  ...AREA_COMMANDS,
  ...SWITCH_COMMANDS,
  ...SECRETS_COMMANDS,
  ...DATABASE_COMMANDS,
  ...PULL_COMMANDS,
  ...INPUTS_COMMANDS,
  ...SKILLS_COMMANDS,
  ...MIGRATION_COMMANDS,
  ...NOTION_COMMANDS,
  ...MEMORY_COMMANDS,
  ...AUDIT_COMMANDS,
];

setCommandTable(COMMANDS);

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
  handlers.set("modules list", (rest, commandIo) => runCommand(modulesListCommand, rest, commandIo, options));
  for (const [name, handler] of options.commands ?? []) handlers.set(name, handler);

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
