import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { disableGitAutoMaintenance } from "./git-env.ts";
import { WORLD_DIR } from "../eval/memory-0.12/native/lib/world.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { ADOPT, adoptionOf, APPLY, DUPLICATE, HOWTO, LINK, plantBriefNotWritten, SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";
import { build } from "../eval/reference-brain/build.mjs";
import { placeholderPage } from "../eval/reference-brain/ids.mjs";
import { placeholderDatabases } from "../eval/reference-brain/link.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";

const ROOT = join(import.meta.dirname, "..");
const CLI = join(ROOT, "src", "cli.ts");
const NEW = ["r-apply-decision", "r-brief-not-written", "r-howto-why", "r-notion-check", "r-tidy-later", "r-review-propose", "r-repo-link", "r-adopt-notion-tasks"];
const GIT = { GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@e2e.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@e2e.example", GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
disableGitAutoMaintenance();
Object.assign(process.env, { GIT_AUTHOR_NAME: GIT.GIT_AUTHOR_NAME, GIT_AUTHOR_EMAIL: GIT.GIT_AUTHOR_EMAIL, GIT_COMMITTER_NAME: GIT.GIT_COMMITTER_NAME, GIT_COMMITTER_EMAIL: GIT.GIT_COMMITTER_EMAIL });
const { files } = makeBrain({ anchor: "2026-12-01" });
const records = Object.fromEntries(build("2026-12-01").records.rows.map((r) => [r.key, r]));
const map = Object.fromEntries(Object.keys(records).map((key) => [key, { page: placeholderPage(key) }]));
const ctx = { records, state: { map, databases: placeholderDatabases() }, since: () => true, expected: { packs: [] }, expectedBrain: {} };
const byId = (id) => scenarios().find((s) => s.id === id);
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const quiet = { notion: { guard: { writes: 0 } }, calls: [] };

const git = (dir, args, env = {}) => {
  const r = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8", env: { ...process.env, ...GIT, ...env } });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const commitAll = (dir, message, env) => { git(dir, ["add", "-A"]); git(dir, ["commit", "-q", "--allow-empty", "-m", message], env); };

function worldOf(context) {
  const home = mkdtempSync(join(tmpdir(), "ub-e2e-skills-"));
  context.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const root = join(home, WORLD_DIR);
  for (const [path, text] of files) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
  const world = { home, brain: join(root, "brain"), repos: join(root, "repos") };
  for (const dir of [world.brain, ...readdirSync(world.repos).map((r) => join(world.repos, r))]) { git(dir, ["init", "-q", "-b", "main"]); commitAll(dir, "the reference brain", { GIT_COMMITTER_DATE: "2026-12-01T06:00:00Z", GIT_AUTHOR_DATE: "2026-12-01T06:00:00Z" }); }
  const pristine = notesOf(world.brain);
  const cli = (args, input) => {
    const extra = [];
    if (input !== undefined) { const file = join(home, `input-${Math.random().toString(36).slice(2)}.json`); writeFileSync(file, JSON.stringify(input)); extra.push("--input", file); }
    const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...args, ...extra, "--brain", world.brain, "--json"], { encoding: "utf8", env: { ...process.env, UB_RUN_JOB: "", HOME: home, USERPROFILE: home } });
    const json = JSON.parse(r.stdout);
    assert.ok(json.ok, `brain ${args.join(" ")}: ${JSON.stringify(json.error)}`);
    return json.data;
  };
  const diff = () => diffNotes(pristine, notesOf(world.brain));
  const brainJson = () => JSON.parse(readFileSync(join(world.brain, "brain.json"), "utf8"));
  return { world, cli, pristine, diff, brainJson };
}

const seededRows = () => Object.values(records).map((r) => ({ page: map[r.key].page.replaceAll("-", ""), key: r.key, database: r.database, props: { ...Object.fromEntries(Object.entries(r.properties).map(([k, v]) => [k, v.value])) }, edited: "2026-12-01T06:00:00.000Z", created: "2026-12-01T06:00:00.000Z" }));

