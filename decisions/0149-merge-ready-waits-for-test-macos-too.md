# 0149 — `merge-ready` waits for `test-macos` too

**Status:** Accepted
**Date:** 2026-12-15
**Release:** 0.21.0 (CC-526)
**Amends:** [0124](0124-merge-ready-waits-for-test-and-test-windows.md) ("Only those two jobs")
**Amended by:** [0179](0179-the-tests-run-in-parts-and-macos-runs-on-main.md) (2026-12-23; 0.23.0): `test-macos` runs on every push to `main`, and is run and required on a PR only when its changed files need it
**Amended by:** [0184](0184-the-macos-tests-run-in-parts-too.md) (2026-12-26; 0.24.0): `test-macos` sums up jobs that each run a part of the suite
**Keeps:** 0124 otherwise (every run of a required job on the head ends `success`; a skipped one is no pass); [0143](0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md) §1 (one CI run per push to a PR); [0073](0073-main-requires-merge-ready.md)'s ruleset, which requires only `merge-ready`

## Context
CI ran the suite on Ubuntu and Windows, and on macOS only on the author's own computer. The product runs on macOS and Windows alike ([0104](0104-product-design-principles.md) §7), and no automated test called the real launchd. [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §8 put the tests on macOS in CI in 0.21.0, as CC-526, whose accepted row makes `merge-ready` wait for them.

## Decision
- **CI has a `test-macos` job on `macos-latest`.** It runs what `test` runs, on each push to a PR and on each push to `main`, and has no condition that skips it.
- **`merge-ready` requires `test`, `test-windows` and `test-macos`** to have passed on the PR's head commit, by 0124's rules.
- **One test loads an entry into the real launchd, on a GitHub macOS runner only.** It installs the schedule of a synthetic brain under a temporary home, has launchd run it, and removes it. Everywhere else it is skipped, so the suite never adds an entry to a developer's own login session.

## Consequences
- A PR whose last CI run started before this reached `main` has no `test-macos` on its head. `merge-ready` says "test-macos has not run" until the next push to it.
- Standard runners are free on a public repository. GitHub's Free and Pro plans run at most 5 macOS jobs at once, so with more PRs pushed together the rest wait, and `merge-ready` with them.
- If the job comes to cost too much or to hold PRs back, the author may move it to `main` and a label. `merge-ready` then stops requiring it in the same change, since a job that has not run keeps it red.
- The ruleset doesn't change, and no repository setting has to.

## Evidence
- GitHub's documentation, read 2026-12-15: [limits](https://docs.github.com/en/actions/reference/limits) (concurrent jobs), [billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) and [runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
- The job's measured minutes are in CC-526's PR.
