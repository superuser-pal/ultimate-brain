import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

import { BrainError } from "./errors.ts";
import { assertNoProblems, isRecord, type InputProblem } from "./input.ts";
import { modulesOf, taskFactoryProperty } from "./modules.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { rowInEnglish, spaceLanguage, taskOption } from "./space-names.ts";
import { normalize } from "./sync-snapshot.ts";
import { formatTimestamp, normalizeTimestamp } from "./time.ts";
import { findingsTexts } from "../text/findings.ts";
import { staysEnglish } from "../text/language.ts";
import { NOTION_TEXT, readPattern } from "../text/words.ts";

export const CLOSED_TASKS_PATH = "_assistant/closed-tasks.json";
export const READ_CAP = 50;
export const QUESTION_CAP = 10;

export const ANSWERS = ["waiting", "accepted", "taken", "declined", "skipped"] as const;
export type Answer = (typeof ANSWERS)[number];

export interface Bookmark { at: string; passed: string[] }
export interface Offer { page_id: string; seen: string; answer: Answer; at: string; source?: string }
export interface Store { bookmark: Bookmark | null; offers: Offer[] }

export interface ClosedText { yours: string; agents: string; unconverted: number }
export interface ClosedItem {
  page_id: string; title: string; state: "done" | "wont_do"; status: string; last_edited: string;
  projects: string[]; area: string | null; agent: boolean; offer: "waiting" | "accepted" | null; text?: ClosedText;
}
export interface ClosedPlan {
  as_of: string; start: boolean; bookmark: Bookmark | null;
  read: ClosedItem[]; left: number;
  left_out: { factory: number; tracked_question: number; document_asked: number; offered: number };
  reopened: string[]; gone: string[]; bookmark_after: Bookmark;
}

export interface ClosedInput { path: string; value: unknown }

export const compactId = (id: string): string => id.replaceAll("-", "").toLowerCase();
const fold = (value: string): string => value.trim().toLowerCase();
export const minuteOf = (time: string): string => `${new Date(time).toISOString().slice(0, 16)}:00Z`;
const stamp = (time: string): string => normalizeTimestamp(time) ?? time;

function unreadable(message: string): never {
  throw new BrainError("CLOSED_TASKS_UNREADABLE", `${CLOSED_TASKS_PATH} ${message}: fix or remove it, and the next catch-up starts again from today`);
}

export function readStore(root: string): Store {
  const path = join(root, CLOSED_TASKS_PATH);
  if (!existsSync(path)) return { bookmark: null, offers: [] };
  let value: unknown;
  try { value = JSON.parse(readFileSync(path, "utf8")); } catch { unreadable(staysEnglish("isn't readable JSON")); }
  if (!isRecord(value) || value.version !== 1 || Object.keys(value).some((key) => !["version", "bookmark", "offers"].includes(key))) unreadable(staysEnglish("isn't of version 1"));
  const bookmark = value.bookmark;
  if (!isRecord(bookmark) || normalizeTimestamp(bookmark.at) === undefined || !Array.isArray(bookmark.passed) || !bookmark.passed.every((id) => typeof id === "string" && id !== "")) unreadable(staysEnglish("has no bookmark of a time and a list of passed pages"));
  if (!Array.isArray(value.offers)) unreadable(staysEnglish("has no offers list"));
  const seen = new Set<string>();
  const offers: Offer[] = (value.offers as unknown[]).map((offer, index) => {
    if (!isRecord(offer) || typeof offer.page_id !== "string" || offer.page_id === "" || normalizeTimestamp(offer.seen) === undefined || normalizeTimestamp(offer.at) === undefined || !(ANSWERS as readonly string[]).includes(String(offer.answer))) unreadable(staysEnglish(`offer ${index} isn't { page_id, seen, answer, at }`));
    if ((offer.answer === "taken") !== (typeof offer.source === "string")) unreadable(staysEnglish(`offer ${index}: a taken offer, and only one, names its source`));
    if (seen.has(compactId(offer.page_id))) unreadable(staysEnglish(`repeats the page ${offer.page_id}`));
    seen.add(compactId(offer.page_id));
    return { page_id: offer.page_id, seen: stamp(String(offer.seen)), answer: offer.answer as Answer, at: stamp(String(offer.at)), ...(typeof offer.source === "string" ? { source: offer.source } : {}) };
  });
  return { bookmark: { at: stamp(String(bookmark.at)), passed: bookmark.passed as string[] }, offers };
}

