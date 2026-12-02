# 0132 — Every release lowers the comment baseline

**Status:** Accepted
**Date:** 2026-12-02
**Release:** 0.20.0
**Amends:** [0126](0126-code-carries-no-comments.md) §2 (the ratchet is also checked at release) and §4 (the order: one folder per planned release until none is left)
**Keeps:** [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) (one release per planned set; a patch for a trust, data-loss or recovery fault ships as soon as it is ready)

## Context

On 2026-12-02, once 0126 was in review, the author asked for the comment clean-up to run once every release, so that comments never build up.

0126's check already refuses a new comment in CI and in the pre-commit hook. Two things it does not do:

- **Make the old comments go.** After CC-465, the baseline holds 3,314 comments in 237 files (tests/, eval/, scripts/, bin/). Nothing makes a release clear any of them; CC-466 to CC-468 are planned, but a plan can slip.
- **Stop a hand edit.** `update` never raises a count, but `scripts/comments-baseline.json` is a plain file: a PR can raise a count by editing it, and `check` then passes.

## Decision

### 1. Each planned release clears comments
- The plan of each planned release (x.y.0) holds one `/delete-comment` task while the baseline holds any comment, taking the folder with the most comments, or part of it if it is too large to review in one PR.
- `release.mjs` refuses a planned release, and its candidates, when the baseline's total is not lower than at the last stable release tag (`vX.Y.Z`, no prerelease part, reachable from `HEAD`). An empty baseline passes.

### 2. No release raises a count
- `release.mjs` refuses any release, a patch included, when a file's count in the baseline is higher than at the last stable release tag, or a file that had none there has some.
- A patch needs nothing more, so a trust fix is never held for a sweep (0118).

### 3. Where it runs
- `node scripts/comments.mjs release <version>` runs the same check on its own; `release.mjs` runs it beside its other gates, as rule 12 of docs/releasing.md.
- A tag whose commit has no baseline (any release before 0126) gives nothing to compare with, and the check passes.

## Consequences

- From the release after the one that first ships the baseline, each planned release sheds comments until none is left; after that, the check only keeps it at zero.
- A raised count found at release time must be fixed on `main` (the comments removed, `update` run) before the release; the release is not cut around it.

## Evidence
- `scripts/comments.mjs` (`releaseProblems`), `scripts/release.mjs`, `tests/scripts-comments.test.mjs`, `tests/scripts-release-gate.test.mjs`.
