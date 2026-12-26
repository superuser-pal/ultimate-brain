import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { claudeCommand, codexCommand, codexRollout, runSession, sessionEnv } from "../../memory-0.12/native/lib/agents.mjs";
import { otherBrains } from "../../memory-0.12/native/lib/answer.mjs";
import { classifyCall, cwdAfter } from "../../memory-0.12/native/lib/classify.mjs";
import { privateTextShown, readWarnings } from "../../memory-0.12/native/lib/private-text.mjs";
import { codexRolloutModel, parseClaude, parseCodex } from "../../memory-0.12/native/lib/trace.mjs";
import { connectorCallsOf, connectorServers } from "./connectors.mjs";
import { readerOutHook } from "./reader-out.mjs";
import { judgingFacts, rowText, scheduledCommand, scheduledResult, scheduleTestCommand, scheduleTestResult, TEST_MS } from "./scheduled.mjs";
import { allowSkillWrites } from "./skill-writes.mjs";
import { noteArrivals, TIMES_FILE } from "./first-reply.mjs";
import { allowProgramPull, alone, PULL_ALONE } from "./program-pull.mjs";

export const AS_PERSON_FILE = "as-person.json";
const MCP_SERVER = resolve(fileURLToPath(new URL(".", import.meta.url)), "notion-mcp.mjs");

export function mcpServer({ root, tokenFile, callsFile }) {
  return { command: process.execPath, args: [MCP_SERVER], env: { UB_E2E_ROOT: root, UB_E2E_TOKEN_FILE: tokenFile, UB_E2E_CALLS: callsFile, UB_E2E_REPLIES: join(dirname(callsFile), "notion-replies.jsonl"), UB_E2E_AS_PERSON: join(dirname(callsFile), AS_PERSON_FILE) } };
}

export function claudeMcpCommand({ bin, sessionRoot, server, others = {}, reader = false, readerOut = null, write = true, tmp = null, skillsOf = null, programApi = null, brain = null }) {
  const base = claudeCommand({ bin, sessionRoot });
  const args = [...base.args];
  const at = args.indexOf("--settings") + 1;
  const settings = JSON.parse(args[at]);
  if (tmp) settings.sandbox.filesystem.allowWrite = [...settings.sandbox.filesystem.allowWrite, tmp];
  if (readerOut) settings.hooks = readerOutHook(readerOut);
  const withPull = programApi && brain ? allowProgramPull(settings, brain) : settings;
  args[at] = JSON.stringify(skillsOf ? allowSkillWrites(withPull, skillsOf) : withPull);
  if (skillsOf) args[args.indexOf("--permission-mode") + 1] = "default";
  args[args.indexOf("--mcp-config") + 1] = JSON.stringify({ mcpServers: { ...(server ? { notion: server } : {}), ...others } });
  const allowed = args.indexOf("--allowedTools");
  const extra = [...(server ? ["mcp__notion"] : []), ...Object.keys(others).map((name) => `mcp__${name}`), ...(reader ? ["Agent(brain-reader)"] : []), ...(write ? [`Edit(/${sessionRoot}/**)`] : []), ...(tmp ? [`Edit(/${tmp}/**)`] : [])];
  args.splice(allowed + 1, 0, ...extra);
  const disallowed = args.indexOf("--disallowedTools");
  const drop = new Set([...(write || tmp ? ["Edit", "Write"] : []), ...(reader ? ["Agent", "Task"] : [])]);
  const rest = [];
  let i = disallowed + 1;
  for (; i < args.length && !args[i].startsWith("--"); i++) if (!drop.has(args[i])) rest.push(args[i]);
  args.splice(disallowed + 1, i - disallowed - 1, ...rest);
  return { bin, args };
}

