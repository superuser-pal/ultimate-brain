import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { serializeLock } from "../src/lib/skills-pin.ts";
import { installedProduct } from "../src/lib/skills.ts";
import { packageSnapshot } from "../src/lib/skills-snapshot.ts";
import { passageHash } from "../src/lib/selection.ts";
import { PART_TOKENS, PART_WORDS } from "../src/mcp/parts.ts";
import { TOOLS } from "../src/mcp/tools.ts";
import { estimateTokens } from "../src/lib/recall.ts";
import { AREA, EXCLUDED_WORD, INPUT, MEMORY, PARTLY_WITHHELD, PROJECT, PROPOSAL, put } from "./answers-world.ts";
import { ask, desktopWorld, refused, turnSwitch } from "./mcp-world.ts";
import { FAKE } from "./secret-fixtures.ts";

const READS = TOOLS.filter((tool) => !tool.writes).map((tool) => tool.name);
const SOMETHING: Record<string, Record<string, unknown>> = {
  search_brain: { question: "acme" }, read_note: { note_id: PROJECT }, list_current_work: {}, get_current_state: { note_id: PROJECT },
  capture: { title: "Acme", text: "Acme called.", capture_key: "something-1" },
};

async function decision(dir: string, id: string, title: string, body: string, extra: Record<string, unknown> = {}): Promise<string> {
  const path = `knowledge/decisions/2026-12-02-${id}.md`;
  await put(dir, path, { id, type: "decision", title, summary: `About ${title}.`, lifecycle: "reviewed", assessment: "accepted", date: "2026-12-02", sources: ["src-7w3c9k5m"], created: "2026-12-02", updated: "2026-12-02", ...extra }, body);
  return path;
}

async function everythingIn(folder: string): Promise<Record<string, string>> {
  const files = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  return Object.fromEntries(await Promise.all(files.map(async (entry) => {
    const path = join(entry.parentPath, entry.name);
    return [path, createHash("sha256").update(await readFile(path)).digest("hex")] as const;
  })));
}

async function allPages(dir: string, name: string, args: Record<string, unknown>): Promise<any[]> {
  const pages = [await ask(dir, name, args)];
  while (pages.at(-1).next !== undefined) pages.push(await ask(dir, pages.at(-1).next.tool, pages.at(-1).next.arguments));
  return pages;
}

async function setFrontmatter(dir: string, path: string, change: (text: string) => string): Promise<void> {
  const text = await readFile(join(dir, path), "utf8");
  const changed = change(text);
  assert.notEqual(changed, text, path);
  await writeFile(join(dir, path), changed);
}

test("search_brain: named fields only, the notes and the general memories ranked together (§5.54.3)", async (context) => {
  const { dir } = await desktopWorld(context);
  const reply = await ask(dir, "search_brain", { question: "ask before a database migration" });
  const memory = reply.notes.find((note: { note_id: string }) => note.note_id === MEMORY.general);
  assert.equal(memory.kind, "memory");
  assert.equal(memory.confidence, "verified");
  const allowed = new Set(["note_id", "kind", "title", "cite", "summary", "lifecycle", "date", "assessment", "superseded_by", "confidence", "stance", "matches"]);
  for (const note of reply.notes) for (const key of Object.keys(note)) assert.ok(allowed.has(key), key);
  for (const id of [MEMORY.project, MEMORY.otherProject, MEMORY.draft, MEMORY.superseded]) assert.doesNotMatch(JSON.stringify(reply), new RegExp(id));
});

test("search_brain says that someone else's document is, through its stance", async (context) => {
  const { dir } = await desktopWorld(context);
  await decision(dir, "dec-stnc0001", "The walrus tariff", "## Decision\nThe walrus tariff rises.\n", { stance: "fact" });
  const { notes } = await ask(dir, "search_brain", { question: "walrus tariff" });
  assert.equal(notes[0].stance, "fact");
  assert.equal((await ask(dir, "read_note", { note_id: "dec-stnc0001" })).stance, "fact");
});

