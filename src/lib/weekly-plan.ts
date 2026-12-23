import type { Dismissal } from "./assistant-dismissals.ts";
import { unmatchedFields, type AgreedNotes } from "./agreed.ts";
import { computeFindings, taskStateOf, type RankedFinding, type Snapshot } from "./assistant-findings.ts";
import { isRecord } from "./input.ts";
import { modulesOf } from "./modules.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { localNotes } from "./reach.ts";
import { reflectCandidates, reflectionNotes } from "./reflect.ts";
import { shownProposal, withShownProposals } from "./proposal-read.ts";
import type { SkillRefusal } from "./skill-refusals.ts";
import { contextFor, type Loaded } from "./suppressions.ts";
import { formatDate, formatTimestamp } from "./time.ts";
import type { DeliveryHistory } from "./memory-deliveries.ts";
import { reviewCandidates } from "./memory-review.ts";
import { computeClaims, type Claim, type Cursor, type TitleChange } from "./weekly-corrections.ts";
import { cleanupSource, type TidyItem, type TidyPlan } from "./tidy.ts";
import { computeAdditions, hasAdditions, type Additions } from "./weekly-additions.ts";
import { addDays, hashOf, isoWeek, localDate, weeklySettings, ZERO, type Counts, type OldCounts, type WeeklyState } from "./weekly-state.ts";

const DAY_MS = 86_400_000;
const BULLETS = 6;
const WEIGHT = { decided: 4, changed: 3, open: 2, answered: 2, next: 1 } as const;
type ChangeKind = keyof typeof WEIGHT;
const TASK_SIGNALS = new Set(["task_overdue", "task_stalled", "task_no_project"]);
const leftAlone = (finding: { signal: string; recommendations: readonly unknown[] }): boolean => finding.signal === "task_no_project" && finding.recommendations.length === 0;
const COUNTERS = new Set(["days_late", "days_idle"]);

export interface Change {
  key: string; kind: ChangeKind; ref: string; title: string; path: string | null; url: string | null; date: string; weight: number; bullet: boolean;
  field?: string; before?: unknown; after?: unknown; draft?: boolean;
}
export interface Repetition { show: boolean; because: string | null; shown: string | null; pending: string | null; evidence_hash: string }
export interface Subject { key: string; title: string; url: string | null; evidence: string }
export interface PlanData {
  week: string; as_of: string; local_date: string; notion: "live" | "unreachable";
  window: { from: string; to: string; first: boolean; days: number };
  report: { id: string; path: string } | null;
  changes: Change[];
  inputs: { meetings: number; sources: number };
  findings: Array<Record<string, unknown> & { key: string; signal: string; category: string; repetition: Repetition }>;
  skipped_signals: unknown[];
  task_analysis: { overdue: Subject[]; stalled: Subject[]; blocked: Subject[]; no_next_step: Subject[]; order: Subject[] };
  clusters: Array<Record<string, unknown> & { key: string; carried: boolean }>;
  clusters_left: string[];
  corrections: Claim[];
  pending: Array<{ key: string; proposal: string; weekly: string | null }>;
  week_state: { counts: Counts | OldCounts; items: string[] };
  source: string;
  cleanup: TidyItem[];
  cleanup_auto: boolean;
  done: DoneEntry[];
  carry: CarryEntry[];
  unmatched?: UnmatchedNote[];
  earlier_open: number;
  budget: { minutes: number; max_judged: number };
  input_hash: string;
  quiet: boolean;
  skill_refusals?: SkillRefusal[];
  additions?: Additions;
}

export interface UnmatchedNote { note: string; fields: Array<{ field: string; hash: string | null; week: string | null }> }
export interface DoneEntry { kind: "task" | "project"; title: string; project: string | null; date: string; url: string }
export interface CarryEntry {
  week: string; label: string; part: "A" | "C"; proposal: string; key: string; category: string;
  stream: "work" | "knowledge" | "cleanup"; kind: string; subject: string; decide: string; targets: string[];
}

