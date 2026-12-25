import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { OUTCOME_IN_ENGLISH } from "../src/commands/run-due.ts";
import { ONE_COMMAND_A_CALL, type AgentProcess, type AgentSpawn } from "../src/lib/agent-start.ts";
import type { SchedulerProcess } from "../src/lib/command.ts";
import { readLedgers, writeLedgers, type Ledger } from "../src/lib/inputs-ledger.ts";
import { runChangesLines, type RunChanges } from "../src/lib/run-changes.ts";
import { SAYS_CHARS, type RunLog } from "../src/lib/run-log.ts";
import { retryOf } from "../src/lib/run-retry.ts";
import { CHECKS_IN_ENGLISH, readResult, TEST_PROMPT, testLines, writeResult } from "../src/lib/schedule-test.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { inLanguage, LANGUAGES, type Language } from "../src/text/language.ts";
import * as said from "../src/text/schedule.ts";
import { attentionTexts } from "../src/text/status.ts";
import { PHRASES } from "../src/text/words.ts";
import { brain, fixtureCopy, testPackageRoot } from "./helpers.ts";

const exec = promisify(execFile);
const ROOT = join(import.meta.dirname, "..");
const CHECK: string = "../scripts/language-check.mjs";
const { hardcoded, usesCatalog } = await import(CHECK) as { hardcoded: () => Promise<Array<{ path: string }>>; usesCatalog: (source: string) => boolean };

const FILES = [
  ...["schedule", "run-due"].map((name) => `src/commands/${name}.ts`),
  ...["run-changes", "schedule-test", "job-table", "schedule-status", "run-retry", "inputs-log"].map((name) => `src/lib/${name}.ts`),
];
const READS_WORDS_ONLY = "src/lib/run-retry.ts";
const FOR_THE_AGENT = "src/commands/run-reply.ts";
const SPANISH = /[áéíóúñ¿¡«»]/i;
const MODEL = "claude-sonnet-5-5";
const ENGLISH_GONE = ["The agent couldn't sign in."];
const HOST = "this-host";
const at = (day: number, hour: number, minute: number) => new Date(2026, 10, day, hour, minute).toISOString().replace(/\.\d{3}Z$/, "Z");
const BOUND = at(20, 12, 0);
const SLOT = at(21, 7, 30);

type Json = Record<string, any>;
type Platform = "darwin" | "win32" | "linux";
interface World { dir: string; home: string; env: NodeJS.ProcessEnv }
interface Extra { now?: string; agent?: AgentProcess; scheduler?: SchedulerProcess; env?: NodeJS.ProcessEnv; plain?: boolean; terminal?: boolean; store?: SecureStore }

const git = (dir: string, ...args: string[]) => exec("git", args, { cwd: dir });
const other = (language: Language): Language => (language === "en" ? "es" : "en");

async function speak(dir: string, language: Language): Promise<void> {
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8")) as Json;
  await writeFile(path, `${JSON.stringify({ ...config, settings: { ...config.settings, language } }, null, 2)}\n`);
  await git(dir, "commit", "-q", "-am", language).catch(() => undefined);
}

