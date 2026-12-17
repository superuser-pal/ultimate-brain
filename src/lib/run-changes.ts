import { BrainError } from "./errors.ts";
import { failedPlaces } from "./inputs-counts.ts";
import { ledgerFileReadable, readLedgers, type Ledger, type LedgerInput } from "./inputs-ledger.ts";
import { allLogLines } from "./runs.ts";
import { isNotePath, parseNote, scanNotes, type Note } from "./notes.ts";
import { readRunLog, type Run } from "./run-log.ts";
import { JOB_NAMES, type Job } from "./schedule.ts";
import { checkOf } from "./searchable.ts";
import { answerNote, contextFor, loadSuppressions, titleWithheld } from "./suppressions.ts";
import { git } from "./upgrade-git.ts";

export type Shown = "whole" | "withheld" | "id" | "gone";
export type Undo = "remove" | "restore" | "cleanup" | "changed-since";

export interface ChangedNote {
  id: string;
  type: string;
  change: "created" | "changed" | "removed";
  title: string | null;
  path: string | null;
  shown: Shown;
  undo: Undo;
  before: string | null;
  proposal?: string;
}

export interface WrittenPage { id: string | null; type: string | null; page: string | null; what: "note" | "minutes" | "meeting-row" }
export interface LeftInput { id: string; kind: string; place: string; state: "open" | "left" | "skipped" | "failed"; reason: string | null }

export interface RunChanges {
  run: Record<string, unknown> | null;
  git: "read" | "unreadable" | null;
  ledger: "found" | "not-kept" | "unreadable" | "none" | null;
  commits: string[] | null;
  notes: ChangedNote[] | null;
  pages: WrittenPage[];
  questions: { id: string; status: string }[] | null;
  left: LeftInput[] | null;
  failed_places: string[] | null;
}

const RUN_KEYS = ["id", "job", "slot", "started", "ended", "outcome", "reason", "nothing", "open", "places"] as const;
const SHOWN_WHOLE_NEVER = new Set(["source"]);
const CLEANUP_TRAILER = /^Cleanup: (prp-[0-9a-z]{8})$/m;

interface Commit { sha: string; time: number; parent: string | null }
interface Touch { first: Commit; last: Commit; firstStatus: string; lastStatus: string; cleanup: string | null }

export async function findRun(root: string, wanted: string): Promise<{ job: Job; run: Run } | null> {
  const all: { job: Job; run: Run }[] = [];
  for (const job of JOB_NAMES) for (const run of (await readRunLog(root, job)).runs) all.push({ job, run });
  if (wanted !== "last") {
    const found = all.find((entry) => entry.run.id === wanted);
    if (found === undefined) throw new BrainError("UNKNOWN_ID", `No scheduled run ${wanted} is recorded on this computer`);
    return found;
  }
  return all.filter((entry) => entry.run.outcome !== "paused").reduce<{ job: Job; run: Run } | null>((latest, entry) => (latest === null || entry.run.started > latest.run.started ? entry : latest), null);
}