test("nothing found is a result; with files that can't be read it says how many instead, and names none", async (context) => {
  const { dir } = await desktopWorld(context);
  assert.deepEqual(await ask(dir, "search_brain", { question: "xylophone" }), { notes: [], nothing_found: true });
  await writeFile(join(dir, "knowledge/decisions/zebra.md"), "---\nid: dec-brkn0001\ntitle: Zebra: from May\n---\nZebra.\n");
  assert.deepEqual(await ask(dir, "search_brain", { question: "xylophone" }), { notes: [], unread: 1 });
  for (const name of READS) {
    const reply = await ask(dir, name, SOMETHING[name]);
    assert.equal(reply.unread, 1, name);
    assert.doesNotMatch(JSON.stringify(reply), /zebra/i);
  }
  const unknown = await refused(dir, "read_note", { note_id: "dec-brkn0001" });
  assert.equal(unknown.code, "UNKNOWN_ID");
  assert.equal(unknown.message, "No note that can be read has the id dec-brkn0001. 1 note file couldn't be read, and it may be that one.");
});

test("no current work is nothing_found", async (context) => {
  const { dir } = await desktopWorld(context);
  await rm(join(dir, "areas"), { recursive: true });
  await rm(join(dir, "projects"), { recursive: true });
  assert.deepEqual(await ask(dir, "list_current_work"), { notes: [], nothing_found: true });
});

test("pages: 10 results, how many are left, and the call that goes on; no result twice or lost (0140 §1)", async (context) => {
  const { dir } = await desktopWorld(context);
  for (let index = 0; index < 23; index += 1) await decision(dir, `dec-page00${String(index).padStart(2, "0")}`, `Walrus ${index}`, "## Decision\nThe walrus stays.\n");
  const pages = await allPages(dir, "search_brain", { question: "walrus" });
  assert.deepEqual(pages.map((page) => [page.notes.length, page.more]), [[10, 13], [10, 3], [3, undefined]]);
  assert.equal(new Set(pages.flatMap((page) => page.notes.map((note: { note_id: string }) => note.note_id))).size, 23);
  assert.ok(pages[2].notes.every((note: { matches: string[] }) => note.matches.length > 0), "a late page shows its matching lines too");
});

test("list_current_work gives the key layer's Areas and projects 20 a page, and get_current_state one of them", async (context) => {
  const { dir } = await desktopWorld(context);
  for (let index = 0; index < 25; index += 1) await put(dir, `areas/walrus-${index}.md`, { id: `area-page00${String(index).padStart(2, "0")}`, type: "area", title: `Walrus ${index}`, summary: "Walruses.", lifecycle: "reviewed", created: "2026-12-02", updated: "2026-12-02" }, "Walruses.\n");
  await decision(dir, "dec-stat0001", "The walrus launch", "## Decision\nGo.\n", { projects: [PROJECT] });
  const pages = await allPages(dir, "list_current_work", {});
  assert.equal(pages[0].notes.length, 20);
  assert.equal(pages.length, 2);
  const listed = pages.flatMap((page) => page.notes);
  assert.deepEqual([...new Set(listed.map((note: { kind: string }) => note.kind))], ["area", "project"]);
  const project = listed.find((note: { note_id: string }) => note.note_id === PROJECT);
  assert.ok(project.title && project.status && project.area, JSON.stringify(project));
  assert.equal(project.summary, undefined);
  const state = await ask(dir, "get_current_state", { note_id: PROJECT });
  assert.equal(state.title, project.title);
  assert.ok(state.summary.length > 0);
  assert.deepEqual(state.decisions, [{ note_id: "dec-stat0001", title: "The walrus launch", date: "2026-12-02", assessment: "accepted" }]);
  assert.ok(state.people.length > 0);
  assert.equal((await ask(dir, "get_current_state", { note_id: AREA })).kind, "area");
});

test("a note with no current state is NOT_CURRENT, an unknown id UNKNOWN_ID and a withheld one NOTE_WITHHELD, each with what to try", async (context) => {
  const { dir } = await desktopWorld(context);
  assert.deepEqual([await refused(dir, "get_current_state", { note_id: "dec-7k2m9q4x" })].map(({ code, try: tried }) => [code, tried]), [["NOT_CURRENT", "Call read_note with the same note_id."]]);
  assert.equal((await refused(dir, "get_current_state", { note_id: "dec-zzzzzzzz" })).code, "UNKNOWN_ID");
  assert.equal((await refused(dir, "get_current_state", { note_id: MEMORY.draft })).code, "NOTE_WITHHELD");
});

