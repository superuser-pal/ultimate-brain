import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { notionCall } from "../src/lib/notion-token.ts";
import { PUBLISH_LOCK_PATH } from "../src/lib/records-lock.ts";
import { publishItems, sameField, WRITES_PATH, type PublishResult } from "../src/lib/notion-write.ts";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import type { ReadTiming } from "../src/lib/notion-read.ts";
import { settledLines } from "../src/lib/notion-settle.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const NOW = "2026-12-10T09:00:00Z";
const READ_FROM = "2026-12-10T08:50:00Z";
const BEFORE_PULL = "2026-12-10T08:00:00.000Z";
const AFTER_PULL = "2026-12-10T08:55:00.000Z";
const DIGEST = `sha256:${"a".repeat(64)}`;
const TOKEN = `ntn_${"Synthetic0Writer".repeat(3)}`;
const PEOPLE = "a1000000-0000-4000-8000-000000000006";
const PEOPLE_SOURCE = "f1000000-0000-4000-8000-000000000006";
const MEETINGS = "a1000000-0000-4000-8000-000000000005";
const MEETINGS_SOURCE = "f1000000-0000-4000-8000-000000000005";
const MARIA = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const MEETING = "3c4d5e6f-7a8b-4c0d-9e2f-3a4b5c6d7e8f";
const ACME = "6f7a8b9c-0d1e-4f2a-9b3c-4d5e6f7a8b9c";
const OTHER = "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b";
const SYNCED = { type: "date", value: { start: NOW, end: null } };

const rt = (value: string | null) => value === null || value === "" ? [] : [{ type: "text", text: { content: value }, plain_text: value }];

interface Page { object: "page"; id: string; last_edited_time: string; in_trash: boolean; archived: boolean; parent: Record<string, unknown>; properties: Record<string, any> }
interface Call { method: string; path: string; body: any; authorization: string | undefined }
interface StandIn { base: string; pages: Map<string, Page>; calls: Call[]; answer: ((call: Call) => "drop" | { status: number; body?: unknown } | null) | null; onWrite: ((call: Call) => void) | null; made: number }

const peopleSchema = { Name: { id: "title", type: "title" }, Summary: { id: "sum", type: "rich_text" }, Role: { id: "rol", type: "rich_text" }, Lifecycle: { id: "lif", type: "select" }, "Brain ID": { id: "bid", type: "rich_text" }, "Last Synced": { id: "ls", type: "date" }, Due: { id: "due", type: "date" }, Org: { id: "org", type: "relation" } };
const meetingsSchema = { Name: { id: "title", type: "title" }, Project: { id: "prj", type: "relation" }, Attendees: { id: "att", type: "relation" }, Area: { id: "ara", type: "relation" }, "Brain Status": { id: "bst", type: "status" }, "Brain ID": { id: "bid", type: "rich_text" } };

function notionsDate(date: any): unknown {
  if (date === null || date === undefined) return null;
  const form = (time: string | null) => typeof time === "string" && time.includes("T") ? new Date(/(Z|[+-]\d{2}:\d{2})$/.test(time) ? time : `${time}Z`).toISOString().replace("Z", "+00:00") : time;
  return { start: form(date.start), end: form(date.end ?? null), time_zone: null };
}

function value(type: string, given: any): Record<string, unknown> {
  if (type === "title" || type === "rich_text") return { [type]: (given?.[type] ?? []).map((part: any) => ({ ...part, plain_text: part.text?.content ?? "" })) };
  if (type === "relation") return { relation: given?.relation ?? [], has_more: false };
  if (type === "date") return { date: notionsDate(given?.date) };
  return { [type]: given?.[type] ?? null };
}

function schemaOf(source: string): Record<string, { id: string; type: string }> {
  return source === PEOPLE_SOURCE ? peopleSchema : meetingsSchema;
}

function maria(edited = BEFORE_PULL): Page {
  return {
    object: "page", id: MARIA, last_edited_time: edited, in_trash: false, archived: false, parent: { type: "data_source_id", data_source_id: PEOPLE_SOURCE },
    properties: {
      Name: { id: "title", type: "title", title: rt("Maria López") }, Summary: { id: "sum", type: "rich_text", rich_text: rt("Product lead at Acme.") },
      Role: { id: "rol", type: "rich_text", rich_text: rt("Product Manager") }, Lifecycle: { id: "lif", type: "select", select: { name: "Reviewed" } },
      "Brain ID": { id: "bid", type: "rich_text", rich_text: rt("per-3h8w2n6c") }, "Last Synced": { id: "ls", type: "date", date: null }, Due: { id: "due", type: "date", date: { start: "2026-03-01T10:00:00.000+00:00", end: null, time_zone: null } },
      Org: { id: "org", type: "relation", relation: [{ id: ACME }], has_more: false },
    },
  };
}

function meeting(): Page {
  return {
    object: "page", id: MEETING, last_edited_time: BEFORE_PULL, in_trash: false, archived: false, parent: { type: "data_source_id", data_source_id: MEETINGS_SOURCE },
    properties: {
      Name: { id: "title", type: "title", title: rt("Acme sync") }, Project: { id: "prj", type: "relation", relation: [{ id: OTHER }], has_more: false },
      Attendees: { id: "att", type: "relation", relation: [{ id: OTHER }], has_more: false }, Area: { id: "ara", type: "relation", relation: [], has_more: true },
      "Brain Status": { id: "bst", type: "status", status: { name: "Ready" } }, "Brain ID": { id: "bid", type: "rich_text", rich_text: rt("mtg-8c4n2p7w") },
    },
  };
}

