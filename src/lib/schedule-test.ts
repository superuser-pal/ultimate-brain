import { chmod, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { agentCommand, startAgent, type AgentProcess, type AgentResult } from "./agent-start.ts";
import { answerWait } from "./bounded.ts";
import type { OutputWriter } from "./command.ts";
import { FolderUnread, realFolderWithin } from "./drop-folder.ts";
import { isRecord } from "./input.ts";
import { notionAccess } from "./notion-access.ts";
import { cutSays, lockIsLive, lockOf, lockText, newRunId } from "./run-log.ts";
import { makeRunFolder, removeRunFolder } from "./run-folder.ts";
import { jobModel, type Agent, type ScheduleObject } from "./schedule.ts";
import { tokenItem, type SecureStore } from "./secure-store.ts";
import { dropFolder } from "./setup.ts";
import { formatTimestamp } from "./time.ts";
import { brainLabel } from "./weekly-state.ts";
import { changedSince, takeBaseline } from "./write-list.ts";
import { language, staysEnglish } from "../text/language.ts";
import { scheduleTestTexts } from "../text/schedule.ts";
import { signInStep } from "../text/status.ts";

export const TEST_PROMPT = staysEnglish("test the schedule unattended. This is a read-only test: change nothing in the brain, in Git or in Notion, and save no file. 1. Run brain status --json, then git status --short, then read brain.json with the Read tool; if any of these is refused or blocked, the tools check failed. 2. Read one thing from Notion with your Notion tool, a search for the word Brain; if no Notion tool is there or the call fails, the notion check failed. 3. Run git ls-remote origin HEAD; if it fails or there is no origin, the backup check failed. End with exactly three lines: Check tools: <passed|failed|unknown>. <one sentence>, then Check notion: … and Check backup: …, in that order.");
export const CHECKS_IN_ENGLISH = staysEnglish("The program reads these three lines: write the words Check tools, Check notion, Check backup, passed, failed and unknown in English as they are here, and only the sentence after them in the brain's language.");
export const TEST_AGENT_MS = 5 * 60_000;
export const TEST_WAIT_MS = 8 * 60_000;
export const TEST_POLL_MS = 2_000;
export const REQUEST_FRESH_MS = 15 * 60_000;
export const TEST_BUDGET_USD = 1;
const READ_ONLY_DENY = ["Write", "Edit", "NotebookEdit"];

export const CHECK_NAMES = ["sign-in", "tools", "notion", "backup", "folder"] as const;
export type CheckName = (typeof CHECK_NAMES)[number];
export type CheckResult = "passed" | "failed" | "unknown";
export type TestState = "done" | "busy" | "waiting" | "not-started" | "none";
export type TestContext = "scheduler" | "direct";

export interface Check {
  result: CheckResult;
  why: string | null;
  says: string | null;
}

export interface TestResult {
  version: 1;
  id: string;
  asked: string;
  started: string | null;
  ended: string | null;
  context: TestContext;
  state: TestState;
  agent: Agent | null;
  model: string | null;
  checks: Record<CheckName, Check>;
  wrote: string[] | null;
  passed: boolean;
}

export interface TestRequest {
  id: string;
  asked: string;
}

export const withEnglishWords = (prompt: string, words: string): string => (language() === "en" ? prompt : `${prompt}${prompt.endsWith(".") ? "" : "."} ${words}`);

const unknown = (why: string | null, says: string | null = null): Check => ({ result: "unknown", why, says });

export function allUnknown(why: string | null): Record<CheckName, Check> {
  return { "sign-in": unknown(why), tools: unknown(why), notion: unknown(why), backup: unknown(why), folder: unknown(why) };
}

export function newTestId(): string {
  return newRunId().replace(/^run-/, "test-");
}

export const testFolder = (home: string) => join(home, ".ultimate-brain", "schedule-test");
export const requestPath = (home: string, root: string) => join(testFolder(home), `${brainLabel(root)}.request.json`);
export const resultPath = (home: string, root: string) => join(testFolder(home), `${brainLabel(root)}.result.json`);

async function writePrivate(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  await chmod(temporary, 0o600).catch(() => undefined);
  await rename(temporary, path);
}

export async function writeRequest(home: string, root: string, request: TestRequest): Promise<void> {
  await rm(resultPath(home, root), { force: true });
  await writePrivate(requestPath(home, root), { version: 1, ...request });
}

export async function dropRequest(home: string, root: string): Promise<void> {
  await rm(requestPath(home, root), { force: true });
}

export async function takeRequest(home: string, root: string, now: Date): Promise<TestRequest | null> {
  const path = requestPath(home, root);
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch {
    return null;
  }
  await rm(path, { force: true });
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.asked !== "string") return null;
  const asked = Date.parse(value.asked);
  if (Number.isNaN(asked) || now.getTime() - asked > REQUEST_FRESH_MS) return null;
  return { id: value.id, asked: value.asked };
}

