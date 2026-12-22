import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { runCli } from "../src/cli.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const scenario = scenarios().find((s) => s.id === "r-forget-pulled");

test("the forget scenario runs without a model, from 0.23.0", () => {
  assert.ok(scenario);
  assert.equal(scenario.run, "none");
  assert.equal(scenario.since, "0.23.0");
});

async function sourceCli(brain) {
  setInstalledProductRootForTests(await testPackageRoot());
  let n = 0;
  return async (args, input) => {
    const given = input === undefined ? args : args.map((arg) => {
      if (arg !== "-") return arg;
      const file = join(brain, "..", `input-${n++}.json`);
      writeFileSync(file, input);
      return file;
    });
    const out = [];
    await runCli([...given, "--brain", brain, "--json"], { io: { stdout: { write: (v) => out.push(String(v)) }, stderr: { write: () => {} } }, env: { PATH: process.env.PATH } });
    return { json: JSON.parse(out.join("")) };
  };
}

test("on the fixture brain every check of the forget scenario holds", async (context) => {
  const brain = await fixtureCopy(context);
  const checks = await scenario.judge({ cli: await sourceCli(brain), world: { brain } });
  assert.deepEqual(checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.read}`), []);
  assert.equal(checks.length, 6);
});

test("the scenario fails when forget leaves the item searchable", async (context) => {
  const brain = await fixtureCopy(context);
  const real = await sourceCli(brain);
  const cli = async (args, input) => (args[0] === "source" && args[1] === "forget" ? { json: { ok: true, data: { forgotten: [], already: [] } } } : real(args, input));
  const checks = await scenario.judge({ cli, world: { brain } });
  assert.ok(checks.some((c) => c.name === "after, no search finds it" && !c.ok));
});