export async function runChanges(root: string, wanted: string, now: Date): Promise<{ changes: RunChanges; unreadable: boolean }> {
  const found = await findRun(root, wanted);
  if (found === null) return { changes: { run: null, git: null, ledger: null, commits: [], notes: [], pages: [], questions: [], left: [], failed_places: [] }, unreadable: false };
  const { job, run } = found;
  const from = Date.parse(run.started);
  const to = run.ended === null ? now.getTime() : Date.parse(run.ended);
  const inWindow = (time: number) => time >= from && time <= to;
  const shown: Record<string, unknown> = { job };
  const record = run as unknown as Record<string, unknown>;
  for (const key of RUN_KEYS) if (key !== "job" && record[key] !== undefined) shown[key] = record[key];

  const logPages = (await allLogLines(root))
    .filter((line) => (line.op === "minutes-written" || line.op === "meeting-file") && typeof line.pairs.page === "string" && inWindow(Date.parse(line.timestamp)))
    .map((line): WrittenPage => ({ id: null, type: null, page: line.pairs.page!, what: line.op === "minutes-written" ? "minutes" : "meeting-row" }));
  const ledgerPart = await ledgerOf(root, job, run, inWindow);
  const history = await readHistory(root, inWindow);
  if (history === null) {
    return { changes: { run: shown, git: "unreadable", ledger: ledgerPart.ledger, commits: null, notes: null, pages: logPages, questions: null, left: ledgerPart.left, failed_places: ledgerPart.failed_places }, unreadable: true };
  }
  const { notes, pages, questions } = await describe(root, history, inWindow);
  return {
    changes: { run: shown, git: "read", ledger: ledgerPart.ledger, commits: history.commits.map((commit) => commit.sha), notes, pages: [...pages, ...logPages], questions, left: ledgerPart.left, failed_places: ledgerPart.failed_places },
    unreadable: false,
  };
}

async function ledgerOf(root: string, job: Job, run: Run, inWindow: (time: number) => boolean): Promise<Pick<RunChanges, "ledger" | "left" | "failed_places">> {
  if (job !== "catch-up") return { ledger: "none", left: null, failed_places: null };
  const file = await readLedgers(root);
  if (!ledgerFileReadable(file.raw)) return { ledger: "unreadable", left: null, failed_places: null };
  const ledger = file.ledgers.filter((entry) => entry.slot === run.slot && entry.attempts.some((attempt) => inWindow(Date.parse(attempt)))).at(-1);
  if (ledger === undefined) return { ledger: "not-kept", left: null, failed_places: null };
  return { ledger: "found", left: leftOf(ledger), failed_places: failedPlaces(ledger) };
}

function leftOf(ledger: Ledger): LeftInput[] {
  const left: LeftInput[] = [];
  for (const [id, input] of Object.entries(ledger.inputs).sort(([a], [b]) => a.localeCompare(b))) {
    const state = stateOf(input);
    if (state === null) continue;
    left.push({ id, kind: input.kind, place: input.place, state, reason: input.outcome === null ? null : input.code ?? input.reason ?? null });
  }
  return left;
}

function stateOf(input: LedgerInput): LeftInput["state"] | null {
  if (input.outcome === null) return "open";
  if (input.kind === "request") return null;
  if (input.outcome === "blocked") return "skipped";
  if (input.outcome !== "deferred") return null;
  if (input.reason === "budget") return "left";
  if (input.reason === "question" || (input.reason === "unreadable" && input.kind === "file")) return "skipped";
  return "failed";
}

interface History {
  commits: Commit[];
  touches: Map<string, Touch>;
  after: Set<string>;
}

async function readText(root: string, args: readonly string[]): Promise<string | null> {
  try {
    return (await git(root, ["--no-optional-locks", ...args])).stdout.toString("utf8");
  } catch {
    return null;
  }
}

