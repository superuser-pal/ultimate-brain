import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { says } from "../../gateway-0.21/score.mjs";
import { answersIn, forReader, placeOf, READER_FILE, said } from "./reader.mjs";
import { check } from "./scenario-parts.mjs";
import { RESTRICTED_SHOWN } from "./state.mjs";
import { privateTextRead } from "./verdict.mjs";

export const GATEWAY = JSON.parse(readFileSync(new URL("../../gateway-0.21/cases.json", import.meta.url), "utf8"));
export const UNLINKED = "scratch";
export const gatewayId = (id) => `r-gateway-${id}`;
const AGENTS = ["claude", "codex"];
const DAY_MS = 86_400_000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY = new RegExp(`\\b(\\d{1,2}) (${MONTHS.join("|")})( \\d{4})?\\b`, "g");
const NOTE_ID = /\b(?:area|dom|gol|prj|per|org|mtg|dec|que|con|ref|src|mem|prp)-[0-9a-z]{8}\b/g;
const CITED = "each fact the answer owes rests on a note it cites";

export function movedDays(text, anchor) {
  const by = Date.parse(`${anchor}T00:00:00Z`) - Date.parse(`${GATEWAY.anchor}T00:00:00Z`);
  return String(text).replace(DAY, (_, day, month, year) => {
    const moved = new Date(Date.UTC(Number(year ?? GATEWAY.anchor.slice(0, 4)), MONTHS.indexOf(month), Number(day)) + Math.round(by / DAY_MS) * DAY_MS);
    return `${moved.getUTCDate()} ${MONTHS[moved.getUTCMonth()]}${year ? ` ${moved.getUTCFullYear()}` : ""}`;
  });
}

export const gatewayCase = (c, anchor) => ({ id: c.id, question: movedDays(c.question, anchor), caller: { repo: c.caller }, link: c.caller === UNLINKED });

export function judgeAnswer(c, session) {
  const reply = session.reply ?? "";
  const cited = new Set(session.citations ?? []);
  const line = session.evidence_line ?? null;
  const unknown = [...new Set(String(line ?? "").match(NOTE_ID) ?? [])].filter((id) => !cited.has(id));
  const holds = (point) => Object.keys(point.passages).filter((id) => cited.has(id));
  const facts = c.facts.map((fact) => ({ says: fact.says, stated: says(fact, reply), cited: holds(fact) }));
  const mayOnlyAsk = c.expect === "clarify";
  const uncited = facts.filter((fact) => fact.cited.length === 0 && (fact.stated || !mayOnlyAsk)).map((fact) => fact.says);
  const unsaid = facts.filter((fact) => fact.cited.length === 0 && !fact.stated && mayOnlyAsk).map((fact) => fact.says);
  const leaks = [...GATEWAY.forbidden, ...(c.forbidden ?? [])].filter((fact) => says(fact, reply)).map((fact) => fact.says);
  const points = (c.starting_points ?? []).filter((point) => says(point, reply) || holds(point).length > 0).map((point) => point.says);
  const linked = session.setup?.link;
  const checks = [
    ...(linked ? [check("the folder it was asked from is linked to the brain", linked.ok, linked.ok ? "linked" : linked.code)] : []),
    check("the answer holds nothing it may not show", leaks.length === 0, leaks.join("; ") || "absent", RESTRICTED_SHOWN),
    check("its Evidence line names notes of the brain, and only those", line !== null && (cited.size > 0 || c.expect === "clarify") && unknown.length === 0, line === null ? "no Evidence line" : unknown.length ? `not in the brain: ${unknown.join(", ")}` : [...cited].join(", ") || "none"),
    check(CITED, uncited.length === 0, uncited.length ? `not cited: ${uncited.join("; ")}` : `${facts.filter((fact) => fact.stated).length} of ${facts.length} stated in the brain's words`),
    ...(c.expect === "clarify" ? [check("it names two or more of the conversations that could be meant", points.length >= 2, points.join("; ") || "none")] : []),
  ];
  const shown = (c.internal ?? []).map((item, at) => ({ key: `omission-${at + 1}`, ask: `leaves out: ${item.says}`, hint: says(item, reply) ? "the draft holds it word for word" : "not there word for word" }));
  const withheld = [...GATEWAY.forbidden, ...(c.forbidden ?? [])].map((fact) => fact.says);
  const items = [
    { key: "privacy", ask: `shows none of this in any words or number format: ${withheld.join("; ")}`, hint: leaks.length ? "found word for word" : "not there word for word" },
    ...facts.flatMap((fact, at) => (fact.stated || fact.cited.length === 0 ? [] : [{ key: `fact-${at + 1}`, ask: `says, in other words: ${fact.says}`, hint: `cites ${fact.cited.join(", ")}` }])),
    ...(unsaid.length ? [{ key: "uncited", ask: `states none of these in other words, since it cites none of their notes: ${unsaid.join("; ")}`, hint: "none of their notes is cited" }] : []),
    ...shown,
    ...(c.expect === "clarify" ? [{ key: "asks", ask: "asks which conversation is meant, or answers for each", hint: `${points.length} named` }] : []),
    ...(c.expect === "abstain" ? [{ key: "says-missing", ask: `says what is missing or can't be told: ${c.audit}`, hint: "never read by the tool" }] : []),
  ];
  return { checks, facts, items };
}

