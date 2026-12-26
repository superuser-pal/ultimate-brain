import type { SkillRefusal } from "./skill-refusals.ts";
import { posix } from "node:path";

import { isRecord, type InputProblem } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import type { LocalNotes } from "./reach.ts";
import { pastTitle } from "./tidy.ts";
import { nextCursor } from "./weekly-corrections.ts";
import { heldItem, type ShownAttributes, type ShownProposal } from "./proposal-read.ts";
import { correctionCursor, taskUrl, type CarryEntry, type PlanData } from "./weekly-plan.ts";
import { CAPS, type Item, type Selection } from "./weekly-select.ts";
import { addDays, isoWeek, KEEP_SHOWN_WEEKS, KEEP_WEEKS, localDate, mondayOf, mondayOfWeek, weeksBetween, hashOf, type ExpectationSlot, type RowSlot, type WeeklyState } from "./weekly-state.ts";
import { additionBlocks, expectationQuestion, type Block } from "./weekly-additions.ts";
import { DAY_MONTH, clock, dayMonth, dayMonthYear, dayRange, weekdayDay } from "../text/dates.ts";
import { inLanguage, LANGUAGES, staysEnglish, type Language } from "../text/language.ts";
import { weeklyTexts } from "../text/weekly.ts";
import { readPattern, said, WEEKLY, WEEKLY_LABELS } from "../text/words.ts";
import { optionShown, propertyName, spaceLanguage } from "./space-names.ts";

export const MAX_WORDS = 450;
const LABELS = Object.keys(WEEKLY_LABELS) as Array<keyof typeof WEEKLY_LABELS>;
const HIGHLIGHTS = 6;
const DONE_LINES = 6;
const FOCUS_LINES = 3;
const LINE_CHARS = 200;
const DATED = new RegExp(`\\b${DAY_MONTH}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`);
const NOTION_PAGE = /^https:\/\/www\.notion\.so\/[0-9a-f]{32}$/;

export interface Cleaned { proposal: string; tidy: string; title: string; commit: string }
export interface RecordInput {
  plan: PlanData; selection: Selection; proposals: Array<{ key: string; proposal: string }>;
  in_short: string; highlights: string[]; focus_first: string[]; cleaned: Cleaned[];
  mode: "attended" | "unattended"; publish: boolean; failures: string[]; notes_read: number; seconds: number;
}
const inEither = (line: string | undefined, text: "nothing_new" | "no_problem"): boolean => LANGUAGES.some((each) => weeklyTexts.all[each][text] === line);

export const CLEAN_UP_HEADING = new RegExp(`^## ${readPattern(WEEKLY.clean_up)}$`, "m");

export function writtenIn(body: string): Language {
  const lines = new Set(body.split("\n"));
  return LANGUAGES.find((each) => lines.has(`## ${WEEKLY.clean_up[each]}`)) ?? "en";
}

export const weeklyTitle = (monday: string): string => weeklyTexts().title(dayRange(monday, addDays(monday, 6)));

function localStamp(timestamp: string): string {
  const at = new Date(timestamp);
  return `${weekdayDay(at)} ${clock(at)}`;
}

