import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { inputId } from "../src/lib/inputs-ledger.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { excludableDecision } from "./exclusion-fixture.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

type Json = Record<string, any>;

const BEFORE = "2026-12-10T05:00:00Z";
const SLOT = "2026-12-10T06:30:00Z";
const STARTED = "2026-12-10T06:31:00Z";
const DURING = "2026-12-10T06:35:00Z";
const ENDED = "2026-12-10T06:44:00Z";
const AFTER = "2026-12-10T07:30:00Z";
const NOW = "2026-12-10T08:00:00Z";
const PAGE = "6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d";
const MINUTES_PAGE = "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e";
const SOURCE_TEXT = "The supplier quoted 41,500 for the pilot";
const SOURCE_TITLE = "Re: pilot quote from the supplier";
const SUPABASE = "knowledge/decisions/2026-12-03-use-supabase-for-auth.md";

function git(dir: string, args: string[], at = BEFORE): string {
  return execFileSync("git", args, {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at, GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.invalid", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.invalid" },
  });
}

function commit(dir: string, message: string, at: string): string {
  git(dir, ["add", "-A"], at);
  git(dir, ["commit", "-q", "--allow-empty", "-m", message], at);
  return git(dir, ["rev-parse", "HEAD"], at).trim();
}

async function cli(dir: string, args: string[], json = true): Promise<{ code: number; out: string; reply: Json | null }> {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const write = (value: unknown) => out.push(String(value));
  const code = await runCli([...args, "--brain", dir, "--now", NOW, ...(json ? ["--json"] : [])], { io: { stdout: { write }, stderr: { write } }, env: {}, homeDirectory: join(dir, "..", "home"), hostname: "this-host" });
  const text = out.join("");
  return { code, out: text, reply: json ? JSON.parse(text) : null };
}

async function show(dir: string, run = "last"): Promise<Json> {
  const { reply } = await cli(dir, ["schedule", "show", "--run", run]);
  assert.equal(reply!.ok, true, JSON.stringify(reply));
  return reply!;
}

async function newBrain(context: TestContext): Promise<string> {
  const dir = await fixtureCopy(context);
  git(dir, ["init", "-q", "-b", "main"]);
  await appendFile(join(dir, ".git", "info", "exclude"), "_runs/\n");
  commit(dir, "The brain before the run", BEFORE);
  return dir;
}

async function recordRun(dir: string, run: Json, job = "catch-up"): Promise<void> {
  await mkdir(join(dir, "_runs"), { recursive: true });
  await writeFile(join(dir, "_runs", `${job}.json`), `${JSON.stringify({ version: 1, job, bound: null, dismissed_to: null, runs: [run] }, null, 2)}\n`);
}

async function recordLedger(dir: string, inputs: Json, places: Json = { notion: { state: "listed" }, "drop-folder": { state: "listed" } }): Promise<void> {
  const ledger = { id: "led-7k2m9q4x", mode: "unattended", only: null, slot: SLOT, attempts: [STARTED], touched: ENDED, snapshot: null, places, inputs, steps_failed: [], finished: null, logged: true, counts: null };
  await writeFile(join(dir, "_runs", "inputs.json"), `${JSON.stringify({ version: 1, ledgers: [ledger] }, null, 2)}\n`);
}

const input = (key: string, kind: string, place: string, closing: Json) => [inputId(key), { key, kind, place, at: BEFORE, before: null, ...closing }];

async function setFrontmatter(dir: string, path: string, lines: string): Promise<void> {
  const text = await readFile(join(dir, path), "utf8");
  await writeFile(join(dir, path), text.replace(/^---\n/, `---\n${lines}`));
}

async function treeDigest(dir: string): Promise<Map<string, string>> {
  const digests = new Map<string, string>();
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    digests.set(path, createHash("sha256").update(await readFile(path)).digest("hex"));
  }
  return digests;
}

