import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { excludableDecision, INPUT, mark, SECRET } from "./exclusion-fixture.ts";
import { approveNote, brain, fixtureCopy, type CliRun } from "./helpers.ts";

const NOW = "2026-12-10T09:00:00Z";
const LATER = "2026-12-10T10:00:00Z";
const AFTER = "2026-12-10T11:00:00Z";
const AREA = "area-2m7c4h8n";
const PROJECT = "prj-9x4t1b7e";
const SYNC = "mtg-8c4n2p7w";
const THREAD = "18c2f0a1b2c3d4e5";
const KEY = `app:gmail/${THREAD}`;
const FILE = `_suppressions/app%3Agmail%2F${THREAD}.json`;
const SHEET = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
const GMAIL = { take: "Client emails", tag: "For the brain", tag_name: "For the brain", area: AREA, when: "catch-up" };

const git = (dir: string, ...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });

async function world(context: TestContext) {
  const dir = await fixtureCopy(context);
  const settle = () => {
    if (!existsSync(join(dir, ".git"))) { git(dir, "init", "-q"); git(dir, "config", "user.email", "t@example.com"); git(dir, "config", "user.name", "T"); }
    git(dir, "add", "-A");
    if (git(dir, "status", "--porcelain").trim() !== "") git(dir, "commit", "-q", "-m", "state");
  };
  const run = async (args: string[], input?: unknown, now = NOW): Promise<CliRun> => {
    const extra: string[] = [];
    if (input !== undefined) { const file = join(dir, "..", `in-${Math.random().toString(36).slice(2)}.json`); await writeFile(file, JSON.stringify(input)); extra.push("--input", file); }
    return brain([...args, ...extra, "--brain", dir, "--now", now, "--json"]);
  };
  const ok = async (pending: Promise<CliRun>) => {
    const result = await pending;
    assert.equal(result.json.ok, true, result.stdout);
    return result.json.data;
  };
  const note = async (type: string, title: string, frontmatter: Record<string, unknown>, body: string): Promise<{ id: string; path: string }> =>
    (await ok(run(["note", "new"], { notes: [{ type, title, frontmatter, body }] }))).created[0];
  const on = new Set<string>();
  const switchOn = async (name: string) => {
    if (on.has(name)) return;
    on.add(name);
    const database = /^database:(.+)$/.exec(name)?.[1];
    if (database !== undefined) {
      const sheet = database === "deals";
      await ok(run(["database", "add", database, "--title", sheet ? "Deals" : "Clients", "--app", sheet ? "sheets" : "notion", "--area", AREA, "--purpose", "Our clients", "--write", "no", ...(sheet ? ["--id", SHEET, "--sheet", "Deals"] : ["--id", "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3"])]));
      const property = (title: string, id: string) => (sheet ? { name: title } : { name: title, id });
      await ok(run(["database", "connect", database, "--mode", "source"], { map: { title: property("Name", "title"), status: property("Stage", "s"), tag: property("For the brain", "t") } }));
    }
    await ok(run(["switch", "on", name]));
  };
  const pulled = async (key: string, pulledBy: string, kind: string, body: string, title: string, more: Record<string, unknown> = {}) => {
    await switchOn(pulledBy);
    return note("source", title, { source_key: key, kind, pulled_by: pulledBy, area: AREA, ...(pulledBy === "drive" ? { file_name: "quote.md", converter: "verbatim" } : {}), ...more }, body);
  };
  const decision = (title: string, sources: string[], body: string) =>
    note("decision", title, { summary: title, date: "2026-12-05", assessment: "accepted", projects: [PROJECT], sources }, body);
  const candidates = async (question: string, types = "decision,source") =>
    (await ok(run(["query", "--candidates", question, "--types", types]))).candidates.map((entry: { id: string }) => entry.id) as string[];
  const read = async (id: string) => (await ok(run(["query", "--read", id]))).notes[0];
  return { dir, settle, run, ok, note, pulled, switchOn, decision, candidates, read };
}

