import { spawn } from "node:child_process";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import type { TestContext } from "node:test";

import type { SwitchState } from "../src/lib/switches.ts";
import { callTool } from "../src/mcp/calls.ts";
import { refusalFor } from "../src/mcp/refusals.ts";
import { TOOLS } from "../src/mcp/tools.ts";
import { answersWorld } from "./answers-world.ts";

const SERVER = join(import.meta.dirname, "..", "src", "mcp", "main.ts");

export interface DesktopWorld { dir: string; home: string; drop: string }

export async function desktopWorld(context: TestContext): Promise<DesktopWorld> {
  const { dir } = await answersWorld(context);
  const home = dirname(dir);
  const drop = join(home, "drop");
  await mkdir(drop);
  await appendFile(join(dir, "AGENTS.md"), `\nDrop folder: ${drop}\n`);
  await turnSwitch(dir, "on");
  return { dir, home, drop };
}

export async function turnSwitch(dir: string, state: SwitchState): Promise<void> {
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  await writeFile(path, JSON.stringify({ ...config, settings: { ...config.settings, switches: { "claude-desktop": state } } }, null, 2));
}

export async function ask(dir: string, name: string, args: Record<string, unknown> = {}): Promise<any> {
  return callTool(TOOLS.find((tool) => tool.name === name)!, args, dir);
}

export async function refused(dir: string, name: string, args: Record<string, unknown> = {}): Promise<any> {
  return ask(dir, name, args).then((reply) => { throw new Error(`${name} answered: ${JSON.stringify(reply).slice(0, 300)}`); }, (error: unknown) => refusalFor(error).content());
}

export interface Client {
  send: (message: unknown) => void;
  request: (method: string, params?: Record<string, unknown>) => Promise<any>;
  call: (name: string, args?: Record<string, unknown>) => Promise<any>;
  next: () => Promise<any>;
  stop: () => Promise<number | null>;
  kill: () => void;
  errors: () => string;
  lines: () => string[];
}

export function startServer(context: TestContext, brainFolder: string, home: string, options: { entry?: string; env?: NodeJS.ProcessEnv } = {}): Client {
  const entry = options.entry ?? SERVER;
  const env = { ...process.env, HOME: home, USERPROFILE: home, ...options.env };
  const child = spawn(process.execPath, [...(entry.endsWith(".ts") ? ["--experimental-strip-types", "--no-warnings"] : []), entry, brainFolder], { cwd: tmpdir(), env, stdio: "pipe" });
  const closed = new Promise<number | null>((resolve) => child.on("close", resolve));
  context.after(async () => { child.kill(); await closed; });
  const seen: string[] = [];
  const waiting: ((message: any) => void)[] = [];
  const unclaimed: any[] = [];
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (text: string) => { stderr += text; });
  createInterface({ input: child.stdout }).on("line", (line) => {
    seen.push(line);
    const message = JSON.parse(line);
    const claim = waiting.shift();
    if (claim === undefined) unclaimed.push(message);
    else claim(message);
  });
  const next = (): Promise<any> => (unclaimed.length > 0 ? Promise.resolve(unclaimed.shift()) : new Promise((resolve) => waiting.push(resolve)));
  const send = (message: unknown): void => { child.stdin.write(`${typeof message === "string" ? message : JSON.stringify(message)}\n`); };
  let id = 0;
  const request = (method: string, params?: Record<string, unknown>): Promise<any> => {
    send({ jsonrpc: "2.0", id: (id += 1), method, ...(params === undefined ? {} : { params }) });
    return next();
  };
  return {
    send, request, next,
    call: async (name, args = {}) => (await request("tools/call", { name, arguments: args })).result,
    stop: () => { child.stdin.end(); return closed; },
    kill: () => { child.kill("SIGKILL"); },
    errors: () => stderr,
    lines: () => seen,
  };
}
