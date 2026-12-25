import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { Ajv2020 } from "ajv/dist/2020.js";

import { runCli } from "../src/cli.ts";
import { notionTokenItem, REFUSAL_PATH } from "../src/lib/notion-token.ts";
import { tokenItem, type SecureStore, type StoreItem } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const exec = promisify(execFile);
const NOW = "2026-12-20T09:00:00Z";
const NOTION_VALUE = `ntn_${"Synthetic7Rollback".repeat(3)}`;
const CLAUDE_VALUE = `sk-ant-oat01-${"Synthetic8Schedule".repeat(4)}`;
const schemaPath = (version: string) => join(import.meta.dirname, "fixtures", `brain-${version}.schema.json`);
const BINDING = { projects: { key_facts: "prop-synthetic-key-facts" }, tasks: { status: "prop-synthetic-status" } };

const NEWER_THAN_0_22_0 = ["notion.tasks.properties.agent", "settings.unattended.max_usd", "settings.schedule.catch_up.model", "settings.schedule.weekly_review.model", "settings.language", "notion.language", "notion.shared"];
const NEWER_THAN_0_21_0 = ["notion.token", "notion.properties", ...NEWER_THAN_0_22_0];

const validatorOf = async (version: string) => new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(await readFile(schemaPath(version), "utf8")));
const validator0210 = () => validatorOf("0.21.0");

interface Schema { $ref?: string; $defs?: Record<string, Schema>; properties?: Record<string, Schema>; anyOf?: Schema[]; oneOf?: Schema[]; allOf?: Schema[]; then?: Schema; else?: Schema; items?: Schema; additionalProperties?: Schema | boolean }

function keysOf(schema: Schema, root: Schema = schema, at = "", open: string[] = []): Set<string> {
  const keys = new Set<string>();
  const add = (part: Schema | undefined, path: string, trail = open) => { if (part) for (const key of keysOf(part, root, path, trail)) keys.add(key); };
  if (schema.$ref !== undefined && !open.includes(schema.$ref)) add(root.$defs![schema.$ref.replace("#/$defs/", "")]!, at, [...open, schema.$ref]);
  for (const [name, part] of Object.entries(schema.properties ?? {})) {
    const path = at === "" ? name : `${at}.${name}`;
    keys.add(path);
    add(part, path);
  }
  for (const part of [...(schema.anyOf ?? []), ...(schema.oneOf ?? []), ...(schema.allOf ?? []), schema.then, schema.else]) add(part, at);
  add(schema.items, `${at}[]`);
  if (typeof schema.additionalProperties === "object") add(schema.additionalProperties, `${at}.*`);
  return keys;
}

function memoryStore(): { store: SecureStore; items: Map<string, string>; key: (item: StoreItem) => string } {
  const items = new Map<string, string>();
  const key = (item: StoreItem) => `${item.service}/${item.account}`;
  const store: SecureStore = {
    available: true,
    async prompt() { throw new Error("no prompt in a rollback"); },
    async read(item) { return items.get(key(item)) ?? null; },
    async presence(item) { return items.has(key(item)) ? "saved" : "missing"; },
    async remove(item) {
      if (!items.has(key(item))) return { removed: false, message: "" };
      items.delete(key(item));
      return { removed: true, message: "" };
    },
  };
  return { store, items, key };
}

interface Case { name: string; token: boolean; properties: boolean }
const CASES: Case[] = [
  { name: "the token alone", token: true, properties: false },
  { name: "the binding alone", token: false, properties: true },
  { name: "both", token: true, properties: true },
  { name: "neither", token: false, properties: false },
];

async function brainFor(context: TestContext, which: Case) {
  const dir = await realpath(await fixtureCopy(context));
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.notion.template_version = "0033";
  config.settings = {
    style: { preset: "simple" },
    publish: "auto",
    schedule: { agent: "claude", model: "claude-opus-5-5", token: "claude-token", catch_up: { at: ["07:30"] }, weekly_review: "off" },
  };
  const prior = structuredClone(config);
  if (which.token) config.notion.token = "notion-token";
  if (which.properties) config.notion.properties = BINDING;
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const memory = memoryStore();
  memory.items.set(memory.key(tokenItem(dir)), CLAUDE_VALUE);
  if (which.token) {
    memory.items.set(memory.key(notionTokenItem(dir)), NOTION_VALUE);
    await mkdir(join(dir, "_runs"), { recursive: true });
    await writeFile(join(dir, REFUSAL_PATH), `${JSON.stringify({ refused: NOW, status: 401 })}\n`);
  }
  return { dir, prior, memory };
}

