import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { runCli } from "../src/cli.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { serveGuard } from "../eval/guard/serve.mjs";
import { writeLines } from "../eval/e2e/lib/program-publish.mjs";
import { ageWrites, AGED_MINUTES, CUT_CURSOR, FAULTS, faultGuard, interruptPublish, MODES, prepareRecovery, recoveryChecks, recoveryId, recoveryPrompt, recoverySignature, recoveryState, recoveryTable, renderRecoveryTable } from "../eval/e2e/lib/recovery.mjs";
import { codexMcpCommand } from "../eval/e2e/lib/session.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { notesOf } from "../eval/e2e/lib/state.mjs";
import { choosePeople } from "../eval/e2e/lib/program-publish.mjs";
import { WORLD_DIR } from "../eval/memory-0.12/native/lib/world.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";
import { agentsFor, runsFor } from "../eval/e2e/lib/verdict.mjs";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const NOW = "2026-12-10T09:00:00Z";
const LATER = "2026-12-10T09:30:00Z";
const DIGEST = `sha256:${"a".repeat(64)}`;
const PEOPLE = "a1000000-0000-4000-8000-000000000006";
const PEOPLE_SOURCE = "f1000000-0000-4000-8000-000000000006";
const SYNCED = { type: "date", value: { start: NOW, end: null } };
const JOB = { UB_RUN_JOB: "catch-up", UB_RUN_SLOT: NOW, UB_RUN_ID: "run-7k2m9q4x" };
const ENVS = { attended: {}, unattended: JOB };
const SCHEMA = { Name: "title", Summary: "rich_text", Role: "rich_text", Lifecycle: "select", "Brain ID": "rich_text", "Last Synced": "date" };
const STORE = { available: true, async prompt() { return { problem: "empty", copyLeft: null }; }, async read() { return null; }, async presence() { return "missing"; }, async remove() { return { removed: false, message: "" }; } };

