import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { Ajv2020 } from "ajv/dist/2020.js";

import { styleLines } from "../src/lib/style.ts";
import { brain, initCopy } from "./helpers.ts";

const exec = promisify(execFile);
const NOW = "2026-12-24T10:00:00Z";
const ROOT = join(import.meta.dirname, "..");
const PREVIOUS_SCHEMA = join(import.meta.dirname, "fixtures", "brain-0.23.0.schema.json");
const AREAS = "2c4e6a80-1b3d-4f50-9a7c-8e6d4b2a0f13";

async function freshBrain(context: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "brain-language-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const target = join(root, "brain");
  assert.equal((await initCopy(target, { now: NOW })).code, 0);
  const cli = (...args: string[]) => brain([...args, "--brain", target, "--now", NOW, "--json"], root);
  const file = (name: string) => readFile(join(target, name), "utf8");
  const config = async () => JSON.parse(await file("brain.json"));
  const save = (value: unknown) => writeFile(join(target, "brain.json"), `${JSON.stringify(value, null, 2)}\n`);
  const plainStatus = async () => (await brain(["status", "--brain", target, "--now", NOW], root)).stdout;
  return { root, target, cli, file, config, save, plainStatus };
}

async function contractLine(): Promise<string> {
  const spec = await readFile(join(ROOT, "spec/language.md"), "utf8");
  return /^> (Answer in Spanish.*)$/m.exec(spec)![1]!;
}

test("a new brain has neither key, and upgrade adds none", async (context) => {
  const { cli, config } = await freshBrain(context);
  const has = async () => { const now = await config(); return [Object.hasOwn(now.settings ?? {}, "language"), Object.hasOwn(now.notion, "language")]; };
  assert.deepEqual(await has(), [false, false]);
  await cli("upgrade");
  assert.deepEqual(await has(), [false, false]);
});

test("the setting changes the agent's line at once, and unsetting it leaves AGENTS.md byte for byte", async (context) => {
  const { cli, file } = await freshBrain(context);
  const [agents, before] = [await file("AGENTS.md"), await file("brain.json")];
  const set = await cli("config", "set", "settings.language", '"es"');
  assert.equal(set.code, 0, set.stdout);
  assert.deepEqual(set.json.data, { path: "settings.language", previous: null, value: "es", files: [{ path: "AGENTS.md", action: "created" }] });
  const spanish = await file("AGENTS.md");
  assert.ok(spanish.includes(`\n- ${await contractLine()}\n`));
  assert.match(spanish, /from `settings\.style` and `settings\.language` in `brain\.json`/);
  const unset = await cli("config", "unset", "settings.language");
  assert.deepEqual(unset.json.data, { path: "settings.language", previous: "es", files: [{ path: "AGENTS.md", action: "removed" }] });
  assert.equal(await file("AGENTS.md"), agents);
  assert.deepEqual(JSON.parse(await file("brain.json")).notion, JSON.parse(before).notion);
});

test("an explicit English setting changes no byte of AGENTS.md", async (context) => {
  const { cli, file } = await freshBrain(context);
  const agents = await file("AGENTS.md");
  assert.equal((await cli("config", "set", "settings.language", '"en"')).code, 0);
  assert.equal(await file("AGENTS.md"), agents);
});

test("the next command speaks the language of the setting, with no other step", async (context) => {
  const { cli, plainStatus } = await freshBrain(context);
  const english = /Setup: \d+ of \d+ done · next: .* · say "set up my brain"/;
  assert.match(await plainStatus(), english);
  await cli("config", "set", "settings.language", '"es"');
  const spanish = await plainStatus();
  assert.match(spanish, /Configuración: \d+ de \d+ pasos · siguiente: .* · di «configura mi cerebro»/);
  assert.doesNotMatch(spanish, /Setup:/);
  await cli("config", "unset", "settings.language");
  assert.match(await plainStatus(), english);
});

test("a linked repository gets the line with its next link, and loses it the same way", async (context) => {
  const { cli, root } = await freshBrain(context);
  const repo = join(root, "acme-api");
  await exec("git", ["init", "-q", repo]);
  const block = async () => {
    const linked = await cli("link", repo);
    assert.equal(linked.code, 0, linked.stdout);
    return readFile(join(repo, "AGENTS.md"), "utf8");
  };
  const english = await block();
  await cli("config", "set", "settings.language", '"es"');
  const spanish = await block();
  assert.ok(spanish.includes(`from the brain's \`settings.style\` and \`settings.language\`. It shapes`));
  assert.ok(spanish.includes(`\n- ${await contractLine()}\n`));
  await readFile(join(repo, ".agents/skills/brain-query/references/words-es.md"), "utf8");
  await cli("config", "unset", "settings.language");
  assert.equal(await block(), english);
});

