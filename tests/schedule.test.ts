import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import type { SchedulerProcess } from "../src/lib/command.ts";
import { labelFor } from "../src/lib/schedule.ts";
import { credentialManager, keychain, tokenItem, tokenProblem, windowsScripts, type SecureStore, type StoreItem, type StoreProcess } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { brainLabel, weeklySettings } from "../src/lib/weekly-state.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const NOW = "2026-11-20T09:00:00Z";
const CLAUDE_MODEL = "claude-sonnet-5-5";
const CODEX_MODEL = "gpt-5.2-codex";
const exec = promisify(execFile);

interface World {
  dir: string;
  home: string;
  bin: string;
  env: NodeJS.ProcessEnv;
}

async function world(context: TestContext, platform: "darwin" | "win32" | "linux", options: { git?: boolean; real?: boolean; brain?: boolean } = {}): Promise<World> {
  const dir = await fixtureCopy(context);
  const home = await realpath(await mkdtemp(join(tmpdir(), "schedule-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const bin = join(home, "bin");
  await mkdir(bin);
  const names = platform === "win32" ? ["claude.exe", "codex.exe", "brain.cmd"] : ["claude", "codex", "brain"];
  for (const name of names.filter((entry) => options.brain !== false || !entry.startsWith("brain"))) {
    await writeFile(join(bin, name), "#!/bin/sh\n");
    await chmod(join(bin, name), 0o755);
  }
  if (options.git === true) await exec("git", ["init", "-q"], { cwd: dir });
  const env: NodeJS.ProcessEnv = { PATH: bin, UB_SCHEDULE_PLATFORM: platform, USERDOMAIN: "WORKPC", USERNAME: "sam", LOCALAPPDATA: join(home, "AppData", "Local") };
  if (options.real !== true) {
    if (platform === "darwin") env.UB_LAUNCH_AGENTS_DIR = join(home, "LaunchAgents");
    if (platform === "win32") env.UB_WINDOWS_TASKS_DIR = join(home, "tasks");
  }
  return { dir: await realpath(dir), home, bin, env };
}

interface Extra {
  scheduler?: SchedulerProcess;
  secureStore?: SecureStore;
  terminal?: boolean;
  now?: string;
}

async function cli(w: World, args: string[], extra: Extra = {}) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const code = await runCli([...args, "--brain", w.dir, "--now", extra.now ?? NOW, "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
    env: w.env, homeDirectory: w.home,
    ...(extra.scheduler === undefined ? {} : { scheduler: extra.scheduler }),
    secureStore: extra.secureStore ?? memoryStore().store,
    ...(extra.terminal === undefined ? {} : { terminal: extra.terminal }),
  });
  return { code, json: JSON.parse(out.join("")) };
}

const schedule = (w: World, args: string[], extra: Extra = {}) => cli(w, ["schedule", ...args], extra);
const configOf = async (w: World) => JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8"));
const settingOf = async (w: World) => (await configOf(w)).settings?.schedule;
const runLogOf = async (w: World, job: string) => JSON.parse(await readFile(join(w.dir, "_runs", `${job}.json`), "utf8"));

async function setSchedule(w: World, value: unknown): Promise<void> {
  const path = join(w.dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  config.settings = { ...config.settings, schedule: value };
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
}

async function oldPlist(w: World, job: string, times: string[], days: string[] | null, model = CLAUDE_MODEL): Promise<void> {
  const prompt = job === "catch-up" ? "catch up unattended" : "weekly review unattended";
  const json = JSON.stringify({ brain: w.dir, job, times, days, model, prompt }).replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  await mkdir(w.env.UB_LAUNCH_AGENTS_DIR!, { recursive: true });
  await writeFile(join(w.env.UB_LAUNCH_AGENTS_DIR!, `${labelFor(w.dir, job)}.plist`), `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n  <key>ultimate-brain</key>\n  <string>${json}</string>\n</dict>\n</plist>\n`);
}

const tag = (xmlText: string, name: string) => [...xmlText.matchAll(new RegExp(`<${name}>([^<]*)</${name}>`, "g"))].map((match) => match[1]);
const unxml = (value: string) => value.replaceAll("&quot;", '"').replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll("&amp;", "&");
const two = (value: number) => String(value).padStart(2, "0");
const nextQuarter = () => {
  const now = new Date(NOW);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), Math.floor(now.getMinutes() / 15) * 15 + 15);
  return `${next.getFullYear()}-${two(next.getMonth() + 1)}-${two(next.getDate())}T${two(next.getHours())}:${two(next.getMinutes())}:00`;
};

function fakeScheduler(answer: (script: string) => string | Error = () => "created") {
  const scripts: string[] = [];
  const launchctl: string[][] = [];
  const process: SchedulerProcess = {
    async launchctl(args) {
      launchctl.push([...args]);
      if (args[0] === "bootstrap" && answer(args.join(" ")) instanceof Error) throw answer(args.join(" "));
    },
    async powershell(script) {
      scripts.push(script);
      const result = answer(script);
      if (result instanceof Error) throw result;
      return result;
    },
  };
  return { process, scripts, launchctl };
}

function memoryStore(options: { available?: boolean; refuse?: boolean; failPrompt?: boolean } = {}) {
  const items = new Map<string, string>();
  const calls: string[] = [];
  const key = (item: StoreItem) => `${item.service}/${item.account}`;
  const store: SecureStore = {
    available: options.available ?? true,
    async prompt(item) {
      calls.push(`prompt ${key(item)}`);
      if (options.failPrompt === true) throw new Error("The user name or passphrase you entered is not correct.");
      items.set(key(item), "token-value-from-the-terminal");
      return { problem: null, copyLeft: null };
    },
    async read(item) {
      calls.push(`read ${key(item)}`);
      return items.get(key(item)) ?? null;
    },
    async presence(item) {
      calls.push(`presence ${key(item)}`);
      return items.has(key(item)) ? "saved" : "missing";
    },
    async remove(item) {
      calls.push(`remove ${key(item)}`);
      if (!items.has(key(item))) return { removed: false, message: "" };
      if (options.refuse === true) return { removed: "refused", message: "User interaction is not allowed." };
      items.delete(key(item));
      return { removed: true, message: "" };
    },
  };
  return { store, items, calls };
}

test("install writes the slot in settings.schedule and one run-due entry every 15 minutes, binds the job in _runs/ and ignores _runs/; list, remove", async (context) => {
  const w = await world(context, "darwin");
  const installed = await schedule(w, ["install", "catch-up", "--model", CLAUDE_MODEL]);
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  const data = installed.json.data;
  const label = labelFor(w.dir, "run-due");
  assert.deepEqual([data.label, data.times, data.days, data.agent, data.model, data.setting_written, data.written, data.removed], [label, ["07:30"], null, "claude", CLAUDE_MODEL, true, true, []]);
  assert.deepEqual(data.command, [join(w.bin, "brain"), "run-due", "--brain", w.dir], "the entry runs brain run-due, not the agent");
  const object = { runner: "system", agent: "claude", model: CLAUDE_MODEL, catch_up: { at: ["07:30"] }, weekly_review: "off" };
  assert.deepEqual(await settingOf(w), object);
  const plist = await readFile(data.path, "utf8");
  assert.match(plist, /<key>StartInterval<\/key>\s*<integer>900<\/integer>/);
  assert.match(plist, /<key>RunAtLoad<\/key>\s*<false\/>/);
  assert.equal(plist.includes("StartCalendarInterval"), false);
  assert.match(plist, /<key>ProgramArguments<\/key>\s*<array>\s*<string>[^<]*brain<\/string>\s*<string>run-due<\/string>\s*<string>--brain<\/string>/);
  const record = unxml(/<key>ultimate-brain<\/key>\s*<string>([^<]*)<\/string>/.exec(plist)![1]!);
  assert.deepEqual(JSON.parse(record), { brain: w.dir, job: "run-due", every: 15, agent: "claude" });
  assert.deepEqual((await runLogOf(w, "catch-up")).bound, { since: NOW, slot: { at: ["07:30"], days: null } });
  assert.ok((await readFile(join(w.dir, ".gitignore"), "utf8")).split("\n").includes("_runs/"));
  assert.deepEqual(installed.json.warnings.map((warning: any) => warning.code), ["FOLDER_TRUST"]);

  const weekly = await schedule(w, ["install", "weekly-review"], { now: "2026-11-20T10:00:00Z" });
  assert.equal(weekly.code, 0, JSON.stringify(weekly.json));
  assert.deepEqual([weekly.json.data.label, weekly.json.data.replaced, weekly.json.data.times, weekly.json.data.days], [label, true, ["08:00"], ["mon"]]);
  assert.deepEqual((await runLogOf(w, "weekly-review")).bound.since, "2026-11-20T10:00:00Z");
  assert.equal((await runLogOf(w, "catch-up")).bound.since, NOW, "an unchanged slot keeps its bound");

  const moved = await schedule(w, ["install", "catch-up", "--days", "sat,sun"], { now: "2026-11-20T11:00:00Z" });
  assert.deepEqual([moved.json.data.times, moved.json.data.days], [["07:30"], ["sat", "sun"]]);
  assert.deepEqual((await runLogOf(w, "catch-up")).bound, { since: "2026-11-20T11:00:00Z", slot: { at: ["07:30"], days: ["sat", "sun"] } }, "a changed slot is bound again");
  assert.equal((await readdir(w.env.UB_LAUNCH_AGENTS_DIR!)).length, 1, "one entry for every job");

  const listed = await schedule(w, ["list"]);
  assert.deepEqual(listed.json.data.schedules, [{ job: "run-due", label, path: data.path, every: 15, agent: "claude", matches: true }]);

  const removed = await schedule(w, ["remove", "weekly-review"]);
  assert.deepEqual([removed.json.data.removed, removed.json.data.label, removed.json.data.setting.weekly_review], [false, label, "off"], "the entry stays while the catch-up has a slot");
  assert.equal((await runLogOf(w, "weekly-review")).bound, null);
  const last = await schedule(w, ["remove", "catch-up"]);
  assert.deepEqual([last.json.data.removed, last.json.data.path], [true, data.path]);
  assert.deepEqual(await readdir(w.env.UB_LAUNCH_AGENTS_DIR!), []);
  assert.deepEqual(await settingOf(w), { ...object, catch_up: "off" });
  assert.equal((await schedule(w, ["remove", "catch-up"])).json.data.removed, false);
});

test("install rewrites this computer's per-job entries once into the one entry", async (context) => {
  const w = await world(context, "darwin");
  await setSchedule(w, { runner: "system", agent: "claude", model: CLAUDE_MODEL, catch_up: { at: ["07:30"] }, weekly_review: { at: ["08:00"], days: ["mon"] } });
  await oldPlist(w, "catch-up", ["07:30"], null);
  await oldPlist(w, "weekly-review", ["08:00"], ["mon"]);
  const before = (await cli(w, ["status"])).json.data;
  assert.deepEqual(before.schedule.entry.old.sort(), [labelFor(w.dir, "catch-up"), labelFor(w.dir, "weekly-review")]);
  assert.ok(before.attention.warnings.some((warning: any) => warning.key === "schedule-old-entries"));
  assert.deepEqual(before.schedule.jobs["catch-up"].missed, [], "no bound, no missed slot");

  const all = await schedule(w, ["install"]);
  assert.equal(all.code, 0, JSON.stringify(all.json));
  assert.deepEqual(all.json.data.removed.sort(), [labelFor(w.dir, "catch-up"), labelFor(w.dir, "weekly-review")]);
  assert.deepEqual(await readdir(w.env.UB_LAUNCH_AGENTS_DIR!), [`${labelFor(w.dir, "run-due")}.plist`]);
  const again = await schedule(w, ["install"]);
  assert.deepEqual(again.json.data.removed, [], "rewritten once");
  const after = (await cli(w, ["status"])).json.data;
  assert.deepEqual([after.schedule.entry.installed, after.schedule.entry.matches, after.schedule.entry.old], [true, true, []]);
});

test("a dry run writes neither settings.schedule, an entry nor _runs/", async (context) => {
  const w = await world(context, "darwin");
  const before = await readFile(join(w.dir, "brain.json"), "utf8");
  const dry = await schedule(w, ["install", "catch-up", "--at", "06:45", "--model", CLAUDE_MODEL, "--dry-run"]);
  assert.equal(dry.code, 0, JSON.stringify(dry.json));
  assert.deepEqual([dry.json.data.setting_written, dry.json.data.written, dry.json.data.dry_run, dry.json.data.setting.catch_up], [false, false, true, { at: ["06:45"] }]);
  assert.equal(await readFile(join(w.dir, "brain.json"), "utf8"), before);
  await assert.rejects(readdir(w.env.UB_LAUNCH_AGENTS_DIR!));
  await assert.rejects(readdir(join(w.dir, "_runs")));
});

test("the real launchd path loads the entry through launchctl, and a failed bootstrap keeps the file with SCHEDULE_NOT_LOADED", async (context) => {
  const w = await world(context, "darwin", { real: true });
  const ok = fakeScheduler();
  const installed = await schedule(w, ["install", "catch-up", "--model", CLAUDE_MODEL], { scheduler: ok.process });
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  assert.equal(installed.json.data.path, join(w.home, "Library", "LaunchAgents", `${labelFor(w.dir, "run-due")}.plist`));
  assert.equal(installed.json.data.loaded, true);
  assert.deepEqual(ok.launchctl.map((args) => args[0]), ["bootout", "bootstrap"]);

  const failing = fakeScheduler(() => new Error("Bootstrap failed: 5: Input/output error"));
  const refused = await schedule(w, ["install", "weekly-review"], { scheduler: failing.process });
  assert.equal(refused.code, 0);
  assert.deepEqual([refused.json.data.written, refused.json.data.loaded], [true, false]);
  assert.deepEqual(refused.json.warnings.map((warning: any) => warning.code), ["FOLDER_TRUST", "SCHEDULE_NOT_LOADED"]);

  const one = await schedule(w, ["remove", "weekly-review"], { scheduler: ok.process });
  assert.equal(one.json.data.removed, false);
  const removed = await schedule(w, ["remove", "catch-up"], { scheduler: ok.process });
  assert.equal(removed.json.data.removed, true);
  assert.deepEqual(ok.launchctl.at(-1)?.[0], "bootout");
});

const ON_A_MAC_RUNNER = process.platform === "darwin" && process.env.GITHUB_ACTIONS === "true";

test("launchd itself loads the entry, runs it, takes its replacement and lets it go", { skip: ON_A_MAC_RUNNER ? false : "loads an entry into the real login session, so it runs on GitHub's macOS runner only (decision 0149)" }, async (context) => {
  const w = await world(context, "darwin", { real: true });
  const calls = join(w.home, "brain-called");
  await writeFile(join(w.bin, "brain"), `#!/bin/sh\necho "$@" >> '${calls}'\n`);
  const target = `gui/${process.getuid!()}/${labelFor(w.dir, "run-due")}`;
  const launchctl = (...args: string[]) => exec("/bin/launchctl", args);
  context.after(() => launchctl("bootout", target).catch(() => undefined));
  const until = async (what: string, holds: () => Promise<boolean>) => {
    for (let tries = 0; tries < 300; tries += 1) {
      if (await holds()) return;
      await delay(200);
    }
    assert.fail(`launchd never ${what}`);
  };

  const installed = await schedule(w, ["install", "catch-up", "--model", CLAUDE_MODEL]);
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  assert.deepEqual([installed.json.data.loaded, installed.json.warnings.map((warning: any) => warning.code)], [true, ["FOLDER_TRUST"]], JSON.stringify(installed.json.warnings));
  const loaded = (await launchctl("print", target)).stdout;
  assert.ok(loaded.includes(installed.json.data.path), loaded);
  assert.match(loaded, /run interval = 900 seconds/);

  await launchctl("kickstart", target);
  await until("ran the entry", () => readFile(calls, "utf8").then((text) => text === `run-due --brain ${w.dir}\n`, () => false));

  const replaced = await schedule(w, ["install", "weekly-review"]);
  assert.deepEqual([replaced.json.data.replaced, replaced.json.data.loaded], [true, true], JSON.stringify(replaced.json.warnings));

  await schedule(w, ["remove", "weekly-review"]);
  const removed = await schedule(w, ["remove", "catch-up"]);
  assert.equal(removed.json.data.removed, true);
  await until("let the entry go", () => launchctl("print", target).then(() => false, () => true));
});

test("on Windows the task repeats every 15 minutes from the next quarter hour with no duration, never wakes the computer, starts when available, and runs brain.cmd run-due", async (context) => {
  const w = await world(context, "win32");
  const installed = await schedule(w, ["install", "weekly-review", "--at", "17:00,08:00", "--days", "fri,mon", "--model", CLAUDE_MODEL]);
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  const data = installed.json.data;
  assert.equal(data.platform, "win32");
  assert.equal(data.path, join(w.env.UB_WINDOWS_TASKS_DIR!, `${labelFor(w.dir, "run-due")}.xml`));
  assert.deepEqual([data.written, data.loaded, data.replaced, data.cron], [true, false, false, null]);
  assert.deepEqual(data.command, [join(w.bin, "brain.cmd"), "run-due", "--brain", w.dir]);
  assert.deepEqual(installed.json.warnings.map((warning: any) => warning.code), ["FOLDER_TRUST"]);

  const task = await readFile(data.path, "utf8");
  assert.match(task, /^<\?xml version="1\.0" encoding="UTF-16"\?>\n<Task version="1\.2" xmlns="http:\/\/schemas\.microsoft\.com\/windows\/2004\/02\/mit\/task">/);
  assert.equal([...task.matchAll(/<TimeTrigger>/g)].length, 1);
  assert.equal(task.includes("<CalendarTrigger>"), false);
  assert.deepEqual(tag(task, "StartBoundary"), [nextQuarter()], "the next quarter hour, local, no offset");
  assert.deepEqual(tag(task, "Interval"), ["PT15M"]);
  assert.equal(task.includes("<Duration>"), false, "no Duration: the pattern repeats indefinitely");
  assert.deepEqual(tag(task, "WakeToRun"), ["false"], "decision 0137 §2");
  assert.deepEqual(tag(task, "StartWhenAvailable"), ["true"]);
  assert.deepEqual([tag(task, "ExecutionTimeLimit"), tag(task, "MultipleInstancesPolicy")], [["PT2H30M"], ["IgnoreNew"]]);
  assert.deepEqual([tag(task, "LogonType"), tag(task, "UserId"), tag(task, "RunLevel")], [["InteractiveToken"], ["WORKPC\\sam"], ["LeastPrivilege"]]);
  assert.deepEqual([tag(task, "DisallowStartIfOnBatteries"), tag(task, "StopIfGoingOnBatteries")], [["false"], ["false"]]);
  assert.equal(task.includes("<Password>"), false);
  const args = unxml(tag(task, "Arguments")[0]!);
  const log = join(w.env.LOCALAPPDATA!, "ultimate-brain", "logs", `${data.label}.log`);
  assert.equal(args, `/d /s /c "set "PATH=${w.bin};${dirname(process.execPath)};%PATH%" && "${join(w.bin, "brain.cmd")}" "run-due" "--brain" "${w.dir}" >> "${log}" 2>&1"`);
  const description = unxml(tag(task, "Description")[0]!);
  assert.deepEqual(JSON.parse(description.slice("ultimate-brain:".length)), { brain: w.dir, job: "run-due", every: 15, agent: "claude" });

  const daily = await schedule(w, ["install", "catch-up"]);
  assert.equal(daily.json.data.replaced, true);
  const listed = await schedule(w, ["list"]);
  assert.deepEqual(listed.json.data.schedules.map((item: any) => [item.job, item.every, item.matches]), [["run-due", 15, true]]);
  const here = await schedule(w, ["remove", "--here"]);
  assert.deepEqual([here.json.data.removed, here.json.data.token_removed, here.json.data.setting.catch_up], [[data.label], false, { at: ["07:30"] }]);
  assert.deepEqual(await readdir(w.env.UB_WINDOWS_TASKS_DIR!), []);
  assert.equal((await runLogOf(w, "catch-up")).bound, null, "remove --here deletes every bound");
});

test("the real Windows path registers the one task through PowerShell and keeps a local copy; a failed registration writes no entry", async (context) => {
  const w = await world(context, "win32", { real: true });
  const register = fakeScheduler(() => "created");
  const installed = await schedule(w, ["install", "catch-up", "--at", "07:30", "--model", CLAUDE_MODEL], { scheduler: register.process });
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  const { label, path } = installed.json.data;
  assert.equal(path, join(w.env.LOCALAPPDATA!, "ultimate-brain", "tasks", `${label}.xml`));
  assert.deepEqual([installed.json.data.written, installed.json.data.loaded], [true, true]);
  const registered = register.scripts.find((script) => script.includes("Register-ScheduledTask"))!;
  assert.match(registered, new RegExp(`Register-ScheduledTask -TaskName '${label.replaceAll(".", "\\.")}' -Xml '<\\?xml`));
  assert.ok(registered.includes(await readFile(path, "utf8")));

  const description = `ultimate-brain:${JSON.stringify({ brain: w.dir, job: "run-due", every: 15, agent: "claude" })}`;
  const listing = fakeScheduler(() => JSON.stringify([{ name: label, description }]));
  const listed = await schedule(w, ["list"], { scheduler: listing.process });
  assert.deepEqual(listed.json.data.schedules, [{ job: "run-due", label, path, every: 15, agent: "claude", matches: true }]);

  const failing = fakeScheduler((script) => (script.includes("Register-ScheduledTask") ? new Error("Access is denied.") : ""));
  await rm(path);
  const refused = await schedule(w, ["install", "weekly-review"], { scheduler: failing.process });
  assert.equal(refused.code, 0);
  assert.deepEqual([refused.json.data.written, refused.json.data.loaded], [false, false]);
  assert.deepEqual(refused.json.warnings.map((warning: any) => warning.code), ["FOLDER_TRUST", "SCHEDULE_NOT_LOADED"]);
  await assert.rejects(readFile(path), "no copy for a task not registered");
});

test("on Windows the brain and the agent are found as their npm .cmd shims; an .exe in the same folder comes first", async (context) => {
  const w = await world(context, "win32", { git: true });
  await rm(join(w.bin, "claude.exe"));
  const npm = join(w.home, "npm");
  await mkdir(npm);
  for (const name of ["claude.cmd", "codex.cmd", "brain.cmd"]) {
    await writeFile(join(npm, name), "@echo off\r\n");
    await chmod(join(npm, name), 0o755);
  }
  const env = { ...w.env, PATH: [npm, w.bin].join(process.platform === "win32" ? ";" : ":") };
  const claude = await schedule({ ...w, env }, ["install", "catch-up", "--model", CLAUDE_MODEL]);
  assert.equal(claude.code, 0, JSON.stringify(claude.json));
  assert.equal(claude.json.data.command[0], join(npm, "brain.cmd"));
  assert.ok(unxml(tag(await readFile(claude.json.data.path, "utf8"), "Arguments")[0]!).includes(`set "PATH=${npm};`), "the agent's folder is on the entry's PATH");
});

test("codex: no FOLDER_TRUST, NO_SPEND_CEILING with a weekly review, --max-budget-usd refused, BRAIN_NOT_GIT outside Git", async (context) => {
  const w = await world(context, "darwin", { git: true });
  const installed = await schedule(w, ["install", "catch-up", "--agent", "codex", "--model", CODEX_MODEL]);
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  assert.deepEqual(installed.json.warnings, []);
  assert.deepEqual(await settingOf(w), { runner: "system", agent: "codex", model: CODEX_MODEL, catch_up: { at: ["07:30"] }, weekly_review: "off" });
  const weekly = await schedule(w, ["install", "weekly-review"]);
  assert.deepEqual(weekly.json.warnings, [{ code: "NO_SPEND_CEILING", message: "Codex has no spend ceiling for a run: the weekly review stops at its own time and judgment budget (settings.weekly)." }]);
  assert.equal((await schedule(w, ["install", "weekly-review", "--max-budget-usd", "2"])).json.error.code, "USAGE");

  const outside = await world(context, "darwin");
  const before = await readFile(join(outside.dir, "brain.json"), "utf8");
  assert.equal((await schedule(outside, ["install", "catch-up", "--agent", "codex", "--model", CODEX_MODEL])).json.error.code, "BRAIN_NOT_GIT");
  assert.equal(await settingOf(outside), undefined, "nothing written");
  assert.equal(await readFile(join(outside.dir, "brain.json"), "utf8"), before);
});

test("--max-budget-usd is kept in settings.weekly.max_usd, which run-due reads", async (context) => {
  const w = await world(context, "darwin");
  const installed = await schedule(w, ["install", "weekly-review", "--model", CLAUDE_MODEL, "--max-budget-usd", "2.5"]);
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  const config = await configOf(w);
  assert.equal(config.settings.weekly.max_usd, 2.5);
  assert.equal(JSON.stringify(config.settings.schedule).includes("2.5"), false);
});

test("the weekly review's budgets are the same in the CLI, the schema, the spec, the skills and the guides (CC-713)", async () => {
  const read = (path: string) => readFile(join(import.meta.dirname, "..", ...path.split("/")), "utf8");
  const { properties } = JSON.parse(await read("spec/schemas/brain.schema.json")).properties.settings.properties.weekly;
  const defaults = weeklySettings({});
  assert.deepEqual(defaults, Object.fromEntries(Object.entries(properties as Record<string, { default: unknown }>).map(([key, value]) => [key, value.default])));
  const spec = await read("spec/weekly-review.md");
  for (const key of ["minutes", "max_judged", "max_usd"] as const) assert.ok(spec.includes(`\n| \`${key}\` | ${defaults[key]} `), key);
  assert.deepEqual(JSON.parse(/weekly-review\.md §12\): `(\{[^`]+\})`/.exec(await read("spec/cli/status.md"))![1]!), defaults);
  const sonnet = String(defaults.max_usd);
  const opus = /On Opus, the skill's schedule offer sets (\d+)/.exec(spec)![1]!;
  for (const job of ["brain-weekly-review", "brain-catch-up"]) {
    const offer = await read(`brain/${job}/references/schedule.md`);
    assert.match(offer, new RegExp(`\\b${sonnet} on Sonnet\\b`), job);
    assert.ok(offer.includes(`\`brain config set settings.weekly.max_usd ${opus}\``), job);
    assert.match(offer, /an amount `brain\.json` already holds kept as it is/, job);
  }
  for (const guide of ["brain/brain-howto/references/guide.md", "docs/setup.md"]) {
    const text = await read(guide);
    assert.match(text, new RegExp(`\\b${sonnet} USD (a run )?on Sonnet and ${opus} on Opus\\b`), guide);
    for (const amount of [sonnet, opus]) assert.ok(text.includes(`\`brain config set settings.weekly.max_usd ${amount}\``), guide);
  }
  const spanish = await read("brain/brain-howto/references/es/guide.md");
  assert.ok(spanish.includes(`${sonnet} USD con Sonnet y ${opus} con Opus`));
  for (const amount of [sonnet, opus]) assert.ok(spanish.includes(`\`brain config set settings.weekly.max_usd ${amount}\``));
});

