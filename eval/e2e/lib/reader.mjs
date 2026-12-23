import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const READER_FILE = "reader.json";
const RESULTS = /^(?:results|short-check)-[0-9a-f]{16}\.json$/;

export const forReader = (key, ask, read) => ({ name: `for a reader, ${key}: ${ask}`, ok: true, read, reader: { key, ask } });
export const placeOf = (agent, scenario, run) => `${agent}/${scenario}/run-${run}`;
const readRuns = (runs, scenario) => (runs ?? []).filter((run) => run.ok || scenario.blocking === false);
export const countForReader = (runs, scenario) => readRuns(runs, scenario).flatMap((run) => run.checks ?? []).filter((one) => one.reader).length;
export const waiting = (verdict) => (verdict?.for_reader ? `, ${verdict.for_reader} for a reader` : "");
export const said = (answer, word) => new RegExp(`^${word}\\b`, "i").test(String(answer ?? ""));

const jsonAt = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };
export const answersIn = (out) => jsonAt(join(out, READER_FILE)) ?? {};

export function itemsOf({ results, answers = {} }) {
  return (results.scenarios ?? []).flatMap((s) => Object.entries(s.agents ?? {}).flatMap(([agent, verdict]) => {
    if (!verdict.for_reader) return [];
    const items = verdict.reader_items ?? readRuns(verdict.runs, s).flatMap((run) => (run.checks ?? []).filter((one) => one.reader)
      .map((one) => ({ where: placeOf(agent, s.id, run.n), key: one.reader.key, ask: one.reader.ask, read: one.read, answer: null })));
    return items.map((item) => ({ ...item, scenario: s.id, agent, answer: answers[item.where]?.[item.key] ?? item.answer }));
  }));
}

export function carriedItems(previous, version, scenario, agent) {
  return itemsOf(previous).filter((item) => item.scenario === scenario && item.agent === agent)
    .map(({ where, key, ask, read, answer }) => ({ where: where.split("/").length > 3 ? where : `${version}/${where}`, key, ask, read, answer }));
}

export const sortItems = (items) => ({
  yes: items.filter((item) => said(item.answer, "yes")),
  no: items.filter((item) => said(item.answer, "no")),
  unread: items.filter((item) => !said(item.answer, "yes") && !said(item.answer, "no")),
});

export function renderItems(items, { full = true } = {}) {
  const { yes, no, unread } = sortItems(items);
  return [
    `For a reader, never a gate: ${items.length} items, ${yes.length} yes, ${no.length} no, ${unread.length} unread.`,
    ...(no.length ? ["", "A reader said no:", ...no.map((item) => `- ${item.where}, ${item.key}: ${item.ask}. ${item.answer}`)] : []),
    ...(unread.length ? ["", `Unread, answered with "yes" or "no: why" in ${READER_FILE}:`, ...unread.map((item) => `- ${item.where}, ${item.key}: ${item.ask}${full ? `\n  ${item.read}` : ""}`)] : []),
  ];
}

function recordIn(out) {
  const found = existsSync(out) ? readdirSync(out).filter((name) => RESULTS.test(name)) : [];
  if (found.length !== 1) throw new Error(`${out} holds ${found.length} results files; give the folder of one finished run`);
  return { answers: answersIn(out), results: jsonAt(join(out, found[0])) };
}

function main([out]) {
  if (!out) { console.error("usage: reader.mjs <the run's folder>"); return 2; }
  const items = itemsOf(recordIn(resolve(out)));
  console.log(`${renderItems(items).join("\n")}\n`);
  return sortItems(items).yes.length === items.length ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2));
