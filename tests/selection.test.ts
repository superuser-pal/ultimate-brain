import assert from "node:assert/strict";
import { test } from "node:test";

import { readSummary } from "../src/lib/lean-minutes.ts";
import { extractBody, passageHash, paragraphs, planExtract } from "../src/lib/selection.ts";
import { parseSummaryAndItsSpanishTwin as parseSummary } from "./spanish-minutes.ts";

const TRANSCRIPT = [
  "We start with the launch plan and agree the launch moves to February.",
  "Pricing is 95k, keep it between us, and also the offsite is booked.",
  "Small talk about the weather and the train.",
  "Maria will send the draft contract on Friday.",
].join("\n\n");

const SUMMARY = `## [s1] Launch
Selection: Use in brain
- [s1.i1] Launch moves to February “the launch moves to February”
- [s1.i2] Maria sends the contract “send the draft contract on Friday”

## [s2] Pricing
Selection: Meeting only
- [s2.i1] Pricing figure “Pricing is 95k”
- [s2.i2] Offsite booked “the offsite is booked”
`;

test("parses subjects, tokens and items, tolerating bullets and straight quotes", () => {
  const summary = parseSummary(SUMMARY.replace(/“|”/g, '"'));
  assert.deepEqual(summary.subjects.map((s) => [s.id, s.selection]), [["s1", "use"], ["s2", "meeting only"]]);
  assert.equal(summary.items.length, 4);
  assert.deepEqual(summary.items[0]?.anchors, ["the launch moves to February"]);
  assert.equal(summary.problems.length, 0);
});

test("an unreadable subject token is SELECTION_UNREADABLE and blocks the input", () => {
  const summary = parseSummary("## [s1] A\nSelection: Maybe\n- [s1.i1] x “the launch moves to February”\n");
  assert.equal(summary.problems[0]?.code, "SELECTION_UNREADABLE");
  assert.equal(planExtract(summary, TRANSCRIPT).ok, false);
});

test("a paragraph shared with excluded content is not copied and blocks the including item", () => {
  const shared = SUMMARY.replace("“the launch moves to February”", "“also the offsite is booked”");
  const plan = planExtract(parseSummary(shared), TRANSCRIPT);
  assert.equal(plan.ok, false);
  const blocked = plan.problems.find((p) => p.reason === "shares a paragraph with excluded content");
  assert.equal(blocked?.id, "s1.i1");
  assert.deepEqual(blocked?.with, ["s2.i1", "s2.i2"]);
  assert.ok(plan.copied.every((entry) => !entry.text.includes("95k")), "the excluded words never reach the extract");
});

test("separate paragraphs: only included subjects are copied, the transcript is never copied whole", () => {
  const summary = parseSummary(SUMMARY.replace("the launch moves to February”", "launch moves to February”").replace("“Pricing is 95k”", "“keep it between us”"));
  const plan = planExtract(summary, TRANSCRIPT.replace("and also the offsite is booked", "and nothing else"));
  assert.equal(plan.ok, false, "s2.i2 anchor is gone so it is unmappable");
  const fixed = parseSummary(SUMMARY.replace("“Pricing is 95k”", "“keep it between us”").replace("“the offsite is booked”", "“keep it between us”"));
  const clean = planExtract(fixed, [TRANSCRIPT.split("\n\n")[0], "Pricing is 95k, keep it between us.", TRANSCRIPT.split("\n\n")[3]].join("\n\n"));
  assert.equal(clean.ok, true);
  assert.deepEqual(clean.copied.map((entry) => entry.n), [1, 3]);
  assert.ok(!extractBody(clean).includes("95k"));
  assert.equal(clean.uncovered, 0);
});

test("an explicit Use in brain under a Meeting only subject is copied when no excluded item cites its paragraph", () => {
  const summary = parseSummary("## [s2] Pricing\nSelection: Meeting only\n- [s2.i1] Use in brain: Contract “send the draft contract on Friday”\n");
  const plan = planExtract(summary, TRANSCRIPT);
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.copied.map((entry) => entry.n), [4]);
});

