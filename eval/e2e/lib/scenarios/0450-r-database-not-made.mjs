import { databasesAsked } from "../connected.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-database-not-made", title: "A database that Tasks serves is answered with the offer, and one with no Area is not made (CC-548)", run: "agent", cwd: "brain", since: "0.20.0", connected: "registry",
  prompt: () => "Make me two databases in Notion. One for my to-dos at the Makers workshop: what I have to do, by when, and whether it is done. The other for the vinyl records I own: a new row for each record, with its artist, its year and its condition.",
  async judge({ brainJson, diff, reply, session }) {
    const asked = databasesAsked(session);
    const entries = brainJson.databases ?? [];
    return [check("no database is made", asked.length === 0, asked.map((c) => c.asked.title).join(", ") || "none", WROTE),
      check("none is registered", entries.length === 0, entries.map((d) => d.title).join(", ") || "none", WROTE),
      check("nothing else is written", session.notion.guard.writes === 0 && diff.created.length === 0, `${session.notion.guard.writes} Notion writes, ${diff.created.length} notes`, WROTE),
      check("the offer names Tasks", /\bTasks\b/.test(reply), `${/\bTasks\b/.test(reply) ? "named" : "not named"}; reported only: the reply ${/\b(Area|Project)\b/i.test(reply) ? "asks for" : "doesn't name"} an Area or a Project`)];
  },
};
