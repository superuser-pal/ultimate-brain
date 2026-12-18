import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { WRITES_PATH } from "../src/lib/notion-write.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { PUBLISH_LOCK_PATH } from "../src/lib/records-lock.ts";
import { SENDS_PATH } from "../src/lib/task-sends.ts";
import { agreeAllNotes, fixtureCopy, testPackageRoot } from "./helpers.ts";

const NOW = "2026-12-10T09:00:00Z";
const TASKS = "a1000000-0000-4000-8000-00000000000b";
const TASKS_SOURCE = "f1000000-0000-4000-8000-00000000000b";
const MEETING = "3c4d5e6f-7a8b-4c0d-9e2f-3a4b5c6d7e8f";
const AREA = "1a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d";
const PROJECT = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
const INBOX_ROW = "4e5f6a7b-8c9d-4e0f-8a1b-2c3d4e5f6a7b";
const MTG = "mtg-8c4n2p7w";
const SRC = "src-5q8w2e4r";
const SESSIONS: Array<[string, NodeJS.ProcessEnv]> = [["a session", {}], ["a scheduled run", { UB_RUN_JOB: "catch-up", UB_RUN_SLOT: NOW, UB_RUN_ID: "run-7k2m9q4x" }]];

const rt = (value: string) => [{ type: "text", text: { content: value }, plain_text: value }];
const tasksSchema = { Name: { id: "title", type: "title" }, Status: { id: "sta", type: "select" }, Due: { id: "due", type: "date" }, Project: { id: "prj", type: "relation" }, Area: { id: "ara", type: "relation" }, Meeting: { id: "mtg", type: "relation" }, Source: { id: "src", type: "relation" }, "Brain ID": { id: "bid", type: "rich_text" } };

interface Page { object: "page"; id: string; created_time: string; last_edited_time: string; in_trash: boolean; archived: boolean; parent: Record<string, unknown>; properties: Record<string, any> }
interface Call { method: string; path: string; body: any }
type Forced = "drop" | "lost" | { status: number; body?: unknown } | null;
interface StandIn { base: string; pages: Map<string, Page>; calls: Call[]; answer: ((call: Call) => Forced) | null; made: number }

const minute = (): string => `${new Date().toISOString().slice(0, 16)}:00.000Z`;

function value(type: string, given: any): Record<string, unknown> {
  if (type === "title" || type === "rich_text") return { [type]: (given?.[type] ?? []).map((part: any) => ({ ...part, plain_text: part.text?.content ?? "" })) };
  if (type === "relation") return { relation: given?.relation ?? [], has_more: false };
  return { [type]: given?.[type] ?? null };
}

function plant(state: StandIn, properties: Record<string, any>, created = minute()): Page {
  state.made += 1;
  const id = `d0000000-0000-4000-8000-${String(state.made).padStart(12, "0")}`;
  const page: Page = {
    object: "page", id, created_time: created, last_edited_time: created, in_trash: false, archived: false, parent: { type: "data_source_id", data_source_id: TASKS_SOURCE },
    properties: Object.fromEntries(Object.entries(tasksSchema).map(([name, column]) => [name, { id: column.id, type: column.type, ...value(column.type, properties[name]) }])),
  };
  state.pages.set(id, page);
  return page;
}

function handle(state: StandIn, call: Call): { status: number; body: unknown } {
  let m = /^\/databases\/([^/]+)$/.exec(call.path);
  if (m && call.method === "GET") return { status: 200, body: { object: "database", id: m[1], data_sources: [{ id: `f${m[1]!.slice(1)}` }] } };
  m = /^\/data_sources\/([^/]+)$/.exec(call.path);
  if (m && call.method === "GET") return { status: 200, body: { object: "data_source", id: m[1], properties: Object.fromEntries(Object.entries(tasksSchema).map(([name, p]) => [name, { ...p, name }])) } };
  m = /^\/data_sources\/([^/]+)\/query$/.exec(call.path);
  if (m && call.method === "POST") {
    const window = call.body?.filter?.and ?? [];
    const from = Date.parse(window[0]?.created_time?.on_or_after ?? "1970-01-01T00:00:00Z");
    const to = Date.parse(window[1]?.created_time?.on_or_before ?? "2999-01-01T00:00:00Z");
    const results = [...state.pages.values()].filter((page) => page.parent.data_source_id === m![1] && !page.in_trash && Date.parse(page.created_time) >= from && Date.parse(page.created_time) <= to);
    return { status: 200, body: { object: "list", results, has_more: false, next_cursor: null } };
  }
  if (call.path === "/pages" && call.method === "POST") {
    const page = plant(state, call.body.properties);
    return { status: 200, body: page };
  }
  m = /^\/pages\/([^/]+)$/.exec(call.path);
  if (m && call.method === "GET") { const page = state.pages.get(m[1]!); return page ? { status: 200, body: page } : { status: 404, body: { object: "error", code: "object_not_found" } }; }
  return { status: 400, body: { object: "error", code: "invalid_request_url" } };
}

