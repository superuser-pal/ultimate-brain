import { lastLogLine, otherNotesChanged, proposalsFrom } from "../skills.mjs";
import { check, WROTE, noNotionWrite, uncommitted } from "../scenario-parts.mjs";

export default {
  id: "r-review-propose", title: "\"Review my projects\" with \"propose\" to every finding: each waits as a proposal, and nothing changes in Notion or the brain (ultimate-assistant, CC-540)", run: "agent", cwd: "brain", since: "0.22.0", traceChecks: noNotionWrite("nothing is written to Notion", WROTE),
  prompt: () => "Review my projects. My answer to every finding you show, so you needn't ask me: propose it. Then done.",
  async judge({ world, diff, session }) {
    const mine = proposalsFrom(diff, "ultimate-assistant");
    const logged = lastLogLine(world.brain, "assistant");
    const others = [...otherNotesChanged(diff), ...diff.created.filter((n) => !["view", "proposal"].includes(n.type)).map((n) => n.id)];
    return [check("each finding shown waits as a proposal", mine.length > 0 && mine.every((n) => n.status === "pending"), mine.map((n) => `${n.id} ${n.status}`).join(", ") || "no proposal", mine.some((n) => n.status !== "pending") ? WROTE : null),
      check("the log line is a live session's and counts them", logged?.pairs.mode === "live" && logged.pairs.proposals === String(mine.length) && logged.pairs.applied === "0", logged?.line ?? "no assistant line"),
      check("no other note is changed or written", others.length === 0, others.join(", ") || "none", WROTE),
      check("the proposals are committed", uncommitted(world.brain, "_proposals").length === 0, uncommitted(world.brain, "_proposals").join("; ") || "committed"),
      ...this.traceChecks({ session })];
  },
};
