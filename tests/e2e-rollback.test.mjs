import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { runCli } from "../src/cli.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { prepNotionSettings, SAVED_BY_0_23_0 } from "../eval/e2e/lib/rollback.mjs";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const ID = { GIT_AUTHOR_NAME: "Eval", GIT_AUTHOR_EMAIL: "eval@example.invalid", GIT_COMMITTER_NAME: "Eval", GIT_COMMITTER_EMAIL: "eval@example.invalid" };
const scenario = scenarios().find((s) => s.id === "r-rollback-notion-settings");

test("the rollback scenario runs without a model, from 0.23.0, on a prepared brain", () => {
  assert.ok(scenario);
  assert.equal(scenario.run, "none");
  assert.equal(scenario.since, "0.23.0");
  assert.equal(scenario.prep, "notion-settings-0-22-0");
});

async function prepared(context, { committed = true } = {}) {
  const brain = await fixtureCopy(context);
  const git = (args) => execFileSync("git", args, { cwd: brain, encoding: "utf8", env: { ...process.env, ...ID } }).trim();
  git(["init", "-q"]);
  git(["add", "-A"]);
  git(["commit", "-qm", "init"]);
  prepNotionSettings(brain);
  if (committed) git(["commit", "-qam", "config: as this version saved it"]);
  const brainJson = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  return { brain, git, brainJson };
}

async function sourceCli(brain) {
  setInstalledProductRootForTests(await testPackageRoot());
  return async (args, _input, env = {}) => {
    const out = [];
    const err = [];
    await runCli([...args, "--brain", brain, "--json"], {
      io: { stdout: { write: (v) => out.push(String(v)) }, stderr: { write: (v) => err.push(String(v)) } },
      env: { PATH: process.env.PATH, ...env },
    });
    const stdout = out.join("");
    return { json: JSON.parse(stdout), stdout, stderr: err.join("") };
  };
}

for (const committed of [true, false]) {
  test(`on a brain with every setting an earlier version can't read, ${committed ? "committed" : "left uncommitted as the run's prep leaves them"}, every check of the scenario holds`, async (context) => {
    const { brain, git, brainJson } = await prepared(context, { committed });
    const checks = await scenario.judge({ cli: await sourceCli(brain), git, brainJson, world: { brain } });
    assert.deepEqual(checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.read}`), []);
    assert.equal(checks.length, 15);
    assert.equal(git(["status", "--porcelain"]), "");
  });
}

for (const left of Object.keys(SAVED_BY_0_23_0)) {
  test(`the scenario fails when the recovery leaves ${left}`, async (context) => {
    const { brain, git, brainJson } = await prepared(context);
    const real = await sourceCli(brain);
    const cli = (args, ...rest) => (args[1] === "unset" && args[2] === left ? { json: { ok: true, data: { path: left, previous: null } }, stdout: "", stderr: "" } : real(args, ...rest));
    const failed = (await scenario.judge({ cli, git, brainJson, world: { brain } })).filter((c) => !c.ok).map((c) => c.name);
    for (const name of ["with 0.23.0's settings removed, the brain.json passes 0.22.0's schema", "the recovered brain.json passes 0.21.0's schema", `brain config unset ${left} gives back what it removed`]) assert.ok(failed.includes(name), failed.join("; "));
  });
}

test("the scenario fails when the recovery leaves a key 0.21.0 refuses", async (context) => {
  const { brain, git, brainJson } = await prepared(context);
  const fake = async (args) => {
    if (args[0] === "config" && args[1] === "get") return { json: { ok: true, data: { value: JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).notion } }, stdout: "", stderr: "" };
    return { json: { ok: true, data: { removed: false, previous: null } }, stdout: "", stderr: "" };
  };
  const checks = await scenario.judge({ cli: fake, git, brainJson, world: { brain } });
  const failed = checks.filter((c) => !c.ok).map((c) => c.name);
  assert.ok(failed.includes("the recovered brain.json passes 0.21.0's schema"), failed.join("; "));
});