async function finishedRun(dir: string): Promise<{ created: string; proposal: string; commits: string[] }> {
  const note = await cli(dir, ["note", "new", "--input", await inputFile(dir, { notes: [{ type: "decision", title: "Keep the pilot small", frontmatter: { summary: "s", date: "2026-12-10", assessment: "accepted", projects: ["prj-9x4t1b7e"], sources: ["mtg-8c4n2p7w"] }, body: "## Decision\nKeep it small.\n" }] })]);
  assert.equal(note.reply!.ok, true, note.out);
  const created = note.reply!.data.created[0].id as string;
  await mkdir(join(dir, "sources", "gmail"), { recursive: true });
  await writeFile(join(dir, "sources", "gmail", "2026-12-10-pilot-quote.md"), `---\nid: src-5p8q2r4t\ntype: source\ntitle: "${SOURCE_TITLE}"\nsource_key: app:gmail:msg-1\nkind: email\ncaptured: 2026-12-10\n---\n${SOURCE_TEXT}.\n`);
  const first = commit(dir, "ingest: the pilot quote", DURING);
  await setFrontmatter(dir, SUPABASE, `notion: ${PAGE}\nlast_synced: 2026-12-10T06:40:00Z\n`);
  const proposalText = (await readFile(join(dir, "_proposals", "2026-12-03-acme-launch-jan-feb.md"), "utf8")).replace("id: prp-4n8c2w7t", "id: prp-6t2w8c4n").replace("status: applied", "status: pending");
  await writeFile(join(dir, "_proposals", "2026-12-10-pilot-budget.md"), proposalText);
  await appendFile(join(dir, "log", "2026-12.md"), `- 2026-12-10T06:41:00Z minutes-written - "" page=${MINUTES_PAGE} items=2 passing=2 mode=unattended\n`);
  const second = commit(dir, "publish: one page", "2026-12-10T06:42:00Z");
  return { created, proposal: "prp-6t2w8c4n", commits: [first, second] };
}

