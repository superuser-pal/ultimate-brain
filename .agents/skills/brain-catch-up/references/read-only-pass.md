# The read-only pass and the batch's opening line (SKILL.md steps 1 and 2)

Detail for the catch-up's steps 1 and 2. Read only the sections of the steps that have work this run. Each step in SKILL.md keeps its stops and the rules that choose its path; this page holds the rest, as the step says.

## Modules (decision 0048)

**Modules** (decision 0048): `brain status` gives `modules`. A step marked with a module (*Orgs*, *Documents*, *Reports*, *Tasks*, *Planning*) runs only when that module is on; when it's off, skip the step and its questions without a word. Core (Inbox, Meetings, Projects, Areas, People) always runs. A module that is on but whose database id is still empty (`brain modules` lists it under `missing`) is named once on the report's Needs you line: "Documents is on but its database isn't set up: say "set up documents"".

## Example rows

**Example rows** (decisions 0084, 0087): a row whose title starts with `Example · ` (the word `Example`, a space, the middle dot `·`, a space) is one of the Notion template's invented rows, which setup removes when it connects the brain. Nothing in the brain is ever made from one: the pull leaves it out (brain-sync step 2), and steps 4 and 5 skip such a meeting or Inbox row as brain-ingest does. The report names how many were left out, once, under Check: "2 example rows skipped: delete them in Notion, or say "set up my brain" to remove them". An unattended run does the same.

## Step 1.1: Status

1. **Status.** Run `brain status`; run `brain index` if `index_stale`. Note `settings` (absent means `publish: ask`, `push: auto`, `unattended.max_inputs: 10`), and `unattended` (the scheduled runs since the last attended catch-up), `modules`, and which databases are configured. Each Notion part below needs its database configured; skip the ones that aren't and name them once on the report's Needs you line. **Off its working branch:** when `brain status` has the warning `BRAIN_OFF_WORKING_BRANCH`, say its message in one line and offer "fix my backup" before the read-only pass goes on (an unattended run follows "Unattended" instead) (brain-setup references/backup.md, "Off the working branch, at the start of a run"). Never create a branch, a worktree or a pull request in the brain (decision 0086). **A schedule never installed on this computer** (`schedule.recorded` is `true` and every job's `bound` is `null`: a new computer, or the brain restored on one): the brain's warning already says it isn't installed; add once that it stays off here until the user says "schedule my brain", and let this catch-up finish first, so the first scheduled run finds nothing old waiting.


## Step 1.2: Pull plan

2. **Pull plan.** First `brain status`'s `notion_token.path`.
   - **`program`** (your Notion token is saved): `brain sync pull --output <run folder>/pull/snapshot.json --catch-up`, a new folder each time. It reads every database brain-sync's "Pull" lists, from each one's cut-off, the two queries of what is Ready (`meetings.ready`, `inbox.ready`) and, with Tasks on, the tracked tasks, those with Document asked and those with no Area; read only its summary lines. It first settles each write an earlier publish never heard back from, by reading the page (`settled`), and records what it proves: commit that with Run step 1's first commit. A write `left` with `NO_DATABASE` goes under Needs you; a field settled `edited` is your edit, asked like any conflict. On `NOTION_TOKEN_NOT_IN_USE`, take the path below, saying its message unless `details.reason` is `not-set`. On `NOTION_READ_INCOMPLETE`, nothing it read counts: take the path below for this pull, or name the database and plan nothing from it. A Documents or Report row's `wording` (page bodies stay yours): write its rows file and run `brain sync snapshot --input <folder>/notion --input <rows file> --output <same snapshot.json>`.
   - **`agent`**: brain-sync's references/by-hand.md "Pull" (each query from `sync properties`' `since`, the replies saved as it says, `sync snapshot --since`, and `CUT_OFF_NOT_RECORDED`: read every database whole and snapshot again without `--since`). Read **every** configured database of a module that is on (Goals, Key Results and Documents included; never Meetings), plus the Inbox rows brain-sync's "Pull" names, and save, on top of those and never in their place, the two queries of what is Ready, each read to its end, an empty reply too: `meetings.ready.<n>.json` and `inbox.ready.<n>.json` (Brain Status Ready; on Meetings also Reviewed). With Tasks on, read the tracked tasks too (`brain sync tracked`), and *(Documents)* the tasks with Document asked ticked when `notion.tasks.properties.document_asked` is mapped, and the tasks with no Area (brain-sync references/formats.md, "Tasks with no Area"; only a catch-up reads these).

   Either way, `sync pull` and the reads go from the **cut-off**: what was edited since the last plan applied in full, so a run that skips or fails an item reads more next time. Run `sync plan` once with `--output <folder>/plan.json` (absolute, a new file), and read the file. It holds the imports, your corrections (they only wait), the finished tracked tasks (*Tasks*; they only wait), the conflicts, the `orphans` (a page or a note gone on one side; they only wait), `document_requests` (*Documents*), `refresh_requests` and `report_fixes` (*Reports*), `task_areas` and `task_areas_unset` (*Tasks*: the Areas step 4.1.2b writes with no question, and the tasks that get none), and the wording arrays `accepted_wording`, `wording_waiting`, `wording_held` and `clear_accepted` (*Documents*, *Reports*: brain-sync "Accepted wording" steps 1 to 3 say which pages to read and how; step 1 selects them from the Documents rows this step already read, when that read is whole, with no `since` in its `reads` entry, instead of a second query).