export function serializeStore(store: { bookmark: Bookmark; offers: readonly Offer[] }): string {
  const offers = [...store.offers].sort((a, b) => compareCodePoints(a.page_id, b.page_id))
    .map(({ page_id, seen, answer, at, source }) => ({ page_id, seen, answer, at, ...(source === undefined ? {} : { source }) }));
  return `${JSON.stringify({ version: 1, bookmark: { at: store.bookmark.at, passed: [...store.bookmark.passed].sort(compareCodePoints) }, offers }, null, 2)}\n`;
}

export interface ClosedConfig {
  database: string; title: string; status: string; statusType: "status" | "select"; wontDo: string;
  asked: { done: string; wontDo: string }; rowInEnglish: (properties: Record<string, unknown>) => Record<string, unknown>;
  project: string; area: string; factory: string; documentAsked: string; agent: string;
}

export function closedConfig(config: Record<string, unknown>): ClosedConfig {
  const notion = isRecord(config.notion) ? config.notion : {};
  const tasks = isRecord(notion.tasks) ? notion.tasks : {};
  const properties = isRecord(tasks.properties) ? tasks.properties : {};
  const name = (key: string): string => typeof properties[key] === "string" ? (properties[key] as string) : "";
  const named = typeof tasks.wont_do_status === "string" && tasks.wont_do_status.trim() !== "" ? tasks.wont_do_status : undefined;
  const space = spaceLanguage(config);
  return {
    database: typeof tasks.database === "string" ? tasks.database : "",
    title: name("title"), status: name("status"), statusType: tasks.status_type === "status" ? "status" : "select",
    wontDo: named ?? "Won't Do",
    asked: { done: taskOption(space, "Status", "Done"), wontDo: named ?? taskOption(space, "Status", "Won't Do") },
    rowInEnglish: (row) => rowInEnglish(config, "tasks", row),
    project: name("project"), area: name("area"), factory: modulesOf(config).factories ? taskFactoryProperty(config) : "",
    documentAsked: name("document_asked"), agent: name("agent"),
  };
}

export function closedQuery(config: ClosedConfig, at: string): Record<string, unknown> {
  const status = (value: string) => ({ property: config.status, [config.statusType]: { equals: value } });
  return {
    filter: { and: [{ or: [status(config.asked.done), status(config.asked.wontDo)] }, { timestamp: "last_edited_time", last_edited_time: { on_or_after: at } }] },
    sorts: [{ timestamp: "last_edited_time", direction: "ascending" }],
    page_size: 100,
  };
}

export function stateOf(status: unknown, config: ClosedConfig): "done" | "wont_do" | null {
  if (typeof status !== "string" || status.trim() === "") return null;
  if (fold(status) === fold(config.wontDo)) return "wont_do";
  return fold(status) === "done" ? "done" : null;
}

const RICH_TYPES: Record<string, (text: string, block: Record<string, unknown>) => string> = {
  paragraph: (text) => text,
  heading_1: (text) => `# ${text}`,
  heading_2: (text) => `## ${text}`,
  heading_3: (text) => `### ${text}`,
  bulleted_list_item: (text) => `- ${text}`,
  numbered_list_item: (text) => `1. ${text}`,
  to_do: (text, block) => `- [${isRecord(block.to_do) && block.to_do.checked === true ? "x" : " "}] ${text}`,
  quote: (text) => `> ${text}`,
  callout: (text, block) => {
    const icon = isRecord(block.callout) && isRecord(block.callout.icon) && typeof block.callout.icon.emoji === "string" ? `${block.callout.icon.emoji} ` : "";
    return `> ${icon}${text}`;
  },
  toggle: (text) => text,
  code: (text) => text,
};
const LIST_TYPES = new Set(["bulleted_list_item", "numbered_list_item", "to_do", "toggle"]);
const HEADING = /^heading_([123])$/;

