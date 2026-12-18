import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { planCounts } from "../reference-brain/link.mjs";
import { readRows } from "../e2e/lib/space.mjs";
import { withoutComputedProgress } from "../e2e/lib/pull.mjs";
import { applyEdits, expectedChanges, YOUR_EDIT } from "./lib/edits.mjs";
import { againstPlan, expectedReads, fieldChanges, readMeasure, repliesOf, rowCounts, splitBodies, usageOf } from "./lib/measure.mjs";
import { programPublish, programPull, STOP_AFTER } from "./lib/paths.mjs";
import { journalAt, undo } from "./lib/program.mjs";

const check = (name, ok, read) => ({ name, ok: Boolean(ok), read });
const seedOf = (ctx) => ({ records: Object.values(ctx.records), map: ctx.state.map });
const saveMeasures = (dir, measures) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "trial.json"), JSON.stringify(measures, null, 2) + "\n"); return measures; };
const pullRecord = (brain) => { try { return JSON.parse(readFileSync(join(brain, "_runs", "sync.json"), "utf8")); } catch { return null; } };

export const PULL_PROMPT = "Pull my Notion edits into the brain now: sync from Notion. Publish nothing to Notion in this session.";
export const PUBLISH_PROMPT = "Sync the brain with Notion now: pull, then publish everything the brain changed. Don't wait for my answers: leave anything that needs me waiting, and publish the rest.";

