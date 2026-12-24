import { readFile } from "node:fs/promises";
import { access } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import { worstBackup, type BackupFacts } from "../lib/backup.ts";
import { collectAttention } from "../lib/brain-attention.ts";
import { openBrain, type Brain } from "../lib/brain.ts";
import type { Command, CommandContext, InputSource, Warning } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile, ensureDirectory, resolveWritableTarget } from "../lib/fs-safe.ts";
import { isRecord } from "../lib/input.ts";
import { interruptedWrite } from "../lib/journal.ts";
import { waitingProposals } from "../lib/proposals.ts";
import { logLinesOf } from "../lib/runs.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { noStore } from "../lib/secure-store.ts";
import { Workspace } from "../lib/workspace.ts";
import { inLanguage, languageOf } from "../text/language.ts";

export const LINE_CHARS = 60;
const SETTINGS = ".claude/settings.json";
const STDIN_MS = 200;
const STDIN_BYTES = 64 * 1024;
const OURS = { type: "command", command: "brain status-line" };

const TRUST_ITEMS: Record<string, string> = {
  "off-working-branch": "not on its branch",
  "suppressions-unreadable": "restricted notes unreadable",
  "skills-invalid": "skills broken",
};
const RUN_ITEMS: Array<[RegExp, (job: string) => string]> = [
  [/^agent-sign-in$/, () => "can't sign in"],
  [/^run-problem:(.+)$/, (job) => `${short(job)} failed`],
  [/^run-missed:(.+)$/, (job) => `${short(job)} missed`],
  [/^run-waiting:(.+)$/, (job) => `${short(job)} needs you`],
];

const short = (job: string) => (job === "weekly-review" ? "weekly" : job);

export interface StatusLine {
  line: string | null;
  items: string[];
  left_out: number;
}

export function fitLine(items: readonly string[]): StatusLine {
  if (items.length === 0) return { line: null, items: [], left_out: 0 };
  for (let kept = items.length; kept >= 1; kept -= 1) {
    const left = items.length - kept;
    const line = `Brain: ${items.slice(0, kept).join(" · ")}${left > 0 ? ` · +${left}` : ""}`;
    if (line.length <= LINE_CHARS) return { line, items: [...items], left_out: left };
  }
  return { line: `Brain: +${items.length}`, items: [...items], left_out: items.length };
}

export const statusLineCommand: Command = {
  name: "status-line",
  usage: "brain status-line [--brain <path>] [--json]",
  summary: "Print one short line naming what waits in the brain, or nothing when nothing does. Offline; for Claude Code's status line and the start of a Codex session.",
  options: {},
  maxPositionals: 0,
  needsBrain: false,
  async run(context) {
    const brain = await findBrain(context);
    const empty: StatusLine = { line: null, items: [], left_out: 0 };
    if (brain === null || showOf(brain.config) !== "on") return { data: empty, resolvedBrain: brain?.root ?? null, human: "" };
    const result = await inLanguage(languageOf(brain.config), async () => fitLine(await itemsOf(context, brain)));
    return { data: result, resolvedBrain: brain.root, human: result.line === null ? "" : `${result.line}\n` };
  },
};

export const statusLineOnCommand: Command = {
  name: "status-line on",
  usage: "brain status-line on --agent <claude|codex> [--json]",
  summary: "Show the brain's status line: in Claude Code through the brain's .claude/settings.json, in Codex as a session's first line.",
  options: { agent: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const agent = args.options.agent as string | undefined;
    if (agent !== "claude" && agent !== "codex") throw new BrainError("USAGE", "status-line on needs --agent claude or --agent codex");
    const root = brain!.root;
    const settings = isRecord(brain!.config.settings) ? brain!.config.settings : {};
    const current = isRecord(settings.status_line) ? settings.status_line : {};
    const next: Record<string, unknown> = { ...current, show: "on" };
    let written = false;
    if (agent === "claude") {
      const file = await readSettings(root);
      const value = file.statusLine;
      if (!sameValue(value, OURS)) {
        next.replaced = value === undefined ? null : value;
        await writeSettings(root, { ...file, statusLine: OURS });
        written = true;
      }
    }
    if (written || current.show !== "on") await writeConfig(root, brain!.config, next);
    return {
      data: { show: "on", agent, settings_written: written, replaced: next.replaced ?? null },
      human: agent === "claude" ? "The status line is on in Claude Code sessions in this brain.\n" : "Codex sessions in this brain start with the status line.\n",
    };
  },
};

