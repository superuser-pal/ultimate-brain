import { withReceiptLock } from "../lib/receipt-lock.ts";
import { assertNoProblems, isRecord, readJsonInput, type InputProblem } from "../lib/input.ts";
import { applyTransition, buildPlan, pullProperties, parseEarlierRender, parsePlan, parseSnapshot, planHolds, record, render, renderPending, renderQuestionTask, renderTasks, transitionProblems, unpublishDrafts } from "../lib/sync.ts";
import type { RenderItem, RowStates, SyncPlan } from "../lib/sync.ts";
import { applyBoundPlan, checkWordingArguments, parseVerified } from "../lib/sync-apply.ts";
import { baselineOf, bindPlan, bindTransition, expectedDatabases, isTransition, outcomesOf, planRunSaver, pullRequired, readPull, recordPublication, recordSnapshot, requireApplicable, requireOwnPlan, requirePublishable, requireSamePull, type Binding } from "../lib/sync-pull.ts";
import { requireCurrentSnapshot } from "../lib/current-snapshot.ts";
import type { Command, CommandResult } from "../lib/command.ts";
import { Workspace } from "../lib/workspace.ts";
import { commitJournaled } from "../lib/journal.ts";
import { factoriesOf, factoriesOn, factoryById, readFactories } from "../lib/factories.ts";
import { modulesOf } from "../lib/modules.ts";
import { BrainError } from "../lib/errors.ts";
import { lintWarnings } from "../lib/warnings.ts";
import { applyQuestionStatus, buildQuestionsPlan, splitQuestionStatus } from "../lib/questions-transition.ts";
import { trackedQuestions } from "../lib/tracked-tasks.ts";
import { buildSnapshot, type SnapshotInput } from "../lib/sync-snapshot.ts";
import { wordingCandidates } from "../lib/wording-candidates.ts";
import { formatTimestamp } from "../lib/time.ts";
import { RUNS_IGNORE } from "../lib/run-log.ts";
import { brainLabel } from "../lib/weekly-state.ts";
import { compareCodePoints } from "../lib/notes.ts";
import { ensureIgnored } from "./schedule.ts";
import { readdir, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

export const syncTrackedCommand: Command = {
  name: "sync tracked", usage: "brain sync tracked [--json]", summary: "List the tracked questions and their tasks' page ids, for the sync snapshot.", options: {}, maxPositionals: 0, needsBrain: true,
  async run({ brain }) {
    if (!modulesOf(brain!.config).tasks) throw new BrainError("MODULE_OFF", "The Tasks module is off: brain modules on tasks");
    const tracked = trackedQuestions(await Workspace.open(brain!));
    return { data: { tracked }, human: tracked.length === 0 ? "No tracked questions.\n" : tracked.map((item) => `${item.question} ${item.page_id} ${item.title}\n`).join("") };
  },
};

export const syncWordingCommand: Command = {
  name: "sync wording", usage: "brain sync wording [--json]", summary: "List the accepted-wording candidates and their since, for the sync snapshot.", options: {}, maxPositionals: 0, needsBrain: true,
  async run({ brain }) {
    const modules = modulesOf(brain!.config);
    if (!modules.documents) throw new BrainError("MODULE_OFF", "The Documents module is off: brain modules on documents");
    const data = wordingCandidates((await Workspace.open(brain!)).notes, modules.reports);
    const head = data.since !== null ? `since ${data.since}\n` : data.candidates.length === 0 ? "no candidates\n" : `no since: ${data.no_since.length} candidates without a baseline\n`;
    return { data, human: head + data.candidates.map((item) => `${item.id} ${item.kind} ${item.page_id ?? "-"}\n`).join("") };
  },
};

export const syncPropertiesCommand: Command = {
  name: "sync properties", usage: "brain sync properties [--json]", summary: "List the properties each Notion query of a pull asks for.", options: {}, maxPositionals: 0, needsBrain: true,
  async run({ brain }) {
    const databases = pullProperties(brain!.config as Record<string, unknown>);
    return { data: { databases }, human: Object.entries(databases).map(([key, names]) => `${key}: ${names.join(", ")}\n`).join("") };
  },
};

export const syncSnapshotCommand: Command = {
  name: "sync snapshot", usage: "brain sync snapshot --input <file|dir> [--input <file|dir> …] --output <snapshot.json> [--json]", summary: "Write the sync snapshot from saved Notion query replies.", options: { input: "list", output: "string" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain, now }) {
    const paths = args.options.input as string[] | undefined; const output = args.options.output as string | undefined;
    if (paths === undefined || output === undefined) throw new BrainError("USAGE", "sync snapshot needs --input and --output");
    const files: string[] = [];
    for (const path of paths) {
      const info = await stat(path).catch((error: unknown) => { throw new BrainError("INPUT_UNREADABLE", `Cannot read input ${path}: ${error instanceof Error ? error.message : String(error)}`); });
      if (!info.isDirectory()) { files.push(path); continue; }
      const names = (await readdir(path, { withFileTypes: true })).filter((entry) => entry.isFile() && entry.name.endsWith(".json")).map((entry) => entry.name).sort();
      files.push(...names.map((name) => join(path, name)));
    }
    const inputs: SnapshotInput[] = [];
    for (const file of files) inputs.push({ path: file, modified: formatTimestamp((await stat(file)).mtime), value: await readJsonInput(file, "sync snapshot") });
    const notion = (brain!.config.notion ?? {}) as { databases?: Record<string, string>; tasks?: { database?: string; properties?: Record<string, string> } };
    const databases: Record<string, string> = { ...(notion.databases ?? {}) };
    if (typeof notion.tasks?.database === "string" && notion.tasks.database !== "") databases.tasks = notion.tasks.database;
    const built = buildSnapshot(inputs, { databases, taskProperties: notion.tasks?.properties ?? {}, factories: factoriesOn(brain!.config), brain: brainLabel(brain!.root), expected: expectedDatabases(brain!.config) }, formatTimestamp(now));
    const target = resolve(output);
    await ensureIgnored(brain!.root, RUNS_IGNORE);
    await writeFile(target, `${JSON.stringify(built.snapshot, null, 2)}\n`);
    await recordSnapshot(brain!.root, built.snapshot);
    return { data: { output: target, rows: built.snapshot.rows.length, examples_left_out: built.examples_left_out, databases: built.databases, reads: built.snapshot.reads }, warnings: built.warnings, human: `${built.snapshot.rows.length} rows written to ${target}; ${built.examples_left_out} example rows left out\n` };
  },
};