test("a withheld note is an error with its reason and nothing of it; a proposal and a view other than a report are never read (§5.54.8)", async (context) => {
  const { dir } = await desktopWorld(context);
  await put(dir, "reports/2026-11-30-weekly-review.md", { id: "vw-walrus01", type: "view", title: "Week of 30 Nov 2026", view_kind: "weekly_review", generated_from: [PROJECT], generated_at: "2026-12-02T09:00:00Z" }, "Walrus.\n");
  for (const [id, reason] of [["src-ex1a3b4c", "restricted"], [PROPOSAL, "not_eligible"], ["vw-walrus01", "not_eligible"], [MEMORY.draft, "not_eligible"], [MEMORY.project, "not_eligible"], [MEMORY.superseded, "not_eligible"]] as const) {
    const refusal = await refused(dir, "read_note", { note_id: id });
    assert.equal(refusal.code, "NOTE_WITHHELD", id);
    assert.equal(refusal.reason, reason, id);
    assert.deepEqual(Object.keys(refusal), ["code", "message", "try", "reason"]);
    assert.equal(refusal.message, `The note ${id} is in the brain, and the brain's rules keep it from an app.`);
    assert.equal(refusal.try.includes("historical set to true"), id.startsWith("mem-"), id);
  }
});

test("historical reads a replaced memory, labelled, and no draft or memory of one project; search never gives it", async (context) => {
  const { dir } = await desktopWorld(context);
  await setFrontmatter(dir, `memories/2026/12/2026-12-01-${MEMORY.general}.md`, (text) => text.replace("scope: general", `scope: general\nrelations:\n  - type: supersedes\n    target: ${MEMORY.superseded}`));
  const current = await ask(dir, "read_note", { note_id: MEMORY.general });
  assert.deepEqual(current.supersedes, [MEMORY.superseded]);
  const past = await ask(dir, "read_note", { note_id: MEMORY.superseded, historical: true });
  assert.equal(past.historical, true);
  assert.equal(past.superseded_by, MEMORY.general);
  for (const id of [MEMORY.draft, MEMORY.project]) assert.equal((await refused(dir, "read_note", { note_id: id, historical: true })).code, "NOTE_WITHHELD");
});

test("read_note gives a project's standing and its facts, and a source its kind and day", async (context) => {
  const { dir } = await desktopWorld(context);
  const project = await ask(dir, "read_note", { note_id: PROJECT });
  assert.ok(project.status && project.area && project.text.length > 0);
  assert.ok(project.facts.every((fact: object) => Object.keys(fact).join() === "name,value"));
  const source = await ask(dir, "read_note", { note_id: "src-ex2a3b4c" });
  assert.equal(source.source_kind, "minutes");
  assert.equal(source.captured, "2026-12-01");
  assert.match(source.text, /The vendor stays Acme\./);
});

test("a link to a brain file becomes its text, a bare path a note, a web link stays, and a passage mark stays (§5.54.3)", async (context) => {
  const { dir } = await desktopWorld(context);
  const live = "The vendor stays Acme.";
  await decision(dir, "dec-link0001", "Walrus links", `## Decision\nSee [the auth decision](2026-11-05-supabase-auth.md) and [the site](https://example.com/a).\nAlso knowledge/decisions/2026-11-05-supabase-auth.md here.\n${live} ^[src-ex2a3b4c#¶1:${passageHash(live)}]\n`, { lineage_cleared: [INPUT] });
  const { text } = await ask(dir, "read_note", { note_id: "dec-link0001" });
  assert.equal(text.trimEnd(), `## Decision\nSee the auth decision and [the site](https://example.com/a).\nAlso a note here.\n${live} ^[src-ex2a3b4c#¶1:${passageHash(live)}]`);
  const { notes } = await ask(dir, "search_brain", { question: "walrus auth here" });
  assert.doesNotMatch(JSON.stringify(notes), /supabase-auth\.md/);
});

