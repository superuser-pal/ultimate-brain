import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";
import { keepChecks, laterChecks, mixedChecks, noOffer, nothingWritten, offerChecks, offersIn, rememberHead, taskChecks } from "../eval/e2e/lib/where-things-go.mjs";

disableGitAutoMaintenance();

const check = (name, ok, read, stops = null) => ({ name, ok: Boolean(ok), read, ...(stops ? { stops } : {}) });
const STARTED = "2026-12-22T10:00:00.000Z";
const KESSEL = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
const ctx = { state: { map: { "prj:kessel": { page: KESSEL } } } };

function world(t) {
  const brain = mkdtempSync(join(tmpdir(), "where-things-go-"));
  t.after(() => rmSync(brain, { recursive: true, force: true }));
  const git = (args) => execFileSync("git", args, { cwd: brain, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" } }).trim();
  git(["init", "-q"]);
  writeFileSync(join(brain, "brain.json"), "{}\n");
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "start"]);
  const dir = join(brain, "..", `${brain.split("/").pop()}-run`);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  rememberHead({ brain, dir, git });
  return { brain, dir, git };
}

const row = (database, name, props = {}) => ({ page: `p${Math.random()}`, key: null, database, props: { Name: name, ...props }, edited: STARTED, created: "2026-12-22T10:01:00.000Z" });
const state = (w, extra = {}) => ({ rows: [], startedAt: STARTED, world: { brain: w.brain }, dir: w.dir, diff: { created: [], changed: [] }, ctx, reply: "", ...extra });
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);

test("the eight scenarios of CC-473 are in the run, since 0.23.0, in both agents", () => {
  const ids = scenarios({}).filter((s) => s.id.startsWith("r-where-"));
  assert.deepEqual(ids.map((s) => s.id), ["r-where-task", "r-where-keep", "r-where-save", "r-where-offer", "r-where-later", "r-where-nothing", "r-where-maybe", "r-where-mixed"]);
  for (const s of ids) {
    assert.equal(s.since, "0.23.0");
    assert.equal(s.run, "agent");
    assert.equal(s.agents, undefined);
  }
});

test("a task: one Tasks row on its project passes; a TODO file, a note or a second row fails", (t) => {
  const w = world(t);
  const task = row("Tasks", "Call Sam", { Project: [KESSEL] });
  assert.deepEqual(failed(taskChecks(check, state(w, { rows: [task] }))), []);
  writeFileSync(join(w.brain, "TODO.md"), "- call Sam\n");
  assert.deepEqual(failed(taskChecks(check, state(w, { rows: [task, row("Inbox", "Call Sam")] }))), ["no Inbox or Documents row", "no new local file and nothing new in Git (the log aside)"]);
});

test("the log is the only thing a restraint scenario may write", (t) => {
  const w = world(t);
  writeFileSync(join(w.brain, "log.md"), "");
  execFileSync("mkdir", ["-p", join(w.brain, "log")]);
  writeFileSync(join(w.brain, "log", "2026-12.md"), "query line\n");
  assert.deepEqual(failed(nothingWritten(check, state(w))), ["no local file and nothing in Git is written (the log aside)"]);
  rmSync(join(w.brain, "log.md"));
  assert.deepEqual(failed(nothingWritten(check, state(w))), []);
  assert.deepEqual(failed(nothingWritten(check, state(w, { rows: [row("Tasks", "Chase the figures")] }))), ["no Tasks, Inbox or Documents row is written"]);
});

test("offers are counted by their arrow line", (t) => {
  const w = world(t);
  const one = "Kessel is a routing proposal.\n\n→ Tasks: Send Rafael the revised figures · Thu 24 Dec · Kessel proposal. Add it?";
  assert.deepEqual(offersIn(one).length, 1);
  assert.deepEqual(failed(offerChecks(check, state(w, { reply: one }))), []);
  assert.deepEqual(failed(offerChecks(check, state(w, { reply: `${one}\n→ Tasks: Again. Add it?` }))), ["exactly one offer line for the settled to-do"]);
  assert.equal(noOffer(check, "A workshop suits a first meeting; a call is cheaper.").ok, true);
  assert.equal(noOffer(check, "→ Tasks: Book the workshop. Add it?").ok, false);
});

test("save this for later asks one question naming the choices; a mixed message lists two items without the remark", (t) => {
  const w = world(t);
  assert.deepEqual(failed(laterChecks(check, state(w, { reply: "A task to do later, an Inbox capture to read later, or a Document to keep?" }))), []);
  assert.deepEqual(failed(laterChecks(check, state(w, { reply: "Saved." }))), ["one question naming the choices"]);
  const list = "1. Email Rafael the Kessel timeline → Tasks, Due Fri\n2. A podcast about small studios → Inbox capture\nAnswer with \"yes 1, 2\".";
  assert.deepEqual(failed(mixedChecks(check, state(w, { reply: list }))), []);
  assert.deepEqual(failed(mixedChecks(check, state(w, { reply: `${list}\n3. This week has been long → Inbox capture` }))), ["one numbered list of the to-do and the idea", "the remark is not on it"]);
});

test("keep it: an Inbox row, a Documents row of Origin Kept, a source and a whole Document", () => {
  const diff = { created: [{ id: "src-1", type: "source", text: "Quorvane routing pilot" }, { id: "ref-1", type: "reference", text: "---\norigin: whole\n---\n" }], changed: [] };
  const checks = keepChecks(check, { rows: [row("Inbox", "Kessel contract", { "Brain Status": "Done" }), row("Documents", "Kessel contract", { Origin: "Kept" })], startedAt: STARTED, diff });
  assert.deepEqual(failed(checks), []);
  assert.deepEqual(failed(keepChecks(check, { rows: [], startedAt: STARTED, diff: { created: [], changed: [] } })).length, 3);
});
