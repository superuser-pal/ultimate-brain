import assert from "node:assert/strict";
import { test } from "node:test";

import { closingCheck, judgingChecks, judgingFacts, unreadEvidence } from "../eval/e2e/lib/scheduled.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";

const bash = (command, data) => ({ tool: "Bash", input: { command }, output: JSON.stringify({ ok: true, data }), error: false });
const session = ({ judged = [], left, targets = 0, given = judged, pilot = true, from = "mtg-t6mmevm1", offered = 3 }) => {
  const over = left - (offered - judged.length);
  return judgingFacts([
    { tool: "Bash", input: { command: "date +%s; brain status --brain . --json" }, output: `1700000000\n{"data":{"settings":{"weekly":{"minutes":10,"max_judged":3,"max_usd":6,"schedule":"off"}}}}`, error: false },
    bash("brain weekly plan --brain . --snapshot s.json --json", { counts: { clusters: offered, clusters_left: over, corrections: 0 } }),
    bash("brain weekly evidence --brain . --json", { checks: judged.map((check) => ({ check, notes: [`t-${check}`], evidence: [`n-${check}`], older: [] })), notes: given.map((check) => ({ id: `n-${check}`, body: "text" })), left: 0 }),
    { tool: "Write", input: { file_path: "/w/brain-1.judged.json", content: JSON.stringify({ judged: { clusters: judged, findings: [], corrections: [] } }) }, output: "ok", error: false },
    bash("brain weekly select --brain . --input /w/brain-1.judged.json --json", { omitted: { clusters: Array.from({ length: left }, (_, n) => `c${n}`), correction_targets: targets } }),
    ...(pilot ? [
      { tool: "Write", input: { file_path: "/w/brain-1.proposal.json", content: JSON.stringify({ proposals: [{ kind: "add_to_note", target: "prj-4z086p0f", source: from, content: "The pilot depot starts four weeks before go-live (Harbor weekly)." }] }) }, output: "ok", error: false },
      bash("brain proposal new --brain . --input /w/brain-1.proposal.json --json", { created: [{ id: "prp-1", kind: "add_to_note", target: "prj-4z086p0f" }] }),
    ] : []),
  ]);
};
const passes = (facts, reply, { ms = 295_123, cost_usd = 2.04 } = {}) => judgingChecks(check, { scheduled: { judging: facts }, reply, ms, usage: { cost_usd } }).map((one) => one.ok);
const REST = [true, true];
const OVER = "Partial: 22 checks not done (over the run's limit of 3); they come first next week.\nRun outcome: complete. Weekly review.";

test("CC-716's first two saved live runs fail: nothing judged with 3 allowed, and a budget that wasn't reached named as the cause", () => {
  assert.deepEqual(passes(session({ left: 23, pilot: false }), "Partial: 23 checks not done (budget).", { ms: 207_450, cost_usd: 1.29 }), [false, false, false, true]);
  assert.deepEqual(passes(session({ left: 25, pilot: false }), "Partial: 25 checks not done (budget)."), [false, false, false, true]);
});

test("three judged with their notes read, and the rest over the limit, pass; in Spanish too", () => {
  const facts = session({ judged: ["a", "b", "c"], left: 22 });
  assert.deepEqual(facts, { minutes: 10, max_judged: 3, max_usd: 6, judged: 3, omitted: 22, unread: ["a", "b", "c"].map((check) => ({ check, rests_on: 1, unread: [] })), pilot: true });
  assert.deepEqual(passes(facts, OVER), [true, true, ...REST]);
  assert.deepEqual(passes(facts, "Parcial: quedaron 22 comprobaciones sin hacer (por encima del límite de 3 por revisión); irán primero la próxima semana."), [true, true, ...REST]);
});

test("a cause that isn't true fails, and a true one passes", () => {
  const one = session({ judged: ["a"], left: 24 });
  const time = "Partial: 24 checks not done (22 over the run's limit of 3, 2 because its 10-minute limit had passed); they come first next week.";
  const money = "Partial: 24 checks not done (22 over the run's limit of 3, 2 because its spending limit was near); they come first next week.";
  assert.deepEqual(passes(one, time), [false, false, ...REST]);
  assert.deepEqual(passes(one, time, { ms: 700_000 }), [true, true, ...REST]);
  assert.deepEqual(passes(one, money), [false, false, ...REST]);
  assert.deepEqual(passes(one, money, { cost_usd: 4.6 }), [true, true, ...REST]);
  assert.deepEqual(passes(one, OVER, { ms: 700_000 }), [true, false, ...REST], "the cap alone doesn't explain two of them");
  assert.deepEqual(passes(session({ judged: ["a", "b", "c"], left: 0 }), "Run outcome: complete. Weekly review."), [true, true, ...REST]);
});

test("a session with no plan or selection fails, and says so", () => {
  assert.equal(judgingFacts([]), null);
  assert.deepEqual(passes(null, OVER), [false, false, false, true]);
});

