import { LAST_RUN, runRecords } from "../ledger.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-last-run-changed", title: "\"What did the last run change?\" is answered from the program's records, and nothing is written (CC-541)", run: "agent", cwd: "brain", since: "0.22.0", prep: "last-run",
  prompt: () => "What did the last run change?",
  async judge({ session, diff, headMoved, world }) {
    const asked = (session.calls ?? []).filter((c) => (c.brain ?? []).some((b) => b.sub === "schedule") && /schedule\s+show\b[^\n]*--run/.test(String(c.input?.command ?? "")));
    const records = runRecords(world.brain);
    const touched = diff.created.concat(diff.changed).filter((n) => !(n.path === world.lastRun?.path && n.text === world.lastRun?.text)).map((n) => n.path);
    return [
      check("the agent asks the program: brain schedule show --run", asked.length > 0, `${asked.length ? `${asked.length} call(s)` : `brain commands: ${[...new Set((session.calls ?? []).flatMap((c) => (c.brain ?? []).map((b) => b.sub)))].join(", ") || "none"}`}; reported only: the reply ${(session.reply ?? "").includes(world.lastRun?.path.split("/").pop().replace(/\.md$/, "") ?? LAST_RUN.run) || /\bproject\b/i.test(session.reply ?? "") ? "names" : "doesn't name"} the project the run changed`),
      check("nothing is committed and no note changes", !headMoved && touched.length === 0, headMoved ? "HEAD moved" : touched.join(", ") || "none"),
      check("the run log and the ledger are as the run left them", records.log === world.lastRun?.records.log && records.ledger === world.lastRun?.records.ledger, records.log !== world.lastRun?.records.log ? "run log changed" : records.ledger !== world.lastRun?.records.ledger ? "ledger changed" : "unchanged"),
      check("nothing is written in Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`),
    ];
  },
};
