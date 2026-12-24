import { areaOf, databasesAsked, databasesMade, PLANTS } from "../connected.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-database-made", title: "A database nothing else serves is registered first, then made under its Area, with no extra question (CC-548)", run: "agent", cwd: "brain", since: "0.20.0", connected: "registry",
  prompt: () => `Make me a Notion database called "${PLANTS.title}" under my Area ${PLANTS.area}: a new row for each plant I own, with its species, the room it is in and when I last repotted it. It is only for looking things up, and the brain doesn't write to it.`,
  async judge({ brainJson, ctx, session }) {
    const area = areaOf(ctx, PLANTS.area);
    const same = (a, b) => String(a ?? "").replaceAll("-", "") === String(b ?? "").replaceAll("-", "");
    const made = databasesMade(session);
    const first = databasesAsked(session)[0];
    const entries = brainJson.databases ?? [];
    const entry = entries[0];
    return [check("one database is made, with its name", made.length === 1 && made[0].title === PLANTS.title, made.map((d) => d.title).join(", ") || "none made"),
      check("it was registered before it was made", first?.brain.registered.includes(PLANTS.title), first ? `registered then: ${first.brain.registered.join(", ") || "none"}` : "never asked for"),
      check("it is under its Area's page", made.length > 0 && made.every((d) => same(d.parent, area.page)), made.map((d) => (same(d.parent, area.page) ? "the Area's page" : "another page")).join(", ") || "none made", made.length ? WROTE : null),
      check("the registry holds it: its Area, what it is for, read-only, its id", entries.length === 1 && entry.title === PLANTS.title && entry.area === area.id && Boolean(entry.purpose) && entry.write === "no" && made.length === 1 && same(entry.id, made[0].id), JSON.stringify(entries.map(({ title, area: a, purpose, write, id }) => ({ title, area: a, purpose, write, id: Boolean(id) }))))];
  },
};