export const statusLineOffCommand: Command = {
  name: "status-line off",
  usage: "brain status-line off [--json]",
  summary: "Stop showing the brain's status line, and put back what the brain's .claude/settings.json had before.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain }) {
    const root = brain!.root;
    const settings = isRecord(brain!.config.settings) ? brain!.config.settings : {};
    const current = isRecord(settings.status_line) ? settings.status_line : {};
    const warnings: Warning[] = [];
    let restored = false;
    if (await exists(join(root, SETTINGS))) {
      const file = await readSettings(root);
      if (sameValue(file.statusLine, OURS)) {
        const next = { ...file };
        const replaced = current.replaced;
        if (replaced === undefined || replaced === null) delete next.statusLine;
        else next.statusLine = replaced;
        await writeSettings(root, next);
        restored = true;
      } else if (current.show === "on" && file.statusLine !== undefined) {
        warnings.push({ code: "STATUS_LINE_CHANGED", message: `${SETTINGS} has another status line now, so it is left as it is.`, path: SETTINGS });
      }
    }
    await writeConfig(root, brain!.config, { show: "off" });
    return { data: { show: "off", settings_written: restored }, warnings, human: "The status line is off.\n" };
  },
};

export const STATUS_LINE_COMMANDS: readonly Command[] = [statusLineCommand, statusLineOnCommand, statusLineOffCommand];

function showOf(config: Record<string, unknown>): "on" | "off" {
  const settings = isRecord(config.settings) ? config.settings : {};
  const status = isRecord(settings.status_line) ? settings.status_line : {};
  return status.show === "on" ? "on" : "off";
}

async function findBrain(context: CommandContext): Promise<Brain | null> {
  const env = context.environment.env ?? process.env;
  const home = context.environment.homeDirectory ?? homedir();
  const flag = context.args.options.brain as string | undefined;
  if (flag === undefined) {
    const stdin = context.environment.stdin ?? processStdin();
    if (stdin.isTTY !== true) {
      for (const folder of foldersOf(await stdin.read(STDIN_BYTES, STDIN_MS))) {
        if (await exists(join(folder, "brain.json"))) return attempt(() => openBrain({ brainFlag: folder, env, homeDirectory: home }));
      }
    }
  }
  return attempt(() => openBrain({ ...(flag === undefined ? {} : { brainFlag: flag }), env, homeDirectory: home }));
}

async function attempt(open: () => Promise<Brain>): Promise<Brain | null> {
  try {
    return await open();
  } catch (error) {
    if (error instanceof BrainError && ["BRAIN_NOT_FOUND", "BRAIN_NOT_CONFIGURED", "BRAIN_IS_PRODUCT_REPO"].includes(error.code)) return null;
    throw error;
  }
}

function foldersOf(text: string): string[] {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return [];
  }
  if (!isRecord(value)) return [];
  const workspace = isRecord(value.workspace) ? value.workspace : {};
  return [workspace.project_dir, workspace.current_dir, value.cwd].filter((folder): folder is string => typeof folder === "string" && folder !== "");
}

function processStdin(): InputSource {
  return {
    isTTY: process.stdin.isTTY === true,
    read(limitBytes, timeoutMs) {
      return new Promise((resolve) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const stream = process.stdin;
        const finish = () => {
          clearTimeout(timer);
          stream.removeListener("data", onData);
          stream.removeListener("end", finish);
          stream.removeListener("error", finish);
          stream.pause();
          stream.destroy();
          resolve(Buffer.concat(chunks).subarray(0, limitBytes).toString("utf8"));
        };
        const onData = (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= limitBytes) finish();
        };
        const timer = setTimeout(finish, timeoutMs);
        stream.on("data", onData);
        stream.once("end", finish);
        stream.once("error", finish);
      });
    },
  };
}