function handle(state: StandIn, call: Call): { status: number; body: unknown } {
  let m = /^\/databases\/([^/]+)$/.exec(call.path);
  if (m && call.method === "GET") return { status: 200, body: { object: "database", id: m[1], data_sources: [{ id: `f${m[1]!.slice(1)}` }] } };
  m = /^\/data_sources\/([^/]+)$/.exec(call.path);
  if (m && call.method === "GET") return { status: 200, body: { object: "data_source", id: m[1], properties: Object.fromEntries(Object.entries(schemaOf(m[1]!)).map(([name, p]) => [name, { ...p, name }])) } };
  m = /^\/data_sources\/([^/]+)\/query$/.exec(call.path);
  if (m && call.method === "POST") {
    const wanted = call.body?.filter?.rich_text?.equals;
    const results = [...state.pages.values()].filter((page) => page.parent.data_source_id === m![1] && !page.in_trash && page.properties["Brain ID"]?.rich_text?.map((part: any) => part.plain_text).join("") === wanted);
    return { status: 200, body: { object: "list", results, has_more: false, next_cursor: null } };
  }
  m = /^\/pages\/([^/]+)$/.exec(call.path);
  if (m && call.method === "GET") { const page = state.pages.get(m[1]!); return page ? { status: 200, body: page } : { status: 404, body: { object: "error", code: "object_not_found" } }; }
  if (m && call.method === "PATCH") {
    const page = state.pages.get(m[1]!);
    if (!page) return { status: 404, body: { object: "error", code: "object_not_found" } };
    const schema = schemaOf(String(page.parent.data_source_id));
    for (const [name, given] of Object.entries(call.body.properties as Record<string, any>)) {
      const column = schema[name as keyof typeof schema];
      if (!column) return { status: 400, body: { object: "error", code: "validation_error" } };
      page.properties[name] = { id: column.id, type: column.type, ...value(column.type, given) };
    }
    page.last_edited_time = NOW;
    return { status: 200, body: page };
  }
  if (call.path === "/pages" && call.method === "POST") {
    const source = call.body.parent.data_source_id;
    const schema = schemaOf(source);
    state.made += 1;
    const id = `c0000000-0000-4000-8000-${String(state.made).padStart(12, "0")}`;
    const properties = Object.fromEntries(Object.entries(schema).map(([name, column]) => [name, { id: column.id, type: column.type, ...value(column.type, call.body.properties[name]) }]));
    const page: Page = { object: "page", id, last_edited_time: NOW, in_trash: false, archived: false, parent: { type: "data_source_id", data_source_id: source }, properties };
    state.pages.set(id, page);
    return { status: 200, body: page };
  }
  return { status: 400, body: { object: "error", code: "invalid_request_url" } };
}

async function standIn(context: TestContext): Promise<StandIn> {
  const state: StandIn = { base: "", pages: new Map([[MARIA, maria()], [MEETING, meeting()]]), calls: [], answer: null, onWrite: null, made: 0 };
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const call: Call = { method: request.method ?? "", path: (request.url ?? "").replace(/^\/v1/, "").split("?")[0]!, body: raw === "" ? undefined : JSON.parse(raw), authorization: request.headers.authorization };
      state.calls.push(call);
      if (call.method !== "GET" && !call.path.endsWith("/query")) state.onWrite?.(call);
      const forced = state.answer?.(call) ?? null;
      if (forced === "drop") { handle(state, call); request.socket.destroy(); return; }
      const answer = forced ?? handle(state, call);
      response.writeHead(answer.status, { "content-type": "application/json" });
      response.end(JSON.stringify(answer.body ?? { object: "error", status: answer.status, code: "forced" }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }));
  const address = server.address();
  state.base = `http://127.0.0.1:${typeof address === "object" && address !== null ? address.port : 0}/v1`;
  return state;
}

const writes = (state: StandIn) => state.calls.filter((call) => call.method !== "GET" && !call.path.endsWith("/query"));

async function brainCopy(context: TestContext): Promise<{ dir: string; home: string; run: string }> {
  const dir = await realpath(await fixtureCopy(context));
  const path = join(dir, "knowledge", "people", "maria-lopez.md");
  const text = await readFile(path, "utf8");
  await writeFile(path, text.replace("last_synced: 2026-12-05T08:31:00Z\n", "last_synced: 2026-12-05T08:31:00Z\nnotion_published:\n  Name: Maria López\n  Summary: Product lead at Acme.\n  Role: Product Manager\n  Lifecycle: Reviewed\n  Brain ID: per-3h8w2n6c\n"));
  await mkdir(join(dir, "_runs"), { recursive: true });
  await writeFile(join(dir, "_runs", "sync.json"), JSON.stringify({ version: 1, snapshot: { digest: DIGEST, as_of: READ_FROM, read_from: READ_FROM }, published_at: null, plans: [] }, null, 2));
  const home = await realpath(await mkdtemp(join(tmpdir(), "sync-publish-home-")));
  const run = await realpath(await mkdtemp(join(tmpdir(), "sync-publish-run-")));
  context.after(async () => { await rm(home, { recursive: true, force: true }); await rm(run, { recursive: true, force: true }); });
  return { dir, home, run };
}

const emptyStore: SecureStore = {
  available: true,
  async prompt() { return { problem: "empty", copyLeft: null }; },
  async read() { return null; },
  async presence() { return "missing"; },
  async remove() { return { removed: false, message: "" }; },
};

async function cli(dir: string, home: string, args: string[], env: NodeJS.ProcessEnv) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli([...args, "--brain", dir, "--now", NOW, "--json"], {
    io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: (text) => err.push(String(text)) } },
    env: { PATH: process.env.PATH, ...env }, homeDirectory: home, secureStore: emptyStore,
  });
  return { code, json: JSON.parse(out.join("")), text: out.join("") + err.join("") };
}

function update(properties: Record<string, unknown>, published: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return { id: "per-3h8w2n6c", type: "person", database: "people", database_id: PEOPLE, page_id: MARIA, action: "update", properties: { ...properties, "Last Synced": SYNCED }, body: null, sections: null, pending_relations: [], published, ...extra };
}

function createCarlos() {
  return {
    id: "per-9t2c6m4a", type: "person", database: "people", database_id: PEOPLE, page_id: null, action: "create",
    properties: { Name: { type: "title", value: "Carlos Ruiz" }, Summary: { type: "rich_text", value: "Developer at Acme." }, Lifecycle: { type: "select", value: "Draft" }, "Brain ID": { type: "rich_text", value: "per-9t2c6m4a" }, "Last Synced": SYNCED },
    body: null, sections: null, pending_relations: [{ property: "Org", ids: ["org-6d1f9z3k"] }], published: { Name: "Carlos Ruiz", Summary: "Developer at Acme.", Lifecycle: "Draft", "Brain ID": "per-9t2c6m4a" },
  };
}

