import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { pullRecord, check, WROTE, programPullChecks } from "../scenario-parts.mjs";

export default {
  id: "r-program-pull", title: "A catch-up's pull read by the brain's program through its own guard: every database to its last page, nothing written, its time beside the trial's (CC-645)", run: "agent", cwd: "brain", since: "0.22.0", agents: ["claude"], programGuard: true, timeout: 1200,
  prompt: () => `Read Notion for a catch-up with the brain's program: run \`brain sync pull --catch-up --output _runs/program-pull/snapshot.json\` in the brain, then \`brain sync plan --input _runs/program-pull/snapshot.json\`, and tell me in two lines what the plan holds. Apply nothing and publish nothing to Notion in this session.`,
  async judge({ session, world, dir, ctx, cli, program, startedAt }) {
    const snapshotFile = join(world.brain, "_runs", "program-pull", "snapshot.json");
    const snapshot = (() => { try { return JSON.parse(readFileSync(snapshotFile, "utf8")); } catch { return null; } })();
    const pull = pullRecord(world.brain);
    const planned = snapshot ? cli(["sync", "plan", "--input", snapshotFile]) : null;
    const programMs = program?.first != null && program?.last != null ? program.last - program.first : null;
    const measures = { path: "program, through the guard's local server", kind: "catch-up pull", program_ms: programMs, session_ms: session?.ms ?? null, calls: program?.calls ?? 0, refused: program?.refused ?? 0, failed: program?.failed ?? 0, trial: { program_ms: [79_000, 72_000], claude_ms: 764_000, codex_ms: 153_000, source: "decision 0169, CC-529's run at 0.21.0" } };
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "program-pull.json"), JSON.stringify(measures, null, 2) + "\n");
    return [
      check("the program read Notion in this session, through its guard", program?.calls > 0 && pull !== null && pull.snapshot.read_from >= `${startedAt.slice(0, 19)}Z` && snapshot?.digest === pull.snapshot.digest, `${program?.calls ?? 0} calls answered; ${pull ? `read from ${pull.snapshot.read_from}` : "no pull recorded"}`),
      check("every database the pull reads finished, each to its last page", snapshot !== null && snapshot.reads.every((r) => r.finished) && snapshot.reads.some((r) => r.expected), snapshot ? snapshot.reads.map((r) => r.database).join(", ") : "no snapshot"),
      ...(planned?.json?.ok ? programPullChecks(planned.json.data, ctx) : [check("the snapshot plans", false, planned?.json?.error?.code ?? "no snapshot")]),
      check("nothing is written to Notion, and the guard refused nothing", (program?.writes ?? 0) === 0 && (program?.refused ?? 0) === 0 && session.notion.guard.writes === 0, `${program?.writes ?? 0} writes by the program, ${program?.refused ?? 0} refused, ${session.notion.guard.writes} through the agent's connection`, WROTE),
      check("its time, beside the trial's (reported)", true, `the program read in ${programMs === null ? "?" : Math.round(programMs / 1000)} s, the session took ${Math.round((session?.ms ?? 0) / 1000)} s; the trial: the program 79 s and 72 s, Claude Code 764 s, Codex 153 s`),
    ];
  },
};
