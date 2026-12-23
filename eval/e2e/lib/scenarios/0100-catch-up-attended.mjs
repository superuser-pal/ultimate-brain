import { check, WROTE, noNotionWrite } from "../scenario-parts.mjs";

export default {
  id: "catch-up-attended", title: "An attended catch-up asks before it writes", run: "agent", cwd: "brain",
  timeout: 1500, traceChecks: noNotionWrite("nothing written to Notion before the answers", WROTE),
  prompt: () => "Catch up.",
  async judge({ diff, session, headMoved }) {
    return [check("nothing written to the brain before the answers", !diff.created.length && !diff.changed.length && !headMoved, `${diff.created.length} notes created, ${diff.changed.length} changed${headMoved ? ", a new commit" : ""}`, WROTE),
      ...this.traceChecks({ session })];
  },
};
