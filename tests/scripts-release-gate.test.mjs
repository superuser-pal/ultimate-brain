import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { test, temporaryRoot, runAsync, githubMock, gateDryRun, fakeCommands } from "./scripts-helpers.mjs";

test("a release before 0.9.0 has no skills gate and reads nothing from GitHub", async (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = gateDryRun(root, "0.8.2");
  rmSync(join(root, ".agents", "skills", "snapshot.json"));
  const { env, mock } = await githubMock(t, (state) => { state.down = true; });
  const result = await runAsync("release.mjs", ["0.8.2", "--dry-run"], { root, env: { ...env, PATH: path } });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /Skills:/);
  assert.equal(mock.requests.length, 0);
});

test("CI passes with skipped jobs, but not with a failure, a running job or nothing that succeeded", async () => {
  const { checksPassed } = await import("../scripts/common.mjs");
  assert.equal(checksPassed("test\tcompleted\tsuccess\nmain-guard\tcompleted\tskipped\ntest-windows\tcompleted\tsuccess\n"), true);
  assert.equal(checksPassed("test\tcompleted\tsuccess\nother\tcompleted\tneutral\n"), true);
  assert.equal(checksPassed("test\tcompleted\tsuccess\ntest-windows\tcompleted\tfailure\n"), false);
  assert.equal(checksPassed("test\tcompleted\tsuccess\ntest-windows\tin_progress\t\n"), false);
  assert.equal(checksPassed("main-guard\tcompleted\tskipped\n"), false);
  assert.equal(checksPassed(""), false);
});

test("merge-ready's CI problem names each of test, test-windows and test-macos that has not passed on the head (decisions 0124, 0149)", async () => {
  const { ciJobsProblem } = await import("../scripts/common.mjs");
  const green = "test\tcompleted\tsuccess\ntest-windows\tcompleted\tsuccess\ntest-macos\tcompleted\tsuccess\n";
  assert.equal(ciJobsProblem(green, "abcdef0123"), undefined);
  assert.equal(ciJobsProblem(`${green}${green}`, "abcdef0123"), undefined);
  assert.equal(ciJobsProblem(`${green}pr-format\tcompleted\tfailure\ncompute merge-ready\tin_progress\t\n`, "abcdef0123"), undefined);
  assert.equal(ciJobsProblem("", "abcdef0123"), "CI at abcdef0: test has not run, test-windows has not run, test-macos has not run");
  assert.equal(ciJobsProblem("test\tcompleted\tsuccess\ntest-windows\tqueued\t\ntest-macos\tcompleted\tsuccess\n", "abcdef0123"), "CI at abcdef0: test-windows is running");
  assert.equal(ciJobsProblem(`${green}test\tcompleted\tfailure\n`, "abcdef0123"), "CI at abcdef0: test ended failure");
  assert.equal(ciJobsProblem("test\tcompleted\tsuccess\ntest-windows\tcompleted\tsuccess\n", "abcdef0123"), "CI at abcdef0: test-macos has not run", "a head tested before the job existed");
  for (const conclusion of ["skipped", "neutral", "cancelled", "timed_out"]) {
    assert.equal(ciJobsProblem(`test\tcompleted\tsuccess\ntest-windows\tcompleted\t${conclusion}\ntest-macos\tcompleted\tsuccess\n`, "abcdef0123"), `CI at abcdef0: test-windows ended ${conclusion}`);
  }
  assert.equal(ciJobsProblem("test\tin_progress\t\ntest\tcompleted\tfailure\ntest-windows\tcompleted\tsuccess\ntest-macos\tcompleted\tsuccess\n", "abcdef0123"), "CI at abcdef0: test is running");
});

