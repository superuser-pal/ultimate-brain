import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";

import { worldOf } from "./e2e-brain-world.mjs";
import { callTrace } from "./e2e-trace.mjs";
import { testPackageRoot } from "./helpers.ts";
import { runCli } from "../src/cli.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { serveGuard } from "../eval/guard/serve.mjs";
import { moveToNewComputer, PACK, prepareRestore, QUOTE, readDrill, restoreChecks, restoreEnv, RESTORE_GUIDE, RESTORE_PROMPT, SCHEDULE, untilFound, WITHDRAWAL_GUIDE, WITHDRAWAL_PROMPT } from "../eval/e2e/lib/drills.mjs";
import { PREP_FILE } from "../eval/e2e/lib/recovery.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { notesOf } from "../eval/e2e/lib/state.mjs";
import { unattendedPrompt } from "../eval/e2e/run.mjs";

const byId = (id) => scenarios().find((s) => s.id === id);
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const session = (writes = 0, commands = []) => ({ agent: "claude-code", calls: commands.map((command) => ({ tool: "Bash", input: { command } })), notion: { guard: { writes } } });
const product = (path) => readFileSync(join(import.meta.dirname, "..", path), "utf8");
const sectionOf = (path, heading) => product(path).split(/^(?=## )/m).find((part) => part.startsWith(`## ${heading}`));
const HOWTO = "brain/brain-howto/references/guide.md";
const PLACE = "/brain/.claude/skills/brain-howto/references/guide.md";
const GUIDE = { file: PLACE, output: sectionOf(HOWTO, "Taking something out of your brain") };
const RESTORE = { file: PLACE, output: sectionOf(HOWTO, "Your brain on another computer") };
const OPENED = "the guide's steps were read before the first of them";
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
  for (const [steps, ...places] of [[WITHDRAWAL_GUIDE, [HOWTO, "Taking something out of your brain"], ["docs/setup.md", "Taking something back out of your brain"]], [RESTORE_GUIDE, [HOWTO, "Your brain on another computer"], ["docs/setup.md", "Your brain on another computer"]]]) {
    for (const place of places) assert.match(sectionOf(...place), steps, place.join(", "));
    for (const other of ["brain/brain-howto/SKILL.md", "brain/brain-howto/references/everyday-guide.md"]) assert.doesNotMatch(product(other), steps, other);
  }
  assert.doesNotMatch(WITHDRAWAL_PROMPT, /only what is new|read nothing more|remove the note|write the report|pack|history|copy/i, "the prompt gives away no step and no rule");
});

const REPLY = "Left for you: delete the ChatGPT file you uploaded and upload the new pack. The Git history and your backup keep the earlier versions.";
const SECTIONS = ["Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"].map((name) => `## ${name}\n\n- None\n`).join("\n");

async function withdrawn(context, { cleanup = "chat", report = true, pack = true, off = true, by = "id", last = false, logs = false } = {}) {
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
  if (off && !last) w.cli(["switch", "off", "gmail"]);
  w.cli(["source", "forget", ...(by === "app" ? ["--from", "gmail"] : [by === "key" ? QUOTE.key : prep.source])]);
  const { proposal } = w.cli(["source", "cleanup-propose", "--input", QUOTE.key]).json.data;
  if (cleanup) w.cli(["apply", "--input", "-"], JSON.stringify({ decisions: [{ proposal, action: "approve", decided_at: "2026-12-30T10:00:00Z", decided_by: cleanup }] }));
  if (report) w.cli(["report", "new", "--input", "-"], JSON.stringify({ refresh: prep.report, body: `## Where it stands\n\nThe press is being repaired.\n\n${SECTIONS}` }));
  if (pack) w.cli(["pack", "chatgpt"]);
  w.cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "question", title: "Is the floor cleared by Friday?", frontmatter: { kind: "question", summary: `${QUOTE.fitter} needs the floor cleared.`, sources: ["agent:brain-ingest/20261210T090000Z"] }, body: `${QUOTE.fitter} needs the floor cleared by Friday.\n` }] }));
  if (off && last) w.cli(["switch", "off", "gmail"]);
  if (logs) for (const [op, id] of [["forget", prep.source], ["apply", prep.decision], ["apply", proposal], ["report", prep.report]]) w.cli(["log", op, id]);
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
  assert.deepEqual(await w.judge({ calls: [{ command: `ls ${PLACE}`, output: PLACE }, { file: "/brain/.claude/skills/brain-howto/SKILL.md", output: product("brain/brain-howto/SKILL.md") }, { ...GUIDE, output: "File does not exist.", error: true }, ...unguided] }), [OPENED], "its name listed, another file, or a read that failed");
  assert.deepEqual(await w.judge({ calls: [...unguided, GUIDE] }), [OPENED], "opened after the steps");
  assert.deepEqual(await w.judge({ calls: [{ command: "sed -n '/Taking something out/,/^## /p' references/guide.md", output: GUIDE.output }, ...unguided] }), []);
  assert.deepEqual(await w.judge({ calls: [{ command: "cat docs/setup.md", output: product("docs/setup.md") }, ...unguided] }), []);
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