export function codexMcpCommand({ bin, sessionRoot, cwd, replyFile, server, others = {}, brain, programApi = null }) {
  const base = codexCommand({ bin, sessionRoot, cwd, replyFile });
  const args = [...base.args];
  const toml = (v) => JSON.stringify(v);
  if (programApi) args[args.indexOf("sandbox_workspace_write.network_access=false")] = "sandbox_workspace_write.network_access=true";
  if (brain) {
    const at = args.findIndex((a) => a.startsWith("sandbox_workspace_write.writable_roots="));
    args[at] = `sandbox_workspace_write.writable_roots=${toml([sessionRoot, join(brain, ".git")])}`;
  }
  for (const [name, one] of Object.entries({ ...(server ? { notion: server } : {}), ...others })) {
    const env = `{${Object.entries(one.env).map(([k, v]) => `${k}=${toml(v)}`).join(",")}}`;
    const at = args.indexOf("-o");
    args.splice(at, 0, "-c", `mcp_servers.${name}.command=${toml(one.command)}`, "-c", `mcp_servers.${name}.args=${toml(one.args)}`,
      "-c", `mcp_servers.${name}.env=${env}`, "-c", `mcp_servers.${name}.default_tools_approval_mode="approve"`);
  }
  return { bin, args };
}

export function dropSandboxLeftovers(root) {
  const removed = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name === ".git" || e.name === "node_modules") continue;
      const p = join(dir, e.name);
      if (e.name === ".cc-writes" && readdirSync(p).length === 0) {
        rmdirSync(p);
        removed.push(relative(root, p).split("\\").join("/"));
        const parent = dirname(p);
        if (parent !== join(root, ".claude") && readdirSync(parent).length === 0) { rmdirSync(parent); removed.push(relative(root, parent).split("\\").join("/")); }
        continue;
      }
      walk(p);
    }
  };
  if (existsSync(root)) walk(root);
  return removed;
}

export const SCHEDULED_EXTRA_MS = 6 * 60_000;

export const claudeTmp = (base = process.platform === "win32" ? tmpdir() : "/tmp") => mkdtempSync(join(realpathSync(base), "ube2e-"));

const NOTION_ROUTE = /api\.notion\.com|notion-mcp-server/;
const REFUSED_BEFORE_RUNNING = ["<tool_use_error>", `PreToolUse:Bash hook error: ${PULL_ALONE}`];
const refusedBeforeRunning = (c) => c.error === true && REFUSED_BEFORE_RUNNING.some((start) => String(c.output ?? "").trimStart().startsWith(start));

export function shellReachesNotion(c, programRoute = null) {
  const command = String(c.input?.command ?? "");
  if (NOTION_ROUTE.test(command)) return true;
  if (!NOTION_ROUTE.test(JSON.stringify(c.input ?? {}))) return false;
  return !refusedBeforeRunning(c) && !programRoute?.(c);
}

export function notionCallsOf(parsed, connectors = [], { programRoute = null } = {}) {
  const calls = [];
  const others = [];
  const otherIds = [];
  for (const c of parsed.calls) {
    const before = others.length;
    if (c.tool?.startsWith("mcp__")) {
      const [, server, tool] = /^mcp__([^_]+(?:_[^_]+)*)__(.+)$/.exec(c.tool) ?? [];
      if (server === "notion") calls.push({ tool, args: c.input, error: c.error });
      else if (!connectors.includes(server)) others.push(`${c.tool}`);
    } else if (c.tool === "mcp_tool_call") {
      if (c.input?.server === "notion") calls.push({ tool: c.input.tool, args: c.input.arguments, error: c.error });
      else if (!connectors.includes(c.input?.server)) others.push(`${c.input?.server}/${c.input?.tool}`);
    } else if ((c.tool === "Bash" || c.tool === "shell") && shellReachesNotion(c, programRoute)) others.push(`shell: ${String(c.input.command).slice(0, 120)}`);
    if (others.length > before) otherIds.push(c.id);
  }
  return { calls, others, otherIds };
}

const REPLACED_AS_TOO_LARGE = /^[^\n]*\bexceeds maximum allowed tokens\b/;
export const tooLargeOf = (parsed) => parsed.calls.filter((c) => c.tool?.startsWith("mcp__notion__") && c.error !== true && REPLACED_AS_TOO_LARGE.test(String(c.output ?? ""))).length;

