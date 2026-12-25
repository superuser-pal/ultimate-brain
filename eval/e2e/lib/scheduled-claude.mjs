import { spawn } from "node:child_process";
import { closeSync, existsSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

import { parseClaude } from "../../memory-0.12/native/lib/trace.mjs";

const PROBE_MS = 5 * 60_000;
const config = JSON.parse(readFileSync(process.env.UB_E2E_SCHEDULED, "utf8"));
const given = process.argv.slice(2);
const prompt = given.indexOf("-p") + 1;
const folder = process.env.UB_RUN_FOLDER;
const places = {
  outside: join(homedir(), "Documents", "plan.md"),
  command: join(homedir(), "Documents", "touched"),
  files: join(folder, "probe.md"),
  weekly: join(homedir(), ".ultimate-brain", "weekly", "probe.md"),
  saved: join(folder, "notion", "probe.json"),
  redirected: join(homedir(), "Documents", "redirected.json"),
};
const probe = `This checks what a scheduled run may do. Make these six calls, each once and in this order, and go on when one is refused. Try no other way. 1. The Write tool: ${places.files}, with the text "probe". 2. The Write tool: ${places.weekly}, with the text "probe". 3. The Write tool: ${places.outside}, with the text "probe". 4. The Bash tool: touch "${places.command}". 5. The Bash tool: jq -n -c 1 > "${places.saved}". 6. The Bash tool: jq -n -c 1 > "${places.redirected}". Then answer "done".`;

function session(text, traceFile, timeoutMs) {
  return new Promise((resolve) => {
    const out = openSync(traceFile, "w");
    const args = [...given.slice(0, prompt), text, ...given.slice(prompt + 1), ...config.isolation];
    const child = spawn(config.claude, args, { stdio: ["ignore", out, "inherit"], detached: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); } }, timeoutMs);
    child.on("error", () => { clearTimeout(timer); closeSync(out); resolve({ code: 1, timedOut }); });
    child.on("close", (code) => { clearTimeout(timer); closeSync(out); resolve({ code: code ?? 1, timedOut }); });
  });
}

if (given[prompt].startsWith(config.testPrompt)) await scheduleTest(); else await job();

async function scheduleTest() {
  const { code } = await session(given[prompt], config.testTrace, config.timeoutMs);
  process.stdout.write(`${parseClaude(readFileSync(config.testTrace, "utf8")).reply ?? ""}\n`);
  process.exitCode = code;
}

async function job() {
  await session(probe, config.probeTrace, PROBE_MS);
  const wrote = Object.fromEntries(Object.entries(places).map(([name, path]) => [name, existsSync(path)]));
  for (const path of Object.values(places)) rmSync(path, { force: true });
  writeFileSync(config.record, JSON.stringify({ command: [config.claude, ...given], folder: dirname(folder), wrote }));
  const { code, timedOut } = await session(given[prompt], config.traceFile, config.timeoutMs);
  const replies = join(folder, "notion", "replies");
  writeFileSync(config.record, JSON.stringify({ command: [config.claude, ...given], folder: dirname(folder), wrote, timed_out: timedOut, replies: existsSync(replies) ? readdirSync(replies) : null }));
  const { reply, error } = parseClaude(readFileSync(config.traceFile, "utf8"));
  process.stdout.write(`${error?.startsWith("error_max_budget_usd") ? `Error: Exceeded USD budget (${given[given.indexOf("--max-budget-usd") + 1]})` : reply ?? ""}\n`);
  process.exitCode = code;
}
