import { existsSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { join } from "node:path";

import type { Brain } from "./brain.ts";
import { carriedNote, type CarriedNote, type Carriers } from "./carried-note.ts";
import { carriedLines, carriedText, namesIn, type CarriedText } from "./carried-text.ts";
import type { Warning } from "./command.ts";
import { refuseInterruptedWrite } from "./journal.ts";
import { checkLayer, type LayerCheck } from "./key-layer-checks.ts";
import { keyRules, selectKeyLayer, type KeyLayer, type KeyRule } from "./key-layer.ts";
import { readMyRules } from "./my-rules.ts";
import { scanNotes, type Note } from "./notes.ts";
import { languageOf } from "./spanish.ts";
import { queryContext, readNotes, searchCandidates, type QueryCandidate, type QueryContext, type QueryType, type ReadNote, type Unresolved } from "./query.ts";
import { localNotes, restsOnLocal, type LocalNotes } from "./reach.ts";
import { NO_CALLER, buildPack, listMemories, readCaller, readWork, searchMemories, shownMemories, trackLists, type ListedMemory, type Pack, type PackMemory, type RecallCaller, type Search, type TrackList } from "./recall.ts";
import { leftOutCounts } from "./scan-warnings.ts";
import { checkOf } from "./searchable.ts";
import { isSessionDocument } from "./session-document.ts";
import { guardPin } from "./skills-pin.ts";
import { installedProduct } from "./skills.ts";
import { styleLines } from "./style.ts";
import { answerNote, contextFor, nothingRestricted, requireSuppressions, viewDependencies, withheldView, type Loaded, type WithheldView } from "./suppressions.ts";

export { countDeliveries, type DeliveredItem } from "./memory-deliveries.ts";

export const RULES_BLOCK_LINE = "The brain's own rules, in AGENTS.md between its rules markers; an upgrade changes them, you don't.";

export type AnswerCaller = { folder: string } | "the brain itself";
export interface Answer<Data> { data: Data; warnings: Warning[]; unread: number }

export type FoundNote = QueryCandidate & { stance?: string };
export interface Candidates { query: string; tokens: string[]; context: QueryContext; candidates: FoundNote[]; unresolved?: Unresolved }
export interface Read { context: QueryContext; notes: (ReadNote & { carried?: CarriedNote })[] }
export interface Reach {
  caller: RecallCaller & { brain: boolean };
  style: string[];
  rules_block: string;
  rules: string[];
  rules_apply_here: boolean;
  memories: ListedMemory[];
  track: TrackList[];
}

export interface WholeKeyLayer { rules: KeyRule[]; memories: PackMemory[]; layer: KeyLayer }

export async function findCandidates(brain: Brain, caller: AnswerCaller, args: { question: string; types: ReadonlySet<QueryType>; limit: number; toCarry?: boolean }): Promise<Answer<Candidates>> {
  const opened = await openWithRule(brain, caller, false);
  const { warnings, unread, context } = opened;
  const { notes, rule } = args.toCarry === true ? withoutLocal(opened) : opened;
  const language = languageOf(args.question);
  const tokens = language.terms(args.question);
  const carry = args.toCarry === true ? carriersFrom(brain, opened) : null;
  const found = searchCandidates(notes, tokens, args.types, context, rule.eligible, carry === null ? undefined : { first: args.limit, carry: carry.lines }, language);
  const byId = new Map(notes.map((note) => [note.id, note]));
  const worded = <Named extends { id: string; title: string | null }>(named: Named): Named =>
    carry === null || named.title === null ? named : { ...named, title: carry.line(named.title, byId.get(named.id)!.path) };
  const candidates = found.candidates.slice(0, args.limit).map((candidate): FoundNote => {
    if (carry === null) return candidate;
    if (opened.local.has(candidate.superseded_by)) delete candidate.superseded_by;
    const { path, attributes } = byId.get(candidate.id)!;
    return worded({
      ...candidate, summary: candidate.summary === null ? null : carry.line(candidate.summary, path),
      ...(typeof attributes.stance === "string" ? { stance: attributes.stance } : {}),
    });
  });
  return {
    data: { query: args.question, tokens, context, candidates, ...(found.unresolved === null ? {} : { unresolved: { ...found.unresolved, subjects: found.unresolved.subjects.map(worded) } }) },
    warnings, unread: unread.length,
  };
}

export async function readInFull(brain: Brain, caller: AnswerCaller, args: { ids: readonly string[]; historical: boolean; toCarry?: boolean }): Promise<Answer<Read>> {
  const opened = await openWithRule(brain, caller, args.historical);
  const { notes, warnings, unread, context, rule } = opened;
  const read = readNotes(notes, args.ids, rule.eligible, rule.viewWithheld);
  if (args.toCarry !== true) return { data: { context, notes: read }, warnings, unread: unread.length };
  const carry = carriersFrom(brain, opened);
  const { local } = opened;
  const { rule: ruleToCarry } = withoutLocal(opened);
  const byId = new Map(notes.map((note) => [note.id, note]));
  const shown = (id: string): Note | null => { const note = byId.get(id); return note === undefined ? null : ruleToCarry.eligible(note); };
  return {
    data: { context, notes: read.map((note) => {
      if (local.has(note.id) || (note.status === "ok" && note.type === "view" && restsOnLocal(byId.get(note.id)!, notes, local))) return { id: note.id, status: "withheld", reason: "not_eligible" };
      if (note.status !== "ok") return note;
      const { superseded_by: newer, ...rest } = note;
      const carried = carriedNote(byId.get(note.id)!, shown(note.id)!, shown, carry);
      return { ...rest, ...(newer === undefined || local.has(newer) ? {} : { superseded_by: newer }), carried: { ...carried, supersedes: carried.supersedes.filter((id) => !local.has(id)) } };
    }) },
    warnings, unread: unread.length,
  };
}

export async function readForTheBrain(brain: Brain, ids: readonly string[]): Promise<(id: string) => ReadNote> {
  const { data } = await readInFull(brain, "the brain itself", { ids, historical: false });
  const byId = new Map(data.notes.map((note) => [note.id, note]));
  return (id) => byId.get(id) ?? { id, status: "withheld", reason: "unknown" };
}

export async function openingPack(brain: Brain, caller: AnswerCaller, args: { budget: number; task?: string; toCarry?: boolean }): Promise<Answer<Pack>> {
  const opened = await openBrainFor(brain, caller);
  const { notes, loaded, warnings, unread, root, identity } = opened;
  const work = await readWork(root, notes, brain.config);
  return { data: buildPack({ notes, loaded, caller: identity, work, budget: args.budget, ...(args.task === undefined ? {} : { task: args.task }), ...(args.toCarry === true ? { carried: carriersFrom(brain, opened).line, local: opened.local } : {}) }), warnings, unread: unread.length };
}

export async function findMemories(brain: Brain, caller: AnswerCaller, args: { query: string; limit: number; includeSuperseded: boolean }): Promise<Answer<Search>> {
  const { notes, loaded, warnings, unread, identity } = await openBrainFor(brain, caller);
  return { data: searchMemories(notes, loaded, identity, args.query, args.limit, args.includeSuperseded), warnings, unread: unread.length };
}

export async function listReach(brain: Brain, caller: AnswerCaller, args: { toCarry?: boolean } = {}): Promise<Answer<Reach>> {
  const opened = await openBrainFor(brain, caller);
  const { notes, loaded, warnings, unread, root, identity } = opened;
  const leaves = (id: string): boolean => args.toCarry !== true || !opened.local.has(id);
  const rules = await readMyRules(brain.root);
  const carried = args.toCarry === true ? carriersFrom(brain, opened).line : null;
  const inBrain = (await realpath(root)) === (await realpath(brain.root));
  return {
    data: {
      caller: { ...identity, brain: inBrain },
      style: styleLines(brain.config),
      rules_block: RULES_BLOCK_LINE,
      rules: carried === null ? rules : rules.map((rule) => carried(rule, "AGENTS.md")),
      rules_apply_here: inBrain,
      memories: listMemories(notes, loaded, identity).filter(({ id }) => leaves(id)),
      track: trackLists(notes, loaded, identity, inBrain).filter(({ area }) => leaves(area)),
    },
    warnings, unread: unread.length,
  };
}

export async function keyLayer(brain: Brain, caller: AnswerCaller): Promise<Answer<KeyLayer>> {
  const opened = await openBrainFor(brain, caller);
  return { data: layerOf(brain, opened, carriersFrom(brain, opened).line, opened.local), warnings: opened.warnings, unread: opened.unread.length };
}

export async function wholeKeyLayer(brain: Brain, caller: AnswerCaller): Promise<Answer<WholeKeyLayer>> {
  const opened = await openBrainFor(brain, caller);
  return { data: await wholeLayerOf(brain, opened, opened.local), warnings: opened.warnings, unread: opened.unread.length };
}

export async function checkedKeyLayer(brain: Brain, today: string, args: { toCarry?: boolean } = {}): Promise<Answer<WholeKeyLayer & { checks: LayerCheck[] }>> {
  const opened = await openBrainFor(brain, "the brain itself");
  const left = args.toCarry === true ? opened.local : undefined;
  const whole = await wholeLayerOf(brain, opened, left);
  const exclusions = contextFor(opened.notes, opened.loaded);
  const eligible = (left?.shared(opened.notes) ?? opened.notes).filter((note) => nothingRestricted(note, exclusions));
  const checks = checkLayer({ ...whole.layer, memories: whole.memories }, eligible, brain.config, today);
  return { data: { ...whole, checks }, warnings: opened.warnings, unread: opened.unread.length };
}

type Opened = Awaited<ReturnType<typeof openBrainFor>>;

function layerOf(brain: Brain, { notes, loaded }: Opened, carried: CarriedText, left?: LocalNotes): KeyLayer {
  const exclusions = contextFor(notes, loaded);
  const restricted = new Set(notes.filter((note) => !nothingRestricted(note, exclusions)).map((note) => note.id));
  return selectKeyLayer(left === undefined ? notes : left.shared(notes).map(left.strip), (note) => !restricted.has(note.id), brain.config, carried);
}

async function wholeLayerOf(brain: Brain, opened: Opened, left?: LocalNotes): Promise<WholeKeyLayer> {
  const carried = carriersFrom(brain, opened, left === undefined).line;
  const { notes, loaded, identity } = opened;
  const pack = buildPack({ notes, loaded, caller: identity, work: { work: [], unread: null }, budget: Infinity, carried, ...(left === undefined ? {} : { local: left }) });
  return {
    rules: keyRules((await readMyRules(brain.root)).map((rule) => carried(rule, "AGENTS.md"))),
    memories: pack.memories.filter((memory) => memory.scope === "general"),
    layer: layerOf(brain, opened, carried, left),
  };
}

function withoutLocal({ notes, rule, local }: Awaited<ReturnType<typeof openWithRule>>): { notes: Note[]; rule: Rule } {
  const eligible = (note: Note): Note | null => {
    const kept = local.has(note.id) ? null : rule.eligible(note);
    return kept === null ? null : local.strip(kept);
  };
  return { notes: local.shared(notes), rule: { ...rule, eligible } };
}

function carriersFrom(brain: Brain, { notes, loaded, identity, leftOut, local }: Opened, carriesLocal = false): Carriers {
  const { eligible } = ruleFor(brain.root, notes, loaded, identity, false);
  const exclusions = contextFor(notes, loaded);
  const keptOut = notes.filter((note) => eligible(note) === null || !nothingRestricted(note, exclusions) || (!carriesLocal && local.has(note.id))).map((note) => note.path);
  const paths = notes.map((note) => note.path);
  const names = namesIn(brain.root);
  return { line: carriedText(brain.root, paths, [...keptOut, ...leftOut], names), lines: carriedLines(brain.root, paths, [...keptOut, ...leftOut], names) };
}

export function guardAnswers(brain: Brain): void {
  refuseInterruptedWrite(brain.root);
  guardPin(brain.root, () => installedProduct().version);
}

async function openBrainFor(brain: Brain, caller: AnswerCaller) {
  guardAnswers(brain);
  const { root, caller: identity } = caller === "the brain itself" ? { root: brain.root, caller: { ...NO_CALLER } } : await readCaller(caller.folder);
  const { notes, problems } = await scanNotes(brain.root);
  return { notes, local: localNotes(notes), loaded: requireSuppressions(brain.root), warnings: leftOutCounts(problems), leftOut: problems.map((problem) => problem.path), unread: problems.filter(({ code }) => code === "UNREADABLE" || code === "UNPARSEABLE"), root, identity };
}

async function openWithRule(brain: Brain, caller: AnswerCaller, historical: boolean) {
  const opened = await openBrainFor(brain, caller);
  const { notes, loaded, identity } = opened;
  const context = caller === "the brain itself" ? { repo: null, project: null, area: null } : await queryContext(caller.folder);
  return { ...opened, context, rule: ruleFor(brain.root, notes, loaded, identity, historical) };
}

interface Rule {
  eligible: (note: Note) => Note | null;
  viewWithheld: (view: Note) => WithheldView | null;
}

function ruleFor(root: string, notes: readonly Note[], loaded: Loaded, caller: RecallCaller, historical: boolean): Rule {
  const exclusions = contextFor(notes, loaded);
  const dependencies = viewDependencies(notes, (path) => existsSync(join(root, path)));
  const viewWithheld = (view: Note) => withheldView(view, dependencies, exclusions);
  let memories: ReadonlyMap<string, Note> | undefined;
  const eligible = (note: Note): Note | null => {
    if (isSessionDocument(note)) return null;
    switch (checkOf(note.type)) {
      case "never": return null;
      case "approval-and-reach": return (memories ??= shownMemories(notes, loaded, caller, historical)).get(note.id) ?? null;
      case "what-it-rests-on": return viewWithheld(note) === null ? note : null;
      case "exclusion": return answerNote(note, exclusions);
    }
  };
  return { eligible, viewWithheld };
}
