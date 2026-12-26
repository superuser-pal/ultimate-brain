import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFile, chmod, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { ATTENDED_WAIT_MS, answerWait, NoAnswer, runBounded, SCHEDULED_WAIT_MS } from "../src/lib/bounded.ts";
import { protectedPlace } from "../src/lib/drop-folder.ts";
import { testLines } from "../src/lib/schedule-test.ts";
import { fixtureCopy } from "./helpers.ts";

type Json = Record<string, any>;

const exec = promisify(execFile);
const NOW = "2026-12-26T06:00:00Z";
const CLI = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const STUCK = pathToFileURL(fileURLToPath(new URL("./stuck-reads.mjs", import.meta.url))).href;
const WINDOWS = process.platform === "win32";
const WAIT_MS = 1_500;
const LIMIT_MS = 40_000;

interface World { dir: string; home: string; drop: string; bin: string; pids: string; fifo: string | null }

async function newWorld(context: TestContext, line = "~/drop"): Promise<World> {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "drop-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const drop = join(home, ...line.split("/").slice(1));
  const bin = join(home, "bin");
  await mkdir(bin);
  await mkdir(drop, { recursive: true });
  await appendFile(join(dir, "AGENTS.md"), `\nDrop folder: ${line}\n`);
  const fifo = WINDOWS ? null : join(home, "never");
  if (fifo !== null) await exec("mkfifo", [fifo]);
  return { dir, home, drop, bin, pids: join(home, "pids"), fifo };
}

const heldBack = (world: World, path: string): NodeJS.ProcessEnv => ({
  UB_TEST_STUCK: path, UB_TEST_STUCK_PIDS: world.pids, ...(world.fifo === null ? {} : { UB_TEST_FIFO: world.fifo }),
  NODE_OPTIONS: `--import=${STUCK}`, UB_FOLDER_WAIT_MS: String(WAIT_MS),
});

async function cli(world: World, args: string[], env: NodeJS.ProcessEnv = {}): Promise<{ json: Json; stdout: string; }> {
  const child = spawn(process.execPath, ["--experimental-strip-types", CLI, ...args, "--brain", world.dir, "--now", NOW, "--json"], {
    env: { ...process.env, HOME: world.home, USERPROFILE: world.home, UB_SCHEDULE_PLATFORM: "darwin", UB_LAUNCH_AGENTS_DIR: join(world.home, "LaunchAgents"), ...env }, stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout += String(chunk); });
  child.stderr.on("data", (chunk) => { stderr += String(chunk); });
  const timer = setTimeout(() => child.kill("SIGKILL"), LIMIT_MS);
  const signal = await new Promise((done) => child.on("close", (_code, by) => done(by)));
  clearTimeout(timer);
  assert.equal(signal, null, `${args.join(" ")} never returned\n${stderr}`);
  assert.notEqual(stdout, "", stderr);
  return { json: JSON.parse(stdout), stdout };
}

async function setLine(world: World, line: string): Promise<void> {
  const agents = join(world.dir, "AGENTS.md");
  await writeFile(agents, (await readFile(agents, "utf8")).replace(/^Drop folder:.*$/m, line));
}

const stuckProcesses = async (world: World): Promise<number[]> => (await readFile(world.pids, "utf8").catch(() => "")).split("\n").filter(Boolean).map(Number);

async function assertAllGone(world: World): Promise<void> {
  const pids = await stuckProcesses(world);
  assert.ok(pids.length > 0, "the read was held");
  for (const pid of pids) {
    let alive = true;
    for (let tries = 0; alive && tries < 40; tries += 1) {
      try {
        process.kill(pid, 0);
        await new Promise((done) => setTimeout(done, 50));
      } catch {
        alive = false;
      }
    }
    assert.equal(alive, false, `the reader ${pid} is still there`);
  }
}

