import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import { GLOBAL_OPTIONS } from "../lib/args.ts";
import type { Command, CommandContext } from "../lib/command.ts";
import { commandTable } from "../lib/command-table.ts";
import { BrainError, EXIT_CODES } from "../lib/errors.ts";
import { readStdin } from "../lib/input.ts";
import { allLogLines } from "../lib/runs.ts";
import { brainTerms, redactText, scanText, type PrivateTerms, type ScanHit } from "../lib/private-scan.ts";
import { JOB_NAMES, type Job } from "../lib/schedule.ts";
import { waitingProposals } from "../lib/proposals.ts";
import { Workspace } from "../lib/workspace.ts";
import { noStore } from "../lib/secure-store.ts";
import { shortDay } from "../lib/slots.ts";
import { installedProduct } from "../lib/skills.ts";
import { statusCommand } from "./status.ts";

export const URL_LIMIT = 8000;
const LOG_LINES = 20;

const COUNT_KEYS = new Set(["inputs", "left", "skipped", "waiting", "failed", "notes_read", "seconds", "created", "proposals", "tasks", "actions", "doubtful", "cleaned", "targets", "queued", "changes", "applied", "declined", "open", "stale", "undone", "restored", "notes", "documents", "examples"]);
const SETUP_STEPS = ["started", "prerequisites", "settings", "notion-mcp", "connect", "minutes-prompt", "brain-assistant", "identities", "seeding", "first-value", "schedule", "finished", "first-meeting", "notion-token"];
const SETUP_REASONS = [
  "missing-prerequisite", "gh-missing", "gh-signed-out", "markitdown-missing", "schedule-unsupported", "schedule-not-loaded", "notion-ai-missing", "notion-unreachable",
  "brain-data-not-found", "database-missing", "shape-wrong", "transcript-missing", "assistant-reads-outside", "assistant-missing", "mentions-outside", "button-unbound",
  "samples-left", "remote-failed", "remote-public", "push-failed", "user-stopped", "examples-left", "first-value-unresolved",
];
const CLOSED: Record<string, readonly string[]> = {
  mode: ["attended", "unattended"],
  complete: ["yes", "no"],
  coverage: ["complete", "partial"],
  report: ["yes", "no", "sent", "declined"],
  published: ["yes", "no"],
  result: ["done", "failed", "declined", "applied", "closed", "added", "replaced", "removed", "unchanged"],
  step: SETUP_STEPS,
  by: ["weekly", "session", "catch-up"],
  tidy: ["pair_half", "moved_link", "repeated_value", "exact_duplicate", "stale_draft"],
  credits: ["yes", "no"],
  reason: [...Object.keys(EXIT_CODES), ...SETUP_REASONS],
};
const LOG_OPS = new Set([
  "init", "note-new", "proposal-new", "apply", "sync-create", "sync-update", "upgrade", "repo-add", "repo-record", "full-text", "modules", "report-new", "report-refresh",
  "report-fix", "question-drop", "sync-question", "assistant-dismiss", "weekly-corrections", "correct", "ingest", "publish", "catch-up", "query", "assistant", "reflect", "setup",
  "minutes-written", "meeting-file", "weekly", "tidy", "tidy-undo", "weekly-ticks", "area-read", "factory-add", "factory-set", "factory-archive", "factory-overview",
]);
const TEMPLATE_WORDS = [
  "Ultimate Brain problem report", "Ultimate Brain setup report", "CLI", "skills", "ultimate-brain-skills", "agent", "Claude Code", "Codex", "platform", "Failed", "Brain",
  "notes", "proposals pending", "decisions waiting", "index stale", "views stale", "on its branch", "unreadable records", "Settings", "modules", "publish", "push",
  "status line", "Schedule", "paused", "Runs", "missed", "Warnings", "Log", "none", "unpinned", "pinned", "yes", "no", "on", "off", "ask", "auto",
  "complete", "waiting", "running", "not-run", "Notion credits", "meetings", "notion-ai", "tool", "paste", "files", "Time", "min", "first setup line to the last",
  "done", "failed once", "then done", "template", "examples removed", "custom agent", "personal instructions", "mentions", "pass", "fail", "buttons", "of",
  "first value", "passed on attempt", "unresolved after", "attempts", "not run", "skip", "Tasks off", "not offered", "first value unresolved", "not taken",
  "no Notion credits", "meetings without Notion AI", "weekly review", "Notion AI", "Custom Agents", "markitdown", "gh", "orgs", "documents", "reports", "tasks",
  "planning", "domains", "factories", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct",
  "Nov", "Dec", "darwin", "win32", "linux", "value", "sign-in", "secret-store", "agent-not-found", "skill-missing", "skill-duplicate", "skill-not-allowed", "run-folder", "timeout", "exit", "no-outcome", "died",
  "wrote-outside", "git-unreadable", "notion-token", "incomplete", "recovery-needed", "off-working-branch",
  "state-unreadable", "not-saved", "review-needed", "check", "outside", "unknown",
];

