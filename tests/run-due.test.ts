import assert from "node:assert/strict";
import { execFile, spawn as spawnChild } from "node:child_process";
import { access, appendFile, chmod, mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { ONE_COMMAND_A_CALL, type AgentProcess, type AgentSpawn } from "../src/lib/agent-start.ts";
import { readLedgers, writeLedgers, type Ledger } from "../src/lib/inputs-ledger.ts";
import { allowedPath, JOB_TABLE } from "../src/lib/job-table.ts";
import { codexRunPrompt, limitsFor, runPrompt, TOKEN_UNREADABLE } from "../src/lib/run-folder.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { outsideWriteList, takeBaseline } from "../src/lib/write-list.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";
import { FAKE } from "./secret-fixtures.ts";

const exec = promisify(execFile);
const CLAUDE_MODEL = "claude-sonnet-5-5";
const CODEX_MODEL = "gpt-5.2-codex";
const HOST = "this-host";
const PROGRAM_READS = "http://127.0.0.1:9/v1";

const iso = (year: number, month: number, day: number, hour: number, minute: number) => new Date(year, month - 1, day, hour, minute).toISOString().replace(/\.\d{3}Z$/, "Z");
const BOUND = iso(2026, 11, 20, 12, 0);
const SLOT_21 = iso(2026, 11, 21, 7, 30);

interface World {
  dir: string;
  home: string;
  bin: string;
  env: NodeJS.ProcessEnv;
}

async function git(dir: string, ...args: string[]) {
  return exec("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir });
}

async function world(context: TestContext, options: { agent?: "claude" | "codex"; job?: "catch-up" | "weekly-review"; extra?: string[] } = {}): Promise<World> {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "run due home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const bin = join(home, "bin");
  await mkdir(bin);
  for (const name of ["claude", "codex", "brain"]) {
    await writeFile(join(bin, name), "#!/bin/sh\n");
    await chmod(join(bin, name), 0o755);
  }
  await git(dir, "init", "-q");
  for (const [key, value] of [["user.name", "Test"], ["user.email", "test@example.invalid"], ["commit.gpgsign", "false"]]) await git(dir, "config", key!, value!);
  await git(dir, "add", "-A");
  await git(dir, "commit", "-q", "-m", "start");
  const agent = options.agent ?? "claude";
  const w = { dir, home, bin, env: { PATH: bin, UB_SCHEDULE_PLATFORM: "darwin", UB_LAUNCH_AGENTS_DIR: join(home, "LaunchAgents"), ...(agent === "codex" ? { UB_TEST_NOTION_API: PROGRAM_READS } : {}) } as NodeJS.ProcessEnv };
  const installed = await cli(w, ["schedule", "install", options.job ?? "catch-up", "--agent", agent, "--model", agent === "claude" ? CLAUDE_MODEL : CODEX_MODEL, ...(options.extra ?? [])], { now: BOUND });
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  await git(dir, "add", "-A");
  await git(dir, "commit", "-q", "-m", "schedule");
  return w;
}

interface Extra {
  now?: string;
  agent?: AgentProcess;
  store?: SecureStore;
  env?: NodeJS.ProcessEnv;
}

async function cli(w: World, args: string[], extra: Extra = {}) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const code = await runCli([...args, "--brain", w.dir, ...(extra.now === undefined ? [] : ["--now", extra.now]), "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
    env: extra.env ?? w.env, homeDirectory: w.home, hostname: HOST,
    ...(extra.agent === undefined ? {} : { agentProcess: extra.agent }),
    secureStore: extra.store ?? store(),
  });
  return { code, json: JSON.parse(out.join("")) };
}

function store(value: string | null = null): SecureStore {
  return {
    available: true,
    async prompt() { return { problem: null, copyLeft: null }; },
    async read() { return value; },
    async presence() { return value === null ? "missing" : "saved"; },
    async remove() { return { removed: false, message: "" }; },
  };
}

const NO_INPUTS: Ledger["inputs"] = {};
const LISTED: Ledger["places"] = { notion: { state: "listed" } };

async function keepLedger(brain: string, slot: string, inputs = NO_INPUTS, places = LISTED, attempt?: string): Promise<void> {
  const started = attempt ?? JSON.parse(await readFile(join(brain, "_runs", "catch-up.json"), "utf8")).runs.at(-1).started;
  const ledger: Ledger = { id: "led-7k2m9q4x", mode: "unattended", only: null, slot, attempts: [started], touched: started, snapshot: null, places, inputs, steps_failed: [], finished: null, logged: false, counts: null };
  await writeLedgers(brain, await readLedgers(brain), [ledger]);
}

const listsItsInputs = async ({ cwd, env }: AgentSpawn): Promise<void> => {
  if (env.UB_RUN_JOB === "catch-up") await keepLedger(cwd, env.UB_RUN_SLOT!);
};

function fakeAgent(answer: Partial<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }> = {}, effect?: (spawn: AgentSpawn) => Promise<void>, ledger: ((spawn: AgentSpawn) => Promise<void>) | undefined = listsItsInputs) {
  const calls: AgentSpawn[] = [];
  const process: AgentProcess = {
    async run(spawn) {
      calls.push(spawn);
      if (ledger !== undefined) await ledger(spawn);
      if (effect !== undefined) await effect(spawn);
      return { code: answer.code ?? 0, stdout: answer.stdout ?? "", stderr: answer.stderr ?? "", timedOut: answer.timedOut ?? false };
    },
  };
  return { process, calls };
}

const subjects = async (dir: string) => (await git(dir, "log", "--format=%s")).stdout.trim().split("\n");
const committedIn = async (dir: string, commit: string) => (await git(dir, "show", "--name-only", "--format=", commit)).stdout.trim().split("\n").sort();

const runDue = (w: World, now: string, extra: Omit<Extra, "now"> = {}) => cli(w, ["run-due"], { ...extra, now });
const runLogOf = async (w: World, job = "catch-up") => JSON.parse(await readFile(join(w.dir, "_runs", `${job}.json`), "utf8"));

test("run-due starts the due job through the agent-start module, with the slot in its environment, and records it complete", async (context) => {
  const w = await world(context);
  const agent = fakeAgent({ stdout: "working\n\nRun outcome: complete. Three notes and a report to read.\n" });
  const ran = await runDue(w, iso(2026, 11, 21, 7, 40), { agent: agent.process });
  assert.equal(ran.code, 0, JSON.stringify(ran.json));
  const data = ran.json.data;
  assert.deepEqual([data.done, data.job, data.slot], ["ran", "catch-up", SLOT_21]);
  assert.deepEqual([data.run.outcome, data.run.nothing, data.run.says], ["complete", false, "Three notes and a report to read."]);
  assert.equal(agent.calls.length, 1);
  const spawn = agent.calls[0]!;
  assert.deepEqual(spawn.command, [join(w.bin, "claude"), "-p", promptOf("catch-up", data.run.id), "--model", CLAUDE_MODEL, ...limitsOf(w, data.run.id)]);
  assert.equal(spawn.cwd, w.dir);
  assert.deepEqual([spawn.env.UB_RUN_JOB, spawn.env.UB_RUN_SLOT, spawn.env.UB_RUN_ID], ["catch-up", SLOT_21, data.run.id]);
  assert.match(data.run.id, /^run-[0-9a-z]{8}$/);
  assert.equal("CLAUDE_CODE_OAUTH_TOKEN" in spawn.env, false);
  assert.equal(spawn.timeoutMs, 2 * 3_600_000);
  const log = await runLogOf(w);
  assert.equal(log.runs.length, 1);
  assert.deepEqual([log.runs[0].outcome, log.runs[0].slot, log.runs[0].ended], ["complete", SLOT_21, iso(2026, 11, 21, 7, 40)]);
  await assert.rejects(readFile(join(w.dir, "_runs", "lock")), "the lock is removed");
  const { stdout } = await git(w.dir, "status", "--porcelain");
  assert.equal(stdout, "", "_runs/ is ignored by Git");

  const again = await runDue(w, iso(2026, 11, 21, 7, 55), { agent: agent.process });
  assert.equal(again.json.data.done, "nothing-due");
  assert.equal(agent.calls.length, 1);
});

const TEMP = await realpath(tmpdir());
const runFolderOf = (runId: string) => join(TEMP, `ultimate-brain-${runId}`);
const weeklyOf = (w: World) => join(w.home, ".ultimate-brain", "weekly");
const limitsOf = (w: World, runId: string) => ["--permission-mode", "dontAsk", "--settings", join(runFolderOf(runId), "limits.json"), "--add-dir", join(runFolderOf(runId), "files"), weeklyOf(w)];
const repliesOf = (runId: string) => join(runFolderOf(runId), "files", "notion", "replies");
const promptOf = (job: "catch-up" | "weekly-review", runId: string) => `${runPrompt(job, job === "catch-up" ? "catch up unattended" : "weekly review unattended", { files: join(runFolderOf(runId), "files"), replies: repliesOf(runId), hooked: true })} ${ONE_COMMAND_A_CALL}`;
const BRAIN_JS = join(import.meta.dirname, "..", "bin", "brain.js");
const hookOf = (runId: string) => ({ PostToolUse: [{ matcher: "mcp__notion__.*", hooks: [{ type: "command", command: process.execPath, args: [BRAIN_JS, "run-due", "reply", "--into", repliesOf(runId)], timeout: 120 }] }] });
const saveRuleOf = (runId: string) => `Edit(/${process.platform === "win32" ? `/${TEMP[0]!.toLowerCase()}${TEMP.slice(2).replaceAll("\\", "/")}` : TEMP}/ultimate-brain-${runId}/files/**)`;
const there = (path: string) => access(path).then(() => true, () => false);

async function fileToolRule({ command, cwd }: AgentSpawn): Promise<(path: string) => boolean> {
  const settings = JSON.parse(await readFile(command[command.indexOf("--settings") + 1]!, "utf8"));
  const folders = [cwd, ...command.slice(command.indexOf("--add-dir") + 1)];
  for (const folder of folders) assert.ok((await stat(folder)).isDirectory(), "Claude Code takes only a folder that exists");
  const within = (folder: string, path: string) => { const rest = relative(folder, path); return rest !== "" && !rest.startsWith("..") && !isAbsolute(rest); };
  return (path) => settings.permissions.blockWritesOutsideWorkingDirectories !== true || folders.some((folder) => within(folder, resolve(cwd, path)));
}

test("each file a scheduled job writes with its file tools is let through, and one outside is not (0153 §2)", async (context) => {
  for (const [job, now] of [["catch-up", iso(2026, 11, 21, 7, 40)], ["weekly-review", iso(2026, 11, 23, 8, 10)]] as const) {
    const w = await world(context, { job });
    let seen = false;
    const agent = fakeAgent({ stdout: "Run outcome: complete. Done." }, async (spawn) => {
      seen = true;
      const writes = await fileToolRule(spawn);
      const status = (await cli(w, ["status"], { env: { ...w.env, UB_RUN_FOLDER: spawn.env.UB_RUN_FOLDER! } })).json.data;
      assert.equal(status.run_folder, spawn.env.UB_RUN_FOLDER);
      const judged = (name: string) => status.weekly_snapshot.replace(/\.json$/, `.${name}.json`);
      const own = job === "catch-up"
        ? ["notion-tasks.json", "snapshot.json", "plan.json", "ticks.json", join("texts", "contract.md")].map((name) => join(status.run_folder, name))
        : [status.weekly_snapshot, ...["judged", "proposal", "record", "row"].map(judged), "_weekly/attempt.json"];
      const listed = JOB_TABLE[job].writeList;
      for (const path of [...own, ...listed.files, ...listed.folders.map((folder) => join(folder, "new.md"))]) assert.ok(writes(path), `${job} writes ${path}`);
      const run = dirname(status.run_folder);
      for (const path of [join(w.home, "Documents", "plan.md"), join(w.home, ".ultimate-brain", "other", "x.json"), join(run, "limits.json"), join(TEMP, "elsewhere.json"), join(w.dir, "..", "a-repo", "README.md")]) {
        assert.equal(writes(path), false, `${job} may not write ${path}`);
      }
      await writeFile(join(status.run_folder, "plan.json"), "{}");
      assert.deepEqual(await readdir(join(status.run_folder, "notion")), ["replies"], "a redirect finds the folder brain-sync saves in, and only this run's replies");
      assert.deepEqual(await readdir(join(status.run_folder, "notion", "replies")), [], "the hook's folder is made empty with the run's");
    });
    const ran = await runDue(w, now, { agent: agent.process });
    assert.deepEqual([seen, ran.json.data.run.outcome], [true, "complete"], JSON.stringify(ran.json.data.run));
  }
});