async function cli(dir: string, store: SecureStore, args: string[]) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli([...args, "--brain", dir, "--now", NOW, "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: (value) => err.push(String(value)) } },
    env: { PATH: process.env.PATH, UB_SCHEDULE_PLATFORM: "darwin" },
    secureStore: store,
  });
  return { code, json: JSON.parse(out.join("")), text: out.join("") + err.join("") };
}

const recover = async (dir: string, store: SecureStore) => [
  await cli(dir, store, ["notion", "token", "remove"]),
  await cli(dir, store, ["config", "unset", "notion.properties"]),
];

async function filesUnder(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile() && !join(entry.parentPath, entry.name).includes(`${join(root, ".git")}`)).map((entry) => join(entry.parentPath, entry.name));
}

for (const version of ["0.21.0", "0.22.0"]) {
  test(`the vendored ${version} schema is the published one`, async (context) => {
    const tagged = await exec("git", ["show", `v${version}:spec/schemas/brain.schema.json`], { cwd: join(import.meta.dirname, "..") }).catch(() => null);
    if (tagged === null) context.diagnostic(`the v${version} tag isn't in this clone: the byte comparison is skipped`);
    else assert.equal(await readFile(schemaPath(version), "utf8"), tagged.stdout);
  });
}

test("every key today's brain.json can hold that 0.22.0 or 0.21.0 refuses is named where going back is explained", async () => {
  const root = join(import.meta.dirname, "..");
  const read = (path: string) => readFile(join(root, path), "utf8");
  const today = keysOf(JSON.parse(await read("spec/schemas/brain.schema.json")));
  const newerThan = async (version: string) => { const known = keysOf(JSON.parse(await readFile(schemaPath(version), "utf8"))); return [...today].filter((key) => !known.has(key)).sort(); };
  assert.deepEqual(await newerThan("0.22.0"), [...NEWER_THAN_0_22_0].sort());
  assert.deepEqual(await newerThan("0.21.0"), [...NEWER_THAN_0_21_0].sort());
  const part = (text: string, heading: string) => { const from = text.indexOf(`\n${heading}`); assert.ok(from >= 0, heading); return text.slice(from, text.indexOf("\n##", from + heading.length)); };
  const releasing = await read("docs/releasing.md");
  for (const [where, text] of [["spec", part(await read("spec/skills-delivery.md"), "### 8.1 ")], ["setup", part(await read("docs/setup.md"), "### Settings to remove before going back")], ["releasing", releasing.slice(releasing.indexOf("**To roll back** an upgrade"))]] as const) {
    for (const key of NEWER_THAN_0_22_0) assert.ok(text.includes(`brain config unset ${key}`), `${where}: ${key}`);
    for (const command of ["brain notion token remove", "brain config unset notion.properties"]) assert.ok(text.includes(command), `${where}: ${command}`);
  }
});

test("0.21.0's schema refuses each 0.22.0 Notion setting and accepts a brain without them", async (context) => {
  const valid = await validator0210();
  for (const which of CASES) {
    const { dir } = await brainFor(context, which);
    const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
    assert.equal(valid(config), !which.token && !which.properties, which.name);
  }
});

