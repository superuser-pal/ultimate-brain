import { check } from "../scenario-parts.mjs";

export default {
  id: "sync-push", title: "Sync to Notion: nothing left to publish", run: "none", reads: ["git"],
  async judge({ cli, ctx }) {
    const r = cli(["sync", "render", "--changed", ...(ctx.since("0.20.0") ? ["--preview"] : [])]);
    if (!r.json?.ok) return [check("brain sync render runs", false, `${r.json?.error?.code}: ${r.json?.error?.message ?? r.stderr.slice(0, 200)}`)];
    const items = r.json.data.items ?? [];
    return [check("sync render --changed selects nothing", items.length === 0, items.length ? `${items.length} items: ${items.slice(0, 5).map((i) => `${i.id} ${i.action}`).join(", ")}` : "0 items")];
  },
};
