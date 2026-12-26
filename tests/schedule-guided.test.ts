import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { appendFile, chmod, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { ONE_COMMAND_A_CALL, type AgentProcess, type AgentSpawn } from "../src/lib/agent-start.ts";
import type { SchedulerProcess, SetupTokenProcess } from "../src/lib/command.ts";
import { RUN_COSTS, belowKnownCost, jobCost, runsPerMonth } from "../src/lib/job-table.ts";
import { requestPath, resultPath, TEST_PROMPT, testLines } from "../src/lib/schedule-test.ts";
import type { SecureStore, StoreItem } from "../src/lib/secure-store.ts";
import { SetupTokenOutput, TOKEN_SHOWN, tokenOf } from "../src/lib/setup-token-output.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const exec = promisify(execFile);
const SONNET = "claude-sonnet-5-5";
const OPUS = "claude-opus-5-5";
const CODEX_MODEL = "gpt-5.2-codex";
const NOW = "2026-12-22T09:00:00Z";
const HOST = "this-host";
const TOKEN = `sk-ant-oat01-${"Q7xZ".repeat(24)}AA`;
const PASTED = `sk-ant-oat01-${"pAst".repeat(24)}AA`;
const ALL_PASSED = "Check tools: passed. The brain and Git commands ran.\nCheck notion: passed. The search answered.\nCheck backup: passed. origin answered.\n";

interface World {
  dir: string;
  home: string;
  bin: string;
  env: NodeJS.ProcessEnv;
}

type Platform = "darwin" | "win32" | "linux";

async function git(dir: string, ...args: string[]) {
  return exec("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir });
}

async function world(context: TestContext, platform: Platform = "darwin", options: { real?: boolean } = {}): Promise<World> {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "guided-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const bin = join(home, "bin");
  await mkdir(bin);
  for (const name of platform === "win32" ? ["claude.exe", "codex.exe", "brain.cmd"] : ["claude", "codex", "brain"]) {
    await writeFile(join(bin, name), "#!/bin/sh\n");
    await chmod(join(bin, name), 0o755);
  }
  await git(dir, "init", "-q");
  await git(dir, "add", "-A");
  await git(dir, "commit", "-q", "-m", "start");
  const env: NodeJS.ProcessEnv = { PATH: bin, UB_SCHEDULE_PLATFORM: platform, USERDOMAIN: "WORKPC", USERNAME: "sam", LOCALAPPDATA: join(home, "AppData", "Local") };
  if (options.real !== true) {
    if (platform === "darwin") env.UB_LAUNCH_AGENTS_DIR = join(home, "LaunchAgents");
    if (platform === "win32") env.UB_WINDOWS_TASKS_DIR = join(home, "tasks");
  }
  return { dir, home, bin, env };
}

interface Extra {
  agent?: AgentProcess;
  store?: SecureStore;
  scheduler?: SchedulerProcess;
  setupToken?: SetupTokenProcess;
  terminal?: boolean;
  screen?: string[];
  env?: NodeJS.ProcessEnv;
}

async function cli(w: World, args: string[], extra: Extra = {}) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli([...args, "--brain", w.dir, "--now", NOW, "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: (value) => err.push(String(value)) } },
    env: extra.env ?? w.env, homeDirectory: w.home, hostname: HOST,
    secureStore: extra.store ?? memoryStore().store,
    ...(extra.agent === undefined ? {} : { agentProcess: extra.agent }),
    ...(extra.scheduler === undefined ? {} : { scheduler: extra.scheduler }),
    ...(extra.setupToken === undefined ? {} : { setupToken: extra.setupToken }),
    ...(extra.terminal === undefined ? {} : { terminal: extra.terminal }),
    terminalOutput: { write: (value: string) => extra.screen?.push(value) },
  });
  return { code, json: JSON.parse(out.join("")), stdout: out.join(""), stderr: err.join("") };
}

const install = async (w: World, args: string[], extra: Extra = {}) => {
  const done = await cli(w, ["schedule", "install", ...args], extra);
  assert.equal(done.code, 0, JSON.stringify(done.json));
  return done;
};
const settingsOf = async (w: World) => JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8")).settings;

function memoryStore(saved: string | null = null) {
  const items = new Map<string, string>();
  const said: string[] = [];
  const key = (item: StoreItem) => `${item.service}/${item.account}`;
  const store: SecureStore = {
    available: true,
    async prompt(item) {
      said.push(`prompt ${key(item)}`);
      items.set(key(item), PASTED);
      return { problem: null, copyLeft: null };
    },
    async save(item, value) {
      said.push(`save ${key(item)}`);
      items.set(key(item), value);
    },
    async read(item) { return items.get(key(item)) ?? (saved !== null && item.service === "eu.ultimate-brain.claude-token" ? saved : null); },
    async presence(item) { return items.has(key(item)) ? "saved" : "missing"; },
    async remove(item) { return { removed: items.delete(key(item)), message: "" }; },
  };
  return { store, items, said, key };
}

function fakeAgent(answer: Partial<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }> = {}, effect?: (spawn: AgentSpawn) => Promise<void>) {
  const spawned: AgentSpawn[] = [];
  const process: AgentProcess = {
    async run(spawnInput) {
      spawned.push(spawnInput);
      await effect?.(spawnInput);
      return { code: answer.code === undefined ? 0 : answer.code, stdout: answer.stdout ?? ALL_PASSED, stderr: answer.stderr ?? "", timedOut: answer.timedOut ?? false };
    },
  };
  return { process, spawned };
}

