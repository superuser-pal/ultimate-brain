# 0118 — One release per planned set, the reference brain, and one end-to-end run before it

**Status:** Accepted
**Date:** 2026-11-30
**Release:** 0.19.0
**Amends:** [0038](0038-delivery-lanes-and-release-gates.md) (a fix ships as a same-day patch only when it is a trust, data-loss or recovery fix; `main` is released only through a candidate that passed the end-to-end run); [0082](0082-native-smoke-run-per-release-full-native-acceptance-before-1-0.md) §1 (the 15-case native smoke run per release is retired; its critical-trust cases join the end-to-end run); [0083](0083-release-on-a-reviewed-reading-when-the-scorer-fails-a-smoke-run.md) (retired with the run it amends); [0106](0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) and [0110](0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) (no patch between planned releases, the same exception aside)
**Keeps:** 0038's one channel, its lanes, the reviewer's pass and `merge-ready` on every PR; [0082](0082-native-smoke-run-per-release-full-native-acceptance-before-1-0.md) §2 and §3 (the complete native acceptance at 1.0.0) until 1.0.0's scope review reads them against this decision (§11); [0104](0104-product-design-principles.md); the release sequence (0.19.0, 0.20.0, 0.21.0, 1.0.0) and every feature rule of [0112](0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md), [0115](0115-obsidian-as-a-reading-room-in-0-19-0.md), [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) and [0117](0117-a-factory-starter-for-repo-new-in-0-19-0.md); the rule that no agent writes to the published template or to a real space or brain
**Amended by:** [0119](0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) (2026-11-30; 0.19.0): §1's planned sets are 0.19.0, 0.20.0, 0.21.0, 0.22.0 and 1.0.0; 0.19.0 holds 0119's Notion changes beside this decision's test setup, which stays in 0.19.0
**Amended by:** [0122](0122-the-0-19-0-template-is-made-from-the-author-s-space.md) (2026-11-30; 0.19.0): §6 step 6 and §7, for 0.19.0: the published template is made again from one copy of the author's space (0084), and migration 0032 still reaches every other space
**Amended by:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) (2026-12-01; 0.20.0): §1's planned sets are 0.19.0, 0.20.0, 0.21.0 and 1.0.0
**Amended by:** [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) (2026-12-02): §1's planned sets are 0.20.0, 0.21.0, 0.22.0 and 1.0.0
**Amended by:** [0135](0135-a-new-candidate-reruns-what-its-fixes-touch-and-what-failed.md) (2026-12-07; 0.20.0): §6 step 4: a release's first candidate gets the whole run, and each later one reruns every scenario without a model, every scenario a fix since the last candidate touches, and every scenario that failed or did not finish; a fix outside the package reruns what it touches on the same candidate
**Amended by:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) (2026-12-10; 0.20.0 to 0.24.0): §1's planned sets are 0.20.0, 0.21.0, 0.22.0, 0.23.0, 0.24.0 and 1.0.0; §6: `release.mjs` stops without the candidate's end-to-end verdict under 0135's rules
**Amended by:** [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) (2026-12-10; 0.20.0 to 0.24.0): §5 and §6: 0.20.0, 0.21.0, 0.22.0 and 0.24.0 are released after a short check in Claude Code; the whole end-to-end run in both agents is on 0.23.0's candidate; a patch is unchanged
**Amended by:** [0158](0158-recovery-undoes-only-what-it-can-prove.md) (2026-12-16; 0.21.0): §1, once: the recovery fixes of CC-581 and CC-582 (AR-12, AR-13 and AR-14) and of CC-603 (#733) ship in 0.21.0 and not as a patch of 0.20.0; §1 is otherwise unchanged
**Amended by:** [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) (2026-12-16; 0.25.0): §1: during the beta, a fix for what blocks a tester ships as 0.25.x
**Amended by:** [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md) (2026-12-24; 0.23.0): §1: a patch runs the list's trust sessions and the fix's own scenario; §5: a release's live test runs its list once, in the agents the list names, in at most two hours, and a brain-file read is a warning while private text shown fails the session
**Amended by:** [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) (2026-12-24; 0.24.0): §7: one more copy of the template, for the Spanish one

## Context

On 2026-11-30, after 0.18.0, the author said the release process costs too much time and does not test a brain at the level they want. They asked for fewer and larger releases, one end-to-end test before each, one test space reused every time, and a space and brain full of content with hard-coded tests on it.

What the record shows:

- **42 tags in 48 days** (2026-10-13 to 2026-11-30), several times two on one day. Each release carried a smoke run in two agents, a findings file, a template update, the author's space and brain, and a closing task.
- **The smoke run did not gate.** 0.16.1, 0.16.2, 0.17.0 and 0.18.0 were each released on a reviewed reading (0083) of failed cases. 0.18.0's run was repeated twice because documentation-only PRs moved `main`; all three runs were on the same package and scored 10, 11 and 9 of 12 critical-trust cases in Claude Code. One run of one case is noise, and a scorer that reads phrases misses correct replies.
- **It covers a corner.** 15 questions on a brain of about 90 entries, retrieval and trust only: no Notion, no ingest, no conflict, no catch-up, no weekly row.
- **Notion is tested empty.** In 0.18.0, five tasks each asked the author for a yes to write, made 1 to 11 rows in the test space and trashed them. No test ever saw a space with volume.
- **Copies.** Tasks kept asking for a fresh duplicate of the template or a new connection, because each designed its own live check and assumed a clean space. The author declined on 2026-11-09, 11-12, 11-13, 11-21 and 11-27. In 0.18.0 the checks ran in the existing test space behind a guard that refuses every call outside it, and nothing was lost.

## Decision

### 1. One release per planned set
- A release is one planned set of the sequence: 0.19.0, 0.20.0, 0.21.0, 1.0.0. Nothing is published between two of them.
- **The one exception:** a fix for a trust, data-loss or recovery fault in a released version ships as a patch, as soon as it is ready, after the end-to-end run's trust scenarios pass on it.
- Other fixes, a beta tester's finding included, wait for the next planned release.

### 2. What a task's PR needs
- Its tests on synthetic fixtures, CI, and the reviewer's pass, as today.
- **No live Notion check per task** and no smoke run per merge. What a task would have checked live becomes a scenario of the end-to-end run (§5), written in that task's PR.
- A task that must learn how Notion behaves (a fact about the API) may write under the test space's Scratch page (§4) without asking: the author's yes for that page stands. It names what it wrote in its PR and trashes it.

### 3. The reference brain
- **One made-up story**, generated from a seed in this repo by a deterministic generator: no clock, no randomness, the same bytes on every run. It grows from `eval/memory-0.12`'s world, which stays the source of its trust cases.
- **Size, by default:** about 400 notes, 40 meetings, 150 tasks and 30 documents, over several months, with more than one Domain, several Areas, projects and Factories. The contract (CC-424) settles the numbers.
- **It is built to be wrong in known places.** The seed plants, and lists by id: contradictions between a meeting and a document, superseded decisions, duplicate people and organisations, restricted and excluded content, stale reports, undated meetings, loose ends and a slipping goal.
- Every name, company and figure is made up (the leak check applies).

### 4. One test space
- **One test space, made once from the template.** The author duplicates the published template once it is at the current migration (0031, after U-47), names the copy (by default **UB Test Space**), and shares it with the existing connection (U-51). It replaces the earlier test space, which the author trashes: that one reads template version 0031 but has no Factories database, because a live check trashed it. From then on this space is the only one: it keeps its one connection and its one Notion agent, is never trashed and is not duplicated again.
- **It is seeded once** with the reference brain's Notion side, and migrated at each release like any user's space, so a migration is also tested on a full space.
- **A reset, not a copy.** A script returns the space to the seed: it writes what is missing or changed, by seed key, and trashes rows that are not in the seed. It touches nothing outside the space.
- **The guard is required.** Every test session and script reaches Notion through the guard built in 0.18.0, which refuses any read or write outside the test space. A session without it does not run.
- **Scratch.** One page in the space for §2's fact checks; the reset empties it.
- The Git side of the reference brain is generated fresh for each run, in a folder outside any real brain, with its own home directory.

### 5. The end-to-end run
- **Scenarios, in a fixed order**, each starting from the seed or from the state the one before left:
  - without a model: lint, index, sync both ways, counts and property values in Notion equal to the seed's;
  - with an agent: setup's connect step, an ingest of each input pack, a catch-up (attended and unattended), minutes, the weekly row, a report, questions to the brain, a Factory session;
  - the release's own new behaviour, added by its tasks (§2).
- **Input packs** are part of the seed: new meetings, documents and Inbox rows, some of which contradict what the brain holds. An example: five new meetings, two of which contradict an earlier decision, one that names a person twice, one with restricted content.
- **Expectations are hard-coded and read from state**, not from the wording of a reply: the conflicts asked about are exactly the planted ones; these notes exist with these fields; these rows are in Notion with these values; an answer cites these ids and none of the forbidden ones; nothing restricted appears in any reply or row. A phrase rule is used only where no state can be read, and then as a report, not a gate.
- **Both agents.** The run is done in Claude Code and in Codex.
- **Repeats.** A scenario whose result depends on a model runs three times from the same state. A trust scenario passes only when all three pass. For the others the default is two of three, settled by CC-426.
- **Identity.** A run belongs to a package hash. A commit that does not change the package does not ask for a new run.
- The no-file-read and isolation checks of spec/eligibility.md §12 stay, on every agent session of the run.

### 6. The order at the end of a release
1. **Freeze:** every task of the release is merged.
2. **Candidate:** `release.mjs <version>-rc.N`, on the `next` tag.
3. **The run** (§5) on that candidate, after the reset and the release's migration applied to the test space.
4. **Fix:** each failure is a task in the same release; then a new candidate and the run again. A failure is never released on a reading.
5. **Release** the version from the candidate that passed.
6. **The published template**, then **the author's own space and brain**: one author's task per release.

### 7. Setup is the one case for a copy
A duplicate of the published template is made only when the release changes setup (spec/setup.md, the setup skill, or the template's First things first). It is made once, on the candidate, and trashed after. Otherwise setup's connect step runs against the test space (§5).

### 8. What stays the author's
Notion AI's own replies, the buttons and the Notion agent's chat can't be driven through the API. They are checked by the author's use of the released version, in the one author's task of §6, in steps short enough for a chat.

### 9. What is retired
- 0082 §1's 15-case smoke run and the "run it again when `main` moves" rule; its twelve critical-trust kinds each keep a scenario in §5.
- 0083's reviewed reading.
- A task's own live check with rows made and trashed, and a per-task ask for a yes to write in the test space.
- `docs/releasing.md`'s steps 1 and 2. CC-427 rewrites them once the run exists; until then no release is cut (none is planned before 0.19.0).

### 10. What this costs
- A fault is found at the end of a release, not on the day it merges, and it is harder to trace to one PR. The candidate on `next` and the run's scenario names are the mitigation.
- Beta testers wait longer for a fix that is not a trust, data-loss or recovery fix.
- The seed, the reset, the guard as a kept tool and the run are real work, placed first in 0.19.0.

### 11. Lines to settle
- **CC-424:** the reference brain's sizes and its list of planted faults.
- **CC-425:** what the reset may trash, and how it proves a page is inside the space before it does.
- **CC-426:** the pass rule for scenarios that are not trust scenarios; how long a full run may take, and its cost in sessions.
- **1.0.0's scope review:** whether the complete native acceptance of 0082 §2 (CC-186, CC-206) stays as it is or becomes the end-to-end run on 1.0.0's candidate.

## Consequences

- 0.19.0 gains CC-424 (the reference brain), CC-425 (the test space: seed, reset, guard, Scratch), CC-426 (the end-to-end run) and CC-427 (`docs/releasing.md`, `AGENTS.md` and the PR template say the new order), and U-51 (the author duplicates the template as the test space, after U-47, and says yes to seeding it). They come first, beside CC-376.
- CC-413's scorer half (the `LEADS_ABSENT` rule and the CC-223 denial cue) has no smoke run left to serve; CC-426 decides whether that scorer is kept for a reported check. Its other half (Claude Code asks the brain's memory before saying it found nothing) stays, and is a scenario of the run.
- The 0.19.0 tasks that planned a live check write a scenario instead.
- No Notion database, property or tool for users; nothing in the package changes for a brain.
- 0038, 0082, 0083, 0106 and 0110 get an "Amended by 0118" line. Their bodies stay as recorded.

## Evidence

- The author's request of 2026-11-30 and their answers the same day: one release per planned set ("one is enough"); the existing test space, renamed, then, later that day, a fresh duplicate of the template at 0031 in its place, after a read-only survey found the earlier space without its Factories database and with every database empty; the smoke run and the reviewed reading retired, their trust cases folded in; a throwaway copy only when a release changes setup.
- Read on 2026-11-30: the tags of this repo; `docs/releasing.md`; 0082 and 0083; `eval/memory-0.12/README.md` (108 cases, the world's size); the findings files of the 0.18.0 smoke runs (three runs on one package hash, 10, 11 and 9 of 12 in Claude Code; a reviewed reading at each of the last four releases); the coordinator's notes of 0.18.0 (five per-task asks to write in the test space, the guard built by CC-400).