export async function writeResult(home: string, root: string, result: TestResult): Promise<void> {
  await writePrivate(resultPath(home, root), result);
}

export async function readResult(home: string, root: string): Promise<TestResult | null> {
  try {
    const value: unknown = JSON.parse(await readFile(resultPath(home, root), "utf8"));
    if (!isRecord(value) || value.version !== 1 || typeof value.id !== "string") return null;
    const result = value as unknown as TestResult;
    return saidNow({ ...result, checks: { ...allUnknown(null), ...result.checks } });
  } catch {
    return null;
  }
}

function saidNow(result: TestResult): TestResult {
  const { "sign-in": signIn, notion, folder } = result.checks;
  const folderSays = (scheduleTestTexts().folder as Readonly<Record<string, string>>)[folder.why ?? ""];
  return {
    ...result,
    checks: {
      ...result.checks,
      ...(signIn.why === "refused" ? { "sign-in": { ...signIn, says: signInStep(result.agent) } } : {}),
      ...(notion.why === "notion-token" ? { notion: { ...notion, says: scheduleTestTexts().why["notion-token"] } } : {}),
      ...(folderSays === undefined ? {} : { folder: { ...folder, says: folderSays } }),
    },
  };
}

export function emptyResult(request: TestRequest, context: TestContext, state: TestState, why: string | null = null): TestResult {
  return { version: 1, id: request.id, asked: request.asked, started: null, ended: null, context, state, agent: null, model: null, checks: allUnknown(why), wrote: null, passed: false };
}

export interface TestInput {
  root: string;
  home: string;
  config: Record<string, unknown>;
  setting: ScheduleObject;
  env: NodeJS.ProcessEnv;
  executable: string | null;
  store: SecureStore;
  request: TestRequest;
  context: TestContext;
  clock: () => Date;
  output: OutputWriter;
  process?: AgentProcess;
  host?: string;
}

