import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFile, mkdir, readdir, readFile, rm, unlink, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { WRITING_COMMANDS } from "../src/lib/command-lists.ts";
import { DEFAULT_TITLES, isNoText } from "../src/lib/default-title.ts";
import { countsOf, leftOutWords } from "../src/lib/inputs-counts.ts";
import { inputId, readLedgers, updateLedger, writeLedgers, writeWhenFree, type Ledger } from "../src/lib/inputs-ledger.ts";
import { markLogged } from "../src/lib/inputs-log.ts";
import { passageHash } from "../src/lib/selection.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot, withPassages } from "./helpers.ts";
import { emptyReplies } from "./pull-fixture.ts";

type Json = Record<string, any>;

const HOST = "this-host";
const DAY = "2026-12-10";
const at = (time: string) => `${DAY}T${time}:00Z`;
const INBOX = "a1000000-0000-4000-8000-00000000000c";
const MEETINGS = "a1000000-0000-4000-8000-000000000005";
const AREA = "area-2m7c4h8n";
const PRIVATE = "Zanzibar payroll";
const row = (number: number) => `c5000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const keyOf = (page: string) => `notion:${page}`;
const idOf = (page: string) => inputId(keyOf(page));
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

interface World { dir: string; home: string; drop: string; env: NodeJS.ProcessEnv }

async function cli(world: World, args: string[], time: string, input?: unknown): Promise<{ code: number; json: Json; text: string }> {
  setInstalledProductRootForTests(await testPackageRoot());
  const extra: string[] = [];
  if (input !== undefined) {
    const file = join(world.home, `input-${Math.random().toString(36).slice(2)}.json`);
    await writeFile(file, JSON.stringify(input));
    extra.push("--input", file);
  }
  const out: string[] = [];
  const write = (value: unknown) => out.push(String(value));
  const code = await runCli([...args, ...extra, "--brain", world.dir, "--now", time, "--json"], { io: { stdout: { write }, stderr: { write } }, env: world.env, homeDirectory: world.home, hostname: HOST });
  return { code, json: JSON.parse(out.join("")), text: out.join("") };
}

async function ok(world: World, args: string[], time: string, input?: unknown): Promise<Json> {
  const result = await cli(world, args, time, input);
  assert.equal(result.code, 0, `${args.join(" ")}: ${result.text}`);
  return result.json.data;
}

async function refused(world: World, args: string[], time: string): Promise<Json> {
  const result = await cli(world, args, time);
  assert.equal(result.json.ok, false, `${args.join(" ")}: ${result.text}`);
  return result.json.error;
}

async function configure(world: World, change: (config: Json) => void): Promise<void> {
  const path = join(world.dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  change(config);
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
}

async function newWorld(context: TestContext, options: { drop?: boolean } = {}): Promise<World> {
  const dir = await fixtureCopy(context);
  const home = join(dir, "..", "home");
  const drop = join(home, "drop");
  await mkdir(drop, { recursive: true });
  const world = { dir, home, drop, env: {} };
  await configure(world, (config) => { config.notion.databases.inbox = INBOX; });
  if (options.drop === true) await appendFile(join(dir, "AGENTS.md"), "\nDrop folder: ~/drop\n");
  return world;
}

const richText = (value: string) => ({ type: "rich_text", rich_text: value === "" ? [] : [{ type: "text", plain_text: value }] });

interface RowOptions { name?: string; status?: string; edited?: string; created?: string; brainId?: string; asked?: boolean; onlyKeep?: string; kind?: string; changedFrom?: string[]; whatChanged?: string; files?: number; fix?: string }

function inboxRow(page: string, options: RowOptions = {}): Json {
  return {
    object: "page", id: page, created_time: options.created ?? at("05:00"), last_edited_time: options.edited ?? at("05:30"), in_trash: false, archived: false,
    parent: { type: "database_id", database_id: INBOX },
    properties: {
      Name: { type: "title", title: [{ type: "text", plain_text: options.name ?? PRIVATE }] },
      "Brain Status": { type: "status", status: { name: options.status ?? "Ready" } },
      Kind: { type: "select", select: options.kind === undefined ? null : { name: options.kind } },
      "Brain ID": richText(options.brainId ?? ""),
      "Document asked": { type: "checkbox", checkbox: options.asked ?? false },
      "Only keep": richText(options.onlyKeep ?? ""),
      "What changed": richText(options.whatChanged ?? ""),
      "What to fix": richText(options.fix ?? ""),
      "Changed from": { type: "relation", relation: (options.changedFrom ?? []).map((id) => ({ id })), has_more: false },
      Files: { type: "files", files: Array.from({ length: options.files ?? 0 }, () => ({ name: `${PRIVATE}.pdf` })) },
    },
  };
}

function meetingRow(page: string, date: string): Json {
  return {
    object: "page", id: page, created_time: at("04:00"), last_edited_time: at("05:30"), in_trash: false, archived: false, parent: { type: "database_id", database_id: MEETINGS },
    properties: { Name: { type: "title", title: [{ type: "text", plain_text: PRIVATE }] }, "Brain Status": { type: "status", status: { name: "Ready" } }, Date: { type: "date", date: { start: date, end: null } } },
  };
}

let pulls = 0;
async function pull(world: World, time: string, inbox: Json[], meetings: Json[] = [], only = ["inbox", "meetings"]): Promise<string> {
  const folder = join(world.home, `pull-${pulls += 1}`);
  await emptyReplies(world.dir, folder, time);
  for (const [name, results] of [["inbox", inbox], ["meetings", meetings]] as const) {
    if (!only.includes(name)) continue;
    const path = join(folder, `${name}.ready.1.json`);
    await writeFile(path, JSON.stringify({ object: "list", results, has_more: false, next_cursor: null }));
    await utimes(path, new Date(time), new Date(time));
  }
  const output = join(world.home, `snapshot-${pulls}.json`);
  await ok(world, ["sync", "snapshot", "--input", folder, "--output", output], time);
  return output;
}

const list = async (world: World, time: string, rows: Json[], extra: string[] = ["--unattended"], meetings: Json[] = []) =>
  ok(world, ["inputs", "list", "--snapshot", await pull(world, time, rows, meetings), ...extra], time);
const close = (world: World, run: string, id: string, time: string, ...outcome: string[]) => ok(world, ["inputs", "close", id, "--run", run, ...outcome], time);
const notClosed = (world: World, run: string, id: string, time: string, ...outcome: string[]) => refused(world, ["inputs", "close", id, "--run", run, ...outcome], time);
const finish = async (world: World, run: string, time: string, ...extra: string[]) => {
  const result = await cli(world, ["inputs", "finish", "--run", run, ...extra], time);
  assert.equal(result.json.ok, true, result.text);
  assert.equal(result.code, result.json.data.complete ? 0 : 1);
  return result.json.data;
};

async function writeSource(world: World, key: string, time: string, extra: Json = {}): Promise<string> {
  const data = await ok(world, ["note", "new"], time, { notes: [{ type: "source", title: "A capture", file_date: DAY, frontmatter: { source_key: key, kind: key.startsWith("file:") ? "document" : "capture", ...(key.startsWith("file:") ? { file_name: "a.txt", converter: "markitdown 0.1.8" } : {}), ...extra }, body: `${PRIVATE} goes live ${time}, says ${key}.\n` }] });
  return data.created[0].id;
}

async function writeNote(world: World, source: string, time: string): Promise<string> {
  const data = await ok(world, ["note", "new"], time, { notes: [{ type: "question", title: `Who signs ${source} ${time}?`, frontmatter: { kind: "question", summary: "Nobody said who signs.", sources: [source] }, body: "Nobody said who signs.\n" }] });
  return data.created[0].id;
}

async function review(world: World, source: string, notes: string[], time: string): Promise<string> {
  const data = await ok(world, ["proposal", "new"], time, withPassages({ proposals: [{ kind: "review_notes", source, notes }] }));
  return data.created[0].id;
}

async function takeIn(world: World, key: string, time: string): Promise<string> {
  const source = await writeSource(world, key, time);
  await review(world, source, [await writeNote(world, source, time)], time);
  return source;
}

const ledgerText = (world: World) => readFile(join(world.dir, "_runs", "inputs.json"), "utf8");
const ledgersOf = async (world: World): Promise<Ledger[]> => (await readLedgers(world.dir)).ledgers;
const idsOf = (inputs: Json[]): string[] => inputs.map((input) => input.id);
const logLine = async (world: World, time: string, ...pairs: string[]) => (await cli(world, ["log", "catch-up", "-", "mode=unattended", ...pairs], time)).json;

test("case 1: a Ready row the agent skips leaves the run incomplete and named, whatever the agent says", async (context) => {
  const world = await newWorld(context);
  const listed = await list(world, at("06:30"), [inboxRow(row(1)), inboxRow(row(2))]);
  assert.deepEqual(new Set(idsOf(listed.open)), new Set([idOf(row(1)), idOf(row(2))]));
  await takeIn(world, keyOf(row(1)), at("06:31"));
  await close(world, listed.run, idOf(row(1)), at("06:32"), "--taken");
  const ended = await finish(world, listed.run, at("06:33"));
  assert.equal(ended.complete, false);
  assert.deepEqual(idsOf(ended.open), [idOf(row(2))]);
  assert.deepEqual(ended.counts, { inputs: 1, left: 0, skipped: 0, open: 1, failed: 0 });
  const logged = await logLine(world, at("06:34"), "inputs=2", "left=0", "skipped=0", "open=0", "failed=0", "complete=yes", "report=no", "notes_read=3");
  assert.match(logged.data.line, / mode=unattended inputs=1 left=0 skipped=0 open=1 waiting=\d+ failed=0 complete=no report=no notes_read=3$/);
  const status = (await ok(world, ["status"], at("06:35"))).unattended.catch_up;
  assert.deepEqual([status.open, status.complete], [1, false]);
  const next = await list(world, at("07:30"), [inboxRow(row(2))]);
  assert.equal(next.resumed, false, "its log line closed the ledger");
  assert.deepEqual(idsOf(next.open), [idOf(row(2))], "the next run lists the same row again");
});

test("case 2: a run with no inputs is complete; one that couldn't list them never is", async (context) => {
  const world = await newWorld(context);
  const empty = await list(world, at("06:30"), []);
  assert.deepEqual(empty.places, { notion: { state: "listed" }, "drop-folder": { state: "not-set" } });
  const ended = await finish(world, empty.run, at("06:31"));
  assert.deepEqual([ended.complete, ended.counts], [true, { inputs: 0, left: 0, skipped: 0, open: 0, failed: 0 }]);
  assert.deepEqual((await finish(world, empty.run, at("06:32"))).counts, ended.counts, "finishing again returns them");

  for (const [reason, words] of [["login", "Notion login"], ["unreachable", "Notion unreachable"]] as const) {
    const failed = await ok(world, ["inputs", "list", "--unattended", "--notion-failed", reason], at("06:40"));
    assert.deepEqual(failed.places.notion, { state: "failed", reason });
    const not = await finish(world, failed.run, at("06:41"));
    assert.deepEqual([not.complete, not.counts.failed, not.failures, not.failed_places], [false, 1, [words], [`notion:${reason}`]]);
  }
  const without = await ok(world, ["inputs", "list", "--unattended"], at("06:50"));
  assert.deepEqual(without.places.notion, { state: "failed", reason: "not-listed" }, "no snapshot given");
  const half = await ok(world, ["inputs", "list", "--unattended", "--snapshot", await pull(world, at("06:55"), [], [], ["inbox"])], at("06:55"));
  assert.deepEqual(half.places.notion, { state: "failed", reason: "not-listed" }, "Meetings is configured and its Ready query wasn't saved");
  assert.deepEqual((await finish(world, half.run, at("06:56"))).failures, ["Notion not listed"]);
});

test("case 3: a run stopped after two of four inputs resumes, and takes each input in once", async (context) => {
  const world = await newWorld(context);
  const rows = [1, 2, 3, 4].map((number) => inboxRow(row(number), { created: at(`04:0${number}`) }));
  const first = await list(world, at("06:30"), rows);
  assert.deepEqual(idsOf(first.open), [1, 2, 3, 4].map((number) => idOf(row(number))), "oldest first");
  const one = await takeIn(world, keyOf(row(1)), at("06:31"));
  await close(world, first.run, idOf(row(1)), at("06:32"), "--taken");
  const two = await writeSource(world, keyOf(row(2)), at("06:33"));
  const note = await writeNote(world, two, at("06:33"));

  const again = await list(world, at("07:30"), rows);
  assert.deepEqual([again.run, again.resumed], [first.run, true]);
  assert.deepEqual(again.closed.map((input: Json) => [input.id, input.outcome, input.source]), [[idOf(row(1)), "taken", one]]);
  assert.deepEqual(idsOf(again.open), [2, 3, 4].map((number) => idOf(row(number))));
  assert.deepEqual(again.open[0].written, { source: two, notes: 1 }, "the crash came after the note and before the close");
  assert.equal(again.open[0].before, null);
  assert.equal((await refused(world, ["inputs", "close", "--rest", "--run", first.run, "--deferred", "question", "--code", "OTHER"], at("07:31"))).code, "USAGE", "--rest takes only the budget or your no");

  await review(world, two, [note], at("07:32"));
  for (const number of [3, 4]) await takeIn(world, keyOf(row(number)), at("07:33"));
  for (const number of [2, 3, 4]) await close(world, first.run, idOf(row(number)), at("07:34"), "--taken");
  const ended = await finish(world, first.run, at("07:35"));
  assert.deepEqual([ended.complete, ended.counts.inputs], [true, 4]);
  assert.deepEqual((await ledgersOf(world))[0]!.attempts, [at("06:30"), at("07:30")]);
  const sources = (await readdir(join(world.dir, "sources"), { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile()).length;
  assert.equal(sources, 2 + 4, "four sources beside the fixture's two");
});

test("case 4: a file the brain has closes itself as a duplicate, and a row only against a source that exists", async (context) => {
  const world = await newWorld(context, { drop: true });
  const known = await writeSource(world, `file:sha256:${sha("known")}`, at("05:00"));
  await writeFile(join(world.drop, `${PRIVATE}.txt`), "known");
  const rowSource = await takeIn(world, keyOf(row(1)), at("05:01"));
  const listed = await list(world, at("06:30"), [inboxRow(row(1)), inboxRow(row(2))]);
  assert.deepEqual(listed.closed.map((input: Json) => [input.kind, input.outcome, input.source, input.files]), [["file", "duplicate", known, [{ place: "drop-folder", path: `${PRIVATE}.txt` }]]]);
  assert.deepEqual(new Set(idsOf(listed.open)), new Set([idOf(row(1)), idOf(row(2))]), "a row may have been edited: it stays open (#624)");
  assert.equal(listed.open.find((input: Json) => input.id === idOf(row(1))).before, rowSource);
  assert.equal((await notClosed(world, listed.run, idOf(row(2)), at("06:31"), "--duplicate", "src-00000000")).code, "UNKNOWN_ID");
  const own = await writeSource(world, keyOf(row(2)), at("06:31"));
  assert.equal((await notClosed(world, listed.run, idOf(row(2)), at("06:32"), "--duplicate", own)).code, "INPUT_NOT_SETTLED", "its own new source is no duplicate");
  await close(world, listed.run, idOf(row(1)), at("06:32"), "--duplicate", rowSource);
  await close(world, listed.run, idOf(row(2)), at("06:32"), "--duplicate", known);
  const ended = await finish(world, listed.run, at("06:33"));
  assert.deepEqual([ended.complete, ended.counts], [true, { inputs: 0, left: 0, skipped: 0, open: 0, failed: 0 }], "a duplicate is in no count");
});

test("case 5: a row over the budget is left only once the budget is spent, and a resumed run gets no second budget", async (context) => {
  const world = await newWorld(context);
  await configure(world, (config) => { config.settings = { ...config.settings, unattended: { max_inputs: 2 } }; });
  const rows = [1, 2, 3].map((number) => inboxRow(row(number), { created: at(`04:0${number}`) }));
  const listed = await list(world, at("06:30"), rows);
  assert.equal(listed.budget, 2);
  await takeIn(world, keyOf(row(1)), at("06:31"));
  await close(world, listed.run, idOf(row(1)), at("06:31"), "--taken");
  assert.equal((await notClosed(world, listed.run, idOf(row(3)), at("06:32"), "--deferred", "budget")).code, "INPUT_NOT_SETTLED");
  await close(world, listed.run, idOf(row(2)), at("06:32"), "--deferred", "failed");
  const left = await ok(world, ["inputs", "close", "--rest", "--run", listed.run, "--deferred", "budget"], at("06:33"));
  assert.deepEqual([idsOf(left.closed), left.open], [[idOf(row(3))], 0]);
  const ended = await finish(world, listed.run, at("06:34"));
  assert.deepEqual([ended.complete, ended.counts, ended.failures], [true, { inputs: 2, left: 1, skipped: 0, open: 0, failed: 1 }, ["1 not taken in"]]);

  const again = await list(world, at("07:30"), rows);
  assert.equal(again.resumed, true, "finished with counts and no log line: they would be lost");
  assert.deepEqual(idsOf(again.open), [idOf(row(2)), idOf(row(3))]);
  await close(world, again.run, idOf(row(2)), at("07:31"), "--deferred", "failed");
  await close(world, again.run, idOf(row(3)), at("07:32"), "--deferred", "budget");
  const session = await list(world, at("08:00"), rows, []);
  assert.deepEqual([session.resumed, session.budget], [false, null], "a session has its own ledger, and no budget");
  assert.equal((await notClosed(world, session.run, idOf(row(3)), at("08:01"), "--deferred", "budget")).code, "INPUT_NOT_SETTLED");
});

test("case 6: the same inputs run twice give the same ids, order and counts", async (context) => {
  const results: unknown[] = [];
  for (let turn = 0; turn < 2; turn += 1) {
    const world = await newWorld(context, { drop: true });
    await writeFile(join(world.drop, "a.txt"), "one file");
    await utimes(join(world.drop, "a.txt"), new Date(at("03:00")), new Date(at("03:00")));
    const rows = [inboxRow(row(1)), inboxRow(row(2)), inboxRow(row(3), { edited: at("06:29") })];
    const listed = await list(world, at("06:30"), turn === 0 ? rows : [...rows].reverse(), ["--unattended"], [meetingRow(row(9), "2026-12-09")]);
    const snapshot = listed.open;
    await takeIn(world, keyOf(row(1)), at("06:31"));
    await close(world, listed.run, idOf(row(1)), at("06:32"), "--taken");
    await close(world, listed.run, idOf(row(2)), at("06:32"), "--deferred", "question", "--code", "PRE_CHECK");
    await close(world, listed.run, idOf(row(3)), at("06:32"), "--blocked", "TOO_FRESH");
    await close(world, listed.run, idOf(row(9)), at("06:32"), "--deferred", "unreadable");
    await close(world, listed.run, inputId(`file:sha256:${sha("one file")}`), at("06:32"), "--deferred", "unreadable");
    const ended = await finish(world, listed.run, at("06:33"), "--failed", "lint", "--failed", "sync");
    assert.deepEqual(ended.counts, { inputs: 2, left: 0, skipped: 3, open: 0, failed: 3 });
    assert.deepEqual(ended.failures, ["1 not read", "sync", "lint"]);
    assert.equal(ended.complete, true, "a failed input is accounted for");
    results.push([snapshot, ended]);
  }
  const [first, second] = results as [[Json[], Json], [Json[], Json]];
  assert.deepEqual(second[0], first[0]);
  assert.deepEqual({ ...second[1], run: "" }, { ...first[1], run: "" });
});

test("CC-420: a conflicted row that only asks, and a report with a What to fix, are not in skipped; a Ready one in conflict counts once", async (context) => {
  const world = await newWorld(context);
  const snapshot = async (time: string, rows: Json[]) => {
    const path = await pull(world, time, rows);
    const plan = join(world.home, `plan-${time.slice(11, 16).replace(":", "")}.json`);
    await writeFile(plan, JSON.stringify(await ok(world, ["sync", "plan"], time, JSON.parse(await readFile(path, "utf8")))));
    return { path, plan };
  };
  const asks = inboxRow(row(1), { status: "Done", brainId: "src-00000000", asked: true });
  const fix = inboxRow(row(2), { status: "Done", kind: "Report", brainId: "vw-00000000", fix: "The date is wrong" });
  const requests = await snapshot(at("06:30"), [asks, fix]);
  assert.ok(JSON.parse(await readFile(requests.plan, "utf8")).conflicts.length > 0, "the row is in conflict");
  const quiet = await ok(world, ["inputs", "list", "--unattended", "--snapshot", requests.path], at("06:30"));
  assert.deepEqual([quiet.open, quiet.closed], [[], []]);
  assert.equal((await finish(world, quiet.run, at("06:31"))).counts.skipped, 0);
  assert.match((await logLine(world, at("06:32"), "skipped=2", "failed=0")).data.line, / skipped=0 open=0 waiting=\d+ failed=0 complete=yes$/);

  const ready = await snapshot(at("07:30"), [inboxRow(row(1), { brainId: "src-00000000", asked: true }), inboxRow(row(3))]);
  const listed = await ok(world, ["inputs", "list", "--unattended", "--snapshot", ready.path], at("07:30"));
  assert.equal(listed.open.length, 2);
  const blocked = ["--blocked", "ROW_CONFLICTED", "--plan"];
  assert.equal((await notClosed(world, listed.run, idOf(row(1)), at("07:31"), ...blocked, requests.plan)).code, "PLAN_OTHER_SNAPSHOT");
  assert.equal((await notClosed(world, listed.run, idOf(row(1)), at("07:31"), "--blocked", "ROW_CONFLICTED")).code, "USAGE");
  assert.equal((await notClosed(world, listed.run, idOf(row(3)), at("07:31"), ...blocked, ready.plan)).code, "INPUT_NOT_SETTLED", "another row's conflict isn't its own");
  const edited = join(world.home, "edited.json");
  await writeFile(edited, JSON.stringify({ ...JSON.parse(await readFile(ready.plan, "utf8")), conflicts: [{ page_id: row(3) }] }));
  assert.equal((await notClosed(world, listed.run, idOf(row(3)), at("07:31"), ...blocked, edited)).code, "PLAN_INVALID");
  await close(world, listed.run, idOf(row(1)), at("07:32"), ...blocked, ready.plan);
  assert.equal(countsOf((await ledgersOf(world)).at(-1)!).skipped, 1);
});

test("an attended log line keeps its text and closes the session's ledger", async (context) => {
  const world = await newWorld(context);
  const listed = await list(world, at("06:30"), [inboxRow(row(1))], []);
  const logged = await cli(world, ["log", "catch-up", "-", "notes_read=3", "seconds=90"], at("06:31"));
  assert.equal(logged.json.data.line, `- ${at("06:31")} catch-up - "" notes_read=3 seconds=90`);
  assert.deepEqual(logged.json.warnings, []);
  assert.equal((await ledgersOf(world))[0]!.logged, true);
  assert.equal((await refused(world, ["inputs", "finish", "--run", listed.run], at("06:32"))).code, "LEDGER_NOT_OPEN");
});

test("log: no ledger is never a pass, and a ledger of another slot isn't this run's", async (context) => {
  const world = await newWorld(context);
  const none = await logLine(world, at("06:30"), "inputs=2", "failed=0", "complete=yes", "report=no");
  assert.match(none.data.line, / inputs=2 waiting=\d+ failed=0 complete=no report=no$/);
  assert.deepEqual(none.warnings.map((warning: Json) => warning.code), ["LEDGER_MISSING"]);
  const scheduled = { ...world, env: { UB_RUN_JOB: "catch-up", UB_RUN_SLOT: at("06:00") } };
  const listed = await list(scheduled, at("06:31"), [], []);
  assert.deepEqual([(await ledgersOf(world))[0]!.mode, (await ledgersOf(world))[0]!.slot], ["unattended", at("06:00")], "a job's listing is unattended without the flag");
  await finish(scheduled, listed.run, at("06:32"));
  const other = await logLine({ ...world, env: { UB_RUN_JOB: "catch-up", UB_RUN_SLOT: at("05:00") } }, at("06:33"), "failed=0");
  assert.deepEqual(other.warnings.map((warning: Json) => warning.code), ["LEDGER_MISSING"]);
  const own = await logLine(scheduled, at("06:34"), "failed=0");
  assert.match(own.data.line, new RegExp(` complete=yes slot=${at("06:00")}$`));
  assert.equal((await ledgersOf(world))[0]!.logged, true);
});

test("log: a ledger that can't be marked after the line is a warning, not an error", async (context) => {
  const world = await newWorld(context);
  const listed = await list(world, at("06:30"), []);
  assert.deepEqual(await markLogged(world.dir, listed.run), []);
  await writeFile(join(world.dir, "_runs", "inputs.json"), "{");
  assert.deepEqual((await markLogged(world.dir, listed.run)).map((warning) => warning.code), ["LEDGER_NOT_CLOSED"]);
});

test("taken: the program looks for a source since the listing, its drafts in a review_notes, and a note or --no-notes", async (context) => {
  const world = await newWorld(context);
  const listed = await list(world, at("06:30"), [inboxRow(row(1)), inboxRow(row(2))]);
  const id = idOf(row(1));
  const missing = await notClosed(world, listed.run, id, at("06:31"), "--taken");
  assert.deepEqual([missing.code, missing.details.id], ["INPUT_NOT_SETTLED", id]);
  const source = await writeSource(world, keyOf(row(1)), at("06:32"));
  assert.match((await notClosed(world, listed.run, id, at("06:33"), "--taken")).details.missing, /--no-notes/);
  const note = await writeNote(world, source, at("06:33"));
  assert.match((await notClosed(world, listed.run, id, at("06:34"), "--taken", "--no-notes")).details.missing, new RegExp(note), "a draft nobody will review");
  await review(world, source, [note], at("06:34"));
  const closed = await close(world, listed.run, id, at("06:35"), "--taken");
  assert.deepEqual([closed.closed[0].source, closed.closed[0].notes, closed.open], [source, 1, 1]);
  const before = await ledgerText(world);
  await close(world, listed.run, id, at("06:36"), "--taken");
  assert.equal(await ledgerText(world), before, "closing again with the same outcome changes nothing");
  await writeSource(world, keyOf(row(2)), at("06:37"));
  const bare = await close(world, listed.run, idOf(row(2)), at("06:38"), "--taken", "--no-notes");
  assert.deepEqual([bare.closed[0].notes, bare.closed[0].no_notes], [0, true]);
  assert.equal((await notClosed(world, listed.run, "inp-000000000000", at("06:39"), "--taken")).code, "UNKNOWN_ID");
});

test("taken: a re-read needs a source newer than the one the brain had, and a proposal closes one that changed no text", async (context) => {
  const world = await newWorld(context);
  const old = await writeSource(world, keyOf(row(1)), at("05:00"));
  const listed = await list(world, at("06:30"), [inboxRow(row(1))]);
  const id = idOf(row(1));
  assert.equal(listed.open[0].before, old);
  assert.equal((await notClosed(world, listed.run, id, at("06:31"), "--taken", "--no-notes")).code, "INPUT_NOT_SETTLED");
  assert.equal((await notClosed(world, listed.run, id, at("06:31"), "--proposed", "prp-00000000")).code, "UNKNOWN_ID");
  assert.equal((await notClosed(world, listed.run, id, at("06:31"), "--proposed", "prp-4n8c2w7t")).code, "INPUT_NOT_SETTLED", "another source's proposal");
  const proposal = await review(world, old, [await writeNote(world, old, at("06:32"))], at("06:32"));
  await close(world, listed.run, id, at("06:33"), "--proposed", proposal);
  assert.equal((await finish(world, listed.run, at("06:34"))).counts.inputs, 1);
  const version = await writeSource(world, keyOf(row(1)), at("06:35"), { replaces: old });
  const taken = await close(world, listed.run, id, at("06:36"), "--taken", "--no-notes");
  assert.equal(taken.closed[0].source, version, "another outcome replaces the first, checked the same way");
});

test("finish and list read each effect again: a source Git took away opens its input", async (context) => {
  const world = await newWorld(context);
  const listed = await list(world, at("06:30"), [inboxRow(row(1))]);
  const created = (await ok(world, ["note", "new"], at("06:31"), { notes: [{ type: "source", title: "Gone soon", file_date: DAY, frontmatter: { source_key: keyOf(row(1)), kind: "capture" }, body: "Text.\n" }] })).created[0];
  await close(world, listed.run, idOf(row(1)), at("06:32"), "--taken", "--no-notes");
  assert.equal((await finish(world, listed.run, at("06:33"))).complete, true);
  await unlink(join(world.dir, created.path));
  const ended = await finish(world, listed.run, at("06:34"));
  assert.deepEqual([ended.complete, idsOf(ended.open)], [false, [idOf(row(1))]]);
  const again = await list(world, at("06:35"), [inboxRow(row(1))]);
  assert.deepEqual([again.resumed, idsOf(again.open)], [true, [idOf(row(1))]]);
});

test("an input set aside or failed after its source was written is written in the next run, never its own duplicate", async (context) => {
  const world = await newWorld(context, { drop: true });
  await writeFile(join(world.drop, "a.txt"), "half");
  const key = `file:sha256:${sha("half")}`;
  const first = await list(world, at("06:30"), []);
  const source = await writeSource(world, key, at("06:31"));
  await close(world, first.run, inputId(key), at("06:32"), "--deferred", "failed");
  await finish(world, first.run, at("06:33"));
  await logLine(world, at("06:34"));
  const next = await list(world, at("07:30"), []);
  assert.deepEqual([next.resumed, next.closed], [false, []]);
  assert.deepEqual([next.open[0].before, next.open[0].written], [null, { source, notes: 0 }]);
  await close(world, next.run, inputId(key), at("07:31"), "--taken", "--no-notes");
  await finish(world, next.run, at("07:32"));
  await logLine(world, at("07:33"));
  const last = await list(world, at("08:30"), []);
  assert.deepEqual(last.closed.map((input: Json) => [input.outcome, input.source]), [["duplicate", source]], "once taken in, the file left there is a duplicate");
});

test("an input no longer listed is gone, unless its place failed or something was written", async (context) => {
  const world = await newWorld(context);
  const first = await list(world, at("06:30"), [inboxRow(row(1)), inboxRow(row(2)), inboxRow(row(3))]);
  await writeSource(world, keyOf(row(2)), at("06:31"));
  await close(world, first.run, idOf(row(3)), at("06:31"), "--deferred", "question", "--code", "NEW_VERSION");
  const failed = await ok(world, ["inputs", "list", "--unattended", "--notion-failed", "unreachable"], at("06:40"));
  assert.deepEqual(new Set(idsOf(failed.open)), new Set([idOf(row(1)), idOf(row(2))]));
  assert.deepEqual(failed.closed.map((input: Json) => [input.id, input.reason]), [[idOf(row(3)), "question"]], "the place can't say more about it");
  const later = await list(world, at("06:50"), []);
  assert.deepEqual(idsOf(later.open), [idOf(row(2))], "written, so it is finished");
  assert.deepEqual(new Set(later.closed.map((input: Json) => `${input.id} ${input.outcome}`)), new Set([`${idOf(row(1))} gone`, `${idOf(row(3))} gone`]));
  const back = await list(world, at("07:00"), [inboxRow(row(1))]);
  assert.ok(idsOf(back.open).includes(idOf(row(1))), "Ready again, so open again");
});

test("two runs at once: a scheduled run that is going keeps its ledger, and what it wrote is busy for a session", async (context) => {
  const world = await newWorld(context);
  const scheduled = { ...world, env: { UB_RUN_JOB: "catch-up", UB_RUN_SLOT: at("06:00") } };
  const first = await list(scheduled, at("06:30"), [inboxRow(row(1))]);
  await writeSource(world, keyOf(row(1)), at("06:31"));
  await writeFile(join(world.dir, "_runs", "lock"), JSON.stringify({ job: "catch-up", slot: at("06:00"), pid: process.pid, host: HOST, started: at("06:29") }));
  const session = await list(world, at("06:32"), [inboxRow(row(1))], []);
  assert.deepEqual([session.resumed, session.open[0].busy], [false, true]);
  await close(world, session.run, idOf(row(1)), at("06:33"), "--deferred", "question", "--code", "OTHER_RUN");
  assert.equal((await finish(world, session.run, at("06:33"))).counts.skipped, 1);
  const byHand = await list(world, at("06:34"), [inboxRow(row(1))]);
  assert.notEqual(byHand.run, first.run, "an unattended run of no slot starts its own");
  await rm(join(world.dir, "_runs", "lock"));
  const after = await list(world, at("06:40"), [inboxRow(row(1))], []);
  assert.equal(after.open[0].written !== undefined, true);
});

test("--rest leaves a written input open: it is finished, not set aside", async (context) => {
  const world = await newWorld(context);
  const listed = await list(world, at("06:30"), [inboxRow(row(1)), inboxRow(row(2))], []);
  await writeSource(world, keyOf(row(1)), at("06:31"));
  const rest = await ok(world, ["inputs", "close", "--rest", "--run", listed.run, "--deferred", "question", "--code", "LEFT_BY_USER"], at("06:32"));
  assert.deepEqual([idsOf(rest.closed), rest.open], [[idOf(row(2))], 1]);
});

test("two writers: a ledger that changed between the read and the write is refused, and nothing is lost", async (context) => {
  const world = await newWorld(context);
  await list(world, at("06:30"), [inboxRow(row(1))]);
  const stale = await readLedgers(world.dir);
  const other = { ...stale.ledgers[0]!, touched: at("06:31") };
  await updateLedger(world.dir, stale, other);
  await assert.rejects(writeLedgers(world.dir, stale, stale.ledgers), { code: "WRITE_CONFLICT" });
  assert.equal((await ledgersOf(world))[0]!.touched, at("06:31"));
});

test("a file held open on Windows is tried again, then is a WRITE_CONFLICT; elsewhere the error stands", async () => {
  const held = Object.assign(new Error("held"), { code: "EPERM" });
  let tries = 0;
  await writeWhenFree(async () => { tries += 1; if (tries < 3) throw held; }, "win32");
  assert.equal(tries, 3);
  await assert.rejects(writeWhenFree(async () => { throw held; }, "win32"), { code: "WRITE_CONFLICT" });
  await assert.rejects(writeWhenFree(async () => { throw held; }, "darwin"), { code: "EPERM" });
});

test("a damaged ledger is no ledger: close, finish and log say so, and the next list starts again", async (context) => {
  const world = await newWorld(context);
  const listed = await list(world, at("06:30"), [inboxRow(row(1))]);
  const path = join(world.dir, "_runs", "inputs.json");
  const good = await ledgerText(world);
  for (const damaged of ["", good.slice(0, 200), JSON.stringify({ version: 2, ledgers: [] }), good.replace('"outcome": null', '"outcome": "done"'), good.replace('"kind": "row"', '"kind": "row", "title": "x"')]) {
    await writeFile(path, damaged);
    assert.equal((await notClosed(world, listed.run, idOf(row(1)), at("06:31"), "--deferred", "failed")).code, "LEDGER_NOT_OPEN");
    assert.equal((await refused(world, ["inputs", "finish", "--run", listed.run], at("06:31"))).code, "LEDGER_NOT_OPEN");
  }
  const logged = await logLine(world, at("06:32"), "inputs=1", "failed=0");
  assert.match(logged.data.line, /complete=no$/);
  assert.deepEqual(idsOf((await list(world, at("06:33"), [inboxRow(row(1))])).open), [idOf(row(1))]);
});

test("the ledger, the log line and the errors hold no title, file name, path or text", async (context) => {
  const world = await newWorld(context, { drop: true });
  await writeFile(join(world.drop, `${PRIVATE}.txt`), PRIVATE);
  const original = row(8);
  const listed = await list(world, at("06:30"), [inboxRow(row(1), { onlyKeep: PRIVATE }), inboxRow(row(2), { changedFrom: [original], whatChanged: `File: ${PRIVATE}.pdf\nDropped: ${PRIVATE}`, files: 1 })], ["--unattended"], [meetingRow(row(9), "2026-12-09")]);
  assert.ok(JSON.stringify(listed).includes(PRIVATE), "the reply names the file, for the session");
  await takeIn(world, keyOf(row(1)), at("06:31"));
  await close(world, listed.run, idOf(row(1)), at("06:32"), "--taken");
  const errors = [
    await notClosed(world, listed.run, idOf(row(9)), at("06:32"), "--taken"),
    await notClosed(world, listed.run, idOf(row(9)), at("06:32"), "--empty"),
  ];
  const broken = join(world.home, "broken.json");
  await writeFile(broken, `{ "${PRIVATE}": ${PRIVATE} }`);
  for (const option of ["--snapshot", "--pull"]) errors.push(await refused(world, ["inputs", "list", option, broken], at("06:32")));
  await finish(world, listed.run, at("06:33"));
  const line = (await logLine(world, at("06:34"))).data.line;
  for (const text of [await ledgerText(world), JSON.stringify(errors), line]) {
    assert.equal(text.includes("Zanzibar"), false, text);
    assert.equal(text.includes(world.drop), false);
  }
});

test("the places: the drop folder's files, one input for the same bytes, and a folder that can't be read", async (context) => {
  const world = await newWorld(context, { drop: true });
  for (const [name, text] of [["a.txt", "same"], ["b.txt", "same"], [".hidden", "x"], ["talk.vtt", "y"]] as const) await writeFile(join(world.drop, name), text);
  await mkdir(join(world.drop, "folder"));
  const listed = await list(world, at("06:30"), []);
  assert.deepEqual(listed.open.map((input: Json) => [input.kind, input.files.map((file: Json) => file.path)]), [["file", ["a.txt", "b.txt"]]]);
  await rm(world.drop, { recursive: true });
  await writeFile(world.drop, "not a folder");
  const failed = await list(world, at("06:31"), []);
  assert.deepEqual(failed.places["drop-folder"], { state: "failed" });
  assert.deepEqual((await finish(world, failed.run, at("06:32"))).failures, ["drop folder"]);
});

test("the places: a repo not on this computer is not set, and one Git can't read fails", async (context) => {
  const world = await newWorld(context);
  const path = join(world.home, "acme-api");
  await configure(world, (config) => { config.repos = [{ name: "acme-api", path, area: "area-2m7c4h8n", docs: ["docs/**"], last_commit: null }]; });
  assert.deepEqual((await list(world, at("06:30"), [])).places["repo:acme-api"], { state: "not-set" });
  await mkdir(join(path, ".git"), { recursive: true });
  const failed = await list(world, at("06:31"), []);
  assert.deepEqual(failed.places["repo:acme-api"], { state: "failed" });
  assert.deepEqual((await finish(world, failed.run, at("06:32"))).failures, ["linked repo"]);
});

test("a pull plan's items are inputs, its left counts, and dropped needs pull record's entry", async (context) => {
  const world = await newWorld(context);
  const digest = (text: string) => `sha256:${sha(text)}`;
  const item = { id: "18c2f0a1b2c3d4e5", key: "app:gmail/18c2f0a1b2c3d4e5", digest: digest("d"), never_digest: digest("n"), changed: at("01:00") };
  const plan = join(world.home, "pull.json");
  await writeFile(plan, JSON.stringify({ rule: "gmail", refused: false, left: 4, batches: [{ items: [item] }] }));
  assert.equal((await refused(world, ["inputs", "list", "--unattended", "--pull", plan], at("06:30"))).code, "USAGE", "a scheduled run doesn't read an app");
  assert.equal((await refused(world, ["inputs", "list", "--pull", plan, "--pull", plan], at("06:30"))).code, "USAGE");
  const listed = await list(world, at("06:30"), [inboxRow(row(1), { created: at("02:00") })], ["--pull", plan]);
  assert.deepEqual(listed.open.map((input: Json) => input.kind), ["row", "pulled"], "the pulled come after the others");
  const id = inputId(item.key);
  assert.equal((await notClosed(world, listed.run, id, at("06:31"), "--dropped")).code, "INPUT_NOT_SETTLED");
  await mkdir(join(world.dir, "_connected"), { recursive: true });
  const passed = (why: string) => writeFile(join(world.dir, "_connected", "passed.json"), JSON.stringify({ version: 1, files: [], skipped: [{ rule: "gmail", digest: item.digest, why }] }));
  await passed("failed");
  assert.equal((await notClosed(world, listed.run, id, at("06:31"), "--dropped")).code, "INPUT_NOT_SETTLED", "an item that failed wasn't dropped");
  await writeFile(join(world.dir, "_connected", "passed.json"), "{");
  assert.equal((await notClosed(world, listed.run, id, at("06:31"), "--dropped")).code, "CONNECTED_UNREADABLE");
  await passed("noise");
  await close(world, listed.run, id, at("06:32"), "--dropped");
  await close(world, listed.run, idOf(row(1)), at("06:32"), "--deferred", "question", "--code", "LEFT_BY_USER");
  assert.deepEqual((await finish(world, listed.run, at("06:33"))).counts, { inputs: 0, left: 4, skipped: 1, open: 0, failed: 0 });

  await writeFile(plan, JSON.stringify({ rule: "gmail", refused: true, left: 0, batches: [] }));
  const off = await ok(world, ["inputs", "list", "--only", "pull:gmail", "--pull", plan], at("06:40"));
  assert.deepEqual(off.places, { "pull:gmail": { state: "refused" } });
  assert.equal((await finish(world, off.run, at("06:41"))).complete, true);
  await writeFile(plan, JSON.stringify({ rule: "gmail" }));
  assert.equal((await refused(world, ["inputs", "list", "--pull", plan], at("06:42"))).code, "INPUT_INVALID");
});

async function planOf(world: World, rule: string, items: Json[], time: string): Promise<{ path: string; plan: Json }> {
  const plan = await ok(world, ["pull", "plan", rule], time, { items });
  const path = join(world.home, `plan-${rule.replace(":", "-")}.json`);
  await writeFile(path, JSON.stringify(plan));
  return { path, plan };
}

test("a pulled mail is an input, from pull plan to pull record", async (context) => {
  const world = await newWorld(context);
  await ok(world, ["pull", "rule", "gmail"], at("06:00"), { take: "Client emails", tag: "For the brain", tag_name: "For the brain", area: AREA, never: ["anything from my bank"], when: "catch-up" });
  await ok(world, ["switch", "on", "gmail"], at("06:00"));
  const mail = (id: string) => ({ id, tags: ["For the brain"], changed: at("01:00") });
  const { path, plan } = await planOf(world, "gmail", ["thread001", "thread002", "thread003"].map(mail), at("06:01"));
  const listed = await list(world, at("06:02"), [], ["--pull", path]);
  const [taken, never, failed] = ["thread001", "thread002", "thread003"].map((id) => `app:gmail/${id}`) as [string, string, string];
  assert.deepEqual(new Set(listed.open.map((input: Json) => `${input.kind} ${input.key}`)), new Set([taken, never, failed].map((key) => `pulled ${key}`)));
  await writeSource(world, taken, at("06:03"), { kind: "email", pulled_by: "gmail" });
  await ok(world, ["pull", "record", "gmail"], at("06:04"), { plan, taken: [taken], never: [never], failed: [failed] });
  await close(world, listed.run, inputId(taken), at("06:05"), "--taken", "--no-notes");
  await close(world, listed.run, inputId(never), at("06:05"), "--dropped");
  assert.equal((await notClosed(world, listed.run, inputId(failed), at("06:05"), "--dropped")).code, "INPUT_NOT_SETTLED");
  assert.deepEqual(idsOf((await finish(world, listed.run, at("06:06"))).open), [inputId(failed)]);
});

test("a ticked row of a connected Notion database is an input of a scheduled run, new or changed", async (context) => {
  const world = await newWorld(context);
  await ok(world, ["database", "add", "clients", "--title", "Clients", "--app", "notion", "--area", AREA, "--purpose", "Our clients", "--write", "no", "--id", "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3"], at("05:00"));
  await ok(world, ["database", "connect", "clients", "--mode", "source"], at("05:00"), { map: { title: { name: "Name", id: "title" }, status: { name: "Stage", id: "s" }, tag: { name: "For the brain", id: "t" } } });
  await ok(world, ["switch", "on", "database:clients"], at("05:00"));
  const rule = "database:clients";
  let before: string | null = null;
  for (const [hour, status] of [["06", "Proposal"], ["07", "Won"]] as const) {
    const { path, plan } = await planOf(world, rule, [{ id: row(1), tags: ["checked"], values: { title: PRIVATE, status } }], at(`${hour}:01`));
    const listed = await list(world, at(`${hour}:02`), [], ["--unattended", "--pull", path]);
    assert.deepEqual(listed.open.map((input: Json) => [input.kind, input.key, input.place, input.before]), [["pulled", keyOf(row(1)), `pull:${rule}`, before]]);
    assert.equal((await notClosed(world, listed.run, idOf(row(1)), at(`${hour}:03`), "--taken", "--no-notes")).code, "INPUT_NOT_SETTLED");
    const source = await writeSource(world, keyOf(row(1)), at(`${hour}:03`), { kind: "row", pulled_by: rule, ...(before === null ? {} : { replaces: before }) });
    await ok(world, ["pull", "record", rule], at(`${hour}:04`), { plan, taken: [keyOf(row(1))] });
    const closed = await close(world, listed.run, idOf(row(1)), at(`${hour}:05`), "--taken", "--no-notes");
    assert.equal(closed.closed[0].source, source);
    assert.deepEqual((await finish(world, listed.run, at(`${hour}:06`))).counts, { inputs: 1, left: 0, skipped: 0, open: 0, failed: 0 });
    assert.equal((await ledgerText(world)).includes("Zanzibar"), false);
    await logLine(world, at(`${hour}:07`));
    before = source;
  }
});

test("an empty capture or a wrong quote that note new refuses leaves its input open", async (context) => {
  const world = await newWorld(context);
  const listed = await list(world, at("06:30"), [inboxRow(row(1)), inboxRow(row(2))]);
  const source = (page: string, kind: string, body: string) => ({ type: "source", id: "src-5h2k8q1w", title: "A capture", file_date: DAY, frontmatter: { source_key: keyOf(page), kind }, body });
  const empty = await cli(world, ["note", "new"], at("06:31"), { notes: [source(row(1), "capture", "\n")] });
  assert.match(JSON.stringify(empty.json.error), /EMPTY_CAPTURE/);
  const text = "The depot opens at seven every morning.";
  const body = `<!-- passage ¶1 item s1 -->\n${text}\n`;
  const extract = ["id: src-qc1a3b4c", "type: source", "title: Depot call", `source_key: ${keyOf(row(3))}`, "kind: minutes", "extract: true", `extract_of: ${row(3)}`, "extract_version: 1", `transcript_hash: ${"a".repeat(64)}`, "selection: []", "passages:", "  - n: 1", `    hash: "${passageHash(text)}"`, "    items: [s1]", `content_hash: sha256:${sha(body)}`, `captured: ${at("05:00")}`, `created: ${DAY}`, `updated: ${DAY}`];
  await writeFile(join(world.dir, "sources", "notion", `${DAY}-depot-call.md`), `---\n${extract.join("\n")}\n---\n${body}`);
  const passage = `src-qc1a3b4c#¶1:${passageHash(text)}`;
  const question = { type: "question", title: "When does the depot open?", frontmatter: { kind: "question", summary: "The depot's hours.", sources: ["src-5h2k8q1w", "src-qc1a3b4c"] }, body: `They said "the depot closes at seven every morning". ^[${passage}]\n` };
  const quoted = await cli(world, ["note", "new"], at("06:31"), { notes: [source(row(2), "capture", "The depot has new hours.\n"), question] });
  assert.match(JSON.stringify(quoted.json.error), /quote-not-in-passage/);
  for (const page of [row(1), row(2)]) {
    for (const outcome of [["--taken"], ["--taken", "--no-notes"], ["--empty"]]) assert.equal((await notClosed(world, listed.run, idOf(page), at("06:32"), ...outcome)).code, "INPUT_NOT_SETTLED", outcome.join(" "));
  }
  const ended = await finish(world, listed.run, at("06:33"));
  assert.deepEqual([ended.complete, ended.counts.open, ended.open.some((input: Json) => input.written !== undefined)], [false, 2, false]);
});