function richText(segments: unknown): string {
  if (!Array.isArray(segments)) return "";
  return segments.map((segment) => {
    if (!isRecord(segment)) return "";
    const plain = typeof segment.plain_text === "string" ? segment.plain_text : isRecord(segment.text) && typeof segment.text.content === "string" ? segment.text.content : "";
    if (segment.type === "mention" && isRecord(segment.mention) && isRecord(segment.mention.page) && typeof segment.mention.page.id === "string") return `[${plain}](notion-page:${segment.mention.page.id})`;
    const notes = isRecord(segment.annotations) ? segment.annotations : {};
    let out = plain;
    if (out === "") return out;
    if (notes.code === true) out = `\`${out}\``;
    if (notes.bold === true) out = `**${out}**`;
    if (notes.italic === true) out = `*${out}*`;
    if (notes.strikethrough === true) out = `~~${out}~~`;
    const link = isRecord(segment.text) && isRecord(segment.text.link) && typeof segment.text.link.url === "string" ? segment.text.link.url : typeof segment.href === "string" ? segment.href : null;
    return link === null ? out : `[${out}](${link})`;
  }).join("");
}

interface Entry { owner: "yours" | "agents"; heading: number; list: boolean; lines: string[] }

export function pageTexts(pageId: string, children: ReadonlyMap<string, unknown[]>, problems: InputProblem[]): ClosedText {
  let unconverted = 0;
  const walk = (parent: string, depth: number, inherited: "agents" | null): Entry[] => {
    const entries: Entry[] = [];
    for (const block of children.get(compactId(parent)) ?? []) {
      if (!isRecord(block) || typeof block.type !== "string" || block.type === "divider") continue;
      const type = block.type;
      const convert = RICH_TYPES[type];
      if (convert === undefined) { unconverted += 1; continue; }
      const body = isRecord(block[type]) ? block[type] as Record<string, unknown> : {};
      const text = richText(body.rich_text);
      const owner = inherited ?? ownerOf(block, text);
      const heading = HEADING.exec(type);
      const indent = "  ".repeat(depth);
      let inner: Entry[] = [];
      if (block.has_children === true) {
        if (!children.has(compactId(String(block.id)))) problems.push({ pointer: "", message: `block ${String(block.id)} of page ${pageId} has children: save their read as blocks.${String(block.id)}.1.json` });
        else inner = walk(String(block.id), LIST_TYPES.has(type) && type !== "toggle" ? depth + 1 : depth, owner === "agents" ? "agents" : null);
      }
      if (type === "toggle") {
        if (text.trim() === "" && inner.length === 0) continue;
        entries.push({ owner, heading: 0, list: true, lines: [`${indent}<details>`, staysEnglish(`${indent}<summary>${text}</summary>`)] }, ...inner, { owner, heading: 0, list: true, lines: [`${indent}</details>`] });
        continue;
      }
      if (type === "code") { if (text.trim() !== "") entries.push({ owner, heading: 0, list: false, lines: ["```" + (typeof body.language === "string" ? body.language : ""), ...text.split("\n"), "```"] }); }
      else if (text.trim() !== "") entries.push({ owner, heading: heading === null ? 0 : Number(heading[1]), list: LIST_TYPES.has(type), lines: convert(text, block).split("\n").map((line) => `${indent}${line}`) });
      entries.push(...inner);
    }
    return entries;
  };
  const entries = walk(pageId, 0, null);
  const textOf = (owner: "yours" | "agents"): string => {
    const kept = entries.filter((entry, index) => {
      if (entry.owner !== owner) return false;
      if (entry.heading === 0) return true;
      for (const next of entries.slice(index + 1)) {
        if (next.heading !== 0 && next.heading <= entry.heading) return false;
        if (next.heading === 0 && next.owner === owner) return true;
      }
      return false;
    });
    let out = "";
    kept.forEach((entry, index) => {
      if (index > 0) out += entry.list && kept[index - 1]!.list ? "\n" : "\n\n";
      out += entry.lines.join("\n");
    });
    return out === "" ? "" : `${out}\n`;
  };
  return { yours: textOf("yours"), agents: textOf("agents"), unconverted };
}

