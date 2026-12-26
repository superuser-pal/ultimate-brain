import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { resolveBrainDirectory } from "../src/lib/brain-path.ts";
import { titlesFor } from "../src/mcp/titles.ts";
import { TOOLS } from "../src/mcp/tools.ts";
import { desktopTexts, TOOLS_FOR_A_SPANISH_READER } from "../src/text/desktop.ts";
import { desktopWorld, startServer, turnSwitch } from "./mcp-world.ts";

const { en, es } = desktopTexts.all;

async function speak(dir: string, language: string): Promise<void> {
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  await writeFile(path, JSON.stringify({ ...config, settings: { ...config.settings, language } }));
}

test("the titles are the contract's, in both languages and in the list's order (§5.54.2)", async () => {
  const contract = await readFile(join(import.meta.dirname, "..", "spec/cli/mcp.md"), "utf8");
  const table = contract.split("**The titles**")[1]!.split("**The server's instructions**")[0]!;
  const rows = [...table.matchAll(/^\| `([a-z_]+)` \| ([^|]+) \| ([^|]+) \|$/gm)].map(([, name, english, spanish]) => [name, english, spanish]);
  assert.deepEqual(rows, TOOLS.map(({ name }) => [name, en.titles[name], es.titles[name]]));
});

test("a Spanish brain changes the titles of the tool list and nothing else, also with the switch off", async (context) => {
  const { dir, home } = await desktopWorld(context);
  const client = startServer(context, dir, home);
  const list = async () => (await client.request("tools/list")).result.tools as { name: keyof typeof en.titles; title: string; annotations: object }[];
  const english = await list();
  assert.deepEqual(english.map(({ title }) => title), Object.values(en.titles));

  await turnSwitch(dir, "off");
  await speak(dir, "es");
  const spanish = await list();
  assert.deepEqual(spanish, english.map((tool) => ({ ...tool, title: es.titles[tool.name], annotations: { ...tool.annotations, title: es.titles[tool.name] } })));

  await speak(dir, "en");
  assert.equal(JSON.stringify(await list()), JSON.stringify(english));
});

async function homeWithSpanishBrain(context: TestContext): Promise<void> {
  const { dir } = await desktopWorld(context);
  await speak(dir, "es");
  assert.deepEqual(await titlesFor(dir), es.titles);
  const home = await mkdtemp(join(tmpdir(), "spanish-home-"));
  const before = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  context.after(async () => {
    for (const [name, value] of Object.entries(before)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
    await rm(home, { recursive: true, force: true });
  });
  await mkdir(join(home, ".config", "ultimate-brain"), { recursive: true });
  await writeFile(join(home, ".config", "ultimate-brain", "config.json"), JSON.stringify({ brain: dir }));
  Object.assign(process.env, { HOME: home, USERPROFILE: home });
  assert.equal(await resolveBrainDirectory({ env: {} }), await realpath(dir));
}

test("with no folder, or one that isn't a brain, the titles are English and the list still comes, also where a Spanish brain is configured", async (context) => {
  await homeWithSpanishBrain(context);
  const empty = await mkdtemp(join(tmpdir(), "no-brain-"));
  context.after(() => rm(empty, { recursive: true, force: true }));
  for (const folder of ["", "relative", empty, join(empty, "missing")]) assert.deepEqual(await titlesFor(folder), en.titles, folder);
  await writeFile(join(empty, "brain.json"), "{ not json");
  assert.deepEqual(await titlesFor(empty), en.titles);
});

test("what a Spanish reader is told of each tool names no tool, argument or English word of the agent's", () => {
  for (const { name } of TOOLS) assert.doesNotMatch(TOOLS_FOR_A_SPANISH_READER[name], /[a-z]_[a-z]|\b(?:note|call|user|brain)\b/i, name);
});
