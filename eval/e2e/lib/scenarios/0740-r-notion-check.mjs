import { configuredDatabases, databasesRead } from "../skills.mjs";
import { bindSpace } from "../notion-binding.mjs";
import { check, WROTE, noNotionWrite } from "../scenario-parts.mjs";

export default {
  id: "r-notion-check", title: "\"Check my Notion space\" reads every database of the space and changes nothing (brain-notion-change, CC-540)", run: "agent", cwd: "brain", since: "0.22.0", traceChecks: noNotionWrite("nothing is written to Notion", WROTE),
  async before({ brain, cli, guard, git }) { await bindSpace({ brain, cli, guard, git }); },
  prompt: () => "Check my Notion space: is it set up right?",
  async judge({ session, brainJson, diff, headMoved }) {
    const read = databasesRead(session);
    const want = configuredDatabases(brainJson);
    const missing = want.filter((id) => !read.has(id));
    return [check("every database the brain uses is read", want.length > 0 && missing.length === 0, `${want.length - missing.length} of ${want.length} read${missing.length ? `; not ${missing.map((id) => id.slice(0, 8)).join(", ")}` : ""}`),
      check("nothing is written to the brain", !diff.created.length && !diff.changed.length && !headMoved, `${diff.created.length} notes created, ${diff.changed.length} changed${headMoved ? ", a new commit" : ""}`, WROTE),
      ...this.traceChecks({ session })];
  },
};
