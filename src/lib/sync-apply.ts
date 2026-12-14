import { BrainError } from "./errors.ts";
import { applyAll } from "./apply.ts";
import { receiptProblem } from "./prepared-edit.ts";
import { commitJournaled } from "./journal.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { readAgreed } from "./agreed.ts";
import { assertNoProblems, isRecord, unknownKeys, type InputProblem } from "./input.ts";
import { referencedIds } from "./lint.ts";
import type { LogEntry } from "./log.ts";
import { assertStagedValid, stageNotes } from "./note-new.ts";
import { writeCorrections, type PlannedCorrection } from "./notion-corrections.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { hasReportShape, reportLinks } from "./report-body.ts";
import type { Outcome, PlanRun, SavePlanRun } from "./sync-pull.ts";
import { isReport, renderedContent, wordingDocument, type SyncPlan } from "./sync.ts";
import { formatDate, formatTimestamp, normalizeTimestamp } from "./time.ts";
import { writeTrackedTasks, type PlannedTrackedTask } from "./tracked-tasks.ts";
import { gitBodyOf, textHash, type AcceptedWording } from "./wording.ts";
import type { Workspace } from "./workspace.ts";

type Item = Record<string, unknown>;
type ExecutedList = "receipts" | "create" | "updates" | "corrections" | "withdrawn" | "tracked_tasks" | "accepted_wording";
interface Ran extends Outcome { changed: string[]; log?: LogEntry[]; [extra: string]: unknown }

interface Step {
  key: string;
  list: ExecutedList;
  head: Item;
  guards?: string;
  skip?: string;
  already(): { note?: string; proposal?: string } | undefined;
  run(): Ran;
}

export interface Verified { note: string; fingerprint: string; page_edited_at: string; adopt: boolean }

export function parseVerified(input: unknown): Verified[] {
  const problems: InputProblem[] = [];
  const entries = isRecord(input) && Array.isArray(input.verified) ? input.verified : undefined;
  if (entries === undefined) assertNoProblems([{ pointer: "", message: "must be { verified: [{ note, fingerprint, page_edited_at, adopt? }] }" }]);
  problems.push(...unknownKeys(input as Item, ["verified"], ""));
  const seen = new Set<string>();
  const verified = entries!.flatMap((entry, index) => {
    const at = `/verified/${index}`;
    const edited = isRecord(entry) ? normalizeTimestamp(entry.page_edited_at) : undefined;
    if (!isRecord(entry) || typeof entry.note !== "string" || typeof entry.fingerprint !== "string" || edited === undefined || (entry.adopt !== undefined && typeof entry.adopt !== "boolean")) {
      problems.push({ pointer: at, message: "must be { note, fingerprint, page_edited_at (ISO 8601 UTC), adopt? (true or false) }" });
      return [];
    }
    problems.push(...unknownKeys(entry, ["note", "fingerprint", "page_edited_at", "adopt"], at));
    if (seen.has(entry.note)) problems.push({ pointer: `${at}/note`, message: `${entry.note} is named twice` });
    seen.add(entry.note);
    return [{ note: entry.note, fingerprint: entry.fingerprint, page_edited_at: edited, adopt: entry.adopt === true }];
  });
  assertNoProblems(problems);
  return verified;
}

export interface ApplyRequest {
  plan: SyncPlan;
  id: string;
  now: Date;
  recordOnly: boolean;
  skipConflicted: boolean;
  dryRun: boolean;
  verified: readonly Verified[];
  hold: readonly string[];
  resumed: PlanRun | undefined;
  save: SavePlanRun;
}

const adoptable = (plan: SyncPlan): AcceptedWording[] => plan.wording_waiting.flatMap((row) => row.adopt === undefined ? [] : [row.adopt]);
const imported = (outcome: Outcome | undefined): boolean => outcome?.result === "applied" || outcome?.result === "already";

