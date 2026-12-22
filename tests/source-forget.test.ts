import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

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
