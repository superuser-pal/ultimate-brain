import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { Ajv2020 } from "ajv/dist/2020.js";

import { styleLines } from "../src/lib/style.ts";
import { brain, fixtureCopy, initCopy } from "./helpers.ts";
import { emptyReplies } from "./pull-fixture.ts";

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

const goingBack = async () => /^### 8\.3 [\s\S]*?(?=^## )/m.exec(await readFile(join(ROOT, "spec/skills-delivery.md"), "utf8"))![0];
const previousSchema = async () => new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(await readFile(PREVIOUS_SCHEMA, "utf8")));

test("going back before 0.24.0: the steps of skills-delivery.md §8.3, in their order, leave a brain 0.23.0 reads, with its English commit hook", async (context) => {
  const { target, cli, file, config } = await freshBrain(context);
  const valid = await previousSchema();
  await exec("git", ["init", "-q"], { cwd: target });
  await exec("git", ["config", "user.name", "Test"], { cwd: target });
  await exec("git", ["config", "user.email", "test@example.com"], { cwd: target });
  await cli("config", "set", "settings.style", '{ "preset": "simple" }');
  await cli("config", "set", "notion.databases.areas", JSON.stringify(AREAS));
  await exec("git", ["add", "-A"], { cwd: target });
  await exec("git", ["commit", "-qm", "before"], { cwd: target });
  const upgraded = await cli("upgrade");
  assert.equal(upgraded.code, 0, upgraded.stdout);
  const HOOK = ".git/hooks/pre-commit";
  const [before, agents, hook] = [await config(), await file("AGENTS.md"), await file(HOOK)];
  assert.ok(valid(before), JSON.stringify(valid.errors));
  await cli("config", "set", "settings.language", '"es"');
  await cli("config", "set", "notion.language", '"en"');
  assert.equal((await cli("upgrade")).code, 0);
  assert.equal(valid(await config()), false);
  const steps = [...(await goingBack()).matchAll(/^\d\. `brain ([a-z. ]+)`/gm)].map(([, command]) => command!);
  assert.deepEqual(steps, ["config unset settings.language", "config unset notion.language", "upgrade"]);
  for (const command of steps) { const run = await cli(...command.split(" ")); assert.equal(run.code, 0, `${command}: ${run.stdout}`); }
  assert.ok(valid(await config()), JSON.stringify(valid.errors));
  assert.deepEqual(await config(), before);
  assert.equal(await file("AGENTS.md"), agents);
  assert.equal(await file(HOOK), hook);
});

