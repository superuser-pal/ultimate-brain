import { BrainError } from "../lib/errors.ts";
import { readJsonInput } from "../lib/input.ts";
import type { Command, CommandResult } from "../lib/command.ts";
import { orphanOf, orphanWarning } from "../lib/kept-orphans.ts";
import { modulesOf } from "../lib/modules.ts";
import { isTaskWrite, openWriteRecord, type WriteRecord } from "../lib/notion-write.ts";
import {
  bodyLines, bodyOf, waitingBodies, heldPages, judgeAll, judgingOf, listing, noteSending, orphaned, parseRows, readSends, reconcile, recordInNotes, renderEntry, sendingLine, settleable, settledLine, tasksMapping, tooSoonToResend, writeSends,
  type SendEntry,
} from "../lib/task-sends.ts";
import { withPublishLock } from "../lib/records-lock.ts";
import { Workspace } from "../lib/workspace.ts";

const START_GROUP = 10;
const compact = (id: string): string => id.replaceAll("-", "").toLowerCase();

type Form = "list" | "start" | "end" | "settle" | "answer" | "drop" | "body";

function formOf(options: Record<string, unknown>): Form {
  const forms = (["start", "end", "settle", "answer", "drop", "body-written"] as const).filter((name) => options[name] !== undefined && options[name] !== false).map((name) => (name === "body-written" ? "body" : name));
  if (forms.length > 1) throw new BrainError("USAGE", "give one of --start, --end, --settle, --answer, --drop and --body-written");
  const form = forms[0] ?? "list";
  const ends = ["page", "refused", "unknown"].filter((name) => options[name] !== undefined && options[name] !== false);
  if (form === "end" && (ends.length !== 1 || options.write === undefined)) throw new BrainError("USAGE", "--end needs --write and one of --page, --refused or --unknown");
  if (form !== "end" && (ends.length > 0 || options.write !== undefined)) throw new BrainError("USAGE", "--write, --page, --refused and --unknown go with --end");
  if ((form === "settle") !== (options.rows !== undefined)) throw new BrainError("USAGE", "--settle needs --rows, and --rows goes with --settle");
  const answers = ["yes", "no"].filter((name) => options[name] !== undefined && options[name] !== false);
  if (form === "answer" && answers.length !== 1) throw new BrainError("USAGE", "--answer needs --yes <page id> or --no");
  if (form !== "answer" && answers.length > 0) throw new BrainError("USAGE", "--yes and --no go with --answer");
  return form;
}

function entryOf(entries: readonly SendEntry[], key: string): SendEntry {
  const entry = entries.find((candidate) => candidate.key === key);
  if (entry === undefined) throw new BrainError("UNKNOWN_ID", `No kept task has the key ${key}`);
  return entry;
}

async function settleAndSave(root: string, workspace: Workspace, entries: readonly SendEntry[], writes: WriteRecord, now: Date) {
  const done = reconcile(workspace, entries, writes);
  const records = await recordInNotes(workspace, done.records, now);
  await writeSends(root, done.entries);
  return { entries: done.entries, records, removed: done.removed };
}

function summaryOf(entries: readonly SendEntry[]) {
  return { ready: entries.filter((entry) => entry.state === "ready").length, sending: entries.filter((entry) => entry.state === "sending").length, unsure: entries.filter((entry) => entry.state === "unsure").length };
}

