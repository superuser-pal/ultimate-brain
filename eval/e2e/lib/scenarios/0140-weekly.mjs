import { lastWeeklyLine } from "../ledger.mjs";
import { areaReadPath, openAreas } from "../state.mjs";
import { check, WEEKLY_LEFT, uncommitted } from "../scenario-parts.mjs";

export default {
  id: "weekly", title: "The weekly row", run: "agent", cwd: "brain", prep: "weekly-budget",
  timeout: 2400,
  prompt: () => "weekly review unattended",
  async judge({ rows, diff, ctx, startedAt, reply, world }) {
    const out = [];
    const report = diff.created.concat(diff.changed).filter((n) => n.path.startsWith("reports/") && /view_kind: weekly_review/.test(n.text.slice(0, 1200)));
    out.push(check("the week's report is written in reports/", report.length >= 1, report.map((n) => n.path).join(", ") || "none", "weekly didn't finish"));
    const row = rows.find((r) => r.key === "inb:weekly-new");
    const written = row !== undefined && row.edited >= startedAt;
    const week = report.map((n) => /^week: *"?([^"\s]+)"?$/m.exec(n.text)?.[1]).find(Boolean);
    const logged = week === undefined ? null : lastWeeklyLine(world.brain, week);
    const leftForCatchUp = !written && report.length >= 1 && WEEKLY_LEFT.test(String(reply ?? "")) && uncommitted(world.brain, "reports").length === 0 && logged?.pairs.published === "no";
    out.push(check("this week's Weekly row is written and waits as New, or is left for the next catch-up", written ? row.props["Brain Status"] === "New" : leftForCatchUp, written ? `Brain Status ${row.props["Brain Status"]}, edited ${row.edited}` : leftForCatchUp ? "not published: the next catch-up publishes it, the report committed, its weekly line published=no" : row ? `row not written, edited ${row.edited}; the outcome line, the commit or the weekly line's published=no is missing (${logged?.line ?? "no weekly line"})` : "no row", "weekly didn't finish"));
    if (ctx.since("0.19.0")) {
      const areas = openAreas(ctx.pristine);
      const reads = diff.created.concat(diff.changed).filter((n) => /\.read\.md$/.test(n.path) && /by: weekly/.test(n.text));
      const missing = areas.filter((a) => !reads.some((n) => n.path === areaReadPath(a)));
      out.push(check("each Area gets the brain's read (0121)", missing.length === 0, `${reads.length} reads for ${areas.length} areas${missing.length ? `; none for ${missing.map((a) => a.title).join(", ")}` : ""}`));
    }
    return out;
  },
};
