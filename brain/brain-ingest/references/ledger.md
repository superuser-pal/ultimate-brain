# The run ledger: every input ends with an outcome (spec/cli.md, `brain inputs`)

The ledger lists what a run was given and records what became of each input. `brain inputs finish` says whether any is left, so the run never has to work it out.

**Inside a catch-up,** the catch-up runs `inputs list` and `inputs finish` and gives you the run's id: do only section 2. **An ingest on its own** does all three steps.

**No ledger** for pasted text, a web page given in the session, a checked row taken in on "go" while it isn't Ready, minutes to write, a meeting file that only becomes a row in an ingest of its own, and the to-do tidy.

## 1. List, before the first input

| The ingest | Run |
|---|---|
| Meetings or the Inbox in Notion | brain-sync's Pull first, its apply included. With a token, `brain sync pull --output <snapshot.json> --ready` also reads the Ready meetings and Inbox rows. Without one, follow the brain-sync skill's references/by-hand.md, "Pull", and before its `sync snapshot` also save two queries in the pull's folder as that section saves a reply, each read to its last page, empty ones included: `meetings.ready.<n>.json` (Brain Status Ready, or Reviewed) and `inbox.ready.<n>.json` (Brain Status Ready). They come on top of the pull's own Inbox queries, never in their place: with `inbox.ready` alone, the Inbox wasn't read (`SNAPSHOT_INCOMPLETE`). Then `brain inputs list --only notion --snapshot <snapshot.json>` |
| The drop folder | `brain inputs list --only drop-folder` |
| One file the user names, a capture from Claude Desktop included | `brain inputs list --file <path>` |
| A linked repo | `brain inputs list --only repo:<name>` |
| What the user tags in an app ([pull.md](pull.md)) | `brain inputs list --only pull:<app> --pull <plan.json>`, `<app>` as in its rule (`gmail`, `drive`, `slack`, `teams`, `calendar`) |

When Notion can't be read, pass `--notion-failed login` or `--notion-failed unreachable` in place of `--snapshot`. List before anything is published. An ingest on its own never passes `--unattended`, also when the user said to ask nothing.

**The user asked for only some of what the place holds** (one meeting, the Inbox without the meetings): take those in, then close the rest with `LEFT_BY_USER` (section 2). They stay Ready (a file stays in the queue). The report doesn't call them skipped or list them under Needs you: at most one short line says how many still wait ("3 more are Ready").

The reply's `data` has `run` (the id every later command takes), `resumed` (an earlier run was left open: go on with it), `open` (the inputs to take, in order) and `closed` (those already settled; a file closed as `duplicate` is moved as sources.md says). For an input in `open`:
- **`written: { source, notes }`:** an earlier run wrote its source and didn't finish it (it stopped, or set it aside, or failed after that). Finish from what is there: write no note again, add only the proposals, log line and commit that are missing, then close it `--taken`. Never `--duplicate`.
- **`busy: true`:** another run has it. Leave it, and close it `--deferred question --code OTHER_RUN`.

**The ledger is read only through these replies.** `_runs/` is the program's: never open, list or script it. A resumed run learns what the earlier one did from `resumed`, `written` and `closed`, its log lines from `brain log find <operation>`, and its notes from `brain query --read` on the `written` ids, never from `git show`, `git diff` or `git log -p` of a note or of `log/`.

**Closed, but still Ready, with subjects and ids:** it still goes through [selection.md](selection.md) §6, since a task can be missing for a note that is already in.

## 2. Close each input, right after its commit or its skip

`brain inputs close <id> --run <run> <one outcome>`:

| What happened | Outcome |
|---|---|
| It went in, and gave notes or proposals | `--taken` |
| It went in, and gave no note and no proposal; or only its original was recorded, for a checked row | `--taken --no-notes` |
| A re-read with the same text that led to a proposal | `--proposed <prp id>` |
| The brain already has it | `--duplicate <src id>` |
| A pulled item a never line drops, after `brain pull record`; a file made a meeting, after its `meeting-file` log line | `--dropped` |
| An empty Inbox row | `--empty` |
| The program or a setting holds it | `--blocked TOO_FRESH`, `CHECKED_FROM_UNKNOWN`, `PUBLISH_ASK`, or `ROW_CONFLICTED --plan <plan.json>` |
| It needs the user | `--deferred question --code PRE_CHECK`, `WHICH_PARTS`, `NEW_VERSION`, `SELECTION`, `TRANSCRIPT_CHANGED`, `ORIGINAL_WAITS`, `EDITED_DURING_RUN`, `OTHER_RUN` or `OTHER` |
| The user said "skip" or "stop", in a session | `--deferred question --code LEFT_BY_USER` |
| Its file can't be read; a command failed | `--deferred unreadable`; `--deferred failed` |
| It is past the budget of a run without the user | `--deferred budget` |

For all that are left at once: `brain inputs close --rest --run <run> --deferred budget` without the user, or `--deferred question --code LEFT_BY_USER` in a session. It leaves out the inputs marked `written`: finish those.

- **`INPUT_NOT_SETTLED`:** `details.missing` names what isn't there yet (its source, or the part a new note waits in). Do it, then close again. Never pick another outcome to get past it.
- **Its source or extract is written and `note new` refused its notes** (a wrong quote): the input stays open. Correct the quote, send the notes again ([extraction.md](extraction.md)), then close it `--taken`. Never `--taken --no-notes`, though `INPUT_NOT_SETTLED` names it: the notes would be lost.
- **One command at a time:** never run two `brain inputs` commands in parallel, since one close can be lost.
- **`LEDGER_NOT_OPEN`:** run `inputs list` again and use its run.
- **`WRITE_CONFLICT`:** run the same command again.

## 3. Finish, before the report

`brain inputs finish --run <run>`, with `--failed <step>` for each step that failed (`sync`, `ticks`, `minutes`, `documents`, `reports`, `tasks`, `publish`, `overviews`, `lint`), all of them in every call. Inside a catch-up this is the catch-up's.

- **`complete: true`:** write the report.
- **`complete: false` with inputs in `open`:** go back for each one now, in a catch-up too: take it in (SKILL.md step 3 for a meeting, sources.md for the rest), or close it with the reason that applies (section 2). "Not processed yet" is never a reason, and none is left open. The same inputs still open after a second try: stop and name each with what was refused; don't loop.
- **`failed_places`** (Notion, the drop folder, a linked repo, a database) can't be closed: name each under Needs you. With nothing in `open`, the answer stays `complete: false` (exit code 1) however often you finish: don't run it again, and go on to the report.
