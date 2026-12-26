import { assertNoProblems, isRecord, readJsonInput, type InputProblem } from "../lib/input.ts";
import { buildPlan, HOLDING_IGNORED, pullProperties, parseEarlierRender, parsePlan, planHolds, record, render, renderPending, renderQuestionTask, renderTasks, unpublishDrafts } from "../lib/sync.ts";
import type { RenderItem, RowStates, Snapshot, SyncPlan } from "../lib/sync.ts";
import { applyBoundPlan, parseVerified } from "../lib/sync-apply.ts";
import { baselineOf, bindPlan, cutOffs, expectedDatabases, nextCutOff, outcomesOf, planRunSaver, pullRequired, readPull, recordPublication, recordSnapshot, requireApplicable, requireOwnPlan, requirePublishable, requireSamePull, type Binding } from "../lib/sync-pull.ts";
import { requireNewOutput, savedOrShown } from "../lib/plan-file.ts";
import { requireCurrentSnapshot } from "../lib/current-snapshot.ts";
import type { Command, CommandResult } from "../lib/command.ts";
import { Workspace } from "../lib/workspace.ts";
import { factoriesOf, factoriesOn, factoryById, readFactories } from "../lib/factories.ts";
import { modulesOf } from "../lib/modules.ts";
import { BrainError } from "../lib/errors.ts";
import { withPublishLock } from "../lib/records-lock.ts";
import { otherControlNames } from "../lib/intake-controls.ts";
import { lintWarnings } from "../lib/warnings.ts";
import { trackedQuestions } from "../lib/tracked-tasks.ts";
import { buildSnapshot, type SnapshotInput } from "../lib/sync-snapshot.ts";
import { wordingCandidates } from "../lib/wording-candidates.ts";
import { formatTimestamp, normalizeTimestamp } from "../lib/time.ts";
import { RUNS_IGNORE } from "../lib/run-log.ts";
import { brainLabel } from "../lib/weekly-state.ts";
import { compareCodePoints } from "../lib/notes.ts";
import { ensureIgnored } from "./schedule.ts";
import { requireMigration0027 } from "../lib/notion-migrations.ts";
import { mkdir, mkdtemp, readdir, rm, stat, utimes, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { Brain } from "../lib/brain.ts";
import { NOTION_PACE, readNotion, Reader } from "../lib/notion-read.ts";
import { repliesOfRun, SavedReplies, type RunReplies } from "../lib/saved-calls.ts";
import { settledLines, settleWrites, unsureSettlement, type Settlement } from "../lib/notion-settle.ts";
import { databaseId } from "../lib/modules.ts";
import { notionAccess, notionCall, type NotionAccess } from "../lib/notion-token.ts";
import { openWriteRecord, parsePublishRender, publishItems, type PublishResult } from "../lib/notion-write.ts";
import { publishTasks, taskLines, type TasksReply } from "../lib/notion-tasks.ts";
import { databaseNames, englishRow, planForSpace, planInEnglish, propertyName, renderForSpace, renderInEnglish, sendInEnglish, spaceLanguage, taskForSpace, type DatabaseNames } from "../lib/space-names.ts";
import { ENGLISH, notionManifest, pullLabels } from "../lib/notion-manifest.ts";
import { staysEnglish } from "../text/language.ts";
import { spaceTexts } from "../text/space.ts";
import { checkBodies, keepEntries, readSends, writeSends, type Form } from "../lib/task-sends.ts";

export const syncTrackedCommand: Command = {
  name: "sync tracked",
  usage: "brain sync tracked [--json]", summary: "List the tracked questions and their tasks' page ids, for the sync snapshot.", options: {}, maxPositionals: 0, needsBrain: true,
  async run({ brain }) {
    if (!modulesOf(brain!.config).tasks) throw new BrainError("MODULE_OFF", spaceTexts().tasks_off);
    const tracked = trackedQuestions(await Workspace.open(brain!));
    return { data: { tracked }, human: tracked.length === 0 ? spaceTexts().no_tracked : tracked.map((item) => `${item.question} ${item.page_id} ${item.title}\n`).join("") };
  },
};

export const syncWordingCommand: Command = {
  name: "sync wording",
  usage: "brain sync wording [--json]", summary: "List the accepted-wording candidates and their since, for the sync snapshot.", options: {}, maxPositionals: 0, needsBrain: true,
  async run({ brain }) {
    const modules = modulesOf(brain!.config);
    if (!modules.documents) throw new BrainError("MODULE_OFF", spaceTexts().documents_off);
    const data = wordingCandidates((await Workspace.open(brain!)).notes, modules.reports);
    const head = data.since !== null ? spaceTexts().since(data.since) : data.candidates.length === 0 ? spaceTexts().no_candidates : spaceTexts().no_since(data.no_since.length);
    return { data, human: head + data.candidates.map((item) => `${item.id} ${item.kind} ${item.page_id ?? "-"}\n`).join("") };
  },
};

export const syncPropertiesCommand: Command = {
  name: "sync properties",
  usage: "brain sync properties [--json]", summary: "List the properties each Notion query of a pull asks for.", options: {}, maxPositionals: 0, needsBrain: true,
  async run({ brain, now }) {
    const config = brain!.config as Record<string, unknown>;
    const language = spaceLanguage(config);
    const databases = Object.fromEntries(Object.entries(pullProperties(config)).map(([key, names]) => [key, key === "tasks" ? names : pullLabels(key, language) ?? names]));
    const since = cutOffs(config, await readPull(brain!.root), Object.keys(databases), formatTimestamp(now));
    const inbox = databases.inbox === undefined ? {} : { also: { inbox: otherControlNames("inbox", databases.inbox) } };
    return { data: { databases, ...inbox, since, ...(language === ENGLISH ? {} : { language, names: namesOf(config, language) }) }, human: Object.entries(databases).map(([key, names]) => spaceTexts().properties_line(key, names.join(", "), since[key])).join("") };
  },
};

function namesOf(config: Record<string, unknown>, language: string): Record<string, DatabaseNames> {
  const names = notionManifest().databases.filter(({ key }) => databaseId(config, key) !== "").map(({ key }) => [key, databaseNames(language, key)] as const);
  return Object.fromEntries(names.filter((entry): entry is readonly [string, DatabaseNames] => entry[1] !== undefined));
}

async function readSince(brain: Brain, path: string | undefined): Promise<Record<string, string | null> | undefined> {
  if (path === undefined) return undefined;
  const raw = await readJsonInput(path, "sync snapshot");
  const holder = isRecord(raw) && isRecord(raw.data) ? raw.data : raw;
  const given = isRecord(holder) && isRecord(holder.since) ? holder.since : holder;
  const since: Record<string, string | null> = {};
  for (const [database, value] of Object.entries(isRecord(given) ? given : { "": undefined })) {
    const time = value === null ? null : normalizeTimestamp(value);
    if (time === undefined) throw new BrainError("USAGE", "--since takes the file of sync properties' since: { \"<database>\": \"<time>\" | null, … }");
    since[database] = time;
  }
  const times = Object.values(since).filter((time): time is string => time !== null);
  if (times.length === 0) return undefined;
  const pulled = await readPull(brain.root);
  const recorded = pulled.state === "read" ? pulled.pull.cut_off?.at : undefined;
  const late = times.find((time) => recorded !== undefined && Date.parse(time) > Date.parse(recorded));
  if (recorded === undefined || late !== undefined) throw new BrainError("CUT_OFF_NOT_RECORDED", recorded === undefined ? "This brain has no cut-off recorded for a pull: read every database whole and run brain sync snapshot with no --since" : `The cut-off recorded is ${recorded}, earlier than ${late} in --since: read from the times sync properties gives, or every database whole with no --since`);
  return since;
}

async function writeSnapshot(brain: Brain, paths: readonly string[], output: string, now: Date, since?: Record<string, string | null>) {
  const files: string[] = [];
  for (const path of paths) {
    const info = await stat(path).catch((error: unknown) => { throw new BrainError("INPUT_UNREADABLE", `Cannot read input ${path}: ${error instanceof Error ? error.message : String(error)}`); });
    if (!info.isDirectory()) { files.push(path); continue; }
    const names = (await readdir(path, { withFileTypes: true })).filter((entry) => entry.isFile() && entry.name.endsWith(".json")).map((entry) => entry.name).sort();
    files.push(...names.map((name) => join(path, name)));
  }
  const inputs: SnapshotInput[] = [];
  for (const file of files) inputs.push({ path: file, modified: formatTimestamp((await stat(file)).mtime), value: await readJsonInput(file, "sync snapshot") });
  const notion = (brain.config.notion ?? {}) as { databases?: Record<string, string>; tasks?: { database?: string; properties?: Record<string, string> } };
  const databases: Record<string, string> = { ...(notion.databases ?? {}) };
  if (typeof notion.tasks?.database === "string" && notion.tasks.database !== "") databases.tasks = notion.tasks.database;
  const built = buildSnapshot(inputs, { databases, taskProperties: notion.tasks?.properties ?? {}, factories: factoriesOn(brain.config), brain: brainLabel(brain.root), language: spaceLanguage(brain.config), expected: expectedDatabases(brain.config), ...(since === undefined ? {} : { since }) }, formatTimestamp(now));
  const target = resolve(output);
  await ensureIgnored(brain.root, RUNS_IGNORE);
  await writeFile(target, `${JSON.stringify(built.snapshot, null, 2)}\n`);
  await recordSnapshot(brain.root, built.snapshot);
  return { target, built, data: { output: target, rows: built.snapshot.rows.length, examples_left_out: built.examples_left_out, databases: built.databases, reads: built.snapshot.reads } };
}

export const syncSnapshotCommand: Command = {
  name: "sync snapshot",
  usage: "brain sync snapshot --input <file|dir> [--input <file|dir> …] --output <snapshot.json> [--since <file>] [--json]", summary: "Write the sync snapshot from saved Notion query replies.", options: { input: "list", output: "string", since: "string" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain, now }) {
    const paths = args.options.input as string[] | undefined; const output = args.options.output as string | undefined;
    if (paths === undefined || output === undefined) throw new BrainError("USAGE", "sync snapshot needs --input and --output");
    const since = await readSince(brain!, args.options.since as string | undefined);
    const { target, built, data } = await writeSnapshot(brain!, paths, output, now, since);
    return { data, warnings: built.warnings, human: spaceTexts().rows_written(built.snapshot.rows.length, target, built.examples_left_out) };
  },
};

