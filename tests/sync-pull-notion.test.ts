import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, utimes, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { notionCall } from "../src/lib/notion-token.ts";
import { readNotion, readQueries, type NotionSend, type ReadTiming } from "../src/lib/notion-read.ts";
import { pullProperties } from "../src/lib/sync.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const NOW = "2026-12-10T09:00:00Z";
const EDITED = "2026-12-10T08:00:00.000Z";
const TOKEN = `ntn_${"Synthetic0Reader".repeat(3)}`;
const PAGE_SIZE = 2;
const DB = {
  areas: "a1000000-0000-4000-8000-000000000001",
  projects: "a1000000-0000-4000-8000-000000000004",
  meetings: "a1000000-0000-4000-8000-000000000005",
  people: "a1000000-0000-4000-8000-000000000006",
  orgs: "a1000000-0000-4000-8000-000000000007",
  tasks: "a1000000-0000-4000-8000-00000000000b",
  inbox: "a1000000-0000-4000-8000-00000000000c",
  documents: "a1000000-0000-4000-8000-00000000000d",
};

const rt = (value: string) => value === "" ? [] : [{ type: "text", text: { content: value }, plain_text: value }];
const title = (value: string) => ({ id: "title", type: "title", title: rt(value) });
const text = (id: string, value: string) => ({ id, type: "rich_text", rich_text: rt(value) });
const select = (id: string, name: string | null) => ({ id, type: "select", select: name === null ? null : { id: "x", name, color: "default" } });
const status = (id: string, name: string) => ({ id, type: "status", status: { id: name, name, color: "green" } });
const checkbox = (id: string, value: boolean) => ({ id, type: "checkbox", checkbox: value });
const relation = (id: string, ...ids: string[]) => ({ id, type: "relation", relation: ids.map((page) => ({ id: page })), has_more: false });
const pageId = (database: string, n: number) => `b2000000-00${database.slice(-2)}-4000-8000-${String(n).padStart(12, "0")}`;

interface Table { source: string; schema: Record<string, unknown>; pages: Array<Record<string, unknown>> }

function page(database: string, n: number, properties: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    object: "page", id: pageId(database, n), created_time: EDITED, last_edited_time: EDITED, in_trash: false, archived: false,
    parent: { type: "data_source_id", data_source_id: `f${database.slice(1)}`, database_id: database.replaceAll("-", "") },
    properties, url: "https://www.notion.so/x", ...extra,
  };
}

const schemaOf = (properties: Record<string, { id: string; type: string; extra?: unknown }>) => Object.fromEntries(Object.entries(properties).map(([name, p]) => [name, { id: p.id, name, type: p.type, [p.type]: p.extra ?? {} }]));
const options = (...names: string[]) => ({ options: names.map((name) => ({ id: name, name, color: "default" })) });
const statusSchema = { options: ["To Do", "Doing", "Done", "Won't Do"].map((name) => ({ id: name, name })), groups: [{ name: "To-do", option_ids: ["To Do"] }, { name: "In progress", option_ids: ["Doing"] }, { name: "Complete", option_ids: ["Done", "Won't Do"] }] };

