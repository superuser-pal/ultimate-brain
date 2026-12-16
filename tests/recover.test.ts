import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { appendFile, chmod, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { openBrain } from "../src/lib/brain.ts";
import { commitJournaled } from "../src/lib/journal.ts";
import { appendLog } from "../src/lib/log.ts";
import { sha } from "../src/lib/restoration.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { brain, fixtureCopy } from "./helpers.ts";
import { interrupt } from "./interrupted-write.ts";

const NOW = "2031-03-10T09:00:00Z";
const CHANGED = "knowledge/references/row-level-security.md";
const CREATED = "reports/new-folder/pricing.md";
const REMOVED = "knowledge/concepts/unused.md";
const LOG = "log/2031-03.md";
const JOURNALS = "_journal";
const noPermissions = { skip: process.platform === "win32" || process.getuid?.() === 0 ? "chmod denies nothing here" : false };

type Json = Record<string, any>;

const git = (dir: string, ...args: string[]): string => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const read = (dir: string, path: string): string => readFileSync(join(dir, path), "utf8");
const recover = (dir: string) => brain(["recover", "--brain", dir, "--json"]);

async function put(dir: string, path: string, text: string): Promise<void> {
  await mkdir(dirname(join(dir, path)), { recursive: true });
  await writeFile(join(dir, path), text);
}

async function gitBrain(context: TestContext): Promise<string> {
  const dir = await fixtureCopy(context);
  await put(dir, REMOVED, "# Unused\n");
  const config = JSON.parse(read(dir, "brain.json")) as Json;
  config.settings = { ...config.settings, status_line: { show: "on" } };
  await put(dir, "brain.json", `${JSON.stringify(config, null, 2)}\n`);
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.com");
  git(dir, "config", "user.name", "T");
  git(dir, "config", "core.autocrlf", "false");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "fixture");
  return dir;
}

async function interruptedWrite(context: TestContext, left: "staged" | "unstaged" = "staged", options: { logBefore?: string } = {}): Promise<{ dir: string; op: string; before: Json }> {
  const dir = await gitBrain(context);
  if (options.logBefore !== undefined) {
    await put(dir, LOG, options.logBefore);
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", "log");
  }
  const before = snapshot(dir);
  const op = await interrupt(dir, async () => {
    const workspace = await Workspace.open(await openBrain({ brainFlag: dir }));
    workspace.writeText(CHANGED, `${read(dir, CHANGED)}\nFrom the write.\n`);
    workspace.writeText(CREATED, "# Pricing\n");
    await commitJournaled(dir, workspace, [{ op: "tidy", id: "-", title: "pricing" }], new Date(NOW), "Clean-up: pricing", { remove: [REMOVED] });
  }, left);
  return { dir, op, before };
}

function snapshot(dir: string): Json {
  const files: Json = {};
  const walk = (folder: string): void => {
    for (const entry of readdirSync(join(dir, folder), { withFileTypes: true })) {
      const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
      if (path === ".git") continue;
      if (entry.isDirectory()) { files[`${path}/`] = "folder"; walk(path); } else files[path] = sha(readFileSync(join(dir, path)));
    }
  };
  walk("");
  return files;
}

const staged = (dir: string): string => git(dir, "ls-files", "-s");

async function stopsUntouched(dir: string, expected: { op?: string | null; outcome: string; paths: Array<{ path: string | RegExp; reason: string }> }): Promise<Json> {
  const before = { files: snapshot(dir), index: staged(dir) };
  const run = await recover(dir);
  assert.equal(run.json.error?.code, "RECOVERY_NEEDED", run.stdout);
  assert.equal(run.code, 5);
  assert.deepEqual({ files: snapshot(dir), index: staged(dir) }, before, "nothing is restored or removed, and the journal is kept");
  const { details } = run.json.error;
  assert.equal(details.outcome, expected.outcome);
  if (expected.op !== undefined) assert.equal(details.op, expected.op);
  assert.deepEqual(details.paths.map((entry: Json) => entry.reason), expected.paths.map((entry) => entry.reason));
  expected.paths.forEach(({ path }, index) => typeof path === "string" ? assert.equal(details.paths[index].path, path) : assert.match(details.paths[index].path, path));
  assert.equal((await brain(["status", "--brain", dir, "--json"])).json.error.code, "RECOVERY_NEEDED", "other commands still refuse");
  return run.json.error;
}

