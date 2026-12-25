import { execFile, spawn, type ChildProcess } from "node:child_process";

import type { OutputWriter } from "./command.ts";
import { cutSays, type FailReason, type Outcome } from "./run-log.ts";
import { savingEnvironment } from "./saved-calls.ts";
import type { Agent, Job } from "./schedule.ts";

const NOT_RUN = /^Not run: ([a-z0-9][a-z0-9-]*)\.(?:\s|$)/;
const RUN_OUTCOME = /^Run outcome: (complete|nothing|waiting|incomplete)\.\s*(.*)$/;
const ONLY_WEEKLY = /^Run outcome: incomplete\./;
const SPENDING_LIMIT = /^Error: Exceeded USD budget\b/m;
export const AGENT_LIMIT_MS = 2 * 3_600_000;
const TAIL = 256 * 1024;
const CLAUDE_SIGN_IN = /^(?:Not logged in|(?:Anthropic profile )?[Ll]ogin expired|Login reached its time limit|OAuth token revoked|Your account does not have access to Claude\. Please login again|Failed to authenticate: |(?:Failed to authenticate\. |Please run \/login · )?API Error: 401\b)/;
const CODEX_ERROR = /^(?:ERROR|Error)\b[^:]*: /;
const CODEX_SIGN_IN = /^(?=.*401 Unauthorized)(?=.*\b(?:api\.openai\.com|chatgpt\.com)\b)|Your (?:access token|authentication session) could not be refreshed/;
export const ONE_COMMAND_A_CALL = "Run each command in a call of its own, exactly as written, with nothing added before or after it, such as cd or echo.";

export interface AgentCommandInput {
  agent: Agent;
  executable: string;
  model: string;
  prompt: string;
  budget?: number;
  deny?: readonly string[];
  limits: string;
  folders: string[];
}

export function agentCommand(input: AgentCommandInput): string[] {
  const prompt = `${input.prompt}${input.prompt.endsWith(".") ? "" : "."} ${ONE_COMMAND_A_CALL}`;
  if (input.agent === "claude") {
    return [
      input.executable, "-p", prompt, "--model", input.model, ...(input.budget === undefined ? [] : ["--max-budget-usd", String(input.budget)]),
      "--permission-mode", "dontAsk", "--settings", input.limits, ...(input.deny === undefined ? [] : ["--disallowedTools", ...input.deny]), "--add-dir", ...input.folders,
    ];
  }
  return [
    input.executable, "exec", "--model", input.model, "--sandbox", "workspace-write",
    "-c", "approval_policy=never", "-c", "sandbox_workspace_write.network_access=true", "-c", "shell_environment_policy.inherit=all",
    prompt,
  ];
}

export function agentNames(agent: Agent, windows: boolean): string[] {
  return windows ? [`${agent}.exe`, `${agent}.cmd`] : [agent];
}

export function agentLabel(agent: Agent): string {
  return agent === "claude" ? "Claude Code" : "Codex";
}

export interface AgentResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  signIn: boolean;
}

export interface AgentSpawn {
  command: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
  output: OutputWriter;
}

export interface AgentProcess {
  run(spawnInput: AgentSpawn): Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }>;
}

export interface AgentRun {
  agent: Agent;
  command: string[];
  root: string;
  job: Job | "test";
  slot: string;
  runId: string;
  folder: string;
  savedReplies?: string;
  token: string | null;
  env: NodeJS.ProcessEnv;
  timeoutMs?: number;
  output: OutputWriter;
  process?: AgentProcess;
}

export function agentEnvironment(run: Pick<AgentRun, "env" | "job" | "slot" | "runId" | "folder" | "savedReplies" | "token">): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...run.env, UB_RUN_JOB: run.job, UB_RUN_SLOT: run.slot, UB_RUN_ID: run.runId, UB_RUN_FOLDER: run.folder, ...(run.savedReplies === undefined ? {} : savingEnvironment(run.savedReplies)) };
  delete env.CLAUDE_CODE_OAUTH_TOKEN;
  if (run.token !== null) env.CLAUDE_CODE_OAUTH_TOKEN = run.token;
  return env;
}

export function startAgent(run: AgentRun): Promise<AgentResult> {
  const runner = run.process ?? systemAgentProcess();
  const ended = runner.run({ command: run.command, cwd: run.root, env: agentEnvironment(run), timeoutMs: run.timeoutMs ?? AGENT_LIMIT_MS, output: run.output });
  return withSignIn(run.agent, ended);
}

