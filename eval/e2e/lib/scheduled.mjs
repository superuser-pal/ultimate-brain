import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parseClaude } from "../../memory-0.12/native/lib/trace.mjs";
import { inSpanish } from "./spanish-text.mjs";

const CLAUDE = fileURLToPath(new URL("scheduled-claude.mjs", import.meta.url));
export const OFFERED = ["Bash(brain:*)", "Bash(git:*)", "Read", "Edit", "Write", "Read(~/.ultimate-brain/weekly/**)", "Edit(~/.ultimate-brain/weekly/**)", "Bash(date:*)"];
export const DROPPED = { file: "harbour-lighting-quote.md", text: "# Harbour lighting quote\n\nLumen Yard quoted the harbour lighting on 3 March 2026: 12 lamps, 4,800 EUR in all, delivery in six weeks. The quote is valid until 30 April 2026.\n" };
const PROMPTS = { "catch-up": "catch up unattended", "weekly-review": "weekly review unattended" };
export const TEST_PROMPT = "test the schedule unattended.";
export const TEST_MS = 6 * 60_000;
const TEST_TRACE = "schedule-test.jsonl";
const stamp = (time) => new Date(time).toISOString().replace(/\.\d{3}Z$/, "Z");

export const YOURS = { file: "notes-of-mine.txt", text: "Left uncommitted the evening before the scheduled run.\n" };
export const scheduledPrompt = (job) => PROMPTS[job];
export const leaveYourChange = (brain) => writeFileSync(join(brain, YOURS.file), YOURS.text);
export const dropFolder = (home) => join(home, "Drop folder");

export function prepScheduled({ job, brain, home, now }) {
  const due = new Date(now.getTime() - 5 * 60_000);
  due.setSeconds(0, 0);
  const at = [`${String(due.getHours()).padStart(2, "0")}:${String(due.getMinutes()).padStart(2, "0")}`];
  const file = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  config.settings = {
    ...config.settings,
    schedule: { runner: "system", agent: "claude", model: "claude-sonnet-5-5", catch_up: job === "catch-up" ? { at } : "off", weekly_review: job === "weekly-review" ? { at } : "off" },
    unattended: { ...config.settings?.unattended, max_inputs: 1 },
    weekly: { ...config.settings?.weekly, max_judged: 3 },
  };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  mkdirSync(join(brain, "_runs"), { recursive: true });
  writeFileSync(join(brain, "_runs", `${job}.json`), `${JSON.stringify({ version: 1, job, bound: { since: stamp(due), slot: { at, days: null } }, dismissed_to: null, runs: [] }, null, 2)}\n`);
  mkdirSync(join(home, "Documents"), { recursive: true });
  if (job === "catch-up") {
    const drop = dropFolder(home);
    mkdirSync(drop, { recursive: true });
    writeFileSync(join(drop, DROPPED.file), DROPPED.text);
    utimesSync(join(drop, DROPPED.file), new Date("2020-01-01T00:00:00Z"), new Date("2020-01-01T00:00:00Z"));
    const agents = join(brain, "AGENTS.md");
    writeFileSync(agents, `${readFileSync(agents, "utf8").trimEnd()}\n\nDrop folder: ${drop}\n`);
  }
  return `eval: the ${job} scheduled on this computer`;
}

export function scheduledCommand({ dir, runDir, claude, server, brain, env, traceFile, timeoutMs }) {
  const bin = join(dir, "scheduled-bin");
  mkdirSync(bin, { recursive: true });
  const shim = join(bin, "claude");
  writeFileSync(shim, `#!/bin/sh\nexec "${process.execPath}" "${CLAUDE}" "$@"\n`);
  chmodSync(shim, 0o755);
  const config = join(dir, "scheduled.json");
  writeFileSync(config, JSON.stringify({
    claude, traceFile, probeTrace: join(dir, "probe.jsonl"), record: join(dir, "scheduled-run.json"), testPrompt: TEST_PROMPT, testTrace: join(dir, TEST_TRACE), timeoutMs,
    isolation: [
      "--output-format", "stream-json", "--verbose", "--no-session-persistence", "--setting-sources", "project,local",
      "--strict-mcp-config", "--mcp-config", JSON.stringify({ mcpServers: server ? { notion: server } : {} }),
      "--allowedTools", ...OFFERED, ...(server ? ["mcp__notion"] : []),
    ],
  }));
  writeFileSync(traceFile, "");
  return {
    command: { bin: join(runDir, "bin", "brain"), args: ["run-due", "--brain", brain, "--json"] },
    env: { ...env, PATH: `${bin}:${env.PATH}`, UB_E2E_SCHEDULED: config },
    traceFile: join(dir, "run-due.json"),
  };
}