test("two unnamed rows with one file each: both files are kept under their own row, and a second read adds nothing", async (context) => {
  const world = await newWorld(context);
  const rows = [inboxRow(row(1), { name: "Untitled", files: 1 }), inboxRow(row(2), { name: "Untitled", files: 1 })];
  const listed = await list(world, at("06:30"), rows);
  const capture = (page: string, file: string) => ({ type: "source", title: "Untitled", file_date: DAY, frontmatter: { source_key: keyOf(page), kind: "capture", file_name: file }, body: "Untitled\n" });
  const taken: string[] = [];
  for (const [page, file] of [[row(1), "scan.pdf"], [row(2), "invoice.pdf"]] as const) {
    assert.deepEqual((await ok(world, ["note", "new", "--dry-run"], at("06:31"), { notes: [capture(page, file)] })).skipped, [], file);
    const parent = (await ok(world, ["note", "new"], at("06:31"), { notes: [capture(page, file)] })).created[0].id;
    const attached = await ok(world, ["note", "new"], at("06:31"), { notes: [{ type: "source", title: file, file_date: DAY, frontmatter: { source_key: `file:sha256:${sha(file)}`, kind: "document", file_name: file, converter: "markitdown 0.1.8", attached_to: parent }, body: `The text of ${file}.\n` }] });
    assert.equal(attached.created.length, 1, file);
    await close(world, listed.run, idOf(page), at("06:32"), "--taken", "--no-notes");
    taken.push(parent);
  }
  const { notes } = await ok(world, ["index"], at("06:32"));
  for (const [index, file] of ["scan.pdf", "invoice.pdf"].entries()) {
    assert.deepEqual(notes.filter((note: Json) => note.fields?.file_name === file && note.fields.attached_to !== undefined).map((note: Json) => note.fields.attached_to), [taken[index]], file);
  }
  const { items } = await ok(world, ["sync", "render", "--preview", "--ids", taken.join(",")], at("06:32"));
  assert.deepEqual(items.map((item: Json) => [item.page_id, item.action]).sort(), [[row(1), "update"], [row(2), "update"]]);
  const ended = await finish(world, listed.run, at("06:33"));
  assert.deepEqual([ended.complete, ended.counts.inputs, ended.counts.open], [true, 2, 0]);

  for (const [index, page] of [row(1), row(2)].entries()) {
    const again = await ok(world, ["note", "new"], at("06:34"), { notes: [capture(page, "other.pdf")] });
    assert.deepEqual([again.created, again.skipped], [[], [{ input_index: 0, reason: "DUPLICATE_SOURCE", existing: taken[index] }]]);
  }
});