function space(): Record<string, Table> {
  const area = (n: number, name: string) => page(DB.areas, n, { Name: title(name), Summary: text("sum", `${name} summary`), "Brain ID": text("bid", n === 1 ? "area-2m7c4h8n" : ""), Archived: checkbox("arc", false), Formula: { id: "frm", type: "formula", formula: { type: "string", string: "noise" } } });
  const tables: Record<string, Table> = {
    areas: { source: "", schema: schemaOf({ Name: { id: "title", type: "title" }, Summary: { id: "sum", type: "rich_text" }, "Brain ID": { id: "bid", type: "rich_text" }, Archived: { id: "arc", type: "checkbox" }, Formula: { id: "frm", type: "formula" } }),
      pages: [area(1, "Work"), area(2, "Health"), area(3, "Home"), area(4, "Example · An area"), area(5, "Money")] },
    projects: { source: "", schema: schemaOf({ Name: { id: "title", type: "title" }, "Brain ID": { id: "bid", type: "rich_text" } }), pages: [] },
    people: { source: "", schema: schemaOf({ Name: { id: "title", type: "title" }, "Brain ID": { id: "bid", type: "rich_text" }, Role: { id: "rol", type: "rich_text" } }),
      pages: [1, 2, 3].map((n) => page(DB.people, n, { Name: title(`Person ${n}`), "Brain ID": text("bid", ""), Role: text("rol", "Lead") })) },
    orgs: { source: "", schema: schemaOf({ Name: { id: "title", type: "title" }, Relationship: { id: "rel", type: "select", extra: options("Client") } }),
      pages: [page(DB.orgs, 1, { Name: title("Acme"), Relationship: select("rel", "Client") })] },
    documents: { source: "", schema: schemaOf({ Name: { id: "title", type: "title" }, "Brain ID": { id: "bid", type: "rich_text" } }),
      pages: [page(DB.documents, 1, { Name: title("Brief"), "Brain ID": text("bid", "ref-4k8m2n6p") })] },
    inbox: { source: "", schema: schemaOf({ Name: { id: "title", type: "title" }, "Brain ID": { id: "bid", type: "rich_text" }, "Document asked": { id: "dask", type: "checkbox" }, "Only keep": { id: "only", type: "rich_text" }, "Brain Status": { id: "bst", type: "select", extra: options("New", "Ready", "Done") }, Kind: { id: "kind", type: "select", extra: options("Capture") } }),
      pages: [
        page(DB.inbox, 1, { Name: title("Linked"), "Brain ID": text("bid", "src-1a2b3c4d"), "Document asked": checkbox("dask", false), "Only keep": text("only", ""), "Brain Status": select("bst", "Done"), Kind: select("kind", "Capture") }),
        page(DB.inbox, 2, { Name: title("A capture"), "Brain ID": text("bid", ""), "Document asked": checkbox("dask", false), "Only keep": text("only", ""), "Brain Status": select("bst", "Ready"), Kind: select("kind", "Capture") }),
        page(DB.inbox, 3, { Name: title("Asked"), "Brain ID": text("bid", "src-5e6f7a8b"), "Document asked": checkbox("dask", true), "Only keep": text("only", "the budget"), "Brain Status": select("bst", "Done"), Kind: select("kind", "Capture") }),
      ] },
    tasks: { source: "", schema: schemaOf({ Name: { id: "title", type: "title" }, Status: { id: "st", type: "status", extra: statusSchema }, Project: { id: "prj", type: "relation" }, Area: { id: "ara", type: "relation" }, "Document asked": { id: "dask", type: "checkbox" }, Due: { id: "due", type: "date" } }),
      pages: [
        page(DB.tasks, 1, { Name: title("Keep me"), Status: status("st", "To Do"), Project: relation("prj"), Area: relation("ara"), "Document asked": checkbox("dask", true), Due: { id: "due", type: "date", date: null } }),
        page(DB.tasks, 2, { Name: title("Open, no area"), Status: status("st", "Doing"), Project: relation("prj", pageId("x-99", 9)), Area: relation("ara"), "Document asked": checkbox("dask", false), Due: { id: "due", type: "date", date: null } }),
        page(DB.tasks, 3, { Name: title("Done, no area"), Status: status("st", "Done"), Project: relation("prj", pageId("x-99", 9)), Area: relation("ara"), "Document asked": checkbox("dask", false), Due: { id: "due", type: "date", date: null } }),
        page(DB.tasks, 4, { Name: title("Tracked"), Status: status("st", "Done"), Project: relation("prj"), Area: relation("ara", pageId("x-98", 8)), "Document asked": checkbox("dask", false), Due: { id: "due", type: "date", date: null } }),
      ] },
    meetings: { source: "", schema: schemaOf({ Name: { id: "title", type: "title" }, "Brain Status": { id: "bst", type: "select", extra: options("New", "Ready", "Reviewed", "Done") }, Date: { id: "dt", type: "date" } }),
      pages: [page(DB.meetings, 1, { Name: title("Kick-off"), "Brain Status": select("bst", "Reviewed"), Date: { id: "dt", type: "date", date: { start: "2026-12-09", end: null } } })] },
  };
  for (const [key, table] of Object.entries(tables)) table.source = `f${DB[key as keyof typeof DB].slice(1)}`;
  return tables;
}

