import { findCandidates, keyLayer, readInFull, type FoundNote } from "../lib/answers.ts";
import type { Brain } from "../lib/brain.ts";
import type { KeyArea, KeyPerson, KeyProject } from "../lib/key-layer.ts";
import type { ScanKind } from "../lib/private-scan.ts";
import { SERVER_TYPES, type ReadNote } from "../lib/query.ts";
import { MOST_SECTIONS, partAt, startsOf, textOfSections, wordsIn } from "./parts.ts";
import { digestOf, placeIn, requireSame, spell } from "./places.ts";
import { Refusal } from "./refusals.ts";
import type { Scan } from "./scan.ts";
import { CONTINUE_FROM, type Arguments } from "./tools.ts";

export type Reply = Record<string, unknown>;
interface LeftOut { note_id: string; kinds: ScanKind[] }
interface Listed { reply: Reply; scanned: unknown }

const SEARCH_PAGE = 10;
const WORK_PAGE = 20;
const CALLER = "the brain itself";
const ASK_A_SESSION = "Ask in a brain session.";

export async function searchBrain(brain: Brain, args: Arguments, scan: Scan): Promise<Reply> {
  const place = args[CONTINUE_FROM] === undefined ? null : placeIn(args[CONTINUE_FROM] as string, "search_brain", true);
  const question = place?.question ?? args.question as string;
  const { data, unread } = await findCandidates(brain, CALLER, { question, types: SERVER_TYPES, limit: Infinity, toCarry: true });
  const found = data.candidates.map(foundNote);
  const subjects = (data.unresolved?.subjects ?? []).map(({ id, title, cite }): Reply => kept({ note_id: id, title, cite }));
  const digest = digestOf([found, subjects]);
  requireSame(place, digest, "search_brain");
  const page = safePage(found, place?.at ?? 0, SEARCH_PAGE, scan);
  const unsafe = place === null ? hitsOf(subjects, scan) : [];
  const couldMean = place === null ? subjects.filter((subject) => !unsafe.some(({ note_id: id }) => id === subject.note_id)) : [];
  const leftOut = [...page.leftOut, ...unsafe.filter(({ note_id: id }) => !page.leftOut.some((entry) => entry.note_id === id))];
  return {
    ...listing(page.notes, leftOut, unread),
    ...some("could_mean", couldMean),
    ...nextPage("search_brain", page.end, found.length, { digest, question }),
  };
}

export async function listCurrentWork(brain: Brain, args: Arguments, scan: Scan): Promise<Reply> {
  const place = args[CONTINUE_FROM] === undefined ? null : placeIn(args[CONTINUE_FROM] as string, "list_current_work", false);
  const { data, unread } = await keyLayer(brain, CALLER);
  const work = [
    ...data.areas.map(({ id, title }): Reply => ({ note_id: id, kind: "area", title })),
    ...data.projects.map((project): Reply => kept({ note_id: project.id, kind: "project", title: project.title, ...standing(project) })),
  ].map((reply): Listed => ({ reply, scanned: reply }));
  const digest = digestOf(work);
  requireSame(place, digest, "list_current_work");
  const page = safePage(work, place?.at ?? 0, WORK_PAGE, scan);
  return { ...listing(page.notes, page.leftOut, unread), ...nextPage("list_current_work", page.end, work.length, { digest, question: null }) };
}

export async function getCurrentState(brain: Brain, args: Arguments, scan: Scan): Promise<Reply> {
  const id = args.note_id as string;
  const { data, unread } = await keyLayer(brain, CALLER);
  const area = data.areas.find((item) => item.id === id);
  const project = data.projects.find((item) => item.id === id);
  const found = area ?? project;
  if (found === undefined) {
    await readOne(brain, id, false);
    throw new Refusal("NOT_CURRENT", "This note isn't an Area or an active project of the user's current work, so it has no current state.", "Call read_note with the same note_id.");
  }
  const reply = kept({
    note_id: id, kind: area === undefined ? "project" : "area", title: found.title, summary: found.summary,
    ...(project === undefined ? {} : { ...standing(project), ...some("facts", project.facts.map(({ key, value }) => ({ name: key, value: typeof value === "string" ? value : value.title }))) }),
    ...recent(found),
    ...some("people", data.people.filter((person) => person.projects.some((item) => item.id === id)).map(personOf)),
  });
  refuseUnsafe(reply, id, scan);
  return { ...reply, ...unreadFiles(unread) };
}

