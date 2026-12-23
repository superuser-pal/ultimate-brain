import assert from "node:assert/strict";
import { join } from "node:path";

import { brainRunner, NEEDS_NOTION, removeSetupFolders, SETUP_STEPS, setupFolders, setupPath, stopAndResume, walkSetup } from "../eval/e2e/lib/setup-path.mjs";

export async function checkSetupPath(installed, folder, version) {
  const bin = join(installed, "bin", "brain.js");
  const made = [];
  const make = (name) => () => {
    const folders = setupFolders(join(folder, name));
    made.push(folders);
    const run = brainRunner({ bin, folders });
    return { folders, run, path: setupPath({ folders, run, installed, version, brainCommand: [process.execPath, bin] }) };
  };
  try {
    const results = await walkSetup({ path: make("whole")().path, skip: NEEDS_NOTION });
    const failed = results.flatMap(({ step, checks }) => checks.filter((c) => !c.ok).map((c) => `${step}: ${c.name} (${c.read})`));
    assert.deepEqual(failed, []);
    for (const { step, ran, checks } of results) if (ran) assert.ok(checks.length > 0, `${step} has no check`);
    for (const stopAfter of SETUP_STEPS.filter((step) => !NEEDS_NOTION.has(step))) {
      const resumed = await stopAndResume({ make: make(`stop-${stopAfter}`), stopAfter, skip: NEEDS_NOTION });
      assert.deepEqual(resumed.filter((c) => !c.ok).map((c) => `${c.name} (${c.read})`), []);
    }
    return results.map(({ step, ran, why }) => `Setup path on ${process.platform}: ${step} ${ran ? "passed, stopped and resumed with no duplicate" : why}.`);
  } finally {
    for (const folders of made) removeSetupFolders(folders);
  }
}