test("an amount the brain already holds stays when the schedule is installed again, and none is written for a brain without one (CC-713)", async (context) => {
  const w = await world(context, "darwin");
  await schedule(w, ["install", "weekly-review", "--model", CLAUDE_MODEL]);
  assert.equal((await configOf(w)).settings.weekly?.max_usd, undefined);
  await schedule(w, ["install", "weekly-review", "--max-budget-usd", "3"]);
  await schedule(w, ["install", "weekly-review", "--at", "09:00", "--days", "tue"]);
  assert.equal((await configOf(w)).settings.weekly.max_usd, 3);
  assert.match((await schedule(w, ["show"])).json.data.jobs[1].ceiling, /Claude Code: 3 USD a run/);
});

test("the weekly limit is recorded with no other setting touched, and an amount under a run's known cost is said, in English and Spanish (CC-716)", async (context) => {
  const w = await world(context, "darwin");
  await schedule(w, ["install", "weekly-review", "--model", CLAUDE_MODEL]);
  const before = await configOf(w);
  const set = async (...args: string[]) => {
    const out: string[] = [];
    const code = await runCli(["config", "set", ...args, "--brain", w.dir, "--json"], { io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } }, env: w.env, homeDirectory: w.home });
    assert.equal(code, 0, out.join(""));
    return JSON.parse(out.join("")).warnings as Array<{ code: string; message: string }>;
  };
  assert.deepEqual(await set("settings.weekly.max_usd", "4"), []);
  assert.deepEqual(await configOf(w), { ...before, settings: { ...before.settings, weekly: { ...before.settings.weekly, max_usd: 4 } } });
  const [low, ...rest] = await set("settings.weekly.max_usd", "1.5");
  assert.deepEqual([low!.code, rest], ["LIMIT_BELOW_COST", []]);
  assert.equal(low!.message, "A complete weekly review of a large brain cost 1.86 USD when it was measured, more than your limit of 1.5 USD: a run that reaches the limit stops there, and may leave no review that week.");
  assert.equal((await configOf(w)).settings.weekly.max_usd, 1.5, "the limit is the user's: it is recorded all the same");
  await set("settings.language", '"es"');
  assert.match((await set("settings.weekly.max_usd", "1"))[0]!.message, /^Una revisión semanal completa de un cerebro grande costó 1\.86 USD cuando se midió, más que tu límite de 1 USD/);
  const installed = await schedule(w, ["install", "weekly-review", "--max-budget-usd", "1"]);
  assert.ok(installed.json.warnings.some((warning: any) => warning.code === "LIMIT_BELOW_COST"));
  assert.ok(!(await schedule(w, ["install", "weekly-review", "--max-budget-usd", "6"])).json.warnings.some((warning: any) => warning.code === "LIMIT_BELOW_COST"));
});

