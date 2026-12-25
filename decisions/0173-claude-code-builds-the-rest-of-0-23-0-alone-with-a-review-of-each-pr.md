# 0173 — Claude Code builds the rest of 0.23.0 alone, with a review of each PR

**Status:** Accepted by the author
**Date:** 2026-12-20
**Release:** 0.23.0 (process)
**Amends:** [0171](0171-codex-builds-0-23-0-and-claude-code-reviews-and-tests-it-at-the-end.md) §1, §3 and §4 (who builds 0.23.0, who ticks the boxes, and which PRs the end review covers)
**Amended by:** [0182](0182-agents-md-holds-only-what-every-agent-needs.md) (2026-12-25; 0.24.0): after 0.23.0 too, Claude Code builds and each PR has its review; the rules' places are 0182's
**Keeps:** [0063](0063-claude-sub-agent-reviews.md) and [0143](0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md) §2 and §3 (the `pr-reviewer` pass on each `claude/` PR, and only serious findings block), [0040](0040-web-merges-and-merge-ready.md) and [0073](0073-main-requires-merge-ready.md) (the author merges every PR, and `main` requires `merge-ready`), [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §4 (the functional test), 0171 §2 (the merge rule for a `codex/` branch, left in code)

## Context
0171 made Codex the builder of 0.23.0, its PRs merging with no second agent's pass and Claude Code reviewing the release's work at its end. Codex built four PRs under it: #799, #800, #801 and #802. On the evening of 2026-12-20 the author ended Codex's part: "codex is out of the picture they don't build now you are the sole contributor to 0.23.0". Asked how each PR Claude Code builds is reviewed, the author chose: "pr-reviewer per PR: return to 0063 for the rest of 0.23.0: claude/ branches, a pr-reviewer pass on each PR, only serious findings block." Asked who reviews the PRs Codex built, the author chose: "Claude, at the end: keep 0171 §4 for the Codex-built PRs only." The author also approved Claude Code pushing a one-line index fix onto #801's `codex/` branch, commit 99548b56; that PR stays under the end review.

## Decision

### 1. Claude Code builds the rest of 0.23.0
0171 §1 ends. Claude Code builds every remaining 0.23.0 task, on a `claude/<task-id>-<slug>` branch in its own worktree, made by `node scripts/task.mjs start <task-id>`. Codex builds nothing in 0.23.0, and no new `codex/` branch is made.

### 2. Each PR has a review again
The review of 0063 and 0143 applies to each PR Claude Code builds: once the PR is open and its row says `done` (#N), the `pr-reviewer` sub-agent reviews it, ticks its acceptance boxes with evidence through `scripts/tick-box.mjs` and posts `Review (Claude reviewer): pass at <sha>`. Only serious findings block (0143 §3). `merge-ready` needs that pass, as it does today on a `claude/` branch. 0171 §3 ends: no author agent ticks its own boxes.

### 3. The merge rule for a `codex/` branch stays in code
0171 §2's rule stays in `reviewersFor` in `scripts/common.mjs`, with no `codex/` branch in use for new work; `task.mjs start --codex` stays too. No code changes. The rule still applies to #801, the only Codex-built PR still open.

### 4. The end review covers the Codex-built PRs only
0171 §4 keeps its form (what it reads, what it runs, one issue, each finding a 0.23.0 task or closed with its reason, before the first candidate), and covers only the PRs Codex built: #799, #800, #801 and #802. The PRs Claude Code builds had their review before they merged and are not read again there. The functional test (0144 §4) keeps its role.

## Consequences
- Each remaining 0.23.0 PR waits for a `pr-reviewer` pass before it can merge, as before 0.23.0.
- The end review is smaller: four PRs. Commit 99548b56 on #801 was written by Claude Code and is read there with the rest of the PR.
- These files say who builds 0.23.0 and follow this decision: the "Current phase" bullets of `AGENTS.md`, 0.23.0's section of `build/TASKS.md`, `docs/releasing.md` and `.claude/agents/pr-reviewer.md`. `docs/orca.md` already says build agents are Claude. The PR template still describes both branch kinds and needs no change.
- 0.23.0's scope is unchanged: its rows, its release line and its check stay as 0170, 0172 and 0144 set them.

## Evidence
- The author's answers of 2026-12-20 evening, quoted above (CC-665).
- `scripts/common.mjs` `reviewersFor`, tests in `tests/scripts-pr.test.mjs`, unchanged.