test("a folder that never answers is a place that couldn't be read, with the reason, and the scheduled listing goes on and ends (CC-725, #878)", async (context) => {
  const world = await newWorld(context);
  await writeFile(join(world.drop, "plan.md"), "a plan\n");
  const job = { ...heldBack(world, world.drop), UB_RUN_JOB: "catch-up", UB_RUN_SLOT: "2026-12-26T06:00:00Z" };
  const { json } = await cli(world, ["inputs", "list", "--unattended", "--notion-failed", "unreachable"], job);
  assert.equal(json.ok, true, JSON.stringify(json));
  assert.deepEqual(json.data.places["drop-folder"], { state: "failed", reason: "no-answer" });
  assert.ok(json.data.places.notion !== undefined, "the other places are still told");
  const finished = (await cli(world, ["inputs", "finish", "--run", json.data.run], job)).json.data;
  assert.deepEqual([finished.complete, finished.failed_places.includes("drop-folder:no-answer"), finished.failures.includes("drop folder (no answer)")], [false, true, true]);
  await assertAllGone(world);
});

test("the check at a scheduled run's start returns too: the folder's state is said, and nothing in it is counted (CC-725)", async (context) => {
  const world = await newWorld(context);
  await mkdir(join(world.drop, "claude-desktop"));
  await writeFile(join(world.drop, "claude-desktop", "capture-1.md"), "x\n");
  const held = heldBack(world, world.drop);
  const { json } = await cli(world, ["status"], { ...held, UB_RUN_JOB: "catch-up" });
  assert.deepEqual(json.data.drop_folder, { path: world.drop, protected: null, read: "no-answer" });
  assert.deepEqual([json.data.captures, json.data.setup.checks.drop_folder], [{ waiting: null }, true]);
  assert.ok(json.warnings.some((warning: Json) => warning.code === "CAPTURES_UNREADABLE"));
  await assertAllGone(world);
  const attended = (await cli(world, ["status"])).json.data;
  assert.deepEqual([attended.drop_folder.read, attended.captures], ["not-tried", { waiting: 1 }], "a session reads only the captures, as before");
  assert.equal((await cli(world, ["status"], { UB_RUN_JOB: "catch-up" })).json.data.drop_folder.read, "yes");
});

test("a move from a folder, or of a file, that never answers returns and leaves the file where it was (CC-725)", async (context) => {
  const world = await newWorld(context);
  await writeFile(join(world.drop, "plan.md"), "a plan\n");
  for (const path of [world.drop, join(world.drop, "plan.md")]) {
    const { json } = await cli(world, ["inputs", "move", "plan.md"], { ...heldBack(world, path), UB_RUN_JOB: "catch-up" });
    assert.equal(json.error?.code, "FOLDER_NO_ANSWER", JSON.stringify(json));
    assert.deepEqual(await readdir(world.drop), ["plan.md"]);
  }
  const listed = (await cli(world, ["inputs", "list"], heldBack(world, join(world.drop, "plan.md")))).json.data;
  assert.deepEqual(listed.places["drop-folder"], { state: "failed", reason: "no-answer" }, "a file that stops answering, such as one still in the cloud");
  await assertAllGone(world);
});

test("a linked repo that never answers is named, and status and the listing return (CC-725)", { skip: WINDOWS }, async (context) => {
  const world = await newWorld(context);
  const repo = join(world.home, "repo");
  await exec("git", ["init", "-q", repo]);
  const config = JSON.parse(await readFile(join(world.dir, "brain.json"), "utf8"));
  config.repos = [{ name: "product", path: repo, area: "area-2m7c4h8n", patterns: ["*.md"], commit: "" }];
  await writeFile(join(world.dir, "brain.json"), JSON.stringify(config));
  const real = (await exec("/bin/sh", ["-c", "command -v git"])).stdout.trim();
  await writeFile(join(world.bin, "git"), `#!/bin/sh\ncase "$*" in *"${repo}"*) exec cat "${world.fifo}";; esac\nexec "${real}" "$@"\n`);
  await chmod(join(world.bin, "git"), 0o755);
  const env = { PATH: `${world.bin}${delimiter}${process.env.PATH}`, UB_FOLDER_WAIT_MS: String(WAIT_MS), UB_RUN_JOB: "catch-up", UB_RUN_SLOT: "2026-12-26T06:00:00Z" };
  assert.deepEqual((await cli(world, ["status"], env)).json.data.repos, [{ name: "product", area: "area-2m7c4h8n", commit: "", found: false }]);
  const { json } = await cli(world, ["inputs", "list", "--unattended", "--notion-failed", "unreachable"], env);
  assert.deepEqual([json.data.places["repo:product"], json.data.places["drop-folder"]], [{ state: "failed", reason: "no-answer" }, { state: "listed" }]);
  assert.equal((await cli(world, ["repo", "changes", "product"], env)).json.error.code, "FOLDER_NO_ANSWER");
});