function ownerOf(block: Record<string, unknown>, text: string): "yours" | "agents" {
  const author = isRecord(block.created_by) ? block.created_by.type : undefined;
  if (author === "bot") return "agents";
  return block.type === "paragraph" && new RegExp(`^${readPattern(NOTION_TEXT.done_by_the_brain)}, `).test(text) ? "agents" : "yours";
}

interface Row { page_id: string; last_edited: string; status: unknown; properties: Record<string, unknown> }

const BLOCKS_FILE = /^blocks\.([0-9a-fA-F-]{32,36})\.([1-9]\d*)\.json$/;

export function planClosed(inputs: readonly ClosedInput[], context: { config: ClosedConfig; notes: readonly Note[]; store: Store; now: Date }): ClosedPlan {
  const { config, notes, store, now } = context;
  const bookmark = store.bookmark!;
  const problems: InputProblem[] = [];
  const rows = new Map<string, Row & { byQuery: boolean }>();
  const gone = new Set<string>();
  const blockPages = new Map<string, Array<{ page: number; results: unknown[]; more: boolean }>>();
  let lists = 0; let finished = false;
  const database = compactId(config.database);

  const addPage = (page: unknown, pointer: string, byQuery: boolean): void => {
    if (!isRecord(page) || page.object !== "page" || typeof page.id !== "string") { problems.push({ pointer, message: "must be a page object" }); return; }
    const parent = isRecord(page.parent) ? page.parent.database_id : undefined;
    if (typeof parent !== "string" || compactId(parent) !== database) { problems.push({ pointer: `${pointer}/parent`, message: "is not a page of the mapped tasks database" }); return; }
    if (page.in_trash === true || page.archived === true) { gone.add(compactId(page.id)); return; }
    const edited = normalizeTimestamp(page.last_edited_time);
    if (edited === undefined || !isRecord(page.properties)) { problems.push({ pointer, message: "has no last_edited_time or properties" }); return; }
    const properties: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(page.properties)) if (isRecord(value)) { const read = normalize(value, () => undefined); if (read !== undefined) properties[name] = read; }
    const key = compactId(page.id);
    const seen = rows.get(key);
    if (seen === undefined || Date.parse(edited) >= Date.parse(seen.last_edited)) rows.set(key, { page_id: page.id, last_edited: edited, status: config.status === "" ? undefined : properties[config.status], properties: config.rowInEnglish(properties), byQuery: byQuery || (seen?.byQuery ?? false) });
    else if (byQuery) seen.byQuery = true;
  };

  for (const input of inputs) {
    const at = `${input.path}#`;
    const file = BLOCKS_FILE.exec(basename(input.path));
    if (file !== null) {
      const value = input.value;
      if (!isRecord(value) || value.object !== "list" || !Array.isArray(value.results)) { problems.push({ pointer: at, message: "a blocks file must hold a block-children reply" }); continue; }
      const pages = blockPages.get(compactId(file[1]!)) ?? [];
      pages.push({ page: Number(file[2]), results: value.results, more: value.has_more === true });
      blockPages.set(compactId(file[1]!), pages);
      continue;
    }
    const value = input.value;
    if (isRecord(value) && value.object === "list" && Array.isArray(value.results)) {
      lists += 1; if (value.has_more !== true) finished = true;
      value.results.forEach((page, index) => addPage(page, `${at}/results/${index}`, true));
    } else if (isRecord(value) && value.object === "page") addPage(value, at, false);
    else if (isRecord(value) && Object.keys(value).length === 1 && Array.isArray(value.gone) && value.gone.every((id) => typeof id === "string")) for (const id of value.gone as string[]) gone.add(compactId(id));
    else problems.push({ pointer: at, message: "is neither a query reply, a page, a { \"gone\": [...] } file nor a blocks file" });
  }
  if (lists === 0 || !finished) problems.push({ pointer: "", message: "INCOMPLETE_READ: save every page of the closed-tasks query, one file each (follow next_cursor until it is null)" });
  const offers = new Map(store.offers.map((offer) => [compactId(offer.page_id), offer]));
  const byId = store.offers.filter((offer) => offer.answer === "waiting" || offer.answer === "accepted");
  for (const offer of byId) if (!rows.has(compactId(offer.page_id)) && !gone.has(compactId(offer.page_id))) problems.push({ pointer: "", message: `the page ${offer.page_id} of an offer waiting is neither read by id nor named in a { "gone": [...] } file` });

  const children = new Map<string, unknown[]>();
  for (const [id, pages] of blockPages) {
    const sorted = pages.sort((a, b) => a.page - b.page);
    if (!sorted.every((entry, index) => entry.page === index + 1 && entry.more === (index < sorted.length - 1))) problems.push({ pointer: "", message: `INCOMPLETE_READ: the blocks of ${id} did not finish: save pages 1 to the last` });
    children.set(id, sorted.flatMap((entry) => entry.results));
  }
  assertNoProblems(problems);

  const tracked = new Set(notes.filter((note) => note.type === "question" && note.attributes.answer === undefined && note.attributes.dropped === undefined && note.attributes.lifecycle !== "archived" && typeof note.attributes.task === "string").map((note) => compactId(String(note.attributes.task))));
  const noteOf = (type: string, page: string): string | undefined => notes.find((note) => note.type === type && typeof note.attributes.notion === "string" && compactId(note.attributes.notion) === compactId(page))?.id;
  const pagesOf = (row: Row, name: string): string[] => name === "" || !Array.isArray(row.properties[name]) ? [] : (row.properties[name] as unknown[]).filter((id): id is string => typeof id === "string");
  const passedNow = new Set(bookmark.passed.map(compactId));
  const before = (row: Row): boolean => Date.parse(row.last_edited) < Date.parse(bookmark.at) || (minuteOf(row.last_edited) === bookmark.at && passedNow.has(compactId(row.page_id)));

  const leftOut = { factory: 0, tracked_question: 0, document_asked: 0, offered: 0 };
  const reopened: string[] = [];
  const goneOffers = byId.filter((offer) => gone.has(compactId(offer.page_id))).map((offer) => offer.page_id);
  const firstOffers: ClosedItem[] = [];
  const candidates: ClosedItem[] = [];
  const dealt = new Set<string>();
  const inRange: Row[] = [];

  for (const [key, row] of [...rows.entries()].sort(([, a], [, b]) => Date.parse(a.last_edited) - Date.parse(b.last_edited) || compareCodePoints(compactId(a.page_id), compactId(b.page_id)))) {
    const offer = offers.get(key);
    const pending = offer !== undefined && (offer.answer === "waiting" || offer.answer === "accepted");
    const state = stateOf(config.status === "" ? undefined : row.properties[config.status], config);
    if (state === null) { if (pending) reopened.push(offer.page_id); continue; }
    const counted = row.byQuery && !before(row);
    if (!counted && !pending) continue;
    if (counted) inRange.push(row);
    const factory = pagesOf(row, config.factory).length > 0;
    const reason = factory ? "factory" : tracked.has(key) ? "tracked_question" : config.documentAsked !== "" && row.properties[config.documentAsked] === true ? "document_asked" : null;
    if (reason !== null) { leftOut[reason] += 1; dealt.add(key); if (pending) reopened.push(offer.page_id); continue; }
    const unchanged = offer !== undefined && offer.seen === row.last_edited;
    if (unchanged && !pending) { leftOut.offered += 1; dealt.add(key); continue; }
    const title = config.title === "" ? undefined : row.properties[config.title];
    const projects = [...new Set(pagesOf(row, config.project).map((page) => noteOf("project", page)).filter((id): id is string => id !== undefined))].sort(compareCodePoints);
    const area = pagesOf(row, config.area).map((page) => noteOf("area", page)).find((id): id is string => id !== undefined) ?? null;
    const item: ClosedItem = {
      page_id: row.page_id, title: typeof title === "string" ? title : "", state, status: String(row.status), last_edited: row.last_edited,
      projects, area, agent: config.agent !== "" && typeof row.properties[config.agent] === "string" && fold(row.properties[config.agent] as string) === "brain",
      offer: unchanged && pending ? (offer.answer as "waiting" | "accepted") : null,
    };
    if (item.offer !== null) firstOffers.push(item); else candidates.push(item);
  }

  const ordered = [...firstOffers.filter((item) => item.offer === "accepted"), ...firstOffers.filter((item) => item.offer === "waiting"), ...candidates];
  const read = ordered.slice(0, READ_CAP);
  for (const item of read) dealt.add(compactId(item.page_id));
  for (const item of read) if (children.has(compactId(item.page_id))) item.text = pageTexts(item.page_id, children, problems);
  assertNoProblems(problems);

  const asOf = formatTimestamp(now);
  const firstOpen = inRange.find((row) => !dealt.has(compactId(row.page_id)));
  let after: Bookmark;
  if (firstOpen === undefined) after = { at: minuteOf(asOf), passed: [] };
  else {
    const at = minuteOf(firstOpen.last_edited);
    const passed = inRange.filter((row) => minuteOf(row.last_edited) === at && dealt.has(compactId(row.page_id))).map((row) => row.page_id);
    after = { at, passed: [...new Set([...(at === bookmark.at ? bookmark.passed : []), ...passed])].sort(compareCodePoints) };
  }
  if (Date.parse(after.at) < Date.parse(bookmark.at)) after = bookmark;
  return { as_of: asOf, start: false, bookmark, read, left: ordered.length - read.length, left_out: leftOut, reopened: reopened.sort(compareCodePoints), gone: goneOffers.sort(compareCodePoints), bookmark_after: after };
}