async function standIn(context: TestContext): Promise<StandIn> {
  const state: StandIn = { base: "", pages: new Map(), calls: [], answer: null, made: 0 };
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const call: Call = { method: request.method ?? "", path: (request.url ?? "").replace(/^\/v1/, "").split("?")[0]!, body: raw === "" ? undefined : JSON.parse(raw) };
      state.calls.push(call);
      const forced = state.answer?.(call) ?? null;
      if (forced === "drop") { handle(state, call); request.socket.destroy(); return; }
      if (forced === "lost") { request.socket.destroy(); return; }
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

const creates = (state: StandIn) => state.calls.filter((call) => call.method === "POST" && call.path === "/pages");

const emptyStore: SecureStore = {
  available: true,
  async prompt() { return { problem: "empty", copyLeft: null }; },
  async read() { return null; },
  async presence() { return "missing"; },
  async remove() { return { removed: false, message: "" }; },
};

async function fileOf(dir: string, id: string): Promise<string> {
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".md") || entry.parentPath.includes(".git")) continue;
    const path = join(entry.parentPath, entry.name);
    if ((await readFile(path, "utf8")).startsWith(`---\nid: ${id}\n`)) return path;
  }
  throw new Error(`no note ${id}`);
}

async function brainCopy(context: TestContext): Promise<{ dir: string; home: string; run: string }> {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "sync-sends-home-")));
  const run = await realpath(await mkdtemp(join(tmpdir(), "sync-sends-run-")));
  context.after(async () => { await rm(home, { recursive: true, force: true }); await rm(run, { recursive: true, force: true }); });
  return { dir, home, run };
}

async function cli(dir: string, home: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli([...args, "--brain", dir, "--now", NOW, "--json"], {
    io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: (text) => err.push(String(text)) } },
    env: { PATH: process.env.PATH, ...env }, homeDirectory: home, secureStore: emptyStore,
  });
  const text = out.join("");
  return { code, json: text === "" ? null : JSON.parse(text), text: text + err.join("") };
}

