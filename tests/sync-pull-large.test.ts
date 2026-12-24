import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { readNotion, type NotionSend, type ReadTiming } from "../src/lib/notion-read.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { pullProperties } from "../src/lib/sync.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const FIGURES = JSON.parse(await readFile(join(import.meta.dirname, "fixtures", "large-notion-space.json"), "utf8"));
const NOW = "2026-12-10T09:00:00Z";
const EDITED = "2026-12-10T08:00:00.000Z";
const CUT = "2026-12-10T08:30:00Z";
const CHANGED = "2026-12-10T08:45:00.000Z";
const CREATED_FROM = Date.parse("2026-01-01T00:00:00.000Z");
const ROWS_A_MINUTE = 7;
const NOTION_LIMIT = 10_000;
const NOTION_PAGE = 100;
const NOTION_INTERVAL_MS = 334;
const SPACE: Record<string, number> = { inbox: 10_400, people: 800, orgs: 300, projects: 300, documents: 150, areas: 30, tasks: 20 };
const CHANGED_ROWS: Record<string, number[]> = { inbox: [3, 4_000, 9_998, 10_001, 10_399, 17, 250, 5_555, 7_000, 8_888, 9_999, 10_200, 10_300, 1, 6_001], people: [0, 400, 799], orgs: [10, 299] };
const DB: Record<string, string> = {
  areas: "a1000000-0000-4000-8000-000000000001",
  projects: "a1000000-0000-4000-8000-000000000004",
  meetings: "a1000000-0000-4000-8000-000000000005",
  people: "a1000000-0000-4000-8000-000000000006",
  orgs: "a1000000-0000-4000-8000-000000000007",
  tasks: "a1000000-0000-4000-8000-00000000000b",
  inbox: "a1000000-0000-4000-8000-00000000000c",
  documents: "a1000000-0000-4000-8000-00000000000d",
};
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

const noteId = (prefix: string, n: number): string => {
  let out = "";
  for (let value = n + 1_000_000, i = 0; i < 8; i += 1, value = Math.floor(value / 32)) out = ALPHABET[value % 32] + out;
  return `${prefix}-${out}`;
};
const rt = (value: string) => value === "" ? [] : [{ type: "text", text: { content: value }, plain_text: value }];
const pageId = (database: string, n: number) => `b2000000-00${database.slice(-2)}-4000-8000-${String(n).padStart(12, "0")}`;
const created = (n: number) => new Date(CREATED_FROM + Math.floor(n / ROWS_A_MINUTE) * 60_000).toISOString();

interface Table { source: string; schema: Record<string, { id: string; name: string; type: string; [key: string]: unknown }>; pages: Array<Record<string, any>> }

const schemaOf = (properties: Record<string, [string, string]>) => Object.fromEntries(Object.entries(properties).map(([name, [id, type]]) => [name, { id, name, type, [type]: {} }]));

function row(database: string, n: number, properties: Record<string, unknown>): Record<string, any> {
  return {
    object: "page", id: pageId(DB[database]!, n), created_time: created(n), last_edited_time: EDITED, in_trash: false, archived: false,
    parent: { type: "data_source_id", data_source_id: `f${DB[database]!.slice(1)}`, database_id: DB[database]!.replaceAll("-", "") },
    properties, url: "https://www.notion.so/x",
  };
}

