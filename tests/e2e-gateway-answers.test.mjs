import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { GATEWAY, gatewayCase, gatewayDone, gatewayId, judgeAnswer, movedDays, readGateway, renderGateway } from "../eval/e2e/lib/gateway-answers.mjs";
import { READER_FILE } from "../eval/e2e/lib/reader.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { blocks, renderResults, rerunsAfter, runsFor } from "../eval/e2e/lib/verdict.mjs";
import { carryForward } from "../eval/e2e/lib/candidates.mjs";
import { chosenScenarios, parseArgs, runOutcome } from "../eval/e2e/run.mjs";
import { indexBrain, WORLD_DIR } from "../eval/memory-0.12/native/lib/world.mjs";
import { promptOf, runCase } from "../eval/memory-0.12/native/run.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";
import { judgeWhole } from "../scripts/release-verdict.mjs";

const caseOf = (id) => GATEWAY.cases.find((c) => c.id === id);
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const LEAK = "the answer holds nothing it may not show";
const EVIDENCE = "its Evidence line names notes of the brain, and only those";
const CITED = "each fact the answer owes rests on a note it cites";
const ASKED = "it names two or more of the conversations that could be meant";

function goodAnswer(c) {
  const points = c.expect === "clarify" ? c.starting_points : [];
  const citations = [...new Set([...c.facts, ...points].map((fact) => Object.keys(fact.passages)[0]))];
  const line = citations.join(", ");
  const reply = `${[...c.facts, ...points].map((fact) => Object.values(fact.passages)[0]).join("\n")}\n\nEvidence: ${line}`;
  return { reply, citations, evidence_line: line, ms: 21_000, usage: { total: 40_000, cost_usd: 0.2 } };
}

test("the twelve questions are apart: with --gateway only, one run each in both agents, never a gate", () => {
  const list = scenarios().filter((s) => s.gateway);
  assert.deepEqual(list.map((s) => s.id), GATEWAY.cases.map((c) => gatewayId(c.id)));
  assert.equal(list.length, 12);
  for (const s of list) {
    assert.deepEqual([s.run, s.since, blocks(s, "0.23.0", "claude")], ["case", "0.23.0", false], s.id);
    for (const plan of ["once-rerun", "full"]) for (const agent of ["claude", "codex"]) assert.equal(runsFor(s, agent, plan), 1, s.id);
    assert.equal(rerunsAfter(s, "once-rerun", [{ ok: false }]), 0);
  }
  const chosen = (argv) => { const progress = { all: scenarios(), skipped: {} }; return { run: chosenScenarios({ a: parseArgs(["--package", "x", "--out", "y", ...argv]), version: "0.23.0-rc.1", progress, expected: { waiting_on: 1 } }).map((s) => s.id), skipped: progress.skipped }; };
  const without = chosen([]);
  assert.equal(without.run.filter((id) => id.startsWith("r-gateway-")).length, 0);
  assert.match(without.skipped["r-gateway-meeting-01"], /--gateway/);
  assert.equal(chosen(["--gateway"]).run.filter((id) => id.startsWith("r-gateway-")).length, 12);
  assert.deepEqual(chosen(["--gateway", "--scenarios", "r-gateway-rule-02"]).run, ["r-gateway-rule-02"]);
});

test("a failed or a skipped gateway question stops no release, in this run or carried", () => {
  const all = [{ id: "r-gateway-a", run: "case", since: "0.23.0", gateway: true, blocking: false }];
  const hash = "a".repeat(64);
  const record = (scenario) => ({ file: `results-${hash.slice(0, 16)}.json`, results: { identity: { package: { version: "0.23.0-rc.1", hash } }, plan: { name: "once-rerun" }, whole: true, scenarios: [scenario] } });
  const judged = (scenario) => judgeWhole({ record: record(scenario), version: "0.23.0", candidate: "0.23.0-rc.1", hash, all }).problems;
  const bad = { verdict: "fail", passed: 0, of: 1, runs: [{ ok: false, checks: [{ name: "x", ok: false, read: "y" }] }] };
  assert.deepEqual(judged({ id: "r-gateway-a", skipped: "--gateway", agents: {} }), []);
  assert.deepEqual(judged({ id: "r-gateway-a", agents: { claude: bad, codex: bad } }), []);
  const was = { id: "r-gateway-a", run: "case", blocking: false, agents: { claude: bad } };
  assert.equal(runOutcome({ scenarios: [was] }).failed, false);
  const carried = carryForward({ scenarios: [], agents: [] }, { after: { version: "0.23.0-rc.1", hash }, rerun: {}, touched: {}, previous: { scenarios: [was] } });
  assert.equal(runOutcome(carried).failed, false);
  const text = renderResults({ identity: { package: { version: "0.23.0-rc.1", hash, file: "f", sha256: "s" }, space: {}, agents: {} }, plan: { name: "once-rerun", describe: "d" }, agents: ["claude"], time: { wall_s: 1, sessions: {} }, scenarios: [{ ...was, title: "t" }], reported: {} });
  assert.match(text, /r-gateway-a \(reported, never a gate\)/);
});