async function world(context: TestContext, language: Language, platform: Platform = "darwin", folder = "Cerebro de Íñigo"): Promise<World> {
  const home = await realpath(await mkdtemp(join(tmpdir(), "text-schedule-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const dir = join(home, folder);
  await rename(await fixtureCopy(context), dir);
  const bin = join(home, "bin");
  await mkdir(bin);
  for (const name of platform === "win32" ? ["claude.exe", "codex.exe", "brain.cmd"] : ["claude", "codex", "brain"]) {
    await writeFile(join(bin, name), "#!/bin/sh\n");
    await chmod(join(bin, name), 0o755);
  }
  await git(dir, "init", "-q");
  for (const [key, value] of [["user.name", "Test"], ["user.email", "test@example.invalid"], ["commit.gpgsign", "false"]]) await git(dir, "config", key!, value!);
  await git(dir, "add", "-A");
  await git(dir, "commit", "-q", "-m", "start");
  await speak(dir, language);
  const env: NodeJS.ProcessEnv = { PATH: bin, UB_SCHEDULE_PLATFORM: platform, USERDOMAIN: "WORKPC", USERNAME: "sam", LOCALAPPDATA: join(home, "AppData", "Local") };
  if (platform === "darwin") env.UB_LAUNCH_AGENTS_DIR = join(home, "LaunchAgents");
  if (platform === "win32") env.UB_WINDOWS_TASKS_DIR = join(home, "tasks");
  return { dir, home, env };
}

const emptyStore: SecureStore = {
  available: true,
  async prompt() { return { problem: "api-key", copyLeft: null }; },
  async read() { return null; },
  async presence() { return "missing"; },
  async remove() { return { removed: false, message: "" }; },
};

async function cli(w: World, args: string[], extra: Extra = {}): Promise<{ code: number; out: string; json: Json }> {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const write = (value: unknown) => out.push(String(value));
  const code = await runCli([...args, "--brain", w.dir, "--now", extra.now ?? BOUND, ...(extra.plain === true ? [] : ["--json"])], {
    io: { stdout: { write }, stderr: { write: extra.plain === true ? write : () => undefined } },
    env: extra.env ?? w.env, homeDirectory: w.home, hostname: HOST, secureStore: extra.store ?? emptyStore,
    ...(extra.agent === undefined ? {} : { agentProcess: extra.agent }),
    ...(extra.scheduler === undefined ? {} : { scheduler: extra.scheduler }),
    ...(extra.terminal === undefined ? {} : { terminal: extra.terminal }),
  });
  return { code, out: out.join(""), json: extra.plain === true ? {} : JSON.parse(out.join("")) };
}

async function scheduled(w: World, ...args: string[]): Promise<Json> {
  const done = await cli(w, ["schedule", "install", "catch-up", "--model", MODEL, ...args]);
  assert.equal(done.code, 0, done.out);
  await git(w.dir, "add", "-A");
  await git(w.dir, "commit", "-q", "-m", "schedule");
  return done.json;
}

function agentThat(stdout: string, effect?: (spawn: AgentSpawn) => Promise<void>) {
  const calls: AgentSpawn[] = [];
  const process: AgentProcess = {
    async run(spawn) {
      calls.push(spawn);
      await effect?.(spawn);
      return { code: 0, stdout, stderr: "", timedOut: false };
    },
  };
  return { process, calls };
}

type Leaf = { name: string; en: unknown; es: unknown };
const leavesOf = (name: string, en: unknown, es: unknown): Leaf[] => (typeof en === "object" && en !== null
  ? Object.keys(en).flatMap((key) => leavesOf(`${name}.${key}`, (en as Json)[key], (es as Json)[key]))
  : [{ name, en, es }]);
const LEAVES = Object.entries(said).flatMap(([name, catalog]) => leavesOf(name, catalog.all.en, catalog.all.es));

test("the files of this area hold no text of their own and no Spanish, and what is for the agent alone uses no catalog", async () => {
  assert.deepEqual((await hardcoded()).filter(({ path }) => FILES.includes(path)), []);
  for (const path of [...FILES, "spec/cli/schedule.md", "spec/cli/run-due.md"]) {
    const text = await readFile(join(ROOT, path), "utf8");
    if (path.endsWith(".ts")) assert.equal(usesCatalog(text), path !== READS_WORDS_ONLY, path);
    assert.doesNotMatch(text, SPANISH, path);
  }
  assert.ok(!usesCatalog(await readFile(join(ROOT, FOR_THE_AGENT), "utf8")));
});

test("each Spanish text keeps the commands, settings and paths of the English one, its placeholders and its line end", () => {
  const KEPT = /brain (?:schedule (?:token set|token remove|sign-in|remove [a-z-]+)|cleanup undo)|claude setup-token|codex exec|crontab -[el]|npm install -g ultimate-brain|launchctl bootstrap|Register-ScheduledTask|--max-budget-usd|settings\.[a-z.]+|My rules|\{\w+\}|(?:~\/)?[\w.]+\/[\w./]*|\w+\.(?:json|md)|repos\[\]\.commit|USD|complete=no/g;
  const found = (text: string) => [...new Set((text.match(KEPT) ?? []).map((part) => part.replace(/\.$/, "")))].sort();
  for (const { name, en, es } of LEAVES) {
    if (typeof en === "function") { assert.equal((es as Function).length, en.length, name); continue; }
    const [english, spanish] = [String(en), String(es)];
    assert.deepEqual(found(spanish), found(english), name);
    assert.equal(spanish.endsWith("\n"), english.endsWith("\n"), name);
  }
  const every = JSON.stringify(LEAVES.map(({ es }) => (typeof es === "function" ? String(es) : es)));
  assert.doesNotMatch(every, /\b(?:usted|ustedes|vosotros|vos|ordenador|computadora|fichero|informe|minuta|respaldo|su cerebro|su agente)\b/i);
  assert.ok(said.runDueTexts.all.es.codex_needs_token.length <= SAYS_CHARS);
  for (const why of Object.values(said.scheduleTestTexts.all.es.why)) assert.ok(why.length <= SAYS_CHARS, why);
});

test("the entry on macOS, on Windows and elsewhere is the same in both languages, and a brain's folder keeps its accents", async (context) => {
  const w = await world(context, "en");
  for (const platform of ["darwin", "win32", "linux"] as const) {
    const bin = join(w.home, `bin-${platform}`);
    await mkdir(bin);
    for (const name of platform === "win32" ? ["claude.exe", "brain.cmd"] : ["claude", "brain"]) { await writeFile(join(bin, name), "#!/bin/sh\n"); await chmod(join(bin, name), 0o755); }
    const made: string[] = [];
    for (const language of LANGUAGES) {
      await speak(w.dir, language);
      const scripts: string[] = [];
      const scheduler: SchedulerProcess = { async launchctl(args) { scripts.push(args.join(" ")); }, async powershell(script) { scripts.push(script); return script.includes("Register-ScheduledTask") ? "created" : ""; } };
      const env = { PATH: bin, UB_SCHEDULE_PLATFORM: platform, USERDOMAIN: "WORKPC", USERNAME: "sam", LOCALAPPDATA: join(w.home, "AppData", "Local") };
      const done = await cli(w, ["schedule", "install", "catch-up", "--model", MODEL], { env, scheduler });
      assert.equal(done.code, 0, done.out);
      const { path, cron, label, command } = done.json.data;
      const entry = path === null ? cron.join("\n") : await readFile(path, "utf8");
      assert.ok(entry.includes("Cerebro de Íñigo"), `${platform} ${language}`);
      made.push(JSON.stringify([label, command, entry, scripts]));
      if (path !== null) await rm(path);
      await rm(join(w.dir, "_runs"), { recursive: true, force: true });
    }
    assert.equal(made[1], made[0], platform);
  }
});

test("what run-due prints leaves the program whole, accents included", async (context) => {
  const w = await world(context, "es");
  const { stdout, code } = await brain(["run-due", "--brain", w.dir, "--now", BOUND]);
  assert.deepEqual([code, stdout], [0, "Aquí no hay nada programado.\n"]);
});

const LINE = ["log", "catch-up", "-", "mode=unattended", "inputs=0", "left=0", "skipped=0", "failed=1", "report=no", "notes_read=0", "seconds=40"];
async function keepLedger(dir: string, places: Ledger["places"]): Promise<void> {
  const started = JSON.parse(await readFile(join(dir, "_runs", "catch-up.json"), "utf8")).runs.at(-1).started;
  await writeLedgers(dir, await readLedgers(dir), [{ id: "led-7k2m9q4x", mode: "unattended", only: null, slot: SLOT, attempts: [started], touched: started, snapshot: null, places, inputs: {}, steps_failed: [], finished: null, logged: false, counts: null }]);
}

test("a run that couldn't reach Notion is tried once more, and one whose sign-in ended isn't, whichever language ran it and whichever is set when the next firing reads it", async (context) => {
  for (const [ranIn, reason, retried] of [["es", "unreachable", true], ["en", "unreachable", true], ["es", "login", false], ["en", "login", false]] as const) {
    const w = await world(context, ranIn);
    await scheduled(w);
    const agent = agentThat("Run outcome: complete. Notion.", async ({ cwd, env }) => {
      await keepLedger(cwd, { notion: { state: "failed", reason } });
      assert.equal((await cli(w, LINE, { now: at(21, 7, 50), env })).code, 0);
    });
    await cli(w, ["run-due"], { now: at(21, 8, 0), agent: agent.process });
    const [month] = (await readdir(join(w.dir, "log"))).filter((name) => name.startsWith("2026-11"));
    assert.match(await readFile(join(w.dir, "log", month!), "utf8"), new RegExp(`failures="?Notion ${reason}"?`), "the log is English");
    await git(w.dir, "add", "-A");
    await speak(w.dir, other(ranIn));
    const later = await cli(w, ["run-due"], { now: at(21, 9, 15), agent: agentThat("Run outcome: complete. Done.").process });
    assert.equal(later.json.data.done, retried ? "ran" : "nothing-due", `${ranIn} ${reason}: ${later.out}`);
    if (retried) assert.equal(later.json.data.run.retry, true);
  }
});

test("the retry reads a failure an agent logged in either language: unreachable earns it, a login stops it, a read that failed earns none", async (context) => {
  const w = await world(context, "en");
  const log = (outcome: "complete" | "failed", reason?: string): RunLog => ({ version: 1, job: "weekly-review", bound: null, dismissed_to: null, runs: [{ id: "run-7k2m9q4x", slot: SLOT, started: SLOT, ended: at(21, 7, 50), outcome, ...(reason === undefined ? {} : { reason }) }] });
  const cases: Array<[string, boolean]> = [
    ["Notion unreachable", true], ["no se pudo conectar con Notion", true], ["drop folder; No se pudo conectar con Notion", true],
    ["Notion login", false], ["inicio de sesión en Notion", false], ["Inicio de sesion en Notion; Notion unreachable", false],
    ["Notion read", false], ["Notion read; drop folder", false], ["", false],
  ];
  for (const language of LANGUAGES) for (const [failures, earns] of cases) {
    const got = await inLanguage(language, () => retryOf(w.dir, log("complete"), [{ pairs: { slot: SLOT, failures } }], new Date(at(21, 9, 0))));
    assert.equal(got !== null, earns, `${language}: ${failures}`);
  }
  for (const failures of ["Notion login", "inicio de sesión en Notion"]) assert.equal(await retryOf(w.dir, log("failed", "timeout"), [{ pairs: { slot: SLOT, failures } }], new Date(at(21, 9, 0))), null, failures);
});

test("a Spanish brain's agent is told which words the program reads in English; an English brain's prompts stay as they were", async (context) => {
  const w = await world(context, "en");
  await scheduled(w);
  const prompts: Record<string, string[]> = {};
  for (const [index, language] of LANGUAGES.entries()) {
    await speak(w.dir, language);
    const agent = agentThat("Check tools: passed. Todo respondió.\nCheck notion: failed. La búsqueda falló.\nCheck backup: passed. Bien.\nRun outcome: waiting. ¿Qué proyecto es?\n");
    const tested = await cli(w, ["schedule", "test"], { agent: agent.process });
    assert.equal(tested.json.data.checks.notion.result, "failed");
    const ran = await cli(w, ["run-due"], { now: at(21 + index, 8, 0), agent: agent.process });
    assert.deepEqual([ran.json.data.run.outcome, ran.json.data.run.says], ["waiting", "¿Qué proyecto es?"]);
    prompts[language] = agent.calls.map(({ command }) => command[2]!);
  }
  assert.equal(prompts.en![0], `${TEST_PROMPT} ${ONE_COMMAND_A_CALL}`);
  assert.equal(prompts.es![0], `${TEST_PROMPT} ${CHECKS_IN_ENGLISH} ${ONE_COMMAND_A_CALL}`);
  assert.ok(!prompts.en![1]!.includes(OUTCOME_IN_ENGLISH));
  assert.ok(prompts.es![1]!.startsWith("catch up unattended. ") && prompts.es![1]!.endsWith(` ${OUTCOME_IN_ENGLISH} ${ONE_COMMAND_A_CALL}`));
  for (const text of [CHECKS_IN_ENGLISH, OUTCOME_IN_ENGLISH]) assert.match(text, /^[\x20-\x7e]+$/);
  for (const text of [CHECKS_IN_ENGLISH, OUTCOME_IN_ENGLISH]) assert.doesNotMatch(text, /["%|<>&^]/, "safe on a Windows command line");
});

test("a refused sign-in names the same step in status and in the schedule's test, in the language set when it is read (CC-719, #860)", async (context) => {
  for (const [agentName, model, answer, key] of [
    ["claude", MODEL, { stdout: "Failed to authenticate. API Error: 401 OAuth access token is invalid.\n", stderr: "" }, "claude_sign_in"],
    ["codex", "gpt-5.2-codex", { stdout: "", stderr: "ERROR: Your access token could not be refreshed. Please log out and sign in again.\n" }, "codex_sign_in"],
  ] as const) for (const language of LANGUAGES) {
    const w = await world(context, language);
    w.env.UB_TEST_NOTION_API = "http://127.0.0.1:9/v1";
    await scheduled(w, "--agent", agentName, "--model", model);
    const agent: AgentProcess = { run: async () => ({ code: 1, timedOut: false, ...answer }) };
    const step = attentionTexts.all[language][key];
    const tested = await cli(w, ["schedule", "test"], { agent, plain: true });
    assert.ok(!tested.out.includes(ENGLISH_GONE[0]!));
    assert.ok(tested.out.includes(`${said.scheduleTestTexts.all[language].labels["sign-in"]}: no. ${step}`), tested.out);
    const run = (await cli(w, ["run-due"], { now: at(21, 8, 0), agent })).json.data.run;
    assert.deepEqual([run.outcome, run.reason], ["failed", "sign-in"]);
    assert.equal((await cli(w, ["run-due"], { now: at(21, 9, 15), agent })).json.data.done, "nothing-due", "never tried again on its own");
    const { warnings } = (await cli(w, ["status"], { now: at(21, 9, 20) })).json.data.attention;
    assert.equal(warnings.find((warning: Json) => warning.key === "agent-sign-in").message, step);
    await writeResult(w.home, w.dir, (await cli(w, ["schedule", "test"], { agent })).json.data);
    const read = await inLanguage(other(language), () => readResult(w.home, w.dir));
    assert.equal(read!.checks["sign-in"].says, attentionTexts.all[other(language)][key]);
  }
});

test("each agent a Spanish brain schedules receives the sentence that keeps the program's words in English, and an English brain's doesn't", async (context) => {
  const w = await world(context, "en");
  const env: NodeJS.ProcessEnv = { ...w.env, UB_TEST_NOTION_API: "http://127.0.0.1:9/v1" };
  let day = 21;
  for (const [name, model] of [["claude", MODEL], ["codex", "gpt-5.2-codex"]] as const) {
    await scheduled(w, "--agent", name, "--model", model);
    for (const language of LANGUAGES) {
      await speak(w.dir, language);
      const agent = agentThat("Run outcome: complete. Listo.");
      assert.equal((await cli(w, ["run-due"], { now: at(day++, 8, 0), env, agent: agent.process })).json.data.done, "ran");
      const [spawn] = agent.calls;
      assert.match(spawn!.command[0]!, new RegExp(`${name}$`));
      const prompt = spawn!.command.find((part) => part.includes("catch up unattended"));
      assert.ok(prompt, name);
      assert.equal(prompt.includes(OUTCOME_IN_ENGLISH), language === "es", `${name} in ${language}`);
    }
  }
});

test("a Codex run that needs the token, and a test that says so, are said in the language set when they are read", async (context) => {
  for (const ranIn of LANGUAGES) {
    const w = await world(context, ranIn);
    await scheduled(w, "--agent", "codex", "--model", "gpt-5.2-codex");
    const env: NodeJS.ProcessEnv = { ...w.env, UB_TEST_NOTION_API: "" };
    const ran = (await cli(w, ["run-due"], { now: at(21, 8, 0), env })).json.data.run;
    assert.deepEqual([ran.reason, ran.says], ["notion-token", said.runDueTexts.all[ranIn].codex_needs_token]);
    const agent = agentThat("Check tools: passed. Ok.\nCheck notion: passed. Ok.\nCheck backup: passed. Ok.\n");
    const scheduler: SchedulerProcess = { async launchctl(args) { if (args[0] === "kickstart") await cli(w, ["run-due"], { now: at(21, 8, 5), env: real, agent: agent.process, scheduler }); }, async powershell() { return ""; } };
    const { UB_LAUNCH_AGENTS_DIR: _emulated, ...real } = env;
    assert.equal((await cli(w, ["schedule", "install"], { env: real, scheduler })).code, 0);
    assert.equal((await cli(w, ["schedule", "test"], { now: at(21, 8, 5), env: real, scheduler })).json.data.checks.notion.says, said.scheduleTestTexts.all[ranIn].why["notion-token"]);

    const now = other(ranIn);
    await speak(w.dir, now);
    const status = (await cli(w, ["status"], { now: at(21, 8, 10), env })).json.data;
    assert.equal(status.schedule.jobs["catch-up"].last.says, said.runDueTexts.all[now].codex_needs_token);
    const again = (await cli(w, ["schedule", "test", "--result"], { env: real })).json.data;
    assert.equal(again.checks.notion.says, said.scheduleTestTexts.all[now].why["notion-token"]);
    assert.ok(inLanguage(now, () => testLines(again)).join("\n").includes(said.scheduleTestTexts.all[now].why["notion-token"]));
  }
});

test("scheduling answers in Spanish: install, list, show, pause, resume, skip, remove and the errors", async (context) => {
  const w = await world(context, "es");
  const say = async (args: string[], extra: Extra = {}) => (await cli(w, ["schedule", ...args], { ...extra, plain: true })).out;
  assert.match(await say(["install"]), /El horario aún no está en el cerebro: di «programa mi cerebro» para elegir las horas\./);
  assert.match(await say(["install", "catch-up", "--model", MODEL, "--at", "07:30,13:00"]), /^Programado: Ponte al día, a las 07:30 y 13:00\n/);
  assert.match(await say(["install", "weekly-review", "--at", "01:15", "--days", "mon,wed,sat", "--dry-run"]), /^Se programaría: la revisión semanal, los lunes, miércoles y sábados a la 01:15\n/);
  assert.equal(await say(["list"]), "run-due cada 15 minutos (claude)\n");
  const shown = await say(["show"]);
  assert.match(shown, /^Ponte al día: todos los días a las 07:30 y 13:00\n {2}Lee: las filas de Notion que marcaste como Listo, /);
  assert.match(shown, /\n {2}Límite de gasto: ninguno \(Claude Code puede tener uno: --max-budget-usd\); como máximo, 10 entradas por ejecución\n/);
  assert.match(shown, /\nRevisión semanal: sin programar\n/);
  assert.match(shown, /\(ahora ask\)/);
  assert.doesNotMatch(shown, /\{\w+\}/);
  const { jobs } = (await cli(w, ["schedule", "show"])).json.data;
  assert.deepEqual(jobs.map((job: Json) => [job.job, job.slot]), [["catch-up", { at: ["07:30", "13:00"], days: null }], ["weekly-review", "off"]]);
  assert.equal(await say(["pause", "--until", "2026-11-30"]), "Las ejecuciones programadas están en pausa hasta el 2026-11-30.\n");
  assert.equal(await say(["pause"]), "Las ejecuciones programadas están en pausa hasta que las reanudes.\n");
  assert.match(await say(["show"]), /\nEn pausa hasta que reanudes las ejecuciones\.\n$/);
  assert.equal(await say(["resume"]), "Las ejecuciones programadas están activas otra vez.\n");
  assert.equal(await say(["dismiss", "catch-up"]), "Se omiten las ejecuciones pendientes de Ponte al día.\n");
  assert.match(await say(["token", "set"], { terminal: false }), /Ejecuta brain schedule token set en una terminal tuya/);
  assert.match(await say(["token", "set"], { terminal: true }), /Eso no es un token de inicio de sesión de Claude Code: es una clave de API, que es otra cosa\. No se guardó nada; /);
  assert.equal(await say(["token", "remove"]), "No había ningún token guardado en tu equipo.\n");
  assert.equal(await say(["remove", "catch-up"]), "Ponte al día ya no tiene horario; se quitó la entrada del horario.\n");
  assert.equal(await say(["remove", "--here"]), "no hay nada programado en tu equipo\n");
});

test("what schedule show says to stop a job is in the skill that hears it, in both languages, as a stop and never a start", async () => {
  const read = (path: string) => readFile(join(ROOT, "brain", path), "utf8");
  const both = await read("brain-catch-up/references/schedule.md");
  const stops = both.split("\n").find((line) => line.startsWith('- **"Stop the scheduled catch-up"**'))!;
  for (const [job, phrase] of [["catch-up", PHRASES.stop_the_catch_up], ["weekly-review", PHRASES.stop_the_weekly_review]] as const) {
    for (const language of LANGUAGES) {
      assert.ok(said.jobTexts.all[language][job].off.includes(phrase[language]), `${job} ${language}`);
      assert.ok(stops.toLowerCase().includes(phrase[language].toLowerCase()), `${job} ${language}`);
      const skill = (await read(`brain-${job}/SKILL.md`)).split("\n").find((line) => line.includes(phrase[language]));
      assert.match(skill ?? "", /never start .*references\/schedule\.md/, `${job} ${language}`);
    }
  }
  assert.ok(stops.includes("never starts it") && stops.toLowerCase().includes("stop the scheduled catch-up"));
});

const NOTE = { type: "decision", before: null, path: null } as const;
const CHANGES: RunChanges = {
  run: { id: "run-7k2m9q4x", job: "weekly-review", slot: "2026-11-21T06:30:00Z", outcome: "failed", reason: "timeout" }, git: "read", ledger: "found", commits: [],
  notes: [
    { ...NOTE, id: "dec-7k2m9q4x", change: "created", title: "Usar Supabase", shown: "whole", undo: "remove" },
    { ...NOTE, type: "person", id: "per-3h8w2n6c", change: "changed", title: null, shown: "withheld", undo: "cleanup", proposal: "prp-4n8c2w7t" },
  ],
  pages: [{ id: null, type: null, page: "abc", what: "minutes" }], questions: [{ id: "prp-6t2w8c4n", status: "pending" }],
  left: [{ id: "in-1", kind: "file", place: "drop-folder", state: "left", reason: "budget" }], failed_places: ["notion:unreachable"],
};

test("what a run changed is told in Spanish, line by line, and a run that changed nothing says so", () => {
  inLanguage("es", () => {
    assert.deepEqual(runChangesLines(CHANGES), [
      "Ejecución de la revisión semanal para 2026-11-21 06:30 (run-7k2m9q4x): falló (timeout).",
      "Notas cambiadas:", "  - creó la decisión dec-7k2m9q4x «Usar Supabase»", "  - cambió la persona per-3h8w2n6c, con el título oculto",
      "Páginas de Notion escritas:", "  - notas de la reunión en abc",
      "Preguntas que dejó:", "  - propuesta prp-6t2w8c4n: pendiente",
      "Sin procesar:", "  - archivo in-1 de drop-folder: para la próxima vez (budget)", "  - notion:unreachable: no se pudo leer",
      "Para deshacer:", "  - la decisión dec-7k2m9q4x: se puede quitar: lo creó la ejecución", "  - la persona per-3h8w2n6c: brain cleanup undo prp-4n8c2w7t",
      "  - Páginas de Notion: el cerebro no deshace sus cambios; Notion guarda el historial de cada página",
    ]);
    const nothing = { ...CHANGES, notes: [], pages: [], questions: [], left: [], failed_places: [] };
    assert.equal(runChangesLines(nothing).at(-1), "No cambió nada.");
    assert.deepEqual(runChangesLines({ ...nothing, run: null }), ["Aún no hay ninguna ejecución programada registrada en tu equipo."]);
  });
});

test("run-due's line and brain log's warning are Spanish, with the same codes and the same log line", async (context) => {
  const w = await world(context, "es");
  await scheduled(w);
  const agent = agentThat("Run outcome: complete. Hecho.", ({ cwd }) => keepLedger(cwd, { notion: { state: "listed" } }));
  assert.equal((await cli(w, ["run-due"], { now: at(21, 8, 0), agent: agent.process, plain: true })).out, `Ejecución de Ponte al día para ${SLOT}: terminó.\n`);
  assert.equal((await cli(w, ["run-due"], { now: at(21, 8, 15), plain: true })).out, "No toca nada ahora.\n");
  await rm(join(w.dir, "_runs", "inputs.json"));
  const lines: string[] = [];
  for (const language of LANGUAGES) {
    await speak(w.dir, language);
    const { json } = await cli(w, LINE, { now: at(21, 9, 0), env: { ...w.env, UB_RUN_JOB: "catch-up", UB_RUN_SLOT: SLOT } });
    assert.deepEqual(json.warnings, [{ code: "LEDGER_MISSING", message: said.inputsLogTexts.all[language].no_ledger }]);
    lines.push(json.data.line);
  }
  assert.equal(lines[1], lines[0]);
});
