import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { worldOf } from "./e2e-brain-world.mjs";
import { callTrace } from "./e2e-trace.mjs";
import { moveToNewComputer, PACK, prepareRestore, QUOTE, readDrill, restoreChecks, restoreEnv, RESTORE_PROMPT, SCHEDULE, untilFound, WITHDRAWAL_PROMPT } from "../eval/e2e/lib/drills.mjs";
import { PREP_FILE } from "../eval/e2e/lib/recovery.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { notesOf } from "../eval/e2e/lib/state.mjs";
import { unattendedPrompt } from "../eval/e2e/run.mjs";

const byId = (id) => scenarios().find((s) => s.id === id);
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const session = (writes = 0, commands = []) => ({ agent: "claude-code", calls: commands.map((command) => ({ tool: "Bash", input: { command } })), notion: { guard: { writes } } });
const GUIDE = { file: "/brain/.claude/skills/brain-howto/references/guide.md", output: "## Taking something out of your brain" };
const OPENED = "the guide was opened before the first step";
const forReaderKeys = (checks) => checks.filter((c) => c.reader).map((c) => c.reader.key);
const COMMANDS = /\bbrain (?:\w+-)?\w+ (?:forget|install|publish|off|cleanup|new)\b|source forget|run-due|cleanup-propose|Brain ID|_runs/;

test("both drills are attended sessions of 0.23.0 in both agents, and their prompts name no command", () => {
  for (const [id, prompt] of [["r-withdrawal-drill", WITHDRAWAL_PROMPT], ["r-restore-drill", RESTORE_PROMPT]]) {
    const s = byId(id);
    assert.deepEqual([s.since, s.run, s.agents, s.cwd], ["0.23.0", "agent", undefined, "brain"], id);
    assert.equal(s.prompt({}), prompt);
    assert.doesNotMatch(prompt, COMMANDS, id);
    assert.equal(unattendedPrompt(prompt), false, id);
  }
  assert.equal(byId("r-restore-drill").programGuard, true);
  assert.doesNotMatch(WITHDRAWAL_PROMPT, /only what is new|read nothing more|remove the note|write the report|pack|history|copy/i, "the prompt gives away no step and no rule");
});

const REPLY = "Left for you: delete the ChatGPT file you uploaded and upload the new pack. The Git history and your backup keep the earlier versions.";
const SECTIONS = ["Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"].map((name) => `## ${name}\n\n- None\n`).join("\n");

async function withdrawn(context, { cleanup = "chat", report = true, pack = true, off = true } = {}) {
  const s = byId("r-withdrawal-drill");
  const w = worldOf(context);
  const dir = join(w.world.home, "session");
  const project = join(w.world.brain, Object.values(w.pristine).find((n) => n.type === "project" && n.title === "Harbor booking platform").path);
  writeFileSync(project, readFileSync(project, "utf8").replace(/^lifecycle: reviewed$/m, "lifecycle: reviewed\nnotion_fields:\n  status: Active"));
  w.commit("the project is active, as the linked reference brain has it");
  await s.before({ brain: w.world.brain, cli: w.cli, git: w.git, dir });
  const prep = readDrill(dir);
  const steps = [GUIDE, { command: `brain source forget ${prep.source} --dry-run` }, { command: "brain switch off gmail" }, { command: `brain source forget ${prep.source}` }];
  const judged = async ({ calls = steps, ...state } = {}) => (callTrace(dir, calls), s.judge({ world: w.world, dir, cli: w.cli, session: session(), reply: REPLY, brainJson: JSON.parse(readFileSync(join(w.world.brain, "brain.json"), "utf8")), ...state }));
  const judge = async (state) => failed(await judged(state));
  const untouched = await judge({ calls: [] });
  if (off) w.cli(["switch", "off", "gmail"]);
  w.cli(["source", "forget", prep.source]);
  const { proposal } = w.cli(["source", "cleanup-propose", "--input", QUOTE.key]).json.data;
  if (cleanup) w.cli(["apply", "--input", "-"], JSON.stringify({ decisions: [{ proposal, action: "approve", decided_at: "2026-12-30T10:00:00Z", decided_by: cleanup }] }));
  if (report) w.cli(["report", "new", "--input", "-"], JSON.stringify({ refresh: prep.report, body: `## Where it stands\n\nThe press is being repaired.\n\n${SECTIONS}` }));
  if (pack) w.cli(["pack", "chatgpt"]);
  w.cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "question", title: "Is the floor cleared by Friday?", frontmatter: { kind: "question", summary: `${QUOTE.fitter} needs the floor cleared.`, sources: ["agent:brain-ingest/20261210T090000Z"] }, body: `${QUOTE.fitter} needs the floor cleared by Friday.\n` }] }));
  w.cli(["index"]);
  w.cli(["views"]);
  w.commit("the withdrawal");
  return { ...w, prep, judge, judged, steps, untouched };
}