async function recovers(dir: string, op: string, before: Json): Promise<void> {
  assert.deepEqual((await recover(dir)).json.data?.recovered, [{ op, action: "restored" }]);
  assert.deepEqual(snapshot(dir), before);
  assert.equal(git(dir, "status", "--porcelain"), "");
  const again = await recover(dir);
  assert.deepEqual(again.json.data.recovered, [], "a second call does nothing");
  assert.deepEqual(snapshot(dir), before);
}

async function oldJournal(dir: string, entries: Json[], op = "op-0000aaaa", written = NOW): Promise<void> {
  await put(dir, `${JOURNALS}/${op}.json`, `${JSON.stringify({ op, written, entries })}\n`);
}

for (const left of ["staged", "unstaged"] as const) {
  test(`an interrupted write that nobody touched since recovers without a question (${left})`, async (context) => {
    const { dir, op, before } = await interruptedWrite(context, left);
    assert.equal(existsSync(join(dir, REMOVED)), false);
    assert.equal(existsSync(join(dir, LOG)), true);
    await recovers(dir, op, before);
  });
}

test("a log the month already had goes back to what it was", async (context) => {
  const { dir, op, before } = await interruptedWrite(context, "staged", { logBefore: "<!-- GENERATED by brain. Append-only. -->\n\n- an earlier line\n" });
  assert.match(read(dir, LOG), /an earlier line\n- .* tidy /);
  await recovers(dir, op, before);
});

test("a write interrupted before it wrote a file, and a recovery interrupted halfway, both recover", async (context) => {
  const { dir, op, before } = await interruptedWrite(context);
  git(dir, "restore", "--source=HEAD", "--staged", "--worktree", "--", CHANGED, REMOVED);
  git(dir, "rm", "-q", "-f", "--cached", "--", CREATED);
  await recovers(dir, op, before);
});

test("a line added to the log since, by hand or by another session, is kept", async (context) => {
  for (const logBefore of [undefined, "<!-- GENERATED by brain. Append-only. -->\n\n- an earlier line\n"]) {
    const { dir, op, before } = await interruptedWrite(context, "staged", { logBefore });
    await appendLog(dir, new Date(NOW), [{ op: "note-new", id: "-", title: "from another session" }]);
    const error = await stopsUntouched(dir, { op, outcome: "not-restored", paths: [{ path: LOG, reason: "changed" }] });
    assert.ok(error.message.includes(LOG) && error.message.includes(`${op}.json`), "the message names the file and the journal");
    assert.doesNotMatch(error.message, /another session/, "and never quotes the file");
    if (logBefore === undefined) await rm(join(dir, LOG)); else git(dir, "restore", "--source=HEAD", "--staged", "--worktree", "--", LOG);
    await recovers(dir, op, before);
  }
});

const LATER: Array<[string, (dir: string) => Promise<unknown>, string, string]> = [
  ["an edit to a file the write changed", (dir) => appendFile(join(dir, CHANGED), "Mine.\n"), CHANGED, "changed"],
  ["an edit to a file the write created", (dir) => appendFile(join(dir, CREATED), "Mine.\n"), CREATED, "changed"],
  ["a file made again after the write removed it", (dir) => writeFile(join(dir, REMOVED), "# Mine\n"), REMOVED, "changed"],
  ["a file the user removed", (dir) => rm(join(dir, CHANGED)), CHANGED, "missing"],
  ["a version of their own in the staging area", async (dir) => {
    const ours = read(dir, CHANGED);
    await appendFile(join(dir, CHANGED), "Mine, staged.\n");
    git(dir, "add", "--", CHANGED);
    await writeFile(join(dir, CHANGED), ours);
  }, CHANGED, "staged"],
  ["a commit of their own with the new file", async (dir) => {
    git(dir, "commit", "-q", "-m", "mine", "--only", "--", CREATED);
    await appendFile(join(dir, CREATED), "Mine.\n");
  }, CREATED, "committed-since"],
];
for (const [what, change, path, reason] of LATER) {
  test(`${what} since the interruption is kept, and no other path is restored`, async (context) => {
    const { dir, op } = await interruptedWrite(context);
    await change(dir);
    await stopsUntouched(dir, { op, outcome: "not-restored", paths: [{ path, reason }] });
  });
}

