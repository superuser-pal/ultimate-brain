# 0124 — `merge-ready` waits for `test` and `test-windows` on the head commit

**Status:** Accepted
**Date:** 2026-12-02
**Release:** 0.20.0 (CC-460)
**Amends:** [0040](0040-web-merges-and-merge-ready.md) ("CI and mergeability are shown by GitHub itself, so `merge-ready` leaves them out"; the events that recompute it); [0073](0073-main-requires-merge-ready.md) ("Keeps … what `merge-ready` checks"; "The PR page still shows CI")
**Keeps:** 0073's ruleset as it is (only `merge-ready` is required, the Repository admin bypass, "Require branches to be up to date" off); 0040's web merge and `main-guard`; 0063's reviewers and their pass lines; 0046's stacks; 0038's `pre-push` hook and deny rules
**Amended by:** [0143](0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md) (2026-12-10; 0.20.0): CI runs once per push to a PR (`pull_request`), and on `push` only for `main`; `merge-ready`'s runs queue
**Amended by:** [0149](0149-merge-ready-waits-for-test-macos-too.md) (2026-12-15; 0.21.0): `merge-ready` also waits for `test-macos`
**Amended by:** [0176](0176-a-cancelled-duplicate-run-does-not-count-against-a-job-that-passed.md) (2026-12-23; 0.23.0): a cancelled run is left out when another run of the same job passed on that commit
**Amended by:** [0177](0177-a-commit-of-the-task-list-only-keeps-the-tests-that-passed.md) (2026-12-23; 0.23.0): a job can end `success` on the head without the suite when it passed on an earlier commit of the PR and only the task list changed since
**Amended by:** [0179](0179-the-tests-run-in-parts-and-macos-runs-on-main.md) (2026-12-23; 0.23.0): `test` and `test-windows` sum up jobs that each run a part of the suite, and `test-macos` is required only on a PR that needs it

## Context
Decision 0040 left CI out of `merge-ready`, since the PR page shows it, and 0073 kept that when the ruleset began to require `merge-ready`. In 0.19.0 three PRs merged with `merge-ready` green and CI red on their head: #528 with the doc-shape tests failing, and #538 and #540 with `test-windows` failing. `release.mjs` refuses while CI on `main` is red, so the release candidate waited for fixes (CC-445). Showing CI beside a green `merge-ready` was not enough: the green status read as "ready". The author agreed on 2026-12-02 that `merge-ready` should wait for the test jobs.

## Decision
- **`merge-ready` also requires CI's `test` and `test-windows` jobs to have passed on the PR's head commit.** Every run of each job on that commit counts (CI runs on `push` and on `pull_request`, so a job runs twice), and each must end `success`. A job that has not run, is queued or running, or ended `failure`, `cancelled`, `timed_out`, `skipped` or `neutral` keeps `merge-ready` red, and its description names the job. A skipped job counts as not passed: neither job has a condition that skips it on a PR, so a skip means something is wrong.
- **Only those two jobs.** `pr-format` already checks what `merge-ready` checks itself, and other check runs (`compute merge-ready`, `skills-integration`) are not CI's tests. `merge.mjs` keeps refusing on any failed check run, as before, and now also on these two.
- **`merge-ready` is recomputed when the `CI` workflow completes** (a `workflow_run` trigger), besides the PR, review and comment events of 0040. It is computed for the PR's current head commit only: a CI run for an older head recomputes the status, which still reads the newest head's jobs.
- **The ruleset doesn't change.** It still requires only `merge-ready` (0073); `merge-ready` itself now checks the two jobs, so no repository setting has to change.

## Consequences
- A PR whose tests fail on either platform can't merge with the normal click. The bypass of 0073 is still only for a missing reviewer.
- `merge-ready` is red from each push until CI finishes, with "`test` is running" in its description. It turns green on its own when CI passes, if nothing else is missing.
- `workflow_run` runs from the workflow file on `main`, so the new trigger works only once this decision's PR is merged; until then a comment or an edit recomputes the status.
- Built in CC-460: `readinessProblems` in `scripts/common.mjs` reads the head's check runs as `merge.mjs` did, the `workflow_run` trigger and `checks: read` in `.github/workflows/merge-ready.yml`, and docs/releasing.md.

## Evidence
- #528, #538 and #540: merged during 0.19.0 with `merge-ready` green while CI was red on their head; CC-445 (#541) made `test-windows` pass again before the candidate.
- The author's agreement of 2026-12-02, relayed to CC-460: `merge-ready` gates on `test` and `test-windows` for the head commit, and the ruleset stays as it is.