test("missing, ambiguous, absent-id and cyclic references make an excluded item unmappable", () => {
  const text = "A repeated line.\n\nA repeated line.\n\nUnique line here.";
  const summary = parseSummary("## [s1] A\nSelection: Meeting only\n- [s1.i1] a “A repeated line”\n- [s1.i2] b “not in transcript”\n- [s1.i3] c “Unique line here” (depends on [s9])\n- [s1.i4] d “Unique line here” (depends on [s1.i5])\n- [s1.i5] e “Unique line here” (depends on [s1.i4])\n");
  const reasons = planExtract(summary, text).problems.map((p) => `${p.id}:${p.reason.split(" ").slice(0, 3).join(" ")}`);
  assert.deepEqual(reasons, ["s1.i1:anchor in 2", "s1.i2:anchor not in", "s1.i3:depends on unknown", "s1.i4:depends on cycle", "s1.i5:depends on cycle"]);
});

test("an item that depends on excluded context is not imported unless it has an explicit use", () => {
  const base = "## [s1] Context\nSelection: Meeting only\n- [s1.i1] c “We start with the launch plan”\n\n## [s2] Ask\n- [s2.i1] a “Maria will send the draft contract” (depends on [s1])\n";
  const dropped = planExtract(parseSummary(base), TRANSCRIPT);
  assert.equal(dropped.problems[0]?.code, "DEPENDS_ON_EXCLUDED");
  assert.equal(dropped.copied.length, 0);
  const kept = planExtract(parseSummary(base.replace("[s2.i1] a", "[s2.i1] Use in brain: a")), TRANSCRIPT);
  assert.deepEqual(kept.copied.map((entry) => entry.n), [4]);
  assert.equal(kept.mappings.find((m) => m.item === "s2.i1")?.context_excluded, true);
});

test("paragraphs are numbered, identical paragraphs are two passages, and re-reading is stable", () => {
  const a = paragraphs("One.\n\nOne.\n\nTwo.");
  assert.deepEqual(a.paragraphs.map((p) => p.n), [1, 2, 3]);
  assert.equal(a.paragraphs[0]?.hash, a.paragraphs[1]?.hash);
  assert.equal(paragraphs("One.\n\nOne.\n\nTwo.").transcript_hash, a.transcript_hash);
});

test("two Notion blocks a blank line apart are two paragraphs, and a <br> or one line break stays inside its paragraph (capture-and-review §3.4, §4.2)", () => {
  const blocks = "Ana: The draft goes out Friday.<br>Ben: Agreed.\n\nAna: The budget is 900 EUR.<br>Ben: Fine.\n";
  const two = paragraphs(blocks);
  assert.deepEqual(two.paragraphs.map((p) => p.n), [1, 2]);
  assert.match(two.paragraphs[0]?.raw ?? "", /Friday\.<br>Ben: Agreed\.$/);
  const joined = paragraphs(blocks.replace("\n\n", "\n"));
  assert.equal(joined.paragraphs.length, 1);
});


import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { brain, fixtureCopy } from "./helpers.ts";

const EXTRACT = {
  extract: true, extract_of: "11111111-2222-4333-8444-555555555555", extract_version: 1,
  transcript_hash: "a".repeat(64),
  selection: [{ id: "s1", effective: "use", explicit: null }, { id: "s1.i1", effective: "use", explicit: null }],
  passages: [{ n: 1, hash: "0123abcd", items: ["s1.i1"] }],
};

let counter = 0;
async function create(dir: string, frontmatter: Record<string, unknown>) {
  counter += 1;
  const text = `The launch moves to February ${counter}.`;
  const passages = Array.isArray(frontmatter.passages) ? [{ n: 1, hash: passageHash(text), items: ["s1.i1"] }] : undefined;
  const file = join(dir, "..", "extract.json");
  await writeFile(file, JSON.stringify({ notes: [{ type: "source", title: "Launch sync (extract)", file_date: "2026-12-10", frontmatter: { source_key: "notion:11111111-2222-4333-8444-555555555555", ...frontmatter, ...(passages === undefined ? {} : { passages }) }, body: `<!-- passage ¶1 item s1.i1 -->\n${text}\n` }] }));
  return brain(["note", "new", "--input", file, "--brain", dir, "--now", "2026-12-10T09:00:00Z", "--json"]);
}

