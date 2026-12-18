import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdir, readFile, realpath, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { notionAccess, notionCall, NOTION_SECRET, notionTokenItem, REFUSAL_PATH } from "../src/lib/notion-token.ts";
import { credentialManager, keychain, shapeProblem, windowsScripts, type SecureStore, type StoreItem, type StoreProcess } from "../src/lib/secure-store.ts";
import { brainLabel } from "../src/lib/weekly-state.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";

const exec = promisify(execFile);
const NOW = "2026-12-18T09:00:00Z";
const GOOD = `ntn_${"Synthetic0Owner".repeat(3)}`;
const OTHER = `ntn_${"Synthetic1Other".repeat(3)}`;
const EARLIER = `ntn_${"Synthetic2Earlier".repeat(3)}`;
const LEGACY = `secret_${"S".repeat(43)}`;

interface StandIn {
  base: string;
  calls: Array<{ method: string; path: string; authorization: string | undefined }>;
  writes: number;
  shared: Set<string>;
  valid: Set<string>;
  answer: ((request: IncomingMessage) => { status: number; headers?: Record<string, string> } | null) | null;
}

async function standIn(context: TestContext): Promise<StandIn> {
  const state: StandIn = { base: "", calls: [], writes: 0, shared: new Set(), valid: new Set([GOOD, EARLIER, LEGACY]), answer: null };
  const server: Server = createServer((request, response) => {
    const authorization = request.headers.authorization;
    state.calls.push({ method: request.method ?? "", path: request.url ?? "", authorization });
    request.resume();
    request.on("end", () => {
      const forced = state.answer?.(request) ?? null;
      const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
        response.writeHead(status, { "content-type": "application/json", ...headers });
        response.end(JSON.stringify(body));
      };
      if (forced !== null) return send(forced.status, { object: "error", status: forced.status }, forced.headers);
      if (authorization !== undefined && !state.valid.has(authorization.replace(/^Bearer /, ""))) return send(401, { object: "error", code: "unauthorized" });
      const database = /^\/v1\/databases\/([^/]+)$/.exec(request.url ?? "");
      if (request.method === "GET" && database !== null) {
        return state.shared.has(database[1]!) ? send(200, { object: "database", id: database[1] }) : send(404, { object: "error", code: "object_not_found" });
      }
      if (request.method === "PATCH" && /^\/v1\/pages\//.test(request.url ?? "")) {
        state.writes += 1;
        return send(200, { object: "page" });
      }
      return send(404, { object: "error", code: "object_not_found" });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  state.base = `http://127.0.0.1:${typeof address === "object" && address !== null ? address.port : 0}/v1`;
  return state;
}

interface World {
  dir: string;
  home: string;
  env: NodeJS.ProcessEnv;
  notion: StandIn;
  databases: string[];
}

async function world(context: TestContext): Promise<World> {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "notion-token-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const notion = await standIn(context);
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  const databases = Object.values(config.notion.databases as Record<string, string>).filter((id) => id !== "");
  for (const id of databases) notion.shared.add(id);
  return { dir, home, notion, databases, env: { PATH: process.env.PATH, UB_SCHEDULE_PLATFORM: "darwin", UB_TEST_NOTION_API: notion.base } };
}

async function cli(w: World, args: string[], extra: { store?: SecureStore; terminal?: boolean; env?: NodeJS.ProcessEnv } = {}) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli([...args, "--brain", w.dir, "--now", NOW, "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: (value) => err.push(String(value)) } },
    env: extra.env ?? w.env, homeDirectory: w.home, notionApi: w.notion.base,
    secureStore: extra.store ?? memoryStore(GOOD).store,
    ...(extra.terminal === undefined ? {} : { terminal: extra.terminal }),
  });
  return { code, json: JSON.parse(out.join("")), text: out.join("") + err.join("") };
}

const brainJson = (w: World) => readFile(join(w.dir, "brain.json"), "utf8");
const away = (w: World): NodeJS.ProcessEnv => ({ ...w.env, UB_TEST_NOTION_API: "" });
const set = (w: World, store: SecureStore) => cli(w, ["notion", "token", "set"], { store, terminal: true, env: away(w) });

function memoryStore(pasted: string, options: { available?: boolean; refuse?: boolean } = {}) {
  const items = new Map<string, string>();
  const key = (item: StoreItem) => `${item.service}/${item.account}`;
  const store: SecureStore = {
    available: options.available ?? true,
    async prompt(item, confirm) {
      const value = pasted.trim();
      const problem = shapeProblem(item.secret!.rules, value);
      if (problem !== null) return { problem, copyLeft: null };
      const refused = confirm === undefined ? null : await confirm(value);
      if (refused !== null) return { problem: refused.reason, ...(refused.details === undefined ? {} : { details: refused.details }), copyLeft: null };
      items.set(key(item), value);
      return { problem: null, copyLeft: null };
    },
    async read(item) { return items.get(key(item)) ?? null; },
    async presence(item) { return items.has(key(item)) ? "saved" : "missing"; },
    async remove(item) {
      if (!items.has(key(item))) return { removed: false, message: "" };
      if (options.refuse === true) return { removed: "refused", message: "User interaction is not allowed." };
      items.delete(key(item));
      return { removed: true, message: "" };
    },
  };
  return { store, items, key };
}

function fakeKeychain(pasted: string) {
  const items = new Map<string, string>();
  const argv: string[] = [];
  const said: string[] = [];
  const of = (args: readonly string[]) => `${args[args.indexOf("-s") + 1]}/${args[args.indexOf("-a") + 1]}`;
  const process: StoreProcess = {
    say(text) { said.push(text); },
    async interactive(_file, args) {
      argv.push(...args);
      items.set(of(args), pasted);
      return 0;
    },
    async run(_file, args, options) {
      argv.push(...args);
      if (args[0] === "-i") {
        const words = [...options!.input!.matchAll(/"([^"]*)"/g)].map((match) => match[1]!);
        items.set(of(words), words.at(-1)!);
        return { code: 0, stdout: "", stderr: "" };
      }
      const name = of(args);
      if (!items.has(name)) return { code: 44, stdout: "", stderr: "not found" };
      if (args[0] === "delete-generic-password") {
        items.delete(name);
        return { code: 0, stdout: "", stderr: "" };
      }
      return { code: 0, stdout: args.at(-1) === "-w" ? `${items.get(name)}\n` : "", stderr: "" };
    },
  };
  return { store: keychain(process), items, argv, said };
}

function fakeCredentialManager(pasted: string) {
  const items = new Map<string, string>();
  const said: string[] = [];
  const inputs: string[] = [];
  const decode = (args: readonly string[]) => Buffer.from(args.at(-1)!, "base64").toString("utf16le");
  const targetOf = (script: string) => /\[UbCred\]::(?:Write|Read|Delete)\('([^']+)'/.exec(script)?.[1] ?? "";
  const process: StoreProcess = {
    say(text) { said.push(text); },
    async interactive(_file, args) {
      const script = decode(args);
      const rules = [...script.matchAll(/^if \(\$plain -cmatch '(.*)'\) \{ exit (\d+) \}$/gm)];
      const value = pasted.trim();
      const hit = rules.find((rule) => new RegExp(rule[1]!.replaceAll("''", "'")).test(value));
      if (hit !== undefined) return Number(hit[2]);
      items.set(targetOf(script), value);
      return 0;
    },
    async run(_file, args, options) {
      const script = decode(args);
      const target = targetOf(script);
      if (script.includes("ReadToEnd")) {
        inputs.push(options?.input ?? "");
        items.set(target, (options?.input ?? "").trim());
        return { code: 0, stdout: "", stderr: "" };
      }
      if (script.includes("[UbCred]::Delete(")) {
        const had = items.delete(target);
        return { code: 0, stdout: had ? "deleted" : "none", stderr: "" };
      }
      if (script.includes("[UbCred]::Read(")) return items.has(target) ? { code: 0, stdout: items.get(target)!, stderr: "" } : { code: 3, stdout: "", stderr: "" };
      return { code: 1, stdout: "", stderr: "" };
    },
  };
  return { store: credentialManager({ SystemRoot: "C:\\Windows" }, process), items, said, inputs };
}

async function filesHolding(root: string, value: string): Promise<string[]> {
  const found: string[] = [];
  const walk = async (folder: string) => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if ((await readFile(path, "utf8")).includes(value)) found.push(path);
    }
  };
  await walk(root);
  return found;
}

