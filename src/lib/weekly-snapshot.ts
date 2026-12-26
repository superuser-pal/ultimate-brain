import type { Snapshot, TaskRow } from "./assistant-findings.ts";
import { taskStateOf } from "./assistant-findings.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { databaseId, modulesOf } from "./modules.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { equalsAny, ok, openSource, optionNames, readRows, ReadStopped, statusGroups, statusOf, type Filter, type OpenSource, type Reader } from "./notion-read.ts";
import { englishTaskOption, spaceLanguage } from "./space-names.ts";
import { normalize } from "./sync-snapshot.ts";
import { openQuestion, pageKey } from "./weekly-additions.ts";
import { isoWeek } from "./weekly-state.ts";
import { staysEnglish } from "../text/language.ts";
import { NOTION_TEXT, spellings } from "../text/words.ts";

const EXAMPLES = spellings(NOTION_TEXT.example);
const CHECK_LABEL = staysEnglish("To check:");
const CHECK_CHARACTERS = 200;
const BLOCKS_CLIMBED = 5;
const WEEKLY_STATUSES = ["New", "Ready", "Done"] as const;
const OWN_KINDS = new Set(["Weekly", "Ask"]);

export interface WeeklyReadInput {
  config: Record<string, unknown>;
  notes: readonly Note[];
  questions: readonly Note[];
  local: string;
}
export interface LeftOut { field: string; why: string }
export type ReadFailure = "Notion unreachable" | "Notion login" | "Notion read";
export interface WeeklyRead {
  live: Omit<Snapshot, "as_of" | "notion" | "repos"> | null;
  failure: { kind: ReadFailure; database: string | null; status: number | null } | null;
  left_out: LeftOut[];
  repeated: Record<string, number>;
  examples_left_out: number;
}

interface Row { id: string; created: string; edited: string; values: Record<string, unknown> }

const str = (value: unknown): string | null => typeof value === "string" && value !== "" ? value : null;
const ids = (value: unknown): string[] => Array.isArray(value) ? value.map(dashed).sort(compareCodePoints) : [];
const startOf = (value: unknown): string | null => isRecord(value) && typeof value.start === "string" ? value.start.slice(0, 10) : null;

function dashed(id: unknown): string {
  const key = pageKey(id);
  return /^[0-9a-f]{32}$/.test(key) ? key.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5") : String(id);
}

class SavedRead {
  readonly left_out: LeftOut[] = [];
  readonly repeated: Record<string, number> = {};
  examples = 0;
  failure: WeeklyRead["failure"] = null;
  private readonly reader: Reader;

  constructor(reader: Reader) {
    this.reader = reader;
  }

  async whole<T>(database: string, read: () => Promise<T>): Promise<T | undefined> {
    try {
      return await read();
    } catch (error) {
      if (error instanceof BrainError && error.code === "NOTION_TOKEN_REFUSED") this.failure = { kind: "Notion login", database: null, status: 401 };
      else if (error instanceof ReadStopped) this.fail(database, error.status);
      else throw error;
      return undefined;
    }
  }

  fail(database: string, status: number | null): void {
    if (this.failure !== null && (this.failure.status !== null || status === null)) return;
    this.failure = { kind: status === null || status === 0 ? "Notion unreachable" : "Notion read", database, status };
  }

  async optional<T>(field: string, read: () => Promise<T>): Promise<T | undefined> {
    try {
      return await read();
    } catch (error) {
      if (!(error instanceof ReadStopped)) throw error;
      this.left_out.push({ field, why: error.why === "limit" ? "Notion stopped at its limit" : "Notion gave no whole answer" });
      return undefined;
    }
  }

