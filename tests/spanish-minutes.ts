import assert from "node:assert/strict";

import { readSummary } from "../src/lib/lean-minutes.ts";
import { parseSummary, planExtract, type Summary } from "../src/lib/selection.ts";
import { MINUTES, MINUTES_PREFIXES, SCOPE, SELECTION } from "../src/text/words.ts";

const CYRILLIC_O = "\u043e";
const ZERO_WIDTH = "\u200b";
const NOTICE = SELECTION.notice.es.replace(/\.$/, "");
const [NOTICE_START, NOTICE_END] = NOTICE.split(". ") as [string, string];

const TWINS: readonly (readonly [RegExp, string])[] = [
  [/All subjects included unless marked Meeting only/g, NOTICE_START],
  [/(?:Mark|Set) (?:Reviewed|Ready)(?: \(Inbox: Ready\))? to confirm/g, NOTICE_END],
  [/from the meeting only with/g, "de solo la reunión con"],
  [/Meetng only/g, "Solo la reunon"],
  [/Meeting-only/g, "Solo-la-reunión"],
  [/Meet\u0456ng only|Meet\u0456ng Only/g, `S${CYRILLIC_O}lo la reunión`],
  [/Meeting\u200b only/g, `Solo${ZERO_WIDTH} la reunión`],
  [/Meet\u200bing only/g, `So${ZERO_WIDTH}lo la reunión`],
  [/Use in brian/g, "Usar en el cerbero"],
  [/Private:/g, "Privado:"],
  [/Selection: Private/g, "Selección: Privado"],
  [/Selection: Maybe/g, "Selección: Quizás"],
  [/Meeting only/g, SELECTION.meeting_only.es],
  [/meeting only/g, SELECTION.meeting_only.es.toLowerCase()],
  [/Use in brain/g, SELECTION.use_in_brain.es],
  [/S\u0435lection/g, `Selecci${CYRILLIC_O}n`],
  [/Sel\u200bection/g, `Selec${ZERO_WIDTH}ción`],
  [/Selection/g, SELECTION.selection.es],
  [/depends on/g, SELECTION.depends_on.es],
  [/In one line/g, MINUTES.in_one_line.es],
  [/Quick follow-ups/g, MINUTES.quick_follow_ups.es],
  [/Tasks for the brain/g, MINUTES.tasks_for_the_brain.es],
  [/For the brain/g, MINUTES.for_the_brain.es],
  [/Track: Waiting On/g, MINUTES_PREFIXES.track.es],
  [/Waiting on /g, `${MINUTES_PREFIXES.waiting_on.es} `],
  [/Decided(?=\*{0,2}_{0,2}:)/g, MINUTES_PREFIXES.decided.es],
  [/Open(?=\*{0,2}:)/g, MINUTES_PREFIXES.open.es],
  [/Concern(?=\*{0,2}_{0,2}:)/g, MINUTES_PREFIXES.concern.es],
  [/Scope(?=\*{0,2}<|\*{0,2}&lt;|\\<)/g, SCOPE.scope.es],
  [/Done when(?=:)/g, SCOPE.done_when.es],
  [/Due(?=:)/g, SCOPE.due.es],
  [/Project(?=:)/g, SCOPE.project.es],
  [/Notes(?=:)/g, SCOPE.notes.es],
  [/Attendees(?=:)/g, MINUTES.attendees.es],
  [/Projects(?=:)/g, MINUTES.projects.es],
];

const ENGLISH_LEFT = /meet.{0,2}ng.{0,2}only|use in bri?a|^\W*selection|depends on|for the brain|track:/im;

export function toSpanish(minutes: string): string {
  const spanish = TWINS.reduce((text, [english, twin]) => text.replace(english, twin), minutes);
  assert.doesNotMatch(spanish, ENGLISH_LEFT, "the Spanish twin holds no English control");
  return spanish;
}

function whatIsRead(summary: Summary, transcript: string) {
  const { ok, copied, mappings, problems } = planExtract(summary, transcript);
  return {
    shape: summary.shape, ok, copied, mappings,
    problems: problems.map(({ code, id }) => [code, id]),
    subjects: summary.subjects.map(({ id, selection, raw }) => [id, selection, raw === null]),
    items: [...summary.items, ...summary.quickItems, ...(summary.orphans ?? [])].map(({ id, subject, explicit, waiting_on, anchors, depends_on }) => ({ id, subject, explicit, waiting_on, anchors, depends_on })),
    readable: summary.readable?.map(({ id, place, prefix, name, track }) => ({ id, place, prefix, name, track })),
    unnumbered: summary.unnumbered.map(({ subject }) => subject),
    quick: summary.quick.map(({ subject, id, done, follow_up, task }) => ({ subject, id, done, follow_up, task })),
    scopes: summary.scopes.map(({ item, due, problems: found }) => ({ item, due, problems: found.length })),
  };
}

function assertTwins(read: (minutes: string) => Summary, minutes: string, transcript: string): void {
  assert.deepEqual(whatIsRead(read(toSpanish(minutes)), transcript), whatIsRead(read(minutes), transcript), `the Spanish twin is read the same:\n${toSpanish(minutes)}`);
}

export function parseSummaryAndItsSpanishTwin(minutes: string): Summary {
  assertTwins(parseSummary, minutes, "");
  return parseSummary(minutes);
}

export const assertSameInSpanish = (minutes: string, transcript: string): void => assertTwins(readSummary, minutes, transcript);