export function recordProblems(input: RecordInput, now: Date, current: WeeklyState | null, notes: ReadonlyMap<string, Note>, publishAuto: boolean): InputProblem[] {
  const problems: InputProblem[] = [];
  const { plan, selection } = input;
  if (selection.week !== plan.week) problems.push({ pointer: "/selection/week", message: `is ${selection.week}, but the plan's week is ${plan.week}` });
  if (selection.input_hash !== plan.input_hash) problems.push({ pointer: "/selection/input_hash", message: "the selection was made from another plan: select again" });
  if (plan.quiet) problems.push({ pointer: "/plan/quiet", message: "is true: a quiet run writes nothing (weekly-review.md §9.1)" });
  if (isoWeek(localDate(now)) !== plan.week) problems.push({ pointer: "/plan/week", message: `is not this week (${isoWeek(localDate(now))}): plan again` });
  selection.items.forEach((item, index) => { if (item.n !== index + 1) problems.push({ pointer: `/selection/items/${index}/n`, message: `must be ${index + 1}` }); });
  const parts = { A: selection.items.filter((item) => item.part === "A").length, C: selection.items.filter((item) => item.part === "C").length };
  if (selection.counts.actions < parts.A) problems.push({ pointer: "/selection/counts/actions", message: "is less than the number of Actions" });
  if (selection.counts.doubtful < parts.C) problems.push({ pointer: "/selection/counts/doubtful", message: "is less than the number of doubtful items" });
  if (parts.A > CAPS.A) problems.push({ pointer: "/selection/items", message: `holds ${parts.A} Actions, over ${CAPS.A}` });
  if (parts.C > CAPS.C) problems.push({ pointer: "/selection/items", message: `holds ${parts.C} doubtful items, over ${CAPS.C}` });
  const writes = new Map(selection.items.filter((item) => item.write).map((item) => [item.key, item]));
  const named = new Map<string, string>();
  input.proposals.forEach((entry, index) => {
    if (!writes.has(entry.key)) problems.push({ pointer: `/proposals/${index}/key`, message: `${entry.key} is no item with write true` });
    if (named.has(entry.key)) problems.push({ pointer: `/proposals/${index}/key`, message: `${entry.key} is named twice` });
    named.set(entry.key, entry.proposal);
    const note = notes.get(entry.proposal);
    if (note === undefined || note.type !== "proposal") problems.push({ pointer: `/proposals/${index}/proposal`, message: `no proposal with id ${entry.proposal}` });
    else if (note.attributes.status !== "pending") problems.push({ pointer: `/proposals/${index}/proposal`, message: `${entry.proposal} is ${String(note.attributes.status)}, not pending` });
  });
  for (const key of writes.keys()) if (!named.has(key)) problems.push({ pointer: "/proposals", message: `the item ${key} has write true and no proposal` });
  const planned = new Map((plan.additions?.expectations ?? []).map((entry) => [entry.key, entry]));
  selection.items.forEach((item, index) => {
    if (item.expectation === undefined) return;
    const at = staysEnglish(`/selection/items/${index}/expectation`);
    const entry = planned.get(item.key);
    const question = notes.get(item.expectation.question);
    const page = (value: unknown) => String(value ?? "").replaceAll("-", "").toLowerCase();
    if (entry === undefined || entry.question !== item.expectation.question || entry.task !== item.expectation.task || entry.due !== item.expectation.due) problems.push({ pointer: at, message: `${item.key} is no due expectation of the plan` });
    else if (question === undefined || question.type !== "question" || question.attributes.answer !== undefined || question.attributes.dropped !== undefined || question.attributes.lifecycle === "archived" || page(question.attributes.task) !== page(item.expectation.task)) problems.push({ pointer: at, message: `${item.expectation.question} is no longer the open question tracked by task ${item.expectation.task}: plan again` });
  });
  selection.items.forEach((item, index) => {
    if (item.proposal === null) return;
    const note = notes.get(item.proposal);
    if (note === undefined || note.type !== "proposal") problems.push({ pointer: `/selection/items/${index}/proposal`, message: `no proposal with id ${item.proposal}` });
  });
  const cleaned = new Set<string>();
  input.cleaned.forEach((entry, index) => {
    const note = notes.get(entry.proposal);
    const decision = note !== undefined && isRecord(note.attributes.decision) ? note.attributes.decision : {};
    if (note === undefined || note.type !== "proposal" || note.attributes.status !== "applied" || decision.decided_by !== "cleanup") problems.push({ pointer: `/cleaned/${index}/proposal`, message: `${entry.proposal} is no clean-up item applied alone` });
    if (cleaned.has(entry.proposal)) problems.push({ pointer: `/cleaned/${index}/proposal`, message: `${entry.proposal} is listed twice` });
    cleaned.add(entry.proposal);
  });
  if (input.publish && input.mode === "unattended" && !publishAuto) problems.push({ pointer: "/publish", message: "is true from an unattended run while settings.publish isn't auto: the report waits for the next attended publish (weekly-review.md §9.3)" });
  const thisWeek = current?.weeks[plan.week];
  const sameCounts = JSON.stringify(thisWeek?.counts ?? { actions: 0, doubtful: 0, cleaned: 0, targets: 0, queued: 0 }) === JSON.stringify(plan.week_state.counts);
  const sameItems = JSON.stringify(thisWeek?.items ?? []) === JSON.stringify(plan.week_state.items);
  if (!sameCounts || !sameItems) problems.push({ pointer: "/plan/week_state", message: "this week's state changed since the plan: plan again" });
  return problems;
}

