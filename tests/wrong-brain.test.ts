import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { COMMANDS, runCli } from "../src/cli.ts";
import { ANSWER_COMMANDS, GOVERNING_COMMANDS, READING_COMMANDS, WRITING_COMMANDS } from "../src/lib/command-lists.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const LOG = ["log", "note", "--title", "From the wrong folder"];
const JOB = { UB_RUN_JOB: "catch-up", UB_RUN_SLOT: "2026-12-10T07:30:00Z", UB_RUN_ID: "run-1" };

interface World { configured: string; other: string; home: string }

async function world(context: TestContext): Promise<World> {
  const configured = await realpath(await fixtureCopy(context));
  const other = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "wrong-brain-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  await mkdir(join(home, ".config", "ultimate-brain"), { recursive: true });
  await writeFile(join(home, ".config", "ultimate-brain", "config.json"), JSON.stringify({ brain: configured }));
  return { configured, other, home };
}

async function cli(w: World, currentFolder: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(args, {
    io: { stdout: { write: (value) => out.push(value) }, stderr: { write: (value) => err.push(value) } },
    env, homeDirectory: w.home, currentFolder, stdin: { isTTY: true, read: async () => "" },
  });
  return { code, stdout: out.join(""), stderr: err.join(""), json: args.includes("--json") ? JSON.parse(out.join("")) : undefined };
}

async function bytesOf(...folders: string[]): Promise<string> {
  const hash = createHash("sha256");
  for (const folder of folders) {
    const entries = await readdir(folder, { recursive: true, withFileTypes: true });
    for (const path of entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort()) {
      hash.update(path).update("\0").update(await readFile(path)).update("\0");
    }
  }
  return hash.digest("hex");
}

async function editConfig(brain: string, change: Record<string, unknown>): Promise<void> {
  const path = join(brain, "brain.json");
  await writeFile(path, `${JSON.stringify({ ...JSON.parse(await readFile(path, "utf8")), ...change }, null, 2)}\n`);
}

test("every command is in exactly one of the two lists, and no list names another", () => {
  const listed = [...WRITING_COMMANDS, ...READING_COMMANDS];
  assert.equal(new Set(listed).size, listed.length, "a command is listed twice");
  assert.deepEqual([...listed].sort(), COMMANDS.map((command) => command.name).sort());
});