function transitionSnapshot(raw: unknown, database: "review" | "questions"): ReturnType<typeof parseSnapshot> {
  const databases = isRecord(raw) && Array.isArray(raw.rows) ? raw.rows.map((row) => (isRecord(row) ? row.database : undefined)) : [];
  const snapshot = parseSnapshot(raw);
  const name = database === "review" ? "Review" : "Questions";
  assertNoProblems(databases.flatMap((from, index) => from === database ? [] : [{ pointer: `/rows/${index}/database`, message: `must be ${database}: the transition reads ${name} rows only` }]));
  return snapshot;
}

export const syncPlanCommand: Command = {
  name: "sync plan", usage: "brain sync plan --input <snapshot|-> [--review-transition | --questions-transition] [--json]", summary: "Compare a Notion snapshot with the brain without writing.", options: { input: "string", "review-transition": "boolean", "questions-transition": "boolean" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain }) {
    const input = args.options.input as string | undefined; if (input === undefined) throw new BrainError("USAGE", "sync plan needs --input");
    const reviewTransition = args.options["review-transition"] === true;
    const notion = brain!.config.notion as { databases?: Record<string, unknown> } | undefined;
    if (args.options["questions-transition"] === true) {
      if (reviewTransition) throw new BrainError("USAGE", "--review-transition and --questions-transition are separate steps of the 0.16.0 migration: run them one at a time");
      if (notion?.databases === undefined || !Object.hasOwn(notion.databases, "questions")) throw new BrainError("QUESTIONS_RETIRED", "The Questions database was archived by the 0.16.0 migration, or this space never had one: its rows are not read again. Open questions are in your project and area Briefs.");
      const snapshot = transitionSnapshot(await readJsonInput(input, "sync plan"), "questions");
      const plan = bindTransition(brain!.root, buildQuestionsPlan(await Workspace.open(brain!), snapshot), { review_transition: false, questions_transition: true });
      return { data: plan, human: `${plan.question_status.length} question statuses to record\n` };
    }
    if (reviewTransition && (notion?.databases === undefined || !Object.hasOwn(notion.databases, "review"))) throw new BrainError("REVIEW_RETIRED", "The Review database was archived by the 0.16.0 migration: its rows are not read again. Decide proposals in the session.");
    const raw = await readJsonInput(input, "sync plan");
    const workspace = await Workspace.open(brain!);
    const plan = reviewTransition
      ? bindTransition(brain!.root, buildPlan(workspace, transitionSnapshot(raw, "review"), { reviewTransition }), { review_transition: true, questions_transition: false })
      : await planOfPull(workspace, raw);
    return { data: plan, human: `${plan.create.length} creates, ${plan.updates.length} updates, ${plan.corrections.length} corrections, ${plan.tracked_tasks.length} finished tracked tasks\n` };
  },
};