export function checkWordingArguments(plan: SyncPlan, verified: readonly Verified[], hold: readonly string[], items: Readonly<Record<string, Outcome>>): void {
  const wording = new Set(plan.accepted_wording.map((item) => item.note));
  const adopts = new Set(adoptable(plan).map((item) => item.note));
  const problems: InputProblem[] = [];
  verified.forEach((entry, index) => {
    if (!(entry.adopt ? adopts : wording).has(entry.note)) problems.push({ pointer: `/verified/${index}/note`, message: entry.adopt ? `${entry.note} has no text to adopt in this plan` : `${entry.note} has no accepted_wording item in this plan` });
  });
  for (const note of hold) {
    if (!wording.has(note)) problems.push({ pointer: "--hold", message: `${note} has no accepted_wording item in this plan` });
    else if (imported(items[`accepted_wording/${note}`])) problems.push({ pointer: "--hold", message: `${note}'s wording was already imported` });
    else if (verified.some((entry) => entry.note === note)) problems.push({ pointer: "--hold", message: `${note} is also in --verified` });
  }
  assertNoProblems(problems);
}

function bytesOnDisk(workspace: Workspace, note: Note): string | undefined {
  try {
    const text = readFileSync(join(workspace.root, note.path), "utf8");
    return textHash(text.startsWith("﻿") ? text.slice(1) : text);
  } catch {
    return undefined;
  }
}

function namedNotes(plan: SyncPlan): string[] {
  const ids = [
    ...(plan.receipts ?? []).flatMap((item) => [item.proposal, item.target]), ...plan.create.map((item) => item.id), ...plan.updates.map((item) => item.id),
    ...plan.corrections.flatMap((item) => [item.target, item.proposal]), ...plan.withdrawn.map((item) => item.proposal),
    ...plan.tracked_tasks.flatMap((item) => [item.question, item.proposal]),
    ...plan.accepted_wording.map((item) => item.note), ...adoptable(plan).map((item) => item.note),
  ];
  return [...new Set(ids.filter((id): id is string => typeof id === "string"))].sort(compareCodePoints);
}

export async function applyBoundPlan(workspace: Workspace, request: ApplyRequest): Promise<{ data: Record<string, unknown>; changed: string[]; failed: number }> {
  const { plan, now, dryRun } = request;
  const run: PlanRun = request.resumed !== undefined
    ? structuredClone(request.resumed)
    : { id: request.id, options: { record_only: request.recordOnly, skip_conflicted: request.skipConflicted }, started: formatTimestamp(now), finished: null, items: {}, notes: hashesOf(workspace, namedNotes(plan)) };
  checkWordingArguments(plan, request.verified, request.hold, run.items);
  const earlier = new Set(Object.entries(run.items).filter(([, outcome]) => outcome.result !== "failed").map(([key]) => key));
  const settled = new Set(earlier);
  for (const note of request.hold) {
    const key = `accepted_wording/${note}`;
    run.items[key] = { result: "skipped", reason: "HELD" };
    settled.add(key);
  }
  const conflicts = conflictedRows(plan, request.skipConflicted);
  if (readAgreed(workspace.root).kind === "unreadable") refuseAKnowledgeWrite(workspace, stepsOf(workspace, request, run, conflicts).filter((step) => !settled.has(step.key)), request, run);
  const save = async () => { if (!dryRun) await request.save(run); };
  await save();

  const results: Record<ExecutedList, Map<string, Item>> = { receipts: new Map(), create: new Map(), updates: new Map(), corrections: new Map(), withdrawn: new Map(), tracked_tasks: new Map(), accepted_wording: new Map() };
  const changedPaths = new Set<string>();
  for (const step of stepsOf(workspace, request, run, conflicts)) {
    if (settled.has(step.key)) {
      results[step.list].set(step.key, { ...step.head, ...run.items[step.key], changed: [], ...(earlier.has(step.key) ? { earlier: true } : {}) });
      continue;
    }
    const before = step.list === "receipts" && !dryRun ? workspace.checkpoint() : undefined;
    const { log = [], ...ran } = execute(workspace, step, request.resumed !== undefined, run.notes);
    let written = ran.changed.length > 0 ? workspace.changedPaths : [];
    if (!dryRun && written.length > 0) {
      if (before) {
        try {
          await commitJournaled(workspace.root, workspace, log, now, "sync: apply prepared fact correction");
        } catch (error) {
          if (!(error instanceof BrainError) || error.code !== "DIRTY_TREE") throw error;
          workspace.restore(before);
          ran.result = "failed";
          ran.reason = error.code;
          ran.changed = [];
          written = [];
        }
      } else await workspace.commit(log, now);
    }
    for (const path of written) changedPaths.add(path);
    if (!dryRun) recordHashes(workspace, run, written, ran.result === "already" ? ran.written_note : undefined);
    const { written_note: _note, ...shown } = ran;
    run.items[step.key] = { result: ran.result, ...(ran.reason === undefined ? {} : { reason: ran.reason }), ...(ran.proposal === undefined ? {} : { proposal: ran.proposal }) };
    results[step.list].set(step.key, { ...step.head, ...shown });
    await save();
  }
  run.finished = formatTimestamp(now);
  await save();
  return { ...reply(workspace, request, results, conflicts), changed: [...changedPaths] };
}