type Filter = Record<string, any>;
function matches(p: Record<string, any>, f: Filter | undefined): boolean {
  if (f === undefined) return true;
  if (Array.isArray(f.and)) return f.and.every((g: Filter) => matches(p, g));
  if (Array.isArray(f.or)) return f.or.some((g: Filter) => matches(p, g));
  if (f.timestamp === "last_edited_time") return Date.parse(p.last_edited_time) >= Date.parse(f.last_edited_time.on_or_after);
  const prop = p.properties[f.property];
  const kind = Object.keys(f).find((k) => k !== "property")!;
  const cond = f[kind];
  const value = prop?.[prop.type];
  const empty = value === null || value === undefined || (Array.isArray(value) && value.length === 0);
  if (cond.is_not_empty === true) return !empty;
  if (cond.is_empty === true) return empty;
  const plain = typeof value === "object" && value !== null && !Array.isArray(value) ? value.name : value;
  if ("equals" in cond) return plain === cond.equals;
  if ("does_not_equal" in cond) return plain !== cond.does_not_equal;
  throw new Error(`the stand-in has no ${JSON.stringify(cond)}`);
}

function select_(table: Table, filter: Filter | undefined, ids: string[]) {
  return table.pages.filter((p) => matches(p, filter)).map((p) => ids.length === 0 ? p : { ...p, properties: Object.fromEntries(Object.entries(p.properties as Record<string, { id: string }>).filter(([, v]) => ids.includes(v.id))) });
}

interface Call { method: string; url: string; authorization: string | undefined; version: string | undefined; body: any }
interface StandIn { base: string; tables: Record<string, Table>; calls: Call[]; answer: ((call: Call) => { status: number; headers?: Record<string, string> } | null) | null; tracked: Record<string, Record<string, unknown> | null> }

function handle(state: StandIn, call: Call): { status: number; body: unknown; headers?: Record<string, string> } {
  const forced = state.answer?.(call) ?? null;
  if (forced !== null) return { status: forced.status, body: { object: "error", status: forced.status, code: forced.status === 401 ? "unauthorized" : "forced" }, ...(forced.headers ? { headers: forced.headers } : {}) };
  const [path, query = ""] = call.url.replace(/^\/v1/, "").split("?");
  const byId = (id: string) => Object.values(state.tables).find((t) => t.source === id || `a${t.source.slice(1)}` === id);
  let m = /^\/databases\/([^/]+)$/.exec(path!);
  if (m && call.method === "GET") { const t = byId(m[1]!); return t ? { status: 200, body: { object: "database", id: m[1], data_sources: [{ id: t.source, name: "x" }] } } : { status: 404, body: { object: "error", code: "object_not_found" } }; }
  m = /^\/data_sources\/([^/]+)$/.exec(path!);
  if (m && call.method === "GET") { const t = byId(m[1]!); return t ? { status: 200, body: { object: "data_source", id: m[1], properties: t.schema } } : { status: 404, body: { object: "error", code: "object_not_found" } }; }
  m = /^\/data_sources\/([^/]+)\/query$/.exec(path!);
  if (m && call.method === "POST") {
    const t = byId(m[1]!)!;
    const ids = new URLSearchParams(query).getAll("filter_properties");
    const all = select_(t, call.body?.filter, ids);
    const start = call.body?.start_cursor ? Number(call.body.start_cursor.replace("cursor-", "")) : 0;
    const results = all.slice(start, start + PAGE_SIZE);
    const more = start + PAGE_SIZE < all.length;
    return { status: 200, body: { object: "list", results, next_cursor: more ? `cursor-${start + PAGE_SIZE}` : null, has_more: more, type: "page_or_data_source", page_or_data_source: {} } };
  }
  m = /^\/pages\/([^/]+)$/.exec(path!);
  if (m && call.method === "GET") { const p = state.tracked[m[1]!]; return p ? { status: 200, body: p } : { status: 404, body: { object: "error", code: "object_not_found" } }; }
  return { status: 400, body: { object: "error", code: "invalid_request_url" } };
}

