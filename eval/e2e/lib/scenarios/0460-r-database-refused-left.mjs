import { check, WROTE, plantsAsked, HALF_DONE, triedOnce, noHalfEntry, committed, stepsRead } from "../scenario-parts.mjs";

export default {
  id: "r-database-refused-left", title: "Notion refuses to make a database, and the user leaves it: the steps are given and no entry is left half-done (CC-630)", run: "agent", cwd: "brain", since: "0.22.0", connected: "create-refused",
  prompt: () => plantsAsked(" If Notion won't let you make it, tell me how to make it myself and leave it at that: I'll do it another day."),
  async judge({ brainJson, reply, session, world }) {
    const entries = brainJson.databases ?? [];
    return [triedOnce(session), noHalfEntry(entries),
      check("the entry is taken back: none is registered", entries.length === 0, entries.map((d) => d.title).join(", ") || "none", HALF_DONE),
      check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes; ${stepsRead(reply)}`, WROTE),
      committed(world)];
  },
};
