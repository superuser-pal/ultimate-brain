# "Did it happen?": a dated expectation whose day has come

The user agreed to follow something someone was expected to do by a date ("Priya sends the signed contract by 12 December"). It is an open question with a task on that date (brain-ingest references/track.md). In the week it is due, the weekly row asks about it as an Action. brain-catch-up hands it over when `cleanup ticks` answers `ask` with reason `EXPECTATION`, and the user may bring it up any time.

**A tick is not an answer.** It says "ask me". Nor is the task's status, a date gone by, or your own guess. Only the user's words about the event answer it, and a scheduled run never asks.

1. **Check it still stands.** Read the task's Due and Status in Notion now. A task moved to another date is asked then, not now: say so. If the user finished the task, it is "A tracked question's finished task" (SKILL.md); never ask both for one task. A `tracked_task` proposal already waiting on that question is the one to decide.
2. **Ask,** with the check the task's page holds:
   ```
   Did Priya send the signed contract by 12 December? (To check: the contract is in the shared folder.)
     a) yes: say how it went  b) no: say what happened  c) not yet
   ```
   Recommend none, unless a note already says what happened: quote it, and still ask.
3. **Yes or no:** record it in the user's words.
   - With a waiting `tracked_task`: decide it with a `fix`, `[{ "answer": "<one sentence>" }]`.
   - Otherwise an `answer` proposal (`brain proposal new`): `target` the question, `title`, `answer` the outcome in one sentence, `why` the user's words, `source` `agent:brain-apply/<the session's start, YYYYMMDDTHHMMSSZ>` and `passages` that same key in a list. Then "An answer to a tracked question" (SKILL.md): its (a) also sets the task Done, (b) leaves it.
   - An outcome that changes a note (a signed date, a new status of a deal) is a proposal on that note with the same `source` and `passages`, shown and asked in the same turn. The expectation itself was never a fact that it happened.
4. **Not yet:** the question and the task stay open, and nothing is written on them. When this came from a weekly row, brain-catch-up records the answer for that row (its references/weekly-ticks.md, Run step 1d), so the row doesn't ask again. Offer a new due date for the task (a `notion_change` on `due`), and set it only on a yes.
