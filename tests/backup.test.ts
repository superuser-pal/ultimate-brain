import assert from "node:assert/strict";
import { ChildProcess, execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { clearFailedPush, pushFailureReason, PUSH_RECORD_PATH, recordFailedPush } from "../src/lib/backup.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { committedFixture } from "./fixture-templates.ts";
import { testPackageRoot } from "./helpers.ts";

const exec = promisify(execFile);
const NOW = "2026-11-21T10:00:00Z";
const AUTH_FAILURE = { stderr: "remote: denied\nfatal: Authentication failed for 'https://example.com/private-owner/secret-brain.git/'" };
const PRIVATE_TITLE = "Zephyr merger talks";

interface World { dir: string; home: string }

const git = async (dir: string, ...args: string[]) => (await exec("git", args, { cwd: dir, encoding: "utf8" })).stdout.trim();

async function world(context: TestContext, options: { upstream?: boolean; finished?: boolean } = {}): Promise<World> {
  const dir = await realpath(await committedFixture(context, { message: "fixture", branch: "main", edit: (config) => { config.settings = { ...(config.settings ?? {}), status_line: { show: "on" } }; } }));
  const home = await realpath(await mkdtemp(join(tmpdir(), "backup-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  await git(dir, "config", "user.name", "Test");
  await git(dir, "config", "user.email", "test@example.com");
  await writeFile(join(dir, ".gitignore"), "_runs/\n");
  const step = options.finished === false ? "started" : "finished";
  await mkdir(join(dir, "log"), { recursive: true });
  await appendFile(join(dir, "log", "2026-11.md"), `- 2026-11-20T10:00:00Z setup - "" step=${step} result=done\n`);
  await git(dir, "add", ".");
  await git(dir, "commit", "-qm", "setup");
  if (options.upstream !== false) {
    const remote = join(home, "remote.git");
    await exec("git", ["init", "-q", "--bare", remote]);
    await git(dir, "remote", "add", "origin", remote);
    await git(dir, "push", "-q", "-u", "origin", "main");
  }
  return { dir, home };
}

async function cli({ dir, home }: World, args: string[], json = true) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const code = await runCli([...args, "--brain", dir, "--now", NOW, ...(json ? ["--json"] : [])], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
    env: { PATH: "" }, homeDirectory: home, hostname: "this-host", stdin: { isTTY: true, read: async () => "" },
  });
  return { code, text: out.join(""), json: json ? JSON.parse(out.join("")) : null };
}

async function backupOf(brain: World) {
  const { data } = (await cli(brain, ["status"])).json;
  const warnings = (data.attention.warnings as Array<{ key: string; message: string; acknowledgeable: boolean }>).filter(({ key }) => key.startsWith("backup-"));
  const items = (await cli(brain, ["status-line"])).json.data.items as string[];
  return { backup: data.backup, warnings, keys: warnings.map(({ key }) => key), messages: warnings.map(({ message }) => message), item: items.filter((item) => /backup|backed up|not saved/.test(item)) };
}

async function commit(dir: string, name: string) {
  await git(dir, "commit", "-q", "--allow-empty", "-m", name);
}

async function changeNotes(dir: string) {
  await writeFile(join(dir, "projects", "zephyr-merger-talks.md"), `---\ntype: project\ntitle: ${PRIVATE_TITLE}\n---\n`);
}

test("a clean, backed-up brain has no backup line", async (context) => {
  const brain = await world(context);
  const { backup, keys, item } = await backupOf(brain);
  assert.deepEqual(backup, { working: "main", uncommitted: 0, upstream: { name: "origin/main", commit: await git(brain.dir, "rev-parse", "HEAD") }, ahead: 0, push_failed: null, unreadable: [], worst: null });
  assert.deepEqual([keys, item], [[], []]);
});

test("notes not committed are counted, new, changed and deleted alike, other files aren't, and no name is given", async (context) => {
  const brain = await world(context);
  await changeNotes(brain.dir);
  await appendFile(join(brain.dir, "index.md"), "\n");
  const one = await backupOf(brain);
  assert.deepEqual([one.backup.uncommitted, one.backup.worst, one.item], [1, "backup-uncommitted", ["1 note not saved"]]);
  assert.deepEqual(one.messages, ['1 changed note not saved in your brain\'s history yet, so no backup has it: say "save my changes".']);
  const notes = (await git(brain.dir, "ls-files", "areas", "projects")).split("\n").filter((path) => path.endsWith(".md"));
  await appendFile(join(brain.dir, notes[0]!), "\n");
  await rm(join(brain.dir, notes[1]!));
  const three = await backupOf(brain);
  assert.deepEqual([three.backup.uncommitted, three.item], [3, ["3 notes not saved"]]);
  assert.deepEqual(three.messages, ['3 changed notes not saved in your brain\'s history yet, so no backup has them: say "save my changes".']);
});

test("a withheld note is counted and its title and path are never printed", async (context) => {
  const brain = await world(context);
  const path = "knowledge/decisions/zephyr-merger-talks.md";
  await mkdir(join(brain.dir, "knowledge", "decisions"), { recursive: true });
  await writeFile(join(brain.dir, path), `---\nid: dec-2z4x6c8v\ntype: decision\ntitle: ${PRIVATE_TITLE}\nsources: []\n---\n\nWithheld.\n`);
  await mkdir(join(brain.dir, "_suppressions"), { recursive: true });
  await writeFile(join(brain.dir, "_suppressions", "damaged.json"), "{");
  const status = await cli(brain, ["status"]);
  assert.equal(status.json.data.backup.uncommitted, 1);
  assert.ok(status.json.data.suppressions.problems.length > 0, "the brain withholds text");
  for (const { text } of [await cli(brain, ["status"], false), await cli(brain, ["status-line"], false)]) assert.doesNotMatch(text, /zephyr/i);
  assert.doesNotMatch(JSON.stringify([status.json.data.backup, status.json.data.attention]), /zephyr/i);
});

test("commits ahead of the last known upstream are counted", async (context) => {
  const brain = await world(context);
  await commit(brain.dir, "one");
  const one = await backupOf(brain);
  assert.deepEqual([one.backup.ahead, one.keys, one.messages, one.item], [1, ["backup-ahead"], ['1 change not backed up yet: say "fix my backup".'], ["1 change not backed up"]]);
  await commit(brain.dir, "two");
  const two = await backupOf(brain);
  assert.deepEqual([two.backup.ahead, two.messages, two.item], [2, ['2 changes not backed up yet: say "fix my backup".'], ["2 changes not backed up"]]);
});

test("a recorded failed push speaks in fixed words until a push made by anyone works", async (context) => {
  const brain = await world(context);
  await commit(brain.dir, "one");
  await recordFailedPush(brain.dir, new Date(NOW), AUTH_FAILURE);
  assert.doesNotMatch(await readFile(join(brain.dir, PUSH_RECORD_PATH), "utf8"), /private-owner|secret-brain/);
  const failed = await backupOf(brain);
  assert.deepEqual(failed.backup.push_failed, { at: NOW, reason: "GitHub sign-in needed" });
  assert.deepEqual([failed.keys, failed.item], [["backup-push-failed", "backup-ahead"], ["backup failed"]]);
  assert.equal(failed.messages[0], 'Not backed up: GitHub sign-in needed. Say "fix my backup".');
  const ack = await cli(brain, ["ack", "backup-push-failed"]);
  assert.equal(ack.json.error.code, "NOT_ACKNOWLEDGEABLE");
  assert.match(ack.json.error.message, /fix my backup/);

  await git(brain.dir, "push", "-q");
  await commit(brain.dir, "later");
  const pushed = await backupOf(brain);
  assert.deepEqual([pushed.backup.push_failed, pushed.keys], [null, ["backup-ahead"]]);
  assert.ok(existsSync(join(brain.dir, PUSH_RECORD_PATH)), "status writes nothing");
  await clearFailedPush(brain.dir);
  assert.equal(existsSync(join(brain.dir, PUSH_RECORD_PATH)), false);
});

test("a failed-push record that can't be read counts as a failed push until nothing is ahead", async (context) => {
  const brain = await world(context);
  await commit(brain.dir, "one");
  await mkdir(join(brain.dir, "_runs"), { recursive: true });
  const head = await git(brain.dir, "rev-parse", "HEAD");
  for (const text of ["", "{", "[]", JSON.stringify({ version: 2 }), JSON.stringify({ version: 1, at: NOW, commit: head, reason: "words from elsewhere" }), JSON.stringify({ version: 1, at: NOW, commit: "--all", reason: "the push failed" })]) {
    await writeFile(join(brain.dir, PUSH_RECORD_PATH), text);
    assert.deepEqual((await backupOf(brain)).backup.push_failed, { at: null, reason: "the push failed" }, text);
  }
  await git(brain.dir, "push", "-q");
  assert.equal((await backupOf(brain)).backup.push_failed, null);
});

test("all three signals are three lines, the failed push first, and the status line carries only the worst", async (context) => {
  const brain = await world(context);
  await commit(brain.dir, "one");
  await recordFailedPush(brain.dir, new Date(NOW), AUTH_FAILURE);
  await changeNotes(brain.dir);
  const all = await backupOf(brain);
  assert.deepEqual([all.keys, all.backup.worst, all.item], [["backup-push-failed", "backup-ahead", "backup-uncommitted"], "backup-push-failed", ["backup failed"]]);
  assert.deepEqual(all.warnings.map(({ acknowledgeable }) => acknowledgeable), [false, true, true]);
});

test("a brain with no upstream has its own message, once setup is finished, and no count of commits ahead", async (context) => {
  const brain = await world(context, { upstream: false });
  const none = await backupOf(brain);
  assert.deepEqual(none.backup, { working: "main", uncommitted: 0, upstream: null, ahead: null, push_failed: null, unreadable: [], worst: "backup-none" });
  assert.deepEqual([none.messages, none.item], [['Your brain has no backup on this computer: say "fix my backup".'], ["no backup"]]);
  assert.equal((await cli(brain, ["ack", "backup-none"])).code, 0);
  await git(brain.dir, "commit", "-qam", "acknowledged");
  assert.deepEqual((await backupOf(brain)).keys, []);

  const unfinished = await backupOf(await world(context, { upstream: false, finished: false }));
  assert.deepEqual([unfinished.keys, unfinished.backup.upstream, unfinished.backup.worst], [[], null, null]);
});

const UNREADABLE = 'Can\'t tell whether your brain is backed up: its history couldn\'t be read. Say "fix my backup".';

test("a broken Git index is a backup that can't be read, never a clean one, right after a failed push", async (context) => {
  const brain = await world(context);
  await writeFile(join(brain.dir, ".git", "index"), "broken");
  const broken = await backupOf(brain);
  assert.deepEqual([broken.backup.uncommitted, broken.backup.ahead, broken.backup.unreadable, broken.backup.worst], [null, 0, ["uncommitted"], "backup-unreadable"]);
  assert.deepEqual([broken.messages, broken.item], [[UNREADABLE], ["backup unreadable"]]);
  const ack = await cli(brain, ["ack", "backup-unreadable"]);
  assert.equal(ack.json.error.code, "NOT_ACKNOWLEDGEABLE");
  assert.match(ack.json.error.message, /fix my backup/);

  await git(brain.dir, "update-ref", "refs/heads/main", await git(brain.dir, "commit-tree", "HEAD^{tree}", "-p", "HEAD", "-m", "one"));
  await recordFailedPush(brain.dir, new Date(NOW), AUTH_FAILURE);
  assert.deepEqual((await backupOf(brain)).keys, ["backup-push-failed", "backup-unreadable", "backup-ahead"]);
});

test("an upstream whose commit can't be read, and a repository Git can't open, are unreadable too", async (context) => {
  const brain = await world(context);
  await writeFile(join(brain.dir, ".git", "refs", "remotes", "origin", "main"), `${"1".repeat(40)}\n`);
  const upstream = await backupOf(brain);
  assert.deepEqual([upstream.backup.ahead, upstream.keys], [null, ["backup-unreadable"]]);

  await rm(join(brain.dir, ".git", "HEAD"));
  const closed = await backupOf(brain);
  assert.deepEqual(closed.backup, { working: null, uncommitted: null, upstream: null, ahead: null, push_failed: null, unreadable: ["branch"], worst: "backup-unreadable" });
  assert.deepEqual([closed.keys, closed.messages], [["backup-unreadable"], [UNREADABLE]]);
});

test("a brain inside a larger repository has no backup signal", async (context) => {
  const brain = await world(context);
  await rm(join(brain.dir, ".git"), { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  await exec("git", ["init", "-q", join(brain.dir, "..")]);
  const inside = await backupOf(brain);
  assert.deepEqual([inside.backup, inside.keys, inside.item], [null, [], []]);
});

test("the backup is the working branch's, whatever is checked out", async (context) => {
  const brain = await world(context);
  await commit(brain.dir, "one");
  await git(brain.dir, "switch", "-q", "-c", "add-notes");
  assert.deepEqual((await backupOf(brain)).keys, ["backup-ahead"]);
  await git(brain.dir, "switch", "-q", "--detach");
  assert.deepEqual((await backupOf(brain)).keys, ["backup-ahead"]);
});

test("an acknowledged backup-ahead outlives the commit of its own acknowledgement and speaks once the upstream moves", async (context) => {
  const brain = await world(context);
  await commit(brain.dir, "one");
  assert.equal((await cli(brain, ["ack", "backup-ahead"])).code, 0);
  await git(brain.dir, "commit", "-qam", "acknowledged");
  const quiet = await backupOf(brain);
  assert.deepEqual([quiet.backup.ahead, quiet.keys, quiet.backup.worst, quiet.item], [2, [], null, []]);
  await git(brain.dir, "update-ref", "refs/remotes/origin/main", "HEAD");
  await commit(brain.dir, "later");
  assert.deepEqual((await backupOf(brain)).keys, ["backup-ahead"]);
});

test("an acknowledged backup-uncommitted doesn't undo itself, and speaks when the count changes", async (context) => {
  const brain = await world(context);
  await changeNotes(brain.dir);
  assert.equal((await cli(brain, ["ack", "backup-uncommitted"])).code, 0);
  assert.deepEqual((await backupOf(brain)).keys, [], "brain.json changed, and isn't a note");
  await git(brain.dir, "commit", "-qm", "acknowledged", "brain.json");
  const after = await backupOf(brain);
  assert.deepEqual([after.backup.uncommitted, after.keys], [1, ["backup-ahead"]]);
  await writeFile(join(brain.dir, "projects", "another.md"), "x\n");
  assert.deepEqual((await backupOf(brain)).keys, ["backup-ahead", "backup-uncommitted"]);
});

test("status makes no network call: no connection, and only local Git commands", async (context) => {
  const brain = await world(context);
  await commit(brain.dir, "one");
  await recordFailedPush(brain.dir, new Date(NOW), AUTH_FAILURE);
  const commands: string[] = [];
  type Spawn = (options: { file: string; args: string[] }) => unknown;
  const prototype = ChildProcess.prototype as unknown as { spawn: Spawn };
  const spawn = prototype.spawn;
  context.mock.method(prototype, "spawn", function (this: ChildProcess, options: { file: string; args: string[] }) {
    if (options.file === "git") commands.push(options.args.slice(1).find((arg) => !arg.startsWith("-"))!);
    return spawn.call(this as never, options);
  });
  const refuse = () => { throw new Error("a connection was opened"); };
  context.mock.method(Socket.prototype, "connect", refuse);
  context.mock.method(globalThis, "fetch", refuse);
  const before = await git(brain.dir, "rev-parse", "HEAD", "origin/main");
  assert.equal((await cli(brain, ["status"])).code, 0);
  assert.ok(commands.includes("status") && commands.includes("merge-base"), commands.join(" "));
  assert.deepEqual(commands.filter((command) => ["fetch", "pull", "push", "ls-remote", "commit", "add"].includes(command)), []);
  assert.ok(commands.filter((command) => command === "remote").length <= 1, "only setup's get-url");
  assert.equal(await git(brain.dir, "rev-parse", "HEAD", "origin/main"), before);
});

test("a push failure's reason is one of setup.md's, never Git's own text", () => {
  const cases: Array<[string, string]> = [
    [" ! [rejected]        main -> main (fetch first)", "your backup has changes this copy doesn't have"],
    ["fatal: unable to access 'https://example.com/a/b.git/': The requested URL returned error: 403", "GitHub sign-in needed"],
    ["git@example.com: Permission denied (publickey).", "GitHub sign-in needed"],
    ["fatal: unable to access 'https://example.com/a/b.git/': Could not resolve host: example.com", "GitHub can't be reached; check your connection"],
    [" ! [remote rejected] main -> main (pre-receive hook declined)", "the push failed"],
  ];
  for (const [text, reason] of cases) assert.equal(pushFailureReason(text), reason, text);
});
