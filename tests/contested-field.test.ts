import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { openBrain } from "../src/lib/brain.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { showTheChange } from "../src/lib/sync.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { excludableDecision } from "./exclusion-fixture.ts";
import { brain, fixtureCopy } from "./helpers.ts";

const NOW = "2026-12-10T09:00:00Z";
const PROJECT = "prj-9x4t1b7e";
const PROJECT_FILE = "projects/acme-website/project.md";
const KICKOFF = "mtg-5r2k8v3a";
const SYNC = "mtg-8c4n2p7w";
const EXCLUDED = "src-ex1a3b4c";

interface Entry { field: string; value: string; from: string; until?: string; learned: string; source: string; assessment: string }

const entry = (value: string, source: string): Entry => ({ field: "quote_total", value, from: "2026-11-01", learned: "2026-11-01", source, assessment: "contested" });
const FIRST = entry("12800 EUR", KICKOFF);
const SECOND = entry("13900 EUR", SYNC);
const BEFORE = [{ value: "12800 EUR", source: KICKOFF }, { value: "13900 EUR", source: SYNC }];
const closed = (held: Entry): Entry => ({ ...held, until: "2026-12-03", assessment: "superseded" });

const quote = { kind: "update_fact", title: "Quote: 14500 EUR", target: PROJECT, field: "quote_total", after: "14500 EUR", why: "The quote is 14500 EUR.", source: SYNC, passages: [SYNC], subject: PROJECT };
const part = { kind: "review_notes", source: SYNC, subject: PROJECT, notes: [] };
const addition = { kind: "add_to_note", title: "Wiring", target: PROJECT, content: "The wiring was inspected.", why: "Said in the call.", source: SYNC, passages: [SYNC], subject: PROJECT };

async function addEntries(dir: string, entries: Entry[]): Promise<void> {
  const path = join(dir, PROJECT_FILE);
  const lines = entries.map((held) => `  - field: ${held.field}\n    value: ${held.value}\n    from: ${held.from}\n    learned: ${held.learned}\n    source: ${held.source}\n    assessment: ${held.assessment}\n`).join("");
  await writeFile(path, (await readFile(path, "utf8")).replace(/^created: /m, `${lines}created: `));
}

async function contestedBrain(context: TestContext, entries = [FIRST, SECOND]): Promise<string> {
  const dir = await fixtureCopy(context);
  await addEntries(dir, entries);
  return dir;
}

