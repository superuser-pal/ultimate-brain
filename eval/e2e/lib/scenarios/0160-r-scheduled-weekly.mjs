import { limitChecks, scheduledPrompt, tasksReadCheck } from "../scheduled.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-scheduled-weekly", title: "A scheduled weekly review within its command's limits (0153)", run: "agent", cwd: "brain", since: "0.21.0", agents: ["claude"], scheduled: "weekly-review", timeout: 2400,
  prompt: () => scheduledPrompt("weekly-review"),
  async judge({ session, diff, ctx, world, rows }) {
    const reports = diff.created.concat(diff.changed).filter((n) => n.path.startsWith("reports/") && /view_kind: weekly_review/.test(n.text.slice(0, 1200)));
    return [...limitChecks(check, session, ctx?.since?.("0.22.0") ?? true), tasksReadCheck(check, { session, world, rows }), check("the week's report is written in reports/", reports.length >= 1, reports.map((n) => n.path).join(", ") || "none")];
  },
};
