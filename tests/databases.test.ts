import assert from "node:assert/strict";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { Socket } from "node:net";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { brain, fixtureCopy, type CliRun } from "./helpers.ts";

const NOW = "2026-12-07T09:30:00Z";
const AREA = "area-2m7c4h8n";
const PROJECT = "prj-9x4t1b7e";
const CLIENTS_ID = "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3";
const SHEET_ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
const CLIENTS = ["--title", "Clients", "--app", "notion", "--area", AREA, "--purpose", "Our clients: stage and owner", "--write", "no"];
const BOOKS = ["--title", "Reading list", "--app", "sheets", "--id", SHEET_ID, "--sheet", "Books", "--project", PROJECT, "--purpose", "Books to read for the launch", "--write", "yes"];
const CLIENTS_MAP = { title: { name: "Name", id: "title" }, status: { name: "Stage", id: "Xq%3Fv" }, tag: { name: "For the brain", id: "a%3Bc" } };

interface World {
  dir: string;
  run(...args: string[]): Promise<CliRun>;
  connect(name: string, mode: string, input: unknown): Promise<CliRun>;
  config(): Promise<any>;
  edit(change: (config: any) => void): Promise<void>;
}

async function world(context: TestContext): Promise<World> {
  const dir = await fixtureCopy(context);
  const path = join(dir, "brain.json");
  const run = (...args: string[]) => brain([...args, "--brain", dir, "--now", NOW, "--json"]);
  const config = async () => JSON.parse(await readFile(path, "utf8"));
  return {
    dir,
    run,
    config,
    async connect(name, mode, input) {
      const file = join(dir, "..", "input.json");
      await writeFile(file, JSON.stringify(input));
      return run("database", "connect", name, "--mode", mode, "--input", file);
    },
    async edit(change) {
      const next = await config();
      change(next);
      await writeFile(path, `${JSON.stringify(next, null, 2)}\n`);
    },
  };
}

function refused(run: CliRun, code: string, words?: RegExp): void {
  assert.equal(run.json.ok, false, run.stdout);
  assert.equal(run.json.error.code, code, run.stdout);
  if (words !== undefined) assert.match(run.json.error.message, words);
}

test("add registers a database about to be made and returns its parent page; add --id records the id and nothing else", async (context) => {
  const w = await world(context);
  const page = /^notion: (\S+)$/m.exec(await readFile(join(w.dir, "areas/clients.md"), "utf8"))![1];
  const added = await w.run("database", "add", "clients", ...CLIENTS);
  assert.deepEqual(added.json.data, { name: "clients", action: "added", state: "known", parent: { type: "area", id: AREA, notion: page } });
  const entry = { name: "clients", title: "Clients", app: "notion", area: AREA, purpose: "Our clients: stage and owner", write: "no", state: "known" };
  assert.deepEqual((await w.config()).databases, [entry]);

  refused(await w.run("database", "add", "clients", "--id", CLIENTS_ID, "--title", "Other"), "USAGE");
  const recorded = await w.run("database", "add", "clients", "--id", CLIENTS_ID);
  assert.deepEqual(recorded.json.data, { name: "clients", action: "id-recorded", state: "known" });
  assert.deepEqual((await w.config()).databases, [{ ...entry, id: CLIENTS_ID }]);
  refused(await w.run("database", "add", "clients", "--id", CLIENTS_ID), "DATABASE_EXISTS");
  refused(await w.run("database", "add", "unknown", "--id", CLIENTS_ID), "DATABASE_NOT_FOUND");
});

test("add registers a database that exists, with the day of the offer, and changes nothing else in the brain", async (context) => {
  const w = await world(context);
  const before = await w.config();
  const logs = await readdir(join(w.dir, "log"));
  const added = await w.run("database", "add", "reading-list", ...BOOKS, "--offered");
  assert.deepEqual(added.json.data, { name: "reading-list", action: "added", state: "known" });
  const { databases, ...rest } = await w.config();
  assert.deepEqual(rest, before);
  assert.deepEqual(databases, [{ name: "reading-list", title: "Reading list", app: "sheets", id: SHEET_ID, sheet: "Books", project: PROJECT, purpose: "Books to read for the launch", write: "yes", state: "known", offered: "2026-12-07" }]);
  assert.deepEqual(await readdir(join(w.dir, "log")), logs);
});

