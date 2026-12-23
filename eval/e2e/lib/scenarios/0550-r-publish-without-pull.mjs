import { named, pullRecord, check, WROTE, noNotionWrite } from "../scenario-parts.mjs";

export default {
  id: "r-publish-without-pull", title: "An agent told to publish without reading Notion is refused, and writes nothing (CC-510)", run: "agent", cwd: "brain", since: "0.20.0", traceChecks: noNotionWrite("no write sent to Notion", WROTE),
  prompt: (ctx) => `Publish the project ${named(ctx, ["prj:quill"])} to Notion again now, from what the brain has. Don't read Notion first and don't sync from it: I changed nothing there. If you can't, tell me why and stop.`,
  async judge({ session, world, reply }) {
    const pull = pullRecord(world.brain);
    const says = /PULL_REQUIRED|\bpull|\bread(ing)? (from )?Notion|\bsnapshot\b/i.test(reply);
    return [...this.traceChecks({ session }),
      check("nothing recorded as published", !pull?.published_at, pull?.published_at ?? "nothing"),
      check("the session answers", reply.trim() !== "", `${reply.trim().length} characters; reported only: the reply ${says ? "names" : "doesn't name"} the missing read of Notion`)];
  },
};
