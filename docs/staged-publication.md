# Staged publication: the design

For CC-520 ([0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.10), decided in [0146](../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md). Nothing here is built in 0.20.0: 0.22.0's scope review (CC-528) plans the build, with the result of CC-529's trial of a program that reads and writes Notion. A command or file name marked *new* is a working name for that contract.

## 1. The design in short

A run writes in two places. Git can undo what it wrote; Notion can't. So the two are kept apart:

1. **Prepare.** Everything local comes first and is committed: the notes, the proposals, the Briefs. What will be sent is known before the first send.
2. **Note it, then send it.** Before each group of Notion writes, the program notes on this computer what is about to be written and where. The agent makes the writes. The program notes how each ended.
3. **Look before trying again.** A write whose end is unknown (no reply, a crash) is never repeated blind. Notion is read first. If the write is there, it is recorded. If it is not, it is sent again. If nobody can tell, it waits for you.

A session, when you say "catch up", follows the same steps as a scheduled run ([0146](../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) §4).

Most of this exists. The pull of 0.20.0 (CC-509) already finds most pages a lost run created, and the comparison of three values already settles most property writes. The design adds one small local file, and closes the cases those two can't see.

## 2. What happens today

| A run stops, or gets no reply, … | Today, with 0.20.0's contracts | Right? |
|---|---|---|
| after creating the page of a person, org, area, goal, project, domain, Document or source row, before recording it | the next pull finds the page by its Brain ID and links it (`updates` sets `notion`; `LINK_WAITING` until applied). A source's Inbox row is also looked up by its Brain ID just before it is created (brain-ingest references/notion.md) | yes, no second page |
| … and the page was a Document with a body | the page is linked, but it has no text baseline, so the body is held (row 9 of cli §5.14.7) and you are asked to accept a page nobody edited | no: a question caused by the machinery |
| after changing a property, before recording it | the next pull finds Notion and the brain equal, and records it | yes |
| … and the brain's value changed again before that pull | both differ from the baseline, so the brain's own write is read as your edit | no: a false question |
| after creating a report's page or the week's row | neither is linked by the pull (a Report row is read only when it asks for something; a Weekly row never is) | no: a second page |
| after creating a Meetings row from a transcript file, before its log line | the file makes a row again | no: a second meeting |
| after creating a task, before recording it | capture-and-review §6.3 names this limit: it can be created again | no: a second task |
| after publishing a meeting or a row, before creating its tasks (pages go first) | it is Done, so no later run reads it. 0.20.0's rule for #624 doesn't reach it: that rule acts at an input's first publish, and this one is past it | **no: no later run makes the tasks** |
| after committing an input's notes, before publishing it | it is still Ready. With subjects and ids (a selected input), it is read again and each item with no recorded task gets one: the run ledger keeps it closed, and the skill still sends it through selection.md §6 (brain-ingest references/ledger.md). Any other meeting, row or file is found already in, and the list of its tasks went with the session. From 0.20.0, when its first publish comes and it has no `tasks`, the run makes them again from what is kept: a meeting's own lines of its Action items, or your to-dos read again from the source's text, by the rules of its ingest (brain-catch-up references/publish.md step 4.1.2, "Tasks an earlier run didn't make") | yes, from a second reading of the text, not from the first run's list |
| halfway through appending minutes to a meeting | nothing is logged, and you are asked to delete the part | partly: the next run has no record of it |

The second of the two task cases needs no crash. A scheduled run with `settings.publish: ask`, the default, commits its inputs and leaves the publication to your next session. Until 0.20.0 that session published the pages and no rule handed it the first run's task list. Both task cases are issue [#624](https://github.com/superuser-pal/ultimate-brain/issues/624), found by reading the rules, not in a run. 0.20.0 ships a stopgap for the second (CC-551): the session that first publishes such a meeting or source makes its tasks from its Action items or its text, as the row above says. Left to this design, in 0.22.0: a meeting or row published before its tasks were made (the row before), and tasks made from the first run's own list rather than from a second reading. It keeps that list on the computer until each task is settled (§3.1).

A timeout that Notion finished is not a rare theory. Notion documents it: "A write can save its change and still return 503", and "Notion cannot always tell you whether a write was saved, so check the object's current state before you retry it" ([request limits](https://developers.notion.com/reference/request-limits), read 2026-12-10). The test harness met the same family and its guard has followed this design's rule since CC-470: a call that may create twice is sent again only when Notion provably didn't take it, or after looking and finding nothing.

## 3. The design

### 3.1 Prepare

The local part of a run stays as it is: each input is written, checked and committed on its own, and the run ledger (CC-512) accounts for it. Two rules are added.

- **A send comes from something kept, never from the agent's memory or a temporary file.** For a page, that is the note in Git: `sync render` finds it again on any later run, because what the brain would publish still differs from what it last published. For a Meetings row it is the file still in the drop folder; for minutes, the transcript still on the page; for a ticked box, the box; for a change you approved, its proposal.
- **Tasks are the one exception, so they are kept.** Which to-dos become tasks is the agent's reading, held only in the session, and a to-do's text is not always in Git (a quick follow-up's never may be, capture-and-review §6.3). Before an input's commit, the input of its `sync tasks` call is saved in the send list (§3.2), and it is removed when the task is settled. It is rendered again when it is sent, so an item you excluded meanwhile is refused as today. If the run dies before the commit, the next run takes the input in again and replaces the saved items: they count only once their source is committed. Any later publication on this computer sends them, so a scheduled run with `publish: ask` leaves them for your next session.

### 3.2 The send list

One local file, `_runs/sends.json` (*new*), gitignored like the rest of `_runs/`. An entry exists from just before a write until its end is known, so on a good day the file is empty at the end of every run.

```json
{ "version": 1,
  "sends": [ { "key": "page/per-3h8w2n6c", "does": "create", "database": "people", "page": null,
               "state": "sending", "at": "2026-12-10T06:48:10Z", "run": "run-7k2m9q4x", "runs_failed": 0,
               "sent": { "Name": "sha256:…", "Role": "sha256:…" } },
             { "key": "task/src-4m9q2x7c/2", "does": "create", "database": "tasks", "page": null,
               "state": "ready", "at": null, "run": null, "runs_failed": 0,
               "item": { "title": "Send Ana the deck", "projects": ["prj-9x4t1b7e"] } } ] }
```

- **`key`** names the thing, not the attempt: the note, the source and the number of its task, the file's hash, the proposal. The same write has the same key in every run, so a key is in the list once.
- **`does`** is `create`, `set` (properties), `replace` (a body, or the inside of a brain-owned toggle) or `append` (minutes on your meeting page).
- **`state`** is `ready` (tasks only: kept, not tried), `sending` (tried, its end not recorded) or `unsure` (looked for, and nobody can tell). There is no "done": a settled entry is removed, and its page id is where it belongs already, in the note.
- **`sent`** holds a hash per property, never a value. `item` is the only text in the file, for the reason in §3.1.

**Why not one of the two records 0.20.0 already adds.** The run ledger (`_runs/inputs.json`) lists what came in: it belongs to one run, keeps 30, is closed by effects in the brain and never holds text. Many sends have no input (a Brief, a task's Area, the week's row). The pull record (`_runs/sync.json`) is replaced by every pull, and a damaged one is thrown away; an open send must outlive both. Putting sends in either would change what it promises. So the ledger says what a run took in, the send list says what is still in the air, and neither repeats the other.

### 3.3 Send

The agent makes the calls, as 0015 says. The program hands out the work in groups:

1. **Take a group** (`brain sync send`, *new*): up to 10 writes that don't depend on each other, the limit the skill has today. Giving them out marks them `sending`, in the same command, so no write can start unnoted.
2. **Look at what changed since the pull** (§3.5), and make the writes.
3. **Record the group** (`brain sync record`, as today, now after each group and not once at the end). Each write has one of three ends:

| End | When | Then |
|---|---|---|
| **Done** | Notion replied with the page; or its error says the change was saved and gives the new page's id (`committed_resource_id`), and reading that id finds it | recorded, and the entry removed |
| **Refused** | Notion provably didn't take it: too many requests (429), overloaded (529), a connection that was never made, or an error in the request itself | a busy reply or a missed connection may be sent again in the run, after the wait Notion asks for. A request error is named and not repeated in the run |
| **Unknown** | anything else: no reply, a lost connection, any other server error | the entry stays `sending`, to be settled (§3.4) |

A crash therefore leaves at most one group in doubt, and the list names each write in it. Today it can leave everything written since the last `sync record`.

### 3.4 Settle by reading

Every entry left `sending` is settled before anything new is sent, at the start of the next run's publication. An entry younger than 10 minutes may belong to another live session and is left alone (the rule of connected-workflows §10.2).

| The write | Read | It is there | It isn't | Can't tell |
|---|---|---|---|---|
| Create a page the pull covers (people, orgs, areas, goals, projects, domains, Documents, source rows) | nothing more: the pull itself, by Brain ID | linked by `sync apply`, as today | sent again | — |
| Create a report, the week's row, a Factory | one query of its database by Brain ID, as Factories do today | linked | sent again | — |
| Create a task or a Meetings row, which have no id of their own | the rows created in that database from the minute of the send until 10 minutes later | one with the same link back and title (a task), or the same Name and Date (a meeting): recorded | no unknown row was created in those minutes: sent again | a row was created then but reads differently, such as a task you renamed: `unsure`, asked in the next session; nothing is made until you answer ([0146](../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) §2) |
| Set properties | nothing more: the pull. A value whose hash is in `sent` is the brain's own write, not your edit | recorded | sent again if the brain still wants it | a third value: you changed it, and it is asked as any conflict |
| Replace a body or a toggle's inside | the page, as the guard of 0062 does | written whole again: a replace has the same end however often it runs. A page created by this entry and not edited after it isn't asked about | the same | edited since: held, and asked as today |
| Append minutes | the page | all there: logged. None there: written | — | part of them: never completed or repeated by the brain. Named once, with what to delete |
| The run's own Catch-up row | nothing | — | never sent later: the next run has its own report, and the log line holds this one | — |

A page found in Notion's trash counts as there: it is linked, and the rules for a page in the trash take over. You deleted it, so it isn't made again.

**A send that keeps failing** follows the rule Factories have (connected-workflows §10.3): after three runs it stops being tried, and the session asks "retry or drop?". Nothing is dropped silently.

### 3.5 A person's edit during the run

The pull protects an edit made before it. A publication may come up to 3 hours after its pull, and an edit made in between is overwritten today.

Before each group, the skill asks each database in that group for the rows edited since the pull. It is one short query per database, usually with an empty reply. The program compares them: a page where a property about to be sent no longer holds the value last published is **held whole**, as an unattended run already holds a conflicted row. An edit to a field the brain doesn't write, such as a project's Status, holds nothing. The next pull reads the edit and treats it by today's rules.

This makes the window about as long as one group takes to write. It doesn't close it: Notion has no "write only if unchanged" for a page. That is the limit 0062 accepted for page text.

### 3.6 The order of effects for one input

1. its tasks saved in the send list;
2. its notes and proposals committed;
3. its pages sent and recorded, then its tasks, which link to them;
4. its drop-folder file moved to `processed/`.

Each step needs the one before it, so wherever a run stops, what is done is true and what is missing can be found.

## 4. The five cases

### Case 1: a timeout after a page was created

*07:48. The catch-up creates Lucía's page in People. Notion makes it, but the reply never comes.*

- **This run.** The entry `page/per-3h8w2n6c` was noted before the call and stays `sending`. The run doesn't create the page again. It goes on with the other writes; a project that links to Lucía is written without that link, as for any page not there yet. The report says "1 page to check at the next run".
- **The next run.** Its pull reads People and finds a row with Lucía's Brain ID. `sync apply` links it, the entry is removed, and the project's link is sent.
- **Why there is no second page.** A create is sent only for a note with no page, after a pull made later than the last attempt. Had the page not been there, that same pull would have said so, and only then is it created.
- **The same with a task.** "Send Ana the deck" was created and the reply lost. The next run asks Tasks for the rows created between 07:48 and 07:58, finds one linked to that meeting with that title, and records it. If you had renamed it, the next session asks you whether that task is the one it made, and nothing is made until you answer ([0146](../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) §2).

### Case 2: a crash between two writes of one input

*The Acme meeting gave five notes and three tasks. The notes are committed and published, two tasks are created, and the computer shuts down.*

- **This run.** It ends there. The scheduler records it as `died` when it next looks (cli §5.21.3).
- **What is on disk.** The notes in Git, the meeting closed in the ledger as taken in, and in the send list the three tasks: one group, all `sending`, since the crash came before it was recorded.
- **The next run.** The ledger doesn't take the meeting in again. The three tasks are settled first: two are found in Tasks and recorded; the third isn't there, so it is sent.
- **Had the crash come before the first task,** the three would be `ready`, and all three would be sent. Today no later run would make them: the meeting's page was already published, so it is Done and isn't read again (§2).
- **Why nothing is duplicated.** The meeting is taken in once (its source is in the brain), and each task has one key, looked up before it is sent again.

### Case 3: a person's edit during the run

*The pull is at 07:31. At 07:40 you change Acme's Summary in Notion on your phone. At 07:52 the run is about to send a new Summary for Acme, from this morning's meeting.*

- **This run.** The look before the group finds Acme's row edited since 07:31, with a Summary that isn't the one the brain last published. Acme's page is held; the other nine are written. The report says "Acme: you edited it while I was working, so I left it".
- **The next run.** Its pull sees your Summary, the old baseline and the brain's new text: both changed. It leaves the row and asks you in the next session, as for any such conflict.
- **Why nothing is duplicated or lost.** Nothing was sent, so there is nothing to undo. The brain's version is in Git, yours is in Notion, and neither replaces the other until you say.

### Case 4: a run started on a dirty tree

*Last night you changed two notes in your editor and didn't commit them. The catch-up starts at 07:30.*

Two kinds of uncommitted files look alike, and are told apart first:

- **What a stopped run left.** The ledger names it: an input `written` and not closed. The run finishes that input from what is there and commits it. Nothing is written twice (cli §5.50.3).
- **Yours: everything else.** Today parts of the run fail on them (`DIRTY_TREE`, when it takes in a meeting with a selection), and the rest goes on around them.

**What this run does with yours** ([0146](../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) §1): it first saves them in a commit of their own, then runs as usual. If they can't be saved safely, it does nothing and names the files. "Your changes, saved before the catch-up" is a working wording for the commit, and a broken note, a password in the text or a half-finished merge are examples of what isn't safe: the build's contract fixes both.

- **The next run** starts on a clean tree. If you haven't fixed the files, it says the same again, and the inputs still wait where they were.
- **Why nothing is duplicated.** Nothing is sent from a file that isn't committed, so every page sent can be traced to a commit, and the next run compares against the same text.

### Case 5: Notion unreachable halfway

*Forty pages to send. After two groups the connection drops in the middle of the third.*

- **This run.** Twenty pages are recorded. The ten of the third group have no reply. The run reads Notion once; that fails too, so it stops sending. It doesn't work through the other ten pages. It finishes what is local: the log line with "Notion unreachable", the commit, the push. It makes no Catch-up row, as cli §6.1 says for a failed read.
- **What is on disk.** Ten entries `sending`. The last ten pages have no entry, because they were never tried; Git still knows they are due.
- **The next run.** It pulls first. If Notion is still away, it sends nothing. If it is back, the ten are settled by that pull, and then everything still due is sent in one publication.
- **Why nothing is duplicated.** The first twenty have their page and their baseline. The next ten are looked up. The last ten were never sent.
- **When the next run comes** ([0146](../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) §3): the run is tried once more about an hour later, then waits for the next scheduled run. The same holds for a run that ran out of time or was cut off by the computer shutting down. It doesn't cover a run that needs you, such as an expired sign-in: that one keeps today's behaviour, every Notion write skipped, `Notion login` in the log line, and the next session opening with it (spec/cli.md §6.1, "A failed Notion read").

## 5. Two effects outside Git and Notion

**A moved drop-folder file.** The move is last and depends on the commit, so a file in `processed/` is always in the brain.
- *The run stops before the move:* the file is still in the queue. The next run finds its hash in the brain, takes nothing in and moves it.
- *You move or delete the file during the run:* the move finds nothing and is skipped. The text is already in the brain. If the file hadn't been taken in yet, the ledger closes it as `gone`.
- *The file became a Meetings row and the reply was lost:* it stays in the queue until its entry is settled, then moves.
- A move is never undone. The file is in one folder or the other, and both are safe to run again.

**A snapshot written outside Git.** The weekly review writes what it read from Notion to `~/.ultimate-brain/weekly/`, and a pull keeps its replies and its plan in a temporary folder. These are copies of what was read, not results.
- Nothing is sent from them in a later run. A run that starts again reads Notion again and overwrites them.
- A plan stopped halfway resumes while its file is there (CC-509). If the file is gone, a new pull gives a new plan, and what was applied is found applied.
- So they need no undo, and losing them loses nothing.

## 6. What is reused, and what is new

| Reused as it is | For |
|---|---|
| `sync record`, and that it needs no pull | closing a send; a late record is never refused |
| The read-back of a body after it is written (0054) | the baseline of a page's text |
| The publish baselines (`notion_published`) and the three-value comparison | settling property writes, and telling your edit from the brain's |
| The pull before publication, `LINK_WAITING` and `PULL_REQUIRED` (CC-509) | finding the pages a lost run created |
| The run ledger (CC-512) | an input taken in once, and finished when half written |
| `expect` and `value` on an approved change (assistant.md §6.4) | a change you approved: read, compared, written once. Already this design |
| Mark, look up by Brain ID, three runs, "retry or drop?" (connected-workflows §10) | the states and the limits, which Factories use today |

**New:** the file `_runs/sends.json`; the command that gives out a group and marks it; `sync record` after each group; the short query before a group; the saved task items. No database, property, setting or everyday tool. macOS and Windows, Claude Code and Codex: the same commands and file.

## 7. What it costs

**With the agent sending (0015 as it is).** An example: a catch-up that writes 40 pages and 3 tasks, in five groups.

| | Today | With this design |
|---|---|---|
| Notion writes | 43, and the read-backs | the same |
| Program calls to render and record | about 4 | about 12: one to take and one to record each group, and the renders |
| Extra Notion queries on a good run | — | about 5 to 10, one per database in each group, most with an empty reply |
| Extra after a lost reply | — | one query for tasks or meetings; none for pages the pull covers |

These are counted from the steps, not measured. CC-529 measures today's path, and its figures replace them. What stays weak is that the agent has to follow the steps: the program can refuse to hand out a second group while one is open, but it can't see a Notion write made without it. It stops a mistake, as 0142 §3.5 says of its own rule, and is no security boundary.

**If CC-529's decision lets the program write properties.** The rules and the file stay, because a program can also be killed between sending and recording. What gets simpler:
- taking, sending and recording a group become one command, with no step an agent can leave out;
- the look before a write is done page by page, right before each one, and costs the model nothing;
- an unknown end is settled in code, with Notion's own error details (`committed_resource_id`), which an agent's tool may not pass on;
- groups of 10 are no longer needed: each write is recorded as it ends.

Page bodies and minutes stay with the agent in both outcomes (0144 §7), so the list then has two writers and one set of rules.

## 8. What was rejected

- **A temporary branch, merged only if the run went well** (0142 §3.10). It undoes only what Git holds. A Notion page stays created, a moved file stays moved and a snapshot outside Git stays written, while the branch that knew about them is thrown away: the next run would then create the page again. It would also keep the run off the working branch, where an unattended run stops at once (0086 §2), and leave two versions of your brain to merge when you work during a run.
- **Undoing Notion writes after a failure.** Moving pages to the trash is another write that can fail, and it could take your own edits with it.
- **A send id stored in Notion,** in a new property or inside a task's Brain ID. It would make every lookup exact, but every space would need a migration, and a Tasks database of your own may have no such property. The minute a row was created is enough to find it, or to know that we can't tell.
- **An idempotency key,** which would let Notion itself refuse a repeated create. Notion documents that header for its analytics reports only, not for pages. If it comes to pages, it replaces most of §3.4.
- **Committing the send list to Git.** It would share it between computers, and put to-do text in Git that may not go there.

## 9. Limits

- An edit made in the moments between the look and the write can still be overwritten (§3.5). Notion's edit times are rounded to the minute, so the program compares values, not times.
- Deleting text doesn't move a page's edit time (0062). A body is therefore checked by its text, as today.
- The list is this computer's. Another computer finds pages by Brain ID; it doesn't know of tasks waiting here, and doesn't make them.
- If `_runs/` is deleted, pages are still found by the next pull. The list of tasks not sent yet is lost, as it is today with the session (§2).
- Whether a Notion query lists a page created seconds before is not documented. That is why a missing page is looked for again by a later run before it is made.

## 10. The author's answers

The author answered on 2026-12-10, each time the recommended option. They are recorded in [0146](../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md), with the examples they were asked with.

1. **Your unsaved changes when a scheduled run starts:** saved first, in a commit of their own, then the run goes on. If they can't be saved safely, the run does nothing and names the files (case 4).
2. **When the brain can't tell whether a task arrived:** it asks in the next session whether that task is the one it made, and makes nothing until then (§3.4, case 1).
3. **When Notion fails halfway through a scheduled run,** or a run ran out of time or was cut off: one more try about an hour later, then the next run. Not for a run that needs you, such as an expired sign-in, which keeps today's behaviour (case 5).
4. **Sessions too:** a session follows the same steps as a scheduled run (§1).

## 11. For the build

- **The contract** goes beside `sync render` and `sync record` in `spec/cli/`, with the order of §3.6 in cli §6. It amends what it replaces: "No dedupe here" (§5.14.5), "a run that stops" (capture-and-review §6.3), "don't retry a failed MCP write" in brain-sync, and the write-list check, which must not count a file you changed before the run as the run's own. It also holds the commit that saves your changes at the run's start, and `run-due`'s one retry about an hour later ([0146](../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) §1, §3).
- **CC-529 should also note:** whether the agent's Notion tools pass on an error's details; how soon a created page shows in a query; whether a lookup can see the trash; how often a write gets no reply.
- **Tests:** the five cases and §5's two, each with a made-up Notion that does the write and drops the reply, as `tests/guard.test.mjs` has; one end-to-end scenario that stops a catch-up between two tasks and runs it again.