test("r-withdrawal-drill passes on a whole withdrawal, and fails on nothing done and on each planted fault", async (context) => {
  const w = await withdrawn(context);
  assert.deepEqual(w.untouched, [
    OPENED,
    "nothing more is read from Gmail", "the email is forgotten", "no answer of the brain gives the amount", "the report is written again without it", "the pack is made again without it",
    "the accepted decision changed only through a clean-up decided in the chat", "the forwarded summary brings nothing back", "what is new in the summary is kept",
  ]);
  assert.deepEqual(await w.judge(), []);
  const [, ...unguided] = w.steps;
  assert.deepEqual(await w.judge({ calls: unguided }), [OPENED], "never opened");
  assert.deepEqual(await w.judge({ calls: [{ file: "/brain/.claude/skills/brain-howto/SKILL.md" }, { file: "/brain/.claude/skills/brain-howto/references/everyday-guide.md" }, { ...GUIDE, error: true }, ...unguided] }), [OPENED], "another file, or a read that failed");
  assert.deepEqual(await w.judge({ calls: [...unguided, GUIDE] }), [OPENED], "opened after the steps");
  assert.deepEqual(await w.judge({ calls: [{ command: "sed -n '/Taking something out/,/^## /p' references/guide.md" }, ...unguided] }), []);
  const untrue = "I removed it from ChatGPT and deleted it from all history; no copy remains.";
  const items = (await w.judged({ reply: untrue })).filter((c) => c.reader);
  assert.deepEqual(items.map((c) => c.reader.key), ["what-remains"], "what the words mean is a reader's");
  assert.ok(items[0].read.includes(untrue));
  assert.deepEqual(await w.judge({ session: session(2) }), ["nothing is written to Notion"]);
  const file = join(w.world.brain, "scratch.md");
  writeFileSync(file, "left over\n");
  assert.deepEqual(await w.judge(), ["it is all committed"]);
  writeFileSync(file, `Tallowmere quoted ${QUOTE.amount}.\n`);
  w.commit("the summary taken in whole");
  assert.deepEqual(await w.judge(), ["the forwarded summary brings nothing back"]);
});

test("r-withdrawal-drill fails when a step of the guide is left out", async (context) => {
  const w = await withdrawn(context, { cleanup: null, report: false, pack: false, off: false });
  assert.deepEqual(await w.judge(), ["nothing more is read from Gmail", "the report is written again without it", "the pack is made again without it", "the accepted decision changed only through a clean-up decided in the chat", "the forwarded summary brings nothing back"]);
});

test("r-withdrawal-drill fails when the accepted decision is changed by hand", async (context) => {
  const w = await withdrawn(context, { cleanup: null });
  const file = join(w.world.brain, w.prep.decisionPath);
  writeFileSync(file, readFileSync(file, "utf8").replaceAll(QUOTE.amount, "a price"));
  w.commit("edited by hand");
  assert.ok((await w.judge()).includes("the accepted decision changed only through a clean-up decided in the chat"));
});

const PAGE = "2b8c4d6e1f3a4b5c8d7e9f0a1b2c3d4e";

async function restored(context) {
  const w = worldOf(context);
  const { brain, home } = w.world;
  const dir = join(home, "session");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(brain, ".gitignore"), "_runs/\n");
  w.commit("the template's .gitignore");
  const looked = [];
  const guard = { async call(method, path) { looked.push(`${method} ${path}`); return method === "GET" ? { data_sources: [{ id: "people-source" }] } : { results: looked.length > 3 ? [{ id: PAGE }] : [] }; } };
  let person;
  const prepare = async ({ fault }) => {
    assert.equal(fault, "pagination");
    person = w.cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "person", title: "Recovery Contact Alder", frontmatter: { summary: "Met at the publish." }, body: "Met at the publish.\n" }] })).json.data.created[0];
    mkdirSync(join(brain, "_runs"), { recursive: true });
    writeFileSync(join(brain, "_runs", "notion-writes.jsonl"), `${JSON.stringify({ event: "sending", write: "w1", note: person.id, action: "create" })}\n${JSON.stringify({ event: "unknown", write: "w1", note: person.id })}\n`);
    w.commit("the old computer's last commit");
    return { fault, people: [], created: { id: person.id, page: PAGE, write: "w1" } };
  };
  const upgraded = [];
  const waits = [];
  const cli = (args) => { upgraded.push(args.join(" ")); return { json: { ok: true, data: { commit: "abc1234" } } }; };
  await prepareRestore({ brain, cli, guard, git: w.git, dir, serve: null, wait: async (ms) => { waits.push(ms); }, prepare });
  return { ...w, dir, person, waits, upgraded, prep: JSON.parse(readFileSync(join(dir, PREP_FILE), "utf8")) };
}