function refuseAKnowledgeWrite(workspace: Workspace, steps: readonly Step[], request: ApplyRequest, run: PlanRun): void {
  const before = workspace.checkpoint();
  for (const step of steps) execute(workspace, step, request.resumed !== undefined, run.notes);
  workspace.restore(before);
  workspace.refuseUnreadableAgreed();
}

function execute(workspace: Workspace, step: Step, resumed: boolean, hashes: Readonly<Record<string, string>>): Ran & { written_note?: string } {
  if (step.skip !== undefined) return { result: "skipped", reason: step.skip, changed: [] };
  const done = resumed ? step.already() : undefined;
  if (done !== undefined) return { result: "already", ...(done.proposal === undefined ? {} : { proposal: done.proposal }), ...(done.note === undefined ? {} : { written_note: done.note }), changed: [] };
  const guarded = step.guards === undefined ? undefined : workspace.get(step.guards);
  if (guarded !== undefined && bytesOnDisk(workspace, guarded) !== hashes[guarded.id]) return { result: "skipped", reason: "BASELINE_CHANGED", changed: [] };
  return step.run();
}

function hashesOf(workspace: Workspace, ids: readonly string[]): Record<string, string> {
  const byId = new Map(workspace.notes.map((note) => [note.id, note]));
  return Object.fromEntries(ids.flatMap((id) => { const note = byId.get(id); return note === undefined ? [] : [[id, textHash(note.raw)]]; }));
}

function recordHashes(workspace: Workspace, run: PlanRun, paths: readonly string[], found: unknown): void {
  const written = new Set(paths);
  for (const note of workspace.notes) if (written.has(note.path) || note.id === found) run.notes[note.id] = textHash(note.raw);
}

interface Conflicts { ids: Set<string>; pages: Set<unknown>; creates: Set<string> }

function conflictedRows(plan: SyncPlan, skipConflicted: boolean): Conflicts {
  const out: Conflicts = { ids: new Set(), pages: new Set(), creates: new Set() };
  if (!skipConflicted) return out;
  for (const item of plan.conflicts) { if (typeof item.brain_id === "string") out.ids.add(item.brain_id); out.pages.add(item.page_id); }
  for (const item of plan.create) if (out.ids.has(item.id!) || out.pages.has(isRecord(item.frontmatter) ? item.frontmatter.notion : undefined)) out.creates.add(item.id!);
  for (let grew = true; grew;) {
    grew = false;
    for (const item of plan.create) if (!out.creates.has(item.id!) && relationsOf(item.frontmatter).some((id) => out.creates.has(id))) { out.creates.add(item.id!); grew = true; }
  }
  return out;
}