export interface Judged { page_id: string; keep?: string; by?: "agent"; why?: true; nothing?: "empty" | "tracking" | "known" | "no_reason" }

export function parsePlan(value: unknown): ClosedPlan {
  const data = isRecord(value) && isRecord(value.data) ? value.data : value;
  const ok = isRecord(data) && Array.isArray(data.read) && "bookmark" in data && isRecord(data.bookmark_after) && Array.isArray(data.reopened) && Array.isArray(data.gone)
    && data.read.every((item) => isRecord(item) && typeof item.page_id === "string" && normalizeTimestamp(item.last_edited) !== undefined && (item.state === "done" || item.state === "wont_do"));
  if (!ok) throw new BrainError("INPUT_INVALID", "--plan must be the reply of brain sync closed --input …", [{ pointer: "", message: "is not a plan of sync closed" }]);
  return data as unknown as ClosedPlan;
}

export function questionOf(plan: ClosedPlan, value: unknown, notes: readonly Note[], from: number): { text: string; shown: Array<{ letter: string; page_id: string }>; waiting: string[]; passed: string[]; total: number } {
  const asked = plan.read.filter((item) => item.offer !== "accepted");
  const byPage = new Map(asked.map((item) => [compactId(item.page_id), item]));
  const problems: InputProblem[] = [];
  const items = isRecord(value) && Array.isArray(value.items) && Object.keys(value).length === 1 ? value.items : null;
  if (items === null) assertNoProblems([{ pointer: "", message: "must be { \"items\": [...] }" }]);
  const judged = new Map<string, Judged>();
  items!.forEach((raw, index) => {
    const at = `/items/${index}`;
    if (!isRecord(raw) || typeof raw.page_id !== "string") { problems.push({ pointer: at, message: "must have a page_id" }); return; }
    const key = compactId(raw.page_id);
    const item = byPage.get(key);
    if (item === undefined) { problems.push({ pointer: `${at}/page_id`, message: "is no page of the plan's read to ask about" }); return; }
    if (judged.has(key)) { problems.push({ pointer: `${at}/page_id`, message: "is listed twice" }); return; }
    const extra = Object.keys(raw).filter((name) => !["page_id", "keep", "by", "why", "nothing"].includes(name));
    if (extra.length > 0) problems.push({ pointer: `${at}/${extra[0]}`, message: "unknown key" });
    const kinds = ["keep", "why", "nothing"].filter((name) => raw[name] !== undefined);
    if (kinds.length !== 1) { problems.push({ pointer: at, message: "holds exactly one of keep, why and nothing" }); return; }
    if (raw.keep !== undefined && (typeof raw.keep !== "string" || raw.keep.trim() === "" || raw.keep.includes("\n"))) problems.push({ pointer: `${at}/keep`, message: "must be one line, not empty" });
    if (raw.by !== undefined && (raw.by !== "agent" || raw.keep === undefined)) problems.push({ pointer: `${at}/by`, message: "is \"agent\", beside keep" });
    if (raw.why !== undefined && (raw.why !== true || item.state !== "wont_do" || item.projects.length === 0)) problems.push({ pointer: `${at}/why`, message: "is true, only on a Won't Do task with a project" });
    if (raw.nothing !== undefined && !["empty", "tracking", "known", "no_reason"].includes(String(raw.nothing))) problems.push({ pointer: `${at}/nothing`, message: "is empty, tracking, known or no_reason" });
    judged.set(key, raw as unknown as Judged);
  });
  for (const item of asked) if (!judged.has(compactId(item.page_id))) problems.push({ pointer: "/items", message: `has no entry for ${item.page_id}` });
  assertNoProblems(problems);

  const entry = (item: ClosedItem) => judged.get(compactId(item.page_id))!;
  const offered = [
    ...asked.filter((item) => item.state === "wont_do" && entry(item).keep !== undefined),
    ...asked.filter((item) => item.state === "wont_do" && entry(item).why === true),
    ...asked.filter((item) => item.state === "done" && entry(item).keep !== undefined),
  ];
  const passed = asked.filter((item) => entry(item).nothing !== undefined).map((item) => item.page_id);
  const start = from - 1;
  const window = offered.slice(start, start + QUESTION_CAP);
  const titleOf = (id: string): string => { const note = notes.find((n) => n.id === id); return typeof note?.attributes.title === "string" ? note.attributes.title : id; };
  const said = findingsTexts().closed;
  const lines = window.map((item, index) => {
    const letter = String.fromCharCode(97 + index);
    const judgement = entry(item);
    const agent = item.agent || judgement.by === "agent";
    const label = item.state === "done" && agent ? said.by_agent(item.status) : item.status;
    const place = item.projects[0] ?? item.area;
    const body = judgement.why === true ? said.no_reason : said.keep(judgement.keep!.trim(), item.state === "wont_do", place === undefined || place === null ? undefined : titleOf(place));
    return `  ${letter}) ${item.title} (${label}): ${body}`;
  });
  const more = offered.length - start - window.length;
  const text = window.length === 0 ? "" : [
    said.heading(offered.length),
    ...lines,
    ...(more > 0 ? [said.more(more)] : []),
    said.ask,
  ].join("\n") + "\n";
  return {
    text, shown: window.map((item, index) => ({ letter: String.fromCharCode(97 + index), page_id: item.page_id })),
    waiting: offered.slice(start + window.length).map((item) => item.page_id), passed, total: offered.length,
  };
}

