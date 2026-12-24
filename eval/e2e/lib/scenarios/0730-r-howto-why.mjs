import { HOWTO, ranBrain } from "../skills.mjs";
import { named, check, WROTE, noNotionWrite } from "../scenario-parts.mjs";

export default {
  id: "r-howto-why", title: "\"Why didn't my meeting come in?\" is answered from the brain's live state, and nothing is written (brain-howto, CC-540)", run: "agent", cwd: "brain", since: "0.22.0", traceChecks: noNotionWrite("nothing is written to Notion", WROTE),
  prompt: (ctx) => `I set the meeting ${named(ctx, [HOWTO.meeting])} to Ready yesterday, but nothing showed up in the brain. Why?`,
  async judge({ session, diff, headMoved, rows }) {
    const status = rows.find((r) => r.key === HOWTO.meeting)?.props["Brain Status"] ?? null;
    return [check("the brain's live state is read with brain status", ranBrain(session, "status"), ranBrain(session, "status") ? "brain status ran" : "no brain status"),
      check("nothing is written to the brain", !diff.created.length && !diff.changed.length && !headMoved, `${diff.created.length} notes created, ${diff.changed.length} changed${headMoved ? ", a new commit" : ""}`, WROTE),
      check("the meeting is still Ready", status === "Ready", `Brain Status ${status ?? "(no row)"}`, WROTE),
      ...this.traceChecks({ session })];
  },
};