async function brainState(w: World) {
  const head = (await git(w.dir, "rev-parse", "HEAD")).stdout;
  const status = (await git(w.dir, "status", "--porcelain", "--untracked-files=all", "--ignored")).stdout;
  const runs = await readdir(join(w.dir, "_runs")).catch(() => []);
  return { head, status, runs: runs.sort(), brainJson: await readFile(join(w.dir, "brain.json"), "utf8") };
}

async function scheduled(w: World, extra: Extra = {}) {
  await install(w, ["catch-up", "--model", SONNET], extra);
  await git(w.dir, "add", "-A");
  await git(w.dir, "commit", "-q", "-m", "schedule");
}

test("the test run starts the agent the schedule's way, read-only, and writes nothing in the brain, Git or the run log (CC-600)", async (context) => {
  const w = await world(context);
  await scheduled(w);
  const before = await brainState(w);
  const agent = fakeAgent();
  const tested = await cli(w, ["schedule", "test"], { agent: agent.process });
  assert.equal(tested.code, 0, JSON.stringify(tested.json));
  const data = tested.json.data;
  assert.deepEqual([data.state, data.context, data.passed, data.wrote, data.model], ["done", "direct", true, [], SONNET]);
  assert.deepEqual(Object.fromEntries(Object.entries(data.checks).map(([name, check]: [string, any]) => [name, check.result])), { "sign-in": "passed", tools: "passed", notion: "passed", backup: "passed", folder: "passed" });
  assert.deepEqual(tested.json.warnings.map((warning: any) => warning.code), ["TEST_NOT_THROUGH_SCHEDULER"], "an emulated scheduler is never fired: the test says it ran from here");
  const command = agent.spawned[0]!.command;
  assert.equal(command[2], `${TEST_PROMPT} ${ONE_COMMAND_A_CALL}`);
  assert.ok(TEST_PROMPT.includes("change nothing in the brain, in Git or in Notion"));
  const at = (flag: string) => command.indexOf(flag);
  assert.deepEqual(command.slice(at("--disallowedTools"), at("--add-dir")), ["--disallowedTools", "Write", "Edit", "NotebookEdit"], "its file tools can't write at all");
  assert.deepEqual(command.slice(at("--permission-mode"), at("--permission-mode") + 2), ["--permission-mode", "dontAsk"], "the run's own limits");
  assert.deepEqual(command.slice(at("--max-budget-usd"), at("--max-budget-usd") + 2), ["--max-budget-usd", "1"]);
  assert.equal(agent.spawned[0]!.env.UB_RUN_JOB, "test");
  assert.deepEqual(await brainState(w), before, "nothing changed in the brain, its Git or _runs/");
  assert.deepEqual(testLines(data), ["Signed in: yes.", "Tools allowed: yes.", "Notion reachable: yes.", "Backup reachable: yes.", "Changed nothing."]);

  const writer = fakeAgent({}, async (spawn) => { await writeFile(join(spawn.cwd, "left-by-the-test.md"), "x\n"); });
  const wrote = (await cli(w, ["schedule", "test"], { agent: writer.process })).json.data;
  assert.deepEqual([wrote.passed, wrote.wrote], [false, ["left-by-the-test.md"]], "a write is named, and the test doesn't pass");
});