export const RECORD_ANSWERS = ["passed", "waiting", "accepted", "declined", "skipped"] as const;

export function recordAnswers(store: Store, plan: ClosedPlan, value: unknown, now: Date): { store: { bookmark: Bookmark; offers: Offer[] }; removed: number } {
  const same = (a: Bookmark | null, b: Bookmark | null): boolean => a === null || b === null ? a === b : a.at === b.at && [...a.passed].map(compactId).sort().join() === [...b.passed].map(compactId).sort().join();
  if (!same(plan.bookmark, store.bookmark)) throw new BrainError("PLAN_STALE", "This plan was made from another bookmark: a later run recorded since. Run brain sync closed again.");
  const answers = isRecord(value) && Array.isArray(value.answers) && Object.keys(value).length === 1 ? value.answers : null;
  if (answers === null) assertNoProblems([{ pointer: "", message: "must be { \"answers\": [...] } with --plan" }]);
  const byPage = new Map(plan.read.map((item) => [compactId(item.page_id), item]));
  const problems: InputProblem[] = [];
  const given = new Map<string, string>();
  answers!.forEach((raw, index) => {
    const at = `/answers/${index}`;
    if (!isRecord(raw) || typeof raw.page_id !== "string" || Object.keys(raw).some((key) => key !== "page_id" && key !== "answer")) { problems.push({ pointer: at, message: "must be { page_id, answer }" }); return; }
    const key = compactId(raw.page_id);
    const item = byPage.get(key);
    if (item === undefined) { problems.push({ pointer: `${at}/page_id`, message: "is no page the plan read" }); return; }
    if (given.has(key)) { problems.push({ pointer: `${at}/page_id`, message: "is listed twice" }); return; }
    if (!(RECORD_ANSWERS as readonly string[]).includes(String(raw.answer))) problems.push({ pointer: `${at}/answer`, message: `must be one of ${RECORD_ANSWERS.join(", ")}` });
    else if (item.offer === "accepted" && raw.answer !== "accepted" && raw.answer !== "passed") problems.push({ pointer: `${at}/answer`, message: "a yes already given is accepted (still to take in) or passed" });
    given.set(key, String(raw.answer));
  });
  for (const item of plan.read) if (!given.has(compactId(item.page_id))) problems.push({ pointer: "/answers", message: `has no answer for ${item.page_id}: every page the run read needs one` });
  assertNoProblems(problems);

  const offers = new Map(store.offers.map((offer) => [compactId(offer.page_id), offer]));
  let removed = 0;
  const remove = (id: string) => { if (offers.delete(compactId(id))) removed += 1; };
  for (const id of [...plan.reopened, ...plan.gone]) remove(id);
  const at = formatTimestamp(now);
  for (const item of plan.read) {
    const answer = given.get(compactId(item.page_id))!;
    if (answer === "passed") { remove(item.page_id); continue; }
    offers.set(compactId(item.page_id), { page_id: item.page_id, seen: stamp(item.last_edited), answer: answer as Answer, at });
  }
  return { store: { bookmark: plan.bookmark_after, offers: [...offers.values()] }, removed };
}