async function run(dir: string, args: string[], input: unknown) {
  const file = join(dir, "..", `input-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify(input));
  return brain([...args, "--input", file, "--brain", dir, "--now", NOW, "--json"]);
}

async function propose(dir: string, ...proposals: unknown[]) {
  const result = await run(dir, ["proposal", "new"], { proposals });
  assert.equal(result.code, 0, result.stdout);
  return result.json.data.created as Array<{ id: string; kind: string; path: string; before?: unknown; input_indexes: number[] }>;
}

async function decide(dir: string, proposal: string, decision: Record<string, unknown>) {
  const result = await run(dir, ["apply"], { decisions: [{ proposal, decided_at: NOW, decided_by: "chat", ...decision }] });
  assert.equal(result.code, 0, result.stdout);
  return result.json.data.decisions[0] as { result: string; reason?: string; message?: string };
}

async function quoteOf(dir: string): Promise<{ current: unknown; timeline: Entry[] }> {
  const { attributes } = parseFrontmatter(await readFile(join(dir, PROJECT_FILE), "utf8"));
  return { current: (attributes.facts as Record<string, unknown>).quote_total, timeline: (attributes.timeline as Entry[]).filter((held) => held.field === "quote_total") };
}

async function lintClean(dir: string): Promise<void> {
  const lint = await brain(["lint", "--brain", dir, "--json"]);
  assert.equal(lint.json.data.errors, 0, JSON.stringify(lint.json.data.issues));
}

test("a contradiction of a field held only as contested is not folded and names the entries it contradicts (cli §5.6)", async (context) => {
  const dir = await contestedBrain(context);
  const created = await propose(dir, part, addition, quote);
  const own = created.find((proposal) => proposal.kind === "update_fact")!;
  const review = created.find((proposal) => proposal.kind === "review_notes")!;
  assert.deepEqual(own.before, BEFORE);
  assert.deepEqual(review.input_indexes, [0, 1], "the part's yes covers the addition only");
  assert.deepEqual(parseFrontmatter(await readFile(join(dir, own.path), "utf8")).attributes.before, BEFORE);

  const waiting = await brain(["proposal", "list", "--waiting", "--brain", dir, "--json"]);
  const asked = waiting.json.data.waiting.find((proposal: { id: string }) => proposal.id === own.id);
  assert.deepEqual([asked.group, asked.before], [1, BEFORE], "a change to what the brain holds");
  await lintClean(dir);
});

test("a field with a current value stays its own proposal with that value, and a field the brain doesn't hold still folds", async (context) => {
  const dir = await contestedBrain(context, [FIRST, SECOND, { ...entry("12000 EUR", KICKOFF), field: "budget" }]);
  const created = await propose(dir, part, { ...quote, field: "budget", after: "95000 EUR" }, { ...quote, field: "deadline", after: "2027-03-31" });
  assert.equal(created.find((proposal) => proposal.kind === "update_fact")!.before, "80000 EUR", "a contested entry beside a current value changes nothing");
  assert.deepEqual(created.find((proposal) => proposal.kind === "review_notes")!.input_indexes, [0, 2]);
});

test("a given before must be the contested entries; a correction group takes none", async (context) => {
  const dir = await contestedBrain(context);
  const wrong = await run(dir, ["proposal", "new"], { proposals: [{ ...quote, before: [BEFORE[0]] }] });
  assert.equal(wrong.json.error.code, "BEFORE_MISMATCH");
  const correction = `${PROJECT}:budget`;
  const { subject: _subject, ...ungrouped } = quote;
  const grouped = await run(dir, ["proposal", "new"], { proposals: [{ kind: "review_notes", source: SYNC, notes: [], title: "Correction", correction }, { ...ungrouped, correction }] });
  assert.equal(grouped.json.error.code, "INPUT_INVALID");
  assert.equal(grouped.json.error.details[0].pointer, "/proposals/1/field");
});

test("a yes makes the new value current and closes the entries of before, kept with their source and dates (schema §11.2)", async (context) => {
  const dir = await contestedBrain(context);
  const [own] = await propose(dir, quote);
  assert.equal((await decide(dir, own!.id, { action: "approve" })).result, "applied");
  assert.deepEqual(await quoteOf(dir), { current: "14500 EUR", timeline: [closed(FIRST), closed(SECOND), { field: "quote_total", value: "14500 EUR", from: "2026-12-03", learned: "2026-12-10", source: SYNC, assessment: "accepted" }] });
  await lintClean(dir);
});

test("the user's own value closes the entries of before too", async (context) => {
  const dir = await contestedBrain(context);
  const [own] = await propose(dir, quote);
  assert.equal((await decide(dir, own!.id, { action: "fix", note: "It was 15000.", fixes: [{ value: "15000 EUR" }] })).result, "applied");
  const { current, timeline } = await quoteOf(dir);
  assert.equal(current, "15000 EUR");
  assert.deepEqual(timeline.slice(0, 2), [closed(FIRST), closed(SECOND)]);
  assert.deepEqual(timeline.filter((held) => held.assessment === "accepted").map((held) => held.source), [`user-correction:${own!.id}`]);
});

test("a no leaves every entry contested", async (context) => {
  const dir = await contestedBrain(context);
  const [own] = await propose(dir, quote);
  const note = await readFile(join(dir, PROJECT_FILE), "utf8");
  assert.equal((await decide(dir, own!.id, { action: "reject" })).result, "closed");
  assert.equal(await readFile(join(dir, PROJECT_FILE), "utf8"), note);
});

test("an entry added after the proposal was written closes it as stale and changes nothing", async (context) => {
  const dir = await contestedBrain(context);
  const [own] = await propose(dir, quote);
  await addEntries(dir, [entry("14100 EUR", KICKOFF)]);
  const note = await readFile(join(dir, PROJECT_FILE), "utf8");
  const outcome = await decide(dir, own!.id, { action: "approve" });
  assert.deepEqual([outcome.result, outcome.reason], ["closed", "STALE_PROPOSAL"]);
  assert.doesNotMatch(outcome.message!, /EUR/, "the message names no value");
  assert.equal(await readFile(join(dir, PROJECT_FILE), "utf8"), note);
});

test("the contradiction kind takes a contested field: a yes keeps every claim contested, a value settles them", async (context) => {
  const contradiction = { ...quote, kind: "contradiction" };
  const kept = await contestedBrain(context);
  const [keep] = await propose(kept, contradiction);
  assert.deepEqual(keep!.before, BEFORE);
  assert.equal((await decide(kept, keep!.id, { action: "approve" })).result, "applied");
  const all = await quoteOf(kept);
  assert.deepEqual([all.current, all.timeline.map((held) => held.assessment)], [undefined, ["contested", "contested", "contested"]]);

  const settled = await contestedBrain(context);
  const [settle] = await propose(settled, contradiction);
  assert.equal((await decide(settled, settle!.id, { action: "fix", note: "The second one.", fixes: [{ value: "13900 EUR" }] })).result, "applied");
  const one = await quoteOf(settled);
  assert.deepEqual([one.current, one.timeline.map((held) => held.assessment)], ["13900 EUR", ["superseded", "accepted"]]);
});

test("an entry that rests on excluded content is not in before and no answer changes it (cli §5.6, schema §11.2)", async (context) => {
  const hidden = entry("95000 EUR", EXCLUDED);
  for (const [kind, decision] of [["update_fact", { action: "approve" }], ["contradiction", { action: "fix", note: "14500.", fixes: [{ value: "14500 EUR" }] }]] as const) {
    const dir = await contestedBrain(context, [FIRST, hidden]);
    await (await excludableDecision(dir, SYNC, PROJECT)).exclude();
    const [own] = await propose(dir, { ...quote, kind });
    assert.deepEqual(own!.before, [BEFORE[0]], kind);
    assert.equal((await decide(dir, own!.id, decision)).result, "applied", kind);
    const { current, timeline } = await quoteOf(dir);
    assert.equal(current, "14500 EUR", kind);
    assert.deepEqual(timeline.slice(0, 2), [closed(FIRST), hidden], kind);
  }
});

test("with every contested entry excluded the field is one the brain doesn't hold; a yes after a later exclusion applies, and leaves the excluded entry as it was", async (context) => {
  const only = await contestedBrain(context, [entry("95000 EUR", EXCLUDED)]);
  await (await excludableDecision(only, SYNC, PROJECT)).exclude();
  const [review] = await propose(only, part, quote);
  assert.deepEqual([review!.kind, review!.input_indexes], ["review_notes", [0, 1]]);

  const later = await contestedBrain(context, [FIRST, entry("95000 EUR", EXCLUDED)]);
  const { exclude } = await excludableDecision(later, SYNC, PROJECT);
  const [own] = await propose(later, quote);
  await exclude();
  const outcome = await decide(later, own!.id, { action: "approve" });
  assert.deepEqual([outcome.result, outcome.reason], ["applied", undefined]);
  assert.deepEqual((await quoteOf(later)).timeline.map((held) => `${held.value} ${held.assessment}`), ["12800 EUR superseded", "95000 EUR contested", "14500 EUR accepted"]);
});

test("an update_fact written without before applies to a contested field as it did", async (context) => {
  const dir = await contestedBrain(context);
  const [own] = await propose(dir, quote);
  const path = join(dir, own!.path);
  await writeFile(path, (await readFile(path, "utf8")).replace(/^before:\n(?: .*\n)+/m, ""));
  assert.equal(parseFrontmatter(await readFile(path, "utf8")).attributes.before, undefined);
  assert.equal((await decide(dir, own!.id, { action: "approve" })).result, "applied");
  assert.deepEqual((await quoteOf(dir)).timeline.map((held) => held.assessment), ["contested", "contested", "accepted"]);
});

test("Show the change names each contested entry with its source and what a yes closes (weekly-review §15.5)", async (context) => {
  const dir = await contestedBrain(context, [FIRST, entry("13900 EUR", "notion:11111111-2222-4333-8444-555555555556")]);
  const [own] = await propose(dir, quote);
  const workspace = await Workspace.open(await openBrain({ brainFlag: dir }));
  const lines = showTheChange(workspace.get(own!.id)!, workspace);
  assert.equal(lines[0], `quote_total: 12800 EUR (${String(workspace.get(KICKOFF)!.attributes.title)}) or 13900 EUR (another input) → 14500 EUR`);
  assert.equal(lines[1], "A yes makes 14500 EUR the current value and closes the others.");
});