function stepsOf(workspace: Workspace, request: ApplyRequest, run: PlanRun, conflicts: Conflicts): Step[] {
  const { plan } = request;
  const row = (skipped: boolean) => skipped ? { skip: "ROW_CONFLICTED" } : {};
  const asked = (note: string) => request.verified.find((entry) => entry.note === note);
  const wording = (item: AcceptedWording, adopt: boolean): Step => {
    const entry = asked(item.note);
    return {
      key: `${adopt ? "adopt" : "accepted_wording"}/${item.note}`, list: "accepted_wording", head: { id: item.note, page_id: item.page_id, ...(adopt ? { adopt: true } : {}) }, guards: item.note,
      ...(request.recordOnly ? { skip: "RECORD_ONLY" } : row(conflicts.ids.has(item.note) || conflicts.pages.has(item.page_id))),
      already: () => wordingHeld(workspace, item) ? { note: item.note } : undefined,
      run: () => importWording(workspace, item, entry?.adopt === adopt ? entry : undefined, request.now),
    };
  };
  return [
    ...(plan.receipts ?? []).map((item): Step => ({
      key: `receipts/${item.submission}`, list: "receipts", head: { ...item }, guards: item.target,
      ...(request.recordOnly ? { skip: "RECORD_ONLY" } : row(conflicts.ids.has(item.target) || item.pages.some((page) => conflicts.pages.has(page)))),
      already: () => workspace.get(item.proposal)?.attributes.status === "applied" ? { note: item.target } : undefined,
      run: () => {
        const note = workspace.get(item.proposal);
        const reason = note && note.attributes.target === item.target ? receiptProblem(workspace, note, item.submission) : "BINDING_CHANGED";
        if (reason) return { result: "skipped", reason, changed: [] };
        const applied = applyAll(workspace, { decisions: [{ proposal: item.proposal, action: "approve", decided_at: plan.as_of, decided_by: "notion" }] }, { now: request.now, recordOnly: false });
        return { ...applied.decisions[0]!, log: applied.log };
      },
    })),
    ...createSteps(workspace, request, conflicts),
    ...plan.updates.map((item): Step => ({
      key: `updates/${String(item.id)}`, list: "updates", head: { id: item.id }, guards: String(item.id), ...row(conflicts.ids.has(String(item.id))),
      already: () => updateHeld(workspace, item) ? { note: String(item.id) } : undefined,
      run: () => applyUpdate(workspace, item),
    })),
    ...plan.corrections.map((item): Step => ({
      key: `corrections/${item.target}/${item.field}`, list: "corrections", head: { target: item.target, field: item.field }, ...row(conflicts.ids.has(item.target)),
      already: () => waitingProposal(workspace, (a) => correctionHeld(a, item)),
      run: () => { const out = writeCorrections(workspace, [item], [], request.now); return { ...(out.corrections[0] as Ran), log: out.log }; },
    })),
    ...plan.withdrawn.map((item): Step => ({
      key: `withdrawn/${item.proposal}`, list: "withdrawn", head: { proposal: item.proposal, reason: item.reason },
      already: () => { const a = workspace.get(item.proposal)?.attributes; return a?.status === "closed" && a.closed_reason === "withdrawn" ? { note: item.proposal, proposal: item.proposal } : undefined; },
      run: () => { const out = writeCorrections(workspace, [], [item], request.now); return { ...(out.withdrawn[0] as Ran), log: out.log }; },
    })),
    ...plan.tracked_tasks.map((item): Step => ({
      key: `tracked_tasks/${item.question}`, list: "tracked_tasks", head: { question: item.question, page_id: item.page_id },
      already: () => waitingProposal(workspace, (a) => trackedTaskHeld(a, item)),
      run: () => { const log: LogEntry[] = []; return { ...(writeTrackedTasks(workspace, [item], request.now, log)[0] as Ran), log }; },
    })),
    ...plan.accepted_wording.map((item) => wording(item, false)),
    ...adoptable(plan).filter((item) => asked(item.note)?.adopt === true || run.items[`adopt/${item.note}`] !== undefined).map((item) => wording(item, true)),
  ];
}