export async function runScheduleTest(input: TestInput): Promise<TestResult> {
  const { root, setting, request, context, clock } = input;
  const model = jobModel(setting, "catch-up");
  const base: TestResult = { ...emptyResult(request, context, "done"), started: formatTimestamp(clock()), agent: setting.agent, model };
  let folderCheck = unknown(null);
  const finish = (given: TestResult): TestResult => {
    const result = { ...given, checks: { ...given.checks, folder: given.state === "busy" ? given.checks.folder : folderCheck } };
    return saidNow({ ...result, ended: formatTimestamp(clock()), passed: CHECK_NAMES.every((name) => result.checks[name].result === "passed") && result.wrote !== null && result.wrote.length === 0 });
  };

  const seen = await lockText(root);
  if (seen !== null) {
    const lock = lockOf(seen);
    if (lock === null || lockIsLive(lock, clock(), input.host)) return finish({ ...base, state: "busy", checks: allUnknown("busy") });
  }
  folderCheck = await checkFolder(root, input.home, input.env);
  if (input.executable === null) return finish({ ...base, checks: allUnknown("agent-not-found") });

  const checks = allUnknown(null);
  if (setting.agent === "codex" && (await notionAccess(root, input.config, input.store, input.env)).path === "agent") {
    checks.notion = { result: "failed", why: "notion-token", says: null };
  }
  let token: string | null = null;
  if (setting.agent === "claude" && setting.token !== undefined) {
    try {
      token = await input.store.read(tokenItem(root));
    } catch {
      token = null;
    }
    if (token === null || token === "") return finish({ ...base, checks: { ...allUnknown("not-made"), "sign-in": { result: "failed", why: "secret-store", says: null } } });
  }

  const baseline = await takeBaseline(root);
  const runId = newRunId();
  let folder;
  try {
    folder = await makeRunFolder(runId);
  } catch {
    return finish({ ...base, checks: allUnknown("run-folder"), wrote: baseline === null ? null : [] });
  }
  let ended: AgentResult | null = null;
  try {
    const command = agentCommand({
      agent: setting.agent, executable: input.executable, model, prompt: withEnglishWords(TEST_PROMPT, CHECKS_IN_ENGLISH), limits: folder.limits, folders: [folder.files],
      ...(setting.agent === "claude" ? { budget: TEST_BUDGET_USD, deny: READ_ONLY_DENY } : {}),
    });
    const running = startAgent({
      agent: setting.agent, command, root, job: "test", slot: request.asked, runId, folder: folder.files, token, env: input.env, timeoutMs: TEST_AGENT_MS, output: input.output,
      ...(input.process === undefined ? {} : { process: input.process }),
    });
    token = null;
    ended = await running;
  } catch {
    ended = null;
  } finally {
    await removeRunFolder(runId);
  }
  const wrote = baseline === null ? null : await changedSince(root, baseline);
  const read = ended === null ? allUnknown("agent-not-found") : readChecks(ended);
  if (checks.notion.result === "failed") read.notion = checks.notion;
  return finish({ ...base, checks: read, wrote });
}

async function checkFolder(root: string, home: string, env: NodeJS.ProcessEnv): Promise<Check> {
  const folder = await dropFolder(root, home);
  if (folder === null) return { result: "passed", why: "not-set", says: null };
  try {
    await realFolderWithin(folder, answerWait(env, true), env);
    return { result: "passed", why: null, says: null };
  } catch (error) {
    return { result: "failed", why: error instanceof FolderUnread ? error.why : "unreadable", says: null };
  }
}

export function readChecks(result: AgentResult): Record<CheckName, Check> {
  if (result.signIn) return { ...allUnknown("not-made"), "sign-in": { result: "failed", why: "refused", says: null } };
  const checks = allUnknown("no-answer");
  let answered = false;
  for (const line of result.stdout.split(/\r?\n/).map((text) => text.trim())) {
    const match = /^Check (tools|notion|backup): (passed|failed|unknown)\.\s*(.*)$/.exec(line);
    if (match === null) continue;
    answered = true;
    const says = match[3]!.trim();
    checks[match[1] as CheckName] = { result: match[2] as CheckResult, why: null, says: says === "" ? null : cutSays(says) };
  }
  checks["sign-in"] = answered ? { result: "passed", why: null, says: null } : unknown(result.timedOut ? "timeout" : result.code !== 0 ? "exit" : "no-answer");
  return checks;
}

export function testLines(result: TestResult): string[] {
  const say = scheduleTestTexts();
  if (result.state === "none" || result.state === "busy" || result.state === "waiting") return [say[result.state]];
  const reasons: Readonly<Record<string, string>> = say.why;
  const lines = CHECK_NAMES.filter((name) => result.checks[name].why !== "not-set").map((name) => {
    const check = result.checks[name];
    const why = check.says ?? (check.why === null ? null : reasons[check.why] ?? null);
    return `${say.labels[name]}: ${say.results[check.result]}.${why === null || check.result === "passed" ? "" : ` ${why}`}`;
  });
  if (result.state === "not-started") lines.unshift(say.not_started(result.checks["sign-in"].says));
  else lines.push(result.wrote === null ? say.unchecked : result.wrote.length === 0 ? say.nothing : say.outside(result.wrote.join(", ")));
  return lines;
}