  async rows(database: string, source: OpenSource, properties: string[], filter?: Filter): Promise<Row[]> {
    const found = new Map<string, Row>();
    let repeated = 0;
    let examples = 0;
    await readRows(this.reader, source, properties, filter, ({ results }) => {
      for (const page of results) {
        if (!isRecord(page) || typeof page.id !== "string" || !isRecord(page.properties)) throw new ReadStopped("answer", 200);
        if (page.in_trash === true || page.archived === true) continue;
        const cut = new Set<string>();
        const values = Object.fromEntries(Object.entries(page.properties).filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1])).map(([name, value]) => {
          const read = normalize(value, () => { cut.add(name); });
          return [name, cut.has(name) && Array.isArray(value.relation) ? value.relation.filter(isRecord).map((item) => item.id) : read];
        }));
        const title = Object.values(page.properties).find((value) => isRecord(value) && value.type === "title");
        const titled = isRecord(title) ? normalize(title, () => undefined) : null;
        if (typeof titled === "string" && EXAMPLES.some((word) => titled.startsWith(word))) { examples += 1; continue; }
        const row: Row = { id: dashed(page.id), created: String(page.created_time), edited: String(page.last_edited_time), values };
        const before = found.get(row.id);
        if (before !== undefined) repeated += 1;
        if (before === undefined || before.edited <= row.edited) found.set(row.id, row);
        for (const name of cut) this.left_out.push({ field: `${database}: ${name} of ${row.id}`, why: "more links than one reply holds; the ones read are kept" });
      }
    });
    if (repeated > 0) this.repeated[database] = repeated;
    this.examples += examples;
    return [...found.values()];
  }

  async firstText(page: string, label: string): Promise<string | null> {
    const answer = await this.reader.request("GET", `/blocks/${page}/children?page_size=100`);
    if (!ok(answer) || !Array.isArray((answer.body as { results?: unknown }).results)) throw new ReadStopped("answer", statusOf(answer));
    for (const block of (answer.body as { results: unknown[] }).results) {
      const held = isRecord(block) && typeof block.type === "string" ? block[block.type] : undefined;
      const text = isRecord(held) ? normalize({ type: "rich_text", rich_text: held.rich_text }, () => undefined) : null;
      const at = typeof text === "string" ? text.indexOf(label) : -1;
      if (at >= 0) return (text as string).slice(at + label.length).trim().slice(0, CHECK_CHARACTERS) || null;
    }
    return null;
  }

  async databases(registered: ReadonlySet<string>): Promise<NonNullable<Snapshot["databases"]>> {
    const out = new Map<string, { id: string; title: string; parent: string }>();
    for (let cursor: string | null = null; ;) {
      const answer = await this.reader.request("POST", "/search", { filter: { property: "object", value: "data_source" }, page_size: 100, ...(cursor === null ? {} : { start_cursor: cursor }) });
      if (!ok(answer) || !Array.isArray((answer.body as { results?: unknown }).results)) throw new ReadStopped("answer", statusOf(answer));
      const reply = answer.body as { results: unknown[]; has_more?: unknown; next_cursor?: unknown };
      for (const source of reply.results) {
        if (!isRecord(source) || !isRecord(source.parent) || typeof source.parent.database_id !== "string" || source.in_trash === true || source.archived === true) continue;
        const id = dashed(source.parent.database_id);
        if (!out.has(id)) out.set(id, { id, title: String(normalize({ type: "title", title: source.title }, () => undefined) ?? ""), parent: registered.has(pageKey(id)) ? await this.pageOver(source.database_parent) : parentId(source.database_parent) });
      }
      if (reply.has_more !== true) return [...out.values()];
      cursor = str(reply.next_cursor);
      if (cursor === null) throw new ReadStopped("answer", answer.status);
    }
  }

  private async pageOver(parent: unknown): Promise<string> {
    let over = parent;
    for (let climbed = 0; climbed < BLOCKS_CLIMBED && isRecord(over) && typeof over.block_id === "string"; climbed += 1) {
      const answer = await this.reader.request("GET", `/blocks/${over.block_id}`);
      if (!ok(answer)) throw new ReadStopped("answer", statusOf(answer));
      over = (answer.body as { parent?: unknown }).parent;
    }
    return parentId(over);
  }

  source(id: string): Promise<OpenSource> {
    return openSource(this.reader, id);
  }
}

function parentId(parent: unknown): string {
  if (!isRecord(parent)) return "";
  const id = parent.page_id ?? parent.database_id ?? parent.block_id;
  return typeof id === "string" ? dashed(id) : "";
}

function shapedBy(source: OpenSource, ...filters: Array<ReturnType<typeof equalsAny>>): Filter[] {
  return filters.map((filter) => filter(source.schema)).flatMap((shaped) => shaped?.filter === undefined ? [] : [shaped.filter]);
}