export function localProblems(input: RecordInput, notes: ReadonlyMap<string, Note>, local: LocalNotes): InputProblem[] {
  if (local.none) return [];
  const stays = staysEnglish("a note that stays on your computer (reach: local)");
  const about = (id: string | null): boolean => id !== null && local.names(notes.get(id)?.raw ?? "");
  const { week_state: _state, report: _report, ...plan } = input.plan;
  return [
    ...(local.names(plan) ? [{ pointer: "/plan", message: `names ${stays}: plan again` }] : []),
    ...input.proposals.flatMap((entry, index) => (about(entry.proposal) ? [{ pointer: `/proposals/${index}/proposal`, message: `is about ${stays}` }] : [])),
    ...input.selection.items.flatMap((item, index) => (about(item.proposal) ? [{ pointer: `/selection/items/${index}/proposal`, message: `is about ${stays}` }] : [])),
    ...input.cleaned.flatMap((entry, index) => (about(entry.proposal) ? [{ pointer: `/cleaned/${index}/proposal`, message: `is about ${stays}` }] : [])),
    ...(local.names(input.in_short) ? [{ pointer: "/in_short", message: `names ${stays}` }] : []),
    ...(["highlights", "focus_first"] as const).flatMap((part) => input[part].flatMap((line, index) => (local.names(line) ? [{ pointer: `/${part}/${index}`, message: `names ${stays}` }] : []))),
  ];
}

export interface RowLine { label: string; proposal: string; text: string }
export interface Row { A: RowLine[]; C: RowLine[]; U: RowLine[]; slots: Record<string, RowSlot>; expectations: Record<string, ExpectationSlot>; moved: Map<string, CarryEntry[]>; queuedCarried: string[]; dropped: string[] }

const clip = (text: string, room: number): string => (text.length <= room ? text : `${text.slice(0, Math.max(1, room - 1)).trimEnd()}…`);
const titleOf = (get: (id: string) => Note | undefined, id: unknown): string => String(get(String(id))?.attributes.title ?? id);

export const NOTION_PROPERTY: Readonly<Record<string, string>> = { status: "Status", due: "Due", project: "Project", area: "Area", archived: "Archived" };

export interface NotionNames { property: (database: string, key: string) => string; value: (database: string, key: string, value: string) => string }

export function notionNames(config: Readonly<Record<string, unknown>>): NotionNames {
  const space = spaceLanguage(config);
  const english = (key: string) => NOTION_PROPERTY[key] ?? key;
  const tasks = isRecord(config.notion) && isRecord(config.notion.tasks) && isRecord(config.notion.tasks.properties) ? config.notion.tasks.properties : {};
  return {
    property: (database, key) => space !== "en" && database === "tasks" && typeof tasks[key] === "string" && tasks[key] !== "" ? tasks[key] : propertyName(space, database, english(key)),
    value: (database, key, value) => optionShown(space, database, english(key), value),
  };
}