test("a forgotten email leaves answers, packs and reports, its notes wait for their cleanup item, and the record is written once", async (context) => {
  const w = await world(context);
  const email = await w.pulled(KEY, "gmail", "email", "Zephyrquote approved at 48,000 by the client.\n", "Zephyrquote approval (email)");
  const only = await w.decision("Zephyrquote accepted", [email.id], "We accepted the Zephyrquote at 48,000.\n");
  const both = await w.decision("Kickoff date set", [email.id, SYNC], "Kickoff on Monday, as the sync and the email said.\n");
  const body = `## Where it stands\n\nAgreed ([Zephyrquote accepted](../${only.path})).\n\n## Timeline\n\n- None\n\n## Decisions in force\n\n- None\n\n## Open questions and risks\n\n- None\n\n## People involved\n\n- None\n\n## Gaps\n\n- None\n`;
  await approveNote(w.dir, only.path);
  const report = await w.ok(w.run(["report", "new"], { title: "Zephyrquote: where we stand", question: "Where does it stand?", body }));
  assert.deepEqual((await w.candidates("Zephyrquote")).sort(), [email.id, only.id].sort());
  assert.equal((await w.read(report.id)).status, "ok");
  await w.ok(w.run(["pack", "chatgpt"]));
  assert.match(await readFile(join(w.dir, "packs/chatgpt.md"), "utf8"), /Zephyrquote/, "before, the pack holds the decision");
  w.settle();

  const dry = await w.ok(w.run(["source", "forget", email.id, "--dry-run"], undefined, LATER));
  assert.deepEqual(dry.forgotten, [{ input: KEY, file: FILE, sources: [email.id] }]);
  assert.equal(dry.dry_run, true);
  assert.equal(existsSync(join(w.dir, FILE)), false, "a dry run writes nothing");

  const forgotten = await w.ok(w.run(["source", "forget", email.id], undefined, LATER));
  assert.deepEqual(forgotten.forgotten, [{ input: KEY, file: FILE, sources: [email.id] }]);
  assert.deepEqual(JSON.parse(await readFile(join(w.dir, FILE), "utf8")), { input: KEY, records: [{ kind: "forget", version: 0, passages: [], full_copies: [email.id], written: LATER, status: "active" }] });
  const log = await readFile(join(w.dir, "log/2026-12.md"), "utf8");
  assert.match(log, /source-forget - "" inputs=1 sources=1$/m);
  assert.doesNotMatch(log.split("\n").filter((line) => line.includes("source-forget")).join("\n"), /Zephyrquote/, "the log names no title");

  assert.deepEqual(await w.candidates("Zephyrquote"), []);
  assert.ok(!(await w.candidates("Kickoff Monday")).includes(both.id), "a note with text tied to no passage is withheld whole until its cleanup item is decided");
  assert.notEqual((await w.read(email.id)).status, "ok");
  assert.equal((await w.read(report.id)).status, "withheld");
  await w.ok(w.run(["report", "new"], { refresh: report.id, body: body.replace(/Agreed \(\[.*\)\)\./, "Nothing is agreed.") }, LATER.replace("10:00", "10:05")));
  const refreshed = await w.read(report.id);
  assert.equal(refreshed.status, "ok", "a refresh written after the forget is read again");
  assert.doesNotMatch(JSON.stringify(refreshed), /Zephyrquote accepted\]/);
  await w.ok(w.run(["pack", "claude"], undefined, LATER));
  assert.doesNotMatch(await readFile(join(w.dir, "packs/claude.md"), "utf8"), /Zephyrquote|48,000/, "a new pack leaves it out");
  assert.doesNotMatch(JSON.stringify(await w.ok(w.run(["recall", "--pack"], undefined, LATER))), /Zephyrquote|48,000/);
  w.settle();

  const head = git(w.dir, "rev-parse", "HEAD");
  const again = await w.ok(w.run(["source", "forget", KEY], undefined, AFTER));
  assert.deepEqual([again.forgotten, again.already], [[], [KEY]]);
  assert.equal(git(w.dir, "rev-parse", "HEAD"), head);
  assert.equal(git(w.dir, "status", "--porcelain").trim(), "", "forgetting twice writes nothing");
  assert.equal(JSON.parse(await readFile(join(w.dir, FILE), "utf8")).records.length, 1);
});

test("the cleanup proposal takes a forgotten key, Keep brings back the note that stands alone, and the item itself stays out", async (context) => {
  const w = await world(context);
  const email = await w.pulled(KEY, "gmail", "email", "Zephyrquote approved at 48,000.\n", "Zephyrquote approval (email)");
  const only = await w.decision("Zephyrquote accepted", [email.id], "We accepted the Zephyrquote at 48,000.\n");
  const both = await w.decision("Kickoff date set", [email.id, SYNC], "Kickoff on Monday.\n");
  w.settle();
  await w.ok(w.run(["source", "forget", email.id], undefined, LATER));

  const plan = await w.ok(w.run(["source", "cleanup-plan", "--input", KEY]));
  assert.equal(plan.latest_extract, null);
  assert.deepEqual(plan.notes.map((entry: { note: string }) => entry.note).sort(), [only.id, both.id].sort());
  assert.equal((await w.run(["source", "cleanup-plan", "--input", KEY, "--page", KEY])).json.error.code, "USAGE");
  const proposed = await w.ok(w.run(["source", "cleanup-propose", "--input", KEY], undefined, LATER));
  assert.equal(proposed.result, "WRITTEN");
  w.settle();
  const items = (await w.ok(w.run(["proposal", "list", "--waiting"]))).proposals?.find((entry: { id: string }) => entry.id === proposed.proposal)?.items
    ?? parseItems(await readFile(join(w.dir, proposed.path), "utf8"));
  const byRef = new Map(items.map((item: { ref: string; item_id: string }) => [item.ref, item.item_id]));
  const decided = await w.ok(w.run(["apply"], { decisions: [{ proposal: proposed.proposal, decided_at: AFTER, decided_by: "chat", action: "fix", note: "keep the kickoff, drop the quote", fixes: [{ item: byRef.get(both.id), value: "Keep" }, { item: byRef.get(only.id), value: "Remove" }] }] }, AFTER));
  assert.equal(decided.decisions[0].result, "applied", JSON.stringify(decided));
  assert.equal(decided.decisions[0].reconciled, true);
  assert.equal(JSON.parse(await readFile(join(w.dir, FILE), "utf8")).records[0].status, "reconciled");
  assert.ok((await w.candidates("Kickoff Monday")).includes(both.id), "the note you kept is back");
  assert.deepEqual(await w.candidates("Zephyrquote"), [], "the email stays out after its record is reconciled");
});