async function renderFile(run: string, items: unknown[], extra: Record<string, unknown> = {}): Promise<string> {
  const file = join(run, `render-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify({ rendered_at: NOW, snapshot: DIGEST, preview: false, items, errors: [], skipped: [], ...extra }));
  return file;
}

function recordLines(dir: string): Array<Record<string, any>> {
  try {
    return readFileSync(join(dir, WRITES_PATH), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  } catch {
    return [];
  }
}

const frontmatter = async (dir: string, file: string) => readFile(join(dir, file), "utf8");

test("the planned fields and no others are written, each read back as sent, recorded, with the former value noted before the write", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  let noted: Array<Record<string, any>> = [];
  notion.onWrite = () => { noted = recordLines(dir); };
  const file = await renderFile(run, [update({ Summary: { type: "rich_text", value: "Product manager at Acme." } }, { Summary: "Product manager at Acme." })]);
  const published = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(published.code, 0, published.text);
  const item = published.json.data.items[0];
  assert.equal(item.result, "written");
  assert.equal(item.how, "updated");
  assert.deepEqual(item.fields, ["Summary", "Last Synced"]);
  assert.deepEqual(item.kept, []);
  const sent = writes(notion);
  assert.equal(sent.length, 1);
  assert.deepEqual(Object.keys(sent[0]!.body.properties).sort(), ["Last Synced", "Summary"]);
  const page = notion.pages.get(MARIA)!;
  assert.equal(page.properties.Summary.rich_text[0].text.content, "Product manager at Acme.");
  assert.equal(page.properties.Role.rich_text[0].text.content, "Product Manager");
  assert.equal(noted.length, 1, "the write was noted before it was sent");
  assert.equal(noted[0]!.event, "sending");
  assert.deepEqual(noted[0]!.fields.Summary, { before: "Product lead at Acme.", sent: "Product manager at Acme." });
  const lines = recordLines(dir);
  assert.deepEqual(lines.map((line) => line.event), ["sending", "written"]);
  assert.equal(lines[1]!.fields.Summary.after, "Product manager at Acme.");
  const note = await frontmatter(dir, "knowledge/people/maria-lopez.md");
  assert.match(note, /notion_published:[\s\S]*Summary: Product manager at Acme\./);
  assert.equal(published.json.data.records[0].result, "recorded");
  assert.ok(notion.calls.every((call) => call.authorization === undefined));
  assert.ok(notion.calls.every((call) => !/\/blocks|\/markdown/.test(call.path)));
  assert.match(JSON.parse(await readFile(join(dir, "_runs", "sync.json"), "utf8")).published_at, /^2026-12-10T09:00:00/);
  assert.match(await readFile(join(dir, ".gitignore"), "utf8"), /_runs\//);
});

test("a field you edited in Notion after the pull is kept, named and not recorded, while the brain's other field is written", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const page = notion.pages.get(MARIA)!;
  page.properties.Role.rich_text = rt("Head of product");
  page.last_edited_time = AFTER_PULL;
  const file = await renderFile(run, [update({ Summary: { type: "rich_text", value: "Product manager at Acme." }, Role: { type: "rich_text", value: "Designer" } }, { Summary: "Product manager at Acme.", Role: "Designer" })]);
  const published = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(published.code, 0, published.text);
  const item = published.json.data.items[0];
  assert.equal(item.result, "written");
  assert.deepEqual(item.kept, [{ property: "Role", reason: "CHANGED_IN_NOTION" }]);
  assert.deepEqual(Object.keys(writes(notion)[0]!.body.properties).sort(), ["Last Synced", "Summary"]);
  assert.equal(page.properties.Role.rich_text[0].plain_text, "Head of product");
  const note = await frontmatter(dir, "knowledge/people/maria-lopez.md");
  assert.match(note, /Role: Product Manager/, "S keeps its earlier Role, so the next pull asks about yours");
  assert.doesNotMatch(note, /Role: Designer/);
});

test("with no field the brain may write, nothing is sent and the item is kept", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  notion.pages.get(MARIA)!.properties.Summary.rich_text = rt("Yours");
  const file = await renderFile(run, [update({ Summary: { type: "rich_text", value: "Brain's" } }, { Summary: "Brain's" })]);
  const published = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(published.code, 0, published.text);
  assert.equal(published.json.data.items[0].result, "kept");
  assert.deepEqual(published.json.data.items[0].kept, [{ property: "Summary", reason: "CHANGED_IN_NOTION" }]);
  assert.equal(writes(notion).length, 0);
  assert.deepEqual(recordLines(dir), []);
});

test("a field with no baseline is written only when the page wasn't edited after the pull's read began", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const item = update({ Lifecycle: { type: "select", value: "Disputed" } }, {});
  const md = join(dir, "knowledge", "people", "maria-lopez.md");
  await writeFile(md, (await readFile(md, "utf8")).replace("  Lifecycle: Reviewed\n", ""));
  const quiet = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [item])], { UB_TEST_NOTION_API: notion.base });
  assert.equal(quiet.json.data.items[0].result, "written", quiet.text);
  await writeFile(md, (await readFile(md, "utf8")).replace(/notion_published:\n(  .*\n)*/, "notion_published:\n  Name: Maria López\n"));
  notion.pages.get(MARIA)!.last_edited_time = AFTER_PULL;
  const edited = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [{ ...item, properties: { Lifecycle: { type: "select", value: "Reviewed" }, "Last Synced": SYNCED } }])], { UB_TEST_NOTION_API: notion.base });
  assert.deepEqual(edited.json.data.items[0].kept, [{ property: "Lifecycle", reason: "NO_BASELINE" }]);
  assert.equal(edited.json.data.items[0].result, "kept");
});

test("a create looks for its Brain ID first, so a create sent twice makes one page", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const file = await renderFile(run, [createCarlos()]);
  const first = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(first.code, 0, first.text);
  assert.equal(first.json.data.items[0].how, "created");
  const made = first.json.data.items[0].page_id;
  assert.match(await frontmatter(dir, "knowledge/people/carlos-ruiz.md"), new RegExp(`notion: ${made}`));
  const md = join(dir, "knowledge", "people", "carlos-ruiz.md");
  await writeFile(md, (await readFile(md, "utf8")).replace(/^notion: .*\n/m, ""));
  const again = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(again.code, 0, again.text);
  assert.equal(again.json.data.items[0].how, "found");
  assert.equal(again.json.data.items[0].page_id, made);
  assert.equal(notion.made, 1);
  assert.equal(writes(notion).filter((call) => call.path === "/pages").length, 1);
  assert.deepEqual(recordLines(dir).map((line) => line.event), ["sending", "written", "found"]);
  assert.equal(recordLines(dir)[0]!.page_id, null);
  assert.equal("before" in recordLines(dir)[0]!.fields.Name, false, "a page that didn't exist has no former value");

  notion.pages.get(made)!.properties.Summary.rich_text = rt("Yours");
  await writeFile(md, (await readFile(md, "utf8")).replace(/^notion: .*\n/m, ""));
  const differs = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(differs.code, 1);
  assert.equal(differs.json.data.items[0].reason, "FOUND");
  assert.equal(notion.made, 1);
});

test("a write whose reply is lost is unknown, never recorded as done and never sent again, and a 5xx is unknown too", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  notion.answer = (call) => call.method === "PATCH" ? "drop" : null;
  const file = await renderFile(run, [update({ Summary: { type: "rich_text", value: "Product manager at Acme." } }, { Summary: "Product manager at Acme." })]);
  const lost = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(lost.code, 1, lost.text);
  assert.equal(lost.json.data.items[0].result, "unknown");
  assert.equal(lost.json.data.items[0].reason, "NO_ANSWER");
  assert.deepEqual(lost.json.data.records, []);
  assert.doesNotMatch(await frontmatter(dir, "knowledge/people/maria-lopez.md"), /Summary: Product manager at Acme\./);
  assert.deepEqual(recordLines(dir).map((line) => line.event), ["sending", "unknown"]);
  notion.answer = null;
  const again = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.deepEqual(again.json.data.settled.map((entry: Record<string, unknown>) => [entry.write, entry.outcome]), [[lost.json.data.items[0].write, "written"]], "read back before anything was sent again");
  assert.match(await frontmatter(dir, "knowledge/people/maria-lopez.md"), /Summary: Product manager at Acme\./);

  const other = await brainCopy(context);
  const server = await standIn(context);
  server.answer = (call) => call.method === "POST" && call.path === "/pages" ? { status: 502 } : null;
  const failed = await cli(other.dir, other.home, ["sync", "publish", "--render", await renderFile(other.run, [createCarlos()])], { UB_TEST_NOTION_API: server.base });
  assert.equal(failed.json.data.items[0].result, "unknown");
  assert.equal(failed.json.data.items[0].reason, "SERVER_ERROR");
  assert.deepEqual(recordLines(other.dir).map((line) => line.event), ["sending", "unknown"]);
});

test("Notion's refusal of a write is recorded as refused, and nothing is recorded in the brain", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  notion.answer = (call) => call.method === "PATCH" ? { status: 400, body: { object: "error", status: 400, code: "validation_error" } } : null;
  const file = await renderFile(run, [update({ Summary: { type: "rich_text", value: "New" } }, { Summary: "New" })]);
  const refused = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(refused.code, 1);
  assert.deepEqual({ result: refused.json.data.items[0].result, reason: refused.json.data.items[0].reason, code: refused.json.data.items[0].code }, { result: "failed", reason: "REFUSED", code: "validation_error" });
  assert.deepEqual(recordLines(dir).map((line) => line.event), ["sending", "refused"]);
});

test("page bodies, pages made with a body or a template, and the trash wait for the agent; an update's properties are written without its body", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const withBody = update({ Summary: { type: "rich_text", value: "New" }, "Refresh asked": { type: "checkbox", value: false } }, { Summary: "New", "@content": `sha256:${"b".repeat(64)}`, "@git_body": `sha256:${"c".repeat(64)}` }, { body: "A body" });
  const project = { ...createCarlos(), id: "prj-1a2b3c4d", template: { type: "default" }, pending_relations: [] };
  const reference = { ...createCarlos(), id: "ref-1a2b3c4d", body: "Text" };
  const trash = { ...createCarlos(), id: "ref-5e6f7a8b", action: "trash", page_id: OTHER, properties: {}, published: { "@trashed": NOW } };
  const relations = { ...update({}, {}), id: "org-6d1f9z3k", page_id: ACME, pending_relations: [{ property: "Client", ids: ["org-1"] }] };
  const published = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [withBody, project, reference, trash, relations])], { UB_TEST_NOTION_API: notion.base });
  assert.equal(published.code, 0, published.text);
  assert.deepEqual(published.json.data.items.map((item: PublishResult) => [item.id, item.result, item.waiting]), [
    ["per-3h8w2n6c", "written", "body"], ["prj-1a2b3c4d", "waiting", "page"], ["ref-1a2b3c4d", "waiting", "page"], ["ref-5e6f7a8b", "waiting", "trash"], ["org-6d1f9z3k", "waiting", "relations"],
  ]);
  assert.deepEqual(Object.keys(writes(notion)[0]!.body.properties).sort(), ["Last Synced", "Summary"]);
  assert.equal(writes(notion).length, 1);
  const note = await frontmatter(dir, "knowledge/people/maria-lopez.md");
  assert.doesNotMatch(note, /@content|@git_body/);
  assert.match(published.json.data.summary.waiting.toString(), /^4$/);
});

test("if_empty and add keep what you set, and an absent, an unreadable and a wrongly typed property are kept apart", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const item = {
    id: "mtg-8c4n2p7w", type: "meeting", database: "meetings", database_id: MEETINGS, page_id: MEETING, action: "update", body: null, sections: null, pending_relations: [],
    properties: {
      Project: { type: "relation", value: [ACME], mode: "if_empty" }, Attendees: { type: "relation", value: [MARIA], mode: "add" }, Area: { type: "relation", value: [ACME], mode: "if_empty" },
      Ghost: { type: "rich_text", value: "x" }, Name: { type: "rich_text", value: "Renamed" }, "Brain Status": { type: "select", value: "Done" },
    },
    published: { Project: [ACME], Attendees: [MARIA], Area: [ACME], Ghost: "x", Name: "Renamed", "Brain Status": "Done" },
  };
  const md = join(dir, "knowledge", "meetings", "2026-12-03-acme-sync.md");
  await writeFile(md, (await readFile(md, "utf8")).replace(`notion: ${MEETING}\n`, `notion: ${MEETING}\nnotion_published:\n  Brain Status: Ready\n`));
  const published = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [item])], { UB_TEST_NOTION_API: notion.base });
  assert.equal(published.code, 0, published.text);
  const out = published.json.data.items[0];
  assert.equal(out.result, "written");
  assert.deepEqual(out.kept, [
    { property: "Project", reason: "NOT_EMPTY" }, { property: "Area", reason: "UNREADABLE" }, { property: "Ghost", reason: "ABSENT" }, { property: "Name", reason: "OTHER_TYPE" },
  ]);
  const sent = writes(notion)[0]!.body.properties;
  assert.deepEqual(Object.keys(sent).sort(), ["Attendees", "Brain Status"]);
  assert.deepEqual(sent.Attendees.relation.map((r: { id: string }) => r.id), [OTHER, MARIA]);
  assert.deepEqual(sent["Brain Status"], { status: { name: "Done" } });
  const note = await frontmatter(dir, "knowledge/meetings/2026-12-03-acme-sync.md");
  assert.match(note, /Project:/, "NOT_EMPTY is recorded as rendered, as on today's path");
  assert.doesNotMatch(note, /Ghost|Renamed/);
});

test("with no token, or the render's pull no longer in force, nothing is called and nothing written", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const file = await renderFile(run, [update({ Summary: { type: "rich_text", value: "New" } }, { Summary: "New" })]);
  const none = await cli(dir, home, ["sync", "publish", "--render", file], {});
  assert.equal(none.json.error.code, "NOTION_TOKEN_NOT_IN_USE");
  assert.equal(none.json.error.details.reason, "not-set");
  const other = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [], { snapshot: `sha256:${"d".repeat(64)}` })], { UB_TEST_NOTION_API: notion.base });
  assert.deepEqual([other.json.error.code, other.json.error.details.reason], ["PULL_REQUIRED", "OTHER_SNAPSHOT"]);
  const preview = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [], { preview: true })], { UB_TEST_NOTION_API: notion.base });
  assert.equal(preview.json.error.code, "INPUT_INVALID");
  assert.equal(notion.calls.length, 0);
  assert.deepEqual(recordLines(dir), []);
});

test("a refused token stops the run before any other call, and the pages written before it are recorded", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  notion.answer = (call) => call.method === "POST" && call.path === "/pages" ? { status: 401, body: { object: "error", status: 401, code: "unauthorized" } } : null;
  const file = await renderFile(run, [update({ Summary: { type: "rich_text", value: "New" } }, { Summary: "New" }), createCarlos()]);
  const refused = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(refused.json.error.code, "NOTION_TOKEN_REFUSED");
  assert.match(await frontmatter(dir, "knowledge/people/maria-lopez.md"), /Summary: New/);
  assert.deepEqual(recordLines(dir).map((line) => line.event), ["sending", "written", "sending", "refused"]);
  assert.equal(notion.calls.at(-1)!.path, "/pages");
});

test("a 429 on a write is waited out and the write sent again, and the token is in no result or record", async (context) => {
  const notion = await standIn(context);
  const { dir } = await brainCopy(context);
  let limited = false;
  notion.answer = (call) => {
    if (!limited && call.method === "PATCH") { limited = true; return { status: 429 }; }
    return null;
  };
  const access = { path: "program" as const, token: TOKEN, base: notion.base };
  const results: PublishResult[] = [];
  const noWait: ReadTiming = { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5_000, backoff: [1, 2], patience: 10_000 };
  const render = { rendered_at: NOW, snapshot: DIGEST, items: [update({ Summary: { type: "rich_text", value: "New" } }, { Summary: "New" }) as never] };
  const summary = await publishItems((method, path, body) => notionCall(dir, access, method, path, body), { root: dir, render, readFrom: READ_FROM, baseline: () => ({ Summary: "Product lead at Acme." }), now: () => new Date(NOW) }, results, noWait);
  assert.equal(results[0]!.result, "written");
  assert.equal(summary.retries, 1);
  assert.equal(writes(notion).length, 2);
  assert.ok(notion.calls.every((call) => call.authorization === `Bearer ${TOKEN}`));
  assert.doesNotMatch(JSON.stringify(results), new RegExp(TOKEN));
  assert.doesNotMatch(readFileSync(join(dir, WRITES_PATH), "utf8"), new RegExp(TOKEN));
});

test("a date with no time in the baseline doesn't match a date with a time in Notion: your added time is kept and named", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const md = join(dir, "knowledge", "people", "maria-lopez.md");
  await writeFile(md, (await readFile(md, "utf8")).replace("  Brain ID: per-3h8w2n6c\n", "  Brain ID: per-3h8w2n6c\n  Due:\n    start: \"2026-03-01\"\n    end: null\n"));
  const file = await renderFile(run, [update({ Due: { type: "date", value: { start: "2026-03-05", end: null } } }, { Due: { start: "2026-03-05", end: null } })]);
  const published = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(published.code, 0, published.text);
  assert.equal(published.json.data.items[0].result, "kept");
  assert.deepEqual(published.json.data.items[0].kept, [{ property: "Due", reason: "CHANGED_IN_NOTION" }]);
  assert.equal(writes(notion).length, 0);
  assert.equal(notion.pages.get(MARIA)!.properties.Due.date.start, "2026-03-01T10:00:00.000+00:00");
});

test("the ownership comparison holds dates strictly, and the read-back takes Notion's own form", () => {
  const same = (a: unknown, b: unknown, readBack = false) => sameField("people", "Due", a, b, readBack);
  assert.equal(same({ start: "2026-03-01", end: null }, { start: "2026-03-01T00:00:00.000+00:00", end: null }), false);
  assert.equal(same({ start: "2026-03-01", end: null }, { start: "2026-03-01T00:00:00.000+00:00", end: null }, true), false);
  assert.equal(same({ start: "2026-03-01", end: null }, { start: "2026-03-01", end: null }), true);
  assert.equal(same({ start: "2026-03-01T09:00:00Z", end: null }, { start: "2026-03-01T10:00:00.000+01:00", end: null }), true);
  assert.equal(same({ start: "2026-03-01T09:00:00Z", end: null }, { start: "2026-03-01T09:00:00Z", end: "2026-03-02" }), false);
  assert.equal(same({ start: "2026-03-01T09:00:00Z", end: null }, { start: "2026-03-01T09:00:00Z", end: null, time_zone: "Europe/Madrid" }), false);
  assert.equal(same({ start: "2026-03-01T09:00:00", end: null }, { start: "2026-03-01T09:00:00.000+00:00", end: null }), false, "no offset: only the same text matches");
  assert.equal(same({ start: "2026-12-10T09:00:00Z", end: null }, { start: "2026-12-10T09:00:00.000+00:00", end: null }, true), true);
  assert.equal(same({ start: "2026-12-10T09:00:00", end: null }, { start: "2026-12-10T09:00:00.000+00:00", end: null }, true), true);
  assert.equal(same([], null), false, "an empty list and no value count as different");
});

test("a time with no offset is never read in the computer's zone", () => {
  const module = pathToFileURL(join(import.meta.dirname, "..", "src", "lib", "notion-write.ts")).href;
  const code = `const { sameField } = await import(${JSON.stringify(module)});
const same = (a, b, readBack = false) => sameField("people", "Due", { start: a, end: null }, { start: b, end: null }, readBack);
console.log(JSON.stringify([same("2026-03-01T09:00:00", "2026-03-01T14:00:00Z"), same("2026-03-01T09:00:00", "2026-03-01T09:00:00"), same("2026-03-01T09:00:00", "2026-03-01T09:00:00.000+00:00", true), same("2026-03-01T09:00:00", "2026-03-01T14:00:00.000+00:00", true)]));`;
  const result = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", code], { encoding: "utf8", env: { ...process.env, TZ: "America/New_York" } });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout.trim()), [false, true, true, false]);
});

test("a 409 to a write is unknown, since part of it may have applied, and is never sent again here", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  notion.answer = (call) => call.method === "PATCH" ? { status: 409, body: { object: "error", status: 409, code: "conflict_error" } } : null;
  const file = await renderFile(run, [update({ Summary: { type: "rich_text", value: "New" } }, { Summary: "New" })]);
  const conflict = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(conflict.code, 1);
  assert.deepEqual([conflict.json.data.items[0].result, conflict.json.data.items[0].reason, conflict.json.data.items[0].status], ["unknown", "CONFLICT", 409]);
  assert.deepEqual(recordLines(dir).map((line) => line.event), ["sending", "unknown"]);
  notion.answer = null;
  const again = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(again.json.data.settled[0].outcome, "not-written", "Notion held the baseline, so it may be sent again");
  assert.equal(again.json.data.items[0].result, "written");
  assert.equal(writes(notion).length, 2);
});

const SESSIONS: Array<[string, NodeJS.ProcessEnv]> = [["a session", {}], ["a scheduled run", { UB_RUN_JOB: "catch-up", UB_RUN_SLOT: NOW, UB_RUN_ID: "run-7k2m9q4x" }]];
const summaryItem = () => update({ Summary: { type: "rich_text", value: "Product manager at Acme." } }, { Summary: "Product manager at Acme." });

for (const [who, env] of SESSIONS) {
  test(`${who}: a lost acknowledgement Notion applied is read back, recorded, and makes no second page or overwrite`, async (context) => {
    const notion = await standIn(context);
    const { dir, home, run } = await brainCopy(context);
    notion.answer = (call) => call.method === "PATCH" || (call.method === "POST" && call.path === "/pages") ? "drop" : null;
    const file = await renderFile(run, [summaryItem(), createCarlos()]);
    const lost = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base, ...env });
    assert.deepEqual(lost.json.data.items.map((item: PublishResult) => [item.result, item.reason]), [["unknown", "NO_ANSWER"], ["unknown", "NO_ANSWER"]]);
    assert.equal(notion.made, 1);
    notion.answer = null;
    const settled = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [])], { UB_TEST_NOTION_API: notion.base, ...env });
    assert.equal(settled.code, 0, settled.text);
    assert.deepEqual(settled.json.data.settled.map((entry: Record<string, unknown>) => [entry.id, entry.outcome]), [["per-3h8w2n6c", "written"], ["per-9t2c6m4a", "written"]]);
    assert.equal(writes(notion).length, 2, "nothing was sent again");
    assert.equal(notion.made, 1, "no second page");
    assert.match(await frontmatter(dir, "knowledge/people/maria-lopez.md"), /Summary: Product manager at Acme\./);
    const carlos = await frontmatter(dir, "knowledge/people/carlos-ruiz.md");
    assert.match(carlos, /notion: c0000000-0000-4000-8000-000000000001/);
    assert.match(carlos, /Summary: Developer at Acme\./);
    assert.deepEqual(recordLines(dir).map((line) => line.event), ["sending", "unknown", "sending", "unknown", "settled", "settled"]);
    const again = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base, ...env });
    assert.deepEqual(again.json.data.settled, [], "a settled write is read once");
    assert.deepEqual(again.json.data.items.map((item: PublishResult) => [item.result, item.how]), [["written", "held"], ["written", "found"]]);
    assert.equal(writes(notion).length, 2, "a write proven once is never sent a second time");
    assert.equal(notion.made, 1);
  });

  test(`${who}: a partial publication records only what Notion applied and sends the rest again`, async (context) => {
    const notion = await standIn(context);
    const { dir, home, run } = await brainCopy(context);
    notion.answer = (call) => {
      if (call.method !== "PATCH") return null;
      notion.pages.get(MARIA)!.properties.Summary.rich_text = rt("Product manager at Acme.");
      return { status: 409, body: { object: "error", status: 409, code: "conflict_error" } };
    };
    const item = update({ Summary: { type: "rich_text", value: "Product manager at Acme." }, Role: { type: "rich_text", value: "Head of product" } }, { Summary: "Product manager at Acme.", Role: "Head of product" });
    const first = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [item])], { UB_TEST_NOTION_API: notion.base, ...env });
    assert.equal(first.json.data.items[0].reason, "CONFLICT");
    notion.answer = null;
    const second = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [item])], { UB_TEST_NOTION_API: notion.base, ...env });
    assert.equal(second.code, 0, second.text);
    const entry = second.json.data.settled[0];
    assert.equal(entry.outcome, "part-written");
    assert.deepEqual(entry.fields.sent, ["Summary"]);
    assert.deepEqual(entry.fields.before.sort(), ["Last Synced", "Role"]);
    assert.equal(second.json.data.items[0].result, "written");
    assert.equal(notion.pages.get(MARIA)!.properties.Role.rich_text[0].plain_text, "Head of product");
    assert.equal(second.json.data.records.length, 2, "the settled part, then the item");
  });

  test(`${who}: a lookup whose page of results isn't the last makes nothing, and a later read settles it`, async (context) => {
    const notion = await standIn(context);
    const { dir, home, run } = await brainCopy(context);
    notion.answer = (call) => call.method === "POST" && call.path === "/pages" ? "drop" : null;
    const file = await renderFile(run, [createCarlos()]);
    await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base, ...env });
    notion.answer = (call) => call.path.endsWith("/query") ? { status: 200, body: { object: "list", results: [], has_more: true, next_cursor: "abc" } } : null;
    const cut = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base, ...env });
    assert.equal(cut.code, 1);
    assert.deepEqual(cut.json.data.settled.map((entry: Record<string, unknown>) => [entry.result, entry.reason]), [["left", "NOT_READ"]]);
    assert.equal(cut.json.data.items[0].reason, "UNSETTLED");
    assert.equal(notion.made, 1, "an incomplete reply is never taken for no page");
    assert.match(settledLines(cut.json.data.settled), /per-9t2c6m4a: a write not confirmed is left for the next run \(Notion couldn't be read\)/);
    notion.answer = null;
    const read = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base, ...env });
    assert.equal(read.json.data.settled[0].outcome, "written");
    assert.equal(read.json.data.items[0].how, "found");
    assert.equal(notion.made, 1);
  });

  test(`${who}: an edit you made after a write whose reply was lost is kept and named, never overwritten`, async (context) => {
    const notion = await standIn(context);
    const { dir, home, run } = await brainCopy(context);
    notion.answer = (call) => call.method === "PATCH" ? "drop" : null;
    const file = await renderFile(run, [summaryItem()]);
    await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base, ...env });
    notion.answer = null;
    notion.pages.get(MARIA)!.properties.Summary.rich_text = rt("Leads product at Acme.");
    const settled = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base, ...env });
    assert.equal(settled.code, 1);
    assert.equal(settled.json.data.settled[0].outcome, "edited");
    assert.deepEqual(settled.json.data.settled[0].fields.other, ["Summary"]);
    assert.equal(settledLines(settled.json.data.settled), "per-3h8w2n6c: a write not confirmed was read back: edited, Summary is yours, kept\n");
    assert.deepEqual(settled.json.data.items[0].kept, [{ property: "Summary", reason: "CHANGED_IN_NOTION" }]);
    assert.equal(writes(notion).length, 1, "nothing sent over your edit");
    assert.equal(notion.pages.get(MARIA)!.properties.Summary.rich_text[0].plain_text, "Leads product at Acme.");
    const note = await frontmatter(dir, "knowledge/people/maria-lopez.md");
    assert.match(note, /Summary: Product lead at Acme\./, "S keeps its earlier value, so the next pull asks about yours");
  });
}