test("on macOS and on Windows a token is checked with Notion before it replaces the one in use, and only then saved", async (context) => {
  for (const system of ["darwin", "win32"] as const) {
    const w = await world(context);
    const fake = () => system === "darwin" ? fakeKeychain(GOOD) : fakeCredentialManager(GOOD);
    const inUse = system === "darwin" ? `eu.ultimate-brain.notion-token/${brainLabel(w.dir)}` : `eu.ultimate-brain/notion-token/${brainLabel(w.dir)}`;
    const store = fake();
    store.items.set(inUse, EARLIER);
    const saved = await set(w, store.store);
    assert.equal(saved.code, 0, saved.text);
    assert.deepEqual(saved.json.data, { name: "notion-token", state: "saved", databases: w.databases.length });
    assert.deepEqual([...store.items], [[inUse, GOOD]], `${system}: the new token is in use, and the copy being checked is gone`);
    assert.equal(JSON.parse(await brainJson(w)).notion.token, "notion-token");
    const databaseReads = w.notion.calls.filter((call) => call.method === "GET");
    assert.equal(databaseReads.length, w.databases.length, "each database is read once");
    assert.ok(databaseReads.every((call) => call.authorization === `Bearer ${GOOD}`), "the pasted token is what is checked");
    assert.ok(store.said.join("").includes("Internal Integration Secret"), "it says what to paste");
    assert.ok(!saved.text.includes(GOOD) && !saved.text.includes(EARLIER), "the token is in no output");
    if (system === "darwin") assert.ok(!(store as ReturnType<typeof fakeKeychain>).argv.includes(GOOD), "the token is no argument of a process");
  }
});

