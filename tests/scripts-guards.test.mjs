import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";

import { CHECKS, runGuards } from "../scripts/guards.mjs";

const root = resolve(import.meta.dirname, "..");
const script = (code) => `node -e "${code}"`;

async function guard(checks) {
  let output = "";
  const passed = await runGuards(checks, (text) => { output += text; });
  return { passed, output };
}

test("each check names a script or test file that exists, and how to repair it", () => {
  const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(scripts.guards, "node scripts/guards.mjs");
  assert.equal(new Set(CHECKS.map(({ name }) => name)).size, CHECKS.length);
  for (const { name, run, repair } of CHECKS) {
    assert.ok(repair.length > 0, name);
    const npm = /^npm run --silent (\S+)$/.exec(run)?.[1];
    if (npm !== undefined) assert.ok(npm in scripts, `${name}: ${npm}`);
    const files = [...run.matchAll(/(?:scripts|tests)\/[^\s"]+/g)].map(([path]) => path);
    assert.ok(npm !== undefined || files.length > 0, name);
    for (const file of files) assert.ok(file.includes("*") ? globSync(file, { cwd: root }).length > 0 : existsSync(join(root, file)), `${name}: ${file}`);
  }
});

test("the two checks that failed builders again and again are in the list (CC-720)", () => {
  for (const file of ["tests/scripts-macos-tests.test.mjs", "tests/scripts-word-budget.test.mjs"]) assert.ok(CHECKS.some(({ run }) => run.includes(file)), file);
});

test("every check runs to its end, and a failure gives its repair, its output and a failed result", async () => {
  const { passed, output } = await guard([
    { name: "broken", run: script("console.log('the cause'); process.exit(3)"), repair: "mend it" },
    { name: "fine", run: script("setTimeout(() => {}, 200)"), repair: "never shown" },
  ]);
  assert.equal(passed, false);
  assert.match(output, /^FAILED {2}broken \(\d+\.\d s\): mend it$/m);
  assert.match(output, /^ok {2}fine \(\d+\.\d s\)$/m);
  assert.match(output, /^the cause$/m);
  assert.match(output, /^Guards failed: broken in /m);
  assert.doesNotMatch(output, /never shown/);
});

test("a check whose tests were all skipped is not called ok", async () => {
  const { passed, output } = await guard([
    { name: "skipped", run: script("console.log('# tests 2\\n# skipped 2')"), repair: "none" },
    { name: "coloured", run: script("console.log('\\u001b[34m# tests 2\\u001b[39m\\n\\u001b[34m# skipped 2\\u001b[39m')"), repair: "none" },
    { name: "partly", run: script("console.log('# tests 2\\n# skipped 1')"), repair: "none" },
  ]);
  assert.equal(passed, true);
  assert.match(output, /^not run on this system {2}skipped /m);
  assert.match(output, /^not run on this system {2}coloured /m);
  assert.match(output, /^ok {2}partly /m);
  assert.match(output, /^Guards passed in /m);
});