export const syncPullCommand: Command = {
  name: "sync pull",
  usage: "brain sync pull --output <snapshot.json> [--ready | --catch-up] [--json]", summary: "Read Notion with the brain's token, every database to its last page, and write the sync snapshot.", options: { output: "string", ready: "boolean", "catch-up": "boolean" }, maxPositionals: 0, needsBrain: true,
  async run({ brain, args, now, environment }) {
    const output = args.options.output as string | undefined;
    if (output === undefined) throw new BrainError("USAGE", "sync pull needs --output");
    if (args.options.ready === true && args.options["catch-up"] === true) throw new BrainError("USAGE", "Pass --ready or --catch-up, not both: a catch-up reads what is Ready too");
    const config = brain!.config as Record<string, unknown>;
    const env = environment.env ?? process.env;
    const found = await notionAccess(brain!.root, config, environment.secureStore, env);
    const folder = join(dirname(resolve(output)), "notion");
    const asked = { ready: args.options.ready === true, catchUp: args.options["catch-up"] === true };
    const run = repliesOfRun(env);
    if (found.path !== "program" && run !== null) return pullFromReplies(brain!, run, output, folder, asked, now);
    const access = programAccess(found, "read", "pull");
    await requireNewFolder(folder);
    const modules = modulesOf(config);
    const tracked = modules.tasks ? trackedQuestions(await Workspace.open(brain!)) : [];
    const send = sendInEnglish(async (method, path, body) => notionCall(brain!.root, access, method, path, body), config);
    const pace = environment.notionPace ?? NOTION_PACE;
    const reader = new Reader(send, pace);
    const settlement = await settleFirst(brain!, reader, now);
    const properties = pullProperties(config);
    const since = cutOffs(config, await readPull(brain!.root), Object.keys(properties), formatTimestamp(now));
    const notion = await readNotion(send, { config, properties, since, tracked, ...asked, folder }, pace, reader);
    const { target, built, data } = await writeSnapshot(brain!, [folder], output, now, since);
    const settled = settledForSpace(spaceLanguage(config), settlement.settled);
    return { data: { ...data, replies: folder, notion, settled }, warnings: built.warnings, human: spaceTexts().rows_read(built.snapshot.rows.length, Math.round(notion.ms / 1000), target, built.examples_left_out, settledLines(settled)) };
  },
};