test("a token Notion refuses, or one of the wrong shape, never replaces the one in use, and the shape is checked before Notion is asked", async (context) => {
  for (const system of ["darwin", "win32"] as const) {
    for (const [pasted, reason, asksNotion] of [[OTHER, "refused-by-notion", true], ["", "empty", false], ["my computer password", "characters", false], ["abcdef0123".repeat(5), "characters", false], [`sk-ant-oat01-${"x".repeat(60)}`, "characters", false], [`ntn_${"x".repeat(10)}`, "not-notion", false]] as const) {
      const w = await world(context);
      const before = await brainJson(w);
      const store = system === "darwin" ? fakeKeychain(pasted) : fakeCredentialManager(pasted);
      const inUse = system === "darwin" ? `eu.ultimate-brain.notion-token/${brainLabel(w.dir)}` : `eu.ultimate-brain/notion-token/${brainLabel(w.dir)}`;
      store.items.set(inUse, EARLIER);
      const refused = await set(w, store.store);
      assert.deepEqual([refused.code, refused.json.error.code, refused.json.error.details], [4, "INPUT_INVALID", { reason }], `${system} ${reason}`);
      assert.match(refused.json.error.message, /Nothing was saved, and a token you saved before is still the one in use/);
      assert.deepEqual([...store.items], [[inUse, EARLIER]], "the earlier token stays, and nothing else is left");
      assert.equal(await brainJson(w), before);
      assert.equal(w.notion.calls.length > 0, asksNotion, `${reason}: Notion is asked only once the shape passes`);
      assert.ok(pasted === "" || !refused.text.includes(pasted), "the value is shown nowhere");
    }
  }
});