function space(sizes: Record<string, number> = SPACE): Record<string, Table> {
  const titled = (database: string, prefix: string, n: number, extra: Record<string, unknown> = {}) => row(database, n, {
    Name: { id: "title", type: "title", title: rt(`${database} row ${n}`) },
    "Brain ID": { id: "bid", type: "rich_text", rich_text: rt(prefix === "" ? "" : noteId(prefix, n)) },
    ...extra,
  });
  const plain = schemaOf({ Name: ["title", "title"], "Brain ID": ["bid", "rich_text"] });
  const tables: Record<string, Table> = {
    areas: { source: "", schema: plain, pages: [] },
    projects: { source: "", schema: plain, pages: [] },
    people: { source: "", schema: { ...plain, ...schemaOf({ Role: ["rol", "rich_text"] }) }, pages: [] },
    orgs: { source: "", schema: plain, pages: [] },
    documents: { source: "", schema: { ...plain, ...schemaOf({ "Document asked": ["dask", "checkbox"] }) }, pages: [] },
    inbox: { source: "", schema: { ...plain, ...schemaOf({ "Document asked": ["dask", "checkbox"], "Only keep": ["only", "rich_text"] }) }, pages: [] },
    tasks: { source: "", schema: { ...schemaOf({ Name: ["title", "title"], "Document asked": ["dask", "checkbox"] }) }, pages: [] },
    meetings: { source: "", schema: plain, pages: [] },
  };
  const unticked = { "Document asked": { id: "dask", type: "checkbox", checkbox: false } };
  for (let n = 0; n < (sizes.inbox ?? 0); n += 1) tables.inbox!.pages.push(titled("inbox", "src", n, { ...unticked, "Only keep": { id: "only", type: "rich_text", rich_text: [] } }));
  for (let n = 0; n < (sizes.people ?? 0); n += 1) tables.people!.pages.push(titled("people", "", n, { Role: { id: "rol", type: "rich_text", rich_text: rt("Lead") } }));
  for (let n = 0; n < (sizes.orgs ?? 0); n += 1) tables.orgs!.pages.push(titled("orgs", "", n));
  for (let n = 0; n < (sizes.projects ?? 0); n += 1) tables.projects!.pages.push(titled("projects", "", n));
  for (let n = 0; n < (sizes.documents ?? 0); n += 1) tables.documents!.pages.push(titled("documents", "", n, unticked));
  for (let n = 0; n < (sizes.areas ?? 0); n += 1) tables.areas!.pages.push(titled("areas", "", n));
  for (let n = 0; n < (sizes.tasks ?? 0); n += 1) tables.tasks!.pages.push(row("tasks", n, { Name: { id: "title", type: "title", title: rt(`task ${n}`) }, ...unticked }));
  for (const [key, table] of Object.entries(tables)) table.source = `f${DB[key]!.slice(1)}`;
  return tables;
}

type Filter = Record<string, any>;
function matches(p: Record<string, any>, f: Filter | undefined): boolean {
  if (f === undefined) return true;
  if (Array.isArray(f.and)) return f.and.every((g: Filter) => matches(p, g));
  if (Array.isArray(f.or)) return f.or.some((g: Filter) => matches(p, g));
  if (f.timestamp === "last_edited_time") return Date.parse(p.last_edited_time) >= Date.parse(f.last_edited_time.on_or_after);
  if (f.timestamp === "created_time") return Date.parse(p.created_time) >= Date.parse(f.created_time.on_or_after);
  const prop = p.properties[f.property];
  const kind = Object.keys(f).find((k) => k !== "property")!;
  const cond = f[kind];
  const value = prop?.[prop.type];
  const empty = value === null || value === undefined || value === false || (Array.isArray(value) && value.length === 0);
  if (cond.is_not_empty === true) return !empty;
  if (cond.is_empty === true) return empty;
  if ("equals" in cond) return value === cond.equals;
  throw new Error(`the stand-in has no ${JSON.stringify(cond)}`);
}

interface StandIn { base: string; tables: Record<string, Table>; calls: number; fail: ((body: any, url: string) => number | null) | null }

