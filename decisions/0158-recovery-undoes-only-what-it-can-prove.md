# 0158 — Recovery undoes only what it can prove

**Status:** Accepted
**Date:** 2026-12-16
**Release:** 0.21.0
**Amends:** [0128](0128-upgrade-and-journal-recovery.md), Journal recovery: its third rule (the monthly log, listed with a null hash, counts as the operation's own write whatever it holds) is replaced by §1; [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1, once, for the three findings and the one issue of §5
**Keeps:** 0128's other rules; [0055](0055-domains-capture-and-review.md)'s journal, its one commit per operation and its `Op:` trailer
**Amended by:** —

## Context
A journaled write lists the files it will touch, so that an interrupted one can be undone. The log's entry had no hash, because its final content was taken to be unknown beforehand, and an entry with no hash counted as the operation's own. So did a file it had removed. On a synthetic brain, a write stopped after its log line; a line added to that log by hand was then deleted by `brain recover`, which reported `restored`.

The same check read "can't be read" as "isn't there": a journal folder with no permission counted as no journal, a failed Git lookup as no commit, and an unreadable file as one to restore.

## Decision
1. **Recovery undoes a path only when it can prove that the interrupted write left it as it is now.** A new write records the hash of everything it will leave, the whole month's log with its new lines included, and marks what it removes. A hash of `null` proves nothing.
2. **Every path is checked before the first is undone.** One that can't be proven stops all of it, and the files and the journal stay.
3. **There, not there and unknown are three answers.** Unknown stops recovery before any change.
4. **`restored` is said after reading the result back,** and not otherwise.
5. **These fixes ship in 0.21.0, not as a patch of 0.20.0.** 0118 §1 ships a fix for a data-loss or recovery fault as a patch, as soon as it is ready. The author considered that and chose 0.21.0. This is a one-time exception, only for the fixes of CC-581 and CC-582 (the three findings AR-12, AR-13 and AR-14) and of CC-603 (issue #733, found while CC-582 was built: the same fault in `brain upgrade` and `brain link`), which the author added on 2026-12-16; 0118 §1 is otherwise unchanged. **Until 0.21.0, 0.20.0 keeps the risk:**
   - after an interrupted write, `brain recover` can undo a line you added since to the month's log, or a removed file you made again;
   - it can take a file, a journal or a Git history it couldn't read for one that isn't there, and undo work on that basis;
   - a command whose write failed can say its files were put back when some were not;
   - a `brain upgrade` or `brain link` that failed halfway can leave some files changed without naming them.

   Someone on 0.20.0 whose brain says `RECOVERY_NEEDED` is safe if they copy what they changed since before running `brain recover`.

**Not taken:** taking out only the operation's own lines from a log that has others. It would merge text in a file the user just edited, to save one question in a rare case.

**Design principles (0104):** no new command, setting or file; the journal gains one field. An ordinary interruption still recovers without a question. The user is asked only about a file that changed in between. It is the same in both agents and on macOS and Windows.

## Consequences
- `spec/cli/recover.md` §5.24 holds the rules, and §5.24.1 what every failed write reports, `brain upgrade` and `brain link` included; `spec/capture-and-review.md` §7.11 points there; `src/lib/journal.ts`, `src/lib/log.ts` and the commands that write a journal.
- A journal left by an earlier version whose log or removed file differs from the last commit now asks, where it was undone before. Nothing in it can tell the write's text from the user's.
- A log line that another session adds between the interruption and the recovery is kept, and recovery asks.

## Evidence
- `tests/recover.test.ts`: 20 of its 27 tests fail on the code before this decision. The other seven hold what already worked, the ordinary recovery first.