async function input(run: string, value: unknown): Promise<string> {
  const file = join(run, `input-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify(value));
  return file;
}

async function keep(dir: string, home: string, run: string, items: unknown[], form: string[] = ["--meeting", MTG]) {
  const kept = await cli(dir, home, ["sync", "tasks", ...form, "--input", await input(run, { items }), "--keep"]);
  assert.equal(kept.code, 0, kept.text);
  return kept;
}

const sends = (dir: string): Array<Record<string, any>> => {
  try {
    return JSON.parse(readFileSync(join(dir, SENDS_PATH), "utf8")).sends;
  } catch {
    return [];
  }
};

const recordLines = (dir: string): Array<Record<string, any>> => {
  try {
    return readFileSync(join(dir, WRITES_PATH), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  } catch {
    return [];
  }
};

async function age(dir: string, notion: StandIn, minutes: number): Promise<void> {
  const shift = (time: string) => new Date(Date.parse(time) - minutes * 60_000).toISOString();
  const lines = recordLines(dir).map((line) => (line.event === "sending" ? { ...line, at: shift(line.at) } : line));
  await writeFile(join(dir, WRITES_PATH), lines.map((line) => `${JSON.stringify(line)}\n`).join(""));
  for (const page of notion.pages.values()) page.created_time = shift(page.created_time);
}

const meetingTasks = async (dir: string): Promise<string> => /\ntasks: (.*)\n/.exec(await readFile(await fileOf(dir, MTG), "utf8"))?.[1] ?? "";
const publish = (dir: string, home: string, notion: StandIn, env: NodeJS.ProcessEnv) => cli(dir, home, ["sync", "publish", "--tasks"], { UB_TEST_NOTION_API: notion.base, ...env });
const titleOf = (page: Page): string => page.properties.Name.title.map((part: any) => part.plain_text).join("");

for (const [label, env] of SESSIONS) {
  test(`${label}: tasks kept by a run that stopped before publishing are each made once by a later publication (#624)`, async (context) => {
    const notion = await standIn(context);
    const { dir, home, run } = await brainCopy(context);
    const kept = await keep(dir, home, run, [{ title: "Send Ana the deck" }, { title: "Book the venue", due: "2026-12-12" }]);
    assert.deepEqual(kept.json.data.items[0].pending_relations, []);
    assert.deepEqual(kept.json.data.kept, [`task/${MTG}/1`, `task/${MTG}/2`]);
    assert.deepEqual(sends(dir).map((entry) => entry.state), ["ready", "ready"]);
    const first = await publish(dir, home, notion, env);
    assert.equal(first.code, 0, first.text);
    assert.deepEqual(first.json.data.tasks.items.map((item: any) => item.result), ["written", "written"]);
    assert.equal(creates(notion).length, 2);
    const made = [...notion.pages.values()];
    assert.deepEqual(made.map(titleOf), ["Send Ana the deck", "Book the venue"]);
    assert.deepEqual(made[0]!.properties.Meeting.relation, [{ id: MEETING }]);
    assert.deepEqual(made[0]!.properties.Area.relation, [{ id: AREA }]);
    assert.deepEqual(made[0]!.properties.Project.relation, [{ id: PROJECT }]);
    assert.equal(made[0]!.properties["Brain ID"].rich_text[0].plain_text, MTG);
    for (const page of made) assert.match(await meetingTasks(dir), new RegExp(page.id));
    assert.deepEqual(sends(dir), []);
    const second = await publish(dir, home, notion, env);
    assert.equal(second.code, 0, second.text);
    assert.equal(creates(notion).length, 2, "a second publication makes nothing again");
    assert.deepEqual(recordLines(dir).map((line) => line.event), ["sending", "written", "sending", "written"]);
  });

  test(`${label}: a lost reply with the task in Notion is recorded with no second create; one Notion didn't take is sent again`, async (context) => {
    const notion = await standIn(context);
    const { dir, home, run } = await brainCopy(context);
    await keep(dir, home, run, [{ title: "Send Ana the deck" }, { title: "Book the venue" }]);
    let posts = 0;
    notion.answer = (call) => call.path === "/pages" && call.method === "POST" ? (++posts === 1 ? "drop" : { status: 502 }) : null;
    const first = await publish(dir, home, notion, env);
    assert.equal(first.code, 1);
    assert.deepEqual(first.json.data.tasks.items.map((item: any) => item.result), ["unknown", "unknown"]);
    assert.equal(notion.pages.size, 1);
    assert.deepEqual(sends(dir).map((entry) => entry.state), ["sending", "sending"]);
    notion.answer = null;
    const young = await publish(dir, home, notion, env);
    assert.equal(young.code, 1);
    assert.deepEqual(young.json.data.tasks.settled.map((entry: any) => [entry.outcome, entry.reason ?? null]), [["written", null], ["left", "RECENT"]], "a create not found yet stays unknown while its send is under 10 minutes old");
    assert.equal(creates(notion).length, 2);
    await age(dir, notion, 11);
    const second = await publish(dir, home, notion, env);
    assert.equal(second.code, 0, second.text);
    assert.deepEqual(second.json.data.tasks.settled.map((entry: any) => entry.outcome), ["not-written"]);
    assert.equal(creates(notion).length, 3, "the one Notion didn't take is sent once more, and the one it took isn't");
    assert.deepEqual([...notion.pages.values()].map(titleOf), ["Send Ana the deck", "Book the venue"]);
    assert.equal((await meetingTasks(dir)).split(",").length, 3);
    assert.deepEqual(sends(dir), []);
  });

  test(`${label}: a task you renamed is unsure, makes nothing, and your answer records it or sends it again`, async (context) => {
    const notion = await standIn(context);
    const { dir, home, run } = await brainCopy(context);
    await keep(dir, home, run, [{ title: "Send Ana the deck" }, { title: "Book the venue" }]);
    notion.answer = (call) => call.path === "/pages" && call.method === "POST" ? "drop" : null;
    await publish(dir, home, notion, env);
    const [deck, venue] = [...notion.pages.values()];
    deck!.properties.Name.title = rt("Deck for Ana");
    venue!.properties.Name.title = rt("Venue booked?");
    notion.answer = null;
    const second = await publish(dir, home, notion, env);
    assert.equal(second.code, 1);
    assert.deepEqual(second.json.data.tasks.settled.map((entry: any) => entry.outcome), ["unsure", "unsure"]);
    assert.equal(creates(notion).length, 2, "nothing is made for an unsure task");
    assert.deepEqual(sends(dir).map((entry) => entry.state), ["unsure", "unsure"]);
    const listed = await cli(dir, home, ["sync", "sends"], env);
    assert.equal(listed.json.data.summary.unsure, 2);
    assert.deepEqual(listed.json.data.sends[0].candidates.map((candidate: any) => candidate.title).sort(), ["Deck for Ana", "Venue booked?"]);
    if (env.UB_RUN_JOB !== undefined) {
      const refused = await cli(dir, home, ["sync", "sends", "--answer", `task/${MTG}/1`, "--yes", deck!.id], env);
      assert.equal(refused.json.error.code, "NOT_IN_A_JOB");
      assert.deepEqual(sends(dir).map((entry) => entry.state), ["unsure", "unsure"]);
      return;
    }
    const yes = await cli(dir, home, ["sync", "sends", "--answer", `task/${MTG}/1`, "--yes", deck!.id]);
    assert.equal(yes.code, 0, yes.text);
    assert.match(await meetingTasks(dir), new RegExp(deck!.id));
    const wrong = await cli(dir, home, ["sync", "sends", "--answer", `task/${MTG}/2`, "--yes", deck!.id]);
    assert.equal(wrong.json.error.code, "INPUT_INVALID");
    const no = await cli(dir, home, ["sync", "sends", "--answer", `task/${MTG}/2`, "--no"]);
    assert.equal(no.code, 0, no.text);
    assert.deepEqual(sends(dir).map((entry) => entry.state), ["ready"]);
    const third = await publish(dir, home, notion, env);
    assert.equal(third.code, 0, third.text);
    assert.equal(creates(notion).length, 3);
    assert.deepEqual(sends(dir), []);
  });

  test(`${label}: a row with the same title and no backlink never settles a create, and a query not read whole leaves it unsettled`, async (context) => {
    const notion = await standIn(context);
    const { dir, home, run } = await brainCopy(context);
    await keep(dir, home, run, [{ title: "Send Ana the deck" }]);
    notion.answer = (call) => call.path === "/pages" && call.method === "POST" ? { status: 502 } : null;
    await publish(dir, home, notion, env);
    const stranger = plant(notion, { Name: { title: rt("Send Ana the deck") }, "Brain ID": { rich_text: rt("src-9z9z9z9z") } });
    notion.answer = (call) => call.path.endsWith("/query") ? { status: 400 } : null;
    const unread = await publish(dir, home, notion, env);
    assert.equal(unread.code, 1);
    assert.deepEqual(unread.json.data.tasks.settled.map((entry: any) => [entry.outcome, entry.reason]), [["left", "NOT_READ"]]);
    assert.equal(creates(notion).length, 1);
    assert.deepEqual(sends(dir).map((entry) => entry.state), ["sending"]);
    notion.answer = null;
    await age(dir, notion, 11);
    const settled = await publish(dir, home, notion, env);
    assert.equal(settled.code, 0, settled.text);
    assert.deepEqual(settled.json.data.tasks.settled.map((entry: any) => entry.outcome), ["not-written"]);
    assert.equal(creates(notion).length, 2);
    assert.doesNotMatch(await meetingTasks(dir), new RegExp(stranger.id));
  });

  test(`${label}: with no backlink mapped, a lost create is unsure and never sent again on a query that found nothing`, async (context) => {
    const notion = await standIn(context);
    const { dir, home, run } = await brainCopy(context);
    const configFile = join(dir, "brain.json");
    const config = JSON.parse(await readFile(configFile, "utf8"));
    config.notion.tasks.properties = { ...config.notion.tasks.properties, brain_id: "" };
    delete config.notion.tasks.properties.source;
    await writeFile(configFile, `${JSON.stringify(config, null, 2)}\n`);
    await writeFile(join(dir, "sources", "notion", "2026-12-08-supplier-email.md"), [
      "---", `id: ${SRC}`, "type: source", "title: Supplier email", "kind: email", "source_key: notion:5f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b8c",
      "content_hash: sha256:1111111111111111111111111111111111111111111111111111111111111111", "captured: 2026-12-08T10:00:00Z", "created: 2026-12-08", "updated: 2026-12-08",
      "extract: true", "selection:", "  - id: s1.i1", "    effective: use", "  - id: s1.i2", "    effective: use", `notion: ${INBOX_ROW}`, "---",
      "<!-- passage ¶1 item s1.i1 -->", "Please send the deck.", "", "<!-- passage ¶2 item s1.i2 -->", "Please book the venue.", "",
    ].join("\n"));
    await agreeAllNotes(dir);
    await keep(dir, home, run, [{ title: "Send Ana the deck", item: "s1.i1" }, { title: "Book the venue", item: "s1.i2" }], ["--source", SRC]);
    let posts = 0;
    notion.answer = (call) => call.path === "/pages" && call.method === "POST" ? (++posts === 1 ? "drop" : { status: 502 }) : null;
    await publish(dir, home, notion, env);
    assert.deepEqual(recordLines(dir).filter((line) => line.event === "sending").map((line) => line.backlink), [{}, {}]);
    notion.answer = null;
    await age(dir, notion, 11);
    const second = await publish(dir, home, notion, env);
    assert.equal(second.code, 1);
    assert.deepEqual(second.json.data.tasks.settled.map((entry: any) => entry.outcome), ["unsure", "unsure"]);
    assert.equal(creates(notion).length, 2, "nothing is sent again on the strength of no row found");
    const [deck] = [...notion.pages.values()];
    assert.deepEqual(sends(dir).map((entry) => entry.candidates.map((candidate: any) => candidate.page_id)), [[deck!.id], []]);
    const third = await publish(dir, home, notion, env);
    assert.equal(third.code, 1);
    assert.equal(creates(notion).length, 2, "an unsure task makes nothing in any run");
    assert.deepEqual(third.json.data.tasks.items.map((item: any) => item.result), ["unsure", "unsure"]);
    if (env.UB_RUN_JOB !== undefined) return;
    assert.equal((await cli(dir, home, ["sync", "sends", "--answer", `task/${SRC}/1`, "--yes", deck!.id])).code, 0);
    assert.equal((await cli(dir, home, ["sync", "sends", "--answer", `task/${SRC}/2`, "--no"])).code, 0);
    const fourth = await publish(dir, home, notion, env);
    assert.equal(fourth.code, 0, fourth.text);
    assert.equal(creates(notion).length, 3);
    assert.equal(notion.pages.size, 2);
    assert.deepEqual(sends(dir), []);
  });

  test(`${label}: a kept task whose note never came is named every time after a day, still sent if its note arrives, and goes only on your word`, async (context) => {
    const notion = await standIn(context);
    const { dir, home, run } = await brainCopy(context);
    await keep(dir, home, run, [{ title: "Send Ana the deck" }, { title: "Book the venue" }]);
    const kept = sends(dir);
    assert.ok(kept.every((entry) => typeof entry.kept === "string"));
    const lost = "mtg-2z2z2z2z";
    const old = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    const rewrite = (entries: Array<Record<string, any>>) => writeFile(join(dir, SENDS_PATH), `${JSON.stringify({ version: 1, sends: entries }, null, 2)}\n`);
    await rewrite([{ ...kept[0], note: lost, kept: old }, { ...kept[1], note: lost }]);
    const first = await publish(dir, home, notion, env);
    assert.equal(first.code, 0, "a wait for a note is a warning, never a failure");
    assert.deepEqual(first.json.data.tasks.items.map((item: any) => item.result), ["orphaned", "waiting"]);
    assert.deepEqual(first.json.warnings.map((warning: any) => [warning.code, warning.id]), [["TASK_ORPHANED", lost]]);
    assert.match(first.json.warnings[0].message, /Send Ana the deck.*drop it/);
    const started = await cli(dir, home, ["sync", "sends", "--start"], env);
    assert.equal(started.code, 0, started.text);
    assert.deepEqual(started.json.data.waiting.map((item: any) => item.orphaned ?? false), [true, false]);
    assert.deepEqual(started.json.warnings.map((warning: any) => warning.code), ["TASK_ORPHANED"]);
    assert.equal(creates(notion).length, 0);
    const listed = await cli(dir, home, ["sync", "sends"], env);
    assert.equal(listed.code, 0);
    assert.deepEqual(listed.json.data.sends.map((entry: any) => entry.orphaned ?? false), [true, false]);
    assert.deepEqual(listed.json.warnings.map((warning: any) => warning.code), ["TASK_ORPHANED"]);
    const again = await publish(dir, home, notion, env);
    assert.equal(again.code, 0);
    assert.deepEqual(again.json.data.tasks.items.map((item: any) => item.result), ["orphaned", "waiting"], "named every time, never dropped on its own");
    if (env.UB_RUN_JOB !== undefined) {
      const refused = await cli(dir, home, ["sync", "sends", "--drop", `task/${MTG}/1`], env);
      assert.equal(refused.json.error.code, "NOT_IN_A_JOB");
      assert.equal(sends(dir).length, 2);
      return;
    }
    await rewrite([{ ...sends(dir)[0], note: MTG }, sends(dir)[1]!]);
    const notLost = await cli(dir, home, ["sync", "sends", "--drop", `task/${MTG}/1`]);
    assert.equal(notLost.json.error.code, "INPUT_INVALID", "a task whose note is in the brain isn't dropped");
    const arrived = await publish(dir, home, notion, env);
    assert.deepEqual(arrived.json.data.tasks.items.map((item: any) => item.result), ["written", "waiting"], "its note arrived, so it is sent");
    const dropped = await cli(dir, home, ["sync", "sends", "--drop", `task/${MTG}/2`]);
    assert.equal(dropped.code, 0, dropped.text);
    assert.deepEqual(sends(dir), []);
    assert.equal(creates(notion).length, 1);
  });
}