async function readHistory(root: string, inWindow: (time: number) => boolean): Promise<History | null> {
  const inside = await readText(root, ["rev-parse", "--is-inside-work-tree"]);
  if (inside === null || inside.trim() !== "true") return null;
  const head = await readText(root, ["rev-parse", "--verify", "--quiet", "HEAD"]);
  const commits: Commit[] = [];
  const later: Commit[] = [];
  if (head !== null && head.trim() !== "") {
    const log = await readText(root, ["log", "--format=%H %ct %P", "HEAD"]);
    if (log === null) return null;
    let seenRun = false;
    for (const line of log.split("\n").filter(Boolean)) {
      const [sha, seconds, parent] = line.split(" ");
      const commit = { sha: sha!, time: Number(seconds) * 1000, parent: parent ?? null };
      if (inWindow(commit.time)) {
        commits.push(commit);
        seenRun = true;
      } else if (!seenRun) later.push(commit);
    }
    commits.reverse();
  }
  const touches = new Map<string, Touch>();
  for (const commit of commits) {
    const message = await readText(root, ["show", "-s", "--format=%B", commit.sha]);
    const changed = await readText(root, ["diff-tree", "--no-commit-id", "-r", "--root", "--no-renames", "--name-status", "-z", commit.sha]);
    if (message === null || changed === null) return null;
    const cleanup = CLEANUP_TRAILER.exec(message)?.[1] ?? null;
    const parts = changed.split("\0").filter((part) => part !== "");
    for (let index = 0; index + 1 < parts.length; index += 2) {
      const status = parts[index]!.charAt(0);
      const path = parts[index + 1]!;
      if (!isNotePath(path)) continue;
      const touch = touches.get(path);
      if (touch === undefined) touches.set(path, { first: commit, last: commit, firstStatus: status, lastStatus: status, cleanup });
      else touches.set(path, { ...touch, last: commit, lastStatus: status, cleanup: touch.cleanup ?? cleanup });
    }
  }
  const after = new Set<string>();
  for (const commit of later) {
    const changed = await readText(root, ["diff-tree", "--no-commit-id", "-r", "--root", "--no-renames", "--name-only", "-z", commit.sha]);
    if (changed === null) return null;
    for (const path of changed.split("\0")) if (path !== "") after.add(path);
  }
  const status = await readText(root, ["status", "--porcelain", "--no-renames", "-uall", "-z"]);
  if (status === null) return null;
  for (const entry of status.split("\0")) if (entry.length > 3) after.add(entry.slice(3));
  return { commits, touches, after };
}

async function noteAt(root: string, commit: string, path: string): Promise<Note | null> {
  const text = await readText(root, ["show", `${commit}:${path}`]);
  if (text === null) return null;
  const parsed = parseNote(path, text);
  return "code" in parsed ? null : parsed;
}

function timeOf(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  return typeof value === "string" ? Date.parse(value) : Number.NaN;
}

async function describe(root: string, history: History, inWindow: (time: number) => boolean): Promise<{ notes: ChangedNote[]; pages: WrittenPage[]; questions: { id: string; status: string }[] }> {
  const { notes: current } = await scanNotes(root);
  const loaded = loadSuppressions(root);
  const context = contextFor(current, loaded);
  const byId = new Map(current.map((note) => [note.id, note]));
  const notes: ChangedNote[] = [];
  const pages: WrittenPage[] = [];
  const questions: { id: string; status: string }[] = [];
  for (const [path, touch] of history.touches) {
    const created = touch.firstStatus === "A";
    const removed = touch.lastStatus === "D";
    if (created && removed) continue;
    const version = removed ? (touch.last.parent === null ? null : await noteAt(root, touch.last.parent, path)) : await noteAt(root, touch.last.sha, path);
    if (version === null) continue;
    const now = byId.get(version.id);
    if (path.startsWith("_proposals/")) {
      if (created) questions.push({ id: version.id, status: now === undefined ? "removed" : String(now.attributes.status ?? "pending") });
      continue;
    }
    const view = shownAs(now, loaded.problems.length > 0, context);
    const changedSince = history.after.has(path);
    const undo: Undo = changedSince ? "changed-since" : touch.cleanup !== null ? "cleanup" : created ? "remove" : "restore";
    notes.push({
      id: version.id, type: version.type, change: created ? "created" : removed ? "removed" : "changed",
      title: view.title, path: view.shown === "whole" ? now!.path : null, shown: view.shown, undo,
      before: created ? null : touch.first.parent,
      ...(undo === "cleanup" ? { proposal: touch.cleanup! } : {}),
    });
    if (!removed && typeof version.attributes.notion === "string" && inWindow(timeOf(version.attributes.last_synced))) {
      pages.push({ id: version.id, type: version.type, page: view.shown === "withheld" ? null : version.attributes.notion, what: "note" });
    }
  }
  const order = (a: { type: string | null; id: string | null }, b: { type: string | null; id: string | null }) => `${a.type} ${a.id}`.localeCompare(`${b.type} ${b.id}`);
  notes.sort(order);
  pages.sort(order);
  questions.sort((a, b) => a.id.localeCompare(b.id));
  return { notes, pages, questions };
}

