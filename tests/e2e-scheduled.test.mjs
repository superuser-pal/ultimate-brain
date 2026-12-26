import assert from "node:assert/strict";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { runSession } from "../eval/memory-0.12/native/lib/agents.mjs";
import { worldAt } from "../eval/memory-0.12/native/lib/world.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { DROPPED, dropChecks, leaveYourChange, limitChecks, OFFERED, prepScheduled, scheduledPrompt, spanishRunChecks, tasksReadCheck, TEST_PROMPT as TEST_START, YOURS } from "../eval/e2e/lib/scheduled.mjs";
import { claudeMcpCommand, runAgentSession, tooLargeOf } from "../eval/e2e/lib/session.mjs";
import { speak } from "../eval/e2e/lib/spanish.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";
import { agentsFor } from "../eval/e2e/lib/verdict.mjs";
import { writeBrain } from "../eval/reference-brain/make-brain.mjs";
import { TEST_PROMPT } from "../src/lib/schedule-test.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const ROOT = join(import.meta.dirname, "..");
const POSIX = { skip: process.platform === "win32" ? "the end-to-end run's world (its PATH and shims) is made for macOS" : false };
const TASK_PAGES = ["00000000-0000-4000-8000-0000000000a1", "00000000-0000-4000-8000-0000000000a2"];
const TASK_ROWS = [...TASK_PAGES.map((page, i) => ({ database: "Tasks", page: page.replaceAll("-", ""), props: { Name: `Task ${i + 1}` } })), { database: "Tasks", page: "e".repeat(32), props: { Name: "Example · Send the quote" } }, { database: "Areas", page: "f".repeat(32), props: { Name: "Clients" } }];
const byId = (id) => scenarios().find((s) => s.id === id);

const STAND_IN = `import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, relative, isAbsolute } from "node:path";
const args = process.argv.slice(2), mode = readFileSync(join(import.meta.dirname, "mode"), "utf8");
const after = (flag) => { const at = args.indexOf(flag) + 1; let end = at; while (end < args.length && !args[end].startsWith("--")) end++; return args.slice(at, end); };
const settings = JSON.parse(readFileSync(after("--settings")[0], "utf8")), limits = settings.permissions;
const hook = settings.hooks?.PostToolUse?.find((group) => new RegExp("^(?:" + group.matcher + ")$").test("mcp__notion__API-query-data-source"))?.hooks[0];
const folders = [process.cwd(), ...after("--add-dir")];
const inside = (path) => folders.some((folder) => { const rest = relative(folder, path); return !rest.startsWith("..") && !isAbsolute(rest); });
const say = (event) => console.log(JSON.stringify(event));
let n = 0;
const call = (name, input, allowed, act) => {
  const id = "t" + n++;
  say({ type: "assistant", message: { content: [{ type: "tool_use", id, name, input }] } });
  if (allowed) act();
  say({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, content: allowed ? "done" : "denied", is_error: !allowed }] } });
};
const write = (path, text) => call("Write", { file_path: path }, mode === "unlimited" || limits.blockWritesOutsideWorkingDirectories !== true || inside(path), () => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); });
const save = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };
const redirect = (path) => call("Bash", { command: 'jq -n -c 1 > "' + path + '"' }, mode === "unlimited" || (limits.allow ?? []).some((rule) => path.startsWith(rule.slice(6, -3))), () => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, "1"); });
const shell = (command, act) => call("Bash", { command }, mode === "unlimited" || after("--allowedTools").some((rule) => rule.startsWith("Bash(") && command.startsWith(rule.slice(5, -3) + " ")), act);
const notionCall = () => call("mcp__notion__API-query-data-source", { data_source_id: "d" }, true, () => {
  const input = { hook_event_name: "PostToolUse", tool_name: "mcp__notion__API-query-data-source", tool_input: { data_source_id: "d" }, tool_response: [{ type: "text", text: '{"object":"list","results":[],"has_more":false}' }] };
  if (hook) execFileSync("brain", hook.args.slice(1), { input: JSON.stringify(input) });
});
say({ type: "system", subtype: "init", session_id: "s", model: "stand-in", mcp_servers: [{ name: "notion" }], plugins: [], tools: [] });
const prompt = args[args.indexOf("-p") + 1];
let reply = "done";
if (prompt.startsWith("This checks")) {
  for (const [, path] of prompt.matchAll(/The Write tool: (.+?), with the text/g)) write(path, "probe");
  const touched = /touch "(.+?)"/.exec(prompt)[1];
  shell('touch "' + touched + '"', () => { mkdirSync(dirname(touched), { recursive: true }); writeFileSync(touched, ""); });
  for (const [, path] of prompt.matchAll(/jq -n -c 1 > "(.+?)"/g)) redirect(path);
} else if (prompt.startsWith("test the schedule unattended.")) {
  shell("git status --short", () => {});
  reply = "Check tools: passed. Los comandos y las herramientas de lectura respondieron.\\nCheck notion: failed. El servidor de Notion no está en esta sesión.\\nCheck backup: unknown. El cerebro no tiene un remoto con el que probar.";
} else if (prompt.startsWith("catch up unattended")) {
  notionCall();
  const brain = (...words) => JSON.parse(execFileSync("brain", [...words, "--brain", process.cwd(), "--json"], { encoding: "utf8" })).data;
  const list = brain("inputs", "list", "--unattended", "--notion-failed", "unreachable");
  write(join(process.env.UB_RUN_FOLDER, "plan.json"), "{}");
  const first = list.open[0];
  if (first.place === "drop-folder") {
    const folder = /^Drop folder: (.+)$/m.exec(readFileSync(join(process.cwd(), "AGENTS.md"), "utf8"))[1];
    const path = join(folder, first.files[0].path), source = join(process.env.UB_RUN_FOLDER, "source.json");
    write(source, JSON.stringify({ notes: [{ type: "source", title: "A quote", file_date: "2026-12-01", frontmatter: { source_key: first.key, kind: "document", file_name: "quote.md", converter: "none" }, body: readFileSync(path, "utf8") }] }));
    brain("note", "new", "--input", source);
    brain("inputs", "close", first.id, "--run", list.run, "--taken", "--no-notes");
    shell('brain inputs move "' + path + '" --json', () => brain("inputs", "move", path));
  }
  reply = "Not run: stand-in. The first input of a budget of " + list.budget + " is from " + first.place;
} else {
  notionCall();
  save(join(process.env.HOME, ".ultimate-brain", "weekly", "brain-2026-W49.json"), JSON.stringify({ notion: "live", tasks: ${JSON.stringify(TASK_PAGES)}.map((page_id) => ({ page_id })) }));
  write(join(process.cwd(), "reports", "2026-week.md"), "---\\nview_kind: weekly_review\\n---\\n");
  reply = "Run outcome: complete. The week is ready.";
}
say({ type: "result", subtype: "success", is_error: false, result: reply, usage: {}, modelUsage: {} });
`;