export async function readWeekly(reader: Reader, input: WeeklyReadInput): Promise<WeeklyRead> {
  const { config } = input;
  const read = new SavedRead(reader);
  const modules = modulesOf(config);
  const notion = isRecord(config.notion) ? config.notion : {};
  const taskConfig = isRecord(notion.tasks) ? notion.tasks : {};
  const mapped = isRecord(taskConfig.properties) ? taskConfig.properties : {};
  const live: NonNullable<WeeklyRead["live"]> = {};

  const tasks = async (): Promise<void> => {
    const id = str(taskConfig.database);
    if (!modules.tasks) return;
    if (id === null) { read.fail("tasks", 404); return; }
    await read.whole("tasks", async () => {
      const source = await read.source(id);
      const name = (role: string): string => str(mapped[role]) ?? "";
      const roles = ["title", "status", "due", "project", "area", ...(modules.factories ? ["factory"] : []), "kind"];
      const rows = await read.rows("tasks", source, roles.map(name).filter((property) => property !== ""));
      const status = source.schema[name("status")];
      const groups = statusGroups(status);
      live.task_statuses = optionNames(status).map((option) => ({ name: option, group: groups.get(option) ?? null }));
      const titleName = name("title") || Object.keys(source.schema).find((property) => source.schema[property]?.type === "title") || "Name";
      live.tasks = rows.map((row): TaskRow => ({
        page_id: row.id, title: str(row.values[titleName]) ?? "", status: str(row.values[name("status")]), due: startOf(row.values[name("due")]),
        projects: ids(row.values[name("project")]), areas: ids(row.values[name("area")]), factories: modules.factories ? ids(row.values[name("factory")]) : [],
        created: row.created, last_edited: row.edited, kind: str(row.values[name("kind")]),
      }));
    });
    if (live.tasks === undefined) return;
    await read.optional("check", () => addChecks(live.tasks!));
  };

  const addChecks = async (rows: TaskRow[]): Promise<void> => {
    const followed = new Set(input.questions.filter(openQuestion).map((note) => pageKey(note.attributes.task)));
    const stateOf = taskStateOf(live, config);
    const due = rows.filter((task) => task.due !== null && isoWeek(task.due) === isoWeek(input.local) && englishTaskOption(spaceLanguage(config), "Kind", task.kind ?? "Question") === "Question"
      && followed.has(pageKey(task.page_id)) && !["done", "dropped"].includes(stateOf(task.status)));
    let stopped: unknown = null;
    for (const task of due) await read.firstText(task.page_id, CHECK_LABEL).then((text) => { task.check = text; }, (error: unknown) => { stopped = error; });
    if (stopped !== null) throw stopped;
  };

  const places = (database: "projects" | "areas") => async (): Promise<void> => {
    const id = databaseId(config, database);
    if (id === "") { read.fail(database, 404); return; }
    await read.whole(database, async () => {
      const source = await read.source(id);
      const rows = await read.rows(database, source, ["Name", "Brain ID", "Archived", ...(database === "projects" ? ["Status"] : [])]);
      const shared = (row: Row) => ({ page_id: row.id, brain_id: str(row.values["Brain ID"]), title: str(row.values.Name) ?? "", archived: row.values.Archived === true });
      if (database === "areas") { live.areas = rows.map(shared); return; }
      live.project_statuses = optionNames(source.schema.Status);
      live.projects = rows.map((row) => ({ ...shared(row), status: str(row.values.Status), last_edited: row.edited }));
    });
  };

  const inbox = async (): Promise<void> => {
    const id = databaseId(config, "inbox");
    if (id === "") return;
    await read.whole("inbox", async () => {
      const source = await read.source(id);
      const either = shapedBy(source, equalsAny("Brain Status", ["New"]), equalsAny("Kind", ["Weekly"]));
      if (either.length === 0) throw new ReadStopped("source", 200);
      const rows = await read.rows("inbox", source, ["Name", "Kind", "Brain Status", "Brain ID"], either.length === 1 ? either[0] : { or: either });
      live.inbox_captures = rows.filter((row) => row.values["Brain Status"] === "New" && !OWN_KINDS.has(String(row.values.Kind))).map((row) => ({ page_id: row.id, brain_status: str(row.values["Brain Status"]), created: row.created }));
      const weeks = new Map(input.notes.filter((note) => note.type === "view" && typeof note.attributes.week === "string").map((note) => [note.id, String(note.attributes.week)]));
      live.weekly_rows = rows.flatMap((row) => {
        const week = weeks.get(String(row.values["Brain ID"]));
        const status = WEEKLY_STATUSES.find((known) => known === row.values["Brain Status"]);
        return row.values.Kind === "Weekly" && week !== undefined && status !== undefined ? [{ page: row.id, week, brain_status: status }] : [];
      });
    });
  };

  const meetings = async (): Promise<void> => {
    const id = databaseId(config, "meetings");
    if (id === "") return;
    const found = await read.optional("meetings_to_review", async () => {
      const source = await read.source(id);
      const status = shapedBy(source, equalsAny("Brain Status", ["New"]));
      if (status.length === 0) throw new ReadStopped("source", 200);
      return read.rows("meetings", source, ["Name", "Date", "Area"], { and: [...status, { property: "Date", date: { on_or_before: input.local } }] });
    });
    if (found !== undefined) live.meetings_to_review = found.flatMap((row) => { const date = startOf(row.values.Date); return date === null ? [] : [{ page_id: row.id, title: str(row.values.Name) ?? "", date, areas: ids(row.values.Area) }]; });
  };

  const goals = async (): Promise<void> => {
    const id = databaseId(config, "goals");
    if (!modules.planning || id === "") return;
    const found = await read.optional("goals", async () => read.rows("goals", await read.source(id), ["Name", "Brain ID"]));
    if (found !== undefined) live.goals = found.map((row) => ({ page_id: row.id, brain_id: str(row.values["Brain ID"]), last_edited: row.edited }));
  };

  const databases = async (): Promise<void> => {
    const registry = Array.isArray(config.databases) ? config.databases.filter(isRecord).map((entry) => pageKey(entry.id)) : [];
    const found = await read.optional("databases", () => read.databases(new Set(registry)));
    if (found !== undefined) live.databases = found;
  };

  for (const step of [tasks, places("projects"), places("areas"), inbox, meetings, goals, databases]) await step();
  return { live: read.failure === null ? live : null, failure: read.failure, left_out: read.left_out, repeated: read.repeated, examples_left_out: read.examples };
}