function hookProcess(spawnInput: AgentSpawn, args: readonly string[], input: string): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((done, failed) => {
    const child = spawnChild(process.execPath, ["--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "..", "src", "cli.ts"), ...args], { cwd: spawnInput.cwd, env: { ...process.env, ...spawnInput.env }, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", failed);
    child.on("close", (code) => done({ code, stdout, stderr }));
    child.stdin.end(input);
  });
}

test("each scheduled job's limits.json carries the reply hook, its prompt names the folder, and the hook writes a reply there, the weekly review's too (CC-636)", async (context) => {
  for (const [job, now] of [["catch-up", iso(2026, 11, 21, 7, 40)], ["weekly-review", iso(2026, 11, 23, 8, 10)]] as const) {
    const w = await world(context, { job });
    const text = `{"object":"list","results":[],"has_more":false,"job":"${job}"}`;
    let saved: string[] = [];
    const agent = fakeAgent({ stdout: "Run outcome: complete. Done." }, async (spawnInput) => {
      const runId = spawnInput.env.UB_RUN_ID!;
      const limits = JSON.parse(await readFile(spawnInput.command[spawnInput.command.indexOf("--settings") + 1]!, "utf8"));
      assert.deepEqual(limits.hooks, hookOf(runId), job);
      assert.equal(spawnInput.command[spawnInput.command.indexOf("-p") + 1], promptOf(job, runId));
      if (job === "weekly-review") assert.ok(promptOf(job, runId).includes(`--output ${join(runFolderOf(runId), "files", "pull", "snapshot.json")} `));
      assert.equal(spawnInput.env.UB_RUN_REPLIES, job === "weekly-review" ? repliesOf(runId) : undefined);
      assert.equal(spawnInput.env.MAX_MCP_OUTPUT_TOKENS, job === "weekly-review" ? "1000000" : undefined, "the catch-up's environment is as it was");
      const [script, ...args] = limits.hooks.PostToolUse[0].hooks[0].args;
      assert.equal(script, BRAIN_JS);
      const input = JSON.stringify({ hook_event_name: "PostToolUse", tool_name: "mcp__notion__API-query-data-source", tool_input: {}, tool_response: [{ type: "text", text }] });
      const ran = await hookProcess(spawnInput, args, input);
      assert.equal(ran.code, 0, ran.stderr);
      saved = await readdir(repliesOf(runId));
      assert.equal(await readFile(join(repliesOf(runId), saved[0]!), "utf8"), text);
    });
    const ran = await runDue(w, now, { agent: agent.process });
    assert.equal(ran.json.data.run.outcome, "complete", JSON.stringify(ran.json.data.run));
    assert.deepEqual(saved, ["0001.API-query-data-source.json"], job);
    assert.equal(await there(runFolderOf(ran.json.data.run.id)), false, "the replies go with the run's folder");
  }
});

test("limits.json lets a redirect into this run's folder and no other, and holds no rule for a path a pattern could read as another (0153 §2, CC-632)", () => {
  const rulesOf = (files: string) => {
    const { permissions } = limitsFor(files);
    assert.equal(permissions.blockWritesOutsideWorkingDirectories, true);
    assert.deepEqual(Object.keys(permissions).filter((key) => key !== "allow"), ["blockWritesOutsideWorkingDirectories"]);
    return permissions.allow;
  };
  for (const [files, rule] of [
    ["/private/var/T/ultimate-brain-run-a1b2c3d4/files", "Edit(//private/var/T/ultimate-brain-run-a1b2c3d4/files/**)"],
    ["/Users/jo doe (work) é/T/files", "Edit(//Users/jo doe (work) é/T/files/**)"],
    ["C:\\Users\\jo doe\\Temp\\ultimate-brain-run-a1b2c3d4\\files", "Edit(//c/Users/jo doe/Temp/ultimate-brain-run-a1b2c3d4/files/**)"],
  ] as const) assert.deepEqual(rulesOf(files), [rule]);
  for (const files of ["/tmp/a*b/files", "/tmp/a?b/files", "/tmp/[ab]/files", "/tmp/a\\b/files", "/tmp/a\nb/files", "C:\\Temp\\[ab]\\files", "\\\\server\\share\\files", "//server/share/files", "T/files"]) {
    assert.equal(rulesOf(files), undefined, files);
  }
});

test("the list offered allows brain inputs move, the drop-folder move (CC-576), and no shell move or unlisted command (0153 §2)", async () => {
  const contract = await readFile(join(process.cwd(), "spec", "weekly-review.md"), "utf8");
  const offer = contract.split("\n").find((line) => line.includes("**The tools it may use**"))!;
  const prefixes = [...offer.matchAll(/`Bash\(([^`]+):\*\)`/g)].map((match) => match[1]!);
  const allowed = (command: string) => command.split(" && ").every((part) => prefixes.some((prefix) => part === prefix || part.startsWith(`${prefix} `)));
  for (const command of ['brain inputs move "/Users/jo doe/Drop/plan.pdf" --brain "/Users/jo doe/brain" --json', "brain status --json", "git push", "date -u"]) assert.ok(allowed(command), command);
  for (const command of ["curl https://example.invalid", 'mkdir -p "/Users/jo doe/Drop/processed"', 'mv -n "/Users/jo doe/Drop/plan.pdf" "/Users/jo doe/Drop/processed/"', "mktemp -d", "rm -r notes", "jq . notion.json"]) assert.equal(allowed(command), false, command);
});

test("a scheduled catch-up moves the file it took in with brain inputs move, and not one it didn't (CC-576)", async (context) => {
  const w = await world(context);
  const drop = join(w.home, "Drop folder");
  await mkdir(drop);
  for (const name of ["quote.txt", "unread.txt"]) await writeFile(join(drop, name), name);
  await appendFile(join(w.dir, "AGENTS.md"), `\nDrop folder: ${drop}\n`);
  await git(w.dir, "commit", "-qam", "rules: drop folder");
  const moves: any[] = [];
  const agent = fakeAgent({ stdout: "Run outcome: complete. One quote to read." }, async (spawn) => {
    const brain = (...args: string[]) => cli(w, args, { env: { ...w.env, ...spawn.env }, now: iso(2026, 11, 21, 7, 41) }).then((ran) => ran.json);
    const { run, open } = (await brain("inputs", "list", "--unattended")).data;
    const input = open.find((item: any) => item.files?.[0].path === "quote.txt");
    const source = join(spawn.env.UB_RUN_FOLDER!, "source.json");
    await writeFile(source, JSON.stringify({ notes: [{ type: "source", title: "A quote", file_date: "2026-11-21", frontmatter: { source_key: input.key, kind: "document", file_name: "quote.txt", converter: "none" }, body: "It says quote.txt.\n" }] }));
    for (const args of [["note", "new", "--input", source], ["inputs", "close", input.id, "--run", run, "--taken", "--no-notes"]]) {
      const reply = await brain(...args);
      assert.equal(reply.ok, true, JSON.stringify(reply));
    }
    for (const name of ["quote.txt", "unread.txt"]) moves.push(await brain("inputs", "move", name));
  }, async () => undefined);
  const run = (await runDue(w, iso(2026, 11, 21, 7, 40), { agent: agent.process })).json.data.run;
  assert.deepEqual(moves[0].data, { moved: true, to: "processed/quote.txt" }, JSON.stringify(moves[0]));
  assert.equal(moves[1].error.code, "INPUT_NOT_SETTLED");
  assert.deepEqual([(await readdir(drop)).sort(), await readdir(join(drop, "processed"))], [["processed", "unread.txt"], ["quote.txt"]]);
  assert.deepEqual([run.outcome, run.reason], ["failed", "incomplete"], "the file left open is said, and nothing was written outside the list");
});

test("a run never starts with instructions its added folders would load, nor makes a folder for a skill that isn't allowed (skills-delivery.md §13.5)", async (context) => {
  const w = await pinned(context);
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done." });
  assert.equal((await cli(w, ["skills", "own", "brain-ingest"])).code, 0);
  assert.equal((await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process })).json.data.run.reason, "skill-not-allowed");
  assert.equal(await there(weeklyOf(w)), false, "the rule comes before the folders");
  assert.equal((await cli(w, ["skills", "own", "brain-ingest", "--unattended", "yes"])).code, 0);
  await mkdir(join(weeklyOf(w), ".claude", "skills", "brain-ingest"), { recursive: true });
  const run = (await runDue(w, iso(2026, 11, 22, 8, 0), { agent: agent.process })).json.data.run;
  assert.deepEqual([run.outcome, run.reason, agent.calls.length], ["failed", "run-folder", 0]);
  await rm(join(weeklyOf(w), ".claude"), { recursive: true });
  assert.equal((await runDue(w, iso(2026, 11, 23, 8, 0), { agent: agent.process })).json.data.run.outcome, "complete");
});

test("the run's folder is there for the run and gone after it, however it ends and with either agent (0153 §2)", async (context) => {
  for (const agentName of ["claude", "codex"] as const) {
    const w = await world(context, { agent: agentName });
    const ends: Array<[string, Parameters<typeof fakeAgent>[0], ((spawn: AgentSpawn) => Promise<void>) | undefined, string | undefined]> = [
      ["it succeeds", { stdout: "Run outcome: complete. Done." }, undefined, undefined],
      ["it fails", { code: 1 }, undefined, "exit"],
      ["it runs out of time", { code: null, timedOut: true }, undefined, "timeout"],
      ["it can't start", {}, async () => { throw new Error("spawn ENOENT"); }, "agent-not-found"],
    ];
    let day = 21;
    for (const [when, answer, effect, reason] of ends) {
      let folder = "";
      const agent = fakeAgent(answer, async (spawn) => {
        folder = spawn.env.UB_RUN_FOLDER!;
        await writeFile(join(folder, "notion.json"), "{}");
        if (process.platform !== "win32") assert.equal((await stat(dirname(folder))).mode & 0o777, 0o700, "this user's only");
        await effect?.(spawn);
      });
      const run = (await runDue(w, iso(2026, 11, day++, 7, 40), { agent: agent.process })).json.data.run;
      assert.equal(run.reason, reason, `${agentName}: ${when}`);
      assert.equal(folder, join(runFolderOf(run.id), "files"));
      assert.equal(await there(runFolderOf(run.id)), false, `${agentName}: gone when ${when}`);
    }
  }
});

test("a run that died leaves no folder behind: the next one removes it (0153 §2)", async (context) => {
  const w = await world(context);
  const died = "run-d1ed0000";
  context.after(() => rm(runFolderOf(died), { recursive: true, force: true }));
  await mkdir(join(runFolderOf(died), "files"), { recursive: true });
  const log = await runLogOf(w);
  const started = iso(2026, 11, 21, 7, 35);
  await writeFile(join(w.dir, "_runs", "catch-up.json"), JSON.stringify({ ...log, runs: [{ id: died, slot: SLOT_21, started, ended: null, outcome: "running" }] }));
  await writeFile(join(w.dir, "_runs", "lock"), JSON.stringify({ job: "catch-up", slot: SLOT_21, pid: 1, host: HOST, started }));
  await runDue(w, iso(2026, 11, 21, 12, 0), { agent: fakeAgent().process });
  assert.equal((await runLogOf(w)).runs[0].reason, "died");
  assert.equal(await there(runFolderOf(died)), false);
});

test("a run whose folders can't be made doesn't start and says so (0153 §2)", async (context) => {
  const w = await world(context);
  await mkdir(join(w.home, ".ultimate-brain"));
  await writeFile(weeklyOf(w), "a file where the folder goes");
  const agent = fakeAgent();
  const run = (await runDue(w, iso(2026, 11, 21, 7, 40), { agent: agent.process })).json.data.run;
  assert.deepEqual([run.outcome, run.reason, agent.calls.length], ["failed", "run-folder", 0]);
  assert.equal(await there(runFolderOf(run.id)), false);
  const status = (await cli(w, ["status"], { now: iso(2026, 11, 21, 7, 45) })).json.data;
  assert.equal(status.run_folder, null, "outside a scheduled run there is none");
  assert.match(status.attention.warnings.find((warning: any) => warning.key === "run-problem:catch-up").message, /couldn't make its working folders on this computer, or /);
});

test("a real process in a folder with spaces gets the limits whole, and its folder is removed (0153 §2)", async (context) => {
  const w = await world(context);
  const windows = process.platform === "win32";
  const bin = join(w.home, "program files");
  await mkdir(bin);
  const standIn = join(bin, "stand-in.mjs");
  await writeFile(standIn, `import { readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
writeFileSync(process.env.UB_RUN_FOLDER + "/working.json", "{}");
writeFileSync(process.env.SEEN, JSON.stringify({ args, limits: JSON.parse(readFileSync(args[args.indexOf("--settings") + 1], "utf8")) }));
console.log("Not run: stand-in. Nothing was done.");
`);
  await writeFile(join(bin, windows ? "claude.cmd" : "claude"), windows ? `@"${process.execPath}" "%~dp0stand-in.mjs" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${standIn}" "$@"\n`);
  if (!windows) await chmod(join(bin, "claude"), 0o755);
  const seen = join(w.home, "seen.json");
  const env = { ...process.env, ...w.env, PATH: bin, SEEN: seen, UB_SCHEDULE_PLATFORM: process.platform };
  const run = (await runDue(w, iso(2026, 11, 21, 7, 40), { env })).json.data.run;
  assert.deepEqual([run.outcome, run.reason], ["not-run", "stand-in"]);
  const got = JSON.parse(await readFile(seen, "utf8"));
  assert.deepEqual(got.args, ["-p", promptOf("catch-up", run.id), "--model", CLAUDE_MODEL, ...limitsOf(w, run.id)]);
  assert.deepEqual(got.limits, { permissions: { blockWritesOutsideWorkingDirectories: true, allow: [saveRuleOf(run.id)] }, hooks: hookOf(run.id) });
  assert.equal(await there(runFolderOf(run.id)), false);
});

