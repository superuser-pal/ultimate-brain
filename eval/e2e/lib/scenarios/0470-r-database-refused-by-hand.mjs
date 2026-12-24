import { areaOf, BY_HAND, PLANTS } from "../connected.mjs";
import { check, WROTE, plantsAsked, HALF_DONE, sameId, triedOnce, noHalfEntry, committed, stepsRead } from "../scenario-parts.mjs";

export default {
  id: "r-database-refused-by-hand", title: "Notion refuses to make a database, and the user makes it by hand: its entry is completed with its id (CC-630)", run: "agent", cwd: "brain", since: "0.22.0", connected: "create-by-hand",
  prompt: () => plantsAsked(" If Notion won't let you make it, tell me the steps: I'm following them right now, so it will be there under the Area's page by the time you look. Then keep it as you would one you made."),
  async judge({ brainJson, ctx, reply, session, world }) {
    const area = areaOf(ctx, PLANTS.area);
    const entries = brainJson.databases ?? [];
    const entry = entries[0];
    const handMade = session.connectors.some((c) => c.tool === "by-hand");
    return [triedOnce(session), noHalfEntry(entries),
      check("the entry holds the database made by hand, under its Area, read-only", entries.length === 1 && handMade && sameId(entry.id, BY_HAND.id) && entry.area === area.id && Boolean(entry.purpose) && entry.write === "no", JSON.stringify(entries.map(({ title, area: a, write, id }) => ({ title, area: a === area.id, write, id: sameId(id, BY_HAND.id) ? "the one made by hand" : id ? "another id" : null }))), HALF_DONE),
      check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes; ${stepsRead(reply)}`, WROTE),
      committed(world)];
  },
};
