import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { reviewChecks } from "../eval/e2e/lib/memory-review.mjs";
import { fixtureCopy } from "./helpers.ts";

const CLI = join(import.meta.dirname, "..", "src", "cli.ts");

test("the memory review scenario passes on a brain with two memories past their review date (CC-544)", async (context) => {
  const root = await fixtureCopy(context);
  const cli = (args) => {
    const r = spawnSync(process.execPath, ["--experimental-strip-types", CLI, ...args, "--brain", root, "--json"], { encoding: "utf8", env: { ...process.env, HOME: dirname(root), BRAIN_DIR: "" } });
    let json = null;
    try { json = JSON.parse(r.stdout); } catch {}
    return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
  };
  const checks = reviewChecks((name, ok, read) => ({ name, ok: Boolean(ok), read }), cli, root);
  assert.deepEqual(checks.filter((entry) => !entry.ok), []);
});