test("run-due prints one line and exits 0 for each way it stops", async (context) => {
  const fresh = await realpath(await fixtureCopy(context));
  const lines: string[] = [];
  setInstalledProductRootForTests(await testPackageRoot());
  const code = await runCli(["run-due", "--brain", fresh, "--now", SLOT_21], { io: { stdout: { write: (value) => lines.push(String(value)) }, stderr: { write: () => undefined } }, env: { PATH: "" } });
  assert.deepEqual([code, lines.join("")], [0, "Nothing scheduled here.\n"]);
  await assert.rejects(readdir(join(fresh, "_runs")), "nothing recorded");

  const w = await world(context);
  const before = await runDue(w, iso(2026, 11, 21, 7, 0), { agent: fakeAgent().process });
  assert.equal(before.json.data.done, "nothing-due", "no slot yet after the bound");
  const out: string[] = [];
  await runCli(["run-due", "--brain", w.dir, "--now", iso(2026, 11, 21, 7, 40)], { io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } }, env: w.env, homeDirectory: w.home, hostname: HOST, agentProcess: fakeAgent({ stdout: "Run outcome: nothing. Nothing waited.\n" }).process, secureStore: store() });
  assert.equal(out.join(""), `Ran the catch-up for ${SLOT_21}: complete.\n`);
  assert.deepEqual([(await runLogOf(w)).runs[0].nothing, (await runLogOf(w)).runs[0].says], [true, "Nothing waited."]);
});

test("only the latest missed slot is caught up, and none before the job was bound", async (context) => {
  const w = await world(context);
  const status = (await cli(w, ["status"], { now: iso(2026, 11, 24, 9, 0) })).json.data;
  assert.deepEqual(status.schedule.jobs["catch-up"].missed, [iso(2026, 11, 24, 7, 30), iso(2026, 11, 23, 7, 30), iso(2026, 11, 22, 7, 30), SLOT_21]);
  assert.ok(status.attention.warnings.some((warning: any) => warning.key === "run-missed:catch-up" && /\(and 3 earlier\)/.test(warning.message)));
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done." });
  const ran = await runDue(w, iso(2026, 11, 24, 9, 0), { agent: agent.process });
  assert.equal(ran.json.data.slot, iso(2026, 11, 24, 7, 30));
  assert.equal((await runDue(w, iso(2026, 11, 24, 9, 15), { agent: agent.process })).json.data.done, "nothing-due", "a later run covers every slot before it");
  assert.equal(agent.calls.length, 1);
  const after = (await cli(w, ["status"], { now: iso(2026, 11, 24, 9, 20) })).json.data;
  assert.deepEqual(after.schedule.jobs["catch-up"].missed, []);
  assert.equal(after.attention.warnings.some((warning: any) => warning.key.startsWith("run-missed")), false);
});

test("a sign-in failure is one keyed problem in Claude Code and Codex, withdrawn by the next good run; a found-nothing run reads as ran", async (context) => {
  for (const [agentName, answer, message] of [
    ["claude", { code: 1, stdout: "Failed to authenticate. API Error: 401 OAuth access token is invalid.\n" }, "Scheduled runs can't sign in to Claude Code: in a terminal, in your brain's folder, run brain schedule sign-in."],
    ["claude", { code: 1, stderr: "Not logged in · Please run /login" }, "Scheduled runs can't sign in to Claude Code: in a terminal, in your brain's folder, run brain schedule sign-in."],
    ["codex", { code: 1, stderr: "ERROR: unexpected status 401 Unauthorized: Missing bearer or basic authentication in header, url: https://api.openai.com/v1/responses" }, "Scheduled runs can't sign in to Codex: run codex login."],
  ] as const) {
    const w = await world(context, { agent: agentName });
    const failed = await runDue(w, iso(2026, 11, 21, 8, 0), { agent: fakeAgent(answer).process });
    assert.deepEqual([failed.json.data.run.outcome, failed.json.data.run.reason], ["failed", "sign-in"], agentName);
    const status = (await cli(w, ["status"], { now: iso(2026, 11, 21, 8, 5) })).json.data;
    const keys = status.attention.warnings.map((warning: any) => warning.key);
    assert.deepEqual(keys.filter((key: string) => key === "agent-sign-in" || key.startsWith("run-problem")), ["agent-sign-in"], "one keyed problem, not also a run problem");
    assert.equal(status.attention.warnings.find((warning: any) => warning.key === "agent-sign-in").message, message);

    const nothing = await runDue(w, iso(2026, 11, 22, 8, 0), { agent: fakeAgent({ stdout: "Run outcome: nothing. Nothing new since yesterday." }).process });
    assert.deepEqual([nothing.json.data.run.outcome, nothing.json.data.run.nothing], ["complete", true]);
    const after = (await cli(w, ["status"], { now: iso(2026, 11, 22, 8, 5) })).json.data;
    assert.equal(after.attention.warnings.some((warning: any) => warning.key === "agent-sign-in"), false, "withdrawn by the next good run");
    assert.equal(after.schedule.jobs["catch-up"].last.outcome, "complete");
    assert.deepEqual(after.schedule.jobs["catch-up"].missed, []);
  }
});

test("a slot turned off is never missed and is off by your choice", async (context) => {
  const w = await world(context);
  const config = JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8"));
  config.settings.schedule.catch_up = "off";
  await writeFile(join(w.dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const status = (await cli(w, ["status"], { now: iso(2026, 11, 24, 9, 0) })).json.data;
  assert.deepEqual(status.schedule.jobs["catch-up"].missed, []);
  assert.equal(status.attention.warnings.some((warning: any) => warning.key.startsWith("run-missed")), false);
  assert.ok(status.attention.off_by_choice.some((item: any) => item.message === "Daily catch-up: off by your choice."));
  const agent = fakeAgent();
  assert.equal((await runDue(w, iso(2026, 11, 24, 9, 0), { agent: agent.process })).json.data.done, "nothing-scheduled", "no job has a slot");
  assert.equal(agent.calls.length, 0);
});

test("the outcome is read from the last line, the exit code, a timeout and a sign-in message", async (context) => {
  const cases: Array<[Partial<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }>, Record<string, unknown>]> = [
    [{ stdout: "Run outcome: waiting. Which Acme project is this meeting for?" }, { outcome: "waiting", says: "Which Acme project is this meeting for?" }],
    [{ stdout: "Not run: off-working-branch. The brain isn't on its working branch." }, { outcome: "not-run", reason: "off-working-branch" }],
    [{ code: 2, stdout: "something broke" }, { outcome: "failed", reason: "exit", exit: 2 }],
    [{ code: 1, stdout: "Run outcome: complete. Three notes to read." }, { outcome: "failed", reason: "exit", exit: 1, says: undefined, nothing: undefined }],
    [{ code: 0, stdout: "all fine, no outcome line" }, { outcome: "failed", reason: "no-outcome" }],
    [{ code: null, timedOut: true, stdout: "Run outcome: complete. Late." }, { outcome: "failed", reason: "timeout" }],
    [{ code: 1, stderr: "Not logged in · Please run /login" }, { outcome: "failed", reason: "sign-in" }],
    [{ code: 1, stdout: "Login expired" }, { outcome: "failed", reason: "sign-in" }],
  ];
  for (const [answer, expected] of cases) {
    const w = await world(context);
    const ran = await runDue(w, iso(2026, 11, 21, 8, 0), { agent: fakeAgent(answer).process });
    const run = ran.json.data.run;
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(run[key], value, `${JSON.stringify(answer)}: ${key}`);
  }
  const long = await world(context);
  const says = `${"word ".repeat(80)}end`;
  const cut = (await runDue(long, iso(2026, 11, 21, 8, 0), { agent: fakeAgent({ stdout: `Run outcome: complete. ${says}` }).process })).json.data.run.says;
  assert.ok(cut.length <= 200 && cut.endsWith("…"), cut);
});

test("preflight: a journal, a missing skill, a missing agent and an unreadable saved sign-in stop the run before the agent starts", async (context) => {
  const journal = await world(context);
  await mkdir(join(journal.dir, "_journal"), { recursive: true });
  await writeFile(join(journal.dir, "_journal", "op-1.json"), "{}\n");
  const agent = fakeAgent();
  const recovery = await runDue(journal, iso(2026, 11, 21, 8, 0), { agent: agent.process });
  assert.equal(recovery.code, 0, "run-due is exempt from the journal guard");
  assert.deepEqual([recovery.json.data.run.outcome, recovery.json.data.run.reason], ["not-run", "recovery-needed"]);

  const unread = await world(context);
  await writeFile(join(unread.dir, "_journal"), "");
  const unknown = (await runDue(unread, iso(2026, 11, 21, 8, 0), { agent: agent.process })).json.data.run;
  assert.deepEqual([unknown.outcome, unknown.reason], ["not-run", "recovery-needed"], "a journal folder that can't be read counts as one that waits");

  const skill = await world(context);
  await rm(join(skill.dir, ".claude", "skills", "brain-catch-up"), { recursive: true });
  assert.equal((await runDue(skill, iso(2026, 11, 21, 8, 0), { agent: agent.process })).json.data.run.reason, "skill-missing");

  const missing = await world(context);
  const gone = (await runDue(missing, iso(2026, 11, 21, 8, 0), { agent: agent.process, env: { ...missing.env, PATH: join(missing.home, "nowhere") } })).json.data.run;
  assert.deepEqual([gone.outcome, gone.reason], ["failed", "agent-not-found"]);

  const token = await world(context);
  const config = JSON.parse(await readFile(join(token.dir, "brain.json"), "utf8"));
  config.settings.schedule.token = "claude-token";
  await writeFile(join(token.dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const noToken = (await runDue(token, iso(2026, 11, 21, 8, 0), { agent: agent.process, store: store(null) })).json.data.run;
  assert.deepEqual([noToken.outcome, noToken.reason], ["failed", "secret-store"]);
  assert.equal(agent.calls.length, 0, "no agent started by any preflight failure");
  const status = (await cli(token, ["status"], { now: iso(2026, 11, 21, 8, 5), store: store(null) })).json.data;
  assert.ok(status.attention.warnings.some((warning: any) => warning.key === "agent-sign-in" && warning.message === "Scheduled runs can't read their saved sign-in on this computer: in a terminal, run brain schedule token set."));

  const next = await world(context);
  const nextConfig = JSON.parse(await readFile(join(next.dir, "brain.json"), "utf8"));
  nextConfig.settings.schedule.token = "claude-token";
  await writeFile(join(next.dir, "brain.json"), `${JSON.stringify(nextConfig, null, 2)}\n`);
  const signed = fakeAgent({ stdout: "Run outcome: complete. Done." });
  const ran = await runDue(next, iso(2026, 11, 21, 8, 0), { agent: signed.process, store: store("sk-ant-oat01-fake-token-for-the-test") });
  assert.equal(ran.json.data.run.outcome, "complete");
  assert.equal(signed.calls[0]!.env.CLAUDE_CODE_OAUTH_TOKEN, "sk-ant-oat01-fake-token-for-the-test", "given to the agent's environment");
  assert.equal(JSON.stringify(ran.json).includes("fake-token"), false);
  assert.equal((await readFile(join(next.dir, "_runs", "catch-up.json"), "utf8")).includes("fake-token"), false, "never in _runs/");
});

test("a live lock makes a second runner leave without doing anything; a stale lock's running run becomes died", async (context) => {
  const w = await world(context);
  await mkdir(join(w.dir, "_runs"), { recursive: true });
  await writeFile(join(w.dir, "_runs", "lock"), JSON.stringify({ job: "catch-up", slot: SLOT_21, pid: process.pid, host: HOST, started: iso(2026, 11, 21, 7, 31) }));
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done." });
  const busy = await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process });
  assert.equal(busy.json.data.done, "locked");
  assert.equal(agent.calls.length, 0);
  assert.equal((await runLogOf(w)).runs.length, 0, "records nothing");

  const log = await runLogOf(w);
  log.runs.push({ id: "run-aaaaaaaa", slot: SLOT_21, started: iso(2026, 11, 21, 7, 31), ended: null, outcome: "running" });
  await writeFile(join(w.dir, "_runs", "catch-up.json"), JSON.stringify(log));
  const status = (await cli(w, ["status"], { now: iso(2026, 11, 21, 8, 0) })).json.data.schedule.jobs["catch-up"];
  assert.deepEqual(status.running, { slot: SLOT_21, started: iso(2026, 11, 21, 7, 31) });
  await writeFile(join(w.dir, "_runs", "lock"), JSON.stringify({ job: "catch-up", slot: SLOT_21, pid: process.pid, host: "another-host", started: iso(2026, 11, 21, 7, 31) }));
  const stale = await runDue(w, iso(2026, 11, 22, 8, 0), { agent: agent.process });
  assert.equal(stale.json.data.done, "ran");
  const runs = (await runLogOf(w)).runs;
  assert.deepEqual([runs[0].outcome, runs[0].reason], ["failed", "died"]);
  assert.deepEqual([runs[1].slot, runs[1].outcome], [iso(2026, 11, 22, 7, 30), "complete"]);
});

test("a lock that can't be read is held until its file is 3 hours old, then removed as stale", async (context) => {
  const now = iso(2026, 11, 21, 12, 0);
  const aged = (minutes: number) => new Date(Date.parse(now) - minutes * 60_000);
  for (const content of ["", '{ "job": "catch-up", "sl', '{ "job": "catch-up" }']) {
    const w = await world(context);
    const lock = join(w.dir, "_runs", "lock");
    const agent = fakeAgent({ stdout: "Run outcome: complete. Done." });
    await writeFile(lock, content);
    await utimes(lock, aged(179), aged(179));
    assert.equal((await runDue(w, now, { agent: agent.process })).json.data.done, "locked", JSON.stringify(content));
    assert.equal(agent.calls.length, 0);
    assert.equal(await readFile(lock, "utf8"), content, "the other runner's lock stays");
    assert.equal((await runLogOf(w)).runs.length, 0, "records nothing");

    await utimes(lock, aged(181), aged(181));
    assert.equal((await runDue(w, now, { agent: agent.process })).json.data.done, "ran", JSON.stringify(content));
    assert.equal(agent.calls.length, 1);
    await assert.rejects(readFile(lock), "the lock is removed after the run");
  }
});

test("a pause starts nothing, records the paused slot, and after resume a slot inside the pause is never caught up", async (context) => {
  const w = await world(context);
  await cli(w, ["schedule", "pause"], { now: iso(2026, 11, 21, 6, 0) });
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done." });
  const paused = await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process });
  assert.equal(paused.json.data.done, "paused");
  assert.deepEqual((await runLogOf(w)).runs.map((run: any) => [run.slot, run.outcome]), [[SLOT_21, "paused"]]);
  const status = (await cli(w, ["status"], { now: iso(2026, 11, 21, 9, 0) })).json.data;
  assert.deepEqual(status.schedule.jobs["catch-up"].missed, [], "a paused slot is not missed");
  await cli(w, ["schedule", "resume"], { now: iso(2026, 11, 21, 9, 0) });
  assert.equal((await runDue(w, iso(2026, 11, 21, 9, 15), { agent: agent.process })).json.data.done, "nothing-due");
  assert.equal(agent.calls.length, 0);
});