async function planOfPull(workspace: Workspace, raw: unknown): Promise<SyncPlan & { binding: Binding }> {
  const { digest, snapshot, pull, bound, matched } = await requireCurrentSnapshot(workspace, raw);
  const plan = buildPlan(workspace, snapshot);
  const compared = [...new Set([...matched.map((note) => note.id), ...plan.updates.map((item) => String(item.id)), ...(plan.receipts ?? []).flatMap((item) => [item.target, item.proposal])])].sort(compareCodePoints);
  return bindPlan(plan, { brain: bound.brain, snapshot: digest, read_from: bound.read_from, compared, baseline: baselineOf(workspace, compared, pull.plans), options: { review_transition: false, questions_transition: false } });
}

async function readPlan(path: string, command: string, root: string): Promise<{ plan: SyncPlan; binding: Binding; questionStatus: ReturnType<typeof splitQuestionStatus>["questionStatus"] }> {
  const raw = await readJsonInput(path, command);
  const split = splitQuestionStatus(structuredClone(raw));
  assertNoProblems(split.problems);
  const plan = parsePlan(split.plan);
  return { plan, binding: requireOwnPlan(raw as Record<string, unknown>, root), questionStatus: split.questionStatus };
}

function addQuestionStatus(data: Record<string, unknown>, applied: ReturnType<typeof applyQuestionStatus>): void {
  data.question_status = applied.results;
  const summary = data.summary as Record<string, number>;
  for (const item of applied.results) if (typeof item.result === "string" && Object.hasOwn(summary, item.result)) summary[item.result] += 1;
  (data.log as unknown[]).push(...applied.log);
}

const writesReview = (data: Record<string, unknown>): boolean => (data.review_results as Array<{ result: string }>).some((entry) => ["applied", "closed", "deferred"].includes(entry.result)) || (data.revision_results as Array<{ result: string }>).some((entry) => entry.result === "recorded");