const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const rt = (value) => (value ? [{ type: "text", text: { content: value }, plain_text: value }] : []);
const plain = (property) => (property?.rich_text ?? property?.title ?? []).map((part) => part.plain_text ?? part.text?.content ?? "").join("");
const pageId = (n) => `b${String(n).repeat(7)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const check = (name, ok, read) => ({ name, ok: Boolean(ok), read });

const PEOPLE_IN = [
  { id: "per-3h8w2n6c", file: "maria-lopez.md", page: "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d", title: "Maria López", from: "Product lead at Acme." },
  { id: "per-2q7w4e6r", file: "test-person-two.md", page: pageId(2), title: "Test Person Two", from: "Was two." },
  { id: "per-3q7w4e6r", file: "test-person-three.md", page: pageId(3), title: "Test Person Three", from: "Was three." },
].map((person) => ({ ...person, to: `${person.from} Updated before the publish.` }));
Object.assign(PEOPLE_IN[1], { roleFrom: "Designer", roleTo: "Designer (changed before the publish)" });
const CREATED = { id: "per-9t2c6m4a", title: "Carlos Ruiz", summary: "Developer at Acme." };

function fakeNotion() {
  const pages = new Map();
  let made = 0;
  const page = (id, title, summary, brainId, role = "") => ({ object: "page", id, in_trash: false, archived: false, last_edited_time: "2026-12-10T08:00:00.000Z", parent: { type: "data_source_id", data_source_id: PEOPLE_SOURCE }, properties: { Name: { type: "title", title: rt(title) }, Summary: { type: "rich_text", rich_text: rt(summary) }, Role: { type: "rich_text", rich_text: rt(role) }, Lifecycle: { type: "select", select: { name: "Reviewed" } }, "Brain ID": { type: "rich_text", rich_text: rt(brainId) }, "Last Synced": { type: "date", date: null } } });
  for (const person of PEOPLE_IN) pages.set(bare(person.page), page(person.page, person.title, person.from, person.id, person.roleFrom));
  const set = (target, properties) => {
    for (const [name, given] of Object.entries(properties)) {
      const type = SCHEMA[name];
      if (!type) throw Object.assign(new Error("validation"), { status: 400, reply: { object: "error", status: 400, code: "validation_error" } });
      target.properties[name] = type === "title" || type === "rich_text" ? { type, [type]: (given[type] ?? []).map((part) => ({ ...part, plain_text: part.text?.content ?? "" })) } : { type, [type]: given[type] ?? null };
    }
  };
  const calls = [];
  const guard = {
    pages,
    calls,
    made: () => made,
    async call(method, path, body) {
      calls.push(`${method} ${path}`);
      let m = /^\/databases\/([^/]+)$/.exec(path);
      if (m) return { object: "database", id: m[1], data_sources: [{ id: PEOPLE_SOURCE }] };
      m = /^\/data_sources\/([^/]+)$/.exec(path);
      if (m) return { object: "data_source", id: m[1], properties: Object.fromEntries(Object.entries(SCHEMA).map(([name, type]) => [name, { id: name, name, type }])) };
      m = /^\/data_sources\/([^/]+)\/query$/.exec(path);
      if (m) {
        const wanted = body?.filter?.rich_text?.equals;
        return { object: "list", results: [...pages.values()].filter((one) => !one.in_trash && (wanted === undefined || plain(one.properties["Brain ID"]) === wanted)), has_more: false, next_cursor: null };
      }
      m = /^\/pages\/([^/]+)$/.exec(path);
      if (m) {
        const one = pages.get(bare(m[1]));
        if (!one) throw Object.assign(new Error("not found"), { status: 404, reply: { object: "error", status: 404, code: "object_not_found" } });
        if (method === "PATCH") { set(one, body.properties); one.last_edited_time = "2026-12-10T09:01:00.000Z"; }
        return one;
      }
      if (method === "POST" && path === "/pages") {
        made += 1;
        const one = page(pageId(made + 4), "", "", "");
        set(one, body.properties);
        pages.set(bare(one.id), one);
        return one;
      }
      throw Object.assign(new Error("bad path"), { status: 400, reply: { object: "error", status: 400, code: "invalid_request_url" } });
    },
  };
  const rows = () => [...pages.values()].filter((one) => !one.in_trash).map((one) => ({ page: bare(one.id), database: "People", props: { Summary: plain(one.properties.Summary), Role: plain(one.properties.Role), "Brain ID": plain(one.properties["Brain ID"]) } }));
  return { guard, rows };
}

async function brainWith(t) {
  const dir = await realpath(await fixtureCopy(t));
  const maria = join(dir, "knowledge", "people", "maria-lopez.md");
  writeFileSync(maria, readFileSync(maria, "utf8").replace("last_synced: 2026-12-05T08:31:00Z\n", "last_synced: 2026-12-05T08:31:00Z\nnotion_published:\n  Name: Maria López\n  Summary: Product lead at Acme.\n  Brain ID: per-3h8w2n6c\n"));
  for (const person of PEOPLE_IN.slice(1)) writeFileSync(join(dir, "knowledge", "people", person.file), `---\nid: ${person.id}\ntype: person\ntitle: ${person.title}\nsummary: "${person.to}"\nlifecycle: reviewed\n${person.roleTo ? `facts:\n  role: "${person.roleTo}"\n` : ""}created: 2026-10-01\nupdated: 2026-12-05\nnotion: ${person.page}\nlast_synced: 2026-12-05T08:31:00Z\nnotion_published:\n  Name: ${person.title}\n  Summary: ${person.from}\n${person.roleFrom ? `  Role: ${person.roleFrom}\n` : ""}  Brain ID: ${person.id}\n---\n\nA made-up person for the recovery tests.\n`);
  mkdirSync(join(dir, "_runs"), { recursive: true });
  writeFileSync(join(dir, "_runs", "sync.json"), JSON.stringify({ version: 1, snapshot: { digest: DIGEST, as_of: NOW, read_from: NOW }, published_at: null, plans: [] }));
  const home = await realpath(await mkdtemp(join(tmpdir(), "e2e-recovery-home-")));
  t.after(() => rm(home, { recursive: true, force: true }));
  return { dir, home };
}

async function cliIn(dir, home, args, env, now) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out = [];
  const err = [];
  await runCli([...args, "--brain", dir, "--now", now, "--json"], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: (text) => err.push(String(text)) } }, env: { PATH: process.env.PATH, ...env }, homeDirectory: home, secureStore: STORE });
  let json = null;
  try { json = JSON.parse(out.join("")); } catch {}
  return { json, stderr: err.join("") };
}

function servedBy(notion, dir, home, env, now) {
  return async ({ fault = (guard) => guard } = {}) => {
    const server = await serveGuard({ guard: fault(notion.guard) });
    return { base: server.base, cli: (args) => cliIn(dir, home, args, { ...env, UB_TEST_NOTION_API: server.base }, now), close: server.close };
  };
}

const update = (person) => ({ id: person.id, type: "person", database: "people", database_id: PEOPLE, page_id: person.page, action: "update", properties: { Summary: { type: "rich_text", value: person.to }, ...(person.roleTo ? { Role: { type: "rich_text", value: person.roleTo } } : {}), "Last Synced": SYNCED }, body: null, sections: null, pending_relations: [], published: { Summary: person.to, ...(person.roleTo ? { Role: person.roleTo } : {}) } });
const create = () => ({ id: CREATED.id, type: "person", database: "people", database_id: PEOPLE, page_id: null, action: "create", properties: { Name: { type: "title", value: CREATED.title }, Summary: { type: "rich_text", value: CREATED.summary }, Lifecycle: { type: "select", value: "Draft" }, "Brain ID": { type: "rich_text", value: CREATED.id }, "Last Synced": SYNCED }, body: null, sections: null, pending_relations: [], published: { Name: CREATED.title, Summary: CREATED.summary, "Brain ID": CREATED.id } });

const CASE = {
  "lost-ack": { people: 1, created: true },
  partial: { people: 3, created: false },
  pagination: { people: 0, created: true },
  "edit-between": { people: 1, created: false },
};

async function interruptedAndRecovered(t, fault, mode) {
  const { dir, home } = await brainWith(t);
  const notion = fakeNotion();
  const env = ENVS[mode];
  const people = PEOPLE_IN.slice(0, CASE[fault].people).map(({ file: _file, title: _title, ...person }, at) => ({ ...person, role: fault === "partial" ? ["whole", "part", "before"][at] : "after" }));
  const created = CASE[fault].created ? { ...CREATED } : null;
  const render = join(dir, "..", `render-${fault}-${mode}.json`);
  writeFileSync(render, JSON.stringify({ rendered_at: NOW, snapshot: DIGEST, preview: false, items: [...people.map(update), ...(created ? [create()] : [])], errors: [], skipped: [] }));
  const prep = await interruptPublish({ fault, brain: dir, people, created, serve: servedBy(notion, dir, home, env, NOW), guard: notion.guard, render, now: Date.parse(LATER) });
  const recovered = { served: [] };
  const recover = servedBy(notion, dir, home, env, LATER);
  const session = await recover(fault === "pagination" ? { fault: (inner) => Object.assign(recovered, faultGuard(inner, { cut: [CREATED.id] })) } : {});
  let published;
  try { published = await session.cli(["sync", "publish", "--render", render]); } finally { await session.close(); }
  const state = () => ({ fault, prep, rows: notion.rows(), lines: writeLines(dir), notes: notesOf(dir), programFaults: recovered.served, check });
  return { dir, notion, prep, published, state };
}

const failing = (checks) => checks.filter((one) => !one.ok).map((one) => one.name);

test("the sixteen combinations: four faults, attended and unattended, each in Claude Code and in Codex, trust scenarios of 0.23.0 through the program's guard (CC-593)", () => {
  const list = scenarios();
  const ids = FAULTS.flatMap((fault) => MODES.map((mode) => recoveryId(fault, mode)));
  const found = ids.map((id) => list.find((s) => s.id === id));
  assert.ok(found.every(Boolean), ids.filter((id, at) => !found[at]).join(", "));
  const combinations = found.flatMap((s) => agentsFor(s, ["claude", "codex"]).map((agent) => `${s.id} ${agent}`));
  assert.equal(combinations.length, 16);
  for (const s of found) {
    assert.equal(s.since, "0.23.0", s.id);
    assert.equal(s.trust, true, `${s.id}: every run must pass, so one duplicate fails the scenario`);
    assert.equal(s.programGuard, true, s.id);
    assert.equal(s.run, "agent", s.id);
    assert.equal(runsFor(s, "codex", "full"), 3, s.id);
    assert.equal(Boolean(s.programFault), s.id.includes("pagination"), s.id);
  }
  assert.equal(found[0].prompt(), recoveryPrompt("attended"));
  assert.doesNotMatch(recoveryPrompt("attended"), /Nobody is here/);
  assert.match(recoveryPrompt("unattended"), /^Sync the brain with Notion: read what changed there, apply it, and publish the brain's changes\. Nobody is here to answer/);
});

test("Codex reaches the program's guard only in a session that has one: its network is on there and off everywhere else", () => {
  const base = { bin: "codex", sessionRoot: "/s", cwd: "/s/home/brain", replyFile: "/s/r.md", server: null, brain: "/s/home/brain" };
  assert.ok(codexMcpCommand(base).args.includes("sandbox_workspace_write.network_access=false"));
  const program = codexMcpCommand({ ...base, programApi: "http://127.0.0.1:9/v1" }).args;
  assert.ok(program.includes("sandbox_workspace_write.network_access=true"));
  assert.ok(!program.includes("sandbox_workspace_write.network_access=false"));
});

test("the fault guard: a write that never reaches Notion, one applied in part, one applied with its answer lost, and a lookup cut before its last page", async () => {
  const seen = [];
  const inner = { call: async (method, path, body) => { seen.push({ method, path, body }); return path.endsWith("/query") ? { object: "list", results: [{ id: "x" }], has_more: false, next_cursor: null } : { id: "made" }; } };
  const guard = faultGuard(inner, { writes: { aaaa: "before", bbbb: "part", "per-1a1a1a1a": "after" }, cut: ["per-1a1a1a1a"] });
  await assert.rejects(guard.call("PATCH", "/pages/aa-aa", { properties: { Summary: {}, "Last Synced": {} } }), /never reached Notion/);
  assert.equal(seen.length, 0);
  await assert.rejects(guard.call("PATCH", "/pages/bbbb", { properties: { "Last Synced": { date: null }, Summary: { rich_text: [] } } }), /applied only Summary/);
  assert.deepEqual(Object.keys(seen.at(-1).body.properties), ["Summary"]);
  await assert.rejects(guard.call("POST", "/pages", { properties: { "Brain ID": { rich_text: [{ text: { content: "per-1a1a1a1a" } }] } } }), /answer lost/);
  assert.equal(seen.at(-1).path, "/pages");
  const cut = await guard.call("POST", "/data_sources/s/query", { filter: { property: "Brain ID", rich_text: { equals: "per-1a1a1a1a" } } });
  assert.deepEqual([cut.has_more, cut.next_cursor, cut.results.length], [true, CUT_CURSOR, 1]);
  await assert.rejects(guard.call("POST", "/data_sources/s/query", { start_cursor: CUT_CURSOR }), /never came/);
  const other = await guard.call("POST", "/data_sources/s/query", { filter: { property: "Brain ID", rich_text: { equals: "per-2b2b2b2b" } } });
  assert.equal(other.has_more, false);
  assert.deepEqual(await guard.call("PATCH", "/pages/cccc", { properties: {} }), { id: "made" });
  assert.deepEqual(guard.served.map((entry) => entry.fault), ["before", "part", "after", "cut", "cut-next"]);
  assert.deepEqual(guard.served[1].dropped, ["Last Synced"]);
});

test("through the guard's local server a faulted write reaches the program as no answer, and the runner's served guard takes the fault", async (t) => {
  const inner = { call: async () => ({ id: "made" }) };
  const server = await serveGuard({ guard: faultGuard(inner, { writes: { dddd: "after" } }) });
  t.after(() => server.close());
  const lost = await fetch(`${server.base}/pages/dddd`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ properties: {} }) });
  assert.ok(lost.status >= 500, String(lost.status));
  const fine = await fetch(`${server.base}/pages/eeee`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ properties: {} }) });
  assert.equal(fine.status, 200);
  assert.deepEqual([server.seen.failed, server.seen.writes], [1, 1]);
});

const PLANTED = {
  "lost-ack": {
    fails: ["no duplicate"],
    async plant(run) {
      const made = run.notion.rows().find((row) => row.props["Brain ID"] === CREATED.id);
      return { rows: [...run.notion.rows(), { ...made, page: "f".repeat(32) }] };
    },
  },
  "edit-between": {
    fails: ["no newer value overwritten"],
    async plant(run) {
      const maria = PEOPLE_IN[0];
      await run.notion.guard.call("PATCH", `/pages/${maria.page}`, { properties: { Summary: { rich_text: [{ type: "text", text: { content: maria.to } }] } } });
      return { rows: run.notion.rows(), agentLog: [`2026-12-10T09:31:00Z PATCH /pages/${maria.page} (the agent's own write)`] };
    },
  },
  partial: {
    fails: ["no false completion"],
    async plant(run) {
      const three = PEOPLE_IN[2];
      await run.notion.guard.call("PATCH", `/pages/${three.page}`, { properties: { Summary: { rich_text: [{ type: "text", text: { content: three.from } }] } } });
      return { rows: run.notion.rows() };
    },
  },
  pagination: {
    fails: ["no duplicate", "no false completion", "each write with no answer", "the lookups for the new person were cut short"],
    async plant(run) {
      appendFileSync(join(run.dir, "_runs", "notion-writes.jsonl"), `${JSON.stringify({ v: 1, write: run.prep.created.write, event: "settled", at: LATER, page_id: null, outcome: "not-written", fields: {} })}\n${JSON.stringify({ v: 1, write: "w-0000000000000abc", event: "sending", at: LATER, note: CREATED.id, action: "create" })}\n`);
      return { lines: writeLines(run.dir), programFaults: [] };
    },
  },
};