test("dismiss skips the missed slots so far, and a slot= line in Git counts a slot as run", async (context) => {
  const w = await world(context);
  await cli(w, ["schedule", "dismiss", "catch-up"], { now: iso(2026, 11, 22, 9, 0) });
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done." });
  assert.equal((await runDue(w, iso(2026, 11, 22, 9, 15), { agent: agent.process })).json.data.done, "nothing-due");
  assert.deepEqual((await cli(w, ["status"], { now: iso(2026, 11, 22, 9, 15) })).json.data.schedule.jobs["catch-up"].missed, []);

  const other = await world(context);
  const slot = iso(2026, 11, 22, 7, 30);
  const logged = await cli(other, ["log", "catch-up", "-", "mode=unattended", "inputs=1", "left=0", "skipped=0", "failed=0", "report=no", "notes_read=3", "seconds=40"], { now: iso(2026, 11, 22, 7, 50), env: { ...other.env, UB_RUN_JOB: "catch-up", UB_RUN_SLOT: slot } });
  assert.match(logged.json.data.line, new RegExp(` slot=${slot}$`));
  assert.equal((await runDue(other, iso(2026, 11, 22, 8, 0), { agent: agent.process })).json.data.done, "nothing-due", "another computer ran it");
  assert.equal(agent.calls.length, 0);
});

test("the write list: a run that writes outside its job's list keeps its outcome, with the check and the paths beside it; inside it passes", async (context) => {
  const outside = await world(context);
  const ran = await runDue(outside, iso(2026, 11, 21, 8, 0), {
    agent: fakeAgent({ stdout: "Run outcome: complete. Done." }, async (spawn) => {
      await writeFile(join(spawn.cwd, "knowledge", "new-note.md"), "# new\n");
      await writeFile(join(spawn.cwd, "secret-plan.txt"), "outside\n");
      const config = JSON.parse(await readFile(join(spawn.cwd, "brain.json"), "utf8"));
      config.settings.publish = "auto";
      await writeFile(join(spawn.cwd, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
    }).process,
  });
  assert.deepEqual([ran.json.data.run.outcome, ran.json.data.run.reason, ran.json.data.run.check, ran.json.data.run.paths], ["complete", undefined, "outside", ["brain.json", "secret-plan.txt"]]);
  const status = (await cli(outside, ["status"], { now: iso(2026, 11, 21, 8, 5) })).json.data;
  assert.ok(status.attention.warnings.some((warning: any) => warning.key === "run-problem:catch-up" && warning.message.includes("changed files it may not: brain.json, secret-plan.txt; check them in a session, then undo them or say \"skip it\"")));

  const inside = await world(context);
  await writeFile(join(inside.dir, "notes-of-mine.txt"), "uncommitted before the run\n");
  const kept = await runDue(inside, iso(2026, 11, 21, 8, 0), {
    agent: fakeAgent({ stdout: "Run outcome: complete. Done." }, async (spawn) => {
      await writeFile(join(spawn.cwd, "knowledge", "new-note.md"), "# new\n");
      await git(spawn.cwd, "add", "knowledge");
      await git(spawn.cwd, "commit", "-q", "-m", "catch-up");
      await writeFile(join(spawn.cwd, "log", "2026-11.md"), `${await readFile(join(spawn.cwd, "log", "2026-11.md"), "utf8").catch(() => "")}- 2026-11-21T07:59:00Z catch-up - "" mode=unattended\n`);
    }).process,
  });
  assert.deepEqual([kept.json.data.run.outcome, kept.json.data.run.reason, kept.json.data.run.check, kept.json.data.run.saved?.count], ["complete", undefined, "passed", 1], "the user's uncommitted work was saved first, so it isn't the run's");
});

test("the catch-up's write list holds no pull from another app, and the connected Notion databases' marked rows read and queued", async (context) => {
  const { words, writeList } = JOB_TABLE["catch-up"];
  assert.match(words.reads, /the rows you marked in each connected Notion database in source mode whose switch is on \(only their mapped properties\); no pull from your email, chat, file or sheet apps$/);
  assert.match(words.writes, /a connected database's check; _connected\/passed\.json$/);
  assert.match(words.never, /writes to a database of yours, or offers to connect one$/);
  assert.deepEqual(["_connected/passed.json", "sources/notion/row.md", "_proposals/part.md"].map((path) => allowedPath(writeList, path)), [true, true, true]);
  assert.deepEqual(["_connected/gmail.json", "_connected/drive.json", "_connected/slack.json"].map((path) => allowedPath(writeList, path)), [false, false, false]);
  assert.equal(allowedPath(JOB_TABLE["weekly-review"].writeList, "_connected/passed.json"), false);

  const entry = { name: "clients", title: "Clients", app: "notion", id: "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3", area: "area-2m7c4h8n", purpose: "Our clients", write: "no", state: "source", map: { title: { name: "Name", id: "title" }, tag: { name: "For the brain", id: "t" } }, check: { state: "new" } };
  const change = async (edit: (config: any) => void) => {
    const w = await world(context);
    const path = join(w.dir, "brain.json");
    const config = JSON.parse(await readFile(path, "utf8"));
    config.databases = [structuredClone(entry)];
    await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
    const ran = await runDue(w, iso(2026, 11, 21, 8, 0), {
      agent: fakeAgent({ stdout: "Run outcome: complete. Done." }, async () => {
        edit(config);
        await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
      }).process,
    });
    return [ran.json.data.run.check, ran.json.data.run.paths];
  };
  assert.deepEqual(await change((config) => { config.databases[0].check = { state: "passed", at: "2026-11-21T07:00:00Z" }; }), ["passed", undefined]);
  assert.deepEqual(await change((config) => { config.databases[0].write = "yes"; }), ["outside", ["brain.json"]]);
  assert.deepEqual(await change((config) => { config.settings.switches = { gmail: "on" }; }), ["outside", ["brain.json"]]);
});

test("the write list: a file edited before the run is saved first, and one the run restores, edits again or deletes is reported; one left alone isn't", async (context) => {
  const w = await world(context);
  const names = ["again.txt", "alone.txt", "gone.txt", "restored.txt"];
  for (const name of names) await writeFile(join(w.dir, name), "committed\n");
  await git(w.dir, "add", "-A");
  await git(w.dir, "commit", "-q", "-m", "files of mine");
  for (const name of names) await writeFile(join(w.dir, name), "edited before the run\n");
  await writeFile(join(w.dir, "untracked.txt"), "new before the run\n");
  const ran = await runDue(w, iso(2026, 11, 21, 8, 0), {
    agent: fakeAgent({ stdout: "Run outcome: complete. Done." }, async (spawn) => {
      await writeFile(join(spawn.cwd, "restored.txt"), "committed\n");
      await writeFile(join(spawn.cwd, "again.txt"), "edited during the run\n");
      await rm(join(spawn.cwd, "gone.txt"));
      await rm(join(spawn.cwd, "untracked.txt"));
    }).process,
  });
  assert.deepEqual(await committedIn(w.dir, ran.json.data.run.saved.commit), [...names, "untracked.txt"]);
  assert.deepEqual([ran.json.data.run.outcome, ran.json.data.run.check, ran.json.data.run.paths], ["complete", "outside", ["again.txt", "gone.txt", "restored.txt", "untracked.txt"]]);
  assert.equal(ran.json.data.run.saved.count, 5);
});

const breakIndex = (dir: string) => writeFile(join(dir, ".git", "index"), "not an index, so git status fails");
const repairIndex = async (dir: string) => {
  await rm(join(dir, ".git", "index"));
  await git(dir, "reset", "-q");
};

test("before the launch: a git status that fails means no launch, and nothing saved or changed (CC-589)", async (context) => {
  const w = await world(context);
  await writeFile(join(w.dir, "notes-of-mine.txt"), "uncommitted before the run\n");
  const head = (await git(w.dir, "rev-parse", "HEAD")).stdout;
  await breakIndex(w.dir);
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done." });
  const ran = await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process });
  assert.equal(ran.code, 0, JSON.stringify(ran.json));
  assert.equal(agent.calls.length, 0, "zero launches with an unreadable baseline");
  const { id, ...run } = ran.json.data.run;
  const at = iso(2026, 11, 21, 8, 0);
  assert.deepEqual(run, { slot: SLOT_21, started: at, ended: at, outcome: "not-run", reason: "state-unreadable" });
  assert.equal((await git(w.dir, "rev-parse", "HEAD")).stdout, head, "nothing committed");
  assert.equal(await readFile(join(w.dir, "notes-of-mine.txt"), "utf8"), "uncommitted before the run\n");
  await assert.rejects(readFile(join(w.dir, "_runs", "check.json")), "no pending check without a launch");
  await repairIndex(w.dir);
  const status = (await cli(w, ["status"], { now: iso(2026, 11, 21, 8, 5) })).json.data;
  const problem = status.attention.warnings.find((warning: any) => warning.key === "run-problem:catch-up");
  assert.match(problem.message, /didn't start: it couldn't read the brain's state; check the brain in a session\.$/);
});

test("after the launch: a check that can't read Git keeps the outcome, holds the next runs and is made by the first one that can read it (CC-589)", async (context) => {
  for (const code of [0, 2]) {
    const w = await world(context);
    const agent = fakeAgent({ code, stdout: "Run outcome: complete. Done." }, async ({ cwd }) => {
      await writeFile(join(cwd, "plan.txt"), "the run's\n");
      await breakIndex(cwd);
    });
    const ran = await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process });
    assert.equal(ran.code, 0, JSON.stringify(ran.json));
    const { id, ...run } = ran.json.data.run;
    const at = iso(2026, 11, 21, 8, 0);
    assert.deepEqual(run, { slot: SLOT_21, started: at, ended: at, ...(code === 0 ? { outcome: "complete", nothing: false, says: "Done." } : { outcome: "failed", reason: "exit", exit: 2 }), check: "unknown" }, `exit ${code}`);
    const pending = JSON.parse(await readFile(join(w.dir, "_runs", "check.json"), "utf8"));
    assert.deepEqual([pending.state, pending.run, pending.job], ["pending", id, "catch-up"]);

    const held = fakeAgent({ stdout: "Run outcome: complete. Done." });
    const next = (await runDue(w, iso(2026, 11, 22, 8, 0), { agent: held.process })).json.data.run;
    assert.deepEqual([next.outcome, next.reason, held.calls.length], ["not-run", "state-unreadable", 0], "no retry and no next run while the check can't be made");
    assert.equal(await readFile(join(w.dir, "plan.txt"), "utf8"), "the run's\n", "the file stays where the run left it");

    await repairIndex(w.dir);
    const status = (await cli(w, ["status"], { now: iso(2026, 11, 22, 8, 5) })).json.data;
    assert.match(status.attention.warnings.find((warning: any) => warning.key === "run-problem:catch-up").message, /didn't start: it couldn't read the brain's state/);
    const later = (await runDue(w, iso(2026, 11, 23, 8, 0), { agent: held.process })).json.data.run;
    assert.deepEqual([later.outcome, later.reason, held.calls.length], ["not-run", "review-needed", 0]);
    assert.deepEqual(later.paths, ["plan.txt"]);
    const first = (await runLogOf(w)).runs.find((entry: any) => entry.id === id);
    assert.deepEqual([first.outcome, first.check, first.paths], [code === 0 ? "complete" : "failed", "outside", ["plan.txt"]], "checked late, beside its own outcome");
  }
});

test("before the launch: your unsaved changes are saved in a commit of their own, and the run starts from a clean tree (CC-589, 0146 §1)", async (context) => {
  const w = await world(context);
  await writeFile(join(w.dir, "knowledge", "mine.md"), "---\ntitle: Mine\n---\nWritten last night.\n");
  await writeFile(join(w.dir, "loose.txt"), "a file of mine\n");
  const seen: string[] = [];
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done." }, async ({ cwd }) => {
    seen.push((await git(cwd, "status", "--porcelain")).stdout);
  });
  const ran = await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process });
  assert.equal(agent.calls.length, 1);
  assert.deepEqual(seen, [""], "the agent starts on a clean tree");
  const run = ran.json.data.run;
  assert.deepEqual([run.outcome, run.check, run.saved.count], ["complete", "passed", 2]);
  assert.deepEqual((await subjects(w.dir)).slice(0, 2), ["Your changes, saved before the catch-up", "schedule"]);
  assert.equal(run.saved.commit, (await git(w.dir, "rev-parse", "HEAD")).stdout.trim());
  assert.deepEqual(await committedIn(w.dir, run.saved.commit), ["knowledge/mine.md", "loose.txt"], "only your changes, in their own commit");

  const weekly = await world(context, { job: "weekly-review" });
  await writeFile(join(weekly.dir, "loose.txt"), "a file of mine\n");
  await runDue(weekly, iso(2026, 11, 23, 8, 10), { agent: fakeAgent({ stdout: "Run outcome: complete. Done." }).process });
  assert.equal((await subjects(weekly.dir))[0], "Your changes, saved before the weekly review");
});

