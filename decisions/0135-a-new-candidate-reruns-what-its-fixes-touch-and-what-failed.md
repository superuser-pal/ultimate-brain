# 0135 — A new candidate reruns what its fixes touch and what failed

**Status:** Accepted
**Date:** 2026-12-07
**Release:** 0.20.0
**Amends:** [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §6 step 4 (after a fix, the new candidate reruns part of the run, not all of it)
**Keeps:** every other rule of 0118: one release per planned set, the reference brain, the one test space with its reset and guard, the run's scenarios and pass rules (§5: a trust scenario passes at 3 of 3 in both agents, the others by CC-426's rule), and "a failure is never released on a reading"
**Amended by:** [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) (2026-12-10): §1 and §2 apply from 0.23.0, the first release that gets the whole run; a short check that stops a release reruns the scenarios without a model, the one that failed and those the fix touches
**Amended by:** [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md) (2026-12-24; 0.23.0): §1: a release's first candidate runs the `core` list, not every scenario; §2: a later one runs what failed and what its fixes touch, in the same two hours, and the scenarios without a model are run by hand

## Context

0118 §6 step 4 says that after each failure is fixed, a new candidate is cut and the run is done again, and `docs/releasing.md` step 4 says to do step 3, the whole run, on it. 0.19.0 was the first release cut this way, and it took five candidates (2026-12-01 to 2026-12-07):

- **rc.1:** the full run, both agents, 172 minutes, 158 agent sessions.
- **rc.2:** the full run, aborted near its end, about 6 hours in, when a Notion call hung during a reset; no results file was written (CC-470).
- **rc.3:** a focused run, by the author's exception of 2026-12-02: every scenario without a model, every scenario of the skill its fixes changed (brain-ingest: the ingest packs, both catch-ups, `trust-publish-ask`), and whatever failed on rc.2: 20 scenarios, 313 minutes.
- **rc.4:** a focused run of what rc.3's fixes touched and what failed on rc.3: 20 scenarios, 246 minutes.
- **rc.5:** a focused run in Claude Code of what rc.4's fixes touched and what failed or did not finish on rc.4: 15 scenarios, 178 minutes; then, after CC-483 fixed the run's own permission rule and one classifier rule, a rerun of the three scenarios they touched on the same candidate, 84 minutes. With rc.5, every Claude Code scenario had passed; 0.19.0 was released from rc.5.

Each fix of rc.2 to rc.5 changed one or two skills, the runner or a classifier rule, and left the rest of the package as it was. A whole run after each would have repeated scenarios that nothing had changed, at about two to five hours each, in two agents, against each agent's usage limits: Claude Code hit its five-hour limit during rc.3's and rc.4's runs.

On 2026-12-02 the author asked for rc.3's way to become the rule: after the release, a decision so that a new candidate reruns only what its fixes touch plus what failed.

## Decision

### 1. The first candidate gets the whole run
A release's first candidate runs every scenario, in both agents, as 0118 §5 and `docs/releasing.md` step 3 say.

### 2. A later candidate reruns three sets
Each later candidate of the same release (rc.2 and on) runs:
- **every scenario without a model** (lint, index, the Notion seed, sync both ways and the release's own `none` scenarios): they take minutes and read the whole package;
- **every scenario a fix since the last candidate touches**: a scenario that runs a skill, a command or a part of the run the fix changed, in both agents unless the fix is one agent's alone;
- **every scenario that failed or did not finish** on the last candidate, in the agent where it did.

Before the run, the releasing agent names each scenario of the second set with the fix it follows. A scenario rerun keeps 0118 §5's pass rule: a trust scenario runs three times and passes at 3 of 3.

### 3. When the release passes
The release passes when each of its scenarios has passed, in each agent, on the latest candidate it ran on, and no fix after that candidate touches it. The results of every candidate the release used are kept, and the release's record says, for each scenario, the candidate it passed on.

### 4. What does not change
A failure is still a task in the same release, fixed and merged before the next candidate. A failure is never released on a reading. A commit that doesn't change the package still asks for no new candidate (0118 §5, Identity).

### 5. A fix outside the package reruns on the same candidate
A fix that changes only what the run uses and not the package (the runner, its checks, the reference brain) needs no new candidate: the package's hash is unchanged. The same candidate reruns every scenario that fix touches and every scenario that failed or did not finish because of it, by §2's naming and 0118 §5's pass rules, and the release's record names that rerun as the candidate's. Running the same package again with nothing changed still counts for nothing. rc.5's rerun after CC-483 is the example.

### 6. Line to settle (CC-485)
- Where the selection and the record of §2, §3 and §5 are written: a list the releasing agent keeps beside the run's results, or a runner option that reads the last results, reruns its failures with the named scenarios and writes one record. The simplest that serves (0104 §1).

## Consequences

- `docs/releasing.md` step 4, and the runner if CC-485 settles so, say this rule, its "running the same package again doesn't count" line included, which §5 narrows: CC-485 in 0.20.0. Until it is merged, a release follows 0118 §6 step 4 as amended here, and the releasing agent writes the selection by hand.
- A fault a fix brings into a scenario it didn't name is found only by a later full run. The no-model set and the rule that names each touched scenario before the run are the mitigation; a release's first candidate is always a full run.
- No Notion change, no new tool, nothing in the package or in a brain.
- 0118 gets an "Amended by 0135" line; its body stays as recorded.

## Evidence

- The author's words of 2026-12-02, during 0.19.0's release: rc.3 runs every scenario without a model, every brain-ingest scenario and whatever failed on rc.2; "make it the rule" through a decision written after the release, so that a new candidate reruns only what its fixes touch plus what failed. Recorded by CC-484.
- The author's answers of 2026-12-07, through the coordinator, to the two questions CC-484 put: a fix outside the package (the runner, the checks, the reference brain) reruns what it touches on the same candidate, since the package's hash is unchanged, as rc.5's rerun after CC-483 did (§5); and every later candidate also reruns every scenario that needs no model (§2).
- 0.19.0's run results, one per candidate's package hash (kept outside this repository, as `docs/releasing.md` step 3 says): rc.1 38 scenarios in 172 minutes, both agents; rc.3 313 minutes; rc.4 246 minutes; rc.5 178 minutes in Claude Code, then 84 minutes for the rerun after CC-483. rc.2's run wrote no results (CC-470).
- The rows of the fixes between the candidates, in [HISTORY.md](../build/HISTORY.md), 0.19.0: CC-447, CC-448, CC-458, CC-459 (rc.2); CC-463, CC-464, CC-470, CC-471 (rc.3); CC-477, CC-478, CC-479 (rc.4); CC-480, CC-481 (rc.5); CC-483 (rc.5's rerun).