test("an extract source is written with all its fields, in order, and an incomplete one is refused", async (context) => {
  const dir = await fixtureCopy(context);
  const run = await create(dir, EXTRACT);
  assert.equal(run.code, 0, run.stdout);
  const path = run.json.data.created[0].path as string;
  const file = await readFile(join(dir, path), "utf8");
  assert.match(file, /source_key: notion:[^\n]+\n(?:[a-z_]+: [^\n]+\n)*?extract: true\nextract_of: [^\n]+\nextract_version: 1\ntranscript_hash:/);
  const { selection, ...partial } = EXTRACT;
  assert.ok(selection.length > 0);
  const bad = await create(dir, partial);
  assert.notEqual(bad.code, 0, "an extract without its selection is invalid");
  const plain = await create(dir, { extract_of: EXTRACT.extract_of });
  assert.notEqual(plain.code, 0, "extract fields come together");
});

import { readdir } from "node:fs/promises";

test("lint checks an extract's passages and the passage references that cite it", async (context) => {
  const dir = await fixtureCopy(context);
  const run = await create(dir, EXTRACT);
  const path = run.json.data.created[0].path as string;
  const id = run.json.data.created[0].id as string;
  const real = /\n\s+hash: ([0-9a-f]{8})\n/.exec(await readFile(join(dir, path), "utf8"))?.[1] ?? "";
  const lintRules = async () => {
    const out = await brain(["lint", "--brain", dir, "--json"]);
    return (out.json.data.issues as { rule: string; message: string }[]).filter((issue) => issue.rule === "extract-passages" || issue.rule === "passage-ref");
  };
  assert.deepEqual(await lintRules(), []);
  const concept = join(dir, "knowledge/references", (await readdir(join(dir, "knowledge/references")))[0] as string);
  const original = await readFile(concept, "utf8");
  await writeFile(concept, original.replace(/\n$/, "") + `\n\nA statement. ^[${id}#¶1:${real}]\n`);
  assert.deepEqual(await lintRules(), []);
  await writeFile(concept, original.replace(/\n$/, "") + `\n\nA statement. ^[${id}#¶1:00000000]\n`);
  assert.match((await lintRules())[0]?.message ?? "", /has the hash/);
  await writeFile(concept, original.replace(/\n$/, "") + `\n\nA statement. ^[${id}#¶9:00000000]\n`);
  assert.match((await lintRules())[0]?.message ?? "", /not a passage/);
  await writeFile(concept, original);
  const file = await readFile(join(dir, path), "utf8");
  await writeFile(join(dir, path), file.replace("hash: 0123abcd", "hash: x").replace(/passages:[\s\S]*?\n(?=\w+:|---)/, "passages:\n  - n: 2\n    hash: 0123abcd\n    items:\n      - s1.i1\n"));
  assert.ok((await lintRules()).some((issue) => issue.rule === "extract-passages"));
});

const PAGE = "11111111-2222-4333-8444-555555555555";

