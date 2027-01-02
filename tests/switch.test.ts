import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { BrainError } from "../src/lib/errors.ts";
import { requireSwitch } from "../src/lib/switches.ts";
import { brain, initCopy } from "./helpers.ts";

const NOW = "2026-12-07T10:00:00Z";

async function freshBrain(context: TestContext): Promise<{ root: string; target: string }> {
  const root = await mkdtemp(join(tmpdir(), "brain-switch-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const target = join(root, "brain");
  assert.equal((await initCopy(target, { now: NOW })).code, 0);
  return { root, target };
}

const entry = (name: string, extra: Record<string, unknown> = {}) => ({ name, title: name, app: "notion", id: "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3", area: "area-2m7c4h8n", purpose: "What it is for", write: "no", state: "reference", map: { title: { name: "Name", id: "title" } }, ...extra });

async function register(target: string, ...databases: Array<Record<string, unknown>>): Promise<void> {
  const path = join(target, "brain.json");
  await writeFile(path, `${JSON.stringify({ ...JSON.parse(await readFile(path, "utf8")), databases }, null, 2)}\n`);
}

const SWITCHES: Array<[string, string]> = [
  ["gmail", "Gmail"],
  ["drive", "Google Drive"],
  ["slack", "Slack"],
  ["teams", "Microsoft Teams"],
  ["calendar", "Google Calendar"],
  ["database:clients", "the connected database clients"],
];

test("a new brain lists every switch off (cli.md §5.44)", async (context) => {
  const { root, target } = await freshBrain(context);
  const run = await brain(["switch", "--brain", target, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.switches, [
    { name: "gmail", label: "Gmail", state: "off" },
    { name: "drive", label: "Google Drive", state: "off" },
    { name: "slack", label: "Slack", state: "off" },
    { name: "teams", label: "Microsoft Teams", state: "off" },
    { name: "calendar", label: "Google Calendar", state: "off" },
  ]);
  assert.equal((await brain(["switch", "--brain", target], root)).stdout, "off Gmail\noff Google Drive\noff Slack\noff Microsoft Teams\noff Google Calendar\n");
  await brain(["switch", "on", "gmail", "--brain", target, "--json"], root);
  assert.equal((await brain(["switch", "--brain", target], root)).stdout, "on Gmail\noff Google Drive\noff Slack\noff Microsoft Teams\noff Google Calendar\n");
});

for (const [name, label] of SWITCHES) {
  test(`switch check refuses ${name} while it is off, naming it and where to turn it on`, async (context) => {
    const { root, target } = await freshBrain(context);
    await register(target, entry("clients"));
    const refused = await brain(["switch", "check", name, "--brain", target, "--json"], root);
    assert.equal(refused.code, 4, refused.stdout);
    assert.equal(refused.json.error.code, "SWITCH_OFF");
    const sentence = label.charAt(0).toUpperCase() + label.slice(1);
    assert.equal(refused.json.error.message, `${sentence} is switched off, so nothing is read from it or sent to it. To switch it on, say "switch on ${label}" in your agent session, or run: brain switch on ${name}`);
    assert.deepEqual(refused.json.error.details, { switch: name, label, turn_on: `brain switch on ${name}` });

    const on = await brain(["switch", "on", name, "--brain", target, "--json"], root);
    assert.equal(on.code, 0, on.stdout);
    assert.deepEqual(on.json.data, { name, label, state: "on", changed: true });
    assert.equal(JSON.parse(await readFile(join(target, "brain.json"), "utf8")).settings.switches[name], "on");
    const passed = await brain(["switch", "check", name, "--brain", target, "--json"], root);
    assert.equal(passed.code, 0, passed.stdout);
    assert.deepEqual(passed.json.data, { name, label, state: "on" });

    const off = await brain(["switch", "off", name, "--brain", target, "--json"], root);
    assert.deepEqual(off.json.data, { name, label, state: "off", changed: true });
    assert.equal((await brain(["switch", "check", name, "--brain", target, "--json"], root)).json.error.code, "SWITCH_OFF");
  });
}

test("switching to the state it has changes nothing, and a database switch is listed once set", async (context) => {
  const { root, target } = await freshBrain(context);
  const before = await readFile(join(target, "brain.json"), "utf8");
  assert.deepEqual((await brain(["switch", "off", "slack", "--brain", target, "--json"], root)).json.data, { name: "slack", label: "Slack", state: "off", changed: false });
  assert.equal(await readFile(join(target, "brain.json"), "utf8"), before);
  await brain(["switch", "on", "database:clients", "--brain", target, "--json"], root);
  assert.equal((await brain(["switch", "on", "database:clients", "--brain", target, "--json"], root)).json.data.changed, false);
  const list = await brain(["switch", "--brain", target, "--json"], root);
  assert.deepEqual(list.json.data.switches.at(-1), { name: "database:clients", label: "the connected database clients", state: "on" });
});

test("an unknown switch is a usage error, and a bad brain.json value is refused by its schema", async (context) => {
  const { root, target } = await freshBrain(context);
  for (const args of [["switch", "on", "outlook"], ["switch", "on", "database:Clients"], ["switch", "check", "database:"], ["switch", "check", "tasks"], ["switch", "check"]]) {
    const run = await brain([...args, "--brain", target, "--json"], root);
    assert.equal(run.code, 2, `${args.join(" ")}: ${run.stdout}`);
    assert.equal(run.json.error.code, "USAGE");
  }
  const config = JSON.parse(await readFile(join(target, "brain.json"), "utf8"));
  config.settings = { ...config.settings, switches: { gmail: "yes" } };
  await writeFile(join(target, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const lint = await brain(["lint", "--brain", target, "--json"], root);
  assert.ok(lint.json.data.issues.some((issue: { rule: string }) => issue.rule === "brain-config"), lint.stdout);
  assert.equal((await brain(["switch", "check", "gmail", "--brain", target, "--json"], root)).json.error.code, "SWITCH_OFF");
});

test("config set and unset refuse a change to settings.switches, and leave other settings alone (cli.md §5.3)", async (context) => {
  const { root, target } = await freshBrain(context);
  const path = join(target, "brain.json");
  for (const args of [["config", "set", "settings.switches.gmail", '"on"'], ["config", "set", "settings.switches", '{"slack":"on"}'], ["config", "set", "settings", '{"switches":{"drive":"on"}}']]) {
    const before = await readFile(path, "utf8");
    const run = await brain([...args, "--brain", target, "--json"], root);
    assert.equal(run.code, 4, `${args.join(" ")}: ${run.stdout}`);
    assert.equal(run.json.error.code, "INPUT_INVALID");
    assert.match(run.json.error.message, /written only by brain switch on and off/);
    assert.equal(await readFile(path, "utf8"), before);
  }
  await brain(["switch", "on", "gmail", "--brain", target, "--json"], root);
  const unset = await brain(["config", "unset", "settings.switches.gmail", "--brain", target, "--json"], root);
  assert.equal(unset.json.error.code, "INPUT_INVALID");
  assert.equal((await brain(["switch", "check", "gmail", "--brain", target, "--json"], root)).code, 0);
  const other = await brain(["config", "set", "settings.publish", '"auto"', "--brain", target, "--json"], root);
  assert.equal(other.code, 0, other.stdout);
  assert.equal(JSON.parse(await readFile(path, "utf8")).settings.switches.gmail, "on");
});

const OWN: Array<[string, string, string]> = [
  ["notion", "notion", "Notion"],
  ["Notion", "notion", "Notion"],
  ["database:tasks", "database:tasks", "Tasks"],
  ["database:Tasks", "database:tasks", "Tasks"],
  ["database:TAREAS", "database:tasks", "Tasks"],
  ["database:Inbox", "database:inbox", "Inbox"],
  ["database:documents", "database:documents", "Documents"],
  ["database:key_results", "database:key_results", "Key results"],
  ["database:Key Results", "database:key_results", "Key results"],
];

test("Notion and the brain's own databases have no switch: check passes, and on and off store nothing", async (context) => {
  const { root, target } = await freshBrain(context);
  await register(target, entry("clients"));
  const before = await readFile(join(target, "brain.json"), "utf8");
  for (const [given, name, label] of OWN) for (const word of ["check", "on", "off"]) {
    const run = await brain(["switch", word, given, "--brain", target, "--json"], root);
    assert.equal(run.code, 0, `${word} ${given}: ${run.stdout}`);
    const { says, label: shown, ...rest } = run.json.data;
    assert.equal(shown.toLowerCase(), label.toLowerCase());
    assert.deepEqual(rest, { name, state: "no_switch", ...(word === "check" ? {} : { changed: false }) });
    assert.match(says, /has no switch: .*Nothing is switched off here\.$/);
  }
  assert.equal(await readFile(join(target, "brain.json"), "utf8"), before);
});

test("a connected database named or titled like one of the brain's own keeps its switch, in any case of letters", async (context) => {
  for (const database of [entry("tasks"), entry("tasks", { state: "known", map: undefined }), entry("old-list", { title: "Tasks" }), entry("tasks", { state: "ignored" })]) {
    const { root, target } = await freshBrain(context);
    await register(target, database);
    const name = `database:${database.name}`;
    for (const given of ["database:tasks", "database:Tasks", "database:TASKS"]) {
      const refused = await brain(["switch", "check", given, "--brain", target, "--json"], root);
      assert.equal(refused.code, 4, refused.stdout);
      assert.equal(refused.json.error.code, "SWITCH_OFF", given);
      assert.equal(refused.json.error.details.switch, name);
    }
    assert.equal((await brain(["switch", "check", "database:inbox", "--brain", target, "--json"], root)).json.data.state, "no_switch");
    if (database.state === "ignored") continue;
    assert.equal((await brain(["switch", "on", name, "--brain", target, "--json"], root)).json.data.changed, true);
    assert.equal((await brain(["switch", "check", "database:Tasks", "--brain", target, "--json"], root)).json.data.state, "on");
  }
});

test("a name that no database has is said to be none, with those that are connected, and never to be switched off", async (context) => {
  const { root, target } = await freshBrain(context);
  const check = () => brain(["switch", "check", "database:Suppliers", "--brain", target, "--json"], root);
  const alone = await check();
  assert.equal(alone.code, 4, alone.stdout);
  assert.deepEqual(alone.json.error, { code: "DATABASE_NOT_FOUND", message: "No connected database is called Suppliers, so nothing is read from it or sent to it. No database is connected.", details: { name: "Suppliers", state: null, connected: [] } });
  await register(target, entry("clients"), entry("books", { state: "source" }), entry("known-only", { state: "known" }));
  const { message, details } = (await check()).json.error;
  assert.deepEqual(details.connected, ["clients", "books"]);
  assert.match(message, /Connected: clients, books\.$/);
  assert.doesNotMatch(message, /switched off/);
  await brain(["switch", "on", "database:suppliers", "--brain", target, "--json"], root);
  assert.equal((await check()).json.error.code, "DATABASE_NOT_FOUND", "a switch left on opens nothing");
});

test("requireSwitch is the same check in code", () => {
  assert.throws(() => requireSwitch({ settings: {} }, "gmail"), (error: unknown) => error instanceof BrainError && error.code === "SWITCH_OFF");
  assert.doesNotThrow(() => requireSwitch({ settings: { switches: { gmail: "on" } } }, "gmail"));
  assert.throws(() => requireSwitch({}, "outlook"), (error: unknown) => error instanceof BrainError && error.code === "USAGE");
  const code = (wanted: string) => (error: unknown) => error instanceof BrainError && error.code === wanted;
  assert.throws(() => requireSwitch({ databases: [entry("clients")] }, "database:clients"), code("SWITCH_OFF"));
  for (const name of ["database:tasks", "database:suppliers"]) assert.throws(() => requireSwitch({ databases: [entry("clients")] }, name), code("DATABASE_NOT_FOUND"), name);
  assert.throws(() => requireSwitch({}, "notion"), code("USAGE"));
});
