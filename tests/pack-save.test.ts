import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { chmod, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { DESTINATIONS, type Destination } from "../src/lib/pack.ts";
import { sha } from "../src/lib/restoration.ts";
import { faults, refusingCommits } from "./faults.ts";
import { brain, fixtureCopy } from "./helpers.ts";

const NOW = "2026-12-10T10:00:00Z";
const LATER = "2026-12-12T10:00:00Z";
const SIBLING = "packs/my private notes.md";
const STAGED = "staged.md";
const PARTLY = "areas/clients.md";
const BOTH = Object.keys(DESTINATIONS) as Destination[];
const pathsOf = (destination: Destination) => DESTINATIONS[destination].forms.map(({ path }) => path);

type Json = Record<string, any>;

const git = (dir: string, ...args: string[]): string => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const read = (dir: string, path: string): string => readFileSync(join(dir, path), "utf8");
const there = (dir: string, path: string): boolean => existsSync(join(dir, path));
const committedPaths = (dir: string, ref = "HEAD"): string[] => git(dir, "show", "--format=", "--name-only", "--no-renames", ref).split("\n").filter((path) => path !== "");
const commits = (dir: string): number => Number(git(dir, "rev-list", "--count", "HEAD"));
const index = (dir: string): string => git(dir, "ls-files", "-s");
const state = (dir: string): string[] => [git(dir, "rev-parse", "HEAD"), index(dir), git(dir, "status", "--porcelain", "--untracked-files=all")];

const run = (dir: string, args: string[], now = NOW) => brain(["pack", ...args, "--brain", dir, "--now", now, "--json"]);
const said = async (dir: string, args: string[], now = NOW) => (await brain(["pack", ...args, "--brain", dir, "--now", now])).stdout;

async function made(dir: string, args: string[], now = NOW): Promise<Json> {
  const { code, json, stdout } = await run(dir, args, now);
  assert.equal(code, 0, stdout);
  return json.data;
}

async function refused(dir: string, args: string[], expected: string, now = NOW): Promise<Json> {
  const { code, json, stdout } = await run(dir, args, now);
  assert.equal(json.error?.code, expected, stdout);
  assert.notEqual(code, 0);
  return json.error;
}

async function gitBrain(context: TestContext): Promise<string> {
  const dir = await fixtureCopy(context);
  git(dir, "init", "-q", "-b", "main");
  for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "T"], ["commit.gpgsign", "false"]]) git(dir, "config", key!, value!);
  await writeFile(join(dir, ".gitignore"), "_runs/\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "fixture");
  return dir;
}

async function withBackup(dir: string): Promise<{ remote: string; tip: () => string }> {
  const remote = join(dirname(dir), "remote.git");
  git(dirname(dir), "init", "-q", "--bare", remote);
  git(dir, "remote", "add", "origin", remote);
  git(dir, "push", "-q", "-u", "origin", "main");
  return { remote, tip: () => git(remote, "rev-parse", "main") };
}

async function userWork(dir: string): Promise<() => void> {
  await mkdir(join(dir, "packs"), { recursive: true });
  await writeFile(join(dir, SIBLING), "Not for anybody.\n");
  await writeFile(join(dir, STAGED), "staged\n");
  await writeFile(join(dir, PARTLY), `${read(dir, PARTLY)}\nA staged line.\n`);
  git(dir, "add", "--", STAGED, PARTLY);
  await writeFile(join(dir, PARTLY), `${read(dir, PARTLY)}\nAn unstaged line.\n`);
  const paths = [SIBLING, STAGED, PARTLY];
  const seen = () => [git(dir, "ls-files", "-s", "--", ...paths), git(dir, "status", "--porcelain", "--untracked-files=all", "--", ...paths), ...paths.map((path) => read(dir, path))];
  const before = seen();
  assert.equal(before[0]!.split("\n").length, 2);
  return () => assert.deepEqual(seen(), before);
}

async function renameArea(dir: string, title: string): Promise<void> {
  await writeFile(join(dir, "areas/clients.md"), read(dir, "areas/clients.md").replace(/^title: .*$/m, `title: ${title}`));
}