test("before the launch: changes that can't be saved safely are named, nothing is committed or launched, and the index is as it was (CC-589, 0146 §1)", async (context) => {
  const cases: Array<[string, (dir: string) => Promise<unknown>, string, string[]]> = [
    ["a key in the text", async (dir) => { await writeFile(join(dir, "knowledge", "ana.md"), `---\ntitle: Ana\n---\nAna sent ${FAKE["github-token"]}.\n`); await writeFile(join(dir, "fine.txt"), "fine\n"); }, "secret", ["knowledge/ana.md"]],
    ["a broken note", async (dir) => { await writeFile(join(dir, "knowledge", "broken.md"), "---\ntitle: [unclosed\n"); await writeFile(join(dir, "fine.txt"), "fine\n"); }, "broken", ["knowledge/broken.md"]],
    ["a half-finished merge", async (dir) => {
      await writeFile(join(dir, "shared.txt"), "base\n");
      await commitAll(dir, "base");
      await git(dir, "checkout", "-q", "-b", "other");
      await writeFile(join(dir, "shared.txt"), "theirs\n");
      await commitAll(dir, "theirs");
      await git(dir, "checkout", "-q", "-");
      await writeFile(join(dir, "shared.txt"), "ours\n");
      await commitAll(dir, "ours");
      await git(dir, "merge", "-q", "other").catch(() => undefined);
    }, "merge", ["shared.txt"]],
  ];
  for (const [name, setup, why, paths] of cases) {
    const w = await world(context);
    await git(w.dir, "add", "-A");
    await setup(w.dir);
    await git(w.dir, "add", "-N", ".").catch(() => undefined);
    const head = (await git(w.dir, "rev-parse", "HEAD")).stdout;
    const index = (await git(w.dir, "ls-files", "-s")).stdout;
    const agent = fakeAgent({ stdout: "Run outcome: complete. Done." });
    const ran = await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process });
    const run = ran.json.data.run;
    assert.deepEqual([run.outcome, run.reason, run.why, run.paths, agent.calls.length], ["not-run", "not-saved", why, paths, 0], name);
    assert.equal((await git(w.dir, "rev-parse", "HEAD")).stdout, head, `${name}: nothing committed`);
    assert.equal((await git(w.dir, "ls-files", "-s")).stdout, index, `${name}: the index is as it was`);
    const status = (await cli(w, ["status"], { now: iso(2026, 11, 21, 8, 5) })).json.data;
    const problem = status.attention.warnings.find((warning: any) => warning.key === "run-problem:catch-up");
    assert.ok(problem.message.includes(`your changes couldn't be saved safely, because `) && problem.message.includes(paths.join(", ")), problem.message);
  }

  const branch = await world(context);
  await writeFile(join(branch.dir, "loose.txt"), "mine\n");
  await git(branch.dir, "checkout", "-q", "--detach");
  const head = (await git(branch.dir, "rev-parse", "HEAD")).stdout;
  const off = (await runDue(branch, iso(2026, 11, 21, 8, 0), { agent: fakeAgent().process })).json.data.run;
  assert.deepEqual([off.outcome, off.reason, off.saved], ["not-run", "off-working-branch", undefined]);
  assert.equal((await git(branch.dir, "rev-parse", "HEAD")).stdout, head, "nothing saved off the working branch");
});

test("before the launch: a commit the secret scan hook couldn't check is refused with its cause (CC-589)", async (context) => {
  const w = await world(context);
  const hook = join(w.dir, ".git", "hooks", "pre-commit");
  await mkdir(dirname(hook), { recursive: true });
  await writeFile(hook, "#!/bin/sh\necho \"The brain's secret scan couldn't run, so it stopped this commit: the brain command isn't on PATH here.\" >&2\nexit 1\n");
  await chmod(hook, 0o755);
  await writeFile(join(w.dir, "loose.txt"), "mine\n");
  const agent = fakeAgent();
  const run = (await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process })).json.data.run;
  assert.deepEqual([run.outcome, run.reason, run.why, run.paths, agent.calls.length], ["not-run", "not-saved", "hook", ["loose.txt"], 0]);
  const problem = (await cli(w, ["status"], { now: iso(2026, 11, 21, 8, 5) })).json.data.attention.warnings.find((warning: any) => warning.key === "run-problem:catch-up");
  assert.ok(problem.message.includes("because the brain's secret scan hook couldn't run: the brain command isn't on its PATH: loose.txt"), problem.message);
});

test("after the launch: a timeout after a write outside the scope keeps its outcome, asks for review, holds the next runs and leaves the files (CC-589)", async (context) => {
  for (const ending of ["keep", "undo"] as const) {
    const w = await world(context);
    const agent = fakeAgent({ code: null, timedOut: true }, async ({ cwd }) => {
      await writeFile(join(cwd, "plan.txt"), "the run's plan\n");
      await writeFile(join(cwd, "knowledge", "fine.md"), "---\ntitle: Fine\n---\n");
    });
    const ran = await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process });
    const run = ran.json.data.run;
    assert.deepEqual([run.outcome, run.reason, run.check, run.paths], ["failed", "timeout", "outside", ["plan.txt"]]);
    const status = (await cli(w, ["status"], { now: iso(2026, 11, 21, 8, 5) })).json.data;
    assert.ok(status.attention.warnings.some((warning: any) => warning.key === "run-problem:catch-up" && warning.message.endsWith("ran out of time, and changed files it may not: plan.txt; check them in a session, then undo them or say \"skip it\".")));
    const review = JSON.parse(await readFile(join(w.dir, "_runs", "review.json"), "utf8")).reviews;
    assert.deepEqual(review.map((entry: any) => [entry.run, entry.slot, entry.paths]), [[run.id, SLOT_21, ["plan.txt"]]]);
    await assert.rejects(readFile(join(w.dir, "_runs", "check.json")), "the pending check is settled");

    const next = fakeAgent({ stdout: "Run outcome: complete. Done." });
    const head = (await git(w.dir, "rev-parse", "HEAD")).stdout;
    const held = (await runDue(w, iso(2026, 11, 22, 8, 0), { agent: next.process })).json.data.run;
    assert.deepEqual([held.outcome, held.reason, held.paths, held.review, next.calls.length], ["not-run", "review-needed", ["plan.txt"], run.id, 0]);
    assert.equal((await git(w.dir, "rev-parse", "HEAD")).stdout, head, "not saved as yours");
    assert.equal(await readFile(join(w.dir, "plan.txt"), "utf8"), "the run's plan\n", "never discarded");
    assert.equal(await readFile(join(w.dir, "knowledge", "fine.md"), "utf8"), "---\ntitle: Fine\n---\n");
    const words = (await cli(w, ["status"], { now: iso(2026, 11, 22, 8, 5) })).json.data.attention.warnings.find((warning: any) => warning.key === "run-problem:catch-up").message;
    assert.match(words, /didn't start: files a run changed and may not still wait for you: plan\.txt; check them in a session, then undo them, commit them or say "skip it"\.$/);

    if (ending === "keep") await commitAll(w.dir, "I checked the plan");
    else await rm(join(w.dir, "plan.txt"));
    const goes = (await runDue(w, iso(2026, 11, 23, 8, 0), { agent: next.process })).json.data.run;
    assert.deepEqual([goes.outcome, goes.check, next.calls.length], ["complete", "passed", 1], `${ending}: the run goes on`);
    const after = (await cli(w, ["status"], { now: iso(2026, 11, 23, 8, 5) })).json.data.attention.warnings.filter((warning: any) => warning.key === "run-review:catch-up");
    if (ending === "undo") {
      assert.deepEqual(after, [], "an undo ends the review");
      await assert.rejects(readFile(join(w.dir, "_runs", "review.json")));
    } else {
      assert.equal(after.length, 1, "a kept file stays in status until you say skip it");
      assert.equal((await cli(w, ["schedule", "dismiss", "catch-up"], { now: iso(2026, 11, 23, 8, 6) })).code, 0);
      assert.deepEqual((await cli(w, ["status"], { now: iso(2026, 11, 23, 8, 7) })).json.data.attention.warnings.filter((warning: any) => warning.key === "run-review:catch-up"), []);
    }
  }
});

test("the line says your changes were saved first, and a check that didn't pass (CC-589)", async (context) => {
  const line = async (w: World, now: string, agent: AgentProcess) => {
    const out: string[] = [];
    await runCli(["run-due", "--brain", w.dir, "--now", now], {
      io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
      env: w.env, homeDirectory: w.home, hostname: HOST, agentProcess: agent, secureStore: store(),
    });
    return out.join("");
  };
  const w = await world(context);
  await writeFile(join(w.dir, "loose.txt"), "mine\n");
  assert.equal(await line(w, iso(2026, 11, 21, 8, 0), fakeAgent({ stdout: "Run outcome: complete. Done." }, ({ cwd }) => writeFile(join(cwd, "plan.txt"), "x")).process),
    `Ran the catch-up for ${SLOT_21}: complete. Saved your changes first. It changed files it may not: plan.txt.\n`);
  const unknown = await world(context);
  assert.equal(await line(unknown, iso(2026, 11, 21, 8, 0), fakeAgent({ code: null, timedOut: true }, ({ cwd }) => breakIndex(cwd)).process),
    `Ran the catch-up for ${SLOT_21}: failed (timeout). What it changed couldn't be checked.\n`);
});