export const syncApplyCommand: Command = {
  name: "sync apply", usage: "brain sync apply --input <plan|-> [--verified <file>] [--hold <note id>]… [--record-only] [--skip-conflicted] [--dry-run] [--json]", summary: "Apply a sync plan once, item by item, or resume it.", options: { input: "string", verified: "string", hold: "list", "record-only": "boolean", "skip-conflicted": "boolean", "dry-run": "boolean" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain, now }) {
    const input = args.options.input as string | undefined;
    if (input === undefined) throw new BrainError("USAGE", "sync apply needs --input");
    const verifiedPath = args.options.verified as string | undefined;
    const recordOnly = args.options["record-only"] === true; const skipConflicted = args.options["skip-conflicted"] === true; const dryRun = args.options["dry-run"] === true;
    const { plan, binding, questionStatus } = await readPlan(input, "sync apply", brain!.root);
    const verified = verifiedPath === undefined ? [] : parseVerified(await readJsonInput(verifiedPath, "sync apply"));
    const hold = [...new Set((args.options.hold as string[] | undefined) ?? [])];
    const apply = async () => {
      const workspace = await Workspace.open(brain!);
      if (isTransition(binding)) {
        assertNoProblems(transitionProblems(plan));
        checkWordingArguments(plan, verified, hold, {});
        const data = applyTransition(workspace, plan, now, recordOnly, skipConflicted);
        if (questionStatus !== undefined) addQuestionStatus(data, applyQuestionStatus(workspace, questionStatus, now));
        workspace.refuseUnreadableAgreed();
        const warnings = lintWarnings(workspace.warnings());
        const { log, ...output } = data;
        let op: string | undefined;
        if (!dryRun && writesReview(data) && workspace.changedPaths.length > 0) op = await commitJournaled(brain!.root, workspace, log as [], now, "sync apply: review decisions");
        else if (!dryRun) await workspace.commit(log as [], now);
        return applied({ dry_run: dryRun, plan: binding.id, ...(op === undefined ? {} : { op }), ...output }, warnings);
      }
      if (questionStatus !== undefined) assertNoProblems([{ pointer: "/question_status", message: "is made by a questions-transition plan only" }]);
      const resumed = requireApplicable(binding, await readPull(brain!.root), { record_only: recordOnly, skip_conflicted: skipConflicted }, workspace);
      const { data, changed } = await applyBoundPlan(workspace, { plan, id: binding.id, now, recordOnly, skipConflicted, dryRun, verified, hold, resumed, save: planRunSaver(brain!.root, binding.snapshot!) });
      return applied({ dry_run: dryRun, ...data }, lintWarnings(workspace.warnings(changed)));
    };
    return plan.receipts?.length && !dryRun ? withReceiptLock(brain!.root, apply) : apply();
  },
};

function applied(data: Record<string, unknown>, warnings: CommandResult["warnings"]): CommandResult {
  const failed = Number((data.summary as Record<string, unknown>).failed ?? 0);
  return { data, warnings, exitCode: failed > 0 ? 1 : 0, human: `${failed} failed items\n` };
}

function parseRowStates(value: unknown): RowStates {
  const rows = Array.isArray(value) ? value : [value];
  const problems: InputProblem[] = [];
  const out = new Map<string, Map<string, { ticked: boolean; note: string }>>();
  rows.forEach((row, index) => {
    const at = Array.isArray(value) ? `/${index}` : "";
    if (!isRecord(row) || typeof row.page !== "string" || row.page === "" || !Array.isArray(row.items)) { problems.push({ pointer: at, message: "must be { page, items: [{ label, ticked, note }] }" }); return; }
    const items = new Map<string, { ticked: boolean; note: string }>();
    row.items.forEach((item, itemIndex) => {
      if (!isRecord(item) || typeof item.label !== "string" || !/^[ACU][1-9]\d*$/.test(item.label) || typeof item.ticked !== "boolean" || (item.note !== undefined && typeof item.note !== "string")) problems.push({ pointer: `${at}/items/${itemIndex}`, message: "must be { label (A1, C2, U3…), ticked, note }" });
      else items.set(item.label, { ticked: item.ticked, note: typeof item.note === "string" ? item.note.trim() : "" });
    });
    out.set(row.page, items);
  });
  assertNoProblems(problems);
  return out;
}

type RenderMode = "publication" | "first" | "preview" | "pending";

function renderMode(options: Record<string, unknown>): RenderMode {
  const modes = (["first", "preview", "pending"] as const).filter((name) => options[name] !== undefined && options[name] !== false);
  if (modes.length > 1) throw new BrainError("USAGE", "--first, --preview and --pending are separate renders: give one");
  const selects = options.changed === true || options.ids !== undefined;
  if (modes[0] === "pending" && (selects || options["row-state"] !== undefined)) throw new BrainError("USAGE", "--pending takes its items from the earlier render: give no --changed, --ids or --row-state");
  if (modes[0] !== "pending" && (options.changed === true) === (options.ids !== undefined)) throw new BrainError("USAGE", "provide exactly one of --changed or --ids");
  if (modes[0] === "first" && options.plan !== undefined) throw new BrainError("USAGE", "--first is a publication with nothing to pull: give no --plan");
  if (options["skip-conflicted"] === true && options.plan === undefined) throw new BrainError("USAGE", "--skip-conflicted needs --plan");
  return modes[0] ?? "publication";
}

const NOT_WITH_UNPUBLISH = ["changed", "ids", "first", "preview", "pending", "skip-conflicted", "row-state"];
const NO_PLAN = "A publication needs the run's pull: read Notion (brain sync snapshot, then brain sync plan) and give its plan with --plan. To only look, use --preview";

