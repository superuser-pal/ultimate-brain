import assert from "node:assert/strict";
import { execFile, fork, type ChildProcess } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const exec = promisify(execFile);
const HOST = "this-host";
const iso = (year: number, month: number, day: number, hour: number, minute: number) => new Date(year, month - 1, day, hour, minute).toISOString().replace(/\.\d{3}Z$/, "Z");
const SLOT = iso(2026, 11, 21, 7, 30);
const NOW = iso(2026, 11, 22, 8, 0);
const RACER = join(import.meta.dirname, "run-due-racer.ts");

interface Said { event: string; lock: string | null; data?: { done: string; run: { outcome: string } | null } }

const git = (dir: string, ...args: string[]) => exec("git", args, { cwd: dir });

async function brainWithAnAbandonedLock(context: TestContext) {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "run due race-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const bin = join(home, "bin");
  await mkdir(bin);
  for (const name of ["claude", "brain"]) {
    await writeFile(join(bin, name), "#!/bin/sh\n");
    await chmod(join(bin, name), 0o755);
  }
  await git(dir, "init", "-q");
  for (const [key, value] of [["user.name", "Test"], ["user.email", "test@example.invalid"], ["commit.gpgsign", "false"]] as const) await git(dir, "config", key, value);
  const env = { PATH: bin, UB_SCHEDULE_PLATFORM: "darwin", UB_LAUNCH_AGENTS_DIR: join(home, "LaunchAgents") };
  setInstalledProductRootForTests(await testPackageRoot());
  const code = await runCli(["schedule", "install", "catch-up", "--agent", "claude", "--model", "claude-sonnet-5-5", "--brain", dir, "--now", iso(2026, 11, 20, 12, 0), "--json"], {
    io: { stdout: { write: () => undefined }, stderr: { write: () => undefined } }, env, homeDirectory: home, hostname: HOST,
  });
  assert.equal(code, 0);
  await git(dir, "add", "-A");
  await git(dir, "commit", "-q", "-m", "start");
  const abandoned = `${JSON.stringify({ job: "catch-up", slot: SLOT, pid: process.pid, host: "a-computer-that-shut-down", started: iso(2026, 11, 21, 7, 31) }, null, 2)}\n`;
  await writeFile(join(dir, "_runs", "lock"), abandoned);
  const log = JSON.parse(await readFile(join(dir, "_runs", "catch-up.json"), "utf8"));
  log.runs.push({ id: "run-aaaaaaaa", slot: SLOT, started: iso(2026, 11, 21, 7, 31), ended: null, outcome: "running" });
  await writeFile(join(dir, "_runs", "catch-up.json"), JSON.stringify(log));
  return { dir, home, bin, abandoned };
}

class Racer {
  readonly child: ChildProcess;
  readonly said: Said[] = [];
  private used = new Set<number>();
  private wake: () => void = () => undefined;

  constructor(dir: string, home: string, bin: string) {
    this.child = fork(RACER, [dir, home, NOW, HOST, bin], { execArgv: ["--experimental-strip-types", "--no-warnings"], stdio: ["ignore", "ignore", "inherit", "ipc"] });
    this.child.on("message", (message) => {
      this.said.push(message as Said);
      this.wake();
    });
  }

  async next(...events: string[]): Promise<Said> {
    for (;;) {
      const at = this.said.findIndex((said, index) => !this.used.has(index) && events.includes(said.event));
      if (at !== -1) {
        this.used.add(at);
        return this.said[at]!;
      }
      await new Promise<void>((resolve) => { this.wake = resolve; });
    }
  }

  tell(word: string): void {
    this.child.send(word);
  }

  launched(): boolean {
    return this.said.some((said) => said.event === "launched");
  }
}

for (let round = 1; round <= 3; round += 1) {
  test(`two schedulers that find one abandoned lock start one run, and neither removes the other's lock (CC-590, round ${round})`, { timeout: 60_000 }, async (context) => {
    const { dir, home, bin, abandoned } = await brainWithAnAbandonedLock(context);
    const first = new Racer(dir, home, bin);
    const second = new Racer(dir, home, bin);
    context.after(() => { first.child.kill(); second.child.kill(); });

    const seen = await Promise.all([first.next("seen"), second.next("seen")]);
    assert.deepEqual(seen.map((said) => said.lock), [abandoned, abandoned], "both are held once each has seen the same abandoned lock");

    first.tell("go");
    const owner = await first.next("launched");
    assert.ok(owner.lock !== null && JSON.parse(owner.lock).pid === first.child.pid, "the first runner owns the lock it made");

    second.tell("go");
    const after = await second.next("launched", "done");
    const lockWhileOwnerRuns = await readFile(join(dir, "_runs", "lock"), "utf8").catch(() => null);
    if (after.event === "launched") second.tell("finish");
    first.tell("finish");
    const finishing = await first.next("finishing");
    const done = await Promise.all([first.next("done"), after.event === "done" ? Promise.resolve(after) : second.next("done")]);

    assert.equal([first, second].filter((racer) => racer.launched()).length, 1, "one agent launch for the due slot");
    assert.equal(after.event, "done", "the second runner launches nothing");
    assert.equal(lockWhileOwnerRuns, owner.lock, "the second runner leaves the owner's lock alone");
    assert.equal(finishing.lock, owner.lock, "the owner still holds its lock when its agent ends");
    assert.equal(done[0].data!.done, "ran");
    assert.notEqual(done[1].data!.done, "ran");
    assert.equal(done[1].lock === null || done[1].lock === owner.lock, true);
    const runs = JSON.parse(await readFile(join(dir, "_runs", "catch-up.json"), "utf8")).runs;
    assert.deepEqual(runs.map((run: { slot: string; outcome: string; reason?: string }) => [run.slot, run.reason === "died" ? "died" : "ran"]), [[SLOT, "died"], [iso(2026, 11, 22, 7, 30), "ran"]], "the abandoned run is marked once, and the due slot has one run");
    await assert.rejects(readFile(join(dir, "_runs", "lock")), "no lock is left behind");
  });
}