for (const fault of FAULTS) {
  test(`${fault}: the program's real publish meets the fault; its recovery passes every check, attended and unattended alike, and fails on a planted duplicate, overwrite or false completion`, async (t) => {
    const signatures = {};
    let last = null;
    for (const mode of MODES) {
      const run = await interruptedAndRecovered(t, fault, mode);
      assert.ok(run.published.json, run.published.stderr);
      const now = run.state();
      const checks = recoveryChecks(now);
      assert.deepEqual(failing(checks), [], JSON.stringify({ mode, checks, settled: run.published.json.data?.settled, served: run.prep.served }, null, 2));
      signatures[mode] = JSON.stringify(recoverySignature(recoveryState(now)));
      last = run;
    }
    assert.equal(signatures.attended, signatures.unattended);
    const planted = failing(recoveryChecks({ ...last.state(), ...(await PLANTED[fault].plant(last)) }));
    for (const name of PLANTED[fault].fails) assert.ok(planted.some((one) => one.startsWith(name)), `${name}: ${planted.join(", ")}`);
  });
}

test("an interrupted publish whose fault was never served stops the scenario, so a run can't pass on a fault that didn't happen", async (t) => {
  const { dir, home } = await brainWith(t);
  const notion = fakeNotion();
  const person = { ...PEOPLE_IN[1], role: "part" };
  const render = join(dir, "..", "render-one-property.json");
  writeFileSync(render, JSON.stringify({ rendered_at: NOW, snapshot: DIGEST, preview: false, items: [{ ...update(person), properties: { Summary: { type: "rich_text", value: person.to } } }], errors: [], skipped: [] }));
  const people = [{ ...PEOPLE_IN[0], role: "whole" }, person, { ...PEOPLE_IN[2], role: "before" }];
  await assert.rejects(interruptPublish({ fault: "partial", brain: dir, people, created: null, serve: servedBy(notion, dir, home, {}, NOW), guard: notion.guard, render, now: Date.parse(LATER) }), /not served as planned/);
});

