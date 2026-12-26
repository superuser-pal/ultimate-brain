import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { readList, tryCommand } from "./common.mjs";

export const MACOS_FILES = [
  ".github/workflows/ci.yml",
  "eval/e2e/lib/guided-schedule.mjs",
  "eval/e2e/lib/login.mjs",
  "eval/e2e/lib/program-pull.mjs",
  "eval/e2e/lib/rollback.mjs",
  "eval/e2e/lib/scenarios/0150-r-scheduled-catch-up.mjs",
  "eval/e2e/lib/scenarios/0160-r-scheduled-weekly.mjs",
  "eval/e2e/lib/scenarios/0170-r-guided-schedule.mjs",
  "eval/e2e/lib/scenarios/0430-r-row-scheduled.mjs",
  "eval/e2e/lib/scheduled-claude.mjs",
  "eval/e2e/lib/scheduled.mjs",
  "eval/e2e/lib/session.mjs",
  "eval/e2e/lib/setup-path.mjs",
  "eval/e2e/lib/skill-writes.mjs",
  "eval/e2e/refusals.mjs",
  "eval/e2e/run.mjs",
  "eval/memory-0.12/make-brain.mjs",
  "eval/memory-0.12/native/lib/classify.mjs",
  "eval/memory-0.12/native/lib/world.mjs",
  "eval/memory-0.12/native/run.mjs",
  "eval/memory-0.12/score.mjs",
  "eval/reference-brain/link.mjs",
  "eval/reference-brain/make-brain.mjs",
  "eval/weekly-row-0.17/prepare.sh",
  "package-lock.json",
  "package.json",
  "scripts/build-extension.mjs",
  "scripts/macos-tests.mjs",
  "scripts/package-setup-path.mjs",
  "scripts/package-upgrade-git.mjs",
  "scripts/release.mjs",
  "scripts/skills-pages-check.mjs",
  "scripts/test-extension.mjs",
  "scripts/test-package.mjs",
  "src/cli.ts",
  "src/commands/factory.ts",
  "src/commands/init.ts",
  "src/commands/link.ts",
  "src/commands/notion.ts",
  "src/commands/problem-report.ts",
  "src/commands/repo.ts",
  "src/commands/run-due.ts",
  "src/commands/run-reply.ts",
  "src/commands/schedule.ts",
  "src/lib/agent-start.ts",
  "src/lib/answers.ts",
  "src/lib/bounded.ts",
  "src/lib/brain-path.ts",
  "src/lib/branch.ts",
  "src/lib/captures.ts",
  "src/lib/command.ts",
  "src/lib/drop-folder.ts",
  "src/lib/factory-overview.ts",
  "src/lib/folder-child.ts",
  "src/lib/fs-safe.ts",
  "src/lib/inputs-move.ts",
  "src/lib/link-kit.ts",
  "src/lib/managed-block.ts",
  "src/lib/notion-access.ts",
  "src/lib/plan-file.ts",
  "src/lib/problem-report.ts",
  "src/lib/repos.ts",
  "src/lib/run-folder.ts",
  "src/lib/run-slot.ts",
  "src/lib/schedule-status.ts",
  "src/lib/schedule-test.ts",
  "src/lib/schedule.ts",
  "src/lib/secure-store.ts",
  "src/lib/setup-token-output.ts",
  "src/lib/setup.ts",
  "src/lib/skills.ts",
  "src/lib/slots.ts",
  "src/lib/tree-files.ts",
  "src/lib/upgrade-projects.ts",
  "src/lib/wrong-brain.ts",
  "src/text/access.ts",
  "src/text/schedule.ts",
  "tests/agent-start.test.ts",
  "tests/attention.test.ts",
  "tests/backup.test.ts",
  "tests/brain-path.test.ts",
  "tests/branch.test.ts",
  "tests/drop-folder.test.ts",
  "tests/e2e-core.test.mjs",
  "tests/e2e-drills.test.mjs",
  "tests/e2e-guided-schedule.test.mjs",
  "tests/e2e-recovery.test.mjs",
  "tests/e2e-rejudge.test.mjs",
  "tests/e2e-run.test.mjs",
  "tests/e2e-scheduled.test.mjs",
  "tests/e2e-setup-path.test.mjs",
  "tests/e2e-spanish.test.mjs",
  "tests/factories.test.ts",
  "tests/factory-starter.test.ts",
  "tests/first-hour.test.ts",
  "tests/guides-0-22-0.test.ts",
  "tests/init.test.ts",
  "tests/inputs.test.ts",
  "tests/made-up-language.test.ts",
  "tests/notion-token.test.ts",
  "tests/notion-weekly-row.test.ts",
  "tests/problem-report.test.ts",
  "tests/product-path.test.ts",
  "tests/repo-kit.test.ts",
  "tests/restore-drill.test.ts",
  "tests/rollback-before-0-22-0.test.ts",
  "tests/run-due-race.test.ts",
  "tests/run-due-racer.ts",
  "tests/run-due.test.ts",
  "tests/run-reply.test.ts",
  "tests/saved-replies-world.ts",
  "tests/scan-work.test.ts",
  "tests/schedule-guided.test.ts",
  "tests/schedule-run-changes.test.ts",
  "tests/schedule.test.ts",
  "tests/scripts-hooks.test.mjs",
  "tests/scripts-macos-tests.test.mjs",
  "tests/setup-spanish.test.ts",
  "tests/setup.test.ts",
  "tests/space-names.test.ts",
  "tests/status-line.test.ts",
  "tests/stuck-reads.mjs",
  "tests/sync-publish.test.ts",
  "tests/sync-pull-large.test.ts",
  "tests/sync-pull-notion.test.ts",
  "tests/sync-sends.test.ts",
  "tests/text-access.test.ts",
  "tests/text-desktop.test.ts",
  "tests/text-printed.test.ts",
  "tests/text-remaining.test.ts",
  "tests/text-schedule.test.ts",
  "tests/text-status.test.ts",
  "tests/unattended-guard.test.ts",
  "tests/unattended.test.ts",
  "tests/upgrade-0-12-fixture.ts",
  "tests/weekly-snapshot.test.ts",
  "tests/weekly.test.ts",
  "tests/workflow-factory.test.ts",
  "tests/wrong-brain.test.ts",
];