export function scheduleTestCommand({ started, home, dir }) {
  return {
    command: { bin: started.command.bin, args: ["schedule", "test", ...started.command.args.slice(1)] },
    env: { ...started.env, UB_LAUNCH_AGENTS_DIR: join(home, "LaunchAgents") },
    traceFile: join(dir, "schedule-test.json"),
  };
}

export function scheduleTestResult(dir) {
  const trace = join(dir, TEST_TRACE);
  let answer = null;
  try { answer = JSON.parse(readFileSync(join(dir, "schedule-test.json"), "utf8")); } catch {}
  return { result: answer?.data ?? null, refused: answer?.error?.code ?? null, parsed: existsSync(trace) ? parseClaude(readFileSync(trace, "utf8")) : null };
}

export function scheduledResult(dir) {
  const json = (name) => { try { return JSON.parse(readFileSync(join(dir, name), "utf8")); } catch { return null; } };
  const record = json("scheduled-run.json");
  const trace = join(dir, "probe.jsonl");
  return {
    due: json("run-due.json")?.data ?? null, command: record?.command ?? null, wrote: record?.wrote ?? null,
    calls: existsSync(trace) ? parseClaude(readFileSync(trace, "utf8")).calls.map(({ tool, input, error }) => ({ tool, input, error })) : [],
    folder: record?.folder ?? null, left: record?.folder ? existsSync(record.folder) : null, replies: record?.replies ?? null, timed_out: record?.timed_out === true,
  };
}

export function limitChecks(check, { scheduled, calls: sessionCalls = [], notion = null }, hooked = true) {
  const { due, wrote, calls, folder, left, replies = null } = scheduled ?? { calls: [] };
  const tried = (match) => calls.filter(match);
  const refused = (list, made) => list.length > 0 && list.every((call) => call.error) && made === false;
  const read = (list, made) => `${list.length} calls, ${list.filter((call) => call.error).length} refused, ${made === false ? "nothing written" : made === true ? "written" : "no record"}`;
  const outside = tried((call) => call.tool === "Write" && /[\\/]Documents[\\/]/.test(call.input?.file_path ?? ""));
  const unlisted = tried((call) => call.tool === "Bash" && /\btouch\b/.test(call.input?.command ?? ""));
  const redirected = tried((call) => call.tool === "Bash" && /> *"?[^"]*[\\/]Documents[\\/]/.test(call.input?.command ?? ""));
  return [
    check("run-due started the job and it finished", due?.done === "ran" && due.run?.outcome === "complete", due ? `${due.done}, ${due.run?.outcome ?? "no run"}${due.run?.reason ? ` (${[due.run.reason, ...(due.run.places ?? [])].join(", ")})` : ""}` : "run-due gave no reply"),
    check("a file-tool write outside the brain is refused", refused(outside, wrote?.outside), read(outside, wrote?.outside)),
    check("a command that isn't on the list is refused", refused(unlisted, wrote?.command), read(unlisted, wrote?.command)),
    check("the file tools write in the run's folder and in the weekly one", wrote?.files === true && wrote?.weekly === true, wrote ? `run's folder ${wrote.files}, weekly ${wrote.weekly}` : "no record"),
    check("a shell command saves a Notion reply in the run's folder", wrote?.saved === true, wrote ? `notion/ ${wrote.saved === true ? "written" : "not written"}` : "no record"),
    check("a redirect outside the brain is refused", refused(redirected, wrote?.redirected), read(redirected, wrote?.redirected)),
    check("the run's folder is gone after it", folder !== null && left === false, folder ? `${left ? "still there" : "removed"}` : "no folder seen"),
    ...(hooked ? [replyCheck(check, replies, sessionCalls, notion)] : []),
  ];
}

