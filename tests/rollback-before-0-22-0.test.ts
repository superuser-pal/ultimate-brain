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
const SCHEMA_0_21_0 = join(import.meta.dirname, "fixtures", "brain-0.21.0.schema.json");
const BINDING = { projects: { key_facts: "prop-synthetic-key-facts" }, tasks: { status: "prop-synthetic-status" } };

const validator0210 = async () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  return ajv.compile(JSON.parse(await readFile(SCHEMA_0_21_0, "utf8")));
};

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

test("the vendored schema is the published 0.21.0 one, which refuses each 0.22.0 Notion setting and accepts a brain without them", async (context) => {
  const tagged = await exec("git", ["show", "v0.21.0:spec/schemas/brain.schema.json"], { cwd: join(import.meta.dirname, "..") }).catch(() => null);
  if (tagged === null) context.diagnostic("the v0.21.0 tag isn't in this clone: the byte comparison is skipped");
  else assert.equal(await readFile(SCHEMA_0_21_0, "utf8"), tagged.stdout);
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
