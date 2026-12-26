import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname } from "node:path";

import { entryAfterReport, requireAgreed, unmatchedFields } from "../lib/agreed.ts";
import { readDismissals, schemaProblems } from "../lib/assistant-dismissals.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { serializeNewFile } from "../lib/frontmatter.ts";
import { generateId } from "../lib/ids.ts";
import { CheckedDrafts, lostMarks } from "../lib/checked-drafts.ts";
import { assertNoProblems, isRecord, readJsonInput } from "../lib/input.ts";
import { modulesOf } from "../lib/modules.ts";
import { compareCodePoints, scanNotes } from "../lib/notes.ts";
import { reportLinks } from "../lib/report-body.ts";
import { leftOutCounts } from "../lib/scan-warnings.ts";
import { loadSchemas } from "../lib/schemas.ts";
import { namedNotes, shownProposal, withShownProposals } from "../lib/proposal-read.ts";
import { contextFor, publishableNote, requireSuppressions, titleWithheld } from "../lib/suppressions.ts";
import { formatDate, formatTimestamp } from "../lib/time.ts";
import { atomicWriteFile, ensureDirectory } from "../lib/fs-safe.ts";
import { appendLog } from "../lib/log.ts";
import { collectAttention } from "../lib/brain-attention.ts";
import { keyLayerLine } from "../lib/key-layer-checks.ts";
import { keyLayerSummary } from "../lib/key-layer-summary.ts";
import { runProblemLine, withRunSlot } from "../lib/run-slot.ts";
import { localNotes } from "../lib/reach.ts";
import { reflectionNotes } from "../lib/reflect.ts";
import { computeClaims, nextCursor, titleChanges, type Claim } from "../lib/weekly-corrections.ts";
import { refusalsSince } from "../lib/skill-refusals.ts";
import { readDeliveryHistory } from "../lib/memory-deliveries.ts";
import { computePlan, correctionCursor, titlesSince, windowOf, type PlanData } from "../lib/weekly-plan.ts";
import { buildRow, localProblems, MAX_WORDS, movedBody, nextState, notionNames, partialLine, recordProblems, renderBody, unmatchedLine, weeklyTitle, writtenIn, type RecordInput } from "../lib/weekly-record.ts";
import { waitingProposals } from "../lib/proposals.ts";
import { findTidyItems } from "../lib/tidy.ts";
import { computeSelection, limitProblems, selectProblems, type SelectInput, type Selection } from "../lib/weekly-select.ts";
import { emptyState, handoffPaths, isoWeek, localDate, mondayOf, readState, serializeState, STATE_PATH, weeklySettings, weeklySnapshotPath } from "../lib/weekly-state.ts";
import { optionShown, sendInEnglish, spaceLanguage } from "../lib/space-names.ts";
import { Workspace } from "../lib/workspace.ts";
import type { RepoEntry } from "../lib/assistant-findings.ts";
import type { Brain } from "../lib/brain.ts";
import { notionAccess, notionCall } from "../lib/notion-token.ts";
import { NOTION_PACE, Reader } from "../lib/notion-read.ts";
import { linkedRepos } from "../lib/repos.ts";
import { firstReadAt, repliesOfRun, SavedReplies } from "../lib/saved-calls.ts";
import { readWeekly } from "../lib/weekly-snapshot.ts";
import { readForTheBrain } from "../lib/answers.ts";
import type { ReadNote } from "../lib/query.ts";
import { evidenceProblems, handOver, type HandedOver } from "../lib/weekly-evidence.ts";
import { language, staysEnglish } from "../text/language.ts";
import { weeklyTexts } from "../text/weekly.ts";
import { readSnapshot } from "./assistant.ts";
import { repoRollup } from "./repo.ts";

function validated<T>(def: string, value: unknown): T {
  const validate = loadSchemas().weekly(def);
  if (!validate(value)) assertNoProblems(schemaProblems(validate.errors));
  return value as T;
}