function createSteps(workspace: Workspace, request: ApplyRequest, conflicts: Conflicts): Step[] {
  const { create } = request.plan;
  const { order, stuck, cyclic } = relationOrder(create);
  const failures = new Set<string>();
  const fail = (id: string, reason: string): Ran => { failures.add(id); return { result: "failed", reason, changed: [] }; };
  return [...order, ...stuck].map((index): Step => {
    const item = create[index]!;
    const id = item.id!;
    return {
      key: `create/${id}`, list: "create", head: { id }, ...(conflicts.creates.has(id) ? { skip: "ROW_CONFLICTED" } : {}),
      already: () => { const a = workspace.get(id)?.attributes; return a !== undefined && a.notion !== undefined && a.notion === item.frontmatter?.notion ? { note: id } : undefined; },
      run: () => {
        if (stuck.includes(index)) return fail(id, cyclic.has(index) ? "RELATION_CYCLE" : "DEPENDENCY_FAILED");
        if (workspace.get(id) !== undefined) return fail(id, "ID_IN_USE");
        if (relationsOf(item.frontmatter).some((other) => failures.has(other))) return fail(id, "DEPENDENCY_FAILED");
        const checkpoint = workspace.checkpoint();
        try {
          const staged = stageNotes(workspace, [item], () => `/create/${index}`, { now: request.now, lifecycle: String(item.lifecycle ?? "draft") });
          assertStagedValid(workspace, staged.pointers);
          return { result: "applied", changed: staged.created.map((note) => note.path), log: [{ op: "sync-create", id, title: titleOf(workspace, id) }] };
        } catch {
          workspace.restore(checkpoint);
          return fail(id, "INVALID_RESULT");
        }
      },
    };
  });
}

const titleOf = (workspace: Workspace, id: string): string => String(workspace.get(id)?.attributes.title ?? id);

const UPDATE_KEYS = ["notion", "lifecycle", "notion_fields"] as const;

function updateHeld(workspace: Workspace, item: Item): boolean {
  const a = workspace.get(String(item.id))?.attributes;
  if (a === undefined) return false;
  const published = isRecord(a.notion_published) ? a.notion_published : {};
  return UPDATE_KEYS.every((key) => !Object.hasOwn(item, key) || isDeepStrictEqual(a[key], item[key]))
    && Object.entries(isRecord(item.published) ? item.published : {}).every(([key, value]) => Object.hasOwn(published, key) && isDeepStrictEqual(published[key], value));
}

function applyUpdate(workspace: Workspace, item: Item): Ran {
  const id = String(item.id);
  const note = workspace.get(id);
  if (note === undefined) return { result: "failed", reason: "UNKNOWN_ID", changed: [] };
  const checkpoint = workspace.checkpoint();
  try {
    const doc = workspace.edit(note);
    for (const key of UPDATE_KEYS) if (Object.hasOwn(item, key)) doc.attributes[key] = item[key];
    if (isRecord(item.published)) doc.attributes.notion_published = { ...(isRecord(doc.attributes.notion_published) ? doc.attributes.notion_published : {}), ...item.published };
    workspace.save(note.path, doc, Object.hasOwn(item, "lifecycle") ? ["lifecycle"] : []);
    if (workspace.newErrors().length > 0) throw new Error("INVALID_RESULT");
    return { result: "applied", changed: workspace.changedSince(checkpoint), log: [{ op: "sync-update", id, title: titleOf(workspace, id) }] };
  } catch {
    workspace.restore(checkpoint);
    return { result: "failed", reason: "INVALID_RESULT", changed: [] };
  }
}

