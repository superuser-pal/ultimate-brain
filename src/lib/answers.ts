import { existsSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { join } from "node:path";

import type { Brain } from "./brain.ts";
import { carriedText, namesIn, type CarriedText } from "./carried-text.ts";
import type { Warning } from "./command.ts";
import { refuseInterruptedWrite } from "./journal.ts";
import { selectKeyLayer, type KeyLayer } from "./key-layer.ts";
import { readMyRules } from "./my-rules.ts";
import { scanNotes, type Note } from "./notes.ts";
import { queryContext, queryTerms, readNotes, searchCandidates, type QueryCandidate, type QueryContext, type QueryType, type ReadNote, type Unresolved } from "./query.ts";
import { buildPack, listMemories, readCaller, readWork, searchMemories, shownMemories, trackLists, type ListedMemory, type Pack, type RecallCaller, type Search, type TrackList } from "./recall.ts";
import { leftOutCounts } from "./scan-warnings.ts";
import { guardPin } from "./skills-pin.ts";
import { installedProduct } from "./skills.ts";
import { styleLines } from "./style.ts";
import { answerNote, contextFor, nothingRestricted, requireSuppressions, viewDependencies, withheldView, type Loaded, type WithheldView } from "./suppressions.ts";

export { countDeliveries } from "./memory-deliveries.ts";

export const RULES_BLOCK_LINE = "The brain's own rules, in AGENTS.md between its rules markers; an upgrade changes them, you don't.";

export interface AnswerCaller { folder: string }
export interface Answer<Data> { data: Data; warnings: Warning[] }

export interface Candidates { query: string; tokens: string[]; context: QueryContext; candidates: QueryCandidate[]; unresolved?: Unresolved }
export interface Read { context: QueryContext; notes: ReadNote[] }
export interface Reach {
  caller: RecallCaller & { brain: boolean };
  style: string[];
  rules_block: string;
  rules: string[];
  rules_apply_here: boolean;
  memories: ListedMemory[];
  track: TrackList[];
}

export async function findCandidates(brain: Brain, caller: AnswerCaller, args: { question: string; types: ReadonlySet<QueryType>; limit: number }): Promise<Answer<Candidates>> {
  const { notes, warnings, context, rule } = await openWithRule(brain, caller, false);
  const tokens = queryTerms(args.question);
  const found = searchCandidates(notes, tokens, args.types, context, rule.eligible);
  return {
    data: { query: args.question, tokens, context, candidates: found.candidates.slice(0, args.limit), ...(found.unresolved === null ? {} : { unresolved: found.unresolved }) },
    warnings,
  };
}

export async function readInFull(brain: Brain, caller: AnswerCaller, args: { ids: readonly string[]; historical: boolean }): Promise<Answer<Read>> {
  const { notes, warnings, context, rule } = await openWithRule(brain, caller, args.historical);
  return { data: { context, notes: readNotes(notes, args.ids, rule.eligible, rule.viewWithheld) }, warnings };
}

export async function openingPack(brain: Brain, caller: AnswerCaller, args: { budget: number; task?: string; toCarry?: boolean }): Promise<Answer<Pack>> {
  const opened = await openBrainFor(brain, caller);
  const { notes, loaded, warnings, root, identity } = opened;
  const work = await readWork(root, notes, brain.config);
  return { data: buildPack({ notes, loaded, caller: identity, work, budget: args.budget, ...(args.task === undefined ? {} : { task: args.task }), ...(args.toCarry === true ? { carried: carriedFrom(brain, opened) } : {}) }), warnings };
}

export async function findMemories(brain: Brain, caller: AnswerCaller, args: { query: string; limit: number; includeSuperseded: boolean }): Promise<Answer<Search>> {
  const { notes, loaded, warnings, identity } = await openBrainFor(brain, caller);
  return { data: searchMemories(notes, loaded, identity, args.query, args.limit, args.includeSuperseded), warnings };
}

export async function listReach(brain: Brain, caller: AnswerCaller, args: { toCarry?: boolean } = {}): Promise<Answer<Reach>> {
  const opened = await openBrainFor(brain, caller);
  const { notes, loaded, warnings, root, identity } = opened;
  const rules = await readMyRules(brain.root);
  const carried = args.toCarry === true ? carriedFrom(brain, opened) : null;
  const inBrain = (await realpath(root)) === (await realpath(brain.root));
  return {
    data: {
      caller: { ...identity, brain: inBrain },
      style: styleLines(brain.config),
      rules_block: RULES_BLOCK_LINE,
      rules: carried === null ? rules : rules.map((rule) => carried(rule, "AGENTS.md")),
      rules_apply_here: inBrain,
      memories: listMemories(notes, loaded, identity),
      track: trackLists(notes, loaded, identity, inBrain),
    },
    warnings,
  };
}

export async function keyLayer(brain: Brain, caller: AnswerCaller): Promise<Answer<KeyLayer>> {
  const opened = await openBrainFor(brain, caller);
  const { notes, loaded, warnings } = opened;
  const exclusions = contextFor(notes, loaded);
  return { data: selectKeyLayer(notes, (note) => nothingRestricted(note, exclusions), brain.config, carriedFrom(brain, opened)), warnings };
}

function carriedFrom(brain: Brain, { notes, loaded, identity, unread }: Awaited<ReturnType<typeof openBrainFor>>): CarriedText {
  const { eligible } = ruleFor(brain.root, notes, loaded, identity, false);
  const exclusions = contextFor(notes, loaded);
  const keptOut = notes.filter((note) => eligible(note) === null || !nothingRestricted(note, exclusions)).map((note) => note.path);
  return carriedText(brain.root, notes.map((note) => note.path), [...keptOut, ...unread], namesIn(brain.root));
}

function guard(brain: Brain): void {
  refuseInterruptedWrite(brain.root);
  guardPin(brain.root, () => installedProduct().version);
}

async function openBrainFor(brain: Brain, caller: AnswerCaller) {
  guard(brain);
  const { root, caller: identity } = await readCaller(caller.folder);
  const { notes, problems } = await scanNotes(brain.root);
  return { notes, loaded: requireSuppressions(brain.root), warnings: leftOutCounts(problems), unread: problems.map((problem) => problem.path), root, identity };
}

async function openWithRule(brain: Brain, caller: AnswerCaller, historical: boolean) {
  const { notes, loaded, warnings, identity } = await openBrainFor(brain, caller);
  const context = await queryContext(caller.folder);
  return { notes, warnings, context, rule: ruleFor(brain.root, notes, loaded, identity, historical) };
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
    switch (note.type) {
      case "proposal": return null;
      case "memory": return (memories ??= shownMemories(notes, loaded, caller, historical)).get(note.id) ?? null;
      case "view": return viewWithheld(note) === null ? note : null;
      default: return answerNote(note, exclusions);
    }
  };
  return { eligible, viewWithheld };
}