async function runDueHere(brain: { dir: string; home: string; bin: string }, options: { hold?: (point: string) => Promise<void>; effect?: () => Promise<void> } = {}) {
  const launches: string[] = [];
  const out: string[] = [];
  setInstalledProductRootForTests(await testPackageRoot());
  await runCli(["run-due", "--brain", brain.dir, "--now", NOW, "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
    env: { PATH: brain.bin, UB_SCHEDULE_PLATFORM: "darwin" }, homeDirectory: brain.home, hostname: HOST,
    agentProcess: { async run({ env }) { launches.push(env.UB_RUN_SLOT!); await options.effect?.(); return { code: 0, stdout: "Run outcome: complete. Done.\n", stderr: "", timedOut: false }; } },
    ...(options.hold === undefined ? {} : { runDueHold: options.hold }),
  });
  return { data: JSON.parse(out.join("")).data, launches };
}

const lockNow = (dir: string) => readFile(join(dir, "_runs", "lock"), "utf8").catch(() => null);

test("eligibility is checked again once the lock is taken: a slot another runner ran meanwhile starts nothing (CC-590)", async (context) => {
  const brain = await brainWithAnAbandonedLock(context);
  const ran = await runDueHere(brain, {
    async hold(point) {
      if (point !== "due-found") return;
      const path = join(brain.dir, "_runs", "catch-up.json");
      const log = JSON.parse(await readFile(path, "utf8"));
      log.runs.push({ id: "run-bbbbbbbb", slot: iso(2026, 11, 22, 7, 30), started: NOW, ended: NOW, outcome: "complete", nothing: true, says: "" });
      await writeFile(path, JSON.stringify(log));
    },
  });
  assert.deepEqual([ran.data.done, ran.launches], ["nothing-due", []]);
  assert.equal(await lockNow(brain.dir), null, "its own lock is released");
});

test("uncertain ownership stops the run: a change of owner under way, or one left 3 hours ago, starts nothing and touches no lock (CC-590)", async (context) => {
  const brain = await brainWithAnAbandonedLock(context);
  const change = join(brain.dir, "_runs", "lock.change");
  await writeFile(change, "{}\n");
  const busy = await runDueHere(brain);
  assert.deepEqual([busy.data.done, busy.launches], ["locked", []]);
  assert.equal(await lockNow(brain.dir), brain.abandoned, "the abandoned lock is left for the runner changing it");
  assert.equal(JSON.parse(await readFile(join(brain.dir, "_runs", "catch-up.json"), "utf8")).runs.at(-1).outcome, "running", "records nothing");

  const fourHoursBefore = new Date(Date.parse(NOW) - 4 * 3_600_000);
  await utimes(change, fourHoursBefore, fourHoursBefore);
  const left = await runDueHere(brain);
  assert.deepEqual([left.data.done, left.launches], ["locked", []]);
  await assert.rejects(readFile(change), "a change left 3 hours ago is removed");
  assert.equal(await lockNow(brain.dir), brain.abandoned);
  const next = await runDueHere(brain);
  assert.deepEqual([next.data.done, next.launches], ["ran", [iso(2026, 11, 22, 7, 30)]], "the next firing goes on");
});

test("cleanup removes only the lock this runner wrote (CC-590)", async (context) => {
  const brain = await brainWithAnAbandonedLock(context);
  const successor = `${JSON.stringify({ job: "weekly-review", slot: iso(2026, 11, 23, 8, 0), pid: process.pid, host: HOST, started: iso(2026, 11, 22, 8, 1) }, null, 2)}\n`;
  const ran = await runDueHere(brain, { effect: () => writeFile(join(brain.dir, "_runs", "lock"), successor) });
  assert.equal(ran.data.done, "ran");
  assert.equal(await lockNow(brain.dir), successor, "a lock that isn't its own is left");
  await assert.rejects(readFile(join(brain.dir, "_runs", "lock.change")));
});