test("cli.md §4.1 holds the same two lists as the code", async () => {
  const spec = await readFile(join(import.meta.dirname, "..", "spec", "cli.md"), "utf8");
  const listOf = (label: string) => [...new RegExp(`^- \\*\\*${label}:\\*\\*\\n((?:  - \`[^\`]+\`\\n)+)`, "m").exec(spec)![1]!.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
  assert.deepEqual(listOf("Writing"), WRITING_COMMANDS);
  assert.deepEqual(listOf("Reading"), READING_COMMANDS);
});

test("each command list holds one command per line, in alphabetical order (cli.md §4.1)", async () => {
  const code = await readFile(join(import.meta.dirname, "..", "src", "lib", "command-lists.ts"), "utf8");
  for (const list of [WRITING_COMMANDS, READING_COMMANDS, ANSWER_COMMANDS, GOVERNING_COMMANDS]) {
    assert.deepEqual(list, [...list].sort());
    assert.ok(code.includes(`[\n${list.map((name) => `  "${name}",\n`).join("")}];`), `${list[0]}…`);
  }
});

test("every writing command inside another brain stops, changes nothing and names both", async (context) => {
  const w = await world(context);
  const before = await bytesOf(w.configured, w.other, w.home);
  for (const name of WRITING_COMMANDS.filter((command) => command !== "init" && command !== "run-due reply")) {
    const run = await cli(w, join(w.other, "knowledge"), [...name.split(" "), "--json"]);
    assert.equal(run.code, 5, name);
    assert.equal(run.json.error.code, "WRONG_BRAIN", name);
    assert.deepEqual(run.json.error.details, { brain: w.configured, inside: w.other }, name);
    assert.equal(run.json.brain, w.configured, name);
  }
  const text = await cli(w, w.other, LOG);
  assert.equal(text.code, 5);
  assert.ok(text.stderr.includes(w.configured) && text.stderr.includes(w.other), text.stderr);
  assert.equal(await bytesOf(w.configured, w.other, w.home), before);
});

test("--brain and BRAIN_DIR choose the brain from inside another one", async (context) => {
  const w = await world(context);
  for (const [args, env] of [[["--brain", w.configured], {}], [[], { BRAIN_DIR: w.configured }]] as const) {
    const [configured, other] = [await bytesOf(w.configured), await bytesOf(w.other)];
    const run = await cli(w, w.other, [...LOG, ...args, "--json"], env);
    assert.equal(run.code, 0, run.stdout);
    assert.equal(run.json.brain, w.configured);
    assert.notEqual(await bytesOf(w.configured), configured);
    assert.equal(await bytesOf(w.other), other);
  }
});

test("a reading command inside another brain runs and names the brain it read", async (context) => {
  const w = await world(context);
  for (const args of [["config", "get"], ["proposal", "list"], ["status-line"]]) {
    const run = await cli(w, w.other, [...args, "--json"]);
    assert.equal(run.code, 0, run.stdout);
    assert.equal(run.json.brain, w.configured, args.join(" "));
    assert.equal(run.stderr, "");
  }
  const text = await cli(w, w.other, ["config", "get"]);
  assert.equal(text.code, 0);
  assert.ok(text.stderr.includes(w.configured) && text.stderr.includes(w.other), text.stderr);
  assert.equal((await cli(w, w.configured, ["config", "get"])).stderr, "");
});

test("the configured brain, its folders and a folder in no brain run as before", async (context) => {
  const w = await world(context);
  for (const folder of [w.configured, join(w.configured, "knowledge"), w.home, join(w.home, "gone")]) {
    const run = await cli(w, folder, [...LOG, "--json"]);
    assert.equal(run.code, 0, `${folder}: ${run.stdout}`);
  }
});

test("a brain inside the configured brain is another brain", async (context) => {
  const w = await world(context);
  const nested = join(w.configured, "scratch");
  await mkdir(nested);
  await writeFile(join(nested, "brain.json"), "{}");
  const run = await cli(w, nested, [...LOG, "--json"]);
  assert.equal(run.json.error?.code, "WRONG_BRAIN");
  assert.equal(run.json.error.details.inside, nested);
});

test("a linked repo and a Factory run as before, also inside another brain", async (context) => {
  const w = await world(context);
  const folders = Object.fromEntries(["marked", "pointed", "repo", "factory", "archived"].map((name) => [name, join(w.other, "work", name)]));
  for (const folder of Object.values(folders)) await mkdir(join(folder, "src"), { recursive: true });
  await writeFile(join(folders.marked!, ".brain"), "{}\n");
  await writeFile(join(folders.pointed!, ".brain-workflow.json"), "{}\n");
  await editConfig(w.configured, {
    repos: [{ name: "repo", path: folders.repo, area: "area-x", patterns: ["*.md"], commit: "" }],
    factories: [{ id: "fac-a", name: "Factory", path: folders.factory }, { id: "fac-b", name: "Archived", path: folders.archived, archived: true }],
  });
  for (const name of ["marked", "pointed", "repo", "factory"]) {
    const run = await cli(w, join(folders[name]!, "src"), [...LOG, "--json"]);
    assert.equal(run.code, 0, `${name}: ${run.stdout}`);
    assert.equal(run.json.brain, w.configured);
  }
  assert.equal((await cli(w, folders.archived!, [...LOG, "--json"])).json.error?.code, "WRONG_BRAIN");

  const outside = join(w.home, "linked");
  await mkdir(outside);
  await writeFile(join(outside, ".brain"), "{}\n");
  assert.equal((await cli(w, outside, [...LOG, "--json"])).code, 0);
});

test("a job of the configured brain, and a job's command with --brain, run as before", async (context) => {
  const w = await world(context);
  const own = await cli(w, w.configured, [...LOG, "--json"], JOB);
  assert.equal(own.code, 0, own.stdout);
  assert.equal(own.json.brain, w.configured);
  const chosen = await cli(w, w.other, [...LOG, "--brain", w.other, "--json"], JOB);
  assert.equal(chosen.code, 0, chosen.stdout);
  assert.equal(chosen.json.brain, w.other);
});

test("a job's writing command that would change another brain stops", async (context) => {
  const w = await world(context);
  const before = await bytesOf(w.configured, w.other);
  const run = await cli(w, w.other, [...LOG, "--json"], JOB);
  assert.equal(run.json.error?.code, "WRONG_BRAIN");
  assert.equal(await bytesOf(w.configured, w.other), before);
});

test("every answer command is a reading one, and they are the three of cli.md §4.3", () => {
  assert.deepEqual(ANSWER_COMMANDS, ["query", "recall", "reflect"]);
  for (const name of ANSWER_COMMANDS) assert.ok(READING_COMMANDS.includes(name), name);
});
