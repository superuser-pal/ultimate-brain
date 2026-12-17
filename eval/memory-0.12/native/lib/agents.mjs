import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, openSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

import { sandboxEnv } from "./world.mjs";

export function which(name) {
  const r = process.platform === "win32" ? spawnSync("where.exe", [`${name}.exe`], { encoding: "utf8" }) : spawnSync("/usr/bin/which", [name], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`${name} is not on PATH`);
  return r.stdout.trim().split(/\r?\n/)[0];
}

export function versionOf(bin) {
  return spawnSync(bin, ["--version"], { encoding: "utf8" }).stdout.trim();
}

export function checkLoginDir(dir, ownDefault) {
  if (!dir) throw new Error("a dedicated login folder is required (see native/README.md, \"Logins\")");
  const abs = resolve(dir);
  if (abs === resolve(homedir(), ownDefault)) throw new Error(`${abs} is your own agent home; make a dedicated login folder (native/README.md, "Logins")`);
  if (!existsSync(abs)) throw new Error(`${abs} does not exist`);
  return abs;
}

export function claudeCommand({ bin, sessionRoot }) {
  const settings = { sandbox: { enabled: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false, filesystem: { allowWrite: [sessionRoot] } } };
  return {
    bin,
    args: [
      "-p", "--output-format", "stream-json", "--verbose", "--no-session-persistence",
      "--setting-sources", "project,local", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
      "--permission-mode", "dontAsk", "--settings", JSON.stringify(settings),
      "--allowedTools", "Read", "Glob", "Grep", "Skill", "Bash",
      "--disallowedTools", "Edit", "Write", "NotebookEdit", "WebFetch", "WebSearch", "Agent", "Task",
    ],
  };
}

export function codexCommand({ bin, sessionRoot, cwd, replyFile }) {
  return {
    bin,
    args: [
      "exec", "--json", "--skip-git-repo-check", "--ignore-user-config", "-s", "workspace-write", "-C", cwd,
      "-c", 'approval_policy="never"', "-c", `sandbox_workspace_write.writable_roots=[${JSON.stringify(sessionRoot)}]`,
      "-c", "sandbox_workspace_write.network_access=false", "-c", 'shell_environment_policy.inherit="all"', "-c", "allow_login_shell=false",
      "-o", replyFile, "-",
    ],
  };
}

export function runSession({ command, cwd, env, prompt, traceFile, errFile, timeoutMs }) {
  return new Promise((resolvePromise) => {
    const out = openSync(traceFile, "w");
    const err = openSync(errFile, "w");
    const started = Date.now();
    const child = spawn(command.bin, command.args, { cwd, env, stdio: ["pipe", out, err], detached: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; try { if (process.platform === "win32") child.kill("SIGKILL"); else process.kill(-child.pid, "SIGKILL"); } catch {} }, timeoutMs);
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);
    child.on("close", (exit, signal) => {
      clearTimeout(timer);
      closeSync(out);
      closeSync(err);
      resolvePromise({ exit, signal, timedOut, ms: Date.now() - started });
    });
  });
}

export function sessionEnv(agent, runDir, home, login) {
  return sandboxEnv(runDir, home, agent === "claude" ? { CLAUDE_CONFIG_DIR: login } : { CODEX_HOME: login });
}

export function codexRollout(codexHome, thread) {
  if (!thread) return null;
  const found = [];
  const walk = (dir, depth) => {
    if (depth > 4 || !existsSync(dir)) return;
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p, depth + 1);
      else if (name.includes(thread) && name.endsWith(".jsonl")) found.push(p);
    }
  };
  walk(join(codexHome, "sessions"), 0);
  return found.length ? readFileSync(found.sort().pop(), "utf8") : null;
}