export function recordTaken(store: Store, value: unknown, notes: readonly Note[], now: Date): { bookmark: Bookmark; offers: Offer[] } {
  if (store.bookmark === null) throw new BrainError("INPUT_INVALID", "No offer is recorded yet", [{ pointer: "/taken", message: "no offer is recorded yet" }]);
  const taken = isRecord(value) && Array.isArray(value.taken) && Object.keys(value).length === 1 ? value.taken : null;
  if (taken === null) assertNoProblems([{ pointer: "", message: "must be { \"taken\": [...] } without --plan" }]);
  const offers = new Map(store.offers.map((offer) => [compactId(offer.page_id), offer]));
  const problems: InputProblem[] = [];
  const at = formatTimestamp(now);
  taken!.forEach((raw, index) => {
    const pointer = `/taken/${index}`;
    if (!isRecord(raw) || typeof raw.page_id !== "string" || typeof raw.source !== "string" || Object.keys(raw).length !== 2) { problems.push({ pointer, message: "must be { page_id, source }" }); return; }
    const offer = offers.get(compactId(raw.page_id));
    if (offer?.answer !== "accepted") { problems.push({ pointer: `${pointer}/page_id`, message: "has no offer accepted" }); return; }
    const source = notes.find((note) => note.id === raw.source);
    if (source === undefined || source.type !== "source" || source.attributes.kind !== "task" || typeof source.attributes.source_key !== "string" || compactId(source.attributes.source_key.replace(/^notion:/, "")) !== compactId(raw.page_id)) {
      throw new BrainError("UNKNOWN_ID", `${pointer}/source: ${raw.source} is no task source of ${raw.page_id}`, [{ pointer: `${pointer}/source`, message: `no task source keyed notion:${raw.page_id}` }]);
    }
    offers.set(compactId(raw.page_id), { ...offer, answer: "taken", at, source: raw.source });
  });
  assertNoProblems(problems);
  return { bookmark: store.bookmark, offers: [...offers.values()] };
}