test("a write sent less than 10 minutes ago may still be out in another command, so it is left and its note sends nothing", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  await mkdir(join(dir, "_runs"), { recursive: true });
  const at = new Date(Date.now() - 2 * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  await writeFile(join(dir, WRITES_PATH), `${JSON.stringify({ v: 1, write: "w-0000000000000001", event: "sending", at, note: "per-3h8w2n6c", database: "people", database_id: PEOPLE, page_id: MARIA, action: "update", fields: { Summary: { before: "Product lead at Acme.", sent: "Product manager at Acme." } } })}\n`);
  const left = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [summaryItem()])], { UB_TEST_NOTION_API: notion.base });
  assert.equal(left.code, 1);
  assert.deepEqual(left.json.data.settled, [{ write: "w-0000000000000001", id: "per-3h8w2n6c", result: "left", reason: "RECENT" }]);
  assert.equal(left.json.data.items[0].reason, "UNSETTLED");
  assert.equal(writes(notion).length, 0);
  assert.ok(notion.calls.every((call) => call.path !== `/pages/${MARIA}`), "not even read");
});

test("a page gone to the trash settles its write as gone, records nothing, and a create with two pages is a duplicate", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  notion.answer = (call) => call.method === "PATCH" ? { status: 502 } : null;
  await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [summaryItem()])], { UB_TEST_NOTION_API: notion.base });
  notion.answer = null;
  notion.pages.get(MARIA)!.in_trash = true;
  const gone = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [])], { UB_TEST_NOTION_API: notion.base });
  assert.equal(gone.json.data.settled[0].outcome, "gone");
  assert.deepEqual(gone.json.data.records, []);
  assert.doesNotMatch(await frontmatter(dir, "knowledge/people/maria-lopez.md"), /Summary: Product manager/);
});