async function inputFile(dir: string, value: unknown): Promise<string> {
  const file = join(dir, "..", `input-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify(value));
  return file;
}

test("a finished run: its notes, the page it wrote, the question it left, what it didn't take in, and how to undo each (CC-541)", async (context) => {
  const dir = await newBrain(context);
  const { created, proposal, commits } = await finishedRun(dir);
  await recordRun(dir, { id: "run-7k2m9q4x", slot: SLOT, started: STARTED, ended: ENDED, outcome: "complete", nothing: false, says: `Took in ${SOURCE_TEXT}.` });
  await recordLedger(dir, Object.fromEntries([
    input("app:gmail:msg-1", "pulled", "pull:gmail", { outcome: "taken", source: "src-5p8q2r4t", notes: 1 }),
    input(`notion:${PAGE}`, "row", "notion", { outcome: "deferred", reason: "budget" }),
    input(`file:sha256:${"c".repeat(64)}`, "file", "drop-folder", { outcome: "deferred", reason: "question", code: "PRE_CHECK" }),
  ]));
  const reply = await show(dir);
  const data = reply.data;
  assert.deepEqual(data.run, { id: "run-7k2m9q4x", job: "catch-up", slot: SLOT, started: STARTED, ended: ENDED, outcome: "complete", nothing: false });
  assert.equal(data.git, "read");
  assert.equal(data.ledger, "found");
  assert.deepEqual(data.commits, commits);
  const byId = new Map<string, Json>(data.notes.map((note: Json) => [note.id, note]));
  assert.deepEqual(byId.get(created), { id: created, type: "decision", change: "created", title: "Keep the pilot small", path: byId.get(created)!.path, shown: "whole", undo: "remove", before: null });
  assert.match(byId.get(created)!.path, /^knowledge\/decisions\//);
  assert.deepEqual(byId.get("dec-7k2m9q4x"), { id: "dec-7k2m9q4x", type: "decision", change: "changed", title: "Use Supabase for auth", path: SUPABASE, shown: "whole", undo: "restore", before: commits[0] });
  assert.deepEqual(byId.get("src-5p8q2r4t"), { id: "src-5p8q2r4t", type: "source", change: "created", title: null, path: null, shown: "id", undo: "remove", before: null });
  assert.ok(data.notes.every((note: Json) => !note.id.startsWith("prp-")));
  assert.deepEqual(data.pages, [
    { id: "dec-7k2m9q4x", type: "decision", page: PAGE, what: "note" },
    { id: null, type: null, page: MINUTES_PAGE, what: "minutes" },
  ]);
  assert.deepEqual(data.questions, [{ id: proposal, status: "pending" }]);
  assert.deepEqual(new Set(data.left.map((item: Json) => `${item.kind} ${item.state} ${item.reason}`)), new Set(["row left budget", "file skipped PRE_CHECK"]));
  assert.deepEqual(data.failed_places, []);
  const text = JSON.stringify(reply);
  for (const secret of [SOURCE_TEXT, SOURCE_TITLE, "Took in"]) assert.ok(!text.includes(secret), secret);

  const human = await cli(dir, ["schedule", "show", "--run", "run-7k2m9q4x"], false);
  assert.equal(human.code, 0);
  assert.match(human.out, /^The catch-up for 2026-12-10 06:30 \(run-7k2m9q4x\): complete\.\n/);
  assert.match(human.out, /Notes changed:\n/);
  assert.match(human.out, /created decision .* "Keep the pilot small"/);
  assert.match(human.out, /Notion pages written:\n/);
  assert.match(human.out, /Questions left:\n {2}- proposal prp-6t2w8c4n: pending/);
  assert.match(human.out, /Not taken in:\n/);
  assert.match(human.out, /To undo:\n/);
  assert.ok(!human.out.includes(SOURCE_TEXT) && !human.out.includes(SOURCE_TITLE));
});

test("the command writes nothing: the brain, its Git folder and _runs/ are the same bytes after it (CC-541)", async (context) => {
  const dir = await newBrain(context);
  await finishedRun(dir);
  await recordRun(dir, { id: "run-7k2m9q4x", slot: SLOT, started: STARTED, ended: ENDED, outcome: "complete", nothing: false, says: "Done." });
  await recordLedger(dir, {});
  const before = await treeDigest(dir);
  await show(dir);
  await cli(dir, ["schedule", "show", "--run", "last"], false);
  assert.deepEqual(await treeDigest(dir), before);
});

test("a run that stopped half way shows what it committed and the inputs it left open (CC-541)", async (context) => {
  const dir = await newBrain(context);
  await mkdir(join(dir, "sources", "gmail"), { recursive: true });
  await writeFile(join(dir, "sources", "gmail", "2026-12-10-pilot-quote.md"), `---\nid: src-5p8q2r4t\ntype: source\ntitle: "${SOURCE_TITLE}"\nsource_key: app:gmail:msg-1\nkind: email\ncaptured: 2026-12-10\n---\n${SOURCE_TEXT}.\n`);
  const only = commit(dir, "ingest: one of two", DURING);
  await recordRun(dir, { id: "run-2p9f6h1r", slot: SLOT, started: STARTED, ended: ENDED, outcome: "failed", reason: "died" });
  await recordLedger(dir, Object.fromEntries([
    input("app:gmail:msg-1", "pulled", "pull:gmail", { outcome: null }),
    input("app:gmail:msg-2", "pulled", "pull:gmail", { outcome: null }),
  ]), { notion: { state: "failed", reason: "unreachable" }, "drop-folder": { state: "listed" } });
  const { data } = await show(dir, "run-2p9f6h1r");
  assert.equal(data.run.outcome, "failed");
  assert.equal(data.run.reason, "died");
  assert.deepEqual(data.commits, [only]);
  assert.deepEqual(data.notes.map((note: Json) => [note.id, note.change, note.undo]), [["src-5p8q2r4t", "created", "remove"]]);
  assert.deepEqual(data.left.map((item: Json) => [item.state, item.reason]), [["open", null], ["open", null]]);
  assert.deepEqual(data.failed_places, ["notion:unreachable"]);
  const human = await cli(dir, ["schedule", "show", "--run", "run-2p9f6h1r"], false);
  assert.match(human.out, /: failed \(died\)\./);
  assert.match(human.out, /notion:unreachable: couldn't be read/);
});

test("a run that changed nothing says so, and a weekly review has no ledger (CC-541)", async (context) => {
  const dir = await newBrain(context);
  await recordRun(dir, { id: "run-4n8c2w7t", slot: SLOT, started: STARTED, ended: ENDED, outcome: "complete", nothing: true, says: "Nothing new." }, "weekly-review");
  const { data } = await show(dir);
  assert.equal(data.run.id, "run-4n8c2w7t");
  assert.equal(data.run.job, "weekly-review");
  assert.equal(data.ledger, "none");
  assert.equal(data.left, null);
  assert.deepEqual([data.commits, data.notes, data.pages, data.questions], [[], [], [], []]);
  const human = await cli(dir, ["schedule", "show", "--run", "last"], false);
  assert.match(human.out, /^The weekly review for 2026-12-10 06:30 \(run-4n8c2w7t\): complete\.\nIt changed nothing\.\n$/);
});

test("no run yet is no error, and a run id the logs don't hold is UNKNOWN_ID (CC-541)", async (context) => {
  const dir = await newBrain(context);
  const { data } = await show(dir);
  assert.equal(data.run, null);
  assert.deepEqual([data.notes, data.pages, data.questions, data.left], [[], [], [], []]);
  const human = await cli(dir, ["schedule", "show", "--run", "last"], false);
  assert.equal(human.out, "No scheduled run is recorded on this computer yet.\n");
  const unknown = await cli(dir, ["schedule", "show", "--run", "run-zzzzzzzz"]);
  assert.equal(unknown.reply!.ok, false);
  assert.equal(unknown.reply!.error.code, "UNKNOWN_ID");
  const paused = await recordRun(dir, { id: "run-9x4t1b7e", slot: SLOT, started: STARTED, ended: STARTED, outcome: "paused" }).then(() => show(dir));
  assert.equal(paused.data.run, null);
});

for (const [shape, withLive] of [["restricted whole", false], ["with a restricted part, its title withheld", true]] as const) test(`a withheld note, ${shape}, is shown by its type and id only, and its page by null (CC-541)`, async (context) => {
  const dir = await newBrain(context);
  const { note, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e", withLive);
  commit(dir, "a decision before the run", BEFORE);
  await setFrontmatter(dir, note.path, `notion: ${PAGE}\nlast_synced: 2026-12-10T06:40:00Z\n`);
  commit(dir, "publish: the decision", DURING);
  await exclude();
  commit(dir, "exclude a passage", AFTER);
  await recordRun(dir, { id: "run-7k2m9q4x", slot: SLOT, started: STARTED, ended: ENDED, outcome: "complete", nothing: false });
  await recordLedger(dir, {});
  const reply = await show(dir);
  const shown = reply.data.notes.find((item: Json) => item.id === note.id);
  assert.deepEqual(shown, { id: note.id, type: "decision", change: "changed", title: null, path: null, shown: "withheld", undo: "restore", before: shown.before });
  assert.deepEqual(reply.data.pages, [{ id: note.id, type: "decision", page: null, what: "note" }]);
  const text = JSON.stringify(reply);
  for (const secret of ["Pricing call", "Pricing was 95,000", note.path]) assert.ok(!text.includes(secret), secret);
  const human = await cli(dir, ["schedule", "show", "--run", "last"], false);
  assert.match(human.out, new RegExp(`changed decision ${note.id}, title withheld`));
  assert.ok(!human.out.includes("Pricing call"));
});

test("a note changed after the run is not offered back, and a clean-up commit is undone by its proposal (CC-541)", async (context) => {
  const dir = await newBrain(context);
  await setFrontmatter(dir, SUPABASE, "notion_note: x\n");
  git(dir, ["add", "-A"], DURING);
  git(dir, ["commit", "-q", "-m", "Tidy: pair half\n\nCleanup: prp-4n8c2w7t"], DURING);
  await writeFile(join(dir, "knowledge", "decisions", "2026-10-01-use-firebase-for-auth.md"), (await readFile(join(dir, "knowledge", "decisions", "2026-10-01-use-firebase-for-auth.md"), "utf8")).replace(/\n$/, "\nA line.\n"));
  commit(dir, "ingest: a line", DURING);
  await appendFile(join(dir, "knowledge", "decisions", "2026-10-01-use-firebase-for-auth.md"), "Your own line.\n");
  commit(dir, "your own edit", AFTER);
  await recordRun(dir, { id: "run-7k2m9q4x", slot: SLOT, started: STARTED, ended: ENDED, outcome: "complete", nothing: false });
  await recordLedger(dir, {});
  const { data } = await show(dir);
  const undo = Object.fromEntries(data.notes.map((note: Json) => [note.id, [note.undo, note.proposal]]));
  assert.deepEqual(undo["dec-7k2m9q4x"], ["cleanup", "prp-4n8c2w7t"]);
  assert.deepEqual(undo["dec-2p9f6h1r"], ["changed-since", undefined]);
});

test("Git that can't be read is never a run that changed nothing (CC-541)", async (context) => {
  const dir = await newBrain(context);
  await recordRun(dir, { id: "run-7k2m9q4x", slot: SLOT, started: STARTED, ended: ENDED, outcome: "complete", nothing: false });
  await recordLedger(dir, {});
  await rm(join(dir, ".git"), { recursive: true, force: true });
  const reply = await show(dir);
  assert.equal(reply.data.git, "unreadable");
  assert.deepEqual([reply.data.commits, reply.data.notes, reply.data.questions], [null, null, null]);
  assert.deepEqual(reply.warnings.map((warning: Json) => warning.code), ["RUN_CHANGES_UNREADABLE"]);
  const human = await cli(dir, ["schedule", "show", "--run", "last"], false);
  assert.ok(!human.out.includes("It changed nothing."));
});