test("a changed agent needs --model, and the entry is written again with the new agent", async (context) => {
  const w = await world(context, "linux", { git: true });
  await schedule(w, ["install", "catch-up", "--model", CLAUDE_MODEL]);
  await schedule(w, ["install", "weekly-review"]);
  assert.equal((await schedule(w, ["install", "catch-up", "--agent", "codex"])).json.error.code, "USAGE");
  const switched = await schedule(w, ["install", "catch-up", "--agent", "codex", "--model", CODEX_MODEL]);
  assert.equal(switched.code, 0, JSON.stringify(switched.json));
  assert.deepEqual(switched.json.warnings.map((warning: any) => warning.code), ["NO_SPEND_CEILING"]);
  assert.deepEqual(await settingOf(w), { runner: "system", agent: "codex", model: CODEX_MODEL, catch_up: { at: ["07:30"] }, weekly_review: { at: ["08:00"], days: ["mon"] } });
});

test("install refuses a bad job, time, day, agent or model, a missing agent, a missing brain command and a job without its skill", async (context) => {
  const w = await world(context, "darwin");
  const code = async (args: string[], env = w.env) => (await schedule({ ...w, env }, ["install", ...args])).json.error?.code;
  assert.equal(await code(["nightly", "--model", CLAUDE_MODEL]), "USAGE");
  assert.equal(await code(["catch-up", "--at", "24:00", "--model", CLAUDE_MODEL]), "USAGE");
  assert.equal(await code(["catch-up", "--at", "07:00", "--days", "monday", "--model", CLAUDE_MODEL]), "USAGE");
  assert.equal(await code(["catch-up", "--agent", "gemini", "--model", CLAUDE_MODEL]), "USAGE");
  assert.equal(await code(["catch-up", "--model", "sonnet"]), "USAGE");
  assert.equal(await code(["catch-up"]), "USAGE");
  assert.equal(await code(["catch-up", "--agent", "codex", "--model", CODEX_MODEL, "--max-budget-usd", "2"]), "USAGE");
  assert.equal(await code(["catch-up", "--model", CLAUDE_MODEL, "--job-model", "opus"]), "USAGE");
  assert.equal(await code(["--job-model", CLAUDE_MODEL]), "USAGE");
  assert.equal(await code(["catch-up", "--model", CLAUDE_MODEL], { ...w.env, PATH: join(w.home, "nowhere") }), "AGENT_NOT_FOUND");
  const noBrain = await world(context, "darwin", { brain: false });
  const refused = await schedule(noBrain, ["install", "catch-up", "--model", CLAUDE_MODEL]);
  assert.deepEqual([refused.code, refused.json.error.code, refused.json.error.message], [3, "BRAIN_CLI_NOT_FOUND", "Install the brain command first: npm install -g ultimate-brain."]);
  assert.equal(await settingOf(noBrain), undefined, "nothing written");
  await rm(join(w.dir, ".claude", "skills", "brain-catch-up"), { recursive: true, force: true });
  assert.equal(await code(["catch-up", "--model", CLAUDE_MODEL]), "SKILL_MISSING");
  assert.equal(await settingOf(w), undefined);
  assert.equal((await schedule(w, ["remove"])).json.error.code, "USAGE");
  assert.equal((await schedule(w, ["remove", "catch-up", "--here"])).json.error.code, "USAGE");
});

