# 0143 — One test run per push, done before the review, and only serious findings block

**Status:** Accepted
**Date:** 2026-12-10
**Release:** 0.20.0 (CC-504)
**Amends:** [0063](0063-claude-sub-agent-reviews.md) (the order of the done commit and the pass; which findings block); [0124](0124-merge-ready-waits-for-test-and-test-windows.md) ("CI runs on `push` and on `pull_request`, so a job runs twice"); [0046](0046-stacked-task-branches.md) ("the done commit" among the per-PR rules); [0040](0040-web-merges-and-merge-ready.md) and [0073](0073-main-requires-merge-ready.md) (the author may let GitHub merge once `merge-ready` is green)
**Amended by:** [0171](0171-codex-builds-0-23-0-and-claude-code-reviews-and-tests-it-at-the-end.md) (2026-12-20; 0.23.0): §2 and §3: a `codex/` PR has no reviewer; Codex ticks its own boxes, and Claude Code reviews the release's work at its end
**Amended by:** [0177](0177-a-commit-of-the-task-list-only-keeps-the-tests-that-passed.md) (2026-12-23; 0.23.0): §1 and §2: a job leaves the suite out when it passed on an earlier commit of the PR and only the task list changed since
**Amended by:** [0179](0179-the-tests-run-in-parts-and-macos-runs-on-main.md) (2026-12-23; 0.23.0): §1: `test-macos` runs on a PR only when its changed files need it, and on every push to `main`
**Keeps:** one independent review of every PR; a pass that names the head commit; `test` and `test-windows` green on that head (0124); the author's approval of every merge; the ruleset (0073); the leak check; stacked PRs as drafts; no agent merges or pushes to `main` (0038)

## Context
On #582 to #591 (2026-12-07 to 12-10) a CI run took 8 to 16 minutes, and each push started two, one for `push` and one for `pull_request`. The last commit of every PR, `<id>: done (#N)`, changed one line, started CI again and needed one more round with the reviewer. On #587 to #590 the first review found nothing, and the PR still had to wait for that second run. Several rounds on other PRs were for small findings only. Two `compute merge-ready` runs close together left one cancelled on the head, and GitHub then showed a passed PR as unstable (#590). On 2026-12-10 a test that held `brain status-line` to 1000 ms took 1334 ms on a busy Windows runner and turned CI on `main` red at 656fc769. The author agreed the same day to the changes below.

## Decision

### 1. Tests once per push
- CI runs on `pull_request`, whatever the PR's base, and on `push` only for `main`. A branch with no PR, and a tag, start no run.
- A PR's run tests the PR merged into its base, as GitHub builds it at the push, and reports on the head commit, where `merge-ready` reads it. A PR that conflicts with its base gets no run, so `merge-ready` can't turn green on it.
- A new push to a PR stops the CI run of the commit it replaces, since only the head's results count. A run on `main` is never stopped: `release.mjs` and `main-guard` need each one.

### 2. `done` before the review
- Right after opening the PR, the author sets the row to `` `done` (#N) `` (`node scripts/task.mjs set <id> done --pr <N>`) and pushes it, then launches the reviewer. Fixes go on top, so the head that is reviewed and tested already holds it. The row reaches `main` only with the merge.
- The `review` status is no longer set. `task.mjs set … done` still takes a row left at `review`.
- `merge-ready` never takes another commit's test results or pass.

### 3. Only serious findings block
- **Serious (P1):** wrong behaviour (an acceptance criterion that isn't met and a spec that defines wrong behaviour included), lost data, or leaked private text. The reviewer posts no pass while one is open.
- **Small (P2):** everything else. With only small findings the reviewer posts the pass and lists them below it.
- The author puts a PR's open small findings into one issue, triaged at the next planning session. When the PR must change for a serious finding, they are fixed along the way instead.
- A pass names the head commit, so a PR that has passed isn't changed for a small finding.

### 4. The reviewer relies on CI for the full suite
- The reviewer runs the tests the change touches and its own probes, and may post the pass while CI runs: `merge-ready` waits for CI (0124).
- A test holds a speed promise by the work that takes the time (processes, reads, connections, waits), not by the clock, so a busy machine can't fail it.

### 5. `merge-ready`'s runs wait for each other
The runs for one PR queue (`queue: max`) instead of cancelling each other. Each reads the PR when it starts, so the last one posts the current state, and none is left cancelled on the head.

### 6. Auto-merge, by the author only
The author may turn on GitHub's auto-merge on a PR into `main`, which then merges once `merge-ready` is green. Turning it on is the author's approval of that merge. It needs "Allow auto-merge" in the repository's settings, which the author turns on. An agent never turns on either.

## Consequences
- A PR whose first review finds nothing serious needs one review round and one full CI run, side by side.
- A red test after the pass is fixed with a new commit, which needs a new pass, or, when the test is flaky, by running the job again.
- Small findings reach `main` and wait in an issue.
- The `workflow_run` and comment triggers of `merge-ready` use the workflow file on `main`, so §5 holds in full only once this decision's PR is merged.
- Built in CC-504: both workflows, `scripts/task.mjs`, the status line's test and spec sentence, `.claude/agents/pr-reviewer.md`, AGENTS.md, the PR template and docs/releasing.md.

## Evidence
- The author's agreement of 2026-12-10, relayed to CC-504.
- `gh run list --workflow CI` and the comments of #582 to #591. #589: the review that found nothing was posted at 10:38, and the done commit's CI ended at 10:52.
- #590's head b150ce93: one `compute merge-ready` check run `cancelled`, one `success`, `mergeStateStatus` `UNSTABLE`.
- GitHub's documentation, read 2026-12-10: [workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) (`concurrency`, `queue`), [events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) (`pull_request` and merge conflicts, `workflow_run`) and [auto-merge](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/automatically-merging-a-pull-request).
