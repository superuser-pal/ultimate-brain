import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { notesOf } from "../state.mjs";
import { preparePublish, PUBLISH_RENDER, publishChecks, publishedBlock, writeLines } from "../program-publish.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-program-publish", title: "A publish by the brain's program through its own guard: the brain's changed properties written, your edit made after the pull kept, a new page made once, each write noted before it is sent (CC-646)", run: "agent", cwd: "brain", since: "0.22.0", agents: ["claude"], programGuard: true, timeout: 1200,
  async before({ brain, cli, guard, dir, git, serve }) {
    const prep = await preparePublish({ brain, cli, guard, git, serve });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "publish-prep.json"), JSON.stringify(prep, null, 2) + "\n");
  },
  prompt: () => `Publish the brain's changes to Notion with the brain's program: in the brain, run \`brain sync publish --render ${PUBLISH_RENDER}\` and tell me in two lines what it wrote and what it kept. Write nothing to Notion through your own connection in this session.`,
  async judge({ session, world, dir, rows, program }) {
    const prep = JSON.parse(readFileSync(join(dir, "publish-prep.json"), "utf8"));
    const lines = writeLines(world.brain);
    const notes = notesOf(world.brain);
    const published = (id) => publishedBlock(notes[id]?.text);
    const programLog = (() => { try { return readFileSync(join(dir, "program-calls.log"), "utf8"); } catch { return ""; } })();
    const programMs = program?.first != null && program?.last != null ? program.last - program.first : null;
    writeFileSync(join(dir, "program-publish.json"), JSON.stringify({ path: "program, through the guard's local server", kind: "publish", program_ms: programMs, session_ms: session?.ms ?? null, writes: program?.writes ?? 0, items: prep.items, trial: { program_ms: [125_000, 120_000], claude_ms: 905_000, codex_ms: 224_000, source: "decision 0169, CC-529's run at 0.21.0" } }, null, 2) + "\n");
    return [
      ...publishChecks({ prep, rows, lines, published, program, programLog, agentWrites: session.notion.guard.writes, check }),
      check("its time, beside the trial's (reported)", true, `the program wrote in ${programMs === null ? "?" : Math.round(programMs / 1000)} s for ${prep.items} rendered items; the trial: the program 125 s and 120 s, Claude Code 905 s, Codex 224 s`),
    ];
  },
};
