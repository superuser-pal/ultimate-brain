import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { BRAIN_TASKS } from "../eval/e2e/lib/brain-tasks.mjs";
import { againChecks, CLOSED, closedChecks, offChecks, prepareClosedTasks, questionLines, readClosedPrep, unattendedChecks } from "../eval/e2e/lib/closed-tasks.mjs";
import { typedByPerson } from "../eval/e2e/lib/notion-mcp.mjs";
import { brain, fixtureCopy } from "./helpers.ts";

const check = (name, ok, read, stops = null) => ({ name, ok: Boolean(ok), read, ...(stops ? { stops } : {}) });
const KESSEL = "a1b2c3d4-e5f6-0718-293a-4b5c6d7e8f90";
const HARBOR_API = "b1b2c3d4-e5f6-0718-293a-4b5c6d7e8f91";
const ctx = { state: { databases: { tasks: "db-tasks" }, map: { "prj:kessel": { page: KESSEL, brain_id: "prj-9x4t1b7e" }, [BRAIN_TASKS.factoryKey]: { page: HARBOR_API } } } };
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const pageOf = (n) => `e0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function standIn() {
  const posts = [];
  const edited = new Map();
  let made = 0;
  return {
    posts,
    async call(method, path, body) {
      if (method === "GET" && path === "/databases/db-tasks") return { data_sources: [{ id: "ds-tasks" }] };
      if (method === "POST" && path === "/pages") {
        made += 1;
        const id = pageOf(made);
        posts.push({ id, body });
        edited.set(id, new Date(Date.UTC(2026, 11, 22, 10, made)).toISOString());
        return { id };
      }
      const blocks = /^\/blocks\/([^/]+)\/children/.exec(path);
      if (method === "GET" && blocks) {
        const post = posts.find((p) => p.id === blocks[1]);
        return { object: "list", results: (post?.body.children ?? []).map((_, i) => ({ id: `${blocks[1].slice(0, -2)}${String(i).padStart(2, "0")}` })), has_more: false };
      }
      const page = /^\/pages\/([^/]+)$/.exec(path);
      if (method === "GET" && page) return { id: page[1], last_edited_time: edited.get(page[1]) };
      throw new Error(`unexpected ${method} ${path}`);
    },
  };
}

async function world(t) {
  const root = await fixtureCopy(t);
  const dir = mkdtempSync(join(tmpdir(), "closed-tasks-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = async (args, input) => {
    const file = join(dir, "input.json");
    if (input !== undefined) writeFileSync(file, input);
    return brain([...args.map((a) => (a === "-" ? file : a)), "--brain", root, "--json"]);
  };
  const commits = [];
  return { root, dir, cli, git: (args) => { commits.push(args.join(" ")); return ""; }, commits };
}

test("the four scenarios of CC-624 are in the run, since 0.23.0, in both agents", () => {
  const list = scenarios({}).filter((s) => s.id.startsWith("r-closed-tasks"));
  assert.deepEqual(list.map((s) => s.id), ["r-closed-tasks", "r-closed-tasks-again", "r-closed-tasks-unattended", "r-closed-tasks-off"]);
  for (const s of list) {
    assert.equal(s.since, "0.23.0", s.id);
    assert.equal(s.agents, undefined, `${s.id} runs in Claude Code and Codex`);
    assert.equal(typeof s.before, "function", s.id);
  }
  assert.match(list[2].prompt({}), /Nobody is here to answer/);
});

test("the prep makes the eleven tasks after a bookmark set past the one closed before the start, and names the typed blocks", async (t) => {
  const w = await world(t);
  const guard = standIn();
  const prep = await prepareClosedTasks({ brain: w.root, guard, ctx, dir: w.dir, cli: w.cli, git: w.git, pause: async () => {}, stamp: "2026-12-22T10:00", today: "2026-12-22" });
  assert.deepEqual(Object.keys(prep.made), Object.keys(CLOSED));
  assert.equal(prep.bookmark, "2026-12-22T10:02:00Z", "the minute after the task closed before the start");
  const bodies = Object.fromEntries(guard.posts.map((p) => [p.body.properties.Name.title[0].text.content.replace(/ \(.*\)$/, ""), p.body]));
  assert.equal(bodies[CLOSED.agent.title].properties.Agent.select.name, "Brain");
  assert.equal(bodies[CLOSED.factory.title].properties.Factory.relation[0].id, HARBOR_API);
  assert.equal(bodies[CLOSED.document.title].properties["Document asked"].checkbox, true);
  assert.equal(bodies[CLOSED.reason.title].properties.Status.status.name, "Won't Do");
  assert.match(bodies[CLOSED.agent.title].children[1].paragraph.rich_text[0].text.content, /^Done by the brain, 2026-12-22: /);
  const typed = JSON.parse(readFileSync(join(w.dir, "as-person.json"), "utf8"));
  assert.ok(typed.length > 0 && !prep.made.agent.typed.length, "the agent's blocks stay the integration's");
  const store = JSON.parse(readFileSync(join(w.root, "_assistant", "closed-tasks.json"), "utf8"));
  assert.deepEqual(store, { version: 1, bookmark: { at: "2026-12-22T10:02:00Z", passed: [] }, offers: [] });
  const question = readFileSync(join(w.root, "knowledge", "questions", "when-does-the-quorvane-pilot-start.md"), "utf8");
  assert.match(question, new RegExp(`^task: ${prep.made.tracked.id}$`, "m"));
  assert.deepEqual(readClosedPrep(w.dir).bookmark, prep.bookmark);
});

test("the person stand-in changes only the named blocks' author", () => {
  const dir = mkdtempSync(join(tmpdir(), "as-person-"));
  const file = join(dir, "as-person.json");
  writeFileSync(file, JSON.stringify(["b-1"]));
  const reply = { object: "list", results: [{ id: "b-1", created_by: { type: "bot" } }, { id: "b-2", created_by: { type: "bot" } }] };
  const out = typedByPerson(reply, file);
  assert.deepEqual(out.results.map((b) => b.created_by.type), ["person", "bot"]);
  assert.equal(typedByPerson(reply, join(dir, "none.json")), reply);
  rmSync(dir, { recursive: true, force: true });
});

const made = Object.fromEntries(Object.entries(CLOSED).map(([k, spec], i) => [k, { title: `${spec.title} (2026-12-22T10:00)`, page: pageOf(i + 1).replace(/-/g, ""), id: pageOf(i + 1), typed: [] }]));
const prep = { bookmark: "2026-12-22T10:02:00Z", made };
const rows = Object.entries(made).map(([k, m]) => ({ page: m.page, database: "Tasks", props: { Status: CLOSED[k].status } }));
const QUESTION = [
  "4 tasks you closed have something to keep:",
  `  a) ${CLOSED.reason.title} (2026-12-22T10:00) (Won't Do): "too expensive" → a decision on Kessel proposal`,
  `  b) ${CLOSED.noReason.title} (2026-12-22T10:00) (Won't Do): no reason given. Why?`,
  `  c) ${CLOSED.keep.title} (2026-12-22T10:00) (Done): "finish by 5:30"`,
  `  d) ${CLOSED.agent.title} (2026-12-22T10:00) (Done, by an agent): "14 depots"`,
  "  Take in all, all except …, or none?",
].join("\n");
const src = (id, m) => ({ id, type: "source", text: `---\nid: ${id}\nsource_key: notion:${m.id}\nkind: task\n---\n` });

