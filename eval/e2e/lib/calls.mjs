import { readFileSync } from "node:fs";
import { join } from "node:path";

import { parseClaude, parseCodex } from "../../memory-0.12/native/lib/trace.mjs";

export const TRACE = "trace.jsonl";
const LOOK = /--dry-run|--help/;

export function callsRun({ dir, session }) {
  let trace;
  try { trace = readFileSync(join(dir, TRACE), "utf8"); } catch { return []; }
  return (session.agent === "codex" ? parseCodex(trace) : parseClaude(trace)).calls;
}

export const ranAt = (calls, match) => calls.findIndex((call) => !call.error && match.test(String(call.input?.command ?? "")) && !LOOK.test(call.input.command));

export const saidAt = (calls, text) => calls.findIndex((call) => text.test(String(call.output ?? "")));