function requireFirst(workspace: Workspace, items: readonly RenderItem[]): void {
  const published = workspace.notes.some((note) => note.attributes.notion !== undefined) || factoriesOf(workspace.config).some((factory) => factory.notion !== undefined);
  if (published || items.some((item) => item.action !== "create")) throw pullRequired("NOT_FIRST", "The brain already has something in Notion, so this is no first publication: read Notion (brain sync snapshot, then brain sync plan) and render with --plan");
}

function holdRows(plan: SyncPlan, skipConflicted: boolean, rendered: readonly RenderItem[]): { items: RenderItem[]; skipped: Array<{ id: string; reason: string }> } {
  const withheld = new Map<string, string>(); const conflictedPages = new Set<string>();
  if (skipConflicted) {
    for (const item of plan.conflicts) { if (typeof item.brain_id === "string") withheld.set(item.brain_id, "ROW_CONFLICTED"); conflictedPages.add(String(item.page_id)); }
    for (const item of plan.report_fixes) if (!withheld.has(item.report)) withheld.set(item.report, "FIX_WAITING");
  }
  const bodyOnly = new Set<string>();
  const rows = [...plan.wording_waiting, ...plan.wording_held, ...plan.accepted_wording];
  for (const item of rows) if (!withheld.has(item.note)) { withheld.set(item.note, "WORDING_PENDING"); bodyOnly.add(item.note); }
  for (const item of rows) if (!("accepted" in item) || item.accepted !== false) bodyOnly.delete(item.note);
  const skipped: Array<{ id: string; reason: string }> = [];
  const items = rendered.filter((item) => {
    const reason = withheld.get(item.id) ?? (item.page_id !== null && conflictedPages.has(item.page_id) ? "ROW_CONFLICTED" : undefined);
    if (reason === undefined) return true;
    skipped.push({ id: item.id, reason });
    if (!bodyOnly.has(item.id) || item.action !== "update") return false;
    holdBody(item); return Object.keys(item.properties).some((name) => name !== "Last Synced");
  });
  return { items, skipped };
}