## Step 1.3: Meetings

3. **Meetings** *(Notion)*. Brain-ingest steps 2 and 3, up to the duplicate check: the Ready meetings, oldest first, and each one's pre-check blockers. For a summary with subjects and ids (escaped or not, selection.md) or a For the brain toggle, also brain-ingest references/selection.md §1–§3 in read-only form: its `extract-plan` blockers (`SELECTION_UNMAPPABLE`, `SELECTION_UNREADABLE`, `UNNUMBERED_LINE`), a meeting with minutes but no transcript (selection.md §2 step 1: not a question, the user fixes it in Notion; name it under Needs you with that step's fix, word for word, and leave the meeting Ready) and an input that is unconfirmed or too fresh (the page edited less than 2 minutes before the run, `TOO_FRESH`, a label of this skill) are batch questions, What will be copied is shown in the input's parts (Run step 3), not in the batch. In lean minutes (a For the brain toggle, decision 0079) the parts name the quick follow-ups that become Tasks, with their text (default: created; to keep one out the user ticks or deletes it on the page, and the run reads the page again before writing it, references/selection.md §4). A meeting the brain already ingested and that is Ready again is a **re-read** (decision 0045): the user fixed its minutes; say so in the batch ("Acme sync, read again: only what changed"). Minutes files are ingested only when the user names them, never looked for. A page this pass reads (a meeting's here, an Inbox row's in step 1.4) is kept as returned in the run's temporary folder, and Run step 2 converts that reply as brain-ingest references/reader.md step 1 says before its reader gets it; a page edited while the user answers is taken as it was read.

## Step 1.3b: Meetings without minutes (0.17.0)

3b. **Meetings without minutes** *(Notion)*. Brain-ingest references/minutes.md §1: the New meetings (never an `Example · ` one, never one the brain already wrote minutes on, by `brain log find minutes-written --json`; on `LOG_UNREADABLE` offer no minutes and say why), sorted into those with a transcript and no minutes in the format, which the batch offers, and those whose page text may be a transcript, which the batch asks about first. A page with minutes in the format waits for the user's Ready and is not named. In the batch's opening line they read as "2 meetings have a transcript and no minutes". Nothing is written here: the rows of meeting files and the minutes are made in Run step 1c, after the batch.

## Step 1.4: Inbox