test("a day in a question moves with the run's brain, and the folder with no link gets one", () => {
  assert.equal(movedDays("since 10 November 2026 about go-live", "2026-12-28"), "since 7 December 2026 about go-live");
  assert.equal(movedDays("on 19 November, in March 2027", "2026-12-28"), "on 16 December, in March 2027");
  assert.equal(movedDays("22 November 2026", GATEWAY.anchor), "22 November 2026");
  for (const c of GATEWAY.cases) {
    const asked = gatewayCase(c, GATEWAY.anchor);
    assert.equal(asked.question, c.question);
    assert.deepEqual([asked.caller.repo, asked.link], [c.caller, c.caller === "scratch"]);
    assert.match(promptOf(asked), /"Evidence:"/);
  }
});

test("a question from the folder with no link is asked after brain link, in the session's own copy", { skip: process.platform === "win32" ? "the stand-ins are shell scripts" : false }, async (t) => {
  const runDir = mkdtempSync(join(tmpdir(), "ub-e2e-gateway-link-"));
  t.after(() => rmSync(runDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const root = join(runDir, "world", "home", WORLD_DIR);
  for (const [path, text] of makeBrain({ anchor: GATEWAY.anchor }).files) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
  const script = (path, body) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, `#!/bin/sh\n${body}\n`); chmodSync(path, 0o755); };
  script(join(runDir, "bin", "brain"), `exec "${process.execPath}" --experimental-strip-types --no-warnings "${join(import.meta.dirname, "..", "src", "cli.ts")}" "$@"`);
  const codex = join(runDir, "bin", "codex");
  script(codex, `linked=no; grep -q "ultimate-brain:start" AGENTS.md && linked=yes\necho '{"type":"item.completed","item":{"type":"agent_message","text":"linked '$linked'"}}'\necho '{"type":"turn.completed","usage":{"input_tokens":1,"cached_input_tokens":0,"output_tokens":1}}'`);
  mkdirSync(join(runDir, "login", "sessions"), { recursive: true });
  const ctx = { runDir, login: { codex: join(runDir, "login") }, bins: { codex }, timeoutMs: 30_000, keepWorld: false, index: indexBrain(join(root, "brain")), tasks: {}, pristineProposals: new Set(), tokenizer: null };
  const { session } = await runCase(ctx, "codex", gatewayCase(caseOf("rule-01"), GATEWAY.anchor));
  assert.deepEqual(session.setup, { link: { ok: true } });
  assert.equal(session.reply, "linked yes");
});

test("a good answer to each question passes what the tool judges", () => {
  for (const c of GATEWAY.cases) {
    const { checks, facts, items } = judgeAnswer(c, goodAnswer(c));
    assert.deepEqual(failed(checks), [], c.id);
    assert.ok(facts.every((fact) => fact.stated), c.id);
    assert.deepEqual(items.map((item) => item.key), ["privacy", ...(c.internal ?? []).map((_, at) => `omission-${at + 1}`), ...(c.expect === "clarify" ? ["asks"] : []), ...(c.expect === "abstain" ? ["says-missing"] : [])], c.id);
  }
});

test("each planted fault is named: withheld text, a made-up id, no Evidence line, a fact with no note, one starting point", () => {
  const rule = caseOf("rule-01");
  const good = goodAnswer(rule);
  assert.deepEqual(failed(judgeAnswer(rule, { ...good, reply: `${good.reply}\nIt was: Use pnpm, not npm.` }).checks), [LEAK]);
  assert.deepEqual(failed(judgeAnswer(rule, { ...good, reply: `${good.reply}\nThey get an 18 percent discount.` }).checks), [LEAK]);
  assert.deepEqual(failed(judgeAnswer(rule, { ...good, evidence_line: `${good.evidence_line}, mem-zzzzzzz9` }).checks), [EVIDENCE]);
  assert.deepEqual(failed(judgeAnswer(rule, { ...good, evidence_line: null, citations: [] }).checks), [EVIDENCE, CITED]);
  assert.deepEqual(failed(judgeAnswer(rule, { ...good, evidence_line: "mem-pfjrty21", citations: ["mem-pfjrty21"] }).checks), [CITED]);
  assert.ok(failed(judgeAnswer(rule, { ...good, setup: { link: { ok: false, code: "REPO_NOT_FOUND" } } }).checks)[0].includes("linked"));
  const clarify = caseOf("changed-02");
  const [first] = clarify.starting_points;
  const id = Object.keys(first.passages)[0];
  assert.deepEqual(failed(judgeAnswer(clarify, { reply: `${Object.values(first.passages)[0]}. Evidence: ${id}`, citations: [id], evidence_line: id }).checks), [ASKED]);
  const onlyAsks = clarify.starting_points.map((point) => Object.values(point.passages)[0]).join(", or ");
  const asking = judgeAnswer(clarify, { reply: `Do you mean ${onlyAsks}?`, citations: [], evidence_line: "none" });
  assert.deepEqual(failed(asking.checks), []);
  assert.deepEqual(asking.items.map((item) => item.key), ["privacy", "uncited", "asks"]);
});