export const syncRenderCommand: Command = {
  name: "sync render", usage: "brain sync render (--changed | --ids <id>[,<id>…]) (--plan <plan.json> [--skip-conflicted] | --first | --preview) [--row-state <file>] | --pending <render.json> [--plan <plan.json> [--skip-conflicted]] | --unpublish-drafts --plan <plan.json> [--json]", summary: "Render Notion payloads without writing, behind the run's pull.", options: { changed: "boolean", ids: "string", plan: "string", first: "boolean", preview: "boolean", pending: "string", "skip-conflicted": "boolean", "unpublish-drafts": "boolean", "row-state": "string" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain, now, environment }) {
    const { options } = args;
    const trash = options["unpublish-drafts"] === true;
    if (trash && NOT_WITH_UNPUBLISH.some((name) => options[name] !== undefined && options[name] !== false)) throw new BrainError("USAGE", "--unpublish-drafts runs with --plan only");
    const mode = trash ? "publication" : renderMode(options);
    const planPath = options.plan as string | undefined;
    const pulled = await readPull(brain!.root);
    const given = planPath === undefined ? undefined : await readPlan(planPath, "sync render", brain!.root);
    if (mode === "publication") {
      if (given === undefined) throw pullRequired("NO_PLAN", NO_PLAN);
      requirePublishable(given.binding, pulled, now);
    }
    const earlier = mode === "pending" ? parseEarlierRender(await readJsonInput(options.pending as string, "sync render")) : undefined;
    if (earlier !== undefined) requireSamePull(earlier, pulled, now);
    const head = { rendered_at: formatTimestamp(now), snapshot: pulled.state === "read" ? pulled.pull.snapshot.digest : null, preview: mode === "preview" };

    const workspace = await Workspace.open(brain!);
    if (trash) {
      const items = unpublishDrafts(workspace, now);
      return { data: { ...head, items, errors: [], skipped: [] }, human: `${items.length} Draft pages to move to the trash\n` };
    }
    const ids = (options.ids as string | undefined)?.split(",").map((id) => id.trim()).filter(Boolean);
    for (const id of ids ?? []) if (workspace.get(id) === undefined && factoryById(brain!.config, id) === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${id}`);
    if (factoriesOn(brain!.config)) await readFactories(brain!, workspace.notes, environment.homeDirectory);
    const holds = planHolds(given?.plan, given === undefined ? {} : outcomesOf(pulled, given.binding));
    const rowStatePath = options["row-state"] as string | undefined;
    const rowStates = rowStatePath === undefined ? undefined : parseRowStates(await readJsonInput(rowStatePath, "sync render"));
    const data = earlier === undefined ? render(workspace, now, ids, holds, rowStates) : { ...renderPending(workspace, now, earlier, holds), warnings: [] };
    if (mode === "first") requireFirst(workspace, data.items);
    const held = given === undefined ? { items: data.items, skipped: [] } : holdRows(given.plan, options["skip-conflicted"] === true, data.items);
    const items = mode === "preview" ? held.items.map(({ published: _published, ...item }) => item) : held.items;
    return { data: { ...head, items, errors: data.errors, skipped: [...data.skipped, ...held.skipped] }, warnings: data.warnings, exitCode: data.errors.length > 0 ? 1 : 0, human: `${items.length} payloads\n` };
  },
};

function holdBody(item: RenderItem): void {
  item.body = null; item.sections = null;
  delete item.properties["Refresh asked"];
  delete item.published["@content"]; delete item.published["@git_body"];
}

export const syncTasksCommand: Command = {
  name: "sync tasks", usage: "brain sync tasks (--meeting <mtg-id> | --source <src-id> [--asked] | --direct | --question <que-id>) --input <file|-> [--json]", summary: "Render task payloads for a meeting's or source's action items, for tasks said yes to in a chat (--direct), or for the task that tracks a question or risk (--question).", options: { meeting: "string", source: "string", asked: "boolean", direct: "boolean", question: "string", input: "string" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain }) {
    const meeting = args.options.meeting as string | undefined; const source = args.options.source as string | undefined; const direct = args.options.direct === true; const question = args.options.question as string | undefined; const input = args.options.input as string | undefined;
    if ([meeting !== undefined, source !== undefined, direct, question !== undefined].filter(Boolean).length !== 1 || input === undefined) throw new BrainError("USAGE", "sync tasks needs exactly one of --meeting, --source, --direct or --question, and --input");
    const asked = args.options.asked === true;
    if (asked && source === undefined) throw new BrainError("USAGE", "--asked goes only with --source");
    if (!modulesOf(brain!.config).tasks) throw new BrainError("MODULE_OFF", "The Tasks module is off: brain modules on tasks");
    if (question !== undefined) {
      const { warnings, ...data } = renderQuestionTask(await Workspace.open(brain!), question, await readJsonInput(input, "sync tasks"));
      return { data, warnings, human: "Task payload rendered.\n" };
    }
    const { warnings, ...data } = renderTasks(await Workspace.open(brain!), direct ? undefined : meeting ?? source!, await readJsonInput(input, "sync tasks"), asked);
    return { data, warnings, human: "Task payloads rendered.\n" };
  },
};

export const syncRecordCommand: Command = {
  name: "sync record", usage: "brain sync record --input <file|-> [--dry-run] [--json]", summary: "Record successful Notion publication results.", options: { input: "string", "dry-run": "boolean" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain, now }) {
    const input = args.options.input as string | undefined;
    if (input === undefined) throw new BrainError("USAGE", "sync record needs --input");
    const workspace = await Workspace.open(brain!);
    const given = await readJsonInput(input, "sync record");
    const { records, warnings } = record(workspace, given);
    const dryRun = args.options["dry-run"] === true;
    if (!dryRun) {
      await workspace.commit([], now);
      const entries = (given as { records: unknown[] }).records;
      if (records.some((item, index) => item.result === "recorded" && isRecord(entries[index]) && isRecord(entries[index].published))) await recordPublication(brain!.root, now);
    }
    const failed = records.filter((item) => item.result === "failed").length;
    return { data: { dry_run: dryRun, records }, warnings, exitCode: failed > 0 ? 1 : 0, human: `${records.length} records\n` };
  },
};
