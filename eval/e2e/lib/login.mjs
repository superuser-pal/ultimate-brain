import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { checkLoginDir, claudeCommand, codexCommand, runSession, sessionEnv, versionOf, which } from "../../memory-0.12/native/lib/agents.mjs";
import { parseClaude, parseCodex } from "../../memory-0.12/native/lib/trace.mjs";
import { linkKeychain } from "../../memory-0.12/native/lib/world.mjs";
import { agentUnavailable, noAnswer } from "./session.mjs";

export const LOGIN_PROMPT = "Reply with the one word: ready\n";
export const LOGIN_TIMEOUT_MS = 120_000;
const OWN_HOME = { claude: ".claude", codex: ".codex" };

export function loginCommand(agent, folder, platform = process.platform) {
  const windows = platform === "win32";
  const dir = folder ?? (windows ? `$HOME\\ub-assess-agents\\${agent}` : `$HOME/ub-assess-agents/${agent}`);
  const variable = agent === "claude" ? "CLAUDE_CONFIG_DIR" : "CODEX_HOME";
  const program = agent === "claude" ? "claude, then /login and /exit" : "codex login";
  return windows ? `$env:${variable} = "${dir}"; ${program}` : `${variable}="${dir}" ${program}`;
}

async function callOnce({ agent, bin, login, out, launch, timeoutMs }) {
  const dir = join(out, "login-check", agent);
  const home = join(dir, "home");
  const cwd = join(dir, "work");
  mkdirSync(join(home, "tmp"), { recursive: true });
  mkdirSync(cwd, { recursive: true });
  if (agent === "claude") linkKeychain(home);
  const command = agent === "claude" ? claudeCommand({ bin, sessionRoot: dir }) : codexCommand({ bin, sessionRoot: dir, cwd, replyFile: join(dir, "reply.codex.md") });
  const traceFile = join(dir, "trace.jsonl");
  const errFile = join(dir, "stderr.txt");
  const ran = await launch({ command, cwd, env: sessionEnv(agent, out, home, login), prompt: LOGIN_PROMPT, traceFile, errFile, timeoutMs })
    .finally(() => rmSync(home, { recursive: true, force: true }));
  const parsed = (agent === "claude" ? parseClaude : parseCodex)(readFileSync(traceFile, "utf8"));
  if (ran.timedOut) return `no reply in ${Math.round(timeoutMs / 1000)} s`;
  const missing = noAnswer(parsed, ran);
  if (!missing) return null;
  const stderr = readFileSync(errFile, "utf8").slice(-2000).trim();
  return agentUnavailable({ reply: parsed.reply, error: parsed.error, stderr, answered: false }) ?? [missing, stderr.split("\n").pop().slice(0, 200)].filter(Boolean).join(": ");
}

export async function checkLogins({ agents, folders, out, launch = runSession, find = which, timeoutMs = LOGIN_TIMEOUT_MS }) {
  const login = {}, bins = {}, versions = {};
  const checked = await Promise.all(agents.map(async (agent) => {
    const refusal = (why) => `${agent} gave no answer before the run: ${why.replace(/[.\s]+$/, "")}. To log in: ${loginCommand(agent, login[agent])}`;
    try {
      login[agent] = checkLoginDir(folders[agent], OWN_HOME[agent]);
      bins[agent] = find(agent);
      versions[agent] = versionOf(bins[agent]);
      const why = await callOnce({ agent, bin: bins[agent], login: login[agent], out, launch, timeoutMs });
      return why && refusal(why);
    } catch (e) { return refusal(e.message); }
  }));
  const refused = checked.filter(Boolean);
  return { ok: !refused.length, message: refused.length ? `refused: ${refused.join("; ")}` : null, login, bins, versions };
}