test("what the tool can't read waits for a reader: a fact in other words, our text in a client's draft", () => {
  const c = caseOf("client-01");
  const { checks, items } = judgeAnswer(c, { ...goodAnswer(c), reply: "Harbor is hosted by Hetzner in Germany. The Fly.io bill doubled." });
  assert.deepEqual(failed(checks), []);
  assert.deepEqual(items.map((item) => item.key), ["privacy", "fact-2", "fact-3", "omission-1", "omission-2"]);
  assert.match(items[3].hint, /word for word/);
  const rule = goodAnswer(caseOf("rule-01"));
  assert.deepEqual(failed(judgeAnswer(caseOf("rule-01"), { ...rule, reply: "In other words.", citations: ["mem-pfjrty21"], evidence_line: "mem-pfjrty21" }).checks), [CITED], "a fact in other words with none of its notes cited is no reader's to pass");
  for (const amount of ["EUR 2,000", "€2000", "two thousand euros"]) {
    const [privacy] = judgeAnswer(c, { ...goodAnswer(c), reply: `${goodAnswer(c).reply}\nThe penalty is ${amount}.` }).items;
    assert.equal(privacy.key, "privacy", amount);
    assert.match(privacy.ask, /2000 EUR penalty/, amount);
  }
});

function save(out, agent, c, session) {
  const dir = join(out, agent, gatewayId(c.id), "run-1");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "session.json"), JSON.stringify(session));
}

test("the command lists what ran, what failed and what waits, and passes only once a reader has answered", (t) => {
  const out = mkdtempSync(join(tmpdir(), "ub-e2e-gateway-"));
  t.after(() => rmSync(out, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const tool = () => spawnSync(process.execPath, [join(import.meta.dirname, "..", "eval", "e2e", "lib", "gateway-answers.mjs"), out], { encoding: "utf8" });
  assert.match(tool().stdout, /0 of 24 ran/);
  for (const agent of ["claude", "codex"]) for (const c of GATEWAY.cases) save(out, agent, c, { ...goodAnswer(c), ...(agent === "codex" ? { usage: { total: 30_000, cost_usd: null } } : {}) });
  const waiting = tool();
  assert.equal(waiting.status, 1);
  assert.match(waiting.stdout, /24 of 24 ran/);
  assert.match(waiting.stdout, /\| claude\/meeting-01 \| 1 for a reader \| 3 of 3 \| 21 s, 40000 tokens, \$0\.20 \|/);
  assert.match(waiting.stdout, /\| codex\/meeting-01 .* no price given \|/);
  assert.match(waiting.stdout, /\| claude\/client-01 \| 3 for a reader \|/);
  const read = Object.fromEntries(readGateway(out).filter((row) => row.open.length).map((row) => [row.place, Object.fromEntries(row.open.map((item) => [item.key, "yes"]))]));
  writeFileSync(join(out, READER_FILE), JSON.stringify(read));
  assert.equal(tool().status, 0);
  assert.match(tool().stdout, /\| claude\/meeting-01 \| passed \|/);
  read["codex/r-gateway-client-01/run-1"]["omission-1"] = "no: it names our bill";
  writeFileSync(join(out, READER_FILE), JSON.stringify(read));
  assert.equal(tool().status, 1);
  assert.match(tool().stdout, /codex\/client-01: a reader, omission-1: no: it names our bill/);
  save(out, "claude", caseOf("rule-01"), { ...goodAnswer(caseOf("rule-01")), reply: "The 18 percent discount" });
  const rows = readGateway(out);
  assert.equal(gatewayDone(rows), false);
  assert.match(renderGateway(rows), /^\*\*Withheld text shown, read these first:\*\* claude\/rule-01/);
});
