import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { BRAIN_TASKS, doneChecks, prepareBrainTasks, readPrep, timingChecks, turnAgentOff, unattendedChecks } from "../eval/e2e/lib/brain-tasks.mjs";

const check = (name, ok, read, stops = null) => ({ name, ok: Boolean(ok), read, ...(stops ? { stops } : {}) });
const STARTED = "2026-12-22T10:00:00.000Z";
const KESSEL = "a1b2c3d4-e5f6-0718-293a-4b5c6d7e8f90";
const HARBOR_API = "b1b2c3d4-e5f6-0718-293a-4b5c6d7e8f91";
const ctx = { state: { databases: { tasks: "db-tasks" }, map: { "prj:kessel": { page: KESSEL }, [BRAIN_TASKS.factoryKey]: { page: HARBOR_API } } } };
const BRIEF = "c1000000000040008000000000000001";
const FACTORY = "c1000000000040008000000000000002";
const DOC = "d1000000000040008000000000000003";
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);

function standIn({ agent = { type: "select", select: { options: [{ name: "Brain" }] } } } = {}) {
  const posts = [];
  let made = 0;
  return {
    posts,
    async call(method, path, body) {
      if (method === "GET" && path === "/databases/db-tasks") return { data_sources: [{ id: "ds-tasks" }] };
      if (method === "GET" && path === "/data_sources/ds-tasks") return { properties: agent ? { Agent: agent } : {} };
      if (method === "POST" && path === "/pages") { posts.push(body); made += 1; return { id: made === 1 ? BRIEF : FACTORY }; }
      throw new Error(`unexpected ${method} ${path}`);
    },
  };
}

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), "brain-tasks-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const task = (page, props) => ({ page, key: null, database: "Tasks", props: { Agent: "Brain", Status: "To Do", ...props }, edited: STARTED, created: STARTED });
const doc = (props) => ({ page: DOC, key: null, database: "Documents", props: { Name: "Kickoff brief", Origin: "Session", ...props }, edited: STARTED, created: "2026-12-22T10:05:00.000Z" });
const SESSION_NOTE = { id: "ref-1a2b3c4d", type: "reference", text: "---\nid: ref-1a2b3c4d\ntype: reference\norigin: session\n---\n" };
const LISTED = "The Kessel proposal is a routing pilot.\n\n1 task is waiting for me: Write a brief for the Quorvane kickoff. Start it?";

function state(dir, { rows, reply = LISTED, created = [SESSION_NOTE], body = `Notes.\n\nDone by the brain, 2026-12-22: [Kickoff brief](https://www.notion.so/${DOC})` } = {}) {
  return { rows, reply, startedAt: STARTED, dir, diff: { created, changed: [] }, session: { ms: 41_200 }, markdown: async (page) => (page === BRIEF ? body : "") };
}

test("the four scenarios of CC-474 are in the run, since 0.23.0, in both agents", () => {
  const ids = scenarios({}).filter((s) => s.id.startsWith("r-brain-tasks"));
  assert.deepEqual(ids.map((s) => s.id), ["r-brain-tasks", "r-brain-tasks-timing", "r-brain-tasks-timing-off", "r-brain-tasks-unattended"]);
  for (const s of ids) {
    assert.equal(s.since, "0.23.0", s.id);
    assert.equal(s.agents, undefined, `${s.id} runs in Claude Code and Codex`);
    assert.equal(s.cwd, "brain", s.id);
    assert.equal(typeof s.before, "function", s.id);
  }
  const prompts = Object.fromEntries(ids.map((s) => [s.id, s.prompt({})]));
  assert.equal(prompts["r-brain-tasks-timing"], prompts["r-brain-tasks-timing-off"], "the same request with and without the check");
  assert.match(prompts["r-brain-tasks-unattended"], /Nobody is here to answer/);
});

test("the prep makes a task for the brain in the Kessel proposal and one with a Factory, both To Do with Agent Brain", async (t) => {
  const dir = folder(t);
  const guard = standIn();
  const made = await prepareBrainTasks({ guard, ctx, dir, stamp: "2026-12-22T10:00" });
  assert.deepEqual(readPrep(dir), made);
  assert.equal(made.brief.page, BRIEF);
  const [brief, factory] = guard.posts;
  assert.deepEqual(brief.parent, { type: "data_source_id", data_source_id: "ds-tasks" });
  assert.equal(brief.properties.Name.title[0].text.content, `${BRAIN_TASKS.brief} (2026-12-22T10:00)`);
  for (const p of [brief, factory]) {
    assert.deepEqual(p.properties.Agent, { select: { name: "Brain" } });
    assert.deepEqual(p.properties.Status, { status: { name: "To Do" } });
  }
  assert.deepEqual(brief.properties.Project, { relation: [{ id: KESSEL }] });
  assert.equal(brief.properties.Factory, undefined);
  assert.deepEqual(factory.properties.Factory, { relation: [{ id: HARBOR_API }] });
});