test("a token that can't reach the brain's top page is refused, naming that page and counting the databases it couldn't read", async (context) => {
  const w = await world(context);
  const before = await brainJson(w);
  w.notion.shared.delete(w.databases[0]!);
  w.notion.shared.delete(w.databases[2]!);
  const memory = memoryStore(GOOD);
  const refused = await set(w, memory.store);
  assert.equal(refused.json.error.code, "INPUT_INVALID");
  assert.equal(refused.json.error.details.reason, "top-page-not-shared");
  assert.equal(refused.json.error.details.unreached.length, 2);
  assert.match(refused.json.error.message, /can't open your brain's top page in Notion, the page Brain Data is in \("Ultimate Brain" in a fresh duplicate\): it couldn't read 2 of your brain's databases/);
  assert.match(refused.json.error.message, /Connections, and add your integration/);
  assert.equal(memory.items.size, 0);
  assert.equal(await brainJson(w), before);
});

test("when Notion can't be reached the token isn't saved, and nothing is asked without a terminal, a store or the brain's databases", async (context) => {
  const w = await world(context);
  const before = await brainJson(w);
  w.notion.answer = () => ({ status: 503 });
  const memory = memoryStore(GOOD);
  const down = await set(w, memory.store);
  assert.deepEqual([down.code, down.json.error.code], [3, "NOTION_UNREACHABLE"]);
  assert.equal(memory.items.size, 0);
  w.notion.answer = null;
  assert.equal((await cli(w, ["notion", "token", "set"], { store: memory.store, terminal: false, env: away(w) })).json.error.code, "NOT_A_TERMINAL");
  assert.equal((await cli(w, ["notion", "token", "set"], { store: memoryStore(GOOD, { available: false }).store, terminal: true, env: away(w) })).json.error.code, "SECRET_STORE_UNAVAILABLE");
  const config = JSON.parse(before);
  config.notion.databases = { capture_inbox: "" };
  await writeFile(join(w.dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const unconnected = await set(w, memory.store);
  assert.equal(unconnected.json.error.code, "USAGE");
  assert.match(unconnected.json.error.message, /connect the brain to Notion/);
});

test("removing the token leaves today's path working: the program calls nothing and the brain has no warning", async (context) => {
  const w = await world(context);
  const memory = memoryStore(GOOD);
  assert.equal((await set(w, memory.store)).code, 0);
  const env = { ...w.env, UB_TEST_NOTION_API: "" };
  assert.equal((await notionAccess(w.dir, JSON.parse(await brainJson(w)), memory.store, env)).path, "program");
  const removed = await cli(w, ["notion", "token", "remove"], { store: memory.store });
  assert.deepEqual(removed.json.data, { name: "notion-token", removed: true });
  assert.equal(memory.items.size, 0);
  const config = JSON.parse(await brainJson(w));
  assert.equal(config.notion.token, undefined);
  assert.deepEqual(await notionAccess(w.dir, config, memory.store, env), { path: "agent", reason: "not-set", says: "" });
  const status = await cli(w, ["status"], { store: memory.store, env });
  assert.deepEqual(status.json.data.notion_token, { name: null, state: null, path: "agent", refused: null });
  assert.ok(!status.json.data.attention.warnings.some((warning: { key: string }) => warning.key === "notion-token"));
  assert.deepEqual((await cli(w, ["notion", "token", "remove"], { store: memory.store })).json.data, { name: "notion-token", removed: false });
  const refusing = memoryStore(GOOD, { refuse: true });
  assert.equal((await set(w, refusing.store)).code, 0);
  const kept = await cli(w, ["notion", "token", "remove"], { store: refusing.store });
  assert.equal(kept.json.error.code, "SECRET_STORE_UNAVAILABLE");
  assert.equal(JSON.parse(await brainJson(w)).notion.token, "notion-token", "a refused delete changes nothing");
});

test("a token Notion refuses in a run stops it before any write, gives one keyed problem, and later runs take today's path", async (context) => {
  const w = await world(context);
  const memory = memoryStore(GOOD);
  assert.equal((await set(w, memory.store)).code, 0);
  w.notion.valid.delete(GOOD);
  const env = { ...w.env, UB_TEST_NOTION_API: "" };
  const config = JSON.parse(await brainJson(w));
  const access = await notionAccess(w.dir, config, memory.store, env);
  assert.equal(access.path, "program");
  const runAccess = { ...(access as Extract<typeof access, { path: "program" }>), base: w.notion.base };
  await assert.rejects(notionCall(w.dir, runAccess, "PATCH", "/pages/a1000000-0000-4000-8000-0000000000aa", { properties: {} }, new Date(NOW)), (error: { code: string; message: string }) => {
    assert.equal(error.code, "NOTION_TOKEN_REFUSED");
    assert.ok(!error.message.includes(GOOD));
    return true;
  });
  assert.equal(w.notion.writes, 0, "nothing was written");
  await assert.rejects(notionCall(w.dir, runAccess, "PATCH", "/pages/a1000000-0000-4000-8000-0000000000bb", { properties: {} }, new Date(NOW)));
  const record = await readFile(join(w.dir, REFUSAL_PATH), "utf8");
  assert.deepEqual(JSON.parse(record), { refused: NOW, status: 401 });
  assert.ok((await readFile(join(w.dir, ".gitignore"), "utf8")).split("\n").includes("_runs/"));
  const next = await notionAccess(w.dir, config, memory.store, env);
  assert.equal(next.path, "agent");
  assert.equal((next as { reason: string }).reason, "refused");
  assert.match((next as { says: string }).says, /^Notion is read and written through your agent this time: Notion stopped accepting the brain's token\.$/);
  const status = await cli(w, ["status"], { store: memory.store, env });
  const warnings = status.json.data.attention.warnings.filter((warning: { key: string }) => warning.key === "notion-token");
  assert.equal(warnings.length, 1, "one keyed problem");
  assert.match(warnings[0].message, /^Notion stopped accepting the brain's token, so the brain reads and writes Notion through your agent until it is fixed: .*brain notion token set\.$/);
  assert.equal(warnings[0].acknowledgeable, true);
  assert.deepEqual(status.json.data.notion_token, { name: "notion-token", state: "saved", path: "agent", refused: NOW });
  w.notion.valid.add(GOOD);
  assert.equal((await set(w, memory.store)).code, 0);
  await assert.rejects(stat(join(w.dir, REFUSAL_PATH)), "a token that passes withdraws the problem");
  assert.ok(!(await cli(w, ["status"], { store: memory.store, env })).json.data.attention.warnings.some((warning: { key: string }) => warning.key === "notion-token"));
});

test("notionCall returns every answer but 401 as it came, sends each call once, and throws only when no answer came", async (context) => {
  const w = await world(context);
  const access = { path: "program" as const, token: GOOD, base: w.notion.base };
  const answers: Array<[number, Record<string, string>]> = [[404, {}], [409, {}], [429, { "retry-after": "2" }], [500, {}]];
  for (const [status, headers] of answers) {
    w.notion.calls.length = 0;
    w.notion.answer = () => ({ status, headers });
    const answer = await notionCall(w.dir, access, "PATCH", "/pages/x", { properties: {} });
    assert.equal(answer.status, status);
    assert.deepEqual(answer.body, { object: "error", status });
    if (status === 429) assert.equal(answer.headers["retry-after"], "2");
    assert.equal(w.notion.calls.length, 1, `${status}: sent once, never retried`);
  }
  w.notion.answer = null;
  assert.equal((await notionCall(w.dir, access, "GET", `/databases/${w.databases[0]}`)).status, 200);
  await assert.rejects(stat(join(w.dir, REFUSAL_PATH)), "no answer but a 401 writes the record");
  const closed = await new Promise<number>((resolve) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(typeof address === "object" && address !== null ? address.port : 0));
    });
  });
  await assert.rejects(notionCall(w.dir, { ...access, base: `http://127.0.0.1:${closed}/v1` }, "PATCH", "/pages/x", {}), (error: { code: string; details: unknown }) => {
    assert.equal(error.code, "NOTION_UNREACHABLE");
    assert.deepEqual(error.details, { method: "PATCH", path: "/pages/x" });
    return true;
  });
});

