# 0158 — Recovery undoes only what it can prove

**Status:** Accepted
**Date:** 2026-12-16
**Release:** 0.21.0
**Amends:** [0128](0128-upgrade-and-journal-recovery.md), Journal recovery: its third rule (the monthly log, listed with a null hash, counts as the operation's own write whatever it holds) is replaced by §1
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

**Not taken:** taking out only the operation's own lines from a log that has others. It would merge text in a file the user just edited, to save one question in a rare case.

**Design principles (0104):** no new command, setting or file; the journal gains one field. An ordinary interruption still recovers without a question. The user is asked only about a file that changed in between. It is the same in both agents and on macOS and Windows.

## Consequences
- `spec/cli/recover.md` §5.24 holds the rules; `spec/capture-and-review.md` §7.11 points there; `src/lib/journal.ts`, `src/lib/log.ts` and the commands that write a journal.
- A journal left by an earlier version whose log or removed file differs from the last commit now asks, where it was undone before. Nothing in it can tell the write's text from the user's.
- A log line that another session adds between the interruption and the recovery is kept, and recovery asks.

## Evidence
- The tests of `tests/recover.test.ts`, each of which fails on the code before this decision.