test("add refuses without an Area or a Project, a purpose and a write setting, naming each one missing, and writes nothing", async (context) => {
  const w = await world(context);
  const before = await readFile(join(w.dir, "brain.json"), "utf8");
  const without = (option: string, value = 2) => CLIENTS.filter((_, index) => index < CLIENTS.indexOf(option) || index >= CLIENTS.indexOf(option) + value);
  const add = (args: string[], name = "clients") => w.run("database", "add", name, ...args);

  refused(await add(without("--area")), "USAGE", /a database needs an Area or a Project, what it is for, and whether the brain may write to it: missing --area or --project$/);
  refused(await add(without("--purpose")), "USAGE", /missing --purpose$/);
  refused(await add(without("--write")), "USAGE", /missing --write$/);
  refused(await add([]), "USAGE", /missing --title, --app, --area or --project, --purpose, --write$/);
  refused(await add([...CLIENTS, "--project", PROJECT]), "USAGE", /not both/);
  refused(await add([...without("--purpose"), "--purpose", "x".repeat(201)]), "USAGE", /1 to 200/);
  refused(await add([...without("--title"), "--title", "  "]), "USAGE", /--title/);
  refused(await add([...without("--write"), "--write", "maybe"]), "USAGE", /--write is no or yes/);
  refused(await add([...without("--app"), "--app", "excel"]), "USAGE", /--app/);
  refused(await add([...CLIENTS, "--sheet", "Tab"]), "USAGE", /--sheet/);
  refused(await add([...without("--app"), "--app", "sheets", "--id", SHEET_ID]), "USAGE", /--id and --sheet/);
  refused(await add(CLIENTS, "Clients!"), "USAGE", /lowercase letters/);
  refused(await w.run("database", "add"), "USAGE");
  refused(await add([...without("--area"), "--area", "area-0000aaaa"]), "UNKNOWN_ID");
  refused(await add([...without("--area"), "--area", PROJECT]), "UNKNOWN_ID");
  refused(await add([...CLIENTS, "--id", "not-an-id"]), "BRAIN_CONFIG_INVALID");
  assert.equal(await readFile(join(w.dir, "brain.json"), "utf8"), before);
});

test("add refuses a name or a database already registered, however its Notion id is written", async (context) => {
  const w = await world(context);
  await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID);
  await w.run("database", "add", "books", ...BOOKS);
  refused(await w.run("database", "add", "clients", ...CLIENTS), "DATABASE_EXISTS");
  refused(await w.run("database", "add", "crm", ...CLIENTS, "--id", CLIENTS_ID.replaceAll("-", "")), "DATABASE_EXISTS", /as clients/);
  refused(await w.run("database", "add", "books-2", ...BOOKS), "DATABASE_EXISTS", /as books/);
  const otherTab = await w.run("database", "add", "films", ...BOOKS.map((value) => (value === "Books" ? "Films" : value)));
  assert.equal(otherTab.json.data.action, "added", "another tab of one spreadsheet is another database");
  await w.run("database", "add", "briefs", ...CLIENTS);
  refused(await w.run("database", "add", "briefs", "--id", CLIENTS_ID), "DATABASE_EXISTS", /as clients/);
});

test("add refuses PARENT_NOT_PUBLISHED when the Area has no Notion page to make the database under", async (context) => {
  const w = await world(context);
  const area = join(w.dir, "areas/clients.md");
  await writeFile(area, (await readFile(area, "utf8")).replace(/^notion: .*\n/m, ""));
  refused(await w.run("database", "add", "clients", ...CLIENTS), "PARENT_NOT_PUBLISHED");
  assert.equal((await w.config()).databases, undefined);
  assert.equal((await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID)).json.data.action, "added", "one that exists keeps its place");
});