function parseItems(text: string): Array<{ ref: string; item_id: string }> {
  return [...text.matchAll(/- item_id: (it-[0-9a-z]+)\n\s+kind: \w+\n\s+ref: ([a-z]+-[0-9a-z]+)/g)].map((match) => ({ item_id: match[1]!, ref: match[2]! }));
}

test("pull plan never returns a forgotten item again, however it changed", async (context) => {
  const w = await world(context);
  await w.ok(w.run(["pull", "rule", "gmail"], GMAIL));
  const listing = { items: [{ id: THREAD, tags: ["For the brain"], changed: "2026-12-05T08:00:00Z" }, { id: "18c2f0a1b2c3d4e6", tags: ["For the brain"], changed: "2026-12-05T08:01:00Z" }] };
  const email = await w.pulled(KEY, "gmail", "email", "A quote approval.\n", "Quote approval (email)", { captured: "2026-12-06T00:00:00Z" });
  w.settle();
  await w.ok(w.run(["source", "forget", email.id], undefined, LATER));
  listing.items[0]!.changed = "2026-12-10T10:30:00Z";
  const plan = await w.ok(w.run(["pull", "plan", "gmail"], listing, AFTER));
  assert.equal(plan.forgotten, 1);
  assert.deepEqual(plan.batches.flatMap((batch: { items: Array<{ key: string }> }) => batch.items.map((item) => item.key)), ["app:gmail/18c2f0a1b2c3d4e6"]);
  const recorded = await w.ok(w.run(["pull", "record", "gmail"], { plan, taken: [] }, AFTER));
  assert.equal(recorded.rule, "gmail");
});

test("each kind of pulled item can be forgotten: a Drive file, a Slack and a Teams message, a calendar event, a Sheet and a Notion row", async (context) => {
  const w = await world(context);
  const items: Array<[string, string, string]> = [
    ["app:drive/1AbCdEfGhIjKlMnOpQrStUvWxYz012345", "drive", "document"],
    ["app:slack/C0123ABCD/1733500000.000100", "slack", "chat"],
    ["app:teams/19:a1b2c3d4@thread.tacv2/1733500200000", "teams", "chat"],
    ["app:calendar/evt7k2m9q4x", "calendar", "note"],
    [`app:sheets/${SHEET}/0123456789abcdef`, "database:deals", "row"],
    ["notion:5e6f7081-92a3-4b4c-8d5e-6f708192a3b4", "database:clients", "row"],
  ];
  const made = [];
  for (const [n, [key, by, kind]] of items.entries()) {
    made.push(await w.pulled(key, by, kind, `Quillfeather item ${n} says the budget is ${n}00.\n`, `Item ${n}`));
  }
  assert.equal((await w.candidates("Quillfeather", "source")).length, items.length);
  w.settle();
  for (const [key] of items) await w.ok(w.run(["source", "forget", key], undefined, LATER));
  assert.deepEqual(await w.candidates("Quillfeather", "source"), []);
  const files = (await readdir(join(w.dir, "_suppressions"))).sort();
  assert.ok(files.includes("5e6f7081-92a3-4b4c-8d5e-6f708192a3b4.json"), "a Notion row's input is its page id, the file an extract would use");
  assert.ok(files.every((name) => /^[A-Za-z0-9._%-]+\.json$/.test(name)), files.join(", "));
  for (const name of files) assert.equal(JSON.parse(await readFile(join(w.dir, "_suppressions", name), "utf8")).records[0].kind, "forget");
});

