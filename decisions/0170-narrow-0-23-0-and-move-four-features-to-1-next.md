# 0170 — Narrow 0.23.0 and move four features to 1.next

**Status:** Accepted by the author
**Date:** 2026-12-18
**Release:** 0.23.0 (scope)
**Amends:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §6 and §10 and [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7 (the 0.23.0 feature set and order), [0150](0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) §1 (scheduled app pulls), [0115](0115-obsidian-as-a-reading-room-in-0-19-0.md) (Obsidian), [0112](0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §9 (Think it through), and [0139](0139-a-wrap-up-offered-once-and-a-word-budget-before-the-rules-block-is-split.md) §1 (the wrap-up offer), on release placement.
**Keeps:** [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §4 (the full functional test in both agents), [0162](0162-the-rules-block-split-moves-to-0-23-0.md) (the rules-block trial, its fallback and the author's approval), and [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) (1.0.0 is the beta and Upkeep and Doing is its first-month focus).
**Amended by:** [0166](0166-save-this-chat-a-short-handoff-you-approve-once.md) (2026-12-24): 1.next holds one more candidate, "Save this chat"
**Amended by:** [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) (2026-12-24; 0.24.0): 1.next holds two more candidates: one-click approval of a prepared change (CC-565) and converting a space's language

## Context

The author reviewed the size of 0.23.0 and chose which features to defer. The choices were confirmed before CC-534, which starts after 0.22.0 is released.

## Decision

- **Keep in 0.23.0.** The rules-block split trial (CC-500), Factory starter (CC-415 to CC-417 and U-50), routing in connected folders and Factories (CC-475), and reports about people and organisations with evidence freshness. CC-378 and CC-380 still cover the weekly review, knowledge upkeep and “Audit my knowledge”. The learning loop, where things go, tasks for the brain, and finished-task learning stay in scope.
- **Keep guided scheduling (CC-600).** Guide and verify scheduling of catch-up and weekly review on macOS and Windows. Each supported external app is pulled on request in an agent session. This uses the existing scheduling and connector paths, with the established approval and source-handling rules. The functional test still includes unattended brain operation and connector lifecycle checks for supported session pulls, plus the proofs in CC-593 to CC-597.
- **Move four features to `1.next`.** Scheduled app pulls, the optional Obsidian reader (CC-406 to CC-408 and U-49), “Think it through” (0112 §9, split out of CC-378), and the proactive wrap-up offer (CC-498). Keep their designs and acceptance criteria for post-beta planning. `1.next` is the backlog after 1.0.0 with no assigned release or delivery order. Scheduled pulls still require the unattended connector checks in both agents on both systems when picked up.
- **Set the build order after 0.22.0.** CC-534 uses the scope above to order the remaining work, identify the necessary skill and guide changes, and triage the short-check list before the first candidate. The existing final-answer checks on retrieval and citations still apply.

## Consequences

The release plan and roadmap carry the approved scope. Deferred tasks keep their IDs. The two deferred features without their own implementation rows get IDs when planned into a release. This decision changes planning documents only.

## Evidence

The author's confirmed scope choices and approval to record them on 2026-12-18. The inherited criteria are in [the task plan](../build/TASKS.md) and [CC-461's history](../build/HISTORY.md#cc-461--connected-sources-pulled-on-a-schedule-the-checks-then-the-contract-and-the-cli-0123-2-0125-1--done-698).