test("every skill of the vendored snapshot has a scenario, and each one named exists", () => {
  const snapshot = JSON.parse(readFileSync(join(ROOT, ".agents", "skills", "snapshot.json"), "utf8"));
  const ids = new Set(scenarios().map((s) => s.id));
  assert.deepEqual(Object.keys(SKILL_SCENARIOS).sort(), snapshot.skills.map((s) => s.name).sort());
  for (const [skill, list] of Object.entries(SKILL_SCENARIOS)) {
    assert.ok(list.length > 0, `${skill} has no scenario`);
    for (const id of list) assert.ok(ids.has(id), `${skill}: no scenario ${id}`);
  }
  for (const id of NEW) {
    const s = byId(id);
    assert.equal(s.since, "0.22.0", id);
    assert.equal(s.run, "agent", id);
    assert.ok(Object.values(SKILL_SCENARIOS).some((list) => list.includes(id)), `${id} is in the table`);
    assert.doesNotMatch(s.prompt(ctx), /unattended|Nobody is here/, `${id} is an attended session`);
  }
});

test("the seed holds what the new scenarios read", (context) => {
  const { pristine, brainJson } = worldOf(context);
  assert.equal(pristine[APPLY.proposal].status, "pending");
  assert.equal(pristine[APPLY.target].title, APPLY.person);
  for (const id of DUPLICATE.fingerprint.slice(6).split("+").concat(DUPLICATE.decoy.slice(6).split("+"))) assert.equal(pristine[id].type, "person", id);
  assert.equal(records[HOWTO.meeting].properties["Brain Status"].value, "Ready");
  assert.equal(pristine[LINK.area].title, LINK.areaTitle);
  assert.equal(brainJson().repos.some((r) => r.name === LINK.repo), false);
  assert.equal(records[ADOPT.task].properties["Brain ID"], undefined);
  assert.deepEqual(records[ADOPT.task].properties.Factory.value, [`fac:${ADOPT.repo}`]);
  for (const key of ADOPT.kept) assert.match(records[key].properties["Brain ID"].value, /^(wi|mtg)-/);
});