export async function fixedText(): Promise<string[]> {
  const commands = commandTable();
  const words = new Set<string>(TEMPLATE_WORDS);
  for (const command of commands) {
    for (const word of command.name.split(" ")) words.add(word);
    for (const option of Object.keys(command.options)) words.add(`--${option}`);
  }
  for (const option of Object.keys(GLOBAL_OPTIONS)) words.add(`--${option}`);
  for (const code of Object.keys(EXIT_CODES)) words.add(code);
  for (const [key, values] of Object.entries(CLOSED)) {
    words.add(key);
    for (const value of values) words.add(value);
  }
  for (const key of COUNT_KEYS) words.add(key);
  for (const op of LOG_OPS) words.add(op);
  for (const job of JOB_NAMES) words.add(job);
  return [...words];
}

export function tokensOf(line: string): string[] {
  const out: string[] = [];
  for (const match of line.matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g)) out.push(match[1] ?? match[2] ?? match[3]!);
  return out;
}

export async function reduceCommand(line: string): Promise<string> {
  const commands = commandTable();
  const tokens = tokensOf(line);
  if (tokens[0] === "brain") tokens.shift();
  let command: Pick<Command, "name" | "options"> | undefined;
  let used = 0;
  for (const words of [3, 2, 1]) {
    const name = tokens.slice(0, words).join(" ");
    command = tokens.length >= words ? commands.find((candidate) => candidate.name === name) : undefined;
    if (command !== undefined) {
      used = words;
      break;
    }
  }
  const out = ["brain"];
  if (command === undefined) return [...out, ...tokens.map(() => "<value>")].join(" ");
  out.push(...tokens.slice(0, used));
  const options: Record<string, string> = { ...GLOBAL_OPTIONS, ...command.options };
  for (let index = used; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    const match = /^--([a-z][a-z0-9-]*)(=.*)?$/.exec(token);
    const kind = match === null ? undefined : options[match[1]!];
    if (match === null || kind === undefined) {
      out.push("<value>");
      continue;
    }
    if (match[2] !== undefined) {
      out.push(`--${match[1]} <value>`);
      continue;
    }
    out.push(`--${match[1]}`);
    if (kind !== "boolean" && index + 1 < tokens.length) {
      out.push("<value>");
      index += 1;
    }
  }
  return out.join(" ");
}

interface StatusData {
  notes: Record<string, number>;
  proposals: Record<string, number>;
  index_stale: boolean;
  views_stale: string[];
  suppressions: { problems: unknown[] };
  skills: { state: string; name: string | null; version: string | null };
  modules: Record<string, boolean>;
  settings: { publish: string; push: string };
  schedule: {
    recorded: boolean; agent: string | null; paused: unknown;
    jobs: Record<Job, { slot: { at: string[]; days: string[] | null } | "off" | null; last: { slot: string; outcome: string; reason?: string; check?: string } | null; missed: string[] }>;
  };
  attention: { warnings: Array<{ key: string }> };
}

