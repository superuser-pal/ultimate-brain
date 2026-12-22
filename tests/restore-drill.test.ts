import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import type { AgentProcess, AgentSpawn } from "../src/lib/agent-start.ts";
import { WRITES_PATH } from "../src/lib/notion-write.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const iso = (year: number, month: number, day: number, hour: number, minute: number) => new Date(year, month - 1, day, hour, minute).toISOString().replace(/\.\d{3}Z$/, "Z");
const BOUND = iso(2026, 12, 9, 12, 0);
const SENT = iso(2026, 12, 10, 7, 35);
const MOVED = iso(2026, 12, 11, 9, 0);
const DUE = iso(2026, 12, 12, 7, 40);
const DIGEST = `sha256:${"a".repeat(64)}`;
const PEOPLE = "a1000000-0000-4000-8000-000000000006";
const PEOPLE_SOURCE = "f1000000-0000-4000-8000-000000000006";
const CARLOS = "per-9t2c6m4a";
const CARLOS_FILE = "knowledge/people/carlos-ruiz.md";
const MODEL = "claude-sonnet-5-5";

interface Call { method: string; path: string; body: any }
interface Notion { base: string; pages: Map<string, any>; calls: Call[]; dropCreates: boolean }

const text = (value: string) => [{ type: "text", text: { content: value }, plain_text: value }];
const schema: Record<string, string> = { Name: "title", Summary: "rich_text", Lifecycle: "select", "Brain ID": "rich_text", "Last Synced": "date" };

function stored(type: string, given: any): Record<string, unknown> {
  if (type === "title" || type === "rich_text") return { [type]: (given?.[type] ?? []).map((part: any) => ({ ...part, plain_text: part.text?.content ?? "" })) };
  if (type === "date") return { date: given?.date === null || given?.date === undefined ? null : { start: new Date(given.date.start).toISOString().replace("Z", "+00:00"), end: null, time_zone: null } };
  return { [type]: given?.[type] ?? null };
}

function answer(notion: Notion, call: Call): { status: number; body: unknown } {
  if (/^\/databases\/[^/]+$/.test(call.path)) return { status: 200, body: { object: "database", id: PEOPLE, data_sources: [{ id: PEOPLE_SOURCE }] } };
  if (/^\/data_sources\/[^/]+$/.test(call.path)) return { status: 200, body: { object: "data_source", id: PEOPLE_SOURCE, properties: Object.fromEntries(Object.entries(schema).map(([name, type]) => [name, { id: name, name, type }])) } };
  if (/^\/data_sources\/[^/]+\/query$/.test(call.path)) {
    const wanted = call.body?.filter?.rich_text?.equals;
    const results = [...notion.pages.values()].filter((page) => page.properties["Brain ID"].rich_text.map((part: any) => part.plain_text).join("") === wanted);
    return { status: 200, body: { object: "list", results, has_more: false, next_cursor: null } };
  }
  const page = /^\/pages\/([^/]+)$/.exec(call.path);
  if (page !== null && call.method === "GET") return notion.pages.has(page[1]!) ? { status: 200, body: notion.pages.get(page[1]!) } : { status: 404, body: { object: "error" } };
  if (call.path === "/pages" && call.method === "POST") {
    const id = `c0000000-0000-4000-8000-${String(notion.pages.size + 1).padStart(12, "0")}`;
    const properties = Object.fromEntries(Object.entries(schema).map(([name, type]) => [name, { id: name, type, ...stored(type, call.body.properties[name]) }]));
    notion.pages.set(id, { object: "page", id, last_edited_time: SENT, in_trash: false, archived: false, parent: { type: "data_source_id", data_source_id: PEOPLE_SOURCE }, properties });
    return { status: 200, body: notion.pages.get(id) };
  }
  return { status: 400, body: { object: "error" } };
}