async function saveHandoff(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`);
  await rename(temporary, path);
}

async function readHandoff<T extends { input_hash: string }>(path: string, def: string, hash: string | null, what: string, again: string): Promise<T> {
  let value: unknown;
  try {
    value = JSON.parse(await readFile(path, "utf8"));
  } catch {
    assertNoProblems([{ pointer: "/input_hash", message: `no saved ${what} at ${path}: ${again}` }]);
  }
  const validate = loadSchemas().weekly(def);
  if (!validate(value)) assertNoProblems([{ pointer: "/input_hash", message: `the saved ${what} at ${path} is damaged: ${again}` }]);
  if (hash !== null && (value as T).input_hash !== hash) assertNoProblems([{ pointer: "/input_hash", message: `the saved ${what} is from another plan (${(value as T).input_hash}): ${again}` }]);
  return value as T;
}

const NO_ROLLUP: ReadonlySet<string> = new Set(["NO_KIT", "MODE_CONNECTED", "NO_TASKS"]);

async function repoEntries(brain: Brain, given: unknown, now: Date, home: string | undefined): Promise<RepoEntry[]> {
  const fetched = new Map((Array.isArray(given) ? given : []).filter(isRecord).map((entry) => [String(entry.name), entry as unknown as RepoEntry]));
  const entries: RepoEntry[] = [];
  for (const { name } of linkedRepos(brain.config)) {
    const known = fetched.get(name);
    if (known !== undefined) { entries.push(known); continue; }
    try {
      entries.push({ name, rollup: (await repoRollup(brain, name, undefined, now, home)).data });
    } catch (error) {
      if (!(error instanceof BrainError)) throw error;
      if (!NO_ROLLUP.has(error.code)) entries.push({ name, error: error.code === "USAGE" ? staysEnglish("its issues weren't fetched") : error.message });
    }
  }
  return entries;
}

export const weeklySnapshotCommand: Command = {
  name: "weekly snapshot",
  usage: "brain weekly snapshot [--repos <file|->] [--json]",
  summary: "Make the weekly review's Notion snapshot: with the brain's token, or from the replies a scheduled run saved, naming the calls still to make. Writes only the snapshot file.",
  options: { repos: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, environment, now }) {
    const { root, config } = brain!;
    const env = environment.env ?? process.env;
    const access = await notionAccess(root, config, environment.secureStore, env);
    const run = repliesOfRun(env);
    const saved = access.path === "program" || run === null ? null : await SavedReplies.open(run.replies, run.run);
    if (access.path !== "program" && saved === null) {
      throw new BrainError("NOTION_TOKEN_NOT_IN_USE", weeklyTexts().command.no_read_here, { reason: access.reason });
    }
    const send = access.path === "program" ? (method: string, path: string, body?: unknown) => notionCall(root, access, method, path, body) : saved!.send;
    const { notes } = await scanNotes(root);
    const reader = new Reader(sendInEnglish(send, config), saved?.timing ?? environment.notionPace ?? NOTION_PACE);
    const read = await readWeekly(reader, { config, notes, questions: reflectionNotes(notes, requireSuppressions(root)), local: localDate(now) });
    const calls = saved === null || (read.failure !== null && read.failure.status !== null) ? [] : await saved.ask();
    if (calls.length > 0) return { data: { calls, saved: saved!.saved }, human: weeklyTexts().command.calls_to_make(calls.length) };
    const answered = saved !== null && saved.saved > 0;
    const failure = read.failure === null ? null : { kind: answered && read.failure.kind === staysEnglish("Notion unreachable") ? staysEnglish("Notion read") : read.failure.kind, database: read.failure.database };
    const given = args.options.repos === undefined ? undefined : await readJsonInput(args.options.repos as string, "weekly snapshot");
    const as_of = saved === null ? formatTimestamp(now) : firstReadAt(saved, now);
    const live = failure === null ? read.live : null;
    const snapshot = { as_of, notion: live === null ? "unreachable" : "live", ...live, repos: await repoEntries(brain!, given, now, environment.homeDirectory) };
    readSnapshot(snapshot, config);
    const path = weeklySnapshotPath(root, environment.homeDirectory ?? homedir());
    await saveHandoff(path, snapshot);
    const rows = Object.fromEntries(Object.entries(live ?? {}).filter(([name]) => !name.endsWith("_statuses")).map(([name, list]) => [name, list.length]));
    return {
      data: { calls, snapshot: path, as_of, notion: snapshot.notion, rows, examples_left_out: read.examples_left_out, repeated: read.repeated, left_out: live === null ? [] : read.left_out, failure },
      human: live === null ? weeklyTexts().command.snapshot_brain_only(path) : weeklyTexts().command.snapshot_written(path, live.tasks?.length ?? 0),
    };
  },
};

export const weeklyPlanCommand: Command = {
  name: "weekly plan",
  usage: "brain weekly plan --snapshot <file|-> [--json]",
  summary: "The weekly review's candidates: the week, its window, what changed, the assistant findings, the clusters, and whether the week is quiet. Writes nothing.",
  options: { snapshot: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, environment, now }) {
    if (args.options.snapshot === undefined) throw new BrainError("USAGE", "--snapshot names the Notion snapshot file (brain status's weekly_snapshot)");
    const config = brain!.config;
    const snapshot = readSnapshot(await readJsonInput(args.options.snapshot as string, "weekly plan"), config);
    const state = readState(brain!.root);
    const agreed = requireAgreed(brain!.root);
    const store = readDismissals(brain!.root);
    if (store.problems.length > 0) throw new BrainError("DISMISSALS_UNREADABLE", `${store.problems[0]}; run brain lint to see it`);
    const scanned = await scanNotes(brain!.root);
    const titles = await titleChanges(brain!.root, titlesSince(state, now), scanned.notes);
    const loaded = requireSuppressions(brain!.root);
    const cleanup = await findTidyItems(brain!.root, scanned.notes, loaded, now, localDate(now), isoWeek(localDate(now)));
    const planned = computePlan({ snapshot, notes: scanned.notes, loaded, config, dismissals: store.entries, state, now, titles, cleanup, agreed, deliveries: await readDeliveryHistory(brain!.root) });
    const data: PlanData = { ...planned, skill_refusals: await refusalsSince(brain!.root, planned.window.from) };
    const shown = data.findings.filter((finding) => finding.repetition.show).length;
    const files = handoffPaths(brain!.root, environment.homeDirectory ?? homedir());
    if (!data.quiet) {
      await saveHandoff(files.plan, data);
      await rm(files.selection, { force: true });
      await rm(files.evidence, { force: true });
    }
    const summary = {
      week: data.week, as_of: data.as_of, local_date: data.local_date, notion: data.notion, window: data.window, report: data.report,
      input_hash: data.input_hash, quiet: data.quiet, file: data.quiet ? null : files.plan,
      counts: {
        changes: data.changes.length, findings: data.findings.length, findings_shown: shown, clusters: data.clusters.length,
        clusters_left: data.clusters_left.length, corrections: data.corrections.length, pending: data.pending.length, earlier_open: data.earlier_open,
        cleanup: data.cleanup.length, done: data.done.length, carry: data.carry.length,
      },
    };
    return {
      data: summary,
      warnings: leftOutCounts(scanned.problems),
      human: data.quiet
        ? weeklyTexts().command.quiet(data.week)
        : weeklyTexts().command.planned(data.week, data.changes.length, shown, data.clusters.length, data.clusters_left.length),
    };
  },
};

async function readHandedOver(path: string): Promise<HandedOver | null> {
  try {
    const value: unknown = JSON.parse(await readFile(path, "utf8"));
    return loadSchemas().weekly("handedOver")(value) ? value as HandedOver : null;
  } catch {
    return null;
  }
}

function noteReader(brain: Brain, plan: PlanData): Promise<(id: string) => ReadNote> {
  const ids = [...new Set([...plan.clusters.flatMap((cluster) => [cluster.notes, cluster.evidence].flat()).flatMap((note) => (isRecord(note) && typeof note.id === "string" ? [note.id] : [])), ...plan.corrections.flatMap((claim) => claim.targets.map((target) => target.note))])];
  return readForTheBrain(brain, ids);
}

export const weeklyEvidenceCommand: Command = {
  name: "weekly evidence",
  usage: "brain weekly evidence [--json]",
  summary: "Hand over the next checks to judge, up to the run's limit, each with the text of the notes it rests on. Run it again until left is 0. Writes nothing in the brain.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain, environment }) {
    const files = handoffPaths(brain!.root, environment.homeDirectory ?? homedir());
    const plan = await readHandoff<PlanData>(files.plan, "plan", null, "plan", staysEnglish("run brain weekly plan again"));
    const saved = await readHandedOver(files.evidence);
    const before = saved?.input_hash === plan.input_hash ? saved : { input_hash: plan.input_hash, notes: [], checks: [] };
    const { reply, after } = handOver(plan, before, await noteReader(brain!, plan));
    await saveHandoff(files.evidence, after);
    return { data: reply, human: weeklyTexts().command.evidence(reply.checks.length, after.notes.length - before.notes.length, reply.left) };
  },
};

export const weeklySelectCommand: Command = {
  name: "weekly select",
  usage: "brain weekly select --input <file|-> [--json]",
  summary: "Choose the week's row items within the limits (five Actions, ten doubtful items, five targets of session items) and queue the rest. Writes nothing.",
  options: { input: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, environment, now }) {
    const raw = validated<Partial<SelectInput> & { input_hash?: string; judged: SelectInput["judged"] }>("selectInput", await readJsonInput(args.options.input as string | undefined, "weekly select"));
    const files = handoffPaths(brain!.root, environment.homeDirectory ?? homedir());
    const plan = raw.plan ?? await readHandoff<PlanData>(files.plan, "plan", raw.input_hash!, "plan", staysEnglish("run brain weekly plan again"));
    const input: SelectInput = { plan, judged: raw.judged };
    const { notes } = await scanNotes(brain!.root);
    const byId = new Map(withShownProposals(notes, contextFor(notes, requireSuppressions(brain!.root))).map((note) => [note.id, note]));
    assertNoProblems(selectProblems(input, byId));
    const limits = { now, max_usd: weeklySettings(brain!.config).max_usd, scheduled: (environment.env ?? process.env).UB_RUN_JOB === "weekly-review" };
    if (input.judged.clusters.length + input.judged.corrections.length > 0) assertNoProblems(evidenceProblems(input, await readHandedOver(files.evidence), await noteReader(brain!, input.plan)));
    assertNoProblems(limitProblems(input, limits));
    const data = computeSelection(input, byId, readState(brain!.root), limits);
    await saveHandoff(files.selection, data);
    const part = (letter: string) => data.items.filter((item) => item.part === letter).length;
    return { data, human: weeklyTexts().command.selected(part("A"), part("C"), part("T"), data.queued.length, data.coverage) };
  },
};

export const weeklyRecordCommand: Command = {
  name: "weekly record",
  usage: "brain weekly record --input <file|-> [--json]",
  summary: "Write this week's review (one file per ISO week, rewritten in place on a rerun) and the weekly state, and log the weekly line.",
  options: { input: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, environment, now }) {
    const raw = validated<Omit<RecordInput, "plan" | "selection"> & { plan?: PlanData; selection?: Selection; input_hash?: string }>("recordInput", await readJsonInput(args.options.input as string | undefined, "weekly record"));
    const files = handoffPaths(brain!.root, environment.homeDirectory ?? homedir());
    const { input_hash: hash, ...rest } = raw;
    const input: RecordInput = hash === undefined
      ? rest as RecordInput
      : {
          ...rest,
          plan: await readHandoff<PlanData>(files.plan, "plan", hash, "plan", staysEnglish("run brain weekly plan and select again")),
          selection: await readHandoff<Selection>(files.selection, "selection", hash, "selection", staysEnglish("run brain weekly select again")),
        };
    const current = readState(brain!.root);
    requireAgreed(brain!.root);
    const workspace = await Workspace.open(brain!);
    const byId = new Map(workspace.notes.map((note) => [note.id, note]));
    const byPath = new Map(workspace.notes.map((note) => [note.path, note]));
    const settings = isRecord(brain!.config.settings) ? brain!.config.settings : {};
    assertNoProblems(recordProblems(input, now, current, byId, settings.publish === "auto"));
    const local = localNotes(workspace.notes);
    assertNoProblems(localProblems(input, byId, local));

    const proposals = new Map(input.proposals.map((entry) => [entry.key, entry.proposal]));
    const get = (id: string) => workspace.get(id);
    const previous = current?.weeks[input.plan.week]?.row ?? {};
    const context = contextFor(workspace.notes, requireSuppressions(brain!.root));
    const row = buildRow(input, previous, (item) => item.proposal ?? proposals.get(item.key)!, get, namedNotes(workspace.notes, context), local, (id) => shownProposal(get(id)!, workspace, context), current?.weeks[input.plan.week]?.expectations ?? {}, notionNames(brain!.config));
    const setWeekly = (id: string, value: string | null) => {
      const note = workspace.get(id);
      if (note === undefined || note.attributes.status !== "pending") return;
      const document = workspace.edit(note);
      if (value === null) delete document.attributes.weekly; else document.attributes.weekly = value;
      workspace.save(note.path, document);
    };
    const proposed = [...row.A, ...row.C].filter((line) => line.proposal !== "");
    for (const line of proposed) setWeekly(line.proposal, input.plan.week);
    for (const id of [...row.queuedCarried, ...row.dropped]) setWeekly(id, null);
    for (const line of proposed) row.slots[line.label]!.base = baseOf(workspace, line.proposal);
    const waiting = waitingProposals(workspace, undefined).counts.waiting;
    const { attention } = await collectAttention({
      root: brain!.root, config: brain!.config, env: environment.env ?? process.env, home: environment.homeDirectory ?? homedir(), now,
      ...(environment.secureStore === undefined ? {} : { store: environment.secureStore }),
      ...(environment.hostname === undefined ? {} : { host: environment.hostname }),
    });
    const unmatched = nameUnmatched(workspace, input.plan);
    const rendered = renderBody(input, row, waiting, byPath, runProblemLine(attention.warnings), unmatched, keyLayerLine(await keyLayerSummary(brain!, now, { toCarry: true })), (status) => optionShown(spaceLanguage(brain!.config), "inbox", "Brain Status", status));
    assertNoProblems(rendered.problems);
    if (rendered.words > MAX_WORDS) throw new BrainError("WEEKLY_TOO_LONG", `Your week is ${rendered.words} words, over ${MAX_WORDS} (the header, the to-dos and link targets not counted): shorten In short, Highlights and Focus first`);

    const plan: PlanData = input.plan;
    const monday = mondayOf(plan.local_date);
    const existing = plan.report === null ? undefined : workspace.get(plan.report.id);
    if (plan.report !== null && (existing === undefined || existing.type !== "view" || existing.attributes.view_kind !== "weekly_review")) {
      assertNoProblems([{ pointer: "/plan/report", message: `${plan.report.id} is not this week's weekly review` }]);
    }
    const linked = reportLinks(workspace, rendered.body).linked.filter((linkedId) => byId.get(linkedId)?.type !== "proposal").sort(compareCodePoints);
    const coverage = input.selection.coverage;
    const omitted = { clusters: input.selection.omitted.clusters.length, correction_targets: input.selection.omitted.correction_targets };
    const date = formatDate(now);
    const counts = { ...input.selection.counts, actions: row.A.length, doubtful: row.C.length, cleaned: row.U.length };
    const fields = {
      week: plan.week, window: { from: plan.window.from, to: plan.window.to }, coverage, omitted, counts,
      generated_from: linked, generated_at: formatTimestamp(now),
    };
    let id: string;
    let path: string;
    if (existing !== undefined) {
      const document = workspace.edit(existing);
      Object.assign(document.attributes, fields, writtenIn(existing.body) === language() ? {} : { title: weeklyTitle(monday) }, { window: { from: (document.attributes.window as { from: string } | undefined)?.from ?? plan.window.from, to: plan.window.to }, updated: date });
      document.body = `\n${rendered.body}`;
      workspace.save(existing.path, document);
      id = existing.id;
      path = existing.path;
    } else {
      id = generateId("vw", workspace.ids());
      path = staysEnglish(`reports/${monday}-weekly-review.md`);
      if (workspace.exists(path)) assertNoProblems([{ pointer: "/plan/report", message: `${path} exists but the state doesn't name it: plan again, or run brain lint` }]);
      workspace.write(path, serializeNewFile({ id, type: "view", title: weeklyTitle(monday), view_kind: "weekly_review", ...fields, created: date, updated: date }, rendered.body));
    }
    const moved: Array<{ id: string; path: string; week: string }> = [];
    for (const [earlier, entries] of row.moved) {
      const reportId = current?.weeks[earlier]?.report;
      const earlierReport = reportId === undefined ? undefined : workspace.get(reportId);
      if (earlierReport === undefined) continue;
      const document = workspace.edit(earlierReport);
      document.body = movedBody(document.body, new Set(entries.map((entry) => entry.label)), plan.week, entries.filter((entry) => entry.part === "A").length, entries.filter((entry) => entry.part === "C").length);
      document.attributes.updated = date;
      workspace.save(earlierReport.path, document);
      moved.push({ id: earlierReport.id, path: earlierReport.path, week: earlier });
      const movedIds = new Set(entries.map((entry) => entry.proposal));
      for (const [label, slot] of Object.entries(current?.weeks[earlier]?.row ?? {})) {
        if (!label.startsWith("U") && !movedIds.has(slot.proposal) && workspace.get(slot.proposal)?.attributes.weekly === earlier) setWeekly(slot.proposal, null);
      }
    }
    const state = nextState(current ?? emptyState(), input, { id, path }, row);
    workspace.writeText(STATE_PATH, serializeState(state));
    const errors = workspace.newErrors();
    if (errors.length > 0) assertNoProblems(errors.map((issue) => ({ pointer: "", message: `${issue.path}: ${issue.rule}: ${issue.message}` })));

    const failures = input.failures.length > 0 ? [["failures", input.failures.join("; ")] as const] : [];
    const pairs = [
      ["mode", input.mode], ["week", plan.week], ["coverage", coverage], ["actions", counts.actions], ["doubtful", counts.doubtful], ["cleaned", counts.cleaned],
      ["targets", counts.targets], ["queued", counts.queued], ["changes", plan.changes.length], ["failed", input.failures.length], ...failures,
      ["published", input.publish ? "yes" : "no"], ["notes_read", input.notes_read], ["seconds", input.seconds],
    ] as const;
    const result = await workspace.commit([{ op: "weekly", id: "-", title: "", pairs: withRunSlot("weekly", pairs, environment.env ?? process.env) }], now);
    await rm(files.plan, { force: true });
    await rm(files.selection, { force: true });
    await rm(files.evidence, { force: true });
    return {
      data: { id, path, week: plan.week, coverage, partial: partialLine(input), closing: weeklyTexts().closing(plan.week, { ...counts, waiting }), counts, changed: [...result.created, ...result.changed].sort(compareCodePoints), moved },
      human: weeklyTexts().command.recorded(existing === undefined, path, counts.actions, counts.doubtful, row.U.length, coverage),
    };
  },
};