test("--from forgets every source pulled under that switch and nothing else", async (context) => {
  const w = await world(context);
  const one = await w.pulled("app:slack/C0123ABCD/1733500000.000100", "slack", "chat", "Brambleweft first.\n", "Slack one");
  const two = await w.pulled("app:slack/C0123ABCD/1733500100.000200", "slack", "chat", "Brambleweft second.\n", "Slack two");
  const mail = await w.pulled(KEY, "gmail", "email", "Brambleweft by mail.\n", "Mail");
  w.settle();
  const data = await w.ok(w.run(["source", "forget", "--from", "slack"], undefined, LATER));
  assert.deepEqual(data.forgotten.map((entry: { sources: string[] }) => entry.sources[0]).sort(), [one.id, two.id].sort());
  assert.deepEqual(await w.candidates("Brambleweft", "source"), [mail.id]);
  const none = await w.ok(w.run(["source", "forget", "--from", "teams"], undefined, LATER));
  assert.deepEqual([none.forgotten, none.already], [[], []]);
});

test("forget refuses what it can't forget, and writes nothing", async (context) => {
  const w = await world(context);
  w.settle();
  const code = async (args: string[]) => (await w.run(["source", "forget", ...args])).json.error.code;
  assert.equal(await code([]), "USAGE");
  assert.equal(await code([KEY, "--from", "gmail"]), "USAGE");
  assert.equal(await code(["--from", "outlook"]), "USAGE");
  assert.equal(await code(["src-zzzzzzzz"]), "UNKNOWN_ID");
  assert.equal(await code(["app:gmail/nothing"]), "UNKNOWN_ID");
  assert.equal(await code(["src-2k6m9p3t"]), "INPUT_INVALID", "a meeting's source is left out with Meeting only");
  assert.equal(existsSync(join(w.dir, "_suppressions")), false);
});

test("a damaged suppression record stops forget and pull plan", async (context) => {
  const w = await world(context);
  const email = await w.pulled(KEY, "gmail", "email", "A quote.\n", "Quote (email)");
  w.settle();
  await w.ok(w.run(["source", "forget", email.id, "--dry-run"]));
  const { mkdir } = await import("node:fs/promises");
  await mkdir(join(w.dir, "_suppressions"), { recursive: true });
  await writeFile(join(w.dir, "_suppressions/broken.json"), "{");
  assert.equal((await w.run(["source", "forget", email.id])).json.error.code, "SUPPRESSIONS_UNREADABLE");
  await w.ok(w.run(["pull", "rule", "gmail"], GMAIL));
  assert.equal((await w.run(["pull", "plan", "gmail"], { items: [] })).json.error.code, "SUPPRESSIONS_UNREADABLE");
});

const OTHER_THREAD = "18c2f0a1b2c3d4e6";
const OTHER_KEY = `app:gmail/${OTHER_THREAD}`;
const recordStatus = async (dir: string, input: string) => JSON.parse(await readFile(join(dir, "_suppressions", `${input.replace(":", "%3A").replace("/", "%2F")}.json`), "utf8")).records.map((record: { status: string }) => record.status);
const frontmatter = async (dir: string, path: string) => parseFrontmatter(await readFile(join(dir, path), "utf8")).attributes as Record<string, any>;

type World = Awaited<ReturnType<typeof world>>;
type Item = { item_id: string; kind: string; ref: string; inputs?: string[] };
async function propose(w: World, input: string, ...more: string[]): Promise<{ result: string; proposal: string; path: string; items: Item[] }> {
  const data = await w.ok(w.run(["source", "cleanup-propose", "--input", input, ...more], undefined, LATER));
  w.settle();
  return { ...data, items: data.path === undefined ? [] : (await frontmatter(w.dir, data.path)).items };
}
async function decide(w: World, proposal: string, decision: Record<string, unknown> = { action: "approve" }) {
  const data = await w.ok(w.run(["apply"], { decisions: [{ proposal, decided_at: AFTER, decided_by: "chat", ...decision }] }, AFTER));
  w.settle();
  return data.decisions[0] as Record<string, any>;
}