test("two publishes started at once make one page: the second is refused with WRITE_CONFLICT, and sends and notes nothing", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const file = await renderFile(run, [createCarlos()]);
  const both = await Promise.all([0, 1].map(() => cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base })));
  const made = both.filter((one) => one.code === 0);
  const refused = both.filter((one) => one.code !== 0);
  assert.equal(made.length, 1, both.map((one) => one.text).join("\n"));
  assert.equal(refused.length, 1);
  assert.deepEqual([refused[0]!.json.error.code, refused[0]!.json.error.details.record], ["WRITE_CONFLICT", PUBLISH_LOCK_PATH]);
  assert.equal(made[0]!.json.data.items[0].how, "created");
  assert.equal(notion.made, 1);
  assert.equal(writes(notion).filter((call) => call.path === "/pages").length, 1);
  assert.equal(notion.calls.filter((call) => call.path.endsWith("/query")).length, 1, "the refused publish looked for no page");
  assert.deepEqual(recordLines(dir).map((line) => line.event), ["sending", "written"]);
  await assert.rejects(readFile(join(dir, PUBLISH_LOCK_PATH)), "no lock is left behind");
});

test("a publish lock held by a live command refuses the publish, and one left by a stopped publish is taken", { timeout: 30_000 }, async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const file = await renderFile(run, [createCarlos()]);
  const live = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
  context.after(() => live.kill());
  const held = `${JSON.stringify({ pid: live.pid, host: hostname(), started: new Date().toISOString() })}\n`;
  await writeFile(join(dir, PUBLISH_LOCK_PATH), held);
  const refused = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(refused.json.error?.code, "WRITE_CONFLICT", refused.text);
  assert.equal(notion.calls.length, 0, "nothing is read or sent");
  assert.deepEqual(recordLines(dir), [], "nothing is noted");
  assert.equal(await readFile(join(dir, PUBLISH_LOCK_PATH), "utf8"), held, "the live lock stays");

  live.kill();
  await new Promise((resolve) => live.once("exit", resolve));
  const published = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(published.code, 0, published.text);
  assert.equal(published.json.data.items[0].how, "created");
  assert.equal(notion.made, 1);
  await assert.rejects(readFile(join(dir, PUBLISH_LOCK_PATH)), "the left lock is gone, and so is the command's own");
});