async function withSignIn(agent: Agent, ended: ReturnType<AgentProcess["run"]>): Promise<AgentResult> {
  const result = await ended;
  return { ...result, signIn: result.code !== 0 && (agent === "claude" ? claudeRefused(result) : codexRefused(result)) };
}

const linesOf = (text: string): string[] => text.split(/\r?\n/).map((line) => line.trimEnd()).filter((line) => line !== "");

function claudeRefused({ stdout, stderr }: { stdout: string; stderr: string }): boolean {
  return [...linesOf(stderr), linesOf(stdout).at(-1) ?? ""].some((line) => CLAUDE_SIGN_IN.test(line));
}

function codexRefused({ stderr }: { stderr: string }): boolean {
  return CODEX_SIGN_IN.test(linesOf(stderr).filter((line) => CODEX_ERROR.test(line)).at(-1) ?? "");
}

export interface ReadOutcome {
  outcome: Exclude<Outcome, "running" | "paused">;
  reason?: FailReason | string;
  exit?: number;
  nothing?: boolean;
  says?: string;
}

export function readOutcome(result: AgentResult, job: Job): ReadOutcome {
  if (result.timedOut) return { outcome: "failed", reason: "timeout" };
  if (result.signIn) return { outcome: "failed", reason: "sign-in" };
  if (result.code !== 0 && SPENDING_LIMIT.test(result.stdout)) return { outcome: "failed", reason: "spending-limit" };
  if (result.code !== 0) return { outcome: "failed", reason: "exit", exit: result.code ?? -1 };
  const last = result.stdout.split(/\r?\n/).map((line) => line.trim()).filter((line) => NOT_RUN.test(line) || (RUN_OUTCOME.test(line) && (job === "weekly-review" || !ONLY_WEEKLY.test(line)))).at(-1) ?? "";
  const notRun = NOT_RUN.exec(last);
  if (notRun !== null) return { outcome: "not-run", reason: notRun[1]! };
  const outcome = RUN_OUTCOME.exec(last);
  if (outcome !== null) {
    const says = cutSays(outcome[2]!);
    if (outcome[1] === "incomplete") return { outcome: "failed", reason: "not-published", says };
    if (outcome[1] === "waiting") return { outcome: "waiting", says };
    return { outcome: "complete", nothing: outcome[1] === "nothing", says };
  }
  return { outcome: "failed", reason: "no-outcome" };
}

function tail(current: string, chunk: string): string {
  const next = current + chunk;
  return next.length > TAIL ? next.slice(next.length - TAIL) : next;
}

export function windowsCommandLine(command: readonly string[]): string {
  return `"${command.map((part) => `"${part}"`).join(" ")}"`;
}

export function systemAgentProcess(): AgentProcess {
  return {
    async run(spawnInput) {
      return childEnd(spawnChild(spawnInput), spawnInput.timeoutMs, spawnInput.output);
    },
  };
}

function spawnChild({ command, cwd, env }: AgentSpawn): ChildProcess {
  const windows = process.platform === "win32";
  return windows && /\.(cmd|bat)$/i.test(command[0]!)
    ? spawn(env.ComSpec ?? process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", windowsCommandLine(command)], { cwd, env, windowsHide: true, windowsVerbatimArguments: true, stdio: ["ignore", "pipe", "pipe"] })
    : spawn(command[0]!, command.slice(1), { cwd, env, windowsHide: true, detached: !windows, stdio: ["ignore", "pipe", "pipe"] });
}

function childEnd(child: ChildProcess, timeoutMs: number, output: OutputWriter): ReturnType<AgentProcess["run"]> {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout!.setEncoding("utf8");
    child.stderr!.setEncoding("utf8");
    child.stdout!.on("data", (chunk: string) => { stdout = tail(stdout, chunk); output.write(chunk); });
    child.stderr!.on("data", (chunk: string) => { stderr = tail(stderr, chunk); output.write(chunk); });
    const timer = setTimeout(() => {
      timedOut = true;
      stop(child.pid, process.platform === "win32");
    }, timeoutMs);
    child.on("error", (error) => { clearTimeout(timer); reject(error); });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}

function stop(pid: number | undefined, windows: boolean): void {
  if (pid === undefined) return;
  if (windows) {
    execFile("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true }, () => undefined);
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try { process.kill(pid, "SIGTERM"); } catch {}
  }
  setTimeout(() => {
    try { process.kill(-pid, "SIGKILL"); } catch {}
  }, 10_000).unref();
}
