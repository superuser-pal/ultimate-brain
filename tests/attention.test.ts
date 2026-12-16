import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { attentionOf, fingerprintOf, type AttentionInput } from "../src/lib/attention.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const exec = promisify(execFile);
const NOW = "2026-11-21T10:00:00Z";
const AREA = "area-2m7c4h8n";

async function brain(context: TestContext, repos: string[]): Promise<{ dir: string; home: string }> {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "attention-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.repos = repos.map((name) => ({ name, path: join(home, "gone", name), area: AREA, patterns: ["*.md"], commit: "" }));
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await exec("git", ["init", "-q"], { cwd: dir });
  return { dir, home };
}

async function cli(dir: string, home: string, args: string[], options: { json?: boolean; host?: string } = {}) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const code = await runCli([...args, "--brain", dir, "--now", NOW, ...(options.json === false ? [] : ["--json"])], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
    env: { PATH: "" }, homeDirectory: home, hostname: options.host ?? "this-host",
  });
  const text = out.join("");
  return { code, text, json: options.json === false ? null : JSON.parse(text) };
}

const keysOf = (status: { json: { data: { attention: { warnings: Array<{ key: string }> } } } }) => status.json.data.attention.warnings.map((warning) => warning.key);

test("ack quiets a warning while its facts stay the same, and the warning speaks again when they change or on --undo", async (context) => {
  const { dir, home } = await brain(context, ["tools"]);
  const before = await cli(dir, home, ["status"]);
  assert.ok(keysOf(before).includes("repo-not-found:tools"), JSON.stringify(before.json.data.attention));
  const warning = before.json.data.attention.warnings.find((item: { key: string }) => item.key === "repo-not-found:tools");
  assert.equal(warning.acknowledgeable, true);
  assert.match(warning.fingerprint, /^sha256:[0-9a-f]{64}$/);

  const acked = await cli(dir, home, ["ack", "repo-not-found:tools"]);
  assert.equal(acked.code, 0, JSON.stringify(acked.json));
  assert.deepEqual(acked.json.data, { key: "repo-not-found:tools", fingerprint: warning.fingerprint, at: NOW });
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  assert.deepEqual(config.acknowledged, { "repo-not-found:tools": { fingerprint: warning.fingerprint, at: NOW } });

  const quiet = await cli(dir, home, ["status"]);
  assert.equal(keysOf(quiet).includes("repo-not-found:tools"), false);
  assert.deepEqual(quiet.json.data.attention.acknowledged, [{ key: "repo-not-found:tools", at: NOW }]);

  const elsewhere = await cli(dir, home, ["status"], { host: "another-host" });
  assert.ok(keysOf(elsewhere).includes("repo-not-found:tools"), "a computer's warning is acknowledged per computer");

  config.repos[0].path = join(home, "moved", "tools");
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const changed = await cli(dir, home, ["status"]);
  assert.ok(keysOf(changed).includes("repo-not-found:tools"), "a changed fact makes it speak again");

  const undone = await cli(dir, home, ["ack", "repo-not-found:tools", "--undo"]);
  assert.deepEqual(undone.json.data, { key: "repo-not-found:tools", removed: true });
  assert.equal("acknowledged" in JSON.parse(await readFile(join(dir, "brain.json"), "utf8")), false);
  const again = await cli(dir, home, ["ack", "repo-not-found:tools", "--undo"]);
  assert.deepEqual(again.json.data, { key: "repo-not-found:tools", removed: false });
});