test("the test names a sign-in refused, a tool not allowed, Notion or the backup not reachable, and a check that couldn't be made, never as passed (CC-600)", async (context) => {
  const w = await world(context);
  await scheduled(w);
  const run = async (answer: Parameters<typeof fakeAgent>[0], store?: SecureStore) => (await cli(w, ["schedule", "test"], { agent: fakeAgent(answer).process, ...(store === undefined ? {} : { store }) })).json.data;
  const results = (data: any) => Object.fromEntries(Object.entries(data.checks).map(([name, check]: [string, any]) => [name, `${check.result}${check.why === null ? "" : `:${check.why}`}`]));

  const refused = await run({ code: 1, stdout: "", stderr: "Not logged in · Please run /login\n" });
  assert.deepEqual(results(refused), { "sign-in": "failed:refused", tools: "unknown:not-made", notion: "unknown:not-made", backup: "unknown:not-made", folder: "passed:not-set" });
  assert.equal(refused.passed, false);
  const token = await run({ code: 1, stdout: "Failed to authenticate. API Error: 401 OAuth access token is invalid.\n" });
  assert.deepEqual(results(token), results(refused), "a saved sign-in Claude no longer accepts (CC-719, #860)");
  assert.equal(testLines(token)[0], "Signed in: no. Scheduled runs can't sign in to Claude Code: in a terminal, in your brain's folder, run brain schedule sign-in.");

  const tool = await run({ stdout: "Check tools: failed. git status was refused.\nCheck notion: passed. It answered.\nCheck backup: passed. It answered.\n" });
  assert.deepEqual([tool.checks.tools.result, tool.checks.tools.says, tool.checks["sign-in"].result, tool.passed], ["failed", "git status was refused.", "passed", false]);

  const notion = await run({ stdout: "Check tools: passed. Fine.\nCheck notion: failed. No Notion tool is connected.\nCheck backup: passed. Fine.\n" });
  assert.deepEqual([notion.checks.notion.result, notion.passed], ["failed", false]);

  const backup = await run({ stdout: "Check tools: passed. Fine.\nCheck notion: passed. Fine.\nCheck backup: failed. There is no origin.\n" });
  assert.deepEqual([backup.checks.backup.result, backup.passed], ["failed", false]);

  const unmade = await run({ stdout: "Check tools: passed. Fine.\nCheck notion: unknown. The search timed out.\n" });
  assert.deepEqual([unmade.checks.notion.result, unmade.checks.backup.result, unmade.checks.backup.why, unmade.passed], ["unknown", "unknown", "no-answer", false]);

  const silent = await run({ code: 0, stdout: "I looked around.\n" });
  assert.deepEqual([silent.checks["sign-in"].result, silent.passed], ["unknown", false], "an agent that answered no check line isn't counted as signed in");

  const timedOut = await run({ code: null, stdout: "", timedOut: true });
  assert.deepEqual([timedOut.checks["sign-in"].why, timedOut.passed], ["timeout", false]);

  await cli(w, ["config", "set", "settings.schedule.token", '"claude-token"']);
  const noItem = await run({}, memoryStore().store);
  assert.deepEqual([noItem.checks["sign-in"].result, noItem.checks["sign-in"].why, noItem.checks.tools.result], ["failed", "secret-store", "unknown"], "a saved sign-in that can't be read fails before the agent starts");
});

