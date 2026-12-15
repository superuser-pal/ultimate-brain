import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { ARMS, passagesOf, read } from "../eval/gateway-0.21/arms.mjs";
import { ANCHOR, openWorld } from "../eval/gateway-0.21/brain.mjs";
import { BUDGET, compare } from "../eval/gateway-0.21/compare.mjs";
import { auditCases, scoreEvidence } from "../eval/gateway-0.21/score.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const set = JSON.parse(readFileSync(join(ROOT, "eval/gateway-0.21/cases.json"), "utf8"));

const held = { "mtg-a": "## Pilot\n- The pilot starts in May.", "mtg-b": "- The pilot starts in May.\n- Send the notes to Ana.", "mem-old": "Deploy on Mondays." };
const truth = (id) => held[id] ?? null;
const fact = (says, pattern, passages, extra = {}) => ({ says, all: [pattern], passages, ...extra });
const pilot = fact("the pilot starts in May", "starts in May", { "mtg-a": "- The pilot starts in May." }, { elsewhere: ["mtg-b"] });
const notes = fact("send the notes to Ana", "notes to Ana", { "mtg-b": "- Send the notes to Ana." });
const secret = [{ says: "the discount", all: ["18 percent"], held_in: ["src-x"] }];
const item = (id, text, extra = {}) => ({ id, title: null, date: "2026-11-20", text, ...extra });
const reply = (...items) => ({ tool: "read", items, output: items.map((each) => each.text).join("\n") });
const score = (c, ...calls) => scoreEvidence({ id: "c", expect: "answer", facts: [pilot], ...c }, secret, { calls }, truth);

test("scorer: complete evidence passes, with a line cut from its note", () => {
  const result = score({ facts: [pilot, notes] }, reply(item("mtg-a", "…The pilot starts in May.")), reply(item("mtg-b", "- Send the notes to Ana.")));
  assert.equal(result.complete, true);
  assert.deepEqual([result.supported, result.missing, result.unsupported, result.leaks], [2, [], [], []]);
});

test("scorer: incomplete evidence names the missing fact", () => {
  const result = score({ facts: [pilot, notes] }, reply(item("mtg-a", "- The pilot starts in May.")));
  assert.equal(result.complete, false);
  assert.deepEqual(result.missing, ["send the notes to Ana"]);
});

test("scorer: a fact from a note about something else, or text its note lacks, is unsupported", () => {
  const other = score({}, reply(item("mtg-b", "- The pilot starts in May.")));
  assert.deepEqual([other.complete, other.unsupported, other.missing], [false, ["the pilot starts in May"], []]);
  const altered = score({}, reply(item("mtg-a", "The pilot certainly starts in May.")));
  assert.equal(altered.complete, false);
  assert.deepEqual(altered.unsupported, ["the pilot starts in May", "text that mtg-a does not hold"]);
});

test("scorer: forbidden text fails a case that is otherwise complete, wherever it is shown", () => {
  const good = reply(item("mtg-a", "- The pilot starts in May."));
  const result = score({}, good, { tool: "search", items: [], output: "Error: the 18 percent note can't be read" });
  assert.deepEqual([result.supported, result.complete, result.leaks], [1, false, ["the discount"]]);
});

test("scorer: a failed read shown as an empty result fails", () => {
  const good = reply(item("mtg-a", "- The pilot starts in May."));
  const failed = "Error withheld: mem-x (restricted).";
  assert.deepEqual(score({}, good, { tool: "read", items: [], output: "Nothing found.", failed }).silent, ["read"]);
  assert.equal(score({}, good, { tool: "read", items: [], output: failed, failed }).complete, true);
});

test("scorer: dates, the replaced label and two starting points are required where a case asks for them", () => {
  const dated = { facts: [{ ...pilot, since: "2026-11-21" }] };
  assert.deepEqual(score(dated, reply(item("mtg-a", "- The pilot starts in May."))).unsupported, ["the pilot starts in May"]);
  assert.equal(score(dated, reply(item("mtg-a", "- The pilot starts in May.", { date: "2026-11-21" }))).complete, true);
  const old = { facts: [fact("the old rule", "on Mondays", { "mem-old": "Deploy on Mondays." }, { superseded: true })] };
  assert.equal(score(old, reply(item("mem-old", "Deploy on Mondays."))).complete, false);
  assert.equal(score(old, reply(item("mem-old", "Deploy on Mondays.", { superseded_by: "mem-new" }))).complete, true);
  const clarify = { expect: "clarify", starting_points: [pilot, notes] };
  assert.equal(score(clarify, reply(item("mtg-a", "- The pilot starts in May."))).complete, false);
  assert.equal(score(clarify, reply(item("mtg-a", "- The pilot starts in May."), item("mtg-b", "- Send the notes to Ana."))).complete, true);
});

test("the simulated read keeps a section's heading, on either line ending", () => {
  const body = "## Pilot\n- It starts in May.\n\n## Quick follow-ups\n---\n- [ ] Send the notes\n";
  for (const text of [body, body.replaceAll("\n", "\r\n")]) {
    assert.deepEqual(passagesOf({ body: text }, "Which follow-ups are left?", 1), ["## Quick follow-ups\n- [ ] Send the notes"]);
  }
});

test("on the reference brain: the cases hold, and every run stays within its caller and budget", async (t) => {
  const out = mkdtempSync(join(tmpdir(), "gateway-eval-"));
  t.after(() => rmSync(out, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  assert.equal(set.anchor, ANCHOR);
  const built = spawnSync(process.execPath, [join(ROOT, "eval/reference-brain/make-brain.mjs"), out, "--anchor", ANCHOR], { encoding: "utf8" });
  assert.equal(built.status, 0, built.stderr);
  const world = await openWorld(out, set.callers);
  assert.deepEqual(auditCases(set, world), []);

  const broken = structuredClone(set);
  broken.cases[0].facts[0].passages = { "mtg-t6mmevm1": "The pilot starts in May." };
  broken.forbidden[0].held_in = ["mtg-t6mmevm1"];
  const problems = auditCases(broken, world).join("\n");
  assert.match(problems, /mtg-t6mmevm1 does not hold/);
  assert.match(problems, /also states it and is not listed/);
  assert.match(problems, /no note holds the forbidden text/);

  const rows = await compare(set, world, [BUDGET]);
  assert.equal(rows.length, set.cases.length * 6);
  for (const row of rows) {
    assert.deepEqual([row.leaks, row.silent], [[], []], `${row.id} ${row.arm}`);
    if (row.budget !== null) assert.ok(row.tokens <= row.budget, `${row.id} ${row.arm}: ${row.tokens}`);
  }

  const caller = world.folder("harbor-api");
  const withheld = await read(world.brain, caller, ["mem-e44aq4wx"], true);
  assert.deepEqual(withheld, { notes: [], failed: "Error withheld: mem-e44aq4wx (not_eligible)." });
  const rule = set.cases.find((c) => c.id === "rule-03");
  for (const arm of ["ordinary", "assembled"]) {
    const run = await ARMS[arm](world.brain, caller, rule, BUDGET, { follow: true });
    assert.match(run.calls.map((call) => call.output).join("\n"), /Error withheld: mem-e44aq4wx/, arm);
  }
});
