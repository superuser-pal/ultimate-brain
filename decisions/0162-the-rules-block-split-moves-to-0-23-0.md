# 0162 — The rules block split moves to 0.23.0

**Status:** Accepted
**Date:** 2026-12-16
**Release:** 0.23.0
**Amends:** [0139](0139-a-wrap-up-offered-once-and-a-word-budget-before-the-rules-block-is-split.md) §3 and [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §8, on the release only (CC-500 ships in 0.23.0, not in 0.21.0)
**Keeps:** 0139 §3 otherwise (it opens with CC-499's numbers and the author's answer; today's block is its backup; no text leaves the block before the scenario passes in both agents and the author says so; the 2,500-word cap); [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) (each release's check)
**Amended by:** —

## Context
0139 §3 planned a trial: two sections of the rules block move to a file that the writing skills load, and the block keeps a copy until a scenario shows the split is safe. 0139 and 0142 §8 put that trial, CC-500, in 0.21.0. It had not started when the other work of 0.21.0 was being finished.

## Decision
- **CC-500 moves from 0.21.0 to 0.23.0.** The author chose it on 2026-12-15, in the session that coordinates 0.21.0.
- **Only the release changes.** The trial, its backup, its scenario and the author's yes stay as 0139 §3 says.

## Consequences
- The scenario's `since` is 0.23.0, so it runs in Claude Code and in Codex at 0.23.0's functional test (0144 §4).
- Until then every session reads the block whole, as today.
- CC-532 (0.22.0) measures the instruction files without waiting for the author's answer on the split.
- CC-534, which plans 0.23.0, gives CC-500 its place in the order.

## Evidence
- The author's choice of 2026-12-15.
- 0139 §3; 0142 §8; CC-500's row in [build/TASKS.md](../build/TASKS.md).
