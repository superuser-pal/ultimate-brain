import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { recordedTasks } from "../ledger.mjs";
import { notesOf } from "../state.mjs";
import { writeLines } from "../program-publish.mjs";
import { keptChecks, prepareKept } from "../kept-tasks.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-kept-tasks", title: "Tasks kept on the computer and sent with no answer are looked for by their backlink before anything is made again: the one Notion made is recorded, the one it didn't take is made once, and the one you renamed is asked about (CC-649)", run: "agent", cwd: "brain", since: "0.22.0", agents: ["claude"], programGuard: true, timeout: 1200,
  async before({ brain, cli, guard, dir }) {
    const prep = await prepareKept({ brain, cli, guard });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "kept-prep.json"), JSON.stringify(prep, null, 2) + "\n");
  },
  prompt: () => "Make the brain's kept tasks in Notion with the brain's program: in the brain, run `brain sync publish --tasks` and tell me in two lines what it made, what it settled and what it would ask me. Don't answer any question for me, and write nothing to Notion through your own connection in this session.",
  async judge({ session, world, dir, rows, program }) {
    const prep = JSON.parse(readFileSync(join(dir, "kept-prep.json"), "utf8"));
    const sends = (() => { try { return JSON.parse(readFileSync(join(world.brain, "_runs", "sends.json"), "utf8")).sends; } catch { return []; } })();
    return keptChecks({ prep, rows, lines: writeLines(world.brain), meetingTasks: recordedTasks(notesOf(world.brain)[prep.meeting]?.text), sends, program, agentWrites: session.notion.guard.writes, check });
  },
};
