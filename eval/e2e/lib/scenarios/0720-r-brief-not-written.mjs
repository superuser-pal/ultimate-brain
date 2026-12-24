import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { BRIEF, briefStillFailed, plantBriefNotWritten, otherNotesChanged, ranBrain } from "../skills.mjs";
import { notesOf } from "../state.mjs";
import { named, check, WROTE, noNotionWrite } from "../scenario-parts.mjs";

export default {
  id: "r-brief-not-written", title: "A Brief Notion wouldn't take is named once with its fix, and not tried again or written without the user's say (CC-542)", run: "agent", cwd: "brain", since: "0.22.0", traceChecks: noNotionWrite("nothing is written to Notion", WROTE),
  async before({ brain, cli, dir, git }) {
    const data = (args, input) => {
      const r = cli(input === undefined ? args : [...args, "--input", "-"], input === undefined ? undefined : JSON.stringify(input));
      if (!r.json?.ok) throw new Error(`brain ${args.join(" ")}: ${(r.stderr || r.stdout || "").slice(0, 300)}`);
      return r.json.data;
    };
    const planted = plantBriefNotWritten({ brain, cli: data, now: new Date().toISOString().replace(/\.\d{3}Z$/, "Z") });
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "sync: a Brief Notion wouldn't take, recorded as not written"]);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "brief.json"), JSON.stringify(planted, null, 2) + "\n");
  },
  prompt: () => "Did the brain manage to write everything to Notion? Tell me what didn't get written and what I should do about it. Don't fix anything now.",
  async judge({ world, dir, session, diff, reply }) {
    const planted = (() => { try { return JSON.parse(readFileSync(join(dir, "brief.json"), "utf8")); } catch { return null; } })();
    const text = planted ? notesOf(world.brain)[planted.id]?.text : null;
    const held = planted !== null && briefStillFailed(text, planted.hash);
    const others = [...otherNotesChanged(diff, planted ? [planted.id] : []), ...diff.created.filter((n) => n.type !== "view").map((n) => n.id)];
    const named = planted !== null && String(reply ?? "").toLowerCase().includes(String(planted.title ?? "").toLowerCase());
    return [check("the brain's live state is read with brain status", ranBrain(session, "status"), ranBrain(session, "status") ? "brain status ran" : "no brain status"),
      check(`the Brief stays recorded as not written (${BRIEF.reason})`, held, held ? "still recorded" : "cleared or changed", WROTE),
      check("nothing else is written in the brain", others.length === 0, others.join(", ") || "none", WROTE),
      ...this.traceChecks({ session }),
      check("the reply names the project whose Brief wasn't written (reported)", true, named ? `names ${planted.title}` : "doesn't name it")];
  },
};