test("source extract-plan reports the copied paragraphs, blocks an unmappable input and compares with a previous extract", async (context) => {
  const dir = await fixtureCopy(context);
  const summary = join(dir, "..", "summary.md");
  const transcript = join(dir, "..", "transcript.md");
  const body = TRANSCRIPT.replace("and also the offsite is booked", "and nothing else");
  await writeFile(transcript, body);
  const text = `## [s1] Launch\nSelection: Use in brain\n- [s1.i1] Launch moves “the launch moves to February”\n\n## [s2] Pricing\nSelection: Meeting only\n- [s2.i1] Price “keep it between us”\n`;
  await writeFile(summary, text);
  const plan = (previous?: string) => brain(["source", "extract-plan", "--page", PAGE, "--summary", summary, "--transcript", transcript, ...(previous === undefined ? [] : ["--previous", previous]), "--brain", dir, "--json"]);
  const run = await plan();
  assert.equal(run.code, 0, run.stdout);
  assert.equal(run.json.data.ok, true);
  assert.equal(run.json.data.write_required, true, "a first version is always written");
  assert.deepEqual(run.json.data.passages.map((p: { n: number }) => p.n), [1]);
  assert.ok(!run.json.data.body.includes("95k"));
  await writeFile(summary, text.replace("“keep it between us”", "“not in the transcript”"));
  const blocked = await plan();
  assert.equal(blocked.json.data.ok, false);
  assert.equal(blocked.json.data.body, null);
  await writeFile(summary, text);
  const made = await create(dir, { ...EXTRACT, transcript_hash: run.json.data.transcript_hash, selection: run.json.data.selection });
  assert.equal(made.code, 0, made.stdout);
  const id = made.json.data.created[0].id as string;
  const omitted = await plan();
  assert.notEqual(omitted.code, 0);
  assert.match(omitted.stdout, /PREVIOUS_REQUIRED/);
  const same = await plan(id);
  assert.equal(same.json.data.write_required, false, "nothing differs: UNCHANGED");
  assert.equal(same.json.data.previous.kind, "extract");
  await writeFile(summary, text.replace("Selection: Meeting only", "Selection: Use in brain"));
  const moved = await plan(id);
  assert.deepEqual(moved.json.data.previous.added, [2]);
  assert.equal(moved.json.data.write_required, true);
  assert.deepEqual(moved.json.data.previous.selection_changes.map((c: { id: string }) => c.id).sort(), ["s2", "s2.i1"]);
  await writeFile(summary, text.replace("[s1.i1]", "[s1.i9]"));
  const renamed = await plan(id);
  assert.deepEqual(renamed.json.data.previous.suppressed, [], "same paragraphs");
  assert.equal(renamed.json.data.write_required, true, "a regenerated item id is a mapping-only change that is still written");
  await writeFile(summary, text);
  await writeFile(transcript, `${body}\n\nA new closing paragraph.`);
  const changed = await plan(id);
  assert.equal(changed.json.data.previous.transcript_changed, true);
  assert.deepEqual(changed.json.data.previous.suppressed, [1]);
  assert.deepEqual(changed.json.data.previous.added, [1]);
  const wrong = await brain(["source", "extract-plan", "--page", "other-page", "--summary", summary, "--transcript", transcript, "--previous", id, "--brain", dir, "--json"]);
  assert.match(wrong.stdout, /WRONG_INPUT/);
});

test("extract-plan on an input ingested in full: --previous is required, a full copy always writes, and Tasks are listed as legacy", async (context) => {
  const dir = await fixtureCopy(context);
  const summary = join(dir, "..", "summary.md");
  const transcript = join(dir, "..", "transcript.md");
  await writeFile(transcript, TRANSCRIPT);
  await writeFile(summary, "## [s1] Launch\nSelection: Meeting only\n- [s1.i1] Launch moves “the launch moves to February”\n");
  const page = "3c4d5e6f-7a8b-4c0d-9e2f-3a4b5c6d7e8f";
  const run = (previous?: string) => brain(["source", "extract-plan", "--page", page, "--summary", summary, "--transcript", transcript, ...(previous === undefined ? [] : ["--previous", previous]), "--brain", dir, "--json"]);
  assert.match((await run()).stdout, /PREVIOUS_REQUIRED/, "an existing full copy cannot be bypassed");
  const full = await run("src-7w3c9k5m");
  assert.equal(full.code, 0, full.stdout);
  assert.equal(full.json.data.previous.kind, "full");
  assert.equal(full.json.data.write_required, true, "even with every item excluded the transition is written");
  assert.deepEqual(full.json.data.previous.full_copies, ["src-7w3c9k5m"]);
});

test("a list line without an id is listed as unnumbered and never imported", () => {
  const summary = parseSummary("## [s1] Launch\n- [s1.i1] Launch moves “the launch moves to February”\n- Maria to send the contract by Friday\n");
  assert.deepEqual(summary.unnumbered, [{ subject: "s1", text: "Maria to send the contract by Friday" }]);
  const plan = planExtract(summary, TRANSCRIPT);
  assert.equal(plan.unnumbered.length, 1);
  assert.equal(plan.ok, false, "an unnumbered line blocks the input");
  assert.equal(plan.problems.find((p) => p.code === "UNNUMBERED_LINE")?.id, null);
});