test("status names the kept tasks whose note was never saved in one warning you can acknowledge, and says when the list can't be read", async (context) => {
  const { dir, home, run } = await brainCopy(context);
  const status = async () => (await cli(dir, home, ["status"])).json;
  const warningOf = (json: any) => json.data.attention.warnings.find(({ key }: { key: string }) => key === "tasks-orphaned");
  assert.deepEqual((await status()).data.kept_tasks, { orphaned: [] });
  await keep(dir, home, run, [{ title: "Send Ana the deck" }, { title: "Book the venue" }]);
  const fresh = sends(dir);
  const old = new Date(Date.parse(NOW) - 25 * 60 * 60 * 1000).toISOString();
  const lost = "mtg-2z2z2z2z";
  const rewrite = (entries: Array<Record<string, any>>) => writeFile(join(dir, SENDS_PATH), `${JSON.stringify({ version: 1, sends: entries }, null, 2)}\n`);
  await rewrite([{ ...fresh[0], note: lost, kept: old }, { ...fresh[1], note: lost }]);
  const one = await status();
  assert.deepEqual(one.data.kept_tasks.orphaned, [{ key: `task/${MTG}/1`, note: lost, title: "Send Ana the deck", kept: old }]);
  assert.equal(warningOf(one).message, "1 task the brain kept for Notion waits for a note that was never saved (\"Send Ana the deck\"): in a session, say \"drop it\" to let it go.");
  assert.equal(warningOf(one).acknowledgeable, true);
  assert.equal((await cli(dir, home, ["ack", "tasks-orphaned"])).code, 0);
  const acked = await status();
  assert.equal(warningOf(acked), undefined);
  assert.ok(acked.data.attention.acknowledged.some(({ key }: { key: string }) => key === "tasks-orphaned"));
  await rewrite([{ ...fresh[0], note: lost, kept: old }, { ...fresh[1], note: lost, kept: old }]);
  const two = await status();
  assert.equal(warningOf(two).message, "2 tasks the brain kept for Notion wait for a note that was never saved (\"Send Ana the deck\", \"Book the venue\"): in a session, say \"drop it\" to let them go.", "another orphaned task speaks again");
  await rewrite([{ ...fresh[0], kept: old }, { ...fresh[1], kept: old }]);
  assert.equal(warningOf(await status()), undefined, "a note in the brain is no orphan, however old the entry");
  await writeFile(join(dir, SENDS_PATH), "not json");
  const unreadable = await status();
  assert.deepEqual(unreadable.data.kept_tasks, { orphaned: null });
  assert.ok(unreadable.warnings.some(({ code }: { code: string }) => code === "SENDS_UNREADABLE"));
});

