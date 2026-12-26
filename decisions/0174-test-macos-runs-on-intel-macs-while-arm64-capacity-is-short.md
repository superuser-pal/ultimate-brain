# 0174 — `test-macos` runs on Intel Macs while GitHub's arm64 capacity is short

**Status:** Accepted
**Date:** 2026-12-22
**Release:** 0.23.0 (CC-670)
**Amends:** [0149](0149-merge-ready-waits-for-test-macos-too.md) ("a `test-macos` job on `macos-latest`")
**Amended by:** [0179](0179-the-tests-run-in-parts-and-macos-runs-on-main.md) (2026-12-23; 0.23.0): the job stays on the Intel runner; it is required on a PR only when its changed files need it, and `test` is split into parts
**Amended by:** [0184](0184-the-macos-tests-run-in-parts-too.md) (2026-12-26; 0.24.0): the Intel runner stays, for the parts and the package job that `test-macos` sums up
**Keeps:** 0149 otherwise: the job's name, its steps (the same as `test`'s), the real-launchd test on a GitHub macOS runner, and `merge-ready` requiring `test`, `test-windows` and `test-macos`

## Context
On 2026-12-22 GitHub's arm64 macOS runners (`macos-latest`) kept dropping queued jobs with "The job was not acquired by Runner of type hosted even after multiple attempts". #811's `test-macos` was cancelled three times without starting, and every 0.23.0 PR waited on it. The same day, a job on `macos-15-intel` got a runner within minutes. The author chose to switch ("wait for macOS, switch this evening if needed").

## Decision
- **`test-macos` runs on `macos-15-intel`**, the Intel macOS runner. Nothing else about the job changes.
- **It moves back to `macos-latest`** in a one-line task once arm64 jobs start reliably again, or before GitHub retires the Intel image, whichever comes first. That task's decision supersedes this one.

## Consequences
- The CLI is Node with no native modules, so its behaviour doesn't depend on the CPU; macOS paths, launchd and the file system are the same on both images.
- A PR whose last CI run used `macos-latest` needs a push after this reaches `main` (a merge of `main` is enough) for its `test-macos` to run on Intel.
- `tests/scripts-pr.test.mjs` checks the runner named here.

## Evidence
- #811's run 51050708265: `test-macos` cancelled with 0 steps three times on 2026-12-22.
- #819's run 51097947706: `test-macos` on `macos-15-intel` started about 7 minutes after it was queued.
