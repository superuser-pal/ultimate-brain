import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { runCli } from "../src/cli.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { placeholderDatabases } from "../eval/reference-brain/link.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { CAPTURE, identityEnv, NEEDS_NOTION, NOT_IN_CI, SETUP_STEPS, setupFolders, setupPath, stopAndResume, walkSetup } from "../eval/e2e/lib/setup-path.mjs";
import { runOk } from "../eval/e2e/lib/verdict.mjs";
import { testPackageRoot } from "./helpers.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const installed = await testPackageRoot();
const version = JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).version;
const roots = [];
test.after(() => { for (const root of roots) rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); });

function inProcess(folders) {
  return async (args) => {
    setInstalledProductRootForTests(installed, false);
    const out = [];
    const io = { stdout: { write: (v) => out.push(String(v)) }, stderr: { write: () => {} } };
    const env = { UB_LAUNCH_AGENTS_DIR: folders.launchAgents, UB_WINDOWS_TASKS_DIR: folders.windowsTasks };
    const kept = Object.fromEntries(Object.keys(identityEnv(folders)).map((key) => [key, process.env[key]]));
    Object.assign(process.env, identityEnv(folders));
    let status;
    try { status = await runCli([...args, "--brain", folders.brain, "--json"], { io, env, homeDirectory: folders.home }); }
    finally { for (const [key, value] of Object.entries(kept)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
    let json = null;
    try { json = JSON.parse(out.join("")); } catch {}
    return { status, json, stdout: out.join(""), stderr: "" };
  };
}

const make = ({ space = null, at = installed } = {}) => () => {
  const root = mkdtempSync(join(tmpdir(), "ub-setup-path-"));
  roots.push(root);
  const folders = setupFolders(root);
  const run = inProcess(folders);
  return { folders, run, path: setupPath({ folders, run, installed: at, version, space, brainCommand: [process.execPath, "--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "..", "src", "cli.ts")] }) };
};
const failing = (checks) => checks.filter((c) => !c.ok).map((c) => `${c.name} (${c.read})`);

test("setup without Notion: every step's checks pass, and the connect step is named as not run", async () => {
  const results = await walkSetup({ path: make()().path, skip: NEEDS_NOTION });
  assert.deepEqual(results.map((r) => r.step), SETUP_STEPS);
  for (const { step, ran, why, checks } of results) {
    if (step === "connect") { assert.equal(ran, false); assert.equal(why, NOT_IN_CI); continue; }
    assert.ok(checks.length > 0, `${step} has checks`);
    assert.deepEqual(failing(checks), [], step);
  }
});

test("each step's check fails when the step did nothing", async () => {
  for (const step of SETUP_STEPS.filter((s) => s !== "install" && !NEEDS_NOTION.has(s))) {
    const { path } = make()();
    if (step !== "configure") for (const s of SETUP_STEPS) if (s !== step && s !== "install" && !NEEDS_NOTION.has(s)) await path.acts[s]();
    assert.ok(failing(await path.checks[step]()).length > 0, `${step} passes without being done`);
  }
  const { path } = make({ at: join(tmpdir(), "ub-no-such-install") })();
  assert.ok(failing(await path.checks.install()).length > 0, "install passes with no installed package");
  const unconnected = make({ space: { databases: placeholderDatabases(), templateVersion: "0033" } })();
  await unconnected.path.acts.configure();
  assert.ok(failing(await unconnected.path.checks.connect()).length > 0, "connect passes without being done");
});

test("the connect step's writes are taken for every database the test space has (placeholder ids, no Notion)", async () => {
  const space = { databases: placeholderDatabases(), templateVersion: "0033", reach: async () => true };
  const { path } = make({ space })();
  await path.acts.configure();
  await path.acts.connect();
  assert.deepEqual(failing(await path.checks.connect()), []);
  assert.equal((await path.status()).setup.next, "owner_person");
});

test("stopped after each step and resumed, setup ends with one note, one declined schedule, nothing scheduled and one declined report", async () => {
  for (const stopAfter of SETUP_STEPS.filter((s) => !NEEDS_NOTION.has(s))) {
    const out = await stopAndResume({ make: make(), stopAfter, skip: NEEDS_NOTION });
    assert.ok(out.length > 0, stopAfter);
    assert.deepEqual(failing(out), [], stopAfter);
  }
});

test("a capture sent again on resume is refused by its id, so no second note is made", async () => {
  const { path, run } = make()();
  await path.acts.configure();
  await path.acts.capture();
  await path.acts.capture();
  const found = await run(["query", "--read", CAPTURE.note]);
  assert.equal(found.json.data.notes.length, 1);
  assert.deepEqual(failing(await path.checks.capture()), []);
});

test("a scenario that returns no checks still fails, and setup's two scenarios share one judge with no model", () => {
  assert.equal(runOk({ checks: [] }), false);
  assert.equal(runOk({ checks: [], session: { private_text: [], isolation: { problems: [] } } }), false);
  const list = scenarios();
  const setup = list.find((s) => s.id === "setup");
  const copy = list.find((s) => s.id === "setup-copy");
  assert.equal(setup.run, "none");
  assert.equal(setup.since, "0.23.0");
  assert.ok(!setup.setupCopy, "the ordinary run proves setup without a copy");
  assert.equal(copy.run, "none");
  assert.ok(copy.setupCopy, "the copy runs only with --setup-copy (0118 §7)");
  assert.equal(copy.judge, setup.judge);
});