async function requireNewFolder(folder: string): Promise<void> {
  await mkdir(folder, { recursive: true });
  if ((await readdir(folder)).length > 0) throw new BrainError("USAGE", `Pass an --output in a new folder: ${folder} already holds files, and a reply from an earlier read is never taken as this one's`);
}

const answerNeeded = (details: unknown): boolean => isRecord(details) && details.status === null && details.missing === undefined;

async function pullFromReplies(brain: Brain, run: RunReplies, output: string, folder: string, asked: { ready: boolean; catchUp: boolean }, now: Date): Promise<CommandResult> {
  const config = brain.config as Record<string, unknown>;
  const saved = await SavedReplies.open(run.replies, run.run);
  const send = sendInEnglish(saved.send, config);
  const tracked = modulesOf(config).tasks ? trackedQuestions(await Workspace.open(brain)) : [];
  const properties = pullProperties(config);
  const since = cutOffs(config, await readPull(brain.root), Object.keys(properties), formatTimestamp(now));
  const read = (part: Record<string, string[]>, into: string) => readNotion(send, { config, properties: part, since, tracked, ...asked, folder: into }, saved.timing);
  const trial = await mkdtemp(join(run.files, "read-"));
  try {
    for (const [database, names] of Object.entries(properties)) {
      await read({ [database]: names }, trial).catch((error: unknown) => {
        if (!(error instanceof BrainError) || error.code !== "NOTION_READ_INCOMPLETE" || !answerNeeded(error.details)) throw error;
      });
    }
  } finally {
    await rm(trial, { recursive: true, force: true });
  }
  const calls = await saved.ask();
  if (calls.length > 0) return { data: { calls, saved: saved.saved }, human: spaceTexts().calls_to_make(calls.length) };
  await requireNewFolder(folder);
  const notion = await read(properties, folder);
  if (saved.oldest !== null) for (const name of await readdir(folder)) await utimes(join(folder, name), saved.oldest, saved.oldest);
  const { target, built, data } = await writeSnapshot(brain, [folder], output, now, since);
  return { data: { ...data, calls, replies: folder, notion, settled: [] }, warnings: built.warnings, human: spaceTexts().rows_written(built.snapshot.rows.length, target, built.examples_left_out) };
}

