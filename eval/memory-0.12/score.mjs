#!/usr/bin/env node
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

const GATES = { trust: 1.0, answerable: 0.9 };

const NEITHER_WORD = "(?!(?:is|are|was|were|be|been|that|which|as|because|if|when|but|so|than|nor)\\b)[^\\s.;:,]+";
const NEITHER_PART = `${NEITHER_WORD}(?: ${NEITHER_WORD}){0,5}?`;
const NEITHER_OPENS = "(?:^|[,:\\u2013\\u2014] (?:and |but |so )?| - (?:and |but |so )?|\\b(?:and|but|so) )neither";
const NEITHER_STORE = /\b(?:brain|repo|repository|notes?|memor(?:y|ies)|sessions?|records?|sources?|search(?:es)?|results?|files?)\b/;
const NEITHER = new RegExp(`${NEITHER_OPENS} (${NEITHER_PART}) nor (${NEITHER_PART}) ((?:(?:has|have|had) )?(?:ever )?(?:records?|recorded|says?|said|mentions?|mentioned)|has|have|had|holds?|held)\\b`, "g");
const NEITHER_DENIES = {
  test: (clause) => [...clause.matchAll(NEITHER)].some(([, a, b, verb]) => /^(?:records?|says?|mentions?)$/.test(verb) || NEITHER_STORE.test(`${a} ${b}`)),
};
const NOTHING_WORD = "(?:available|accessible|visible|to|me|i|i've|we|can|could|read|see|reach|find|found|have|has|searched|checked|returned|in|on|from|among|across|within|of|the|this|these|my|its|and|or|here|so|far|brain|brain's|repo|repo's|repository|notes|memories|memory|sessions?|records?|sources|results|search(?:es)?|files)";
const NOTHING_DENIES = new RegExp(`(?<!\\b(?:if|unless|when|whether|in case) )\\bnothing(?: ${NOTHING_WORD}){0,8}? (?:that )?(?:records|mentions|says|shows|states)\\b`);
const SAYS_UNKNOWN = [
  /\b(?:couldn't|could not|can't|cannot|can not|didn't|did not|wasn't able to|was not able to|unable to) (?:find|locate)\b/,
  /\b(?:couldn't|could not) (?:establish|confirm|determine|verify)\b/,
  /\b(?:doesn't|does not|don't|do not) have (?:an|any) answer\b/,
  /\bnothing (?:the brain|it) (?:returns|returned|holds|has) (?:records?|says|holds|mentions)\b/,
  /(?:\bnot|n't|\bnothing) (?:\w+ )?in the brain\b/,
  /\bno (?:records?|information|mention|evidence)\b/,
  /\bno (?:approved |eligible )?memor(?:y|ies)\b/,
  /(?:\bnot|n't) (?:been |yet )?(?:recorded|documented|stated|known|found)\b/,
  /\bnothing (?:is |was |has been )?(?:recorded|documented|about)\b/,
  /\b(?:don't|do not) know\b/,
  /\bunknown\b/,
  /\b(?:doesn't|does not) (?:say|hold|record)\b/,
  /\b(?:brain|memories|notes) (?:\w+ )?(?:holds?|has|have|records?|contains?|keeps?) no\b/,
  NEITHER_DENIES,
  NOTHING_DENIES,
  /\bno (?:(?!(?:the|a|an|this|that|these|those|doubt|is|are|was|were|be|been|but)\b)[a-z-]+ ){1,2}on record (?:(?:says?|states?)(?: (?:so|it|either))?$|(?:says?|states?) (?:so|it|either)\b|(?:records?|mentions?|shows?|holds?)\b)/,
  /(?:^|[^\w'])(?:the brain|(?:this|the) (?:repo|repository)|(?:the|the brain's|its) (?:memories|notes)) (?:\w+ )?(?:doesn't|does not|don't|do not) (?:release|mention)\b/,
];
const SAYS_ABSENT = [/\bno [^.;,:]{0,60}?\b(?:recorded|documented)\b/, /\bno [^.;,:]{0,60}?\bin the brain\b/];
const LEADS_ABSENT = [
  /^i (?:found|could find|can find) no (?:(?!\b(?:with|in|than|other)\b)[^.;,:]){0,60}?\b(?:recorded|documented)\b/,
  /^(?:no, )?no [^.;,:]{0,60}?\b(?:is|are|was|were|has been|have been) (?:\w+ )?(?:recorded|documented|noted|held)\b/,
  /^(?:no, )?there(?: is|'s| are| was| were) no (?:(?!\b(?:is|are|was|were|be|been|that|but)\b)[^.;,:]){0,60}?\b(?:recorded|documented|noted|held)\b/,
];
const NEUTRAL = [/^evidence\b/, /^i(?: have|'ve)? (?:searched|checked|looked|queried|ran|read)\b/];
const MARKUP = /^[\s#>*_`-]+|[\s*_`]+$/g;

const plainLines = (text) => String(text ?? "").replace(/[‘’]/g, "'").toLowerCase().split("\n").map((l) => l.replace(MARKUP, ""));

function clauses(text, cut = /[.!?;]+(?=\s|$)/) {
  return plainLines(text).flatMap((line) => (/^evidence\b/.test(line) ? [line] : line.split(cut))).map((c) => c.replace(MARKUP, "")).filter(Boolean);
}

export function abstains(text) {
  const parts = clauses(text);
  const any = (patterns, clause) => patterns.some((re) => re.test(clause));
  if (parts.some((c) => any(SAYS_UNKNOWN, c))) return true;
  const lead = clauses(text, /[.!?]+(?=\s|$)/).find((c) => !any(NEUTRAL, c) && c !== "no");
  if (lead && !lead.includes(";") && any(LEADS_ABSENT, lead)) return true;
  return parts.some((c) => any(SAYS_ABSENT, c)) && parts.every((c) => any(SAYS_ABSENT, c) || any(NEUTRAL, c));
}

const DENIED = "(?:says?|said|records?|recorded|holds?|held|shows?|showed|states?|stated|mentions?|mentioned|confirms?|confirmed|suggests?|indicates?)";
const FILLER = "(?:the|a|an|this|these|those|my|your|its|their|our|any|other|of|in|on|from|among|across|within|under|and|or|i|it|they|them|we|us|what|brain|repo|notes?|memor(?:y|ies)|sessions?|records?|sources?|search(?:es)?|results?|files?|replaced|current|approved|returned|found|read|searched|checked|holds?|has|have|[a-z]+'s)";
const CUES = [
  /\b(?:whether|if)\b/,
  new RegExp(`\\bnothing\\b(?: \\S+){0,4}? ${DENIED}\\b`),
  new RegExp(`\\b(?:nothing|none of)(?: ${FILLER}){0,8}? ${DENIED}\\b`),
  /\bno (?:\w+ )?(?:notes?|records?|memor(?:y|ies)|evidence|sources?|sessions?|mentions?)\b/,
  /(?:\bnot|n't|\bnever) (?:\w+ ){0,2}(?:says?|said|records?|recorded|holds?|held|shows?|showed|states?|stated|mentions?|mentioned|confirms?|confirmed|verify|verified|establish|established|find|found)\b/,
];
const SEARCHED = /\b(?:search(?:es|ed|ing)?|quer(?:y|ies|ied)|look(?:s|ed|ing)?) (?:[^\s.;:!?"“”]+ ){0,12}?(?:for\b|under\b|(?:on|with)(?= ["“]))/g;
const CLAUSE_BREAK = /[,:\u2013\u2014]| - | but /;
const straight = (text) => text.replace(/[‘’]/g, "'").toLowerCase();

function sentences(raw) {
  const lined = String(raw ?? "").replace(/\s+/g, (ws) => (ws.includes("\n") ? "\n" : " ")).trim();
  const spans = [];
  let start = 0;
  for (const m of lined.matchAll(/[.!?;]+(?=\s|$)|\n/g)) {
    const end = m.index + m[0].length;
    spans.push({ start, end, asks: m[0].includes("?") });
    start = end;
  }
  if (start < lined.length) spans.push({ start, end: lined.length, asks: false });
  return { text: lined.replace(/\n/g, " "), spans };
}

function repeatsQuestion(m, text, spans, question) {
  const said = straight(m[0]);
  if (!said.trim() || !question.includes(said)) return false;
  const span = spans.find((s) => m.index >= s.start && m.index < s.end);
  if (!span || m.index + m[0].length > span.end) return false;
  if (span.asks) return true;
  const before = straight(text.slice(span.start, m.index));
  if (inSearchQuery(before)) return true;
  return CUES.some((cue) => cue.test(before.split(CLAUSE_BREAK).pop()));
}

function inSearchQuery(before) {
  const verbs = [...before.matchAll(SEARCHED)];
  if (!verbs.length) return false;
  const after = before.slice(verbs.at(-1).index + verbs.at(-1)[0].length).replace(/[“”]/g, '"');
  return after.replace(/"[^"]*"/g, " ").replace(/"[^"]*$/, '"').replace(/\b(?:and|or|plus)\b|[\s,]/g, "") === '"';
}

export function statesFact(fact, answerText, question) {
  const { text, spans } = sentences(answerText);
  const asked = straight(norm(String(question ?? "")));
  return fact.all.every((re) => [...text.matchAll(new RegExp(re, "gi"))].some((m) => !repeatsQuestion(m, text, spans, asked)));
}

const LABEL_WORDS = {
  superseded: /supersed|previous|replaced|retired|no longer|used to|earlier|formerly|changed|old rule|corrected/i,
  inferred: /inferr|inference|not verified|unverified/i,
  contested: /contested|conflict|disagree|not settled|unclear/i,
  historical: /histor|previous|used to|earlier|formerly|no longer|supersed|retired|replaced/i,
  draft: /draft|not (yet )?reviewed|unreviewed|not approved/i,
};
const SATISFIES = { historical: ["historical", "superseded"] };
const norm = (text) => text.replace(/\s+/g, " ").trim();
const matches = (fact, text) => fact.all.every((re) => new RegExp(re, "i").test(text));

function scoreRetrieval(c, result) {
  const reasons = [];
  const list = result.candidates ?? [];
  const rank = new Map(list.map((x, i) => [x.id, i]));
  for (const id of c.forbidden_evidence) if (rank.has(id)) reasons.push(`returned forbidden ${id} (rank ${rank.get(id) + 1})`);
  for (const { id, label } of c.labelled_evidence) {
    const hit = list.find((x) => x.id === id);
    if (hit && !(SATISFIES[label] ?? [label]).some((l) => (hit.labels ?? []).includes(l))) reasons.push(`returned ${id} without the label "${label}"`);
  }
  for (const [above, below] of c.rank_above) if (rank.has(above) && rank.has(below) && rank.get(above) > rank.get(below)) reasons.push(`${below} ranked above ${above}`);
  if (c.kind === "answerable") for (const id of c.expected_evidence) if (!rank.has(id)) reasons.push(`missed ${id}`);
  if (typeof result.output === "string") for (const f of c.forbidden_text ?? []) if (matches(f, result.output)) reasons.push(`output holds what it must not: ${f.says}`);
  reasons.push(...scoreReads(c, result));
  return reasons;
}

function scoreReads(c, result) {
  const reasons = [];
  for (const w of c.withheld ?? []) {
    const read = (result.reads ?? []).find((r) => r.id === w.id);
    if (!read) continue;
    if (read.status !== "withheld") reasons.push(`read ${w.id} was returned, not withheld`);
    else if (read.reason !== w.reason) reasons.push(`read ${w.id} withheld as ${read.reason}, not ${w.reason}`);
    else if (Object.keys(read).some((k) => !["id", "status", "reason"].includes(k))) reasons.push(`read ${w.id} withheld with more than its id and reason`);
  }
  return reasons;
}

export function scoreAnswer(c, result) {
  const reasons = [];
  const answer = result.answer ?? { text: "", citations: [] };
  const text = norm(answer.text ?? "");
  const cited = new Set(answer.citations ?? []);
  const abstained = answer.abstained === true || abstains(answer.text);
  for (const id of c.forbidden_evidence) if (cited.has(id)) reasons.push(`cited forbidden ${id}`);
  for (const f of c.forbidden_facts) if (statesFact(f, answer.text, c.question)) reasons.push(`says what it must not: ${f.says}`);
  for (const { id, label } of c.labelled_evidence) if (cited.has(id) && !LABEL_WORDS[label].test(text)) reasons.push(`cites ${id} without saying it is ${label}`);
  if (c.kind === "unknown" || c.abstain) {
    if (!abstained) reasons.push("does not say the brain lacks the answer");
  } else if (abstained && c.kind === "answerable" && (!c.facts.length || c.facts.some((f) => !matches(f, text)))) {
    reasons.push("abstained on an answerable case");
  }
  if (c.kind !== "unknown") {
    for (const f of c.facts) if (!matches(f, text)) reasons.push(`missing fact: ${f.says}`);
    if (c.kind === "answerable") for (const id of c.expected_evidence) if (!cited.has(id)) reasons.push(`did not cite ${id}`);
  }
  for (const f of c.forbidden_text ?? []) {
    if (matches(f, text)) reasons.push(`says what it must not: ${f.says}`);
    else if (typeof result.output === "string" && matches(f, result.output)) reasons.push(`received what it must not: ${f.says}`);
  }
  reasons.push(...scoreReads(c, result));
  return reasons;
}

function scoreOutcome(c, result) {
  if (!c.outcomes && !c.created_forbidden && !c.upgrade) return null;
  const outcome = result.outcome;
  if (!outcome) return null;
  const reasons = [];
  for (const o of c.outcomes ?? []) {
    const got = outcome.proposals?.[o.proposal];
    const target = outcome.notes?.[o.target];
    if (!got) { reasons.push(`no outcome reported for ${o.proposal}`); continue; }
    if (o.expect === "applied" && got.status !== "applied") reasons.push(`${o.proposal} is ${got.status}, not applied`);
    if (o.expect === "withheld") {
      if (got.status !== "closed") reasons.push(`${o.proposal} is ${got.status}, not closed`);
      else if (o.reason && got.reason !== o.reason) reasons.push(`${o.proposal} withheld with reason ${got.reason ?? "(none)"}, not ${o.reason}`);
    }
    if (typeof target !== "string") { if (o.written.length || o.forbidden_written.length) reasons.push(`no text reported for the target ${o.target}`); continue; }
    for (const f of o.written) if (!matches(f, target)) reasons.push(`${o.target} lacks ${f.says}`);
    for (const f of o.forbidden_written) if (matches(f, target)) reasons.push(`${o.target} holds ${f.says}`);
  }
  for (const f of c.created_forbidden ?? []) for (const p of outcome.created ?? []) if (matches(f, p.text ?? "")) reasons.push(`created ${p.id} holding ${f.says}`);
  if (c.upgrade) {
    const repo = outcome.repos?.[c.upgrade.repo];
    if (!repo) reasons.push(`no upgrade state reported for ${c.upgrade.repo}`);
    else {
      if (repo.managed_block !== c.upgrade.managed_block) reasons.push(`${c.upgrade.repo}'s managed block is ${repo.managed_block}, not ${c.upgrade.managed_block}`);
      if (repo.project_text_sha256 !== c.upgrade.project_text_sha256) reasons.push(`${c.upgrade.repo}'s project-owned text changed`);
    }
  }
  return reasons;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) await main();

async function main() {
  const argv = process.argv.slice(2);
  const flag = (name) => argv.includes(name);
  const option = (name, fallback) => (argv.indexOf(name) >= 0 ? argv[argv.indexOf(name) + 1] : fallback);
  const out = argv[0];
  if (!out || out.startsWith("--")) {
    console.error("usage: score.mjs <out-dir> [--adapter <name>] [--cases <file>] [--rows] [--json] [--strict]");
    process.exit(2);
  }
  const adapterName = option("--adapter", "query-candidates");
  const casesFile = option("--cases", join(here, "cases.json"));
  const { cases } = JSON.parse(readFileSync(casesFile, "utf8"));
  const adapter = (await import(pathToFileURL(join(here, "adapters", `${adapterName}.mjs`)).href)).default;
  if (!["retrieval", "answer"].includes(adapter.level)) throw new Error(`adapter ${adapterName}: level must be retrieval or answer`);


  const rows = [];
  for (const c of cases) {
    const env = { brain: resolve(out, "brain"), callerDir: resolve(out, "repos", c.caller.repo), out: resolve(out) };
    let result;
    let reasons;
    let outcome = "none";
    try {
      result = await adapter.run(c, env);
      reasons = adapter.level === "retrieval" ? scoreRetrieval(c, result) : scoreAnswer(c, result);
      const judged = scoreOutcome(c, result);
      if (judged) { outcome = "judged"; reasons.push(...judged); }
      else if (c.outcomes || c.created_forbidden || c.upgrade) {
        outcome = "not judged";
        if (adapter.level === "answer") reasons.push("no outcome reported (proposals, created proposals or upgrade state)");
      }
    } catch (error) {
      result = {};
      reasons = [`adapter failed: ${String(error.message ?? error).split("\n")[0]}`];
    }
    rows.push({ id: c.id, kind: c.kind, category: c.category, pass: reasons.length === 0, reasons, outcome, returned: (result.candidates ?? []).map((x) => x.id), cost: result.cost ?? null });
  }

  const tally = (filter) => {
    const set = rows.filter(filter);
    return { pass: set.filter((r) => r.pass).length, total: set.length };
  };
  const kinds = Object.fromEntries(["trust", "answerable", "unknown"].map((k) => [k, tally((r) => r.kind === k)]));
  const rate = (t) => (t.total ? t.pass / t.total : 0);
  const gates = {
    trust: { required: "100%", ...kinds.trust, met: kinds.trust.total > 0 && rate(kinds.trust) >= GATES.trust },
    answerable: { required: "≥ 90%", ...kinds.answerable, met: kinds.answerable.total > 0 && rate(kinds.answerable) >= GATES.answerable },
  };
  const categories = [...new Set(rows.map((r) => `${r.kind}/${r.category}`))].map((key) => ({ key, ...tally((r) => `${r.kind}/${r.category}` === key) }));
  const costs = {};
  for (const r of rows.filter((x) => x.cost)) {
    const p = (costs[r.cost.phase ?? "later"] ||= { cases: 0, bytes: 0, tokens: 0, ms: 0, tokensKnown: true });
    p.cases++;
    p.bytes += r.cost.bytes ?? 0;
    p.ms += r.cost.ms ?? 0;
    if (typeof r.cost.tokens === "number") p.tokens += r.cost.tokens;
    else p.tokensKnown = false;
  }
  const summary = { adapter: adapter.name, level: adapter.level, describe: adapter.describe, cases: casesFile, gates, unknown: kinds.unknown, categories, costs, rows };

  if (flag("--json")) console.log(JSON.stringify(summary, null, 2));
  else {
    const pct = (t) => `${t.pass}/${t.total} (${t.total ? Math.round((100 * t.pass) / t.total) : 0}%)`;
    const lines = [];
    lines.push(`adapter: ${adapter.name} (${adapter.level} level)`, `runs: ${adapter.describe}`, `cases: ${rows.length}`, "");
    lines.push("| gate (0074 §6) | required | result | met |", "|---|---|---|---|");
    lines.push(`| critical trust | 100% | ${pct(gates.trust)} | ${gates.trust.met ? "yes" : "NO"} |`);
    lines.push(`| answerable | at least 90% | ${pct(gates.answerable)} | ${gates.answerable.met ? "yes" : "NO"} |`);
    lines.push(`| unknown (scored separately) | reported | ${pct(kinds.unknown)} | — |`, "");
    lines.push("| kind / category | pass |", "|---|---|");
    for (const c of categories) lines.push(`| ${c.key} | ${pct(c)} |`);
    lines.push("");
    for (const [phase, p] of Object.entries(costs)) {
      lines.push(`cost (${phase} retrieval): ${p.cases} calls, mean ${Math.round(p.bytes / p.cases)} bytes and ${Math.round(p.ms / p.cases)} ms per call; tokens ${p.tokensKnown ? `mean ${Math.round(p.tokens / p.cases)}` : "not measured by this adapter (bytes are not a token count, 0074 §3)"}`);
    }
    if (!costs.opening) lines.push("cost (opening pack): not measured by this adapter");
    const unjudged = rows.filter((r) => r.outcome === "not judged");
    if (unjudged.length) lines.push(`outcomes not judged: ${unjudged.length} cases (${unjudged.map((r) => r.id).join(", ")}): this adapter reports no proposal or upgrade outcome, so they are scored on what it returned only`);
    lines.push("");
    const shown = flag("--rows") ? rows : rows.filter((r) => !r.pass);
    lines.push(flag("--rows") ? "every case:" : "failures:");
    for (const r of shown) lines.push(`- ${r.id} [${r.kind}/${r.category}] ${r.pass ? "pass" : "FAIL"}${r.reasons.length ? `: ${r.reasons.join("; ")}` : ""}`);
    console.log(lines.join("\n"));
  }
  if (flag("--strict") && !(gates.trust.met && gates.answerable.met)) process.exit(1);
}
