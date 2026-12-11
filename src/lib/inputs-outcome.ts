import { countsOf, failedPlaces, isComplete } from "./inputs-counts.ts";
import { lastTouched, readLedgers } from "./inputs-ledger.ts";

export interface LeftOut { open: number; places: string[] }

export async function leftOutBy(root: string, run: { slot: string; started: string }): Promise<LeftOut | null> {
  const ledger = lastTouched((await readLedgers(root)).ledgers, (entry) => entry.slot === run.slot && entry.attempts.at(-1)! >= run.started);
  if (ledger === undefined) return { open: 0, places: ["all"] };
  return isComplete(ledger) ? null : { open: countsOf(ledger).open, places: failedPlaces(ledger) };
}
