import assert from "node:assert/strict";
import { fork, spawn, type ChildProcess } from "node:child_process";
import { mkdir, readdir, readFile, utimes, writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { inputId } from "../src/lib/inputs-ledger.ts";
import { RECORDS_LOCK_PATH } from "../src/lib/records-lock.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";
import { bench, EDITED, NOW as PULL_NOW } from "./pull-bench.ts";
import { emptyReplies } from "./pull-fixture.ts";

type Json = Record<string, any>;
interface Said { event: string; record?: string; code?: number; json?: Json; error?: { code?: string } }

const RACER = join(import.meta.dirname, "records-racer.ts");
const INBOX = "a1000000-0000-4000-8000-00000000000c";
const DAY = "2026-12-10";
const at = (time: string) => `${DAY}T${time}:00Z`;
const row = (number: number) => `c5000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const idOf = (page: string) => inputId(`notion:${page}`);

class Racer {
  readonly child: ChildProcess;
  private said: Said[] = [];
  private used = new Set<number>();
  private wake: () => void = () => undefined;

  constructor(args: string[]) {
    this.child = fork(RACER, args, { execArgv: ["--experimental-strip-types", "--no-warnings"], stdio: ["ignore", "ignore", "inherit", "ipc"] });
    this.child.on("message", (message) => {
      this.said.push(message as Said);
      this.wake();
    });
  }

  async next(...events: string[]): Promise<Said> {
    for (;;) {
      const index = this.said.findIndex((said, at) => !this.used.has(at) && events.includes(said.event));
      if (index !== -1) {
        this.used.add(index);
        return this.said[index]!;
      }
      await new Promise<void>((resolve) => { this.wake = resolve; });
    }
  }

  tell(word: string): void {
    this.child.send(word);
  }
}

async function race(context: TestContext, first: string[], second: string[]): Promise<[Said, Said]> {
  const racers = [new Racer(first), new Racer(second)];
  context.after(() => racers.forEach((racer) => racer.child.kill()));
  const read = await Promise.all(racers.map((racer) => racer.next("read", "done")));
  assert.deepEqual(read.map((said) => said.event), ["read", "read"], `both are held once each has read the record: ${JSON.stringify(read)}`);
  racers.forEach((racer) => racer.tell("go"));
  const done = await Promise.all(racers.map((racer) => racer.next("done")));
  return [done[0]!, done[1]!];
}

async function cli(dir: string, home: string, args: string[], time: string): Promise<{ code: number; json: Json }> {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const code = await runCli([...args, "--brain", dir, "--now", time, "--json"], { io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } }, env: {}, homeDirectory: home });
  return { code, json: JSON.parse(out.join("")) };
}

function inboxRow(page: string): Json {
  const text = (value: string) => ({ type: "rich_text", rich_text: value === "" ? [] : [{ type: "text", plain_text: value }] });
  return {
    object: "page", id: page, created_time: at("05:00"), last_edited_time: at("05:30"), in_trash: false, archived: false,
    parent: { type: "database_id", database_id: INBOX },
    properties: {
      Name: { type: "title", title: [{ type: "text", plain_text: "A capture" }] },
      "Brain Status": { type: "status", status: { name: "Ready" } },
      Kind: { type: "select", select: null },
      "Brain ID": text(""), "Document asked": { type: "checkbox", checkbox: false }, "Only keep": text(""), "What changed": text(""), "What to fix": text(""),
      "Changed from": { type: "relation", relation: [], has_more: false }, Files: { type: "files", files: [] },
    },
  };
}

async function ledgerWithTwoInputs(context: TestContext) {
  const dir = await fixtureCopy(context);
  const home = join(dir, "..", "home");
  await mkdir(home, { recursive: true });
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.notion.databases.inbox = INBOX;
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const folder = join(home, "pull");
  await emptyReplies(dir, folder, at("06:30"));
  const inbox = join(folder, "inbox.ready.1.json");
  await writeFile(inbox, JSON.stringify({ object: "list", results: [inboxRow(row(1)), inboxRow(row(2))], has_more: false, next_cursor: null }));
  const meetings = join(folder, "meetings.ready.1.json");
  await writeFile(meetings, JSON.stringify({ object: "list", results: [], has_more: false, next_cursor: null }));
  for (const file of [inbox, meetings]) await utimes(file, new Date(at("06:30")), new Date(at("06:30")));
  const snapshot = join(home, "snapshot.json");
  assert.equal((await cli(dir, home, ["sync", "snapshot", "--input", folder, "--output", snapshot], at("06:30"))).code, 0);
  const listed = await cli(dir, home, ["inputs", "list", "--unattended", "--snapshot", snapshot], at("06:30"));
  assert.equal(listed.code, 0, JSON.stringify(listed.json));
  return { dir, home, run: listed.json.data.run as string };
}

const ledgerOf = async (dir: string) => JSON.parse(await readFile(join(dir, "_runs", "inputs.json"), "utf8")).ledgers.at(-1);
const closeArgs = (dir: string, home: string, run: string, page: string) => ["cli", dir, home, at("06:40"), "inputs", "close", idOf(page), "--run", run, "--deferred", "failed"];

for (let round = 1; round <= 3; round += 1) {
  test(`two inputs close on one ledger at the same moment: one writes and the other is WRITE_CONFLICT, never a lost close (CC-640, round ${round})`, { timeout: 60_000 }, async (context) => {
    const { dir, home, run } = await ledgerWithTwoInputs(context);
    const done = await race(context, closeArgs(dir, home, run, row(1)), closeArgs(dir, home, run, row(2)));
    const codes = done.map((said) => said.code);
    const winner = codes.indexOf(0);
    assert.notEqual(winner, -1, "one close is written");
    const loser = done[1 - winner]!;
    assert.equal(loser.json?.error?.code, "WRITE_CONFLICT", "the other is refused, not lost");
    const inputs = (await ledgerOf(dir)).inputs;
    assert.equal(inputs[idOf(row(winner + 1))].outcome, "deferred");
    assert.equal(inputs[idOf(row(2 - winner))].outcome, null, "the refused close left its input open");
    await assert.rejects(readFile(join(dir, RECORDS_LOCK_PATH)), "no lock is left behind");
  });
}

test("a sync snapshot and a sync record at the same moment keep both writes in _runs/sync.json (CC-640)", { timeout: 60_000 }, async (context) => {
  const dir = await fixtureCopy(context);
  const home = join(dir, "..", "home");
  await mkdir(join(dir, "_runs"), { recursive: true });
  const older = { digest: `sha256:${"a".repeat(64)}`, as_of: at("06:00"), read_from: at("05:58") };
  const newer = { digest: `sha256:${"b".repeat(64)}`, as_of: at("07:00"), read_from: at("06:58") };
  await writeFile(join(dir, "_runs", "sync.json"), `${JSON.stringify({ version: 1, snapshot: older, published_at: null, plans: [] }, null, 2)}\n`);
  const done = await race(context, ["snapshot", dir, home, at("07:00"), JSON.stringify(newer)], ["publication", dir, home, at("07:05")]);
  assert.deepEqual(done.map((said) => said.code), [0, 0]);
  const record = JSON.parse(await readFile(join(dir, "_runs", "sync.json"), "utf8"));
  assert.deepEqual(record.snapshot, newer, "the newer snapshot stays");
  assert.equal(record.published_at, at("07:05"), "the publication time stays");
});

test("two sync apply of one plan at the same moment: one applies it and the other is PLAN_STALE, OTHER_APPLY (CC-640, #688)", { timeout: 60_000 }, async (context) => {
  const b = await bench(context);
  const org = { database: "orgs", page_id: "e1000000-0000-4000-8000-000000000002", last_edited: EDITED, properties: { Name: "Globex", Summary: "A new client." } };
  const { path, plan } = await b.planned([org]);
  const home = join(b.dir, "..", "home");
  await mkdir(home, { recursive: true });
  const apply = ["cli", b.dir, home, PULL_NOW, "sync", "apply", "--input", path];
  const done = await race(context, apply, apply);
  const winner = done.findIndex((said) => said.code === 0);
  assert.notEqual(winner, -1, "one apply runs");
  const loser = done[1 - winner]!;
  assert.deepEqual([loser.json?.error?.code, loser.json?.error?.details?.reason], ["PLAN_STALE", "OTHER_APPLY"]);
  const record = await b.record();
  assert.equal(record.plans.length, 1);
  assert.notEqual(record.plans[0]!.finished, null, "the plan the winner ran is fully applied");
  assert.equal(done[winner]!.json?.data?.create?.length, 1);
  const notes = (await readdir(b.dir, { recursive: true })).filter((name) => name.endsWith(".md") && !name.startsWith("log"));
  const holding = [];
  for (const name of notes) if ((await readFile(join(b.dir, name), "utf8")).includes(`notion: ${org.page_id}`)) holding.push(name);
  assert.equal(holding.length, 1, `one note for the new row, ${plan.create[0].id}`);
});

test("a sync apply refuses a plan another running apply holds, and resumes one whose apply stopped (CC-640)", async (context) => {
  const b = await bench(context);
  const org = { database: "orgs", page_id: "e1000000-0000-4000-8000-000000000002", last_edited: EDITED, properties: { Name: "Globex", Summary: "A new client." } };
  const { path } = await b.planned([org]);
  const startedOnly = async (pid: number) => {
    const record = await b.record();
    const plan = JSON.parse(await readFile(path, "utf8"));
    record.plans = [{ id: plan.binding.id, options: { record_only: false, skip_conflicted: false }, started: PULL_NOW, finished: null, items: {}, notes: {}, attempt: { id: "a1", pid, host: hostname() } }];
    await writeFile(join(b.dir, "_runs", "sync.json"), `${JSON.stringify(record, null, 2)}\n`);
  };
  const running = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
  context.after(() => running.kill());
  await startedOnly(running.pid!);
  assert.deepEqual(await b.refused(["sync", "apply", "--input", path]), ["PLAN_STALE", "OTHER_APPLY"]);
  running.kill();
  await new Promise((resolve) => running.once("exit", resolve));
  await startedOnly(running.pid!);
  await b.ok(["sync", "apply", "--input", path]);
  assert.notEqual((await b.record()).plans[0]!.finished, null);
});

test("a records lock another live command holds stops the write with WRITE_CONFLICT and writes nothing; one left by a stopped process is removed (CC-640)", { timeout: 30_000 }, async (context) => {
  const { dir, home, run } = await ledgerWithTwoInputs(context);
  const before = await readFile(join(dir, "_runs", "inputs.json"), "utf8");
  const live = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
  context.after(() => live.kill());
  const lockOf = (pid: number) => `${JSON.stringify({ pid, host: hostname(), started: new Date().toISOString() })}\n`;
  const held = lockOf(live.pid!);
  await writeFile(join(dir, RECORDS_LOCK_PATH), held);
  const refused = await cli(dir, home, ["inputs", "close", idOf(row(1)), "--run", run, "--deferred", "failed"], at("06:40"));
  assert.deepEqual([refused.json.error?.code, refused.json.error?.details?.record], ["WRITE_CONFLICT", "_runs/inputs.json"]);
  assert.equal(await readFile(join(dir, "_runs", "inputs.json"), "utf8"), before, "nothing is written");
  assert.equal(await readFile(join(dir, RECORDS_LOCK_PATH), "utf8"), held, "the live lock stays");

  live.kill();
  await new Promise((resolve) => live.once("exit", resolve));
  const closed = await cli(dir, home, ["inputs", "close", idOf(row(1)), "--run", run, "--deferred", "failed"], at("06:41"));
  assert.equal(closed.code, 0, JSON.stringify(closed.json));
  assert.equal((await ledgerOf(dir)).inputs[idOf(row(1))].outcome, "deferred");
  await assert.rejects(readFile(join(dir, RECORDS_LOCK_PATH)), "the left lock is gone, and so is the command's own");
});