export function notionValueWords(property: string, value: unknown, notes: readonly Note[], shown: (value: string) => string = (text) => text): string {
  const words = weeklyTexts().change;
  if (value === null || value === undefined || (Array.isArray(value) && value.length === 0)) return words.none;
  if (typeof value === "boolean") return value ? words.yes : words.no;
  if (Array.isArray(value)) {
    const titles: string[] = [];
    let unknown = 0;
    for (const page of value) {
      const title = notes.find((note) => note.attributes.notion === page)?.attributes.title;
      if (typeof title === "string" && title !== "") titles.push(title); else unknown += 1;
    }
    if (unknown > 0) titles.push(words.unknown_pages(unknown));
    return titles.join(", ");
  }
  if (property === "due" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return dayMonthYear(value);
  return shown(String(value));
}

function notionChangeText(a: Record<string, unknown>, notes: readonly Note[], names: NotionNames): string {
  const words = weeklyTexts().change;
  const page = String(a.page_title ?? words.the_page);
  const property = String(a.property);
  const after = a.value_after;
  const empty = after === null || (Array.isArray(after) && after.length === 0);
  switch (property) {
    case "status": return words.status(page, names.value(String(a.database), property, String(after)));
    case "archived": return words.archived(page, after === true);
    case "due": return empty ? words.clear_due(page) : words.set_due(page, notionValueWords(property, after, notes));
    default: return empty ? words.clear(property, page) : words.set(property, page, notionValueWords(property, after, notes));
  }
}

const isPlacement = (a: Record<string, unknown>): boolean => typeof a.finding === "string" && a.finding.startsWith("no_area:");

export function changeText(a: ShownAttributes, get: (id: string) => Note | undefined, notes: readonly Note[] = [], names: NotionNames = notionNames({})): string {
  const words = weeklyTexts().change;
  const target = titleOf(get, a.target);
  if (isPlacement(a) && a.kind === "set_field") return words.put_in(target, titleOf(get, a.after));
  if (isPlacement(a) && a.kind === "notion_change") return words.put_in(String(a.page_title ?? words.the_page), notionValueWords(String(a.property), a.value_after, notes));
  switch (a.kind) {
    case "new_task": return words.new_task(String(a.task_title), target);
    case "notion_change": return notionChangeText(a, notes, names);
    case "new_item": return words.new_item(String(isRecord(a.note) ? a.note.title : a.title));
    case "merge": return words.merge(target, titleOf(get, a.merge_into));
    case "set_field": {
      const value = typeof a.after === "string" && get(a.after) !== undefined ? titleOf(get, a.after) : JSON.stringify(a.after);
      return a.field === "area" || a.field === "domain" ? words.move(target, value) : words.set_field(target, String(a.field), value);
    }
    case "update_fact": return words.set_fact(target, String(a.field).replace(/^facts\./, "").replaceAll("_", " "), String(a.after));
    case "add_to_note": return words.add_to(target, String(a.content ?? "").split("\n").find((line) => line.trim() !== "")?.replace(/^\s*[-*]\s+/, "") ?? "");
    default: return String(a.title ?? a.kind);
  }
}

function cleanedReason(tidy: string): string {
  const { other, ...reasons } = weeklyTexts().item.cleaned;
  return (reasons as Record<string, string>)[tidy] ?? other;
}

export function buildRow(input: RecordInput, previous: Record<string, RowSlot>, proposalOf: (item: Item) => string, get: (id: string) => Note | undefined, notes: readonly Note[], local: LocalNotes, read: (id: string) => ShownProposal, previousExpectations: Record<string, ExpectationSlot> = {}, notion: NotionNames = notionNames({})): Row {
  const say = weeklyTexts().item;
  const names = new Map(notes.map((note) => [note.id, note]));
  const { selection, plan } = input;
  const reports = (id: string) => posix.relative("reports", get(id)?.path ?? "");
  const highest: Record<string, number> = { A: 0, C: 0, U: 0 };
  for (const label of [...Object.keys(previous), ...Object.keys(previousExpectations)]) highest[label[0]!] = Math.max(highest[label[0]!] ?? 0, Number(label.slice(1)));
  const labelOf = (part: "A" | "C" | "U", proposal: string): string => {
    const kept = Object.entries(previous).find(([label, slot]) => label.startsWith(part) && slot.proposal === proposal)?.[0];
    if (kept !== undefined) return kept;
    highest[part] = (highest[part] ?? 0) + 1;
    return `${part}${highest[part]}`;
  };
  const row: Row = { A: [], C: [], U: [], slots: {}, expectations: {}, moved: new Map(), queuedCarried: [], dropped: [] };
  for (const item of selection.items) {
    if (item.part === "T") continue;
    if (item.expectation !== undefined) {
      const { question, task, due, check } = item.expectation;
      const event = input.plan.additions?.expectations.find((entry) => entry.key === item.key)?.title ?? item.subject;
      const kept = Object.entries(previousExpectations).find(([, slot]) => slot.question === question && slot.task === task && slot.due === due)?.[0];
      const label = kept ?? `A${(highest.A = (highest.A ?? 0) + 1)}`;
      const note = get(question);
      const text = expectationQuestion(`[${clip(event, 120)}](${taskUrl(task)})`, dayMonth(due), clip(check, 120));
      row.A.push({ label, proposal: "", text: `${label} · ${text}` });
      row.expectations[label] = { question, task, due, version: hashOf(note?.raw ?? ""), ...(kept !== undefined && previousExpectations[kept]!.handled !== undefined ? { handled: previousExpectations[kept]!.handled } : {}), ...(kept !== undefined && previousExpectations[kept]!.note !== undefined ? { note: previousExpectations[kept]!.note } : {}) };
      continue;
    }
    const proposal = proposalOf(item);
    const { attributes: a, held } = read(proposal);
    const label = labelOf(item.part, proposal);
    const what = held ? heldItem() : changeText(a, (id) => names.get(id), notes, notion);
    if (item.part === "A") {
      const why = String(a.why ?? item.because).split("\n")[0]!.replace(/\.$/, "");
      const room = LINE_CHARS - `- [ ] ${label} · `.length;
      const shortWhat = clip(what, Math.max(40, room - 40));
      row.A.push({ label, proposal, text: `${label} · ${shortWhat} (${clip(why, room - shortWhat.length - 3)})` });
    } else {
      const reason = isPlacement(a) && a.why !== undefined ? ` (${clip(String(a.why ?? "").split("\n")[0]!.replace(/\.$/, ""), 80)})` : "";
      const advice = held ? "" : say.recommended(reason);
      const tail = say.show(advice, "");
      row.C.push({ label, proposal, text: say.show(`${label} · ${clip(what, LINE_CHARS - `- [ ] ${label} · `.length - tail.length)}${advice}`, reports(proposal)) });
    }
    row.slots[label] = { proposal, base: [] };
  }
  const cleaned = [
    ...Object.entries(previous).filter(([label, slot]) => label.startsWith("U") && get(slot.proposal)?.attributes.status === "applied" && !local.names(get(slot.proposal)!.raw)).sort(([a], [b]) => Number(a.slice(1)) - Number(b.slice(1))).map(([, slot]) => slot.proposal),
    ...input.cleaned.map((entry) => entry.proposal),
  ];
  for (const proposal of [...new Set(cleaned)]) {
    const { attributes: a, held } = read(proposal);
    const label = labelOf("U", proposal);
    const tail = say.undo;
    const reason = ` (${cleanedReason(String(a.tidy))})`;
    row.U.push({ label, proposal, text: `${label} · ${clip(held ? heldItem() : pastTitle(String(a.title ?? proposal)), LINE_CHARS - `- [ ] ${label} · `.length - reason.length - tail.length)}${reason}${tail}` });
    row.slots[label] = { proposal, base: [] };
  }
  const admitted = new Set(selection.items.map((item) => item.proposal).filter((id): id is string => id !== null));
  for (const entry of plan.carry) {
    const queued = selection.queued.some((q) => q.proposal === entry.proposal);
    if (!admitted.has(entry.proposal) && !queued) continue;
    row.moved.set(entry.week, [...(row.moved.get(entry.week) ?? []), entry]);
    if (queued) row.queuedCarried.push(entry.proposal);
  }
  const offered = new Set(Object.values(row.slots).map((slot) => slot.proposal));
  row.dropped = Object.entries(previous).filter(([label, slot]) => !label.startsWith("U") && !offered.has(slot.proposal) && get(slot.proposal)?.attributes.status === "pending").map(([, slot]) => slot.proposal);
  return row;
}

export interface NamedUnmatched { note: Note; fields: string[]; nameless: "title" | "withheld" | null }

export function unmatchedLine(named: readonly NamedUnmatched[], left: number): string | null {
  if (named.length === 0) return null;
  const parts = named.map(({ note, fields, nameless }) => {
    const path = posix.relative("reports", note.path);
    const name = nameless === null ? `[${String(note.attributes.title ?? note.id)}](${path})` : nameless === "title" ? `[${note.type} ${note.id}](${path})` : `${note.type} ${note.id}`;
    return `${name} (${fields.join(", ")})`;
  });
  return weeklyTexts().week.unmatched(parts.join("; "), left);
}

export interface Rendered { body: string; header: string[]; problems: InputProblem[]; words: number }

function refusalLine(refusals: readonly SkillRefusal[]): string[] {
  if (refusals.length === 0) return [];
  const say = weeklyTexts().week;
  const named = refusals.map(({ skill, count }) => say.refused(skill, count)).join(", ");
  return [say.refusals(named, refusals[0]!.skill)];
}

export function partialLine({ plan, selection: { omitted } }: Pick<RecordInput, "plan" | "selection">): string | null {
  const left = omitted.clusters.length + omitted.correction_targets;
  return left === 0 ? null : weeklyTexts().header.partial(left, omitted.why, plan.budget);
}

export function renderBody(input: RecordInput, row: Row, waiting: number, byPath: ReadonlyMap<string, Note>, runLine: string | null = null, unmatched: string | null = null, keyLayer: string | null = null, statusName: (status: "New" | "Ready") => string = (status) => status): Rendered {
  const { header: head, week: say } = weeklyTexts();
  const bold = (word: keyof typeof WEEKLY) => `**${said(WEEKLY[word])}**`;
  const { plan, selection } = input;
  const problems: InputProblem[] = [];
  const monday = mondayOf(plan.local_date);
  const since = plan.window.first ? head.first : head.since(localStamp(plan.window.from));
  const line1 = head.line(dayMonthYear(monday), since, plan.notion === "live");
  const total = plan.changes.length;
  const notShown = plan.changes.filter((change) => !change.bullet);
  const byLabel = LABELS.map((label) => [label, notShown.filter((change) => change.kind === label).length] as const).filter(([, n]) => n > 0);
  const partial = partialLine(input);
  const line2 = [
    plan.window.days > 14 ? head.days(plan.window.days) : "",
    head.covered(total, plan.inputs.meetings, plan.inputs.sources),
    notShown.length > 0 ? head.not_shown(notShown.length, byLabel.map(([label, n]) => head.kinds[label](n)).join(", ")) : "",
    selection.earlier_open > 0 ? head.earlier(selection.earlier_open) : "",
    partial ?? "",
  ].filter((part) => part !== "").join(" ");

  const taskUrls = new Set([...plan.changes.map((change) => change.url), ...Object.values(plan.task_analysis).flat().map((subject) => subject.url), ...plan.done.map((entry) => entry.url)].filter((url): url is string => url !== null));
  const linkProblems = (line: string, pointer: string) => {
    for (const match of line.matchAll(/\]\(\s*<?([^)\s>]+)>?\s*\)/g)) {
      const target = match[1]!;
      if (NOTION_PAGE.test(target)) { if (!taskUrls.has(target)) problems.push({ pointer, message: `${target} is no task page of the plan` }); continue; }
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) { problems.push({ pointer, message: `${target} is neither a note nor a task page` }); continue; }
      let decoded = target.split(/[?#]/)[0]!;
      try { decoded = decodeURIComponent(decoded); } catch {}
      if (!byPath.has(posix.normalize(posix.join("reports", decoded)))) problems.push({ pointer, message: `link ${target} doesn't resolve to a note` });
    }
  };

  const inShort = input.in_short.trim();
  if (inShort === "" || inShort.includes("\n")) problems.push({ pointer: "/in_short", message: "must be one line: one or two sentences on the week" });
  else if ((inShort.match(/[.!?](\s|$)/g) ?? []).length > 2) problems.push({ pointer: "/in_short", message: "is at most two sentences" });
  linkProblems(inShort, "/in_short");

  const nothingNew = input.highlights.length === 1 && inEither(input.highlights[0], "nothing_new");
  if (!nothingNew) {
    if (input.highlights.length === 0) problems.push({ pointer: "/highlights", message: `is at least one bullet, or ${weeklyTexts().nothing_new}` });
    if (input.highlights.length > HIGHLIGHTS) problems.push({ pointer: "/highlights", message: `holds at most ${HIGHLIGHTS} bullets` });
    const labels = LABELS.map((each) => said(WEEKLY_LABELS[each]));
    let labelled: Language | undefined;
    let last = -1;
    input.highlights.forEach((line, index) => {
      const pointer = `/highlights/${index}`;
      const label = /^- \*\*(\p{L}+):\*\*/u.exec(line)?.[1];
      const at = label === undefined ? -1 : LABELS.findIndex((each) => LANGUAGES.some((language) => WEEKLY_LABELS[each][language] === label));
      if (at === -1) { problems.push({ pointer, message: `must start - **<${labels.join("|")}>:**` }); return; }
      const written = LANGUAGES.find((language) => WEEKLY_LABELS[LABELS[at]!][language] === label)!;
      if (labelled !== undefined && written !== labelled) problems.push({ pointer, message: `${label} is in another language than the labels before it: use ${labels.join(", ")}` });
      labelled ??= written;
      if (at < last) problems.push({ pointer, message: `${label} comes after ${WEEKLY_LABELS[LABELS[last]!][written]}: the labels go ${LABELS.map((each) => WEEKLY_LABELS[each][written]).join(", ")}` });
      last = Math.max(last, at);
      if (!/\]\(/.test(line)) problems.push({ pointer, message: "cites no note or task: every bullet links what it rests on" });
      if (!DATED.test(line)) problems.push({ pointer, message: "carries no date: every bullet says when (its freshness)" });
      linkProblems(line, pointer);
    });
  }

  const focus = input.focus_first;
  if (!(focus.length === 1 && inEither(focus[0], "no_problem"))) {
    if (focus.length < 1 || focus.length > FOCUS_LINES) problems.push({ pointer: "/focus_first", message: `holds 1 to ${FOCUS_LINES} numbered lines, or ${weeklyTexts().no_problem}` });
    focus.forEach((line, index) => {
      if (!new RegExp(`^${index + 1}\\. \\S.*: \\S`).test(line) && !new RegExp(`^${index + 1}\\. \\S`).test(line)) problems.push({ pointer: `/focus_first/${index}`, message: `must be ${index + 1}. <subject>: <reason>` });
      linkProblems(line, `/focus_first/${index}`);
    });
  }

  const done = plan.done.slice(0, DONE_LINES).map((entry) => entry.kind === "task"
    ? say.done_task(entry.title, entry.url, entry.project, dayMonth(entry.date))
    : say.done_project(entry.title, entry.url, dayMonth(entry.date)));
  if (plan.done.length > DONE_LINES) done.push(say.more_done(plan.done.length - DONE_LINES));

  const shownOf = selection.items.filter((item) => item.shown_of !== undefined).map((item) => say.shown_of(item.shown_of!.k, item.shown_of!.size)).join("");
  const clarify = (selection.corrections ?? []).reduce((sum, entry) => sum + entry.clarify, 0);
  const waitingLine = waiting > 0 ? say.waiting(waiting, shownOf) : say.nothing_waits;
  const yourWeek = [
    say.in_short(inShort), "",
    bold("highlights"), ...input.highlights, "",
    ...(done.length > 0 ? [bold("done_this_week"), ...done, ""] : []),
    ...(row.A.length > 0 ? [bold("actions"), ...row.A.map((line) => `- [ ] ${line.text}`), ""] : []),
    bold("focus_first"), ...focus, "",
    waitingLine,
    ...(clarify > 0 ? [say.clarify(clarify)] : []),
    ...(partial === null ? [] : [partial]),
    ...(unmatched === null ? [] : [unmatched]),
    ...refusalLine(plan.skill_refusals ?? []),
  ];
  yourWeek.push(...fittedBlocks(plan.additions === undefined ? [] : additionBlocks(plan.additions, statusName), wordCount(yourWeek.filter((line) => !line.startsWith("- [ ] ")).join("\n"))));
  const itemKeys = new Set(selection.items.map((item) => item.key));
  const unplaced = plan.findings.filter((finding) => finding.signal === "no_area" && !itemKeys.has(finding.key) && finding.repetition.pending === null).length;
  const needsPlace = unplaced === 0 ? [] : [bold("needs_a_place"), say.unplaced(unplaced)];
  const parts = [
    row.U.length > 0 ? [bold("already_cleaned"), ...row.U.map((line) => `- [ ] ${line.text}`)] : [],
    row.C.length > 0 ? [bold("for_you_to_tick"), ...row.C.map((line) => `- [ ] ${line.text}`)] : [],
    needsPlace,
  ].filter((part) => part.length > 0);
  const cleanUp = parts.length === 0 ? [say.nothing_to_clean] : parts.flatMap((part, index) => (index === 0 ? part : ["", ...part]));
  const labels = [...row.A, ...row.C, ...row.U].map((line) => line.label);
  if (new Set(labels).size !== labels.length) problems.push({ pointer: "/selection/items", message: "a label is used twice" });
  for (const line of cleanUp) if (line.replace(/\]\([^)]*\)/g, "]()").length > LINE_CHARS) problems.push({ pointer: "/cleaned", message: `a Clean-up line is over ${LINE_CHARS} characters` });
  const sections = [`## ${said(WEEKLY.your_week)}`, ...yourWeek, "", `## ${said(WEEKLY.clean_up)}`, ...cleanUp];
  const header = [line1, line2, runLine, keyLayer].filter((line): line is string => line !== null);
  const body = `${header.join("\n")}\n\n${sections.join("\n")}\n`;
  return { body, header, problems, words: wordCount(yourWeek.filter((line) => !line.startsWith("- [ ] ")).join("\n")) };
}