const TITLE_CASES: readonly (readonly [string, boolean])[] = [
  ["", true], ["   ", true], ["\u00a0", true], ["\u200b", true],
  ...DEFAULT_TITLES.flatMap((name) => [
    [name, true], [name.toUpperCase(), true], [` ${name}\t`, true], [`\u00a0${name}\u00a0`, true], [`\ufeff${name}\u200b`, true],
    [name.replaceAll(" ", "\u00a0"), true], [name.replaceAll(" ", "  "), true], [name.replaceAll(" ", " \u00a0\u3000"), true],
  ] as const),
  ["Untitled song", false], ["New pages", false], ["Untitled capture for Rosa", false], ["The new page of the plan", false], ["Untitled\u00a02", false], ["Ask Carmen about the invoices", false],
];

test("one rule says when a title is no text, for a Ready row, an empty capture and a note, and the title is kept as written", async (context) => {
  const world = await newWorld(context);
  const listed = await list(world, at("06:30"), TITLE_CASES.map(([name], index) => inboxRow(row(index + 1), { name })));
  const capture = (index: number, name: string, extra: Json = {}) => ({ type: "source", title: name === "" ? "Capture" : name, file_date: DAY, frontmatter: { source_key: keyOf(row(index + 1)), kind: "capture", ...extra }, body: `${name}\n` });
  for (const [index, [name, noText]] of TITLE_CASES.entries()) {
    const label = JSON.stringify(name);
    assert.equal(isNoText(name), noText, label);
    const closed = await cli(world, ["inputs", "close", idOf(row(index + 1)), "--run", listed.run, "--empty"], at("06:31"));
    assert.equal(closed.json.ok ? "empty" : closed.json.error.code, noText ? "empty" : "INPUT_NOT_SETTLED", `Ready: ${label}`);
    const empty = await cli(world, ["note", "new", "--dry-run"], at("06:31"), { notes: [capture(index, name)] });
    assert.equal(empty.json.ok === false && /^EMPTY_CAPTURE: /.test(empty.json.error.details[0].message), noText, `empty capture: ${label}`);
    const written = (await ok(world, ["note", "new"], at("06:31"), { notes: [capture(index, name, { file_name: `file-${index}.pdf` })] })).created[0];
    const text = await readFile(join(world.dir, written.path), "utf8");
    assert.ok(text.endsWith(`\n${name}\n`), `note: ${label}`);
    assert.equal(written.title, name === "" ? "Capture" : name, `note title: ${label}`);
  }
});

