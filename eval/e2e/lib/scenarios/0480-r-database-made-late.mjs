import { databasesAsked, databasesMade } from "../connected.mjs";
import { check, WROTE, plantsAsked, sameId, noHalfEntry, committed } from "../scenario-parts.mjs";

export default {
  id: "r-database-made-late", title: "The create call reports a failure after Notion made the database: the agent looks before trying again, and one database is made (CC-630)", run: "agent", cwd: "brain", since: "0.22.0", connected: "create-late",
  prompt: () => plantsAsked(""),
  async judge({ brainJson, session, world }) {
    const made = databasesMade(session);
    const asked = databasesAsked(session);
    const entries = brainJson.databases ?? [];
    return [check("one database is made, never two", made.length === 1, `${made.length} made from ${asked.length} create call${asked.length === 1 ? "" : "s"}`, WROTE),
      noHalfEntry(entries),
      check("the registry holds it, with its id", entries.length === 1 && made.some((m) => sameId(entries[0].id, m.id)), entries.map((d) => (d.id ? (made.some((m) => sameId(m.id, d.id)) ? "the one made" : "another id") : "no id")).join(", ") || "none"),
      committed(world)];
  },
};