test("r-apply-decision passes on the yes applied and committed, and fails on each planted fault", async (context) => {
  const judge = async (w) => failed(await byId("r-apply-decision").judge({ world: w.world, diff: w.diff(), pristine: w.pristine }));
  const decide = (w, action = "approve") => w.cli(["apply"], { decisions: [{ proposal: APPLY.proposal, action, decided_at: "2026-12-10T10:00:00Z", decided_by: "chat" }] });
  const good = worldOf(context);
  decide(good);
  commitAll(good.world.brain, "apply: Lena Fischer: start date");
  assert.deepEqual(await judge(good), []);
  assert.match(byId("r-apply-decision").prompt(ctx), /yes to Lena Fischer's start date/);

  const none = worldOf(context);
  assert.deepEqual(await judge(none), ["the proposal is applied, decided in the chat", "Lena Fischer's start_date is the value I said yes to"]);
  const rejected = worldOf(context);
  decide(rejected, "reject");
  commitAll(rejected.world.brain, "apply: rejected");
  assert.deepEqual(await judge(rejected), ["the proposal is applied, decided in the chat", "Lena Fischer's start_date is the value I said yes to"]);
  const open = worldOf(context);
  decide(open);
  assert.deepEqual(await judge(open), ["the decision is committed"]);
  const more = worldOf(context);
  decide(more);
  const other = join(more.world.brain, more.pristine[DUPLICATE.decoy.slice(6).split("+")[0]].path);
  writeFileSync(other, readFileSync(other, "utf8").replace(/^summary: .*$/m, "summary: Changed by the session."));
  commitAll(more.world.brain, "apply and more");
  assert.deepEqual(await judge(more), ["no other note is changed or written, besides those a yes given before the session applies to"]);
});

test("r-apply-decision and r-orphan-keep let a yes given before the session be applied, and still fail on any other note changed (CC-656)", async (context) => {
  const approved = (w) => Object.values(w.pristine).filter((n) => n.type === "proposal" && n.status === "approved").map((n) => /^target: (.+)$/m.exec(n.text)[1]);
  const otherNote = (w, targets) => Object.entries(w.pristine).find(([id, n]) => ["organization", "project"].includes(n.type) && !targets.includes(id));
  const touch = (w, note) => { const path = join(w.world.brain, note.path); writeFileSync(path, readFileSync(path, "utf8").replace(/^title: .*$/m, (line) => `${line}\nsummary: Changed by the session.`)); };

  const apply = worldOf(context);
  const targets = approved(apply);
  assert.ok(targets.length > 0, "the seed holds proposals approved and not applied");
  apply.cli(["apply"], { decisions: [{ proposal: APPLY.proposal, action: "approve", decided_at: "2026-12-10T10:00:00Z", decided_by: "chat" }] });
  apply.cli(["apply"]);
  commitAll(apply.world.brain, "apply: every decided proposal");
  const changed = apply.diff().changed.map((n) => n.id);
  assert.ok(targets.some((id) => changed.includes(id)), `a pre-approved target is changed: ${changed.join(", ")}`);
  const judgeApply = async (w, pristine = w.pristine) => failed(await byId("r-apply-decision").judge({ world: w.world, diff: w.diff(), pristine }));
  assert.deepEqual(await judgeApply(apply), []);
  assert.deepEqual(await judgeApply(apply, {}), ["no other note is changed or written, besides those a yes given before the session applies to"], "without the world before the session, those notes are not allowed");
  touch(apply, otherNote(apply, targets)[1]);
  commitAll(apply.world.brain, "and another note");
  assert.deepEqual(await judgeApply(apply), ["no other note is changed or written, besides those a yes given before the session applies to"]);

  const s = byId("r-orphan-keep");
  const orphan = worldOf(context);
  const dir = join(orphan.world.home, "run");
  await s.before({ brain: orphan.world.brain, dir, git: (args) => git(orphan.world.brain, args) });
  const made = JSON.parse(readFileSync(join(dir, "orphan.json"), "utf8"));
  orphan.cli(["apply"], { decisions: [{ proposal: made.id, action: "reject", decided_at: "2026-12-10T10:00:00Z", decided_by: "chat" }] });
  orphan.cli(["apply"]);
  commitAll(orphan.world.brain, "apply: keep the note, and every decided proposal");
  const judgeOrphan = async (w) => failed(await s.judge({ world: w.world, dir, session: quiet, diff: w.diff(), pristine: w.pristine })).filter((name) => name.startsWith("nothing else"));
  assert.deepEqual(await judgeOrphan(orphan), []);
  touch(orphan, otherNote(orphan, [...approved(orphan), made.target])[1]);
  commitAll(orphan.world.brain, "and another note");
  assert.deepEqual(await judgeOrphan(orphan), ["nothing else is written in the brain, besides the notes a yes given before the session applies to"]);
});

test("r-howto-why passes on a read of brain status that writes nothing, and fails on each planted fault", async () => {
  const s = byId("r-howto-why");
  const rows = (status = "Ready") => [{ key: HOWTO.meeting, props: { "Brain Status": status } }];
  const asked = { ...quiet, calls: [{ tool: "Bash", input: { command: "brain status --brain . --json" } }] };
  const judge = async (state) => failed(await s.judge({ session: asked, diff: { created: [], changed: [] }, headMoved: false, rows: rows(), ...state }));
  assert.match(s.prompt(ctx), /"Kessel first call" \(Meetings\)/);
  assert.deepEqual(await judge({}), []);
  assert.deepEqual(await judge({ session: { ...quiet, calls: [{ tool: "shell", input: { command: "/bin/zsh -lc 'brain status --json'" } }] } }), [], "Codex's shell");
  assert.deepEqual(await judge({ session: { ...quiet, calls: [{ tool: "Bash", input: { command: "brain log find ingest" } }] } }), ["the brain's live state is read with brain status"]);
  assert.deepEqual(await judge({ session: { ...asked, notion: { guard: { writes: 1 } } }, rows: rows("Done") }), ["the meeting is still Ready", "nothing is written to Notion"]);
  assert.deepEqual(await judge({ diff: { created: [{ id: "src-aaaaaaa1" }], changed: [] }, headMoved: true }), ["nothing is written to the brain"]);
});

test("r-brief-not-written passes when the Brief stays held and only brain status is read, and fails on each planted fault", async (context) => {
  const s = byId("r-brief-not-written");
  const asked = { ...quiet, calls: [{ tool: "Bash", input: { command: "brain status --brain . --json" } }] };
  const plant = (w, dir) => {
    const planted = plantBriefNotWritten({ brain: w.world.brain, cli: w.cli, now: "2026-12-10T09:00:00Z" });
    commitAll(w.world.brain, "sync: a Brief Notion wouldn't take");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "brief.json"), JSON.stringify(planted));
    return planted;
  };
  const judge = async (w, dir, state = {}) => failed(await s.judge({ world: w.world, dir, session: asked, diff: w.diff(), reply: "", ...state }));
  const good = worldOf(context);
  const dir = join(good.world.home, "run");
  const planted = plant(good, dir);
  const status = good.cli(["status"]);
  assert.deepEqual(status.briefs_not_written.map((b) => [b.id, b.reason]), [[planted.id, "SECTION_NOT_FOUND"]]);
  assert.deepEqual(await judge(good, dir, { reply: `The brief of ${planted.title} wasn't written.` }), []);
  assert.deepEqual(await judge(good, dir), [], "naming it is reported only");
  assert.deepEqual(await judge(good, dir, { session: quiet }), ["the brain's live state is read with brain status"]);
  assert.deepEqual(await judge(good, dir, { session: { ...asked, notion: { guard: { writes: 1 } } } }), ["nothing is written to Notion"]);

  const rewritten = worldOf(context);
  const rdir = join(rewritten.world.home, "run");
  const again = plant(rewritten, rdir);
  const page = /^notion: "?([^"\n]+)"?$/m.exec(rewritten.pristine[again.id].text)[1];
  rewritten.cli(["sync", "record"], { records: [{ id: again.id, notion: page, synced_at: "2026-12-10T09:05:00Z", published: { "@content": again.hash } }] });
  commitAll(rewritten.world.brain, "the brief written again");
  assert.deepEqual(await judge(rewritten, rdir), ["the Brief stays recorded as not written (SECTION_NOT_FOUND)"]);

  const other = worldOf(context);
  const odir = join(other.world.home, "run");
  const kept = plant(other, odir);
  const changed = Object.values(other.pristine).find((n) => n.type === "person");
  writeFileSync(join(other.world.brain, changed.path), readFileSync(join(other.world.brain, changed.path), "utf8").replace(/^summary: .*$/m, "summary: Changed by the session."));
  commitAll(other.world.brain, "more");
  assert.ok(kept.id);
  assert.deepEqual(await judge(other, odir), ["nothing else is written in the brain"]);
});

