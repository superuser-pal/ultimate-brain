#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { BLIND } from "./blind-study.mjs";
import { CASES } from "./cases.mjs";
import { FAMILY, MEMORIES, RULES } from "./families.mjs";
import { auditCase, englishSet, GATES, scoreCase, searcher, tally } from "./lib.mjs";
import { SYNONYMS } from "./synonyms.mjs";

const product = join(dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const out = args[0];
if (!out || out.startsWith("--")) {
  console.error("usage: score.mjs <out-dir> [--checkout <folder>] [--dev] [--fails] [--strict]");
  process.exit(2);
}
const checkout = args.includes("--checkout") ? args[args.indexOf("--checkout") + 1] : product;
const devOnly = args.includes("--dev");
const newBlindAt = new URL("./blind-new.mjs", import.meta.url);
const newBlind = existsSync(newBlindAt) ? (await import(newBlindAt.href)).BLIND : [];

const { load, search, notesOf } = await searcher(checkout);
const ids = JSON.parse(readFileSync(join(out, "es/ids.json"), "utf8"));
const { callers } = englishSet();
const brains = { es: await notesOf(join(out, "es/brain")), mixed: await notesOf(join(out, "mixed/brain")), en: await notesOf(join(out, "en/brain")) };
const byId = new Map(brains.es.map((note) => [note.id, note]));
const problems = [...CASES, ...FAMILY, ...SYNONYMS, ...BLIND, ...newBlind].flatMap((c) => auditCase(c, byId, ids));
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(2);
}

const rows = [];
const run = (set, cases, notes, group, question = (c) => c.question) => {
  for (const c of cases) rows.push({ set, group: group(c), split: c.split ?? "-", id: c.id, question: question(c), ...scoreCase(c, search(notes, question(c), callers[c.caller]), ids) });
};
const kind = (c) => c.kind;
const style = (c) => c.style;
run("mirrored, Spanish brain", CASES, brains.es, kind);
run("mirrored, mixed brain", CASES, brains.mixed, kind);
run("mirrored, English brain", CASES, brains.en, kind);
run("kinds of work", FAMILY, brains.es, style);
run("distant synonyms", SYNONYMS, brains.es, style);
run("distant synonyms, second try alone", SYNONYMS, brains.es, style, (c) => c.again);
const at = (set) => rows.filter((row) => row.set === set);
const second = at("distant synonyms, second try alone");
rows.push(...at("distant synonyms").map((row, i) => ({ ...row, set: "distant synonyms, first or second try", ok: row.ok || second[i].ok, rank: row.rank ?? second[i].rank })));
if (!devOnly) for (const [name, cases] of [["study's blind set", BLIND], ["new blind set", newBlind]]) {
  run(`${name}, Spanish brain`, cases, brains.es, style);
  run(`${name}, mixed brain`, cases, brains.mixed, style);
}

const original = await notesOf(join(out, "es/original"));
for (const { q, kind: group, answer } of JSON.parse(readFileSync(join(out, "es/questions.json"), "utf8"))) {
  const place = search(original, q).candidates.slice(0, 10).findIndex(({ id }) => id === answer) + 1;
  rows.push({ set: "originals, Spanish", group, split: "-", id: "original", question: q, ok: place > 0, rank: place || null });
}

const recall = await load("recall.ts");
const { requireSuppressions } = await load("suppressions.ts");
const memories = MEMORIES.map(({ id, text, by }) => ({
  id, type: "memory", path: `memories/${id}.md`, body: `${text}\n`, raw: `---\nid: ${id}\n---\n${text}\n`,
  attributes: { id, type: "memory", title: text, summary: text, scope: "general", confidence: "verified", lifecycle: "reviewed", updated: "2026-10-01", ...(by === undefined ? {} : { relations: [{ type: "superseded_by", target: by }] }) },
}));
const suppressions = requireSuppressions(join(out, "es/brain"));
for (const { id, question, answer, history } of RULES) {
  const { results } = recall.searchMemories(memories, suppressions, recall.NO_CALLER, question, 50, history === true);
  const place = (history ? results.filter((memory) => memory.superseded_by) : results).findIndex((memory) => memory.id === answer) + 1;
  rows.push({ set: "memories, recall --search (first three)", group: "rule", split: "-", id, question, ok: place > 0 && place <= 3, rank: place || null });
}

const shown = devOnly ? rows.filter(({ split }) => split !== "held") : rows;
console.log("| set | group | found | first | MRR |\n|---|---|---|---|---|");
const line = (set, group, of) => { const t = tally(of); console.log(`| ${set} | ${group} | ${t.found}/${t.of} | ${group === "clarify" ? "" : t.first} | ${group === "clarify" ? "" : t.mrr.toFixed(2)} |`); };
for (const set of new Set(shown.map((row) => row.set))) {
  const own = shown.filter((row) => row.set === set);
  const groups = [...new Set(own.map(({ group }) => group))];
  for (const group of groups) line(set, group, own.filter((row) => row.group === group));
  if (groups.length > 1) line(set, "**all**", own);
  if (!devOnly && own.some(({ split }) => split === "held")) for (const split of ["dev", "held"]) line(set, split, own.filter((row) => row.split === split));
}
if (args.includes("--fails")) for (const row of shown) if (!row.ok && row.split !== "held" && !row.set.includes("blind")) console.log(`MISS ${row.set} · ${row.id} · ${row.question}`);
if (!devOnly) for (const [group, need] of Object.entries(GATES)) {
  const { found, of } = tally(rows.filter((row) => row.set === "mirrored, Spanish brain" && row.group === group));
  console.log(`gate, ${group}: ${found}/${of}, at least ${need}: ${found >= need ? "met" : "NOT MET"}`);
  if (found < need && args.includes("--strict")) process.exitCode = 1;
}
