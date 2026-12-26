# 0184 — The macOS tests run in parts too

**Status:** Proposed (accepted when the author merges CC-722's PR)
**Date:** 2026-12-26
**Release:** 0.24.0 (process; CC-722)
**Amends:** [0179](0179-the-tests-run-in-parts-and-macos-runs-on-main.md) §1 (the suite runs in parts on Linux and Windows only) and §3 (what is started again after a cancel); [0149](0149-merge-ready-waits-for-test-macos-too.md) (`test-macos` runs the suite itself); [0174](0174-test-macos-runs-on-intel-macs-while-arm64-capacity-is-short.md) ("Nothing else about the job changes"; the way back to `macos-latest` is one line)
**Keeps:** every test on macOS; 0174's Intel runner; 0179 §2, when macOS runs and when a PR needs it; [0176](0176-a-cancelled-duplicate-run-does-not-count-against-a-job-that-passed.md); [0177](0177-a-commit-of-the-task-list-only-keeps-the-tests-that-passed.md); [0073](0073-main-requires-merge-ready.md)'s ruleset; `release.mjs` refusing while `main`'s newest CI run isn't green

## Context
0179 split the suite on Linux and Windows and left `test-macos` as one job. In the 32 runs that passed on 2026-12-25 and 26, that job took a median of 67 minutes (51 to 83), about 59 of them in `npm test` and 7 in the package test. The same runs ended on Linux and Windows in about 25. A PR that needs macOS, and `main` before a release, waited for that one job. The author accepted the split on 2026-12-26.

## Decision

### 1. Four parts and a package job
- `test-macos-part` runs the suite in **four** parts (`node --test --test-shard`), and `test-macos-package` is one more job with what runs once per system. Both run the steps of `test-part` and `test-package`, on `macos-15-intel`.
- **`test-macos` keeps its name and only sums up,** on Linux, so it takes no Mac. It passes only when the four parts and the package job passed.
- **Why four:** GitHub's Free plan runs five macOS jobs at once for the whole account, and four parts with the package job are five. The times are under Evidence. Five parts gain nothing: the sixth job would wait for a Mac.

### 2. Skipped only when the PR doesn't need macOS
- When `macos-needed` answers no, the parts, the package job and `test-macos` are all skipped, as the one job was.
- In every other case `test-macos` runs, after a cancel too, and fails when a part failed, was cancelled or was skipped.
- `merge-ready`, `merge.mjs` and `passed-suite.mjs` read `test-macos` through its parts, as 0179 §1 has it for the other two. A part that failed blocks at once, also on a PR that doesn't need macOS. **A `test-macos` beside a cancelled or skipped part counts as cancelled, even one that says `success`.**
- **GitHub names the parts only once it starts them.** A run that is cancelled or skipped before that lists one `test-macos-part` without a number. It counts when it stands alone, and is left out when the same run has numbered parts, which came from another attempt. The rule is the same for the three systems.

### 3. A cancelled part starts again
`rerun-macos` acts when `test-macos`, one of its parts or its package job was cancelled and no step of the run failed. It asks GitHub once to rerun the run's failed and cancelled jobs, since a run that is going again takes no second request. The parts that passed keep their result. A cancelled Linux or Windows part of the same run starts again with them. 0179 §3's limits stay: three attempts in all, only for an open PR's head or `main`'s newest commit, and not while another run covers it.

## Consequences
- A run on its own should give its macOS result in about 20 minutes instead of 67.
- **Many runs at once don't finish sooner.** The work is the same, plus about a minute of preparation per job, and five Macs do it. Of ten runs started together, the last ends about a quarter of an hour later than before, and the average one a quarter of an hour sooner.
- One run can hold all five Macs, so the next one waits for the first parts to end, not for a whole hour.
- The parts are shares of the number of files, not of time: a new test file moves the files after it to another part, and the slowest part changes with it.
- Going back to `macos-latest` changes two lines.
- A PR whose head was tested before the split keeps its result.

## Not taken
- **Three parts:** no better at any number of runs at once.
- **Parts of equal time:** they need a list of times to keep up to date, for a few minutes.
- **Cancelling a run of `main` that a newer push overtook** (decided on 2026-12-26).
  - *For:* it would free about 75 minutes of a Mac each time, and a release needs only `main`'s newest run to be green.
  - *Against:* it hides which merge broke macOS, and steady merging could leave `main` untested there for hours. The same workflow runs `main-guard`, which checks every push, so only the macOS jobs could be cancelled.

## Evidence
- The jobs of the 32 passed `test-macos` runs from 2026-12-25 17:15 to 12-26 04:03 UTC, read from GitHub's API.
- **The estimate:** each test file's time from the logs of four of those runs (51853217374, 51873222191, 51883678918 and 51894091028; `npm test` took 45 to 73 minutes), placed in parts as Node places them, three files at a time. For the whole suite it gives 43 to 69 minutes. Minutes until macOS has ended, average of the four, with five Macs free at the start:

  | Parts | One run (fastest to slowest) | Two at once: average, last | Three at once: average, last | Minutes of a Mac per run |
  |---|---|---|---|---|
  | one job | 68 (51 to 83) | 68, 68 | 68, 68 | 68 |
  | 2 | 34 (24 to 42) | 34, 34 | 42, 60 | 69 |
  | 3 | 26 (22 to 32) | 35, 43 | 41, 53 | 72 |
  | **4** | **19 (14 to 23)** | **27, 36** | **35, 49** | **74** |
  | 5 | 19 (13 to 20) | 27, 35 | 35, 52 | 75 |

- **Slow files:** eight files (`e2e-run`, `e2e-drills`, `e2e-connected`, `e2e-scheduled`, `gateway-eval`, `e2e-write-path`, `reference-brain-link`, `e2e-skills`) hold about a third of the time, and the longest takes 7 to 12 minutes. In four parts they don't gather in one: the slowest part takes 1.2 to 1.9 times the fastest. In three parts one held nearly half of the suite in one of the four runs.
- **Waits:** in the last 90 CI runs, every wait of 10 minutes or more for a Mac came with four or five `test-macos` jobs already running. GitHub's [limits](https://docs.github.com/en/actions/reference/limits) give five.
- **The rerun:** run 51083780990 had `test`, `test-windows` and `test-macos` cancelled and `pr-format` passed. Its second attempt ran the three again and kept `pr-format`'s result. GitHub's [documentation](https://docs.github.com/en/rest/actions/workflow-runs) says that rerunning failed jobs also runs the jobs that depend on them; it doesn't mention cancelled ones.