for (const which of CASES) {
  test(`going back before 0.22.0 with ${which.name}: the recovered brain.json passes 0.21.0's schema, keeps every other setting and secret, and shows no secret`, async (context) => {
    const { dir, prior, memory } = await brainFor(context, which);
    const before = await readFile(join(dir, "brain.json"), "utf8");
    const [removed, unset] = await recover(dir, memory.store);
    assert.equal(removed!.code, 0, removed!.text);
    assert.equal(unset!.code, 0, unset!.text);
    assert.deepEqual(removed!.json.data, { name: "notion-token", removed: which.token });
    assert.deepEqual(unset!.json.data, { path: "notion.properties", previous: which.properties ? BINDING : null });

    const after = await readFile(join(dir, "brain.json"), "utf8");
    const recovered = JSON.parse(after);
    assert.ok((await validator0210())(recovered), "0.21.0's schema accepts the recovered brain.json");
    assert.deepEqual(recovered, prior);
    if (!which.token && !which.properties) assert.equal(after, before);

    assert.equal(memory.items.get(memory.key(tokenItem(dir))), CLAUDE_VALUE);
    assert.equal(memory.items.has(memory.key(notionTokenItem(dir))), false);
    await assert.rejects(readFile(join(dir, REFUSAL_PATH)), { code: "ENOENT" });

    for (const output of [removed!.text, unset!.text]) {
      assert.ok(!output.includes(NOTION_VALUE) && !output.includes(CLAUDE_VALUE));
    }
    for (const file of await filesUnder(dir)) {
      const text = await readFile(file, "utf8");
      assert.ok(!text.includes(NOTION_VALUE) && !text.includes(CLAUDE_VALUE), file);
    }

    const [again, againUnset] = await recover(dir, memory.store);
    assert.deepEqual(again!.json.data, { name: "notion-token", removed: false });
    assert.deepEqual(againUnset!.json.data, { path: "notion.properties", previous: null });
    assert.equal(await readFile(join(dir, "brain.json"), "utf8"), after);
  });
}

test("going back before 0.23.0: each of the settings added since is refused by 0.22.0's schema, and removing them keeps every other setting", async (context) => {
  const { dir, prior, memory } = await brainFor(context, { name: "both 0.22.0 settings", token: true, properties: true });
  const file = join(dir, "brain.json");
  const saved = JSON.parse(await readFile(file, "utf8"));
  const newer = structuredClone(saved);
  newer.notion.tasks.properties.agent = "Agent";
  newer.notion.language = "en";
  newer.notion.shared = false;
  newer.settings.language = "es";
  newer.settings.unattended = { max_inputs: 5, max_usd: 4 };
  newer.settings.schedule.catch_up.model = "claude-sonnet-5-5";
  newer.settings.schedule.weekly_review = { at: ["08:00"], days: ["mon"], model: "claude-opus-5-6" };
  await writeFile(file, `${JSON.stringify(newer, null, 2)}\n`);
  const valid = await validatorOf("0.22.0");
  for (const path of NEWER_THAN_0_22_0) {
    assert.equal(valid(JSON.parse(await readFile(file, "utf8"))), false, `before ${path}`);
    const unset = await cli(dir, memory.store, ["config", "unset", path]);
    assert.equal(unset.code, 0, unset.text);
    assert.notEqual(unset.json.data.previous, null, path);
  }
  const recovered = JSON.parse(await readFile(file, "utf8"));
  assert.ok(valid(recovered), JSON.stringify(valid.errors));
  assert.deepEqual(recovered, { ...saved, settings: { ...saved.settings, unattended: { max_inputs: 5 }, schedule: { ...saved.settings.schedule, weekly_review: { at: ["08:00"], days: ["mon"] } } } });
  await recover(dir, memory.store);
  const oldest = await readFile(file, "utf8");
  assert.ok((await validator0210())(JSON.parse(oldest)));
  assert.deepEqual(JSON.parse(oldest).notion, prior.notion);
  for (const path of NEWER_THAN_0_22_0) assert.deepEqual((await cli(dir, memory.store, ["config", "unset", path])).json.data, { path, previous: null });
});

test("a second computer, whose brain.json already lost the token's name, still has its own token deleted", async (context) => {
  const { dir, prior, memory } = await brainFor(context, { name: "a second computer", token: false, properties: false });
  memory.items.set(memory.key(notionTokenItem(dir)), NOTION_VALUE);
  const before = await readFile(join(dir, "brain.json"), "utf8");
  const removed = await cli(dir, memory.store, ["notion", "token", "remove"]);
  assert.deepEqual(removed.json.data, { name: "notion-token", removed: true });
  assert.equal(memory.items.has(memory.key(notionTokenItem(dir))), false);
  assert.equal(memory.items.get(memory.key(tokenItem(dir))), CLAUDE_VALUE);
  assert.equal(await readFile(join(dir, "brain.json"), "utf8"), before);
  assert.deepEqual(JSON.parse(before), prior);
});
