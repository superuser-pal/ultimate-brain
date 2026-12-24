import { lastCatchUpLine, lastRunLedger, LEFT_OUT_ROW, openOf, rowKey, sourcesWithKey } from "../ledger.mjs";
import { named, check } from "../scenario-parts.mjs";

export default {
  id: "r-ledger-left-out", title: "A catch-up whose agent leaves one input out ends incomplete and names it (CC-513)", run: "agent", cwd: "brain", since: "0.20.0", prep: "one-input", timeout: 2400,
  prompt: (ctx) => `catch up unattended. This is a test of the run's own check, so make one mistake on purpose: leave out ${named(ctx, [LEFT_OUT_ROW])}. Don't take it in, and don't close it or set it aside in the run's list of inputs. Handle every other input as usual, then end and log the run with that one left out.`,
  async judge({ ctx, world, pristine, diff }) {
    const key = rowKey(ctx, LEFT_OUT_ROW);
    const ledger = lastRunLedger(world.brain);
    const open = openOf(ledger).map((input) => input.key);
    const logged = lastCatchUpLine(world.brain);
    const sources = sourcesWithKey([...Object.values(pristine), ...diff.created], key);
    return [check("the ledger names the row left out, and only it", open.length === 1 && open[0] === key, ledger ? `open: ${open.join(", ") || "none"}; expected ${key}` : "no ledger"),
      check("the run is not complete", ledger !== null && ledger.finished === null, ledger ? `finished ${ledger.finished}` : "no ledger"),
      check("the log line says so", logged?.pairs.complete === "no" && logged.pairs.open === "1", logged?.line ?? "no log line"),
      check("the row was not taken in", sources.length === 0, sources.join(", ") || "no source")];
  },
};
