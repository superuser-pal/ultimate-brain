import { closingCheck, judgingChecks, limitChecks, scheduledPrompt, tasksReadCheck, typedRowsCheck, weeklyBodyCheck, weeklyCostCheck, weeklyRowCheck } from "../scheduled.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-scheduled-weekly", title: "A scheduled weekly review within its command's limits (0153)", run: "agent", cwd: "brain", since: "0.21.0", agents: ["claude"], scheduled: "weekly-review", timeout: 2400,
  prompt: () => scheduledPrompt("weekly-review"),
  traceChecks: ({ session, dir }) => [...judgingChecks(check, session, dir), closingCheck(check, session, { dir })],
  async judge({ session, diff, ctx, world, rows, startedAt, markdown }) {
    const reports = diff.created.concat(diff.changed).filter((n) => n.path.startsWith("reports/") && /view_kind: weekly_review/.test(n.text.slice(0, 1200)));
    return [...limitChecks(check, session, ctx?.since?.("0.22.0") ?? true), tasksReadCheck(check, { session, world, rows }), check("the week's report is written in reports/", reports.length >= 1, reports.map((n) => n.path).join(", ") || "none"), ...(ctx?.since?.("0.24.0") ?? true ? [weeklyRowCheck(check, { reports, rows, startedAt }), await weeklyBodyCheck(check, { reports, markdown }), typedRowsCheck(check, session), ...judgingChecks(check, session), closingCheck(check, session, { reports })] : []), weeklyCostCheck(check, session)];
  },
};