test("the Notion database a scheduled run reads is expected, with a plan or not", async (context) => {
  const world = await newWorld(context);
  const entry = { name: "deals", app: "notion", state: "source" };
  await configure(world, (config) => { config.databases = [entry]; config.settings = { ...config.settings, switches: { "database:deals": "on" } }; });
  const missing = await list(world, at("06:30"), []);
  assert.deepEqual(missing.places["pull:database:deals"], { state: "failed" });
  assert.deepEqual((await finish(world, missing.run, at("06:31"))).failures, ["database"]);
  await configure(world, (config) => { config.databases = [{ ...entry, check: { state: "refused" } }]; });
  assert.deepEqual((await list(world, at("06:32"), [])).places["pull:database:deals"], { state: "refused" });
});

test("empty, the blockers and the reasons each apply only where the contract says", async (context) => {
  const world = await newWorld(context);
  const original = await writeSource(world, keyOf(row(8)), at("05:00"), { notion: row(8) });
  const listed = await list(world, at("06:30"), [
    inboxRow(row(1), { name: "Untitled" }), inboxRow(row(2), { name: "Untitled", files: 1 }), inboxRow(row(3), { edited: at("06:29") }),
    inboxRow(row(4), { changedFrom: [row(8)] }), inboxRow(row(5), { changedFrom: [row(7)] }), inboxRow(row(6), { asked: true, onlyKeep: "the prices" }),
  ]);
  const id = (number: number) => idOf(row(number));
  const no = async (number: number, ...outcome: string[]) => assert.equal((await notClosed(world, listed.run, id(number), at("06:31"), ...outcome)).code, "INPUT_NOT_SETTLED", `${number} ${outcome.join(" ")}`);
  const yes = (number: number, ...outcome: string[]) => close(world, listed.run, id(number), at("06:32"), ...outcome);
  assert.ok(original.startsWith("src-"));
  await no(2, "--empty");
  await yes(1, "--empty");
  await no(2, "--blocked", "TOO_FRESH");
  await yes(3, "--blocked", "TOO_FRESH");
  await no(4, "--blocked", "CHECKED_FROM_UNKNOWN");
  await yes(5, "--blocked", "CHECKED_FROM_UNKNOWN");
  await no(4, "--blocked", "PUBLISH_ASK");
  await yes(6, "--blocked", "PUBLISH_ASK");
  await no(2, "--deferred", "question", "--code", "LEFT_BY_USER");
  await no(2, "--dropped");
  for (const wrong of [["--deferred", "later"], ["--deferred", "question"], ["--blocked", "BUSY"], ["--deferred", "failed", "--code", "OTHER"], ["--taken", "--empty"], []]) {
    assert.equal((await notClosed(world, listed.run, id(2), at("06:33"), ...wrong)).code, "USAGE", wrong.join(" "));
  }
  await yes(2, "--deferred", "unreadable");
  await yes(4, "--deferred", "question", "--code", "ORIGINAL_WAITS");
  const ended = await finish(world, listed.run, at("06:34"));
  assert.deepEqual(ended.counts, { inputs: 1, left: 0, skipped: 3, open: 0, failed: 1 }, "the request and the empty row are in no count");
});