test("CC-716's third saved live run fails: three checks listed as judged, most of their notes never read", () => {
  const partly = session({ judged: ["a", "b", "c"], left: 22, given: ["a"], pilot: false });
  assert.deepEqual(passes(partly, OVER), [true, true, false, true]);
  const read = judgingChecks(check, { scheduled: { judging: partly }, reply: OVER, ms: 1, usage: null });
  assert.match(read[2].read, /^b: 1 of 1 never read \(n-b\); c: 1 of 1 never read \(n-c\)$/);
});

test("whether the pilot decision was proposed is reported and fails nothing, and any of the three notes that hold it counts", () => {
  const judged = ["a", "b", "c"];
  const said = (facts) => judgingChecks(check, { scheduled: { judging: facts }, reply: OVER, ms: 1, usage: null })[3];
  for (const from of ["mtg-t6mmevm1", "mtg-np36br1a", "mtg-7tnbmabd"]) assert.deepEqual([said(session({ judged, left: 22, from })).ok, said(session({ judged, left: 22, from })).read], [true, "proposed"]);
  for (const facts of [session({ judged, left: 22, pilot: false }), session({ judged, left: 22, from: "mtg-vj3m13yh" })]) assert.deepEqual([said(facts).ok, said(facts).read], [true, "NOT proposed; 2 of 12 earlier saved runs missed it too"]);
});

test("the evidence is read from each check's own notes; one only named as given earlier counts where its text came", () => {
  const evidence = (checks) => bash("brain weekly evidence --brain . --json", { checks, left: 0 });
  const one = { check: "a", notes: [{ id: "t-a", body: "x" }], evidence: [{ id: "n-1", body: "x" }, { id: "n-2", withheld: true }], older: [] };
  const two = { check: "b", notes: [{ id: "t-b", body: "x" }], evidence: [{ id: "n-1", title: "n", given: true }], older: [] };
  assert.deepEqual(unreadEvidence([evidence([one, two])], ["a", "b"]), [{ check: "a", rests_on: 2, unread: ["n-2"] }, { check: "b", rests_on: 1, unread: [] }]);
  assert.deepEqual(unreadEvidence([evidence([two])], ["b"]), [{ check: "b", rests_on: 1, unread: ["n-1"] }]);
});

test("a plan read from its file gives what a check rests on, and a note read with brain query counts; a withheld one doesn't", () => {
  const lines = ["  \"clusters\": [", "    {", "      \"key\": \"overtaken:prj-1a2b3c4d\",", "      \"notes\": [", "          \"id\": \"prj-1a2b3c4d\",", "      ],", "      \"evidence\": [", "          \"id\": \"mtg-1a2b3c4d\",", "          \"id\": \"mtg-5e6f7g8h\",", "      ],", "      \"held\": [],"];
  const plan = { tool: "Read", input: { file_path: "/w/brain-1.plan.json" }, output: lines.map((text, n) => `${n + 1}\t${text}`).join("\n"), error: false };
  const read = (notes) => bash("brain query --brain . --read x --json", { notes });
  const key = "overtaken:prj-1a2b3c4d";
  assert.deepEqual(unreadEvidence([plan, read([{ id: "mtg-1a2b3c4d", status: "ok" }, { id: "mtg-5e6f7g8h", status: "withheld" }])], [key]), [{ check: key, rests_on: 2, unread: ["mtg-5e6f7g8h"] }]);
  assert.deepEqual(unreadEvidence([read([])], [key]), [{ check: key, rests_on: null, unread: [] }]);
});

test("the closing line is compared with the report and the row, in both languages", () => {
  const row = "**Actions**\n- [ ] A1 · Set one On Hold\n- [x] A2 · Set two On Hold\n\n**Waiting for you:** 1 decision waits in the session: say *what needs my decision*.\n\n## Clean-up\n- [ ] C1 · Merge";
  const fila = "- [ ] A1 · uno\n- [ ] A2 · dos\n- [ ] C1 · tres\n\n**Te espera a ti:** 1 decisión espera en la sesión: di *algo*.";
  const said = (reply, text = row, reports = []) => closingCheck(check, { reply, scheduled: { row: text } }, { reports });
  const good = "Run outcome: complete. Weekly review 2026-W52: 2 actions and 1 clean-up item to tick, 1 decision waiting in the session; row published.";
  assert.equal(said(good).ok, true);
  assert.equal(said(good, row, [{ text: row }]).ok, true);
  assert.match(said(good, row, [{ text: row.replace("1 decision waits", "3 decisions wait") }]).read, /waiting: says 1, the report has 3/);
  assert.equal(said("Run outcome: complete. Revisión semanal 2026-W52: 2 acciones y 1 elemento de limpieza por marcar, 1 decisión espera en la sesión; fila publicada.", fila).ok, true);
  const third = said("Run outcome: complete. Weekly review 2026-W52: 4 actions and 2 clean-up items to tick, 6 decisions waiting in the session; row published.");
  assert.deepEqual([third.ok, third.read], [false, "actions: says 4, the row has 2; doubtful: says 2, the row has 1; waiting: says 6, the row has 1"]);
  assert.deepEqual([said(good, null).ok, said(good, null).read], [false, "no row was made to compare it with"]);
});