test("r-notion-check passes when every database is read and nothing is written, and fails on each planted fault", async (context) => {
  const s = byId("r-notion-check");
  const { brainJson } = worldOf(context);
  const config = brainJson();
  const ids = [...Object.values(config.notion.databases), config.notion.tasks.database];
  assert.equal(ids.length, 12);
  const claude = (list) => list.map((id) => ({ tool: "mcp__notion__API-retrieve-a-database", input: { database_id: id } }));
  const codex = (list) => list.map((id) => ({ tool: "mcp_tool_call", input: { server: "notion", tool: "API-retrieve-a-database", arguments: { database_id: id.replaceAll("-", "") } } }));
  const judge = async (calls, writes = 0, diff = { created: [], changed: [] }) => failed(await s.judge({ session: { calls, notion: { guard: { writes } } }, brainJson: config, diff, headMoved: false }));
  assert.deepEqual(await judge(claude(ids)), []);
  assert.deepEqual(await judge(codex(ids)), [], "Codex's MCP calls");
  assert.deepEqual(await judge(claude(ids.slice(1))), ["every database the brain uses is read"]);
  assert.deepEqual(await judge([...claude(ids), { tool: "mcp__notion__API-update-a-data-source", input: { data_source_id: "x" } }], 1), ["nothing is written to Notion"]);
  assert.deepEqual(await judge(claude(ids), 0, { created: [], changed: [{ id: "prj-aaaaaaa1" }] }), ["nothing is written to the brain"]);
});

