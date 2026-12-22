import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { spawnSync } from "node:child_process";

import { readNote, seedTickedRow, tickChecks } from "../eval/e2e/lib/weekly-tick.mjs";
import { area, areaRow, project, projectRow, snapshot, world } from "./assistant-world.ts";
import { configure, runWeek, withDatabases } from "./weekly-world.ts";

const NOW = "2026-11-09T08:00:00Z";
const CLI = join(import.meta.dirname, "..", "src", "cli.ts");

test("the weekly tick scenario seeds a saved item map on the week's row and its tick is applied (#605, CC-380)", async (context) => {
  const root = await world(context, [area("area-2m7c4h8n", "Health", { notion: "a0000000-0000-4000-8000-000000000001" }), area("area-6p3r8t2w", "Garden", { notion: "a0000000-0000-4000-8000-000000000002" }), project("prj-9x4t1b7e", "Pinecrest signage", "area-2m7c4h8n", { notion: "b0000000-0000-4000-8000-000000000001" })]);
  await configure(root, withDatabases);
  const week = await runWeek(root, snapshot({ as_of: NOW, areas: [areaRow(1, "area-2m7c4h8n", "Health"), areaRow(2, "area-6p3r8t2w", "Garden")], projects: [projectRow(1, "prj-9x4t1b7e", "Pinecrest signage")] }), NOW);
  assert.equal(week.record.code, 0, week.record.stdout);
  const path = join(root, week.record.json.data.path);
  await writeFile(path, (await readFile(path, "utf8")).replace("view_kind: weekly_review\n", "view_kind: weekly_review\nnotion: f0000000-0000-4000-8000-000000000001\n"));
  spawnSync("git", ["-C", root, "commit", "-qam", "publish"], { encoding: "utf8" });
  const cli = (args, input) => {
    const file = join(dirname(root), `tick-${Math.random().toString(36).slice(2)}.json`);
    if (input !== undefined) writeFileSync(file, input);
    const r = spawnSync(process.execPath, ["--experimental-strip-types", CLI, ...args.map((arg) => (arg === "-" ? file : arg)), "--brain", root, "--now", NOW, "--json"], { encoding: "utf8", env: { ...process.env, HOME: dirname(root) } });
    let json = null;
    try { json = JSON.parse(r.stdout); } catch {}
    return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
  };
  const seeded = seedTickedRow(root, cli, NOW);
  assert.equal(seeded.error, undefined, seeded.error);
  const checks = tickChecks((name, ok, read) => ({ name, ok: Boolean(ok), read }), seeded, cli, (id) => readNote(root, id));
  assert.deepEqual(checks.map((entry) => [entry.ok, entry.read]), [[true, "applied"], [true, "area-6p3r8t2w"]]);
});