test("the test API must be on 127.0.0.1; set, the program path needs no token and sends none; unset, an empty store gives today's path", async (context) => {
  const w = await world(context);
  const config = JSON.parse(await brainJson(w));
  for (const outside of ["https://api.notion.com/v1", "http://localhost:9/v1", "http://127.0.0.1:9/v1/extra"]) {
    const env = { ...w.env, UB_TEST_NOTION_API: outside };
    await assert.rejects(notionAccess(w.dir, config, memoryStore(GOOD).store, env), (error: { code: string }) => error.code === "USAGE");
    assert.equal((await cli(w, ["status"], { env })).json.error.code, "USAGE");
    assert.equal((await cli(w, ["notion", "token", "set"], { env, terminal: true })).json.error.code, "USAGE");
  }
  const empty = memoryStore(GOOD);
  const access = await notionAccess(w.dir, config, empty.store, w.env);
  assert.deepEqual(access, { path: "program", token: "", base: w.notion.base });
  await notionCall(w.dir, access as Extract<typeof access, { path: "program" }>, "GET", `/databases/${w.databases[0]}`);
  assert.equal(w.notion.calls.at(-1)!.authorization, undefined, "the guard authenticates: no Authorization is sent");
  assert.equal((await cli(w, ["status"], { store: empty.store })).json.data.notion_token.path, "program");
  const unset = { ...w.env, UB_TEST_NOTION_API: "" };
  assert.deepEqual(await notionAccess(w.dir, { ...config, notion: { ...config.notion, token: "notion-token" } }, empty.store, unset), { path: "agent", reason: "missing", says: "Notion is read and written through your agent this time: the brain's Notion token isn't saved on this computer." });
  assert.equal((await notionAccess(w.dir, config, empty.store, unset)).path, "agent");
});