test("a long note comes in parts within both limits; joined they are the whole, and a section's place reads from its heading (§5.54.4)", async (context) => {
  const { dir } = await desktopWorld(context);
  const body = Array.from({ length: 60 }, (_, index) => `## Part ${index}\n${`walrus${index} `.repeat(99).trim()}.\n`).join("\n");
  await decision(dir, "dec-long0001", "The long walrus", body);
  const pages = await allPages(dir, "read_note", { note_id: "dec-long0001" });
  assert.ok(pages.length >= 4);
  for (const page of pages) {
    assert.ok(page.text.split(/\s+/).filter(Boolean).length <= PART_WORDS);
    assert.ok(estimateTokens(page.text) <= PART_TOKENS);
  }
  assert.equal(pages.map((page) => page.text).join("").trimEnd(), body.trimEnd());
  assert.ok(pages[0].summary && pages[1].summary === undefined, "the summary is in the first part only");
  assert.equal(pages[0].sections.length, 50);
  assert.deepEqual(Object.keys(pages[0].sections[7]), ["heading", "words", "continue_from"]);
  const seventh = await ask(dir, "read_note", { note_id: "dec-long0001", continue_from: pages[0].sections[7].continue_from });
  assert.ok(seventh.text.startsWith("## Part 7\nwalrus7 "));
  assert.equal((await ask(dir, "read_note", { note_id: "dec-7k2m9q4x" })).sections, undefined);
});

test("a line longer than the limit is cut at a word, and a text with no spaces is bounded too", async (context) => {
  const { dir } = await desktopWorld(context);
  await decision(dir, "dec-line0001", "One walrus line", `${"walrus ".repeat(2_000).trim()}\n`);
  await decision(dir, "dec-line0002", "One walrus word", `${"海".repeat(9_000)}\n`);
  for (const [id, whole] of [["dec-line0001", "walrus ".repeat(2_000).trim()], ["dec-line0002", "海".repeat(9_000)]] as const) {
    const pages = await allPages(dir, "read_note", { note_id: id });
    assert.equal(pages.length, 2, id);
    assert.ok(estimateTokens(pages[0].text) <= PART_TOKENS);
    assert.equal(pages.map((page) => page.text).join("").trimEnd(), whole);
  }
});

test("a change between two parts is an error with no text, also under a repeated heading and with the passage still there (CC-563)", async (context) => {
  const { dir } = await desktopWorld(context);
  const section = `## Terms\n${"walrus ".repeat(800).trim()}\n\n`;
  const path = await decision(dir, "dec-same0001", "Repeated walrus", `${section.repeat(4)}## Terms\nThe last one.\n`);
  const first = await ask(dir, "read_note", { note_id: "dec-same0001" });
  assert.equal(first.sections.filter(({ heading }: { heading: string }) => heading === "Terms").length, 5);
  await setFrontmatter(dir, path, (text) => text.replace("The last one.", "The last one, changed."));
  for (const from of [first.next.arguments.continue_from, ...first.sections.map((item: { continue_from: string }) => item.continue_from)]) {
    const refusal = await refused(dir, "read_note", { note_id: "dec-same0001", continue_from: from });
    assert.equal(refusal.code, "ANSWER_CHANGED");
    assert.doesNotMatch(JSON.stringify(refusal), /walrus|Terms/);
  }
});

test("a place of one note, or of one list, is refused in another", async (context) => {
  const { dir } = await desktopWorld(context);
  await decision(dir, "dec-long0001", "The long walrus", "walrus walrus walrus\n".repeat(900));
  const { next } = await ask(dir, "read_note", { note_id: "dec-long0001" });
  assert.equal((await refused(dir, "read_note", { note_id: PROJECT, continue_from: next.arguments.continue_from })).code, "ANSWER_CHANGED");
  assert.equal((await refused(dir, "list_current_work", { continue_from: next.arguments.continue_from })).code, "ANSWER_CHANGED");
  assert.equal((await refused(dir, "search_brain", { continue_from: next.arguments.continue_from })).code, "INPUT_INVALID");
});