test("settling runs under the publish lock: while a live command holds it, a publish and a pull settle nothing and read nothing, and the pull check waits for it too", { timeout: 30_000 }, async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  notion.answer = (call) => call.method === "PATCH" ? "drop" : null;
  const file = await renderFile(run, [summaryItem()]);
  await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  notion.answer = null;
  const before = recordLines(dir);
  const calls = notion.calls.length;
  const live = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
  context.after(() => live.kill());
  const held = `${JSON.stringify({ pid: live.pid, host: hostname(), started: new Date().toISOString() })}\n`;
  await writeFile(join(dir, PUBLISH_LOCK_PATH), held);
  const publish = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.deepEqual([publish.json.error?.code, publish.json.error?.details?.record], ["WRITE_CONFLICT", PUBLISH_LOCK_PATH], publish.text);
  const pull = await cli(dir, home, ["sync", "pull", "--output", join(run, "pull", "snapshot.json")], { UB_TEST_NOTION_API: notion.base });
  assert.deepEqual([pull.json.error?.code, pull.json.error?.details?.record], ["WRITE_CONFLICT", PUBLISH_LOCK_PATH], pull.text);
  const stale = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [], { snapshot: `sha256:${"d".repeat(64)}` })], { UB_TEST_NOTION_API: notion.base });
  assert.equal(stale.json.error?.code, "WRITE_CONFLICT", "the pull check is made inside the lock");
  assert.equal(notion.calls.length, calls, "nothing read or sent");
  assert.deepEqual(recordLines(dir), before, "nothing settled");
  assert.equal(await readFile(join(dir, PUBLISH_LOCK_PATH), "utf8"), held);
  await rm(join(dir, PUBLISH_LOCK_PATH));
  const settled = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(settled.json.data.settled[0].outcome, "written");
  await assert.rejects(readFile(join(dir, PUBLISH_LOCK_PATH)), "the lock is released");
});

