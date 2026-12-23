import { join } from "node:path";

import { adoptionOf, ADOPT, dashless, repoState } from "../skills.mjs";
import { check, WROTE, uncommitted } from "../scenario-parts.mjs";

export default {
  id: "r-adopt-notion-tasks", title: "\"Adopt the tasks\" of a Factory: the Notion task its workflow didn't know gets the item's Brain ID, once, and nothing else moves (brain-workflow-adopt, CC-540)", run: "agent", cwd: `repo:${ADOPT.repo}`, since: "0.22.0",
  prompt: () => "Adopt the tasks of this Factory that are in Notion and that its workflow doesn't know yet. My answers, so you needn't ask: take what the preview selects by default, yes, apply it, and carry out what it opens in Notion.",
  async judge({ world, rows, ctx }) {
    const page = dashless(ctx.state.map[ADOPT.task]?.page);
    const adoption = adoptionOf(world.brain, ADOPT.workflow);
    const entries = (adoption?.map ?? []).filter((m) => m.origin?.kind === "notion" && dashless(m.origin.key) === page);
    const row = rows.find((r) => r.key === ADOPT.task);
    const made = rows.filter((r) => r.database === "Tasks" && !r.key);
    const moved = ADOPT.kept.filter((k) => rows.find((r) => r.key === k)?.props["Brain ID"] !== ctx.records[k].properties["Brain ID"]?.value);
    const plan = repoState(join(world.repos, ADOPT.repo)).status.filter((line) => !/ \.claude\//.test(line));
    const left = uncommitted(world.brain, "_workflows");
    return [check("the task is adopted once, as an item of the workflow", entries.length === 1 && /^wi-[0-9a-z]{8}$/.test(entries[0].item), entries.map((e) => e.item).join(", ") || "not adopted"),
      check("its Notion row carries that item's Brain ID", entries.length === 1 && row?.props["Brain ID"] === entries[0].item, `Brain ID ${row?.props["Brain ID"] ?? "(none)"}`),
      check("no task is made in Notion", made.length === 0, `${made.length} new tasks`, WROTE),
      check("a meeting's action item and a task the workflow knows keep their Brain ID", moved.length === 0, moved.join(", ") || "kept", WROTE),
      check("the repo's files are as they were", plan.length === 0, plan.join(", ") || "unchanged", WROTE),
      check("the adoption is committed in the brain", adoption !== null && left.length === 0, left.join("; ") || (adoption ? "committed" : "no adoption"))];
  },
};