test("only en and es are languages", async (context) => {
  const { cli, file } = await freshBrain(context);
  const before = await file("brain.json");
  for (const path of ["settings.language", "notion.language"]) {
    for (const value of ['"fr"', '"Español"', "null", '""']) assert.equal((await cli("config", "set", path, value)).json.error.code, "INPUT_INVALID", `${path} ${value}`);
  }
  assert.equal(await file("brain.json"), before);
});

test("notion.language is set before the database ids and refused after them, by any path", async (context) => {
  const { cli, file, config } = await freshBrain(context);
  assert.equal((await cli("config", "set", "notion.language", '"es"')).code, 0);
  assert.equal((await cli("config", "set", "notion.databases.areas", JSON.stringify(AREAS))).code, 0);
  const connected = await file("brain.json");
  const notion = (await config()).notion;
  const { language: _spanish, ...english } = notion;
  for (const args of [["set", "notion.language", '"en"'], ["unset", "notion.language"], ["set", "notion", JSON.stringify(english)], ["set", "notion", JSON.stringify({ ...english, databases: {} })]]) {
    const refused = await cli("config", ...args);
    assert.equal(refused.json.error?.code, "INPUT_INVALID", args.join(" "));
    assert.match(refused.json.error.message, /space is connected/);
  }
  assert.equal(await file("brain.json"), connected);
  assert.equal((await cli("config", "set", "notion.language", '"es"')).code, 0);
  assert.equal((await cli("config", "unset", "notion.databases.areas")).code, 0);
  assert.equal((await cli("config", "unset", "notion.language")).code, 0);
});

test("a connected space with no key is English: it can't become Spanish, and an explicit en can come and go", async (context) => {
  const { cli } = await freshBrain(context);
  await cli("config", "set", "notion.databases.areas", JSON.stringify(AREAS));
  assert.equal((await cli("config", "set", "notion.language", '"es"')).json.error.code, "INPUT_INVALID");
  assert.equal((await cli("config", "set", "notion.language", '"en"')).code, 0);
  assert.equal((await cli("config", "unset", "notion.language")).code, 0);
});

test("the vendored 0.23.0 schema is the published one", async (context) => {
  const tagged = await exec("git", ["show", "v0.23.0:spec/schemas/brain.schema.json"], { cwd: ROOT }).catch(() => null);
  if (tagged === null) context.diagnostic("the v0.23.0 tag isn't in this clone: the byte comparison is skipped");
  else assert.equal(await readFile(PREVIOUS_SCHEMA, "utf8"), tagged.stdout);
});

test("going back before 0.24.0: 0.23.0's schema refuses the keys and accepts the brain after the steps of skills-delivery.md §8.3", async (context) => {
  const { cli, file, config } = await freshBrain(context);
  const valid = new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(await readFile(PREVIOUS_SCHEMA, "utf8")));
  await cli("config", "set", "settings.style", '{ "preset": "simple" }');
  await cli("config", "set", "notion.databases.areas", JSON.stringify(AREAS));
  const [before, agents] = [await config(), await file("AGENTS.md")];
  assert.ok(valid(before), JSON.stringify(valid.errors));
  await cli("config", "set", "settings.language", '"es"');
  assert.equal(valid(await config()), false);
  await cli("config", "set", "notion.language", '"en"');
  const section = /^### 8\.3 [\s\S]*?(?=^## )/m.exec(await readFile(join(ROOT, "spec/skills-delivery.md"), "utf8"))![0];
  for (const [, command] of section.matchAll(/^\d\. `brain (config unset [a-z.]+)`/gm)) assert.equal((await cli(...command!.split(" "))).code, 0, command);
  assert.ok(valid(await config()), JSON.stringify(valid.errors));
  assert.deepEqual(await config(), before);
  assert.equal(await file("AGENTS.md"), agents);
});

test("the line for the agent is the contract's, first of the style lines, and an invalid setting speaks English", async () => {
  const line = await contractLine();
  assert.deepEqual(styleLines({ settings: { language: "es" } }), [line]);
  assert.equal(styleLines({ settings: { language: "es", style: { preset: "simple" } } })[0], line);
  for (const settings of [undefined, null, "es", {}, { language: "en" }, { language: "fr" }, { language: 3 }]) assert.deepEqual(styleLines({ settings }), []);
});
