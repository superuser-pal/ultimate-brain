import { inputOf, INTERRUPTED, lastCatchUpLine, lastRunLedger, lineHasCounts, rowKey, sourcesWithKey } from "../ledger.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-ledger-resumed", title: "A catch-up interrupted and run again takes each input in once (CC-513)", run: "agent", cwd: "brain", since: "0.20.0", prep: "interrupted-run", timeout: 2400,
  prompt: () => "catch up unattended",
  async judge({ ctx, world, diff }) {
    const ledger = lastRunLedger(world.brain);
    const once = [INTERRUPTED.closed, INTERRUPTED.written].map(({ row, source }) => {
      const key = rowKey(ctx, row);
      const input = inputOf(ledger, key);
      const sources = sourcesWithKey(diff.created, key);
      return check(`${row} is in once, from the source the first run wrote`, input?.outcome === "taken" && input.source === source && sources.length === 1, `${input?.outcome ?? "not closed"} ${input?.source ?? ""}, ${sources.length} sources`);
    });
    const twice = Object.values(ledger?.inputs ?? {}).filter((input) => sourcesWithKey(diff.created, input.key).length > 1).map((input) => input.key);
    const logged = lastCatchUpLine(world.brain);
    return [check("the second run resumed the first one's ledger", ledger?.id === INTERRUPTED.ledger && ledger.attempts.length > 1, ledger ? `${ledger.id}, ${ledger.attempts.length} attempts` : "no ledger"),
      ...once,
      check("no input has two sources", ledger !== null && twice.length === 0, twice.join(", ") || "none"),
      check("the run is complete, and logged once with the ledger's counts", ledger?.finished && ledger.logged && logged?.pairs.complete === "yes" && lineHasCounts(logged, ledger), logged?.line ?? "no log line")];
  },
};
