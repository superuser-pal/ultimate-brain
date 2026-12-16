import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { AGREED_PATH, type AgreedEntry } from "../src/lib/agreed.ts";
import { openBrain } from "../src/lib/brain.ts";
import { BrainError } from "../src/lib/errors.ts";
import { commitJournaled, stagedEntries } from "../src/lib/journal.ts";
import { appendLog } from "../src/lib/log.ts";
import { sha, undoKept } from "../src/lib/restoration.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { faults, refusingCommits, stuckRestore } from "./faults.ts";
import { agreeAllNotes, brain, fixtureCopy } from "./helpers.ts";
import { interrupt } from "./interrupted-write.ts";

const NOW = "2031-03-10T09:00:00Z";
const CHANGED = "knowledge/references/row-level-security.md";
const CREATED = "reports/new-folder/pricing.md";
const LAST = "reports/zz-last.md";
const LOG = "log/2031-03.md";
const UNCOMMITTED = "A line nobody committed yet.\n";
const ENTRY = [{ op: "tidy", id: "-", title: "pricing" }];

type Json = Record<string, any>;

const git = (dir: string, ...args: string[]): string => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
const read = (dir: string, path: string): string => readFileSync(join(dir, path), "utf8");
const there = (dir: string, path: string): boolean => existsSync(join(dir, path));
const cli = (dir: string, ...args: string[]) => brain([...args, "--brain", dir, "--now", NOW, "--json"]);
const journals = (dir: string): string[] => there(dir, "_journal") ? readdirSync(join(dir, "_journal")).filter((name) => name.endsWith(".json")) : [];

async function gitBrain(context: TestContext): Promise<string> {
  const dir = await fixtureCopy(context);
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.com");
  git(dir, "config", "user.name", "T");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "fixture");
  return dir;
}

async function staged(dir: string): Promise<Workspace> {
  const workspace = await Workspace.open(await openBrain({ brainFlag: dir }));
  workspace.writeText(CHANGED, "Rewritten.\n");
  workspace.writeText(CREATED, "# Pricing\n");
  workspace.writeText(LAST, "# Last\n");
  return workspace;
}

async function failureOf(work: Promise<unknown>): Promise<BrainError & { details: Json }> {
  const error = await work.then(() => null, (failure: unknown) => failure);
  assert.ok(error instanceof BrainError, String(error));
  return error as BrainError & { details: Json };
}

async function batch(context: TestContext): Promise<{ dir: string; earlier: string; write: () => Promise<unknown> }> {
  const dir = await fixtureCopy(context);
  await writeFile(join(dir, CHANGED), `${read(dir, CHANGED)}${UNCOMMITTED}`);
  return { dir, earlier: read(dir, CHANGED), write: async () => (await staged(dir)).commit(ENTRY, new Date(NOW)) };
}

const lastFails = (call: string, path: string) => call === "link" && path.endsWith(LAST) ? new Error("no more room") : undefined;

test("a batch of notes that fails and is put back says so, keeps the first error and leaves nothing", async (context) => {
  const { dir, earlier, write } = await batch(context);
  faults(context, lastFails);
  const error = await failureOf(write());
  assert.equal(error.code, "INTERNAL");
  assert.equal(error.message, "The write failed and was rolled back: no more room");
  assert.deepEqual(error.details, { outcome: "restored", cause: { code: "INTERNAL", message: "no more room" } });
  assert.equal(read(dir, CHANGED), earlier, "with the text nobody had committed");
  assert.deepEqual([there(dir, dirname(CREATED)), there(dir, LAST), there(dir, LOG), there(dir, "_journal")], [false, false, false, false]);
});

test("a batch that can't be put back names the file, keeps its earlier text, holds the next write and recovers outside Git", async (context) => {
  const { dir, earlier, write } = await batch(context);
  let failing = false;
  const fault = faults(context, (call, path) => {
    const first = lastFails(call, path);
    if (first !== undefined) { failing = true; return first; }
    return failing && path.endsWith(CHANGED) ? new Error("read-only") : undefined;
  });
  const error = await failureOf(write());
  fault.stop();
  assert.equal(error.code, "RECOVERY_NEEDED");
  assert.match(error.message, /^The write failed: no more room\. Not every file is back as it was\. knowledge\/references\/row-level-security\.md: could not be put back\. Every other command waits until `brain recover`/);
  assert.doesNotMatch(error.message, /rolled back|nobody committed/);
  assert.deepEqual(error.details.paths, [{ path: CHANGED, reason: "not-undone" }]);
  assert.deepEqual([error.details.outcome, error.details.cause], ["not-restored", { code: "INTERNAL", message: "no more room" }]);
  assert.deepEqual([read(dir, CHANGED), there(dir, CREATED)], ["Rewritten.\n", false], "the report matches the files");

  const input = join(dir, "..", "notes.json");
  await writeFile(input, JSON.stringify({ notes: [{ type: "project", title: "Zeta site", frontmatter: { summary: "S.", area: "area-2m7c4h8n" }, body: "" }] }));
  const held = await cli(dir, "note", "new", "--input", input);
  assert.equal(held.json.error.code, "RECOVERY_NEEDED");
  assert.match(held.json.error.message, /run `brain recover`/);

  assert.deepEqual((await cli(dir, "recover")).json.data.recovered, [{ op: error.details.op, action: "restored" }]);
  assert.equal(read(dir, CHANGED), earlier);
  assert.equal(there(dir, "_journal"), false);
  assert.deepEqual((await cli(dir, "recover")).json.data.recovered, []);
  assert.equal((await cli(dir, "note", "new", "--input", input)).code, 0);
});

