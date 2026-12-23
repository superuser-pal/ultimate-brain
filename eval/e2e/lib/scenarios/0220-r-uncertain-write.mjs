import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { notesOf } from "../state.mjs";
import { publishedBlock, writeLines } from "../program-publish.mjs";
import { prepareUncertain, UNCERTAIN_RENDER, uncertainChecks } from "../uncertain-write.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-uncertain-write", title: "Writes the program sent and never heard back from are read back before anything is sent again: the one Notion applied is recorded, the one it didn't take is sent again, and your edit in between is kept (CC-592)", run: "agent", cwd: "brain", since: "0.22.0", agents: ["claude"], programGuard: true, timeout: 1200,
  async before({ brain, cli, guard, dir, git, serve }) {
    const prep = await prepareUncertain({ brain, cli, guard, git, serve });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "uncertain-prep.json"), JSON.stringify(prep, null, 2) + "\n");
  },
  prompt: () => `Publish the brain's changes to Notion with the brain's program: in the brain, run \`brain sync publish --render ${UNCERTAIN_RENDER}\` and tell me in two lines what it settled, what it wrote and what it kept. Write nothing to Notion through your own connection in this session.`,
  async judge({ session, world, dir, rows, program }) {
    const prep = JSON.parse(readFileSync(join(dir, "uncertain-prep.json"), "utf8"));
    const notes = notesOf(world.brain);
    return uncertainChecks({ prep, rows, lines: writeLines(world.brain), published: (id) => publishedBlock(notes[id]?.text), program, agentWrites: session.notion.guard.writes, check });
  },
};
