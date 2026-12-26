# 0179 — The tests run in parts, and macOS runs on `main`

**Status:** Accepted (by the author merging CC-676's PR)
**Date:** 2026-12-23
**Release:** 0.23.0 (CC-676)
**Amends:** [0124](0124-merge-ready-waits-for-test-and-test-windows.md) (what a green `test` and `test-windows` stand for); [0143](0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md) §1 (each push to a PR runs the suite on every system); [0149](0149-merge-ready-waits-for-test-macos-too.md) (`test-macos` on each push to a PR, "no condition that skips it", and always required); [0174](0174-test-macos-runs-on-intel-macs-while-arm64-capacity-is-short.md) (`merge-ready` requires `test-macos`; its steps are the same as `test`'s)
**Keeps:** 0143 otherwise (one CI run per push, beside the review; auto-merge by the author only, §6); every test on Linux and Windows for every PR; 0174's Intel runner; [0176](0176-a-cancelled-duplicate-run-does-not-count-against-a-job-that-passed.md); [0177](0177-a-commit-of-the-task-list-only-keeps-the-tests-that-passed.md); [0073](0073-main-requires-merge-ready.md)'s ruleset; `release.mjs` refusing while CI on `main` isn't green
**Amended by:** [0183](0183-tasks-of-0-24-0-that-do-one-kind-of-work-share-a-pr.md) (2026-12-25; 0.24.0): "Not taken": in 0.24.0 only, tasks that do one kind of work share a PR
**Amended by:** [0184](0184-the-macos-tests-run-in-parts-too.md) (2026-12-26; 0.24.0): macOS runs in four parts and a package job, `test-macos` sums them up, and a cancelled part starts again

## Context
A PR waited one to three hours for its tests. From 2026-12-22 to 12-23 a passed `test` took a median of 20 minutes, `test-windows` 41 and `test-macos` 53, and `test-macos` waited up to 67 minutes for a runner. In the 18 PR runs since 12-20 with a red test job, macOS alone was never the reason; in 8 of them it was cancelled before it ended. Windows alone was red on 4 PRs. The author decided on 2026-12-23 to split the suite, to take macOS off most PRs and to keep Windows whole.

## Decision

### 1. The suite runs in parts
- On Linux and Windows the suite runs in parallel jobs, each a share of the test files (`node --test --test-shard`). The package test is one more job, and it also holds what runs once per system: the leak check, the typecheck, the comment lint and Windows' line-ending check.
- **`test` and `test-windows` keep their names and only sum up.** Each runs always, and fails when any of its parts failed, was cancelled or didn't run.
- Every test file is in exactly one part. A test holds that on every run, against the workflow's own command.
- **0176 and 0177 read a job through its parts.** A failed part is a failed job. A summing job that failed only because parts were cancelled or skipped counts as cancelled, as it did before the split. A part leaves its tests out only when the whole job passed on the earlier commit.

### 2. macOS runs on `main`, and on a PR that needs it
- `test-macos` runs in full on every push to `main`. `release.mjs` refuses until `main`'s newest CI run is green, macOS included.
- A PR needs it when it adds, changes, removes or renames a file on the list in `scripts/macos-tests.mjs`: launchd, the keychain, the scheduler, real paths, the package test, `package.json` and its lock file, and the CI workflow. CI and `merge-ready` read that one list, and a test fails when a file under `src/`, `templates/`, `tests/`, `scripts/`, `bin/` or `eval/` uses launchd, the keychain, the scheduler or real paths and isn't on it. Tests count too: they resolve the temporary folder because on macOS it is a link. Only Markdown files are left out, since nothing runs them.
- **In doubt it is needed:** when the PR's changed files can't be read, the list is cut off, or the head moved meanwhile.
- **`merge-ready` decides from the changed files,** not from the job having been skipped. A skipped `test-macos` on a PR that needs it stays red. One that failed blocks also on a PR that doesn't need it.

### 3. A cancelled `test-macos` starts again
A workflow restarts that job when it was cancelled and no step of its run failed, up to three attempts in all. `test` and `test-windows` failing over cancelled parts is no failed step. It leaves the job alone when the commit is no longer an open PR's head or `main`'s newest, as after a newer push, and when another run of the job on that commit is running or has passed. GitHub's reason for the cancel isn't read, so a job cancelled by hand starts again too.

## Consequences
- A fault that shows only on macOS, in a file that isn't on the list, reaches `main` and shows there when `main`'s run ends. It blocks the release, not the PR that brought it.
- A PR whose head was tested before the split keeps its result: `merge-ready` reads one job per system as before.
- Each PR's run takes more jobs at once, and GitHub's Free plan runs 20, five of them on macOS. With several PRs pushed together the later ones wait. The measured times are in CC-676's PR.
- Left for later, only if Windows is still slow: faster end-to-end, evaluation and script tests, about 40% of its time.

## Not taken
The review before the tests, tests picked by hand as the gate, a rule that groups tasks into one PR, and any test dropped from Windows.

## Evidence
- The runs of 2026-12-20 to 12-23, read from GitHub's API; `scripts/macos-tests.mjs` applied to the last 60 merged PRs asks for macOS on 40 of them.
- Run 51342042405 on `main`: `test-macos` ended cancelled, with no step and "The job was not acquired by Runner of type hosted even after multiple attempts", as on #811.
- GitHub's documentation, read 2026-12-23: [limits](https://docs.github.com/en/actions/reference/limits) and [workflow cancellation](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-cancellation).
- The author's decisions of 2026-12-23, relayed to CC-676.