test("an earlier exclusion's notes are not in a forgotten email's clean-up, and accepting it leaves them as they were (CC-679)", async (context) => {
  const w = await world(context);
  const older = await excludableDecision(w.dir, SYNC, PROJECT, true);
  await older.exclude();
  const alone = await w.note("decision", "Quillfeather discount", { summary: "The discount is 95,000.", date: "2026-12-05", assessment: "accepted", projects: [PROJECT], sources: ["src-ex1a3b4c"] }, `SECRET ${SECRET} ${mark(2, SECRET)}\n`);
  const untouched = await Promise.all([older.note, alone].map((entry) => readFile(join(w.dir, entry.path), "utf8")));
  const email = await w.pulled(KEY, "gmail", "email", "Zephyrquote approved at 48,000.\n", "Zephyrquote approval (email)");
  const only = await w.decision("Zephyrquote accepted", [email.id], "We accepted the Zephyrquote at 48,000.\n");
  w.settle();
  await w.ok(w.run(["source", "forget", email.id], undefined, LATER));
  w.settle();

  const plan = await w.ok(w.run(["source", "cleanup-plan", "--input", KEY]));
  assert.deepEqual(plan.notes.map((entry: { note: string }) => entry.note), [only.id]);
  const proposed = await propose(w, KEY);
  assert.deepEqual(proposed.items.map((item) => [item.kind, item.ref]), [["independence", only.id]]);
  const decided = await decide(w, proposed.proposal);
  assert.deepEqual([decided.result, decided.reconciled], ["applied", true], JSON.stringify(decided));
  assert.deepEqual(await recordStatus(w.dir, KEY), ["reconciled"]);
  assert.deepEqual(await recordStatus(w.dir, INPUT), ["active"], "the earlier exclusion still waits for its own clean-up");
  assert.deepEqual(await Promise.all([older.note, alone].map((entry) => readFile(join(w.dir, entry.path), "utf8"))), untouched);
  assert.deepEqual(await w.candidates("Zephyrquote"), []);
  assert.doesNotMatch(JSON.stringify([await w.read(older.note.id), await w.read(alone.id)]), /95,000/, "what the earlier exclusion withholds stays withheld");

  const page = await w.ok(w.run(["source", "cleanup-plan", "--page", INPUT]));
  assert.deepEqual(page.notes.map((entry: { note: string }) => entry.note).sort(), [older.note.id, alone.id].sort(), "the page form lists its own notes only");
  const mine = await propose(w, INPUT);
  const done = await decide(w, mine.proposal);
  assert.deepEqual([done.result, done.reconciled], ["applied", true], JSON.stringify(done));
  assert.equal((await frontmatter(w.dir, alone.path)).lifecycle, "archived", "a decision with nothing left goes, so its title and summary don't come back");
  assert.doesNotMatch(JSON.stringify([await w.read(older.note.id), await w.read(alone.id)]), /95,000|Quillfeather/);
  assert.deepEqual(await w.candidates("Quillfeather discount"), []);
});

test("a note that rests on the forgotten email and on an earlier exclusion loses only the email's statements, and the other's stay withheld for its own clean-up (CC-679)", async (context) => {
  const w = await world(context);
  const older = await excludableDecision(w.dir, SYNC, PROJECT, true);
  await older.exclude();
  const email = await w.pulled(KEY, "gmail", "email", "Zephyrquote approved at 48,000.\n", "Zephyrquote approval (email)");
  const person = await w.note("person", "Lena Hartwell", {
    summary: "Approved 48,000 and priced 95,000.", sources: [SYNC, email.id, "src-ex1a3b4c"],
    timeline: [{ field: "role", value: "buyer at 48,000", from: "2026-12-05", learned: "2026-12-05", source: email.id, assessment: "accepted" }, { field: "phone", value: "555-0100", from: "2026-12-04", learned: "2026-12-04", source: SYNC, assessment: "accepted" }],
    facts: { role: "buyer at 48,000", phone: "555-0100" },
  }, `Kept statement. ${mark(1, "A live paragraph.")}\n\nSECRET ${SECRET} ${mark(2, SECRET)}\n`);
  w.settle();
  await w.ok(w.run(["source", "forget", email.id], undefined, LATER));
  w.settle();

  const plan = await w.ok(w.run(["source", "cleanup-plan", "--input", KEY]));
  const entry = plan.notes.find((found: { note: string }) => found.note === person.id);
  assert.deepEqual([plan.notes.length, entry.whole, entry.restricted, entry.restricted_timeline, entry.restricted_facts], [1, false, [], [0], ["role"]]);
  assert.deepEqual(entry.kept.map((line: { text: string }) => line.text.slice(0, 15)), ["Kept statement."], "a line the other exclusion restricts is not shown as one that stays");
  const proposed = await propose(w, KEY);
  const decided = await decide(w, proposed.proposal, { action: "fix", note: "in my words", fixes: [{ item: proposed.items[0]!.item_id, value: "Lena is the buyer." }] });
  assert.deepEqual([decided.result, decided.reconciled], ["applied", true], JSON.stringify(decided));
  const written = await readFile(join(w.dir, person.path), "utf8");
  assert.doesNotMatch(written, /48,000/, "nothing of the email is left");
  assert.match(written, /Lena is the buyer\.[\s\S]*SECRET/, "a correction can't drop a line that waits for another clean-up");
  const attributes = await frontmatter(w.dir, person.path);
  assert.deepEqual([attributes.lineage_cleared, attributes.timeline.length, attributes.facts?.role, attributes.summary], [[KEY], 1, undefined, "Lena is the buyer."]);
  assert.doesNotMatch(JSON.stringify(await w.read(person.id)), /95,000|48,000/);
  assert.ok((await w.ok(w.run(["source", "cleanup-plan", "--page", INPUT]))).notes.some((found: { note: string }) => found.note === person.id), "the other clean-up still asks about it");
});

