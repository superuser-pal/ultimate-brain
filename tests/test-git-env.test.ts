import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import { hideMachineGitIdentity } from "./git-env.ts";
import { disableGitAutoMaintenance } from "./helpers.ts";

const exec = promisify(execFile);

test("a commit in a test starts no background git maintenance (CC-158)", async (context) => {
  const dir = await mkdtemp(join(tmpdir(), "brain-git-env-"));
  context.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const git = (args: string[], env: NodeJS.ProcessEnv = process.env) =>
    exec("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], { cwd: dir, env });
  await git(["init", "-q"]);
  await writeFile(join(dir, "note.md"), "one\n");
  await git(["add", "-A"]);
  const { stderr } = await git(["commit", "-q", "-m", "one"], { ...process.env, GIT_TRACE: "1" });
  assert.doesNotMatch(stderr, /maintenance run/);
});

test("the maintenance settings are added after GIT_CONFIG entries already set (CC-158)", () => {
  const env: NodeJS.ProcessEnv = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "user.useConfigOnly", GIT_CONFIG_VALUE_0: "true" };
  disableGitAutoMaintenance(env);
  assert.deepEqual(env, {
    GIT_CONFIG_COUNT: "3",
    GIT_CONFIG_KEY_0: "user.useConfigOnly", GIT_CONFIG_VALUE_0: "true",
    GIT_CONFIG_KEY_1: "maintenance.auto", GIT_CONFIG_VALUE_1: "false",
    GIT_CONFIG_KEY_2: "gc.auto", GIT_CONFIG_VALUE_2: "0",
  });
});

test("a test process has no Git identity, whatever the machine's own Git or home would give (CC-672)", async (context) => {
  const dir = await mkdtemp(join(tmpdir(), "brain-git-env-"));
  context.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  for (const env of [process.env, { ...process.env, HOME: dir, USERPROFILE: dir }]) {
    await assert.rejects(exec("git", ["var", "GIT_COMMITTER_IDENT"], { cwd: dir, env }), /auto-detection is disabled/);
    assert.equal((await exec("git", ["config", "--global", "--list"], { cwd: dir, env })).stdout, "");
  }
});

test("hiding the machine's identity keeps GIT_CONFIG entries already set and drops an identity in the environment (CC-672)", () => {
  const env: NodeJS.ProcessEnv = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "gc.auto", GIT_CONFIG_VALUE_0: "0", GIT_AUTHOR_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com", EMAIL: "test@example.com" };
  hideMachineGitIdentity(env);
  assert.deepEqual(env, {
    GIT_CONFIG_GLOBAL: `${import.meta.dirname}/empty.gitconfig`, GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_COUNT: "2",
    GIT_CONFIG_KEY_0: "gc.auto", GIT_CONFIG_VALUE_0: "0",
    GIT_CONFIG_KEY_1: "user.useConfigOnly", GIT_CONFIG_VALUE_1: "true",
  });
});

async function reaches(file: string, target: string, seen = new Set<string>()): Promise<boolean> {
  if (file === target) return true;
  if (seen.has(file)) return false;
  seen.add(file);
  const imports = [...(await readFile(file, "utf8")).matchAll(/from "(\.\/[^"]+\.(?:ts|mjs))"/g)].map((match) => join(dirname(file), match[1] ?? ""));
  for (const next of imports) if (await reaches(next, target, seen)) return true;
  return false;
}

test("every test file that runs Git loads the setting that keeps its background upkeep off (CC-601)", async () => {
  const here = import.meta.dirname;
  const missing: string[] = [];
  for (const name of (await readdir(here)).filter((file) => /\.test\.(ts|mjs)$/.test(file))) {
    if (!/\("git", /.test(await readFile(join(here, name), "utf8"))) continue;
    if (!(await reaches(join(here, name), join(here, "git-env.ts")))) missing.push(name);
  }
  assert.deepEqual(missing, []);
});