const MAX_UNMATCHED_NOTES = 3;

function nameUnmatched(workspace: Workspace, plan: PlanData): string | null {
  if (!workspace.tracksAgreed()) return null;
  const standing = (plan.unmatched ?? []).flatMap((planned) => {
    const note = workspace.get(planned.note);
    if (note === undefined) return [];
    const all = unmatchedFields(note, workspace.agreedEntry(note.id));
    const fields = all.filter(({ field, reported }) => planned.fields.some((entry) => entry.field === field) && (reported === null || reported.week === plan.week));
    return fields.length === 0 ? [] : [{ note, fields, changedTitle: all.some(({ field }) => field === "title"), namedBefore: planned.fields.some((entry) => entry.week === plan.week) }];
  });
  const ordered = [...standing.filter((entry) => entry.namedBefore), ...standing.filter((entry) => !entry.namedBefore)];
  const named = ordered.slice(0, MAX_UNMATCHED_NOTES);
  for (const { note, fields } of named) workspace.setAgreed(note.id, entryAfterReport(workspace.agreedEntry(note.id), fields, plan.week));
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  return unmatchedLine(named.map(({ note, fields, changedTitle }) => ({
    note, fields: fields.map(({ field }) => field),
    nameless: titleWithheld(publishableNote(note, context)) ? "withheld" : changedTitle ? "title" : null,
  })), ordered.length - named.length);
}