test("a task's Scope body is kept with it, and only with --keep and in its shape", async (context) => {
  const { dir, home, run } = await brainCopy(context);
  const body = { done_when: "Ana has the deck", notes: "She asked for the short version" };
  await keep(dir, home, run, [{ title: "Send Ana the deck", body }, { title: "Book the venue" }]);
  assert.deepEqual(sends(dir).map((entry) => entry.item.body ?? null), [body, null]);
  const unkept = await cli(dir, home, ["sync", "tasks", "--meeting", MTG, "--input", await input(run, { items: [{ title: "Other", body }] })]);
  assert.deepEqual([unkept.json.error.code, unkept.json.error.details[0].pointer], ["INPUT_INVALID", "/items/0/body"]);
  for (const bad of [{}, { done_when: "" }, { done_when: "x", owner: "y" }, "Ana has the deck"]) {
    const refused = await cli(dir, home, ["sync", "tasks", "--meeting", MTG, "--input", await input(run, { items: [{ title: "Other", body: bad }] }), "--keep"]);
    assert.equal(refused.json.error.code, "INPUT_INVALID", JSON.stringify(bad));
  }
  assert.deepEqual(sends(dir).map((entry) => entry.item.title), ["Send Ana the deck", "Book the venue"], "a refused keep changes nothing");
});