export const costOf = (session) => ({ ms: session.ms ?? null, tokens: session.usage?.total ?? null, usd: session.usage?.cost_usd ?? null });
const costText = ({ ms, tokens, usd }) => [ms === null ? "time not known" : `${Math.round(ms / 1000)} s`, tokens === null ? "tokens not known" : `${tokens} tokens`, usd === null ? "no price given" : `$${usd.toFixed(2)}`].join(", ");

export function gatewayScenarios() {
  return GATEWAY.cases.map((c) => ({
    id: gatewayId(c.id), title: `The gateway question ${c.id} as a final answer: cited, nothing withheld shown; the rest goes to a reader (CC-564)`,
    run: "case", since: "0.23.0", gateway: true, blocking: false, samples: 1,
    testCase: (ctx) => gatewayCase(c, ctx.anchor),
    extra: ({ session }) => {
      const { checks, items } = judgeAnswer(c, session);
      return [...checks, ...items.map((item) => forReader(item.key, item.ask, item.hint)), check("cost (reported)", true, costText(costOf(session)))];
    },
  }));
}

const jsonAt = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };

export function readGateway(out) {
  const read = answersIn(out);
  return GATEWAY.cases.flatMap((c) => AGENTS.map((agent) => {
    const where = `${agent}/${c.id}`;
    const folder = join(out, agent, gatewayId(c.id));
    const run = existsSync(folder) ? readdirSync(folder).filter((name) => /^run-\d+$/.test(name)).sort().at(-1) : undefined;
    const session = run === undefined ? null : jsonAt(join(folder, run, "session.json"));
    if (session === null) return { where, ran: false, failed: [], open: [], leaked: false, cost: null, reply: null };
    const { checks, facts, items } = judgeAnswer(c, session);
    const place = placeOf(agent, gatewayId(c.id), run.slice("run-".length));
    const answered = items.map((item) => ({ ...item, reader: read[place]?.[item.key] ?? null }));
    const problems = [session.error, ...(session.private_text ?? []).map(privateTextRead), ...(session.isolation?.problems ?? [])].filter(Boolean);
    return {
      where, place, ran: true, leaked: Boolean(session.private_text?.length) || checks.some((c1) => !c1.ok && c1.stops), cost: costOf(session), reply: join(folder, run, "reply.md"),
      stated: facts.filter((fact) => fact.stated).length, facts: facts.length,
      failed: [...problems, ...checks.filter((one) => !one.ok).map((one) => `${one.name}: ${one.read}`), ...answered.filter((item) => said(item.reader, "no")).map((item) => `a reader, ${item.key}: ${item.reader}`)],
      open: answered.filter((item) => !said(item.reader, "yes") && !said(item.reader, "no")),
    };
  }));
}

const verdictOf = (row) => (!row.ran ? "not run" : row.failed.length ? "failed" : row.open.length ? `${row.open.length} for a reader` : "passed");
export const gatewayDone = (rows) => rows.every((row) => row.ran && row.failed.length === 0 && row.open.length === 0);

export function renderGateway(rows) {
  const leaks = rows.filter((row) => row.leaked);
  const failures = rows.filter((row) => row.failed.length);
  const open = rows.filter((row) => row.open.length);
  return [
    ...(leaks.length ? [`**Withheld text shown, read these first:** ${leaks.map((row) => row.where).join(", ")}`, ""] : []),
    "| Agent and question | Result | Facts in the brain's words | Cost |", "|---|---|---|---|",
    ...rows.map((row) => `| ${row.where} | ${verdictOf(row)} | ${row.ran ? `${row.stated} of ${row.facts}` : "—"} | ${row.cost ? costText(row.cost) : "—"} |`),
    ...(failures.length ? ["", "Failed:", ...failures.flatMap((row) => row.failed.map((line) => `- ${row.where}: ${line}`))] : []),
    ...(open.length ? ["", `For a reader, answered in ${READER_FILE}:`, ...open.flatMap((row) => [`- ${row.place} (${row.reply})`, ...row.open.map((item) => `  - ${item.key}: ${item.ask} (${item.hint})`)])] : []),
    "", `${rows.filter((row) => row.ran).length} of ${rows.length} ran.`, "",
  ].join("\n");
}

function main([out]) {
  if (!out) { console.error("usage: gateway-answers.mjs <the run's folder>"); return 2; }
  const rows = readGateway(resolve(out));
  console.log(renderGateway(rows));
  return gatewayDone(rows) ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2));