function baseOf(workspace: Workspace, proposal: string): Array<{ path: string; hash: string }> {
  const a = workspace.get(proposal)?.attributes ?? {};
  const ids = ["notion_change", "new_task", "new_item", "review_notes"].includes(String(a.kind)) ? [] : [a.target, a.merge_into, a.supersedes].filter((id): id is string => typeof id === "string");
  return [...new Set(ids)].flatMap((id) => {
    const note = workspace.get(id);
    return note === undefined ? [] : [{ path: note.path, hash: `sha256:${createHash("sha256").update(note.raw, "utf8").digest("hex")}` }];
  });
}

async function queuedClaims(root: string, now: Date): Promise<{ claims: Claim[]; state: ReturnType<typeof readState> }> {
  const state = readState(root);
  const scanned = await scanNotes(root);
  const week = isoWeek(localDate(now));
  const titles = await titleChanges(root, titlesSince(state, now), scanned.notes);
  const eligible = reflectionNotes(scanned.notes, requireSuppressions(root));
  const cursor = state?.corrections ?? correctionCursor(null, week);
  const claims = computeClaims({ eligible, all: scanned.notes, cursor, windowFrom: windowOf(state, week, now).from.slice(0, 10), titles });
  return { claims, state };
}

function count(value: unknown, name: string, fallback: number, minimum: number): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum) throw new BrainError("USAGE", `--${name} must be an integer of at least ${minimum}`);
  return parsed;
}