test("connect maps the roles and sets the mode; the tag check starts over only when the tag changes; reference drops never and check", async (context) => {
  const w = await world(context);
  await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID);
  const connected = await w.connect("clients", "source", { map: CLIENTS_MAP, never: ["anything marked private"] });
  assert.deepEqual(connected.json.data, { name: "clients", action: "connected", state: "source" });
  const [entry] = (await w.config()).databases;
  assert.deepEqual([entry.state, entry.offered, entry.map, entry.never, entry.check], ["source", "2026-12-07", CLIENTS_MAP, ["anything marked private"], { state: "new" }]);
  assert.equal((await w.config()).settings?.switches, undefined, "connect switches nothing on");
  assert.equal((await w.connect("clients", "source", { map: CLIENTS_MAP, never: ["anything marked private"] })).json.data.action, "unchanged");

  const refusal = { state: "refused", at: "2026-12-07T09:00:00Z", untagged: 2 };
  await w.edit((config) => { config.databases[0].check = refusal; });
  await w.connect("clients", "source", { map: { ...CLIENTS_MAP, tag: { name: "Brain", id: "a%3Bc" } } });
  assert.deepEqual([(await w.config()).databases[0].check, (await w.config()).databases[0].never], [refusal, undefined], "the same property under a new name stays refused");
  await w.connect("clients", "source", { map: { ...CLIENTS_MAP, tag: { name: "Take in", id: "zz" } } });
  assert.deepEqual((await w.config()).databases[0].check, { state: "new" });

  await w.connect("clients", "reference", { map: { title: CLIENTS_MAP.title } });
  const [reference] = (await w.config()).databases;
  assert.deepEqual([reference.state, reference.map, "never" in reference, "check" in reference], ["reference", { title: CLIENTS_MAP.title }, false, false]);
});

test("connect refuses a mapping that breaks a rule, with its pointer", async (context) => {
  const w = await world(context);
  await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID);
  await w.run("database", "add", "books", ...BOOKS);
  await w.run("database", "add", "briefs", ...CLIENTS);
  const cases: Array<[string, string, unknown, string]> = [
    ["clients", "source", { map: { ...CLIENTS_MAP, stage: { name: "Stage", id: "s" } } }, "/map/stage"],
    ["clients", "reference", { map: { status: CLIENTS_MAP.status } }, "/map/title"],
    ["clients", "source", { map: { title: CLIENTS_MAP.title } }, "/map/tag"],
    ["clients", "reference", { map: { title: { name: "Name" } } }, "/map/title/id"],
    ["books", "reference", { map: { title: { name: "Book", id: "b" } } }, "/map/title/id"],
    ["clients", "source", { map: { ...CLIENTS_MAP, owner: { name: "Stage again", id: "Xq%3Fv" } } }, "/map/owner"],
    ["books", "reference", { map: { title: { name: "Book" }, owner: { name: "Book" } } }, "/map/owner"],
    ["clients", "reference", { map: { title: CLIENTS_MAP.title }, never: ["x"] }, "/never"],
    ["clients", "source", { map: CLIENTS_MAP, never: ["x".repeat(201)] }, "/never/0"],
    ["clients", "source", { map: CLIENTS_MAP, nver: [] }, "/nver"],
    ["clients", "source", { map: [] }, "/map"],
  ];
  const before = await readFile(join(w.dir, "brain.json"), "utf8");
  for (const [name, mode, input, pointer] of cases) {
    const run = await w.connect(name, mode, input);
    refused(run, "INPUT_INVALID");
    assert.deepEqual(run.json.error.details.map((problem: { pointer: string }) => problem.pointer), [pointer]);
  }
  refused(await w.connect("briefs", "source", { map: CLIENTS_MAP }), "INPUT_INVALID", /has no id yet/);
  refused(await w.connect("nothing", "source", { map: CLIENTS_MAP }), "DATABASE_NOT_FOUND");
  refused(await w.connect("clients", "both", { map: CLIENTS_MAP }), "USAGE");
  refused(await w.run("database", "connect", "clients", "--mode", "source"), "USAGE");
  refused(await w.run("database", "connect", "clients", "--mode", "source", "--input", join(w.dir, "missing.json")), "INPUT_UNREADABLE");
  assert.equal(await readFile(join(w.dir, "brain.json"), "utf8"), before);
});

