import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { brain as cli, fixtureCopy, type CliRun } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";
import { FAKE } from "./secret-fixtures.ts";

const NOW = "2026-12-07T09:20:00Z";
const AREA = "area-2m7c4h8n";
const PROJECT = "prj-9x4t1b7e";
const ROW_KEY = "notion:5e6f7081-92a3-4b4c-8d5e-6f708192a3b4";
const SHEET = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
const SHEET_KEY = `app:sheets/${SHEET}/0123456789abcdef`;
const BEGIN = FAKE["private-key"]!;
const END = BEGIN.replace("BEGIN", "END");
const TOKEN = FAKE["slack-token"]!;

async function world(context: TestContext) {
  const dir = await fixtureCopy(context);
  const run = (...args: string[]) => brain([...args, "--brain", dir, "--now", NOW, "--json"]);
  const given = async (input: unknown, ...args: string[]) => {
    const file = join(dir, "..", "pulled-input.json");
    await writeFile(file, JSON.stringify(input));
    return run(...args, "--input", file);
  };
  const ok = async (pending: Promise<CliRun>) => {
    const result = await pending;
    assert.equal(result.json.ok, true, result.stdout);
    return result.json.data;
  };
  for (const name of ["gmail", "drive", "slack", "teams", "calendar", "database:clients", "database:sheet"]) await ok(run("switch", "on", name));
  const place = ["--title", "Clients", "--area", AREA, "--purpose", "Our clients", "--write", "no"];
  await ok(run("database", "add", "clients", "--app", "notion", "--id", "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3", ...place));
  await ok(given({ map: { title: { name: "Name", id: "title" }, tag: { name: "For the brain", id: "t" } } }, "database", "connect", "clients", "--mode", "source"));
  await ok(run("database", "add", "sheet", "--app", "sheets", "--id", SHEET, "--sheet", "Clients", ...place));
  await ok(given({ map: { title: { name: "Name" }, tag: { name: "For the brain" } } }, "database", "connect", "sheet", "--mode", "source"));
  const notes = (...items: unknown[]) => given({ notes: items }, "note", "new");
  return {
    dir, run, given, ok, notes,
    sourceErrors: async () => (await run("lint")).json.data.issues.filter((issue: { severity: string; path?: string }) => issue.severity === "error" && issue.path?.startsWith("sources/apps/")),
    source: (frontmatter: Record<string, unknown>, body = "Hello\n", title = "An item") => notes({ type: "source", title, frontmatter, body }),
    read: async (path: string) => {
      const text = await readFile(join(dir, path), "utf8");
      return { text, ...parseFrontmatter(text) };
    },
  };
}

function refused(run: CliRun, code: string, pointers?: string[]): void {
  assert.equal(run.json.ok, false, run.stdout);
  assert.equal(run.json.error.code, code, run.stdout);
  if (pointers !== undefined) assert.deepEqual(run.json.error.details.map((problem: { pointer: string }) => problem.pointer.replace("/notes/0/frontmatter/", "")), pointers);
}

const mail = (id: string) => ({ source_key: `app:gmail/${id}`, kind: "email", pulled_by: "gmail" });
const row = { source_key: ROW_KEY, kind: "row", pulled_by: "database:clients" };