const agentName = (agent: string) => (agent === "codex" ? "Codex" : "Claude Code");
const yesNo = (value: boolean) => (value ? "yes" : "no");

function slotWords(slot: StatusData["schedule"]["jobs"][Job]["slot"]): string {
  if (slot === null || slot === "off") return "off";
  const days = slot.days === null ? "" : `${slot.days.map((day) => day.charAt(0).toUpperCase() + day.slice(1)).join(",")} `;
  return `${days}${slot.at.join(",")}`;
}

function warningKey(key: string): string {
  const colon = key.indexOf(":");
  if (colon === -1) return key;
  const rest = key.slice(colon + 1);
  return (JOB_NAMES as readonly string[]).includes(rest) ? key : key.slice(0, colon);
}

function logLine(line: { timestamp: string; op: string; pairs: Record<string, string> }): string | null {
  if (!LOG_OPS.has(line.op)) return null;
  const pairs = Object.entries(line.pairs).filter(([key, value]) => (COUNT_KEYS.has(key) && /^\d+$/.test(value)) || (CLOSED[key]?.includes(value) ?? false));
  return `- ${line.timestamp} ${line.op}${pairs.map(([key, value]) => ` ${key}=${value}`).join("")}`;
}

async function buildReport(context: CommandContext, agent: string, failed: string | undefined, code: string | undefined): Promise<string> {
  const root = context.brain!.root;
  const status = (await statusCommand.run({
    ...context,
    args: { options: {}, positionals: [] },
    environment: { ...context.environment, secureStore: noStore() },
  })).data as StatusData;
  const total = Object.values(status.notes).reduce((sum, count) => sum + count, 0);
  const waiting = waitingProposals(await Workspace.open(context.brain!), undefined).counts.waiting;
  const keys = status.attention.warnings.map((warning) => warning.key);
  const settings = context.brain!.config.settings;
  const statusLine = typeof settings === "object" && settings !== null && typeof (settings as Record<string, unknown>).status_line === "object"
    && ((settings as Record<string, Record<string, unknown>>).status_line!.show === "on") ? "on" : "off";
  const skills = status.skills.name === null ? `skills ${status.skills.state}` : `skills ${status.skills.name} ${status.skills.version}`;
  const lines = [
    "Ultimate Brain problem report",
    `CLI ${installedProduct().version} · ${skills} · agent ${agentName(agent)} · platform ${process.platform}`,
  ];
  if (failed !== undefined || code !== undefined) lines.push(`Failed: ${[failed === undefined ? null : await reduceCommand(failed), code ?? null].filter((part) => part !== null).join(" · ")}`);
  lines.push(
    `Brain: notes ${total} · proposals pending ${status.proposals.pending ?? 0} · decisions waiting ${waiting} · index stale ${yesNo(status.index_stale)} · views stale ${status.views_stale.length} · on its branch ${yesNo(!keys.includes("off-working-branch"))} · unreadable records ${status.suppressions.problems.length} · skills ${status.skills.state}`,
    `Settings: modules ${Object.entries(status.modules).filter(([, on]) => on).map(([name]) => name).join(", ") || "none"} · publish ${status.settings.publish} · push ${status.settings.push} · status line ${statusLine}`,
    status.schedule.recorded
      ? `Schedule: ${agentName(status.schedule.agent ?? "claude")} · ${JOB_NAMES.map((job) => `${job} ${slotWords(status.schedule.jobs[job].slot)}`).join(" · ")} · paused ${yesNo(status.schedule.paused !== null)}`
      : "Schedule: none",
    `Runs: ${JOB_NAMES.map((job) => {
      const last = status.schedule.jobs[job].last;
      const check = last === null || last.check === undefined || last.check === "passed" ? "" : ` check ${last.check}`;
      return last === null ? `${job} none` : `${job} ${last.outcome} ${shortDay(last.slot)}${last.reason === undefined ? "" : ` (${last.reason})`}${check}`;
    }).join(" · ")} · missed ${JOB_NAMES.reduce((sum, job) => sum + status.schedule.jobs[job].missed.length, 0)}`,
    `Warnings: ${keys.length === 0 ? "none" : [...new Set(keys.map(warningKey))].join(", ")}`,
    "Log:",
    ...(await allLogLines(root)).map(logLine).filter((line): line is string => line !== null).slice(-LOG_LINES),
  );
  return `${lines.join("\n")}\n`;
}