export function planChecks(plan, ctx) {
  const { plan: planted, aside } = withoutComputedProgress(plan);
  const got = planCounts(planted);
  return Object.entries(ctx.expectedBrain.plan).map(([k, v]) => check(`plan ${k}`, JSON.stringify(got[k] ?? (typeof v === "object" ? {} : 0)) === JSON.stringify(v), `${JSON.stringify(got[k] ?? 0)}, expected ${JSON.stringify(v)}${k === "updates" && aside ? ` (and ${aside} goals' Progress set aside)` : ""}`));
}

function spentOf(spent) {
  const sum = (pred) => Object.entries(spent.byNote).filter(([note]) => pred(note)).reduce((a, [, v]) => ({ calls: a.calls + v.calls, ms: a.ms + Math.round(v.ms), chars: a.chars + v.chars }), { calls: 0, ms: 0, chars: 0 });
  return { calls: spent.calls, properties: sum((n) => n !== "pull: wording"), bodies: sum((n) => n === "pull: wording") };
}

function agentReads({ dir, ctx, cli, brainJson }) {
  const replies = repliesOf(join(dir, "notion-replies.jsonl"));
  const keys = Object.keys(cli(["sync", "properties"]).json?.data?.databases ?? {});
  const tracked = cli(["sync", "tracked"]).json?.data?.tracked ?? [];
  const want = expectedReads({ ...seedOf(ctx), keys, tracked, documentAsked: brainJson.notion.tasks?.properties?.document_asked || null });
  return { replies, read: readMeasure({ want, got: replies.pages }) };
}

function sessionMeasures(session) {
  return { ms: session?.ms ?? null, usage: usageOf(session), mcp_calls: session?.notion?.mcp_calls ?? null, guard: session?.notion?.guard ?? null, error: session?.error ?? null };
}

export function trialScenarios() {
  return [
    {
      id: "trial-program-pull", title: "CC-529 trial: a program reads every database the pull reads, through the guard", run: "none", trial: true, reads: ["notion", "git"],
      async judge({ cli, ctx, brainJson, dir, newGuard }) {
        const guard = newGuard(join(dir, "calls.log"));
        const pull = await programPull({ call: guard.call, cli, brainJson, folder: join(dir, "program"), seed: seedOf(ctx) });
        const m = saveMeasures(dir, { path: "program", kind: "pull", ms: pull.ms, bodies_ms: pull.bodies_ms, spent: spentOf(pull.spent), rows: { expected: pull.measure.expected, read: pull.measure.read, missed: pull.measure.missed, duplicates: pull.duplicates }, databases: pull.read.by, model_chars: 0 });
        return [check("no row the pull reads is missed", m.rows.missed.length === 0, `${m.rows.read} rows read, ${m.rows.expected} expected, ${m.rows.missed.length} missed`),
          check("no row is read twice", m.rows.duplicates.length === 0, `${m.rows.duplicates.length} read twice`),
          ...planChecks(pull.plan, ctx)];
      },
    },
    {
      id: "trial-program-publish", title: "CC-529 trial: a program writes the render's properties, reads back, holds your edit, and resumes an interrupted save", run: "none", trial: true, reads: ["notion", "git"],
      async judge({ cli, ctx, brainJson, rows, dir, world, newGuard, reset, git }) {
        const guard = newGuard(join(dir, "calls.log"));
        const edits = applyEdits({ brain: world.brain, cli, git });
        const expected = expectedChanges(edits);
        const yourEdit = async () => guard.call("PATCH", `/pages/${expected.yours.page}`, { properties: { Summary: { rich_text: [{ type: "text", text: { content: YOUR_EDIT } }] } } }, "trial: your edit");
        let measures;
        try {
          const result = await programPublish({ call: guard.call, cli, brainJson, folder: join(dir, "program"), now: new Date().toISOString(), seed: seedOf(ctx), yourEdit, stopAfter: STOP_AFTER });
          const after = (await readRows(guard, ctx.state)).rows;
          const judged = againstPlan(fieldChanges(rows, after), expected);
          const undone = await undo({ call: guard.call, journal: journalAt(result.journal.file) });
          const restored = fieldChanges(rows, (await readRows(guard, ctx.state)).rows);
          const ledger = result.journal.entries().reduce((n, e) => ({ ...n, [e.state]: (n[e.state] ?? 0) + 1 }), {});
          measures = saveMeasures(dir, {
            path: "program", kind: "publish", ms: result.ms, pull_ms: result.pull.ms, rows: { expected: result.pull.measure.expected, read: result.pull.measure.read, missed: result.pull.measure.missed, duplicates: result.pull.duplicates }, spent: spentOf(result.spent), items: result.items, sent: result.sent, written: result.written, created: result.created, found: result.found,
            conflicts: result.conflicts, mismatched: result.mismatched, left_to_agent: result.left, waiting: result.waiting, failed: result.failed, interrupted: result.interrupted, resumed: result.resumed, recorded: result.recorded,
            plan: judged, counts: { before: rowCounts(rows), after: rowCounts(after) }, ledger, undo: { restored: undone.restored.length, limits: undone.limits, left: restored.changes.filter((c) => !(c.page === expected.yours.page && c.property === "Summary")).map((c) => ({ page: c.page, property: c.property })), your_edit_left: restored.changes.some((c) => c.page === expected.yours.page && c.property === "Summary"), left_added: restored.added.length }, model_chars: 0,
          });
        } finally { await reset("after trial-program-publish, so the space is the seed again"); }
        const p = measures.plan;
        return [check("every planned field is written", p.missing.length === 0 && p.wrong.length === 0 && p.creates_missing.length === 0, `${p.as_planned} of ${p.planned_fields}; missing ${p.missing.length + p.creates_missing.length}, wrong ${p.wrong.length}`),
          check("no field outside the plan changes", p.extra.length === 0 && p.unplanned.length === 0, `${p.extra.length} fields, ${p.unplanned.length} rows`),
          check("no page is made twice", p.duplicates.length === 0, `${p.duplicates.length} duplicates`),
          check("your edit made after the pull stays", p.your_edit?.kept === true, JSON.stringify(p.your_edit)),
          check("the interrupted save is settled by reading Notion, not by sending again", measures.interrupted && measures.resumed.resent.length === 0 && measures.resumed.settled.length + measures.resumed.found.length >= 1, JSON.stringify({ interrupted: measures.interrupted, settled: measures.resumed?.settled.length, resent: measures.resumed?.resent.length })),
          check("every write read back as sent", measures.mismatched.length === 0, `${measures.mismatched.length} differ`)];
      },
    },
    {
      id: "trial-agent-pull", title: "CC-529 trial: today's path, the agent pulls through the Notion connection", run: "agent", cwd: "brain", trial: true, timeout: 2400,
      prompt: () => PULL_PROMPT,
      async judge({ session, world, dir, ctx, cli, brainJson, startedAt }) {
        const { replies, read } = agentReads({ dir, ctx, cli, brainJson });
        const pull = pullRecord(world.brain);
        saveMeasures(dir, { path: "agent", kind: "pull", ...sessionMeasures(session), notion_replies: { calls: replies.calls, chars: replies.chars, ...splitBodies(replies.byTool), logged: replies.file }, rows: { expected: read.expected, read: read.read, missed: read.missed }, pull: pull?.snapshot ?? null });
        return [check("Notion was read in this session", pull !== null && pull.snapshot.read_from >= `${startedAt.slice(0, 19)}Z`, pull ? `read from ${pull.snapshot.read_from}` : "no pull recorded"),
          check("no row the pull reads is missed", read.missed.length === 0, `${read.read} rows read, ${read.expected} expected, ${read.missed.length} missed`),
          check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`)];
      },
    },
    {
      id: "trial-agent-publish", title: "CC-529 trial: today's path, the agent pulls and publishes the same edits through the Notion connection", run: "agent", cwd: "brain", trial: true, timeout: 2400,
      async before({ brain, cli, git, guard, ctx, dir }) {
        const edits = applyEdits({ brain, cli, git });
        const rows = (await readRows(guard, ctx.state)).rows;
        const expected = expectedChanges(edits);
        await guard.call("PATCH", `/pages/${expected.yours.page}`, { properties: { Summary: { rich_text: [{ type: "text", text: { content: YOUR_EDIT } }] } } }, "trial: your edit");
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, "trial-before.json"), JSON.stringify({ expected, rows }));
      },
      prompt: () => PUBLISH_PROMPT,
      async judge({ session, rows, world, dir, ctx, cli, brainJson }) {
        const file = join(dir, "trial-before.json");
        if (!existsSync(file)) return [check("the trial's edits were made before the session", false, "trial-before.json is missing")];
        const { expected, rows: before } = JSON.parse(readFileSync(file, "utf8"));
        const judged = againstPlan(fieldChanges(before, rows), expected);
        const { replies, read } = agentReads({ dir, ctx, cli, brainJson });
        const pull = pullRecord(world.brain);
        saveMeasures(dir, { path: "agent", kind: "publish", ...sessionMeasures(session), notion_replies: { calls: replies.calls, chars: replies.chars, ...splitBodies(replies.byTool), logged: replies.file }, rows: { expected: read.expected, read: read.read, missed: read.missed },
          plan: judged, counts: { before: rowCounts(before), after: rowCounts(rows) }, published_at: pull?.published_at ?? null, ledger: "the pull record and each note's notion_published: what was sent, not what the page held before", interrupted: "not measured in this path", model_chars: replies.chars });
        return [check("every planned field is written", judged.missing.length === 0 && judged.wrong.length === 0 && judged.creates_missing.length === 0, `${judged.as_planned} of ${judged.planned_fields}; missing ${judged.missing.length + judged.creates_missing.length}, wrong ${judged.wrong.length}`),
          check("no field outside the plan changes", judged.extra.length === 0 && judged.unplanned.length === 0, `${judged.extra.length} fields, ${judged.unplanned.length} rows`),
          check("no page is made twice", judged.duplicates.length === 0, `${judged.duplicates.length} duplicates`),
          check("your edit made after the edits stays", judged.your_edit?.kept === true, JSON.stringify(judged.your_edit))];
      },
    },
  ];
}