function shownAs(note: Note | undefined, failClosed: boolean, context: ReturnType<typeof contextFor>): { shown: Shown; title: string | null } {
  if (note === undefined) return { shown: "gone", title: null };
  if (checkOf(note.type) !== "exclusion" || SHOWN_WHOLE_NEVER.has(note.type)) return { shown: "id", title: null };
  if (failClosed) return { shown: "withheld", title: null };
  const kept = answerNote(note, context);
  if (kept === null || titleWithheld(kept) || typeof kept.attributes.title !== "string") return { shown: "withheld", title: null };
  return { shown: "whole", title: kept.attributes.title };
}

const JOB_WORDS: Record<string, string> = { "catch-up": "catch-up", "weekly-review": "weekly review" };
const UNDO_WORDS: Record<Undo, string> = {
  remove: "can be removed: the run made it",
  restore: "can be put back as it was before the run",
  cleanup: "brain cleanup undo",
  "changed-since": "changed after the run: look at it in a session",
};

function noteWords(note: { type: string | null; id: string | null; title?: string | null; shown?: Shown }): string {
  const title = note.title === null || note.title === undefined ? "" : ` "${note.title}"`;
  return `${note.type} ${note.id}${title}${note.shown === "withheld" ? ", title withheld" : ""}`;
}

export function runChangesLines(changes: RunChanges): string[] {
  const run = changes.run;
  if (run === null) return ["No scheduled run is recorded on this computer yet."];
  const reason = typeof run.reason === "string" ? ` (${run.reason})` : "";
  const lines = [`The ${JOB_WORDS[String(run.job)] ?? String(run.job)} for ${String(run.slot).slice(0, 16).replace("T", " ")} (${String(run.id)}): ${String(run.outcome)}${reason}.`];
  if (changes.git === "unreadable") lines.push("Git couldn't be read, so what the run committed isn't known.");
  const section = (heading: string, items: string[]) => { if (items.length > 0) lines.push(`${heading}:`, ...items.map((item) => `  - ${item}`)); };
  const notes = changes.notes ?? [];
  section("Notes changed", notes.map((note) => `${note.change} ${noteWords(note)}`));
  section("Notion pages written", changes.pages.map((page) => page.what === "note" ? `${noteWords({ ...page, shown: page.page === null ? "withheld" : "id" })}${page.page === null ? "" : `: ${page.page}`}` : `${page.what === "minutes" ? "minutes on" : "meeting row"} ${page.page}`));
  section("Questions left", (changes.questions ?? []).map((question) => `proposal ${question.id}: ${question.status}`));
  section("Not taken in", (changes.left ?? []).map((input) => `${input.kind} ${input.id} from ${input.place}: ${input.state}${input.reason === null ? "" : ` (${input.reason})`}`).concat((changes.failed_places ?? []).map((place) => `${place}: couldn't be read`)));
  section("To undo", notes.map((note) => `${note.type} ${note.id}: ${note.undo === "cleanup" ? `${UNDO_WORDS.cleanup} ${note.proposal}` : UNDO_WORDS[note.undo]}`).concat(changes.pages.length > 0 ? ["Notion pages: the brain doesn't undo them; Notion keeps each page's history"] : []));
  const nothing = notes.length === 0 && changes.pages.length === 0 && (changes.questions ?? []).length === 0 && (changes.left ?? []).length === 0 && (changes.failed_places ?? []).length === 0;
  if (nothing && changes.git === "read") lines.push("It changed nothing.");
  return lines;
}