test("an on value: install writes the object with the other job's slot read from this computer's per-job entry", async (context) => {
  const w = await world(context, "darwin");
  await setSchedule(w, "on");
  await oldPlist(w, "weekly-review", ["08:00"], ["mon"]);
  assert.equal((await schedule(w, ["install"])).json.error.code, "SCHEDULE_NOT_SET");
  const installed = await schedule(w, ["install", "catch-up", "--at", "07:00", "--model", CLAUDE_MODEL]);
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  assert.deepEqual(await settingOf(w), { runner: "system", agent: "claude", model: CLAUDE_MODEL, catch_up: { at: ["07:00"] }, weekly_review: { at: ["08:00"], days: ["mon"] } });
  assert.deepEqual(installed.json.data.removed, [labelFor(w.dir, "weekly-review")]);
});

test("an off value: install with no job is SCHEDULE_NOT_SET, remove writes no object, install <job> writes one", async (context) => {
  const w = await world(context, "darwin");
  await setSchedule(w, "off");
  const unset = await schedule(w, ["install"]);
  assert.deepEqual([unset.code, unset.json.error.code], [4, "SCHEDULE_NOT_SET"]);
  const removed = await schedule(w, ["remove", "catch-up"]);
  assert.deepEqual([removed.code, removed.json.data.removed, removed.json.data.setting], [0, false, "off"]);
  await schedule(w, ["install", "catch-up", "--model", CLAUDE_MODEL]);
  assert.equal((await settingOf(w)).catch_up.at[0], "07:30");
});

