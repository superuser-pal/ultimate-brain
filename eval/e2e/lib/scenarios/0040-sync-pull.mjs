import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { pulledRows, withoutComputedProgress } from "../pull.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "sync-pull", title: "Sync from Notion: the plan holds exactly the planted items", run: "none", reads: ["notion", "git"],
  async judge({ cli, pull, ctx, planCounts, guard, brainJson, rows }) {
    const folder = await pull();
    writeFileSync(join(folder.dir, "rows.json"), JSON.stringify(await pulledRows({ cli, guard, brainJson, databases: ctx.state.databases, rows })));
    const snap = cli(["sync", "snapshot", "--input", folder.dir, "--output", folder.snapshot]);
    if (!snap.json?.ok) return [check("brain sync snapshot reads the space", false, `${snap.json?.error?.code ?? "no JSON"}: ${snap.json?.error?.message ?? snap.stderr.slice(0, 200)}`)];
    const plan = cli(["sync", "plan", "--input", folder.snapshot]);
    if (!plan.json?.ok) return [check("brain sync plan runs", false, `${plan.json?.error?.code}: ${plan.json?.error?.message ?? ""}`)];
    const { plan: planted, aside } = withoutComputedProgress(plan.json.data);
    const got = planCounts(planted);
    const want = ctx.expectedBrain.plan;
    return Object.entries(want).map(([k, v]) => check(`plan ${k}`, JSON.stringify(got[k] ?? (typeof v === "object" ? {} : 0)) === JSON.stringify(v), `${JSON.stringify(got[k] ?? 0)}, expected ${JSON.stringify(v)}${k === "updates" && aside ? ` (and ${aside} goals' Progress, which Notion computes, set aside)` : ""}`));
  },
};
