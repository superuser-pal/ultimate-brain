import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { BLIND } from "../eval/retrieval-0.24-es/blind-study.mjs";
import { CASES } from "../eval/retrieval-0.24-es/cases.mjs";
import { auditCase, englishSet, GATES, pairedRatios, scoreCase, searcher } from "../eval/retrieval-0.24-es/lib.mjs";
import { spanishBase, spanishLayer, translated } from "../eval/retrieval-0.24-es/make-brain.mjs";
import { SYNONYMS } from "../eval/retrieval-0.24-es/synonyms.mjs";

const EVAL = join(import.meta.dirname, "../eval/retrieval-0.24-es");

test("the Spanish cases mirror the English ones: same groups, split and callers", () => {
  const english = englishSet().cases.filter(({ kind }) => kind !== "unknown");
  assert.deepEqual(CASES.map(({ id, kind, split, caller }) => [id.slice(3), kind, split, caller]), english.map(({ id, kind, split, caller }) => [id.slice(3), kind, split, caller]));
  assert.equal(new Set([...CASES, ...SYNONYMS, ...BLIND].map(({ id }) => id)).size, 60 + 30 + 40);
  assert.equal(SYNONYMS.filter(({ split }) => split === "held").length, 10);
});

test("the generator stops when an English text it translates is gone", () => {
  assert.throws(() => translated("a budget", [["the deadline", "el plazo"]]), /no longer has: the deadline/);
  assert.doesNotMatch(spanishBase(), /The team reviewed the open tickets/);
  assert.doesNotMatch(spanishLayer("base.mjs"), /The team reviewed the open tickets/);
});

test("a case passes on one whole set in the first ten, or on two subjects", () => {
  const ids = { a: "1", b: "2", c: "3" };
  const found = (...list) => ({ candidates: list.map((id) => ({ id })), unresolved: null });
  assert.deepEqual(scoreCase({ sets: [["a", "b"], ["c"]] }, found("9", "3"), ids), { ok: true, rank: 2 });
  assert.equal(scoreCase({ sets: [["a", "b"]] }, found("1"), ids).ok, false);
  assert.equal(scoreCase({ sets: [["a"]] }, found(..."abcdefghij", "1"), ids).ok, false);
  const clarify = { kind: "clarify", subjects: [{ key: "a", evidence: ["a"] }, { key: "b", evidence: ["b"] }] };
  assert.equal(scoreCase(clarify, found("1", "2"), ids).ok, true);
  assert.equal(scoreCase(clarify, found("1"), ids).ok, false);
});

test("the audit names a note that lacks the fact", () => {
  assert.deepEqual(auditCase({ id: "x", sets: [["a"]], fact: "42" }, new Map([["1", { raw: "41" }]]), { a: "1" }), ["x: a does not hold /42/"]);
});

test("the paired ratios give their median and its interval, whatever the load of each pair", () => {
  const pairs = Array.from({ length: 60 }, (_, i) => ({ before: 100 * (1 + i), after: 110 * (1 + i) }));
  const even = pairedRatios(pairs);
  for (const value of [even.median, even.low, even.high]) assert.ok(Math.abs(value - 1.1) < 1e-9);
  const spread = pairedRatios(Array.from({ length: 101 }, (_, i) => ({ before: 100, after: 50 + i })));
  assert.equal(spread.median, 1);
  assert.deepEqual([spread.low, spread.high], [0.9, 1.11]);
});

test("the gate: at least 18 of 20 facts and 18 of 20 paraphrases (retrieval.md §6.3)", { timeout: 300_000 }, async () => {
  const out = await mkdtemp(join(tmpdir(), "spanish-retrieval-"));
  try {
    execFileSync("node", [join(EVAL, "make-brain.mjs"), out, "--gate"], { stdio: ["ignore", "ignore", "pipe"] });
    const { search, notesOf } = await searcher(join(import.meta.dirname, ".."));
    const notes = await notesOf(join(out, "es/brain"));
    const ids = JSON.parse(await readFile(join(out, "es/ids.json"), "utf8"));
    const byId = new Map(notes.map((note) => [note.id, note]));
    assert.deepEqual([...CASES, ...SYNONYMS, ...BLIND].flatMap((c) => auditCase(c, byId, ids)), []);
    const { callers } = englishSet();
    for (const [kind, need] of Object.entries(GATES)) {
      const missed = CASES.filter((c) => c.kind === kind).filter((c) => !scoreCase(c, search(notes, c.question, callers[c.caller]), ids).ok).map(({ id }) => id);
      assert.ok(20 - missed.length >= need, `${kind}: missed ${missed.join(", ")}`);
    }
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});