test("install with no job on another computer installs the one entry and binds each job with a slot; with every slot off it removes the entry", async (context) => {
  const first = await world(context, "darwin");
  await schedule(first, ["install", "catch-up", "--at", "06:30", "--days", "mon,tue", "--model", CLAUDE_MODEL]);
  await schedule(first, ["install", "weekly-review", "--at", "18:00", "--days", "fri"]);
  const kept = await settingOf(first);
  const second = await world(context, "win32");
  await setSchedule(second, kept);
  assert.equal((await schedule(second, ["install", "--at", "07:00"])).json.error.code, "USAGE");
  const all = await schedule(second, ["install"]);
  assert.equal(all.code, 0, JSON.stringify(all.json));
  assert.deepEqual(all.json.data.installed.map((item: any) => [item.job, item.times, item.days, item.label]), [["catch-up", ["06:30"], ["mon", "tue"], labelFor(second.dir, "run-due")], ["weekly-review", ["18:00"], ["fri"], labelFor(second.dir, "run-due")]]);
  assert.deepEqual((await runLogOf(second, "weekly-review")).bound.slot, { at: ["18:00"], days: ["fri"] });
  await setSchedule(second, { ...kept, catch_up: "off", weekly_review: "off" });
  const none = await schedule(second, ["install"]);
  assert.deepEqual([none.json.data.installed, none.json.data.removed], [[], [labelFor(second.dir, "run-due")]]);
  assert.equal((await runLogOf(second, "catch-up")).bound, null);
});