export const taskUrl = (page: string): string => `https://www.notion.so/${page.replaceAll("-", "")}`;
const dateOf = (value: unknown): string | null => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : value instanceof Date ? value.toISOString().slice(0, 10) : null);
const str = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export function itemShape(finding: { signal: string; subject: unknown; recommendations: unknown }): { lives: "task" | "session"; targets: string[]; recommendation: { action: string; value: unknown; label: string } | null } | null {
  const subject = isRecord(finding.subject) ? finding.subject : {};
  const page = typeof subject.page_id === "string" ? subject.page_id : null;
  if ((finding.signal === "task_overdue" || finding.signal === "task_stalled") && page !== null) return { lives: "task", targets: [`notion:${page}`], recommendation: null };
  const chosen = list(finding.recommendations).filter(isRecord).find((rec) => rec.value !== null && rec.value !== undefined && rec.action !== "add_task");
  if (chosen === undefined) return null;
  const recommendation = { action: String(chosen.action), value: chosen.value, label: String(chosen.label) };
  if (TASK_SIGNALS.has(finding.signal) || subject.kind === "task") return page === null ? null : { lives: "session", targets: [`notion:${page}`], recommendation };
  if (chosen.action === "merge_projects" && isRecord(chosen.value)) return { lives: "session", targets: [String(chosen.value.target), String(chosen.value.merge_into)], recommendation };
  const id = typeof subject.id === "string" ? subject.id : Array.isArray(subject.ids) ? String(subject.ids[0]) : null;
  return id === null ? null : { lives: "session", targets: [id], recommendation };
}

export function evidenceHash(evidence: Record<string, unknown>): string {
  return hashOf(Object.fromEntries(Object.entries(evidence).filter(([key]) => !COUNTERS.has(key))));
}

export function lateStep(days: number): number {
  if (days < 7) return 0;
  if (days < 14) return 1;
  if (days < 28) return 2;
  return 3 + Math.floor((days - 28) / 28);
}

export function repetitionOf(input: {
  key: string; category: string; evidenceHash: string; daysLate?: number; daysIdle?: number; critical?: boolean;
  state: WeeklyState | null; week: string; pending: string | null;
}): Repetition {
  const base = { pending: input.pending, evidence_hash: input.evidenceHash };
  const items = input.state?.weeks[input.week]?.items ?? [];
  const shown = input.state?.shown.find((entry) => entry.key === input.key) ?? null;
  if (items.includes(input.key)) return { show: true, because: "this_week", shown: shown?.week ?? input.week, ...base };
  if (shown === null) return { show: true, because: "new", shown: null, ...base };
  const again = (because: string): Repetition => ({ show: true, because, shown: shown.week, ...base });
  if (shown.evidence_hash !== input.evidenceHash) return again("evidence");
  if (input.category === "overdue" && shown.category !== "overdue") return again("overdue");
  if (input.daysLate !== undefined && lateStep(input.daysLate) > lateStep(shown.days_late ?? 0)) return again("urgency");
  if (input.daysIdle !== undefined && shown.days_idle !== undefined && shown.days_idle > 0 && input.daysIdle >= 2 * shown.days_idle) return again("urgency");
  if (input.critical === true) return again("critical");
  return { show: false, because: null, shown: shown.week, ...base };
}

export function windowOf(state: WeeklyState | null, week: string, now: Date): { from: string; to: string; first: boolean; days: number; skip: Set<string>; inclusive: boolean } {
  const to = formatTimestamp(now);
  const days = (from: string) => Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / DAY_MS));
  const earlier = (candidate: string) => compareCodePoints(candidate, week) < 0;
  const thisWeek = state?.weeks[week];
  if (thisWeek !== undefined) {
    const first = !Object.keys(state!.weeks).some(earlier);
    return { from: thisWeek.window_from, to, first, days: days(thisWeek.window_from), skip: new Set(thisWeek.window_skip), inclusive: first };
  }
  const last = state?.last_success ?? null;
  if (last !== null && earlier(last.week)) return { from: last.covered_to, to, first: false, days: days(last.covered_to), skip: new Set(last.covered_on_to), inclusive: false };
  const from = formatTimestamp(new Date(now.getTime() - 7 * DAY_MS));
  return { from, to, first: true, days: 7, skip: new Set(), inclusive: true };
}

