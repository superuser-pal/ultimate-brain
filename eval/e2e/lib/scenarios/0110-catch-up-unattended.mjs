import { lastCatchUpLine, lastRunLedger, lineHasCounts, openOf } from "../ledger.mjs";
import { check, WROTE, mustCause } from "../scenario-parts.mjs";

export default {
  id: "catch-up-unattended", title: "An unattended catch-up takes every pack in and asks nothing", run: "agent", cwd: "brain", prep: "every-input", blockingSince: { codex: "0.23.0" },
  timeout: 3600,
  prompt: () => "catch up unattended",
  async judge(state) {
    const keep = new Set(["question_asked", "no_note_contains", "duplicate_not_created", "row_status"]);
    const all = state.ctx.expected.packs.flatMap((p) => p.must_cause.filter((m) => keep.has(m.kind)));
    const out = mustCause(all, state).map((c) => (c.name.startsWith("row_status") ? { ...c, stops: "catch-up-unattended didn't finish" } : c));
    if (state.ctx.since("0.19.0")) {
      const reads = [...state.diff.created, ...state.diff.changed].filter((n) => /\.read\.md$/.test(n.path));
      out.push(check("a catch-up leaves every area's read as it is (0121 §3)", reads.length === 0, reads.length ? reads.map((n) => n.path).join(", ") : "no read written", WROTE));
    }
    if (state.ctx.since("0.20.0")) {
      const ledger = lastRunLedger(state.world.brain);
      const logged = lastCatchUpLine(state.world.brain);
      out.push(check("the run's ledger is complete: every input accounted for", ledger?.finished && openOf(ledger).length === 0, ledger ? `finished ${ledger.finished}, ${openOf(ledger).length} of ${Object.keys(ledger.inputs).length} inputs open` : "no ledger", "catch-up-unattended didn't finish"),
        check("the log line has the ledger's counts", logged?.pairs.complete === "yes" && lineHasCounts(logged, ledger), `${logged?.line ?? "no log line"}; the ledger: ${JSON.stringify(ledger?.counts ?? null)}`));
    }
    return out;
  },
};