export const syncSendsCommand: Command = {
  name: "sync sends",
  usage: "brain sync sends [--start | --end <key> --write <w-id> (--page <page id> | --refused | --unknown) | --settle <key> --rows <file|-> | --answer <key> (--yes <page id> | --no) | --drop <key> | --body-written <w-id>] [--json]",
  summary: "List the tasks kept until each is in Notion; with no token, give them out to the agent and take each end; record your answer about a task the brain can't place, drop a kept task whose note was never saved, or record a task's Scope body once you wrote it.",
  options: { start: "boolean", end: "string", write: "string", page: "string", refused: "boolean", unknown: "boolean", settle: "string", rows: "string", answer: "string", yes: "string", no: "boolean", drop: "string", "body-written": "string" },
  maxPositionals: 0, needsBrain: true,
  async run({ args, brain, now, environment }): Promise<CommandResult> {
    const options = args.options;
    const form = formOf(options);
    if (!modulesOf(brain!.config).tasks) throw new BrainError("MODULE_OFF", "The Tasks module is off: brain modules on tasks");
    const job = (environment.env ?? process.env).UB_RUN_JOB;
    const flag = form === "body" ? "body-written" : form;
    if ((form === "answer" || form === "drop" || form === "body") && job !== undefined && job !== "") throw new BrainError("NOT_IN_A_JOB", `Nothing was changed: brain sync sends --${flag} records what only a session with you says or writes, and the scheduled job ${job} is running. Leave it for a session with the user.`, { command: `sync sends --${flag}`, job });
    const root = brain!.root;
    const clock = () => new Date();
    if (form === "list") {
      const entries = await readSends(root);
      const writes = await openWriteRecord(root, clock);
      const workspace = await Workspace.open(brain!);
      const sends = listing(entries, writes, clock(), (entry) => orphaned(workspace, entry, clock()));
      const lines = sends.filter((entry) => entry.state !== "ready" || entry.orphaned === true).map((entry) => entry.orphaned === true
        ? `${String(entry.note)}: "${String(entry.title)}" was kept over a day ago and its note isn't in the brain. Drop it? (brain sync sends --drop ${String(entry.key)})`
        : entry.state === "unsure"
        ? `${String(entry.note)}: is ${((entry.candidates as Array<{ title: string | null }> | undefined) ?? []).map((candidate) => `'${candidate.title ?? "(no title)"}'`).join(" or ")} the task "${String(entry.title)}" the brain made? (brain sync sends --answer ${String(entry.key)})`
        : `${String(entry.note)}: "${String(entry.title)}" was sent and isn't confirmed yet`);
      const warnings = entries.filter((entry) => orphaned(workspace, entry, clock())).map((entry) => orphanWarning(orphanOf(entry)));
      const bodies = waitingBodies(writes);
      return { data: { sends, bodies, summary: summaryOf(entries) }, warnings, human: `${entries.length} tasks kept\n${[...lines, ...bodyLines(bodies)].map((line) => `${line}\n`).join("")}` };
    }
    return withPublishLock(root, async () => {
      const workspace = await Workspace.open(brain!);
      const writes = await openWriteRecord(root, clock);
      const entries = await readSends(root);
      if (form === "start") return start(root, workspace, entries, writes, brain!.config, now);
      if (form === "end") return end(root, workspace, entries, writes, options, now);
      if (form === "settle") return settle(root, workspace, entries, writes, options, now);
      if (form === "drop") return drop(root, workspace, entries, String(options.drop));
      if (form === "body") return bodyWritten(writes, String(options["body-written"]));
      return answer(root, workspace, entries, writes, options, now);
    });
  },
};

async function start(root: string, workspace: Workspace, given: SendEntry[], writes: WriteRecord, config: Record<string, unknown>, now: Date): Promise<CommandResult> {
  const first = await settleAndSave(root, workspace, given, writes, now);
  const entries = [...first.entries];
  const open = writes.open().filter(isTaskWrite);
  if (open.length > 0) {
    const settleFirst = listing(entries, writes, new Date()).filter((entry) => entry.state === "sending");
    return { data: { started: [], waiting: [], dropped: [], settle_first: settleFirst, records: first.records }, exitCode: 1, human: `${open.length} tasks sent earlier aren't confirmed: settle them first (brain sync sends --settle)\n` };
  }
  const mapping = tasksMapping(config);
  const started: Array<Record<string, unknown>> = [];
  const waiting: Array<Record<string, unknown>> = [];
  const dropped: Array<Record<string, unknown>> = [];
  const gone = new Set<string>();
  for (let index = 0; index < entries.length && started.length < START_GROUP; index += 1) {
    const entry = entries[index]!;
    if (entry.state !== "ready") continue;
    const rendered = renderEntry(workspace, entry);
    if ("dropped" in rendered) { gone.add(entry.key); dropped.push({ key: entry.key, ...rendered.dropped }); continue; }
    if ("waiting" in rendered) { waiting.push({ key: entry.key, waiting: rendered.waiting, ...("pending_relations" in rendered ? { pending_relations: rendered.pending_relations } : {}), ...(orphaned(workspace, entry, new Date()) ? { orphaned: true } : {}) }); continue; }
    const write = await noteSending(root, entries, index, writes, sendingLine(rendered.rendered, mapping, entry.item), new Date());
    started.push({ key: entry.key, write, database_id: rendered.rendered.database_id, properties: rendered.rendered.properties });
  }
  await writeSends(root, entries.filter((entry) => !gone.has(entry.key)));
  return { data: { started, waiting, dropped, settle_first: [], records: first.records, bodies: waitingBodies(writes) }, warnings: entries.filter((entry) => !gone.has(entry.key) && orphaned(workspace, entry, new Date())).map((entry) => orphanWarning(orphanOf(entry))), exitCode: dropped.length > 0 ? 1 : 0, human: `${started.length} tasks to create, ${waiting.length} waiting, ${dropped.length} no longer wanted\n` };
}

function openEntry(entries: readonly SendEntry[], writes: WriteRecord, key: string, write?: string) {
  const entry = entryOf(entries, key);
  const record = entry.write === null ? undefined : writes.get(entry.write);
  if (entry.state !== "sending" || record === undefined || !["sending", "unknown"].includes(String(record.last.event)) || (write !== undefined && entry.write !== write)) {
    throw new BrainError("INPUT_INVALID", `${key} has no create out${write === undefined ? "" : ` as ${write}`}: nothing was changed`);
  }
  return { entry, record };
}