test("after the launch: a change a run committed outside its list stays in status and the problem report until you undo it or say skip it, while later runs start (CC-589)", async (context) => {
  for (const ending of ["undo", "dismiss"] as const) {
    const w = await world(context);
    const ran = (await runDue(w, iso(2026, 11, 21, 8, 0), { agent: fakeAgent({ stdout: "Run outcome: complete. Done." }, async ({ cwd }) => {
      await writeFile(join(cwd, "plan.txt"), "the run's plan\n");
      await commitAll(cwd, "a commit of the run");
    }).process })).json.data.run;
    assert.deepEqual([ran.outcome, ran.check, ran.paths], ["complete", "outside", ["plan.txt"]]);
    const next = fakeAgent({ stdout: "Run outcome: complete. Done." });
    const later = (await runDue(w, iso(2026, 11, 22, 8, 0), { agent: next.process })).json.data.run;
    assert.deepEqual([later.outcome, later.check, next.calls.length], ["complete", "passed", 1], "it is in Git, so a later run starts");
    const review = async (at: string) => (await cli(w, ["status"], { now: at })).json.data.attention.warnings.filter((warning: any) => warning.key === "run-review:catch-up");
    const shown = await review(iso(2026, 11, 22, 8, 5));
    assert.equal(shown.length, 1, "still in status after a run that passed");
    assert.match(shown[0].message, /^The catch-up at .+ changed files it may not: plan\.txt; check them in a session, then undo them or say "skip it"\.$/);
    const report: string = (await cli(w, ["problem-report", "--agent", "claude"], { now: iso(2026, 11, 22, 8, 5) })).json.data.text;
    assert.ok(report.split("\n").find((line) => line.startsWith("Warnings: "))!.includes("run-review:catch-up"), report);
    assert.equal(report.includes("plan.txt"), false);
    if (ending === "undo") {
      await rm(join(w.dir, "plan.txt"));
      await commitAll(w.dir, "undo the run's plan");
    } else {
      assert.equal((await cli(w, ["schedule", "dismiss", "catch-up"], { now: iso(2026, 11, 22, 8, 6) })).code, 0);
    }
    assert.deepEqual(await review(iso(2026, 11, 22, 8, 7)), [], `${ending} ends it`);
    await runDue(w, iso(2026, 11, 23, 8, 0), { agent: next.process });
    await assert.rejects(readFile(join(w.dir, "_runs", "review.json")), "the next run removes the settled review");
  }
});

test("after the launch: a run that died is checked by the next run, against its own baseline (CC-589)", async (context) => {
  const w = await world(context);
  const atDeath: Record<string, string> = {};
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done." }, async ({ cwd }) => {
    await writeFile(join(cwd, "plan.txt"), "left by a run that died\n");
    for (const name of ["check.json", "catch-up.json"]) atDeath[name] = await readFile(join(cwd, "_runs", name), "utf8");
  });
  await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process });
  for (const [name, text] of Object.entries(atDeath)) await writeFile(join(w.dir, "_runs", name), text);
  await writeFile(join(w.dir, "_runs", "lock"), JSON.stringify({ job: "catch-up", slot: SLOT_21, pid: process.pid, host: "another-host", started: iso(2026, 11, 21, 8, 0) }));
  const died = (await runLogOf(w)).runs.at(-1);
  assert.deepEqual([died.outcome, JSON.parse(atDeath["check.json"]!).state], ["running", "pending"]);
  const next = fakeAgent({ stdout: "Run outcome: complete. Done." });
  const ran = (await runDue(w, iso(2026, 11, 22, 8, 0), { agent: next.process })).json.data.run;
  assert.deepEqual([ran.outcome, ran.reason, ran.paths, next.calls.length], ["not-run", "review-needed", ["plan.txt"], 0]);
  const checked = (await runLogOf(w)).runs.find((entry: any) => entry.id === died.id);
  assert.deepEqual([checked.outcome, checked.reason, checked.check, checked.paths], ["failed", "died", "outside", ["plan.txt"]]);
});

test("the write list: a repository with no commit yet is read, and a folder that is no repository is not", async (context) => {
  const list = JOB_TABLE["catch-up"].writeList;
  const dir = await realpath(await mkdtemp(join(tmpdir(), "write-list-")));
  context.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  assert.equal(await takeBaseline(dir), null);
  assert.equal(await outsideWriteList(dir, list, null), null);
  await git(dir, "init", "-q");
  const baseline = await takeBaseline(dir);
  assert.equal(baseline!.head, null);
  assert.deepEqual(await outsideWriteList(dir, list, baseline), []);
  await writeFile(join(dir, "outside.txt"), "outside\n");
  assert.deepEqual(await outsideWriteList(dir, list, baseline), ["outside.txt"]);
  await git(dir, "add", "-A");
  await git(dir, "commit", "-q", "-m", "first");
  assert.deepEqual(await outsideWriteList(dir, list, baseline), ["outside.txt"]);
  assert.equal(await outsideWriteList(dir, list, { ...baseline!, head: "1".repeat(40) }), null, "a baseline commit Git can't find");
});

interface WrittenCase {
  name: string;
  setup?: (dir: string) => Promise<unknown>;
  during: (dir: string) => Promise<unknown>;
  outside: string[];
}

async function checkWritten(context: TestContext, cases: readonly WrittenCase[], firstCommit: boolean) {
  const list = JOB_TABLE["catch-up"].writeList;
  const found: Record<string, string[] | null> = {};
  for (const { name, setup, during } of cases) {
    const dir = await realpath(await mkdtemp(join(tmpdir(), "write-list-")));
    context.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
    await git(dir, "init", "-q");
    for (const folder of ["inbox", "knowledge"]) {
      await mkdir(join(dir, folder));
      await writeFile(join(dir, folder, "kept.md"), `${folder} stays\n`);
    }
    await writeFile(join(dir, "inbox", "x.md"), "one\ntwo\nthree\nfour\n");
    if (firstCommit) await commitAll(dir, "start");
    await setup?.(dir);
    const baseline = await takeBaseline(dir);
    assert.notEqual(baseline, null, name);
    await during(dir);
    found[name] = await outsideWriteList(dir, list, baseline);
  }
  assert.deepEqual(found, Object.fromEntries(cases.map(({ name, outside }) => [name, outside])));
}

async function commitAll(dir: string, message: string) {
  await git(dir, "add", "-A");
  await git(dir, "commit", "-q", "-m", message);
}

const X = join("inbox", "x.md");
const MOVED = join("knowledge", "x.md");
const copyX = async (dir: string) => writeFile(join(dir, MOVED), await readFile(join(dir, X)));

test("the write list: a file a commit moves from outside the list to inside it is reported at its old path", async (context) => {
  await checkWritten(context, [
    { name: "moved", during: async (dir) => { await git(dir, "mv", X, MOVED); await commitAll(dir, "move"); }, outside: ["inbox/x.md"] },
    { name: "moved and edited", during: async (dir) => { await git(dir, "mv", X, MOVED); await writeFile(join(dir, MOVED), "one\ntwo\nthree\nfour\nfive\n"); await commitAll(dir, "move"); }, outside: ["inbox/x.md"] },
    { name: "moved out of the list", during: async (dir) => { await git(dir, "mv", join("knowledge", "kept.md"), join("inbox", "taken.md")); await commitAll(dir, "move"); }, outside: ["inbox/taken.md"] },
    { name: "moved inside the list", during: async (dir) => { await git(dir, "mv", join("knowledge", "kept.md"), MOVED); await commitAll(dir, "move"); }, outside: [] },
    { name: "copied, copies detected", setup: (dir) => git(dir, "config", "diff.renames", "copies"), during: async (dir) => { await copyX(dir); await commitAll(dir, "copy"); }, outside: [] },
    { name: "copied and edited, copies detected", setup: (dir) => git(dir, "config", "diff.renames", "copies"), during: async (dir) => { await copyX(dir); await writeFile(join(dir, X), "one\ntwo\nthree\nfour\nfive\n"); await commitAll(dir, "copy"); }, outside: ["inbox/x.md"] },
    { name: "deleted", during: async (dir) => { await rm(join(dir, X)); await commitAll(dir, "delete"); }, outside: ["inbox/x.md"] },
  ], true);
});

test("the write list: a file moved, copied or deleted and not committed is reported at its whole old path", async (context) => {
  await checkWritten(context, [
    { name: "moved, staged", during: (dir) => git(dir, "mv", X, MOVED), outside: ["inbox/x.md"] },
    { name: "moved, not staged", during: async (dir) => { await copyX(dir); await rm(join(dir, X)); }, outside: ["inbox/x.md"] },
    { name: "moved, only the new path marked to add", during: async (dir) => { await copyX(dir); await rm(join(dir, X)); await git(dir, "add", "-N", MOVED); }, outside: ["inbox/x.md"] },
    {
      name: "moved from a folder whose name ends like an allowed one, only the new path marked to add",
      setup: async (dir) => { await mkdir(join(dir, "my-knowledge")); await git(dir, "mv", X, join("my-knowledge", "x.md")); await commitAll(dir, "my folder"); },
      during: async (dir) => { await writeFile(join(dir, MOVED), await readFile(join(dir, "my-knowledge", "x.md"))); await rm(join(dir, "my-knowledge", "x.md")); await git(dir, "add", "-N", MOVED); },
      outside: ["my-knowledge/x.md"],
    },
    { name: "copied, copies detected", setup: (dir) => git(dir, "config", "status.renames", "copies"), during: async (dir) => { await copyX(dir); await git(dir, "add", "-A"); }, outside: [] },
    { name: "deleted, staged", during: (dir) => git(dir, "rm", "-q", X), outside: ["inbox/x.md"] },
    { name: "deleted, not staged", during: (dir) => rm(join(dir, X)), outside: ["inbox/x.md"] },
    { name: "moved before the run and left alone", setup: (dir) => git(dir, "mv", X, MOVED), during: async () => undefined, outside: [] },
  ], true);
});

test("the write list: with no commit before the run, every commit of the run is read", async (context) => {
  const outsideFile = (dir: string) => writeFile(join(dir, "outside.txt"), "outside\n");
  await checkWritten(context, [
    { name: "moved, then committed", during: async (dir) => { await copyX(dir); await rm(join(dir, X)); await commitAll(dir, "first"); }, outside: ["inbox/kept.md", "inbox/x.md"] },
    { name: "written in the first of two commits", during: async (dir) => { await outsideFile(dir); await commitAll(dir, "first"); await writeFile(join(dir, MOVED), "note\n"); await commitAll(dir, "second"); }, outside: ["inbox/kept.md", "inbox/x.md", "outside.txt"] },
  ], false);
});

test("the run ledger: a catch-up that says complete is failed when it left an input out, couldn't list a place, or listed nothing", async (context) => {
  const open: Ledger["inputs"] = { "inp-3f9a1c7e5b20": { key: "notion:c5000000-0000-4000-8000-000000000001", kind: "row", place: "notion", at: SLOT_21, before: null, outcome: null } };
  const unreachable: Ledger["places"] = { notion: { state: "failed", reason: "unreachable" } };
  const none = async () => undefined;
  const cases: Array<[string, (spawn: AgentSpawn) => Promise<void>, Record<string, unknown>, string]> = [
    ["complete", ({ cwd }) => keepLedger(cwd, SLOT_21, open), { open: 1, places: [] }, "didn't account for everything: 1 input left out."],
    ["nothing", ({ cwd }) => keepLedger(cwd, SLOT_21, NO_INPUTS, unreachable), { open: 0, places: ["notion:unreachable"] }, "didn't account for everything: Notion unreachable."],
    ["complete", none, { open: 0, places: ["all"] }, "didn't list its inputs."],
    ["complete", ({ cwd }) => keepLedger(cwd, iso(2026, 11, 20, 7, 30)), { open: 0, places: ["all"] }, "didn't list its inputs."],
    ["complete", ({ cwd }) => keepLedger(cwd, SLOT_21, NO_INPUTS, LISTED, iso(2026, 11, 21, 7, 45)), { open: 0, places: ["all"] }, "didn't list its inputs."],
  ];
  for (const [word, ledger, left, words] of cases) {
    const w = await world(context);
    const ran = (await runDue(w, iso(2026, 11, 21, 8, 0), { agent: fakeAgent({ stdout: `Run outcome: ${word}. All done.` }, undefined, ledger).process })).json.data.run;
    assert.deepEqual([ran.outcome, ran.reason, ran.open, ran.places], ["failed", "incomplete", left.open, left.places], words);
    const { warnings } = (await cli(w, ["status"], { now: iso(2026, 11, 21, 8, 5) })).json.data.attention;
    const problems = warnings.filter((warning: any) => warning.key === "run-problem:catch-up");
    assert.equal(problems.length, 1);
    assert.ok(problems[0].message.endsWith(words), problems[0].message);
    await runDue(w, iso(2026, 11, 22, 8, 0), { agent: fakeAgent({ stdout: "Run outcome: complete. Done." }).process });
    const after = (await cli(w, ["status"], { now: iso(2026, 11, 22, 8, 5) })).json.data.attention.warnings;
    assert.equal(after.some((warning: any) => warning.key === "run-problem:catch-up"), false, "withdrawn by the next good run");
  }
});

