# 0176 — A cancelled duplicate run does not count against a job that passed

**Status:** Accepted
**Date:** 2026-12-23
**Release:** 0.23.0 (CC-675)
**Amends:** [0124](0124-merge-ready-waits-for-test-and-test-windows.md) ("Every run of each job on that commit counts … and each must end `success`")
**Keeps:** [0149](0149-merge-ready-waits-for-test-macos-too.md)'s three jobs; [0143](0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md)'s one CI run per push

## Context
On 2026-12-23 GitHub started two CI runs for one push to #830 in the same second. CI's concurrency group cancelled one, and the other passed on all three systems. `merge-ready` read the cancelled run as not passed and stayed red, so the PR waited for a second full run of the same commit.

## Decision
- **A cancelled run of a job is left out when another run of the same job on the same commit ended `success`.** The commit was tested, and the cancelled run says nothing about it.
- **Everything else blocks as before:** a run that is queued or running, one that ended `failure`, `timed_out`, `skipped` or `neutral`, and a cancelled run with no passed run of that job beside it.
- `merge.mjs` reads check runs by the same rule.

## Consequences
- A PR no longer waits for a second full CI run because GitHub started a duplicate.
- A failure is never hidden: it blocks even when another run of the job passed.

## Evidence
- #830 at 416688c8: run 51315816863 passed `test`, `test-windows` and `test-macos`; run 51315816949, created in the same second, was cancelled, and `merge-ready` read "test ended cancelled, test-windows ended cancelled, test-macos ended cancelled".
- The author accepted the fix for 0.23.0 on 2026-12-23.
