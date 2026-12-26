import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import type { Command, Warning } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { worstBackup } from "../lib/backup.ts";
import { branchCheck } from "../lib/branch.ts";
import { buildIndex } from "../lib/index-builder.ts";
import { keyLayerSummary } from "../lib/key-layer-summary.ts";
import { lintBrain } from "../lib/lint.ts";
import { compareCodePoints, scanNotes } from "../lib/notes.ts";
import { shownLogLine } from "../lib/proposal-read.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { isRecord, readJsonInput } from "../lib/input.ts";
import { databaseId, modulesOf } from "../lib/modules.ts";
import { expandPath, linkedRepos, workTreeTop } from "../lib/repos.ts";
import { unattendedRuns, weeklyRun } from "../lib/runs.ts";
import { ATTEMPT_PATH, readState, weeklySettings, weeklySnapshotPath } from "../lib/weekly-state.ts";
import { collectAttention } from "../lib/brain-attention.ts";
import { dropFolderFacts } from "../lib/drop-folder.ts";
import { scheduleFacts } from "../lib/schedule-status.ts";
import { setupLine, setupStatus } from "../lib/setup.ts";
import { effectiveStyle, type Style } from "../lib/style.ts";
import { contextFor, indexNotes, loadSuppressions, restrictionOf } from "../lib/suppressions.ts";
import { spaceLanguage, taskOption } from "../lib/space-names.ts";
import { normalizeTimestamp } from "../lib/time.ts";
import { installedProduct } from "../lib/skills.ts";
import { homeOf, statusSkills } from "../lib/skills-pin.ts";
import { readAgentsMarkdown } from "../lib/structure.ts";
import { inLanguage } from "../text/language.ts";
import { statusTexts } from "../text/status.ts";

const NOTE_TYPES = ["domain", "area", "project", "person", "org", "meeting", "decision", "question", "source", "view", "goal", "memory", "reference"];
const PROPOSAL_STATUSES = ["pending", "approved", "edited", "rejected", "applied", "closed"];

const sendsUnreadable = (): Warning => ({ code: "SENDS_UNREADABLE", message: statusTexts().sends_unreadable });
const capturesUnreadable = (): Warning => ({ code: "CAPTURES_UNREADABLE", message: statusTexts().captures_unreadable });