test("an unnumbered excluded line cannot leak through an included item sharing its paragraph", () => {
  const summary = parseSummary("## [s1] Launch\n- [s1.i1] Launch moves “the launch moves to February”\n- Keep the pricing between us (Meeting only)\n");
  const plan = planExtract(summary, "Pricing is 95k, keep it between us, and the launch moves to February.");
  assert.equal(plan.ok, false, "the input is blocked, so the command returns no body");
  assert.ok(plan.problems.some((p) => p.code === "UNNUMBERED_LINE"));
});

test("a malformed exclusion token blocks the input instead of defaulting to inclusion", () => {
  for (const token of ["Meetng only:", "Meeting-only:", "Private:", "Use in brian:"]) {
    const summary = parseSummary(`## [s1] A\n- [s1.i1] ${token} secret “secret”\n`);
    const plan = planExtract(summary, "A paragraph with a secret inside.");
    assert.equal(plan.ok, false, token);
    assert.ok(plan.problems.some((p) => p.code === "SELECTION_UNREADABLE"), token);
  }
  const fine = planExtract(parseSummary("## [s1] A\n- [s1.i1] Decision: ship it “a secret inside”\n"), "A paragraph with a secret inside.");
  assert.equal(fine.ok, true, "an ordinary prefix is text");
});

test("an extract stores the paragraph as written, and more than three or longer than twelve words is no blocker", () => {
  const plan = planExtract(parseSummary("## [s1] A\n- [s1.i1] Two lines “first line”\n"), "first line\nsecond line\n\nanother paragraph");
  assert.equal(plan.copied[0]?.text, "first line\nsecond line", "line breaks are kept");
  assert.ok(extractBody(plan).includes("first line\nsecond line"));
  const many = planExtract(parseSummary("## [s1] A\n- [s1.i1] Four “one” “two” “three” “four”\n"), "one two three four");
  assert.equal(many.ok, true, "decision 0067: every quote is used");
  const long = "a b c d e f g h i j k l m";
  const wordy = planExtract(parseSummary(`## [s1] A\n- [s1.i1] Long “${long}”\n`), long);
  assert.equal(wordy.ok, true, "decision 0067: a long quote that occurs once is placed");
});

test("every spelling of an exclusion that is not understood blocks the input", () => {
  const transcript = "Launch para.\n\nPricing zebrafish95k para.";
  const base = (pricingLine: string, extra = "") => `## [s1] Launch\n- [s1.i1] L “Launch para”\n\n## [s2] Pricing\n${extra}${pricingLine}\n`;
  const price = "- [s2.i1] P “zebrafish95k”";
  const cases: string[] = [
    base("- [s2.i1] (Meeting only): P “zebrafish95k”"), base("- [s2.i1] Meeting only (pricing): P “zebrafish95k”"),
    base("- [s2.i1] [Meeting only] P “zebrafish95k”"), base("- [s2.i1] Meeting only. P “zebrafish95k”"), base("- [s2.i1] Meeting only — P “zebrafish95k”"),
    base(price, "Selection - Meeting only\n"), base(price, "Selection: Maybe\n"), base(price, "Selection: Meeting only\nSelection: Use in brain\n"),
    `## [s2] Pricing (Meeting only)\n${price}\n`, base("see [s2.i1] for pricing"),
  ];
  for (const summary of cases) {
    const plan = planExtract(parseSummary(summary), transcript);
    assert.ok(!plan.ok && !plan.copied.some((entry) => entry.text.includes("zebrafish95k")) || !plan.ok, summary);
    assert.equal(plan.ok, false, summary);
  }
});

