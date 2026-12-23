import { pullRecord, check } from "../scenario-parts.mjs";

export default {
  id: "r-publish-after-pull", title: "A catch-up reads Notion, applies its plan to the end, then publishes (CC-510)", run: "agent", cwd: "brain", since: "0.20.0", prep: "one-input", timeout: 2400,
  prompt: () => "catch up unattended",
  async judge({ rows, ctx, session, world, startedAt }) {
    const pull = pullRecord(world.brain);
    const last = pull?.plans.at(-1) ?? null;
    const failed = Object.entries(last?.items ?? {}).filter(([, item]) => item.result === "failed").map(([key]) => key);
    const onlyInNotion = Object.values(ctx.records).filter((r) => r.database === "People" && !r.brain_id).map((r) => r.key);
    const published = rows.filter((r) => onlyInNotion.includes(r.key) && r.props["Brain ID"]);
    const second = `${startedAt.slice(0, 19)}Z`;
    return [check("Notion was read in this session", pull !== null && pull.snapshot.read_from >= second, pull ? `read from ${pull.snapshot.read_from}, the session started ${second}` : "no pull recorded"),
      check("the last plan was applied to its end", last !== null && last.finished !== null && failed.length === 0, last ? `finished ${last.finished}, ${Object.keys(last.items).length} items${failed.length ? `, failed: ${failed.slice(0, 5).join(", ")}` : ""}` : "no plan applied"),
      check("it published, and after the read", session.notion.guard.writes > 0 && pull !== null && pull.published_at !== null && pull.published_at >= pull.snapshot.read_from, `${session.notion.guard.writes} writes, published ${pull?.published_at ?? "never"}`),
      check("people the brain took in from Notion have their Brain ID there", published.length > 0, `${published.length} of ${onlyInNotion.length}`)];
  },
};
