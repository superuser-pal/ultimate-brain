import { hostname } from "node:os";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { countsOf } from "./inputs-counts.ts";
import { Effects, isSettled } from "./inputs-effects.ts";
import { inputId, lastTouched, newLedgerId, type Blocker, type Closing, type DeferReason, type InputKind, type Ledger, type LedgerInput, type ListedFacts, type Question } from "./inputs-ledger.ts";
import type { FileName, ListedInput, ListedPlace } from "./inputs-places.ts";
import { compareCodePoints } from "./notes.ts";
import { lockIsLive, readLock } from "./run-log.ts";
import { formatTimestamp } from "./time.ts";

const GOING_MS = 3 * 3_600_000;

export function maxInputs(config: Record<string, unknown>): number {
  const settings = isRecord(config.settings) ? config.settings : {};
  const unattended = isRecord(settings.unattended) ? settings.unattended : {};
  return typeof unattended.max_inputs === "number" ? unattended.max_inputs : 10;
}

function publishes(config: Record<string, unknown>): boolean {
  return isRecord(config.settings) && config.settings.publish === "auto";
}

export type IsGoing = (ledger: Ledger) => boolean;

export async function goingNow(root: string, now: Date, host: string = hostname()): Promise<IsGoing> {
  const lock = await readLock(root);
  const live = lock !== null && lock.job === "catch-up" && lockIsLive(lock, now, host) ? lock.slot : null;
  return (ledger) => {
    if (ledger.logged) return false;
    if (ledger.slot !== null) return ledger.slot === live;
    return ledger.finished === null && now.getTime() - Date.parse(ledger.touched) < GOING_MS;
  };
}

export interface ListRequest {
  ledgers: readonly Ledger[];
  places: readonly ListedPlace[];
  effects: Effects;
  mode: Ledger["mode"];
  only: string[] | null;
  slot: string | null;
  snapshot: string | null;
  now: Date;
  going: IsGoing;
}

const sameOnly = (a: readonly string[] | null, b: readonly string[] | null): boolean => JSON.stringify(a) === JSON.stringify(b);

function resumable(request: ListRequest): Ledger | undefined {
  const last = lastTouched(request.ledgers, (ledger) => ledger.mode === request.mode && sameOnly(ledger.only, request.only));
  if (last === undefined || last.logged) return undefined;
  if (last.slot !== null && last.slot !== request.slot && request.going(last)) return undefined;
  const countedNothing = Object.values(countsOf(last)).every((count) => count === 0);
  return last.finished === null || (last.mode === "unattended" && !countedNothing) ? last : undefined;
}

function unfinishedElsewhere(id: string, ledgers: readonly Ledger[], effects: Effects): Ledger | undefined {
  const latest = lastTouched(ledgers, (ledger) => ledger.inputs[id] !== undefined);
  const input = latest?.inputs[id];
  return input !== undefined && !isSettled(input) && effects.written(input) !== null ? latest : undefined;
}

function mergeFiles(places: readonly ListedPlace[]): Map<string, ListedInput> {
  const merged = new Map<string, ListedInput>();
  for (const input of places.flatMap((place) => place.inputs)) {
    const id = inputId(input.key);
    const first = merged.get(id);
    merged.set(id, first === undefined ? input : { ...first, files: [...first.files, ...input.files] });
  }
  return merged;
}

const identity = ({ key, kind, place, at, before }: LedgerInput) => ({ key, kind, place, at, before });
const factsOf = ({ bare, fresh, original, digests }: LedgerInput): ListedFacts => ({ ...(bare && { bare }), ...(fresh && { fresh }), ...(original && { original }), ...(digests && { digests }) });
const withClosing = (input: LedgerInput, closing: Closing): LedgerInput => ({ ...identity(input), ...factsOf(input), ...closing });
const OPEN: Closing = { outcome: null };

function newInput(id: string, listed: ListedInput, others: readonly Ledger[], effects: Effects, now: string): LedgerInput {
  const elsewhere = unfinishedElsewhere(id, others, effects)?.inputs[id];
  const before = elsewhere === undefined ? effects.newest(listed.key) : elsewhere.before;
  const kind: InputKind = listed.kind === "request" && effects.newest(listed.key) !== null ? (elsewhere?.kind ?? "row") : listed.kind;
  return { key: listed.key, kind, place: listed.place, at: listed.at ?? now, before, ...listed.facts, outcome: null };
}