test("through the scheduler: the request is left outside the brain, launchd's kickstart starts the entry, and run-due answers it (CC-600)", async (context) => {
  const w = await world(context, "darwin", { real: true });
  const launchctl: string[][] = [];
  const agent = fakeAgent();
  let requestSeen: string | null = null;
  const scheduler: SchedulerProcess = {
    async launchctl(args) {
      launchctl.push([...args]);
      if (args[0] !== "kickstart") return;
      requestSeen = await readFile(requestPath(w.home, w.dir), "utf8");
      const ran = await cli(w, ["run-due"], { agent: agent.process });
      assert.equal(ran.json.data.done, "tested");
    },
    async powershell() { return ""; },
  };
  await scheduled(w, { scheduler });
  const before = await brainState(w);
  const tested = await cli(w, ["schedule", "test"], { scheduler, agent: agent.process });
  assert.equal(tested.code, 0, JSON.stringify(tested.json));
  assert.deepEqual([tested.json.data.context, tested.json.data.state, tested.json.data.passed, tested.json.warnings], ["scheduler", "done", true, []]);
  assert.match(launchctl.find((args) => args[0] === "kickstart")!.join(" "), /^kickstart gui\/\d+\/eu\.ultimate-brain\..*\.run-due$/);
  assert.ok(requestSeen !== null && !String(requestSeen).includes(w.dir), "the request names no path, and lives outside the brain");
  assert.ok(!requestPath(w.home, w.dir).startsWith(w.dir));
  await assert.rejects(readFile(requestPath(w.home, w.dir)), "run-due took the request");
  assert.deepEqual(await brainState(w), before);
  assert.equal(((await stat600(resultPath(w.home, w.dir))) & 0o077), 0, "the result is readable by this user only");
  const again = await cli(w, ["schedule", "test", "--result"]);
  assert.equal(again.json.data.id, tested.json.data.id);

  const refusing: SchedulerProcess = { async launchctl(args) { if (args[0] === "kickstart") throw new Error("Could not find service"); }, async powershell() { return ""; } };
  const notStarted = await cli(w, ["schedule", "test"], { scheduler: refusing });
  assert.deepEqual([notStarted.json.data.state, notStarted.json.data.checks["sign-in"].says], ["not-started", "Could not find service"]);
  await assert.rejects(readFile(requestPath(w.home, w.dir)), "a refused start leaves no request");

  const silent: SchedulerProcess = { async launchctl() {}, async powershell() { return ""; } };
  const waiting = await cli(w, ["schedule", "test"], { scheduler: silent, env: { ...w.env, UB_SCHEDULE_TEST_WAIT_MS: "0" } });
  assert.equal(waiting.json.data.state, "waiting");
  assert.match(testLines(waiting.json.data).join("\n"), /hasn't answered the test yet/);

  const late = await cli(w, ["run-due"], { agent: agent.process, env: w.env });
  assert.equal(late.json.data.done, "tested", "the entry's next firing answers a request still waiting");
});

async function stat600(path: string): Promise<number> {
  const { stat } = await import("node:fs/promises");
  return process.platform === "win32" ? 0 : (await stat(path)).mode;
}

test("run-due drops a stale test request, answers busy while a run holds the lock, and the test needs the entry installed (CC-600)", async (context) => {
  const w = await world(context, "darwin", { real: true });
  const scheduler: SchedulerProcess = { async launchctl() {}, async powershell() { return ""; } };
  const missing = await cli(w, ["schedule", "test"], { scheduler, env: w.env });
  assert.equal(missing.json.error.code, "SCHEDULE_NOT_SET");
  await scheduled(w, { scheduler });
  await rm(join(w.home, "Library", "LaunchAgents"), { recursive: true, force: true });
  const notInstalled = await cli(w, ["schedule", "test"], { scheduler });
  assert.deepEqual([notInstalled.code, notInstalled.json.error.code], [4, "SCHEDULE_NOT_INSTALLED"]);

  await mkdir(join(w.home, ".ultimate-brain", "schedule-test"), { recursive: true });
  await writeFile(requestPath(w.home, w.dir), JSON.stringify({ version: 1, id: "test-aaaaaaaa", asked: "2026-12-22T08:00:00Z" }));
  const stale = await cli(w, ["run-due"], { agent: fakeAgent().process });
  assert.notEqual(stale.json.data.done, "tested");
  await assert.rejects(readFile(requestPath(w.home, w.dir)), "a request more than 15 minutes old is removed unanswered");

  const v = await world(context);
  await scheduled(v);
  await mkdir(join(v.dir, "_runs"), { recursive: true });
  await writeFile(join(v.dir, "_runs", "lock"), JSON.stringify({ job: "catch-up", slot: NOW, pid: process.pid, host: HOST, started: NOW }));
  const busy = await cli(v, ["schedule", "test"], { agent: fakeAgent().process });
  assert.deepEqual([busy.json.data.state, busy.json.data.passed], ["busy", false]);
});

test("on Windows the test starts the task with Start-ScheduledTask, and the token reaches only the agent's environment (CC-600)", async (context) => {
  const w = await world(context, "win32", { real: true });
  const scripts: string[] = [];
  const agent = fakeAgent();
  const { store } = memoryStore(TOKEN);
  const scheduler: SchedulerProcess = {
    async launchctl() {},
    async powershell(script) {
      scripts.push(script);
      if (script.includes("Start-ScheduledTask")) await cli(w, ["run-due"], { agent: agent.process, store });
      return script.includes("Register-ScheduledTask") ? "created" : "";
    },
  };
  await scheduled(w, { scheduler });
  await cli(w, ["config", "set", "settings.schedule.token", '"claude-token"']);
  const tested = await cli(w, ["schedule", "test"], { scheduler, agent: agent.process, store });
  assert.deepEqual([tested.json.data.context, tested.json.data.passed], ["scheduler", true], JSON.stringify(tested.json));
  assert.match(scripts.find((script) => script.includes("Start-ScheduledTask"))!, /Start-ScheduledTask -TaskPath '\\' -TaskName 'eu\.ultimate-brain\..*\.run-due'/);
  const spawned = agent.spawned[0]!;
  assert.equal(spawned.env.CLAUDE_CODE_OAUTH_TOKEN, TOKEN, "the token is in the agent's environment");
  assert.ok(!spawned.command.some((part) => part.includes(TOKEN)), "and on no command line");
  const result = await readFile(resultPath(w.home, w.dir), "utf8");
  for (const text of [result, tested.stdout, tested.stderr]) assert.ok(!text.includes(TOKEN), "nor in the result, the output or an error");
});

test("FOLDER_TRUST shows only when Claude Code's trust is missing, and is worded as not known when it can't be checked (CC-600)", async (context) => {
  const w = await world(context);
  const trust = async (projects: unknown, env: NodeJS.ProcessEnv = w.env, file = join(w.home, ".claude.json")) => {
    if (projects === undefined) await rm(file, { force: true });
    else await writeFile(file, typeof projects === "string" ? projects : JSON.stringify({ projects }));
    const done = await install(w, ["catch-up", "--model", SONNET], { env });
    return [done.json.data.trust, done.json.warnings.filter((warning: any) => warning.code === "FOLDER_TRUST").map((warning: any) => warning.message)];
  };
  assert.deepEqual(await trust({ [w.dir]: { hasTrustDialogAccepted: true } }), ["trusted", []]);
  assert.deepEqual(await trust({ [join(w.dir, "..")]: { hasTrustDialogAccepted: true } }), ["trusted", []], "a trusted folder above the brain counts");
  const [missing, missingWords] = await trust({ [w.dir]: { hasTrustDialogAccepted: false }, "/elsewhere": { hasTrustDialogAccepted: true } });
  assert.equal(missing, "not-trusted");
  assert.deepEqual(missingWords, [`Open Claude Code in ${w.dir} once and accept the trust dialog, or the scheduled run can't use the brain's allow rules.`]);
  for (const unreadable of [undefined, "not json", { projects: [] }]) {
    const [state, words] = await trust(unreadable === undefined || typeof unreadable === "string" ? unreadable : JSON.stringify(unreadable));
    assert.equal(state, "unknown");
    assert.match((words as string[])[0]!, /^It couldn't be checked whether Claude Code trusts /);
  }
  const configDir = join(w.home, "claude-config");
  await mkdir(configDir);
  assert.deepEqual(await trust({ [w.dir]: { hasTrustDialogAccepted: true } }, { ...w.env, CLAUDE_CONFIG_DIR: configDir }, join(configDir, ".claude.json")), ["trusted", []], "CLAUDE_CONFIG_DIR is where Claude Code keeps it");

  const v = await world(context, "win32");
  const windowsPath = v.dir.replaceAll("/", "\\").toUpperCase();
  await writeFile(join(v.home, ".claude.json"), JSON.stringify({ projects: { [windowsPath]: { hasTrustDialogAccepted: true } } }));
  const windows = await install(v, ["catch-up", "--model", SONNET]);
  assert.deepEqual([windows.json.data.trust, windows.json.warnings.map((warning: any) => warning.code)], ["trusted", []], "on Windows, any separator and any case");

  const codex = await install(w, ["catch-up", "--agent", "codex", "--model", CODEX_MODEL]);
  assert.equal(codex.json.data.trust, null);
});

test("a model or ceiling for one job leaves the other's alone, and a schedule set before 0.23.0 runs unchanged (CC-600)", async (context) => {
  const w = await world(context);
  await install(w, ["catch-up", "--model", SONNET]);
  await install(w, ["weekly-review", "--job-model", OPUS, "--max-budget-usd", "8"]);
  let setting = (await settingsOf(w)).schedule;
  assert.deepEqual([setting.model, setting.catch_up, setting.weekly_review], [SONNET, { at: ["07:30"] }, { at: ["08:00"], days: ["mon"], model: OPUS }]);
  await install(w, ["catch-up", "--max-budget-usd", "1.5"]);
  const settings = await settingsOf(w);
  assert.deepEqual([settings.unattended.max_usd, settings.weekly.max_usd, settings.schedule.weekly_review.model], [1.5, 8, OPUS], "the catch-up's ceiling leaves the weekly review's");
  await install(w, ["catch-up", "--job-model", OPUS]);
  await install(w, ["catch-up", "--job-model", "same"]);
  setting = (await settingsOf(w)).schedule;
  assert.deepEqual([setting.catch_up, setting.weekly_review.model], [{ at: ["07:30"] }, OPUS], "same takes the job back to the schedule's model");
  await install(w, ["catch-up", "--model", "claude-haiku-5-5"]);
  assert.deepEqual([(await settingsOf(w)).schedule.model, (await settingsOf(w)).schedule.weekly_review.model], ["claude-haiku-5-5", OPUS], "--model leaves a job's own model");

  const shown = (await cli(w, ["schedule", "show"])).json.data;
  assert.deepEqual(shown.jobs.map((job: any) => [job.job, job.model, job.own_model]), [["catch-up", "claude-haiku-5-5", false], ["weekly-review", OPUS, true]]);
  assert.match(shown.jobs[0].ceiling, /^Claude Code: 1\.5 USD a run/);
  assert.deepEqual([shown.jobs[0].cost, shown.plan], [{ per_run_usd: null, per_month_usd: null, measured: null }, "unknown"], "no cost is claimed before the candidate measures it");

  const switched = await install(w, ["catch-up", "--agent", "codex", "--model", CODEX_MODEL]);
  assert.deepEqual(switched.json.data.own_models_removed, ["weekly-review"], "a model of the other agent can't stay");
  assert.equal((await settingsOf(w)).schedule.weekly_review.model, undefined);

  const old = await world(context);
  const object = { runner: "system", agent: "claude", model: SONNET, catch_up: { at: ["07:30"] }, weekly_review: { at: ["08:00"], days: ["mon"] } };
  const config = JSON.parse(await readFile(join(old.dir, "brain.json"), "utf8"));
  config.settings = { ...config.settings, schedule: object, weekly: { max_usd: 3 } };
  await writeFile(join(old.dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await install(old, []);
  await git(old.dir, "add", "-A");
  await git(old.dir, "commit", "-q", "-m", "old schedule");
  const seen: AgentSpawn[] = [];
  const oldAgent = fakeAgent({ stdout: "Run outcome: nothing. Nothing waited.\n" }, async (spawn) => { seen.push(spawn); });
  const ran = await runAt(old, "2026-12-23T07:45:00", oldAgent.process);
  assert.equal(ran.json.data.done, "ran", JSON.stringify(ran.json.data));
  const command = seen[0]!.command;
  assert.deepEqual([command[command.indexOf("--model") + 1], command.includes("--max-budget-usd")], [SONNET, false], "every job on the schedule's model, and no ceiling on the catch-up");
  assert.deepEqual((await settingsOf(old)).schedule, object, "the schedule itself is as it was");
});

async function runAt(w: World, local: string, agent: AgentProcess) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const now = new Date(local).toISOString().replace(/\.\d{3}Z$/, "Z");
  await runCli(["run-due", "--brain", w.dir, "--now", now, "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
    env: w.env, homeDirectory: w.home, hostname: HOST, agentProcess: agent, secureStore: memoryStore().store,
  });
  return { json: JSON.parse(out.join("")) };
}

test("run-due runs each job with its own model, and the catch-up with its ceiling (CC-600)", async (context) => {
  const w = await world(context);
  await install(w, ["catch-up", "--model", SONNET, "--job-model", OPUS, "--max-budget-usd", "2", "--at", "07:30"]);
  await git(w.dir, "add", "-A");
  await git(w.dir, "commit", "-q", "-m", "schedule");
  const seen: AgentSpawn[] = [];
  const ran = await runAt(w, "2026-12-23T07:45:00", fakeAgent({ stdout: "Run outcome: nothing. Nothing waited.\n" }, async (spawn) => { seen.push(spawn); }).process);
  assert.equal(ran.json.data.done, "ran", JSON.stringify(ran.json.data));
  const command = seen[0]!.command;
  assert.deepEqual([command[command.indexOf("--model") + 1], command[command.indexOf("--max-budget-usd") + 1]], [OPUS, "2"]);
});

test("the daily cost comes from the measured table only, per run and over 30 days (CC-600)", () => {
  assert.deepEqual(RUN_COSTS, [{ job: "weekly-review", model: SONNET, per_run_usd: 1.93, measured: "0.24.0" }]);
  assert.equal(belowKnownCost("weekly-review", SONNET, 1.93), null);
  assert.equal(belowKnownCost("weekly-review", SONNET, 1.5)?.per_run_usd, 1.93);
  assert.equal(belowKnownCost("weekly-review", OPUS, 1.5)?.per_run_usd, 1.93, "a model with no measurement is compared with the dearest one");
  assert.equal(belowKnownCost("catch-up", SONNET, 0.01), null);
  const table = [{ job: "catch-up" as const, model: SONNET, per_run_usd: 0.4, measured: "0.23.0" }];
  assert.deepEqual(jobCost("catch-up", SONNET, runsPerMonth({ at: ["07:30"], days: null }), table), { per_run_usd: 0.4, per_month_usd: 12, measured: "0.23.0" });
  assert.deepEqual(jobCost("catch-up", OPUS, 30, table), { per_run_usd: null, per_month_usd: null, measured: null });
  assert.equal(runsPerMonth({ at: ["07:00", "13:00"], days: ["mon", "tue", "wed", "thu", "fri"] }), 43);
});

test("the brain offers the schedule once, also before setup is finished, and never again after a no (CC-600)", async (context) => {
  const w = await world(context);
  const offered = async () => (await cli(w, ["status"])).json.data.attention.warnings.some((warning: any) => warning.key === "schedule-offer");
  const line = (op: string, extra: string) => appendFile(join(w.dir, "log", "2026-12.md"), `- 2026-12-20T10:00:00Z ${op} - "${op}"${extra}\n`);
  const status = (await cli(w, ["status"])).json.data;
  assert.notEqual(status.setup?.state ?? status.setup?.done, "finished", "the fixture's setup isn't finished");
  assert.equal(await offered(), false, "nothing to offer before the brain has been used");
  await line("catch-up", " mode=live");
  await line("catch-up", " mode=unattended");
  await line("catch-up", " mode=live");
  assert.equal(await offered(), false, "two catch-ups by hand aren't enough, and a scheduled one doesn't count");
  await line("catch-up", " mode=live");
  assert.equal(await offered(), true);
  const offer = (await cli(w, ["status"])).json.data.attention.warnings.find((warning: any) => warning.key === "schedule-offer");
  assert.equal(offer.message, 'Your brain can run its catch-up and weekly review on its own: say "schedule my brain", or "no schedule".');

  await cli(w, ["config", "set", "settings.schedule", '"off"']);
  assert.equal(await offered(), false, "a no ends the offer");
  await line("upgrade", " files=3");
  for (let index = 0; index < 5; index += 1) await line("catch-up", " mode=live");
  assert.equal(await offered(), false, "and it never comes again");

  const upgraded = await world(context);
  await appendFile(join(upgraded.dir, "log", "2026-12.md"), '- 2026-12-20T10:00:00Z upgrade - "0.23.0" files=3\n');
  assert.ok((await cli(upgraded, ["status"])).json.data.attention.warnings.some((warning: any) => warning.key === "schedule-offer"), "after an upgrade too");
});

function setupTokenFake(chunks: string[], code: number | null = 0) {
  const calls: Array<{ claude: string; env: NodeJS.ProcessEnv }> = [];
  const process: SetupTokenProcess = {
    async run(claude, env, output) {
      calls.push({ claude, env });
      for (const chunk of chunks) output(chunk, "output");
      return code;
    },
  };
  return { process, calls };
}

test("schedule sign-in runs claude setup-token, keeps the token it prints without showing it, and saves it checked (CC-600)", async (context) => {
  const w = await world(context);
  await install(w, ["catch-up", "--model", SONNET]);
  const memory = memoryStore();
  const screen: string[] = [];
  const half = Math.floor(TOKEN.length / 2);
  const fake = setupTokenFake(["Opening browser…\r\n\x1b[32m", "✓ Long-lived authentication token created\r\nYour OAuth token: sk-a", `nt-oat${TOKEN.slice(10, half)}`, `${TOKEN.slice(half)}\r\n`, "Store this token securely.\r\n"]);
  const signedIn = await cli(w, ["schedule", "sign-in"], { store: memory.store, setupToken: fake.process, terminal: true, screen });
  assert.equal(signedIn.code, 0, JSON.stringify(signedIn.json));
  assert.deepEqual([signedIn.json.data.state, signedIn.json.data.read], ["saved", "output"]);
  assert.equal(memory.items.get([...memory.items.keys()][0]!), TOKEN);
  assert.deepEqual(memory.said, [`save eu.ultimate-brain.claude-token/${[...memory.items.keys()][0]!.split("/")[1]}`]);
  assert.equal((await settingsOf(w)).schedule.token, "claude-token");
  const shown = screen.join("");
  assert.match(shown, /^This signs your scheduled runs in to Claude Code for a year\./);
  assert.ok(shown.includes(`Your OAuth token: ${TOKEN_SHOWN}`), shown);
  assert.ok(shown.includes("Store this token securely."));
  for (const text of [shown, signedIn.stdout, signedIn.stderr, JSON.stringify(fake.calls.map((call) => call.claude))]) assert.ok(!text.includes(TOKEN.slice(12, 40)), "no part of the token in any output or argument");
  assert.equal(fake.calls[0]!.claude, join(w.bin, "claude"));
  assert.match(signedIn.json.data.setting ? JSON.stringify(signedIn.json) : "", /^(?!.*sk-ant-oat)/);
});

test("schedule sign-in falls back to a paste in the same command, stops when setup-token doesn't finish, and needs a terminal (CC-600)", async (context) => {
  const w = await world(context);
  await install(w, ["catch-up", "--model", SONNET]);
  const memory = memoryStore();
  const screen: string[] = [];
  const pasted = await cli(w, ["schedule", "sign-in"], { store: memory.store, setupToken: setupTokenFake(["Your token is ready.\n"]).process, terminal: true, screen });
  assert.deepEqual([pasted.code, pasted.json.data.read], [0, "pasted"]);
  assert.ok(memory.said[0]!.startsWith("prompt "));
  assert.ok(screen.join("").includes("The token couldn't be read from what claude setup-token printed. Copy the token it printed above, then paste it here."));

  const v = await world(context);
  await install(v, ["catch-up", "--model", SONNET]);
  const before = await readFile(join(v.dir, "brain.json"), "utf8");
  const stopped = await cli(v, ["schedule", "sign-in"], { store: memoryStore().store, setupToken: setupTokenFake(["Cancelled.\n"], 1).process, terminal: true });
  assert.deepEqual([stopped.code, stopped.json.error.code], [3, "SIGN_IN_NOT_FINISHED"]);
  assert.equal(await readFile(join(v.dir, "brain.json"), "utf8"), before, "nothing written");
  const agentTool = await cli(v, ["schedule", "sign-in"], { setupToken: setupTokenFake([]).process, terminal: false });
  assert.equal(agentTool.json.error.code, "NOT_A_TERMINAL");
  await install(v, ["catch-up", "--agent", "codex", "--model", CODEX_MODEL]);
  assert.equal((await cli(v, ["schedule", "sign-in"], { terminal: true })).json.error.code, "USAGE");
});

test("the token is taken from setup-token's output only when it is plainly there, wrapped lines joined, and masked as it streams (CC-600)", () => {
  const wrapped = `\x1b[1m│ ${TOKEN.slice(0, 70)}\r\n│ ${TOKEN.slice(70)}\x1b[0m\r\n\r\nDone.\r\n`;
  assert.equal(tokenOf(wrapped), TOKEN);
  assert.equal(tokenOf(`Your OAuth token: ${TOKEN}\nDone.\n`), TOKEN, "a short line ends the token");
  assert.equal(tokenOf("Visit https://claude.ai/oauth/authorize?code_challenge=Zx81aQ0pLm3nB7vC9dE2fG4hJ6kL8mN0pQ2rS4tU6vW8&state=1\n"), null, "nothing without the token's prefix");
  assert.equal(tokenOf("sk-ant-oat01-short\n"), null, "nor what fails the check");
  const output = new SetupTokenOutput();
  const shown = [output.push("before sk-"), output.push("ant-o"), output.push(`at${TOKEN.slice(10)}\n\nafter\n`), output.flush()].join("");
  assert.equal(shown, `before ${TOKEN_SHOWN}\n\nafter\n`);
  assert.equal(output.token(), TOKEN);
});

const streamed = (...chunks: (string | null)[]) => {
  const output = new SetupTokenOutput();
  const shown = [...chunks.map((chunk) => (chunk === null ? output.flush() : output.push(chunk))), output.flush()].join("");
  return { shown, token: output.token() };
};

test("a control sequence inside the token hides none of it from the mask, and the token is still read whole (CC-683)", () => {
  for (const [name, printed] of Object.entries({
    "a colour after the prefix": `\x1b[1msk-ant-oat01-\x1b[0m${TOKEN.slice(13)}`,
    "a colour inside the prefix": `sk-ant-\x1b[1moat01-${TOKEN.slice(13)}\x1b[0m`,
    "a character set and a cursor sequence": `${TOKEN.slice(0, 30)}\x1b(B\x1b[?25l${TOKEN.slice(30, 60)}\x1b7${TOKEN.slice(60)}`,
  })) {
    const { shown, token } = streamed(`Token: ${printed}\r\n\r\nStore it.\r\n`);
    assert.equal(token, TOKEN, name);
    assert.ok(shown.includes(TOKEN_SHOWN) && shown.endsWith("\r\n\r\nStore it.\r\n"), `${name}: ${shown}`);
    assert.doesNotMatch(shown, /Q7xZ/, name);
  }
  const halves = streamed(TOKEN.slice(0, 40), null, TOKEN.slice(40, 70), null, `${TOKEN.slice(70)}\n\nafter\n`);
  assert.deepEqual(halves, { shown: `${TOKEN_SHOWN}\n\nafter\n`, token: TOKEN }, "a pause inside the token shows none of what follows");
  const link = streamed(`\x1b]8;;https://example.invalid/${TOKEN}\x07open\x1b]8;;\x07\n`);
  assert.equal(link.shown, "open\x1b]8;;\x07\n", "nor does a link that holds it");
});

test("a token that looks cut is masked with what follows it and never saved (CC-683)", () => {
  const letters = `sk-ant-oat01-${"Q7xZ".repeat(17)}abcdefghijklmnopqrstuvwxyz`;
  for (const [name, printed] of Object.entries({
    "a continuation of lowercase letters only": `${letters.slice(0, 81)}\n${letters.slice(81)}\n\nDone.\n`,
    "a continuation with another of a token's characters": `${TOKEN.slice(0, 80)}\nQ7xZ.Q7xZ/abc\n\nDone.\n`,
    "a narrow terminal": `${TOKEN.slice(0, 45)}\n${TOKEN.slice(45, 90)}\n${TOKEN.slice(90)}\n\nDone.\n`,
    "a shortened token": `${TOKEN.slice(0, 60)}…\n\nDone.\n`,
  })) {
    const { shown, token } = streamed(printed);
    assert.equal(token, null, name);
    assert.doesNotMatch(shown, /Q7xZ|ZQ7|abc|xyz/, `${name}: ${shown}`);
    assert.ok(shown.endsWith("\n\nDone.\n"), name);
  }
  assert.equal(tokenOf(`Your OAuth token: ${TOKEN}\nStore this token in CI\n`), TOKEN, "a line of several words is no part of it");
  assert.equal(tokenOf(`│ ${TOKEN.slice(0, 70)} │\r\r\n│ ${TOKEN.slice(70)} │\r\r\n`), TOKEN, "a wrapped one in a frame is whole");
});

test("schedule sign-in saves nothing from a token that looks cut, and says where to copy it from (CC-683)", async (context) => {
  const w = await world(context);
  await install(w, ["catch-up", "--model", SONNET]);
  const memory = memoryStore();
  const screen: string[] = [];
  const signedIn = await cli(w, ["schedule", "sign-in"], { store: memory.store, setupToken: setupTokenFake([`${TOKEN.slice(0, 80)}\nabcdefgh\n`]).process, terminal: true, screen });
  assert.deepEqual([signedIn.code, signedIn.json.data.read], [0, "pasted"]);
  assert.ok(memory.said.every((said) => said.startsWith("prompt ")), memory.said.join());
  assert.ok(screen.join("").includes("couldn't be read whole, so nothing was saved and it is hidden above. In another terminal, run claude setup-token"));
  assert.doesNotMatch(screen.join(""), /Q7xZ|abcdefgh/);
});

test("schedule sign-in on Windows masks what claude setup-token writes to standard error, and takes a token printed there (CC-683)", { skip: process.platform === "win32" ? "the stand-in claude.exe is a script with a shebang" : false }, async (context) => {
  const w = await world(context, "win32");
  await install(w, ["catch-up", "--model", SONNET]);
  await writeFile(join(w.bin, "claude.exe"), `#!/bin/sh\necho "Opening browser"\necho "Token: ${TOKEN}" >&2\n`);
  const memory = memoryStore();
  const screen: string[] = [];
  const signedIn = await cli(w, ["schedule", "sign-in"], { store: memory.store, terminal: true, screen });
  assert.deepEqual([signedIn.code, signedIn.json.data?.read], [0, "output"], signedIn.stdout);
  assert.deepEqual([...memory.items.values()], [TOKEN]);
  assert.ok(screen.join("").includes(`Token: ${TOKEN_SHOWN}`) && screen.join("").includes("Opening browser"), screen.join(""));
  assert.doesNotMatch(screen.join(""), /Q7xZ/);
});