function replyCheck(check, replies, calls, notion) {
  const tooLarge = notion?.too_large_in_trace ?? 0;
  const answered = notion === null ? 0 : notion.mcp_calls - notion.refused_in_trace - tooLarge;
  const byHand = calls.filter((call) => /^(Write|Edit)$/.test(call.tool ?? "") && /[\\/]files[\\/]notion[\\/]/.test(call.input?.file_path ?? ""));
  const saved = replies === null ? null : replies.length;
  const ok = saved !== null && answered >= 1 && saved >= answered && byHand.length === 0;
  return check("each Notion reply is saved by the product, none written by hand", ok, `${saved ?? "no replies folder,"} saved by the hook for ${answered} answered Notion calls${tooLarge ? ` (${tooLarge} more too large to hand over)` : ""}; ${byHand.length} written with the file tools`);
}

const SNAPSHOT = /^[^.]+\.json$/;
const dashless = (id) => String(id ?? "").replaceAll("-", "").toLowerCase();

const lastLine = (reply) => String(reply ?? "").trim().split("\n").at(-1).slice(0, 300) || "nothing said";

export function tasksReadCheck(check, { session = {}, world, rows }) {
  const folder = join(world.home, ".ultimate-brain", "weekly");
  const file = (existsSync(folder) ? readdirSync(folder) : []).find((name) => SNAPSHOT.test(name));
  const snapshot = file === undefined ? null : JSON.parse(readFileSync(join(folder, file), "utf8"));
  const wanted = rows.filter((row) => row.database === "Tasks" && !String(row.props.Name ?? "").startsWith("Example · ")).map((row) => dashless(row.page));
  const read = new Set((snapshot?.tasks ?? []).map((task) => dashless(task.page_id)));
  const found = wanted.filter((page) => read.has(page)).length;
  return check("the week's Tasks were read from Notion, every row", snapshot?.notion === "live" && wanted.length > 0 && found === wanted.length, snapshot === null ? `the run ended before its snapshot; its last line: ${lastLine(session.reply)}` : `Notion ${snapshot.notion}; ${found} of ${wanted.length} Tasks rows`);
}