test("a computer without the saved token is told once, and a person who isn't the workspace's owner meets no step and no warning", async (context) => {
  const w = await world(context);
  const env = { ...w.env, UB_TEST_NOTION_API: "" };
  const before = (await cli(w, ["status"], { env })).json.data;
  assert.equal((await cli(w, ["log", "setup", "-", "step=notion-token", "result=declined", "reason=not-owner"], { env })).code, 0);
  const after = (await cli(w, ["status"], { env })).json.data;
  assert.deepEqual([after.setup.required, after.setup.next], [before.setup.required, before.setup.next], "declining adds no step");
  assert.equal(after.setup.recorded["notion-token"], NOW);
  assert.deepEqual(after.notion_token, { name: null, state: null, path: "agent", refused: null });
  assert.ok(!after.attention.warnings.some((warning: { key: string }) => warning.key === "notion-token"));
  const config = JSON.parse(await brainJson(w));
  config.notion.token = "notion-token";
  await writeFile(join(w.dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const elsewhere = (await cli(w, ["status"], { env, store: memoryStore(GOOD).store })).json.data;
  assert.deepEqual(elsewhere.notion_token, { name: "notion-token", state: "missing", path: "agent", refused: null });
  const missing = elsewhere.attention.warnings.filter((warning: { key: string }) => warning.key === "notion-token");
  assert.equal(missing.length, 1);
  assert.equal(missing[0].message, "Your Notion token isn't saved on this computer, so the brain reads and writes Notion through your agent here: in a terminal, run brain notion token set.");
});

test("the token is in no file of the brain once saved, and the secret scan finds one planted in a note", async (context) => {
  const w = await world(context);
  const memory = memoryStore(GOOD);
  assert.equal((await set(w, memory.store)).code, 0);
  assert.deepEqual(await filesHolding(w.dir, GOOD), []);
  const git = (args: string[]) => exec("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], { cwd: w.dir });
  await git(["init", "-q"]);
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", "brain"]);
  await writeFile(join(w.dir, "inbox-note.md"), `Pasted from a chat: the integration secret is ${GOOD}\nand an old one ${LEGACY}\n`);
  await git(["add", "inbox-note.md"]);
  const scan = await cli(w, ["secrets", "scan"]);
  assert.equal(scan.json.error.code, "SECRET_FOUND");
  assert.deepEqual(scan.json.error.details.map((finding: { rule: string; line: number }) => [finding.rule, finding.line]), [["notion-token", 1], ["notion-token", 2]]);
  assert.ok(!scan.text.includes(GOOD) && !scan.text.includes(LEGACY), "the scan names the rule, never the value");
});

test("the Windows script refuses the same values as Node before it writes, and the item names are the contract's", () => {
  const item = notionTokenItem("/tmp/brain");
  assert.equal(item.service, "eu.ultimate-brain.notion-token");
  assert.equal(item.label, "Ultimate Brain: your Notion token");
  assert.match(item.target, /^eu\.ultimate-brain\/notion-token\/brain-[0-9a-f]+$/);
  const script = windowsScripts(item).prompt;
  const rules = [...script.matchAll(/^if \(\$plain -cmatch '(.*)'\) \{ exit (\d+) \}$/gm)];
  assert.equal(rules.length, NOTION_SECRET.rules.length);
  assert.ok(rules.every((rule) => rule.index! < script.indexOf("[UbCred]::Write(")));
  assert.ok(script.includes("Read-Host -AsSecureString -Prompt 'Paste your Notion integration''s token'"));
  for (const value of ["", "has space", "abcdef0123".repeat(5), `ntn_${"a".repeat(39)}`, GOOD, LEGACY, `secret_${"a".repeat(42)}`]) {
    const node = shapeProblem(NOTION_SECRET.rules, value);
    const first = rules.find((rule) => new RegExp(rule[1]!).test(value));
    assert.equal(first === undefined ? null : NOTION_SECRET.rules[Number(first[2]) - 20]!.problem, node, value);
  }
});

test("PowerShell reads the Notion token's refused values as Node does", { skip: process.platform !== "win32" }, async () => {
  const checks = windowsScripts(notionTokenItem("C:\\brain")).prompt.split("\n").filter((line) => line.startsWith("if ($plain -cmatch "));
  for (const value of ["", "has-dash", "abcdef0123".repeat(5), `ntn_${"a".repeat(39)}`, GOOD, LEGACY]) {
    const script = [`$plain = '${value}'`, ...checks, "exit 0"].join("\n");
    const code = await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")]).then(() => 0, (error: { code: number }) => error.code);
    assert.equal(code === 0, shapeProblem(NOTION_SECRET.rules, value) === null, `exit ${code}`);
  }
});

test("notion token set refuses while the test API is set: nothing is asked, no token is sent to the test address", async (context) => {
  const w = await world(context);
  const memory = memoryStore(GOOD);
  let asked = 0;
  const watched: SecureStore = { ...memory.store, async prompt(item, confirm) { asked += 1; return memory.store.prompt(item, confirm); } };
  const before = await brainJson(w);
  const refused = await cli(w, ["notion", "token", "set"], { store: watched, terminal: true });
  assert.equal(refused.code, 2, refused.text);
  assert.equal(refused.json.error.code, "NOTION_TEST_API_SET");
  assert.equal(asked, 0);
  assert.equal(w.notion.calls.length, 0);
  assert.equal(memory.items.size, 0);
  assert.equal(await brainJson(w), before);
  assert.ok(!refused.text.includes(GOOD));
});

test("a Notion call never follows a redirect: nothing reaches where it points, and it is taken as no answer", async (context) => {
  const w = await world(context);
  const elsewhere: string[] = [];
  const other = createServer((request, response) => { elsewhere.push(String(request.headers.authorization)); response.end("{}"); });
  await new Promise<void>((resolve) => other.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve) => other.close(() => resolve())));
  const address = other.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  w.notion.answer = () => ({ status: 307, headers: { location: `http://127.0.0.1:${port}/v1/databases/x` } });
  const access = { path: "program" as const, token: GOOD, base: w.notion.base };
  await assert.rejects(notionCall(w.dir, access, "GET", `/databases/${w.databases[0]}`), (error: { code: string }) => error.code === "NOTION_UNREACHABLE");
  assert.equal(w.notion.calls.length, 1);
  assert.deepEqual(elsewhere, []);
});