function settledForSpace(language: string, settled: Settlement["settled"]): Settlement["settled"] {
  if (language === ENGLISH) return settled;
  return settled.map((entry) => "result" in entry ? entry : { ...entry, fields: Object.fromEntries(Object.entries(entry.fields).map(([placement, names]) => [placement, names.map((name) => propertyName(language, entry.database, name))])) });
}

function resultForSpace(language: string, item: PublishResult): PublishResult {
  if (language === ENGLISH) return item;
  const named = (name: string): string => propertyName(language, item.database, name);
  return { ...item, ...(item.fields === undefined ? {} : { fields: item.fields.map(named) }), ...(item.kept === undefined ? {} : { kept: item.kept.map((entry) => ({ ...entry, property: named(entry.property) })) }) };
}

function settleRecords(workspace: Workspace, settlement: Settlement, syncedAt: string) {
  if (settlement.records.length === 0) return { records: [], warnings: [] };
  return record(workspace, { records: settlement.records.map((entry) => ({ id: entry.id, ...(entry.notion === null ? {} : { notion: entry.notion }), synced_at: syncedAt, published: entry.published })) });
}

async function settleFirst(brain: Brain, reader: Reader, now: Date): Promise<Settlement> {
  if ((await openWriteRecord(brain.root, () => now)).open().length === 0) return { settled: [], records: [] };
  return withPublishLock(brain.root, () => settleUnderLock(brain, reader, now));
}

async function settleUnderLock(brain: Brain, reader: Reader, now: Date): Promise<Settlement> {
  const settlement: Settlement = { settled: [], records: [] };
  let stopped: unknown = null;
  try {
    await settleWrites(reader, { root: brain.root, now: () => new Date(), databaseIdOf: (database) => databaseIdOf(brain.config, database) }, settlement);
  } catch (error) {
    stopped = error;
  }
  if (settlement.records.length > 0) {
    const workspace = await Workspace.open(brain);
    const { records } = settleRecords(workspace, settlement, formatTimestamp(now));
    await workspace.commit([], now);
    if (records.some((item) => item.result === "recorded")) await recordPublication(brain.root, now);
  }
  if (stopped !== null) throw stopped;
  return settlement;
}

function databaseIdOf(config: Record<string, unknown>, database: string): string | null {
  const id = database === "tasks" ? (config.notion as { tasks?: { database?: unknown } } | undefined)?.tasks?.database : databaseId(config, database);
  return typeof id === "string" && id !== "" ? id : null;
}

function programAccess(access: NotionAccess, action: "read" | "write", other: "pull" | "tasks" | "render"): Extract<NotionAccess, { path: "program" }> {
  if (access.path === "program") return access;
  const say = spaceTexts();
  const instead = say.instead[other];
  const Instead = `${instead[0]!.toUpperCase()}${instead.slice(1)}`;
  throw new BrainError("NOTION_TOKEN_NOT_IN_USE", access.reason === "not-set" ? say.no_token(say.verb[action], instead) : say.token_not_used(access.says, Instead), { reason: access.reason });
}

const PUBLISH_COUNTS = ["written", "kept", "waiting", "differs", "unknown", "failed"] as const;

function tasksFailed(tasks: TasksReply): boolean {
  return tasks.settled.some((entry) => entry.outcome === "left" || entry.outcome === "unsure") || tasks.items.some((item) => !["written", "waiting", "orphaned"].includes(item.result))
    || tasks.records.some((entry) => entry.result === "failed");
}

function publishedLines(items: readonly PublishResult[]): string {
  const lines: string[] = [];
  for (const item of items) {
    for (const kept of item.kept ?? []) if (kept.reason === "CHANGED_IN_NOTION" || kept.reason === "NO_BASELINE") lines.push(spaceTexts().kept_as_notion(item.id, kept.property, kept.reason));
    if (item.result === "unknown" || item.result === "failed" || item.result === "differs") lines.push(`${item.id}: ${item.result}${item.reason === undefined ? "" : ` (${item.reason})`}${item.fields !== undefined && item.result === "differs" ? `: ${item.fields.join(", ")}` : ""}`);
    if (item.waiting !== undefined) lines.push(spaceTexts().waits_for_agent(item.id, item.waiting));
  }
  return lines.map((line) => `${line}\n`).join("");
}