export const statusCommand: Command = {
  name: "status",
  usage: "brain status [--tasks-schema <file|->] [--json]",
  summary: "Show a read-only health summary for this brain.",
  options: { "tasks-schema": "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, environment, now }) {
    const schemas = loadSchemas();
    if (!schemas.brain(brain!.config)) {
      throw new BrainError("BRAIN_CONFIG_INVALID", `brain.json fails schema: ${describeErrors(schemas.brain.errors).join("; ")}`);
    }

    const { notes, problems } = await scanNotes(brain!.root);
    const noteCounts = Object.fromEntries(NOTE_TYPES.map((type) => [type, 0])) as Record<string, number>;
    const proposalCounts = Object.fromEntries(PROPOSAL_STATUSES.map((status) => [status, 0])) as Record<string, number>;
    for (const note of notes) {
      if (note.type === "proposal") {
        const status = note.attributes.status;
        if (typeof status === "string" && status in proposalCounts) proposalCounts[status] += 1;
      } else if (note.type in noteCounts || note.type === "concept") {
        noteCounts[note.type] = (noteCounts[note.type] ?? 0) + 1;
      }
    }

    const index = buildIndex(indexNotes(notes, loadSuppressions(brain!.root))).markdown;
    let currentIndex: string | null = null;
    try {
      currentIndex = await readFile(join(brain!.root, "index.md"), "utf8");
    } catch {
    }
    const issues = lintBrain({
      root: brain!.root,
      notes,
      problems,
      brainConfig: brain!.config,
      indexMarkdown: currentIndex,
      agentsMarkdown: await readAgentsMarkdown(brain!.root),
    });
    const viewStale = issues.filter((issue) => issue.rule === "view-stale").map((issue) => issue.path);
    const reportFreshness = issues.filter((issue) => issue.rule === "report-stale" || issue.rule === "report-freshness-unknown")
      .map((issue) => ({ id: issue.id!, status: issue.rule === "report-stale" ? "stale" : "unknown", message: issue.message }))
      .sort((a, b) => compareCodePoints(a.id, b.id));

    const notion = readNotion(brain!.config);
    const snapshotPath = args.options["tasks-schema"] as string | undefined;
    const snapshot = snapshotPath === undefined ? undefined : await readJsonInput(snapshotPath, "status");
    const noteOnTasks = () => snapshotPath === undefined ? null : tasksStatusNote(brain!.config, snapshot, now);
    const taskNote = noteOnTasks();
    const settings = readSettings(brain!.config);
    const lastLog = await findLastLogLine(brain!.root);
    const linked = await Promise.all(linkedRepos(brain!.config).map(async (repo) => ({ name: repo.name, path: repo.path, area: repo.area, commit: repo.commit, found: (await workTreeTop(expandPath(repo.path, environment.homeDirectory))) !== null })));
    const repos = linked.map(({ path, ...repo }) => repo);
    const loaded = loadSuppressions(brain!.root);
    const eligibility = contextFor(notes, loaded);
    const restrictions = notes.map((note) => restrictionOf(note, eligibility));
    const suppressions = {
      active: loaded.suppressions.filter((entry) => entry.status === "active").length,
      reconciled: loaded.suppressions.filter((entry) => entry.status === "reconciled").length,
      restricted_notes: restrictions.filter((entry) => entry.whole || entry.lines.size > 0).length,
      unresolved_lineage: restrictions.filter((entry) => entry.whole).length,
      problems: loaded.problems,
    };
    const branchResult = await branchCheck(brain!.root);
    const { branch, warning } = branchResult;
    const env = environment.env ?? process.env;
    const home = environment.homeDirectory ?? homedir();
    const skills = statusSkills(brain!.root, installedProduct(), homeOf(environment.env));
    const dropFolder = await dropFolderFacts(brain!.root, home, env);
    const facts = await scheduleFacts(brain!.root, brain!.config, env, home, now, environment.secureStore, environment.hostname);
    const { attention: collected, input } = await collectAttention({ root: brain!.root, config: brain!.config, env, home, now, ...(environment.secureStore === undefined ? {} : { store: environment.secureStore }), ...(environment.hostname === undefined ? {} : { host: environment.hostname }), notes, tasksStatusNote: inLanguage("en", noteOnTasks), skills, branch: branchResult, schedule: facts, dropFolder, repos: linked });
    const attention = { ...collected, warnings: collected.warnings.map((item) => item.key === "tasks-status" && taskNote !== null ? { ...item, message: taskNote } : item) };
    const data = {
      schema_version: brain!.config.schema_version,
      owner: (brain!.config.owner as Record<string, unknown>).name,
      notes: noteCounts,
      proposals: proposalCounts,
      notion,
      tasks_status_note: taskNote,
      modules: modulesOf(brain!.config),
      settings,
      schedule: facts.block,
      unattended: { ...(await unattendedRuns(brain!.root)), weekly: await weeklyOf(brain!.root, now) },
      repos,
      index_stale: currentIndex !== index || issues.some((issue) => issue.rule === "index-stale" && issue.path === "AGENTS.md"),
      views_stale: viewStale,
      report_freshness: reportFreshness,
      suppressions,
      last_log: lastLog === null ? null : shownLogLine(lastLog, notes, loaded),
      skills,
      version_check: input.version.check,
      product: { path: installedProduct().root },
      weekly_snapshot: weeklySnapshotPath(brain!.root, environment.homeDirectory ?? homedir()),
      run_folder: (environment.env ?? process.env).UB_RUN_FOLDER || null,
      setup: await setupStatus(brain!.root, brain!.config, notes, environment.homeDirectory, env, dropFolder),
      drop_folder: dropFolder === null ? null : { path: dropFolder.path, protected: dropFolder.protected, read: dropFolder.read },
      branch,
      packs: input.packs,
      key_layer: await keyLayerSummary(brain!, now),
      captures: { waiting: input.captures?.length ?? null },
      kept_tasks: { orphaned: input.orphanedTasks ?? null },
      briefs_not_written: (input.briefs ?? []).map(({ id, type, title, reason, notion_code }) => ({ id, type, title, reason, notion_code })),
      notion_token: input.notionToken,
      backup: input.backup === null ? null : { ...input.backup, worst: worstBackup(attention.warnings) },
      attention,
    };
    const said = statusTexts();
    const setup = setupLine(data.setup);
    const shown = attention.warnings.slice(0, 3).map((item) => item.message);
    const more = attention.warnings.length > 3 ? [said.more(attention.warnings.length - 3)] : [];
    const first = [setup, ...shown, ...more].filter((line) => line !== null).map((line) => `${line}\n`).join("");
    return { data, warnings: [...(warning === null ? [] : [{ code: warning.code, message: warning.message }]), ...(input.captures === null ? [capturesUnreadable()] : []), ...(input.orphanedTasks === null ? [sendsUnreadable()] : [])], human: said.summary(first, String(data.owner), notes.length, reportFreshness.map((entry) => said.report(String(notes.find((note) => note.id === entry.id)?.attributes.title ?? entry.id), entry.id, entry.message)).join(""), taskNote) };
  },
};