export const weeklyCorrectionsListCommand: Command = {
  name: "weekly corrections list",
  usage: "brain weekly corrections list [--offset <n>] [--limit <n>] [--json]",
  summary: "The queued correction checks and their candidate targets, for \"weekly review corrections\". Writes nothing.",
  options: { offset: "string", limit: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const offset = count(args.options.offset, "offset", 0, 0);
    const limit = count(args.options.limit, "limit", 10, 1);
    const { claims } = await queuedClaims(brain!.root, now);
    const page = claims.slice(offset, offset + limit);
    const next = offset + limit < claims.length ? offset + limit : null;
    return {
      data: { claims: page, total: claims.length, offset, next_offset: next },
      human: claims.length === 0 ? weeklyTexts().command.no_corrections : weeklyTexts().command.corrections(claims.length, page.length, offset),
    };
  },
};

export const weeklyCorrectionsDoneCommand: Command = {
  name: "weekly corrections done",
  usage: "brain weekly corrections done --input <file|-> [--json]",
  summary: "Record the correction checks \"weekly review corrections\" finished, and keep the rest queued.",
  options: { input: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const input = validated<{ claims: Array<{ claim: string; open: string[] }> }>("correctionsDone", await readJsonInput(args.options.input as string | undefined, "weekly corrections done"));
    const { claims, state } = await queuedClaims(brain!.root, now);
    const byClaim = new Map(claims.map((claim) => [claim.claim, claim]));
    const problems: Array<{ pointer: string; message: string }> = [];
    const named = new Set<string>();
    input.claims.forEach((entry, index) => {
      const claim = byClaim.get(entry.claim);
      if (claim === undefined) { problems.push({ pointer: `/claims/${index}/claim`, message: `${entry.claim} is no queued correction check now` }); return; }
      if (named.has(entry.claim)) problems.push({ pointer: `/claims/${index}/claim`, message: `${entry.claim} is named twice` });
      named.add(entry.claim);
      entry.open.forEach((note, at) => { if (!claim.targets.some((target) => target.note === note)) problems.push({ pointer: `/claims/${index}/open/${at}`, message: `${note} is no candidate target of ${entry.claim}` }); });
    });
    assertNoProblems(problems);
    const given = new Map(input.claims.map((entry) => [entry.claim, entry.open]));
    const outcomes = new Map(claims.map((claim) => [claim.claim, given.get(claim.claim) ?? claim.targets.filter((target) => target.pending === null).map((target) => target.note)]));
    const current = state ?? emptyState();
    const corrections = nextCursor(current.corrections, claims, outcomes, localDate(now));
    await ensureDirectory(brain!.root, "_weekly");
    await atomicWriteFile(brain!.root, STATE_PATH, serializeState({ ...current, corrections }));
    const finished = claims.filter((claim) => (outcomes.get(claim.claim) ?? []).length === 0).map((claim) => claim.claim);
    const open = corrections.open.map((entry) => entry.claim);
    await appendLog(brain!.root, now, [{ op: "weekly-corrections", id: "-", title: "", pairs: [["finished", finished.length], ["open", open.length]] as const }]);
    return {
      data: { finished, open, checked_on: corrections.checked_on },
      human: weeklyTexts().command.corrections_done(finished.length, open.length),
    };
  },
};