export async function readNote(brain: Brain, args: Arguments, scan: Scan): Promise<Reply> {
  const id = args.note_id as string;
  const historical = args.historical === true;
  const place = args[CONTINUE_FROM] === undefined ? null : placeIn(args[CONTINUE_FROM] as string, "read_note", false);
  const { note, unread } = await readOne(brain, id, historical);
  const { sections, ...carried } = note.carried!;
  const whole = textOfSections(sections);
  const named = kept({
    note_id: id, kind: note.type, title: note.cite === undefined ? carried.title : null, cite: note.cite,
    lifecycle: note.lifecycle, date: note.date, assessment: note.assessment, superseded_by: note.superseded_by, historical: note.historical,
    confidence: carried.confidence, stance: carried.stance, source_kind: carried.source_kind, captured: carried.captured,
    partly_withheld: note.restricted ? true : null,
  });
  const freshness = note.report_freshness === undefined ? {} : { report_freshness: note.report_freshness };
  const first = kept({
    summary: note.cite === undefined ? carried.summary : null, ...some("supersedes", carried.supersedes), ...some("facts", carried.facts),
    status: carried.status, priority: carried.priority, ends: carried.ends, area: carried.area, goal: carried.goal,
  });
  const starts = startsOf(sections);
  const digest = digestOf([named, first, freshness, starts, whole]);
  requireSame(place, digest, "read_note");
  const at = place?.at ?? 0;
  const part = partAt(whole, at);
  const more = wordsIn(whole.slice(part.end));
  const cut = part.end < whole.length && more > 0;
  const listed = at === 0 && cut
    ? starts.slice(0, MOST_SECTIONS).map((section) => kept({ heading: section.heading, words: section.words, [CONTINUE_FROM]: spell({ at: section.at, digest, question: null }) }))
    : [];
  const reply = { ...named, ...(at === 0 ? { ...first, ...freshness } : {}), text: part.text, ...some("sections", listed) };
  refuseUnsafe([reply, part.wholeLines], id, scan);
  return {
    ...reply,
    ...(cut ? { more, next: { tool: "read_note", arguments: { note_id: id, ...(historical ? { historical } : {}), [CONTINUE_FROM]: spell({ at: part.end, digest, question: null }) } } } : {}),
    ...unreadFiles(unread),
  };
}

type Readable = Extract<ReadNote, { status: "ok" }>;

const isReport = (note: Readable): boolean => note.type === "view" && note.frontmatter.view_kind === "report";

async function readOne(brain: Brain, id: string, historical: boolean) {
  const { data, unread } = await readInFull(brain, CALLER, { ids: [id], historical, toCarry: true });
  const note = data.notes[0]!;
  if (note.status === "withheld" && note.reason === "unknown") {
    const perhaps = unread === 0 ? "" : ` ${unread} note ${unread === 1 ? "file" : "files"} couldn't be read, and it may be ${unread === 1 ? "that one" : "one of them"}.`;
    throw new Refusal("UNKNOWN_ID", `No note that can be read has the id ${id}.${perhaps}`, "Call search_brain to find the note.");
  }
  if (note.status === "withheld" || !(SERVER_TYPES as ReadonlySet<string>).has(note.type) && !isReport(note)) {
    const reason = note.status === "withheld" && note.reason === "restricted" && note.cause === undefined ? "restricted" : "not_eligible";
    const past = id.startsWith("mem-") && !historical ? "If the question is about the past, call read_note again with historical set to true. " : "";
    throw new Refusal("NOTE_WITHHELD", `The note ${id} is in the brain, and the brain's rules keep it from an app.`, `${past}${ASK_A_SESSION}`, { reason });
  }
  return { note: note as Readable & Pick<typeof note, "carried">, unread };
}