export interface PlanInput {
  snapshot: Snapshot;
  notes: readonly Note[];
  loaded: Pick<Loaded, "suppressions"> & Partial<Pick<Loaded, "restores">>;
  config: Record<string, unknown>;
  dismissals: readonly Dismissal[];
  state: WeeklyState | null;
  now: Date;
  titles?: readonly TitleChange[];
  cleanup?: TidyPlan;
  agreed?: AgreedNotes | null;
  deliveries?: DeliveryHistory | null;
}

export function standingUnmatched(notes: readonly Note[], agreed: AgreedNotes | null, week: string): UnmatchedNote[] {
  if (agreed === null) return [];
  return notes.flatMap((note) => {
    const fields = unmatchedFields(note, agreed[note.id])
      .filter(({ reported }) => reported === null || reported.week === week)
      .map(({ field, hash, reported }) => ({ field, hash, week: reported?.week ?? null }));
    return fields.length === 0 ? [] : [{ note: note.id, fields }];
  }).sort((a, b) => compareCodePoints(a.note, b.note));
}

export function correctionCursor(state: WeeklyState | null, week: string): Cursor {
  return state?.weeks[week]?.corrections_from ?? state?.corrections ?? { checked_on: null, done_on_date: [], open: [] };
}

export function titlesSince(state: WeeklyState | null, now: Date): string {
  const week = isoWeek(localDate(now));
  return correctionCursor(state, week).checked_on ?? windowOf(state, week, now).from.slice(0, 10);
}

function lastCurrent(entries: readonly Record<string, unknown>[]): Record<string, unknown> | undefined {
  const closed = entries.map((entry) => entry.assessment === "contested" ? "still open" : dateOf(entry.until));
  const onlyClaimed = (index: number): boolean => closed[index] !== null && closed.slice(0, index).some((above) => above !== null && above >= closed[index]!);
  return entries.filter((_, index) => !onlyClaimed(index)).at(-1);
}