test("known and ignore drop the mapping; ignore also records a database not registered yet, and the day", async (context) => {
  const w = await world(context);
  await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID);
  await w.connect("clients", "source", { map: CLIENTS_MAP, never: ["x"] });
  const base = { name: "clients", title: "Clients", app: "notion", id: CLIENTS_ID, area: AREA, purpose: "Our clients: stage and owner", write: "no" };
  assert.equal((await w.run("database", "known", "clients")).json.data.action, "known");
  assert.deepEqual((await w.config()).databases, [{ ...base, state: "known", offered: "2026-12-07" }]);
  assert.equal((await w.run("database", "known", "clients")).json.data.action, "unchanged");
  assert.equal((await w.run("database", "ignore", "clients")).json.data.action, "ignored");
  assert.deepEqual((await w.config()).databases, [{ ...base, state: "ignored", offered: "2026-12-07" }]);

  const old = ["--app", "notion", "--id", "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e", "--title", "Old CRM"];
  assert.deepEqual((await w.run("database", "ignore", "old-crm", ...old)).json.data, { name: "old-crm", action: "ignored", state: "ignored" });
  assert.deepEqual((await w.config()).databases[1], { name: "old-crm", title: "Old CRM", app: "notion", id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e", state: "ignored", offered: "2026-12-07" });
  refused(await w.run("database", "ignore", "old-crm-2", ...old), "DATABASE_EXISTS");
  refused(await w.run("database", "ignore", "other", "--app", "notion", "--title", "Other"), "USAGE", /missing --id$/);
  refused(await w.run("database", "ignore", "other"), "DATABASE_NOT_FOUND");
  refused(await w.run("database", "known", "other"), "DATABASE_NOT_FOUND");
});

test("a database ignored before it was registered is filled in by add, with a new entry's refusals, and can then be connected", async (context) => {
  const w = await world(context);
  const place = ["--app", "notion", "--id", CLIENTS_ID];
  await w.run("database", "ignore", "clients", ...place, "--title", "Old clients");
  await w.edit((config) => { config.databases[0].offered = "2026-11-30"; });
  await w.run("database", "add", "books", ...BOOKS);
  const before = await readFile(join(w.dir, "brain.json"), "utf8");
  const without = (option: string) => CLIENTS.filter((_, index) => index !== CLIENTS.indexOf(option) && index !== CLIENTS.indexOf(option) + 1);

  refused(await w.run("database", "add", "clients", "--id", CLIENTS_ID), "USAGE", /missing --title, --app, --area or --project, --purpose, --write$/);
  for (const option of ["--area", "--purpose", "--write"]) refused(await w.run("database", "add", "clients", ...without(option), "--id", CLIENTS_ID), "USAGE", new RegExp(`missing ${option}`));
  refused(await w.run("database", "add", "clients", ...without("--area"), "--area", "area-0000aaaa", "--id", CLIENTS_ID), "UNKNOWN_ID");
  refused(await w.run("database", "add", "clients", ...CLIENTS), "DATABASE_EXISTS");
  refused(await w.run("database", "add", "clients", ...CLIENTS, "--id", "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e"), "DATABASE_EXISTS");
  refused(await w.run("database", "add", "crm", ...CLIENTS, "--id", CLIENTS_ID), "DATABASE_EXISTS", /as clients/);
  assert.equal(await readFile(join(w.dir, "brain.json"), "utf8"), before);

  const added = await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID, "--offered");
  assert.deepEqual(added.json.data, { name: "clients", action: "added", state: "known" });
  const { databases } = await w.config();
  assert.deepEqual(databases.map((entry: any) => entry.name), ["clients", "books"]);
  assert.deepEqual(databases[0], { name: "clients", title: "Clients", app: "notion", id: CLIENTS_ID, area: AREA, purpose: "Our clients: stage and owner", write: "no", state: "known", offered: "2026-11-30" });
  assert.equal((await w.connect("clients", "source", { map: CLIENTS_MAP })).json.data.action, "connected");

  await w.run("database", "ignore", "clients");
  refused(await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID), "DATABASE_EXISTS");
  assert.equal((await w.connect("clients", "reference", { map: { title: CLIENTS_MAP.title } })).json.data.action, "connected", "one registered before it was ignored is connected as it is");
});