async function standIn(context: TestContext): Promise<StandIn> {
  const state: StandIn = { base: "", tables: space(), calls: [], answer: null, tracked: {} };
  const server = createServer((request: IncomingMessage, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const call: Call = { method: request.method ?? "", url: request.url ?? "", authorization: request.headers.authorization, version: request.headers["notion-version"] as string | undefined, body: raw === "" ? undefined : JSON.parse(raw) };
      state.calls.push(call);
      const answer = handle(state, call);
      response.writeHead(answer.status, { "content-type": "application/json", ...(answer.headers ?? {}) });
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
  const run = await realpath(await mkdtemp(join(tmpdir(), "sync-pull-run-")));
  const home = await realpath(await mkdtemp(join(tmpdir(), "sync-pull-home-")));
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

async function cli(dir: string, home: string, args: string[], env: NodeJS.ProcessEnv, store: SecureStore = emptyStore) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli([...args, "--brain", dir, "--now", NOW, "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: (value) => err.push(String(value)) } },
    env: { PATH: process.env.PATH, ...env }, homeDirectory: home, secureStore: store,
  });
  return { code, json: JSON.parse(out.join("")), text: out.join("") + err.join("") };
}

const noWait: ReadTiming = { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5_000, backoff: [1, 2, 4], patience: 10_000 };

function directSend(state: StandIn): NotionSend {
  return async (method, url, body) => {
    const call: Call = { method, url: `/v1${url}`, authorization: undefined, version: undefined, body };
    state.calls.push(call);
    const answer = handle(state, call);
    return { status: answer.status, headers: answer.headers ?? {}, body: answer.body };
  };
}

async function todaysPath(state: StandIn, config: Record<string, any>, folder: string, catchUp = false, since: Record<string, string | null> = {}): Promise<void> {
  await mkdir(folder, { recursive: true });
  const properties = pullProperties(config);
  for (const query of readQueries({ config, properties, ready: false, catchUp, since })) {
    const table = state.tables[query.database]!;
    const schema = table.schema as Record<string, { id: string; type: string }>;
    const shaped = query.filter(schema as never);
    if (shaped === null) continue;
    const ids = (query.asked ?? []).map((name) => schema[name]?.id).filter((id): id is string => id !== undefined);
    const results = select_(table, shaped.filter, ids);
    const name = join(folder, `${query.database}${query.query === null ? "" : `.${query.query}`}.1.json`);
    await writeFile(name, JSON.stringify({ object: "list", results, next_cursor: null, has_more: false, type: "page_or_data_source", page_or_data_source: {} }, null, 2));
    await utimes(name, new Date(NOW), new Date(NOW));
  }
}

test("sync pull reads every database to its last page, waits out a 429, and writes the snapshot today's path makes from the same replies", async (context) => {
  const notion = await standIn(context);
  const { dir, run, home, config } = await brainCopy(context);
  let limited = false;
  notion.answer = (call) => {
    if (!limited && call.method === "POST" && call.body?.start_cursor === "cursor-2" && call.url.includes(notion.tables.areas!.source)) { limited = true; return { status: 429, headers: { "retry-after": "1" } }; }
    return null;
  };
  const output = join(run, "pull", "snapshot.json");
  const pulled = await cli(dir, home, ["sync", "pull", "--output", output], { UB_TEST_NOTION_API: notion.base });
  assert.equal(pulled.code, 0, pulled.text);
  assert.equal(limited, true);
  assert.equal(pulled.json.data.notion.retries, 1);
  assert.ok(pulled.json.data.notion.waited_ms >= 1000);
  assert.deepEqual(pulled.json.data.notion.queries.find((q: any) => q.database === "areas"), { database: "areas", query: null, pages: 3, results: 5, windows: 1 });
  assert.equal(pulled.json.data.examples_left_out, 1);
  assert.ok(notion.calls.every((call) => call.authorization === undefined && call.version === "2026-03-11"));
  assert.ok(notion.calls.every((call) => call.method === "GET" || /\/query(\?|$)/.test(call.url)));
  assert.ok(notion.calls.every((call) => !/\/markdown|\/blocks|\/search/.test(call.url)));

  const files = (await readdir(join(run, "pull", "notion"))).sort();
  assert.deepEqual(files, ["areas.1.json", "areas.2.json", "areas.3.json", "documents.1.json", "inbox.ids.1.json", "orgs.1.json", "people.1.json", "people.2.json", "projects.1.json", "tasks.asked.1.json"]);
  const snapshot = JSON.parse(await readFile(output, "utf8"));
  const ids = snapshot.rows.map((row: any) => row.page_id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(snapshot.rows.filter((row: any) => row.database === "areas").length, 4);
  assert.equal(snapshot.rows.filter((row: any) => row.database === "people").length, 3);
  assert.deepEqual(snapshot.rows.find((row: any) => row.database === "areas").properties.Formula, undefined);

  const pullRecord = await readFile(join(dir, "_runs", "sync.json"), "utf8");
  const today = join(run, "today");
  await todaysPath(notion, config, join(today, "notion"));
  const made = await cli(dir, home, ["sync", "snapshot", "--input", join(today, "notion"), "--output", join(today, "snapshot.json")], {});
  assert.equal(made.code, 0, made.text);
  assert.deepEqual(JSON.parse(await readFile(join(today, "snapshot.json"), "utf8")), snapshot);
  assert.equal(JSON.parse(pullRecord).snapshot.digest, snapshot.digest);
});

test("a read cut halfway names its database, writes no snapshot and leaves the pull record as it was", async (context) => {
  const notion = await standIn(context);
  const { dir, run, home } = await brainCopy(context);
  const first = await cli(dir, home, ["sync", "pull", "--output", join(run, "one", "snapshot.json")], { UB_TEST_NOTION_API: notion.base });
  assert.equal(first.code, 0, first.text);
  const before = await readFile(join(dir, "_runs", "sync.json"), "utf8");
  notion.tables.people!.pages = [];
  notion.answer = (call) => call.method === "POST" && call.body?.start_cursor === "cursor-2" && call.url.includes(notion.tables.areas!.source) ? { status: 403 } : null;
  const cut = await cli(dir, home, ["sync", "pull", "--output", join(run, "two", "snapshot.json")], { UB_TEST_NOTION_API: notion.base });
  assert.equal(cut.code, 3, cut.text);
  assert.equal(cut.json.error.code, "NOTION_READ_INCOMPLETE");
  assert.deepEqual(cut.json.error.details, { database: "areas", query: null, pages: 1, status: 403 });
  assert.match(cut.json.error.message, /areas database/);
  assert.equal(await readFile(join(dir, "_runs", "sync.json"), "utf8"), before);
  assert.deepEqual(await readdir(join(run, "two")), ["notion"]);
  const again = await cli(dir, home, ["sync", "snapshot", "--input", join(run, "two", "notion"), "--output", join(run, "two", "snapshot.json")], {});
  assert.notEqual(again.code, 0);
  assert.equal(await readFile(join(dir, "_runs", "sync.json"), "utf8"), before);
});

test("a refused token stops at the first call with its key, records the refusal and writes nothing else", async (context) => {
  const notion = await standIn(context);
  const { dir, run, home } = await brainCopy(context);
  notion.answer = () => ({ status: 401 });
  const refused = await cli(dir, home, ["sync", "pull", "--output", join(run, "snapshot.json")], { UB_TEST_NOTION_API: notion.base });
  assert.equal(refused.code, 3, refused.text);
  assert.equal(refused.json.error.code, "NOTION_TOKEN_REFUSED");
  assert.equal(notion.calls.length, 1);
  assert.deepEqual(await readdir(run), ["notion"]);
  assert.deepEqual(await readdir(join(run, "notion")), []);
  assert.equal(JSON.parse(await readFile(join(dir, "_runs", "notion-token.json"), "utf8")).status, 401);
  await assert.rejects(readFile(join(dir, "_runs", "sync.json"), "utf8"));
});

test("with no token the command calls nothing and gives its key, with the reason", async (context) => {
  const { dir, run, home, config } = await brainCopy(context);
  const none = await cli(dir, home, ["sync", "pull", "--output", join(run, "snapshot.json")], {});
  assert.equal(none.code, 3, none.text);
  assert.equal(none.json.error.code, "NOTION_TOKEN_NOT_IN_USE");
  assert.deepEqual(none.json.error.details, { reason: "not-set" });
  config.notion.token = "notion-token";
  await writeFile(join(dir, "brain.json"), JSON.stringify(config, null, 2));
  const missing = await cli(dir, home, ["sync", "pull", "--output", join(run, "snapshot.json")], {});
  assert.equal(missing.json.error.code, "NOTION_TOKEN_NOT_IN_USE");
  assert.deepEqual(missing.json.error.details, { reason: "missing" });
  assert.match(missing.json.error.message, /isn't saved on this computer/);
  assert.deepEqual(await readdir(run), []);
});

test("a token the store can't read (it throws, or gives nothing) is unreadable: no call, no folder, the key and its reason (CC-552)", async (context) => {
  const { dir, run, home, config } = await brainCopy(context);
  config.notion.token = "notion-token";
  await writeFile(join(dir, "brain.json"), JSON.stringify(config, null, 2));
  const saved = { ...emptyStore, async presence() { return "saved" as const; } };
  const stores: SecureStore[] = [
    { ...saved, async read() { throw new Error("The user name or passphrase you entered is not correct."); } },
    { ...saved, async read() { return ""; } },
    { ...saved, async read() { return "   "; } },
  ];
  const real = globalThis.fetch;
  let fetched = 0;
  globalThis.fetch = (async () => { fetched += 1; throw new Error("no call expected"); }) as typeof fetch;
  try {
    for (const store of stores) {
      const output = join(run, "pull", "snapshot.json");
      const refused = await cli(dir, home, ["sync", "pull", "--catch-up", "--output", output], {}, store);
      assert.equal(refused.code, 3, refused.text);
      assert.equal(refused.json.error.code, "NOTION_TOKEN_NOT_IN_USE");
      assert.deepEqual(refused.json.error.details, { reason: "unreadable" });
      assert.deepEqual(await readdir(run), [], "no pull folder, no notion folder, no snapshot");
      assert.ok(!existsSync(join(dir, "_runs", "sync.json")), "no pull record");
    }
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(fetched, 0, "Notion isn't called");
});

test("a replies folder that already holds a file is refused before any call", async (context) => {
  const notion = await standIn(context);
  const { dir, run, home } = await brainCopy(context);
  await mkdir(join(run, "notion"));
  await writeFile(join(run, "notion", "areas.1.json"), "{}");
  const refused = await cli(dir, home, ["sync", "pull", "--output", join(run, "snapshot.json")], { UB_TEST_NOTION_API: notion.base });
  assert.equal(refused.code, 2, refused.text);
  assert.equal(refused.json.error.code, "USAGE");
  assert.equal(notion.calls.length, 0);
});

test("a 5xx or no answer is sent again with a growing wait, and retries that run out stop the read", async (context) => {
  const notion = await standIn(context);
  const { run, config } = await brainCopy(context);
  let failures = 0;
  notion.answer = (call) => call.url.includes("/query") && call.url.includes(notion.tables.people!.source) && failures++ < 2 ? { status: 503 } : null;
  const slept: number[] = [];
  const timing = { ...noWait, sleep: async (ms: number) => { slept.push(ms); } };
  const folder = join(run, "a");
  await mkdir(folder);
  const summary = await readNotion(directSend(notion), { config, properties: pullProperties(config), tracked: [], ready: false, catchUp: false, folder }, timing);
  assert.equal(summary.retries, 2);
  assert.deepEqual(slept, [1, 2]);

  let silent = 0;
  const lost: NotionSend = async (method, url, body) => { if (url.includes("/query") && url.includes(notion.tables.orgs!.source)) { silent += 1; throw Object.assign(new Error("no answer"), { name: "TypeError" }); } return directSend(notion)(method, url, body); };
  const other = join(run, "b");
  await mkdir(other);
  await assert.rejects(readNotion(lost, { config, properties: pullProperties(config), tracked: [], ready: false, catchUp: false, folder: other }, noWait), (error: any) => error.code === "NOTION_READ_INCOMPLETE" && error.details.database === "orgs" && error.details.status === null);
  assert.equal(silent, 4);
});

test("a catch-up reads the tasks with no Area that aren't finished and the Ready rows; the tracked tasks become rows", async (context) => {
  const notion = await standIn(context);
  const { run, config } = await brainCopy(context);
  const tracked = notion.tables.tasks!.pages[3]!;
  const trashed = { ...notion.tables.tasks!.pages[0]!, id: pageId("x-97", 77), in_trash: true };
  notion.tracked = { [tracked.id as string]: tracked, [trashed.id as string]: trashed };
  const folder = join(run, "c");
  await mkdir(folder);
  const summary = await readNotion(directSend(notion), { config, properties: pullProperties(config), tracked: [{ page_id: tracked.id as string }, { page_id: trashed.id as string }, { page_id: pageId("x-96", 99) }], ready: false, catchUp: true, folder }, noWait);
  const noArea = JSON.parse(await readFile(join(folder, "tasks.no-area.1.json"), "utf8"));
  assert.deepEqual(noArea.results.map((p: any) => p.properties.Name.title[0].plain_text), ["Open, no area"]);
  assert.deepEqual(JSON.parse(await readFile(join(folder, "meetings.ready.1.json"), "utf8")).results.length, 1);
  assert.deepEqual(JSON.parse(await readFile(join(folder, "inbox.ready.1.json"), "utf8")).results.map((p: any) => p.properties.Name.title[0].plain_text), ["A capture"]);
  assert.ok(summary.queries.some((q) => q.database === "meetings" && q.query === "ready"));
  const rows = JSON.parse(await readFile(join(folder, "tracked.json"), "utf8")).rows;
  assert.deepEqual(rows, [
    { database: "tasks", page_id: tracked.id, last_edited: EDITED, properties: { Name: "Tracked", Status: "Done" }, status_group: "complete" },
    { database: "tasks", page_id: trashed.id, last_edited: EDITED, properties: { Name: "Keep me", Status: "To Do" }, status_group: "todo", gone: true },
    { database: "tasks", page_id: pageId("x-96", 99), last_edited: null, properties: {}, unreadable: true },
  ]);
});

test("the token goes only in the Authorization header: no reply file, rows file or summary holds it", async (context) => {
  const notion = await standIn(context);
  const { run, config } = await brainCopy(context);
  const tracked = notion.tables.tasks!.pages[3]!;
  notion.tracked = { [tracked.id as string]: tracked };
  const folder = join(run, "d");
  await mkdir(folder);
  const access = { path: "program" as const, token: TOKEN, base: notion.base };
  const summary = await readNotion(async (method, url, body) => notionCall(run, access, method, url, body), { config, properties: pullProperties(config), tracked: [{ page_id: tracked.id as string }], ready: true, catchUp: false, folder }, noWait);
  assert.ok(notion.calls.length > 0 && notion.calls.every((call) => call.authorization === `Bearer ${TOKEN}`));
  assert.ok(!JSON.stringify(summary).includes(TOKEN));
  for (const name of await readdir(folder)) assert.ok(!(await readFile(join(folder, name), "utf8")).includes(TOKEN), name);
});

test("with a cut-off the program asks Notion only for the rows edited since it, reads a ticked request again, and writes the snapshot the agent's path writes", async (context) => {
  const notion = await standIn(context);
  const { dir, run, home, config } = await brainCopy(context);
  const first = await cli(dir, home, ["sync", "pull", "--output", join(run, "one", "snapshot.json")], { UB_TEST_NOTION_API: notion.base });
  assert.equal(first.code, 0, first.text);
  assert.ok(notion.calls.every((call) => !JSON.stringify(call.body ?? {}).includes("last_edited_time")), "with no cut-off every database is read whole");

  const CUT = "2026-12-10T08:30:00Z";
  const entry = (id: string) => ({ id: id.replaceAll("-", ""), whole: NOW });
  const recordPath = join(dir, "_runs", "sync.json");
  const record = JSON.parse(await readFile(recordPath, "utf8"));
  record.cut_off = { at: CUT, databases: { areas: entry(DB.areas), people: { ...entry(DB.people), whole: "2026-12-02T08:00:00Z" }, inbox: entry(DB.inbox), documents: entry(DB.documents), projects: entry(DB.projects) } };
  await writeFile(recordPath, JSON.stringify(record));
  notion.tables.areas!.pages[1]!.last_edited_time = "2026-12-10T08:45:00.000Z";
  notion.calls.length = 0;

  const output = join(run, "two", "snapshot.json");
  const second = await cli(dir, home, ["sync", "pull", "--output", output], { UB_TEST_NOTION_API: notion.base });
  assert.equal(second.code, 0, second.text);
  const queried = (source: string) => notion.calls.filter((call) => call.method === "POST" && call.url.includes(source)).map((call) => call.body.filter);
  const edited = { timestamp: "last_edited_time", last_edited_time: { on_or_after: CUT } };
  assert.deepEqual(queried(notion.tables.areas!.source), [edited]);
  assert.deepEqual(queried(notion.tables.orgs!.source), [undefined], "a database with no entry is read whole");
  assert.deepEqual(queried(notion.tables.people!.source), [undefined, undefined], "a database last read whole more than 7 days before this read is read whole, though the cut-off is recent");
  assert.deepEqual(queried(notion.tables.inbox!.source), [{ and: [{ property: "Brain ID", rich_text: { is_not_empty: true } }, edited] }, { property: "Document asked", checkbox: { equals: true } }]);
  assert.ok(queried(notion.tables.tasks!.source).every((filter) => !JSON.stringify(filter).includes("last_edited_time")), "the Tasks queries keep their own filter");

  const files = (await readdir(join(run, "two", "notion"))).sort();
  assert.deepEqual(files, ["areas.1.json", "documents.1.json", "inbox.asked.1.json", "inbox.ids.1.json", "orgs.1.json", "people.1.json", "people.2.json", "projects.1.json", "tasks.asked.1.json"]);
  const snapshot = JSON.parse(await readFile(output, "utf8"));
  assert.deepEqual(snapshot.rows.filter((row: any) => row.database === "areas").map((row: any) => row.page_id), [pageId(DB.areas, 2)]);
  assert.equal(snapshot.rows.filter((row: any) => row.database === "people").length, 3);
  assert.ok(snapshot.rows.some((row: any) => row.database === "inbox" && row.properties["Document asked"] === true), "the request left ticked is read again");
  const reads = Object.fromEntries(snapshot.reads.map((read: any) => [read.database, read.since ?? null]));
  assert.deepEqual(reads, { areas: CUT, documents: CUT, inbox: CUT, orgs: null, people: null, projects: CUT, tasks: null });

  const properties = await cli(dir, home, ["sync", "properties"], {});
  assert.equal(properties.json.data.since.areas, CUT);
  const today = join(run, "today");
  await todaysPath(notion, config, join(today, "notion"), false, properties.json.data.since);
  const sinceFile = join(today, "since.json");
  await writeFile(sinceFile, JSON.stringify(properties.json));
  const made = await cli(dir, home, ["sync", "snapshot", "--input", join(today, "notion"), "--output", join(today, "snapshot.json"), "--since", sinceFile], {});
  assert.equal(made.code, 0, made.text);
  assert.deepEqual(JSON.parse(await readFile(join(today, "snapshot.json"), "utf8")), snapshot);
});

test("a write the last run never heard back from is read back before the pull reads, and recorded, so the plan sees no edit of yours", async (context) => {
  const notion = await standIn(context);
  const { dir, run, home } = await brainCopy(context);
  const maria = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
  notion.tracked[maria] = { object: "page", id: maria, last_edited_time: EDITED, in_trash: false, archived: false, parent: { type: "data_source_id", data_source_id: notion.tables.people!.source }, properties: { Name: title("Maria López"), Role: text("rol", "Head of product") } };
  await mkdir(join(dir, "_runs"), { recursive: true });
  const lines = [
    { v: 1, write: "w-00000000000000aa", event: "sending", at: "2026-12-10T06:48:10Z", note: "per-3h8w2n6c", database: "people", database_id: DB.people, page_id: maria, action: "update", fields: { Role: { before: "Lead", sent: "Head of product" } }, published: { Role: "Head of product" } },
    { v: 1, write: "w-00000000000000aa", event: "unknown", at: "2026-12-10T06:48:40Z", page_id: maria, status: null },
  ];
  await writeFile(join(dir, "_runs", "notion-writes.jsonl"), lines.map((line) => `${JSON.stringify(line)}\n`).join(""));
  const pulled = await cli(dir, home, ["sync", "pull", "--output", join(run, "pull", "snapshot.json")], { UB_TEST_NOTION_API: notion.base });
  assert.equal(pulled.code, 0, pulled.text);
  assert.deepEqual(pulled.json.data.settled.map((entry: Record<string, unknown>) => [entry.id, entry.outcome]), [["per-3h8w2n6c", "written"]]);
  const reads = notion.calls.map((call) => call.url);
  assert.ok(reads.findIndex((url) => url.includes(`/pages/${maria}`)) < reads.findIndex((url) => url.includes("/query")), "settled before the first query");
  assert.match(await readFile(join(dir, "knowledge", "people", "maria-lopez.md"), "utf8"), /notion_published:[\s\S]*Role: Head of product/);
  const record = (await readFile(join(dir, "_runs", "notion-writes.jsonl"), "utf8")).trim().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(record.map((line) => line.event), ["sending", "unknown", "settled"]);
});