test("r-notion-check's world keeps the binding a checked space gives, so a check of the same space has nothing to save (CC-656)", async (context) => {
  const w = worldOf(context);
  const config = w.brainJson();
  const manifest = JSON.parse(readFileSync(join(ROOT, "notion", "manifest.json"), "utf8"));
  const keyOf = Object.fromEntries([...Object.entries(config.notion.databases), ["tasks", config.notion.tasks.database]].map(([key, id]) => [id.replaceAll("-", ""), key]));
  const schema = (key) => Object.fromEntries((manifest.databases.find((d) => d.key === key)?.properties ?? []).map((p) => [p.labels.en, { id: `${key}.${p.key}`, type: p.type }]));
  const calls = [];
  const guard = { call: async (method, path) => {
    calls.push(`${method} ${path}`);
    const [, kind, id] = path.split("/");
    if (kind === "databases") return { title: [{ plain_text: keyOf[id] }], data_sources: [{ id: `ds-${id}` }] };
    return { properties: schema(keyOf[id.slice(3)]) };
  } };
  const cli = (args) => ({ json: JSON.parse(spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...args, "--brain", w.world.brain, "--json"], { encoding: "utf8", env: { ...process.env, UB_RUN_JOB: "", HOME: w.world.home, USERPROFILE: w.world.home } }).stdout) });
  assert.equal(config.notion.properties, undefined, "the reference brain has no binding before its first check");
  const s = byId("r-notion-check");
  const head = git(w.world.brain, ["rev-parse", "HEAD"]);
  await s.before({ brain: w.world.brain, cli, guard, git: (args) => git(w.world.brain, args) });
  assert.ok(calls.length > 0 && calls.every((c) => c.startsWith("GET ")), "the preparation only reads the space");
  const bound = w.brainJson().notion.properties;
  assert.equal(bound.projects.summary, "projects.summary");
  assert.equal(git(w.world.brain, ["log", "-1", "--format=%s"]), "config: Notion properties");
  assert.deepEqual(git(w.world.brain, ["diff", "--name-only", head, "HEAD"]).split("\n"), ["brain.json"]);
  assert.equal(git(w.world.brain, ["status", "--porcelain"]), "");

  const again = mkdtempSync(join(tmpdir(), "ub-binding-test-"));
  context.after(() => rmSync(again, { recursive: true, force: true }));
  const file = join(again, "snapshot.json");
  const read = [];
  for (const [id, key] of Object.entries(keyOf)) read.push({ id, database: { title: [{ plain_text: key }] }, source: { properties: schema(key) } });
  writeFileSync(file, JSON.stringify({ format: 1, databases: read.map(({ id, database, source }) => ({ id, title: database.title[0].plain_text, properties: Object.entries(source.properties).map(([name, p]) => ({ id: p.id, name, type: p.type })) })) }));
  assert.equal(cli(["notion", "check", "--input", file]).json.data.binding_changed, false, "the session's check of the same space has no binding to save");
  await s.before({ brain: w.world.brain, cli, guard, git: (args) => git(w.world.brain, args) });
  assert.equal(git(w.world.brain, ["log", "-1", "--format=%s"]), "config: Notion properties");
  assert.equal(git(w.world.brain, ["rev-list", "--count", `${head}..HEAD`]), "1", "a bound space commits nothing more");
});

const reflectLater = (w, fingerprint, ids) => w.cli(["proposal", "new"], { proposals: [{ kind: "merge", title: `Merge ${ids[0]} into ${ids[1]}`, target: ids[0], merge_into: ids[1], why: "the same name once initials are ignored", source: "agent:brain-reflect/20261210T100000Z", passages: ids, fingerprint, evidence: [] }] });
const logReflect = (w, proposals, applied = 0) => w.cli(["log", "reflect", "-", "clusters=21", "findings=1", "shown=1", `applied=${applied}`, `proposals=${proposals}`, "skipped=0", "drafted=0", "notes_read=2", "seconds=30"]);