const isFile = (input: LedgerInput): boolean => input.kind === "file" || input.kind === "repo-file";

async function readAgain(input: LedgerInput, listed: ListedInput | undefined, ledger: Ledger, effects: Effects): Promise<LedgerInput> {
  const current = listed === undefined ? input : { ...identity(input), place: listed.place, at: listed.at ?? input.at, ...listed.facts, ...closingOf(input) };
  if (isSettled(current)) return await effects.holds(current, ledger) ? current : withClosing(current, OPEN);
  if (listed !== undefined) return withClosing(current, OPEN);
  if (ledger.places[input.place]?.state === "failed") return current;
  return withClosing(current, effects.written(current) === null ? { outcome: "gone" } : OPEN);
}

function closingOf({ outcome, source, notes, no_notes, proposal, code, reason }: Closing): Closing {
  return { outcome, ...(source !== undefined && { source }), ...(notes !== undefined && { notes }), ...(no_notes && { no_notes }), ...(proposal !== undefined && { proposal }), ...(code !== undefined && { code }), ...(reason !== undefined && { reason }) };
}

export interface Listing { ledger: Ledger; resumed: boolean; files: Map<string, FileName[]>; others: Ledger[] }

export async function listInputs(request: ListRequest): Promise<Listing> {
  const { effects, places } = request;
  const now = formatTimestamp(request.now);
  const earlier = resumable(request);
  const ledger: Ledger = {
    id: earlier?.id ?? newLedgerId(), mode: request.mode, only: request.only, slot: request.slot,
    attempts: [...(earlier?.attempts ?? []), now], touched: now, snapshot: request.snapshot,
    places: Object.fromEntries(places.map((place) => [place.name, place.state])),
    inputs: {}, steps_failed: [], finished: null, logged: false, counts: null,
  };
  const others = request.ledgers.filter((entry) => entry.id !== ledger.id);
  const listed = mergeFiles(places);
  for (const [id, input] of Object.entries(earlier?.inputs ?? {})) ledger.inputs[id] = await readAgain(input, listed.get(id), ledger, effects);
  for (const [id, input] of listed) ledger.inputs[id] ??= newInput(id, input, others, effects, now);
  for (const [id, input] of Object.entries(ledger.inputs)) {
    if (input.outcome === null && isFile(input) && input.before !== null) ledger.inputs[id] = withClosing(input, { outcome: "duplicate", source: input.before });
  }
  return { ledger, resumed: earlier !== undefined, files: new Map([...listed].map(([id, input]) => [id, input.files])), others };
}

export interface InputView {
  id: string;
  kind: InputKind;
  key: string;
  place: string;
  at: string;
  before: string | null;
  written?: { source: string; notes: number };
  busy?: true;
  files?: FileName[];
}

const pulledLast = (input: LedgerInput): number => (input.kind === "pulled" ? 1 : 0);

function inOrder(ledger: Ledger): Array<[string, LedgerInput]> {
  return Object.entries(ledger.inputs).sort(([a, left], [b, right]) => pulledLast(left) - pulledLast(right) || compareCodePoints(left.at, right.at) || compareCodePoints(a, b));
}

function viewOf(id: string, { kind, key, place, at, before }: LedgerInput, files: FileName[] | undefined): InputView {
  return { id, kind, key, place, at, before, ...(files !== undefined && files.length > 0 && { files }) };
}

export function openInputs(ledger: Ledger, effects: Effects, others: readonly Ledger[] = [], going: IsGoing = () => false, files: ReadonlyMap<string, FileName[]> = new Map()): InputView[] {
  return inOrder(ledger).filter(([, input]) => input.outcome === null).map(([id, input]) => {
    const written = effects.written(input);
    const busy = written !== null && others.some((other) => other.inputs[id] !== undefined && !isSettled(other.inputs[id]!) && going(other));
    return { ...viewOf(id, input, files.get(id)), ...(written !== null && { written }), ...(busy && { busy }) };
  });
}

export function closedInputs(ledger: Ledger, files: ReadonlyMap<string, FileName[]>): Array<InputView & Closing> {
  return inOrder(ledger).filter(([, input]) => input.outcome !== null).map(([id, input]) => ({ ...viewOf(id, input, files.get(id)), ...closingOf(input) }));
}

export type Wanted =
  | { outcome: "taken"; noNotes: boolean }
  | { outcome: "proposed"; proposal: string }
  | { outcome: "duplicate"; source: string }
  | { outcome: "dropped" | "empty" }
  | { outcome: "blocked"; code: Blocker; conflicted: ReadonlySet<string> | null }
  | { outcome: "deferred"; reason: DeferReason; code?: Question };