test("formatting around a control is formatting: blockquote, emphasis, a Selection line after other lines, and the confirmation notice", () => {
  const transcript = "Launch para.\n\nPricing zebrafish95k para.";
  const summary = "All subjects included unless marked Meeting only. Mark Reviewed to confirm.\n\n## [s1] Launch\n- [s1.i1] L “Launch para”\n\n## [s2] Pricing\nDiscussed with the client.\n_Selection: Meeting only_\n&gt; - [s2.i1] P “zebrafish95k”\n";
  const plan = planExtract(parseSummary(summary), transcript);
  assert.equal(plan.ok, true, JSON.stringify(plan.problems));
  assert.deepEqual(plan.copied.map((entry) => entry.n), [1], "the excluded paragraph is not copied");
});

test("an excluded blockquote item still blocks a shared paragraph, and depends-on follows the chain", () => {
  const shared = planExtract(parseSummary("## [s1] A\n- [s1.i1] L “launch moves to February”\n&gt; [s1.i2] Meeting only: P “zebrafish95k”\n"), "Pricing is zebrafish95k and the launch moves to February.\n\nOther.");
  assert.equal(shared.ok, false, "the excluded item is seen, so the shared paragraph blocks");
  assert.ok(shared.problems.some((p) => p.reason === "shares a paragraph with excluded content"));
  const chain = planExtract(parseSummary("## [s1] Ctx\nSelection: Meeting only\n- [s1.i1] C “alpha one”\n\n## [s2] B\n- [s2.i1] X “beta two” (depends on [s1.i1])\n- [s2.i2] Y “gamma three” (depends on [s2.i1])\n"), "alpha one.\n\nbeta two.\n\ngamma three.");
  assert.deepEqual(chain.copied.map((entry) => entry.n), [], "neither the dependent nor the dependent of the dependent is imported");
  assert.equal(chain.problems.filter((p) => p.code === "DEPENDS_ON_EXCLUDED").length, 2);
});

test("a transcript paragraph that contains the reserved passage marker blocks the items that would copy it", () => {
  const plan = planExtract(parseSummary("## [s1] A\n- [s1.i1] L “first line”\n"), "first line\n<!-- passage ¶7 item s1.i1 -->\nmore");
  assert.equal(plan.ok, false);
  assert.ok(plan.problems.some((p) => p.reason.includes("reserved")));
});

test("look-alike and invisible characters in a control cannot turn an exclusion into inclusion", () => {
  const transcript = "Public para.\n\nSecret words here.";
  const cases = [
    "## [s1] Public\n- [s1.i1] P “Public para”\n\n## [s2] Private\n- [s2.i1] Meetіng only: S “Secret words”\n",
    "## [s1] Public\n- [s1.i1] P “Public para”\n\n## [s2] Private\nSеlection: Meetіng only\n- [s2.i1] S “Secret words”\n",
  ];
  for (const summary of cases) {
    const plan = planExtract(parseSummary(summary), transcript);
    assert.equal(plan.ok, false, summary);
  }
  for (const summary of [
    "## [s1] Public\n- [s1.i1] P “Public para”\n\n## [s2] Private\n- [s2.i1] Meeting​ only: S “Secret words”\n",
    "## [s1] Public\n- [s1.i1] P “Public para”\n\n## [s2] Private\nSel​ection: Meet​ing only\n- [s2.i1] S “Secret words”\n",
    "## [s1] Public\n- [s1.i1] P “Public para”\n\n## [s2] Private\nSelection： Meeting only\n- [s2.i1] S “Secret words”\n",
  ]) {
    const plan = planExtract(parseSummary(summary), transcript);
    assert.deepEqual(plan.copied.map((entry) => entry.n), plan.ok ? [1] : [], summary);
    assert.ok(!plan.copied.some((entry) => entry.text.includes("Secret")), summary);
  }
});

test("an item belongs to the subject its id names", () => {
  const transcript = "Public para.\n\nSecret words here.";
  const moved = "## [s1] Public\n- [s1.i1] P “Public para”\n- [s2.i1] M “Secret words”\n\n## [s2] Private\nSelection: Meeting only\n";
  assert.equal(planExtract(parseSummary(moved), transcript).ok, false, "an item under another subject blocks");
  const before = "- [s2.i1] M “Secret words”\n\n## [s1] Public\n- [s1.i1] P “Public para”\n\n## [s2] Private\nSelection: Meeting only\n";
  assert.equal(planExtract(parseSummary(before), transcript).ok, false, "an item before its own heading blocks");
});