test("two emails forgotten together: each proposal holds its own note, and the note resting on both is asked about once and leaves nothing behind (CC-679)", async (context) => {
  for (const answer of ["Remove", "Keep"] as const) {
    const w = await world(context);
    const [one, two] = [await w.pulled(KEY, "gmail", "email", "Zephyrquote at 48,000.\n", "Quote one (email)"), await w.pulled(OTHER_KEY, "gmail", "email", "Bramblequote at 51,000.\n", "Quote two (email)")];
    const first = await w.decision("Zephyrquote accepted", [one.id], "We accepted 48,000.\n");
    const second = await w.decision("Bramblequote accepted", [two.id], "We accepted 51,000.\n");
    const both = await w.note("reference", "Kestrelplan", { summary: "The two quotes.", origin: "learned", projects: [PROJECT], sources: [one.id, two.id] }, "Kestrelplan compares the two quotes.\n");
    w.settle();
    await w.ok(w.run(["source", "forget", "--from", "gmail"], undefined, LATER));
    w.settle();
    const a = await propose(w, KEY);
    const b = await propose(w, OTHER_KEY);
    assert.deepEqual([a, b].map((entry) => entry.items.map((item) => item.ref).sort()), [[first.id, both.id].sort(), [second.id]]);
    const shared = a.items.find((item) => item.ref === both.id)!;
    assert.deepEqual(shared.inputs, [KEY, OTHER_KEY], "the item names both emails it answers for");
    assert.equal((await w.ok(w.run(["source", "cleanup-plan", "--input", OTHER_KEY]))).notes.find((entry: { note: string }) => entry.note === both.id).asked_in, a.proposal);

    const done = await decide(w, a.proposal, answer === "Remove" ? { action: "approve" } : { action: "fix", note: "keep the plan", fixes: [{ item: shared.item_id, value: "Keep" }] });
    assert.deepEqual([done.result, done.reconciled], ["applied", true], JSON.stringify(done));
    assert.deepEqual(await recordStatus(w.dir, OTHER_KEY), ["active"], "the second email's own note still waits");
    const last = await decide(w, b.proposal);
    assert.deepEqual([last.result, last.reconciled, last.changed.includes(second.path)], ["applied", true, true], JSON.stringify(last));
    assert.deepEqual([await recordStatus(w.dir, KEY), await recordStatus(w.dir, OTHER_KEY)], [["reconciled"], ["reconciled"]]);
    assert.deepEqual([(await propose(w, KEY)).result, (await propose(w, OTHER_KEY)).result], ["NOTHING_TO_CLEAN", "NOTHING_TO_CLEAN"]);
    assert.deepEqual(await w.candidates("Zephyrquote Bramblequote"), []);
    assert.equal((await w.candidates("Kestrelplan", "reference")).includes(both.id), answer === "Keep");
  }
});

test("a second email whose only note is asked about already has no proposal of its own, and that answer settles it (CC-679)", async (context) => {
  const w = await world(context);
  const [one, two] = [await w.pulled(KEY, "gmail", "email", "Zephyrquote at 48,000.\n", "Quote one (email)"), await w.pulled(OTHER_KEY, "gmail", "email", "Bramblequote at 51,000.\n", "Quote two (email)")];
  await w.decision("Both quotes accepted", [one.id, two.id], "We accepted both.\n");
  w.settle();
  await w.ok(w.run(["source", "forget", "--from", "gmail"], undefined, LATER));
  w.settle();
  const a = await propose(w, KEY);
  const b = await propose(w, OTHER_KEY);
  assert.deepEqual([b.result, b.proposal], ["PENDING_EXISTS", a.proposal]);
  await decide(w, a.proposal);
  assert.deepEqual([await recordStatus(w.dir, KEY), await recordStatus(w.dir, OTHER_KEY)], [["reconciled"], ["reconciled"]]);
});

test("an email forgotten while another's clean-up waits asks for itself, since the first question didn't name it (CC-679)", async (context) => {
  const w = await world(context);
  const [one, two] = [await w.pulled(KEY, "gmail", "email", "Zephyrquote at 48,000.\n", "Quote one (email)"), await w.pulled(OTHER_KEY, "gmail", "email", "Bramblequote at 51,000.\n", "Quote two (email)")];
  const both = await w.decision("Kestrel kickoff", [one.id, two.id], "Kestrel starts Monday.\n");
  w.settle();
  await w.ok(w.run(["source", "forget", one.id], undefined, LATER));
  w.settle();
  const a = await propose(w, KEY);
  await w.ok(w.run(["source", "forget", two.id], undefined, LATER));
  w.settle();
  const b = await propose(w, OTHER_KEY);
  assert.deepEqual([a.items.map((item) => item.inputs), b.items.map((item) => [item.ref, item.inputs])], [[undefined], [[both.id, undefined]]]);
  await decide(w, a.proposal, { action: "fix", note: "keep", fixes: [{ item: a.items[0]!.item_id, value: "Keep" }] });
  assert.deepEqual([await recordStatus(w.dir, KEY), await recordStatus(w.dir, OTHER_KEY)], [["reconciled"], ["active"]]);
  assert.ok(!(await w.candidates("Kestrel kickoff")).includes(both.id), "Keep for the first email doesn't release the second");
});

