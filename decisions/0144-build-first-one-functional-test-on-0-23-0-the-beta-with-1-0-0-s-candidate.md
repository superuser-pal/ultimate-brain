# 0144 — Build first: a short check per release, one functional test on 0.23.0, the beta with 1.0.0's first candidate

**Status:** Accepted
**Date:** 2026-12-10
**Release:** 0.20.0 (§1 to §5); 0.21.0 to 0.24.0 (§7); 1.0.0 (§6)
**Amends:** [0061](0061-roadmap-and-launch-boundary.md) (how the releases to 1.0.0 are tested; their order is 0142's); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §5 and §6 (the whole end-to-end run is for 0.23.0's candidate; 0.20.0, 0.21.0, 0.22.0 and 0.24.0 get the short check); [0135](0135-a-new-candidate-reruns-what-its-fixes-touch-and-what-failed.md) §1 (the same); [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §2 (Codex's unattended scenarios gate 0.23.0, not 0.20.0), §4.2 (`release.mjs` reads the verdict from 0.23.0), §9 (the spike starts beside 0.20.0; both its outcomes are planned) and §10 (the learning loop gets its rows); [0106](0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) §2 and §6 and [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §9 item 2 (the beta opens with 1.0.0-rc.1); [0108](0108-beta-invitations-wait-for-0-16-2.md) (the same); [0082](0082-native-smoke-run-per-release-full-native-acceptance-before-1-0.md) §2 (the complete native run no longer waits for testers)
**Keeps:** the release order of 0142 §7; 0118 otherwise (one release per planned set, a patch only for a trust, data-loss or recovery fault after the trust scenarios pass on it, the reference brain, the one test space with its reset and guard, a scenario written in each task's PR); 0135's rules for the functional test; the reviewer's pass, CI on Ubuntu and Windows and the author's merge on every PR ([0063](0063-claude-sub-agent-reviews.md), [0040](0040-web-merges-and-merge-ready.md), [0073](0073-main-requires-merge-ready.md)); [0015](0015-notion-access-via-mcp.md) until the spike's decision; [0111](0111-post-launch-candidates-from-the-lifeos-study.md) §2 (only a rule you stated is written)
**Amended by:** [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) (2026-12-10; 1.0.0): §6: 1.0.0 is the beta and waits for no tester; U-28's invitations go out on it, and the bar of 3 testers for 2 weeks moves to full production; §8: what comes first after 1.0 is set
**Amended by:** [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) (2026-12-16; 0.25.0): §6: the beta opens on 0.25.0
**Amended by:** [0168](0168-where-the-product-s-skills-live.md) (2026-12-17; 0.22.0): §7: the skills can reach an agent as an Agent Plugin with no second source, the rules can't, and no row is made before 1.0.0
**Amended by:** [0170](0170-narrow-0-23-0-and-move-four-features-to-1-next.md) (2026-12-18): §7: CC-534 orders the smaller 0.23.0 scope under 0170. §4 still governs the functional test.
**Amended by:** [0171](0171-codex-builds-0-23-0-and-claude-code-reviews-and-tests-it-at-the-end.md) (2026-12-20; 0.23.0): §2: a `codex/` PR of 0.23.0 has no independent review of its own; Claude Code reviews the release's work before the first candidate. §4 keeps its role.
**Amended by:** [0172](0172-the-0-23-0-scope-review-memory-scheduling-and-the-rules-trial.md) (2026-12-20; 0.23.0): §7: memory retirement is reviewed in the session; correction offers keep their existing behavior.
**Amended by:** [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md) (2026-12-24; 0.23.0): §3 and §4: from 0.23.0 a release's live test is one short list of sessions, each run once, in at most two hours; 0.23.0's is in Claude Code only, and 0.24.0's is the same list with the Spanish retrieval test
**Amended by:** [0182](0182-agents-md-holds-only-what-every-agent-needs.md) (2026-12-25; 0.24.0): §7: the one release table is in `docs/roadmap.md`

## Context

0142 set the order of the releases to 1.0.0. It left without a row the second half of 0.22.0, the learning loop of 0.23.0, part of what 0.24.0 and 1.0.0 hold, and the moment the beta opens. A draft roadmap placed them, and proposed to open the beta after 0.20.0, once the author's brain had run seven days with no repair.

The author answered on 2026-12-10 (spelling corrected):

1. **The beta:** "let's drag it until 1.0".
2. **Testing between releases:** "from all the release plans, let's build and then do the functional test and cancel 7 days with no repair. we are in building mode, not test mode. we will keep going until we have some good chunk to test. we will do only some min testing to ensure it works".
3. **0.23.0 as the moment of the functional test:** "ok, this can be the milestone".

0.19.0 shows the cost being avoided: a small release whose testing took five candidates, from 2026-12-01 to 2026-12-07.

## Decision

### 1. Build first
0.20.0, 0.21.0 and 0.22.0 are built and released one after the other, each after the short check (§3). No release waits for a period of use, the author's or a tester's. The functional test (§4) comes once, on 0.23.0, when everything in English is built, and before Español, so a text it corrects is corrected in one language.

### 2. What every PR keeps
Its tests, CI on Ubuntu and Windows, one independent review and the author's merge. A task still writes its end-to-end scenario in its own PR (0118 §2), while its author knows what it should do. Only when the scenario runs changes.

### 3. The short check
Run on the candidate of 0.20.0, 0.21.0, 0.22.0 and 0.24.0, on the test space, after the release's migration and the reset:

- **In Claude Code only, once each:** every scenario without a model (lint, index, sync both ways, the Notion seed); every trust scenario; the main path, which is one attended catch-up, one unattended catch-up and the weekly row; and the scenarios the release adds (`since` is its version).
- **What stops the release:** a scenario without a model that fails; a trust scenario that fails; a catch-up or a weekly row that doesn't finish; and, in any scenario, a note lost, private or restricted text shown, or a value in Notion or Git overwritten that should not have been. It is fixed in the same release, and a new candidate runs the scenarios without a model, the one that failed and those the fix touches.
- **What doesn't:** any other failure goes on one list, an issue named in 0.23.0's section, with its scenario, its package and the state it read.
- It is a named plan of the runner, so its results say it was the short check. A run never passes for more than it covered.

0.24.0 also runs the Spanish retrieval test (§7).

### 4. The functional test
Run on 0.23.0's candidate: the whole end-to-end run in Claude Code and in Codex, every scenario to date, by 0118 §5's pass rules and 0135's rules for a later candidate. The list of §3 is triaged before the first candidate: each line is a task of 0.23.0 or is closed with its reason. 0.23.0 is released only when it passes. `release.mjs` reads that verdict (0142 §4.2), and for a release whose check is the short one it reads the short one's; CC-519 and CC-485 move to 0.23.0 for it.

Where a row's Acceptance says a scenario passes "in both agents" or "on the candidate" of 0.20.0, 0.21.0 or 0.22.0, read: in Claude Code at that release's short check when the check runs that scenario, and otherwise, and always in Codex, at the functional test.

### 5. Codex until then
- 0142 §2 held 0.20.0 until Codex passed its unattended scenarios. That gate moves to 0.23.0.
- Until Codex passes them, the guides and setup say that a scheduled run in Codex isn't ready and that the schedule should use Claude Code. These are words only: nothing a user has set up is turned off.
- CC-487's question, how Codex keeps Notion's replies word for word, is the spike's question too (may the program fetch them itself?). It waits for the spike's decision, so no workaround is built for 0.22.0 to remove.

### 6. The beta opens with 1.0.0's first candidate
- **1.0.0-rc.1 is cut** when 0.24.0 is released, no trust, data-loss or recovery issue is open, and U-36 has passed. It no longer waits for testers.
- **On rc.1:** the author's attended setup (U-31), the readiness recheck (U-32), then the invitations (U-28); and the complete native run in both agents (CC-186 with CC-206, 0082 §2). Its fixes become the next candidate, as before.
- **1.0.0 is cut** from a candidate that passed the complete native run, once at least 3 testers completed setup with no developer help and used the brain for 2 weeks, with no trust, data-loss or recovery issue open.
- **For 1.0.0's scope review:** whether a new candidate starts the two weeks again, the testers' languages, and the beta's npm channel (with CC-411).

### 7. What the later releases gain
From the reading of 2026-12-10 that 0142 rests on. Each is a row, or a line in the row named.

| Release | Gains | Row |
|---|---|---|
| 0.20.0 | The short check, and each release's result kept in the repository in one format | CC-536 |
| beside 0.20.0 | The spike on reading and writing Notion from a program | CC-529, still 0.22.0's row |
| 0.21.0 | A count on your computer of how often a memory is used; one release table in place of `AGENTS.md`'s chain; a failed read reported as a failure | CC-537, CC-538, CC-539 |
| 0.22.0 | A scenario for each skill that has none; "what did the last run change?"; three faults in how pages are written | CC-540, CC-541, CC-542, CC-543 |
| 0.23.0 | A memory that is unused or past its review date proposed for retirement; a correction repeated across sessions offered as a rule; two different current values of one fact raised as one question | CC-544, CC-545, a line in CC-378 |
| 0.24.0 | Spanish search, and a time limit for a brain of 10,000 notes | lines in CC-354 |
| 1.0.0 | Four pieces of code debt closed | CC-546 |

**Both outcomes of the spike, for 0.22.0.** In both, page bodies stay with the agent, and the manifest, the incremental pull, the orphans and the instruction baseline are built.

| | 0015 is amended | 0015 is kept |
|---|---|---|
| Reads | the program reads every database to its last page | the agent reads; 0142 §3.3's coverage check is the guard |
| Property writes | the program writes and reads back | the agent writes one step at a time, as the program gives it and records it |
| Staged publication (0142 §3.10) | built into the program's writes | built into those steps |
| What the person sets up | their own Notion token, in the secure store | nothing new |

If the first is too large for one release, the reads ship in 0.22.0 and the writes in a release of their own, by a decision.

**The manifest serves two languages.** Each database, property and option has a fixed key, with its English label beside it. Español's name map (0106 §5) is then a second label, not a second manifest.

**Counting comes before acting.** The count starts in 0.21.0 so that 0.23.0 has something to read. It covers memories only: "My rules" is read whole by every session in the brain, so there is nothing to count.

**0.23.0's order.** All of it is built, in this order, so that if the release must shrink it shrinks from the end: the learning loop with stale reports, the weekly row's lines and knowledge upkeep; where things go, then tasks for the brain; the wrap-up, person and organisation reports and "Think it through"; where things go in a connected folder or a Factory; the factory starter; Obsidian.

### 8. Not decided here
What comes first after 1.0 (0116 §9's candidates stand). Dates: the releases have not been sized.

## Consequences

- Releases come out faster, and each one is less tested than 0.19.0 was. Anyone who installs from npm between 0.20.0 and 0.22.0 gets a version that passed the short check only.
- Faults from four releases appear together on 0.23.0 and are harder to trace to one PR. The scenarios written with each task and the list of §3 are what makes them findable.
- Git can undo a change to a note; nothing undoes a write to Notion. That is why the short check keeps sync both ways and every trust scenario.
- Codex is first run end to end on 0.23.0. A fault only Codex shows can live for three releases.
- No outside person uses the product before everything is built. What testers would have said about 0.23.0's features comes after them.
- 1.0.0's bar keeps its three testers and two weeks; only when they start changes.

## Evidence

- The author's answers of 2026-12-10, quoted in Context.
- 0.19.0's candidates: rc.1 on 2026-12-01, released on 2026-12-07 after rc.5 ([0135](0135-a-new-candidate-reruns-what-its-fixes-touch-and-what-failed.md), CC-484). `docs/releasing.md` plans a whole run at about 1.8 hours.
- `eval/e2e/lib/verdict.mjs`: every plan today runs a trust scenario three times, so the short check needs a plan of its own.
- `eval/e2e/lib/scenarios.mjs` names no scenario for `brain-reflect`, `brain-repos`, `brain-notion-change`, `brain-workflow-adopt` or `brain-howto`.
- Issues #553 to #558 (code debt) and #574, #575 and #579 (`dogfood`) had no row.
- Not checked: how long the short check takes.