async function itemsOf(context: CommandContext, brain: Brain): Promise<string[]> {
  const env = context.environment.env ?? process.env;
  const root = brain.root;
  const { attention, input } = await collectAttention({
    root, config: brain.config, env, home: context.environment.homeDirectory ?? homedir(), now: context.now, store: noStore(),
    ...(context.environment.hostname === undefined ? {} : { host: context.environment.hostname }),
  });
  const keys = attention.warnings.map((warning) => warning.key);
  const trust = [
    ...(interruptedWrite(root) !== "none" ? ["recovery needed"] : []),
    ...Object.entries(TRUST_ITEMS).filter(([key]) => keys.includes(key)).map(([, item]) => item),
    ...backupItem(input.backup, attention.warnings),
  ];
  const runs: string[] = [];
  for (const [pattern, words] of RUN_ITEMS) {
    for (const key of keys) {
      const match = pattern.exec(key);
      if (match !== null) runs.push(words(match[1] ?? ""));
    }
  }
  const workspace = await Workspace.open(brain);
  const waiting = waitingProposals(workspace, undefined).counts.waiting;
  const decisions = waiting === 0 ? [] : [`${waiting} decision${waiting === 1 ? "" : "s"} waiting`];
  const week = await weekToTick(root, workspace);
  return [...trust, ...runs, ...decisions, ...(week === null ? [] : [week])];
}

function backupItem(backup: BackupFacts | null, warnings: ReadonlyArray<{ key: string }>): string[] {
  const counted = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  switch (worstBackup(warnings)) {
    case "backup-push-failed": return ["backup failed"];
    case "backup-unreadable": return ["backup unreadable"];
    case "backup-none": return ["no backup"];
    case "backup-ahead": return [`${counted(backup!.ahead!, "change")} not backed up`];
    case "backup-uncommitted": return [`${counted(backup!.uncommitted!, "note")} not saved`];
    case null: return [];
  }
}

async function weekToTick(root: string, workspace: Workspace): Promise<string | null> {
  const reports = workspace.notes
    .filter((note) => note.type === "view" && note.attributes.view_kind === "weekly_review" && typeof note.attributes.week === "string")
    .sort((a, b) => String(b.attributes.week).localeCompare(String(a.attributes.week)));
  const latest = reports[0];
  if (latest === undefined) return null;
  const notion = latest.attributes.notion;
  if (notion === undefined || notion === null || notion === "") return null;
  const counts = isRecord(latest.attributes.counts) ? latest.attributes.counts : {};
  const open = (typeof counts.actions === "number" ? counts.actions : 0) + (typeof counts.doubtful === "number" ? counts.doubtful : 0);
  if (open <= 0) return null;
  const read = (await logLinesOf(root, "weekly-ticks")).some((line) => line.pairs.week === latest.attributes.week);
  return read ? null : `week: ${open} to tick`;
}

async function readSettings(root: string): Promise<Record<string, unknown>> {
  await resolveWritableTarget(root, SETTINGS).catch((error: unknown) => {
    if (error instanceof BrainError) throw error;
  });
  let text: string;
  try {
    text = await readFile(join(root, SETTINGS), "utf8");
  } catch {
    return {};
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new BrainError("INPUT_INVALID", `${SETTINGS} isn't valid JSON: fix it, then try again`);
  }
  if (!isRecord(value)) throw new BrainError("INPUT_INVALID", `${SETTINGS} isn't a JSON object: fix it, then try again`);
  return value;
}

async function writeSettings(root: string, value: Record<string, unknown>): Promise<void> {
  await ensureDirectory(root, ".claude");
  await atomicWriteFile(root, SETTINGS, `${JSON.stringify(value, null, 2)}\n`);
}

async function writeConfig(root: string, config: Record<string, unknown>, statusLine: Record<string, unknown>): Promise<void> {
  const settings = isRecord(config.settings) ? config.settings : {};
  const next = { ...config, settings: { ...settings, status_line: statusLine } };
  const schemas = loadSchemas();
  if (!schemas.brain(next)) throw new BrainError("BRAIN_CONFIG_INVALID", `brain.json would be invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
  await atomicWriteFile(root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
