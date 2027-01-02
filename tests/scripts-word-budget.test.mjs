import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";

import { BASELINE, BLOCK_CAP, baselineOf, capProblem, measure, problems, readBaseline } from "../scripts/word-budget.mjs";

const source = resolve(import.meta.dirname, "..");
const RULES = "templates/brain/AGENTS.md";
const ASK = ".agents/skills/ask/SKILL.md";

const FILES = {
  [RULES]: [
    "<!-- ultimate-brain:rules:start v1 -->",
    "# Brain",
    "",
    "## Operations",
    "",
    "| The user wants to… | Skill |",
    "|---|---|",
    "| ask a question | `ask` |",
    "| ask for a report | `ask` (say `report only`) |",
    "| tidy up | `tidy`; never alone |",
    "",
    "## How to work",
    "",
    "| Not an operation | `missing` |",
    "<!-- ultimate-brain:rules:end -->",
    "The user's own words are not counted.",
    "",
  ].join("\n"),
  [ASK]: "one two\nthree\n",
  ".agents/skills/ask/references/more.md": "four five\n",
  ".agents/skills/ask/references/deep/most.md": "six\n",
  ".agents/skills/tidy/SKILL.md": "one\n\ntwo\n",
};

function fixture(t, edit = (text) => text) {
  const root = mkdtempSync(join(tmpdir(), "ultimate-brain-word-budget-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "scripts"));
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), edit(text));
  }
  return root;
}

function run(root, ...args) {
  return spawnSync(process.execPath, [join(source, "scripts/word-budget.mjs"), ...args], { encoding: "utf8", env: { ...process.env, UB_ROOT: root } });
}

test("no operation loads more words than its baseline", () => {
  assert.deepEqual(problems(readBaseline(source), measure(source)), []);
});

test("each row counts its skill's main file, with the references beside it", (t) => {
  assert.deepEqual(measure(fixture(t)).operations, [
    { operation: "ask a question", skill: "ask", words: 3, references: 3 },
    { operation: "ask for a report", skill: "ask", words: 3, references: 3 },
    { operation: "tidy up", skill: "tidy", words: 2, references: 0 },
  ]);
});

test("the check passes at the baseline and below it, and fails one word over in a skill", (t) => {
  const root = fixture(t);
  const baseline = baselineOf(measure(root));
  assert.deepEqual(problems(baseline, measure(root)), []);
  appendFileSync(join(root, ASK), "over\n");
  const found = problems(baseline, measure(root));
  assert.equal(found.length, 2);
  assert.match(found[0], /"ask a question" \(ask\): 4 words, baseline 3/);
  assert.match(found[1], /"ask for a report" \(ask\): 4 words, baseline 3/);
  writeFileSync(join(root, ASK), "one\n");
  assert.deepEqual(problems(baseline, measure(root)), []);
});

test("the check fails one word over in the rules block, and not for the user's text or a reference", (t) => {
  const root = fixture(t);
  const baseline = baselineOf(measure(root));
  appendFileSync(join(root, RULES), "more of the user's words\n");
  appendFileSync(join(root, ".agents/skills/ask/references/more.md"), "longer\n");
  assert.deepEqual(problems(baseline, measure(root)), []);
  writeFileSync(join(root, RULES), FILES[RULES].replace("# Brain", "# Brain over"));
  const found = problems(baseline, measure(root));
  assert.equal(found.length, 1);
  assert.match(found[0], new RegExp(`the rules block: ${baseline.block + 1} words, baseline ${baseline.block}:`));
});

test("the cap is the length of the eleven-rule block (0196 §4)", () => {
  assert.equal(measure(source).block, BLOCK_CAP);
  assert.equal(capProblem(BLOCK_CAP), null);
  assert.match(capProblem(BLOCK_CAP + 1), /over its cap/);
});

test("a row that the baseline lacks fails", (t) => {
  const root = fixture(t);
  const baseline = baselineOf(measure(root));
  baseline.operations.pop();
  const found = problems(baseline, measure(root));
  assert.equal(found.length, 1);
  assert.match(found[0], /"tidy up" \(tidy\) is not in /);
});

test("a row naming a skill the snapshot lacks, or none, fails, and so does a missing table", (t) => {
  const root = fixture(t);
  writeFileSync(join(root, RULES), FILES[RULES].replace("`tidy`", "`gone`"));
  assert.throws(() => measure(root), /"tidy up" names gone, which \.agents\/skills\/ lacks/);
  writeFileSync(join(root, RULES), FILES[RULES].replace("`tidy`", "tidy"));
  assert.throws(() => measure(root), /"tidy up" names no skill/);
  writeFileSync(join(root, RULES), FILES[RULES].replace("## Operations", "## Other"));
  assert.throws(() => measure(root), /no Operations table/);
});

test("Windows line endings give the same numbers", (t) => {
  assert.deepEqual(measure(fixture(t, (text) => text.replaceAll("\n", "\r\n"))), measure(fixture(t)));
});

test("update writes the raised numbers and table prints them", (t) => {
  const root = fixture(t);
  assert.equal(run(root, "update").status, 0);
  appendFileSync(join(root, ASK), "over\n");
  assert.equal(problems(readBaseline(root), measure(root)).length, 2);
  assert.equal(run(root, "update").status, 0);
  assert.deepEqual(problems(readBaseline(root), measure(root)), []);
  assert.match(run(root, "table").stdout, /^\| ask a question \| \d+ \| ask: 4 \| 3 \|$/m);
  const written = readFileSync(join(root, BASELINE), "utf8");
  writeFileSync(join(root, RULES), FILES[RULES].replace("`tidy`", "`gone`"));
  assert.equal(run(root, "update").status, 1);
  assert.equal(readFileSync(join(root, BASELINE), "utf8"), written);
});