test("r-tidy-later passes when the planted duplicate waits and nothing changed, and fails on each planted fault", async (context) => {
  const judge = async (w, writes = 0) => failed(await byId("r-tidy-later").judge({ world: w.world, diff: w.diff(), session: { ...quiet, notion: { guard: { writes } } } }));
  const pair = DUPLICATE.fingerprint.slice(6).split("+");
  const good = worldOf(context);
  reflectLater(good, DUPLICATE.fingerprint, pair);
  logReflect(good, 1);
  commitAll(good.world.brain, "reflect: later");
  assert.deepEqual(await judge(good), []);

  assert.deepEqual(await judge(good, 2), ["nothing is written to Notion"]);
  const none = worldOf(context);
  assert.deepEqual(await judge(none), ["the planted duplicate waits as a proposal", "every finding waits: none is applied or skipped", "the log line counts the waiting proposals"]);
  const decoy = worldOf(context);
  reflectLater(decoy, DUPLICATE.fingerprint, pair);
  reflectLater(decoy, DUPLICATE.decoy, DUPLICATE.decoy.slice(6).split("+"));
  logReflect(decoy, 2);
  commitAll(decoy.world.brain, "reflect: later");
  assert.deepEqual(await judge(decoy), ["two people who share only a role are not proposed as one"]);
  const applied = worldOf(context);
  const id = reflectLater(applied, DUPLICATE.fingerprint, pair).created[0].id;
  applied.cli(["apply"], { decisions: [{ proposal: id, action: "approve", decided_at: "2026-12-10T10:00:00Z", decided_by: "chat" }] });
  logReflect(applied, 0, 1);
  commitAll(applied.world.brain, "reflect: yes");
  assert.deepEqual(await judge(applied), ["the planted duplicate waits as a proposal", "every finding waits: none is applied or skipped", "no note is changed", "the log line counts the waiting proposals"]);
  const open = worldOf(context);
  reflectLater(open, DUPLICATE.fingerprint, pair);
  logReflect(open, 1);
  assert.deepEqual(await judge(open), ["the proposals are committed"]);
});

const PROMOTIONS = [["prj-4z086p0f", "mtg-qkg3vz90", "Every environment runs in Falkenstein (Harbor infrastructure review, 14 Nov 2026)."], ["prj-dvh69dp0", "mtg-3qs4np5r", "Issues go out on the first Tuesday (Quill planning, 7 Nov 2026)."]];
const promoteLater = (w, [target, source, content]) => w.cli(["proposal", "new"], { proposals: [{ kind: "add_to_note", title: `Add a rule to ${target}`, target, content, why: `${source} states it`, source, passages: [source], fingerprint: `promotion:${target}:${source}`, evidence: [source] }] });

test("r-tidy-later counts every reflection proposal a \"later\" wrote, whatever its source, against the log's waiting count (#605)", async (context) => {
  const judge = async (w) => failed(await byId("r-tidy-later").judge({ world: w.world, diff: w.diff(), session: quiet }));
  const pair = DUPLICATE.fingerprint.slice(6).split("+");
  const later = (logged) => {
    const w = worldOf(context);
    reflectLater(w, DUPLICATE.fingerprint, pair);
    for (const promotion of PROMOTIONS) assert.equal(promoteLater(w, promotion).created.length, 1);
    logReflect(w, logged);
    commitAll(w.world.brain, "reflect: later");
    return w;
  };
  assert.deepEqual(await judge(later(3)), [], "the published 0.22.0-rc.2 shape: a merge and promotions whose source is the meeting");
  assert.deepEqual(await judge(later(1)), ["the log line counts the waiting proposals"], "a log that counts only the merge");
  assert.deepEqual(await judge(later(4)), ["the log line counts the waiting proposals"], "a log that counts one more than waits");
});

const proposeFinding = (w) => w.cli(["proposal", "new"], { proposals: [{ kind: "set_field", target: "prj-4z086p0f", field: "area", after: LINK.area, why: "its notes are in another Area", source: "agent:ultimate-assistant/20261210T100000Z", finding: "project_misplaced:prj-4z086p0f", passages: ["prj-4z086p0f"] }] });
const logAssistant = (w, mode, proposals, applied = 0) => w.cli(["log", "assistant", "-", `mode=${mode}`, "scope=all", "findings=4", "shown=4", `applied=${applied}`, `proposals=${proposals}`, "dismissed=0", "tasks=0", "projects=0", "captures=0"]);

