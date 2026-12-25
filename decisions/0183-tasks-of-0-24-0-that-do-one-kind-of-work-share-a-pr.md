# 0183 — Tasks of 0.24.0 that do one kind of work share a PR, this once

**Status:** Accepted (by the author, 2026-12-25)
**Date:** 2026-12-25
**Release:** 0.24.0 (process; in CC-689's PR)
**Amends:** [0179](0179-the-tests-run-in-parts-and-macos-runs-on-main.md), "Not taken" (a rule that groups tasks into one PR), for 0.24.0 only; [0046](0046-stacked-task-branches.md) and [0038](0038-delivery-lanes-and-release-gates.md) (one branch per task), for the same release only
**Keeps:** one CI run per push and every test on it (0143, 0179); a reviewer's pass and the author's merge on every PR (0063, 0040); each task's own row, `**Changelog:**` line and acceptance; one worktree per task while it is built

## Context
Español was built as 27 tasks, each on its own branch and finished before the first PR opened. As 27 PRs they need 27 full CI runs, 20 of them with macOS, and one more run on `main` after each merge. Some of the tasks are the same move in different files, or one change built in steps.

## Decision

### 1. The groups
In 0.24.0, these tasks share a PR, on the branch of the first one named:
- CC-689, CC-690, CC-691, CC-692 and CC-693: texts moved to a catalog, area by area.
- CC-699 and CC-703: Notion Brain Assistant and the Spanish template's list, which is built on it.
- CC-711 and CC-712: the last texts, under one check and one list.
- CC-705 and CC-706: the ranking, and Spanish search on top of it.
- CC-707, CC-708 and CC-709: speed, measured together.

Every other task keeps a PR of its own, so 27 become 18.

### 2. How a grouped PR is reviewed
- Its body holds the acceptance boxes of every task, under a heading for each. A box starts with its task's id, so that each can be ticked on its own.
- Each of its rows is set to `done` with the PR's number.
- **The scripts read only the row the branch is named after.** The reviewer checks the other rows by hand: the status, the `**Changelog:**` line and each acceptance line, with evidence for each box as always.
- A serious finding in one task holds the whole group.

### 3. This once
From 0.25.0 on, a task has its own branch and its own PR again. Another release that wants groups needs its own decision.

## Consequences
- Nine fewer CI runs on PRs, and nine fewer on `main`.
- A grouped PR is longer to read, and is reverted as a whole.
- No script changes.

## Evidence
- The author's yes of 2026-12-25 to 18 PRs in place of 27, for 0.24.0 only.
- Recent runs with macOS took 57 to 137 minutes, mostly about 77 (read from GitHub on 2026-12-24).