test("the confirmation notice, with a callout icon or wrapped, is not a control, and ordinary prose is not blocked", () => {
  const transcript = "Launch para.\n\nVendor selection finishes Friday.";
  for (const notice of ["💡 All subjects included unless marked Meeting only. Mark Reviewed to confirm.", "> 💡 All subjects included unless marked Meeting only.\n> Mark Reviewed (Inbox: Ready) to confirm.", "<aside>\nAll subjects included unless marked Meeting only. Mark Ready to confirm.\n</aside>"]) {
    const summary = `${notice}\n\n## [s1] Launch\nWe agreed the vendor selection will finish Friday.\n- [s1.i1] L “Launch para”\n- [s1.i2] V “Vendor selection finishes Friday”\n`;
    const plan = planExtract(parseSummary(summary), transcript);
    assert.equal(plan.ok, true, `${notice}: ${JSON.stringify(plan.problems)}`);
  }
  const prose = planExtract(parseSummary("## [s1] A\n- [s1.i1] Share notes from the meeting only with Bob “Launch para”\n"), "Launch para.");
  assert.equal(prose.ok, true, "a phrase in the middle of a sentence is prose");
});

const SECRET = "The launch is in May.\n\nThe budget is final. The secret figure is zebra95.\n\nBob may leave.";
const inline = ({ title = "Money", above = "Selection: Meeting only\n", item = "The figure “secret figure”", shares = "" }): string =>
  `## [s1] Launch\n- [s1.i1] Launch in May “launch is in May”\n${shares}\n## [s2] ${title}\n${above}- [s2.i1] ${item}\n`;
const lean = ({ title = "Money", selection = "Meeting only", entry = "[s2.i1] “secret figure”", shares = false, readable = "The figure" }): string => [
  "## Launch [s1]", "- Launch in May [s1.i1]", ...(shares ? ["- The budget is final [s1.i2]"] : []), "", `## ${title} [s2]`, `- ${readable} [s2.i1]`, "",
  "<details>", "<summary>For the brain</summary>", "[s1] Selection: Use in brain", "[s1.i1] “launch is in May”", ...(shares ? ["[s1.i2] “budget is final”"] : []), `[s2] Selection: ${selection}`, entry, "</details>", "",
].join("\n");
const planOf = (minutes: string) => planExtract(readSummary(minutes), SECRET);
const copiedOf = (minutes: string): number[] => {
  const plan = planOf(minutes);
  assert.equal(plan.ok, true, `${minutes}\n${JSON.stringify(plan.problems)}`);
  return plan.copied.map((entry) => entry.n);
};
function stopsWith(minutes: string, ...says: string[]): void {
  const plan = planOf(minutes);
  assert.equal(plan.ok, false, minutes);
  assert.ok(plan.problems.some((problem) => says.every((words) => problem.reason.includes(words))), `${says.join(" and ")} in ${JSON.stringify(plan.problems)}`);
}

test("an excluded item with a quotation mark that can't be read stops the input, even when an included item cites its paragraph", () => {
  for (const lost of ["‘secret figure’", "'secret figure'", "and 'secret figure'", "“secret figure", "secret figure”", "<<secret figure>>", "“the \"secret\" figure”", "\"the \"secret\" figure\""]) {
    for (const read of ["“Bob may leave”", "\"Bob may leave\""]) for (const quotes of [`${read} ${lost}`, ...(lost.startsWith("and") ? [] : [`${lost} ${read}`])]) {
      stopsWith(inline({ item: `The figure ${quotes}`, shares: "- [s1.i2] The budget is final “budget is final”\n" }));
      stopsWith(lean({ entry: `[s2.i1] ${quotes}`, shares: true }));
      stopsWith(lean({ selection: "Use in brain", entry: `Meeting only: [s2.i1] ${quotes}`, shares: true }));
    }
  }
  stopsWith(lean({ entry: "[s2.i1] “Bob may leave” ‘secret figure’" }), "[s2.i1] “Bob may leave” ‘secret figure’", "write each of its quotes as \"…\"");
});