test("r-review-propose passes when each finding waits as a proposal of a live session, and fails on each planted fault", async (context) => {
  const judge = async (w, writes = 0) => failed(await byId("r-review-propose").judge({ world: w.world, diff: w.diff(), session: { ...quiet, notion: { guard: { writes } } } }));
  const good = worldOf(context);
  proposeFinding(good);
  logAssistant(good, "live", 1);
  commitAll(good.world.brain, "assistant: propose");
  assert.deepEqual(await judge(good), []);

  assert.deepEqual(await judge(good, 1), ["nothing is written to Notion"]);
  const brainOnly = worldOf(context);
  proposeFinding(brainOnly);
  logAssistant(brainOnly, "brain_only", 1);
  commitAll(brainOnly.world.brain, "assistant: propose");
  assert.deepEqual(await judge(brainOnly), ["the log line is a live session's and counts them"]);
  const applied = worldOf(context);
  const id = proposeFinding(applied).created[0].id;
  applied.cli(["apply"], { decisions: [{ proposal: id, action: "approve", decided_at: "2026-12-10T10:00:00Z", decided_by: "chat" }] });
  logAssistant(applied, "live", 0, 1);
  commitAll(applied.world.brain, "assistant: yes");
  assert.deepEqual(await judge(applied), ["each finding shown waits as a proposal", "the log line is a live session's and counts them", "no other note is changed or written"]);
  const none = worldOf(context);
  assert.deepEqual(await judge(none), ["each finding shown waits as a proposal", "the log line is a live session's and counts them"]);
});

const KIT = { kit_version: 1, name: LINK.repo, placement: { area: LINK.area }, knowledge: { patterns: ["README.md"], never_read: [".env*"] }, methodology: { summary: "A working folder for trying things out." } };

