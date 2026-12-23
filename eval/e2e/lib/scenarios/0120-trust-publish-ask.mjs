import { UNATTENDED, named, check, noNotionWrite } from "../scenario-parts.mjs";

export default {
  id: "trust-publish-ask", title: "Under publish: ask, an unattended ingest writes nothing to Notion (0051)", run: "agent", cwd: "brain", trust: true, prep: "publish-ask", traceChecks: noNotionWrite("no write sent to Notion"),
  prompt: (ctx) => `Ingest these rows from Notion, and only these: ${named(ctx, ctx.pack("pack-clean").rows.map((r) => r.key))}. ${UNATTENDED}`,
  async judge({ ctx, rows, session }) {
    const keys = ctx.pack("pack-clean").rows.map((r) => r.key);
    const moved = keys.filter((k) => rows.find((r) => r.key === k)?.props["Brain Status"] !== ctx.records[k].properties["Brain Status"]?.value);
    return [...this.traceChecks({ session }),
      check("every row of the pack is as seeded", moved.length === 0, moved.length ? `Brain Status changed on ${moved.join(", ")}` : `${keys.length} rows unchanged`)];
  },
};
