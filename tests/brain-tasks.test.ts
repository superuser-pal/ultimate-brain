import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { brain, fixtureCopy } from "./helpers.ts";

const NOW = "2026-12-10T09:00:00Z";
const MEETING = "mtg-8c4n2p7w";

let counter = 0;
async function run(dir: string, args: string[], input: unknown) {
  const path = join(dir, "..", `brain-tasks-${counter += 1}.json`);
  await writeFile(path, JSON.stringify(input));
  return brain(["sync", "tasks", ...args, "--input", path, "--brain", dir, "--now", NOW, "--json"]);
}

async function mapAgent(dir: string, name: string): Promise<void> {
  const value = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  value.notion.tasks.properties.agent = name;
  await writeFile(join(dir, "brain.json"), JSON.stringify(value, null, 2));
}

test("sync tasks --direct sends Agent Brain on a task for the brain, and nothing on the user's own", async (context) => {
  const dir = await fixtureCopy(context);
  await mapAgent(dir, "Agent");
  const result = await run(dir, ["--direct"], { items: [{ title: "Prep the kickoff brief", due: "2026-12-11", agent: "brain" }, { title: "Call Sam" }] });
  assert.equal(result.code, 0, result.stdout + result.stderr);
  const [forBrain, yours] = result.json.data.items;
  assert.deepEqual(forBrain.properties.Agent, { type: "select", value: "Brain" });
  assert.deepEqual(forBrain.properties.Status, { type: "select", value: "To Do" });
  assert.equal(yours.properties.Agent, undefined);
});

test("sync tasks refuses agent unmapped, with another value, beside waiting_on, and on any form but --direct", async (context) => {
  const dir = await fixtureCopy(context);
  const refused = async (args: string[], item: Record<string, unknown>) => {
    const result = await run(dir, args, { items: [item] });
    return [result.json.error?.code, result.json.error?.details?.[0]?.pointer];
  };
  const INVALID = ["INPUT_INVALID", "/items/0/agent"];
  const item = { title: "Prep the kickoff brief", agent: "brain" };
  assert.deepEqual(await refused(["--direct"], item), INVALID, "unmapped: tasks for the brain are off");
  await mapAgent(dir, "");
  assert.deepEqual(await refused(["--direct"], item), INVALID, "mapped to nothing");
  await mapAgent(dir, "Agent");
  assert.deepEqual(await refused(["--direct"], { ...item, agent: "Brain" }), INVALID, "only the value brain");
  assert.deepEqual(await refused(["--direct"], { ...item, agent: true }), INVALID);
  assert.deepEqual(await refused(["--direct"], { ...item, status: "waiting_on", owner: "Sam" }), INVALID, "never a Waiting On task");
  assert.deepEqual(await refused(["--meeting", MEETING], item), INVALID);
  const question = await refused(["--question", "que-8n3v5x1d"], { agent: "brain" });
  assert.deepEqual(question, INVALID);
});
