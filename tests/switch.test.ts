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

const SWITCHES: Array<[string, string]> = [
  ["gmail", "Gmail"],
  ["drive", "Google Drive"],
  ["slack", "Slack"],
  ["teams", "Microsoft Teams"],
  ["calendar", "Google Calendar"],
  ["claude-desktop", "Claude Desktop"],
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
    { name: "claude-desktop", label: "Claude Desktop", state: "off" },
  ]);
  assert.equal((await brain(["switch", "--brain", target], root)).stdout, "off Gmail\noff Google Drive\noff Slack\noff Microsoft Teams\noff Google Calendar\noff Claude Desktop\n");
  await brain(["switch", "on", "gmail", "--brain", target, "--json"], root);
  assert.equal((await brain(["switch", "--brain", target], root)).stdout, "on Gmail\noff Google Drive\noff Slack\noff Microsoft Teams\noff Google Calendar\noff Claude Desktop\n");
});

for (const [name, label] of SWITCHES) {
  test(`switch check refuses ${name} while it is off, naming it and where to turn it on`, async (context) => {
    const { root, target } = await freshBrain(context);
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
  for (const args of [["switch", "on", "outlook"], ["switch", "check", "database:Clients"], ["switch", "check"]]) {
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

test("requireSwitch is the same check in code", () => {
  assert.throws(() => requireSwitch({ settings: {} }, "gmail"), (error: unknown) => error instanceof BrainError && error.code === "SWITCH_OFF");
  assert.doesNotThrow(() => requireSwitch({ settings: { switches: { gmail: "on" } } }, "gmail"));
  assert.throws(() => requireSwitch({}, "outlook"), (error: unknown) => error instanceof BrainError && error.code === "USAGE");
});