test("status gives the one entry, each job's bound and the token's presence, and elsewhere installed null", async (context) => {
  for (const platform of ["darwin", "win32"] as const) {
    const w = await world(context, platform);
    const none = (await cli(w, ["status"])).json.data.schedule;
    assert.deepEqual([none.recorded, none.entry.installed, none.jobs["catch-up"].installed, none.token], [false, false, false, null]);
    await schedule(w, ["install", "catch-up", "--model", CLAUDE_MODEL]);
    const status = (await cli(w, ["status"])).json.data.schedule;
    assert.deepEqual([status.entry.installed, status.entry.matches, status.jobs["catch-up"].installed, status.jobs["catch-up"].bound, status.jobs["weekly-review"].installed], [true, true, true, NOW, false], platform);
  }
  const linux = await world(context, "linux");
  await schedule(linux, ["install", "catch-up", "--model", CLAUDE_MODEL]);
  const status = (await cli(linux, ["status"])).json.data.schedule;
  assert.deepEqual([status.entry.installed, status.jobs["catch-up"].installed], [null, null]);
});

test("elsewhere install writes settings.schedule and returns one cron line every 15 minutes running brain run-due", async (context) => {
  const w = await world(context, "linux", { git: true });
  const installed = await schedule(w, ["install", "catch-up", "--agent", "codex", "--model", CODEX_MODEL]);
  assert.equal(installed.code, 0, JSON.stringify(installed.json));
  assert.deepEqual([installed.json.data.path, installed.json.data.written, installed.json.data.setting_written], [null, false, true]);
  assert.match(installed.json.data.cron[0], /^\*\/15 \* \* \* \* mkdir -p "\$HOME\/\.ultimate-brain\/logs" && cd '.+' && PATH='.+' '.+[\\/]brain' 'run-due' '--brain' '.+' >> "\$HOME\/\.ultimate-brain\/logs\/eu\.ultimate-brain\..+\.run-due\.log" 2>&1$/);
  const listed = await schedule(w, ["list"]);
  assert.deepEqual([listed.json.data.schedules, listed.json.warnings[0].code], [[], "SCHEDULE_NOT_MANAGED"]);
});

test("schedule show prints each job's plain words with this brain's values, and every line of My rules", async (context) => {
  const w = await world(context, "darwin");
  const empty = await schedule(w, ["show"]);
  assert.equal(empty.code, 0, JSON.stringify(empty.json));
  assert.deepEqual(empty.json.data.jobs.map((job: any) => [job.job, job.slot]), [["catch-up", "off"], ["weekly-review", "off"]]);
  await schedule(w, ["install", "catch-up", "--model", CLAUDE_MODEL]);
  const agents = join(w.dir, "AGENTS.md");
  await writeFile(agents, `${await readFile(agents, "utf8")}\n- Language: English\n* Never publish client names.\n<!-- a comment that isn't a rule -->\n`);
  const shown = await schedule(w, ["show"]);
  const catchUp = shown.json.data.jobs[0];
  assert.deepEqual(catchUp.slot, { at: ["07:30"], days: null });
  assert.equal(catchUp.when, "every day at 07:30");
  assert.match(catchUp.writes_elsewhere, /now ask/);
  assert.match(catchUp.ceiling, /at most 10 inputs a run/);
  assert.ok(catchUp.write_list.includes("_proposals/"));
  assert.ok(catchUp.write_list.includes("brain.json repos[].commit"));
  assert.match(shown.json.data.jobs[1].ceiling, /Claude Code: 6 USD a run/);
  assert.deepEqual(shown.json.data.rules.slice(-2), ["Language: English", "Never publish client names."]);
  assert.equal(shown.json.data.paused, null);
});

test("pause and resume write settings.schedule.pauses; a pause on keeps one entry; resume ends it; dismiss sets dismissed_to", async (context) => {
  const w = await world(context, "darwin");
  assert.equal((await schedule(w, ["pause"])).json.error.code, "SCHEDULE_NOT_SET");
  await schedule(w, ["install", "catch-up", "--model", CLAUDE_MODEL]);
  assert.equal((await schedule(w, ["pause", "--until", "2026-11-19"])).json.error.code, "USAGE", "before today");
  assert.equal((await schedule(w, ["pause", "--until", "2026-11-31"])).json.error.code, "USAGE");
  const paused = await schedule(w, ["pause", "--until", "2026-11-22"]);
  assert.equal(paused.code, 0, JSON.stringify(paused.json));
  const until = new Date(2026, 10, 23).toISOString().replace(/\.\d{3}Z$/, "Z");
  assert.deepEqual((await settingOf(w)).pauses, [{ since: NOW, until }]);
  assert.deepEqual(paused.json.data.paused, { since: NOW, until });
  await schedule(w, ["pause"], { now: "2026-11-20T10:00:00Z" });
  assert.deepEqual((await settingOf(w)).pauses, [{ since: NOW, until: null }], "while a pause is on, pause sets its until");
  const status = (await cli(w, ["status"], { now: "2026-11-20T11:00:00Z" })).json.data;
  assert.deepEqual(status.schedule.paused, { since: NOW, until: null });
  assert.ok(status.attention.off_by_choice.some((entry: any) => entry.key === "paused" && entry.message === "Scheduled runs: paused by you until you resume them."));
  const resumed = await schedule(w, ["resume"], { now: "2026-11-21T08:00:00Z" });
  assert.deepEqual([resumed.json.data.resumed, (await settingOf(w)).pauses], [true, [{ since: NOW, until: "2026-11-21T08:00:00Z" }]]);
  assert.equal((await schedule(w, ["resume"], { now: "2026-11-21T09:00:00Z" })).json.data.resumed, false);
  const later = await schedule(w, ["pause"], { now: "2026-12-01T08:00:00Z" });
  assert.deepEqual(later.json.data.pauses, [{ since: "2026-12-01T08:00:00Z", until: null }], "a pause ended more than 7 days ago is dropped");

  const dismissed = await schedule(w, ["dismiss", "catch-up"]);
  assert.deepEqual(dismissed.json.data, { job: "catch-up", dismissed_to: NOW });
  assert.equal((await runLogOf(w, "catch-up")).dismissed_to, NOW);
  assert.equal((await schedule(w, ["dismiss", "nightly"])).json.error.code, "USAGE");
});