test("a private phrase you excluded is in no result, title, snippet, citation, error or continued read (CC-563)", async (context) => {
  const { dir } = await desktopWorld(context);
  const said: unknown[] = [];
  for (const question of [EXCLUDED_WORD, "the quokka budget", "budget 40k vendor acme"]) said.push(...await allPages(dir, "search_brain", { question }));
  assert.deepEqual(said[0], { notes: [], nothing_found: true });
  const cited = await ask(dir, "read_note", { note_id: PARTLY_WITHHELD });
  assert.equal(cited.partly_withheld, true);
  assert.equal(cited.title, undefined);
  assert.equal(cited.cite, `decision ${PARTLY_WITHHELD}, title withheld: awaiting cleanup`);
  said.push(cited, ...await allPages(dir, "list_current_work", {}), await ask(dir, "get_current_state", { note_id: PROJECT }));
  for (const id of ["src-ex1a3b4c", PARTLY_WITHHELD]) said.push(await refused(dir, "get_current_state", { note_id: id }));
  said.push(await refused(dir, "read_note", { note_id: "src-ex1a3b4c" }), await ask(dir, "capture", { title: "The quokka budget", text: "It is 40k.", capture_key: "private-phrase-1" }));
  for (const reply of said) assert.doesNotMatch(JSON.stringify(reply), /quokka|40k/i);
});

test("an exclusion, an archived memory or the switch turned off between two calls counts at once (CC-563)", async (context) => {
  const { dir } = await desktopWorld(context);
  const long = `${"The vendor walrus stays.\n".repeat(900)}`;
  await put(dir, "sources/notion/2026-12-03-walrus.md", { id: "src-revk0001", type: "source", title: "Walrus notes", source_key: "notion:22222222-2222-4333-8444-555555555555", kind: "text", captured: "2026-12-03T09:00:00Z", content_hash: "c".repeat(64) }, long);
  const first = await ask(dir, "read_note", { note_id: "src-revk0001" });
  const list = await ask(dir, "search_brain", { question: "vendor walrus database migration" });
  assert.ok(list.notes.some((note: { note_id: string }) => note.note_id === "src-revk0001"));
  const input = "22222222-2222-4333-8444-555555555555";
  await put(dir, "sources/notion/2026-12-03-walrus-extract-v1.md", { id: "src-revk0002", type: "source", title: "Agreed notes", source_key: `notion:${input}`, kind: "minutes", extract: true, extract_of: input, extract_version: 1, transcript_hash: "a".repeat(64), selection: [{ id: "s1", effective: "use" }], passages: [{ n: 1, hash: passageHash("Agreed.") }], captured: "2026-12-03T09:00:00Z", content_hash: "d".repeat(64) }, "<!-- passage ¶1 item s1 -->\nAgreed.\n");
  await writeFile(join(dir, "_suppressions", `${input}.json`), JSON.stringify({ input, records: [{ version: 1, passages: [{ extract_of: input, transcript_hash: "a".repeat(64), n: 2 }], full_copies: ["src-revk0001"], status: "active" }] }));
  assert.equal((await refused(dir, "read_note", first.next.arguments)).code, "NOTE_WITHHELD");
  assert.doesNotMatch(JSON.stringify(await ask(dir, "search_brain", { question: "vendor walrus database migration" })), /src-revk0001|Walrus/);

  await ask(dir, "read_note", { note_id: MEMORY.general });
  await setFrontmatter(dir, `memories/2026/12/2026-12-01-${MEMORY.general}.md`, (text) => text.replace("lifecycle: reviewed", "lifecycle: archived"));
  assert.equal((await refused(dir, "read_note", { note_id: MEMORY.general })).code, "NOTE_WITHHELD");

  await turnSwitch(dir, "off");
  for (const { name } of TOOLS) {
    const refusal = await refused(dir, name, SOMETHING[name]);
    assert.equal(refusal.code, "SWITCH_OFF", name);
    assert.equal(refusal.try, "Say \"switch on Claude Desktop\" in your agent session.");
  }
});

test("a change in the results between two pages is ANSWER_CHANGED", async (context) => {
  const { dir } = await desktopWorld(context);
  for (let index = 0; index < 12; index += 1) await decision(dir, `dec-page00${String(index).padStart(2, "0")}`, `Walrus ${index}`, "## Decision\nThe walrus stays.\n");
  const { next } = await ask(dir, "search_brain", { question: "walrus" });
  await rm(join(dir, "knowledge/decisions/2026-12-02-dec-page0011.md"));
  assert.equal((await refused(dir, "search_brain", next.arguments)).code, "ANSWER_CHANGED");
});

const PRIVATE: readonly [string, string][] = [
  ...Object.entries(FAKE).map(([name, value]): [string, string] => [`key ${name}`, value]),
  ["email", "someone@example.invalid"], ["home-path", join(homedir(), "walrus")], ["path", "/Volumes/walrus/notes"], ["id", "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"],
];

