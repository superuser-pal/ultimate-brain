# 0141 — The tag is checked on every pull

**Status:** Accepted
**Date:** 2026-12-07
**Release:** 0.20.0
**Amends:** [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §2 (the tag check runs on every pull, not only the first one under a source rule)
**Keeps:** 0125 §2's other rules (the first apps and their tags; a rule refused with "this connector can't filter by your tag"); [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2 (nothing untagged is read); [0134](0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md); [0015](0015-notion-access-via-mcp.md); [0104](0104-product-design-principles.md)
**Amended by:** [0151](0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md) (2026-12-15; 0.21.0): when the tag is a place you name (Teams, Google Calendar), the check reads the place each item came from
**Amended by:** [0155](0155-slack-is-pulled-from-a-channel-you-name.md) (2026-12-15; 0.21.0): the same for Slack, whose tag is a channel

## Context

0125 §2 checks, on the first pull under a source rule, that every item the connector returned carries the tag, because filtering through Drive's and Slack's connectors is unconfirmed. A connector is the app's, and it can change after that first pull. With one check, a filter that stops working later would let untagged items in unseen.

CC-451's contract (PR #584) put the choice to the author: (A) on every pull; (B) on the first pull only.

## Decision

- **Every pull under a source rule, or from a connected database in source mode, checks that every item listed carries the tag.** One that doesn't refuses the rule, as 0125 §2 says for the first pull: nothing of that pull is read further or kept.
- A refused rule stays refused until its tag changes.
- The check reads only what the connector lists about an item, never its text, so it costs the user nothing.

## Consequences

- The contract is `spec/capture-and-review.md` §14.4 and `spec/cli.md` §5.46.2; CC-452 builds and tests it.
- An "Amended by 0141" line in 0125; a line in CC-451's row.

## Evidence

- The author's answer of 2026-12-07 to question 1 of CC-451 (PR #584): (A).
