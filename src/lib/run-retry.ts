import { openWriteRecord } from "./notion-write.ts";
import type { Run, RunLog } from "./run-log.ts";
import { inputsTexts } from "../text/status.ts";
import { wordRead } from "../text/words.ts";

const AN_HOUR_MS = 60 * 60_000;
const CUT_SHORT: ReadonlySet<string> = new Set(["timeout", "died", "exit"]);

interface SlotLine { pairs: Record<string, string | undefined> }

function failuresOf(lines: readonly SlotLine[], slot: string): string[] {
  const at = Date.parse(slot);
  const line = [...lines].reverse().find((entry) => Date.parse(entry.pairs.slot ?? "") === at);
  return (line?.pairs.failures ?? "").split(";").map((part) => part.trim()).filter((part) => part !== "");
}

function named(failures: readonly string[], place: "login" | "unreachable"): boolean {
  const { en, es } = inputsTexts.all;
  return failures.some((failure) => wordRead({ place: { en: en.places[place], es: es.places[place] } }, failure) !== undefined);
}

async function leftWritesUnsettled(root: string, run: Run): Promise<boolean> {
  try {
    const record = await openWriteRecord(root, () => new Date());
    const started = Date.parse(run.started);
    return record.open().some((write) => Date.parse(String(write.sending?.at ?? write.at)) >= started);
  } catch {
    return false;
  }
}

export async function retryOf(root: string, log: RunLog, lines: readonly SlotLine[], now: Date): Promise<Date | null> {
  const last = log.runs.filter((run) => run.outcome !== "paused" && run.outcome !== "running").at(-1);
  if (last === undefined || last.ended === null || last.retry === true) return null;
  if (log.runs.some((run) => run.slot === last.slot && run.retry === true)) return null;
  if (log.dismissed_to !== null && Date.parse(log.dismissed_to) >= Date.parse(last.slot)) return null;
  if (now.getTime() - Date.parse(last.ended) < AN_HOUR_MS) return null;
  if (last.check === "outside" || last.check === "unknown") return null;
  if (last.outcome === "waiting" || last.outcome === "not-run") return null;
  const failures = failuresOf(lines, last.slot);
  if (named(failures, "login")) return null;
  const cutShort = last.outcome === "failed" && CUT_SHORT.has(last.reason ?? "");
  const eligible = cutShort || named(failures, "unreachable") || ((last.outcome !== "failed" || last.reason === undefined) && await leftWritesUnsettled(root, last));
  return eligible ? new Date(Date.parse(last.slot)) : null;
}