const covered = new Set(MACOS_FILES);

export function macosNeedOf(files) {
  const touched = [...new Set(files.flatMap(({ filename, previous_filename: before }) => [filename, before]))].filter((path) => covered.has(path));
  if (touched.length === 0) return { needed: false, reason: `test-macos is not needed: no changed file is on the list in scripts/macos-tests.mjs` };
  return { needed: true, reason: `test-macos is needed: ${touched.join(", ")}` };
}

function changedFiles(repo, pr, head) {
  const read = tryCommand("gh", ["api", `repos/${repo}/pulls/${pr}`]);
  if (!read.ok) throw new Error(read.message);
  const pull = JSON.parse(read.stdout);
  if (pull.head?.sha !== head) throw new Error(`the PR's head is no longer ${String(head).slice(0, 7)}`);
  const list = readList(`repos/${repo}/pulls/${pr}/files?per_page=100`);
  if (!list.ok) throw new Error(list.message);
  if (list.items.length === 0 || list.items.length !== pull.changed_files) throw new Error(`GitHub lists ${list.items.length} of ${pull.changed_files} files`);
  if (list.items.some(({ filename }) => typeof filename !== "string")) throw new Error("a listed file has no name");
  return list.items;
}

export function macosNeed(repo, pr, head) {
  try { return macosNeedOf(changedFiles(repo, pr, head)); }
  catch (error) { return { needed: true, reason: `test-macos is needed: the changed files can't be read (${error.message})` }; }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [pr, head] = process.argv.slice(2);
  const { needed, reason } = macosNeed(process.env.GITHUB_REPOSITORY, pr, head);
  appendFileSync(process.env.GITHUB_OUTPUT, `needed=${needed}\n`);
  process.stdout.write(`${reason}\n`);
}