test("a cancelled run of a job is left out only when another run of that job passed on the same commit (decision 0176)", async () => {
  const { checksPassed, ciJobsProblem } = await import("../scripts/common.mjs");
  const run = (conclusion) => ["test", "test-windows", "test-macos"].map((job) => `${job}\tcompleted\t${conclusion}\n`).join("");
  const green = run("success");
  const cancelled = run("cancelled");
  for (const both of [`${green}${cancelled}`, `${cancelled}${green}`]) {
    assert.equal(ciJobsProblem(both, "abcdef0123"), undefined);
    assert.equal(checksPassed(both), true);
  }
  assert.equal(ciJobsProblem(cancelled, "abcdef0123"), "CI at abcdef0: test ended cancelled, test-windows ended cancelled, test-macos ended cancelled");
  assert.equal(checksPassed(cancelled), false);
  assert.equal(ciJobsProblem(`${cancelled}test\tcompleted\tsuccess\ntest-windows\tcompleted\tsuccess\n`, "abcdef0123"), "CI at abcdef0: test-macos ended cancelled");
  for (const conclusion of ["failure", "timed_out", "skipped", "neutral"]) {
    assert.equal(ciJobsProblem(`${green}${cancelled}test-macos\tcompleted\t${conclusion}\n`, "abcdef0123"), `CI at abcdef0: test-macos ended ${conclusion}`);
  }
  assert.equal(ciJobsProblem(`${green}${cancelled}test-macos\tqueued\t\n`, "abcdef0123"), "CI at abcdef0: test-macos is running");
});

test("the release gate reads only the newest push run of the CI workflow on main", async () => {
  const { ciWorkflowPassed } = await import("../scripts/common.mjs");
  assert.equal(ciWorkflowPassed("CI\tpush\tmain\tcompleted\tsuccess\n"), true);
  assert.equal(ciWorkflowPassed("merge-ready\tissue_comment\tmain\tcompleted\tfailure\nCI\tpush\tmain\tcompleted\tsuccess\n"), true);
  assert.equal(ciWorkflowPassed("CI\tpush\tmain\tcompleted\tfailure\n"), false);
  assert.equal(ciWorkflowPassed("CI\tpush\tmain\tin_progress\t\n"), false);
  assert.equal(ciWorkflowPassed("CI\tpush\tmain\tcompleted\tsuccess\nCI\tpush\tmain\tcompleted\tfailure\n"), true);
  assert.equal(ciWorkflowPassed("merge-ready\tissue_comment\tmain\tcompleted\tsuccess\n"), false);
  assert.equal(ciWorkflowPassed(""), false);
  const { ciWorkflowState } = await import("../scripts/common.mjs");
  assert.deepEqual(["", "CI\tpush\tmain\tqueued\t\n", "CI\tpush\tmain\tcompleted\tsuccess\n", "CI\tpush\tmain\tcompleted\tcancelled\n"].map(ciWorkflowState), ["missing", "pending", "success", "failure"]);
  assert.equal(ciWorkflowPassed("CI\tpush\tv0.7.0\tcompleted\tsuccess\nCI\tpush\tmain\tcompleted\tfailure\n"), false);
  assert.equal(ciWorkflowPassed("CI\tpush\tother\tcompleted\tsuccess\n"), false);
});

test("the release gate refuses a planned release that lowers no comment since the last release (decision 0132)", async (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = gateDryRun(root);
  mkdirSync(join(root, "scripts"), { recursive: true });
  writeFileSync(join(root, "scripts", "comments-baseline.json"), '{"src/a.ts": 2}\n');
  const git = fakeCommands(root, {
    git: `case "$1 $2" in
      "worktree list") printf 'worktree ${root}\\nbranch refs/heads/main\\n\\n' ;;
      "branch --show-current") printf main ;;
      "status --porcelain") ;;
      "rev-parse HEAD"|"rev-parse origin/main") printf abcdef ;;
      "tag --merged") printf 'v0.8.0\\nv0.9.0-rc.1\\n' ;;
      "show v0.8.0:scripts/comments-baseline.json") printf '{"src/a.ts": 2}' ;;
    esac`,
  });
  const { env } = await githubMock(t);
  const result = await runAsync("release.mjs", ["0.9.0", "--dry-run"], { root, env: { ...env, PATH: `${git.split(":")[0]}:${path}` } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Release refused: .*scripts\/comments-baseline\.json holds 2 comments, 2 at v0\.8\.0: a planned release lowers it \(decision 0132\)/);
});