async function checkedDrafts(root: string): Promise<CheckedDrafts> {
  const loaded = requireSuppressions(root);
  return new CheckedDrafts(root, (await scanNotes(root)).notes, loaded);
}

export const weeklyMarkCheckedCommand: Command = {
  name: "weekly mark-checked",
  usage: "brain weekly mark-checked --input <file|-> [--json]",
  summary: "Record the checked mark of drafts the agent checked against their passages, and drop the marks that no longer hold.",
  options: { input: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const input = validated<{ drafts: string[] }>("markCheckedInput", await readJsonInput(args.options.input as string | undefined, "weekly mark-checked"));
    const state = readState(brain!.root) ?? emptyState();
    const drafts = await checkedDrafts(brain!.root);
    const { kept, lost } = lostMarks(drafts, state.checked ?? {});
    const at = formatTimestamp(now);
    const marked: string[] = [];
    const refused: Array<{ id: string; reason: string }> = [];
    for (const id of input.drafts) {
      const reason = drafts.refusal(id);
      if (reason === null) { kept[id] = drafts.mark(id, at); marked.push(id); } else refused.push({ id, reason });
    }
    const dropped = lost.filter(({ id }) => !marked.includes(id));
    await ensureDirectory(brain!.root, "_weekly");
    await atomicWriteFile(brain!.root, STATE_PATH, serializeState({ ...state, checked: kept }));
    await appendLog(brain!.root, now, [{ op: "weekly-checked", id: "-", title: "", pairs: [["marked", marked.length], ["refused", refused.length], ["dropped", dropped.length]] as const }]);
    return {
      data: { marked, refused, dropped },
      human: weeklyTexts().command.marked(marked.length, refused.length, dropped.length),
    };
  },
};

export const weeklyCheckedCommand: Command = {
  name: "weekly checked",
  usage: "brain weekly checked [--json]",
  summary: "The drafts whose checked mark still holds, and the marks lost since, with why. Writes nothing.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain }) {
    const state = readState(brain!.root);
    const { kept, lost } = lostMarks(await checkedDrafts(brain!.root), state?.checked ?? {});
    const checked = Object.entries(kept).map(([id, mark]) => ({ id, marked_at: mark.marked_at }));
    return {
      data: { checked, lost },
      human: checked.length === 0 && lost.length === 0 ? weeklyTexts().command.none_checked : weeklyTexts().command.checked(checked.length, lost.length),
    };
  },
};

export const WEEKLY_COMMANDS = [weeklySnapshotCommand, weeklyPlanCommand, weeklyEvidenceCommand, weeklySelectCommand, weeklyRecordCommand, weeklyCorrectionsListCommand, weeklyCorrectionsDoneCommand, weeklyMarkCheckedCommand, weeklyCheckedCommand];
