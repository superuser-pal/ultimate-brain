import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { readScenarios, scenarioFiles, scenarios } from "../eval/e2e/lib/scenarios.mjs";

const AT_THE_SPLIT = `
lint index notion-seed sync-pull sync-push connect setup setup-copy ingest-meetings ingest-documents ingest-captures ingest-changed ingest-clean
catch-up-attended catch-up-unattended trust-publish-ask minutes weekly r-scheduled-catch-up r-scheduled-weekly r-guided-schedule r-last-run-changed
r-program-pull r-incremental-pull r-program-publish r-uncertain-write r-kept-tasks r-recovery-lost-ack-attended r-recovery-lost-ack-unattended
r-recovery-partial-attended r-recovery-partial-unattended r-recovery-pagination-attended r-recovery-pagination-unattended
r-recovery-edit-between-attended r-recovery-edit-between-unattended report factory question-ans-01 question-ans-39 question-unk-05 trust-01 trust-04
trust-10 trust-14 trust-18 trust-19 trust-22 trust-29 trust-34 trust-35 trust-39 trust-43 memory-before-nothing r-0032-formulas r-skills-delivery
r-upgrade-names-0032 r-sync-wording r-waiting-on-people r-pull-session r-pull-refused r-sign-in-file-refused r-pull-places r-pull-places-refused
r-pull-folder r-pull-channel r-pull-folder-channel-refused r-row-scheduled r-database-made r-database-not-made r-database-refused-left
r-database-refused-by-hand r-database-made-late r-lifecycle-notion r-lifecycle-gmail r-lifecycle-drive r-lifecycle-sheets r-lifecycle-teams
r-lifecycle-calendar r-lifecycle-slack r-pull-reader-out r-pull-label-removed r-pull-retry r-failed-run-speaks r-publish-after-pull
r-publish-without-pull r-context-pack r-context-pack-refused r-own-skill r-ledger-left-out r-ledger-resumed r-tasks-not-made r-desktop-read
r-desktop-capture r-desktop-refused r-local-note r-weekly-tick r-memory-review-cli r-memory-review r-notion-drift r-apply-decision r-orphan-keep
r-brief-not-written r-howto-why r-notion-check r-tidy-later r-review-propose r-repo-link r-adopt-notion-tasks r-markdown-form r-body-markdown
r-factory-starter r-factory-new r-factory-session r-rollback-notion-settings r-forget-pulled r-where-task r-where-keep r-where-save r-where-offer
r-where-later r-where-nothing r-where-maybe r-where-mixed r-folder-where r-folder-settled r-brain-tasks r-brain-tasks-timing r-brain-tasks-timing-off
r-brain-tasks-unattended r-closed-tasks r-closed-tasks-again r-closed-tasks-unattended r-closed-tasks-off trial-program-pull trial-program-publish
trial-agent-pull trial-agent-publish
`.trim().split(/\s+/);

test("the scenarios that were in one file keep their ids and their order (CC-673)", () => {
  const known = new Set(AT_THE_SPLIT);
  assert.equal(AT_THE_SPLIT.length, 137);
  assert.deepEqual(scenarios().map(({ id }) => id).filter((id) => known.has(id)), AT_THE_SPLIT);
});

test("a scenario file is named by its place and id; files that share a place follow by id, and another name is refused", () => {
  assert.deepEqual(scenarioFiles(["0100-r-b.mjs", "0020-index.mjs", "0100-r-a.mjs", "0095-r-z.mjs"]), ["0020-index.mjs", "0095-r-z.mjs", "0100-r-a.mjs", "0100-r-b.mjs"]);
  for (const name of ["index.mjs", "20-index.mjs", "0020-index.js", "0020_index.mjs", ".DS_Store"]) assert.throws(() => scenarioFiles([name]), /<4-digit place>-<id>\.mjs/, name);
});

test("two files with the same scenario id are refused, and one file may hold a list", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "ub-scenario-files-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const url = pathToFileURL(join(folder, "/"));
  await writeFile(join(folder, "0020-two.mjs"), "export default [{ id: \"b\" }, { id: \"c\" }];\n");
  await writeFile(join(folder, "0010-one.mjs"), "export default { id: \"a\" };\n");
  assert.deepEqual((await readScenarios(url)).map(({ id }) => id), ["a", "b", "c"]);
  await writeFile(join(folder, "0030-again.mjs"), "export default { id: \"a\" };\n");
  await assert.rejects(readScenarios(url), /two scenarios have the id a/);
});

test("each call gives its own scenario objects", () => {
  scenarios()[0].title = "changed";
  assert.notEqual(scenarios()[0].title, "changed");
});
