# 0172 — The 0.23.0 scope review: private memory, guided scheduling and the rules trial

**Status:** Accepted by the author
**Date:** 2026-12-20
**Release:** 0.23.0
**Amends:** [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7, on the learning loop in this release.
**Keeps:** [0008](0008-agent-memory-store.md), [0074](0074-scoped-memory-handovers-and-bounded-recall.md), [0137](0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md), [0162](0162-the-rules-block-split-moves-to-0-23-0.md), [0170](0170-narrow-0-23-0-and-move-four-features-to-1-next.md) and [0171](0171-codex-builds-0-23-0-and-claude-code-reviews-and-tests-it-at-the-end.md).
**Amended by:** [0175](0175-the-rules-block-cap-is-2-850-words-until-the-split-trial.md) (2026-12-22; 0.23.0): CC-500's cap is 2,850 words, not 2,500: the block isn't trimmed to 2,500 before the trial

## Decision

- **CC-544.** The Notion weekly row shows the candidate count. The agent session alone names the memories, explains each reason and asks for agreement. Propose an eligible memory after 90 days without a recorded delivery if the local history covers that period, or after a review date explicitly set for that memory has passed. New, missing or reset tracking cannot establish 90 days of inactivity. Set no review date by default. Give a memory the user chooses to keep a 30-day pause before it can be suggested again. Recheck the version before retiring it and ask again if it changed.
- **CC-545.** Keep the existing offer within a session. Drop the cross-session offer from this release. The product keeps no new record of unaccepted corrections.
- **CC-500.** Run the trial with the full instruction block as backup. Bring it within the existing 2,500-word cap by trimming wording while preserving its rules. Verify that both agents can follow the trial file and complete a write even when no skill is already loaded. Removing the duplicated sections still requires the scenario to pass in both agents on a candidate and the author's subsequent agreement.
- **CC-600.** Start the same agent in the same execution context the scheduled job uses. Use its existing tools and read-only checks for sign-in, permissions, Notion and backup access. An unmade check has its own result. The test writes nothing to the brain, Git or Notion. Keep the existing secure-store sign-in path and the boundaries on program access. Offer an optional model per job in both agents, disclose the daily job's expected cost and offer a ceiling only where the provider enforces it.

The four 1.next deferrals in 0170 stand. The build plan orders the retained tasks and the functional test, including the 0.22.0 recovery findings.

## Evidence

The author's answers in the 0.23.0 opening scope review on 2026-12-20, in order: “Use these defaults”, “Keep today’s behavior”, “Run the trial with the full block as backup”, “Use the scheduled agent and read-only checks”, and “Use per-job model settings and surface enforceable ceilings only”. See [CC-534](../build/TASKS.md#0230--the-learning-loop-the-moved-features-and-the-functional-test-decisions-0142-0144-0170-0172) for the application of the outcomes.