export interface CloseRequest { ledger: Ledger; effects: Effects; config: Record<string, unknown> }

function blockerMissing(input: LedgerInput, code: Blocker, conflicted: ReadonlySet<string> | null, { ledger, effects, config }: CloseRequest): string | null {
  if (code === "ROW_CONFLICTED") return conflicted?.has(input.key) ? null : "a conflict with this input's page in the plan given with --plan";
  if (code === "TOO_FRESH") return input.fresh ? null : "a page edited less than 2 minutes before it was read";
  if (code === "CHECKED_FROM_UNKNOWN") return input.original !== undefined && effects.originals(input.original) !== 1 ? null : "a checked row whose original isn't one source of the brain";
  return input.kind === "request" && ledger.mode === "unattended" && !publishes(config) ? null : "a request in an unattended run with settings.publish ask";
}

function deferralMissing(id: string, reason: DeferReason, code: Question | undefined, { ledger, config }: CloseRequest): string | null {
  if (code === "LEFT_BY_USER" && ledger.mode === "unattended") return "a user: nobody is there in an unattended run";
  if (reason !== "budget") return null;
  if (ledger.mode !== "unattended") return "an unattended run: a session has no budget";
  const { [id]: _self, ...rest } = ledger.inputs;
  const spent = countsOf({ ...ledger, inputs: rest }).inputs;
  return spent >= maxInputs(config) ? null : `a spent budget: ${spent} of ${maxInputs(config)} inputs are in`;
}

async function settle(id: string, input: LedgerInput, wanted: Wanted, request: CloseRequest): Promise<Closing | { missing: string }> {
  const { effects, ledger } = request;
  const when = (missing: string | null, closing: Closing) => (missing === null ? closing : { missing });
  switch (wanted.outcome) {
    case "taken": {
      const seen = effects.taken(input, wanted.noNotes);
      return "missing" in seen ? seen : { outcome: "taken", ...seen, ...(wanted.noNotes && { no_notes: true }) };
    }
    case "proposed": return when(effects.proposed(input, wanted.proposal, ledger), { outcome: "proposed", proposal: wanted.proposal });
    case "duplicate": return when(effects.duplicate(input, wanted.source), { outcome: "duplicate", source: wanted.source });
    case "dropped": return when(await effects.dropped(input), { outcome: "dropped" });
    case "empty": return when(input.kind === "row" && input.bare ? null : "a row with a blank or default Name and nothing in its properties, as listed", { outcome: "empty" });
    case "blocked": return when(blockerMissing(input, wanted.code, wanted.conflicted, request), { outcome: "blocked", code: wanted.code });
    case "deferred": return when(deferralMissing(id, wanted.reason, wanted.code, request), { outcome: "deferred", reason: wanted.reason, ...(wanted.code !== undefined && { code: wanted.code }) });
  }
}

export async function closeInputs(ids: readonly string[], wanted: Wanted, request: CloseRequest, now: Date): Promise<Ledger> {
  const inputs = { ...request.ledger.inputs };
  let changed = false;
  for (const id of ids) {
    const input = inputs[id];
    if (input === undefined) throw new BrainError("UNKNOWN_ID", `This run's ledger has no input ${id}`);
    const closing = await settle(id, input, wanted, request);
    if ("missing" in closing) throw new BrainError("INPUT_NOT_SETTLED", `${id} stays open: the program doesn't see ${closing.missing}`, { id, missing: closing.missing });
    if (JSON.stringify(closingOf(closing)) === JSON.stringify(closingOf(input))) continue;
    inputs[id] = withClosing(input, closingOf(closing));
    changed = true;
  }
  return changed ? { ...request.ledger, inputs, touched: formatTimestamp(now), finished: null, counts: null } : request.ledger;
}

export function restOf(ledger: Ledger, effects: Effects): string[] {
  return inOrder(ledger).filter(([, input]) => input.outcome === null && effects.written(input) === null).map(([id]) => id);
}

export async function reopenLostEffects(ledger: Ledger, effects: Effects): Promise<Ledger> {
  const inputs: Ledger["inputs"] = {};
  for (const [id, input] of Object.entries(ledger.inputs)) inputs[id] = await effects.holds(input, ledger) ? input : withClosing(input, OPEN);
  return { ...ledger, inputs };
}