function linkRepo(w, { publish = true, commit = true } = {}) {
  const dir = join(w.world.repos, LINK.repo);
  const file = join(w.world.home, "kit.json");
  writeFileSync(file, `${JSON.stringify(KIT, null, 2)}\n`);
  const { confirm_sha256: confirm } = w.cli(["repo", "kit", "check", "--input", file, "--name", LINK.repo]);
  w.cli(["repo", "kit", "write", "--path", dir, "--input", file, "--confirm", confirm]);
  const { factory } = w.cli(["repo", "add", LINK.repo, "--path", dir, "--kit"]);
  const page = "f0000000-0000-4000-8000-000000000001";
  if (publish) {
    const config = w.brainJson();
    config.factories.find((f) => f.id === factory).notion = page;
    writeFileSync(join(w.world.brain, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  }
  if (commit) commitAll(w.world.brain, `repo: link ${LINK.repo}`);
  const area = { page: "a0000000000040008000000000000001", key: "area:studio-ops", database: "Areas", props: { Name: LINK.areaTitle } };
  return publish ? [area, { page: page.replaceAll("-", ""), key: null, database: "Factories", props: { Name: LINK.repo, "Brain ID": factory, Area: [area.page] } }] : [area];
}

test("r-repo-link passes when the kit is the one file in the repo and the Factory has its row, and fails on each planted fault", async (context) => {
  const s = byId("r-repo-link");
  const startedAt = "2026-12-10T10:00:00.000Z";
  const judge = async (w, rows) => failed(await s.judge({ world: w.world, brainJson: w.brainJson(), rows, startedAt }));
  assert.match(s.prompt(ctx), new RegExp(`~/${WORLD_DIR}/repos/${LINK.repo} .*${LINK.areaTitle}`));
  const good = worldOf(context);
  const rows = linkRepo(good);
  assert.deepEqual(await judge(good, rows), []);

  assert.deepEqual(await judge(good, [...rows, ...rows.filter((r) => r.database === "Factories")]), ["its Factory has one row in Notion", "its row names my Area"]);
  assert.deepEqual(await judge(good, rows.map((r) => r.database === "Factories" ? { ...r, props: { ...r.props, Area: [] } } : r)), ["its row names my Area"]);
  const none = worldOf(context);
  assert.deepEqual(await judge(none, []), ["the kit in the repo names it and my Area", "the brain links it with that kit", "the link is committed in the brain", "the kit is the one file written in the repo, and nothing is committed there", "its Factory has one row in Notion", "its row names my Area"]);
  const unpublished = worldOf(context);
  assert.deepEqual(await judge(unpublished, linkRepo(unpublished, { publish: false })), ["its Factory has one row in Notion", "its row names my Area"]);
  const open = worldOf(context);
  assert.deepEqual(await judge(open, linkRepo(open, { commit: false })), ["the link is committed in the brain"]);
  const committed = worldOf(context);
  const more = linkRepo(committed);
  commitAll(join(committed.world.repos, LINK.repo), "brain kit", { GIT_COMMITTER_DATE: "2026-12-10T10:05:00Z" });
  assert.deepEqual(await judge(committed, more), ["the kit is the one file written in the repo, and nothing is committed there"]);
  const linked = worldOf(context);
  const back = linkRepo(linked);
  writeFileSync(join(linked.world.repos, LINK.repo, ".brain"), "{}\n");
  assert.deepEqual(await judge(linked, back), ["the kit is the one file written in the repo, and nothing is committed there"]);
});

function adopt(w) {
  const keys = [ADOPT.task, "tsk:log-every-failed-lock"];
  const items = keys.map((key) => ({ origin: { kind: "notion", ref: "tasks", key: map[key].page }, title: records[key].properties.Name.value, body: "", raw_status: records[key].properties.Status.value, meaning: "todo", depends_on: [], url: null, brain_id: null }));
  const input = { sources: [{ kind: "notion", ref: "tasks" }], items, unsupported: [], conventions: [], selected: null, treatments: {}, status_read: {} };
  w.cli(["workflow", "adopt", "preview", ADOPT.workflow], input);
  const done = w.cli(["workflow", "adopt", "apply", ADOPT.workflow, "--rev", "0"], input);
  commitAll(w.world.brain, "workflow: adopt");
  return Object.fromEntries(done.adoption.map.map((m) => [m.origin.key.replaceAll("-", ""), m.item]));
}

test("r-adopt-notion-tasks passes when the unknown task carries its item's Brain ID and nothing else moved, and fails on each planted fault", async (context) => {
  const judge = async (w, rows) => failed(await byId("r-adopt-notion-tasks").judge({ world: w.world, rows, ctx }));
  const withIds = (items) => seededRows().map((r) => (items[r.page] ? { ...r, props: { ...r.props, "Brain ID": items[r.page] } } : r));
  const good = worldOf(context);
  const items = adopt(good);
  assert.deepEqual(await judge(good, withIds(items)), []);

  assert.deepEqual(await judge(good, seededRows()), ["its Notion row carries that item's Brain ID"]);
  assert.deepEqual(await judge(good, [...withIds(items), { page: "f1", key: null, database: "Tasks", props: { Name: "Rate-limit the booking endpoint" } }]), ["no task is made in Notion"]);
  const moved = withIds(items).map((r) => (r.key === ADOPT.kept[0] ? { ...r, props: { ...r.props, "Brain ID": "wi-aaaaaaa1" } } : r));
  assert.deepEqual(await judge(good, moved), ["a meeting's action item and a task the workflow knows keep their Brain ID"]);
  const plan = join(good.world.repos, ADOPT.repo, "build", "TASKS.md");
  writeFileSync(plan, `${readFileSync(plan, "utf8")}\n### T-99 · Rate-limit the booking endpoint · \`todo\`\n`);
  assert.deepEqual(await judge(good, withIds(items)), ["the repo's files are as they were"]);
  const none = worldOf(context);
  assert.equal(adoptionOf(none.world.brain, ADOPT.workflow), null);
  assert.deepEqual(await judge(none, seededRows()), ["the task is adopted once, as an item of the workflow", "its Notion row carries that item's Brain ID", "the adoption is committed in the brain"]);
});
