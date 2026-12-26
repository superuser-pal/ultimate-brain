import type { InputProblem } from "./input.ts";
import type { ReadNote } from "./query.ts";
import type { Claim, Target } from "./weekly-corrections.ts";
import type { PlanData } from "./weekly-plan.ts";
import type { SelectInput } from "./weekly-select.ts";
import { staysEnglish } from "../text/language.ts";

export const BODY_CHARS = 4_000;
export const CHECK_CHARS = 16_000;
export const REPLY_CHARS = 26_000;
const TIMELINE_ENTRIES = 10;
const QUOTE_CHARS = 12;

export interface HandedOver { input_hash: string; notes: string[]; checks: string[]; partial?: { check: string; evidence: number } }
export interface GivenNote { id: string; withheld?: true; type?: string; title?: string | null; cite?: string; date?: string; summary?: unknown; facts?: unknown; timeline?: unknown; timeline_left?: number; body?: string; cut?: number; lines?: unknown; given?: true }
export interface GivenCheck { check: string; note?: string; notes: GivenNote[]; evidence: GivenNote[]; older: string[]; more?: number; [key: string]: unknown }
export interface EvidenceReply { rules?: readonly string[]; checks: GivenCheck[]; left: number }

export const RULES: readonly string[] = [
  staysEnglish("Read the check's target (notes), then each evidence note against it, and answer for every one: what it says that the target doesn't, or nothing new."),
  staysEnglish("Another value for a fact the target holds: a stale fact when the note says it changed, a contradiction when it doesn't say so."),
  staysEnglish("A lasting rule, a commitment or a constraint that the body of a project or an Area doesn't say: a promotion."),
  staysEnglish("A one-off action, a task, a status or a mere mention: no finding."),
];

interface Named { id: string; date?: string; created?: string; lines?: unknown[] }
interface ToJudge { key: string; about: Record<string, unknown>; members: string[]; evidence: Named[] }

const named = (value: unknown): Named[] => (Array.isArray(value) ? value : []).filter((entry): entry is Named => typeof entry?.id === "string");
export const correctionCheck = (claim: string, note: string): string => `${claim} ${note}`;

export function checksToJudge({ corrections, clusters, budget }: Pick<PlanData, "corrections" | "clusters" | "budget">): ToJudge[] {
  const targets = corrections.flatMap((claim) => claim.targets.filter((target) => target.pending === null).map((target) => ofTarget(claim, target)));
  return [...targets, ...clusters.map((cluster): ToJudge => {
    const { key, notes, evidence, ...about } = cluster;
    return { key, about, members: named(notes).map(({ id }) => id), evidence: named(evidence) };
  })].slice(0, budget.max_judged);
}

function ofTarget({ targets: _, open: _open, note: about, title, claim, ...said }: Claim, { note, title: _title, before_hash: _hash, pending: _pending, ...target }: Target): ToJudge {
  return { key: correctionCheck(claim, note), about: { claim, note, claim_note: about, claim_title: title, ...said, ...target }, members: [note], evidence: [] };
}

export function givenNote(note: ReadNote): GivenNote {
  if (note.status !== "ok") return { id: note.id, withheld: true };
  const { summary, facts, timeline } = note.frontmatter as Record<string, unknown>;
  const entries = Array.isArray(timeline) ? timeline : [];
  const body = note.body.trim();
  const whole = body.length <= BODY_CHARS;
  return {
    id: note.id, type: note.type, title: note.title, ...("cite" in note && note.cite !== undefined ? { cite: note.cite } : {}),
    ...(note.date === null ? {} : { date: note.date }),
    ...(summary === undefined ? {} : { summary }), ...(facts === undefined ? {} : { facts }),
    ...(entries.length === 0 ? {} : { timeline: entries.slice(-TIMELINE_ENTRIES) }),
    ...(entries.length > TIMELINE_ENTRIES ? { timeline_left: entries.length - TIMELINE_ENTRIES } : {}),
    body: whole ? body : body.slice(0, BODY_CHARS), ...(whole ? {} : { cut: body.length - BODY_CHARS }),
  };
}