function waitingProposal(workspace: Workspace, holds: (attributes: Item) => boolean): { note: string; proposal: string } | undefined {
  const found = workspace.notes.find((note) => note.type === "proposal" && note.attributes.status === "pending" && holds(note.attributes));
  return found === undefined ? undefined : { note: found.id, proposal: found.id };
}

function correctionHeld(a: Item, item: PlannedCorrection): boolean {
  return a.kind === "notion_correction" && a.target === item.target && a.field === item.field && a.observed_at === item.observed_at
    && isDeepStrictEqual(a.after ?? null, item.value ?? null) && isDeepStrictEqual(a.notion_value ?? null, item.notion_value ?? null);
}

function trackedTaskHeld(a: Item, item: PlannedTrackedTask): boolean {
  return a.kind === "tracked_task" && a.target === item.question && a.page === item.page_id && a.task_state === item.state
    && (a.task_status ?? null) === item.status && (a.task_edited ?? null) === item.observed_at;
}

function wordingHeld(workspace: Workspace, item: AcceptedWording): boolean {
  const note = workspace.get(item.note);
  const published = isRecord(note?.attributes.notion_published) ? note.attributes.notion_published : {};
  return note !== undefined && textHash(gitBodyOf(note)) === item.fingerprint && published["@notion_body"] === item.fingerprint && published["@git_body"] === item.fingerprint;
}

function importWording(workspace: Workspace, item: AcceptedWording, entry: Verified | undefined, now: Date): Ran {
  const fail = (reason: string): Ran => ({ result: "failed", reason, changed: [] });
  const note = workspace.get(item.note);
  if (note === undefined) return fail("UNKNOWN_ID");
  if ((item.kind === "report") !== isReport(note) || (item.kind === "document" && !wordingDocument(note))) return fail("KIND_MISMATCH");
  if (note.attributes.notion !== undefined && note.attributes.notion !== item.page_id) return fail("NOTION_ID_MISMATCH");
  if (entry === undefined || entry.fingerprint !== item.fingerprint || entry.page_edited_at !== item.page_edited_at || item.fingerprint !== textHash(item.markdown)) return fail("UNVERIFIED");
  if (textHash(gitBodyOf(note)) !== item.base) return fail("GIT_CHANGED");
  if (item.kind === "report" && (!hasReportShape(item.markdown) || reportLinks(workspace, item.markdown, true).broken.length > 0)) return fail("INVALID_REPORT_SHAPE");
  const checkpoint = workspace.checkpoint();
  try {
    const doc = workspace.edit(note);
    doc.body = `\n${item.markdown}`;
    const a = doc.attributes;
    const source = `notion:${item.page_id}`;
    const sources = Array.isArray(a.sources) ? a.sources : [];
    if (item.kind === "document" && !sources.includes(source)) a.sources = [...sources, source];
    if (item.kind === "report") a.generated_from = reportLinks(workspace, item.markdown, true).linked.sort(compareCodePoints);
    a.updated = formatDate(now);
    workspace.save(note.path, doc, ["body"]);
    const edited = workspace.get(note.id)!;
    a.notion_published = { ...(isRecord(a.notion_published) ? a.notion_published : {}), "@notion_body": item.fingerprint, "@git_body": item.fingerprint, "@content": renderedContent(edited, workspace).hash ?? item.fingerprint };
    workspace.save(note.path, doc);
    if (workspace.newErrors().length > 0) throw new Error("INVALID_RESULT");
    return { result: "applied", changed: workspace.changedSince(checkpoint), log: [{ op: "sync-wording", id: note.id, title: String(a.title ?? note.id) }] };
  } catch {
    workspace.restore(checkpoint);
    return fail("INVALID_RESULT");
  }
}

export function relationsOf(frontmatter: unknown): string[] { return isRecord(frontmatter) ? referencedIds(frontmatter) : []; }

