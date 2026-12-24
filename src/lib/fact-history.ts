import { isDeepStrictEqual } from "node:util";

import { isRecord } from "./input.ts";
import type { Note } from "./notes.ts";

type Entry = Readonly<Record<string, unknown>>;

const CORRECTION = "user-correction:";
const factField = (value: unknown): string => String(value).replace(/^facts\./, "");
const decisionOf = (proposal: Entry): Entry => isRecord(proposal.decision) ? proposal.decision : {};
const decidedAt = (proposal: Entry): number => Date.parse(String(decisionOf(proposal).decided_at));

function chosenValue(proposal: Entry): unknown {
  const decision = decisionOf(proposal);
  if (decision.action === "edit") return decision.value;
  const fix: unknown = decision.action === "fix" && Array.isArray(decision.fixes) ? decision.fixes[0] : undefined;
  return isRecord(fix) ? fix.value : undefined;
}

export function lastCurrentEntry(target: string, field: string, entries: readonly Entry[], proposals: readonly Note[]): Entry | undefined {
  const byId = new Map(proposals.map((proposal) => [proposal.id, proposal.attributes]));
  const disputes = proposals.map((proposal) => proposal.attributes as Entry)
    .filter((proposal) => proposal.kind === "contradiction" && proposal.status === "applied" && proposal.target === target && factField(proposal.field) === field);
  const unmatched = disputes.filter((proposal) => decisionOf(proposal).action === "approve");

  const claimed = (entry: Entry): boolean => {
    const at = unmatched.findIndex((proposal) => isDeepStrictEqual([proposal.after, proposal.from, proposal.source], [entry.value, entry.from, entry.source]));
    if (at === -1) return false;
    const [claim] = unmatched.splice(at, 1);
    return !disputes.some((proposal) => decidedAt(proposal) > decidedAt(claim!) && isDeepStrictEqual(chosenValue(proposal), entry.value));
  };
  const refused = (entry: Entry, next: Entry | undefined): boolean => {
    if (typeof next?.source !== "string" || !next.source.startsWith(CORRECTION)) return false;
    const correctedKind = byId.get(next.source.slice(CORRECTION.length))?.kind;
    return correctedKind !== undefined && correctedKind !== "contradiction" && entry.from === entry.until && entry.until === next.from && entry.learned === next.learned;
  };
  const history = entries.filter((entry) => entry.field === field);
  return history.slice(0, -1).filter((entry, index) => !claimed(entry) && !refused(entry, history[index + 1])).at(-1);
}