async function standIn(context: TestContext): Promise<Notion> {
  const notion: Notion = { base: "", pages: new Map(), calls: [], dropCreates: false };
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const call: Call = { method: request.method ?? "", path: (request.url ?? "").replace(/^\/v1/, "").split("?")[0]!, body: raw === "" ? undefined : JSON.parse(raw) };
      notion.calls.push(call);
      const reply = answer(notion, call);
      if (notion.dropCreates && call.path === "/pages" && call.method === "POST") { request.socket.destroy(); return; }
      response.writeHead(reply.status, { "content-type": "application/json" });
      response.end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }));
  const address = server.address();
  notion.base = `http://127.0.0.1:${typeof address === "object" && address !== null ? address.port : 0}/v1`;
  return notion;
}

const noStore: SecureStore = {
  available: true,
  async prompt() { return { problem: "empty", copyLeft: null }; },
  async read() { return null; },
  async presence() { return "missing"; },
  async remove() { return { removed: false, message: "" }; },
};

interface Computer { dir: string; home: string; env: NodeJS.ProcessEnv; started: AgentSpawn[] }

async function computer(context: TestContext, dir: string, notion: Notion): Promise<Computer> {
  const home = await realpath(await mkdtemp(join(tmpdir(), "restore-drill-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const bin = join(home, "bin");
  await mkdir(bin);
  for (const name of ["claude", "brain"]) {
    await writeFile(join(bin, name), "#!/bin/sh\n");
    await chmod(join(bin, name), 0o755);
  }
  return { dir, home, started: [], env: { PATH: bin, UB_SCHEDULE_PLATFORM: "darwin", UB_LAUNCH_AGENTS_DIR: join(home, "LaunchAgents"), UB_TEST_NOTION_API: notion.base } };
}

async function cli(on: Computer, args: string[], now: string) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const agentProcess: AgentProcess = { async run(spawn) { on.started.push(spawn); return { code: 0, stdout: "Run outcome: nothing. Nothing waited.\n", stderr: "", timedOut: false }; } };
  const code = await runCli([...args, "--brain", on.dir, "--now", now, "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
    env: on.env, homeDirectory: on.home, hostname: "a-computer", secureStore: noStore, agentProcess,
  });
  return { code, json: JSON.parse(out.join("")) };
}

const git = (dir: string, ...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
const IDENTITY = [["user.name", "Test Owner"], ["user.email", "owner@example.com"], ["commit.gpgsign", "false"]] as const;
const ownedBy = (dir: string) => { for (const [key, value] of IDENTITY) git(dir, "config", key, value); };

async function pulled(dir: string, at: string): Promise<void> {
  await mkdir(join(dir, "_runs"), { recursive: true });
  await writeFile(join(dir, "_runs", "sync.json"), JSON.stringify({ version: 1, snapshot: { digest: DIGEST, as_of: at, read_from: at }, published_at: null, plans: [] }, null, 2));
}

async function render(dir: string, at: string): Promise<string> {
  const file = join(dir, "..", `render-${Math.random().toString(36).slice(2)}.json`);
  const synced = { type: "date", value: { start: at, end: null } };
  await writeFile(file, JSON.stringify({
    rendered_at: at, snapshot: DIGEST, preview: false, errors: [], skipped: [],
    items: [{
      id: CARLOS, type: "person", database: "people", database_id: PEOPLE, page_id: null, action: "create",
      properties: { Name: { type: "title", value: "Carlos Ruiz" }, Summary: { type: "rich_text", value: "Developer at Acme." }, Lifecycle: { type: "select", value: "Draft" }, "Brain ID": { type: "rich_text", value: CARLOS }, "Last Synced": synced },
      body: null, sections: null, pending_relations: [], published: { Name: "Carlos Ruiz", Summary: "Developer at Acme.", Lifecycle: "Draft", "Brain ID": CARLOS },
    }],
  }));
  return file;
}

test("restore drill: a clone on another computer, with no ledger and a create that timed out on the first, ends with one page in Notion and no scheduled run before it is reconciled (AR-19)", async (context) => {
  const notion = await standIn(context);
  const first = await computer(context, await realpath(await fixtureCopy(context)), notion);
  await writeFile(join(first.dir, ".gitignore"), "_runs/\n");
  git(first.dir, "init", "-q", "-b", "main");
  ownedBy(first.dir);
  const installed = await cli(first, ["schedule", "install", "catch-up", "--agent", "claude", "--model", MODEL], BOUND);
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  git(first.dir, "add", "-A");
  git(first.dir, "commit", "-q", "-m", "the brain, its schedule kept in brain.json");

  await pulled(first.dir, SENT);
  notion.dropCreates = true;
  const lost = await cli(first, ["sync", "publish", "--render", await render(first.dir, SENT)], SENT);
  assert.equal(lost.json.data.items[0].result, "unknown", JSON.stringify(lost.json));
  assert.equal(notion.pages.size, 1, "the first computer's create reached Notion; its answer didn't");
  assert.doesNotMatch(await readFile(join(first.dir, CARLOS_FILE), "utf8"), /^notion: /m, "so the brain recorded no page");
  assert.deepEqual((await readFile(join(first.dir, WRITES_PATH), "utf8")).trim().split("\n").map((line) => JSON.parse(line).event), ["sending", "unknown"], "only the first computer's ledger knows it was sent");
  git(first.dir, "add", "-A");
  if (git(first.dir, "status", "--porcelain").trim() !== "") git(first.dir, "commit", "-q", "-m", "what the first computer saved");

  const parent = await realpath(await mkdtemp(join(tmpdir(), "restore-drill-clone-")));
  context.after(() => rm(parent, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  git(parent, "clone", "-q", first.dir, "brain");
  ownedBy(join(parent, "brain"));
  notion.dropCreates = false;
  const second = await computer(context, join(parent, "brain"), notion);
  assert.equal(existsSync(join(second.dir, "_runs")), false, "the clone has no run ledger, no write record and no kept tasks");
  assert.equal(JSON.parse(await readFile(join(second.dir, "brain.json"), "utf8")).settings.schedule.runner, "system", "though the schedule's times came with it");

  const due = await cli(second, ["run-due"], DUE);
  assert.equal(due.code, 0, JSON.stringify(due.json));
  assert.equal(due.json.data.done, "nothing-scheduled", JSON.stringify(due.json.data));
  assert.equal(second.started.length, 0, "no scheduled run starts on the new computer before you install the schedule there");
  const status = await cli(second, ["status"], DUE);
  assert.deepEqual(status.json.data.schedule.jobs["catch-up"].missed, [], "and none is counted missed");

  await pulled(second.dir, MOVED);
  const settled = await cli(second, ["sync", "publish", "--render", await render(second.dir, MOVED)], MOVED);
  assert.equal(settled.code, 0, JSON.stringify(settled.json));
  assert.deepEqual([settled.json.data.items[0].result, settled.json.data.items[0].how], ["written", "found"], "the new computer looks for the page by its Brain ID and links it");
  assert.equal(notion.pages.size, 1, "one page in Notion");
  assert.equal(notion.calls.filter((call) => call.path === "/pages" && call.method === "POST").length, 1, "the create was sent once, on the first computer");
  assert.match(await readFile(join(second.dir, CARLOS_FILE), "utf8"), new RegExp(`^notion: ${[...notion.pages.keys()][0]}$`, "m"));

  const reinstalled = await cli(second, ["schedule", "install"], MOVED);
  assert.equal(reinstalled.code, 0, JSON.stringify(reinstalled.json));
  const ran = await cli(second, ["run-due"], DUE);
  assert.deepEqual([ran.json.data.done, ran.json.data.job, ran.json.data.run?.slot], ["ran", "catch-up", ran.json.data.slot], `once reconciled and installed here, the schedule's slot is run on this computer: ${JSON.stringify(ran.json.data)}`);
});