export const syncPublishCommand: Command = {
  name: "sync publish",
  usage: "brain sync publish (--render <render.json> [--tasks] | --tasks) [--json]", summary: "Write a publication render's properties to Notion with the brain's token, each page read first and read back, and record them; with --tasks, create the kept tasks too.", options: { render: "string", tasks: "boolean" }, maxPositionals: 0, needsBrain: true,
  async run({ brain, args, now, environment }) {
    const path = args.options.render as string | undefined;
    const withTasks = args.options.tasks === true;
    if (path === undefined && !withTasks) throw new BrainError("USAGE", "sync publish needs --render, --tasks or both");
    if (withTasks && !modulesOf(brain!.config).tasks) throw new BrainError("MODULE_OFF", spaceTexts().tasks_off);
    const config = brain!.config as Record<string, unknown>;
    const access = programAccess(await notionAccess(brain!.root, config, environment.secureStore, environment.env ?? process.env), "write", withTasks && path === undefined ? "tasks" : "render");
    if (path === undefined) {
      const send = sendInEnglish(async (method, notionPath, body) => notionCall(brain!.root, access, method, notionPath, body), config);
      const reader = new Reader(send, NOTION_PACE);
      const { warnings: taskWarnings, ...tasks } = await withPublishLock(brain!.root, async () => publishTasks(reader, brain!.root, await Workspace.open(brain!), config, () => new Date()));
      return { warnings: taskWarnings, data: { tasks, notion: { calls: reader.calls, retries: reader.retries, waited_ms: Math.round(reader.waited), ms: reader.ms } }, exitCode: tasksFailed({ ...tasks, warnings: taskWarnings }) ? 1 : 0, human: spaceTexts().tasks_made(tasks.items.filter((item) => item.result === "written").length, taskLines({ ...tasks, warnings: taskWarnings })) };
    }
    const rendered = parsePublishRender(renderInEnglish(spaceLanguage(config), await readJsonInput(path, "sync publish")));
    return withPublishLock(brain!.root, async () => {
      const pulled = await readPull(brain!.root);
      requireSamePull(rendered, pulled, now);
      const workspace = await Workspace.open(brain!);
      const baseline = (id: string): Record<string, unknown> => {
        const factory = factoryById(workspace.config, id) as { published?: unknown } | undefined;
        const published = factory !== undefined ? factory.published : workspace.get(id)?.attributes.notion_published;
        return isRecord(published) ? published : {};
      };
      const send = sendInEnglish(async (method, notionPath, body) => notionCall(brain!.root, access, method, notionPath, body), config);
      const reader = new Reader(send, NOTION_PACE);
      const results: PublishResult[] = [];
      const settlement: Settlement = { settled: [], records: [] };
      let tasks: TasksReply | null = null;
      let stopped: unknown = null;
      let notion: Awaited<ReturnType<typeof publishItems>> | null = null;
      const syncedAt = formatTimestamp(now);
      let settledRecords: { records: Array<Record<string, unknown>>; warnings: Array<{ code: string; message: string; id: string }> } = { records: [], warnings: [] };
      try {
        await settleWrites(reader, { root: brain!.root, now: () => new Date(), databaseIdOf: (database) => databaseIdOf(brain!.config, database) }, settlement);
        settledRecords = settleRecords(workspace, settlement, syncedAt);
        notion = await publishItems(send, { root: brain!.root, render: rendered, readFrom: pulled.state === "read" ? pulled.pull.snapshot.read_from : null, language: spaceLanguage(config), baseline, now: () => new Date() }, results, NOTION_PACE, reader);
      } catch (error) {
        if (settledRecords.records.length === 0 && settlement.records.length > 0) settledRecords = settleRecords(workspace, settlement, syncedAt);
        stopped = error;
      }
      const written = results.filter((item) => item.result === "written" && item.page_id !== null);
      const published = written.length === 0 ? { records: [], warnings: [] } : record(workspace, { records: written.map((item) => ({ id: item.id, notion: item.page_id, synced_at: syncedAt, published: item.recorded ?? {} })) });
      const records = [...settledRecords.records, ...published.records];
      const warnings = [...settledRecords.warnings, ...published.warnings];
      if (records.length > 0) {
        await workspace.commit([], now);
        if (records.some((item) => item.result === "recorded")) await recordPublication(brain!.root, now);
      }
      if (stopped !== null) throw stopped;
      if (withTasks) {
        tasks = await publishTasks(reader, brain!.root, await Workspace.open(brain!), config, () => new Date());
        notion = { ...notion!, calls: reader.calls, retries: reader.retries, waited_ms: Math.round(reader.waited), ms: reader.ms };
      }
      const items = results.map(({ recorded: _recorded, ...item }) => resultForSpace(spaceLanguage(config), item));
      const settled = settledForSpace(spaceLanguage(config), settlement.settled);
      const summary = Object.fromEntries(PUBLISH_COUNTS.map((name) => [name, items.filter((item) => item.result === name).length]));
      const { queries: _queries, ...counts } = notion!;
      const failed = summary.differs! + summary.unknown! + summary.failed! + records.filter((item) => item.result === "failed").length + settlement.settled.filter(unsureSettlement).length + (tasks !== null && tasksFailed(tasks) ? 1 : 0);
      const kept = items.reduce((sum, item) => sum + (item.kept ?? []).filter((entry) => entry.reason === "CHANGED_IN_NOTION" || entry.reason === "NO_BASELINE").length, 0);
      const waits = items.filter((item) => item.waiting !== undefined).length;
      return {
        data: { rendered_at: rendered.rendered_at, snapshot: rendered.snapshot, settled, items, summary, records, notion: counts, ...(tasks === null ? {} : { tasks: { bodies: tasks.bodies, settled: tasks.settled, items: tasks.items, records: tasks.records } }) },
        warnings: [...warnings, ...(tasks === null ? [] : tasks.warnings)], exitCode: failed > 0 ? 1 : 0,
        human: spaceTexts().published(summary.written!, kept, waits, summary.unknown!, settledLines(settled), publishedLines(items), tasks === null ? null : taskLines(tasks)),
      };
    });
  },
};