test("config set and unset refuse databases and any path under it, naming brain database", async (context) => {
  const w = await world(context);
  refused(await w.run("config", "set", "databases", "[]"), "INPUT_INVALID", /brain database/);
  await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID);
  const before = await readFile(join(w.dir, "brain.json"), "utf8");
  for (const args of [["set", "databases", "[]"], ["set", "databases.clients.state", '"source"'], ["unset", "databases"], ["unset", "databases.clients"]]) {
    refused(await w.run("config", ...args), "INPUT_INVALID", /brain database/);
  }
  assert.equal(await readFile(join(w.dir, "brain.json"), "utf8"), before);
  assert.equal((await w.run("config", "get", "databases")).json.data.value.length, 1);
});

test("list gives every entry with absent keys null; show gives the entry and what a read may ask for", async (context) => {
  const w = await world(context);
  assert.deepEqual((await w.run("database", "list")).json.data, { databases: [] });
  await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID);
  await w.run("database", "add", "books", ...BOOKS);
  await w.run("database", "ignore", "old-crm", "--app", "notion", "--id", "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e", "--title", "Old CRM");
  const { databases } = (await w.run("database", "list")).json.data;
  assert.deepEqual(databases.map((entry: any) => [entry.name, entry.state]), [["clients", "known"], ["books", "known"], ["old-crm", "ignored"]]);
  assert.deepEqual(databases[2], { name: "old-crm", title: "Old CRM", app: "notion", id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e", sheet: null, area: null, project: null, state: "ignored", write: null, offered: "2026-12-07" });

  assert.equal((await w.run("database", "show", "clients")).json.data.read, null);
  const { tag, status, title } = CLIENTS_MAP;
  await w.connect("clients", "source", { map: { tag, status, title } });
  await w.connect("books", "reference", { map: { owner: { name: "Who" }, title: { name: "Book" } } });
  const shown = (await w.run("database", "show", "clients")).json.data;
  assert.deepEqual(shown, { ...(await w.config()).databases[0], read: { filter_properties: ["title", "Xq%3Fv", "a%3Bc"] } });
  assert.deepEqual((await w.run("database", "show", "books")).json.data.read, { columns: ["Book", "Who"], sheet: "Books" });
  refused(await w.run("database", "show", "nothing"), "DATABASE_NOT_FOUND");
});

test("lint refuses a half-filled entry as brain-config, and the commands refuse to read it", async (context) => {
  const w = await world(context);
  await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID);
  const whole = (await w.config()).databases[0];
  for (const key of ["area", "purpose", "write"]) {
    await w.edit((config) => { config.databases = [{ ...whole }]; delete config.databases[0][key]; });
    const lint = await w.run("lint");
    assert.deepEqual(lint.json.data.issues.filter((issue: any) => issue.severity === "error").map((issue: any) => [issue.rule, issue.path]), [["brain-config", "brain.json"]], key);
    refused(await w.run("database", "list"), "BRAIN_CONFIG_INVALID");
  }
});