test("a Factory's folder that never answers is named, and the command returns (CC-725)", async (context) => {
  const world = await newWorld(context);
  const folder = join(world.home, "launch");
  await mkdir(folder);
  const config = JSON.parse(await readFile(join(world.dir, "brain.json"), "utf8"));
  config.modules = { ...config.modules, factories: true };
  config.notion.databases.factories = "3aa1b2c3d4e5f60718293a4b5c6d7e8f";
  config.factories = [{ id: "fac-7k2m9q4x", name: "launch", area: "area-2m7c4h8n", path: folder, projects: [] }];
  await writeFile(join(world.dir, "brain.json"), JSON.stringify(config));
  assert.equal((await cli(world, ["factory", "read", "launch"])).json.ok, true);
  assert.equal((await cli(world, ["factory", "read", "launch"], { ...heldBack(world, folder), UB_RUN_JOB: "catch-up" })).json.error?.code, "FOLDER_NO_ANSWER");
  await assertAllGone(world);
});

test("a reader that can't be stopped, or that leaves its output open, holds nobody up (CC-725)", async () => {
  const holder = "const c=require('child_process').spawn(process.execPath,['-e','setTimeout(()=>{},4000)'],{stdio:['ignore','inherit','inherit'],detached:true});c.unref();setInterval(()=>{},1e6)";
  const started = Date.now();
  await assert.rejects(runBounded(process.execPath, ["-e", holder], 700), NoAnswer);
  assert.ok(Date.now() - started < 3_500);
  const talking = await runBounded(process.execPath, ["-e", "let n=0;const t=setInterval(()=>{console.log(n);if(++n===8)clearInterval(t)},200)"], 1_200);
  assert.deepEqual([talking.code, talking.stdout.trim().split("\n").length], [0, 8], "the limit is on silence: slow work that goes on isn't cut");
});

test("a scheduled run waits seconds and a session a minute, and a bad value of the wait is ignored (CC-725)", () => {
  assert.deepEqual([answerWait({ UB_RUN_JOB: "catch-up" }), answerWait({}), answerWait({}, true), answerWait({ UB_FOLDER_WAIT_MS: "x" }), answerWait({ UB_FOLDER_WAIT_MS: "5" })],
    [SCHEDULED_WAIT_MS, ATTENDED_WAIT_MS, SCHEDULED_WAIT_MS, ATTENDED_WAIT_MS, 5]);
  assert.ok(SCHEDULED_WAIT_MS <= 20_000);
});

test("the places macOS protects, read from the real path, and none on another system (CC-725)", () => {
  const home = "/Users/sam";
  const places: Record<string, string | null> = {
    "/Users/sam/Documents/brain-dropbox": "documents", "/Users/sam/documents": "documents", "/Users/sam/Desktop/in": "desktop", "/Users/sam/Downloads": "downloads",
    "/Users/sam/Library/Mobile Documents/com~apple~CloudDocs/in": "icloud", "/Users/sam/Library/CloudStorage/Dropbox/in": "cloud-storage", "/Volumes/Work/in": "other-disk",
    "/Users/sam/brain-dropbox": null, "/Users/sam/Documents-old/in": null, "/Users/sam/GitHub/Documents": null, "/Users/ana/Documents": null,
  };
  for (const [path, place] of Object.entries(places)) {
    assert.equal(protectedPlace(path, home, "darwin"), place, path);
    assert.equal(protectedPlace(path, home, "linux"), null);
    assert.equal(protectedPlace(path, home, "win32"), null);
  }
});

async function withSchedule(world: World): Promise<void> {
  for (const name of ["claude", "brain"]) {
    await writeFile(join(world.bin, name), "#!/bin/sh\n");
    await chmod(join(world.bin, name), 0o755);
  }
  const env = { PATH: `${world.bin}${delimiter}${process.env.PATH}` };
  const { json } = await cli(world, ["schedule", "install", "catch-up", "--model", "claude-sonnet-5-5"], env);
  assert.equal(json.ok, true, JSON.stringify(json));
}