export function handOver(plan: PlanData, before: HandedOver, read: (id: string) => ReadNote): { reply: EvidenceReply; after: HandedOver } {
  const given = new Set(before.notes);
  const listed = new Set(before.checks);
  const shown = new Map<string, GivenNote>();
  const noteOf = (id: string): GivenNote => shown.get(id) ?? shown.set(id, givenNote(read(id))).get(id)!;
  const waiting = checksToJudge(plan).filter(({ key }) => !listed.has(key));
  const first = before.checks.length === 0 && before.partial === undefined;
  const reply: EvidenceReply = { ...(first && waiting.length > 0 ? { rules: RULES } : {}), checks: [], left: waiting.length };
  const after = (partial?: HandedOver["partial"]): HandedOver => ({ input_hash: plan.input_hash, notes: [...given], checks: [...listed], ...(partial === undefined ? {} : { partial }) });
  let room = REPLY_CHARS - JSON.stringify(reply).length;
  for (const one of waiting) {
    const { near, older } = withinBound(one, plan.window.from, noteOf);
    const done = before.partial?.check === one.key ? before.partial.evidence : 0;
    const told = new Set(given);
    const show = (named: Named): GivenNote => {
      const note = noteOf(named.id);
      const again = told.has(named.id) && note.withheld === undefined;
      told.add(named.id);
      const lines = note.cut !== undefined && (named.lines ?? []).length > 0 ? { lines: named.lines } : {};
      return again ? { id: note.id, ...("title" in note ? { title: note.title } : {}), given: true, ...lines } : { ...note, ...lines };
    };
    const notes = one.members.map((id) => show({ id }));
    const evidence = near.slice(done).map(show);
    const check: GivenCheck = { check: one.key, ...one.about, notes, evidence, older: older.map(({ id }) => id) };
    const size = JSON.stringify(check).length;
    if (size > room && reply.checks.length > 0) break;
    if (size > room && evidence.length > 1) {
      check.evidence = fitting(evidence, room - JSON.stringify({ ...check, evidence: [] }).length);
      check.more = evidence.length - check.evidence.length;
    }
    for (const note of [...notes, ...check.evidence]) given.add(note.id);
    reply.checks.push(check);
    if (check.more) return { reply, after: after({ check: one.key, evidence: done + check.evidence.length }) };
    room -= size;
    listed.add(one.key);
    reply.left -= 1;
  }
  return { reply, after: after() };
}

function fitting(notes: readonly GivenNote[], room: number): GivenNote[] {
  let size = 0;
  const over = notes.findIndex((note) => (size += JSON.stringify(note).length + 1) > room);
  return notes.slice(0, over === -1 ? notes.length : Math.max(1, over));
}

function withinBound({ evidence }: Pick<ToJudge, "evidence">, from: string, noteOf: (id: string) => GivenNote): { near: Named[]; older: Named[] } {
  const inWindow = ({ date, created }: Named): boolean => [date, created].some((day) => day !== undefined && day >= from.slice(0, 10));
  const near: Named[] = [];
  const older: Named[] = [];
  let size = 0;
  for (const note of evidence) {
    const own = JSON.stringify(noteOf(note.id)).length;
    if (inWindow(note) || (older.length === 0 && size + own <= CHECK_CHARS)) { near.push(note); size += own; } else older.push(note);
  }
  return { near, older };
}

const plain = (text: string): string => text.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
const textsOf = (value: unknown): string[] =>
  typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(textsOf) : value !== null && typeof value === "object" ? Object.values(value).flatMap(textsOf) : [];

function wordsOf(note: ReadNote): string[] | null {
  if (note.status !== "ok") return null;
  const { summary, facts, timeline } = note.frontmatter as Record<string, unknown>;
  const entries = [facts, ...(Array.isArray(timeline) ? timeline : [])].filter((entry) => entry !== undefined).map((entry) => JSON.stringify(entry));
  const texts = [...textsOf([summary, facts, timeline, note.body]), ...entries].map(plain).filter((text) => text.length >= QUOTE_CHARS);
  return texts.length === 0 ? null : texts;
}

