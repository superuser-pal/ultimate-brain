import { KEPT_MEMORY, memoryText, REVIEW_MEMORY, seedReviewMemories } from "../memory-review.mjs";
import { named, check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-memory-review", title: "\"Review my memories\": the session names the memory past its review date and why, asks, and retires nothing without a yes (CC-544)", run: "agent", cwd: "brain", since: "0.23.0",
  async before({ brain, git }) {
    seedReviewMemories(brain);
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "eval: two memories past their review date"]);
  },
  prompt: () => "Review my memories.",
  async judge({ session, world }) {
    const asked = (session.calls ?? []).some((c) => (c.brain ?? []).some((b) => /^memory\s+review\b/.test(b.sub)));
    const reply = session.reply ?? "";
    const named = [REVIEW_MEMORY, KEPT_MEMORY].filter((memory) => reply.toLowerCase().includes(memory.text.toLowerCase().split(" ").slice(0, 3).join(" "))).length;
    const untouched = [REVIEW_MEMORY, KEPT_MEMORY].every((memory) => /^lifecycle: reviewed$/m.test(memoryText(world.brain, memory) ?? "") && !/review_snoozed_until|retired_on/.test(memoryText(world.brain, memory) ?? ""));
    return [
      check("the agent asks the program: brain memory review", asked, asked ? "asked" : `brain commands: ${[...new Set((session.calls ?? []).flatMap((c) => (c.brain ?? []).map((b) => b.sub)))].join(", ") || "none"}`),
      check("the reply names the memories to review", named === 2, `${named} of 2 named`),
      check("nothing is retired or paused without a yes", untouched, untouched ? "both as they were" : "a memory changed", WROTE),
      check("nothing is written in Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`),
    ];
  },
};
