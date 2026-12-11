import type { Warning } from "./command.ts";
import { countsOf, failuresOf, isComplete } from "./inputs-counts.ts";
import { lastTouched, readLedgers, updateLedger, type Ledger } from "./inputs-ledger.ts";
import { catchUpSlot } from "./run-slot.ts";

type Pair = [string, string];

const LEDGER_KEYS = new Set(["inputs", "left", "skipped", "open", "failed", "failures", "complete"]);
const MARK_TRIES = 5;

export async function ledgerToLog(root: string, unattended: boolean, env: NodeJS.ProcessEnv): Promise<Ledger | undefined> {
  const slot = unattended ? catchUpSlot(env) : null;
  return lastTouched((await readLedgers(root)).ledgers, (ledger) => !ledger.logged
    && (unattended ? ledger.mode === "unattended" && (slot === null || ledger.slot === slot) : ledger.mode === "attended" && ledger.only === null));
}

export function unattendedPairs(given: readonly Pair[], ledger: Ledger | undefined, waiting: number): Pair[] {
  const wait: Pair = ["waiting", String(waiting)];
  const others = given.filter(([key]) => key !== "waiting");
  if (ledger === undefined) {
    const pairs = others.filter(([key]) => key !== "complete");
    const failed = pairs.findIndex(([key]) => key === "failed");
    pairs.splice(failed === -1 ? pairs.length : failed, 0, wait);
    const last = Math.max(...["waiting", "failed", "failures"].map((name) => pairs.findIndex(([key]) => key === name)));
    pairs.splice(last + 1, 0, ["complete", "no"]);
    return pairs;
  }
  const counts = countsOf(ledger);
  const failures = failuresOf(ledger);
  const isMode = ([key]: Pair) => key === "mode";
  return [
    ...others.filter(isMode),
    ["inputs", String(counts.inputs)], ["left", String(counts.left)], ["skipped", String(counts.skipped)], ["open", String(counts.open)], wait, ["failed", String(counts.failed)],
    ...(failures.length === 0 ? [] : [["failures", failures.join("; ")] as Pair]),
    ["complete", isComplete(ledger) ? "yes" : "no"],
    ...others.filter((pair) => !isMode(pair) && !LEDGER_KEYS.has(pair[0])),
  ];
}

export const LEDGER_MISSING: Warning = { code: "LEDGER_MISSING", message: "This run has no ledger of its inputs: the line has the counts as given, and complete=no" };
const LEDGER_NOT_CLOSED: Warning = { code: "LEDGER_NOT_CLOSED", message: "The line is written, but the run's ledger couldn't be marked as logged. Don't log this run again" };

export async function markLogged(root: string, id: string): Promise<Warning[]> {
  for (let tries = 0; tries < MARK_TRIES; tries += 1) {
    try {
      const read = await readLedgers(root);
      const ledger = read.ledgers.find((entry) => entry.id === id);
      if (ledger === undefined) break;
      await updateLedger(root, read, { ...ledger, logged: true });
      return [];
    } catch {}
  }
  return [LEDGER_NOT_CLOSED];
}