export function fittedBlocks(blocks: readonly Block[], used: number): string[] {
  const lines = (block: Block) => [...(block.heading === "" ? [] : ["", block.heading]), ...(block.heading === "" ? ["", ...block.lines] : block.lines)];
  const out: string[] = [];
  let words = used;
  let omitted = 0;
  const left = (n: number) => weeklyTexts().week.not_shown(n);
  for (const [index, block] of blocks.entries()) {
    const text = lines(block);
    const cost = wordCount(text.join("\n"));
    const reserve = index < blocks.length - 1 ? wordCount(left(99)) : 0;
    if (omitted === 0 && words + cost + reserve <= MAX_WORDS) { out.push(...text); words += cost; continue; }
    omitted += block.lines.length;
  }
  if (omitted > 0 && used <= MAX_WORDS) out.push("", left(omitted));
  return out;
}

export function wordCount(text: string): number {
  return text.replace(/\]\(\s*<?[^)\s>]+>?\s*\)/g, "]").split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

const OFFERED = new Set([WEEKLY.actions, WEEKLY.for_you_to_tick].flatMap((word) => LANGUAGES.map((each) => `**${word[each]}**`)));

export function movedBody(body: string, labels: ReadonlySet<string>, week: string, actions: number, cleanUp: number): string {
  const moved = inLanguage(writtenIn(body), () => weeklyTexts().week.moved(dayMonthYear(mondayOfWeek(week)), actions, cleanUp));
  const out: string[] = [];
  let placed = false;
  for (const line of body.split("\n")) {
    const label = /^- \[[ xX]\] ([AC]\d+) · /.exec(line)?.[1];
    if (label !== undefined && labels.has(label)) { if (!placed) { out.push(moved); placed = true; } continue; }
    out.push(line);
  }
  return out.filter((line, index) => !(OFFERED.has(line) && !/^- \[[ xX]\] /.test(out[index + 1] ?? ""))).join("\n");
}