function handle(state: StandIn, method: string, url: string, body: any): { status: number; body: unknown } {
  state.calls += 1;
  const [path, query = ""] = url.replace(/^\/v1/, "").split("?");
  const byId = (id: string) => Object.values(state.tables).find((t) => t.source === id || `a${t.source.slice(1)}` === id);
  let m = /^\/databases\/([^/]+)$/.exec(path!);
  if (m && method === "GET") { const t = byId(m[1]!); return t ? { status: 200, body: { object: "database", id: m[1], data_sources: [{ id: t.source, name: "x" }] } } : { status: 404, body: { object: "error", code: "object_not_found" } }; }
  m = /^\/data_sources\/([^/]+)$/.exec(path!);
  if (m && method === "GET") { const t = byId(m[1]!); return t ? { status: 200, body: { object: "data_source", id: m[1], properties: t.schema } } : { status: 404, body: { object: "error", code: "object_not_found" } }; }
  m = /^\/data_sources\/([^/]+)\/query$/.exec(path!);
  if (m && method === "POST") {
    const forced = state.fail?.(body, url) ?? null;
    if (forced !== null) return { status: forced, body: { object: "error", status: forced, code: "forced" } };
    const table = byId(m[1]!)!;
    const ids = new URLSearchParams(query).getAll("filter_properties");
    let all = table.pages.filter((p) => matches(p, body?.filter));
    if (JSON.stringify(body?.sorts) === JSON.stringify([{ timestamp: "created_time", direction: "ascending" }])) all = [...all].sort((a, b) => Date.parse(a.created_time) - Date.parse(b.created_time) || (a.id < b.id ? -1 : 1));
    else if (body?.sorts !== undefined) throw new Error(`the stand-in has no sort ${JSON.stringify(body.sorts)}`);
    const capped = all.length > NOTION_LIMIT;
    if (capped) all = all.slice(0, NOTION_LIMIT);
    const start = body?.start_cursor ? Number(String(body.start_cursor).replace("cursor-", "")) : 0;
    const size = Math.min(body?.page_size ?? NOTION_PAGE, NOTION_PAGE);
    const results = all.slice(start, start + size).map((p) => ids.length === 0 ? p : { ...p, properties: Object.fromEntries(Object.entries(p.properties as Record<string, { id: string }>).filter(([, v]) => ids.includes(v.id))) });
    const more = start + size < all.length;
    const request_status = capped ? { type: "incomplete", incomplete_reason: "query_result_limit_reached" } : { type: "complete" };
    return { status: 200, body: { object: "list", results, next_cursor: more ? `cursor-${start + size}` : null, has_more: more, type: "page_or_data_source", page_or_data_source: {}, request_status } };
  }
  return { status: 400, body: { object: "error", code: "invalid_request_url" } };
}