export const syncPlanCommand: Command = {
  name: "sync plan",
  usage: "brain sync plan --input <snapshot|-> [--output <file>] [--json]", summary: "Compare a Notion snapshot with the brain without writing in it, and save the plan with --output.", options: { input: "string", output: "string" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain }) {
    const input = args.options.input as string | undefined; if (input === undefined) throw new BrainError("USAGE", "sync plan needs --input");
    requireMigration0027(brain!.config);
    const output = args.options.output as string | undefined;
    await requireNewOutput(output, brain!.root);
    const plan = await planOfPull(await Workspace.open(brain!), await readJsonInput(input, "sync plan"));
    return { data: await savedOrShown(output, { ...planForSpace(spaceLanguage(brain!.config), plan) }), human: spaceTexts().planned(plan.create.length, plan.updates.length, plan.corrections.length, plan.tracked_tasks.length, plan.orphans.length) };
  },
};

async function planOfPull(workspace: Workspace, raw: unknown): Promise<SyncPlan & { binding: Binding }> {
  const { digest, snapshot, pull, bound, matched } = await requireCurrentSnapshot(workspace, raw);
  const plan = buildPlan(workspace, snapshot, { read_from: bound.read_from, reads: bound.reads, cutOff: pull.cut_off });
  const compared = [...new Set([...matched.map((note) => note.id), ...plan.updates.map((item) => String(item.id))])].sort(compareCodePoints);
  const cut_off = nextCutOff(workspace.config, pull.cut_off, bound, askingRows(plan, snapshot));
  return bindPlan(plan, { brain: bound.brain, snapshot: digest, read_from: bound.read_from, compared, baseline: baselineOf(workspace, compared, pull.plans), options: {}, cut_off });
}

function askingRows(plan: SyncPlan, snapshot: Snapshot): Array<string | null> {
  const edited = new Map<string, string | null>([...snapshot.rows, ...snapshot.tasks].map((row) => [row.page_id, row.last_edited]));
  const pages = [...plan.conflicts.map((item) => item.page_id), ...plan.ignored.filter((item) => HOLDING_IGNORED.has(String(item.reason))).map((item) => item.page_id)];
  return pages.map((page) => edited.get(String(page)) ?? null);
}

async function readPlan(path: string, command: string, { root, config }: Brain): Promise<{ plan: SyncPlan; binding: Binding }> {
  const raw = planInEnglish(spaceLanguage(config), await readJsonInput(path, command));
  const plan = parsePlan(structuredClone(raw));
  return { plan, binding: requireOwnPlan(raw as Record<string, unknown>, root) };
}