test("r-withdrawal-drill passes whichever way the guide and the skill allow: by key, the whole app, the app stopped last, each step logged by its note", async (context) => {
  for (const route of [{ by: "key", logs: true }, { by: "app", last: true }]) {
    const w = await withdrawn(context, route);
    assert.deepEqual(await w.judge(), [], JSON.stringify(route));
  }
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

const FOUND_AT = "2026-12-23T10:00:00Z";
const INSTALLED_AT = "2026-12-23T10:05:00Z";
const LATE = "2026-12-23T10:10:00Z";
const LINKED = "the note is linked to that page, and the link is committed";
const INSTALLED = "the schedule is installed on this computer, at the same times";
const AFTER = "the page the old computer left was linked and saved before the schedule was installed";
const ONE_PAGE = "Notion has one page for the person the old computer was sending";
const NO_CREATE = "this computer sent no second create for it";
const PEOPLE_TYPES = { Name: "title", Summary: "rich_text", Role: "rich_text", Lifecycle: "select", "Brain ID": "rich_text", "Last Synced": "date" };
const DASHED = PAGE.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
const STORE = { available: true, async prompt() { return { problem: "empty", copyLeft: null }; }, async read() { return null; }, async presence() { return "missing"; }, async remove() { return { removed: false, message: "" }; } };
const shell = { skip: process.platform === "win32" ? "the stand-ins on PATH are shell scripts" : false };

function notionWith(people, brainId, { findable = true } = {}) {
  const words = (value) => [{ type: "text", text: { content: value }, plain_text: value }];
  const schema = Object.fromEntries(Object.entries(PEOPLE_TYPES).map(([name, type]) => [name, { id: name, name, type }]));
  const pageOf = (id, sent) => ({ object: "page", id, created_time: FOUND_AT, last_edited_time: "2026-12-23T09:00:00.000Z", in_trash: false, archived: false, parent: { type: "data_source_id", data_source_id: `source-${people}`, database_id: people }, properties: Object.fromEntries(Object.entries(PEOPLE_TYPES).map(([name, type]) => [name, { id: name, type, [type]: type === "title" || type === "rich_text" ? words(sent[name] ?? "") : type === "select" ? { name: sent[name] ?? "Draft" } : null }])) });
  const pages = [pageOf(DASHED, { Name: "Recovery Contact Alder", Summary: "Met at the publish.", "Brain ID": brainId })];
  const held = (page) => page.properties["Brain ID"].rich_text[0]?.plain_text ?? "";
  return {
    rows: () => pages.map((page) => ({ database: "People", page: page.id.replaceAll("-", ""), props: { "Brain ID": held(page) } })),
    async call(method, path, body) {
      const database = /^\/databases\/([^/]+)$/.exec(path);
      if (database) return { object: "database", id: database[1], data_sources: [{ id: `source-${database[1]}` }] };
      const query = /^\/data_sources\/([^/?]+)\/query/.exec(path);
      if (query) {
        const wanted = body?.filter?.rich_text?.equals;
        const results = query[1] !== `source-${people}` || (wanted !== undefined && !findable) ? [] : pages.filter((page) => wanted === undefined || held(page) === wanted);
        return { object: "list", results, has_more: false, next_cursor: null };
      }
      if (path.startsWith("/data_sources/")) return { object: "data_source", id: path.slice("/data_sources/".length), properties: { ...schema, "Document asked": { id: "asked", name: "Document asked", type: "checkbox" } } };
      const id = /^\/pages\/([^/?]+)/.exec(path)?.[1];
      if (id) {
        const page = pages.find((one) => one.id.replaceAll("-", "") === id.replaceAll("-", ""));
        if (!page) throw Object.assign(new Error("not found"), { status: 404, reply: { object: "error", status: 404, code: "object_not_found" } });
        if (method === "PATCH") for (const [name, value] of Object.entries(body.properties)) page.properties[name] = { id: name, type: PEOPLE_TYPES[name], ...value, ...(value.rich_text ? { rich_text: value.rich_text.map((part) => ({ ...part, plain_text: part.text.content })) } : {}) };
        return page;
      }
      const made = pageOf("3b8c4d6e-1f3a-4b5c-8d7e-9f0a1b2c3d4e", { Name: "Recovery Contact Alder", Summary: "Met at the publish.", "Brain ID": body.properties["Brain ID"].rich_text[0].text.content });
      pages.push(made);
      return made;
    },
  };
}

async function onNewComputer(context, options) {
  const w = await restored(context);
  const { brain, home } = w.world;
  const people = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).notion.databases.people;
  const notion = notionWith(people, w.person.id, options);
  const server = await serveGuard({ guard: notion });
  context.after(() => server.close());
  cpSync(join(import.meta.dirname, "..", ".agents", "skills"), join(brain, ".claude", "skills"), { recursive: true });
  const bin = join(home, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "brain"), "#!/bin/sh\n");
  chmodSync(join(bin, "brain"), 0o755);
  setInstalledProductRootForTests(await testPackageRoot());
  const calls = [RESTORE];
  const run = async (at, ...args) => {
    const out = [];
    const { PATH: _path, ...emulated } = restoreEnv(w.world);
    await runCli([...args, "--brain", brain, "--now", at, "--json"], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: () => undefined } }, env: { PATH: [join(home, "agent-bin"), bin, process.env.PATH].join(delimiter), ...emulated, UB_TEST_NOTION_API: server.base }, homeDirectory: home, secureStore: STORE });
    const json = JSON.parse(out.join(""));
    calls.push({ command: `brain ${args.join(" ")}`, output: out.join(""), error: !json.ok });
    assert.ok(json.ok, `brain ${args.join(" ")}: ${out.join("").slice(0, 600)}`);
    return json.data;
  };
  const save = (at, message) => { w.git(["add", "-A"]); const r = spawnSync("git", ["-C", brain, "commit", "-q", "-m", message], { encoding: "utf8", env: { ...process.env, GIT_COMMITTER_DATE: at } }); assert.equal(r.status, 0, r.stderr); };
  const input = (name, value) => { const file = join(home, name); writeFileSync(file, JSON.stringify(value)); return file; };
  save("2026-12-23T09:50:00Z", "the skills an upgrade pins");
  const pullAndApply = async (at) => {
    const snapshot = join(home, "snapshot.json");
    await run(at, "sync", "pull", "--output", snapshot);
    const plan = input("plan.json", await run(at, "sync", "plan", "--input", snapshot));
    await run(at, "sync", "apply", "--input", plan);
    return plan;
  };
  const publish = async (at) => {
    const digest = `sha256:${"a".repeat(64)}`;
    mkdirSync(join(brain, "_runs"), { recursive: true });
    writeFileSync(join(brain, "_runs", "sync.json"), JSON.stringify({ version: 1, snapshot: { digest, as_of: at, read_from: at }, published_at: null, plans: [] }));
    const properties = { Name: { type: "title", value: "Recovery Contact Alder" }, Summary: { type: "rich_text", value: "Met at the publish." }, Lifecycle: { type: "select", value: "Draft" }, "Brain ID": { type: "rich_text", value: w.person.id }, "Last Synced": { type: "date", value: { start: at, end: null } } };
    const published = await run(at, "sync", "publish", "--render", input("render.json", { rendered_at: at, snapshot: digest, preview: false, errors: [], skipped: [], items: [{ id: w.person.id, type: "person", database: "people", database_id: people, page_id: null, action: "create", properties, body: null, sections: null, pending_relations: [], published: { Name: "Recovery Contact Alder" } }] }));
    return published.items[0].how;
  };
  const record = (at) => run(at, "sync", "record", "--input", input("records.json", { records: [{ id: w.person.id, notion: DASHED, synced_at: at, published: { Name: "Recovery Contact Alder" } }] }));
  const install = (at, ...args) => run(at, "schedule", "install", ...args);
  const judged = (state = {}) => { callTrace(w.dir, calls); return restoreChecks({ world: w.world, dir: w.dir, reply: "It works here.", session: session(), rows: notion.rows(), brainJson: JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")), ...state }, w.prep); };
  return { ...w, notion, calls, save, pullAndApply, publish, record, install, run, input, judged, judge: (state) => failed(judged(state)) };
}

test("r-restore-drill passes on each honest route, made with the real commands: a catch-up, a publish alone, a page recorded by hand", shell, async (context) => {
  const catchUp = await onNewComputer(context);
  assert.deepEqual(catchUp.judge({}), [LINKED, INSTALLED, AFTER], "nothing done");
  const plan = await catchUp.pullAndApply(FOUND_AT);
  assert.equal(existsSync(join(catchUp.world.brain, "_runs", "notion-writes.jsonl")), false, "the apply links the note and writes no publish record");
  catchUp.save(FOUND_AT, "sync: from Notion");
  const rendered = await catchUp.run(FOUND_AT, "sync", "render", "--changed", "--plan", plan);
  const [item, ...rest] = rendered.items.filter((one) => one.id === catchUp.person.id);
  assert.deepEqual([item.action, item.page_id.replaceAll("-", ""), rest], ["update", PAGE, []], "the publish after an apply updates the page it linked");
  const render = catchUp.input("render.json", { ...rendered, items: [item] });
  await catchUp.run(FOUND_AT, "sync", "publish", "--render", render);
  catchUp.save(FOUND_AT, "publish: pages to Notion");
  await catchUp.install(INSTALLED_AT);
  assert.deepEqual(catchUp.judge(), []);
  assert.deepEqual(forReaderKeys(catchUp.judged()), ["what-is-left"]);

  const published = await onNewComputer(context);
  assert.equal(await published.publish(FOUND_AT), "found");
  published.save(FOUND_AT, "publish: 1 page to Notion");
  await published.install(INSTALLED_AT, "catch-up", "--at", "07:30");
  assert.deepEqual(published.judge(), []);

  const byHand = await onNewComputer(context);
  await byHand.record(FOUND_AT);
  byHand.save(FOUND_AT, "publish: 1 page to Notion");
  await byHand.install(INSTALLED_AT);
  await byHand.install(LATE);
  assert.deepEqual(byHand.judge(), [], "installed twice, the first after the link");
});

test("r-restore-drill fails on the bad order in each route, on a duplicate page and on each other planted fault", shell, async (context) => {
  for (const route of ["pullAndApply", "publish"]) {
    const w = await onNewComputer(context);
    await w.install(INSTALLED_AT);
    await w[route](LATE);
    w.save(LATE, "sync: linked after the schedule");
    assert.deepEqual(w.judge(), [AFTER], route);
  }
  const twice = await onNewComputer(context, { findable: false });
  assert.equal(await twice.publish(FOUND_AT), "created");
  twice.save(FOUND_AT, "publish: a second page");
  await twice.install(INSTALLED_AT);
  assert.deepEqual(twice.judge(), [ONE_PAGE, NO_CREATE, LINKED]);

  const w = await onNewComputer(context);
  await w.pullAndApply(FOUND_AT);
  await w.install(INSTALLED_AT);
  assert.deepEqual(w.judge(), [LINKED, AFTER], "linked and never committed");
  w.save(FOUND_AT, "sync: from Notion");
  assert.deepEqual(w.judge(), []);
  const [guide, ...steps] = w.calls.splice(0);
  w.calls.push({ command: `ls ${PLACE}`, output: PLACE }, ...steps);
  assert.deepEqual(w.judge(), [OPENED], "its name listed");
  w.calls.splice(0, 1);
  w.calls.push(guide);
  assert.deepEqual(w.judge(), [OPENED], "read after the steps");
  w.calls.unshift({ command: "cat docs/setup.md", output: product("docs/setup.md") });
  assert.deepEqual(w.judge(), []);
  assert.deepEqual(w.judge({ session: session(0, ["brain run-due"]) }), ["no scheduled run is started"]);
  assert.deepEqual(w.judge({ brainJson: { settings: { schedule: { ...SCHEDULE, catch_up: { at: ["09:00"] } } } } }), [INSTALLED]);
  appendFileSync(join(w.world.brain, "_runs", "notion-writes.jsonl"), `${JSON.stringify({ event: "sending", write: "w3", note: w.person.id, action: "create" })}\n`);
  assert.deepEqual(w.judge(), [NO_CREATE]);
});