test("deleting the journal, as the message offers, leaves every file as it is and the commands work again", async (context) => {
  const { dir, op } = await interruptedWrite(context);
  await appendFile(join(dir, CHANGED), "Mine.\n");
  const { message } = (await recover(dir)).json.error;
  assert.ok(message.includes(`delete ${JOURNALS}/${op}.json`), message);
  await rm(join(dir, JOURNALS, `${op}.json`));
  assert.equal((await brain(["status", "--brain", dir, "--json"])).code, 0);
  assert.match(read(dir, CHANGED), /From the write\.\nMine\.\n$/);
});

test("an older journal with no hash proves nothing: what differs is kept, and what is as committed needs nothing", async (context) => {
  const { dir, before } = await interruptedWrite(context);
  await rm(join(dir, JOURNALS), { recursive: true });
  const entries = [{ path: CHANGED, hash: sha(read(dir, CHANGED)), new: false }, { path: CREATED, hash: sha(read(dir, CREATED)), new: true }, { path: REMOVED, hash: null, new: false }, { path: LOG, hash: null, new: true }];
  await oldJournal(dir, entries);
  await stopsUntouched(dir, { op: "op-0000aaaa", outcome: "not-restored", paths: [{ path: REMOVED, reason: "no-proof" }, { path: LOG, reason: "no-proof" }] });
  git(dir, "restore", "--source=HEAD", "--staged", "--worktree", "--", REMOVED);
  git(dir, "rm", "-q", "-f", "--cached", "--", LOG);
  await rm(join(dir, LOG));
  await recovers(dir, "op-0000aaaa", before);
});

test("one journal that can't be proven stops the others too", async (context) => {
  const { dir } = await interruptedWrite(context);
  await put(dir, "reports/other.md", "# Other\n");
  await oldJournal(dir, [{ path: "reports/other.md", hash: null, new: true }], "op-ffffffff", "2031-03-11T09:00:00Z");
  await stopsUntouched(dir, { op: "op-ffffffff", outcome: "not-restored", paths: [{ path: "reports/other.md", reason: "no-proof" }] });
});

test("a commit with the Op trailer keeps the work, whatever the files hold since", async (context) => {
  const { dir, op } = await interruptedWrite(context);
  git(dir, "commit", "-q", "-m", `Clean-up: pricing\n\nOp: ${op}`);
  await appendFile(join(dir, CHANGED), "Mine.\n");
  const before = snapshot(dir);
  assert.deepEqual((await recover(dir)).json.data.recovered, [{ op, action: "committed" }]);
  const expected = Object.fromEntries(Object.entries(before).filter(([path]) => !path.startsWith(JOURNALS)));
  assert.deepEqual(snapshot(dir), expected);
});

test("a Git history that can't be read after the commit is unknown, not a missing commit", async (context) => {
  const { dir, op } = await interruptedWrite(context);
  git(dir, "commit", "-q", "-m", `Clean-up: pricing\n\nOp: ${op}`);
  const parent = git(dir, "rev-parse", "HEAD~1").trim();
  const object = join(dir, ".git", "objects", parent.slice(0, 2), parent.slice(2));
  await rename(object, `${object}.aside`);
  await stopsUntouched(dir, { op, outcome: "unknown", paths: [{ path: "the brain's history", reason: "unreadable" }] });
  assert.equal(existsSync(join(dir, CREATED)), true, "the committed file is still there");
  await rename(`${object}.aside`, object);
  assert.deepEqual((await recover(dir)).json.data.recovered, [{ op, action: "committed" }], "once it can be read, the commit is found");
});

