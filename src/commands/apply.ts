import { applyAll, parseApplyInput } from "../lib/apply.ts";
import type { Command } from "../lib/command.ts";
import { readJsonInput } from "../lib/input.ts";
import { readPull } from "../lib/sync-pull.ts";
import { Workspace } from "../lib/workspace.ts";
import { lintWarnings } from "../lib/warnings.ts";
import { writePrintedTexts } from "../text/findings.ts";

export const applyCommand: Command = {
  name: "apply",
  usage: "brain apply [--input <file|->] [--record-only] [--dry-run] [--json]",
  summary: "Apply decided proposals, your corrections from Notion among them. Atomic per item; exits 1 if any item failed.",
  options: { input: "string", "record-only": "boolean", "dry-run": "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const path = args.options.input as string | undefined;
    const input = path === undefined ? { decisions: null } : parseApplyInput(await readJsonInput(path, "apply"));
    const dryRun = args.options["dry-run"] === true;
    const workspace = await Workspace.open(brain!);
    const pulled = await readPull(brain!.root);
    const latestReadApplied = pulled.state === "read" && pulled.pull.plans.some((run) => run.finished !== null);
    const result = applyAll(workspace, input, { now, recordOnly: args.options["record-only"] === true, latestReadApplied });
    workspace.refuseUnreadableAgreed();
    const warnings = lintWarnings(workspace.warnings());

    if (!dryRun) {
      await workspace.commit(result.log, now);
    }
    const lines = [
      ...result.decisions.map((item) => `${item.result} ${item.proposal} ${item.action}${item.reason === undefined ? "" : ` (${item.reason})`}`),
    ];
    return {
      data: { dry_run: dryRun, decisions: result.decisions, notion_writes: result.notion_writes, summary: result.summary },
      warnings,
      exitCode: result.summary.failed > 0 ? 1 : 0,
      human: lines.length === 0 ? writePrintedTexts().nothing_to_apply : `${lines.join("\n")}\n`,
    };
  },
};