test("ack refuses a warning that can't be silenced and a key that is no current warning, and drops entries no longer current", async (context) => {
  const { dir, home } = await brain(context, ["tools", "site"]);
  const never = await cli(dir, home, ["ack", "run-missed:catch-up"]);
  assert.equal(never.code, 4);
  assert.equal(never.json.error.code, "NOT_ACKNOWLEDGEABLE");
  assert.match(never.json.error.message, /skip it/);
  const sign = await cli(dir, home, ["ack", "agent-sign-in"]);
  assert.equal(sign.json.error.code, "NOT_ACKNOWLEDGEABLE");

  const unknown = await cli(dir, home, ["ack", "repo-not-found:nothing"]);
  assert.equal(unknown.code, 4);
  assert.equal(unknown.json.error.code, "UNKNOWN_WARNING");
  const tasks = await cli(dir, home, ["ack", "tasks-status"]);
  assert.equal(tasks.json.error.code, "UNKNOWN_WARNING", "tasks-status needs the snapshot status was given");

  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.acknowledged = { "repo-not-found:old": { fingerprint: "sha256:0", at: NOW } };
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  assert.equal((await cli(dir, home, ["ack", "repo-not-found:site"])).code, 0);
  assert.deepEqual(Object.keys(JSON.parse(await readFile(join(dir, "brain.json"), "utf8")).acknowledged), ["repo-not-found:site"]);
});

test("status says at most three warnings, then how many more", async (context) => {
  const { dir, home } = await brain(context, ["one", "two", "three", "four", "five"]);
  const status = await cli(dir, home, ["status"], { json: false });
  assert.equal(status.code, 0);
  const lines = status.text.split("\n");
  const json = await cli(dir, home, ["status"]);
  const messages = json.json.data.attention.warnings.map((warning: { message: string }) => warning.message);
  assert.deepEqual(lines.filter((line) => messages.includes(line)), messages.slice(0, 3));
  const extra = keysOf(json).length - 3;
  assert.ok(lines.includes(`${extra} more: say "show my brain's warnings".`), status.text);
  assert.ok(lines.indexOf(`${extra} more: say "show my brain's warnings".`) < lines.findIndex((line) => line.startsWith("Owner: ")));
});

test("the fingerprint holds the host only for a computer's warning, and attention keeps order and off-by-choice apart", () => {
  const a = fingerprintOf("backlog", ["m"], null);
  assert.equal(a, fingerprintOf("backlog", ["m"], null));
  assert.notEqual(fingerprintOf("repo-not-found:x", ["m"], "a"), fingerprintOf("repo-not-found:x", ["m"], "b"));
  const input: AttentionInput = {
    config: { settings: { gh: "off", markitdown: "off" }, acknowledged: { backlog: { fingerprint: "sha256:stale", at: NOW } } },
    host: "h",
    branchWarning: { message: "Not on the working branch." },
    backup: null,
    setupFinished: true,
    suppressionProblems: 0,
    skills: { state: "pinned", drift: [], competing: [] },
    skillsMessage: null,
    version: { check: { state: "ok", running: "0.21.0", recorded: "0.21.0", template: null, newest_migration: null, open_migration: null, fix: null }, message: null },
    schedule: {
      block: {
        agent: "claude", entry: { installed: false, matches: null, old: [] }, token: null, paused: null,
        jobs: { "catch-up": { slot: "off", installed: false, last: null, missed: [] }, "weekly-review": { slot: "off", installed: false, last: null, missed: [] } },
      },
      latestLocal: null,
      lineFailures: { "catch-up": null, "weekly-review": null },
    } as unknown as AttentionInput["schedule"],
    weeklyUnfinished: null,
    backlog: true,
    changedHook: null,
    repos: [],
    tasksStatusNote: null,
    packs: [],
    captures: [],
    modules: { orgs: false, documents: true },
    prerequisites: null,
  };
  const attention = attentionOf(input);
  assert.deepEqual(attention.warnings.map((warning) => [warning.key, warning.acknowledgeable]), [["off-working-branch", false], ["backlog", true]]);
  assert.deepEqual(attention.off_by_choice.map((item) => item.message), [
    "Daily catch-up: off by your choice.",
    "Weekly review: off by your choice.",
    "Orgs: off by your choice.",
    "The GitHub CLI: off by your choice.",
    "MarkItDown: off by your choice.",
  ]);
});