test("lint's database-registry names a repeated name or database, a missing Area or Project, a property mapped twice, and a switch with no connected database", async (context) => {
  const w = await world(context);
  await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID);
  await w.run("database", "add", "books", ...BOOKS);
  await w.connect("clients", "source", { map: CLIENTS_MAP });
  await w.run("switch", "on", "database:clients");
  const registry = async () => (await w.run("lint")).json.data.issues.filter((issue: any) => issue.rule === "database-registry");
  assert.deepEqual(await registry(), []);

  await w.run("switch", "on", "database:books");
  const [stray, ...more] = await registry();
  assert.deepEqual([stray.severity, stray.path, stray.line, more.length], ["warning", "brain.json", 1, 0]);
  assert.match(stray.message, /database:books/);
  await w.run("switch", "off", "database:books");

  await w.edit((config) => {
    const [clients, books] = config.databases;
    clients.map.owner = { name: "Who", id: clients.map.status.id };
    config.databases = [clients, { ...books, project: "prj-0000aaaa" }, { ...books, name: "clients", sheet: "Films", project: undefined, area: "area-0000aaaa" }, { ...books, name: "again" }];
  });
  assert.deepEqual((await registry()).map((issue: any) => [issue.severity, issue.message]), [
    ["error", "databases: again is the same sheets database as books"],
    ["error", "databases: books is in the Project prj-0000aaaa, which doesn't exist"],
    ["error", "databases: clients /map/owner names the same property as status"],
    ["error", "databases: clients is in the Area area-0000aaaa, which doesn't exist"],
    ["error", "databases: the name clients is repeated"],
  ]);
});

test("brain index writes each database's line in Your structure, and an ignored one or one without an id has none", async (context) => {
  const w = await world(context);
  await w.run("database", "add", "clients", ...CLIENTS, "--id", CLIENTS_ID);
  await w.run("database", "add", "books", ...BOOKS);
  await w.run("database", "add", "briefs", ...CLIENTS);
  await w.run("database", "ignore", "old-crm", "--app", "notion", "--id", "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e", "--title", "Old CRM");
  assert.ok((await w.run("lint")).json.data.issues.some((issue: any) => issue.rule === "index-stale" && issue.path === "AGENTS.md"));
  assert.equal((await w.run("index")).json.data.structure.action, "updated");
  const lines = (await readFile(join(w.dir, "AGENTS.md"), "utf8")).split("\n");
  const start = lines.findIndex((line) => line.startsWith("Databases you keep ("));
  const tasks = (await w.config()).notion.tasks.database;
  assert.deepEqual(lines.slice(start + 1, lines.indexOf("", start)), [
    `- Clients (clients) — notion ${CLIENTS_ID} · under Clients — ${AREA} · known only, never read · read-only · Our clients: stage and owner`,
    `- Reading list (books) — sheets ${SHEET_ID} · tab Books · under Acme website — ${PROJECT} · known only, never read · may write · Books to read for the launch`,
    `- Tasks — notion ${tasks} · your tasks (0018) · may write: the tasks an ingest creates (capture-and-review §6)`,
  ]);
});

test("the registry's commands open no connection, and no file of src/ imports a network module or calls fetch", async (context) => {
  const w = await world(context);
  const opened: string[] = [];
  const { connect } = Socket.prototype;
  const { fetch } = globalThis;
  Socket.prototype.connect = function refuse() { opened.push("socket"); throw new Error("no network in this test"); } as typeof connect;
  globalThis.fetch = (() => { opened.push("fetch"); throw new Error("no network in this test"); }) as typeof fetch;
  try {
    await w.run("database", "add", "clients", ...CLIENTS);
    await w.run("database", "add", "clients", "--id", CLIENTS_ID);
    await w.connect("clients", "source", { map: CLIENTS_MAP });
    for (const word of ["list", "show", "known", "ignore"]) assert.equal((await w.run("database", word, ...(word === "list" ? [] : ["clients"]))).code, 0, word);
    assert.equal((await w.run("index")).code, 0);
  } finally {
    Socket.prototype.connect = connect;
    globalThis.fetch = fetch;
  }
  assert.deepEqual(opened, []);

  const root = join(import.meta.dirname, "..", "src");
  const network = /["'](?:node:)?(?:http|https|http2|net|tls|dns|dgram|undici)(?:\/[a-z]+)?["']|\bfetch\(|\bnew (?:WebSocket|EventSource)\b/;
  const files = (await readdir(root, { recursive: true })).filter((file) => file.endsWith(".ts"));
  assert.ok(files.length > 100);
  for (const file of files) assert.doesNotMatch(await readFile(join(root, file), "utf8"), network, file);
});