export const syncApplyCommand: Command = {
  name: "sync apply",
  usage: "brain sync apply --input <plan|-> [--verified <file>] [--hold <note id>]… [--record-only] [--skip-conflicted] [--dry-run] [--json]", summary: "Apply a sync plan once, item by item, or resume it.", options: { input: "string", verified: "string", hold: "list", "record-only": "boolean", "skip-conflicted": "boolean", "dry-run": "boolean" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain, now }) {
    const input = args.options.input as string | undefined;
    if (input === undefined) throw new BrainError("USAGE", "sync apply needs --input");
    const verifiedPath = args.options.verified as string | undefined;
    const recordOnly = args.options["record-only"] === true; const skipConflicted = args.options["skip-conflicted"] === true; const dryRun = args.options["dry-run"] === true;
    const workspace = await Workspace.open(brain!);
    const { plan, binding } = await readPlan(input, "sync apply", brain!);
    const verified = verifiedPath === undefined ? [] : parseVerified(await readJsonInput(verifiedPath, "sync apply"));
    const hold = [...new Set((args.options.hold as string[] | undefined) ?? [])];
    const pulled = await readPull(brain!.root);
    const resumed = requireApplicable(binding, pulled, { record_only: recordOnly, skip_conflicted: skipConflicted }, workspace);
    const { data, changed } = await applyBoundPlan(workspace, { plan, id: binding.id, now, recordOnly, skipConflicted, dryRun, verified, hold, resumed, save: planRunSaver(brain!.root, binding.snapshot!, pulled, binding.id, binding.cut_off) });
    return applied(planForSpace(spaceLanguage(brain!.config), { dry_run: dryRun, ...data }), lintWarnings(workspace.warnings(changed)));
  },
};

function applied(data: Record<string, unknown>, warnings: CommandResult["warnings"]): CommandResult {
  const failed = Number((data.summary as Record<string, unknown>).failed ?? 0);
  return { data, warnings, exitCode: failed > 0 ? 1 : 0, human: spaceTexts().failed_items(failed) };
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
const NO_PLAN = staysEnglish("A publication needs the run's pull: read Notion (with your Notion token saved: brain sync pull, then brain sync plan; without it: brain sync snapshot, then brain sync plan) and give its plan with --plan. To only look, use --preview");

function requireFirst(workspace: Workspace, items: readonly RenderItem[]): void {
  const published = workspace.notes.some((note) => note.attributes.notion !== undefined) || factoriesOf(workspace.config).some((factory) => factory.notion !== undefined);
  if (published || items.some((item) => item.action !== "create")) throw pullRequired("NOT_FIRST", staysEnglish("The brain already has something in Notion, so this is no first publication: read Notion (with your Notion token saved: brain sync pull, then brain sync plan; without it: brain sync snapshot, then brain sync plan) and render with --plan"));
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
  name: "sync render",
  usage: "brain sync render (--changed | --ids <id>[,<id>…]) (--plan <plan.json> [--skip-conflicted] | --first | --preview) [--row-state <file>] | --pending <render.json> [--plan <plan.json> [--skip-conflicted]] | --unpublish-drafts --plan <plan.json> [--output <file>] [--json]", summary: "Render Notion payloads without writing them, behind the run's pull, and save the render with --output.", options: { changed: "boolean", ids: "string", plan: "string", first: "boolean", preview: "boolean", pending: "string", "skip-conflicted": "boolean", "unpublish-drafts": "boolean", "row-state": "string", output: "string" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain, now, environment }) {
    const { options } = args;
    const trash = options["unpublish-drafts"] === true;
    if (trash && NOT_WITH_UNPUBLISH.some((name) => options[name] !== undefined && options[name] !== false)) throw new BrainError("USAGE", "--unpublish-drafts runs with --plan only");
    const mode = trash ? "publication" : renderMode(options);
    const output = options.output as string | undefined;
    await requireNewOutput(output, brain!.root);
    const planPath = options.plan as string | undefined;
    const pulled = await readPull(brain!.root);
    const given = planPath === undefined ? undefined : await readPlan(planPath, "sync render", brain!);
    if (mode === "publication") {
      if (given === undefined) throw pullRequired("NO_PLAN", NO_PLAN);
      requirePublishable(given.binding, pulled, now);
    }
    const earlier = mode === "pending" ? parseEarlierRender(renderInEnglish(spaceLanguage(brain!.config), await readJsonInput(options.pending as string, "sync render"))) : undefined;
    if (earlier !== undefined) requireSamePull(earlier, pulled, now);
    const head = { rendered_at: formatTimestamp(earlier === undefined ? now : new Date(earlier.rendered_at)), snapshot: pulled.state === "read" ? pulled.pull.snapshot.digest : null, preview: mode === "preview" };

    const workspace = await Workspace.open(brain!);
    if (trash) {
      const items = unpublishDrafts(workspace, now);
      return { data: await savedOrShown(output, { ...head, items, errors: [], skipped: [] }), human: spaceTexts().to_trash(items.length) };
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
    const named = held.items.map((item) => renderForSpace(spaceLanguage(brain!.config), item));
    const items = mode === "preview" ? named.map(({ published: _published, ...item }) => item) : named;
    return { data: await savedOrShown(output, { ...head, items, errors: data.errors, skipped: [...data.skipped, ...held.skipped] }, ["errors", "skipped"]), warnings: data.warnings, exitCode: data.errors.length > 0 ? 1 : 0, human: spaceTexts().payloads(items.length) };
  },
};

function holdBody(item: RenderItem): void {
  item.body = null; item.sections = null;
  delete item.properties["Refresh asked"];
  delete item.published["@content"]; delete item.published["@git_body"];
}

export const syncTasksCommand: Command = {
  name: "sync tasks",
  usage: "brain sync tasks (--meeting <mtg-id> | --source <src-id> [--asked] | --direct | --question <que-id>) --input <file|-> [--keep] [--json]", summary: "Render task payloads for a meeting's or source's action items, for tasks said yes to in a chat (--direct), or for the task that tracks a question or risk (--question); --keep saves them until each is in Notion.", options: { meeting: "string", source: "string", asked: "boolean", direct: "boolean", question: "string", input: "string", keep: "boolean" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain }) {
    const meeting = args.options.meeting as string | undefined; const source = args.options.source as string | undefined; const direct = args.options.direct === true; const question = args.options.question as string | undefined; const input = args.options.input as string | undefined;
    if ([meeting !== undefined, source !== undefined, direct, question !== undefined].filter(Boolean).length !== 1 || input === undefined) throw new BrainError("USAGE", "sync tasks needs exactly one of --meeting, --source, --direct or --question, and --input");
    const asked = args.options.asked === true;
    if (asked && source === undefined) throw new BrainError("USAGE", "--asked goes only with --source");
    const keep = args.options.keep === true;
    if (keep && direct) throw new BrainError("USAGE", "--keep goes with --meeting, --source or --question: a task from a chat is made at once and belongs to no note");
    if (!modulesOf(brain!.config).tasks) throw new BrainError("MODULE_OFF", spaceTexts().tasks_off);
    const given = await readJsonInput(input, "sync tasks");
    checkBodies(isRecord(given) ? given.items : undefined, keep);
    const rendered = question !== undefined ? renderQuestionTask(await Workspace.open(brain!), question, given) : renderTasks(await Workspace.open(brain!), direct ? undefined : meeting ?? source!, given, asked);
    const { warnings, items, ...others } = rendered;
    const data = { ...others, items: items.map((item) => isRecord(item.properties) ? { ...item, properties: taskForSpace(brain!.config, item.properties) } : item) };
    const human = question !== undefined ? spaceTexts().task_payload : spaceTexts().task_payloads;
    if (!keep) return { data, warnings, human };
    const note = (question ?? meeting ?? source)!;
    const form: Form = question !== undefined ? "question" : meeting !== undefined ? "meeting" : "source";
    const kept = await withPublishLock(brain!.root, async () => {
      const done = keepEntries(await readSends(brain!.root), note, form, asked, (given as { items: unknown[] }).items, new Date());
      await writeSends(brain!.root, done.entries);
      return done.kept;
    });
    return { data: { ...data, kept }, warnings, human: spaceTexts().kept_until(human, kept.length) };
  },
};