test("a schedule with the drop folder in a protected place is offered the move, once acknowledged no more, and nothing is moved (CC-725)", { skip: WINDOWS }, async (context) => {
  const world = await newWorld(context, "~/Documents/brain-dropbox");
  await writeFile(join(world.drop, "plan.md"), "a plan\n");
  const offered = async (platform = "darwin") => {
    const status = (await cli(world, ["status"], { UB_SCHEDULE_PLATFORM: platform })).json.data;
    return status.attention.warnings.find((warning: Json) => warning.key === "drop-folder-protected")?.message ?? null;
  };
  assert.equal(await offered(), null, "no schedule on this computer, no offer");
  await withSchedule(world);
  assert.equal(await offered(), 'Your drop folder is in Documents, which macOS protects, so a scheduled run may not be able to read it: say "move my drop folder".');
  assert.equal(await offered("linux"), null);
  assert.equal((await cli(world, ["config", "set", "settings.language", '"es"'])).json.ok, true);
  assert.equal(await offered(), "La carpeta para tus archivos está en Documentos, un lugar que macOS protege, y puede que una ejecución programada no pueda leerla: di «mueve la carpeta para mis archivos».");
  assert.equal((await cli(world, ["ack", "drop-folder-protected"])).json.ok, true);
  assert.equal(await offered(), null);
  assert.deepEqual(await readdir(world.drop), ["plan.md"]);
  await symlink(world.drop, join(world.home, "in"));
  await setLine(world, "Drop folder: ~/in");
  assert.equal((await cli(world, ["status"])).json.data.drop_folder.protected, "documents", "a link is followed to the real place");
});

test("files already taken in are known by their contents after the folder moves, and new ones are listed (CC-725)", async (context) => {
  const world = await newWorld(context, "~/Documents/brain-dropbox");
  await writeFile(join(world.drop, "known.md"), "known\n");
  const key = `file:sha256:${createHash("sha256").update("known\n").digest("hex")}`;
  const input = join(world.home, "input.json");
  await writeFile(input, JSON.stringify({ notes: [{ type: "source", title: "Known", file_date: "2026-12-10", frontmatter: { source_key: key, kind: "document", file_name: "known.md", converter: "markitdown 0.1.8" }, body: "It says known.\n" }] }));
  assert.equal((await cli(world, ["note", "new", "--input", input])).json.ok, true);
  const moved = join(world.home, "brain-dropbox");
  await rename(world.drop, moved);
  await writeFile(join(moved, "new.md"), "new\n");
  await setLine(world, "Drop folder: ~/brain-dropbox");
  const { data } = (await cli(world, ["inputs", "list"])).json;
  const names = (inputs: Json[]) => inputs.filter((entry) => entry.kind === "file").map((entry) => [entry.outcome ?? "open", entry.files[0].path]);
  assert.deepEqual([names(data.closed), names(data.open)], [[["duplicate", "known.md"]], [["open", "new.md"]]]);
});

test("the schedule's test reads the drop folder itself, with a limit, and says when it can't (CC-725)", { skip: WINDOWS }, async (context) => {
  const world = await newWorld(context);
  await withSchedule(world);
  await writeFile(join(world.bin, "claude"), "#!/bin/sh\nprintf 'Check tools: passed. Ok.\\nCheck notion: passed. Ok.\\nCheck backup: passed. Ok.\\n'\n");
  const env = { PATH: `${world.bin}${delimiter}${process.env.PATH}` };
  const tested = (await cli(world, ["schedule", "test"], env)).json.data;
  assert.deepEqual([tested.checks.folder, testLines(tested)[4]], [{ result: "passed", why: null, says: null }, "Drop folder readable: yes."]);
  const held = (await cli(world, ["schedule", "test"], { ...env, ...heldBack(world, world.drop) })).json.data;
  assert.deepEqual([held.passed, held.checks.folder.result, held.checks.folder.why], [false, "failed", "no-answer"]);
  assert.match(testLines(held)[4]!, /^Drop folder readable: no\. Your drop folder didn't answer in time.*say "move my drop folder"\.$/);
  await assertAllGone(world);
  await rm(world.drop, { recursive: true });
  assert.equal((await cli(world, ["schedule", "test"], env)).json.data.checks.folder.why, "missing");
  await setLine(world, "");
  const unset = (await cli(world, ["schedule", "test"], env)).json.data;
  assert.equal(testLines(unset).some((line) => line.startsWith("Drop folder")), false, "no folder, no line about one");
  assert.equal(unset.checks.folder.result, "passed");
});