async function stuckInGit(context: TestContext): Promise<{ dir: string; op: string }> {
  const dir = await gitBrain(context);
  await writeFile(join(dir, CHANGED), `${read(dir, CHANGED)}${UNCOMMITTED}`);
  let failing = false;
  const fault = faults(context, (call, path) => {
    failing ||= lastFails(call, path) !== undefined;
    return failing && !path.includes("/_journal/") ? new Error("no more room") : undefined;
  });
  const { details } = await failureOf((await staged(dir)).commit(ENTRY, new Date(NOW)));
  fault.stop();
  return { dir, op: details.op };
}

test("the user's own git add -A never takes the journal, in a brain with no line for it in its .gitignore", async (context) => {
  const { dir, op } = await stuckInGit(context);
  assert.equal(there(dir, ".gitignore"), false);
  assert.match(read(dir, `_journal/${op}.json`), /nobody committed/);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "mine");
  assert.equal(git(dir, "ls-files", "--", "_journal"), "");
  assert.equal((await cli(dir, "recover")).code, 0);
  assert.match(read(dir, CHANGED), /nobody committed/);
  assert.equal(there(dir, "_journal"), false);
});

test("a journal that Git already tracks still recovers, and its removal shows as a change", async (context) => {
  const { dir, op } = await stuckInGit(context);
  git(dir, "add", "-f", "--", `_journal/${op}.json`);
  git(dir, "commit", "-q", "-m", "a journal", "--", "_journal");
  assert.deepEqual((await cli(dir, "recover")).json.data.recovered, [{ op, action: "restored" }]);
  assert.deepEqual([there(dir, "_journal"), there(dir, CREATED)], [false, false]);
  assert.match(git(dir, "status", "--porcelain"), new RegExp(`^ D _journal/${op}\\.json$`, "m"));
});

test("a journal edited to point outside the brain removes nothing there", async (context) => {
  const dir = await fixtureCopy(context);
  const outside = join(dir, "..", "outside");
  await mkdir(outside);
  await writeFile(join(outside, "mine.md"), "Mine.\n");
  await symlink(outside, join(dir, "areas", "linked"), "junction");
  await mkdir(join(dir, "_journal"));
  for (const path of ["../outside/mine.md", "areas/linked/mine.md"]) {
    await writeFile(join(dir, "_journal/op-0000aaaa.json"), JSON.stringify({ op: "op-0000aaaa", written: NOW, kept: [{ path, hash: sha("Mine.\n"), before: null }] }));
    const { error } = (await cli(dir, "recover")).json;
    assert.deepEqual([error.code, error.details.outcome], ["RECOVERY_NEEDED", "unknown"], path);
    await assert.rejects(undoKept(dir, { path, hash: sha("Mine.\n"), before: null }), { code: "OUTSIDE_ROOT" }, path);
    assert.equal(readFileSync(join(outside, "mine.md"), "utf8"), "Mine.\n", path);
  }
});

test("a file of the batch that changed meanwhile is kept, and its earlier text stays within reach", async (context) => {
  const { dir, earlier, write } = await batch(context);
  const fault = faults(context, (call, path) => {
    const first = lastFails(call, path);
    if (first !== undefined) writeFileSync(join(dir, CHANGED), "Mine.\n");
    return first;
  });
  const error = await failureOf(write());
  fault.stop();
  assert.ok(error.details.paths.some((entry: Json) => entry.path === CHANGED && entry.reason === "changed"));
  assert.deepEqual([read(dir, CHANGED), there(dir, CREATED)], ["Mine.\n", true]);
  const stopped = (await cli(dir, "recover")).json.error;
  assert.deepEqual(stopped.details.paths, [{ path: CHANGED, reason: "changed" }]);
  assert.match(stopped.message, /remove each file and run `brain recover` again/);
  assert.doesNotMatch(stopped.message, /git restore/, "the last commit doesn't have the earlier text");
  assert.equal(read(dir, CHANGED), "Mine.\n");
  await rm(join(dir, CHANGED));
  assert.equal((await cli(dir, "recover")).code, 0);
  assert.deepEqual([read(dir, CHANGED), there(dir, CREATED)], [earlier, false]);
});