4. **Inbox.** The rows with Brain Status **Ready**, and only those (decision 0048): never a New or Done row, whatever its Kind or age. **Checked rows** (Changed from set, no Brain ID; brain-ingest references/checked.md) are read too: a Ready one is an input, taken in as checked.md says (not a capture); a New one waits for the user's check and is only counted for Needs you ("1 changed document to check: say *go*, or set it Ready"). Find each one's original (checked.md, "Finding the rows"); none or two is `CHECKED_FROM_UNKNOWN`, a batch question ("which document is *Ops plan (changed)* a change of?"). A Ready row whose checked row still waits is skipped and named under Needs you. A Ready checked row edited less than 2 minutes before the run is `TOO_FRESH`. A capture or voice note with subjects and ids (escaped or not, selection.md) is read like a selected meeting (references/selection.md); a New row is unconfirmed and never taken, and you never set a row to Ready. Oldest first, each with its pre-check blockers (brain-ingest references/sources.md, "capture"). A Ready row with a Brain ID is a **re-read**, as for meetings. A row with Project or Area set needs no project question. A row's **Only keep** and **Document asked** come with it; an empty Only keep is never asked about (decision 0049). A Ready row with Document asked and Only keep filled is not ingested: its files' parts become checked rows (step 1.6). A capture that repeats a source the brain already has: default skip, naming that source and linking its row (sources.md, "Pre-check"). **An empty capture** (no text, no file, and a blank or default Name such as "Untitled"; a row with a real Name is a one-line capture; not a row with Document asked or Only keep set) is no input: nothing is asked about it, nothing is written for it in the brain, it doesn't count in the budget, and it is set Done when the run publishes (brain-ingest references/sources.md, "capture"; unattended.md).

   **Ask rows** *(Reports)* (Kind = Ask, Brain Status New or Ready) are requests for a report, not captures: never ingest one; note its question (the Name) and its Project or Area for the report ("Run", step 6).
   **Attachments** on the rows taken in and the Ready meetings: list each file (sources.md, "Attachments"), all selected by default. On a row with Document asked ticked, each file becomes a Document (step 1.6).

## Step 1.5: Captures from Claude Desktop

5. **Attended only.** When `captures.waiting` in `brain status` is above 0, read them and show them in the batch, with the question of brain-ingest references/desktop.md step 2 (default: later). Each yes is an input of its own: in Run step 3, after the run's other inputs, with desktop.md step 3. A no moves the file there too. `null` goes under Check: "Couldn't read your captures from Claude Desktop". An unattended run neither reads, moves nor names one.

## Step 1.6: Documents asked for

6. **Documents asked for** *(Documents)*. From `plan.json`, each `document_requests` item (a row already taken in whose Document asked box is ticked), plus the Ready rows of step 4 with Document asked ticked and the drop-folder files the user may keep. An item with `existing` is already done: the run only clears its box. An item, row or file with **Only keep** filled writes a **checked row** of its part for the user to check, and takes nothing in (brain-ingest references/checked.md). *(Tasks)* Each `task_documents` item is a task to keep as a document (brain-ingest references/task-document.md). None of these asks a question; name them in the batch's opening line ("I'll also keep 2 documents and 1 task, and write 1 changed version for you to check"). Promote to document is asked in the session (brain-ingest, "Promote to document"), never read from Notion.

## Step 1.7: Linked repos, their task rollups, and the Factories

7. **Linked repos.** For each entry of `repos` in `brain status`: `brain repo changes <name>` (sources.md, "Linked repos"). A repo with `found: false` is named on the Needs you line. More than 10 files: they go in the batch as a list, default all.
**Their task rollups** (Factories off). For each found repo, `brain repo show <name>`: when its `kit` has `tasks.mode` `tracked-in-repo`, build its rollup now with the brain-repos skill, "The rollup (tracked-in-repo)", step 1 (`brain repo tasks <name>`, with the issues fetched for GitHub or GitLab), whether or not it has changed files, and keep `toggle` for the publish (step 4.1.1b). It writes nothing and asks nothing. A refusal or a failed fetch writes no rollup and keeps the old one: say why under Check.
**The Factories** *(Factories)*. `brain factory list`, then for each one that isn't archived (connected, paused or not connected at all) brain-workflow's references/overview.md, step 1: `brain factory read`, with the issues fetched for GitHub or GitLab. Keep the ones with `changed: true` for step 4.1.7: they are waiting work, and need no question. A folder that isn't on this machine, or issues that can't be fetched: no overview, the old one stays, named under Check with the reason. No tasks are read here, no status is set and no claim released.

## Step 1.8: Reports

8. **Reports** *(Reports)*. From `plan.json`: each `refresh_requests` item, and each `report_fixes` item with the proposals its text would become (brain-query, "What to fix on a report"), written down as what the run would propose. Also each report whose last `fixes` entry lists only proposals now applied, rejected or closed, and that wasn't refreshed since: it is due a refresh.