async function hook(dir: string, name: string, ...lines: string[]): Promise<void> {
  await mkdir(join(dir, ".git/hooks"), { recursive: true });
  await writeFile(join(dir, ".git/hooks", name), ["#!/bin/sh", ...lines, ""].join("\n"), { mode: 0o755 });
}

for (const destination of BOTH) {
  const paths = pathsOf(destination);

  test(`${destination}: the commit holds the pack's files alone, with the text in the folder; a sibling in packs/ and staged work stay as they were`, async (context) => {
    const dir = await gitBrain(context);
    const { tip } = await withBackup(dir);
    const unchanged = await userWork(dir);
    const data = await made(dir, [destination]);
    assert.deepEqual(committedPaths(dir), [...paths].sort());
    for (const path of paths) assert.equal(git(dir, "show", `HEAD:${path}`), read(dir, path).trim());
    assert.equal(git(dir, "log", "-1", "--format=%B"), [`pack: ${destination}`, "", ...paths.map((path) => `Pack-file: ${path} sha256=${sha(read(dir, path))}`)].join("\n"));
    assert.deepEqual([data.commit, data.backup], [git(dir, "rev-parse", "--short", "HEAD"), { state: "done", reason: null }]);
    assert.equal(tip(), git(dir, "rev-parse", "HEAD"));
    unchanged();
  });

  test(`${destination}: a pack nobody edited is replaced without a question, and one that says the same isn't committed twice`, async (context) => {
    const dir = await gitBrain(context);
    await made(dir, [destination]);
    const before = state(dir);
    const again = await made(dir, [destination]);
    assert.deepEqual([again.commit, again.files.length, state(dir)], [null, paths.length, before]);
    assert.match(await said(dir, [destination]), /^Already up to date: packs\//);
    for (const path of paths) await writeFile(join(dir, path), read(dir, path).replaceAll("\n", "\r\n"));
    await renameArea(dir, "Customers");
    assert.notEqual((await made(dir, [destination], LATER)).commit, null);
    assert.match(read(dir, paths[0]!), /Customers/);
    assert.deepEqual(committedPaths(dir), [...paths].sort());
  });

  for (const path of paths) {
    test(`${destination}: an edit of ${path} is kept until the answer for that very version, uncommitted, staged or committed`, async (context) => {
      const dir = await gitBrain(context);
      await made(dir, [destination]);
      const own = read(dir, path);
      const unchanged = await userWork(dir);
      const states: Array<[string, boolean, () => void]> = [
        ["uncommitted", false, () => undefined],
        ["staged, with the pack's own text in the folder", false, () => { git(dir, "add", "--", path); writeFileSync(join(dir, path), own); }],
        ["committed", true, () => { writeFileSync(join(dir, path), `${own}Mine.\n`); git(dir, "commit", "-q", "-m", "my words", "--only", "--", path); }],
      ];
      for (const [what, saved, put] of states) {
        writeFileSync(join(dir, path), `${own}Mine.\n`);
        put();
        const before = [...state(dir), read(dir, path)];
        const error = await refused(dir, [destination], "PACK_EDITED");
        assert.deepEqual(error.details.files, [{ path, reason: "edited", saved }], what);
        assert.doesNotMatch(JSON.stringify(error), /Mine/);
        assert.equal((await refused(dir, [destination, "--replace", "0".repeat(64)], "PACK_EDITED")).details.replace, error.details.replace);
        assert.deepEqual([...state(dir), read(dir, path)], before, what);
      }
      const answer = (await refused(dir, [destination], "PACK_EDITED")).details.replace;
      writeFileSync(join(dir, path), `${own}Mine, again.\n`);
      const later = await refused(dir, [destination, "--replace", answer], "PACK_EDITED");
      assert.match(later.message, /The version that was answered for isn't the one there now/);
      assert.equal(read(dir, path), `${own}Mine, again.\n`);
      const data = await made(dir, [destination, "--replace", later.details.replace]);
      assert.deepEqual([committedPaths(dir), data.commit === null], [[path], false]);
      assert.doesNotMatch(read(dir, path), /Mine/);
      unchanged();
    });
  }

  test(`${destination}: a file changed after the scan is never committed, stays as it was left, and the next run scans again`, async (context) => {
    const dir = await gitBrain(context);
    await made(dir, [destination]);
    await renameArea(dir, "Customers");
    const unchanged = await userWork(dir);
    const before = [git(dir, "rev-parse", "HEAD"), index(dir)];
    const lock = join(dir, ".git/index.lock");
    const fault = faults(context, (call, path) => {
      if (call === "rename" && path.endsWith(`/${paths.at(-1)}`)) {
        writeFileSync(lock, "");
        setTimeout(() => { writeFileSync(join(dir, paths[0]!), "Somebody else's.\n"); rmSync(lock); }, 300);
      }
      return undefined;
    });
    const first = await run(dir, [destination]);
    fault.stop();
    assert.deepEqual([first.json.error.code, first.json.error.details.cause.code], ["RECOVERY_NEEDED", "BRAIN_CHANGED"], first.stdout);
    assert.deepEqual(first.json.error.details.paths.find((entry: Json) => entry.path === paths[0]), { path: paths[0], reason: "changed" });
    assert.deepEqual([git(dir, "rev-parse", "HEAD"), index(dir)], before);
    assert.equal(read(dir, paths[0]!), "Somebody else's.\n");
    unchanged();
    rmSync(join(dir, paths[0]!));
    assert.equal((await brain(["recover", "--brain", dir, "--json"])).code, 0);
    assert.notEqual((await made(dir, [destination])).commit, null);
  });

  test(`${destination}: what a Git hook puts in the commit is found, the commit is undone and nothing is pushed`, async (context) => {
    const dir = await gitBrain(context);
    const { tip } = await withBackup(dir);
    await made(dir, [destination]);
    await renameArea(dir, "Customers");
    const unchanged = await userWork(dir);
    const earlier = paths.map((path) => read(dir, path));
    const before = [git(dir, "rev-parse", "HEAD"), index(dir), tip()];
    const now = () => [git(dir, "rev-parse", "HEAD"), index(dir), tip()];

    await hook(dir, "pre-commit", `git add -- '${SIBLING}'`);
    const sibling = await refused(dir, [destination], "PACK_NOT_COMMITTED");
    assert.match(sibling.details.reason, /packs\/my private notes\.md/);
    assert.deepEqual([sibling.details.undone, sibling.details.staging_restored], [true, true]);
    assert.deepEqual([now(), paths.map((path) => read(dir, path))], [before, earlier]);

    await hook(dir, "pre-commit", `echo 'From a hook.' >> ${paths[0]}`, `git add -- ${paths[0]}`);
    const rewritten = await refused(dir, [destination], "RECOVERY_NEEDED");
    assert.match(rewritten.message, /The commit was undone/);
    assert.deepEqual(now(), before);
    assert.match(read(dir, paths[0]!), /From a hook\./);
    unchanged();
  });

  test(`${destination}: with reminders nothing is pushed`, async (context) => {
    const dir = await gitBrain(context);
    const config = JSON.parse(read(dir, "brain.json"));
    config.settings = { ...config.settings, push: "remind" };
    await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
    git(dir, "commit", "-q", "-am", "remind me");
    const { tip } = await withBackup(dir);
    const before = tip();
    await hook(dir, "pre-push", `touch ${join(dirname(dir), "pushed").split("\\").join("/")}`);
    const data = await made(dir, [destination]);
    assert.deepEqual([data.backup, data.commit === null], [{ state: "remind", reason: null }, false]);
    await made(dir, [destination]);
    assert.deepEqual([tip(), existsSync(join(dirname(dir), "pushed"))], [before, false]);
    assert.match(await said(dir, [destination]), /Not backed up yet \(Back up after each run: remind me\)\.\n$/);
  });

  test(`${destination}: a failed backup is told beside a pack that was made, and the next run tries it again`, async (context) => {
    const dir = await gitBrain(context);
    const { remote, tip } = await withBackup(dir);
    await rename(remote, `${remote}.away`);
    const data = await made(dir, [destination]);
    assert.deepEqual([data.files.map((file: Json) => file.path), data.backup], [paths, { state: "failed", reason: "the push failed" }]);
    assert.equal(data.commit, git(dir, "rev-parse", "--short", "HEAD"));
    assert.equal(JSON.parse(read(dir, "_runs/push.json")).reason, "the push failed");
    assert.match(await said(dir, [destination]), /Not backed up: the push failed\. Say "fix my backup"\.\n$/);
    await rename(`${remote}.away`, remote);
    const again = await made(dir, [destination]);
    assert.deepEqual([again.commit, again.backup, tip(), there(dir, "_runs/push.json")], [null, { state: "done", reason: null }, git(dir, "rev-parse", "HEAD"), false]);
  });
}

test("an earlier pack put back by hand is an edit, and a pack with no record is asked about, not guessed", async (context) => {
  const dir = await gitBrain(context);
  const path = "packs/claude.md";
  await made(dir, ["claude"]);
  const first = read(dir, path);
  await renameArea(dir, "Customers");
  await made(dir, ["claude"]);
  await renameArea(dir, "Accounts");
  writeFileSync(join(dir, path), first);
  assert.deepEqual((await refused(dir, ["claude"], "PACK_EDITED")).details.files, [{ path, reason: "edited", saved: false }]);

  const older = await gitBrain(context);
  await mkdir(join(older, "packs"));
  await writeFile(join(older, path), "# My context\n\nFrom my brain on 1 Dec 2026. Made by 0.20.0.\n");
  git(older, "add", "packs");
  git(older, "commit", "-q", "-m", "pack: claude");
  const error = await refused(older, ["claude"], "PACK_EDITED");
  assert.deepEqual(error.details.files, [{ path, reason: "no-record", saved: true }]);
  await made(older, ["claude", "--replace", error.details.replace]);
  await renameArea(older, "Customers");
  assert.notEqual((await made(older, ["claude"])).commit, null, "asked once");
});

test("a pack that says the same but for its date is the brain's own, with no record of it", async (context) => {
  const dir = await gitBrain(context);
  await made(dir, ["claude"]);
  git(dir, "commit", "-q", "--amend", "-m", "pack: claude");
  assert.notEqual((await made(dir, ["claude"], LATER)).commit, null);
  assert.match(read(dir, "packs/claude.md"), /12 Dec 2026/);
});

test("a file edited between the question and the write is not replaced", async (context) => {
  const dir = await gitBrain(context);
  await made(dir, ["chatgpt"]);
  await renameArea(dir, "Customers");
  const before = state(dir);
  const earlier = read(dir, "packs/chatgpt.md");
  const fault = faults(context, (call, path) => {
    if (call === "rename" && path.endsWith("/packs/chatgpt.md")) writeFileSync(join(dir, "packs/chatgpt-short.md"), "Mine.\n");
    return undefined;
  });
  await refused(dir, ["chatgpt"], "WRITE_CONFLICT");
  fault.stop();
  assert.deepEqual([read(dir, "packs/chatgpt.md"), read(dir, "packs/chatgpt-short.md"), there(dir, "_journal")], [earlier, "Mine.\n", false]);
  assert.deepEqual(state(dir).slice(0, 2), before.slice(0, 2));
});

test("a commit Git refuses leaves no pack, no commit and the staging area as it was, with Git's reason", async (context) => {
  const dir = await gitBrain(context);
  const unchanged = await userWork(dir);
  const before = state(dir);
  const allow = await refusingCommits(dir);
  const error = await refused(dir, ["chatgpt"], "PACK_NOT_COMMITTED");
  assert.deepEqual(error.details, { reason: "no commits today", undone: null, staging_restored: true });
  assert.match(error.message, /The pack's files are as they were/);
  assert.deepEqual([state(dir), readdirSync(join(dir, "packs"))], [before, ["my private notes.md"]]);
  unchanged();
  await allow();
  assert.notEqual((await made(dir, ["chatgpt"])).commit, null);
});

test("a commit that was made stands, though Git reported a failure", { skip: process.platform === "win32" }, async (context) => {
  const dir = await gitBrain(context);
  const { tip } = await withBackup(dir);
  const unchanged = await userWork(dir);
  await hook(dir, "post-commit", "kill -9 $PPID");
  const data = await made(dir, ["chatgpt"]);
  assert.deepEqual([data.commit, data.backup.state, tip()], [git(dir, "rev-parse", "--short", "HEAD"), "done", git(dir, "rev-parse", "HEAD")]);
  assert.deepEqual(committedPaths(dir), pathsOf("chatgpt").sort());
  unchanged();
});

test("after a refused commit, a version somebody else staged since is named and left", async (context) => {
  const dir = await gitBrain(context);
  await made(dir, ["chatgpt"]);
  await renameArea(dir, "Customers");
  const before = index(dir).split("\n");
  const theirs = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: dir, input: "Theirs.\n", encoding: "utf8" }).trim();
  await hook(dir, "pre-commit", "cp .git/index .git/theirs", `GIT_INDEX_FILE=.git/theirs git update-index --cacheinfo 100644,${theirs},packs/chatgpt.md`, "mv -f .git/theirs .git/index", "echo 'no commits today' >&2", "exit 1");
  const error = await refused(dir, ["chatgpt"], "PACK_NOT_COMMITTED");
  assert.deepEqual(error.details, { reason: "no commits today", undone: null, staging_restored: false });
  assert.match(error.message, /packs\/chatgpt\.md/);
  assert.doesNotMatch(error.message, /packs\/chatgpt-short\.md|restore --staged/);
  assert.deepEqual(index(dir).split("\n").filter((line) => !before.includes(line)), [`100644 ${theirs} 0\tpacks/chatgpt.md`]);
});

test("a staging area that can't be set back is named with the command that clears it", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (context) => {
  const dir = await gitBrain(context);
  await made(dir, ["claude"]);
  await renameArea(dir, "Customers");
  const before = read(dir, "packs/claude.md");
  await hook(dir, "pre-commit", "chmod 555 .git", "echo 'no commits today' >&2", "exit 1");
  let error: Json;
  try { error = await refused(dir, ["claude"], "PACK_NOT_COMMITTED"); } finally { await chmod(join(dir, ".git"), 0o755); }
  rmSync(join(dir, ".git/index.lock"), { force: true });
  assert.equal(error.details.staging_restored, false);
  assert.equal(read(dir, "packs/claude.md"), before);
  const command = /`git (restore --staged -- .+?)`/.exec(error.message)![1]!;
  git(dir, ...command.split(" ").map((part) => part.replaceAll('"', "")));
  assert.equal(git(dir, "status", "--porcelain", "--", "packs"), "");
});

test("when Git's history can't be read after the attempt, whether a commit was made is said to be unknown", async (context) => {
  const dir = await gitBrain(context);
  const head = read(dir, ".git/HEAD");
  await hook(dir, "pre-commit", "echo 'ref: nowhere' > .git/HEAD", "echo 'no commits today' >&2", "exit 1");
  const error = await refused(dir, ["claude"], "PACK_NOT_COMMITTED");
  assert.deepEqual(error.details, { reason: "no commits today", undone: "unknown", staging_restored: false });
  assert.match(error.message, /Whether a commit was made isn't known/);
  assert.equal(there(dir, "packs"), false);
  await writeFile(join(dir, ".git/HEAD"), head);
});

test("Git's state: a merge, an ignored pack and no identity refuse before any write; a detached HEAD and a first commit go on", async (context) => {
  const dir = await gitBrain(context);
  const head = git(dir, "rev-parse", "HEAD");
  await writeFile(join(dir, ".git/MERGE_HEAD"), `${head}\n`);
  assert.equal((await refused(dir, ["claude"], "GIT_OPERATION_IN_PROGRESS")).message, "Git is in the middle of a merge. Finish it or abort it, then run brain pack again.");
  await rm(join(dir, ".git/MERGE_HEAD"));

  await writeFile(join(dir, ".gitignore"), "packs/\n");
  assert.deepEqual((await refused(dir, ["claude"], "BRAIN_DIRTY")).details.conflicts.map((entry: Json) => [entry.path, entry.reason]), [["packs/claude.md", "ignored"]]);
  await writeFile(join(dir, ".gitignore"), "_runs/\n");

  git(dir, "config", "user.name", "");
  assert.match((await refused(dir, ["claude"], "GIT_IDENTITY_MISSING")).message, /Then run brain pack again\. Nothing was written\.$/);
  git(dir, "config", "user.name", "T");
  assert.equal(there(dir, "packs"), false);

  await withBackup(dir);
  git(dir, "checkout", "-q", "--detach");
  const data = await made(dir, ["claude"]);
  assert.deepEqual([data.commit, data.backup], [git(dir, "rev-parse", "--short", "HEAD"), { state: "failed", reason: "the brain is not on its working branch" }]);
  assert.equal(git(dir, "rev-parse", "main"), head);

  git(dir, "checkout", "-q", "--orphan", "fresh");
  git(dir, "rm", "-r", "-q", "--cached", ".");
  git(dir, "branch", "-q", "-D", "main");
  await renameArea(dir, "Customers");
  const error = await refused(dir, ["claude"], "PACK_EDITED");
  assert.deepEqual(error.details.files, [{ path: "packs/claude.md", reason: "no-record", saved: false }]);
  await made(dir, ["claude", "--replace", error.details.replace]);
  assert.deepEqual([commits(dir), committedPaths(dir)], [1, ["packs/claude.md"]]);
});

test("a first commit that a hook changed is undone too", async (context) => {
  const dir = await fixtureCopy(context);
  git(dir, "init", "-q", "-b", "main");
  for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "T"], ["commit.gpgsign", "false"]]) git(dir, "config", key!, value!);
  await hook(dir, "pre-commit", "git add -- brain.json");
  const error = await refused(dir, ["claude"], "PACK_NOT_COMMITTED");
  assert.equal(error.details.undone, true);
  assert.throws(() => git(dir, "rev-parse", "--verify", "--quiet", "HEAD"));
  assert.deepEqual([index(dir), there(dir, "packs")], ["", false]);
});