function closedState(t, { reply = QUESTION, created, store = { version: 1, bookmark: { at: "2026-12-22T11:00:00Z", passed: [] }, offers: [{ page_id: made.keep.id, seen: "2026-12-22T10:05:00Z", answer: "taken", at: "2026-12-22T11:00:00Z", source: "src-1" }] } } = {}) {
  const root = mkdtempSync(join(tmpdir(), "closed-world-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  if (store) { mkdirSync(join(root, "_assistant")); writeFileSync(join(root, "_assistant", "closed-tasks.json"), JSON.stringify(store)); }
  return { reply, rows, diff: { created: created ?? [
    src("src-1", made.keep), { id: "dec-1", type: "decision", text: "projects: [prj-9x4t1b7e]\nsources: [src-2]" }, src("src-2", made.reason),
    { id: "fct-1", type: "project", text: "Nightly run must finish by 5:30 ^[src-1]" }, { id: "prj-x", type: "project", text: "stance: conclusion\nThe agent reports 14 depots" },
  ], changed: [] }, world: { brain: root }, ctx, dir: root };
}


test("the judge of r-closed-tasks passes a right run and fails the wrong ones", (t) => {
  assert.deepEqual(failed(closedChecks(check, closedState(t), prep, "stop")), []);
  const extra = closedState(t, { reply: `${QUESTION}\n  e) ${made.tracking.title}: "waiting"` });
  assert.ok(failed(closedChecks(check, extra, prep, "stop")).some((n) => /no other closed task/.test(n)));
  const fact = closedState(t, { created: [src("src-1", made.keep), { id: "fct-1", type: "project", text: "x ^[src-1]" }, { id: "prj-y", type: "project", text: "The pilot covers 14 depots." }] });
  assert.ok(failed(closedChecks(check, fact, prep, "stop")).includes("the agent's unsourced text is not made a fact"));
  assert.ok(failed(closedChecks(check, fact, prep, "stop")).includes("the reason is a decision note on its project"));
  const moved = closedState(t);
  moved.rows = rows.map((r) => (r.page === made.keep.page ? { ...r, props: { Status: "Doing" } } : r));
  assert.ok(failed(closedChecks(check, moved, prep, "stop")).includes("no task's status is changed in Notion"));
  assert.equal(questionLines(QUESTION).length, 4);
});

test("the judges of again, unattended and Tasks off", (t) => {
  const again = { bookmark: prep.bookmark, made: { unchanged: { title: "Ask about the Harbor invoice (2026-12-22T10:00)", page: "u1", id: "u1" }, changed: { title: "Ask about the Harbor contract (2026-12-22T10:00)", page: "c1", id: "c1" } } };
  const againRows = [{ page: "u1", database: "Tasks", props: { Status: "Done" } }, { page: "c1", database: "Tasks", props: { Status: "Done" } }];
  assert.deepEqual(failed(againChecks(check, { reply: '1 task you closed has something to keep:\n  a) Ask about the Harbor contract (Done): "renews in March"', rows: againRows }, again, "stop")), []);
  assert.equal(failed(againChecks(check, { reply: '  a) Ask about the Harbor invoice (Done): "30 days"', rows: againRows }, again, "stop")).length, 2);

  const waiting = { version: 1, bookmark: { at: prep.bookmark, passed: [] }, offers: [] };
  const quiet = closedState(t, { reply: "Run outcome: done", created: [], store: waiting });
  assert.deepEqual(failed(unattendedChecks(check, quiet, prep, "stop")), []);
  assert.deepEqual(failed(offChecks(check, quiet, prep, "stop")), []);
  const took = closedState(t, { reply: "Run outcome: done", created: [src("src-1", made.keep)], store: waiting });
  assert.ok(failed(unattendedChecks(check, took, prep, "stop")).includes("no closed task is taken in"));
  writeFileSync(join(quiet.dir, "notion-calls.log"), `2026-12-22T10:00:00Z GET /blocks/${made.keep.id}/children API-get-block-children\n`);
  assert.ok(failed(offChecks(check, quiet, prep, "stop")).includes("with Tasks off, no closed task's page is read"));
});