export function nextState(current: WeeklyState, input: RecordInput, report: { id: string; path: string }, row: Row): WeeklyState {
  const { plan, selection } = input;
  const week = plan.week;
  const previous = current.weeks[week];
  const windowSkip = previous?.window_skip ?? (current.last_success !== null && compareCodePoints(current.last_success.week, week) < 0 ? current.last_success.covered_on_to : []);
  const items = [...new Set([...(previous?.items ?? []), ...selection.items.map((item) => item.key)])];
  const before = correctionCursor(current, week);
  const counts = { ...selection.counts, cleaned: row.U.length };
  const weeks: WeeklyState["weeks"] = { ...current.weeks, [week]: { report: report.id, path: report.path, window_from: plan.window.from, window_skip: windowSkip, input_hash: plan.input_hash, counts, items, row: row.slots, carried_to: null, corrections_from: before,
    ...(Object.keys(row.expectations).length === 0 ? {} : { expectations: row.expectations }), ...(plan.additions?.planning?.goal == null ? {} : { goal: plan.additions.planning.goal.id }) } };
  for (const earlier of row.moved.keys()) if (weeks[earlier] !== undefined) weeks[earlier] = { ...weeks[earlier]!, carried_to: week };
  const kept = Object.keys(weeks).sort(compareCodePoints).slice(-KEEP_WEEKS);
  const toDate = plan.window.to.slice(0, 10);

  const shown = new Map(current.shown.map((entry) => [entry.key, entry]));
  const itemKeys = new Set(selection.items.map((item) => item.key));
  for (const item of selection.items) shown.set(item.key, { key: item.key, week, category: item.category, evidence_hash: item.evidence_hash, ...(item.days_late === undefined ? {} : { days_late: item.days_late }), ...(item.days_idle === undefined ? {} : { days_idle: item.days_idle }) });
  for (const finding of plan.findings) {
    if (!finding.repetition.show || itemKeys.has(finding.key) || selection.queued.some((entry) => entry.key === finding.key)) continue;
    const evidence = finding.evidence as Record<string, unknown>;
    shown.set(finding.key, { key: finding.key, week, category: finding.category, evidence_hash: finding.repetition.evidence_hash, ...(typeof evidence.days_late === "number" ? { days_late: evidence.days_late } : {}), ...(typeof evidence.days_idle === "number" ? { days_idle: evidence.days_idle } : {}) });
  }
  const recent = [...shown.values()].filter((entry) => weeksBetween(entry.week, week) < KEEP_SHOWN_WEEKS).sort((a, b) => compareCodePoints(a.key, b.key));

  return {
    version: 1,
    last_success: { week, report: report.id, covered_to: plan.window.to, covered_on_to: plan.changes.filter((change) => change.date === toDate).map((change) => change.key).sort(compareCodePoints), coverage: selection.coverage },
    weeks: Object.fromEntries(kept.map((key) => [key, weeks[key]!])),
    shown: recent,
    queued: selection.queued.map((entry) => ({ key: entry.key, week })),
    carry: { clusters: [...selection.omitted.clusters] },
    corrections: nextCursor(before, plan.corrections, new Map((selection.corrections ?? []).map((entry) => [entry.claim, entry.open])), plan.local_date),
    ...(current.checked === undefined ? {} : { checked: current.checked }),
  };
}
