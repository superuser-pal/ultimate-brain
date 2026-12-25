import { MINUTES, MINUTES_PREFIXES, readPattern, wordRead } from "../text/words.ts";
import {
  anchorsOf, CONTROL, controlInMarks, controlLike, DEPENDS, endsInControl, foldLine, holdsControl, LIST, looksLikeToken, markedOnItem, mixedScript, nearDependsOn, nearSelectionLine, normalize, parseSummary, QUICK, QUOTE, quotesControl,
  ScopeToggles, SCOPE_FIELD, SECTION, SELECTION_LABEL, SELECTION_LINE, selectionOf, summaryLines, TICKED, titleControl, TODO, TOKEN, TRACK, unreadQuote, withoutQuotes,
  type Item, type LeanItem, type Problem, type Quick, type Scope, type Selection, type Subject, type Summary, type Unnumbered,
} from "./selection.ts";

const FOR_THE_BRAIN = new RegExp(`^${readPattern(MINUTES.for_the_brain)}$`, "i");

function forTheBrain(text: string): boolean {
  return FOR_THE_BRAIN.test(normalize(text.replace(/^#{1,6}\s*/, "").replace(/[*_`]/g, "")).replace(/\s*:$/, ""));
}

const SUMMARY_TAG = /^<summary>\s*(.*?)\s*<\/summary>$/i;
const QUICK_GROUP = new RegExp(`^${QUICK}`, "i");
const GROUP = new RegExp(`^#{0,6}\\s*(${QUICK}|${readPattern(MINUTES.tasks_for_the_brain)}|tasks)\\s*(?:\\([^)]*\\))?\\s*:?$`, "i");
const ONE_LINE = readPattern(MINUTES.in_one_line);
const IN_ONE_LINE = new RegExp(`^#{0,6}\\s*${ONE_LINE}\\s*:`, "i");
const IN_ONE_LINE_HEADING = new RegExp(`^#{0,6}\\s*${ONE_LINE}\\s*:?$`, "i");
const MARKER = /^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/;
const { waiting_on: WAITING_WORD, track: _track, ...SIMPLE_PREFIXES } = MINUTES_PREFIXES;
const SIMPLE = readPattern(...Object.values(SIMPLE_PREFIXES));
const WAITING = `${readPattern(WAITING_WORD)}\\b`;
const EMPHASISED_PREFIX = new RegExp(`^([*_]+)(${SIMPLE}|${WAITING}[^:*_]*)(?:\\1\\s*:|\\s*:\\1)\\s*`, "i");
const PREFIX = new RegExp(`^(${SIMPLE}|${WAITING}([^:]*))\\s*:`, "i");
const ATTENDEES = new RegExp(`^(?:[-*+]\\s+)?${readPattern(MINUTES.attendees, MINUTES.projects)}\\s*:`, "i");
const SELECTION_START = new RegExp(`^${SELECTION_LABEL}\\s*:`, "i");
const TOGGLE_SELECTION = new RegExp(`^\\[(s\\d+)\\]\\s*${SELECTION_LABEL}\\s*:\\s*(.*)$`, "i");
const QUOTE_ENTRY = new RegExp(`^(?:(${CONTROL})\\s*:\\s*)?\\[(s\\d+\\.i\\d+)\\]\\s*(?:→|->|—|–|:)?\\s*(.*)$`, "i");

function unwrapTags(text: string): string {
  return text.replace(/[`*_]*(\[(?:s\d+(?:\.i\d+)?|q\d+)\])[`*_]*/gi, "$1");
}

type Tag = { kind: "none" } | { kind: "misplaced" } | { kind: "subject" | "item"; id: string; rest: string };

function tagOf(input: string): Tag {
  const text = unwrapTags(input).trim();
  const tags = [...text.matchAll(/\[(s\d+(?:\.i\d+)?)\]/gi)];
  if (tags.length === 0) return { kind: "none" };
  const tag = tags[0]!;
  if (tags.length > 1) return { kind: "misplaced" };
  const at = tag.index ?? 0;
  const id = (tag[1] ?? "").toLowerCase();
  const kind = id.includes(".") ? "item" : "subject";
  if (at === 0) return { kind, id, rest: text.slice(tag[0].length).trim() };
  if (at + tag[0].length === text.length) return { kind, id, rest: text.slice(0, at).trim() };
  return { kind: "misplaced" };
}

function followUpOf(input: string): { id: string | null; text: string } {
  const text = unwrapTags(input).trim();
  const lead = /^\[(q\d+)\]\s*/i.exec(text);
  if (lead !== null) return { id: (lead[1] ?? "").toLowerCase(), text: text.slice(lead[0].length).trim() };
  const tail = /\s*\[(q\d+)\]$/i.exec(text);
  if (tail !== null) return { id: (tail[1] ?? "").toLowerCase(), text: text.slice(0, tail.index).trim() };
  return { id: null, text };
}

const subjectOfId = (id: string): string => `s${/^s(\d+)\./i.exec(id)?.[1] ?? "?"}`;

export function isLean(markdown: string): boolean {
  return summaryLines(markdown).some((raw) => {
    const line = foldLine(raw);
    if (line === null) return false;
    const tag = SUMMARY_TAG.exec(line);
    return forTheBrain(tag === null ? line.replace(/[*_]/g, "") : tag[1] ?? "");
  });
}

export function readSummary(markdown: string): Summary {
  return isLean(markdown) ? parseLean(markdown) : parseSummary(markdown);
}

interface QuoteEntry { explicit: Selection | null; anchors: string[]; unread?: string; depends_on: string[] }
const unreadOf = (entry: QuoteEntry | undefined): { unread?: string } => (entry?.unread === undefined ? {} : { unread: entry.unread });

export function parseLean(markdown: string): Summary {
  const subjects: Subject[] = [];
  const problems: Problem[] = [];
  const lines: string[] = [];
  const unnumbered: Unnumbered[] = [];
  const quick: Quick[] = [];
  const scopes: Scope[] = [];
  const quickItems: Item[] = [];
  const readable: (LeanItem & { line: string })[] = [];
  const entries = new Map<string, QuoteEntry>();
  const untaggedTodos: string[] = [];
  const selections = new Map<string, string>();
  const unreadable = (id: string | null, reason: string) => problems.push({ code: "SELECTION_UNREADABLE", id, reason });

  const rawLines = summaryLines(markdown);
  const folded = rawLines.map(foldLine);
  const summaries = folded.flatMap((line, index) => { const tag = line === null ? null : SUMMARY_TAG.exec(line); return tag !== null && forTheBrain(tag[1] ?? "") ? [index] : []; });
  const first = summaries[0] ?? -1;
  let start = first;
  let end = folded.length;
  if (first >= 0) {
    for (let index = first - 1; index >= 0; index -= 1) {
      if (folded[index] === null) continue;
      if (/^<details>$/i.test(folded[index]!)) start = index;
      break;
    }
    for (let index = first + 1; index < folded.length; index += 1) if (folded[index] !== null && /^<\/details>$/i.test(folded[index]!)) { end = index; break; }
  }

  const toggles = new ScopeToggles(rawLines, scopes, problems);
  let group: "quick" | "tasks" | null = null;
  let block: Subject | null = null;
  let lastItem: string | null = null;
  let oneLine = false;
  const subjectHeading = (line: string): Tag => (LIST.test(line) ? { kind: "none" } : tagOf(line.replace(/^#{1,6}\s*/, "")));
  const itemLine = (line: string): boolean => !line.startsWith("#") && tagOf(line.replace(MARKER, "")).kind === "item";
  const selectionLine = (line: string): boolean => {
    const tag = subjectHeading(line);
    return SELECTION_LINE.test(line) || (tag.kind === "subject" && SELECTION_START.test(tag.rest));
  };
  for (const [index, foldedLine] of folded.entries()) {
    if (foldedLine === null) continue;
    if (index >= start && start >= 0 && index <= end) {
      if (index === start) { toggles.reset(); group = null; block = null; lastItem = null; oneLine = false; }
      if (index > first && index < end) readToggleLine(foldedLine);
      continue;
    }
    if (summaries.includes(index)) { unreadable(null, "a second For the brain toggle: only the first is read"); continue; }
    const line = toggles.read(index, foldedLine, {
      lastItem, quick: group === "quick", subject: block?.id ?? null,
      ends: (text) => text.startsWith("#") || subjectHeading(text).kind === "subject" || selectionLine(text) || nearSelectionLine(text),
      endsUnclosed: (text, bare) => itemLine(text) || GROUP.test(bare) || SECTION.test(bare) || IN_ONE_LINE.test(bare) || IN_ONE_LINE_HEADING.test(bare) || (LIST.test(text) && !SCOPE_FIELD.test(text)),
      isItem: itemLine,
    });
    if (line === null) continue;
    const bare = line.replace(/[*_]/g, "").trim();
    if (IN_ONE_LINE.test(bare)) { group = null; block = null; lastItem = null; oneLine = IN_ONE_LINE_HEADING.test(bare); continue; }
    if (IN_ONE_LINE_HEADING.test(bare)) { group = null; block = null; lastItem = null; oneLine = true; continue; }
    if (forTheBrain(bare)) { unreadable(null, `a For the brain line outside a toggle: only the toggle is read: ${line.slice(0, 60)}`); continue; }
    const groupLine = GROUP.exec(bare);
    if (groupLine !== null) { group = QUICK_GROUP.test(groupLine[1] ?? "") ? "quick" : "tasks"; block = null; lastItem = null; oneLine = false; continue; }
    if (selectionLine(line)) { unreadable(block?.id ?? null, `a Selection line outside the For the brain toggle: ${line.slice(0, 60)}`); continue; }
    const heading = subjectHeading(line);
    if (heading.kind === "subject") {
      lines.push(line);
      block = { id: heading.id, title: normalize(heading.rest), selection: "use", raw: null };
      subjects.push(block);
      group = null;
      lastItem = null;
      oneLine = false;
      if (controlLike(block.title) || endsInControl(block.title) || mixedScript(block.title)) unreadable(block.id, titleControl(line, block.id, true));
      continue;
    }
    if (line.startsWith("#") || SECTION.test(bare)) { group = null; lastItem = null; oneLine = false; }
    else if (oneLine) {
      if (tagOf(line.replace(MARKER, "")).kind !== "none") unreadable(null, `a line with an id that is not an item: ${line.slice(0, 60)}`);
      continue;
    }
    if (line.startsWith("#")) {
      if (heading.kind !== "none") unreadable(block?.id ?? null, `a line with an id that is not an item: ${line.slice(0, 60)}`);
      else if (holdsControl(line)) unreadable(block?.id ?? null, `unreadable selection control: ${line.slice(0, 60)}`);
      continue;
    }
    const tag = tagOf(line.replace(MARKER, ""));
    if (group === "quick" && LIST.test(line)) { readQuick(line, tag); continue; }
    if (group === "tasks" || (group === null && block !== null)) {
      if (tag.kind === "item") { readItem(line, tag.id, tag.rest); continue; }
      if (tag.kind !== "none") { unreadable(block?.id ?? null, `a line with an id that is not an item: ${line.slice(0, 60)}`); continue; }
      if (controlLike(line) || mixedScript(line)) { unreadable(block?.id ?? null, `unreadable selection control: ${line.slice(0, 60)}`); continue; }
      unnumbered.push({ subject: block?.id ?? null, text: line.replace(/^(?:[-*+]|\d+[.)])\s+/, "") });
      continue;
    }
    if (tag.kind !== "none") unreadable(null, `a line with an id that is not an item: ${line.slice(0, 60)}`);
    else if (controlLike(line) || mixedScript(line)) unreadable(null, `unreadable selection control: ${line.slice(0, 60)}`);
    else if (LIST.test(line)) unnumbered.push({ subject: null, text: line.replace(/^(?:[-*+]|\d+[.)])\s+/, "") });
  }

  function readQuick(line: string, tag: Tag): void {
    const todo = TODO.exec(line);
    const done = todo !== null && (todo[1] ?? " ") !== " ";
    if (tag.kind === "item") {
      if (todo !== null) untaggedTodos.push(tag.rest);
      quick.push({ subject: null, id: tag.id, text: tag.rest, done: TICKED.test(line), follow_up: null, task: false, recorded: null });
      const named = subjectOfId(tag.id);
      quickItems.push({ id: tag.id, subject: named === "s0" ? null : named, explicit: null, waiting_on: false, text: tag.rest, anchors: [], depends_on: [], line });
      checkControls(tag.id, tag.rest.replace(TRACK, ""));
      return;
    }
    if (tag.kind !== "none") { unreadable(null, `a line with an id that is not an item: ${line.slice(0, 60)}`); return; }
    if (SELECTION_LINE.test(line)) { unreadable(null, `a Selection line outside the For the brain toggle: ${line.slice(0, 60)}`); return; }
    const rest = line.replace(/^(?:[-*+]|\d+[.)])\s+/, "");
    const followUp = todo !== null ? followUpOf(todo[2] ?? "") : { id: null, text: rest };
    if (todo !== null && followUp.id === null) untaggedTodos.push(followUp.text);
    quick.push({ subject: null, id: null, text: followUp.text, done, follow_up: followUp.id, task: false, recorded: null });
    if (controlLike(followUp.text) || mixedScript(followUp.text)) unreadable(null, `a control in Quick follow-ups: ${followUp.text.slice(0, 60)}`);
  }

  function checkControls(id: string, rest: string): RegExpExecArray | null {
    const prefix = PREFIX.exec(rest.replace(/^[*_]+/, "").replace(/^([^:]*?)[*_]+:/, "$1:"));
    if (controlInMarks(rest)) unreadable(id, markedOnItem(rest, id, true));
    else if (TOKEN.test(rest) || (prefix === null && looksLikeToken(rest))) unreadable(id, `a selection token on a readable line: it is marked in the For the brain toggle: ${rest.slice(0, 40)}`);
    else if (controlLike(rest) || endsInControl(rest) || mixedScript(rest)) unreadable(id, `unreadable item token: ${rest.slice(0, 40)}`);
    return prefix;
  }

  function readItem(line: string, id: string, withoutTag: string): void {
    lines.push(line);
    let rest = withoutTag;
    const track = TRACK.exec(rest);
    if (track !== null) rest = rest.slice(track[0].length);
    const emphasised = EMPHASISED_PREFIX.exec(rest);
    if (emphasised !== null) rest = `${emphasised[2]}: ${rest.slice(emphasised[0].length)}`;
    const prefix = checkControls(id, rest);
    const kind = prefix === null ? null : wordRead(SIMPLE_PREFIXES, prefix[1] ?? "") ?? "waiting_on";
    const name = kind === "waiting_on" ? normalize((prefix?.[2] ?? "").replace(/[*_]/g, "")) || null : null;
    const named = subjectOfId(id);
    const place = group === "tasks" ? "tasks" : "subject";
    if (place === "subject" && named !== block?.id) unreadable(id, `item ${id} is not under its subject ${named}`);
    readable.push({ id, subject: named === "s0" ? null : named, place, prefix: kind, name, track: track !== null, text: normalize(rest), anchors: [], depends_on: [], line });
    lastItem = id;
  }

  function readToggleLine(line: string): void {
    if (/^<details>/i.test(line)) { unreadable(null, "a toggle inside the For the brain toggle"); return; }
    if (SUMMARY_TAG.test(line) || /^<\/details>$/i.test(line)) return;
    const bare = line.replace(/[*_]/g, "").trim();
    if (forTheBrain(bare)) { unreadable(null, `a For the brain line that is not the toggle's summary: ${line.slice(0, 60)}`); return; }
    if (ATTENDEES.test(bare)) return;
    const body = unwrapTags(line.replace(/^(?:[-*+]|\d+[.)])\s+/, ""));
    const choice = TOGGLE_SELECTION.exec(body);
    if (choice !== null) {
      const id = (choice[1] ?? "").toLowerCase();
      const raw = normalize(choice[2] ?? "");
      if (selections.has(id)) unreadable(id, "two Selection lines for one subject");
      else selections.set(id, raw);
      if (selectionOf(raw) === null) unreadable(id, `unreadable selection: ${raw}`);
      return;
    }
    const entry = QUOTE_ENTRY.exec(body);
    if (entry === null) {
      const markedId = /\[(s\d+\.i\d+)\]/i.exec(body)?.[1]?.toLowerCase();
      if (markedId !== undefined && controlInMarks(body)) unreadable(markedId, markedOnItem(line, markedId, true));
      else if (controlLike(body) || mixedScript(body)) unreadable(null, `unreadable selection control: ${line.slice(0, 60)}`);
      else if (/\[s\d+(?:\.i\d+)?\]/i.test(body)) unreadable(null, `a line with an id that is not an item: ${line.slice(0, 60)}`);
      return;
    }
    const id = (entry[2] ?? "").toLowerCase();
    let rest = entry[3] ?? "";
    const after = TOKEN.exec(rest);
    if (after !== null) rest = rest.slice(after[0].length);
    const depends = DEPENDS.exec(rest);
    const dependsOn = depends === null ? [] : [...(depends[1] ?? "").matchAll(/\[([^\]]+)\]/g)].map((match) => (match[1] ?? "").toLowerCase());
    if (depends !== null) rest = rest.slice(0, depends.index).trim();
    const other = normalize(rest.replace(QUOTE, " "));
    if (entry[1] !== undefined && after !== null) unreadable(id, "a selection token both before and after the id of a quote entry");
    else if (controlInMarks(rest)) unreadable(id, markedOnItem(line, id, true));
    else if ((after === null && looksLikeToken(rest)) || controlLike(other) || mixedScript(rest) || quotesControl(rest) || endsInControl(rest) || holdsControl(withoutQuotes(rest)) || nearDependsOn(rest)) unreadable(id, `unreadable item token in a quote entry: ${rest.slice(0, 40)}`);
    if (entries.has(id)) { problems.push({ code: "SELECTION_UNMAPPABLE", id, reason: "duplicate quote entry" }); return; }
    const token = entry[1] ?? after?.[1];
    entries.set(id, { explicit: token === undefined ? null : selectionOf(token), anchors: anchorsOf(rest), ...unreadQuote(rest, line), depends_on: dependsOn });
  }

  const subjectIds = new Set(subjects.map((entry) => entry.id));
  for (const [id, raw] of selections) {
    const subject = subjects.find((entry) => entry.id === id);
    if (subject === undefined) { unreadable(id, `a Selection line naming no subject heading of the page: [${id}]`); continue; }
    subject.raw = raw;
    subject.selection = selectionOf(raw) ?? "use";
  }
  for (const item of readable) {
    const named = subjectOfId(item.id);
    if (item.place === "tasks" && named !== "s0" && !subjectIds.has(named)) unreadable(item.id, `item ${item.id} names no subject heading of the page`);
  }
  for (const item of quickItems) if (item.subject !== null && subjectIds.has(item.subject)) unreadable(item.id, `item ${item.id} is not under its subject ${item.subject}`);

  const joined = new Set<string>();
  const items: Item[] = readable.map((item) => {
    const entry = entries.get(item.id);
    joined.add(item.id);
    if (entry === undefined) problems.push({ code: "NO_QUOTE_ENTRY", id: item.id, reason: "a readable line with no quote entry" });
    else { item.anchors = entry.anchors; item.depends_on = entry.depends_on; }
    return { id: item.id, subject: item.subject, explicit: entry?.explicit ?? null, waiting_on: item.track, text: item.text, anchors: item.anchors, ...unreadOf(entry), depends_on: item.depends_on, line: item.line };
  });
  for (const item of quickItems) {
    const entry = entries.get(item.id);
    joined.add(item.id);
    if (entry !== undefined) Object.assign(item, { explicit: entry.explicit, anchors: entry.anchors, ...unreadOf(entry), depends_on: entry.depends_on });
  }
  const orphans: Item[] = [];
  for (const [id, entry] of entries) {
    if (joined.has(id)) continue;
    problems.push({ code: "ORPHAN_QUOTE_ENTRY", id, reason: "a quote entry with no readable line" });
    const named = subjectOfId(id);
    orphans.push({ id, subject: named === "s0" ? null : named, explicit: entry.explicit, waiting_on: false, text: "", anchors: entry.anchors, ...unreadOf(entry), depends_on: entry.depends_on, line: "" });
  }

  const seen = new Set<string>();
  for (const id of [...subjects.map((entry) => entry.id), ...items.map((entry) => entry.id), ...quickItems.map((entry) => entry.id)]) {
    if (seen.has(id)) problems.push({ code: "SELECTION_UNMAPPABLE", id, reason: "duplicate id" });
    seen.add(id);
  }

  const counts = new Map<string, number>();
  for (const entry of quick) if (entry.follow_up) counts.set(entry.follow_up, (counts.get(entry.follow_up) ?? 0) + 1);
  for (const [id, count] of counts) if (count > 1) problems.push({ code: "DUPLICATE_FOLLOW_UP", id, reason: `${id} is on two to-dos: neither becomes a Task` });
  for (const entry of quick) entry.task = entry.follow_up != null && !entry.done && entry.text !== "" && counts.get(entry.follow_up) === 1;

  return {
    subjects, items, problems, lines, unnumbered, quick, quickItems, scopes, shape: "lean",
    readable: readable.map(({ line: _line, ...item }) => item), orphans, untagged_todos: untaggedTodos,
  };
}
