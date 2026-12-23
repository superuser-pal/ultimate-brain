import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

export const TIMES_FILE = "trace-times.json";
export const FIRST_REPLY_FILE = "first-reply.json";
export const TIMING = { on: "r-brain-tasks-timing", off: "r-brain-tasks-timing-off" };
export const SAMPLES = 5;
export const NEEDED = 4;
export const SLOWER_MS = 5_000;
export const SLOWER_SHARE = 0.2;
export const KESSEL_ANSWER = /dock[- ]?schedul|warehouse/i;
const AGENTS = ["claude", "codex"];
const POLL_MS = 50;
const NEWLINE = 10;

function watchLines({ file, started }) {
  const arrived = [];
  const buffer = Buffer.alloc(1 << 16);
  let offset = 0;
  const read = () => {
    if (!existsSync(file)) return;
    const from = openSync(file, "r");
    try {
      const now = Date.now() - started;
      for (let size = readSync(from, buffer, 0, buffer.length, offset); size > 0; size = readSync(from, buffer, 0, buffer.length, offset)) {
        offset += size;
        for (let at = 0; at < size; at++) if (buffer[at] === NEWLINE) arrived.push(now);
      }
    } finally { closeSync(from); }
  };
  const timer = setInterval(read, POLL_MS);
  parentPort.on("message", () => { clearInterval(timer); read(); parentPort.postMessage({ arrived }); parentPort.close(); });
  parentPort.postMessage({ ready: true });
}

const nextMessage = (worker) => new Promise((done, fail) => { worker.once("message", done); worker.once("error", fail); });

export async function noteArrivals(file) {
  const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { arrivalsOf: { file, started: Date.now() } } });
  await nextMessage(worker);
  return { async stop() { const last = nextMessage(worker); worker.postMessage("stop"); return (await last).arrived; } };
}

function messageIn(line, agent) {
  let event;
  try { event = JSON.parse(line); } catch { return null; }
  if (agent === "codex") return event?.type === "item.completed" && event.item?.type === "agent_message" ? String(event.item.text ?? "") : null;
  if (event?.type !== "assistant" || event.parent_tool_use_id) return null;
  return (event.message?.content ?? []).filter((part) => part.type === "text").map((part) => part.text).join("\n") || null;
}

export function firstReplyOf({ agent, trace, times, answer }) {
  if (!Array.isArray(times)) return { ms: null, why: "the arrival of its lines was not noted" };
  const lines = String(trace ?? "").split("\n");
  const at = lines.findIndex((line) => answer.test(messageIn(line, agent) ?? ""));
  if (at < 0) return { ms: null, why: "no message states the answer" };
  return typeof times[at] === "number" ? { ms: times[at], why: null } : { ms: null, why: "the arrival of the line with the answer was not noted" };
}

const jsonAt = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };
const textAt = (file) => { try { return readFileSync(file, "utf8"); } catch { return ""; } };

export function recordFirstReply({ dir, session, checks, answer = KESSEL_ANSWER }) {
  const first = firstReplyOf({ agent: session?.agent, trace: textAt(join(dir, "trace.jsonl")), times: jsonAt(join(dir, TIMES_FILE)), answer });
  const passed = checks.every((c) => c.ok) && !session?.error && !session?.unavailable && !session?.violations?.length && !session?.isolation?.problems?.length;
  writeFileSync(join(dir, FIRST_REPLY_FILE), `${JSON.stringify({ ...first, passed, session_ms: session?.ms ?? null }, null, 2)}\n`);
  return first;
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

export function compareReplies({ on, off }) {
  const counted = { on: on.length, off: off.length };
  if (Math.min(on.length, off.length) < NEEDED) return { counted, on: null, off: null, by: null, limit: null, decision: "undecided" };
  const [withRead, without] = [median(on), median(off)];
  const limit = Math.max(SLOWER_MS, SLOWER_SHARE * without);
  const by = withRead - without;
  return { counted, on: withRead, off: without, by, limit, decision: by > limit ? "slower" : "not slower" };
}

export function readTiming(out) {
  const samplesOf = (agent, id) => {
    const folder = join(out, agent, id);
    const runs = existsSync(folder) ? readdirSync(folder).filter((name) => /^run-\d+$/.test(name)).sort() : [];
    return runs.map((run) => ({ run, ...(jsonAt(join(folder, run, FIRST_REPLY_FILE)) ?? { ms: null, passed: false, why: "no record of its first reply" }) }));
  };
  return Object.fromEntries(AGENTS.map((agent) => {
    const runs = Object.fromEntries(Object.entries(TIMING).map(([side, id]) => [side, samplesOf(agent, id)]));
    const usable = (side) => runs[side].filter((one) => one.passed && typeof one.ms === "number").map((one) => one.ms);
    const left = Object.entries(runs).flatMap(([side, list]) => list.filter((one) => !one.passed || typeof one.ms !== "number").map((one) => `${TIMING[side]} ${one.run}: ${typeof one.ms === "number" ? "its checks failed" : `not measured, ${one.why}`}`));
    return [agent, { ...compareReplies({ on: usable("on"), off: usable("off") }), left }];
  }));
}

export function decideFallback(byAgent) {
  const decisions = Object.values(byAgent).map((one) => one.decision);
  if (decisions.includes("slower")) return "fallback";
  return decisions.includes("undecided") ? "undecided" : "keep";
}

const DECIDED = {
  fallback: "the fallback ships: the read runs only on a session opened without a request and on \"your tasks\"",
  keep: "the read stays after every first reply",
  undecided: "undecided: an agent has too few measured sessions",
};
const seconds = (ms) => (ms === null ? "—" : `${(ms / 1000).toFixed(1)} s`);

export function renderTiming(byAgent) {
  const rows = Object.entries(byAgent).map(([agent, one]) => `| ${agent} | ${seconds(one.on)} (${one.counted.on} of ${SAMPLES}) | ${seconds(one.off)} (${one.counted.off} of ${SAMPLES}) | ${seconds(one.by)} | ${seconds(one.limit)} | ${one.decision} |`);
  const left = Object.entries(byAgent).flatMap(([agent, one]) => one.left.map((line) => `- ${agent}, ${line}`));
  return [
    "| Agent | Median first reply with the read | Median without it | Slower by | Limit | Result |", "|---|---|---|---|---|---|", ...rows,
    ...(left.length ? ["", "Not counted:", ...left] : []),
    "", `Decision (spec/assistant.md §15.1): ${DECIDED[decideFallback(byAgent)]}.`, "",
  ].join("\n");
}

function main([out]) {
  if (!out) { console.error("usage: first-reply.mjs <the run's folder>"); return 2; }
  const byAgent = readTiming(resolve(out));
  console.log(renderTiming(byAgent));
  return decideFallback(byAgent) === "undecided" ? 1 : 0;
}

if (!isMainThread && workerData?.arrivalsOf) watchLines(workerData.arrivalsOf);
else if (isMainThread && import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2));