test("a note whose source has no known input is asked about for the forgotten email, and stays withheld until every exclusion is answered (CC-679)", async (context) => {
  const w = await world(context);
  const older = await excludableDecision(w.dir, SYNC, PROJECT, true);
  await older.exclude();
  await writeFile(join(w.dir, "knowledge/meetings/2026-12-01-orphan.md"), "---\nid: mtg-9a9b9c9d\ntype: meeting\ntitle: Orphan sync\ndate: 2026-12-01\n---\nTalked.\n");
  const email = await w.pulled(KEY, "gmail", "email", "Zephyrquote at 48,000.\n", "Quote (email)");
  const unknown = await w.decision("Kestrel venue", ["mtg-9a9b9c9d"], "Kestrel is at the harbour.\n");
  w.settle();
  await w.ok(w.run(["source", "forget", email.id], undefined, LATER));
  w.settle();
  const plan = await w.ok(w.run(["source", "cleanup-plan", "--input", KEY]));
  assert.deepEqual(plan.notes.map((entry: { note: string; reason: string }) => [entry.note, entry.reason]), [[unknown.id, "unknown lineage"]]);
  const proposed = await propose(w, KEY);
  const kept = await decide(w, proposed.proposal, { action: "fix", note: "keep", fixes: [{ item: proposed.items[0]!.item_id, value: "Keep" }] });
  assert.deepEqual([kept.result, kept.reconciled], ["applied", true], JSON.stringify(kept));
  assert.ok(!(await w.candidates("Kestrel venue")).includes(unknown.id), "the earlier exclusion still withholds it");
  assert.ok((await w.ok(w.run(["source", "cleanup-plan", "--page", INPUT]))).notes.some((entry: { note: string }) => entry.note === unknown.id));
});

async function personOnEmails(w: World, emails: Array<[field: string, source: string]>) {
  const timeline = emails.map(([field, source]) => ({ field, value: `${field} value`, from: "2026-12-05", learned: "2026-12-05", source, assessment: "accepted" }));
  return w.note("person", "Lena Hartwell", { summary: "Synthetic.", sources: [SYNC], timeline, facts: Object.fromEntries(timeline.map((entry) => [entry.field, entry.value])) }, "");
}

test("an email whose clean-up was turned down is not taken into a later email's question, and stays withheld (CC-679)", async (context) => {
  for (const refuse of ["the whole clean-up", "its item"]) {
    const w = await world(context);
    const [one, two] = [await w.pulled(KEY, "gmail", "email", "One.\n", "Quote one (email)"), await w.pulled(OTHER_KEY, "gmail", "email", "Two.\n", "Quote two (email)")];
    const person = await personOnEmails(w, [["role", one.id], ["phone", two.id]]);
    const own = await w.decision("Zephyrquote accepted", [one.id], "We accepted 48,000.\n");
    w.settle();
    await w.ok(w.run(["source", "forget", one.id], undefined, LATER));
    w.settle();
    const a = await propose(w, KEY);
    assert.deepEqual(a.items.map((item) => item.ref).sort(), [person.id, own.id].sort());
    await decide(w, a.proposal, refuse === "its item" ? { action: "approve", reject: [{ item: a.items.find((item) => item.ref === person.id)!.item_id }] } : { action: "reject" });
    await w.ok(w.run(["source", "forget", two.id], undefined, LATER));
    w.settle();
    const b = await propose(w, OTHER_KEY);
    assert.deepEqual(b.items.map((item) => [item.ref, item.inputs]), [[person.id, undefined]], refuse);
    const entry = (await w.ok(w.run(["source", "cleanup-plan", "--input", OTHER_KEY]))).notes[0];
    assert.deepEqual([entry.inputs, entry.restricted_timeline, entry.restricted_facts, entry.kept], [undefined, [1], ["phone"], []]);
    const decided = await decide(w, b.proposal);
    assert.deepEqual([decided.result, decided.reconciled], ["applied", true], JSON.stringify(decided));
    const after = await frontmatter(w.dir, person.path);
    assert.deepEqual([after.timeline.map((line: { source: string }) => line.source), after.facts, after.lineage_cleared], [[one.id], { role: "role value" }, [OTHER_KEY]]);
    assert.deepEqual([await recordStatus(w.dir, KEY), await recordStatus(w.dir, OTHER_KEY)], [["active"], ["reconciled"]]);
    assert.doesNotMatch(JSON.stringify(await w.read(person.id)), /role value|phone value/);
    const same = await propose(w, KEY);
    assert.deepEqual([same.result, same.proposal], ["TURNED_DOWN", a.proposal], "it isn't asked again by itself");
    assert.ok((await propose(w, KEY, "--again")).items.some((item) => item.ref === person.id), "the user can ask for the first email's clean-up again");
  }
});