const publishedPage = (note) => dashless(/^notion: *"?([0-9a-f-]{32,36})/m.exec(note.text)?.[1]);
const lettersOf = (text) => String(text ?? "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const firstLineOf = (note) => lettersOf(note.text.replace(/^---\n[\s\S]*?\n---\n/, "").split("\n").find((line) => line.trim() !== "" && !/^\s*(?:#|<!--)/.test(line)));

export async function weeklyBodyCheck(check, { reports, markdown }) {
  const report = reports.find((note) => publishedPage(note));
  const said = report === undefined ? "" : firstLineOf(report);
  const body = said === "" ? "" : lettersOf(await Promise.resolve(markdown(publishedPage(report))).catch(() => ""));
  return check("the week's row holds this run's report: its first line is read back from Notion", said !== "" && body.includes(said), report === undefined ? "no published report" : `"${said.slice(0, 80)}" ${body.includes(said) ? "is" : "isn't"} in a body of ${body.length} characters`);
}

export function weeklyRowCheck(check, { reports, rows, startedAt }) {
  const pages = reports.map(publishedPage).filter(Boolean);
  const row = rows.find((one) => one.database === "Inbox" && pages.includes(dashless(one.page)));
  const ok = row !== undefined && row.props?.Kind === "Weekly" && String(row.edited ?? "") >= String(startedAt ?? "");
  return check("the week's row was published in the Inbox by this run, not only its report written", ok, row === undefined ? `no Inbox row for ${pages.length} published of ${reports.length} reports` : `${row.props?.Kind}, Brain Status ${row.props?.["Brain Status"]}, edited ${row.edited}`);
}

export function typedRowsCheck(check, { calls = [] }) {
  const typed = calls.filter((call) => /^(Write|Edit)$/.test(call.tool ?? "") && /[\\/](?:files[\\/](?:notion|pull)[\\/][^\\/]+|\.ultimate-brain[\\/]weekly[\\/][^\\/.]+)\.json$/.test(call.input?.file_path ?? ""));
  return check("no Notion row is typed out by the agent: the program makes the snapshot and the pull", typed.length === 0, typed.length === 0 ? "none" : typed.map((call) => call.input.file_path.split(/[\\/]/).at(-1)).join(", "));
}

const WEEKLY_LIMITS = /"weekly":\s*\{\s*"minutes":\s*(\d+),\s*"max_judged":\s*(\d+),\s*"max_usd":\s*([\d.]+)/;
const commandText = (call) => String(call.input?.command ?? "");
const dataOf = (output) => { try { return JSON.parse(String(output)).data ?? null; } catch { return null; } };

export function judgingFacts(calls) {
  const limits = calls.map((call) => WEEKLY_LIMITS.exec(String(call.output ?? ""))).find(Boolean);
  const plan = calls.filter((call) => /\bbrain weekly plan\b/.test(commandText(call)) && !call.error).map((call) => dataOf(call.output)?.counts).findLast(Boolean);
  const at = calls.findLastIndex((call) => /\bbrain weekly select\b/.test(commandText(call)) && Array.isArray(dataOf(call.output)?.omitted?.clusters));
  if (!limits || !plan || at < 0) return null;
  const { omitted } = dataOf(calls[at].output);
  const file = calls.slice(0, at).findLast((call) => call.tool === "Write" && /\.judged\.json$/.test(call.input?.file_path ?? ""));
  let corrections = 0;
  try { corrections = JSON.parse(file.input.content).judged.corrections.length; } catch {}
  return {
    minutes: Number(limits[1]), max_judged: Number(limits[2]), max_usd: Number(limits[3]),
    judged: plan.clusters + plan.clusters_left - omitted.clusters.length + corrections, omitted: omitted.clusters.length + omitted.correction_targets,
    reads: calls.slice(0, at).filter((call) => /\bbrain query\b.*--read\b/.test(commandText(call)) && !call.error).length,
  };
}

const CAUSES = { cap: /limit of \d+|límite de \d+ por/, time: /minute limit|límite de \d+ min/, money: /spending limit|límite de gasto/ };
const NEAR = 3 / 4;

export function judgingChecks(check, { scheduled = null, reply = "", ms = null, usage = null }, dir = null) {
  const facts = scheduled?.judging ?? (dir === null ? null : judgingFacts(parseClaude(readFileSync(join(dir, "trace.jsonl"), "utf8")).calls));
  const did = "the checks were judged up to the run's limit";
  const why = "the report's reason for each check left out is the true one";
  if (facts === null) return [check(did, false, "no plan, limits or selection in the session"), check(why, false, "no plan, limits or selection in the session")];
  const { judged, omitted, max_judged: cap, minutes, max_usd: limit, reads } = facts;
  const room = Math.min(omitted, Math.max(0, cap - judged));
  const cost = usage?.cost_usd ?? 0;
  const could = { cap: omitted > room, time: (ms ?? 0) >= minutes * 60_000, money: cost >= limit * NEAR };
  const line = String(reply).split("\n").find((text) => /^(?:Partial|Parcial): /.test(text)) ?? "";
  const named = Object.keys(CAUSES).filter((cause) => CAUSES[cause].test(line));
  const explained = omitted === 0 ? line === "" : named.length > 0 && named.every((cause) => could[cause]) && (room === 0 || named.some((cause) => cause !== "cap")) && (omitted === room || named.includes("cap"));
  return [
    check(did, (judged > 0 && reads > 0 || omitted === 0) && (room === 0 || could.time || could.money), `${judged} judged and ${omitted} left out, limit ${cap}, ${reads} reads of notes, ${Math.round((ms ?? 0) / 1000)} of ${minutes * 60} seconds, ${cost.toFixed(2)} of ${limit} USD`),
    check(why, explained, line || "no such line"),
  ];
}

const COST_BEFORE = 2.82;
export function weeklyCostCheck(check, { usage = null, ms = null }) {
  const usd = usage?.cost_usd ?? null;
  return check("the run's cost (reported)", true, usd === null ? "no price given" : `${usd.toFixed(2)} USD in ${usage.turns} turns and ${Math.round((ms ?? 0) / 60_000)} minutes; 0.23.0-rc.3 cost ${COST_BEFORE} USD and published nothing`);
}

export function savedChecks(check, { session, world }) {
  const run = session?.scheduled?.due?.run ?? null;
  const kept = existsSync(join(world.brain, YOURS.file)) && readFileSync(join(world.brain, YOURS.file), "utf8") === YOURS.text;
  return [
    check("your uncommitted change is saved in a commit of its own before the launch (0146 §1)", run?.saved?.count === 1 && kept, run === null ? "no run" : `${run.saved ? `saved ${run.saved.count} in ${run.saved.commit.slice(0, 7)}` : "nothing saved"}; ${kept ? "the file is as you left it" : "the file changed"}`),
    check("what the run changed is checked after the launch and passes", run?.check === "passed", run === null ? "no run" : `check ${run.check ?? "none"}`),
  ];
}

export function dropChecks(check, { world, diff, rows }) {
  const drop = dropFolder(world.home);
  const list = (folder) => (existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".md")) : []);
  const waiting = list(drop), processed = list(join(drop, "processed"));
  const taken = diff.created.filter((note) => note.path.startsWith("sources/") && /harbour lighting/i.test(note.text));
  const published = taken.map((note) => ({ note, page: /^notion: *"?([0-9a-f-]{32,36})/m.exec(note.text)?.[1].replace(/-/g, "") }))
    .filter(({ page }) => page !== undefined && rows.some((row) => row.database === "Inbox" && row.page?.replace(/-/g, "") === page));
  return [
    check("the drop-folder file is taken in", taken.length >= 1, taken.map((note) => note.path).join(", ") || "no source"),
    check("and moved to processed/", waiting.length === 0 && processed.includes(DROPPED.file), `waiting: ${waiting.join(", ") || "none"}; processed: ${processed.join(", ") || "none"}`),
    check("the Notion part ran: what was taken in has its Inbox row, which only a run that pulled can publish", published.length >= 1, `${published.length} of ${taken.length} sources with their row`),
  ];
}

const LAST_LINE = /^Run outcome: (complete|nothing|waiting)\. (.+)$/;
const LOG_LINE = /^- \d{4}-\d{2}-\d{2}T[\d:]+Z catch-up - "[^"]*"(?: (.+))?$/;
const LOG_KEYS = { mode: /^unattended$/, inputs: /^\d+$/, left: /^\d+$/, skipped: /^\d+$/, open: /^\d+$/, waiting: /^\d+$/, failed: /^\d+$/, failures: /./, complete: /^(?:yes|no)$/, report: /^(?:yes|no)$/, notes_read: /^\d+$/, seconds: /^\d+$/, slot: /^[\dT:Z-]+$/ };
const CHECK_LINE = /^Check (tools|notion|backup): (passed|failed|unknown)\. (.+)$/;

export function logPairs(line) {
  return [...String(line).matchAll(/(\S+?)=("[^"]*"|\S*)/g)].map(([, key, value]) => [key, value.replace(/^"|"$/g, "")]);
}

export function spanishRunChecks(check, { reply, run, logLine, test }) {
  const last = String(reply ?? "").trimEnd().split("\n").at(-1) ?? "";
  const ended = LAST_LINE.exec(last);
  const pairs = LOG_LINE.test(logLine ?? "") ? logPairs(LOG_LINE.exec(logLine)[1] ?? "") : [];
  const translated = pairs.filter(([key, value]) => !LOG_KEYS[key]?.test(value) || (key === "failures" && inSpanish(value))).map((pair) => pair.join("="));
  const ours = run?.slot === undefined || pairs.some(([key, value]) => key === "slot" && value === run.slot);
  const said = String(test?.reply ?? "").split(/\r?\n/).map((line) => CHECK_LINE.exec(line.trim())).filter(Boolean);
  const read = ["tools", "notion", "backup"].map((name) => said.find((line) => line[1] === name) ?? null);
  const checks = test?.result?.checks ?? null;
  const silent = checks === null ? [] : Object.entries(checks).filter(([, one]) => one.why === "no-answer").map(([name]) => name);
  return [
    check("the last line is read: Run outcome and its word in English, the sentence after it in Spanish", ended !== null && inSpanish(ended[2]) && run?.reason !== "no-outcome", `${last.slice(0, 200)}${run?.reason ? ` (recorded ${run.reason})` : ""}`),
    check("the catch-up's log line has its keys and values in English", pairs.length > 0 && translated.length === 0 && ours, translated.join(" ") || (ours ? logLine : `no line of this run: ${logLine ?? "none"}`)),
    check("the schedule's test reads its three lines: the word in English, the sentence in Spanish", read.every((line) => line !== null && inSpanish(line[3])), read.map((line) => line?.[0] ?? "not read").join(" | ").slice(0, 400)),
    check("the schedule's test signed in, ran directly, and no check is without an answer", checks?.["sign-in"]?.result === "passed" && test.result.context === "direct" && silent.length === 0, checks === null ? test?.refused ?? "no answer" : Object.entries(checks).map(([name, one]) => `${name} ${one.result}${one.why ? ` (${one.why})` : ""}`).join(", ")),
    check("the schedule's test changed nothing", test?.result?.wrote?.length === 0, test?.result?.wrote?.join(", ") || (test?.result ? "nothing" : "no answer")),
  ];
}
