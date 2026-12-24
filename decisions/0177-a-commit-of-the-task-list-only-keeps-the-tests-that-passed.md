# 0177 — A commit of the task list only keeps the tests that passed

**Status:** Accepted
**Date:** 2026-12-23
**Release:** 0.23.0 (CC-673)
**Amends:** [0143](0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md) §1 (each push to a PR runs the whole suite) and §2 ("`merge-ready` never takes another commit's test results or pass": the test results); [0124](0124-merge-ready-waits-for-test-and-test-windows.md) (a head's green job means that the suite ran on that head)
**Keeps:** 0124's and [0149](0149-merge-ready-waits-for-test-macos-too.md)'s three jobs, each ending `success` on the head, with a skipped job counted as red; [0176](0176-a-cancelled-duplicate-run-does-not-count-against-a-job-that-passed.md); a reviewer's pass that names the head; the full suite on every push to `main`

## Context
Every change of a PR's head runs the full suite on three systems, which took up to 70 minutes on 2026-12-23. That includes a commit that only corrects a line of `build/TASKS.md`, a file that no test and no part of the package reads. The author agreed that day that a commit of planning files only shouldn't run the suite again.

## Decision

### 1. When the suite is left out
On a PR, each of `test`, `test-windows` and `test-macos` starts and first looks for its own earlier result. It leaves the suite out only when both hold:
- **an earlier commit of the same PR passed the same job,** as `merge-ready` reads a pass (0176);
- **every commit after that one, up to the head, has one parent and changes only the planning files.** A merge, of `main` or of any other branch, never qualifies: it brings in code that was not tested with this PR.

A cancelled, queued or running result is no pass. The search goes on to the commit before it, on the same two conditions. A result that ended any other way ends the search, and the suite runs.

### 2. The planning files
They are `build/TASKS.md` and `build/HISTORY.md`, changed in place. `decisions/` and `docs/` are not among them: tests read some of their files, and the package ships others. CI removes the two files before it runs the suite, so a test that comes to read one fails there.

### 3. What always runs
The leak check in `test` and `test-macos`, and `pr-format`, which holds the task-row checks, run on every head. The job ends `success` on the head itself, so `merge-ready` and the ruleset don't change.

### 4. In doubt, the suite runs
It runs when GitHub can't be read, when an answer isn't what was expected, when the head isn't in the PR's list of commits, and after an empty commit. It also runs on every push to `main`.

## Consequences
- A correction of a task's row after CI has passed costs a minute or two on each system, plus the wait for a runner. The reviewer still has to pass the new head.
- **The push that sets a row to `done` gains nothing.** It comes right after the PR opens, so it cancels the first run before any job has passed, and the suite runs on the new head. The rule isn't bent for it.
- The earlier pass tested the PR merged into its base as the base was then, and a later push doesn't test it against a newer base. That is already so for a passed PR that isn't pushed again (0073 leaves "Require branches to be up to date" off), and `main`'s own run still tests the result.

## Evidence
- The full suite passes with the two files removed (CC-673's PR).
- `scripts/passed-suite.mjs`, with its cases in `tests/scripts-passed-suite.test.mjs`.
- The author's agreement of 2026-12-23, relayed to CC-673.