test("the plan of a clean-up already written shows the inputs its item names, not one forgotten since (CC-679)", async (context) => {
  const w = await world(context);
  const third = "app:gmail/18c2f0a1b2c3d4e7";
  const emails = [];
  for (const [n, key] of [KEY, OTHER_KEY, third].entries()) emails.push(await w.pulled(key, "gmail", "email", `Mail ${n}.\n`, `Mail ${n} (email)`));
  await personOnEmails(w, [["role", emails[0]!.id], ["phone", emails[1]!.id], ["city", emails[2]!.id]]);
  w.settle();
  for (const email of emails.slice(0, 2)) await w.ok(w.run(["source", "forget", email.id], undefined, LATER));
  w.settle();
  assert.deepEqual((await propose(w, KEY)).items[0]!.inputs, [KEY, OTHER_KEY]);
  await w.ok(w.run(["source", "forget", emails[2]!.id], undefined, LATER));
  const [entry] = (await w.ok(w.run(["source", "cleanup-plan", "--input", KEY]))).notes;
  assert.deepEqual([entry.inputs, entry.restricted_timeline], [[KEY, OTHER_KEY], [0, 1]]);
  w.settle();
  assert.equal((await propose(w, third)).items[0]!.inputs, undefined, "the third email asks for itself");
});

test("a clean-up turned down whole also keeps its email out of the question about a note written since (CC-679)", async (context) => {
  const w = await world(context);
  const [one, two] = [await w.pulled(KEY, "gmail", "email", "One.\n", "Quote one (email)"), await w.pulled(OTHER_KEY, "gmail", "email", "Two.\n", "Quote two (email)")];
  await w.decision("Zephyrquote accepted", [one.id], "We accepted 48,000.\n");
  w.settle();
  await w.ok(w.run(["source", "forget", one.id], undefined, LATER));
  w.settle();
  await decide(w, (await propose(w, KEY)).proposal, { action: "reject" });
  const later = await personOnEmails(w, [["role", one.id], ["phone", two.id]]);
  w.settle();
  await w.ok(w.run(["source", "forget", two.id], undefined, LATER));
  w.settle();
  assert.deepEqual((await propose(w, OTHER_KEY)).items.map((item) => [item.ref, item.inputs]), [[later.id, undefined]]);
});

test("\"take everything from Gmail out\" doesn't ask again about the email whose clean-up was refused (CC-679)", async (context) => {
  const w = await world(context);
  const one = await w.pulled(KEY, "gmail", "email", "Zephyrquote at 48,000.\n", "Quote one (email)");
  const two = await w.pulled(OTHER_KEY, "gmail", "email", "Bramblequote at 51,000.\n", "Quote two (email)");
  const first = await w.decision("Zephyrquote accepted", [one.id], "We accepted 48,000.\n");
  const second = await w.decision("Bramblequote accepted", [two.id], "We accepted 51,000.\n");
  w.settle();
  await w.ok(w.run(["source", "forget", one.id], undefined, LATER));
  w.settle();
  const refused = await propose(w, KEY);
  await decide(w, refused.proposal, { action: "reject" });

  const all = await w.ok(w.run(["source", "forget", "--from", "gmail"], undefined, AFTER));
  w.settle();
  assert.deepEqual([all.forgotten.map((entry: { input: string }) => entry.input), all.already], [[OTHER_KEY], [KEY]]);
  const head = git(w.dir, "rev-parse", "HEAD");
  const same = await propose(w, KEY);
  assert.deepEqual([same.result, same.proposal, git(w.dir, "rev-parse", "HEAD")], ["TURNED_DOWN", refused.proposal, head], "nothing is written");
  assert.deepEqual((await propose(w, OTHER_KEY)).items.map((item) => item.ref), [second.id]);
  assert.deepEqual(await w.candidates("Zephyrquote"), [], "what was refused stays withheld");
  const again = await propose(w, KEY, "--again");
  assert.deepEqual([again.result, again.items.map((item) => item.ref)], ["WRITTEN", [first.id]]);
  assert.equal((await propose(w, KEY, "--again")).result, "PENDING_EXISTS");
  await decide(w, again.proposal);
  assert.equal((await propose(w, KEY)).result, "NOTHING_TO_CLEAN", "once cleaned, the earlier no is history");
});