function readNotion(config: Record<string, unknown>): { configured: string[]; missing: string[]; tasks_database: boolean } {
  const notion = config.notion as Record<string, unknown>;
  const configured: string[] = [];
  const missing: string[] = [];
  for (const key of ["domains", "areas", "goals", "key_results", "projects", "meetings", "people", "orgs", "inbox", "documents", ...(modulesOf(config).factories ? ["factories"] : [])]) {
    (databaseId(config, key) !== "" ? configured : missing).push(key);
  }
  const tasks = notion.tasks as Record<string, unknown>;
  return { configured, missing, tasks_database: typeof tasks.database === "string" && tasks.database !== "" };
}

async function weeklyOf(root: string, now: Date) {
  let state: ReturnType<typeof readState> = null;
  try { state = readState(root); } catch { state = null; }
  let attempt: { week: string; started: string; mode: string } | null = null;
  try {
    const value = JSON.parse(await readFile(join(root, ATTEMPT_PATH), "utf8"));
    if (loadSchemas().weekly("attempt")(value)) attempt = value as { week: string; started: string; mode: string };
  } catch { attempt = null; }
  return weeklyRun(root, now, (week) => state?.weeks[week]?.path ?? null, attempt);
}

function readSettings(config: Record<string, unknown>): { publish: string; push: string; unattended: { max_inputs: number }; style: Style; weekly: ReturnType<typeof weeklySettings> } {
  const settings = isRecord(config.settings) ? config.settings : {};
  const unattended = isRecord(settings.unattended) ? settings.unattended : {};
  return {
    publish: settings.publish === "auto" ? "auto" : "ask",
    push: settings.push === "remind" ? "remind" : "auto",
    unattended: { max_inputs: typeof unattended.max_inputs === "number" ? unattended.max_inputs : 10 },
    style: effectiveStyle(config),
    weekly: weeklySettings(config),
  };
}

async function findLastLogLine(root: string): Promise<string | null> {
  let entries: string[];
  try {
    entries = (await readdir(join(root, "log"))).filter((entry) => /^\d{4}-\d{2}\.md$/.test(entry)).sort();
  } catch {
    return null;
  }
  for (const entry of entries.reverse()) {
    try {
      const lines = (await readFile(join(root, "log", entry), "utf8")).trimEnd().split("\n");
      for (const line of lines.reverse()) if (line.startsWith("- ")) return line;
    } catch {
    }
  }
  return null;
}

export function tasksStatusNote(config: Record<string, unknown>, input: unknown, now: Date): string | null {
  const notion = isRecord(config.notion) ? config.notion : {};
  const tasks = isRecord(notion.tasks) ? notion.tasks : {};
  const properties = isRecord(tasks.properties) ? tasks.properties : {};
  if (!isRecord(input) || Object.keys(input).some((key) => !["database", "property", "as_of", "options"].includes(key)) || typeof input.database !== "string" || input.database === "" || input.database !== tasks.database || typeof input.property !== "string" || input.property === "" || input.property !== properties.status || normalizeTimestamp(input.as_of) === undefined || Date.parse(String(input.as_of)) > now.getTime() || !Array.isArray(input.options) || !input.options.every((option) => typeof option === "string")) {
    throw new BrainError("INPUT_INVALID", "Tasks schema snapshot is invalid or does not match the configured database and status property");
  }
  const option = typeof tasks.wont_do_status === "string" ? tasks.wont_do_status : taskOption(spaceLanguage(config), "Status", "Won't Do");
  return modulesOf(config).tasks && !input.options.includes(option) ? statusTexts().tasks_status(option, String(input.as_of)) : null;
}