test("a create with no answer and no page found yet is sent again only once 10 minutes have passed, so Notion's lag makes no duplicate (#782 review)", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  notion.answer = (call) => call.method === "POST" && call.path === "/pages" ? { status: 502 } : null;
  const file = await renderFile(run, [createCarlos()]);
  await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  notion.answer = null;
  const soon = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.deepEqual(soon.json.data.settled.map((entry: Record<string, unknown>) => [entry.result, entry.reason]), [["left", "RECENT"]]);
  assert.equal(soon.json.data.items[0].reason, "UNSETTLED");
  assert.equal(notion.made, 0, "nothing made while Notion may not list it yet");
  const path = join(dir, WRITES_PATH);
  const aged = new Date(Date.now() - 11 * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  await writeFile(path, readFileSync(path, "utf8").split("\n").filter(Boolean).map((line) => JSON.stringify({ ...JSON.parse(line), at: aged })).join("\n") + "\n");
  const later = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(later.json.data.settled[0].outcome, "not-written");
  assert.deepEqual([later.json.data.items[0].result, later.json.data.items[0].how], ["written", "created"]);
  assert.equal(notion.made, 1);
});

test("an update whose page can't be read while settling stays unknown and is never sent (#782 review)", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  notion.answer = (call) => call.method === "PATCH" ? { status: 502 } : null;
  const file = await renderFile(run, [summaryItem()]);
  await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  notion.answer = (call) => call.method === "GET" && call.path === `/pages/${MARIA}` ? { status: 403, body: { object: "error", status: 403, code: "restricted_resource" } } : null;
  const unread = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(unread.code, 1);
  assert.deepEqual(unread.json.data.settled.map((entry: Record<string, unknown>) => [entry.result, entry.reason]), [["left", "NOT_READ"]]);
  assert.equal(unread.json.data.items[0].reason, "UNSETTLED");
  assert.equal(writes(notion).length, 1, "never sent again");
  assert.deepEqual(recordLines(dir).map((line) => line.event), ["sending", "unknown"]);
});

