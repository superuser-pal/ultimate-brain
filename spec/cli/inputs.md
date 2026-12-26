Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.50 `brain inputs`: the run ledger (0.20.0, decision [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.6)

```text
brain inputs list [--snapshot <snapshot.json> | --notion-failed <login|unreachable>] [--pull <plan.json>]… [--unattended]
brain inputs list --only <place> [--only <place>]… [--file <path>]… [--snapshot …] [--pull …]
brain inputs close <input id> --run <ledger id> <one outcome of §5.50.4>
brain inputs close --rest --run <ledger id> --deferred <budget | question --code LEFT_BY_USER>
brain inputs finish --run <ledger id> [--failed <step>]…
brain inputs move <file> [--skipped]
```

The program, not the agent, lists what a run has to take in, and each input is closed against something the program can see, or set aside with a reason. A catch-up, attended or not, and an ingest run on its own use the same ledger: `list` after the pull, `close` after each input, `finish` before the report. No command calls Notion or an app (0015), and none commits. `move` (0.21.0, §5.50.8) reads the ledger and writes only in the drop folder.

`list`, `close` and `finish` are writing commands (cli.md §4.1) and are allowed while a job runs (cli.md §4.2): the ledger is the job's own state, and they write nothing else, except that `list` first adds the `_runs/` line to a `.gitignore` without one, as `sync snapshot` does (§5.14.10).

#### 5.50.1 The ledger file

`_runs/inputs.json` in the brain, gitignored with the rest of `_runs/` (§5.21.1), so it is this computer's, and outside every write list. A partly written input is this computer's too: an ingest commits each input when it is done. `{ "version": 1, "ledgers": [ … ] }`, newest last, at most 30, the oldest dropped. Only these three commands and `brain log catch-up` (§5.11) write it, atomically (§3.6); each compares the file with what it read just before it writes, and one that changed → `WRITE_CONFLICT`, and the command is run again. From 0.22.0 (CC-640) the comparison and the write are made while the command holds the records lock (§3.6 item 8): of two commands that read one ledger at the same moment, one writes and the other is `WRITE_CONFLICT`, and no write is lost. A lock that stays held is `WRITE_CONFLICT` too.

```json
{ "id": "led-7k2m9q4x", "mode": "unattended", "only": null, "slot": "2026-12-10T06:30:00Z",
  "attempts": [ "2026-12-10T06:31:05Z" ], "touched": "2026-12-10T06:44:10Z", "snapshot": "sha256:…",
  "places": { "notion": { "state": "listed" }, "drop-folder": { "state": "not-set" }, "repo:acme-api": { "state": "failed" } },
  "inputs": { "inp-3f9a1c7e5b20": { "key": "notion:<page id>", "kind": "meeting", "place": "notion", "at": "2026-12-09T10:00:00Z",
                                    "before": null, "outcome": "taken", "source": "src-4m9q2x7c", "notes": 5 } },
  "steps_failed": [], "finished": null, "logged": false, "counts": null }
```

- **What it never holds:** a title, a file name, a path, a property's value, or any text of a source or a note. It holds ids, keys, hashes, times, counts, and the states, kinds, outcomes, reasons and codes of this section. A linked repo and a database are named as `brain.json` names them. `list` returns a file's name or path in its reply, for the session; it is not kept.
- **Unreadable.** A file that is missing, or not of this shape and version, is no ledger: `close` and `finish` → `LEDGER_NOT_OPEN`, and the next `list` replaces it. It is never read as a pass.
- **An input's other keys.** An open input has `outcome` `null`. A closed one has what its outcome names: `source`, `notes` and, with `--no-notes`, `no_notes`; `proposal`; `code`; `reason`. For the checks of §5.50.4 an input also keeps, as listed: `bare` (a row that may be empty), `fresh` (edited less than 2 minutes before the read), `original` (a checked row's `{ "pages", "file" }`: the page ids of Changed from, and the SHA-256 of the name on its `File:` line or `null`), and `digests` (a pulled item's digest and never digest).
- **Two writers.** `list` puts the ledger it starts or resumes last. On Windows, a file another program holds open for a moment is tried again, then is `WRITE_CONFLICT` too.
- `slot` is `UB_RUN_SLOT` when `UB_RUN_JOB` is `catch-up` (§5.21.4), else `null`. A listing is **unattended** with `--unattended`, or when `UB_RUN_JOB` is set.

#### 5.50.2 The places, and what is an input

| Place | Listed from | Its inputs, by kind | Key | `at` |
|---|---|---|---|---|
| `notion` | the snapshot's `inputs` (§5.14.10) | `meeting`: a Ready meeting | `notion:<page id>` | its Date, else its created time |
| | | `row`: a Ready Inbox row, a checked row included, with its attachments | `notion:<page id>` | its created time |
| | | `request`: a Ready row with Document asked ticked, Only keep filled and no source in the brain, whose part waits for your check (capture-and-review §12.3). It is accounted for and never counted | `notion:<page id>` | its created time |
| `drop-folder` | the folder of the `Drop folder:` line, found as `status` finds it (setup.md §4) | `file`: each file at its top level that isn't hidden and isn't a transcript file (capture-and-review §3.4.3). A file in a subfolder is never an input of this place, `meetings/`, `processed/`, `skipped/` and `claude-desktop/` (§5.54.6) included | `file:sha256:<hash of its bytes>` | its modified time |
| `repo:<name>` | `repo changes` (§5.16) of each entry of `repos` | `repo-file`: each file of `files` | `file:sha256:<sha256>` | `committed_at` |
| `pull:<rule>` | the `data` of `pull plan` (§5.46.2), given with `--pull` | `pulled`: each item of its batches | the item's `key` | its `changed`, else the listing's time |
| `named` | `--file`, attended only | `file`: a file you named, wherever it is | as a drop-folder file | its modified time |

- **The id** is `inp-` and the first 12 hex digits of the SHA-256 of the key. The same row, file or item therefore has the same id on every listing, in every run and on every computer. A changed file has other bytes, so it is another input.
- **One key, one input.** The same bytes twice in the drop folder, or in the drop folder and a repo, are one input, under the first place of the table, and the reply names every file. A row that is Ready, has Document asked ticked and is in conflict is one input too, counted once by its outcome.
- **Not inputs:** what §6.1 calls requests (Documents, kept tasks, refreshes, Ask rows, the backlog), meetings whose minutes are to be written, transcript files, Weekly rows, and text or a web page you give in the session, which has no place to be listed from. An attachment is part of its row or meeting: the ledger doesn't see whether each one was read.

**The state of each place.** Without `--only`, every place of the table is expected but `named`, and of the pulls only those §6.1 reads unattended: `pull:database:<name>` for each Notion database in source mode whose switch is on. In a session an app's pull, or a Google Sheet's, is a place when its plan is given.

| State | When | Is the run incomplete? |
|---|---|---|
| `listed` | it was read whole, also when it holds nothing | no |
| `not-set` | there is nothing to read: no Meetings or Inbox database configured, no `Drop folder:` line, a repo that isn't on this computer (`found: false`) | no |
| `refused` | a pull whose tag check refused it, by its plan or by the rule's `check` | no: nothing may be read, and the report names it |
| `failed` | anything else: `--notion-failed`, no snapshot given, a snapshot whose `inputs` don't cover a configured database, a drop folder that is set and can't be read, a `repo changes` that stops with an error (Git can't be read included), an expected pull with no plan | **yes**, with zero inputs too |

`notion` `failed` has a `reason`: `login`, `unreachable` (both from `--notion-failed`, which is only for a run that tried Notion and got a login error or no answer) or `not-listed` (a snapshot whose `inputs` don't cover a configured database, or none for any other reason, such as a pull not made yet or a reply that couldn't be saved). **The drop folder and a linked repo** have one too (0.24.0, CC-725, [0185](../../decisions/0185-new-files-go-to-a-folder-no-system-protects-and-a-folder-that-does-not-answer-stops-nothing.md)): `no-answer`, the folder said nothing for 20 seconds in a scheduled run or 60 in a session, and, for the drop folder, `not-allowed`, the computer refused the read. `failed_places` gives it after the name (`drop-folder:no-answer`), and any other failure of theirs has no reason. A `listed` pull keeps its plan's `left`, the items beyond its own budget. The inputs an earlier attempt listed from a place that is now `failed` stay as they were.

**A read that never returns** (0.24.0, CC-725, #878). macOS holds a read of a protected folder until someone answers its window, and a disk or a cloud folder that is gone can hold one for good. A process can't end while its own read is held, so `brain` doesn't read the drop folder itself: a separate process does, and `brain` reads its answer. The limit is on silence, not on the whole read: a long file that is still being read isn't cut. Past it, that process is ended, `brain` waits for nothing more of it, and the place is `failed`. For a linked repo, the first Git call is the one with the limit (§5.29's `FOLDER_NO_ANSWER`). `UB_FOLDER_WAIT_MS` sets another limit, for tests.

#### 5.50.3 `inputs list`

1. **The checks.** The snapshot is refused as `sync plan` refuses it (§5.14.2), so it is this run's pull. An unattended listing refuses `--only` and `--file` (`USAGE`): it always covers every expected place, so a scheduled run can't be complete by listing one empty place. `--notion-failed` with `--snapshot`, an unknown place, two `--pull` plans of one rule, a `--pull` plan whose place this listing doesn't cover, `--only named` without `--file`, or `--only` with an app's pull or a Google Sheet's and no plan for it → `USAGE` too. A `--file` that can't be read → `INPUT_UNREADABLE`. A `--pull` file that isn't a `pull plan` reply's `data` → `INPUT_INVALID`. With `--file` and no `--only`, only `named` is listed.
2. **Resume, or start.** The ledger last `touched` with the same `mode` and `only` is **resumed** when it isn't logged and either isn't finished, or is an unattended one that finished with a count above 0: that run stopped before its log line, and its counts would be lost. A scheduled run's ledger isn't resumed by a run of another slot, or of none, while the first is still going (step 5): a new one is started. `finished` and `steps_failed` are cleared, `attempts` gains now, `slot` becomes this run's, and its inputs keep their ids, `kind` and `before`. Otherwise a new one is started. A session doesn't resume a scheduled run's ledger, or the reverse: the budget and the counts of one are not the other's.
3. **The inputs.** Each place is listed. A new input gets `before`: the newest source with its key (the end of its `replaces` chain), or `null`. It is the ledger's mark of what the brain held before the run.
4. **What an earlier attempt did** is read again from the brain, never from the ledger's word:
   - **taken in, proposed, a duplicate or dropped,** and its effect is still there (§5.50.4): it stays closed, and isn't taken twice;
   - **written, not closed:** its key has a source newer than `before`, and the input is open. The run stopped between the two. It stays open with `written`: `{ "source", "notes" }`, and the skill finishes that input from what is there: what `note new` wrote is not written again, and only what is missing is added. The program doesn't close it, since it can't know which proposals were still to come;
   - **anything else** (set aside, failed, blocked, empty, or an effect that is gone, such as a source that Git took away) is open again;
   - **no longer listed,** its place not `failed` and nothing written: it closes as `gone` (you moved the file, took Ready off the row, or unlinked the place);
   - **its place is `failed` now:** an input that was set aside, blocked, empty or failed stays so, since the place can't say more about it.
5. **Written by another ledger's run.** A new ledger looks for step 4's second case in the older ledgers too, and takes that input's `before` from there, unless a later ledger closed it as taken in, proposed, a duplicate or dropped. An input that was set aside or failed after its source was written is therefore still `written` in the next run, never a duplicate of its own unfinished source. When that run is still **going**, the input has `busy: true` and is set aside with `OTHER_RUN`. A scheduled run is going while its lock is alive (§5.21.3 step 4); any other, while its ledger isn't finished and `touched` is less than 3 hours old.
6. **A file the brain already has.** A `file` or `repo-file` whose `before` isn't `null` holds the same bytes as that source: it closes as `duplicate`. A row or a meeting doesn't, since it may have been edited: the skill's dry run says (`DUPLICATE_SOURCE`).

`data` = `{ "run": "<ledger id>", "resumed": false, "places": { … }, "open": [ … ], "closed": [ … ], "budget": 10 }`. `open` is sorted by `at`, then id, with the `pulled` after the others (§6.1): `{ "id", "kind", "key", "place", "at", "before", "written"?, "busy"?, "files"? }`. `closed` has each closed input in the same form, with its outcome. `files` names each file of this listing as `{ "place", "path" }`: its name in the drop folder, its path in the repo, or the path you gave. `budget` is `null` in a session. Listing again at once gives the same ids, states and order.

#### 5.50.4 `inputs close`

One outcome per call. The program checks it, and an outcome it can't see is refused with `INPUT_NOT_SETTLED`, `details` `{ "id", "missing" }`, and the input stays open. Closing an input again with the same outcome changes nothing; another outcome replaces it, checked the same way. "Since the listing" means newer than `before`.

| Outcome | Closes when the program sees | Counted as |
|---|---|---|
| `--taken` | a source with the input's key since the listing; **and** no `draft` note of that source, or of a file attached to it, that `proposal backlog` would claim (§5.6): each is in a `review_notes`; **and** at least one note or proposal that rests on the source, its meeting or a file attached to it. `--no-notes` stands in for the last one, for an input that held nothing to keep beyond its text or a task: it is recorded with `notes: 0` | `inputs` |
| `--proposed <prp id>` | that proposal, created on the day of the listing or later, whose `source` is a source with the input's key, or its meeting: a re-read that changed no text and led to a proposal | `inputs` |
| `--duplicate <src id>` | that source, and it isn't one written for this input since the listing. The program sees that it exists; that it says the same is the skill's dry run, or its comparison for a capture that repeats a source | nothing |
| `--dropped` | for a `pulled` item, its digest or never digest in `_connected/passed.json`, not as `failed`, once `pull record` ran (§5.46.3); for a `file`, a `meeting-file` log line with its hash (you marked it a meeting, §5.37) | nothing |
| `--empty` | for a `row`, a blank or default Name, no file in its Files property and no Document asked or Only keep, as listed. The blank page body is the skill's reading (capture-and-review §8) | nothing |
| `--blocked <code>` | the blocker applies (below) | `skipped` |
| `--deferred <reason>` | the reason is allowed (below) | by its reason |

**The blockers the program checks:**

| Code | Applies when |
|---|---|
| `ROW_CONFLICTED` | the plan given with `--plan <plan.json>`, made from the ledger's snapshot and not edited (§5.14.2), has a conflict with the input's page |
| `TOO_FRESH` | the page's last edit, as listed, is less than 2 minutes before the snapshot's `read_from` |
| `CHECKED_FROM_UNKNOWN` | a checked row's Changed from, with its `File:` line, names no source, or more than one (§5.35) |
| `PUBLISH_ASK` | a `request`, in an unattended run with `settings.publish: ask` |

**The reasons, a closed list:**

| Reason | Allowed when | Counted as |
|---|---|---|
| `budget` | the run is unattended and its budget is spent: the ledger's `inputs` count (§5.50.5: taken in, proposed and failed) is `settings.unattended.max_inputs` or more. The budget is the ledger's, so a resumed run doesn't get a second one | `left` |
| `question`, with `--code` | one of the codes below: you have to answer or change something first. Which one applies is the skill's judgment, by §6.1's tables | `skipped` |
| `unreadable` | the input could not be read: a page whose read failed, or a file of a kind the brain can't read | a drop-folder or named file: `skipped`, since it stays until you change it. Any other: `inputs` and `failed` |
| `failed` | it was read, and taking it in failed | `inputs` and `failed` |

The codes of `question`: `PRE_CHECK` (a date, a place or a name is missing or unclear), `WHICH_PARTS` (a long file or attachment), `NEW_VERSION`, `SELECTION` (unconfirmed, or `SELECTION_UNMAPPABLE`, `SELECTION_UNREADABLE` or `UNNUMBERED_LINE`), `TRANSCRIPT_CHANGED`, `ORIGINAL_WAITS` (its checked row waits, capture-and-review §12.7), `EDITED_DURING_RUN`, `OTHER_RUN`, `OTHER` (§6.1: a case no table names), and `LEFT_BY_USER`, refused in an unattended run: in the session you said no, not now or stop.

`--rest` closes every input still open with that one reason, under the same checks, and leaves out a `written` one, which is finished instead.

A `request` is closed with `--taken --no-notes` once its original is recorded as a source, or with a blocker or a reason. Whatever its outcome, it is in no count and spends none of the budget (one nobody closed is `open`, like any input): the "Counted as" columns above are for the other kinds, so a `request` blocked by `PUBLISH_ASK` isn't in `skipped`.

`data` = `{ "run", "closed": [ { "id", "outcome", … } ], "open": <how many are left> }`.

#### 5.50.5 `inputs finish`, and the counts

`finish` checks each effect again, opens an input whose effect is gone, leaves what was set aside or blocked as it is, and computes the counts. **A run is complete when every expected place is `listed`, `not-set` or `refused`, and no input is open.** A failed input is accounted for; an input nobody closed is not.

- **Complete:** `finished` is set and the counts are kept. Finishing again returns them.
- **Incomplete:** exit 1, `complete: false`, `open` with each input left and `failed_places`. The ledger stays open, so the skill goes back for what it missed and finishes again. When it can't, the ledger stays as it is: the next run resumes it, unless the run's log line closed it (§5.11), and then the next run lists the same rows and files again.

**The counts,** from the ledger alone, so the same inputs with the same outcomes give the same counts on every run:

| Count | Is |
|---|---|
| `inputs` | taken in or proposed, and those that failed (`failed`, and `unreadable` other than a file) |
| `left` | set aside for the budget, and each given pull plan's `left` |
| `skipped` | blocked, or set aside with a question, and the unreadable files |
| `open` | not accounted for: nobody closed them. Never in `left`: the budget didn't leave them |
| `failed` | the failed inputs, each `failed` place, and each step given with `--failed` |

Each input is in one row only, except a failed one, which is in `inputs` and `failed`. A duplicate, a dropped, an empty and a `gone` input, and a `request`, are in none.

**The two cases of CC-420.** A conflicted row that only asks for something (Document asked on a row already taken in, `NOTION_ID_MISMATCH`) and a report with a What to fix are requests, not inputs, so **neither is in `skipped`**: a run that held only those two has `skipped=0`. Both are still named under Needs you, and make the Catch-up row (§6.1). A conflicted row that is also Ready is an input, blocked by `ROW_CONFLICTED`, and counts once.

**`failures`** is the reasons of `failed`, in this order, without repeats: `Notion login`, `Notion unreachable` or `Notion not listed`; `drop folder`, `drop folder (no answer)` or `drop folder (not allowed)`; `linked repo`; `linked repo (no answer)`; `database`; `<n> not read`; `<n> not taken in`; then the steps. **The steps** of `--failed` are a closed list: `sync`, `ticks`, `minutes`, `documents`, `reports`, `tasks`, `publish`, `overviews`, `lint`. Each call of `finish` gives them all; they replace the ones before.

`data` = `{ "run", "complete", "counts": { "inputs", "left", "skipped", "open", "failed" }, "failures": [ … ], "open": [ … ], "failed_places": [ … ] }`.

**`waiting`** isn't the ledger's: it is the decisions that wait, from any run, counted by `brain log` (§5.11).

#### 5.50.6 What a scheduled run's ledger does to its outcome

`run-due` reads the ledger once the write list is checked (§5.21.3 step 9) and before it records the end, for a `catch-up` whose outcome is still `complete`, `nothing` included, and whose `check` is `passed`. It looks for the ledger with the run's `slot` whose last attempt is at or after the run's `started`. With none, or one that isn't complete, the run is recorded as `failed`, reason `incomplete`, with `open` (the count) and `places` (the failed ones, Notion's with its reason, as `notion:login`; `["all"]` with no ledger). So an agent that skips a row and prints `Run outcome: complete.` doesn't pass.

Every other outcome stands, and is read first (§5.21.4, §5.21.3 step 9):
- **`failed`** for any reason (the agent's exit code, `timeout`, `died`, and before 0.22.0 `wrote-outside` or a Git that can't be read) keeps its reason. From 0.22.0 a check that isn't `passed` is recorded beside the outcome and leaves the ledger unread as well. The ledger isn't touched: what it closed stays closed while its effect is in the brain's files, which the ledger reads without Git, and the next scheduled run resumes the rest.
- **`waiting`** keeps its question. An input left open still shows in the log line's `open`.

`run-due` never writes the ledger. `status` says it in `run-problem:catch-up` (§5.2), `<words>` being `didn't account for everything: ` and, joined by `, `, `<n> inputs left out` (`1 input left out`; nothing for 0) and each failed place in the words of `failures`; with no ledger, `didn't list its inputs`. When the run's log line also has `failures`, this is the one line shown.

#### 5.50.7 What stays with the skill, and the limits

- **Going back for an input it missed:** the ledger names it, and the skill reads it and takes it in.
- **What the budget leaves out:** which inputs are skipped for a question before the budget counts them, and taking them oldest first.
- **Saving Notion's replies word for word** (CC-487). The ledger lists what the saved replies hold. A query whose filter left a Ready row out, or a reply that was retyped, isn't seen.
- **The reading:** that a duplicate says the same, that a page is blank, that a question is the right one, that the notes say what the source says.
- **A damaged ledger loses its `before` marks.** The next `list` takes `before` from the brain as it is, so a file whose source was written and whose notes weren't can close as a duplicate of that source.
- **A crash between the log line and the `logged` mark** (§5.11) leaves the ledger open: the next run can resume it, and its counts are then logged twice.
- It stops a mistake by a cooperating agent. It is no security boundary: an agent that edits `_runs/inputs.json` gets past it.

Errors: `USAGE`, `INPUT_UNREADABLE`, `INPUT_INVALID`, `SNAPSHOT_NOT_CURRENT`, `SNAPSHOT_INCOMPLETE`, `PLAN_INVALID`, `PLAN_OTHER_SNAPSHOT`, `CONNECTED_UNREADABLE`, `WRITE_CONFLICT`, `LEDGER_NOT_OPEN`, `INPUT_NOT_SETTLED`, `UNKNOWN_ID` (an input the ledger doesn't hold, or a source or proposal that doesn't exist). macOS and Windows: no difference; Claude Code and Codex call the same commands.

#### 5.50.8 `inputs move`: a file leaves the queue (0.21.0)

Moves **one file** of the drop folder to the folder's `processed/`, once the brain has taken it in, and does nothing else. With `--skipped` it goes to `skipped/` instead, because you said no to it in the session. One command closes a file you dropped, a transcript file and a capture from Claude Desktop, which waits in `claude-desktop/`. It stands in for `mkdir -p` and `mv -n`, which a scheduled run isn't allowed (decision [0153](../../decisions/0153-sign-in-files-denied-in-the-brain-and-a-scheduled-claude-code-run-limited-on-its-command.md) §2): a rule that lets a run use `mv` lets it move any file. It is a writing command (cli.md §4.1), allowed while a job runs (cli.md §4.2), and the same on macOS and Windows.

**It is not an option of `close`,** because a file can leave the queue with no `close`: a transcript file is no input (§5.50.2), and `list` itself closes a file the brain has.

**The file.** `<file>` is a path: absolute, starting with `~/`, or relative to the drop folder (`invoice.pdf`, `meetings/call.vtt`, `claude-desktop/capture-0f3a….md`). The drop folder is the one of the `Drop folder:` line, found as `status` finds it (setup.md §4); it may itself be reached through a link. The checks, in this order; each refusal leaves every file where it was:

| Refused when | Code |
|---|---|
| there is no `Drop folder:` line, or its folder isn't there | `INPUT_UNREADABLE` |
| the folder, or the file, doesn't answer in time (§5.50.2; 0.24.0) | `FOLDER_NO_ANSWER` |
| the file isn't at the top level of the drop folder, of its `meetings/` or of its `claude-desktop/`, with links resolved: a path outside the folder, or another subfolder, which the brain never reads | `OUTSIDE_ROOT` |
| a scheduled job runs, and the file is in `claude-desktop/` or `--skipped` is given: both follow your answer, and nobody is there | `NOT_IN_A_JOB`, `details` `{ "command", "job" }` |
| it isn't there, and the place it would go to has no file of its name | `INPUT_UNREADABLE` |
| it is a link, wherever it leads, or the folder it would go to is one | `OUTSIDE_ROOT` |
| it is a folder, or a file stands where the folder it would go to belongs | `INPUT_INVALID` |
| the brain hasn't taken it in (below); not asked with `--skipped` | `INPUT_NOT_SETTLED`, `details` `{ "id", "missing" }`, the id of §5.50.2 |
| it is a capture, and its name is taken where it would go (below) | `DESTINATION_TAKEN` |
| another program holds it open, or the system refuses the move | `WRITE_CONFLICT`; on Windows the move is tried again for a moment first |

**Taken in** is read from the file's bytes at that moment, never from its name, so a file replaced since the ingest stays in the queue:
- **a ledger lists it** (the one last `touched`, its input not `gone`): that input is closed as taken in, proposed, a duplicate or dropped, and its effect is still there (§5.50.4). One that is open, set aside, blocked or failed isn't taken in, also when its source is written;
- **no ledger lists it:** a source has its key, or a `meeting-file` log line has its hash.

**Its place.** `processed/`, or `skipped/`, is made when it is missing. A name already there is never replaced: the file becomes `invoice-2.pdf`, then `invoice-3.pdf`, the number before the last extension. Names that differ only in capitals, or in how an accent is written, are the same name, on every system. The name is claimed with an empty file, made only if none is there, and the file is then renamed onto it, so its bytes and its modified time stay and two commands at once never take one name. A command stopped between the two leaves the file in the queue and that empty file beside the moved ones.

**A capture keeps its name.** The file of `claude-desktop/` is never given a number: the server finds a key that was used by the file's name, also in `processed/` and `skipped/`. A name already taken there refuses the move, and the capture stays. One case is let through: an empty file of that name, more than a minute old, is what a stopped move left, since a capture is never empty, and the capture is renamed onto it.

**Run again.** A file that isn't in the queue, with one of its name in the place it would go to, gives `moved: false` and changes nothing. So does a path in that place itself. It says only that the name is there: after a move to `invoice-2.pdf`, a second run names `invoice.pdf`.

`data` = `{ "moved": true, "to": "processed/invoice-2.pdf" }`, `to` relative to the drop folder, with forward slashes. Nothing is logged, and the ledger isn't written. A source or a note with `reach: local` (eligibility.md §18) counts as taken in like any other: the move stays on this computer.