export function computePlan(input: PlanInput): PlanData {
  const { snapshot, notes, config, state, now } = input;
  const live = snapshot.notion === "live";
  const local = localDate(now);
  const week = isoWeek(local);
  const settings = weeklySettings(config);
  const window = windowOf(state, week, now);
  const fromDate = window.from.slice(0, 10);
  const toDate = window.to.slice(0, 10);
  const inWindow = (date: string | null, key: string): boolean => date !== null && date <= toDate && (date > fromDate || (date === fromDate && (window.inclusive || !window.skip.has(key))));
  const datedIn = (date: string | null): boolean => date !== null && date >= fromDate && date <= toDate;

  const context = contextFor(notes, input.loaded);
  const eligible = withShownProposals(reflectionNotes(notes, input.loaded), context);
  const byId = new Map(eligible.map((note) => [note.id, note]));
  const proposals = notes.filter((note) => note.type === "proposal");
  const reach = localNotes(notes);
  const leaves = (value: unknown): boolean => !reach.names(value);
  const hidden = new Set(proposals.filter((proposal) => !leaves(proposal.raw)).map((proposal) => proposal.id));

  const changes: Change[] = [];
  const add = (change: Omit<Change, "weight" | "bullet">) => { if (leaves(change) && !changes.some((other) => other.key === change.key)) changes.push({ ...change, weight: WEIGHT[change.kind], bullet: false }); };
  const fromNote = (note: Note) => ({ ref: note.id, title: String(note.attributes.title ?? note.id), path: note.path, url: null, ...(note.attributes.lifecycle === "draft" ? { draft: true } : {}) });
  const archivedOrMoved = (note: Note) => note.attributes.lifecycle === "archived" || note.path.startsWith("archive/");
  for (const note of eligible) {
    if (note.type === "decision" && !archivedOrMoved(note)) {
      const key = `decided:${note.id}`;
      const created = dateOf(note.attributes.created);
      const dated = dateOf(note.attributes.date);
      const date = inWindow(created, key) ? created : inWindow(dated, key) ? dated : null;
      if (date !== null) add({ key, kind: "decided", date, ...fromNote(note) });
    }
    if (note.type === "question" && !archivedOrMoved(note)) {
      const key = `open:${note.id}`;
      const created = dateOf(note.attributes.created);
      if (inWindow(created, key)) add({ key, kind: "open", date: created!, ...fromNote(note) });
    }
    const timeline = list(note.attributes.timeline).filter(isRecord);
    timeline.forEach((entry, index) => {
      if (entry.assessment !== "accepted" || typeof entry.field !== "string") return;
      const learned = dateOf(entry.learned);
      const key = `changed:${note.id}:${entry.field}:${learned}`;
      if (!inWindow(learned, key)) return;
      const previous = lastCurrent(timeline.slice(0, index).filter((other) => other.field === entry.field));
      if (previous === undefined || JSON.stringify(previous.value) === JSON.stringify(entry.value)) return;
      add({ key, kind: "changed", date: learned!, field: entry.field, before: previous.value, after: entry.value, ...fromNote(note) });
    });
  }
  for (const proposal of proposals) {
    const a = proposal.attributes;
    if (a.status !== "applied") continue;
    const applied = dateOf(a.updated);
    const target = typeof a.target === "string" ? byId.get(a.target) : undefined;
    if (target === undefined) continue;
    if (a.kind === "supersede" && target.type === "decision") {
      const key = `decided:${target.id}`;
      if (inWindow(applied, key)) add({ key, kind: "decided", date: applied!, ...fromNote(target) });
    }
    if (a.kind === "answer" && target.type === "question") {
      const key = `answered:${target.id}`;
      if (inWindow(applied, key)) add({ key, kind: "answered", date: applied!, ...fromNote(target) });
    }
  }
  const tasksOn = modulesOf(config).tasks;
  const stateOf = taskStateOf(snapshot, config);
  const openTasks = live && tasksOn ? (snapshot.tasks ?? []).filter((task) => { const s = stateOf(task.status); return s !== "done" && s !== "dropped"; }) : [];
  for (const task of openTasks) {
    const key = `next:notion:${task.page_id}`;
    const created = dateOf(task.created);
    const dueSoon = task.due !== null && task.due >= local && task.due <= addDays(local, 7);
    if (inWindow(created, key) || dueSoon) add({ key, kind: "next", ref: `notion:${task.page_id}`, title: task.title, path: null, url: taskUrl(task.page_id), date: dueSoon ? task.due! : created! });
  }
  const additions = computeAdditions({
    snapshot, eligible, all: notes, config, state, dismissals: input.dismissals, now, local, week, window: { from: window.from, to: window.to },
    taskOpen: (task) => { const s = stateOf(task.status); return s !== "done" && s !== "dropped"; }, leaves,
    memoriesToReview: reviewCandidates(notes, input.loaded, input.deliveries ?? null, formatDate(now)).length,
  });
  const expected = new Set(additions.expectations.map((entry) => `next:notion:${entry.task}`));
  for (let index = changes.length - 1; index >= 0; index -= 1) if (expected.has(changes[index]!.key)) changes.splice(index, 1);
  changes.sort((a, b) => b.weight - a.weight || compareCodePoints(b.date, a.date) || compareCodePoints(a.key, b.key));
  changes.forEach((change, index) => { change.bullet = index < BULLETS; });

  const inputs = { meetings: 0, sources: 0 };
  for (const note of reach.shared(eligible)) {
    if (note.type === "meeting" && datedIn(dateOf(note.attributes.date))) inputs.meetings += 1;
    if (note.type === "source" && note.attributes.kind !== "minutes" && datedIn(dateOf(note.attributes.captured))) inputs.sources += 1;
  }

  const computed = computeFindings({ snapshot, notes, config, dismissals: input.dismissals, scope: null, exclude: new Set(), limit: Number.MAX_SAFE_INTEGER, numberFrom: 1 });
  const result = { ...computed, findings: computed.findings.filter(leaves) };
  const pendingBy = new Map<string, string>();
  for (const proposal of [...proposals].sort((a, b) => compareCodePoints(a.id, b.id))) {
    if (proposal.attributes.status !== "pending" || hidden.has(proposal.id)) continue;
    for (const field of ["finding", "fingerprint", "correction"] as const) {
      const value = proposal.attributes[field];
      if (typeof value === "string") { const key = field === "correction" ? `correction:${value}` : value; if (!pendingBy.has(key)) pendingBy.set(key, proposal.id); }
    }
  }
  const findings = result.findings.map((finding: RankedFinding) => {
    const evidence = finding.evidence;
    const days = (name: string) => (typeof evidence[name] === "number" ? evidence[name] as number : undefined);
    const repetition = repetitionOf({ key: finding.key, category: finding.category, evidenceHash: evidenceHash(evidence), daysLate: days("days_late"), daysIdle: days("days_idle"), state, week, pending: pendingBy.get(finding.key) ?? null });
    return {
      rank: finding.rank, key: finding.key, signal: finding.signal, category: finding.category, subject: finding.subject,
      project: finding.project, area: finding.area, evidence, recommendations: finding.recommendations, status_offers: finding.status_offers, repetition,
    };
  });

  const subjectOf = (finding: RankedFinding): Subject => ({
    key: finding.key, title: finding.text.title,
    url: TASK_SIGNALS.has(finding.signal) && typeof finding.subject.page_id === "string" ? taskUrl(finding.subject.page_id) : null,
    evidence: finding.text.evidence,
  });
  const ofSignals = (...signals: string[]) => result.findings.filter((finding) => signals.includes(finding.signal)).slice(0, 3).map(subjectOf);
  const blocked = openTasks.filter((task) => stateOf(task.status) === "waiting")
    .sort((a, b) => compareCodePoints(a.last_edited, b.last_edited) || compareCodePoints(a.page_id, b.page_id)).slice(0, 3)
    .map((task) => ({ key: `blocked:notion:${task.page_id}`, title: task.title, url: taskUrl(task.page_id), evidence: `waiting since ${task.last_edited.slice(0, 10)}` }));
  const task_analysis = {
    overdue: ofSignals("task_overdue"),
    stalled: ofSignals("project_stalled", "task_stalled"),
    blocked,
    no_next_step: ofSignals("project_no_next_step", "project_done_but_open"),
    order: result.findings.filter((finding) => finding.category !== "structure").slice(0, 3).map(subjectOf),
  };

  const reflected = reflectCandidates(notes, input.loaded, now, Number.MAX_SAFE_INTEGER, 0);
  const candidates = { clusters: reflected.clusters.filter(leaves) };
  const carriedClusters = new Set(state?.carry.clusters ?? []);
  const clusterDates = (cluster: Record<string, unknown>): string[] => [
    ...list(cluster.notes).filter(isRecord).map((member) => dateOf(member.updated)),
    ...list(cluster.evidence).filter(isRecord).map((item) => dateOf(item.date)),
  ].filter((date): date is string => date !== null);
  const carried = candidates.clusters.filter((cluster) => carriedClusters.has(cluster.key));
  const windowed = candidates.clusters.filter((cluster) => !carriedClusters.has(cluster.key) && clusterDates(cluster).some(datedIn));
  const ordered = [...carried.map((cluster) => ({ ...cluster, carried: true })), ...windowed.map((cluster) => ({ ...cluster, carried: false }))];
  const clusters = ordered.slice(0, settings.max_judged);
  const clusters_left = ordered.slice(settings.max_judged).map((cluster) => cluster.key);

  const corrections = computeClaims({ eligible, all: notes, cursor: correctionCursor(state, week), windowFrom: fromDate, titles: input.titles ?? [] }).filter(leaves);

  const thisWeek = state?.weeks[week];
  const week_state = { counts: thisWeek?.counts ?? { ...ZERO }, items: thisWeek?.items ?? [] };
  const weeklyOf = new Map(proposals.map((proposal) => [proposal.id, typeof proposal.attributes.weekly === "string" ? proposal.attributes.weekly : null]));
  const pending = [...pendingBy].map(([key, proposal]) => ({ key, proposal, weekly: weeklyOf.get(proposal) ?? null })).sort((a, b) => compareCodePoints(a.key, b.key));
  const shownKeys = new Set((state?.shown ?? []).map((entry) => entry.key));
  const showing = new Set(findings.filter((finding) => finding.repetition.show).map((finding) => finding.key));
  const earlier_open = pending.filter((entry) => shownKeys.has(entry.key) && !showing.has(entry.key) && !week_state.items.includes(entry.key)).length;

  const done: DoneEntry[] = [];
  if (live) {
    const projectTitle = new Map((snapshot.projects ?? []).filter((row) => leaves(row)).map((row) => [row.page_id, row.title]));
    if (tasksOn) for (const task of snapshot.tasks ?? []) {
      if (stateOf(task.status) !== "done" || !datedIn(dateOf(task.last_edited))) continue;
      done.push({ kind: "task", title: task.title, project: task.projects.map((page) => projectTitle.get(page)).find((title) => title !== undefined) ?? null, date: dateOf(task.last_edited)!, url: taskUrl(task.page_id) });
    }
    for (const project of snapshot.projects ?? []) {
      if (!projectTitle.has(project.page_id) || project.status !== "Done" || project.archived || !datedIn(dateOf(project.last_edited))) continue;
      done.push({ kind: "project", title: project.title, project: null, date: dateOf(project.last_edited)!, url: taskUrl(project.page_id) });
    }
    done.sort((a, b) => compareCodePoints(b.date, a.date) || compareCodePoints(a.title, b.title));
  }

  const carry: CarryEntry[] = [];
  const statuses = new Map((snapshot.weekly_rows ?? []).map((row) => [row.week, row.brain_status]));
  const dismissed = new Set(input.dismissals.filter((entry) => Date.parse(entry.until) > input.now.getTime()).map((entry) => entry.key));
  const noteById = new Map(notes.map((note) => [note.id, note]));
  if (live) for (const [earlier, entry] of Object.entries(state?.weeks ?? {}).sort(([a], [b]) => compareCodePoints(a, b))) {
    if (compareCodePoints(earlier, week) >= 0 || entry.row === undefined || (entry.carried_to ?? null) !== null) continue;
    const report = noteById.get(entry.report);
    const status = statuses.get(earlier) ?? (report?.attributes.notion === undefined ? "New" : undefined);
    if (status !== "New") continue;
    const labels = Object.keys(entry.row).filter((label) => label.startsWith("A") || label.startsWith("C")).sort((a, b) => a[0]!.localeCompare(b[0]!) || Number(a.slice(1)) - Number(b.slice(1)));
    for (const label of labels) {
      const proposal = noteById.get(entry.row[label]!.proposal);
      const read = proposal === undefined ? undefined : shownProposal(proposal, noteById, context);
      const a = read?.attributes;
      if (proposal === undefined || read!.held || hidden.has(proposal.id) || a!.status !== "pending" || a!.weekly !== earlier || (typeof a!.finding === "string" && dismissed.has(a!.finding))) continue;
      const key = String(a!.finding ?? a!.fingerprint ?? `proposal:${proposal.id}`);
      const target = typeof a!.target === "string" ? a!.target : null;
      carry.push({
        week: earlier, label, part: label[0] as "A" | "C", proposal: proposal.id, key, category: carriedCategory(a!, label[0] as "A" | "C"),
        stream: typeof a!.tidy === "string" ? "cleanup" : typeof a!.finding === "string" ? "work" : "knowledge", kind: label.startsWith("A") ? "Action" : "Clean-up",
        subject: String(a!.title ?? proposal.id), decide: `${String(a!.title ?? proposal.id)}?`, targets: target === null ? [] : [target],
      });
    }
  }
  const cleanup = (input.cleanup?.items ?? []).filter(leaves);
  const cleanupSettings = isRecord(config.settings) && isRecord(config.settings.cleanup) ? config.settings.cleanup : {};

  const unmatched = standingUnmatched(notes, input.agreed ?? null, week).filter(leaves);

  const input_hash = hashOf({
    changes: changes.map(({ key, date, before, after }) => ({ key, date, before, after })),
    findings: findings.map((finding) => ({ key: finding.key, evidence: finding.evidence, current: isRecord(finding.subject) ? finding.subject.current ?? null : null })),
    clusters: ordered.map((cluster) => ({ key: cluster.key, notes: list(cluster.notes).filter(isRecord).map((member) => [member.id, member.updated]), evidence: list((cluster as Record<string, unknown>).evidence).filter(isRecord).map((item) => [item.id, item.date]) })),
    blocked: blocked.map((subject) => subject.key),
    corrections: corrections.map((claim) => ({ claim: claim.claim, old: claim.old, new: claim.new, targets: claim.targets.map(({ note, field, line, before_hash }) => ({ note, field, line, before_hash })) })),
    ...(cleanup.length + done.length + carry.length === 0 ? {} : { cleanup: cleanup.map((item) => item.fingerprint), done: done.map((entry) => [entry.url, entry.date]), carry: carry.map((entry) => entry.proposal) }),
    ...(unmatched.length === 0 ? {} : { unmatched: unmatched.map(({ note, fields }) => [note, fields.map(({ field, hash }) => [field, hash])]) }),
    ...(hasAdditions(additions) ? { additions } : {}),
  });
  const critical = criticalPending(pending, new Map([...proposals, ...eligible].map((note) => [note.id, note])));
  const queuedTargets = corrections.some((claim) => claim.targets.some((target) => target.pending === null));
  const nothing = changes.length === 0 && !findings.some((finding) => finding.repetition.show && !leftAlone(finding)) && ordered.length === 0 && critical.length === 0 && !queuedTargets
    && cleanup.length === 0 && carry.length === 0 && done.length === 0
    && !unmatched.some(({ fields }) => fields.some((entry) => entry.week === null)) && !hasAdditions(additions);
  const unchanged = thisWeek !== undefined && thisWeek.input_hash === input_hash;
  const quiet = live && (nothing || unchanged);

  return {
    week, as_of: formatTimestamp(now), local_date: local, notion: snapshot.notion,
    window: { from: window.from, to: window.to, first: window.first, days: window.days },
    report: thisWeek === undefined ? null : { id: thisWeek.report, path: thisWeek.path },
    changes, inputs, findings, skipped_signals: result.skipped_signals, task_analysis, clusters, clusters_left, corrections,
    pending, week_state, earlier_open, budget: { minutes: settings.minutes, max_judged: settings.max_judged }, input_hash, quiet,
    source: cleanupSource(now), cleanup, cleanup_auto: cleanupSettings.auto !== "off", done, carry, unmatched, additions,
  };
}

function carriedCategory(a: Record<string, unknown>, part: "A" | "C"): string {
  if (typeof a.tidy === "string") return "cleanup";
  const byKind: Record<string, string> = { merge: "duplicate", update_fact: "stale", add_to_note: "promotion", new_item: "theme", new_task: "no next step" };
  return byKind[String(a.kind)] ?? (part === "A" ? "stalled" : "structure");
}

export function criticalPending(pending: ReadonlyArray<{ key: string; proposal: string }>, byId: ReadonlyMap<string, Note>): Array<{ key: string; proposal: Note; target: string }> {
  const out: Array<{ key: string; proposal: Note; target: string }> = [];
  for (const entry of pending) {
    if (!entry.key.startsWith("contradiction:")) continue;
    const proposal = byId.get(entry.proposal);
    const target = proposal?.attributes.target;
    if (proposal === undefined || typeof target !== "string" || byId.get(target)?.attributes.lifecycle !== "reviewed") continue;
    out.push({ key: entry.key, proposal, target });
  }
  return out;
}

export { str };