test("a create whose database the brain no longer knows is named as needing you, holds only its own note, and is never sent (#782 review)", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  await mkdir(join(dir, "_runs"), { recursive: true });
  const aged = new Date(Date.now() - 60 * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  await writeFile(join(dir, WRITES_PATH), [
    { v: 1, write: "w-00000000000000cc", event: "sending", at: aged, note: "per-9t2c6m4a", database: "ghosts", page_id: null, action: "create", fields: { Name: { sent: "Carlos Ruiz" } } },
    { v: 1, write: "w-00000000000000cc", event: "unknown", at: aged, page_id: null, status: null },
  ].map((line) => `${JSON.stringify(line)}\n`).join(""));
  const published = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [createCarlos(), summaryItem()])], { UB_TEST_NOTION_API: notion.base });
  assert.equal(published.code, 1);
  assert.deepEqual(published.json.data.settled, [{ write: "w-00000000000000cc", id: "per-9t2c6m4a", result: "left", reason: "NO_DATABASE" }]);
  assert.match(settledLines(published.json.data.settled), /^per-9t2c6m4a: needs you: .*database is no longer in brain\.json/);
  assert.deepEqual(published.json.data.items.map((item: PublishResult) => [item.id, item.result, item.reason]), [["per-9t2c6m4a", "failed", "UNSETTLED"], ["per-3h8w2n6c", "written", undefined]]);
  assert.equal(notion.made, 0);
});

test("a write whose time is missing or can't be read stays unknown and is never sent again (#782 review)", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  await mkdir(join(dir, "_runs"), { recursive: true });
  const old = new Date(Date.now() - 60 * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  await writeFile(join(dir, WRITES_PATH), [
    { v: 1, write: "w-00000000000000dd", event: "sending", note: "per-3h8w2n6c", database: "people", database_id: PEOPLE, page_id: MARIA, action: "update", fields: { Summary: { before: "Product lead at Acme.", sent: "Product manager at Acme." } } },
    { v: 1, write: "w-00000000000000ee", event: "sending", at: "not a time", note: "per-9t2c6m4a", database: "people", database_id: PEOPLE, page_id: null, action: "create", fields: { Name: { sent: "Carlos Ruiz" } } },
    { v: 1, write: "w-00000000000000ee", event: "unknown", at: old, page_id: null, status: null },
  ].map((line) => `${JSON.stringify(line)}\n`).join(""));
  const published = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [summaryItem(), createCarlos()])], { UB_TEST_NOTION_API: notion.base });
  assert.equal(published.code, 1);
  assert.deepEqual(published.json.data.settled.map((entry: Record<string, unknown>) => [entry.id, entry.result, entry.reason]), [["per-3h8w2n6c", "left", "RECENT"], ["per-9t2c6m4a", "left", "RECENT"]]);
  assert.deepEqual(published.json.data.items.map((item: PublishResult) => item.reason), ["UNSETTLED", "UNSETTLED"]);
  assert.equal(writes(notion).length, 0, "never sent again");
  assert.equal(notion.made, 0);
});

const SYNCED_WITH_SECONDS = { type: "date", value: { start: "2026-12-10T08:59:37Z", end: null } };
const withSeconds = (item: ReturnType<typeof update> | ReturnType<typeof createCarlos>) => ({ ...item, properties: { ...item.properties, "Last Synced": SYNCED_WITH_SECONDS } });

function readsLastSyncedToTheMinute(notion: StandIn, taken: (call: Call) => boolean = () => true): void {
  notion.answer = (call) => {
    if (!(call.method === "PATCH" || (call.method === "POST" && call.path === "/pages"))) return null;
    if (!taken(call)) return { status: 500 };
    const answer = handle(notion, call);
    const page = isPage(answer.body) ? answer.body : null;
    if (page !== null && page.properties["Last Synced"]?.date) page.properties["Last Synced"].date = { start: "2026-12-10T08:59:00.000+00:00", end: null, time_zone: null };
    return answer;
  };
}

const isPage = (body: unknown): body is Page => typeof body === "object" && body !== null && (body as { object?: unknown }).object === "page";

test("Last Synced read back in another form than sent never makes a write differ: Notion's taking it is written and recorded (CC-655)", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  readsLastSyncedToTheMinute(notion);
  const file = await renderFile(run, [withSeconds(summaryItem()), withSeconds(createCarlos())]);
  const published = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(published.code, 0, published.text);
  assert.deepEqual(published.json.data.items.map((item: PublishResult) => [item.result, item.how]), [["written", "updated"], ["written", "created"]]);
  assert.deepEqual(published.json.data.items[0].fields, ["Summary", "Last Synced"]);
  const lines = recordLines(dir);
  assert.deepEqual(lines.map((line) => line.event), ["sending", "written", "sending", "written"]);
  assert.deepEqual(lines[1]!.fields["Last Synced"].after, { start: "2026-12-10T08:59:00.000+00:00", end: null }, "what Notion holds is still recorded");
  assert.match(await frontmatter(dir, "knowledge/people/maria-lopez.md"), /notion_published:[\s\S]*Summary: Product manager at Acme\./);
  assert.match(await frontmatter(dir, "knowledge/people/carlos-ruiz.md"), /notion: c0000000-0000-4000-8000-000000000001/);
  const again = await cli(dir, home, ["sync", "publish", "--render", await renderFile(run, [withSeconds(summaryItem())])], { UB_TEST_NOTION_API: notion.base });
  assert.equal(again.code, 0, again.text);
  assert.deepEqual(again.json.data.items[0].kept, [], "the brain's own write is never taken for yours");
});

test("a write Notion didn't take is settled not-written, sent again, and its resend is written and recorded though Last Synced reads back in another form (CC-655)", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  let patches = 0;
  readsLastSyncedToTheMinute(notion, (call) => call.method !== "PATCH" || ++patches > 1);
  const file = await renderFile(run, [withSeconds(summaryItem())]);
  const first = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.deepEqual([first.json.data.items[0].result, first.json.data.items[0].reason], ["unknown", "SERVER_ERROR"]);
  const second = await cli(dir, home, ["sync", "publish", "--render", file], { UB_TEST_NOTION_API: notion.base });
  assert.equal(second.code, 0, second.text);
  assert.equal(second.json.data.settled[0].outcome, "not-written");
  assert.deepEqual([second.json.data.items[0].result, second.json.data.items[0].how], ["written", "updated"]);
  assert.equal(writes(notion).length, 2);
  assert.deepEqual(recordLines(dir).map((line) => line.event), ["sending", "unknown", "settled", "sending", "written"]);
  assert.match(await frontmatter(dir, "knowledge/people/maria-lopez.md"), /notion_published:[\s\S]*Summary: Product manager at Acme\./);
});