test("note new refuses a pulled item whose key, pulled_by and kind don't fit", async (context) => {
  const w = await world(context);
  const cases: Array<[Record<string, unknown>, string[]]> = [
    [{ source_key: "app:gmail/a1", kind: "email" }, ["pulled_by"]],
    [{ ...mail("a1"), pulled_by: "slack" }, ["pulled_by"]],
    [{ source_key: "agent:test/a", kind: "email", pulled_by: "gmail" }, ["pulled_by"]],
    [{ source_key: "app:sheets/x/0123456789abcdef", kind: "row", pulled_by: "drive" }, ["pulled_by"]],
    [{ ...mail("a1"), keys_removed: 1 }, ["keys_removed"]],
    [{ source_key: "app:slack/C1/1.2", kind: "chat", pulled_by: "slack", replaces: "src-aaaa0001" }, ["replaces"]],
    [{ source_key: "app:teams/19:a1@thread.tacv2/12", kind: "chat", pulled_by: "teams", replaces: "src-aaaa0001" }, ["replaces"]],
    [{ source_key: "app:teams/19:a1@thread.tacv2/12", kind: "chat", pulled_by: "slack" }, ["pulled_by"]],
    [{ source_key: "app:calendar/e1", kind: "note", pulled_by: "gmail" }, ["pulled_by"]],
    [{ ...row, source_key: "agent:test/a" }, ["source_key"]],
    [{ source_key: ROW_KEY, kind: "row" }, ["pulled_by"]],
    [{ ...row, pulled_by: "database:sheet" }, ["pulled_by"]],
    [{ ...row, pulled_by: "database:other" }, ["pulled_by"]],
    [{ ...row, notion: "5e6f7081-92a3-4b4c-8d5e-6f708192a3b4", digest: "x", file_name: "a.pdf" }, ["notion", "digest", "file_name"]],
  ];
  for (const [frontmatter, pointers] of cases) refused(await w.source(frontmatter), "INPUT_INVALID", pointers);
  await w.ok(w.run("database", "known", "clients"));
  refused(await w.source(row), "INPUT_INVALID", ["pulled_by"]);
});

test("note new refuses a pulled item while its switch is off, and writes nothing of the batch", async (context) => {
  const w = await world(context);
  await w.ok(w.run("switch", "off", "gmail"));
  const before = (await readdir(join(w.dir, "sources"), { recursive: true })).sort();
  refused(await w.notes({ type: "source", title: "Pasted", frontmatter: { source_key: "agent:test/a", kind: "note" }, body: "Mine\n" }, { type: "source", title: "Mail", frontmatter: mail("a1"), body: "Hello\n" }), "SWITCH_OFF");
  assert.deepEqual((await readdir(join(w.dir, "sources"), { recursive: true })).sort(), before);
});