test("token set needs a terminal and a Claude Code schedule; it saves through the store and writes only the name; token remove and remove --here delete it", async (context) => {
  const w = await world(context, "darwin");
  const memory = memoryStore();
  assert.equal((await schedule(w, ["token", "set"], { secureStore: memory.store, terminal: true })).json.error.code, "SCHEDULE_NOT_SET");
  await schedule(w, ["install", "catch-up", "--model", CLAUDE_MODEL]);
  const before = await readFile(join(w.dir, "brain.json"), "utf8");
  const noTerminal = await schedule(w, ["token", "set"], { secureStore: memory.store, terminal: false });
  assert.deepEqual([noTerminal.code, noTerminal.json.error.code], [2, "NOT_A_TERMINAL"]);
  assert.equal(await readFile(join(w.dir, "brain.json"), "utf8"), before, "nothing written");
  assert.equal(memory.calls.length, 0);

  const unavailable = await schedule(w, ["token", "set"], { secureStore: memoryStore({ available: false }).store, terminal: true });
  assert.equal(unavailable.json.error.code, "SECRET_STORE_UNAVAILABLE");
  const failed = await schedule(w, ["token", "set"], { secureStore: memoryStore({ failPrompt: true }).store, terminal: true });
  assert.equal(failed.json.error.code, "SECRET_STORE_UNAVAILABLE");

  const saved = await schedule(w, ["token", "set"], { secureStore: memory.store, terminal: true });
  assert.equal(saved.code, 0, JSON.stringify(saved.json));
  assert.deepEqual([saved.json.data.name, saved.json.data.state, saved.json.data.setting.token], ["claude-token", "saved", "claude-token"]);
  assert.equal(JSON.stringify(saved.json).includes("token-value-from-the-terminal"), false, "the value is never in the output");
  assert.equal((await readFile(join(w.dir, "brain.json"), "utf8")).includes("token-value"), false);
  const item = `eu.ultimate-brain.claude-token/${brainLabel(w.dir)}`;
  assert.deepEqual([...memory.calls], [`prompt ${item}`]);
  const status = (await cli(w, ["status"], { secureStore: memory.store })).json.data.schedule;
  assert.deepEqual(status.token, { name: "claude-token", state: "saved" });
  assert.equal(memory.calls.includes(`read ${item}`), false, "status checks presence, never the value");

  const refusing = memoryStore({ refuse: true });
  refusing.items.set(item, "kept");
  const refused = await schedule(w, ["token", "remove"], { secureStore: refusing.store });
  assert.deepEqual([refused.code, refused.json.error.code], [3, "SECRET_STORE_UNAVAILABLE"]);
  assert.equal((await settingOf(w)).token, "claude-token", "the setting never says the token is gone while it is stored");

  const removed = await schedule(w, ["token", "remove"], { secureStore: memory.store });
  assert.deepEqual(removed.json.data, { name: "claude-token", removed: true });
  assert.equal((await settingOf(w)).token, undefined);
  assert.deepEqual((await schedule(w, ["token", "remove"], { secureStore: memory.store })).json.data, { name: "claude-token", removed: false });

  await schedule(w, ["token", "set"], { secureStore: memory.store, terminal: true });
  const here = await schedule(w, ["remove", "--here"], { secureStore: memory.store });
  assert.equal(here.json.data.token_removed, true);
  assert.equal((await settingOf(w)).token, "claude-token", "remove --here keeps the setting: other computers may hold theirs");
  await schedule(w, ["install"]);
  const refusedHere = await schedule(w, ["remove", "--here"], { secureStore: refusing.store });
  assert.deepEqual([refusedHere.code, refusedHere.json.data.token_removed, refusedHere.json.data.removed.length], [0, "refused", 1]);

  await schedule(w, ["install", "catch-up", "--agent", "codex", "--model", CODEX_MODEL]);
  const codex = await world(context, "darwin", { git: true });
  await schedule(codex, ["install", "catch-up", "--agent", "codex", "--model", CODEX_MODEL]);
  assert.equal((await schedule(codex, ["token", "set"], { secureStore: memory.store, terminal: true })).json.error.code, "USAGE");
});

const GOOD = `sk-ant-oat01-${"Synthetic_1-".repeat(8)}AA`;
const EARLIER = `sk-ant-oat01-${"Earlier_2-".repeat(8)}AA`;
const REFUSED = [
  ["", "empty"],
  ["   ", "empty"],
  [`export CLAUDE_CODE_OAUTH_TOKEN=${GOOD}`, "characters"],
  [`CLAUDE_CODE_OAUTH_TOKEN=${GOOD}`, "characters"],
  [`${GOOD.slice(0, 50)} ${GOOD.slice(50)}`, "characters"],
  ["correct horse battery staple and some more words", "characters"],
  ["Summer2026", "too-short"],
  [`sk-ant-api03-${"Synthetic_1-".repeat(8)}AA`, "api-key"],
  [`sk-ant-admin01-${"Synthetic_1-".repeat(8)}AA`, "api-key"],
  [`sk-proj-${"Synthetic_1-".repeat(8)}`, "api-key"],
] as const;
const NEW_PREFIXES = [`sk-ant-oat02-${"x".repeat(90)}`, `claude_${"y".repeat(60)}`, `${"Zz9".repeat(20)}==`];

type Fault = "prompt" | "read-checked" | "write" | "remove-checked";

function fakeSecurity(pasted: string, faults: readonly Fault[] = []) {
  const items = new Map<string, string>();
  const said: string[] = [];
  const events: string[] = [];
  const argv: string[] = [];
  const of = (args: readonly string[]) => `${args[args.indexOf("-s") + 1]}/${args[args.indexOf("-a") + 1]}`;
  const printed = (value: string) => /^[\x20-\x7e]*$/.test(value) ? value : Buffer.from(value, "utf8").toString("hex");
  const process: StoreProcess = {
    say(text) { events.push("say"); said.push(text); },
    async interactive(file, args) {
      events.push("prompt");
      argv.push(file, ...args);
      assert.equal(args.at(-1), "-w", "security asks for the value itself");
      if (faults.includes("prompt")) return 1;
      items.set(of(args), pasted);
      return 0;
    },
    async run(file, args, options) {
      argv.push(file, ...args);
      if (args[0] === "-i") {
        const words = [...options!.input!.matchAll(/"([^"]*)"/g)].map((match) => match[1]!);
        assert.equal(options!.input!.split("\n").length, 2, "one command");
        if (faults.includes("write")) return { code: 45, stdout: "", stderr: "refused" };
        items.set(of(words), words.at(-1)!);
        return { code: 0, stdout: "", stderr: "" };
      }
      const name = of(args);
      const checked = name.includes(".new/");
      if (!items.has(name)) return { code: 44, stdout: "", stderr: "not found" };
      if (args[0] === "delete-generic-password") {
        if (checked && faults.includes("remove-checked")) return { code: 51, stdout: "", stderr: "User interaction is not allowed." };
        items.delete(name);
        return { code: 0, stdout: "", stderr: "" };
      }
      if (checked && faults.includes("read-checked")) return { code: 51, stdout: "", stderr: "User interaction is not allowed." };
      return { code: 0, stdout: args.at(-1) === "-w" ? `${printed(items.get(name)!)}\n` : "", stderr: "" };
    },
  };
  return { store: keychain(process), items, said, events, argv };
}

async function scheduled(context: TestContext, platform: "darwin" | "win32" = "darwin") {
  const w = await world(context, platform);
  const scheduler = platform === "win32" ? { scheduler: fakeScheduler().process } : {};
  assert.equal((await schedule(w, ["install", "catch-up", "--model", CLAUDE_MODEL], scheduler)).code, 0);
  const brain = () => readFile(join(w.dir, "brain.json"), "utf8");
  const inUse = `eu.ultimate-brain.claude-token/${brainLabel(w.dir)}`;
  const set = (store: SecureStore) => schedule(w, ["token", "set"], { secureStore: store, terminal: true });
  return { w, brain, inUse, set, checked: inUse.replace("/", ".new/") };
}