function repositoryOf(): string {
  const manifest = JSON.parse(readFileSync(join(installedProduct().root, "package.json"), "utf8")) as { repository?: unknown };
  const url = typeof manifest.repository === "string" ? manifest.repository : typeof manifest.repository === "object" && manifest.repository !== null ? String((manifest.repository as { url?: unknown }).url ?? "") : "";
  const match = /github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?$/.exec(url);
  if (match === null) throw new BrainError("INTERNAL", "The package's repository field doesn't name a GitHub repository");
  return `${match[1]}/${match[2]}`;
}

function refuse(hits: readonly ScanHit[]): never {
  const summary = hits.slice(0, 5).map((hit) => `line ${hit.line} (${hit.kind})`).join(", ");
  throw new BrainError("REPORT_NOT_SAFE", `The text still holds something private, so nothing is offered for sending: ${summary}${hits.length > 5 ? ` and ${hits.length - 5} more` : ""}`, hits);
}

export const problemReportCommand: Command = {
  name: "problem-report",
  usage: "brain problem-report --agent <claude|codex> [--failed \"<command line>\"] [--code <ERROR_CODE>] | --check <file|-> [--json]",
  summary: "Build the problem report for \"report this problem\", redacted and refused when anything private is left; --check runs only the refusing pass on a text. Sends nothing.",
  options: { agent: "string", failed: "string", code: "string", check: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const { args, brain, environment } = context;
    const home = environment.homeDirectory ?? homedir();
    const terms: PrivateTerms = await brainTerms(brain!.root, brain!.config, home);
    const fixed = await fixedText();
    const check = args.options.check as string | undefined;
    if (check !== undefined) {
      if (["agent", "failed", "code"].some((option) => args.options[option] !== undefined)) throw new BrainError("USAGE", "--check takes only a file, or - for standard input");
      let text: string;
      try {
        text = check === "-" ? await (environment.stdin?.read(1 << 20, 10_000) ?? readStdin()) : await readFile(check, "utf8");
      } catch (error) {
        throw new BrainError("INPUT_UNREADABLE", `Cannot read ${check}: ${error instanceof Error ? error.message : String(error)}`);
      }
      const hits = scanText(text, terms, fixed);
      if (hits.length > 0) refuse(hits);
      return { data: { safe: true }, human: "Nothing private found.\n" };
    }
    const agent = args.options.agent as string | undefined;
    if (agent !== "claude" && agent !== "codex") throw new BrainError("USAGE", "problem-report needs --agent claude or --agent codex");
    const code = args.options.code as string | undefined;
    if (code !== undefined && !Object.hasOwn(EXIT_CODES, code)) throw new BrainError("USAGE", `--code needs one of the CLI's error codes (spec/cli.md §3.5), not ${code}`);
    const raw = await buildReport(context, agent, args.options.failed as string | undefined, code);
    const text = redactText(raw, terms, fixed);
    const hits = scanText(text, terms, fixed);
    if (hits.length > 0) refuse(hits);
    const version = installedProduct().version;
    const title = `Problem report: ${version}, ${agentName(agent)}${code === undefined ? "" : `, ${code}`}`;
    const repository = repositoryOf();
    const issueUrl = `https://github.com/${repository}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`;
    return {
      data: { text, title, label: "problem-report", repository, issue_url: issueUrl, url_fits: issueUrl.length <= URL_LIMIT },
      human: text,
    };
  },
};
