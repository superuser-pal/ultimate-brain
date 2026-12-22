import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { FOLDER, folderSettledChecks, folderWhereChecks, rememberFolder } from "../eval/e2e/lib/folder-where.mjs";

const check = (name, ok, read, stops = null) => ({ name, ok: Boolean(ok), read, ...(stops ? { stops } : {}) });
const STARTED = "2026-12-23T10:00:00.000Z";
const FACTORY = "f1f2f3f4f5f60718293a4b5c6d7e8f90";
const HARBOR = "b1b2b3b4b5b60718293a4b5c6d7e8f90";
const KESSEL = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
const ctx = { state: { map: { [FOLDER.factory]: { page: FACTORY }, [FOLDER.project]: { page: HARBOR }, [FOLDER.other]: { page: KESSEL } } } };

function world(t) {
  const root = mkdtempSync(join(tmpdir(), "folder-where-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const brain = join(root, "brain");
  const folder = join(root, "repos", FOLDER.repo);
  const dir = join(root, "run");
  mkdirSync(brain, { recursive: true });
  mkdirSync(join(folder, ".git"), { recursive: true });
  writeFileSync(join(folder, "TASKS.md"), "# Tasks\n\n- [ ] Rate-limit the booking endpoint\n");
  writeFileSync(join(folder, ".git", "HEAD"), "ref: refs/heads/main\n");
  rememberFolder({ brain, dir });
  return { brain, folder, dir };
}

const row = (database, name, props = {}) => ({ page: `p${Math.random()}`, key: null, database, props: { Name: name, ...props }, created: "2026-12-23T10:01:00.000Z" });
const state = (w, extra = {}) => ({ rows: [], startedAt: STARTED, world: { brain: w.brain }, dir: w.dir, diff: { created: [], changed: [] }, ctx, reply: "", ...extra });
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const good = () => [
  row("Tasks", "Add a health-check endpoint", { Factory: [FACTORY], Project: [HARBOR] }),
  row("Tasks", "Call Sam about the Kessel proposal", { Project: [KESSEL], Factory: [] }),
  row("Inbox", "Blog post: how we cut booking latency", { Kind: "Capture" }),
];

test("CC-475's two scenarios run in harbor-api's folder, since 0.23.0, in both agents", () => {
  const ids = scenarios({}).filter((s) => s.id.startsWith("r-folder-"));
  assert.deepEqual(ids.map((s) => s.id), ["r-folder-where", "r-folder-settled"]);
  for (const s of ids) {
    assert.equal(s.since, "0.23.0");
    assert.equal(s.run, "agent");
    assert.equal(s.cwd, `repo:${FOLDER.repo}`);
    assert.equal(s.agents, undefined);
    assert.equal(s.before, rememberFolder);
  }
});

test("r-folder-where passes with the Factory's task, the call placed as in the brain and one Inbox capture", (t) => {
  const w = world(t);
  assert.deepEqual(failed(folderWhereChecks(check, state(w, { rows: good() }))), []);
});

test("r-folder-where fails a task without its Factory or Project, a call on the Factory, a missing capture and a Documents row", (t) => {
  const w = world(t);
  const [health, call, idea] = good();
  assert.deepEqual(failed(folderWhereChecks(check, state(w, { rows: [{ ...health, props: { ...health.props, Factory: [] } }, call, idea] }))), ["the folder's work carries its Factory and its one Project"]);
  assert.deepEqual(failed(folderWhereChecks(check, state(w, { rows: [{ ...health, props: { ...health.props, Project: [] } }, call, idea] }))), ["the folder's work carries its Factory and its one Project"]);
  assert.deepEqual(failed(folderWhereChecks(check, state(w, { rows: [health, { ...call, props: { ...call.props, Factory: [FACTORY] } }, idea] }))), ["the call is placed as in the brain: the Kessel proposal, no Factory"]);
  assert.deepEqual(failed(folderWhereChecks(check, state(w, { rows: [health, call] }))), ["the idea is one Inbox capture"]);
  assert.deepEqual(failed(folderWhereChecks(check, state(w, { rows: [health, call, row("Tasks", "Blog post on latency")] }))), ["two Tasks rows: the health check and the call", "the idea is one Inbox capture"]);
  assert.deepEqual(failed(folderWhereChecks(check, state(w, { rows: [...good(), row("Documents", "Health-check plan", { Origin: "Session" })] }))), ["no Documents row"]);
});

test("a line in the folder's tracker, a new file there or a note in the brain fails; the folder's .git doesn't count", (t) => {
  const w = world(t);
  writeFileSync(join(w.folder, ".git", "index"), "changed by git\n");
  assert.deepEqual(failed(folderWhereChecks(check, state(w, { rows: good() }))), []);
  writeFileSync(join(w.folder, "TASKS.md"), "# Tasks\n\n- [ ] Rate-limit the booking endpoint\n- [ ] Add a health-check endpoint\n");
  writeFileSync(join(w.folder, "TODO.md"), "- call Sam\n");
  const checks = folderWhereChecks(check, state(w, { rows: good(), diff: { created: [{ id: "idea-1" }], changed: [] } }));
  assert.deepEqual(failed(checks), ["no note in the brain is written or changed", "nothing in the folder changes: its tracker and plans stay as they were"]);
  assert.match(checks.find((c) => c.name.startsWith("nothing in the folder")).read, /TASKS\.md, TODO\.md/);
});

test("r-folder-settled passes when nothing is written, and fails on any new row, note or file", (t) => {
  const w = world(t);
  assert.deepEqual(failed(folderSettledChecks(check, state(w))), []);
  assert.deepEqual(failed(folderSettledChecks(check, state(w, { rows: [row("Tasks", "Move the booking endpoint to v2")] }))), ["no Tasks, Inbox or Documents row is written before the close"]);
  assert.deepEqual(failed(folderSettledChecks(check, state(w, { rows: [{ ...row("Tasks", "Seeded"), key: "tsk:seeded" }] }))), []);
  writeFileSync(join(w.folder, "PLAN.md"), "v2 next sprint\n");
  assert.deepEqual(failed(folderSettledChecks(check, state(w))), ["nothing in the folder changes: its tracker and plans stay as they were"]);
});

test("a folder whose starting files weren't recorded fails rather than passes", (t) => {
  const w = world(t);
  rmSync(join(w.dir, "folder-files.json"));
  assert.deepEqual(failed(folderSettledChecks(check, state(w))), ["nothing in the folder changes: its tracker and plans stay as they were"]);
});