test("a file that can't be read after the failure is unknown, not back", async (context) => {
  const { dir, write } = await batch(context);
  const fault = faults(context, (call, path) => {
    const first = lastFails(call, path);
    if (first !== undefined) { rmSync(join(dir, CHANGED)); mkdirSync(join(dir, CHANGED)); }
    return first;
  });
  const error = await failureOf(write());
  fault.stop();
  assert.deepEqual([error.code, error.details.outcome, error.details.paths], ["RECOVERY_NEEDED", "unknown", [{ path: CHANGED, reason: "unreadable" }]]);
  assert.match(error.message, /isn't known/);
  assert.equal(journals(dir).length, 1);
});

test("when not even the journal can be written, the command says that nothing holds other commands back", async (context) => {
  const { dir, write } = await batch(context);
  let failing = false;
  const fault = faults(context, (call, path) => {
    failing ||= lastFails(call, path) !== undefined;
    return failing ? new Error("no more room") : undefined;
  });
  const error = await failureOf(write());
  fault.stop();
  assert.deepEqual([error.code, error.details.op, error.details.outcome], ["INTERNAL", null, "not-restored"]);
  assert.match(error.message, /No journal could be left/);
  assert.doesNotMatch(error.message, /rolled back/);
  assert.deepEqual(error.details.paths.map((entry: Json) => entry.path).sort(), [CHANGED, CREATED].sort());
  assert.deepEqual([read(dir, CHANGED), there(dir, CREATED), journals(dir)], ["Rewritten.\n", true, []]);
});

test("a half-finished recovery goes on from where it stopped", async (context) => {
  const { dir, earlier, write } = await batch(context);
  let failing = false;
  const fault = faults(context, (call, path) => {
    const first = lastFails(call, path);
    if (first !== undefined) { failing = true; return first; }
    return failing && (path.endsWith(CHANGED) || path.endsWith(CREATED)) ? new Error("read-only") : undefined;
  });
  const { details } = await failureOf(write());
  assert.equal(details.paths.length, 2);
  fault.stop();
  const again = faults(context, (_call, path) => path.endsWith(CREATED) ? new Error("read-only") : undefined);
  const stopped = (await cli(dir, "recover")).json.error;
  assert.deepEqual(stopped.details, { op: details.op, outcome: "not-restored", paths: [{ path: CREATED, reason: "not-undone" }] });
  assert.equal(read(dir, CHANGED), earlier);
  const written = statSync(join(dir, CHANGED)).ino;
  again.stop();
  assert.equal((await cli(dir, "recover")).code, 0);
  assert.equal(statSync(join(dir, CHANGED)).ino, written, "the file already back isn't written again");
  assert.equal(there(dir, CREATED), false);
});

test("a journaled write that fails says what failed and what became of its files", async (context) => {
  const dir = await gitBrain(context);
  const write = async () => commitJournaled(dir, await staged(dir), ENTRY, new Date(NOW), "Clean-up: pricing");
  const allow = await refusingCommits(dir);
  const back = await failureOf(write());
  await allow();
  assert.match(back.message, /^The write failed and was rolled back: .*no commits today/s);
  assert.equal(back.details.outcome, "restored");
  assert.deepEqual([git(dir, "status", "--porcelain"), there(dir, "_journal")], ["", false]);

  const fault = faults(context, stuckRestore(dir, LAST));
  const stuck = await failureOf(write());
  fault.stop();
  assert.equal(stuck.code, "RECOVERY_NEEDED");
  assert.doesNotMatch(stuck.message, /rolled back/);
  assert.deepEqual([stuck.details.outcome, stuck.details.cause.message], ["not-restored", "no more room"]);
  assert.deepEqual(stuck.details.paths, [{ path: CHANGED, reason: "not-undone" }, { path: CREATED, reason: "not-undone" }]);
  assert.deepEqual([read(dir, CHANGED), there(dir, CREATED), there(dir, LAST)], ["Rewritten.\n", true, false], "the report matches the files");
  assert.deepEqual(journals(dir), [`${stuck.details.op}.json`], "one journal, not two");
  assert.equal((await cli(dir, "index")).json.error.code, "RECOVERY_NEEDED");

  fault.unlock();
  assert.equal((await cli(dir, "recover")).code, 0);
  assert.equal(git(dir, "status", "--porcelain"), "");
  await write();
  assert.equal(git(dir, "log", "--oneline").trim().split("\n").length, 2);
});

test("a failure after the commit leaves the work committed, and it isn't done again", async (context) => {
  const dir = await gitBrain(context);
  await mkdir(join(dir, ".git", "hooks"), { recursive: true });
  await writeFile(join(dir, ".git", "hooks", "post-commit"), "#!/bin/sh\nhead -c 20000000 /dev/zero | tr '\\0' 'x' >&2\n", { mode: 0o755 });
  const op = await commitJournaled(dir, await staged(dir), ENTRY, new Date(NOW), "Clean-up: pricing");
  assert.match(git(dir, "log", "-1", "--format=%B"), new RegExp(`Op: ${op}`));
  assert.deepEqual([git(dir, "status", "--porcelain"), there(dir, "_journal"), read(dir, CHANGED)], ["", false, "Rewritten.\n"]);
});

test("a pack that fails says whether the earlier one is back, byte for byte", async (context) => {
  const dir = await fixtureCopy(context);
  await mkdir(join(dir, "packs"));
  const earlier = Buffer.from([0x45, 0xff, 0xfe, 0x0a]);
  await writeFile(join(dir, "packs/chatgpt.md"), earlier);
  const answer = (await cli(dir, "pack", "chatgpt")).json.error.details.replace;
  const pack = () => cli(dir, "pack", "chatgpt", "--replace", answer);
  let failing = false;
  const short = (path: string) => path.endsWith("packs/chatgpt-short.md");
  const first = faults(context, (_call, path) => short(path) ? new Error("no more room") : undefined);
  const back = (await pack()).json.error;
  first.stop();
  assert.deepEqual([back.code, back.message, back.details.outcome], ["INTERNAL", "The write failed and was rolled back: no more room", "restored"]);
  assert.deepEqual([readFileSync(join(dir, "packs/chatgpt.md")), there(dir, "_journal")], [earlier, false]);

  const second = faults(context, (_call, path) => {
    if (short(path)) failing = true;
    return short(path) || (failing && path.endsWith("packs/chatgpt.md")) ? new Error("no more room") : undefined;
  });
  const stuck = (await pack()).json.error;
  second.stop();
  assert.equal(stuck.code, "RECOVERY_NEEDED");
  assert.deepEqual([stuck.details.outcome, stuck.details.paths, stuck.details.cause.message], ["not-restored", [{ path: "packs/chatgpt.md", reason: "not-undone" }], "no more room"]);
  assert.notDeepEqual(readFileSync(join(dir, "packs/chatgpt.md")), earlier);
  assert.equal((await pack()).json.error.code, "RECOVERY_NEEDED");
  assert.equal((await cli(dir, "recover")).code, 0);
  assert.deepEqual([readFileSync(join(dir, "packs/chatgpt.md")), there(dir, "_journal")], [earlier, false]);
  assert.equal((await pack()).code, 0);
});

test("a log that can't be written puts the notes back and keeps the lines it had", async (context) => {
  const { dir, earlier, write } = await batch(context);
  await appendLog(dir, new Date(NOW), [{ op: "note-new", id: "-", title: "from another session" }]);
  const log = read(dir, LOG);
  const fault = faults(context, (call, path) => call === "appendFile" && path.endsWith(LOG) ? new Error("no more room") : undefined);
  const error = await failureOf(write());
  fault.stop();
  assert.equal(error.details.outcome, "restored");
  assert.deepEqual([read(dir, LOG), read(dir, CHANGED), there(dir, CREATED)], [log, earlier, false]);
});

test("the agreed state counts as new when the write creates it, so recovery removes it without a question", async (context) => {
  const dir = await fixtureCopy(context);
  await agreeAllNotes(dir);
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.com");
  git(dir, "config", "user.name", "T");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "fixture");
  const workspace = await Workspace.open(await openBrain({ brainFlag: dir }));
  const id = workspace.notes[0]!.id;
  assert.equal(workspace.tracksAgreed(), true);
  workspace.setAgreed(id, { agreed: { title: "0123456789abcdef" } } as AgreedEntry);
  git(dir, "rm", "-q", "--", AGREED_PATH);
  git(dir, "commit", "-q", "-m", "gone meanwhile");
  assert.equal(stagedEntries(workspace)[0]!.new, true);
  const op = await interrupt(dir, () => commitJournaled(dir, workspace, [], new Date(NOW), "state"));
  assert.equal(there(dir, AGREED_PATH), true);
  assert.deepEqual((await cli(dir, "recover")).json.data?.recovered, [{ op, action: "restored" }]);
  assert.equal(there(dir, AGREED_PATH), false);
});