test("a brain outside Git gets its files, no commit and no backup, and is asked about what can't be told", async (context) => {
  const dir = await fixtureCopy(context);
  const data = await made(dir, ["claude"]);
  assert.deepEqual([data.commit, data.backup, data.files.length], [null, null, 1]);
  assert.match(await said(dir, ["claude"]), /Your brain isn't in Git, so the pack has no saved history and no backup\./);
  await renameArea(dir, "Customers");
  const error = await refused(dir, ["claude"], "PACK_EDITED");
  assert.deepEqual(error.details.files, [{ path: "packs/claude.md", reason: "no-record", saved: false }]);
  await made(dir, ["claude", "--replace", error.details.replace]);
  assert.match(read(dir, "packs/claude.md"), /Customers/);
});

test("a brain inside a larger repository commits its own pack alone", async (context) => {
  const dir = await fixtureCopy(context);
  const top = dirname(dir);
  git(top, "init", "-q", "-b", "main");
  for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "T"], ["commit.gpgsign", "false"]]) git(top, "config", key!, value!);
  await writeFile(join(top, "outside.md"), "outside\n");
  git(top, "add", "outside.md");
  const data = await made(dir, ["claude"]);
  assert.deepEqual([committedPaths(top), data.commit === null], [["brain-acme/packs/claude.md"], false]);
  assert.equal(git(top, "status", "--porcelain", "--", "outside.md"), "A  outside.md");
});

test("Git or a pack's file that can't be read is said, never taken for missing or unedited", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (context) => {
  const dir = await gitBrain(context);
  await made(dir, ["claude"]);
  await renameArea(dir, "Customers");
  await chmod(join(dir, "packs/claude.md"), 0o000);
  try {
    assert.equal((await refused(dir, ["claude"], "PATH_UNREADABLE")).details.path, "packs/claude.md");
  } finally {
    await chmod(join(dir, "packs/claude.md"), 0o600);
  }
  const before = read(dir, "packs/claude.md");
  await writeFile(join(dir, ".git/HEAD"), "ref: nowhere\n");
  await refused(dir, ["claude"], "GIT_UNREADABLE");
  assert.equal(read(dir, "packs/claude.md"), before);
});