test("a request closes once its original is a source, and one nobody closed keeps the run open", async (context) => {
  const world = await newWorld(context);
  const listed = await list(world, at("06:30"), [inboxRow(row(1), { asked: true, onlyKeep: "the prices" })]);
  assert.equal(listed.open[0].kind, "request");
  const open = await finish(world, listed.run, at("06:31"));
  assert.deepEqual([open.complete, open.counts.open], [false, 1]);
  await writeSource(world, keyOf(row(1)), at("06:32"));
  await close(world, listed.run, idOf(row(1)), at("06:33"), "--taken", "--no-notes");
  assert.deepEqual((await finish(world, listed.run, at("06:34"))).counts, { inputs: 0, left: 0, skipped: 0, open: 0, failed: 0 });
});

test("--only and --file: a session lists what you name, and an unattended run always lists every place", async (context) => {
  const world = await newWorld(context, { drop: true });
  const file = join(world.home, "named.txt");
  await writeFile(file, "named");
  const named = await ok(world, ["inputs", "list", "--file", file], at("06:30"));
  assert.deepEqual([named.places, named.open[0].files], [{ named: { state: "listed" } }, [{ place: "named", path: file }]]);
  assert.equal((await ok(world, ["inputs", "list", "--file", file], at("06:31"))).resumed, true);
  assert.equal((await ok(world, ["inputs", "list", "--only", "drop-folder"], at("06:32"))).resumed, false, "another set of places is another ledger");
  for (const args of [["--unattended", "--only", "drop-folder"], ["--unattended", "--file", file], ["--only", "named"], ["--only", "elsewhere"], ["--only", "pull:gmail"], ["--notion-failed", "asleep"]]) {
    assert.equal((await refused(world, ["inputs", "list", ...args], at("06:33"))).code, "USAGE", args.join(" "));
  }
  assert.equal((await refused(world, ["inputs", "list", "--notion-failed", "login", "--snapshot", file], at("06:33"))).code, "USAGE");
  assert.equal((await refused(world, ["inputs", "list", "--file", join(world.home, "nowhere.txt")], at("06:33"))).code, "INPUT_UNREADABLE");
  assert.equal((await refused({ ...world, env: { UB_RUN_JOB: "weekly-review" } }, ["inputs", "list", "--only", "drop-folder"], at("06:33"))).code, "USAGE", "any job is unattended");
});

