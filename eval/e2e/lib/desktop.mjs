import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const ANSWER_MS = 30_000;

export function prepDesktop({ home, brain }) {
  const drop = join(home, "desktop-drop");
  mkdirSync(drop, { recursive: true });
  const rules = join(brain, "AGENTS.md");
  writeFileSync(rules, `${readFileSync(rules, "utf8").replace(/^Drop folder:.*\n?/gm, "").trimEnd()}\n\nDrop folder: ${drop}\n`);
  switchDesktop(brain, "on");
  return join(drop, "claude-desktop");
}

export function switchDesktop(brain, state) {
  const file = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  config.settings = { ...config.settings, switches: { ...config.settings?.switches, "claude-desktop": state } };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
}

export async function desktopApp({ server, home, brain }) {
  const env = { PATH: "", HOME: home, USERPROFILE: home, ...(process.env.SystemRoot === undefined ? {} : { SystemRoot: process.env.SystemRoot }) };
  const args = server.endsWith(".ts") ? ["--experimental-strip-types", "--no-warnings", server, brain] : [server, brain];
  const child = spawn(process.execPath, args, { cwd: tmpdir(), env, stdio: ["pipe", "pipe", "ignore"] });
  const closed = new Promise((resolve) => child.on("close", resolve));
  const lines = [];
  const waiting = new Map();
  createInterface({ input: child.stdout }).on("line", (line) => {
    lines.push(line);
    const answer = JSON.parse(line);
    waiting.get(answer.id)?.(answer.result);
    waiting.delete(answer.id);
  });
  let id = 0;
  const send = (method, params) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: (id += 1), method, params })}\n`);
  const request = (method, params) => new Promise((resolve, reject) => {
    const late = setTimeout(() => reject(new Error(`the local server gave no answer to ${method}`)), ANSWER_MS);
    send(method, params);
    waiting.set(id, (result) => { clearTimeout(late); resolve(result); });
  });
  const call = async (name, given = {}) => {
    const { content, structuredContent, isError } = await request("tools/call", { name, arguments: given });
    return { isError, data: structuredContent ?? JSON.parse(content[0].text) };
  };
  await request("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "end-to-end run", version: "1" } });
  return { call, said: () => lines.join("\n"), quit: async () => { child.kill(); await closed; } };
}

export async function everyPage(app, name, given) {
  const pages = [];
  for (let next = { tool: name, arguments: given }; next !== undefined && pages.length < 50;) {
    const { isError, data } = await app.call(next.tool, next.arguments);
    if (isError) throw new Error(`${next.tool} answered ${data.code}: ${data.message}`);
    pages.push(data);
    next = data.next;
  }
  return pages;
}