test("the scan stops a key, an email, a path and a Notion id in a note's text, title, summary and facts, and names the kind only (§5.54.5)", async (context) => {
  const { dir } = await desktopWorld(context);
  for (const [name, value] of PRIVATE) {
    await decision(dir, "dec-scan0001", "The walrus plan", `## Decision\nUse ${value} for the walrus.\n`);
    const refusal = await refused(dir, "read_note", { note_id: "dec-scan0001" });
    assert.equal(refusal.code, "ANSWER_NOT_SAFE", name);
    assert.equal(refusal.note_id, "dec-scan0001");
    assert.ok(refusal.kinds.includes(name.split(" ")[0]), `${name}: ${refusal.kinds}`);
    assert.equal(JSON.stringify(refusal).includes(value), false, name);
    const found = await refused(dir, "search_brain", { question: "walrus" });
    assert.equal(found.code, "ANSWER_NOT_SAFE", `${name}: nothing else is left, so it isn't an empty list`);
    assert.equal(JSON.stringify(found).includes(value), false, name);
  }
  for (const extra of [{ title: "Mail someone@example.invalid" }, { summary: "Mail someone@example.invalid" }]) {
    await decision(dir, "dec-scan0001", "The walrus plan", "## Decision\nThe walrus stays.\n", extra);
    assert.deepEqual((await refused(dir, "read_note", { note_id: "dec-scan0001" })).kinds, ["email"]);
  }
});

test("a hit in a project's summary stops its state, and one in its title leaves it out of the list, named", async (context) => {
  const { dir } = await desktopWorld(context);
  const path = `projects/${(await readdir(join(dir, "projects")))[0]}/project.md`;
  const kept = await readFile(join(dir, path), "utf8");
  await setFrontmatter(dir, path, (text) => text.replace(/^summary: .*$/m, "summary: Mail someone@example.invalid"));
  const stopped = await refused(dir, "get_current_state", { note_id: PROJECT });
  assert.deepEqual([stopped.code, stopped.kinds, stopped.note_id], ["ANSWER_NOT_SAFE", ["email"], PROJECT]);
  await writeFile(join(dir, path), kept.replace(/^title: .*$/m, "title: Mail someone@example.invalid"));
  const listed = await ask(dir, "list_current_work");
  assert.deepEqual(listed.left_out, [{ note_id: PROJECT, kinds: ["email"] }]);
  assert.ok(listed.notes.length > 0);
});

test("a result the scan stops is left out of the list and named; the rest are given, and names of people pass", async (context) => {
  const { dir } = await desktopWorld(context);
  await decision(dir, "dec-scan0001", "The walrus mail", "## Decision\nWrite to someone@example.invalid about the walrus.\n");
  await decision(dir, "dec-scan0002", "Maria Lopez and the walrus", "## Decision\nMaria Lopez keeps the walrus.\n");
  const reply = await ask(dir, "search_brain", { question: "walrus" });
  assert.deepEqual(reply.notes.map((note: { note_id: string }) => note.note_id), ["dec-scan0002"]);
  assert.deepEqual(reply.left_out, [{ note_id: "dec-scan0001", kinds: ["email"] }]);
});

test("a key that a snippet or a part would cut in half is stopped whole", async (context) => {
  const { dir } = await desktopWorld(context);
  const key = FAKE["anthropic-key"]!;
  await decision(dir, "dec-half0001", "The walrus half", `The walrus ${"waits ".repeat(28)}${key}\n`);
  await decision(dir, "dec-half0002", "The seal half", `The walrus and the seal.\n`);
  const reply = await ask(dir, "search_brain", { question: "walrus" });
  assert.deepEqual(reply.left_out, [{ note_id: "dec-half0001", kinds: ["key"] }]);
  await decision(dir, "dec-half0001", "The long half", `\n${"word ".repeat(1_499)}${key.slice(0, 5)}${key.slice(5)} ${"word ".repeat(1_600).trim()}\n`);
  assert.deepEqual((await refused(dir, "read_note", { note_id: "dec-half0001" })).kinds, ["key"]);
});