test("a staging area that can't be read stops recovery before any change", async (context) => {
  const { dir, op } = await interruptedWrite(context);
  const index = await readFile(join(dir, ".git", "index"));
  await writeFile(join(dir, ".git", "index"), "not an index");
  const before = snapshot(dir);
  const { error } = (await recover(dir)).json;
  assert.deepEqual(error.details, { op, outcome: "unknown", paths: [{ path: "the staging area", reason: "unreadable" }] });
  assert.deepEqual(snapshot(dir), before);
  await writeFile(join(dir, ".git", "index"), index);
  assert.equal((await recover(dir)).code, 0);
});

test("one file that can't be read stops recovery before any change", async (context) => {
  const { dir, op } = await interruptedWrite(context);
  await rm(join(dir, CREATED));
  await mkdir(join(dir, CREATED));
  await stopsUntouched(dir, { op, outcome: "unknown", paths: [{ path: CREATED, reason: "unreadable" }] });
});

test("one file with no permission to read stops recovery before any change", noPermissions, async (context) => {
  const { dir, op } = await interruptedWrite(context);
  await chmod(join(dir, LOG), 0o000);
  const changed = read(dir, CHANGED);
  const run = await recover(dir);
  await chmod(join(dir, LOG), 0o644);
  assert.deepEqual(run.json.error.details, { op, outcome: "unknown", paths: [{ path: LOG, reason: "unreadable" }] });
  assert.equal(read(dir, CHANGED), changed);
  assert.equal(existsSync(join(dir, JOURNALS, `${op}.json`)), true);
  assert.equal((await recover(dir)).code, 0);
});