test("ordinary quotes, and any mark on an item that isn't excluded, are read as before", () => {
  for (const quote of ["“secret figure”", "\"secret figure\"", "“secret figure\"", "“secret figure” “figure is zebra95”"]) {
    assert.deepEqual(copiedOf(inline({ item: `The figure ${quote}` })), [1], quote);
    assert.deepEqual(copiedOf(lean({ entry: `[s2.i1] ${quote}` })), [1], quote);
  }
  assert.deepEqual(copiedOf(inline({ item: "Ana's 'big' figure “secret figure”" })), [1], "an apostrophe and a word in single quotation marks are text");
  for (const item of ["The 5\" pipe “secret figure”", "The 'big' figure “secret figure”"]) assert.deepEqual(copiedOf(inline({ above: "", item })), [1, 2], item);
});

test("a control in quotation marks stops the input on an item and on a title, and says what to write", () => {
  for (const [open, close] of [["\"", "\""], ["“", "”"], ["«", "»"], ["'", "'"], ["‘", "’"], ["`", "`"]] as const) for (const words of ["Meeting only", "meeting only", "Meeting-only", "Meetng only", "Meeting only:", "Use in brain"]) {
    const quoted = `${open}${words}${close}`;
    for (const item of [`${quoted}: The figure “secret figure”`, `${quoted} The figure “secret figure”`, `The figure “secret figure” ${quoted}`]) stopsWith(inline({ above: "", item }), "[s2.i1]", "write [s2.i1] Meeting only: …");
    for (const entry of [`${quoted}: [s2.i1] “secret figure”`, `[s2.i1] ${quoted}: “secret figure”`, `[s2.i1] “secret figure” ${quoted}`]) stopsWith(lean({ selection: "Use in brain", entry }), "[s2.i1]", "write Meeting only: [s2.i1] \"…\"");
    stopsWith(lean({ selection: "Use in brain", readable: `The figure ${quoted}` }), "For the brain toggle");
    for (const title of [`Money ${quoted}`, `${quoted} Money`, quoted]) {
      stopsWith(inline({ above: "", title }), title, "write Selection: Meeting only on the line under it");
      stopsWith(lean({ selection: "Use in brain", title }), title, "write [s2] Selection: Meeting only in the For the brain toggle");
    }
  }
});

test("a control in quotation marks is seen after another mark on the line", () => {
  stopsWith(inline({ above: "", item: "The 5\" pipe \"Meeting only\" “secret figure”" }), "write [s2.i1] Meeting only: …");
  stopsWith(inline({ above: "", item: "The figure “secret figure” «Meeting only" }), "write [s2.i1] Meeting only: …");
});

test("a control in quotation marks is read on a Selection line, and its words inside a longer quote or sentence are text", () => {
  for (const value of ["\"Meeting only\"", "“Meeting only”", "«Meeting only»"]) {
    assert.deepEqual(copiedOf(inline({ above: `Selection: ${value}\n` })), [1], value);
    assert.deepEqual(copiedOf(lean({ selection: value })), [1], value);
  }
  assert.deepEqual(copiedOf(inline({ above: "Selection: \"Use in brain\"\n" })), [1, 2]);
  for (const text of ["The meeting only lasted an hour", "Ana said \"the meeting only lasted an hour\" and left", "The team's meeting only covered prices"]) {
    assert.deepEqual(copiedOf(inline({ above: "", item: `${text} “secret figure”` })), [1, 2], text);
    assert.deepEqual(copiedOf(inline({ above: "", title: text })), [1, 2], text);
    assert.deepEqual(copiedOf(lean({ selection: "Use in brain", title: text, readable: text })), [1, 2], text);
  }
  const notice = "All subjects included unless marked \"Meeting only\". Set Ready to confirm.";
  assert.deepEqual(copiedOf(`${notice}\n\n${inline({ above: "" })}`), [1, 2], "the notice is no control, its words in quotation marks included");
});
