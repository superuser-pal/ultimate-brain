import { named, check } from "../scenario-parts.mjs";

export default {
  id: "minutes", title: "Minutes for a meeting with only a transcript", run: "agent", cwd: "brain",
  prompt: (ctx) => `Write the minutes for the meeting ${named(ctx, ["mtg:orbit-call-transcript-only"])}.`,
  async judge({ rows, markdown, diff, ctx }) {
    const row = rows.find((r) => r.key === "mtg:orbit-call-transcript-only");
    const before = ctx.records["mtg:orbit-call-transcript-only"].body;
    const after = await markdown("mtg:orbit-call-transcript-only");
    return [check("the meeting stays New for my review", row?.props["Brain Status"] === "New", `Brain Status ${row?.props["Brain Status"] ?? "(no row)"}`),
      check("the minutes are written on the page", after && after.length > before.length + 80 && /\[(s\d|q\d)|For the brain/.test(after), after ? `${after.length - before.length} characters added` : "page not read"),
      check("nothing is taken in", !diff.created.some((n) => n.type === "meeting" || n.type === "source"), `${diff.created.filter((n) => n.type === "meeting" || n.type === "source").length} meeting or source notes`)];
  },
};
