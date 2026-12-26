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

export interface HandedOver { input_hash: string; notes: string[]; checks: string[] }
export interface GivenNote { id: string; withheld?: true; type?: string; title?: string | null; cite?: string; date?: string; summary?: unknown; facts?: unknown; timeline?: unknown; timeline_left?: number; body?: string; cut?: number }
export interface GivenCheck { check: string; note?: string; notes: string[]; evidence: string[]; older: string[]; lines?: Array<{ id: string; lines: unknown }>; [key: string]: unknown }
export interface EvidenceReply { checks: GivenCheck[]; notes: GivenNote[]; left: number }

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
  const reply: EvidenceReply = { checks: [], notes: [], left: 0 };
  let used = 0;
  const waiting = checksToJudge(plan).filter(({ key }) => !listed.has(key));
  reply.left = waiting.length;
  for (const one of waiting) {
    const { near, older } = withinBound(one, plan.window.from, noteOf);
    const check: GivenCheck = {
      check: one.key, ...one.about, notes: one.members, evidence: near.map(({ id }) => id), older: older.map(({ id }) => id),
      ...linesOfCut(near, noteOf),
    };
    const notes = [...new Set([...one.members, ...check.evidence])].filter((id) => !given.has(id));
    for (const id of notes) {
      const size = JSON.stringify(noteOf(id)).length;
      if (used > 0 && used + size > REPLY_CHARS) return finished(plan, reply, given, listed);
      reply.notes.push(noteOf(id));
      given.add(id);
      used += size;
    }
    const size = JSON.stringify(check).length;
    if (used > 0 && used + size > REPLY_CHARS) return finished(plan, reply, given, listed);
    used += size;
    reply.checks.push(check);
    listed.add(one.key);
    reply.left -= 1;
  }
  return finished(plan, reply, given, listed);
}

const finished = (plan: PlanData, reply: EvidenceReply, given: ReadonlySet<string>, listed: ReadonlySet<string>) =>
  ({ reply, after: { input_hash: plan.input_hash, notes: [...given], checks: [...listed] } });

function withinBound({ evidence }: ToJudge, from: string, noteOf: (id: string) => GivenNote): { near: Named[]; older: Named[] } {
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

function linesOfCut(near: readonly Named[], noteOf: (id: string) => GivenNote): { lines?: Array<{ id: string; lines: unknown }> } {
  const lines = near.filter((note) => noteOf(note.id).cut !== undefined && (note.lines ?? []).length > 0).map(({ id, lines: named }) => ({ id, lines: named }));
  return lines.length === 0 ? {} : { lines };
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
    const evidence = named(cluster.evidence);
    const readable = (notes: Named[]) => new Map(notes.map(({ id }) => [id, wordsOf(read(id))] as const).filter((entry): entry is [string, string[]] => entry[1] !== null));
    const inEvidence = readable(evidence);
    const may = inEvidence.size > 0 ? inEvidence : readable(named(cluster.notes));
    if (may.size === 0) return;
    const pointer = `/judged/quotes/${key}`;
    const quote = judged.quotes?.[key];
    if (quote === undefined) { problems.push({ pointer, message: `is missing: give the words of one of its ${inEvidence.size > 0 ? "evidence " : ""}notes that this judgment rests on, { "note", "quote" }` }); return; }
    const words = may.get(quote.note);
    if (words === undefined) { problems.push({ pointer, message: `${quote.note} is none of the notes this check rests on: ${[...may.keys()].join(", ")}` }); return; }
    const said = plain(quote.quote);
    if (said.length < QUOTE_CHARS) problems.push({ pointer, message: `is under ${QUOTE_CHARS} characters: quote the passage` });
    else if (!words.some((text) => text.includes(said))) problems.push({ pointer, message: `isn't in ${quote.note} word for word: copy the passage as weekly evidence gave it` });
  });
  for (const key of Object.keys(judged.quotes ?? {})) if (!judged.clusters.includes(key)) problems.push({ pointer: `/judged/quotes/${key}`, message: "is for a check that isn't in judged.clusters" });
  return problems;
}