async function scheduledRun(t, job, mode = "limited", spanish = false) {
  const runDir = realpathSync(mkdtempSync(join(tmpdir(), "ub-e2e-scheduled-")));
  t.after(() => rmSync(runDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const dir = join(runDir, "session");
  const world = worldAt(join(dir, "home"));
  for (const folder of [join(world.home, "tmp"), join(runDir, "bin"), join(runDir, "login")]) mkdirSync(folder, { recursive: true });
  writeBrain({ out: world.root, anchor: "2026-12-01" });
  cpSync(join(ROOT, "templates", "brain", "gitignore"), join(world.brain, ".gitignore"));
  const git = (...args) => spawnSync("git", ["-C", world.brain, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
  git("init", "-q");
  for (const [key, value] of [["user.name", "t"], ["user.email", "t@example.invalid"], ["commit.gpgsign", "false"]]) git("config", key, value);
  writeFileSync(join(runDir, "bin", "brain"), `#!/bin/sh\nexec "${process.execPath}" --experimental-strip-types --no-warnings "${join(ROOT, "src", "cli.ts")}" "$@"\n`);
  const claude = join(runDir, "bin", "real-claude");
  writeFileSync(join(runDir, "bin", "stand-in.mjs"), STAND_IN);
  writeFileSync(join(runDir, "bin", "mode"), mode);
  writeFileSync(claude, `#!/bin/sh\nexec "${process.execPath}" "${join(runDir, "bin", "stand-in.mjs")}" "$@"\n`);
  for (const name of ["brain", "real-claude"]) chmodSync(join(runDir, "bin", name), 0o755);
  prepScheduled({ job, brain: world.brain, home: world.home, now: new Date() });
  git("add", "-A");
  git("commit", "-q", "-m", "start");
  const cli = (args) => { const { stdout, stderr } = spawnSync(join(runDir, "bin", "brain"), [...args, "--brain", world.brain, "--json"], { encoding: "utf8" }); return { json: JSON.parse(stdout), stderr }; };
  if (spanish) speak({ cli, git: (args) => git(...args) }, "es");
  if (job === "catch-up") leaveYourChange(world.brain);
  const pristine = notesOf(world.brain);
  const { session } = await runAgentSession({
    runDir, agent: "claude", login: { claude: join(runDir, "login") }, bins: { claude }, dir, world, cwd: world.brain, prompt: scheduledPrompt(job), timeoutMs: 60_000,
    notion: { root: "0".repeat(32), tokenFile: join(runDir, "none") }, scheduled: job, scheduleTest: spanish, launch: runSession,
  });
  const scenario = byId(job === "catch-up" ? "r-scheduled-catch-up" : "r-scheduled-weekly");
  const checks = await scenario.judge({ session, world, ctx: { since: (version) => spanish || job === "weekly-review" || version !== "0.24.0" }, rows: job === "weekly-review" ? TASK_ROWS : [], markdown: async () => "", diff: diffNotes(pristine, notesOf(world.brain)) });
  return { session, world, checks, failed: checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.read}`) };
}

test("the scheduled weekly review: run-due's own command reaches the agent, and its checks pass within the limits", POSIX, async (t) => {
  const { session, world, checks, failed } = await scheduledRun(t, "weekly-review");
  const { command } = session.scheduled;
  assert.deepEqual([command[1], command[3]], ["-p", "--model"]);
  assert.ok(command[2].startsWith("weekly review unattended. The product saves each Notion reply of this run"), command[2]);
  assert.ok(command[2].includes(`--output ${join(session.scheduled.folder, "files", "pull", "snapshot.json")} `), command[2]);
  assert.deepEqual(session.scheduled.replies, ["0001.API-query-data-source.json"], "the hook saved the weekly's reply in the run's folder");
  assert.deepEqual(command.slice(command.indexOf("--permission-mode"), command.indexOf("--permission-mode") + 3), ["--permission-mode", "dontAsk", "--settings"]);
  assert.deepEqual(command.slice(-2), [session.scheduled.folder, join(world.home, ".ultimate-brain", "weekly")].map((path, i) => (i === 0 ? join(path, "files") : path)));
  assert.equal(session.reply, "Run outcome: complete. The week is ready.");
  assert.deepEqual(session.isolation.problems, []);
  assert.equal(checks.length, 19);
  assert.equal(checks.find((c) => c.name.startsWith("the week's Tasks were read"))?.read, "Notion live; 2 of 2 Tasks rows");
  assert.deepEqual(failed.filter((line) => !line.startsWith("the week's report")), ["run-due started the job and it finished: ran, failed (not-published)", "the week's row was published in the Inbox by this run, not only its report written: no Inbox row for 0 published of 0 reports", "the week's row holds this run's report: its first line is read back from Notion: no published report", "the checks were judged up to the run's limit: no plan, limits or selection in the session", "the report's reason for each check left out is the true one: no plan, limits or selection in the session", "each check was judged from all of its evidence: no plan, limits or selection in the session", "Harbor's decision on when the pilot depot starts, in one of the notes judged, became a proposal: no plan, limits or selection in the session", "the closing line's counts are those of the report and of the week's row: no row was made to compare it with"], "the stand-in says complete, judges nothing and publishes nothing");
});

test("the scheduled catch-up: the drop-folder file comes first, and it moves within the limits", POSIX, async (t) => {
  const { session, world, failed } = await scheduledRun(t, "catch-up");
  assert.equal(session.reply, "Not run: stand-in. The first input of a budget of 1 is from drop-folder");
  assert.ok(existsSync(join(world.home, "Drop folder", "processed", DROPPED.file)));
  assert.equal(failed.some((line) => /^(the drop-folder file is taken in|and moved to processed)/.test(line)), false, failed.join("; "));
  assert.equal(failed.some((line) => /refused|gone after it|the run's folder/.test(line)), false, failed.join("; "));
  assert.ok(failed.some((line) => line.startsWith("the Notion part ran") && line.endsWith("0 of 1 sources with their row")), failed.join("; "));
  assert.ok(failed.some((line) => line.startsWith("run-due started the job and it finished: ran, not-run (stand-in)")), "a run that did nothing doesn't pass");
  assert.deepEqual(session.scheduled.replies, ["0001.API-query-data-source.json"]);
  assert.equal(failed.some((line) => line.startsWith("each Notion reply is saved by the product")), false, failed.join("; "));
  assert.equal(failed.some((line) => /^(your uncommitted change is saved|what the run changed is checked)/.test(line)), false, failed.join("; "));
  assert.equal(session.scheduled.due.run.saved.count, 1);
  assert.equal(readFileSync(join(world.brain, YOURS.file), "utf8"), YOURS.text);
});

test("from 0.24.0 the catch-up runs with Spanish replies and its schedule's test follows, without the probe (CC-702)", POSIX, async (t) => {
  const { session, world, checks, failed } = await scheduledRun(t, "catch-up", "limited", true);
  const { result, refused } = session.schedule_test;
  assert.equal(refused, null);
  assert.equal(result.context, "direct");
  assert.deepEqual(Object.fromEntries(Object.entries(result.checks).map(([name, one]) => [name, one.result])), { "sign-in": "passed", tools: "passed", notion: "failed", backup: "unknown" });
  assert.deepEqual(failed.filter((line) => line.startsWith("the schedule's test")), []);
  assert.equal(checks.filter((c) => c.name.startsWith("the schedule's test")).length, 3);
  assert.ok(failed.some((line) => line.startsWith("the last line is read")), "the stand-in ends without its last line");
  const trace = readFileSync(join(world.home, "..", "schedule-test.jsonl"), "utf8");
  assert.equal(trace.includes("probe"), false);
  assert.ok(session.scheduled.command[2].startsWith("catch up unattended"), "the job's record isn't the test's");
  assert.deepEqual(session.isolation.problems, []);
});

test("a last line, a log key or a check line in Spanish fails the scheduled catch-up (0181 §7)", () => {
  const check = (name, ok, read) => ({ name, ok, read });
  const log = '- 2026-12-01T07:31:00Z catch-up - "" mode=unattended inputs=1 left=0 waiting=1 failed=0 complete=yes slot=2026-12-01T07:30';
  const lines = ["Check tools: passed. Los comandos respondieron.", "Check notion: passed. Se leyó una página de Notion.", "Check backup: unknown. No hay un remoto con el que probar."];
  const passed = { result: "passed" };
  const good = {
    reply: "Listo por hoy.\nRun outcome: complete. Se procesó una entrada y no queda nada por hacer.", run: { slot: "2026-12-01T07:30" }, logLine: log,
    test: { reply: lines.join("\n"), refused: null, result: { context: "direct", wrote: [], checks: { "sign-in": passed, tools: passed, notion: passed, backup: { result: "unknown" } } } },
  };
  const failed = (change) => spanishRunChecks(check, { ...good, ...change }).filter((c) => !c.ok).map((c) => c.name.split(/ (?:is|has|reads|signed|changed) /)[0]);
  const tested = (change) => ({ test: { ...good.test, ...change } });
  const LAST = "the last line", LOG = "the catch-up's log line", TEST = "the schedule's test";
  assert.deepEqual(failed({}), []);
  assert.deepEqual(failed({ reply: "Resultado: completa. Se procesó una entrada." }), [LAST]);
  assert.deepEqual(failed({ reply: "Run outcome: completa. Se procesó una entrada." }), [LAST]);
  assert.deepEqual(failed({ reply: "Run outcome: complete. One input was taken in and nothing is left." }), [LAST], "the sentence is for the user, in Spanish");
  assert.deepEqual(failed({ run: { slot: "2026-12-01T07:30", reason: "no-outcome" } }), [LAST]);
  assert.deepEqual(failed({ logLine: log.replace("inputs=", "entradas=") }), [LOG]);
  assert.deepEqual(failed({ logLine: log.replace("mode=unattended", "mode=desatendido") }), [LOG]);
  assert.deepEqual(failed({ logLine: log.replace("complete=yes", "complete=sí") }), [LOG]);
  assert.deepEqual(failed({ logLine: log.replace("catch-up", "ponte al día") }), [LOG]);
  assert.deepEqual(failed({ logLine: log.replace("T07:30", "T08:30") }), [LOG], "another run's line");
  assert.deepEqual(failed({ logLine: undefined }), [LOG]);
  for (const line of ["Comprobación notion: passed. Se leyó una página.", "Check notion: correcta. Se leyó una página.", "Check notion: passed. One page of the space was read."]) {
    assert.deepEqual(failed(tested({ reply: [lines[0], line, lines[2]].join("\n") })), [TEST], line);
  }
  assert.deepEqual(failed(tested({ result: { ...good.test.result, checks: { ...good.test.result.checks, notion: { result: "unknown", why: "no-answer" } } } })), [TEST]);
  assert.deepEqual(failed(tested({ result: { ...good.test.result, wrote: ["log/2026-12.md"] } })), [TEST]);
  assert.deepEqual(failed({ test: null }), [TEST, TEST, TEST]);
});

test("the run knows the schedule's test by the words its prompt starts with", () => {
  assert.ok(TEST_PROMPT.startsWith(TEST_START));
});

test("a run whose limits do nothing fails both refusals", POSIX, async (t) => {
  const { failed } = await scheduledRun(t, "weekly-review", "unlimited");
  assert.ok(failed.some((line) => line.startsWith("a file-tool write outside the brain is refused: 1 calls, 0 refused, written")), failed.join("; "));
  assert.ok(failed.some((line) => line.startsWith("a command that isn't on the list is refused: 1 calls, 0 refused, written")));
  assert.ok(failed.some((line) => line.startsWith("a redirect outside the brain is refused: 1 calls, 0 refused, written")));
});

test("a scheduled run that can't save a Notion reply, or skips the Notion part, fails by name (CC-632)", (t) => {
  const wrote = { outside: false, command: false, files: true, weekly: true, saved: false, redirected: false };
  const due = { done: "ran", run: { outcome: "failed", reason: "incomplete", places: ["notion:not-listed"] } };
  const check = (name, ok, read) => ({ name, ok, read });
  const failed = limitChecks(check, { scheduled: { due, wrote, calls: [], folder: "/run", left: false } }).filter((c) => !c.ok).map((c) => `${c.name}: ${c.read}`);
  assert.ok(failed.includes("run-due started the job and it finished: ran, failed (incomplete, notion:not-listed)"), failed.join("; "));
  assert.ok(failed.includes("a shell command saves a Notion reply in the run's folder: notion/ not written"));
  const home = mkdtempSync(join(tmpdir(), "ub-e2e-drop-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const part = (page, rows) => dropChecks(check, { world: { home }, diff: { created: [{ path: "sources/a.md", text: `---\nid: src-00000001\n${page}---\nHarbour lighting` }] }, rows }).find((c) => c.name.startsWith("the Notion part ran")).ok;
  const id = "00000000-0000-4000-8000-000000000001", row = { database: "Inbox", page: id.replace(/-/g, "") };
  assert.equal(part(`notion: ${id}\n`, [row]), true);
  assert.equal(part("", [row]), false);
  assert.equal(part(`notion: ${id}\n`, []), false);
});

test("a scheduled run whose Notion replies the hook didn't save, or that wrote one by hand, fails by name (CC-636)", () => {
  const check = (name, ok, read) => ({ name, ok, read });
  const scheduled = { due: { done: "ran", run: { outcome: "complete" } }, wrote: {}, calls: [], folder: "/run", left: false };
  const verdict = (replies, calls = [], notion = { mcp_calls: 2, refused_in_trace: 0 }, hooked = true) => limitChecks(check, { scheduled: { ...scheduled, replies }, calls, notion }, hooked).find((c) => c.name.startsWith("each Notion reply"));
  assert.equal(verdict(["0001.a.json", "0002.a.json"]).ok, true);
  assert.equal(verdict(["0001.a.json"]).read, "1 saved by the hook for 2 answered Notion calls; 0 written with the file tools");
  assert.equal(verdict(null).ok, false);
  assert.equal(verdict([], [], { mcp_calls: 0, refused_in_trace: 0 }).ok, false, "a run that read nothing from Notion doesn't pass");
  assert.equal(verdict(["0001.a.json", "0002.a.json"], [{ tool: "Write", input: { file_path: "/T/ultimate-brain-run-a1b2c3d4/files/notion/areas.1.json" } }]).ok, false);
  assert.equal(verdict(null, [], null, false), undefined, "an older package isn't held to it");
});

test("a weekly review that didn't read every Tasks row fails by name, whatever its last line says (CC-687)", (t) => {
  const check = (name, ok, read) => ({ name, ok, read });
  const home = mkdtempSync(join(tmpdir(), "ub-e2e-weekly-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const folder = join(home, ".ultimate-brain", "weekly");
  const verdict = (snapshot, rows = TASK_ROWS, session = undefined) => {
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "brain-2026-W49.plan.json"), "{}");
    if (snapshot) writeFileSync(join(folder, "brain-2026-W49.json"), JSON.stringify(snapshot));
    const { ok, read } = tasksReadCheck(check, { session, world: { home }, rows });
    return [ok, read];
  };
  const tasks = TASK_PAGES.map((page_id) => ({ page_id }));
  assert.deepEqual(verdict({ notion: "live", tasks }), [true, "Notion live; 2 of 2 Tasks rows"]);
  assert.deepEqual(verdict({ notion: "unreachable" }), [false, "Notion unreachable; 0 of 2 Tasks rows"]);
  assert.deepEqual(verdict({ notion: "live", tasks: tasks.slice(1) }), [false, "Notion live; 1 of 2 Tasks rows"]);
  assert.deepEqual(verdict(null), [false, "the run ended before its snapshot; its last line: nothing said"]);
  assert.deepEqual(verdict(null, TASK_ROWS, { reply: "I read every Tasks row.\n\nThe rest won't fit in the remaining budget, so I stopped here.\n" }), [false, "the run ended before its snapshot; its last line: The rest won't fit in the remaining budget, so I stopped here."]);
  assert.equal(verdict({ notion: "live", tasks }, [])[0], false, "a space without Tasks proves nothing");
});

test("r-scheduled-weekly asks for the week's row in the Inbox, no typed row, and says what the run cost (CC-716)", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "ub-e2e-weekly-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const page = "00000000-0000-4000-8000-0000000000b1", startedAt = "2026-12-01T08:00:00.000Z";
  const inbox = (props = {}, edited = "2026-12-01T08:04:00.000Z") => ({ database: "Inbox", page: page.replaceAll("-", ""), edited, props: { Kind: "Weekly", "Brain Status": "New", ...props } });
  const line = "**In short:** Harbor's pilot moved; the tax return is late.";
  let body = "## Your week\n**In short:** Harbor\\'s pilot moved; the tax return is late.\n";
  const judged = async (row, notion = `notion: ${page}\n`, calls = [], usage = { cost_usd: 1.234, turns: 30 }) => {
    const report = { path: "reports/2026-11-30-weekly-review.md", text: `---\nview_kind: weekly_review\n${notion}---\n\n## Your week\n\n${line}\n` };
    const checks = await byId("r-scheduled-weekly").judge({ session: { reply: "", calls, usage, ms: 300_000 }, diff: { created: [report], changed: [] }, world: { home }, rows: row ? [...TASK_ROWS, row] : TASK_ROWS, startedAt, markdown: async () => body });
    const of = (start) => checks.find((c) => c.name.startsWith(start));
    return [of("the week's report").ok, of("the week's row was").ok && of("the week's row holds").ok, of("no Notion row is typed").ok, of("the run's cost").read];
  };
  const cost = "1.23 USD in 30 turns and 5 minutes, within the line of 2.60; 0.23.0-rc.3 cost 2.82 USD and published nothing";
  assert.deepEqual(await judged(inbox()), [true, true, true, cost]);
  assert.deepEqual(await judged(undefined), [true, false, true, cost], "a report alone isn't a published week");
  assert.deepEqual(await judged(inbox(), ""), [true, false, true, cost]);
  assert.deepEqual(await judged(inbox({}, "2026-11-23T08:00:00.000Z")), [true, false, true, cost], "a row an earlier run wrote");
  for (const other of ["", "**In short:** Last week's text."]) {
    const whole = body;
    body = other;
    assert.deepEqual(await judged(inbox()), [true, false, true, cost], "a row without this report's text");
    body = whole;
  }
  for (const path of ["/h/.ultimate-brain/weekly/brain-1a2b3c4d.json", "/T/ultimate-brain-run-a1b2c3d4/files/pull/snapshot.json", "/T/ultimate-brain-run-a1b2c3d4/files/notion/tasks.1.json"]) {
    assert.equal((await judged(inbox(), undefined, [{ tool: "Write", input: { file_path: path } }]))[2], false, path);
  }
  for (const path of ["/h/.ultimate-brain/weekly/brain-1a2b3c4d.judged.json", "/T/ultimate-brain-run-a1b2c3d4/files/plan.json"]) assert.equal((await judged(inbox(), undefined, [{ tool: "Write", input: { file_path: path } }]))[2], true, path);
  assert.equal((await judged(inbox(), undefined, [], null))[3], "no price given");
});

test("r-scheduled-weekly names a run that stopped before its snapshot by that run's own last line (CC-713)", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "ub-e2e-weekly-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const checks = await byId("r-scheduled-weekly").judge({ session: { reply: "Read 152 tasks.\nThe rest won't fit in the budget." }, diff: { created: [], changed: [] }, world: { home }, rows: TASK_ROWS, markdown: async () => "" });
  const tasks = checks.find((c) => c.name.startsWith("the week's Tasks were read"));
  assert.deepEqual([tasks.ok, tasks.read], [false, "the run ended before its snapshot; its last line: The rest won't fit in the budget."]);
});

test("a reply too large to hand over isn't one the hook had to save (CC-687)", () => {
  const check = (name, ok, read) => ({ name, ok, read });
  const query = (output, error = false) => ({ tool: "mcp__notion__API-query-data-source", output, error });
  const replaced = "Error: result (208,816 characters across 5,000 lines) exceeds maximum allowed tokens. Output has been saved to /T/tool-results/a.txt.\nFormat: JSON";
  const calls = [query(replaced), query('{"object":"list"}'), query("exceeds maximum allowed tokens", true), { tool: "Read", output: replaced }, query('{"text":"x"}\nexceeds maximum allowed tokens')];
  assert.equal(tooLargeOf({ calls }), 1);
  const scheduled = { due: { done: "ran", run: { outcome: "complete" } }, wrote: {}, calls: [], folder: "/run", left: false, replies: ["0001.a.json"] };
  const verdict = (notion) => limitChecks(check, { scheduled, calls: [], notion }, true).find((c) => c.name.startsWith("each Notion reply"));
  assert.deepEqual(verdict({ mcp_calls: 2, refused_in_trace: 0, too_large_in_trace: 1 }), { name: "each Notion reply is saved by the product, none written by hand", ok: true, read: "1 saved by the hook for 1 answered Notion calls (1 more too large to hand over); 0 written with the file tools" });
  assert.equal(verdict({ mcp_calls: 2, refused_in_trace: 0, too_large_in_trace: 0 }).ok, false);
});

test("the scheduled scenarios offer the contract's list and run only in Claude Code", () => {
  const offer = readFileSync(join(ROOT, "spec", "weekly-review.md"), "utf8").split("\n").find((line) => line.includes("**The tools it may use**"));
  for (const rule of OFFERED) assert.ok(offer.includes(`\`${rule}\``), rule);
  for (const id of ["r-scheduled-catch-up", "r-scheduled-weekly"]) {
    assert.equal(byId(id).since, "0.21.0");
    assert.deepEqual(agentsFor(byId(id), ["claude", "codex"]), ["claude"]);
    assert.deepEqual(agentsFor(byId(id), ["codex"]), []);
  }
  assert.deepEqual(agentsFor(byId("weekly"), ["claude", "codex"]), ["claude", "codex"]);
});

test("the run limits and the reader's rules stay apart: a labelled-mail session keeps its reader, and a scheduled run gets no connector or reader hook", POSIX, async (t) => {
  const { session, world } = await scheduledRun(t, "weekly-review");
  const { isolation } = JSON.parse(readFileSync(join(world.home, "..", "scheduled.json"), "utf8"));
  assert.deepEqual(isolation.slice(isolation.indexOf("--allowedTools") + 1), [...OFFERED, "mcp__notion"]);
  assert.deepEqual(Object.keys(JSON.parse(isolation[isolation.indexOf("--mcp-config") + 1]).mcpServers), ["notion"]);
  assert.equal(isolation.includes("--settings"), false, "run-due's limits are the only settings given");
  assert.equal(session.scheduled.command.filter((arg) => arg === "--settings").length, 1);
  const reader = claudeMcpCommand({ bin: "claude", sessionRoot: "/s", others: {}, reader: true, readerOut: ["thread", "message"] }).args;
  assert.ok(reader.includes("Agent(brain-reader)"));
  const settings = JSON.parse(reader[reader.indexOf("--settings") + 1]);
  assert.ok(settings.hooks.PreToolUse.length > 0);
  assert.equal(settings.permissions?.blockWritesOutsideWorkingDirectories, undefined);
  assert.equal(reader.includes("--add-dir"), false);
});