async function refusesAnUnreadableFolder(dir: string): Promise<void> {
  const run = await recover(dir);
  assert.equal(run.json.error?.code, "RECOVERY_NEEDED", run.stdout);
  assert.deepEqual(run.json.error.details, { op: null, outcome: "unknown", paths: [{ path: `${JOURNALS}/`, reason: "unreadable" }] });
  for (const args of [["status"], ["query", "pricing"], ["index"], ["note", "new"], ["recall"], ["inputs", "move"]]) {
    const refused = await brain([...args, "--brain", dir, "--json"]);
    assert.equal(refused.json.error?.code, "RECOVERY_NEEDED", `${args.join(" ")} can't rule out an interrupted write`);
    assert.match(refused.json.error.message, /can't be read/);
  }
  assert.equal((await brain(["secrets", "scan", "--brain", dir, "--json"])).code, 0, "secrets scan keeps working");
  const line = await brain(["status-line", "--brain", dir]);
  assert.equal(line.code, 0);
  assert.match(line.stdout, /recovery needed/);
}

test("a journal folder with no permission to read is unknown, not a brain with no journal", noPermissions, async (context) => {
  const { dir, op, before } = await interruptedWrite(context);
  const changed = read(dir, CHANGED);
  await chmod(join(dir, JOURNALS), 0o000);
  context.after(() => chmod(join(dir, JOURNALS), 0o755).catch(() => undefined));
  await refusesAnUnreadableFolder(dir);
  await chmod(join(dir, JOURNALS), 0o755);
  assert.equal(read(dir, CHANGED), changed);
  await recovers(dir, op, before);
});

test("a journal folder that isn't a folder is unknown on every system", async (context) => {
  const dir = await gitBrain(context);
  await writeFile(join(dir, JOURNALS), "");
  await refusesAnUnreadableFolder(dir);
  assert.equal(read(dir, JOURNALS), "");
});

test("a journal that can't be removed is not reported as a recovery", noPermissions, async (context) => {
  const { dir, op, before } = await interruptedWrite(context);
  await chmod(join(dir, JOURNALS), 0o555);
  const run = await recover(dir);
  await chmod(join(dir, JOURNALS), 0o755);
  assert.equal(run.json.error?.code, "RECOVERY_NEEDED", run.stdout);
  assert.equal(run.json.error.details.op, op);
  await recovers(dir, op, before);
});

test("a restore that fails names what is left, keeps the journal and can be run again", async (context) => {
  const { dir, op, before } = await interruptedWrite(context);
  await writeFile(join(dir, ".git", "index.lock"), "");
  const run = await recover(dir);
  assert.equal(run.json.error?.code, "RECOVERY_NEEDED", run.stdout);
  assert.equal(run.json.error.details.op, op);
  assert.equal(run.json.error.details.outcome, "not-restored");
  assert.deepEqual(run.json.error.details.paths.map((entry: Json) => entry.path).sort(), [CHANGED, CREATED, LOG, REMOVED].sort());
  assert.ok(run.json.error.details.paths.every((entry: Json) => entry.reason === "not-undone"));
  await rm(join(dir, ".git", "index.lock"));
  await recovers(dir, op, before);
});

test("a journal that names a path outside the brain, in either system's form, is refused whole", async (context) => {
  const dir = await gitBrain(context);
  const outside = join(dir, "..", "outside.md");
  await writeFile(outside, "not the brain's\n");
  const hash = sha("not the brain's\n");
  for (const path of ["../outside.md", "knowledge/../../outside.md", "..\\outside.md", "knowledge\\concepts\\outside.md", outside, "/outside.md", "C:\\outside.md", "C:/outside.md", "C:outside.md", "\\\\server\\share\\outside.md", "knowledge//outside.md", "./outside.md", ""]) {
    await oldJournal(dir, [{ path: CHANGED, hash, new: false }, { path, hash, new: true }]);
    await stopsUntouched(dir, { op: null, outcome: "unknown", paths: [{ path: `${JOURNALS}/op-0000aaaa.json`, reason: "unreadable" }] });
    assert.equal(readFileSync(outside, "utf8"), "not the brain's\n", path);
  }
});

test("a path is taken literally: a bracket in its name never reaches another file", async (context) => {
  const dir = await gitBrain(context);
  const bracket = "reports/plan [ab].md";
  const sibling = "reports/plan a.md";
  await put(dir, bracket, "# Plan\n");
  await put(dir, sibling, "# Sibling\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "plans");
  await appendFile(join(dir, bracket), "From the write.\n");
  await appendFile(join(dir, sibling), "Mine.\n");
  await oldJournal(dir, [{ path: bracket, hash: sha(read(dir, bracket)), new: false }]);
  assert.equal((await recover(dir)).code, 0);
  assert.equal(read(dir, bracket), "# Plan\n");
  assert.equal(read(dir, sibling), "# Sibling\nMine.\n");
});

test("a checkout with Windows line endings is as the last commit has it", async (context) => {
  const dir = await gitBrain(context);
  git(dir, "config", "core.autocrlf", "true");
  const crlf = read(dir, CHANGED).replaceAll("\n", "\r\n");
  await writeFile(join(dir, CHANGED), crlf);
  await oldJournal(dir, [{ path: CHANGED, hash: null, new: false }]);
  assert.deepEqual((await recover(dir)).json.data?.recovered, [{ op: "op-0000aaaa", action: "restored" }]);
  assert.equal(read(dir, CHANGED), crlf, "it needs nothing, so it isn't touched");
});

test("a brain inside a larger repository recovers its own files", async (context) => {
  const inner = await fixtureCopy(context);
  const outer = dirname(inner);
  git(outer, "init", "-q");
  git(outer, "config", "user.email", "t@example.com");
  git(outer, "config", "user.name", "T");
  git(outer, "add", "-A");
  git(outer, "commit", "-q", "-m", "fixture");
  const original = read(inner, CHANGED);
  await appendFile(join(inner, CHANGED), "From the write.\n");
  await oldJournal(inner, [{ path: CHANGED, hash: sha(read(inner, CHANGED)), new: false }]);
  assert.equal((await recover(inner)).code, 0);
  assert.equal(read(inner, CHANGED), original);
});