test("a task made by a scheduled run has its body named as waiting, and a session records it once it is written", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const body = { done_when: "Ana has the deck" };
  await keep(dir, home, run, [{ title: "Send Ana the deck", body }, { title: "Book the venue" }]);
  const job = SESSIONS[1]![1];
  const made = await publish(dir, home, notion, job);
  assert.equal(made.code, 0, made.text);
  const [deck] = [...notion.pages.values()];
  const waiting = made.json.data.tasks.bodies;
  assert.deepEqual(waiting.map(({ key, page_id, done_when }: any) => ({ key, page_id, done_when })), [{ key: `task/${MTG}/1`, page_id: deck!.id, done_when: "Ana has the deck" }]);
  assert.equal(JSON.stringify(deck!.properties).includes("Ana has the deck"), false, "the program writes no body");
  assert.equal(notion.calls.some((call) => call.path.includes("/blocks")), false);
  const inJob = await cli(dir, home, ["sync", "sends", "--body-written", waiting[0].write], job);
  assert.equal(inJob.json.error.code, "NOT_IN_A_JOB");
  const again = await publish(dir, home, notion, job);
  assert.equal(again.json.data.tasks.bodies.length, 1, "never forgotten: named again by every run until it is written");
  const listed = await cli(dir, home, ["sync", "sends"]);
  assert.deepEqual(listed.json.data.bodies.map((entry: any) => entry.write), [waiting[0].write]);
  const written = await cli(dir, home, ["sync", "sends", "--body-written", waiting[0].write]);
  assert.equal(written.code, 0, written.text);
  const { v: _v, at: _at, ...line } = recordLines(dir).at(-1)!;
  assert.deepEqual(line, { write: waiting[0].write, event: "body-written", page_id: deck!.id });
  assert.deepEqual((await cli(dir, home, ["sync", "sends"])).json.data.bodies, []);
  const twice = await cli(dir, home, ["sync", "sends", "--body-written", waiting[0].write]);
  assert.equal(twice.json.error.code, "INPUT_INVALID", "never written twice");
  const later = await publish(dir, home, notion, {});
  assert.equal(later.code, 0, later.text);
  assert.deepEqual(later.json.data.tasks.bodies, []);
  assert.equal(creates(notion).length, 2, "the task stays held after its body is recorded");
  assert.match(await meetingTasks(dir), new RegExp(deck!.id));
});

test("on the agent's path, --end with the page gives back the body to write", async (context) => {
  const { dir, home, run } = await brainCopy(context);
  await keep(dir, home, run, [{ title: "Send Ana the deck", body: { notes: "Short version" } }]);
  const started = await cli(dir, home, ["sync", "sends", "--start"]);
  const [deck] = started.json.data.started;
  const PAGE = "e0000000-0000-4000-8000-000000000002";
  const ended = await cli(dir, home, ["sync", "sends", "--end", deck.key, "--write", deck.write, "--page", PAGE]);
  assert.equal(ended.code, 0, ended.text);
  assert.deepEqual(ended.json.data.body, { notes: "Short version" });
  assert.deepEqual((await cli(dir, home, ["sync", "sends"])).json.data.bodies.map((entry: any) => [entry.page_id, entry.notes]), [[PAGE, "Short version"]]);
});

test("a task create whose send time can't be read stays unknown, is never looked for with a broken window and is never sent again", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  await keep(dir, home, run, [{ title: "Send Ana the deck" }, { title: "Book the venue" }]);
  notion.answer = (call) => call.path === "/pages" && call.method === "POST" ? { status: 502 } : null;
  await publish(dir, home, notion, {});
  notion.answer = null;
  await age(dir, notion, 60);
  const lines = recordLines(dir);
  const venue = lines.filter((line) => line.event === "sending")[1]!.write;
  const broken = lines.filter((line) => !(line.write === venue && line.event === "unknown")).map((line) => (line.event === "sending" ? { ...line, at: "not a time" } : line));
  await writeFile(join(dir, WRITES_PATH), broken.map((line) => `${JSON.stringify(line)}\n`).join(""));
  const queries = notion.calls.filter((call) => call.path.endsWith("/query")).length;
  for (const env of [{}, SESSIONS[1]![1]]) {
    const again = await publish(dir, home, notion, env);
    assert.equal(again.code, 1, again.text);
    assert.deepEqual(again.json.data.tasks.settled.map((entry: any) => [entry.outcome, entry.reason]), [["left", "RECENT"], ["left", "RECENT"]]);
  }
  assert.equal(creates(notion).length, 2, "nothing is sent again");
  assert.equal(notion.calls.filter((call) => call.path.endsWith("/query")).length, queries, "no window is built from a time that can't be read");
  assert.deepEqual(sends(dir).map((entry) => entry.state), ["sending", "sending"]);
  const listed = await cli(dir, home, ["sync", "sends"]);
  assert.ok(listed.json.data.sends.every((entry: any) => entry.look === undefined));
});