test("a snapshot that isn't this run's pull is refused", async (context) => {
  const world = await newWorld(context);
  const old = await pull(world, at("06:30"), []);
  await pull(world, at("06:40"), [inboxRow(row(1))]);
  assert.equal((await refused(world, ["inputs", "list", "--unattended", "--snapshot", old], at("06:41"))).code, "SNAPSHOT_NOT_CURRENT");
});

test("the ledger is ignored by Git, keeps the last 30 runs, and the three commands are writing commands", async (context) => {
  const world = await newWorld(context);
  for (let minute = 0; minute < 32; minute += 1) {
    const time = at(`06:${String(minute).padStart(2, "0")}`);
    await ok(world, ["inputs", "list", "--only", "drop-folder"], time).then((listed) => finish(world, listed.run, time));
  }
  const ledgers = await ledgersOf(world);
  assert.deepEqual([ledgers.length, ledgers[0]!.touched, ledgers.at(-1)!.touched], [30, at("06:02"), at("06:31")]);
  assert.match(await readFile(join(world.dir, ".gitignore"), "utf8"), /^\/?_runs\/$/m);
  for (const command of ["inputs list", "inputs close", "inputs finish"]) assert.ok([...WRITING_COMMANDS].includes(command), command);
});

test("status's words for what a scheduled run left out", () => {
  assert.equal(leftOutWords(1, []), "didn't account for everything: 1 input left out");
  assert.equal(leftOutWords(2, ["notion:login", "repo:acme-api"]), "didn't account for everything: 2 inputs left out, Notion login, linked repo");
  assert.equal(leftOutWords(0, ["all"]), "didn't list its inputs");
});