test("on macOS token set says what to paste before the system asks, and says saved only once the Keychain holds the checked token", async (context) => {
  const { inUse, set, w } = await scheduled(context);
  for (const pasted of [GOOD, `  ${GOOD} `, ...NEW_PREFIXES]) {
    const security = fakeSecurity(pasted);
    security.items.set(inUse, EARLIER);
    const saved = await set(security.store);
    assert.equal(saved.code, 0, saved.json.error?.code);
    assert.equal(saved.json.data.state, "saved");
    assert.ok([...security.items].length === 1 && security.items.get(inUse) === pasted.trim(), "the item in use holds the token, and the one being checked is gone");
    assert.deepEqual(security.events, ["say", "prompt"]);
    const text = security.said.join("");
    for (const words of ["the token that claude setup-token printed", "not your computer's password", "twice and calls it a password", "password data for new item", "retype password for new item", "Nothing shows while you paste"]) assert.ok(text.includes(words), words);
    assert.ok(!security.argv.some((arg) => arg.includes(pasted.trim())), "the value is no argument of a process");
    assert.ok(!JSON.stringify(saved.json).includes(pasted.trim()), "nor in the output");
  }
  assert.equal((await settingOf(w)).token, "claude-token");
});

test("on macOS what isn't a sign-in token is refused, never shown, and leaves the earlier sign-in and brain.json as they were", async (context) => {
  const { brain, inUse, set } = await scheduled(context);
  const before = await brain();
  const accented = ["contraseña-de-mi-ordenador-y-algo-más-larga", "characters"] as const;
  for (const [pasted, reason] of [...REFUSED, accented]) {
    for (const earlier of [EARLIER, null]) {
      const security = fakeSecurity(pasted);
      if (earlier !== null) security.items.set(inUse, earlier);
      const refused = await set(security.store);
      assert.deepEqual([refused.code, refused.json.error.code, refused.json.error.details], [4, "INPUT_INVALID", { reason }]);
      assert.match(refused.json.error.message, /^That isn't a Claude Code sign-in token: .*Nothing was saved, and a sign-in you saved before is still the one in use/);
      assert.ok(security.items.size === (earlier === null ? 0 : 1) && (security.items.get(inUse) ?? null) === earlier, "the earlier sign-in stays and nothing else is left");
      assert.ok(pasted.trim() === "" || !JSON.stringify([refused.json, security.argv, security.said]).includes(pasted.trim()), "the value is shown nowhere");
      assert.equal(await brain(), before);
    }
  }
});

test("on macOS a failed prompt, an unreadable value and an unconfirmed write are each reported, and the copy being checked is deleted or named", async (context) => {
  const { w, brain, inUse, checked, set } = await scheduled(context);
  const before = await brain();
  const ended = async (fault: Fault[], message: RegExp) => {
    const security = fakeSecurity(GOOD, fault);
    security.items.set(inUse, EARLIER);
    const failed = await set(security.store);
    assert.deepEqual([failed.code, failed.json.error.code], [3, "SECRET_STORE_UNAVAILABLE"]);
    assert.match(failed.json.error.message, message);
    assert.ok(!JSON.stringify(failed.json).includes(GOOD));
    assert.ok(security.items.get(inUse) === EARLIER);
    assert.equal(await brain(), before);
    return security;
  };
  const kept = /^The token wasn't saved: .*A sign-in you saved before is still the one in use$/;
  assert.equal((await ended(["prompt"], kept)).items.has(checked), false);
  assert.equal((await ended(["read-checked"], kept)).items.has(checked), false);
  assert.equal((await ended(["write"], /^The Keychain didn't confirm the new sign-in, so it isn't known which one is in use/)).items.has(checked), false);
  await ended(["write", "remove-checked"], /isn't known which one is in use.*may still be in the Keychain, as eu\.ultimate-brain\.claude-token\.new/);

  const left = fakeSecurity(GOOD, ["remove-checked"]);
  const saved = await set(left.store);
  assert.deepEqual([saved.code, saved.json.warnings.map((warning: any) => warning.code)], [0, ["SIGN_IN_COPY_LEFT"]]);
  const refused = await schedule(w, ["token", "remove"], { secureStore: left.store });
  assert.equal(refused.json.error.code, "SECRET_STORE_UNAVAILABLE");
  const later = fakeSecurity(GOOD);
  later.items.set(checked, GOOD).set(inUse, GOOD);
  assert.deepEqual((await schedule(w, ["token", "remove"], { secureStore: later.store })).json.data, { name: "claude-token", removed: true });
  assert.equal(later.items.size, 0, "token remove deletes a copy a stopped token set left");
});

test("on Windows token set says what to paste in its own prompt's words, and its script refuses the same values before it writes", async (context) => {
  const { brain, set, w } = await scheduled(context, "win32");
  const before = await brain();
  const events: string[] = [];
  const said: string[] = [];
  const windows = (code: number) => credentialManager({ SystemRoot: "C:\\Windows" }, {
    say(text) { events.push("say"); said.push(text); },
    async interactive() { events.push("prompt"); return code; },
    async run() { return { code: 1, stdout: "", stderr: "" }; },
  });
  const script = windowsScripts(tokenItem(w.dir)).prompt;
  const checks = [...script.matchAll(/^if \(\$plain -cmatch '(.*)'\) \{ exit (\d+) \}$/gm)];
  assert.ok(checks.length > 0 && checks.every((check) => check.index < script.indexOf("[UbCred]::Write(")), "checked before it is written");
  for (const [pasted, reason] of REFUSED) {
    const first = checks.find((check) => new RegExp(check[1]!).test(pasted.trim()))!;
    const refused = await set(windows(Number(first[2])));
    assert.deepEqual([refused.code, refused.json.error.code, refused.json.error.details], [4, "INPUT_INVALID", { reason }]);
    assert.equal(await brain(), before);
  }
  const failed = await set(windows(1));
  assert.equal(failed.json.error.code, "SECRET_STORE_UNAVAILABLE");
  assert.match(failed.json.error.message, /^The token wasn't saved: .*still the one in use$/);
  assert.equal(await brain(), before);
  assert.equal((await set(windows(0))).json.data.state, "saved");
  assert.deepEqual(events.slice(0, 2), ["say", "prompt"]);
  for (const words of ["the token that claude setup-token printed", "not your computer's password", "once", "Paste the token from claude setup-token", "Only asterisks show while you paste"]) assert.ok(said[0]!.includes(words), words);
});

test("PowerShell reads the list of refused values as Node does", { skip: process.platform !== "win32" }, async () => {
  const checks = windowsScripts(tokenItem("C:\\brain")).prompt.split("\n").filter((line) => line.startsWith("if ($plain -cmatch "));
  for (const value of [...REFUSED.map(([pasted]) => pasted.trim()), "abcdef0123".repeat(6), GOOD, ...NEW_PREFIXES]) {
    const script = [`$plain = '${value}'`, ...checks, "exit 0"].join("\n");
    const code = await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")]).then(() => 0, (error: { code: number }) => error.code);
    assert.equal(code === 0, tokenProblem(value) === null, `exit ${code}`);
  }
});