test("keys are taken out of a pulled item's body, title and frontmatter before its hash, name and path, and printed nowhere", async (context) => {
  const w = await world(context);
  const body = `Before\n${BEGIN}\nMIIsecretline\n${END} after\nToken ${TOKEN} and ${TOKEN}\n`;
  const run = await w.source({ ...mail("a1"), digest: `Sent ${FAKE["github-token"]}` }, body, `Key ${TOKEN}`);
  const [created] = (await w.ok(Promise.resolve(run))).created;
  assert.deepEqual(created.keys_removed, [{ rule: "github-token", count: 1 }, { rule: "private-key", count: 1 }, { rule: "slack-token", count: 3 }]);
  assert.match(created.path, /^sources\/apps\//);
  const note = await w.read(created.path);
  const clean = "Before\n[key removed: private-key] after\nToken [key removed: slack-token] and [key removed: slack-token]\n";
  assert.ok(note.text.endsWith(clean), note.text);
  assert.equal(note.attributes.keys_removed, 5);
  assert.equal(note.attributes.title, "Key [key removed: slack-token]");
  assert.equal(note.attributes.digest, "Sent [key removed: github-token]");
  assert.equal(note.attributes.content_hash, `sha256:${createHash("sha256").update(clean, "utf8").digest("hex")}`);
  const log = await readFile(join(w.dir, "log/2026-12.md"), "utf8");
  for (const secret of [TOKEN, TOKEN.toLowerCase(), FAKE["github-token"]!, "MIIsecretline"]) for (const text of [run.stdout, note.text, created.path, log]) assert.equal(text.includes(secret), false);
});

test("a private key with no END marker is taken out to the end of the text; one on a single line keeps what follows it", async (context) => {
  const w = await world(context);
  const open = await w.ok(w.source(mail("a1"), `Before\n${BEGIN}\nMIIsecretline\nmore\n`));
  assert.deepEqual(open.created[0].keys_removed, [{ rule: "private-key", count: 1, to_end: true }]);
  assert.match((await w.read(open.created[0].path)).text, /Before\n\[key removed: private-key\]\n?$/);
  const inline = await w.ok(w.source(mail("a2"), `One ${BEGIN}abc${END} two ${BEGIN}def${END} three\n`));
  assert.deepEqual(inline.created[0].keys_removed, [{ rule: "private-key", count: 2 }]);
  assert.ok((await w.read(inline.created[0].path)).text.endsWith("One [key removed: private-key] two [key removed: private-key] three\n"));
});

test("a source you paste keeps its text, and a pulled one with no key has no keys_removed", async (context) => {
  const w = await world(context);
  const pasted = await w.ok(w.source({ source_key: "agent:test/a", kind: "note" }, `Token ${TOKEN}\n`));
  assert.ok((await w.read(pasted.created[0].path)).text.includes(TOKEN));
  const plain = await w.ok(w.source(mail("a1")));
  assert.equal("keys_removed" in plain.created[0], false);
  assert.equal("keys_removed" in (await w.read(plain.created[0].path)).attributes, false);
});

test("a whole Document of a pulled source holds the body with its keys removed, in the same batch or later", async (context) => {
  const body = `Plan\n\nToken ${TOKEN}\n`;
  const source = { type: "source", id: "src-4a5b6c7d", title: "Plan", frontmatter: { source_key: "app:drive/f1", kind: "document", pulled_by: "drive", file_name: "plan.md", converter: "verbatim" }, body };
  const whole = { type: "reference", title: "Plan", frontmatter: { summary: "The plan.", origin: "whole", area: AREA, sources: ["src-4a5b6c7d"] }, body };
  for (const batches of [[[source, whole]], [[source], [whole]]]) {
    const w = await world(context);
    let created: Array<{ type: string; path: string }> = [];
    for (const batch of batches) created = created.concat((await w.ok(w.notes(...batch))).created);
    const document = await w.read(created.find((note) => note.type === "reference")!.path);
    assert.equal(document.text.includes(TOKEN), false);
    assert.ok(document.text.includes("Token [key removed: slack-token]"));
  }
});

test("a pulled item comes in once by its key, and as a version with replaces", async (context) => {
  const w = await world(context);
  for (const frontmatter of [mail("a1"), row, { source_key: SHEET_KEY, kind: "row", pulled_by: "database:sheet" }]) {
    const first = await w.ok(w.source(frontmatter, `First ${frontmatter.source_key}\n`));
    const id = first.created[0].id;
    const again = await w.ok(w.source(frontmatter, `Changed ${frontmatter.source_key}\n`));
    assert.deepEqual([again.created.length, again.skipped.length], [0, 1]);
    const version = await w.ok(w.source({ ...frontmatter, replaces: id }, `Changed ${frontmatter.source_key}\n`));
    assert.equal((await w.read(version.created[0].path)).attributes.replaces, id);
  }
});

const APPROVED = "From: Sam Reyes <sam@acme.example>\nDate: Mon, 14 Dec 2026 09:30:00 +0100\nSubject: Re: Quote\n\nApproved.\n";
const TWINS = [
  [{ source_key: "app:gmail/t1", kind: "email", pulled_by: "gmail" }, { source_key: "app:gmail/t2", kind: "email", pulled_by: "gmail" }],
  [{ source_key: "app:slack/C1/1.1", kind: "chat", pulled_by: "slack" }, { source_key: "app:slack/C1/1.2", kind: "chat", pulled_by: "slack" }],
  [{ source_key: "app:teams/19:a1@thread.tacv2/11", kind: "chat", pulled_by: "teams" }, { source_key: "app:teams/19:a1@thread.tacv2/12", kind: "chat", pulled_by: "teams" }],
  [{ source_key: "app:calendar/e1", kind: "note", pulled_by: "calendar" }, { source_key: "app:calendar/e2", kind: "note", pulled_by: "calendar" }],
] as const;

test("two messages with the same text are two sources, in one batch or two, and each comes in once (0150 §2)", async (context) => {
  for (const pair of TWINS) for (const together of [true, false]) {
    const w = await world(context);
    const items = pair.map((frontmatter) => ({ type: "source", title: "Re: Quote", frontmatter, body: APPROVED }));
    const runs = together ? [await w.ok(w.notes(...items))] : [await w.ok(w.notes(items[0])), await w.ok(w.notes(items[1]))];
    const created = runs.flatMap((run) => run.created);
    const notes = await Promise.all(created.map((note: { path: string }) => w.read(note.path)));
    assert.deepEqual(notes.map((note) => note.attributes.source_key), pair.map((frontmatter) => frontmatter.source_key));
    assert.equal(notes[0]!.attributes.content_hash, notes[1]!.attributes.content_hash);
    assert.deepEqual((await w.ok(w.notes(...items))).skipped.map((entry: any) => [entry.reason, entry.existing]), created.map((note: any) => ["DUPLICATE_SOURCE", note.id]));
    assert.deepEqual(await w.sourceErrors(), []);
  }
});

test("two mails made equal by the keys taken out stay two, and an edited one replaces its own, even with the other's text", async (context) => {
  const w = await world(context);
  const github = FAKE["github-token"]!;
  const other = `${github.slice(0, -4)}${github.slice(-4).split("").reverse().join("")}`;
  const [first, second] = [(await w.ok(w.source(mail("t1"), `${APPROVED}Key: ${github}\n`))).created[0], (await w.ok(w.source(mail("t2"), `${APPROVED}Key: ${other}\n`))).created[0]];
  const hash = async (note: { path: string }) => (await w.read(note.path)).attributes.content_hash;
  assert.equal(await hash(first), await hash(second));
  refused(await w.source({ ...mail("t2"), replaces: first.id }, "Changed\n"), "INPUT_INVALID", ["replaces"]);
  const edited = (await w.ok(w.source({ ...mail("t2"), replaces: second.id }, `${APPROVED}Until Friday only.\n`))).created[0];
  assert.equal((await w.read(edited.path)).attributes.replaces, second.id);
  const back = (await w.ok(w.source({ ...mail("t2"), replaces: edited.id }, `${APPROVED}Key: ${other}\n`))).created[0];
  assert.equal(await hash(back), await hash(first), "the text it had before is a change from its last version");
  const unchanged = await w.ok(w.source({ ...mail("t2"), replaces: back.id }, `${APPROVED}Key: ${other}\n`));
  assert.deepEqual(unchanged.skipped.map((entry: any) => entry.existing), [back.id]);
  assert.deepEqual(await w.sourceErrors(), []);
});

test("a file's copy is still one source, pulled or dropped", async (context) => {
  const w = await world(context);
  const drive = (id: string) => ({ source_key: `app:drive/${id}`, kind: "document", pulled_by: "drive", file_name: "quote.md", converter: "verbatim" });
  const original = (await w.ok(w.source(drive("f1"), "The quote\n"))).created[0].id;
  for (const copy of [drive("f2"), { source_key: `file:sha256:${"a".repeat(64)}`, kind: "document", file_name: "copy.md", converter: "verbatim" }]) {
    assert.deepEqual((await w.ok(w.source(copy, "The quote\n"))).skipped.map((entry: any) => entry.existing), [original]);
  }
});

test("a Drive file set back to an earlier text, or changed to another file's, is its own new version, and the same text adds nothing (0161)", async (context) => {
  const w = await world(context);
  const drive = (id: string, replaces?: string) => ({ source_key: `app:drive/${id}`, kind: "document", pulled_by: "drive", file_name: `${id}.md`, converter: "verbatim", ...(replaces === undefined ? {} : { replaces }) });
  const take = async (text: string, replaces?: string, id = "f1") => w.ok(w.source(drive(id, replaces), text));
  const first = (await take("EUR 45\n")).created[0].id;
  const second = (await take("EUR 60\n", first)).created[0].id;
  const third = (await take("EUR 45\n", second)).created[0].id;
  const again = await take("EUR 45\n", third);
  assert.deepEqual([again.created, again.skipped.map((entry: any) => entry.existing)], [[], [third]]);
  assert.match((await w.ok(w.run("source", "diff", third))).diff, /^- EUR 60\n\+ EUR 45$/m);
  const note = await w.ok(w.notes({ type: "reference", title: "Hire prices", frontmatter: { summary: "What the hall costs", origin: "learned", sources: [third] }, body: "The hall costs EUR 45.\n" }));
  assert.equal((await w.run("lint")).json.data.issues.filter((issue: any) => issue.path === note.created[0].path && issue.severity === "error").length, 0, "the newest version is what a note cites");

  const other = (await take("EUR 90\n", undefined, "f2")).created[0].id;
  assert.equal((await take("EUR 45\n", other, "f2")).created.length, 1);
  assert.equal((await take("EUR 45\n", undefined, "f3")).skipped[0].reason, "DUPLICATE_SOURCE", "a file's first pull is still compared with every source");
});

test("a file dropped by hand keeps its rule: an older text dropped again as a version adds nothing (0161)", async (context) => {
  const w = await world(context);
  const dropped = (letter: string, replaces?: string) => ({ source_key: `file:sha256:${letter.repeat(64)}`, kind: "document", file_name: "prices.md", converter: "verbatim", ...(replaces === undefined ? {} : { replaces }) });
  const first = (await w.ok(w.source(dropped("a"), "EUR 45\n"))).created[0].id;
  const second = (await w.ok(w.source(dropped("b", first), "EUR 60\n"))).created[0].id;
  assert.equal((await w.ok(w.source(dropped("a", second), "EUR 45\n"))).skipped[0].existing, first);
});

test("the log line of a pulled source has no title; a pasted one keeps its own", async (context) => {
  const w = await world(context);
  const pulled = await w.ok(w.source(mail("a1"), "Hello\n", "Private subject"));
  const pasted = await w.ok(w.source({ source_key: "agent:test/a", kind: "note" }, "Mine\n", "My note"));
  const log = await readFile(join(w.dir, "log/2026-12.md"), "utf8");
  assert.ok(log.includes(`note-new ${pulled.created[0].id} ""`), log);
  assert.ok(log.includes(`note-new ${pasted.created[0].id} "My note"`), log);
  assert.equal(log.includes("Private subject"), false);
});

test("a pulled brain passes lint", async (context) => {
  const w = await world(context);
  const errors = async () => (await w.run("lint")).json.data.issues.filter((issue: { severity: string }) => issue.severity === "error");
  const before = await errors();
  for (const frontmatter of [mail("a1"), row, { source_key: "app:slack/C0123ABCD/1733500000.000100", kind: "chat", pulled_by: "slack" }, { source_key: SHEET_KEY, kind: "row", pulled_by: "database:sheet" }]) await w.ok(w.source(frontmatter, `Text ${frontmatter.source_key} ${TOKEN}\n`));
  assert.deepEqual(await errors(), before);
});

test("sync render gives a pulled email its Inbox row and a database row none", async (context) => {
  const w = await world(context);
  const config = JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8"));
  config.notion.databases.inbox = "11111111-1111-4111-8111-111111111111";
  await writeFile(join(w.dir, "brain.json"), JSON.stringify(config, null, 2));
  const email = (await w.ok(w.source(mail("a1"), "Mail\n"))).created[0].id;
  const record = (await w.ok(w.source(row, "Title: Acme\n"))).created[0].id;
  const changed = await w.ok(w.run("sync", "render", "--changed"));
  const ids = changed.items.map((item: { id: string }) => item.id);
  assert.deepEqual([ids.includes(email), ids.includes(record)], [true, false]);
  const named = await w.ok(w.run("sync", "render", "--ids", record));
  assert.deepEqual([named.items, named.skipped], [[], [{ id: record, reason: "NO_INBOX_ROW" }]]);
});

test("a task from a database row has its brain_id, no source relation and nothing pending", async (context) => {
  const w = await world(context);
  const config = JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8"));
  config.notion.tasks.properties.source = "Source";
  await writeFile(join(w.dir, "brain.json"), JSON.stringify(config, null, 2));
  const tasks = async (id: string) => (await w.ok(w.given({ items: [{ title: "Call Acme", projects: [PROJECT] }] }, "sync", "tasks", "--source", id))).items[0];
  const record = (await w.ok(w.source(row, "Title: Acme\n"))).created[0].id;
  const task = await tasks(record);
  assert.deepEqual([task.properties["Brain ID"].value, "Source" in task.properties, task.pending_relations], [record, false, []]);
  const email = (await w.ok(w.source(mail("a1"), "Mail\n"))).created[0].id;
  assert.deepEqual((await tasks(email)).pending_relations, [{ property: "Source", ids: [email] }]);
});

test("at most 3 tasks come from a pulled source, those it has counted, unless you chose them", async (context) => {
  const w = await world(context);
  const items = (count: number) => ({ items: Array.from({ length: count }, (_, index) => ({ title: `Task ${index}` })) });
  const tasks = (count: number, ...args: string[]) => w.given(items(count), "sync", "tasks", ...args);
  const { id, path } = (await w.ok(w.source(mail("a1")))).created[0];
  assert.equal((await w.ok(tasks(3, "--source", id))).items.length, 3);
  const over = await tasks(4, "--source", id);
  refused(over, "TASK_BOUND");
  assert.equal(over.code, 4);
  assert.equal((await w.ok(tasks(4, "--source", id, "--asked"))).items.length, 4);

  const text = await readFile(join(w.dir, path), "utf8");
  await writeFile(join(w.dir, path), text.replace("\n---\n", "\ntasks:\n  - 11111111-1111-4111-8111-111111111111\n  - 22222222-2222-4222-8222-222222222222\n---\n"));
  assert.equal((await w.ok(tasks(1, "--source", id))).items.length, 1);
  refused(await tasks(2, "--source", id), "TASK_BOUND");

  const pasted = (await w.ok(w.source({ source_key: "agent:test/a", kind: "note" }, "Mine\n"))).created[0].id;
  assert.equal((await w.ok(tasks(5, "--source", pasted))).items.length, 5);
  refused(await tasks(1, "--source", pasted, "--asked"), "USAGE");
  refused(await tasks(1, "--direct", "--asked"), "USAGE");
});

test("a connected database's plan and record and tasks you asked for are no pull of the space: a render still needs its plan", async (context) => {
  const w = await world(context);
  const plain = (...args: string[]) => cli([...args, "--brain", w.dir, "--now", NOW, "--json"]);
  const plan = await w.ok(w.given({ items: [{ id: ROW_KEY.slice("notion:".length), tags: ["checked"], values: { title: "Acme" } }] }, "pull", "plan", "database:clients"));
  const planFile = join(w.dir, "..", "database-plan.json");
  await writeFile(planFile, JSON.stringify(plan));
  await w.ok(w.given({ plan }, "pull", "record", "database:clients"));
  const id = (await w.ok(w.source(mail("a1")))).created[0].id;
  await w.ok(w.given({ items: Array.from({ length: 4 }, (_, index) => ({ title: `Task ${index}` })) }, "sync", "tasks", "--source", id, "--asked"));

  await assert.rejects(readFile(join(w.dir, "_runs", "sync.json")));
  for (const chosen of [["--changed"], ["--ids", id]]) {
    const unplanned = await plain("sync", "render", ...chosen);
    assert.deepEqual([unplanned.json.error?.code, unplanned.json.error?.details?.reason], ["PULL_REQUIRED", "NO_PLAN"]);
    assert.equal((await plain("sync", "render", ...chosen, "--plan", planFile)).json.ok, false);
  }
  assert.equal((await plain("sync", "apply", "--input", planFile)).json.ok, false);
});