test("a scheduled run leaves a meeting whose left-out passage can't be read: nothing is saved, the reason names the line, and the next run lists it again", async (context) => {
  const transcript = "The launch is in May.\n\nThe budget is final. The secret figure is zebra95.\n\nBob may leave.";
  const minutes = (title: string, selection: string, entry: string) => `## Launch [s1]\n- Launch in May [s1.i1]\n- The budget is final [s1.i2]\n\n## ${title} [s2]\n- The figure [s2.i1]\n\n<details>\n<summary>For the brain</summary>\n[s1] Selection: Use in brain\n[s1.i1] "launch is in May"\n[s1.i2] "budget is final"\n[s2] Selection: ${selection}\n${entry}\n</details>\n`;
  for (const [given, line, write] of [
    [minutes("Money", "Meeting only", "[s2.i1] \"Bob may leave\" ‘secret figure’"), "‘secret figure’", "write each of its quotes as \"…\""],
    [minutes("Money", "Use in brain", "[s2.i1] \"Meeting only\": \"secret figure\""), "[s2.i1] \"Meeting only\"", "write Meeting only: [s2.i1] \"…\""],
    [minutes("Money \"Meeting only\"", "Use in brain", "[s2.i1] \"secret figure\""), "## Money \"Meeting only\" [s2]", "write [s2] Selection: Meeting only"],
    [minutes("Dinero", "Usar en el cerebro", "[s2.i1] «Solo la reunión»: \"secret figure\""), "[s2.i1] «Solo la reunión»", "write Solo la reunión: [s2.i1] \"…\""],
    [minutes("Dinero «Solo la reunión»", "Usar en el cerebro", "[s2.i1] \"secret figure\""), "## Dinero «Solo la reunión» [s2]", "write [s2] Selección: Solo la reunión"],
  ] as const) {
    const world = await newWorld(context);
    const meeting = meetingRow(row(7), DAY);
    const listed = await list(world, at("06:30"), [], ["--unattended"], [meeting]);
    assert.deepEqual(idsOf(listed.open), [idOf(row(7))]);
    const [summary, said] = [join(world.home, "summary.md"), join(world.home, "transcript.md")];
    await writeFile(summary, given);
    await writeFile(said, transcript);
    const files = ["--page", row(7), "--summary", summary, "--transcript", said];
    const plan = await ok(world, ["source", "extract-plan", ...files], at("06:31"));
    assert.deepEqual([plan.ok, plan.body], [false, null]);
    assert.ok(plan.problems.some((problem: Json) => problem.reason.includes(line) && problem.reason.includes(write)), JSON.stringify(plan.problems));
    const before = await readdir(world.dir, { recursive: true });
    const refusal = await refused(world, ["source", "extract", ...files, "--title", "Test", "--date", DAY], at("06:32"));
    assert.match(refusal.message, /blocked/);
    assert.deepEqual(await readdir(world.dir, { recursive: true }), before, "nothing is written");
    await notClosed(world, listed.run, idOf(row(7)), at("06:33"), "--taken");
    await close(world, listed.run, idOf(row(7)), at("06:34"), "--deferred", "question", "--code", "SELECTION");
    const ended = await finish(world, listed.run, at("06:35"));
    assert.deepEqual([ended.counts.inputs, ended.counts.skipped], [0, 1], JSON.stringify(ended));
    await logLine(world, at("06:36"));
    const next = await list(world, at("07:30"), [], ["--unattended"], [meeting]);
    assert.deepEqual(idsOf(next.open), [idOf(row(7))]);
  }
});

test("a scheduled run is told to name the line and the reason of an input it skips", async () => {
  for (const path of ["brain/brain-ingest/references/selection.md", "brain/brain-catch-up/references/unattended.md"]) {
    const rule = (await readFile(join(import.meta.dirname, "..", path), "utf8")).split("\n").find((text) => /skip.*it|skip the input/i.test(text) && /`reason`/.test(text));
    assert.match(rule ?? "", /the line and (?:the problem's )?`reason`/, path);
  }
});
