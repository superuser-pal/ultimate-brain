import { createHash } from "node:crypto";

import type { PassList, PullApp, SourceRule } from "./connected.ts";
import { orderedRoles, type DatabaseEntry, type Role } from "./databases.ts";
import { assertNoProblems, escapePointer, isRecord, unknownKeys, type InputProblem } from "./input.ts";
import type { Note } from "./notes.ts";
import { withoutKeys } from "./pulled-keys.ts";

export type PullRule =
  | { name: PullApp; kind: PullApp; rule: SourceRule }
  | { name: string; kind: "notion" | "sheets"; entry: DatabaseEntry };

export const UNREAD_KINDS = ["image", "video", "audio", "archive", "other"] as const;

type UnreadKind = (typeof UNREAD_KINDS)[number];

interface ListedItem {
  id?: string;
  row?: number;
  tags: string[];
  changed?: string;
  mime?: string;
  path?: string;
  values?: Partial<Record<Role, string>>;
  never?: true;
}

export interface PlannedItem {
  key: string;
  id?: string;
  row?: number;
  path?: string;
  mime?: string;
  changed?: string;
  body?: string;
  digest: string;
  never_digest: string;
  replaces: string | null;
}

interface JudgedItem {
  listed: ListedItem;
  planned: PlannedItem;
  contentHash: string | undefined;
}

export interface PullPlan {
  rule: string;
  refused: boolean;
  untagged: number;
  listed: number;
  forgotten: number;
  left_out: number;
  duplicate: number;
  passed: number;
  repeated: Array<{ row: number; title: string; first: number }>;
  unread: Partial<Record<UnreadKind, number>>;
  stale: string[];
  batches: Array<{ area: string; items: PlannedItem[] }>;
  taken: number;
  left: number;
}

const IDS: Readonly<Record<PullRule["kind"], RegExp | null>> = {
  gmail: /^[0-9A-Za-z_-]+$/,
  drive: /^[0-9A-Za-z_-]+$/,
  slack: /^[0-9A-Z]+\/[0-9]+\.[0-9]+$/,
  teams: /^[0-9A-Za-z:._@=-]+\/[0-9]+$/,
  calendar: /^[0-9A-Za-z_-]+$/,
  notion: /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/,
  sheets: null,
};
const UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const DRIVE_PATH = /^(?!\/)(?!.*(^|\/)\.\.(\/|$)).+$/;
const DRIVE_FOLDER = "application/vnd.google-apps.folder";
const ARCHIVES = new Set(["application/zip", "application/x-tar", "application/gzip", "application/x-7z-compressed", "application/vnd.rar"]);
const READABLE = new Set([
  "application/pdf", "application/json", "application/rtf", "application/epub+zip",
  "application/vnd.google-apps.document", "application/vnd.google-apps.spreadsheet", "application/vnd.google-apps.presentation",
  "application/msword", "application/vnd.ms-excel", "application/vnd.ms-powerpoint",
]);

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isRow(rule: PullRule): rule is Extract<PullRule, { entry: DatabaseEntry }> {
  return "entry" in rule;
}

function isChat(rule: PullRule): boolean {
  return rule.kind === "slack" || rule.kind === "teams";
}

function tagOf(rule: PullRule): string {
  return isRow(rule) ? "checked" : rule.rule.tag;
}

function carriesTag(rule: PullRule, item: ListedItem): boolean {
  const tag = tagOf(rule);
  return item.tags.includes(tag) && (!isChat(rule) || item.id!.startsWith(`${tag}/`));
}

function neverLines(rule: PullRule): string[] {
  return (isRow(rule) ? rule.entry.never : rule.rule.never) ?? [];
}

export function checkListing(rule: PullRule, input: unknown): ListedItem[] {
  if (!isRecord(input)) assertNoProblems([{ pointer: "", message: "must be an object with an items list" }]);
  const record = input as Record<string, unknown>;
  const problems = unknownKeys(record, ["items"], "");
  if (!Array.isArray(record.items)) problems.push({ pointer: "/items", message: "must be a list" });
  else record.items.forEach((item, index) => problems.push(...itemProblems(rule, item, `/items/${index}`)));
  assertNoProblems(problems);
  return record.items as ListedItem[];
}