function recordsInEnglish(workspace: Workspace, given: unknown): unknown {
  const language = spaceLanguage(workspace.config);
  if (language === ENGLISH || !isRecord(given) || !Array.isArray(given.records)) return given;
  return { ...given, records: given.records.map((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || !isRecord(entry.published)) return entry;
    const type = factoryById(workspace.config, entry.id) === undefined ? workspace.get(entry.id)?.type : "factory";
    const database = type === "view" ? "documents" : notionManifest().databases.find(({ mirrors }) => mirrors !== undefined && mirrors === type)?.key;
    return database === undefined ? entry : { ...entry, published: englishRow(language, database, entry.published).row };
  }) };
}

export const syncRecordCommand: Command = {
  name: "sync record",
  usage: "brain sync record --input <file|-> [--dry-run] [--json]", summary: "Record successful Notion publication results.", options: { input: "string", "dry-run": "boolean" }, maxPositionals: 0, needsBrain: true,
  async run({ args, brain, now }) {
    const input = args.options.input as string | undefined;
    if (input === undefined) throw new BrainError("USAGE", "sync record needs --input");
    const workspace = await Workspace.open(brain!);
    const given = recordsInEnglish(workspace, await readJsonInput(input, "sync record"));
    const { records, warnings } = record(workspace, given);
    const dryRun = args.options["dry-run"] === true;
    if (!dryRun) {
      await workspace.commit([], now);
      const entries = (given as { records: unknown[] }).records;
      if (records.some((item, index) => item.result === "recorded" && isRecord(entries[index]) && isRecord(entries[index].published))) await recordPublication(brain!.root, now);
    }
    const failed = records.filter((item) => item.result === "failed").length;
    return { data: { dry_run: dryRun, records }, warnings, exitCode: failed > 0 ? 1 : 0, human: spaceTexts().records(records.length) };
  },
};
