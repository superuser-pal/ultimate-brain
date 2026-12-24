import { readNote, seedTickedRow, tickChecks } from "../weekly-tick.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-weekly-tick", title: "A tick on a Weekly row whose saved item map names a pending proposal: the ticked item is applied to its note (#605, CC-380)", run: "none", since: "0.23.0", reads: ["git"],
  async judge({ cli, world }) {
    const seeded = seedTickedRow(world.brain, cli, new Date().toISOString().replace(/\.\d+Z$/, "Z"));
    return tickChecks(check, seeded, cli, (id) => readNote(world.brain, id));
  },
};
