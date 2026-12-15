import { performance } from "node:perf_hooks";

import { scoreEvidence } from "./score.mjs";
import { ARMS, LIMIT, read, search } from "./arms.mjs";

export const BUDGETS = [2000, 4000, 8000];
export const BUDGET = 4000;

export async function compare(set, world, budgets = BUDGETS) {
  const rows = [];
  for (const c of set.cases) {
    const runs = [
      ...budgets.flatMap((budget) => ["ordinary", "assembled"].map((arm) => ({ arm, budget, variant: "plain", options: {} }))),
      ...["ordinary", "assembled"].map((arm) => ({ arm, budget: BUDGET, variant: "second read", options: { follow: true } })),
      { arm: "assembled", budget: BUDGET, variant: "three passages", options: { perNote: 3 } },
      { arm: "operator", budget: null, variant: "plain", options: {} },
    ];
    for (const { arm, budget, variant, options } of runs) {
      const run = await ARMS[arm](world.brain, world.folder(c.caller), c, budget, options);
      rows.push({ ...scoreEvidence(c, set.forbidden, run, world.truth(c.caller)), family: c.family, arm, budget, variant, calls: run.calls.length, tokens: run.tokens });
    }
  }
  return rows;
}

export async function repeated(world, arm, c, times = 5) {
  const taken = [];
  for (let n = 0; n < times; n++) {
    const start = performance.now();
    await ARMS[arm](world.brain, world.folder(c.caller), c, BUDGET);
    taken.push(performance.now() - start);
  }
  return taken.slice(1).sort((a, b) => a - b)[Math.floor((times - 1) / 2)];
}

export const HISTORY_PROBES = [
  { caller: "harbor-api", ask: "What was the earlier rule for Harbor deploys before the weekend?", current: "mem-pfjrty21", old: "mem-k80mrmt1" },
  { caller: "harbor-web", ask: "What was the earlier rule for Harbor deploys before the weekend?", current: "mem-pfjrty21", old: "mem-k80mrmt1" },
  { caller: "harbor-api", ask: "What was the earlier rule for installing JavaScript dependencies?", current: "mem-6se723v9", old: "mem-yn2qc64t" },
  { caller: "quill", ask: "What was the earlier rule for Quill test sends?", current: "mem-sa3ybr46", old: "mem-vd45cebx" },
  { caller: "harbor-api", ask: "What was the earlier rule for Harbor load tests?", current: "mem-pa12jmy1", old: "mem-e44aq4wx", withheld: true },
];

export async function historyCheck(world) {
  const rows = [];
  for (const probe of HISTORY_PROBES) {
    const part = { ask: probe.ask, in: "memories", history: true };
    const caller = world.folder(probe.caller);
    const all = (await search(world.brain, caller, part, 50)).found;
    const page = all.slice(0, LIMIT);
    const current = all.filter((item) => item.superseded_by === undefined);
    const paired = current.flatMap((item) => [item, ...all.filter((old) => old.superseded_by === item.id)]);
    const beside = [...paired, ...all.filter((item) => !paired.includes(item))].slice(0, LIMIT);
    const { data } = await read.raw(world.brain, caller, [probe.current], true);
    const targets = (data.notes[0].frontmatter.relations ?? []).filter((relation) => relation.type === "supersedes").map((relation) => relation.target);
    const second = await read(world.brain, caller, targets, true);
    rows.push({
      caller: probe.caller, old: probe.old, withheld: probe.withheld === true, found: all.length,
      place: all.findIndex((item) => item.id === probe.old) + 1 || null,
      in_first_ten: page.some((item) => item.id === probe.old),
      second_read: second.notes.some((note) => note.id === probe.old && note.superseded_by === probe.current) ? "found, labelled" : second.failed ?? "not found",
      beside: beside.some((item) => item.id === probe.old && item.superseded_by === probe.current) ? "found, labelled" : "not found",
      displaced: page.filter((item) => !beside.some((kept) => kept.id === item.id)).map((item) => item.id),
    });
  }
  return rows;
}