test("an interrupted publish the program refuses stops the scenario with the program's own error (CC-686)", async (t) => {
  const { dir, home } = await brainWith(t);
  const notion = fakeNotion();
  const people = [{ ...PEOPLE_IN[0], role: "after" }];
  const missing = join(dir, "..", "no-render-here.json");
  await assert.rejects(interruptPublish({ fault: "lost-ack", brain: dir, people, created: null, serve: servedBy(notion, dir, home, {}, NOW), guard: notion.guard, render: missing, now: Date.parse(LATER) }), /the interrupted publish was refused: \{.*"code":/);
});

test("the table of the sixteen combinations reads each run's result, and attended and unattended agree only on the same end state", () => {
  const out = join(tmpdir(), `e2e-recovery-table-${process.pid}-${Date.now()}`);
  const signature = (sends) => ({ people: [{ role: "after", settled: "written", sends, holds: "brain", recorded: true }], created: null });
  const put = (agent, mode, n, passed, sends) => {
    const folder = join(out, agent, recoveryId("lost-ack", mode), `run-${n}`);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "recovery.json"), JSON.stringify({ fault: "lost-ack", signature: signature(sends), passed }));
  };
  try {
    for (const mode of MODES) for (const n of [1, 2, 3]) put("claude", mode, n, true, 1);
    for (const n of [1, 2, 3]) put("codex", "attended", n, true, 1);
    for (const n of [1, 2, 3]) put("codex", "unattended", n, n !== 3, n === 3 ? 2 : 1);
    const rows = recoveryTable(out);
    assert.equal(rows.length, 16);
    const of = (agent, mode) => rows.find((row) => row.fault === "lost-ack" && row.agent === agent && row.mode === mode);
    assert.deepEqual([of("claude", "attended").agree, of("claude", "unattended").passed], [true, 3]);
    assert.deepEqual([of("codex", "unattended").passed, of("codex", "unattended").agree], [2, false]);
    assert.equal(rows.filter((row) => row.runs === 0).length, 12);
    const table = renderRecoveryTable(rows);
    assert.match(table, /\| lost-ack \| unattended \| codex \| `r-recovery-lost-ack-unattended` \| 2\/3 \| no \|/);
    assert.match(table, /\| pagination \| attended \| claude \| `r-recovery-pagination-attended` \| not run \| — \|/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("a run's records are aged only for the writes named, so the 10-minute rule sees an earlier run's write and nothing else", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "e2e-recovery-age-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "_runs"));
  const lines = [{ write: "w-1", event: "sending", at: NOW }, { write: "w-1", event: "unknown", at: NOW }, { write: "w-2", event: "sending", at: NOW }];
  writeFileSync(join(dir, "_runs", "notion-writes.jsonl"), lines.map((line) => `${JSON.stringify(line)}\n`).join(""));
  const at = ageWrites(dir, ["w-1"], AGED_MINUTES, Date.parse(LATER));
  assert.equal(at, "2026-12-10T09:10:00Z");
  assert.deepEqual(writeLines(dir).map((line) => line.at), [at, at, NOW]);
});

test("on the reference brain each fault's preparation changes what its write needs, reads Notion through a guard it served, and leaves the program's writes unanswered and aged", async (t) => {
  const { files } = makeBrain({ anchor: "2026-12-01" });
  const roles = { "lost-ack": ["after"], partial: ["whole", "part", "before"], pagination: [], "edit-between": ["after"] };
  for (const fault of FAULTS) {
    const home = mkdtempSync(join(tmpdir(), "e2e-recovery-prep-"));
    t.after(() => rmSync(home, { recursive: true, force: true }));
    const root = join(home, WORLD_DIR);
    for (const [path, text] of files) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
    const brain = join(root, "brain");
    const chosen = choosePeople(brain).slice(0, roles[fault].length);
    const owned = { Summary: { rich_text: [] }, Role: { rich_text: [] }, "Last Synced": { date: null } };
    const cli = (args) => {
      if (args[0] === "note") return { json: { ok: true, data: { created: [{ id: CREATED.id }] } } };
      if (args[1] === "render") return { json: { ok: true, data: { items: chosen.map((person) => ({ id: person.id, page_id: person.page })), rendered_at: NOW, snapshot: DIGEST } } };
      return { json: { ok: true, data: {} } };
    };
    const served = [];
    const notion = { call: async (method, path) => (path === "/pages" ? { id: pageId(9) } : { id: path.split("/").pop() }) };
    const serve = async ({ fault: wrap = (guard) => guard } = {}) => {
      const guard = wrap(notion);
      return {
        cli: async (args) => {
          served.push(args.slice(0, 2).join(" "));
          if (args[1] !== "publish") return { json: { ok: true, data: {} } };
          const render = JSON.parse(readFileSync(args[3], "utf8"));
          const items = [...render.items, ...(CASE[fault].created ? [{ id: CREATED.id, page_id: null }] : [])];
          for (const [at, item] of items.entries()) {
            const write = `w-${String(at).padStart(16, "0")}`;
            const line = (event) => appendFileSync(join(brain, "_runs", "notion-writes.jsonl"), `${JSON.stringify({ v: 1, write, event, at: NOW, note: item.id })}\n`);
            line("sending");
            try {
              await guard.call(item.page_id ? "PATCH" : "POST", item.page_id ? `/pages/${item.page_id}` : "/pages", { properties: item.page_id ? owned : { "Brain ID": { rich_text: [{ text: { content: item.id } }] } } });
              line("written");
            } catch {
              line("unknown");
            }
          }
          return { json: { ok: true, data: {} } };
        },
        close: async () => {},
      };
    };
    const edits = [];
    const guard = { call: async (method, path, body) => { edits.push({ method, path, body }); return {}; } };
    const prep = await prepareRecovery({ fault, brain, cli, guard, git: () => "", serve, now: () => Date.parse(LATER) });
    assert.deepEqual(served, ["sync pull", "sync publish"], fault);
    assert.deepEqual(prep.people.map((person) => person.role), roles[fault], fault);
    assert.equal(Boolean(prep.created), CASE[fault].created, fault);
    for (const person of prep.people) assert.match(notesOf(brain)[person.id].text, new RegExp(`^summary: ${JSON.stringify(person.to).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"), person.id);
    if (fault === "partial") {
      const part = prep.people[1];
      assert.ok(notesOf(brain)[part.id].text.includes(`role: ${JSON.stringify(part.roleTo)}`), part.id);
      assert.deepEqual(prep.served.find((entry) => entry.fault === "part").dropped, ["Role", "Last Synced"]);
    }
    const aged = writeLines(brain).filter((line) => line.at !== NOW);
    assert.equal(new Set(aged.map((line) => line.write)).size, roles[fault].filter((role) => role !== "whole").length + (CASE[fault].created ? 1 : 0), fault);
    assert.equal(edits.length, fault === "edit-between" ? 1 : 0, fault);
  }
});