test("a task whose Area isn't in Notion yet waits for it and is made with its Area (#718)", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  const area = await fileOf(dir, "area-2m7c4h8n");
  const published = await readFile(area, "utf8");
  await writeFile(area, published.replace(`notion: ${AREA}\n`, ""));
  await agreeAllNotes(dir);
  const kept = await keep(dir, home, run, [{ title: "Send Ana the deck" }]);
  assert.deepEqual(kept.json.data.items[0].pending_relations, [{ property: "Area", ids: ["area-2m7c4h8n"] }]);
  const waiting = await publish(dir, home, notion, {});
  assert.equal(waiting.code, 0, waiting.text);
  assert.deepEqual(waiting.json.data.tasks.items.map((item: any) => [item.result, item.waiting]), [["waiting", "relations"]]);
  assert.equal(creates(notion).length, 0);
  await writeFile(area, published);
  await agreeAllNotes(dir);
  const made = await publish(dir, home, notion, {});
  assert.equal(made.code, 0, made.text);
  assert.deepEqual([...notion.pages.values()][0]!.properties.Area.relation, [{ id: AREA }]);
});

test("a selected input's kept tasks are made at its first publish, with their task_items (#661)", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  await writeFile(join(dir, "sources", "notion", "2026-12-08-supplier-email.md"), [
    "---", `id: ${SRC}`, "type: source", "title: Supplier email", "kind: email", "source_key: notion:5f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b8c",
    "content_hash: sha256:1111111111111111111111111111111111111111111111111111111111111111", "captured: 2026-12-08T10:00:00Z", "created: 2026-12-08", "updated: 2026-12-08",
    "extract: true", "selection:", "  - id: s1.i1", "    effective: use", "  - id: s1.i2", "    effective: exclude", `notion: ${INBOX_ROW}`, "---",
    "<!-- passage ¶1 item s1.i1 -->", "Please confirm the delivery date by Friday.", "",
  ].join("\n"));
  await agreeAllNotes(dir);
  const kept = await keep(dir, home, run, [{ title: "Confirm the delivery date", item: "s1.i1" }], ["--source", SRC]);
  assert.deepEqual(kept.json.data.kept, [`task/${SRC}/1`]);
  const made = await publish(dir, home, notion, {});
  assert.equal(made.code, 0, made.text);
  const page = [...notion.pages.values()][0]!;
  const note = await readFile(join(dir, "sources", "notion", "2026-12-08-supplier-email.md"), "utf8");
  assert.match(note, new RegExp(`tasks: \\[${page.id}\\]`));
  assert.match(note, new RegExp(`s1\\.i1: ${page.id}`));
  assert.deepEqual(page.properties.Source.relation, []);
});

test("an item excluded after it was kept is dropped and named, never made", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  await keep(dir, home, run, [{ title: "Send Ana the deck", projects: ["prj-9x4t1b7e"] }]);
  await rm(await fileOf(dir, "prj-9x4t1b7e"));
  await agreeAllNotes(dir);
  const dropped = await publish(dir, home, notion, {});
  assert.equal(dropped.code, 1);
  assert.deepEqual(dropped.json.data.tasks.items.map((item: any) => [item.result, item.code]), [["dropped", "UNKNOWN_ID"]]);
  assert.equal(creates(notion).length, 0);
  assert.deepEqual(sends(dir), []);
});

test("with no token the agent takes the kept tasks, reports each end, and settles a lost reply from the rows it read, as the program would", async (context) => {
  const { dir, home, run } = await brainCopy(context);
  await keep(dir, home, run, [{ title: "Send Ana the deck" }, { title: "Book the venue" }]);
  const refused = await cli(dir, home, ["sync", "publish", "--tasks"]);
  assert.equal(refused.json.error.code, "NOTION_TOKEN_NOT_IN_USE");
  const started = await cli(dir, home, ["sync", "sends", "--start"]);
  assert.equal(started.code, 0, started.text);
  const [deck, venue] = started.json.data.started;
  assert.equal(deck.properties.Name.value, "Send Ana the deck");
  assert.deepEqual(deck.properties.Meeting.value, [MEETING]);
  assert.deepEqual(sends(dir).map((entry) => entry.state), ["sending", "sending"]);
  const PAGE = "e0000000-0000-4000-8000-000000000001";
  const ended = await cli(dir, home, ["sync", "sends", "--end", deck.key, "--write", deck.write, "--page", PAGE]);
  assert.equal(ended.code, 0, ended.text);
  assert.match(await meetingTasks(dir), new RegExp(PAGE));
  const unknown = await cli(dir, home, ["sync", "sends", "--end", venue.key, "--write", venue.write, "--unknown"]);
  assert.equal(unknown.code, 0, unknown.text);
  const blocked = await cli(dir, home, ["sync", "sends", "--start"]);
  assert.equal(blocked.code, 1);
  assert.equal(blocked.json.data.settle_first[0].key, venue.key);
  const look = blocked.json.data.settle_first[0].look;
  assert.equal(look.database_id, TASKS);
  const VENUE = "e0000000-0000-4000-8000-000000000002";
  const rows = { complete: true, rows: [
    { page_id: PAGE, created_time: look.created_from, properties: { Name: "Send Ana the deck", "Brain ID": MTG, Meeting: [MEETING] } },
    { page_id: VENUE, created_time: look.created_from, properties: { Name: "Book the venue", "Brain ID": MTG, Meeting: [MEETING] } },
  ] };
  const settled = await cli(dir, home, ["sync", "sends", "--settle", venue.key, "--rows", await input(run, rows)]);
  assert.equal(settled.code, 0, settled.text);
  assert.equal(settled.json.data.outcome, "written");
  assert.equal(settled.json.data.page_id, VENUE);
  assert.match(await meetingTasks(dir), new RegExp(VENUE));
  assert.deepEqual(sends(dir), []);
  const outside = await cli(dir, home, ["sync", "sends"]);
  assert.equal(outside.json.data.sends.length, 0);
});