function itemProblems(rule: PullRule, item: unknown, pointer: string): InputProblem[] {
  if (!isRecord(item)) return [{ pointer, message: "must be an object" }];
  const problems = unknownKeys(item, ["id", "row", "tags", "changed", "mime", "path", "values", "never"], pointer);
  const at = (key: string, message: string) => problems.push({ pointer: `${pointer}/${key}`, message });
  const only = (key: string, wanted: boolean, valid: (value: unknown) => boolean, message: string) => {
    if (!wanted && item[key] !== undefined) at(key, `goes on no item of ${rule.name}`);
    else if (wanted && !valid(item[key])) at(key, message);
  };
  const matches = (pattern: RegExp) => (value: unknown) => typeof value === "string" && pattern.test(value);
  const pattern = IDS[rule.kind];
  only("id", pattern !== null, matches(pattern ?? /^$/), "must be the app's own id of the item");
  only("row", rule.kind === "sheets", (value) => Number.isInteger(value) && (value as number) >= 1, "must be the row's number in the tab");
  only("changed", !isRow(rule), (value) => matches(UTC)(value) && !Number.isNaN(Date.parse(value as string)), "must be a UTC time, YYYY-MM-DDThh:mm:ssZ");
  only("mime", rule.kind === "drive", (value) => typeof value === "string" && value !== "", "must be the file's MIME type");
  only("path", rule.kind === "drive", matches(DRIVE_PATH), "must be the file's path under the rule's folder, with forward slashes");
  if (rule.kind === "drive" && item.mime === DRIVE_FOLDER) at("mime", "is a folder: leave it out of the list");
  if (!Array.isArray(item.tags) || item.tags.some((tag) => typeof tag !== "string")) at("tags", "must be the list of the item's tags");
  else if (isRow(rule) && (item.tags.length !== 1 || !["checked", "unchecked"].includes(String(item.tags[0])))) at("tags", "must be checked or unchecked");
  if (item.never !== undefined && item.never !== true) at("never", "must be true, or absent");
  if (!isRow(rule)) only("values", false, () => false, "");
  else if (!isRecord(item.values)) at("values", "must hold the row's mapped values");
  else {
    const mapped = orderedRoles(rule.entry.map ?? {}).map(([role]) => role as string).filter((role) => role !== "tag");
    if (item.values.title === undefined) at("values/title", "is required");
    for (const [role, value] of Object.entries(item.values)) {
      if (!mapped.includes(role)) at(`values/${escapePointer(role)}`, "is not a mapped role");
      else if (typeof value !== "string" || /[\r\n]/.test(value)) at(`values/${role}`, "must be a string on one line");
    }
  }
  return problems;
}

function rowBody(values: Partial<Record<Role, string>>): string {
  const lines = (["title", "status", "due", "project", "area", "owner"] as const).filter((role) => (values[role] ?? "").trim() !== "");
  return lines.map((role) => `${role.charAt(0).toUpperCase()}${role.slice(1)}: ${values[role]!}\n`).join("");
}