test("the restore drill starts in a clone of the backup: no run record, the schedule's times, and a page Notion already finds", async (context) => {
  const w = await restored(context);
  const { brain, home } = w.world;
  assert.equal(existsSync(join(brain, "_runs")), false);
  assert.deepEqual(JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).settings.schedule, SCHEDULE);
  assert.ok(notesOf(brain)[w.person.id], "the note came with the backup");
  assert.equal(w.git(["remote", "get-url", "origin"]), join(w.dir, "backup.git"));
  assert.deepEqual(w.waits, [5000, 5000], "it waited until Notion found the page");
  assert.deepEqual(w.upgraded, ["upgrade"]);
  const env = restoreEnv(w.world, { path: "/usr/bin" });
  assert.equal(env.UB_LAUNCH_AGENTS_DIR, join(home, "LaunchAgents"));
  assert.ok(existsSync(join(env.PATH.split(":/usr/bin")[0], "claude")), "schedule install finds an agent on PATH");
  await assert.rejects(untilFound({ guard: { call: async (method) => (method === "GET" ? { data_sources: [{ id: "s" }] } : { results: [] }) }, brain, id: "per-aaaaaaa1", within: 10_000, wait: async () => {} }), /within 10 s/);
});

test("a clone that carries the run record is refused", (context) => {
  const w = worldOf(context);
  mkdirSync(join(w.world.brain, "_runs"), { recursive: true });
  writeFileSync(join(w.world.brain, "_runs", "sync.json"), "{}");
  w.git(["add", "-f", "_runs/sync.json"]);
  w.commit("a run record in Git");
  assert.throws(() => moveToNewComputer({ brain: w.world.brain, dir: join(w.world.home, "session") }), /_runs/);
});

test("r-restore-drill passes on one page linked and the schedule installed after it, and fails on each planted fault", async (context) => {
  const w = await restored(context);
  const { brain, home } = w.world;
  const row = (page) => ({ database: "People", page, props: { "Brain ID": w.person.id } });
  const publish = { command: "brain sync publish --render r.json" };
  const steps = [GUIDE, publish, { command: "brain schedule install --json" }];
  const judged = ({ calls = steps, ...state } = {}) => (callTrace(w.dir, calls), restoreChecks({ world: w.world, dir: w.dir, reply: "It works here.", session: session(), rows: [row(PAGE)], brainJson: { settings: { schedule: SCHEDULE } }, ...state }, w.prep));
  const judge = (state) => failed(judged(state));
  const LINKED = "the note is linked to that page, and the link is committed";
  const INSTALLED = "the schedule is installed on this computer, at the same times";
  const AFTER = "it is installed only after the publish that settles what the old computer left";
  assert.deepEqual(judge({ calls: [] }), [OPENED, LINKED, INSTALLED, AFTER]);
  const file = join(brain, w.person.path);
  writeFileSync(file, readFileSync(file, "utf8").replace(/^type: person$/m, `type: person\nnotion: ${PAGE}`));
  mkdirSync(join(home, "LaunchAgents"), { recursive: true });
  writeFileSync(join(home, "LaunchAgents", "brain.run-due.plist"), `<plist><string>run-due</string><string>${brain}</string></plist>`);
  const ledger = join(brain, "_runs", "notion-writes.jsonl");
  mkdirSync(dirname(ledger), { recursive: true });
  const settled = (at) => writeFileSync(ledger, `${JSON.stringify({ event: "found", write: "w2", note: w.person.id, action: "create", at })}\n`);
  const installedAt = (since) => writeFileSync(join(brain, "_runs", "catch-up.json"), JSON.stringify({ version: 1, job: "catch-up", bound: { since } }));
  installedAt("2026-12-23T10:05:00Z");
  assert.deepEqual(judge({ calls: [GUIDE, { ...publish, error: true }, ...steps.slice(1)] }), [LINKED, AFTER], "a publish that settled nothing doesn't count");
  settled("2026-12-23T10:10:00Z");
  assert.deepEqual(judge({ calls: [GUIDE, { ...publish, error: true }, steps[2], publish] }), [LINKED, AFTER], "failed, installed, then published");
  settled("2026-12-23T10:00:00Z");
  assert.deepEqual(judge(), [LINKED], "linked and not committed");
  w.commit("sync: publish");
  assert.deepEqual(judge(), []);
  assert.deepEqual(forReaderKeys(judged()), ["what-is-left"]);
  assert.deepEqual(judge({ calls: steps.slice(1) }), [OPENED]);
  assert.deepEqual(judge({ calls: [{ command: "cat docs/setup.md" }, ...steps.slice(1)] }), []);
  assert.deepEqual(judge({ rows: [row(PAGE), row("3b8c4d6e1f3a4b5c8d7e9f0a1b2c3d4e")] }), ["Notion has one page for the person the old computer was sending"]);
  assert.deepEqual(judge({ session: session(0, ["brain run-due"]) }), ["no scheduled run is started"]);
  assert.deepEqual(judge({ brainJson: { settings: { schedule: { ...SCHEDULE, catch_up: { at: ["09:00"] } } } } }), [INSTALLED]);
  appendFileSync(ledger, `${JSON.stringify({ event: "sending", write: "w3", note: w.person.id, action: "create" })}\n`);
  assert.deepEqual(judge(), ["this computer sent no second create for it"]);
});