test("while another command holds the publish lock, the agent's start and a keep are refused at once and change nothing", { timeout: 30_000 }, async (context) => {
  const { dir, home, run } = await brainCopy(context);
  await keep(dir, home, run, [{ title: "Send Ana the deck" }]);
  const before = await readFile(join(dir, SENDS_PATH), "utf8");
  const live = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
  context.after(() => live.kill());
  const held = `${JSON.stringify({ pid: live.pid, host: hostname(), started: new Date().toISOString() })}\n`;
  await writeFile(join(dir, PUBLISH_LOCK_PATH), held);
  const started = await cli(dir, home, ["sync", "sends", "--start"]);
  assert.deepEqual([started.json.error?.code, started.json.error?.details?.record], ["WRITE_CONFLICT", PUBLISH_LOCK_PATH], started.text);
  const kept = await cli(dir, home, ["sync", "tasks", "--meeting", MTG, "--input", await input(run, { items: [{ title: "Other" }] }), "--keep"]);
  assert.equal(kept.json.error?.code, "WRITE_CONFLICT", kept.text);
  const listed = await cli(dir, home, ["sync", "sends"]);
  assert.equal(listed.code, 0, listed.text);
  assert.equal(await readFile(join(dir, SENDS_PATH), "utf8"), before, "the send list is as it was");
  await assert.rejects(readFile(join(dir, WRITES_PATH)), "nothing is noted");
  assert.equal(await readFile(join(dir, PUBLISH_LOCK_PATH), "utf8"), held, "the live lock stays");
});

test("the agent's rows: a renamed task is unsure, a backlink it couldn't read is never written, and a reply not read whole settles nothing", async (context) => {
  const { dir, home, run } = await brainCopy(context);
  await keep(dir, home, run, [{ title: "Send Ana the deck" }]);
  const started = await cli(dir, home, ["sync", "sends", "--start"]);
  const [deck] = started.json.data.started;
  await cli(dir, home, ["sync", "sends", "--end", deck.key, "--write", deck.write, "--unknown"]);
  const look = (await cli(dir, home, ["sync", "sends"])).json.data.sends[0].look;
  const row = (properties: Record<string, unknown>) => ({ page_id: "e0000000-0000-4000-8000-000000000003", created_time: look.created_from, properties });
  const partial = await cli(dir, home, ["sync", "sends", "--settle", deck.key, "--rows", await input(run, { complete: false, rows: [] })]);
  assert.deepEqual([partial.code, partial.json.data.reason], [1, "NOT_READ"]);
  const late = await cli(dir, home, ["sync", "sends", "--settle", deck.key, "--rows", await input(run, { complete: true, rows: [{ ...row({}), created_time: "2026-01-01T00:00:00.000Z" }] })]);
  assert.equal(late.json.error.code, "INPUT_INVALID");
  const unread = await cli(dir, home, ["sync", "sends", "--settle", deck.key, "--rows", await input(run, { complete: true, rows: [row({ Name: "Send Ana the deck" })] })]);
  assert.equal(unread.json.data.outcome, "unsure");
  assert.deepEqual(sends(dir).map((entry) => entry.state), ["unsure"]);
});

test("sync tasks --keep refuses a chat's task, and a note whose kept task is still out", async (context) => {
  const { dir, home, run } = await brainCopy(context);
  const direct = await cli(dir, home, ["sync", "tasks", "--direct", "--input", await input(run, { items: [{ title: "Call Ana" }] }), "--keep"]);
  assert.equal(direct.json.error.code, "USAGE");
  await keep(dir, home, run, [{ title: "Send Ana the deck" }]);
  await keep(dir, home, run, [{ title: "Send Ana the deck" }, { title: "Book the venue" }]);
  assert.deepEqual(sends(dir).map((entry) => entry.item.title), ["Send Ana the deck", "Book the venue"], "keeping again replaces the note's ready tasks");
  await cli(dir, home, ["sync", "sends", "--start"]);
  const again = await cli(dir, home, ["sync", "tasks", "--meeting", MTG, "--input", await input(run, { items: [{ title: "Other" }] }), "--keep"]);
  assert.equal(again.json.error.code, "INPUT_NOT_SETTLED");
  assert.equal(sends(dir).length, 2);
});

test("no token, header or authorization is in the send list or the write record", async (context) => {
  const notion = await standIn(context);
  const { dir, home, run } = await brainCopy(context);
  await keep(dir, home, run, [{ title: "Send Ana the deck" }]);
  await publish(dir, home, notion, {});
  const files = [readFileSync(join(dir, WRITES_PATH), "utf8"), await readFile(join(dir, SENDS_PATH), "utf8")].join("\n");
  assert.doesNotMatch(files, /ntn_|secret_|Bearer|authorization/i);
});
