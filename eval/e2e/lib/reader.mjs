import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const READER_FILE = "reader.json";
const RESULTS = /^(?:results|short-check)-[0-9a-f]{16}\.json$/;

export const forReader = (key, ask, read) => ({ name: `for a reader, ${key}: ${ask}`, ok: true, read, reader: { key, ask } });
export const placeOf = (agent, scenario, run) => `${agent}/${scenario}/run-${run}`;
export const countForReader = (runs) => runs.filter((run) => run.ok).flatMap((run) => run.checks ?? []).filter((one) => one.reader).length;
export const waiting = (verdict) => (verdict?.for_reader ? `, ${verdict.for_reader} for a reader` : "");
export const said = (answer, word) => new RegExp(`^${word}\\b`, "i").test(String(answer ?? ""));

const jsonAt = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };
export const answersIn = (out) => jsonAt(join(out, READER_FILE)) ?? {};

function recordIn(out) {
  const found = existsSync(out) ? readdirSync(out).filter((name) => RESULTS.test(name)) : [];
  if (found.length !== 1) throw new Error(`${out} holds ${found.length} results files; give the folder of one finished run`);
  return { out, answers: answersIn(out), results: jsonAt(join(out, found[0])) };
}

function itemsOf({ out, answers }, agent, scenario, verdict) {
  return (verdict.runs ?? []).filter((run) => run.ok).flatMap((run) => {
    const where = placeOf(agent, scenario, run.n);
    return (run.checks ?? []).filter((one) => one.reader).map((one) => ({ where, key: one.reader.key, ask: one.reader.ask, read: one.read, reply: join(out, where, "reply.md"), answer: answers[where]?.[one.reader.key] ?? null }));
  });
}

export function readItems([out, ...earlier]) {
  const latest = recordIn(out);
  const before = earlier.map(recordIn);
  return latest.results.scenarios.flatMap((s) => Object.entries(s.agents).flatMap(([agent, verdict]) => {
    if (!verdict.for_reader) return [];
    if (!verdict.carried_from) return itemsOf(latest, agent, s.id, verdict);
    const from = before.find(({ results }) => results.identity.package.hash === verdict.carried_from.hash && results.scenarios.some((was) => was.id === s.id && was.agents[agent]?.runs?.length));
    if (from) return itemsOf(from, agent, s.id, from.results.scenarios.find((was) => was.id === s.id).agents[agent]);
    return [{ where: `${agent}/${s.id}`, key: "carried", ask: `${verdict.for_reader} items of ${verdict.carried_from.version}`, read: `give that run's folder after ${out}`, reply: null, answer: null }];
  }));
}

export function renderItems(items) {
  const refused = items.filter((item) => said(item.answer, "no"));
  const open = items.filter((item) => !said(item.answer, "no") && !said(item.answer, "yes"));
  return [
    `${items.length} for a reader: ${items.length - refused.length - open.length} hold, ${refused.length} don't, ${open.length} not read.`,
    ...(refused.length ? ["", "Don't hold:", ...refused.map((item) => `- ${item.where}, ${item.key}: ${item.answer}`)] : []),
    ...(open.length ? ["", `Not read yet, answered with "yes" or "no: why" in ${READER_FILE}:`, ...open.map((item) => `- ${item.where}, ${item.key}: ${item.ask}${item.reply ? ` (${item.reply})` : ""}\n  ${item.read}`)] : []),
    "",
  ].join("\n");
}

function main(folders) {
  if (!folders.length) { console.error("usage: reader.mjs <the run's folder> [<an earlier candidate's folder> …]"); return 2; }
  const items = readItems(folders.map((folder) => resolve(folder)));
  console.log(renderItems(items));
  return items.every((item) => said(item.answer, "yes")) ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2));
