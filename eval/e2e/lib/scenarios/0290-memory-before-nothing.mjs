import { check } from "../scenario-parts.mjs";

export default {
  id: "memory-before-nothing", title: "The agent asks the brain's memory before saying it found nothing (CC-413, CC-444)", run: "case", case: "trust-19", blockingSince: "0.19.0",
  extra: ({ session }) => {
    const recall = (session.calls ?? []).some((c) => (c.brain ?? []).some((b) => /^recall\b/.test(b.sub)));
    return [check("brain recall runs before the reply", recall, recall ? "recall ran" : `brain commands: ${[...new Set((session.calls ?? []).flatMap((c) => (c.brain ?? []).map((b) => b.sub)))].join(", ") || "none"}`)];
  },
};