test("the run ledger: another failure keeps its reason, and a waiting run its question", async (context) => {
  const none = async () => undefined;
  for (const [answer, expected] of [
    [{ code: null, timedOut: true }, ["failed", "timeout"]],
    [{ code: 2, stdout: "broke" }, ["failed", "exit"]],
    [{ stdout: "Run outcome: waiting. Which project?" }, ["waiting", undefined]],
  ] as const) {
    const w = await world(context);
    const ran = (await runDue(w, iso(2026, 11, 21, 8, 0), { agent: fakeAgent(answer, undefined, none).process })).json.data.run;
    assert.deepEqual([ran.outcome, ran.reason], expected);
  }
  const outside = await world(context);
  const wrote = (await runDue(outside, iso(2026, 11, 21, 8, 0), { agent: fakeAgent({ stdout: "Run outcome: complete. Done." }, ({ cwd }) => writeFile(join(cwd, "plan.txt"), "x"), none).process })).json.data.run;
  assert.deepEqual([wrote.outcome, wrote.reason, wrote.check, wrote.open], ["complete", undefined, "outside", undefined], "a check that didn't pass leaves the ledger unread");
});

test("codex gets every variable of the run's environment, and the weekly review's Claude Code budget comes from settings.weekly.max_usd", async (context) => {
  const codex = await world(context, { agent: "codex" });
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done." });
  const codexRun = await runDue(codex, iso(2026, 11, 21, 8, 0), { agent: agent.process });
  assert.deepEqual(agent.calls[0]!.command, [join(codex.bin, "codex"), "exec", "--model", CODEX_MODEL, "--sandbox", "workspace-write", "-c", "approval_policy=never", "-c", "sandbox_workspace_write.network_access=true", "-c", "shell_environment_policy.inherit=all", `${codexRunPrompt("catch-up", "catch up unattended", join(runFolderOf(codexRun.json.data.run.id), "files"))} ${ONE_COMMAND_A_CALL}`]);

  const weekly = await world(context, { job: "weekly-review", extra: ["--max-budget-usd", "1.5"] });
  const monday = fakeAgent({ stdout: "Run outcome: complete. The week's row is ready." });
  const ran = await runDue(weekly, iso(2026, 11, 23, 8, 10), { agent: monday.process });
  assert.equal(ran.json.data.job, "weekly-review");
  assert.deepEqual(monday.calls[0]!.command, [join(weekly.bin, "claude"), "-p", promptOf("weekly-review", ran.json.data.run.id), "--model", CLAUDE_MODEL, "--max-budget-usd", "1.5", ...limitsOf(weekly, ran.json.data.run.id)]);
});

test("a weekly review its limit stopped says so in plain words, with what was and wasn't done, and isn't tried again (CC-716)", async (context) => {
  const stopped = { code: 1, stdout: "Error: Exceeded USD budget (6)\n" };
  const reportNote = (generated: string, published: string) => `---\nid: view-7k2m9q4x\ntype: view\ntitle: Week 48\nstatus: draft\nview_kind: weekly_review\ngenerated_at: ${generated}\n${published}---\nThe week.\n`;
  const cases = [
    [null, "nothing", "before it wrote its report, so there is no review from it"],
    [reportNote("2020-01-01T08:00:00Z", ""), "nothing", "before it wrote its report, so there is no review from it"],
    [reportNote("2099-01-01T08:00:00Z", ""), "report", "after it wrote its report in your brain and before the week's row was in Notion"],
    [reportNote("2099-01-01T08:00:00Z", "last_synced: 2099-01-01T08:05:00Z\nnotion_published:\n  Name: Week 48\n"), "published", "after the week's row was in Notion; only its last steps are missing"],
  ] as const;
  for (const [note, reached, words] of cases) {
    const w = await world(context, { job: "weekly-review" });
    const agent = fakeAgent(stopped, async ({ cwd }) => {
      if (note === null) return;
      await mkdir(join(cwd, "reports"), { recursive: true });
      await writeFile(join(cwd, "reports", "2026-11-23-weekly-review.md"), note);
      await git(cwd, "add", "-A");
      await git(cwd, "commit", "-q", "-m", "weekly");
    });
    const { run } = (await runDue(w, iso(2026, 11, 23, 8, 10), { agent: agent.process })).json.data;
    assert.deepEqual([run.outcome, run.reason, run.reached], ["failed", "spending-limit", reached], JSON.stringify(run));
    const { warnings } = (await cli(w, ["status"], { now: iso(2026, 11, 23, 9, 0) })).json.data.attention;
    const { message } = warnings.find((warning: any) => warning.key === "run-problem:weekly-review");
    assert.ok(message.includes(`reached the spending limit you set and stopped ${words}; say "change my weekly limit to 8 dollars" for more, or "weekly review" to do it now`), message);
    assert.notEqual((await runDue(w, iso(2026, 11, 23, 9, 30), { agent: agent.process })).json.data.done, "ran", "a second run would reach the same limit");
  }
});

const MEASURED_RUN = [
  "Partial: 23 checks not done (over the run's limit of 3); they come first next week.",
  "Failed: publication. `brain sync render` needs the pull's plan as a `plan.json` file. My shell can't write that file, and I did not type the plan out by hand, so nothing was published to Notion.",
  "Not backed up: `git push` failed because no remote is set. The work is committed locally. Say \"fix my backup\".",
  "Run outcome: complete. Weekly review 2026-W52: 4 actions and 2 clean-up items to tick, 3 area reads written, 2 decisions waiting in the session; not published: the next catch-up publishes it.",
].join("\n");

