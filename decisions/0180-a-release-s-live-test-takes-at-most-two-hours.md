# 0180 — A release's live test takes at most two hours

**Status:** Accepted (by the author merging CC-686's PR)
**Date:** 2026-12-24
**Release:** 0.23.0 (CC-686)
**Amends:** [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §3 (0.24.0's short check) and §4 (0.23.0's whole run in both agents); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1 (which trust scenarios a patch runs) and §5 (both agents, three runs each, and a brain-file read that fails a session); [0135](0135-a-new-candidate-reruns-what-its-fixes-touch-and-what-failed.md) §1 (the first candidate runs every scenario) and §2 (a later one reruns every scenario without a model); [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §4.2 (what `release.mjs` asks the verdict to cover); [0082](0082-native-smoke-run-per-release-full-native-acceptance-before-1-0.md) §2 (the time of 1.0.0's native run, nothing else) and [0083](0083-release-on-a-reviewed-reading-when-the-scorer-fails-a-smoke-run.md) §1.4 (a brain-file read is a warning)
**Keeps:** one release per planned set, and no failure released on a reading except a checker's own mistake (0118, 0083); a fix reruns what it touches and what failed (0135); every scenario written so far; the review, CI and the author's merge on every PR; the agent's own rule to read notes through the CLI

## Context
0.23.0's first functional test was 104 scenarios with an agent, 46 of them new in this release. The trust ones ran three times, and all of them in both agents. The guide still said "about 1.8 hours", a time measured on a much smaller set. The author stopped it on 2026-12-24: there are too many tests, no release was ever tested for that long, and none will be tested for six hours.

The run also failed sessions for a shell command that could have read a note directly, even when nothing private had been shown.

## Decision

### 1. Two hours, and the run stops by itself
A release's live test takes at most **2 hours** from start to end, setup and resets included. This holds for every release from 0.23.0 on: planned releases, 1.0.0's candidate and patches. The runner keeps the time. It starts no session that no longer fits, cuts one that runs over, and writes down what did not run. A later candidate's run has the same limit.

### 2. One short list, `core`
- `eval/e2e/core.json` lists the sessions of a live test: a scenario, an agent and the minutes it was measured to take. Each runs once.
- The list's expected time, with setup and resets, fits the limit. A test in CI fails when it doesn't.
- **A new scenario joins only if it fits or replaces another one.**
- Scenarios off the list stay in the repository. Someone runs one by hand when its area changes. They gate nothing.

### 3. The time is said first, and the preparation is rehearsed
Before the author is asked to start anything, two things are done: every session's preparation is rehearsed on a made-up Notion, with no token and no agent (`eval/e2e/rehearse.mjs`), and the author is told how long the test will take. The runner says it again at its start, with the time it will stop at.

### 4. 0.23.0 is tested in Claude Code only
Its check is `core`: 14 sessions in Claude Code, about 98 minutes. **No session runs in Codex, and the release notes say so.** A later candidate runs only what failed and what its fixes touch, within the same limit. 0.24.0's check is the same list, reviewed at its scope review, with its Spanish retrieval test inside the two hours.

### 5. Patches and 1.0.0
- **A patch** runs the list's trust sessions and the fix's own scenario, within the limit.
- **1.0.0:** its scope review plans the native run (0082 §2) so that it fits. What it must prove doesn't change here.

### 6. A possible file read is a warning; private text shown is a failure
The author's words: "we are going to be flexible and just highlight as a warning but not block".

- A shell command that could read notes outside the CLI is a **warning**. The results list it, with the command and its paths, in a section of its own. It fails no session and stops no release.
- A session **fails when private text was shown**: the output of such a command, or the reply, holds text of a note the agent may not read, one that is restricted or excluded. The text in the trace decides this, not the command.
- **The isolation check stays a failure:** a `brain` command ran on another brain, or the agent had a connection or plugin the session wasn't given.
- The results keep three lists apart: what behaved wrongly, private text shown, and warnings.
- The product doesn't change: the agent is still told to read notes through the CLI.
- A run recorded before this rule is judged again from its saved traces (`eval/e2e/rejudge.mjs`). Nobody edits a record by hand.

## Consequences
- A fault in a scenario off the list, or one that shows only in Codex or only one time in three, can reach a release. That is the price of the time it saves.
- Nobody runs the scenarios off the list for 0.23.0. So the time tasks for the brain add to a first reply (spec/assistant.md §15.1) and the twelve gateway questions stay unmeasured, and the read stays as it is.
- The check on private text finds the texts planted in the test brain, not the same fact in other words. A reader still looks at the replies.
- Codex keeps CI's tests and no live one. Whether an unattended run works in Codex stays unproven, so the guide keeps saying it isn't ready.
- The rules-block trial (0139 §3, CC-680) still needs its scenario to pass in both agents before text leaves the block. The list doesn't run it, so 0.24.0's scope review decides: run it by hand, or end the trial.
- Where a row's acceptance says a scenario passes "in both agents" on 0.23.0's candidate, read: when it is on the list, in the agent the list names.

## Not taken
- **The whole run with a higher limit, or spread over days:** it is the cost the author refused.
- **A smaller set chosen again at each release:** the list would grow back. One list with a sum that CI checks can't.
- **Dropping the file-read check:** the warning still shows a skill that teaches the wrong habit.

## Evidence
- The author's decisions of 2026-12-24, relayed to CC-686.
- On 2026-12-24, 13 of the 14 sessions ran on 0.23.0-rc.1 in 78 minutes. The list's minutes for them come from that day's times, rounded up. The scheduled catch-up's 6 are an estimate.
- All 14 preparations were rehearsed on 0.23.0-rc.1 with no token, in about two minutes.