function dashed(pageId: string): string {
  return pageId.replaceAll("-", "").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

function keyOf(rule: PullRule, item: ListedItem): string {
  if (!isRow(rule)) return `app:${rule.kind}/${item.id!}`;
  if (rule.kind === "notion") return `notion:${dashed(item.id!)}`;
  return `app:sheets/${rule.entry.id!}/${sha256(`${rule.entry.sheet!}\n${withoutKeys(item.values!.title!)}`).slice(0, 16)}`;
}

function judge(rule: PullRule, listed: ListedItem): JudgedItem {
  const key = keyOf(rule, listed);
  const body = isRow(rule) ? rowBody(listed.values!) : undefined;
  const contentHash = body === undefined ? undefined : `sha256:${sha256(withoutKeys(body))}`;
  const stamp = contentHash ?? listed.changed!;
  const { id, row, path, mime, changed } = listed;
  return {
    listed,
    contentHash,
    planned: {
      key, ...(id === undefined ? { row } : { id }), ...(path === undefined ? {} : { path, mime }), ...(changed === undefined ? {} : { changed }), ...(body === undefined ? {} : { body }),
      digest: `sha256:${sha256(`${key}\n${stamp}`)}`,
      never_digest: `sha256:${sha256(`${key}\n${stamp}\n${neverLines(rule).join("\n")}`)}`,
      replaces: null,
    },
  };
}

function oncePerItem(rule: PullRule, items: readonly ListedItem[]): ListedItem[] {
  const once = new Map<string | number, ListedItem>();
  for (const item of items) {
    const identity = item.row ?? keyOf(rule, item);
    const before = once.get(identity);
    if (before === undefined) {
      once.set(identity, item);
      continue;
    }
    const later = item.changed !== undefined && time(item.changed) > time(before.changed!) ? item : before;
    const never = item.never ?? before.never;
    once.set(identity, { ...later, ...(never === undefined ? {} : { never }) });
  }
  return [...once.values()];
}

function time(value: string): number {
  return Date.parse(value);
}

function newestSource(notes: readonly Note[], key: string): Note | undefined {
  const sources = notes.filter((note) => note.type === "source");
  const next = new Map(sources.flatMap((note) => (typeof note.attributes.replaces === "string" ? [[note.attributes.replaces, note] as const] : [])));
  const ends = sources.filter((note) => note.attributes.source_key === key).map((note) => {
    const seen = new Set<string>();
    let current = note;
    for (let later = next.get(current.id); later !== undefined && !seen.has(later.id); later = next.get(current.id)) {
      seen.add(later.id);
      current = later;
    }
    return current;
  });
  return ends.sort((a, b) => time(String(b.attributes.captured)) - time(String(a.attributes.captured)))[0];
}

function alreadyIn(rule: PullRule, item: JudgedItem, source: Note): boolean {
  if (isChat(rule)) return true;
  if (isRow(rule)) return source.attributes.content_hash === item.contentHash;
  return time(item.planned.changed!) <= time(String(source.attributes.captured));
}

function unreadKind(mime: string): UnreadKind | undefined {
  const type = mime.split(";")[0]!.trim().toLowerCase();
  const family = type.split("/")[0]!;
  if (family === "image" || family === "video" || family === "audio") return family;
  if (ARCHIVES.has(type)) return "archive";
  return family === "text" || READABLE.has(type) || type.startsWith("application/vnd.openxmlformats-officedocument.") ? undefined : "other";
}

function areaOf(rule: PullRule, item: ListedItem): string {
  if (isRow(rule)) return (rule.entry.area ?? rule.entry.project)!;
  const nearest = item.tags.map((folder) => rule.rule.areas?.find((entry) => entry.folder === folder)).find((entry) => entry !== undefined);
  return nearest?.area ?? rule.rule.area;
}

interface Group {
  area: string;
  failed: boolean;
  items: PlannedItem[];
}

function grouped(rule: PullRule, items: readonly JudgedItem[], failed: ReadonlySet<string>): Group[] {
  const groups = new Map<string, Group>();
  for (const { listed, planned } of items) {
    const group = { area: areaOf(rule, listed), failed: failed.has(planned.digest) };
    const key = JSON.stringify(group);
    if (!groups.has(key)) groups.set(key, { ...group, items: [] });
    groups.get(key)!.items.push(planned);
  }
  const order = (item: PlannedItem) => (item.changed === undefined ? 0 : time(item.changed));
  for (const group of groups.values()) group.items.sort((a, b) => order(a) - order(b));
  return [...groups.values()].sort((a, b) => Number(a.failed) - Number(b.failed) || order(a.items[0]!) - order(b.items[0]!));
}

function withinBudget(groups: readonly Group[], budget: number): PullPlan["batches"] {
  const batches: PullPlan["batches"] = [];
  let remaining = budget;
  for (const { area, items } of groups) {
    if (remaining < Math.ceil(budget / 4)) break;
    const taken = items.slice(0, remaining);
    remaining -= taken.length;
    batches.push({ area, items: taken });
  }
  return batches;
}

export function planPull(rule: PullRule, items: readonly ListedItem[], notes: readonly Note[], passList: PassList, budget: number, forgotten: ReadonlySet<string> = new Set()): PullPlan {
  const once = oncePerItem(rule, items);
  const plan: PullPlan = { rule: rule.name, refused: false, untagged: 0, listed: once.length, forgotten: 0, left_out: 0, duplicate: 0, passed: 0, repeated: [], unread: {}, stale: [], batches: [], taken: 0, left: 0 };
  const untagged = new Set(items.filter((item) => !carriesTag(rule, item)).map((item) => item.row ?? keyOf(rule, item)));
  if (untagged.size > 0) return { ...plan, refused: true, untagged: untagged.size };

  const judged = once.map((item) => judge(rule, item));
  const skipped = passList.skipped.filter((entry) => entry.rule === rule.name);
  const digests = (why: string) => new Set(skipped.filter((entry) => entry.why === why).map((entry) => entry.digest));
  const [never, same, failed] = [digests("never"), digests("same"), digests("failed")];
  const current = new Set(judged.flatMap(({ planned }) => [planned.digest, planned.never_digest]));
  plan.stale = skipped.map((entry) => entry.digest).filter((digest) => !current.has(digest));

  const first = new Map<string, number>();
  if (rule.kind === "sheets") for (const { listed, planned } of judged) first.set(planned.key, Math.min(listed.row!, first.get(planned.key) ?? Infinity));
  const remaining: JudgedItem[] = [];
  for (const item of judged) {
    const { listed, planned } = item;
    if (rule.kind === "sheets" && first.get(planned.key) !== listed.row) {
      plan.repeated.push({ row: listed.row!, title: listed.values!.title!, first: first.get(planned.key)! });
      continue;
    }
    if (forgotten.has(planned.key.startsWith("notion:") ? planned.key.slice("notion:".length) : planned.key)) { plan.forgotten += 1; continue; }
    if (listed.never === true || never.has(planned.never_digest)) { plan.left_out += 1; continue; }
    const source = newestSource(notes, planned.key);
    if (same.has(planned.digest) || (source !== undefined && alreadyIn(rule, item, source))) { plan.duplicate += 1; continue; }
    if (passList.files.some((file) => file.key === planned.key && file.digest === planned.digest)) { plan.passed += 1; continue; }
    const kind = planned.mime === undefined ? undefined : unreadKind(planned.mime);
    if (kind !== undefined) { plan.unread[kind] = (plan.unread[kind] ?? 0) + 1; continue; }
    planned.replaces = source?.id ?? null;
    remaining.push(item);
  }
  plan.batches = withinBudget(grouped(rule, remaining, failed), budget);
  plan.taken = plan.batches.reduce((sum, batch) => sum + batch.items.length, 0);
  plan.left = remaining.length - plan.taken;
  return plan;
}