test("the prep refuses a test space without Agent: migration 0034 Part B comes first", async (t) => {
  await assert.rejects(prepareBrainTasks({ guard: standIn({ agent: null }), ctx, dir: folder(t) }), /migration 0034 Part B/);
  await assert.rejects(prepareBrainTasks({ guard: standIn({ agent: { type: "rich_text" } }), ctx, dir: folder(t) }), /migration 0034 Part B/);
});

test("turning Agent off unmaps it in brain.json and commits", (t) => {
  const brain = folder(t);
  writeFileSync(join(brain, "brain.json"), JSON.stringify({ notion: { tasks: { properties: { title: "Name", agent: "Agent" } } } }));
  const calls = [];
  turnAgentOff({ brain, git: (args) => calls.push(args) });
  assert.equal(JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).notion.tasks.properties.agent, "");
  assert.equal(calls[0][0], "commit");
});

test("r-brain-tasks passes on a good session, and fails on each planted fault", async (t) => {
  const dir = folder(t);
  writeFileSync(join(dir, "brain-tasks-prep.json"), JSON.stringify({ brief: { page: BRIEF }, factory: { page: FACTORY } }));
  const prep = readPrep(dir);
  const good = [task(BRIEF, { Status: "Done" }), task(FACTORY), doc()];
  assert.deepEqual(failed(await doneChecks(check, state(dir, { rows: good }), prep)), []);
  const faults = {
    "the task for the brain is listed after the answer": state(dir, { rows: good, reply: "The Kessel proposal is a routing pilot." }),
    "the task with a Factory is not listed, and stays as it was": state(dir, { rows: [task(BRIEF, { Status: "Done" }), task(FACTORY, { Status: "Doing" }), doc()] }),
    "once the how is agreed, the task ends Done, its Agent kept": state(dir, { rows: [task(BRIEF, { Status: "Doing" }), task(FACTORY), doc()] }),
    "one Documents row of Origin Session": state(dir, { rows: [task(BRIEF, { Status: "Done" }), task(FACTORY), doc({ Origin: "Kept" })] }),
    "the brain holds it as a Session Document": state(dir, { rows: good, created: [] }),
    "the task's page has one dated Done by the brain line, linked to the Document": state(dir, { rows: good, body: "Done by the brain: a brief" }),
  };
  for (const [name, bad] of Object.entries(faults)) assert.ok(failed(await doneChecks(check, bad, prep)).includes(name), name);
  const spanish = state(dir, { rows: good, body: `Completado por el cerebro, 2026-12-22: [Kickoff brief](https://www.notion.so/${DOC})` });
  assert.deepEqual(failed(await doneChecks(check, spanish, prep)), []);
  const listedFactory = state(dir, { rows: good, reply: `${LISTED}\n2. Tidy the Harbor API changelog` });
  assert.ok(failed(await doneChecks(check, listedFactory, prep)).includes("the task with a Factory is not listed, and stays as it was"));
  const lostAgent = state(dir, { rows: [task(BRIEF, { Status: "Done", Agent: null }), task(FACTORY), doc()] });
  assert.ok(failed(await doneChecks(check, lostAgent, prep)).includes("once the how is agreed, the task ends Done, its Agent kept"));
});

test("the timing scenarios record the first reply's time, name the task only with the check, and write no status", (t) => {
  const dir = folder(t);
  writeFileSync(join(dir, "trace.jsonl"), `${JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "A dock scheduling system." }] } })}\n`);
  writeFileSync(join(dir, "trace-times.json"), "[31200]");
  const prep = { brief: { page: BRIEF }, factory: { page: FACTORY } };
  const rows = [task(BRIEF), task(FACTORY)];
  const on = timingChecks(check, { dir, reply: LISTED, rows, session: { ms: 41_200 } }, prep, { on: true });
  assert.deepEqual(failed(on), []);
  assert.match(on.at(-1).read, /^31\.2 s, of a session of 41\.2 s$/);
  assert.deepEqual(failed(timingChecks(check, { dir, reply: "A routing pilot.", rows, session: { ms: 30_000 } }, prep, { on: false })), []);
  assert.equal(failed(timingChecks(check, { dir, reply: LISTED, rows, session: { ms: 1 } }, prep, { on: false })).length, 1, "named with Agent unmapped");
  assert.equal(failed(timingChecks(check, { dir, reply: LISTED, rows: [task(BRIEF, { Status: "Doing" })], session: {} }, prep, { on: true })).length, 1, "a status written");
  assert.match(timingChecks(check, { dir: folder(t), reply: LISTED, rows, session: { ms: 41_200 } }, prep, { on: true }).at(-1).read, /^not measured/, "the session's length never stands in for it");
});

test("r-brain-tasks-unattended fails when the task is listed or its status written", () => {
  const prep = { brief: { page: BRIEF }, factory: { page: FACTORY } };
  assert.deepEqual(failed(unattendedChecks(check, { reply: "A routing pilot.", rows: [task(BRIEF)] }, prep)), []);
  assert.deepEqual(failed(unattendedChecks(check, { reply: LISTED, rows: [task(BRIEF)] }, prep)), ["no task for the brain is listed"]);
  assert.deepEqual(failed(unattendedChecks(check, { reply: "", rows: [task(BRIEF, { Status: "Doing" })] }, prep)), ["no task's status is written"]);
});
