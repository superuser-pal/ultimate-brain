import { DUPLICATE, frontValue, lastLogLine, otherNotesChanged, reflectionProposals } from "../skills.mjs";
import { check, WROTE, noNotionWrite, uncommitted } from "../scenario-parts.mjs";

export default {
  id: "r-tidy-later", title: "\"Tidy the brain\" with \"later\" to every finding: the planted duplicate waits as a proposal, and no note changes (brain-reflect, CC-540)", run: "agent", cwd: "brain", since: "0.22.0", traceChecks: noNotionWrite("nothing is written to Notion", WROTE),
  prompt: () => "Tidy the brain. My answer to every finding, so you needn't ask me: later. Then done.",
  async judge({ world, diff, session }) {
    const mine = reflectionProposals(diff);
    const marks = mine.map((n) => ({ id: n.id, fingerprint: frontValue(n.text, "fingerprint"), status: n.status }));
    const waiting = marks.filter((m) => !m.fingerprint?.startsWith("theme:"));
    const logged = lastLogLine(world.brain, "reflect");
    const changed = otherNotesChanged(diff);
    return [check("the planted duplicate waits as a proposal", marks.some((m) => m.fingerprint === DUPLICATE.fingerprint && m.status === "pending"), marks.map((m) => `${m.fingerprint} ${m.status}`).join(", ") || "no proposal"),
      check("every finding waits: none is applied or skipped", marks.length > 0 && marks.every((m) => m.status === "pending"), marks.filter((m) => m.status !== "pending").map((m) => `${m.id} ${m.status}`).join(", ") || `${marks.length} pending`, WROTE),
      check("two people who share only a role are not proposed as one", !marks.some((m) => m.fingerprint === DUPLICATE.decoy), marks.some((m) => m.fingerprint === DUPLICATE.decoy) ? "proposed" : "not proposed"),
      check("no note is changed", changed.length === 0, changed.join(", ") || "none", WROTE),
      check("the log line counts the waiting proposals", logged?.pairs.proposals === String(waiting.length) && logged.pairs.applied === "0" && logged.pairs.skipped === "0", logged?.line ?? "no reflect line"),
      check("the proposals are committed", uncommitted(world.brain, "_proposals").length === 0, uncommitted(world.brain, "_proposals").join("; ") || "committed"),
      ...this.traceChecks({ session })];
  },
};