async function end(root: string, workspace: Workspace, entries: SendEntry[], writes: WriteRecord, options: Record<string, unknown>, now: Date): Promise<CommandResult> {
  const write = String(options.write);
  const { entry, record } = openEntry(entries, writes, String(options.end), write);
  if (record.last.event !== "sending") throw new BrainError("INPUT_INVALID", `${entry.key}'s create already has its end: settle it (brain sync sends --settle)`);
  const page = typeof options.page === "string" ? options.page : null;
  if (page !== null) await writes.add({ write, event: "written", page_id: page, status: null });
  else if (options.refused === true) await writes.add({ write, event: "refused", page_id: null, status: null, code: null });
  else await writes.add({ write, event: "unknown", page_id: null, status: null });
  const done = await settleAndSave(root, workspace, entries, writes, now);
  const result = page !== null ? "written" : options.refused === true ? "refused" : "unknown";
  const body = page === null ? null : bodyOf(record);
  return { data: { key: entry.key, write, result, ...(page === null ? {} : { page_id: page }), ...(body === null ? {} : { body }), records: done.records }, human: `${entry.key}: ${result}\n` };
}

async function settle(root: string, workspace: Workspace, entries: SendEntry[], writes: WriteRecord, options: Record<string, unknown>, now: Date): Promise<CommandResult> {
  const { entry, record } = openEntry(entries, writes, String(options.settle));
  const when = settleable(record, new Date());
  if (when === "recent") return { data: { key: entry.key, write: record.write, result: "left", reason: "RECENT", records: [] }, exitCode: 1, human: `${entry.key}: sent less than 10 minutes ago, left for now\n` };
  let judged;
  if (when === "page") judged = { outcome: "written" as const, page_id: record.page_id! };
  else {
    const { complete, rows } = parseRows(await readJsonInput(String(options.rows), "sync sends"), String(record.sending?.at ?? record.at));
    if (!complete) return { data: { key: entry.key, write: record.write, result: "left", reason: "NOT_READ", records: [] }, exitCode: 1, human: `${entry.key}: the reply wasn't read to its last page, so nothing is settled\n` };
    const judging = judgingOf(record, rows);
    judged = judgeAll([judging], heldPages(workspace, writes)).get(record.write)!;
    if (tooSoonToResend(judging, judged, new Date())) return { data: { key: entry.key, write: record.write, result: "left", reason: "RECENT", records: [] }, exitCode: 1, human: `${entry.key}: not found yet, and sent less than 10 minutes ago: left for now\n` };
  }
  await settledLine(writes, record, judged);
  const done = await settleAndSave(root, workspace, entries, writes, now);
  return { data: { key: entry.key, write: record.write, ...judged, records: done.records }, exitCode: judged.outcome === "unsure" ? 1 : 0, human: `${entry.key}: ${judged.outcome}\n` };
}

async function answer(root: string, workspace: Workspace, entries: SendEntry[], writes: WriteRecord, options: Record<string, unknown>, now: Date): Promise<CommandResult> {
  const entry = entryOf(entries, String(options.answer));
  if (entry.state !== "unsure" || entry.write === null) throw new BrainError("INPUT_INVALID", `${entry.key} waits for no answer: nothing was changed`);
  const yes = typeof options.yes === "string" ? options.yes : null;
  if (yes !== null && !(entry.candidates ?? []).some((candidate) => compact(candidate.page_id) === compact(yes))) throw new BrainError("INPUT_INVALID", `${yes} is not one of the rows asked about for ${entry.key}`, [{ pointer: "/yes", message: "must be one of the entry's candidates" }]);
  if (yes !== null && heldPages(workspace, writes).has(compact(yes))) throw new BrainError("INPUT_INVALID", `${yes} is already recorded as another task: nothing was changed`, [{ pointer: "/yes", message: "is another task's page" }]);
  await writes.add({ write: entry.write, event: "answered", answer: yes === null ? "no" : "yes", page_id: yes });
  const done = await settleAndSave(root, workspace, entries, writes, now);
  return { data: { key: entry.key, answer: yes === null ? "no" : "yes", ...(yes === null ? {} : { page_id: yes }), records: done.records }, human: yes === null ? `${entry.key}: it will be made again at the next publication\n` : `${entry.key}: recorded as that task\n` };
}

async function drop(root: string, workspace: Workspace, entries: SendEntry[], key: string): Promise<CommandResult> {
  const entry = entryOf(entries, key);
  if (entry.state !== "ready" || workspace.get(entry.note) !== undefined) throw new BrainError("INPUT_INVALID", `${key} isn't a kept task whose note is missing: nothing was changed`);
  await writeSends(root, entries.filter((candidate) => candidate.key !== key));
  return { data: { key, dropped: true }, human: `${key}: dropped\n` };
}

async function bodyWritten(writes: WriteRecord, write: string): Promise<CommandResult> {
  const waiting = waitingBodies(writes).find((body) => body.write === write);
  if (waiting === undefined) throw new BrainError("INPUT_INVALID", `${write} has no task body waiting to be written: nothing was changed`);
  await writes.add({ write, event: "body-written", page_id: waiting.page_id });
  return { data: { write, key: waiting.key, page_id: waiting.page_id, body: "written" }, human: `${waiting.key}: its Scope is recorded as written\n` };
}