async function standIn(context: TestContext, tables = space()): Promise<StandIn> {
  const state: StandIn = { base: "", tables, calls: 0, fail: null };
  const server = createServer((request: IncomingMessage, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const answer = handle(state, request.method ?? "", request.url ?? "", raw === "" ? undefined : JSON.parse(raw));
      response.writeHead(answer.status, { "content-type": "application/json" });
      response.end(JSON.stringify(answer.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  state.base = `http://127.0.0.1:${typeof address === "object" && address !== null ? address.port : 0}/v1`;
  return state;
}

async function brainCopy(context: TestContext): Promise<{ dir: string; run: string; home: string; config: Record<string, any> }> {
  const dir = await realpath(await fixtureCopy(context));
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.notion.databases.inbox = DB.inbox;
  config.notion.databases.documents = DB.documents;
  config.notion.tasks.properties.document_asked = "Document asked";
  config.modules = { ...(config.modules ?? {}), tasks: true, documents: true };
  await writeFile(join(dir, "brain.json"), JSON.stringify(config, null, 2));
  const run = await realpath(await mkdtemp(join(tmpdir(), "sync-pull-large-")));
  const home = await realpath(await mkdtemp(join(tmpdir(), "sync-pull-large-home-")));
  context.after(async () => { await rm(run, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); });
  return { dir, run, home, config };
}

const emptyStore: SecureStore = {
  available: true,
  async prompt() { return { problem: "empty", copyLeft: null }; },
  async read() { return null; },
  async presence() { return "missing"; },
  async remove() { return { removed: false, message: "" }; },
};

const noWait: ReadTiming = { sleep: async () => {}, clock: () => performance.now(), interval: 0, timeout: 30_000, backoff: [1, 2], patience: 10_000 };

async function cli(dir: string, home: string, args: string[], env: NodeJS.ProcessEnv) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli([...args, "--brain", dir, "--now", NOW, "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: (value) => err.push(String(value)) } },
    env: { PATH: process.env.PATH, ...env }, homeDirectory: home, secureStore: emptyStore, notionPace: noWait,
  });
  const stdout = out.join("");
  return { code, json: JSON.parse(stdout), stdout, text: stdout + err.join("") };
}

async function characters(folder: string): Promise<number> {
  let total = 0;
  for (const name of await readdir(folder)) total += (await readFile(join(folder, name), "utf8")).length;
  return total;
}

interface Measure { rows: number; calls: number; notion_seconds: number; local_ms: number; reply_characters: number; output_characters: number }

async function measured(dir: string, home: string, notion: StandIn, output: string): Promise<{ data: any; measure: Measure }> {
  const before = notion.calls;
  const started = performance.now();
  const pulled = await cli(dir, home, ["sync", "pull", "--output", output], { UB_TEST_NOTION_API: notion.base });
  const local_ms = Math.round(performance.now() - started);
  assert.equal(pulled.code, 0, pulled.text.slice(0, 2_000));
  const calls = notion.calls - before;
  return { data: pulled.json.data, measure: { rows: pulled.json.data.rows, calls, notion_seconds: Math.round(calls * NOTION_INTERVAL_MS / 100) / 10, local_ms, reply_characters: await characters(join(output, "..", "notion")), output_characters: pulled.stdout.length } };
}

function withinTwice(name: string, now: Measure, recorded: Measure): void {
  for (const key of ["calls", "reply_characters", "output_characters"] as const) {
    assert.ok(now[key] <= 2 * recorded[key], `${name} ${key}: ${now[key]} is more than twice the recorded ${recorded[key]} (tests/fixtures/large-notion-space.json)`);
  }
}

test("a space of 12,000 rows, one database past Notion's 10,000, is read whole once, then only its 20 changed rows (0167 §4)", async (context) => {
  const notion = await standIn(context);
  const { dir, run, home } = await brainCopy(context);
  const total = Object.values(SPACE).reduce((sum, n) => sum + n, 0);
  assert.equal(total, 12_000);

  const firstOutput = join(run, "one", "snapshot.json");
  const first = await measured(dir, home, notion, firstOutput);
  const inbox = first.data.notion.queries.find((q: any) => q.database === "inbox" && q.query === "ids");
  assert.equal(inbox.windows, 2, "the Inbox's query was cut at 10,000 and sent again from the last row's created_time");
  assert.ok(inbox.results > SPACE.inbox!, "the rows of the boundary's minute came in both windows");
  const snapshot = JSON.parse(await readFile(firstOutput, "utf8"));
  const ids = snapshot.rows.map((r: any) => r.page_id);
  assert.equal(new Set(ids).size, ids.length, "no row is repeated");
  for (const [database, size] of Object.entries(SPACE)) {
    if (database === "tasks") continue;
    assert.equal(snapshot.rows.filter((r: any) => r.database === database).length, size, `every ${database} row is read`);
  }

  const agentPath = join(run, "agent-one");
  await cp(join(run, "one", "notion"), join(agentPath, "notion"), { recursive: true });
  const made = await cli(dir, home, ["sync", "snapshot", "--input", join(agentPath, "notion"), "--output", join(agentPath, "snapshot.json")], {});
  assert.equal(made.code, 0, made.text.slice(0, 2_000));
  assert.equal(JSON.parse(await readFile(join(agentPath, "snapshot.json"), "utf8")).digest, snapshot.digest, "the agent's path makes the same snapshot from the same replies");

  const recordPath = join(dir, "_runs", "sync.json");
  const record = JSON.parse(await readFile(recordPath, "utf8"));
  const entry = (id: string) => ({ id: id.replaceAll("-", ""), whole: NOW });
  record.cut_off = { at: CUT, databases: Object.fromEntries(["areas", "projects", "people", "orgs", "inbox", "documents"].map((database) => [database, entry(DB[database]!)])) };
  await writeFile(recordPath, JSON.stringify(record));
  const changed = new Set<string>();
  for (const [database, rows] of Object.entries(CHANGED_ROWS)) for (const n of rows) {
    const page = notion.tables[database]!.pages[n]!;
    page.last_edited_time = CHANGED;
    changed.add(page.id);
  }
  assert.equal(changed.size, 20);

  const laterOutput = join(run, "two", "snapshot.json");
  const later = await measured(dir, home, notion, laterOutput);
  const second = JSON.parse(await readFile(laterOutput, "utf8"));
  assert.deepEqual(second.rows.map((r: any) => r.page_id).sort(), [...changed].sort(), "the later read asks Notion for the 20 changed rows only");
  assert.ok(second.reads.filter((read: any) => read.database !== "tasks").every((read: any) => read.since === CUT), "every database was read from the cut-off, so no row it didn't send is taken as removed (§5.14, \"A row not sent is unchanged\")");

  console.log(JSON.stringify({ first: first.measure, later: later.measure }));
  withinTwice("first read", first.measure, FIGURES.first);
  withinTwice("later read", later.measure, FIGURES.later);
  assert.ok(later.measure.reply_characters * 100 < first.measure.reply_characters, "the later read is a small part of the first");
});

test("the agent's path that stops where Notion cut the query at 10,000 is refused as incomplete", async (context) => {
  const notion = await standIn(context, space({ inbox: 10_050 }));
  const { dir, run, home } = await brainCopy(context);
  const pulled = await cli(dir, home, ["sync", "pull", "--output", join(run, "one", "snapshot.json")], { UB_TEST_NOTION_API: notion.base });
  assert.equal(pulled.code, 0, pulled.text.slice(0, 2_000));
  const replies = join(run, "one", "notion");
  const firstWindow = join(run, "cut", "notion");
  await mkdir(firstWindow, { recursive: true });
  for (const name of await readdir(replies)) {
    const match = /^inbox\.ids\.(\d+)\.json$/.exec(name);
    if (match !== null && Number(match[1]) > NOTION_LIMIT / NOTION_PAGE) continue;
    await cp(join(replies, name), join(firstWindow, name));
  }
  const last = JSON.parse(await readFile(join(firstWindow, `inbox.ids.${NOTION_LIMIT / NOTION_PAGE}.json`), "utf8"));
  assert.equal(last.has_more, false);
  assert.equal(last.request_status.type, "incomplete");
  const refused = await cli(dir, home, ["sync", "snapshot", "--input", firstWindow, "--output", join(run, "cut", "snapshot.json")], {});
  assert.notEqual(refused.code, 0);
  assert.match(refused.text, /INCOMPLETE_READ: the ids query of the inbox database did not finish/);
});

test("a read that stops in its second window names the database, writes no snapshot and leaves the pull record as it was", async (context) => {
  const notion = await standIn(context, space({ inbox: 10_050 }));
  const { dir, run, home } = await brainCopy(context);
  const first = await cli(dir, home, ["sync", "pull", "--output", join(run, "one", "snapshot.json")], { UB_TEST_NOTION_API: notion.base });
  assert.equal(first.code, 0, first.text.slice(0, 2_000));
  const before = await readFile(join(dir, "_runs", "sync.json"), "utf8");
  notion.fail = (body) => JSON.stringify(body?.filter ?? {}).includes("created_time") ? 403 : null;
  const cut = await cli(dir, home, ["sync", "pull", "--output", join(run, "two", "snapshot.json")], { UB_TEST_NOTION_API: notion.base });
  assert.equal(cut.code, 3, cut.text.slice(0, 2_000));
  assert.equal(cut.json.error.code, "NOTION_READ_INCOMPLETE");
  assert.deepEqual(cut.json.error.details, { database: "inbox", query: "ids", pages: NOTION_LIMIT / NOTION_PAGE, status: 403 });
  assert.equal(await readFile(join(dir, "_runs", "sync.json"), "utf8"), before);
  assert.deepEqual(await readdir(join(run, "two")), ["notion"]);
});

test("more than 10,000 rows created in one minute can't be read past the limit: the database is named incomplete", async (context) => {
  const { run, config } = await brainCopy(context);
  const tables = space({ inbox: 10_050 });
  for (const page of tables.inbox!.pages) page.created_time = new Date(CREATED_FROM).toISOString();
  const state: StandIn = { base: "", tables, calls: 0, fail: null };
  const send: NotionSend = async (method, url, body) => { const answer = handle(state, method, `/v1${url}`, body); return { status: answer.status, headers: {}, body: answer.body }; };
  const folder = join(run, "a");
  await mkdir(folder);
  await assert.rejects(
    readNotion(send, { config, properties: pullProperties(config), tracked: [], ready: false, catchUp: false, folder }, noWait),
    (error: any) => error.code === "NOTION_READ_INCOMPLETE" && error.details.database === "inbox" && error.details.query === "ids" && error.details.reason === "limit" && /inbox database/.test(error.message),
  );
});
