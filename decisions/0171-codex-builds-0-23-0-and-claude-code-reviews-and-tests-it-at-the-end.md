# 0171 — Codex builds 0.23.0 and Claude Code reviews and tests it at the end

**Status:** Accepted by the author
**Date:** 2026-12-20
**Release:** 0.23.0 (process)
**Amends:** [0044](0044-claude-code-builds-codex-reviews.md) and [0063](0063-claude-sub-agent-reviews.md) (who builds, and whose pass `merge-ready` needs on a `codex/` PR), [0143](0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md) §2 and §3 (the review of each PR, for a `codex/` PR), [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §2 (one independent review per PR, for a `codex/` PR)
**Amended by:** [0173](0173-claude-code-builds-the-rest-of-0-23-0-alone-with-a-review-of-each-pr.md) (2026-12-20; 0.23.0): §1 and §3 end, Claude Code builds the rest of 0.23.0 on `claude/` branches with a `pr-reviewer` pass on each PR; §2 stays in code; §4 covers only the PRs Codex built (#799 to #802)
**Amended by:** [0182](0182-agents-md-holds-only-what-every-agent-needs.md) (2026-12-25; 0.24.0): 0.23.0 is released: Claude Code builds and Codex builds nothing, until a later decision
**Keeps:** [0040](0040-web-merges-and-merge-ready.md) and [0073](0073-main-requires-merge-ready.md) (the author merges every PR on the web page, and `main` requires `merge-ready`), [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §4 (the functional test)

## Context
Since 0044 and 0063, Claude Code builds every task and a second agent passes each PR before it can merge. On 2026-12-20 the author decided how 0.23.0 is built: "codex will build and only at the end claude will do a review of the work and test". Asked who passes each PR before it merges, the author chose: "Only the final Claude review — change the merge rule so Codex's PRs merge without a second agent. Claude reviews and tests everything at the end."

## Decision

### 1. Codex builds
From 0.23.0, and until a later decision, Codex builds every task in place of Claude Code: specs, contracts, skills, prompts and the CLI with its tests and fixtures. It takes the task's `CC-n` row and works on a `codex/<task-id>-<slug>` branch in its own worktree, made by `node scripts/task.mjs start <task-id> --codex`.

### 2. A Codex PR merges without a second agent's pass
On a `codex/` PR, `merge-ready` needs no verdict line from another agent. It still needs everything else it checks today: the branch and title format, every acceptance box ticked, the task's row `done` (#N), the base on `main`, and CI's `test`, `test-windows` and `test-macos` passed on the head commit. The author still merges every PR (0040, 0073 unchanged), and may turn on auto-merge as before (0143 §6). The rule lives in one place, `reviewersFor` in `scripts/common.mjs`: a `codex/` branch has no reviewer to wait for, and a `claude/` branch still needs `Review (Claude reviewer): pass at <sha>` or `Review (Codex): pass at <sha>`, as under 0063.

### 3. Codex ticks its own boxes
With no reviewer on the PR, Codex, the author agent, ticks each acceptance box itself with its evidence (a test name, or a command and its output) through `scripts/tick-box.mjs`. It still sets the row to `done` (#N) right after opening the PR (0143 §2), and writes no verdict line.

### 4. Claude Code reviews and tests the release at the end
When 0.23.0's tasks are merged, and before its first candidate, Claude Code reviews the release's work as a whole:
- **What it reads:** every PR of the release merged under this decision, against its task row (Output and Acceptance), the decisions the row cites and the contracts in `spec/`.
- **What it runs:** the tests and checks that bear on the work, on `main`, and the scenarios the release adds.
- **Where it reports:** its findings in one issue, named in 0.23.0's section of `build/TASKS.md`.
- **What follows:** each finding becomes a task of 0.23.0, built and merged before the first candidate, or is closed in the issue with its reason. A design question goes to the author.

The functional test (0144 §4) keeps its role: the whole end-to-end run on 0.23.0's candidate, in Claude Code and in Codex, and 0.23.0 is released only when it passes.

### 5. What stays
Specs before code (a CLI change follows a spec on `main` or in the same PR); one task per branch and worktree, made by `task.mjs`; small commits with the task id in the subject; the `**Changelog:**` line; the task's end-to-end scenario in its own PR (0118 §2); the leak check; no code comments (0126); `main` guarded (0038, 0073); the author's merge. A PR built by Claude Code on a `claude/` branch still needs another agent's pass, so a fix the author asks Claude Code for goes through the review of 0063.

## Consequences
- Each 0.23.0 PR merges after CI and its own ticks, with no second agent in between. A wrong behaviour can reach `main` and stays there until the final review or the functional test finds it.
- The branch prefix decides the rule. Who opened a branch is a convention, as who wrote a verdict was under 0063: a `codex/` branch made by another agent would also merge without a pass. Only Codex works on `codex/` branches.
- `AGENTS.md`, `docs/releasing.md`, `.claude/agents/pr-reviewer.md` and the PR template say who builds and when a PR needs a reviewer.
- 0.23.0's scope is unchanged: its rows, its release line and its check stay as 0170 and 0144 set them.

## Evidence
- The author's answers of 2026-12-20, quoted above (CC-658).
- `scripts/common.mjs` `reviewersFor` and `readinessProblems`, tests in `tests/scripts-pr.test.mjs`; `scripts/task.mjs start --codex`, test in `tests/scripts-task.test.mjs`.