test("another part of a note the scan stopped is its own answer", async (context) => {
  const { dir } = await desktopWorld(context);
  await decision(dir, "dec-part0001", "The walrus parts", `## One\n${"walrus walrus\n".repeat(740)}\n## Two\n${"seal seal\n".repeat(740)}Mail someone@example.invalid.\n\n## Three\n${"whale whale\n".repeat(740)}`);
  const first = await ask(dir, "read_note", { note_id: "dec-part0001" });
  const [, two, three] = first.sections;
  assert.equal((await refused(dir, "read_note", { note_id: "dec-part0001", continue_from: two.continue_from })).code, "ANSWER_NOT_SAFE");
  assert.match((await ask(dir, "read_note", { note_id: "dec-part0001", continue_from: three.continue_from })).text, /^## Three/);
});

test("every tool refuses, with its code and what to try, when the brain can't answer (0140 §1)", async (context) => {
  const { dir, home } = await desktopWorld(context);
  const each = async (code: string, folder = dir): Promise<any> => {
    let last: any;
    for (const { name } of TOOLS) {
      last = await refused(folder, name, SOMETHING[name]);
      assert.equal(last.code, code, name);
      assert.ok(last.message.length > 0 && last.try.length > 0, name);
      assert.equal(JSON.stringify(last).includes(home), false, `${code} names a path`);
    }
    return last;
  };
  await each("BRAIN_NOT_FOUND", "");
  await each("BRAIN_NOT_FOUND", "${user_config.brain}");
  await each("BRAIN_NOT_FOUND", join(home, "nowhere"));
  await each("BRAIN_IS_PRODUCT_REPO", join(import.meta.dirname, ".."));

  await mkdir(join(dir, "_journal"));
  await writeFile(join(dir, "_journal", "op-1.json"), "{}");
  assert.equal((await each("RECOVERY_NEEDED")).try, "Say \"recover\" in a brain session, then ask again.");
  await rm(join(dir, "_journal"), { recursive: true });

  await writeFile(join(dir, "skills.lock.json"), "{}");
  await each("SKILLS_PIN_INVALID");
  await rm(join(dir, "skills.lock.json"));

  const suppression = join(dir, "_suppressions", `${INPUT}.json`);
  const kept = await readFile(suppression, "utf8");
  await writeFile(suppression, "{");
  for (const name of READS) assert.equal((await refused(dir, name, SOMETHING[name])).code, "SUPPRESSIONS_UNREADABLE", name);
  const captured = await ask(dir, "capture", SOMETHING.capture);
  assert.deepEqual([captured.saved, captured.near, captured.near_error], [true, undefined, "SUPPRESSIONS_UNREADABLE"]);
  await writeFile(suppression, kept);

  const config = await readFile(join(dir, "brain.json"), "utf8");
  await writeFile(join(dir, "brain.json"), config.replace('"schema_version": 1', '"schema_version": 2'));
  await each("SCHEMA_VERSION_UNSUPPORTED");
  await writeFile(join(dir, "brain.json"), "{");
  await each("BRAIN_CONFIG_INVALID");
});

test("an extension outside the range of the brain's skills is refused both ways, with the release to install (§5.54.7)", async (context) => {
  const { dir } = await desktopWorld(context);
  const { root, version } = installedProduct();
  const manifest = packageSnapshot(root, version).manifest!;
  const pin = (cli: string) => writeFile(join(dir, "skills.lock.json"), serializeLock("0.99.0", { ...manifest, cli }));
  const page = "https://github.com/superuser-pal/ultimate-brain/releases/tag/v0.99.0";
  await pin(">=0.99.0 <1.0.0");
  const older = await refused(dir, "list_current_work");
  assert.equal(older.code, "SKILLS_INCOMPATIBLE");
  assert.equal(older.message, `This brain needs Ultimate Brain >=0.99.0 <1.0.0; this Claude Desktop extension is ${version}. Install the extension of version 0.99.0: ${page}`);
  await pin(">=0.1.0 <0.2.0");
  const newer = await refused(dir, "capture", SOMETHING.capture);
  assert.equal(newer.message, `This brain needs Ultimate Brain >=0.1.0 <0.2.0; this Claude Desktop extension is ${version}. Say "upgrade my brain" in your agent session, or install the extension of version 0.99.0: ${page}`);
});

test("the checks run in the contract's order: arguments, brain, switch, interrupted write, version (§5.54.1)", async (context) => {
  const { dir } = await desktopWorld(context);
  await writeFile(join(dir, "skills.lock.json"), "{}");
  assert.equal((await refused(dir, "list_current_work")).code, "SKILLS_PIN_INVALID");
  await mkdir(join(dir, "_journal"));
  await writeFile(join(dir, "_journal", "op-1.json"), "{}");
  assert.equal((await refused(dir, "list_current_work")).code, "RECOVERY_NEEDED");
  await turnSwitch(dir, "off");
  assert.equal((await refused(dir, "list_current_work")).code, "SWITCH_OFF");
  assert.equal((await refused(dir, "list_current_work", { zebra: 1 })).code, "INPUT_INVALID");
});

test("no tool writes anything in the brain but the count of the memories it sent, and only Capture writes outside it: one file (CC-563, memory.md §9)", async (context) => {
  const { dir, drop } = await desktopWorld(context);
  await writeFile(join(dir, ".gitignore"), "_runs/\n");
  const before = await everythingIn(dir);
  for (const name of READS) await ask(dir, name, SOMETHING[name]);
  await refused(dir, "read_note", { note_id: MEMORY.draft });
  assert.deepEqual(await everythingIn(drop), {});
  await ask(dir, "capture", SOMETHING.capture);
  assert.deepEqual(await everythingIn(dir), before);
  assert.equal(Object.keys(await everythingIn(drop)).length, 1);
  await ask(dir, "read_note", { note_id: MEMORY.general });
  const after = await everythingIn(dir);
  assert.deepEqual(Object.keys(after).filter((path) => after[path] !== before[path]), [join(dir, "_runs", "memory-deliveries.json")]);
});

test("the brain is the folder chosen in the extension: BRAIN_DIR is never read", async (context) => {
  const { dir } = await desktopWorld(context);
  const earlier = process.env.BRAIN_DIR;
  process.env.BRAIN_DIR = dir;
  try {
    assert.equal((await refused(dir === "" ? dir : " ", "list_current_work")).code, "BRAIN_NOT_FOUND");
  } finally {
    if (earlier === undefined) delete process.env.BRAIN_DIR;
    else process.env.BRAIN_DIR = earlier;
  }
});

test("the server's code reaches a note only through the answer module, and starts no process and opens no connection (§5.54, eligibility.md §17)", async () => {
  const allowed = new Set([
    "answers", "brain", "captures", "carried-note", "errors", "input", "key-layer", "private-scan", "query", "recall", "searchable", "skills", "skills-range", "suppressions", "switches", "time",
  ]);
  const only: Record<string, string[]> = { query: ["SERVER_TYPES"], recall: ["estimateTokens"], suppressions: ["NOTE_ID"] };
  const folder = join(import.meta.dirname, "..", "src", "mcp");
  for (const name of await readdir(folder)) {
    const text = await readFile(join(folder, name), "utf8");
    for (const [, names, from] of text.matchAll(/^import (.+) from "(.+)";$/gm)) {
      assert.doesNotMatch(from!, /^node:(?:child_process|net|https?|http2|dgram|tls|worker_threads)$/, name);
      const module = /^\.\.\/lib\/(.+)\.ts$/.exec(from!)?.[1];
      if (module === undefined) continue;
      assert.ok(allowed.has(module), `${name} imports ${module}`);
      for (const value of only[module] === undefined ? [] : names!.replace(/[{}]/g, "").split(",").map((item) => item.trim())) {
        assert.ok(value.startsWith("type ") || only[module]!.includes(value), `${name} imports ${value} from ${module}`);
      }
    }
    assert.doesNotMatch(text, /\bfetch\(|import\(/, name);
  }
});

test("a link to a note that is withheld, or that can't be read, says a note and not its words (#630)", async (context) => {
  const { dir } = await desktopWorld(context);
  await writeFile(join(dir, "knowledge/decisions/broken.md"), "---\nid: dec-brkn0001\ntitle: Zebra: from May\n---\nZebra.\n");
  await decision(dir, "dec-link0002", "Walrus links", `## Decision\nSee [the zebra salary](broken.md) and [the draft rule](../../memories/2026/12/2026-12-01-${MEMORY.draft}.md).\n`);
  const { text } = await ask(dir, "read_note", { note_id: "dec-link0002" });
  assert.equal(text.trimEnd(), "## Decision\nSee a note and a note.");
});