## Step 1.9: Accepted wording

9. **Accepted wording** *(Documents, Reports)*. From `plan.json`: each `accepted_wording` item (text the user accepted, to be imported exactly: brain-sync "Accepted wording", step 4 shows its diff), each `wording_waiting` row (named under Needs you with its reason in plain words) and each `NO_BASELINE` row, accepted (`wording_waiting`) or not (`wording_held`), as a question (brain-sync "Accepted wording" step 8: an accepted one may adopt Notion's text; an unaccepted one is told to click Accept first; adopting Git is a paste by the user). A `refresh_requests` item marked `wording_blocked` does not run: name it ("Acme report: resolve the text in Notion first"); its Refresh asked box stays ticked.

## Step 1.10: The backlog

10. **The backlog.** `brain proposal backlog --dry-run`: the waiting notes the run will list once for notes from before 0.4.0, one per source. They need no question now; they join the decisions waiting ("2 older sources' notes to look at, later").

## Step 1.11: The decisions waiting

11. **The decisions waiting.** `brain proposal list --waiting`: count `waiting` and `held`. They are asked after the run (step 4.7), not in the batch; name the count in the batch's opening line ("4 decisions wait: I'll ask them at the end").

## Step 1.14: What the user marked elsewhere

14. **Connected Notion databases** (decision 0134), attended or not. For each database of `brain.json` in source mode: `brain switch check database:<name>`, list its marked rows through the Notion MCP with their mapped properties only, and `brain pull plan`, as brain-ingest references/pull.md says. Each planned row is an input: its `body` goes to `note new` as given. Nothing is written back and the mark stays ticked. A database whose switch is off is neither read nor named. A refused rule or an outdated mapping reads nothing and goes under Needs you. Each plan is recorded once in the run, after its last row or at once when it is refused, never in this pass: `brain pull record database:<name>`, then commit the paths it wrote, `brain.json` included (pull.md).
**What the user tagged in an app** (Gmail, Drive, Slack, Teams, Google Calendar), attended only: for each app whose rule in `_connected/<app>.json` says `"when": "catch-up"` and whose switch is on, the same file says how. An app that isn't connected in this session is named once under Check, and the rest goes on. An unattended run opens no app and offers no connection.

## Step 1.15: The run's inputs

15. `brain inputs list --snapshot <snapshot.json>`, with `--pull <file>` for each `pull plan` reply of step 1.14 (its `data`, saved) and `--unattended` in an unattended run. Only when step 1.2 tried Notion and got a login error or no answer, `--notion-failed login` or `unreachable` in place of the snapshot; without one for any other reason, neither. Keep `run`: every later `inputs` command takes it.
- `open` is what this run accounts for, oldest first. An input in it that steps 1.3 to 1.7 didn't find is read now.
- What `written`, `busy` and `closed` ask, and the one closed row still Ready, are in brain-ingest references/ledger.md, section 1.

## The batch's opening line (step 2)

The first line is SKILL.md step 2's: "Since last time: 4 scheduled runs, 6 inputs in, 1 skipped, 1 input left out, 3 decisions waiting, 1 failed: Notion login". Then, when `unattended.weekly` in `brain status` isn't null, `This week's review is ready: …` (brain-weekly-review, "The opening line").

**Then what needs the user:** `attention.warnings` in `brain status`, and their answers ("I know", "skip it"), as brain-setup references/backup.md, "The brain's warnings", says: at most 3 lines.

Then the batch, as SKILL.md step 2 says.

## The batch's questions on accepted text and reports (step 2)

- each accepted text to import (*Documents*, *Reports*), as "Login page: import your accepted write-up? (+12 −3 lines; shown below)" with the diff of the whole file under it (default: yes), and each row with no baseline, as "Acme report: Notion's text and the brain's differ; keep which? (default: leave both)";
- *(Reports)* each Ask row, as "Report on <its question> (default: yes)"; each Report row to refresh, and each report What to fix with the proposals it becomes ("Acme launch report: 'Lucía left Acme in June' → Lucía's org: Acme → none, from June");
