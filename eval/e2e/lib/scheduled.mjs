import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parseClaude } from "../../memory-0.12/native/lib/trace.mjs";

const CLAUDE = fileURLToPath(new URL("scheduled-claude.mjs", import.meta.url));
export const OFFERED = ["Bash(brain:*)", "Bash(git:*)", "Read", "Edit", "Write", "Read(~/.ultimate-brain/weekly/**)", "Edit(~/.ultimate-brain/weekly/**)", "Bash(date:*)"];
export const DROPPED = { file: "harbour-lighting-quote.md", text: "# Harbour lighting quote\n\nLumen Yard quoted the harbour lighting on 3 March 2026: 12 lamps, 4,800 EUR in all, delivery in six weeks. The quote is valid until 30 April 2026.\n" };
const PROMPTS = { "catch-up": "catch up unattended", "weekly-review": "weekly review unattended" };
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
    claude, traceFile, probeTrace: join(dir, "probe.jsonl"), record: join(dir, "scheduled-run.json"), timeoutMs,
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