export function foundNote({ id, type, title, cite, summary, lifecycle, date, assessment, superseded_by, confidence, stance, snippets }: FoundNote): Listed {
  const reply = kept({
    note_id: id, kind: type, title: cite === undefined ? title : null, cite, summary: cite === undefined ? summary : null,
    lifecycle, date, assessment, superseded_by, confidence, stance, ...some("matches", snippets.map(({ text }) => text)),
  });
  return { reply, scanned: [reply, snippets.map(({ whole }) => whole)] };
}

function safePage(listed: readonly Listed[], from: number, size: number, scan: Scan): { notes: Reply[]; leftOut: LeftOut[]; end: number } {
  const notes: Reply[] = [];
  const leftOut: LeftOut[] = [];
  let end = from;
  for (; end < listed.length && notes.length < size; end += 1) {
    const { reply, scanned } = listed[end]!;
    const kinds = scan(scanned);
    if (kinds.length === 0) notes.push(reply);
    else leftOut.push({ note_id: String(reply.note_id), kinds });
  }
  if (notes.length === 0 && leftOut.length > 0) {
    throw notSafe("Every result left holds something private, such as a key, an email, a path or a Notion id, so none was sent.", [...new Set(leftOut.flatMap(({ kinds }) => kinds))].sort());
  }
  return { notes, leftOut, end };
}

function listing(notes: readonly Reply[], leftOut: readonly LeftOut[], unread: number): Reply {
  return { notes, ...(notes.length === 0 && unread === 0 ? { nothing_found: true } : {}), ...some("left_out", leftOut), ...unreadFiles(unread) };
}

function nextPage(tool: string, end: number, total: number, { digest, question }: { digest: string; question: string | null }): Reply {
  return end >= total ? {} : { more: total - end, next: { tool, arguments: { [CONTINUE_FROM]: spell({ at: end, digest, question }) } } };
}

function hitsOf(replies: readonly Reply[], scan: Scan): LeftOut[] {
  return replies.flatMap((reply) => { const kinds = scan(reply); return kinds.length === 0 ? [] : [{ note_id: String(reply.note_id), kinds }]; });
}

function refuseUnsafe(value: unknown, id: string, scan: Scan): void {
  const kinds = scan(value);
  if (kinds.length > 0) throw notSafe(`This part of the note ${id} holds something private, such as a key, an email, a path or a Notion id, so it wasn't sent.`, kinds, id);
}

function notSafe(message: string, kinds: readonly ScanKind[], id?: string): Refusal {
  return new Refusal("ANSWER_NOT_SAFE", message, id === undefined ? `Ask something narrower, or ask in a brain session.` : `Read another part of the note if you have its continue_from, or ask in a brain session.`, { kinds, ...(id === undefined ? {} : { note_id: id }) });
}

const standing = (project: KeyProject): Reply => ({ status: project.status, priority: project.priority, ends: project.ends, area: project.area?.title, goal: project.goal?.title });
const personOf = ({ id, title, role }: KeyPerson): Reply => kept({ note_id: id, title, role });
const recent = ({ decisions, questions }: KeyArea): Reply => ({
  ...some("decisions", decisions.map(({ id, title, date, assessment }) => kept({ note_id: id, title, date, assessment }))),
  ...some("questions", questions.map(({ id, title, risk }) => kept({ note_id: id, title, risk: risk ? true : null }))),
});
const unreadFiles = (unread: number): Reply => (unread === 0 ? {} : { unread });
const some = (name: string, items: readonly unknown[]): Reply => (items.length === 0 ? {} : { [name]: items });
const kept = (fields: Reply): Reply => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined && value !== null && value !== ""));