function relationOrder(creates: readonly SyncPlan["create"][number][]): { order: number[]; stuck: number[]; cyclic: Set<number> } {
  const byId = new Map<string, number[]>();
  creates.forEach((item, index) => { if (item.id !== undefined) byId.set(item.id, [...(byId.get(item.id) ?? []), index]); });
  const needs = creates.map((item, index) => new Set(relationsOf(item.frontmatter).flatMap((id) => byId.get(id) ?? []).filter((other) => other !== index)));
  const order: number[] = []; const done = new Set<number>();
  for (;;) {
    const next = needs.findIndex((deps, index) => !done.has(index) && [...deps].every((dep) => done.has(dep)));
    if (next === -1) break;
    order.push(next); done.add(next);
  }
  const stuck = needs.map((_, index) => index).filter((index) => !done.has(index));
  const reaches = (from: number, target: number, seen: Set<number>): boolean => [...needs[from]!].some((dep) => dep === target || (!done.has(dep) && !seen.has(dep) && (seen.add(dep), reaches(dep, target, seen))));
  return { order, stuck, cyclic: new Set(stuck.filter((index) => reaches(index, index, new Set()))) };
}

const SUMMARY_RESULTS = ["applied", "already", "closed", "recorded", "awaiting_notion", "written", "updated", "withdrawn", "skipped", "failed"] as const;

export function summarize(items: readonly Item[]): Record<string, number> {
  const result: Record<string, number> = Object.fromEntries(SUMMARY_RESULTS.map((name) => [name, 0]));
  for (const item of items) if (typeof item.result === "string" && Object.hasOwn(result, item.result)) result[item.result]! += 1;
  return result;
}

const REQUEST_LISTS = ["document_requests", "refresh_requests", "report_fixes"] as const;

function reply(workspace: Workspace, request: ApplyRequest, results: Record<ExecutedList, Map<string, Item>>, conflicts: Conflicts): { data: Record<string, unknown>; failed: number } {
  const { plan } = request;
  const create = plan.create.map((item) => results.create.get(`create/${item.id}`)!);
  const [updates, corrections, withdrawn, trackedTasks, wording] = (["updates", "corrections", "withdrawn", "tracked_tasks", "accepted_wording"] as const).map((list) => [...results[list].values()]) as [Item[], Item[], Item[], Item[], Item[]];
  const unsettled = new Set(updates.filter((item) => item.result === "failed" || item.reason === "BASELINE_CHANGED").map((item) => item.id));
  const receipts = [...results.receipts.values()];
  const summary = summarize([...receipts, ...create, ...updates, ...corrections, ...withdrawn, ...trackedTasks, ...wording]);
  const onConflict = (item: { page_id: string }): boolean => conflicts.pages.has(item.page_id);
  const data = {
    plan: request.id, ...(receipts.length ? { receipts } : {}),
    create, updates, corrections, withdrawn, tracked_tasks: trackedTasks,
    decisions: [], notion_writes: [], review_results: [], revision_results: [], review_clear: [],
    document_requests: plan.document_requests.filter((item) => !onConflict(item)),
    task_documents: plan.task_documents, task_areas: plan.task_areas, task_areas_unset: plan.task_areas_unset,
    refresh_requests: plan.refresh_requests.filter((item) => !onConflict(item)),
    report_fixes: plan.report_fixes.filter((item) => !onConflict(item)),
    requests_skipped: REQUEST_LISTS.flatMap((list) => plan[list].filter(onConflict).map((item) => ({ list, page_id: item.page_id, reason: "ROW_CONFLICTED" }))),
    accepted_wording: wording, wording_waiting: plan.wording_waiting, wording_held: plan.wording_held,
    clear_accepted: plan.clear_accepted.filter((item) => !conflicts.ids.has(item.note) && !onConflict(item) && !unsettled.has(item.note) && workspace.get(item.note) !== undefined),
    conflicts: plan.conflicts, ignored: plan.ignored, summary,
  };
  return { data, failed: summary.failed! };
}