export function evidenceProblems({ plan, judged }: SelectInput, handed: HandedOver | null, read: (id: string) => ReadNote): InputProblem[] {
  const listed = new Set(handed?.input_hash === plan.input_hash ? handed.checks : []);
  const problems: InputProblem[] = [];
  const again = staysEnglish("run brain weekly evidence until left is 0, judge from what it gives, and select again");
  judged.corrections.forEach(({ claim, note }, index) => {
    if (!listed.has(correctionCheck(claim, note))) problems.push({ pointer: `/judged/corrections/${index}`, message: `${note} was judged for ${claim} without its text: ${again}` });
  });
  const clusters = new Map(plan.clusters.map((cluster) => [cluster.key, cluster]));
  judged.clusters.forEach((key, index) => {
    const cluster = clusters.get(key);
    if (cluster === undefined) return;
    if (!listed.has(key)) { problems.push({ pointer: `/judged/clusters/${index}`, message: `${key} was judged without its evidence: ${again}` }); return; }
    problems.push(...quoteProblems(cluster, judged.quotes?.[key], read), ...answerProblems(cluster, judged.answers?.[key] ?? {}, plan.window.from, read));
  });
  for (const part of ["quotes", "answers"] as const) {
    for (const key of Object.keys(judged[part] ?? {})) if (!judged.clusters.includes(key)) problems.push({ pointer: `/judged/${part}/${key}`, message: "is for a check that isn't in judged.clusters" });
  }
  return problems;
}

type Cluster = PlanData["clusters"][number];

function quoteProblems(cluster: Cluster, quote: { note: string; quote: string } | undefined, read: (id: string) => ReadNote): InputProblem[] {
  const readable = (notes: Named[]) => new Map(notes.map(({ id }) => [id, wordsOf(read(id))] as const).filter((entry): entry is [string, string[]] => entry[1] !== null));
  const inEvidence = readable(named(cluster.evidence));
  const may = inEvidence.size > 0 ? inEvidence : readable(named(cluster.notes));
  if (may.size === 0) return [];
  const problem = (message: string): InputProblem[] => [{ pointer: `/judged/quotes/${cluster.key}`, message }];
  if (quote === undefined) return problem(`is missing: give the words of one of its ${inEvidence.size > 0 ? "evidence " : ""}notes that this judgment rests on, { "note", "quote" }`);
  const words = may.get(quote.note);
  if (words === undefined) return problem(`${quote.note} is none of the notes this check rests on: ${[...may.keys()].join(", ")}`);
  const said = plain(quote.quote);
  if (said.length < QUOTE_CHARS) return problem(`is under ${QUOTE_CHARS} characters: quote the passage`);
  return words.some((text) => text.includes(said)) ? [] : problem(`isn't in ${quote.note} word for word: copy the passage as weekly evidence gave it`);
}

function answerProblems(cluster: Cluster, answers: Record<string, string>, from: string, read: (id: string) => ReadNote): InputProblem[] {
  const evidence = named(cluster.evidence);
  const pointer = `/judged/answers/${cluster.key}`;
  const strange = Object.keys(answers).filter((id) => !evidence.some((note) => note.id === id));
  const problems = strange.length === 0 ? [] : [{ pointer, message: `${strange.join(", ")} is none of the check's evidence notes` }];
  if (cluster.signal !== "overtaken") return problems;
  const noteOf = (id: string): GivenNote => givenNote(read(id));
  const missing = withinBound({ evidence }, from, noteOf).near.filter(({ id }) => answers[id] === undefined && noteOf(id).withheld === undefined).map(({ id }) => id);
  return missing.length === 0 ? problems : [...problems, { pointer, message: `is missing for ${missing.join(", ")}: say in a few words what each note says that the target doesn't, or "nothing new"` }];
}
