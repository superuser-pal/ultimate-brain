import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { pullRecord, check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-incremental-pull", title: "A second pull by the brain's program reads only what was edited since the cut-off an apply in full recorded, and imports nothing twice (CC-268)", run: "agent", cwd: "brain", since: "0.22.0", agents: ["claude"], programGuard: true, timeout: 1500,
  prompt: () => `Read Notion twice with the brain's program. In the brain, run \`brain sync pull --output _runs/incremental/one/snapshot.json\`, then \`brain sync plan --input _runs/incremental/one/snapshot.json\`, save its reply's \`data\` object as \`_runs/incremental/one/plan.json\`, and run \`brain sync apply --input _runs/incremental/one/plan.json\`. Then run \`brain sync pull --output _runs/incremental/two/snapshot.json\` and \`brain sync plan --input _runs/incremental/two/snapshot.json\`, and tell me in two lines how many rows each read held. Publish nothing to Notion in this session.`,
  async judge({ session, world, dir, cli, program }) {
    const read = (path) => { try { return JSON.parse(readFileSync(join(world.brain, "_runs", "incremental", ...path), "utf8")); } catch { return null; } };
    const one = read(["one", "snapshot.json"]), two = read(["two", "snapshot.json"]), saved = read(["one", "plan.json"]);
    const firstPlan = saved?.binding ? saved : saved?.data;
    const pull = pullRecord(world.brain);
    const cut = pull?.cut_off?.at ?? null;
    const cutReads = (two?.reads ?? []).filter((r) => r.since !== undefined);
    const planned = two ? cli(["sync", "plan", "--input", join(world.brain, "_runs", "incremental", "two", "snapshot.json")]) : null;
    const created = new Set((firstPlan?.create ?? []).map((item) => item.frontmatter?.notion).filter(Boolean));
    const twice = (planned?.json?.data?.create ?? []).filter((item) => created.has(item.frontmatter?.notion));
    const measures = { kind: "incremental pull", cut_off: cut, rows: { first: one?.rows?.length ?? null, second: two?.rows?.length ?? null }, read_since: cutReads.map((r) => r.database), calls: program?.calls ?? 0, session_ms: session?.ms ?? null };
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "incremental-pull.json"), JSON.stringify(measures, null, 2) + "\n");
    return [
      check("an apply in full recorded the cut-off", cut !== null, cut ?? `no cut-off; ${pull ? `${(pull.plans ?? []).length} plan(s) in the record` : "no pull record"}`),
      check("the second read is from that cut-off, and goals, key_results and tasks are read whole", two !== null && cutReads.length > 0 && cutReads.every((r) => r.since === cut) && !cutReads.some((r) => ["goals", "key_results", "tasks"].includes(r.database)), two ? `from the cut-off: ${cutReads.map((r) => r.database).join(", ") || "none"}` : "no second snapshot"),
      check("the second snapshot plans, and imports nothing the first plan created", planned?.json?.ok === true && twice.length === 0, planned?.json?.ok ? `${twice.length} created again` : planned?.json?.error?.code ?? "no snapshot"),
      check("nothing is written to Notion, and the guard refused nothing", (program?.writes ?? 0) === 0 && (program?.refused ?? 0) === 0 && session.notion.guard.writes === 0, `${program?.writes ?? 0} writes by the program, ${program?.refused ?? 0} refused, ${session.notion.guard.writes} through the agent's connection`, WROTE),
      check("rows read, whole then from the cut-off (reported)", true, `${one?.rows?.length ?? "?"} rows, then ${two?.rows?.length ?? "?"}`),
    ];
  },
};