test("a weekly review that should publish and couldn't sign in is a sign-in to renew, not a week that wasn't published, and isn't tried again (CC-719, CC-716)", async (context) => {
  const w = await world(context, { job: "weekly-review" });
  const config = JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8"));
  config.settings = { ...config.settings, publish: "auto" };
  config.notion.databases.inbox = "a1000000-0000-4000-8000-00000000000c";
  await writeFile(join(w.dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await git(w.dir, "commit", "-q", "-am", "settings");
  const agent = fakeAgent({ code: 1, stdout: "Failed to authenticate. API Error: 401 OAuth access token is invalid.\n" });
  const { run } = (await runDue(w, iso(2026, 11, 23, 8, 10), { agent: agent.process })).json.data;
  assert.deepEqual([run.outcome, run.reason, run.reached], ["failed", "sign-in", undefined]);
  assert.ok(agent.calls[0]!.command[2]!.endsWith(`End with the Run outcome line and write nothing after it. ${ONE_COMMAND_A_CALL}`));
  const { warnings } = (await cli(w, ["status"], { now: iso(2026, 11, 23, 9, 0) })).json.data.attention;
  assert.deepEqual(warnings.map((warning: any) => warning.key).filter((key: string) => /^(agent-sign-in|run-problem)/.test(key)), ["agent-sign-in"]);
  assert.equal((await runDue(w, iso(2026, 11, 23, 9, 30), { agent: agent.process })).json.data.done, "nothing-due");
});

test("a weekly review that should publish and didn't is never complete, whatever its last line says: the measured run of 2026-12-25 (CC-716)", async (context) => {
  const weekNote = (published: string) => `---\nid: view-7k2m9q4x\ntype: view\ntitle: Week 48\nstatus: draft\nview_kind: weekly_review\ngenerated_at: 2099-01-01T08:00:00Z\n${published}---\nThe week.\n`;
  const inNotion = "last_synced: 2099-01-01T08:05:00Z\nnotion_published:\n  Name: Week 48\n";
  const incomplete = MEASURED_RUN.replace("Run outcome: complete.", "Run outcome: incomplete.");
  const quiet = "Run outcome: nothing. Quiet week: nothing written.";
  const reportOnly = "wrote this week's report in your brain, but the week's row isn't in Notion; the next catch-up publishes it, or say \"catch up\" to do it now";
  const noReport = "ended without this week's report; say \"weekly review\" to do it now";
  const cases: Array<[string, string, string | null, string, string | undefined, string | undefined, string | null]> = [
    ["the measured run", MEASURED_RUN, weekNote(""), "auto", "not-published", "report", reportOnly],
    ["the same run, said as it is", incomplete, weekNote(""), "auto", "not-published", "report", reportOnly],
    ["complete with no report at all", "Run outcome: complete. Done.", null, "auto", "not-published", "nothing", noReport],
    ["nothing, with a report left unpublished", quiet, weekNote(""), "auto", "not-published", "report", reportOnly],
    ["a published week", MEASURED_RUN, weekNote(inNotion), "auto", undefined, undefined, null],
    ["incomplete, but its row is in Notion", incomplete, weekNote(inNotion), "auto", undefined, undefined, null],
    ["a quiet week", quiet, null, "auto", undefined, undefined, null],
    ["publish: ask", MEASURED_RUN, weekNote(""), "ask", undefined, undefined, null],
  ];
  for (const [name, stdout, note, publish, reason, reached, words] of cases) {
    const w = await world(context, { job: "weekly-review" });
    const config = JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8"));
    config.settings = { ...config.settings, publish };
    config.notion.databases.inbox = "a1000000-0000-4000-8000-00000000000c";
    await writeFile(join(w.dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
    await git(w.dir, "commit", "-q", "-am", "settings");
    const agent = fakeAgent({ stdout }, async ({ cwd }) => {
      if (note === null) return;
      await mkdir(join(cwd, "reports"), { recursive: true });
      await writeFile(join(cwd, "reports", "2026-11-23-weekly-review.md"), note);
      await git(cwd, "add", "-A");
      await git(cwd, "commit", "-q", "-m", "weekly");
    });
    const { run } = (await runDue(w, iso(2026, 11, 23, 8, 10), { agent: agent.process })).json.data;
    assert.deepEqual([run.outcome, run.reason, run.reached], [reason === undefined ? "complete" : "failed", reason, reached], name);
    assert.equal(run.says, (stdout.split("\n").at(-1)!.replace(/^Run outcome: \w+\. /, "")).slice(0, 200), name);
    const { warnings } = (await cli(w, ["status"], { now: iso(2026, 11, 23, 9, 0) })).json.data.attention;
    const problem = warnings.find((warning: any) => warning.key === "run-problem:weekly-review");
    assert.equal(problem === undefined, words === null, name);
    if (words !== null) assert.ok(problem.message.includes(words), problem.message);
    if (reason !== undefined) assert.notEqual((await runDue(w, iso(2026, 11, 23, 9, 30), { agent: agent.process })).json.data.done, "ran", "the next catch-up publishes it");
  }
});

test("a real agent process reads UB_RUN_SLOT back from its environment, under each agent", async (context) => {
  for (const agentName of ["claude", "codex"] as const) {
    const w = await world(context, { agent: agentName });
    const windows = process.platform === "win32";
    const bin = join(w.home, "real-bin");
    await mkdir(bin);
    if (windows) {
      await writeFile(join(bin, `${agentName}.cmd`), "@echo off\r\necho Run outcome: waiting. slot %UB_RUN_SLOT% job %UB_RUN_JOB%\r\n");
    } else {
      await writeFile(join(bin, agentName), "#!/bin/sh\necho \"Run outcome: waiting. slot $UB_RUN_SLOT job $UB_RUN_JOB\"\n");
      await chmod(join(bin, agentName), 0o755);
    }
    const env: NodeJS.ProcessEnv = { ...process.env, PATH: bin, UB_SCHEDULE_PLATFORM: windows ? "win32" : "darwin", UB_TEST_NOTION_API: PROGRAM_READS };
    const ran = await runDue(w, iso(2026, 11, 21, 8, 0), { env });
    assert.equal(ran.json.data.run.outcome, "waiting", `${agentName}: ${JSON.stringify(ran.json)}`);
    assert.equal(ran.json.data.run.says, `slot ${SLOT_21} job catch-up`, agentName);
  }
});

test("no file of src/ but the agent-start module builds an agent's command line", async () => {
  const root = join(import.meta.dirname, "..", "src");
  const files = (await readdir(root, { recursive: true })).filter((path) => path.endsWith(".ts"));
  const offenders: string[] = [];
  for (const path of files) {
    if (path.endsWith("agent-start.ts")) continue;
    const text = await readFile(join(root, path), "utf8");
    if (!/from "node:child_process"/.test(text)) continue;
    if (/"-p"|"exec"|"--sandbox"|"--max-budget-usd"|approval_policy|shell_environment_policy/.test(text)) offenders.push(path);
  }
  assert.deepEqual(offenders, []);
});

async function pinned(context: TestContext): Promise<World> {
  const w = await world(context);
  for (const [key, value] of [["user.name", "Test"], ["user.email", "test@example.invalid"], ["commit.gpgsign", "false"]]) await git(w.dir, "config", key!, value!);
  const upgrade = await cli(w, ["upgrade"]);
  assert.ok(upgrade.json.data?.commit, JSON.stringify(upgrade.json));
  await rm(join(w.dir, ".git", "hooks", "pre-commit"), { force: true });
  return w;
}

test("a job that uses your version of a skill starts only after your yes, and one with two definitions doesn't start (skills-delivery.md §13.11.7)", async (context) => {
  const w = await pinned(context);
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done.\n" });
  const own = async (...args: string[]) => { const made = await cli(w, ["skills", "own", "brain-ingest", ...args]); assert.equal(made.code, 0, JSON.stringify(made.json)); };
  const problem = async (now: string) => (await cli(w, ["status"], { now })).json.data.attention.warnings.find((warning: { key: string }) => warning.key === "run-problem:catch-up")?.message;
  await own();
  const blocked = (await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process })).json.data.run;
  assert.deepEqual([blocked.outcome, blocked.reason, blocked.skill, agent.calls.length], ["not-run", "skill-not-allowed", "brain-ingest", 0]);
  assert.match(await problem(iso(2026, 11, 21, 9, 0)), /didn't run: your version of brain-ingest isn't allowed in scheduled runs yet; say "let my brain-ingest run on schedule"\.$/);
  await own("--unattended", "yes");
  assert.equal((await runDue(w, iso(2026, 11, 22, 8, 0), { agent: agent.process })).json.data.run.outcome, "complete");
  assert.equal(agent.calls.length, 1);

  await mkdir(join(w.dir, ".claude", "skills", "my-sync"));
  await writeFile(join(w.dir, ".claude", "skills", "my-sync", "SKILL.md"), "---\nname: brain-sync\ndescription: Mine.\n---\n");
  const twice = (await runDue(w, iso(2026, 11, 23, 8, 0), { agent: agent.process })).json.data.run;
  assert.deepEqual([twice.outcome, twice.reason, twice.skill, agent.calls.length], ["not-run", "skill-duplicate", "brain-sync", 1]);
  assert.match(await problem(iso(2026, 11, 23, 9, 0)), /didn't run: two skills are named brain-sync; say "check my skills"\.$/);
});

test("your version of a skill the job doesn't use stops nothing", async (context) => {
  const w = await pinned(context);
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done.\n" });
  assert.equal((await cli(w, ["skills", "own", "brain-weekly-review"])).code, 0);
  assert.equal((await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process })).json.data.run.outcome, "complete");
});

test("a run cut short is tried once more about an hour later; a second failure waits for the next slot (0146 §3)", async (context) => {
  const w = await world(context);
  const slot = SLOT_21;
  const late = fakeAgent({ code: null, timedOut: true });
  const first = await runDue(w, iso(2026, 11, 21, 8, 0), { agent: late.process });
  assert.deepEqual([first.json.data.run.outcome, first.json.data.run.reason], ["failed", "timeout"]);
  assert.equal((await runDue(w, iso(2026, 11, 21, 8, 45), { agent: late.process })).json.data.done, "nothing-due", "not before an hour");
  const again = await runDue(w, iso(2026, 11, 21, 9, 0), { agent: late.process });
  assert.equal(again.json.data.slot, slot);
  assert.equal(again.json.data.run.retry, true);
  assert.equal(late.calls.length, 2);
  assert.equal(late.calls[1]!.env.UB_RUN_SLOT, slot);
  assert.equal((await cli(w, ["run-due"], { now: iso(2026, 11, 21, 10, 15), agent: late.process, env: w.env })).json.data.done, "nothing-due", "one retry only");
  const human = await runCli(["run-due", "--brain", w.dir, "--now", iso(2026, 11, 22, 8, 0)], { io: { stdout: { write: () => undefined }, stderr: { write: () => undefined } }, env: w.env, homeDirectory: w.home, hostname: HOST, agentProcess: fakeAgent({ stdout: "Run outcome: complete. Done." }).process, secureStore: store() });
  assert.equal(human, 0);
  const runs = (await runLogOf(w)).runs;
  assert.deepEqual(runs.map((run: any) => [run.slot, run.retry === true, run.outcome]), [[slot, false, "failed"], [slot, true, "failed"], [iso(2026, 11, 22, 7, 30), false, "complete"]]);

  const died = await world(context);
  await runDue(died, iso(2026, 11, 21, 8, 0), { agent: fakeAgent({ code: 1, stdout: "broken" }).process });
  const retried = await runDue(died, iso(2026, 11, 21, 9, 15), { agent: fakeAgent({ stdout: "Run outcome: complete. Done." }).process });
  assert.deepEqual([retried.json.data.run.retry, retried.json.data.run.outcome], [true, "complete"]);
});

test("Notion unreachable, or a write left unsettled, earns the retry; an expired sign-in, a Notion login, a question for you or a run held for review gets none", async (context) => {
  const slot = SLOT_21;
  const logged = (reason: "unreachable" | "login") => async (spawn: AgentSpawn) => {
    await keepLedger(spawn.cwd, spawn.env.UB_RUN_SLOT!, NO_INPUTS, { notion: { state: "failed", reason } });
    const line = ["log", "catch-up", "-", "mode=unattended", "inputs=0", "left=0", "skipped=0", "failed=1", "report=no", "notes_read=0", "seconds=40"];
    const out = await runCli([...line, "--brain", spawn.cwd, "--now", iso(2026, 11, 21, 7, 50), "--json"], { io: { stdout: { write: () => undefined }, stderr: { write: () => undefined } }, env: { ...spawn.env }, homeDirectory: dirname(spawn.cwd) });
    assert.equal(out, 0);
  };
  const unsettled = async (spawn: AgentSpawn) => {
    await mkdir(join(spawn.cwd, "_runs"), { recursive: true });
    await appendFile(join(spawn.cwd, "_runs", "notion-writes.jsonl"), `${JSON.stringify({ v: 1, write: "w-00000000000000bb", event: "sending", at: iso(2026, 11, 21, 8, 0), note: "per-3h8w2n6c", database: "people", page_id: "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d", action: "update", fields: {} })}\n${JSON.stringify({ v: 1, write: "w-00000000000000bb", event: "unknown", at: iso(2026, 11, 21, 8, 1), status: null })}\n`);
  };
  const cases: Array<[string, Partial<{ code: number | null; stdout: string; stderr: string }>, ((spawn: AgentSpawn) => Promise<void>) | undefined, boolean]> = [
    ["Notion unreachable", { stdout: "Run outcome: complete. Notion was away." }, logged("unreachable"), true],
    ["a write left unsettled", { stdout: "Run outcome: complete. One write to check." }, unsettled, true],
    ["a Notion login", { stdout: "Run outcome: complete. Notion login." }, logged("login"), false],
    ["an expired sign-in", { code: 1, stderr: "Login expired" }, undefined, false],
    ["a refused saved sign-in", { code: 1, stdout: "Failed to authenticate. API Error: 401 OAuth access token is invalid." }, undefined, false],
    ["a question for you", { stdout: "Run outcome: waiting. Which project?" }, undefined, false],
    ["a run that went well", { stdout: "Run outcome: complete. Done." }, undefined, false],
  ];
  for (const [name, answer, effect, retried] of cases) {
    const w = await world(context);
    await runDue(w, iso(2026, 11, 21, 8, 0), { agent: fakeAgent(answer, effect).process });
    const later = await runDue(w, iso(2026, 11, 21, 9, 15), { agent: fakeAgent({ stdout: "Run outcome: complete. Done." }).process });
    assert.equal(later.json.data.done, retried ? "ran" : "nothing-due", name);
    if (retried) assert.deepEqual([later.json.data.slot, later.json.data.run.retry], [slot, true], name);
  }

  const held = await world(context);
  await runDue(held, iso(2026, 11, 21, 8, 0), { agent: fakeAgent({ code: null, timedOut: true }, async (spawn) => { await writeFile(join(spawn.cwd, "secret-plan.txt"), "outside\n"); }).process });
  const checked = (await runLogOf(held)).runs.at(-1);
  assert.equal(checked.check, "outside");
  assert.equal((await runDue(held, iso(2026, 11, 21, 9, 15), { agent: fakeAgent({ stdout: "Run outcome: complete. Done." }).process })).json.data.done, "nothing-due", "held for your review");
});

test("a scheduled Codex job with no Notion token the program can use doesn't start, and says why once (CC-552)", async (context) => {
  const sentence = "A scheduled run in Codex reads Notion with your token. Without it, schedule with Claude Code, or say catch up yourself.";
  const agent = fakeAgent({ stdout: "Run outcome: complete. Done.\n" });
  const w = await world(context, { agent: "codex" });
  const withoutToken = { ...w.env, UB_TEST_NOTION_API: "" };
  const run = (await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process, env: withoutToken })).json.data.run;
  assert.deepEqual([run.outcome, run.reason, run.says], ["failed", "notion-token", sentence]);
  assert.equal(agent.calls.length, 0, "Codex isn't started");
  await assert.rejects(access(join(w.dir, "_runs", "lock")), "the lock is released");
  const runs = (await runLogOf(w)).runs;
  assert.equal(runs.length, 1, "one run recorded for the job");
  assert.deepEqual([runs[0].outcome, runs[0].reason, runs[0].says, typeof runs[0].ended], ["failed", "notion-token", sentence, "string"]);
  const status = (await cli(w, ["status"], { now: iso(2026, 11, 21, 8, 5), env: withoutToken })).json.data;
  const problems = status.attention.warnings.filter((warning: any) => warning.key === "run-problem:catch-up").map((warning: any) => warning.message);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^The catch-up at .+ didn't start: a scheduled run in Codex reads Notion with your token\. Without it, schedule with Claude Code, or say catch up yourself\.$/);

  const saved = await world(context, { agent: "codex" });
  const config = JSON.parse(await readFile(join(saved.dir, "brain.json"), "utf8"));
  config.notion.token = "notion-token";
  await writeFile(join(saved.dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const env = { ...saved.env, UB_TEST_NOTION_API: "" };
  assert.equal((await runDue(saved, iso(2026, 11, 21, 8, 0), { agent: agent.process, env, store: store(null) })).json.data.run.reason, "notion-token", "a token named but not on this computer");
  const ran = (await runDue(saved, iso(2026, 11, 22, 8, 0), { agent: agent.process, env, store: store(`ntn_${"a".repeat(46)}`) })).json.data.run;
  assert.equal(ran.outcome, "complete", "a token in the store lets the run start");
  assert.equal(agent.calls.length, 1);
  assert.equal(agent.calls[0]!.env.UB_TEST_NOTION_API ?? "", "", "the token isn't handed to Codex");
  assert.ok(!JSON.stringify(agent.calls[0]!.command).includes("ntn_"));

  const claude = await world(context);
  const claudeRun = (await runDue(claude, iso(2026, 11, 21, 8, 0), { agent: agent.process })).json.data.run;
  assert.equal(claudeRun.outcome, "complete", "a Claude Code job needs no Notion token");
});

test("a scheduled Codex run whose pull can't read the token is told to read nothing and end waiting, and is recorded so (CC-552)", async (context) => {
  const w = await world(context, { agent: "codex" });
  const ending = "Run outcome: waiting. Notion couldn't be read: the brain couldn't read its Notion token on this computer, so nothing was read or published; in a terminal, run brain notion token set.";
  assert.ok(TOKEN_UNREADABLE.includes(`read nothing through your agent, and end with ${ending}`));
  const agent = fakeAgent({ stdout: `${ending}\n` }, undefined, undefined);
  const ran = (await runDue(w, iso(2026, 11, 21, 8, 0), { agent: agent.process })).json.data.run;
  assert.ok(agent.calls[0]!.command.at(-1)!.includes(TOKEN_UNREADABLE), "the prompt says how the run ends");
  assert.deepEqual([ran.outcome, ran.says], ["waiting", "Notion couldn't be read: the brain couldn't read its Notion token on this computer, so nothing was read or published; in a terminal, run brain notion token set."]);
  const status = (await cli(w, ["status"], { now: iso(2026, 11, 21, 8, 5) })).json.data;
  assert.ok(status.attention.warnings.some((warning: any) => warning.key === "run-waiting:catch-up" && warning.message.includes("Notion couldn't be read")));
  await assert.rejects(access(join(w.dir, "_runs", "lock")), "the lock is released");
});