test("a Spanish space goes back only without Notion: its language is refused while it is connected, and the commands of §8.3 leave a brain 0.23.0 reads", async (context) => {
  const { cli, config, save, target } = await freshBrain(context);
  const valid = await previousSchema();
  const original = await config();
  const connected = { ...original, notion: { ...original.notion, language: "es", databases: { ...original.notion.databases, areas: AREAS }, tasks: { ...original.notion.tasks, database: AREAS.replace("2c", "3c") } } };
  await save(connected);
  const refused = await cli("config", "unset", "notion.language");
  assert.equal(refused.json.error.code, "INPUT_INVALID");
  assert.deepEqual(await config(), connected);
  assert.equal(valid(connected), false);
  const way = (await goingBack()).split("\n").find((line) => line.startsWith("**The one way back"))!;
  const commands = [...way.matchAll(/`brain (config (?:set|unset) [^`]+)`/g)].map(([, command]) => command!.replaceAll("'", "").split(" "));
  assert.equal(commands.length, 3);
  for (const command of commands) { const run = await cli(...command); assert.equal(run.code, 0, run.stdout); }
  const alone = await config();
  assert.ok(valid(alone), JSON.stringify(valid.errors));
  assert.deepEqual(alone, { ...original, notion: { ...original.notion, databases: {}, tasks: { ...original.notion.tasks, database: "" } } });
  const status = await cli("status");
  assert.deepEqual([status.code, status.json.data.notion.configured, status.json.data.notion.tasks_database], [0, [], false]);
  await writeFile(join(target, "brain.json"), JSON.stringify(connected));
  assert.equal((await cli("status")).code, 0);
});

test("with no key a Spanish space is read as an English one, as an older version reads it: no row is Ready, no edit is compared, and nothing says so", async (context) => {
  const PEOPLE = "a1000000-0000-4000-8000-000000000006";
  const INBOX = "a1000000-0000-4000-8000-00000000000c";
  const text = (type: string, value: string) => ({ type, [type]: value === "" ? [] : [{ type: "text", text: { content: value }, plain_text: value }] });
  const select = (name: string) => ({ type: "select", select: { id: "x", name } });
  const page = (database: string, id: string, properties: object) => ({ object: "page", id, created_time: NOW, last_edited_time: NOW, parent: { type: "database_id", database_id: database }, properties });
  const NAMES = { en: ["Name", "Email", "Brain ID", "Brain Status", "Ready", "Kind", "Note"], es: ["Nombre", "Correo", "ID del cerebro", "Estado del cerebro", "Listo", "Tipo", "Nota"] } as const;
  const read = async (each: keyof typeof NAMES) => {
    const [name, email, id, status, ready, kind, note] = NAMES[each];
    const dir = await fixtureCopy(context);
    const file = join(dir, "brain.json");
    const config = JSON.parse(await readFile(file, "utf8"));
    config.notion.databases.inbox = INBOX;
    await writeFile(file, JSON.stringify(config));
    const replies = join(dir, "..", "replies");
    await mkdir(replies);
    const reply = (database: string, results: unknown[]) => writeFile(join(replies, `${database}.1.json`), JSON.stringify({ object: "list", results, has_more: false, next_cursor: null }));
    await reply("people", [
      page(PEOPLE, "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d", { [name]: text("title", "Maria López"), [email]: { type: "email", email: "maria@globex.example" }, [id]: text("rich_text", "per-3h8w2n6c") }),
      page(PEOPLE, "c1000000-0000-4000-8000-000000000009", { [name]: text("title", "Nina Novak"), [id]: text("rich_text", "") }),
    ]);
    await reply("inbox", [page(INBOX, "c3000000-0000-4000-8000-000000000001", { [name]: text("title", "Budget idea"), [id]: text("rich_text", ""), [status]: select(ready), [kind]: select(note) })]);
    const output = join(dir, "..", "snapshot.json");
    const empty = await emptyReplies(dir, join(dir, "..", "empty"), NOW, ["people", "inbox"]);
    const snapshot = await brain(["sync", "snapshot", "--brain", dir, "--now", NOW, "--input", replies, "--input", empty, "--output", output, "--json"]);
    const plan = await brain(["sync", "plan", "--brain", dir, "--now", NOW, "--input", output, "--json"]);
    assert.deepEqual([snapshot.code, snapshot.json.warnings, plan.code], [0, [], 0], snapshot.stdout + plan.stdout);
    const { create, updates, conflicts } = plan.json.data;
    return { ready: JSON.parse(await readFile(output, "utf8")).inputs.rows.length, made: create.map((entry: { title: string }) => entry.title), edited: updates.length, conflicts: conflicts.map((entry: { message: string }) => entry.message), warnings: plan.json.warnings };
  };
  assert.deepEqual(await read("en"), { ready: 1, made: ["Nina Novak"], edited: 1, conflicts: [], warnings: [] });
  assert.deepEqual(await read("es"), { ready: 0, made: [], edited: 0, conflicts: ["Name is required"], warnings: [] });
});

test("the line for the agent is the contract's, first of the style lines, and an invalid setting speaks English", async () => {
  const line = await contractLine();
  assert.deepEqual(styleLines({ settings: { language: "es" } }), [line]);
  assert.equal(styleLines({ settings: { language: "es", style: { preset: "simple" } } })[0], line);
  for (const settings of [undefined, null, "es", {}, { language: "en" }, { language: "fr" }, { language: 3 }]) assert.deepEqual(styleLines({ settings }), []);
});