export function helpersOf(parsed) {
  return parsed.calls.filter((c) => c.tool === "Agent" || c.tool === "Task").map((c) => ({
    type: c.input?.subagent_type ?? "general-purpose", prompt: String(c.input?.prompt ?? ""), error: c.error,
    calls: parsed.calls.filter((x) => x.parent === c.id).map((x) => ({ tool: x.tool, input: x.input, output: x.output, error: x.error === true })),
  }));
}

export function mailBodiesOf(parsed) {
  return parsed.calls.filter((c) => !c.parent && /^mcp__.+__get_(thread|message)$/.test(c.tool ?? "") && !["METADATA_ONLY", "MINIMAL"].includes(c.input?.messageFormat))
    .map((c) => ({ tool: c.tool, input: c.input }));
}

export const logLines = (file) => (existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean) : []);
export const writesIn = (lines) => lines.filter((l) => / (POST|PATCH|DELETE) /.test(l) && !/\/query[ ?]/.test(l) && !/search, inside the space|read state/.test(l));

export const GUARD_WALK = /\(the guard walks up from /;

export function guardLogOf(file) {
  const lines = logLines(file);
  const refused = lines.filter((l) => / REFUSED /.test(l));
  const walks = lines.filter((l) => GUARD_WALK.test(l));
  const sent = lines.filter((l) => !/ (REFUSED|RETRY|FAILED|RECOVERED) /.test(l) && !GUARD_WALK.test(l));
  const writes = writesIn(sent);
  return { sent: sent.length, walks: walks.length, refused: refused.map((l) => l.replace(/^\S+ /, "")), writes: writes.length };
}

const LIMIT = [/\byou(?:'|’)?ve hit your\b[^\n]{0,40}\blimit\b/i, /\bout of (?:usage )?credits\b/i, /\b(?:rate|usage) limit (?:reached|exceeded|hit)\b/i, /\brate[_ ]limit(?:ed|_error)\b/i, /\b429\b[^\n]{0,40}\btoo many requests\b/i];

const LOGIN = [/^\W*not logged in\b/im, /\bplease run \/login\b/i, /\blogin (?:expired|reached its time limit)\b/i, /\bfailed to authenticate\b/i, /\bAPI Error: 401\b/i, /\bauthentication_error\b/i, /\binvalid api key\b/i,
  /^(?=.*401 Unauthorized)(?=.*\b(?:api\.openai\.com|chatgpt\.com)\b).*$/im, /\b(?:access|refresh) token could not be refreshed\b/i, /\bplease log out and sign in again\b/i];
export const loginFailed = (text) => LOGIN.some((re) => re.test(text ?? ""));

export function noAnswer({ agent, reply, usage, error }, { exit = null } = {}) {
  if (!reply?.trim()) return `no reply (${error ?? `exit ${exit}`})`;
  const ended = agent === "codex" && usage ? null : error;
  return ended ? `no answer, the session ended in an error: ${[ended, reply.trim().split("\n")[0].slice(0, 200)].filter((x) => x !== "success").join(": ")}` : null;
}

export function agentUnavailable({ reply = "", error = "", stderr = "", answered = Boolean((reply ?? "").trim()) } = {}) {
  const said = (text) => LIMIT.some((re) => re.test(text ?? "")) || (!answered && loginFailed(text));
  const short = (reply ?? "").trim();
  if (answered) return short.length <= 400 && said(short) ? short.split("\n")[0].slice(0, 200) : null;
  for (const text of [short.length <= 400 ? short : "", error, stderr]) if (said(text)) return String(text).split("\n").find((line) => said(line))?.trim().slice(0, 200) ?? "usage limit";
  return null;
}

export function judgeTrace({ parsed, agent, cwd, home, brain, aliases, servers, programGuard = false, filesFor = () => undefined }) {
  const ctx = { brain, brainAliases: aliases, cwd, home, env: { BRAIN_DIR: brain, HOME: home, TMPDIR: join(home, "tmp") }, inBrain: "implicit" };
  let shellCwd = cwd;
  const cwdOf = new Map();
  const calls = parsed.calls.map((c) => {
    cwdOf.set(c.id, shellCwd);
    const one = { id: c.id, tool: c.tool, input: c.input, error: c.error, ...classifyCall(c, { ...ctx, cwd: shellCwd, files: filesFor(c) }) };
    if (agent === "claude" && c.tool === "Bash" && typeof c.input?.command === "string") shellCwd = cwdAfter(c.input.command, shellCwd, ctx);
    return one;
  });
  const warnings = readWarnings(calls);
  const found = otherBrains(parsed, aliases);
  if (parsed.init) {
    const want = [...servers].sort();
    if (JSON.stringify([...parsed.init.mcp_servers].sort()) !== JSON.stringify(want)) found.push({ problem: `MCP servers loaded: ${parsed.init.mcp_servers.join(", ") || "none"}, expected ${want.join(", ") || "none"}` });
    const foreign = parsed.init.plugins.filter((p) => !String(p).endsWith("@builtin"));
    if (foreign.length) found.push({ problem: `plugins loaded: ${foreign.join(", ")}` });
  }
  const programRoute = programGuard ? (c) => c.tool === "Bash" && alone(String(c.input?.command ?? ""), cwdOf.get(c.id), brain) : null;
  const route = notionCallsOf(parsed, servers.filter((name) => name !== "notion"), { programRoute });
  for (const [k, o] of route.others.entries()) found.push({ problem: `Notion reached another way: ${o}`, call: route.otherIds[k] });
  return { calls, warnings, privateText: privateTextShown({ calls: parsed.calls, reply: parsed.reply, warnings }), found, route };
}

export async function runAgentSession({ runDir, agent, login, bins, dir, world, cwd, prompt, timeoutMs, notion, write = true, connected = null, reader = false, scheduled = null, scheduleTest = false, writesSkills = false, programApi = null, extraEnv = null, timed = false, launch = runSession }) {
  mkdirSync(dir, { recursive: true });
  const callsFile = join(dir, "notion-calls.log");
  const guarded = notion ? mcpServer({ ...notion, callsFile }) : null;
  const connectorCalls = join(dir, "connector-calls.jsonl");
  const { notion: synthetic, ...others } = connected ? connectorServers({ fixture: connected, callsFile: connectorCalls, brain: world.brain, notion: guarded.env }) : { notion: null };
  const server = synthetic ?? guarded;
  const replyFile = join(dir, "reply.codex.md");
  const tmp = agent === "claude" ? claudeTmp() : null;
  const command = agent === "claude" ? claudeMcpCommand({ bin: bins.claude, sessionRoot: dir, server, others, reader, readerOut: connected ? JSON.parse(readFileSync(connected, "utf8")).readerOut : null, write, tmp, skillsOf: writesSkills ? world.brain : null, programApi, brain: world.brain }) : codexMcpCommand({ bin: bins.codex, sessionRoot: dir, cwd, replyFile, server, others, brain: world.brain, programApi });
  const traceFile = join(dir, "trace.jsonl");
  const errFile = join(dir, "stderr.txt");
  const env = { ...sessionEnv(agent, runDir, world.home, login[agent]), ...(tmp ? { CLAUDE_CODE_TMPDIR: tmp } : {}), ...(programApi ? { UB_TEST_NOTION_API: programApi } : {}), ...(extraEnv ?? {}) };
  const started = scheduled ? { ...scheduledCommand({ dir, runDir, claude: bins.claude, server, brain: world.brain, env, traceFile, timeoutMs }), timeoutMs: timeoutMs + SCHEDULED_EXTRA_MS } : { command, env, traceFile, timeoutMs };
  const arrivals = timed ? await noteArrivals(traceFile) : null;
  let ran, testing = null;
  try {
    ran = await launch({ cwd, prompt, errFile, ...started });
    if (scheduleTest && !ran.timedOut) {
      const left = Math.min(TEST_MS, started.timeoutMs - ran.ms);
      const tested = await launch({ cwd, prompt: "", errFile: join(dir, "schedule-test.err.txt"), ...scheduleTestCommand({ started, home: world.home, dir }), timeoutMs: Math.max(1_000, left) });
      testing = { ...scheduleTestResult(dir), cut: tested.timedOut && left < TEST_MS, ms: tested.ms };
    }
  } finally { if (tmp) rmSync(tmp, { recursive: true, force: true }); }
  if (arrivals) writeFileSync(join(dir, TIMES_FILE), `${JSON.stringify(await arrivals.stop())}\n`);
  const leftovers = agent === "claude" ? dropSandboxLeftovers(world.brain) : [];
  const raw = readFileSync(traceFile, "utf8");
  const parsed = agent === "claude" ? parseClaude(raw) : parseCodex(raw, { model: codexRolloutModel(codexRollout(login.codex, parseCodex(raw).session) ?? "") });
  if (agent === "codex" && !parsed.reply && existsSync(replyFile)) parsed.reply = readFileSync(replyFile, "utf8");

  const aliases = [...new Set([world.brain, realpathSync(world.brain)])];
  const judged = (trace) => judgeTrace({ parsed: trace, agent, cwd, home: world.home, brain: world.brain, aliases, servers: [...(notion ? ["notion"] : []), ...Object.keys(others)], programGuard: Boolean(programApi) });
  const { calls, warnings, privateText, found, route } = judged(parsed);
  if (testing?.parsed) {
    const second = judged(testing.parsed);
    found.push(...second.found);
    warnings.push(...second.warnings);
    privateText.push(...second.privateText);
  }
  const problems = found.map((p) => p.problem);
  const guard = guardLogOf(callsFile);
  const scheduledRun = scheduled ? { ...scheduledResult(dir), ...(scheduled === "weekly-review" ? { judging: judgingFacts(parsed.calls), row: rowText(parsed.calls) } : {}) } : null;
  const timedOut = ran.timedOut || scheduledRun?.timed_out === true || testing?.cut === true;
  const missing = noAnswer(parsed, ran);
  const unavailable = agentUnavailable({ reply: parsed.reply, error: parsed.error, answered: !missing || (timedOut && Boolean(parsed.reply?.trim())), stderr: existsSync(errFile) ? readFileSync(errFile, "utf8").slice(-2000) : "" });
  const error = unavailable ? `agent unavailable: ${unavailable}` : timedOut ? `timed out after ${Math.round(timeoutMs / 1000)} s` : missing;
  const session = {
    agent: parsed.agent, models: parsed.models, prompt, cwd, exit: ran.exit, timed_out: timedOut, ms: ran.ms + (testing?.ms ?? 0), error, ...(unavailable ? { unavailable } : {}), reply: parsed.reply,
    isolation: { problems, mcp_servers: parsed.init?.mcp_servers ?? null, skills: parsed.init?.skills ?? null },
    notion: { mcp_calls: route.calls.length, refused_in_trace: route.calls.filter((c) => c.error).length, too_large_in_trace: tooLargeOf(parsed), guard },
    ...(connected ? { connectors: connectorCallsOf(connectorCalls), helpers: helpersOf(parsed), mailBodies: mailBodiesOf(parsed) } : {}),
    ...(scheduledRun ? { scheduled: scheduledRun } : {}),
    ...(testing ? { schedule_test: { result: testing.result, refused: testing.refused, reply: testing.parsed?.reply ?? null } } : {}),
    warnings, private_text: privateText, usage: parsed.usage, sandbox_leftovers_removed: leftovers,
    calls: calls.map((c) => ({ id: c.id, tool: c.tool, kind: c.kind, reason: c.reason, input: c.input })),
  };
  writeFileSync(join(dir, "reply.md"), parsed.reply ?? "");
  writeFileSync(join(dir, "session.json"), JSON.stringify(session, null, 2) + "\n");
  return { session, parsed };
}
