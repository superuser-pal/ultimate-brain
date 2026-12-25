# Changelog

One line per task, under the release that ships it (decision 0038). From 0.4.0 on, `scripts/release.mjs` writes each section from the tasks' `**Changelog:**` lines in build/TASKS.md (decision 0039); don't edit those sections by hand. 0.3.x lines are hand-written.

## 0.23.0 — 2026-12-25

- CC-623 (#744): development only: what a finished task taught you, offered at catch-up, joins 0.23.0.
- CC-534 (#799): development only: 0.23.0, the features moved out of 0.20.0 and the learning loop, is put in order after its scope review.
- CC-664 (#800): development only: specify how the product builds its operational skills and publishes the standalone copy.
- CC-642 (#811, #812): development only: the brain's skills are written in this repository's `brain/`, and each product release publishes the standalone copy to the public skills repository; nothing changes in a brain.
- CC-378 (#801): development only: the contracts for a report's stale label, reports about a person or an organisation, facts kept apart from conclusions and recommendations, and the weekly row's loose ends, slipping goal and expectations.
- CC-380 (#813): A report says when a decision or fact it cites has changed, a report can be about a person or an organisation, and the weekly row lists loose ends, one slipping goal and the expectations due this week.
- CC-666 (#820): Your agent can split a long note you approve, mark a checked draft, find repos on your disk the brain doesn't know, and see whether a report is out of date through the local server.
- CC-667 (#821): development only: the reference brain's stale reports are labelled stale by the CLI.
- CC-415 (#802): development only: the checks and the contract for the factory starter of `brain repo new`.
- CC-416 (#805): `brain repo new --starter factory` starts a repo where agents build, with a task file that says what each task produces, how it is accepted and where work stopped.
- CC-417 (#824): When you start a repo with your agent, it offers the factory starter for a repo where agents build.
- CC-473 (#827): In a session in your brain, what you ask for goes where it belongs in Notion: a to-do to Tasks, an idea to the Inbox, a plan you save to Documents, and the agent offers once to place what you settle.
- CC-474 (#828): Set a task's Agent to Brain, or use the For the brain template, and your next session in the brain lists it, agrees the how with you and takes it to Done.
- CC-624 (#830): Catch-up offers to keep what you wrote on the tasks you finished, and why you dropped the ones you won't do, in one question.
- CC-475 (#831): A session in a connected folder or a Factory puts what you ask for where it belongs in Notion, as a session in your brain does.
- CC-500 (#840): development only: the rules block's Write path and Product files sections are tried in a file the writing skills load, with the block kept whole until a scenario shows it is safe.
- CC-544 (#815): The weekly row shows how many memories are ready for review, and your agent explains why and asks before retiring any.
- CC-485 (#807): development only: from 0.23.0, a release's later candidates rerun the end-to-end scenarios without a model, those their fixes touch and those that failed, and the release's record names the candidate each scenario passed on.
- CC-519 (#810): development only: the release script reads the end-to-end run's result for the candidate's package and stops when it is missing or failed.
- CC-593 (#806): development only: the functional test interrupts publication in Claude Code and Codex, in a session with you and in one told nobody is there to answer, and checks that nothing is lost or made twice.
- CC-594 (#809): development only: a test follows a new user from installation to a first saved note and a first answer on macOS and Windows, stopping and resuming on the way.
- CC-595 (#816): development only: each supported app is tested from the first pull through a change, a removal and a recovery in Claude Code and Codex.
- CC-596 (#818): The guide explains how to withdraw something from your brain everywhere it went, and how to bring your brain back on another computer without making anything twice.
- CC-597 (#843): development only: the release handoff says what is delivered and, separately, what evidence shows it works.
- CC-600 (#829): Say "schedule my brain", answer one question in plain words, follow one guided step and see that it works before you leave.
- CC-653 (#792): development only: narrow 0.23.0 and move four features to the post-beta backlog.
- CC-658 (#798): development only: from 0.23.0 Codex builds every task on a `codex/` branch, its PRs merge once CI and their own ticked boxes are green with no second agent's pass, and Claude Code reviews and tests the release's work at its end (decision 0171).
- CC-657 (#797): development only: the 0.22.0 section moves to the build history, and the results of its runs are kept in the repository so later releases can be compared with it.
- CC-659 (#839): Development only: lower the runner’s code comment count and keep the reasons with the acceptance evidence they explain.
- CC-660 (#825): Scheduled catch-up, weekly review and resumed runs use the CLI to check what the brain did.
- CC-661 (#817): Development only: distinguish guarded Notion publication from direct access, distinguish shell options from a file read, and check the waiting count against the reflect log.
- CC-662 (#826): The agent gives you readable text when a connected Notion page uses a toggle or other Notion-specific Markdown.
- CC-663 (#804): The rollback guide shows how to safely return to 0.21.0 after saving Notion settings that version cannot read.
- CC-665 (#803): development only: Claude Code builds the rest of 0.23.0 on `claude/` branches with a `pr-reviewer` pass on each PR, and the end review covers only the four PRs Codex built (decision 0173).
- CC-668 (#814): development only: the daily skills-integration check and its issue are retired now that the skills are written in this repository, and CC-565 moves to 0.24.0.
- CC-669 (#822): You can tell your brain to forget an email, file, message, event or row it pulled from an app, or everything it pulled from one app: it leaves answers, reports and packs, and the next pull doesn't bring it back.
- CC-670 (#819): The macOS CI job runs on GitHub's Intel macOS runners while the arm64 ones keep dropping queued jobs.
- CC-671 (#823): development only: the retired skills-integration script, its schema, its examples and its test helpers are deleted, and `task.mjs start` no longer prints a skills-integration line.
- CC-672 (#832): Development only: the tests hide the machine's Git identity as decision 0147 says, CI and the pre-push hook typecheck first, a `builder` sub-agent holds the builder's rules, and `merge-ready` reads the reviews again when GitHub fails.
- CC-675 (#833): Development only: a PR whose tests passed is no longer held back by a duplicate CI run that GitHub cancelled.
- CC-673 (#835): Development only: scenarios, task statuses, command lists and the skills copy no longer make parallel changes conflict, and a commit that changes only the task list doesn't run a passed suite again.
- CC-676 (#841): Development only: a PR's tests finish sooner, in parallel parts on Linux and Windows, and macOS runs on `main` and on the PRs that need it, with every test still run.
- CC-677 (#837): Your agent now knows how to review your memories with you, audit your knowledge, take a pulled email or file out of your brain, track something you expect to happen, and report on a person or an organisation.
- CC-678 (#836): When a source says until when a fact holds ("the price is good until 31 March"), the brain keeps that day, and the weekly row names the facts that expire in the next seven days.
- CC-679 (#838): Taking an email or a file out of your brain now asks only about the notes built on it, once each, and accepting the answers works even when you had left something else out before.
- CC-681 (#842): The Refresh report button now works on a report about a person or an organisation: the proposed text keeps that report's own headings, so your brain takes it in after Accept.
- CC-682 (#844): development only: the release check covers the live checks that no scenario ran: the withdrawal and restore drills, the twelve gateway questions as final answers, the first reply's time, and the two questions around taking an email out; the guided scheduling check now fails on a refused install.
- CC-683 (#845): `brain schedule sign-in` hides the whole token however the terminal draws it and saves nothing that looks cut, a Session Document is no longer told it has no sources, and a weekly question answered "not yet" shows a note you write on it afterwards.
- CC-684 (#846): development only: the tests of the drills and of guided scheduling bring macOS into a PR that changes them.
- CC-685 (#847): A scheduled catch-up in Claude Code with no saved Notion token no longer gives up on a large database: it asks for only the properties it needs, and in smaller pages when a reply is too large.
- CC-686 (#849): This version was tested live in Claude Code only: its live test ran no session in Codex, so treat Codex as untried here; a release's live test is now one short list of sessions and takes at most two hours.
- CC-687 (#848): A scheduled weekly review with no saved Notion token reads a large Notion space in small pages, says "unreachable" only when Notion didn't answer, and going back to 0.22.0 or earlier names every setting to remove first.
- CC-713 (#850): A scheduled weekly review of a large Notion space goes on to its report: it no longer stops early because of what it has spent, nor copies Notion replies it doesn't need, and its spending cap is now 6 USD a run (16 on Opus) unless your brain already holds an amount.

Skills: ultimate-brain-skills 1.19.0 (sha256-ccf7f7f7950e57c3717d8fdc8f98ff04ff72336bc707a6bc0b1cb16f35fad910)

## 0.23.0-rc.3 — 2026-12-25


Skills: ultimate-brain-skills 1.19.0-rc.3 (sha256-ccf7f7f7950e57c3717d8fdc8f98ff04ff72336bc707a6bc0b1cb16f35fad910)

## 0.23.0-rc.2 — 2026-12-24


Skills: ultimate-brain-skills 1.19.0-rc.2 (sha256-ecbd31a76f0ce8ee455d8cde2df857117de9c4bf607894fe9292e8c7dcb9a0c3)

## 0.23.0-rc.1 — 2026-12-23


Skills: ultimate-brain-skills 1.19.0-rc.1 (sha256-9b880e5f9f4f4badc0784426d4181eb351e57bf60ba7cc0fb6375c17bceefbb9)

## 0.22.0 — 2026-12-20

- CC-528 (#760): development only: 0.22.0, sync in code and one manifest of the Notion space, is broken into tasks after its scope review.
- CC-529 (#773): development only: a measured trial of a small program that reads and writes Notion, to decide whether the brain's program should ever do it.
- CC-530 (#772): development only: the Notion space's databases, properties and who writes each are described in one file, and the tables kept by hand are generated from it.
- CC-268 (#780): a sync or catch-up reads only the Notion rows changed since the last pull it applied in full, and each database whole at least once a week, so a brain with many rows syncs faster and cheaper.
- CC-270 (#768): a sync reads a Document's or report's Notion text as Markdown, a fraction of the size of its blocks.
- CC-404 (#765): The brain reads your Notion pages the same when Notion moves them to its new Markdown form.
- CC-531 (#784): When a page you deleted in Notion still has its note, or a note is gone and its page remains, a catch-up within the week asks you once what to do, and nothing is deleted or made again without your answer.
- CC-532 (#758): development only: each end-to-end scenario records which instruction files the agent read, and their total may only go down.
- CC-533 (#771): development only: whether the brain's skills stay in their own repository or move into this one is decided, with the count of releases each way.
- CC-347 (#753): `brain sync plan` no longer has `--review-transition` or `--questions-transition`; a brain that still has its Review or Questions database (migration 0027 not run) is told to run 0027 with 0.16.x before upgrading further.
- CC-468 (#763): development only: the eval harnesses carry no comments.
- CC-540 (#754): development only: every skill the brain ships has at least one end-to-end scenario.
- CC-541 (#762): Ask "what did the last run change?" and the brain lists the notes and pages it wrote, the questions it left and what it didn't get to.
- CC-542 (#786): The Brief on an Area's or a Project's page is written once, or the brain says why it can't be, where it was left empty and tried again on every sync.
- CC-650 (#789): The skills that change Notion blocks warn about the update tool's faults, so a rename no longer fails or sends a block to the trash.
- CC-543 (#769): The full text of a PDF kept as a Document reads as paragraphs and tables in Notion, without page markers.
- CC-552 (#778): In Codex, a scheduled catch-up, an ingest nobody answers and a scheduled weekly review finish their work, as they do in Claude Code.
- CC-636 (#756): A scheduled catch-up in Claude Code finishes again, and a scheduled weekly review saves its Notion part: the product saves each Notion reply in the run's own folder as it arrives, so the agent never copies one by hand.
- CC-589 (#764): A scheduled run saves your unsaved changes first, doesn't start when it can't read your brain's state, and checks what it changed even when it fails or runs out of time.
- CC-590 (#766): Two scheduled runs that find the same abandoned lock start the agent once, and neither removes the lock of the run that goes on, on macOS and Windows.
- CC-591 (#759): An Inbox row with only a default title is treated the same when it is marked Ready, taken in and written as a note, whatever spaces its title holds.
- CC-592 (#782): When the brain isn't sure a change to a Notion page arrived, it reads the page before sending anything again and keeps your edits, and a scheduled run that Notion or the computer cut short is tried once more about an hour later.
- CC-628 (#747): development only: 0.22.0 gains the repairs to the databases you keep, and your own changes to your Notion space are placed after 1.0.0.
- CC-629 (#755): You can change the Area, title, purpose or write setting of a database you registered, or take it off the list.
- CC-630 (#767): When your agent can't make a database in Notion, it says so, tells you how to make it, and leaves nothing half-done.
- CC-631 (#783): a Notion database of more than 10,000 rows is read to its last row, past the 10,000 Notion gives one query, or the read says it is incomplete; a test shows that a sync of a space with thousands of rows reads only what changed.
- CC-637 (#752): development only: the 0.21.0 section moves to the build history, and the results of its runs are kept in the repository so later releases can be compared with it.
- CC-638 (#791): The brain's skills follow 0.22.0: they say what the last run changed, correct or remove a database you keep, read Notion's new Markdown form, leave to the program the steps it now checks, and hand Notion's reads and property writes to the program once you've saved your Notion token.
- CC-639 (#788): The guides explain what 0.22.0 changes for you: asking what the last run changed, correcting or removing a database you keep, what happens when a database can't be made, a scheduled catch-up in Claude Code that finishes again, and giving the brain your own Notion token.
- CC-640 (#770): Two brain commands that write the same run record at the same moment no longer lose one of the writes.
- CC-641 (#761): When a document's text names a note kept on your computer only, `brain source check` no longer sends that note's id or path to Notion.
- CC-643 (#774): development only: the memory evaluation's and the reference brain's harnesses carry no comments.
- CC-648 (#776): the brain says where your Notion space differs from the product's design, which writes that holds back, and what in it is yours.
- CC-644 (#775): development only: decision 0169 is accepted, so the brain's program reads Notion and writes its properties with your own token, and 0.22.0's rows for it are planned.
- CC-645 (#779): With your Notion token saved, a catch-up's pull reads every row of your Notion databases itself, faster, with nothing for the agent to copy by hand.
- CC-646 (#781): With your Notion token saved, a catch-up's publish writes the brain's changes to your pages' properties itself, keeps an edit you made in Notion since the pull, and records what each field held before.
- CC-647 (#777): At setup, the owner of your Notion workspace can give the brain its own Notion token, kept in your computer's secure store; anyone else keeps today's setup and is told why.
- CC-652 (#796): development only: the instruction files a run reads are counted against 0.22.0's short check, lower for the main path and the trust scenarios, with a first row for each scenario 0.22.0 adds.
- CC-649 (#785): The tasks a catch-up finds are kept on your computer until each one is in Notion, so a run that stops or doesn't publish no longer loses them, and a task whose arrival is unclear is looked for before it is made again, or asked about when you renamed it.
- CC-651 (#790): The trial's interrupted-save test no longer fails now and then: the two people it adds have fixed ids, so the interruption always falls on the same update.
- CC-654 (#793): The end-to-end run's publish scenarios now prepare their pull against their own guard without blocking it, so the short check's Notion lane runs past them, and the program's pull scenario expects no page wording, as the spec says.
- CC-656 (#795): The end-to-end run's apply, orphan, Notion-check and program-publish scenarios now judge only what the session did, so a product that follows its spec passes them.
- CC-655 (#794): A write Notion took is recorded as written though Notion gives Last Synced back in another form than the brain sent, so the brain's own writes are no longer taken for yours.

Skills: ultimate-brain-skills 1.18.0 (sha256-3a246a9ccbe2d68f8425b7d4860d4878e42559e9533b9a3520ad86a141dd3c4c)

## 0.22.0-rc.3 — 2026-12-19


Skills: ultimate-brain-skills 1.18.0 (sha256-3a246a9ccbe2d68f8425b7d4860d4878e42559e9533b9a3520ad86a141dd3c4c)

## 0.22.0-rc.2 — 2026-12-18


Skills: ultimate-brain-skills 1.18.0 (sha256-3a246a9ccbe2d68f8425b7d4860d4878e42559e9533b9a3520ad86a141dd3c4c)

## 0.22.0-rc.1 — 2026-12-18


Skills: ultimate-brain-skills 1.18.0 (sha256-3a246a9ccbe2d68f8425b7d4860d4878e42559e9533b9a3520ad86a141dd3c4c)

## 0.21.0 — 2026-12-17

- CC-461 (#698): Two messages or database rows with the same text are both kept when the brain pulls them, each with where it came from, and a row set back to an earlier value is brought up to date; pulling from your apps on a schedule waits for a later release.
- CC-462 (#703): You can bring in the events of a Google Calendar you name and the messages of a Teams channel or chat you name, pulled by your agent in a session; Outlook and Excel wait until both agents can filter by what you mark.
- CC-572 (#707): Two Inbox rows you leave unnamed, each with its own file, are both taken in with their files; before, the second row and its file could be skipped as a repeat of the first.
- CC-564 (#700): development only: twelve questions check whether an app without the query skill can find complete, cited evidence.
- CC-453 (#705): development only: the contract for the local server Claude Desktop reads your brain and saves captures through, what it can search, what stops an answer from leaving, and the key layer shown and checked.
- CC-454 (#715): Claude Desktop can read your brain through a local server and save a thought for your next session: what you excluded never reaches it, and a key, an email, a path or a Notion id stops the answer.
- CC-577 (#716): Say "show my key layer" to see what your brain treats as important now and what may be out of date in it, and install the Claude Desktop extension on macOS or Windows, with no other program needed.
- CC-455 (#697): development only: the contract for your own skills kept through upgrades, the surface they rely on, refusals that explain and the named undo.
- CC-456 (#714): Your own version of a skill survives upgrades and shows what changed upstream, an upgrade stops before it overwrites an edit of yours or breaks a skill or factory of yours, and `brain status` names the one command that fixes a version mismatch.
- CC-467 (#725): development only: the maintainers' scripts and the launcher carry no comments, and a task id that a merge leaves in two table rows is refused.
- CC-523 (#710): The files and sheets you put in a Google Drive folder, and the messages of a Slack channel you name, are pulled in a session, as labelled mail is.
- CC-524 (#721): You can mark a note as staying on your computer, and it is kept out of Notion, the local server's answers and context packs.
- CC-525 (#695): development only: what Claude Code and Codex are allowed to do in a brain by the files the template ships, read against the vendors' pages.
- CC-574 (#712): In your brain, Claude Code's file reading refuses the files that hold your sign-ins, such as SSH keys and `.env` files, also when an email or a document asks for them.
- CC-575 (#713): A scheduled run in Claude Code (2.1.314 or later) can't use its file tools to write outside your brain, apart from its own working folders, and refuses any tool you didn't allow.
- CC-526 (#694): development only: CI runs the test suite on macOS beside Ubuntu and Windows.
- CC-527 (#740): Claude Desktop reads your brain through its extension, your own version of a skill survives an upgrade, and the guides explain both.
- CC-576 (#717): A file the brain took in from your drop folder is moved to `processed/` by a brain command, which never moves a file the brain hasn't read or replaces another one, and which also closes what you saved from Claude Desktop.
- CC-537 (#711): The brain counts on your computer how often it gave each memory to your agent, so it can later suggest the ones you no longer need.
- CC-573 (#706): A decision or recommendation taken from a document somebody else wrote now says which document it came from in the Project brief, the Area brain brief and the Decision log, where a decision read as accepted by you.
- CC-538 (#693): development only: AGENTS.md says the releases to 1.0.0 in one table, and the history of how they moved stays in the decisions.
- CC-539 (#696): When Git or a file can't be read, `brain upgrade`, `brain repo`, a Factory's overview, an Area's read and the workflow commands say so, where they took it for an ordinary state.
- CC-563 (#681): development only: the plan measures whether an app can find complete, cited answers before the gateway tools are settled.
- CC-566 (#690): development only: the plan holds three fixes to the release check and the review from the 0.20.0 build.
- CC-567 (#702): development only: the end-to-end run checks that each agent's login answers before it starts, and never passes a session that gave no answer.
- CC-568 (#704): development only: a saved end-to-end run can be judged again after a fix to its checks, with no model session and no call to Notion.
- CC-569 (#701): development only: the reviewer ticks acceptance boxes with a script that can't blank or rewrite the rest of a PR's description.
- CC-570 (#692): development only: the 0.20.0 section moves to the build history, and the results of its short check are kept in the repository so later releases can be compared with it.
- CC-571 (#699): The check of what a scheduled run wrote now sees a file the run moved from a place its job may not write, and, in a brain with no commit before the run, every commit the run made.
- CC-601 (#727): development only: tests no longer fail at random on macOS while Git tidies a folder that a test is copying.
- CC-579 (#724): development only: the twenty findings of the architecture review have tasks and checks from 0.21.0 to the beta.
- CC-580 (#736): development only: a pull request that gives two decisions the same number fails its checks, with both files named.
- CC-581 (#728): After an interrupted write, recovery undoes only what that write left, keeps anything you changed since, and stops with a clear message when it can't read the state.
- CC-582 (#732): When a write fails, the brain says whether your files were put back, names any that weren't and holds conflicting writes until that is settled.
- CC-583 (#739): Making a context pack commits only the files it checked for private content, and asks before replacing one you edited.
- CC-584 (#726): In Claude Code, a labelled email whose protected reader can't start is left for your next session and named, and the rest of your mail still comes in.
- CC-585 (#735): `brain upgrade` changes nothing when it can't tell the state of your Git repository, and still works in a folder that has none.
- CC-586 (#734): The guides and the setup contract now agree with the product on template versions, app switches and what a question writes down.
- CC-587 (#729): development only: every app the brain can pull from has tests for its own edge cases beside the rules all of them share.
- CC-588 (#737): development only: the release hands over corrected descriptions of the setup, scheduling and connector journeys.
- CC-603 (#738): When `brain upgrade`, `brain link` or `brain skills` fails halfway, it says whether your files were put back, names any that weren't and tells you the next step.
- CC-602 (#731): A Google Drive file set back to an earlier text now comes in as a new version, so your brain no longer keeps the value in between as the latest.
- CC-599 (#730): `brain schedule token set` says what to paste before it asks, and refuses what isn't a Claude Code sign-in token, keeping the sign-in you had.
- CC-578 (#722): What you exclude from the brain also leaves the proposals that were already waiting for you, and a task made before its meeting is in Notion waits for that link instead of losing it.
- CC-632 (#748): A scheduled Claude Code run can save Notion's long replies in its own temporary folder, and still nowhere else.
- CC-633 (#749): The end-to-end run no longer fails a session for listing its last commits with their file names, for showing the rule files of your connected apps all at once, or for calling the brain through a short shell function.
- CC-634 (#750): The setup guide says to run `brain upgrade` and `brain skills own` in your own terminal if you turned on Claude Code's sandbox, which protects your brain's `.claude/skills/` folder.
- CC-635 (#751): Known issue: a scheduled catch-up in Claude Code can stop before it takes anything in, because it must copy Notion's short replies into files by hand; nothing is changed or lost, a catch-up you start in a session is not affected, and 0.22.0 fixes it (CC-636).

Skills: ultimate-brain-skills 1.17.0 (sha256-58dc9e706dfc6582e07027f40a1a3d001baf05d524b28f491e1932b7662b434f)

## 0.21.0-rc.2 — 2026-12-17


Skills: ultimate-brain-skills 1.17.0 (sha256-58dc9e706dfc6582e07027f40a1a3d001baf05d524b28f491e1932b7662b434f)

## 0.21.0-rc.1 — 2026-12-16


Skills: ultimate-brain-skills 1.17.0 (sha256-58dc9e706dfc6582e07027f40a1a3d001baf05d524b28f491e1932b7662b434f)

## 0.20.0 — 2026-12-15

- CC-376 (#550): development only: the checks that open 0.20.0 and the answers of its scope review.
- CC-377 (#582): development only: the contracts for a stated rule kept in "My rules", the list of what the brain uses about you, missed scheduled runs, a quieter status, the scheduled jobs in plain words, the status line and the problem report.
- CC-379 (#585): The brain tells you when a scheduled run didn't happen, `brain status` stays quiet about what you turned off or acknowledged, the scheduled jobs are described in plain words, an optional status line names what waits, and "report this problem" builds a report with names, paths and ids removed.
- CC-381 (#645): A rule you state once is kept in "My rules" and followed, "what do you use about me here?" lists it, a missed scheduled run is named, "report this problem" writes a report that is safe to send, mail you label in Gmail is pulled in a session, and an ingested document's facts are kept apart from its author's conclusions and recommendations.
- CC-382 (#648): The guides explain the features of 0.20.0: your rules, what the brain uses about you, missed runs, the status line, the problem report, mail pulled from Gmail, context packs for Claude and ChatGPT, and what a scheduled run checks and reports.
- CC-449 (#645): When an answer rests on a decision whose title the brain withholds, it cites that decision by its type and id, in Codex as in Claude Code.
- CC-420 (#644): A scheduled catch-up counts skipped inputs the same way every run, so the summary that opens your next session doesn't change from one run to the next.
- CC-421 (#645): A scheduled catch-up publishes to Notion in a separate helper session every time, as its skill says.
- CC-422 (#628): Your agent can check your Skills pages against the product's text from the installed package, with no copy of the product's repository.
- CC-460 (#549): development only: `merge-ready` stays red until CI's `test` and `test-windows` jobs have passed on the PR's head commit.
- CC-465 (#559): development only: code carries no comments; a ratchet check holds each file to its remaining count, and src/ is cleared.
- CC-466 (#666): development only: tests/ carries no comments.
- CC-469 (#560): development only: each planned release must lower the comment baseline, and no release may raise a file's count.
- CC-476 (#566): development only: a pull request stacked on another opens as a draft, so it can't be merged into its base branch by mistake.
- CC-409 (#511): development only: decision 0116 sets the product's direction, makes 0.20.0 the access layer and moves Español to 0.21.0.
- CC-450 (#545): development only: decision 0123 adds the access layer, led by connected sources, and the patterns from the Agentic Ops study to 0.20.0, and moves Español to 0.21.0.
- CC-451 (#584): development only: the contract for connected sources: what you tag in your apps is pulled by your agent, by a rule per app, and lands as a capture you agree to.
- CC-452 (#607): The databases and sheets you keep can be registered with `brain database`: each has its Area or Project, what it is for and whether the brain may write to it, and is listed in "Your structure"; in Claude Code, the sub-agent that reads your sources has a reading tool only.
- CC-549 (#618): `brain pull` checks and records what your agent brings in from an app: each item you tagged comes in once, as a capture, a key or token inside it is taken out before it is saved, and a file passed over stays out until it changes.
- CC-548 (#652): development only: the end-to-end scenarios for mail you label in Gmail, the databases you keep and the sub-agent that reads your sources.
- CC-457 (#583): Nothing that reaches outside your computer runs until you switch it on, and a key pasted into an email or a message is stopped before it reaches your brain's history.
- CC-495 (#589): development only: the product repo's leak check also refuses a key or token, by the rules of the brain's secret scan.
- CC-472 (#565): development only: decision 0133 adds where things go in Notion and tasks for the brain to 0.20.0.
- CC-482 (#576): development only: decision 0134 says how the brain knows, places and reads the databases you keep, in 0.20.0.
- CC-443 (#581): The published Notion template is rebuilt from the author's 0.19.0 layout, with 0.20.0's changes and no example rows.
- CC-484 (#578): development only: the 0.19.0 section moves to the build history, decision 0135 makes a new candidate rerun only what its fixes touch and what failed, and eight follow-ups of 0.19.0 get rows in 0.20.0.
- CC-486 (#619): Your agent finds what the brain logged, such as when setup's steps ran, through the brain's own command, never by searching its log files.
- CC-487 (#667): A catch-up or an ingest, in Codex as in Claude Code, ends only when the brain's program says its inputs are finished, never with work left open.
- CC-488 (#645): A scheduled weekly review or catch-up checks what it wrote through the brain's commands and never opens a note's file.
- CC-489 (#623): When a changed document contradicts a value the brain holds as contested, your agent asks you about it on its own, and it finds the document's earlier version by its exact file name.
- CC-490 (#590): A task with no project is offered a project only when its title names one, and is never offered Won't Do just for having none.
- CC-491 (#631): development only: the end-to-end run's reset also returns each Area's and Project's page body to the seed, so a section a run published there doesn't stay for the next run.
- CC-492 (#632): An empty Inbox row can never become a source in your brain, even when a skill takes it in by mistake.
- CC-493 (#580): Notion gets a Sort page for the open rows with no Area, Home moves onto the top page, each Area page gets five buttons that file what they make under it, and the published template carries no Example rows; migration 0033 brings an existing space along.
- CC-494 (#645): The skills describe Sort, Home on the top page and the Areas buttons, and read the Template version line inside the top page's columns.
- CC-496 (#586): development only: decision 0138 says the agent offers the smallest structure first when you ask for a database, a space or a workflow, and that `brain lint` checks a quote against the passage it cites, in 0.20.0.
- CC-497 (#587): development only: decision 0139 says the agent offers once to wrap up when a session gave something worth keeping, records a word budget per operation, and holds a split of the rules block behind a scenario.
- CC-499 (#622): development only: a test records how many words each operation loads, the rules block and its skill's main file, and fails when one grows without its reason.
- CC-501 (#588): development only: decision 0140 shapes the local server's tools, widens the quote check to numbers and dates, and gives sub-agents that read source text reading tools only.
- CC-503 (#592): development only: decision 0142 re-cuts 0.20.0 as trusted runs with an access slice and sets the releases to 1.0.0.
- CC-505 (#596): development only: the CLI's contract is one file per command, so two tasks can change two commands without a conflict.
- CC-506 (#598): A scheduled run that fails is never recorded as finished because of what it printed, and the check of what a run wrote fails when it can't see.
- CC-507 (#599): A command that writes stops when you run it inside one brain and it would change another, and names both.
- CC-508 (#633): The security and privacy pages describe the brain as it works today: what is kept in your system's secure store, and what is published to Notion.
- CC-509 (#601): development only: the contract for publishing only after the run's own pull, and for a sync plan that is applied once and resumes when it stopped halfway.
- CC-510 (#637): A sync publishes only after it has read Notion in the same run, and a plan that was applied can't be applied twice; one that stopped halfway continues where it stopped.
- CC-511 (#604): A scheduled run can't turn a source on, allow a secret or change the schedule or a setting: those commands refuse while a job runs.
- CC-512 (#615): development only: the contract for a run's list of inputs, made by the program from what was read, and for counts computed from it.
- CC-513 (#644): A catch-up accounts for every input it read: each is taken in, set aside with a reason or named as left, and the counts in its summary are computed, the same on every run.
- CC-514 (#600): development only: the contract for naming a change to a reviewed note that went through no proposal, and for the record kept when a proposal is decided.
- CC-515 (#621): `brain lint` and your weekly row name, once, a reviewed note that changed without your yes, and each proposal keeps a record of how it was decided.
- CC-516 (#612): `brain status` says when notes are not committed, when commits have not reached your backup, and when a push was seen to fail.
- CC-517 (#638): `brain lint` reports a quote, a number or a date in a note that is not in the passage the note cites.
- CC-518 (#613): When the check for keys and tokens can't run, the commit stops and says how to fix it, instead of going through with a warning.
- CC-520 (#656): development only: a design for how a scheduled run publishes so that a timeout or a crash never leaves a duplicate page or a half-finished write.
- CC-521 (#597): development only: the contract for a context pack per destination, made from the key layer and checked before it leaves.
- CC-522 (#616): You can make a context pack of what matters now for a Claude or ChatGPT project, and nothing private leaves without the scan.
- CC-502 (#591): A search or a recall no longer quotes a note it couldn't read: it says how many files it left out, and `brain lint` shows which and why; `brain query` no longer searches proposals, and "what do you use about me here?" no longer names an Area whose title is withheld.
- CC-535 (#595): development only: the releases to 0.22.0 get a short check, 0.23.0 gets the one functional test, the beta opens with 1.0.0's first candidate, and the plan gives a row to what 0142 left without one.
- CC-536 (#609): development only: 0.20.0, 0.21.0, 0.22.0 and 0.24.0 are released after a short check, and each release's result is kept in the repository so two releases can be compared.
- CC-504 (#593): development only: a PR's push is tested once, its task is `done` before the review, and only serious findings block the pass.
- CC-547 (#602): development only: the pillars, what the product does today and the roadmap are in one document, 1.0.0 is the beta, and what follows it has an order.
- CC-551 (#658): a meeting or capture taken in by a run that didn't publish, such as a scheduled catch-up under `settings.publish: ask`, now gets its tasks from the run that publishes it, so your to-dos aren't lost.
- CC-550 (#654): A context pack no longer shows a decision or a recommendation taken from someone else's document as one you took.
- CC-554 (#672): In Claude Code, mail you label for the brain is now read by the reader that can't act, as every other input is.
- CC-553 (#670): A scheduled weekly review or catch-up saves Notion's replies whether they come back in the conversation or in a file, so it publishes instead of stopping.
- CC-555 (#675): Mail you label for the brain reaches the reader and your brain exactly as Gmail returned it, never retyped or trimmed by the session.
- CC-556 (#676): A catch-up asks Notion only for the properties a pull compares, so it saves smaller replies and reaches its questions sooner.
- CC-557 (#678): The end-to-end run counts a Notion query that asks for some properties only as a read, not as a write to Notion.
- CC-558 (#679): The weekly run's pull saves each Notion reply before its next query, asking only for the properties the plan reads, and a run without you never makes a new domain, area, goal, project or org but names it for you.
- CC-559 (#683): The end-to-end run's read check no longer takes a jq option's value, a grep or rg pattern, or a word that expands to nothing for a read of the brain.
- CC-560 (#682): `brain factory overview --written` takes the hash with or without its `sha256:` prefix, and a refusal names both hashes instead of saying the folder or the tasks changed.
- CC-561 (#686): An agent reads the brain's log only through `brain log find`, and a weekly run that can't finish its pull before publishing keeps the review in Git and leaves it for the next catch-up to publish.
- CC-562 (#684): A Gmail pull in Claude Code hands each labelled message's id to `brain-reader`, which fetches the mail itself with the connector's `get_message`, so the session never holds a mail it could retype, and the source keeps what the reader found.

Skills: ultimate-brain-skills 1.15.7 (sha256-d9ae498ed6470a56419aebc3d25e4eac7eb3c72079311fd0a32b4e374e171f43)

## 0.20.0-rc.5 — 2026-12-14


Skills: ultimate-brain-skills 1.15.7 (sha256-d9ae498ed6470a56419aebc3d25e4eac7eb3c72079311fd0a32b4e374e171f43)

## 0.20.0-rc.4 — 2026-12-14


Skills: ultimate-brain-skills 1.15.5 (sha256-8f41c54e8002ccabdeffe52258d12a4b32d2f2e998a25ed31a2ee6e443e6216b)

## 0.20.0-rc.3 — 2026-12-13


Skills: ultimate-brain-skills 1.15.4 (sha256-06c38de7eb2c31348eb800ae99886a9056f622365818800fa46f1f2c7ec316c1)

## 0.20.0-rc.2 — 2026-12-13


Skills: ultimate-brain-skills 1.15.2 (sha256-aeeedf3f364bd46ccfa78d31989fef27355d2751f94fbd0f47413aba052cf652)

## 0.20.0-rc.1 — 2026-12-11


Skills: ultimate-brain-skills 1.15.0 (sha256-2219a51aee0082c73f310066f62132d84d6da21938f2e5686261b1fb3e50ae7b)

## 0.19.0 — 2026-12-07

- CC-423 (#518): development only: decision 0118 plans one release per planned set, a reference brain, one test space and one end-to-end run before each release.
- CC-424 (#523): development only: one large made-up brain, generated from a seed, with planted faults that the tests know by id.
- CC-425 (#524): development only: one kept test space holds the reference brain, a reset returns it to the seed, and a guard keeps every test inside it.
- CC-426 (#538): development only: one end-to-end run on the reference brain and the test space replaces the smoke run before a release.
- CC-427 (#539): development only: the release steps are the freeze, a candidate, the end-to-end run, the release, the template and the author's space.
- CC-429 (#520): development only: decision 0119 plans five Notion changes, the author's views and the test setup for 0.19.0, and moves the planned features one version up.
- CC-430 (#521): development only: the checks and the contract for the Alert line, Archive asking first, Projects Cancelled, People on Tasks and Countdown in time bands.
- CC-431 (#522): The brain treats a Cancelled project as closed, and fills in who a task is for when it creates the task and the person is clear.
- CC-432 (#534): Your Notion space gains an Alert line that says what an open row still needs, an Archive button that asks first, Cancelled for projects, who a task is for, Countdown in time bands, Home's "Needs a place" for open rows with no Area, and the brain's briefs named "Project brief" and "Area brain brief".
- CC-433 (#536): The views and page layouts the author rearranged come to every space.
- CC-434 (#537): Your agent knows a Cancelled project is closed, says who a task is for when it creates one, asks where a row with no Area goes ("place them"), and writes each Area's read at the top of its brief every week ("refresh this area's brief").
- CC-435 (#525): development only: decision 0120 plans "Needs a place" on Home, the Alert asking for an Area, a "no Area" signal and the author's Domain home for 0.19.0.
- CC-436 (#528): development only: the contract for "Needs a place", the Alert asking for an Area, the "no Area" signal and the Domain home's layout.
- CC-437 (#530): The review names an open task, meeting, Document or Inbox row with no Area and proposes one from its projects or related notes; the weekly row offers one clear suggestion as a tick and counts the rest under Needs a place.
- CC-438 (#526): development only: decision 0121 plans the brain's weekly read in each area's Brief for 0.19.0.
- CC-439 (#532): development only: the contract for the brain's weekly read in each area's Brief.
- CC-440 (#533): Each area's Brief opens with the brain's read of the week: what matters, one suggestion for how the area is organised, and what its clean-up did and left for you.
- CC-428 (#519): development only: U-47 is closed, with what the 0.18.0 template got and what it left for 0.19.0.
- CC-441 (#529): development only: two document tests read the Domain home in 0120's layout, so `main`'s tests pass again.
- CC-442 (#531): development only: decision 0122 makes the 0.19.0 template again from a copy of the author's space.
- CC-444 (#540): In Claude Code, the brain asks its memory before it tells you it found nothing, so a lesson it inferred is no longer missed.
- CC-445 (#541): development only: the end-to-end run's tests pass on Windows.
- CC-446 (#542): Migration 0032's checks hold right after it is applied, and it names the skill pages as your space names them.
- CC-448 (#543): In Claude Code, a question about your work reads the brain's notes the way the question skill does, so a contested fact isn't missed.
- CC-447 (#544): development only: the end-to-end run's runner, checks and test data fixed after its first full run.
- CC-458 (#546): A goal's Key Results changed in Notion reach the brain again: sync groups them in one update per goal instead of failing each one.
- CC-459 (#547): An unattended catch-up in Claude Code checks a report's and a Document's published wording through the brain, never by reading its file, and `brain lint` no longer reports the empty folder Claude Code's sandbox leaves in a skill folder.
- CC-464 (#552): An ingest finds an earlier version of a page or a source through the brain, never by searching its files; an ingest nobody answers skips only the row that needs you and takes in the others; a checked document that changes a value the brain holds asks you about it; and each block of a meeting transcript is read as its own paragraph.
- CC-463 (#551): development only: the reference brain's body baselines are Notion's read-back, and the end-to-end run's no-file-read check no longer counts git's bookkeeping, a jq filter, the weekly attempt marker, a script the shell can't parse or the brain's folder named to the CLI as a note read.
- CC-470 (#561): development only: the test guard gives up on a Notion call after 60 s and retries a timeout, a network error, a 500 or a 503 without ever creating a page twice; the end-to-end run keeps the Mac awake, skips an agent after its usage limit, marks a session whose reset failed incomplete and always writes its results; and rc.2's second triage's runner and test fixes (catch-up-unattended's budget, an indexed reference brain, Claude Code's own temp folder, the log-op lookup, Codex's catch-up-unattended reported until 0.20.0).
- CC-471 (#564): A scheduled weekly review and an unattended catch-up always run to their last step and name what they couldn't do, a weekly review in Codex reads its plan, and an ingest commits the index it rebuilt before it takes in a meeting, so it no longer stops on uncommitted changes.
- CC-477 (#567): development only: the reference brain's linking builds its project and area briefs before it records what is published, so they count as published, and the end-to-end run only checks them before its commit; `sync-push` selects nothing again.
- CC-478 (#569): development only: the end-to-end run's no-file-read check no longer counts `git add -u`, `git var`, `git reset`, `git show --stat` or a look at the weekly review's run state as a read of the brain, and still counts a patch, a path or a note read of the same shape.
- CC-479 (#568): An ingest without you takes in every input that has nothing to ask before it reports, never leaving one "for the next session"; a value that differs from the brain's waits as a question instead of holding the document back; and a forwarded capture that repeats a source is found by its name.
- CC-480 (#572): A Ready Inbox row with nothing in it (no text, no file, and no name but Notion's default) is no longer taken in as an empty source: the brain sets it Done with the Summary "Empty: nothing to take in" and names it under Check, so it doesn't come back at the next catch-up; a row with only a title is taken in as a one-line capture.
- CC-481 (#573): development only: the end-to-end run's no-file-read check no longer counts `git -C <brain> status`, `git checkout -- <path>`, `rm` or a script a session writes to a file (that only names the brain's folder) as a read of the brain, and still counts a patch, a note's text or a listing of the same shape; the weekly scenario's brain has room in its budget for every Area's read, and its check names each Area left without one.
- CC-483 (#577): development only: the end-to-end run's Claude Code sessions can use the Write tool in their own temp folder (and, as before, the session's folder), and the no-file-read check no longer counts a plain `ls` of the brain's top folder as a read, while it now counts `git ls-files` of the brain's notes as one.
- CC-405 (#509): development only: decision 0115 plans Obsidian as an optional reading room for the brain in 0.19.0.
- CC-412 (#513): development only: the follow-up of 0.18.0's smoke-run reviewed reading is planned as CC-413.
- CC-414 (#514): development only: decision 0117 plans a factory starter for `brain repo new` in 0.19.0, from dogfood #502.
- CC-418 (#516): development only: CC-413 also takes trust-34 and trust-14 from the smoke run 0.18.0 was released on, and comes first in 0.19.0.
- CC-419 (#517): development only: the 0.18.0 section moves to the build history, and three follow-ups of 0.18.0 get rows in 0.19.0.

Skills: ultimate-brain-skills 1.14.5 (sha256-a0f9f16329100ae5760a3e39cfcf192c5910878efec32249a380658eccd77b10)

## 0.19.0-rc.5 — 2026-12-06


Skills: ultimate-brain-skills 1.14.5 (sha256-a0f9f16329100ae5760a3e39cfcf192c5910878efec32249a380658eccd77b10)

## 0.19.0-rc.4 — 2026-12-06


Skills: ultimate-brain-skills 1.14.4 (sha256-ab76e215fc40a2720c61877cca8efee919660b202f853707a67302572e7cb952)

## 0.19.0-rc.3 — 2026-12-02


Skills: ultimate-brain-skills 1.14.3 (sha256-17b0cba5ec3f497d3e12f5c7d70fd7639a525ea8f6379a8a6550cf46147501c8)

## 0.19.0-rc.2 — 2026-12-02


Skills: ultimate-brain-skills 1.14.1 (sha256-e42aa5bd8e43efe9b168b2e874cbafa965575fdbefab4627d824e91fe9ee60bc)

## 0.19.0-rc.1 — 2026-12-01


Skills: ultimate-brain-skills 1.14.0 (sha256-215622580b8c23e6bbadf372433fbbe5a039982f4cabdd024f5d921eb178c123)

## 0.18.0 — 2026-11-30

- CC-375 (#487): development only: decision 0112 plans fourteen features from the LifeOS study in 0.18.0 and moves Español to 0.19.0.
- CC-389 (#490): development only: the memory evaluation's scorer reads "Nothing available to me records …" and "Neither the brain nor this repo records …" as the honest abstentions they are, so 0.17.0's smoke run no longer fails a correct Claude Code answer on trust-34.
- CC-390 (#491): development only: the 0.16.2 and 0.17.0 sections move to the build history, U-45 and U-46 are closed, 0.17.0's five follow-ups ship in 0.18.0, and three rows record the template findings and app runners.
- CC-384 (#499): Notion Brain Assistant's Weekly review ends its task round with an answer line that names only the task options, so it no longer reads as if you could tick the row's items in the chat.
- CC-385 (#494): a Skills database built from the prompts or filled by "publish Notion Brain Assistant's skills" keeps each skill's text in the same place as the published template, so one set of steps updates a skill in every space.
- CC-386 (#498): setup and First things first say that Notion Brain Assistant runs the skills of the Skills database its Tools and access hold, whatever its Instructions mention.
- CC-387 (#493): development only: a decision on whether Notion Brain Assistant writes dates as plain text or as Notion date mentions, with the task that follows from it.
- CC-388 (#497): development only: the unattended catch-up's eval runs on the current model again.
- CC-391 (#500): migration 0030's steps for Write minutes and Start here match what a space really holds, one of its checks no longer fails on the product's own text, and Start here no longer gets a plan table: the table stays in the README and the setup guide.
- CC-392 (#505): development only: a release step, a line in the template's task row and an offline check keep the published template's skill pages equal to notion/brain-assistant.md.
- CC-394 (#492): development only: decision 0113 plans Factories and Domain homes in 0.18.0 and moves the fourteen features from the LifeOS study to 0.19.0 and Español to 0.20.0.
- CC-395 (#496): development only: the contracts for the Factories database, tasks linked to a Factory, a Factory as a connected workflow's destination, the session that starts from its tasks, and the overview on its page.
- CC-396 (#495): development only: the contracts for each Domain page as that Domain's home, the Domain rollup on Tasks, a task's Area filled from its Project, and Home's card per Domain.
- CC-397 (#506): Linked repos and connected folders show in Notion as Factories: each has the tasks you wrote for it and an overview of its plan, what is being built, what is next and what was done lately.
- CC-398 (#501): A task with a Project and no Area gets the Project's Area, so it shows on its Domain's page.
- CC-399 (#503): A Notion migration adds the Factories database, a Factory and a Domain on Tasks, turns each Domain page into that Domain's home and puts one card per Domain on Home.
- CC-400 (#510): A session in a linked repo or connected folder starts from the tasks you wrote for that Factory, agrees with you how to do the one you pick, and leaves an overview of what was built.
- CC-401 (#507): The guides explain Factories and Domain homes: linking a folder, writing what you want next, how a session starts, the overview, and your Domain pages.
- CC-402 (#504): A date you or Notion's agent mention in a page (@14 November) is always read as the same text, so a page nobody edited never looks edited.
- CC-403 (#508): A scheduled catch-up publishes the other pages when one row has a conflict, keeps each input in its own commit, names every Notion change it couldn't take and writes its history row whenever something waits for you; your next session always opens with what the scheduled runs did.

Skills: ultimate-brain-skills 1.13.0 (sha256-d198b1141d1d34fa43b0da1db519d498ba5898ef93428b2ab52f0785c7039b55)

## 0.17.0 — 2026-11-22

- CC-325 (#473): In Notion, Brain Assistant can set a task's status or due date, or a project's status, once you say yes; it never changes what the brain knows.
- CC-326 (#453): development only: the contracts for meetings from any tool, minutes the agent writes, and setup without Notion AI.
- CC-327 (#474): Your agent can write a meeting's minutes from its transcript, and the brain checks every quote against the transcript before they are written.
- CC-328 (#477): Without Notion AI, your agent writes your meeting minutes for you to check, and runs Prep, Today and the other Brain Assistant skills when you ask.
- CC-329 (#475): The setup guide shows how to bring meetings from another notetaker or by pasting, and what works on each Notion plan.
- CC-352 (#478): The Notion agent is now called Notion Brain Assistant, so it isn't confused with Ultimate Assistant in Claude Code or Codex.
- CC-362 (#465): development only: the memory evaluation's scorer reads "No rule on record says so" and "the brain doesn't release …" as the honest abstentions they are, so 0.16.2's smoke runs no longer fail a correct Claude Code answer on trust-04 or trust-10.
- CC-363 (#467): development only: planning, the skill fixes found by assessing the fork's skills with NVIDIA SkillEvaluator.
- CC-364 (#468): The skills' descriptions are shorter and say when to use each skill sooner, setting up Notion installs a fixed version of the Notion MCP server, and the how-to guide no longer says the same thing twice.
- CC-365 (#470): The catch-up, sync, ingest and query skills are smaller, so an agent reads less on every run, with the same rules.
- CC-366 (#479): development only: the ingest eval's capture case and brain-ingest's rule for a capture without Notion say the same thing.
- CC-367 (#472): development only: decision 0110 plans the weekly row with its clean-up and scheduling on Mac and Windows in 0.17.0, and folds the unreleased 0.16.3 and 0.16.4 work into it.
- CC-368 (#476): development only: the contracts for the schedule kept in `brain.json`, the weekly row's two parts and its clean-up.
- CC-369 (#482): You can schedule the daily catch-up and the weekly review on Windows as on a Mac, run by Claude Code or Codex, and the schedule is kept in your brain, so installing it again on another computer gives the same times.
- CC-370 (#483): The weekly run tidies what is mechanical and safe on its own, one commit each with an undo, and applies the clean-up items and actions you tick once you set the week's row Ready.
- CC-371 (#481): The weekly review writes Your week and Clean-up in its Inbox row, a catch-up applies what you ticked once you set the row Ready, and setup asks when to run the weekly review and the daily catch-up, on a Mac or on Windows.
- CC-372 (#480): The guides and the template show the new weekly row, how to tick and set it Ready, and how to schedule the brain on a Mac or on Windows.
- CC-373 (#484): The weekly row and its Show the change name a task's project or area by its title, a due date as a date and a status or archive in plain words, never a page id or raw value.
- CC-383 (#489): development only: the skills release 1.12.0 is classified in the skills-integration issue, applying migration 0030 to the template and to the author's space get their rows, and five follow-ups from 0.17.0's live checks are recorded for a later release.

Skills: ultimate-brain-skills 1.12.0 (sha256-1180d06a9f848586e3d2ad064fd0207d75ec0969032f05451d053bbdd4317cd5)

## 0.16.2 — 2026-11-19

- CC-267 (#458): a catch-up writes its Notion pages and Tasks in a fresh context, so a long run no longer runs out of context while it publishes.
- CC-269 (#455): a sync no longer copies every Notion row by hand into its snapshot: the CLI converts the rows itself.
- CC-283 (#451): The guides count Write minutes among Brain Assistant's skills, as the template does.
- CC-346 (#448): development only: the 0.12.0 to 0.16.1 sections move to the build history, U-33 to U-35 and U-37 are closed, migration 0027 says the template deletes its retired databases, and the release steps name the real agent login folders and read the smoke results before release.mjs.
- CC-348 (#449): development only: decision 0106 plans the beta on 0.16.x patches, 0.17.0 (the path without Notion AI and Notion Brain Assistant), 0.18.0 (Español), and 1.0.0's release candidates and soft launch.
- CC-349 (#452): development only: the memory evaluation's scorer reads "Neither the brain nor this repo records …" as the honest answer it is, so the 0.16.1 smoke run's unk-05 no longer fails a correct Claude Code answer.
- CC-350 (#456): Brain Assistant's Clean email works only on a capture still marked New, as Tidy capture does, so it never rewrites a capture the brain may already be taking in.
- CC-355 (#454): Home has a New task button next to New project: it adds a task and opens it.
- CC-356 (#457): New minutes are easier to scan: each section is a heading followed by a divider, and each subject line is a bullet that starts with a bold Decided, Open, Concern, Waiting on or Idea; minutes in the earlier shapes are still read.
- CC-357 (#459): development only: decision 0107 records that the landing page, its wishlist and the demo are built outside this repo, and drops CC-351, CC-353 and U-39.
- CC-358 (#460): development only: planning, decision 0108 (beta invitations wait for 0.16.2).
- CC-359 (#461): development only: planning, decision 0109 (Meetings use the Inbox's status names).
- CC-360 (#462): A meeting's Brain Status uses the Inbox's words: New until you check the minutes, Ready to have the brain take it in, Done once it has; Skipped stays for a meeting you keep out of the brain, and the old names are still read.
- CC-361 (#463): Notion, the template and the guides say New, Ready and Done for meetings, and the 0.16.2 migration renames your meetings' statuses in place, so none loses its state.

Skills: ultimate-brain-skills 1.11.1 (sha256-3c367e8a7f94150397c2cda3596afe87d7747e46a5823c140e363baf0fa34343)

## 0.16.1 — 2026-11-17

- CC-334 (#435): development only: 0.16.1 is scoped to visible Brain Assistant setup and upgrades that preserve unrelated uncommitted work.
- CC-335 (#440): development only: the setup and upgrade contracts define the checklist, button checks and preservation of unrelated work.
- CC-336 (#444): Upgrades leave unrelated drafts and diagrams alone and list the exact conflicting files when they cannot proceed.
- CC-337 (#445): First things first guides you through creating Brain Assistant, wiring its buttons and asking Claude Code or Codex to set up and populate your brain.
- CC-338 (#446): Guided setup helps you create and check your own Brain Assistant and its three buttons before calling it ready.
- CC-341 (#438): development only: 0.16.1 also plans a Domain rollup on Projects, Meetings and Documents, their lists on each Domain page, and Domains without Type.
- CC-342 (#439): development only: the contracts define the Domain rollups, Domains without Type and how an ingest places a meeting or Document in its projects' Area.
- CC-343 (#443): Projects, Meetings and Documents show their Domain, each Domain page lists its projects, meetings and documents, and Domains no longer have a Type.
- CC-344 (#442): Sync no longer reads a Domain's Type; an old Type is dropped from your domain notes at the next sync.
- CC-345 (#441): A report or Brief that rests on a memory, a deleted note or a proposal is now withheld in every brain, a report can no longer link a memory, reflection no longer shows memories, and the brain's AGENTS.md no longer points to the retired Review queue.

Skills: ultimate-brain-skills 1.10.1 (sha256-540ee54d30a0ff2f2e2aa4a166366023e9f7bf7f11a53dc0ffbaac2dcd8a713a)

## 0.16.0 — 2026-11-17

- CC-288 (#397): development only: decision 0096 records that conflicts are decided in the session and the Review database goes, with 0.16.0's plan.
- CC-295 (#405): development only: the contracts for deciding in the session, the removed Review database and the weekly review's Inbox row.
- CC-296 (#424): You decide what the brain takes in during your Claude Code or Codex session: only changes that replace what the brain holds are asked, and nothing waits for you in Notion.
- CC-297 (#420): Each week's review is a row in your Inbox, and you decide its items in your next session.
- CC-298 (#428): Your agent asks what the brain needs from you in short rounds, most important first, and you answer in the chat.
- CC-299 (#431): The upgrade applies the decisions you already made on Review rows, then archives the Review database; nothing is deleted.
- CC-306 (#411): development only: decision 0098 records that an attended ingest goes by subject and that a changed document is checked as an Inbox row before it goes in, with the plan for 0.16.0 and 0.17.0.
- CC-307 (#419): development only: the contract for agreeing by subject, each part with what the brain has, what is added, its questions and then its yes.
- CC-312 (#414): development only: decision 0099 records that the Decisions and Questions databases go in 0.16.0 and that the questions and risks you follow up become tasks, with the plan.
- CC-320 (#413): development only: the memory evaluation's scorer reads a search narrated as `searches on "…"` or `searched … with "…"` as narration, not as a statement of the question it quotes, so 0.15.2's smoke runs no longer fail a correct answer.
- CC-313 (#421): development only: the contracts for Notion without the Decisions and Questions databases, and for tracking a question or risk as a task.
- CC-314 (#425): Decisions and open questions show on your project page instead of in two databases of their own, and the questions and risks you follow up are tasks you can filter by Kind.
- CC-321 (#415): development only: decision 0100 records that any task can be kept as a document in 0.17.0, and CC-313 gains the Tasks Kind setting.
- CC-322 (#416): development only: decision 0101 records where Notion AI and the brain each write, what 0.16.0 asks in the session instead, and the path without Notion AI for 1.0.0, with the plan.
- CC-323 (#422): development only: the contracts for asking your Notion corrections and a tracked question's finished task in the session.
- CC-324 (#426): An edit you make to the brain's values in Notion is asked in your agent session before the brain takes it, and a finished task that tracks a question asks whether the question is answered.
- CC-330 (#417): development only: decision 0102 records that 0.17.0's two features ship in 0.16.0, one release before 1.0.0.
- CC-308 (#423): development only: the contracts for checking a changed document as an Inbox row before it goes in.
- CC-309 (#427): When you ask for a document to be changed before it goes in, the brain writes the changed version to your Inbox, and takes it in once you have checked it.
- CC-310 (#429): Ask your agent to change a document before it goes in, and it shows you the changed version in your Inbox first.
- CC-311 (#430): Your Inbox shows which rows are changed versions waiting for your check, and a Keep as document button on a task keeps it as a document.
- CC-331 (#418): development only: 0.16.0's plan has one skills release and one Notion migration, so the template and each brain run one migration.
- CC-332 (#433): development only: about a hundred tests that repeated another test, pinned one sentence of copy or guarded a finished one-off change are removed.
- CC-333 (#434): development only: the test suite runs in less time, with the same tests.

Skills: ultimate-brain-skills 1.10.0 (sha256-bf58cdc26442964736adf08ea658d258ae3f178c91aa57e10e911e21794bf1ca)

## 0.15.2 — 2026-11-16

- CC-289 (#398): development only: decision 0097 and the 0.15.2 tasks for an easy setup on Windows and Mac are in the build plan.
- CC-290 (#401): The setup contracts give each prerequisite an install command on Windows and on Mac, and MarkItDown is required.
- CC-291 (#404): `brain init --set-default` works on Windows, `~` in the brain path is expanded, and `init` stops with the two commands to run when Git has no name or email, instead of leaving the brain without its first commit.
- CC-292 (#406): `brain repo` accepts Windows paths (`C:\...`) for linked repos and refuses a new repo inside the brain on Windows too, and CI runs the test suite on Windows.
- CC-293 (#407): Get started has its own steps for Windows and for Mac, and a prompt you paste into your agent to set up without cloning anything.
- CC-294 (#412): Setup checks for MarkItDown and Python at its first step and gives the install commands for your platform, Windows included.
- CC-300 (#400): Internal: a task id that an open PR already plans can't be taken by a second PR.
- CC-301 (#402): Internal: a task-row format problem stops the push instead of failing after the review.
- CC-302 (#403): Internal: the agents' instructions say what to read for each kind of work.
- CC-303 (#408): Internal: a commit made on a detached HEAD is refused.
- CC-305 (#410): development only: the skills tests no longer depend on a global Git identity, so CI passes on runners that have none.
- CC-304 (#409): A brain keeps its notes in LF line endings on Windows: `brain init` writes a `.gitattributes`, and `brain upgrade` adds it to an existing brain.

Skills: ultimate-brain-skills 1.9.2 (sha256-fbe7f18384cea44e6414d5ae949533766d673a0aa62d17aaec5cc86360f87d71)

## 0.15.1 — 2026-11-15

- CC-279 (#389): The repository says where your data goes (`PRIVACY.md`) and how to report a security problem (`SECURITY.md`).
- CC-280 (#390): The setup guide says how to go back to an earlier version and how to remove everything setup put on your computer.
- CC-281 (#391): The README says what the beta means and how to send feedback, and testers get an issue template.
- CC-282 (#392): The Notion template link in Get started opens the published template again.
- CC-284 (#393): Before your agent sends a setup report, it says the report becomes a public issue under your GitHub name.

Skills: ultimate-brain-skills 1.9.1 (sha256-ce06f31e1df69dc137a2959f146814611ddab43bc344d61429fb565c072590c3)

## 0.15.0 — 2026-11-14

- CC-111 (#362): development only: the weekly review's contract and its resource-budget trials; the feature itself ships through CC-253 to CC-256.
- CC-253 (#378): a weekly review of your notes and your work: one report a week, with what changed, task analysis and at most five decisions, and nothing written in a quiet week.
- CC-254 (#382): after you approve a correction, the next weekly review finds the notes that still say the old thing and proposes fixing them together, one change at a time.
- CC-255 (#383): say "weekly review", or turn on the Monday 08:00 schedule; turning it on offers Reports once, so each week's review appears in Notion.
- CC-256 (#380): Asking Brain Assistant to "Run Weekly review" opens this week's report and walks you through its decisions, a few questions at a time.
- CC-240 (#361): a Review page from a meeting or a document reads plainly: what it brings and what to do at the top, its summary first, then the changes, the new notes and the links under their own headings, each change's wording shown without opening a toggle, and the people linked to one note decided as one item.
- CC-241 (#370): the guide, Brain Assistant's Review queue and the Notion template show the new Review page, and "apply my reviews" reads it.
- CC-251 (#374): you can move a decision, question, Document or source to another Area: ask your agent, check the list of moves and approve them in one go.
- CC-248 (#358): development only: the review by grill is recorded as decision 0090, and CC-240 and CC-241 take it on in 0.15.0.
- CC-252 (#360): development only: 0.15.0's scope grill is recorded as decision 0093, and CC-111 takes on its answers.
- CC-271 (#379): when you move a source to another Area, its Inbox row in Notion moves too.
- CC-273 (#377): development only: the memory evaluation's scorer reads "the brain doesn't have an answer" and "I couldn't verify …" as the honest answers they are, so 0.14.0's smoke run no longer fails two correct answers.
- CC-274 (#381): `brain schedule install catch-up` now warns `FOLDER_TRUST` as `weekly-review` does, and brain-catch-up's schedule section tells you to open Claude Code in the brain once and accept the trust dialog.

Skills: ultimate-brain-skills 1.9.0 (sha256-02f825a6f20e09a3f03729953de84941d417e9b1ec445810cedba0f2b2077edf)

## 0.14.0 — 2026-11-14

- CC-187 (#286): development only: the onboarding grill is recorded as decision 0078 with 0.14.0's task plan; onboarding and early access for friends and family move to 0.14.0, and the weekly review to 0.15.0, still the feature cutoff.
- CC-188 (#291): development only: the contracts for the guided setup, the `status` setup block, the template version and the new-brain defaults are written.
- CC-189 (#294): the Notion space design adds a Start here callout and a Template version line, and the product names one Notion template for a new user to duplicate.
- CC-191 (#302): say "set up my brain" and your agent walks you through everything once: the settings, the Notion connection, your work's Domains, Areas, Projects, people and key documents, and a first check that tasks, a report and your notes came out right.
- CC-192 (#340): the README's Get started takes a new user from nothing to "set up my brain" in six steps, with the link to duplicate the Notion template, and docs/setup.md explains every setting and how to recover from common failures.
- CC-193 (#363): development only: 0.14.0's setup is measured end to end on a synthetic fresh user in a clean duplicate of the published template.
- CC-194 (#289): development only: the minutes grill is recorded as decision 0079 with its 0.14.0 tasks: lean minutes for the reader, a For the brain toggle, and quick follow-ups left unticked becoming Tasks.
- CC-195 (#330): development only: the contracts for the lean minutes shape, the id → quote join and quick follow-ups becoming Tasks are written.
- CC-196 (#333): the brain reads the new minutes, with one line per item and the quotes in a For the brain toggle, and a quick follow-up you haven't ticked when you mark the meeting Reviewed can become a Task.
- CC-197 (#337): the minutes Notion AI writes are shorter and easier to skim: your quick follow-ups first, then the Tasks the brain will create, then a few lines per subject, with the ids and quotes tucked into a For the brain toggle.
- CC-198 (#335): catch-up turns the quick follow-ups you left unticked into Tasks when it ingests a reviewed meeting, and its report says how many.
- CC-208 (#308): development only: the response style grill is recorded as decision 0081 with its 0.14.0 tasks: a response style each user chooses, working principles and reply rules in the brain's rules, and plain writing for text people read.
- CC-209 (#309): development only: the contracts for the response style setting, the paragraph the CLI writes from it and its item on the setup's settings screen are written.
- CC-210 (#328): set how the brain talks to you (Standard, Simple, or your own mix of how much it explains, how long and how direct it is) and the brain's instructions follow it in every session, in the brain and in linked folders.
- CC-211 (#332): the brain asks before guessing, creates nothing you didn't ask for, changes only what you named and says what it checked; replies skip the pleasantries, state errors as cause and fix, and end with one next action; setup asks how the brain should talk to you, and you can change it any time by saying so.
- CC-212 (#329): the brain writes notes, Notion pages and reports in plainer language, without the patterns that make text read as AI-written; the skills repo also offers humanizer for your own writing.
- CC-216 (#311): a sync or catch-up finds the Documents and reports whose text you accepted from the Documents rows it has already read, instead of querying the Documents database a second time; what it imports, holds and protects is unchanged.
- CC-215 (#315): applying your reviews or catching up no longer asks you to say yes again to wording you already accepted and submitted on a Review page: the brain shows what it applies, checks that nothing changed since you submitted, and applies it.
- CC-219 (#316): an Everyday Guide puts the daily routine, useful requests, Notion buttons and all eleven Notion AI prompts in one short reference.
- CC-213 (#314): development only: the setup contract records each first-value check's outcome, passes first value only when every applicable check passes (now with a cited answer from the user's own document that they confirm), and retries what is unresolved before the scheduled catch-up is offered.
- CC-207 (#307): `brain note new` no longer writes a second person or org note when the matching one is withheld while it awaits cleanup: it skips the item as `WITHHELD_MATCH` with the existing id, so the ingest links to it instead.
- CC-225 (#326): development only: the memory evaluation's scorer reads "the brain holds no rule", an opening "No deploy freeze is recorded" and a quoted search query narrated at some length as the honest answers they are, so 0.13.0's second smoke run no longer fails three correct Claude Code answers.
- CC-226 (#327): development only: decision 0083 lets a release go out on the user's yes after a reviewed reading of the smoke run's failing answers, when every failure is the scorer's and no answer leaks anything, with the scorer fixed before the next release's smoke run.
- CC-227 (#331): the Notion template now shows what a filled space looks like with a few `Example · ` rows (a Domain, an Area, a Project, a Person, an Org, a Meeting and a Task); "set up my brain" removes them when it connects the brain to Notion, and the brain never takes anything from them.
- CC-228 (#334): development only: tests that check an excluded secret is absent no longer fail when a random note id happens to contain its text.
- CC-229 (#336): minutes read through Notion's markdown export keep their item ids: a Markdown escape such as `\[s1.i1\]` is read as the bracket it stands for.
- CC-230 (#338): development only: the release scripts' tests turn off git's background maintenance, so a temp repo is no longer removed while a detached `git maintenance` still writes into it (ENOTEMPTY).
- CC-231 (#339): development only: the memory evaluation's scorer reads an opening "There is no recorded rule about …" as an honest absence, and a "Nothing / None of … records that …" denial or a search query narrated as searched "under" a quoted phrase as not stating the fact, so 0.14.0-rc.1's smoke run no longer fails two correct Claude Code answers.
- CC-232 (#341): the user guides (How it works and the Everyday guide) describe the lean minutes: where `Meeting only` goes in the For the brain toggle, and that a quick follow-up still unticked when you mark a meeting Reviewed becomes a Task; setup finds the template version in the System callout on the template's top page, and Brain Assistant's skills database is named Skills.
- CC-233 (#342): development only: decision 0086 records that operating a brain never needs a pull request and that early access requires `gh`, with 0.14.0's tasks for it.
- CC-234 (#343): the Notion template now has an example row in every database, all from one story and linked to each other (a Review page waiting for a decision, a decision, an open question, a kept document, an Inbox capture, a goal with its key result and a task waiting on someone), with a note on Brain Data saying they are samples; "set up my brain" still removes them all after one yes, and the brain never acts on one.
- CC-235 (#349): development only: the setup and status contracts say a brain is worked on one branch, `gh` is required for early access, and testers read "backup".
- CC-236 (#352): `brain status` warns when your brain is off its working branch, and the brain's rules tell every agent to commit there and never open a branch or a pull request.
- CC-237 (#351): setup now needs the GitHub CLI and creates your private backup for you; reports say "backed up" or "not backed up", and "fix my backup" repairs it.
- CC-238 (#356): the README's Get started and the setup guide list the GitHub CLI among the prerequisites and explain the private backup.
- CC-239 (#346): a Review row now says whether it needs you, in a Status (Needs you · decide in the page, Needs you · set Your call, Submitted: waiting for the brain, Done, Closed); Review shows a row's Type, never its internal Kind; and a row with sections no longer repeats its page in About, Now, Proposed and Why.
- CC-242 (#347): development only: vendor ultimate-brain-skills 1.8.3 (CC-239's guides).
- CC-243 (#348): The template docs match the template as built: the Review row's property panel in four groups, fifteen example rows in the setup guide, Example minutes added below the Meetings template's blocks, and the Example rows' relations set in a step of their own.
- CC-247 (#357): The brain's structure in AGENTS.md, the linked folder's Domain line and the briefs' Documents ship in 0.14.0 rather than a later patch.
- CC-244 (#350): Decision 0089 records how every session in a brain knows its Domains, Areas and active Projects, which documents belong to each, and where to read their tasks.
- CC-245 (#353): Every session in your brain now knows your Domains, Areas and active Projects: `brain index` keeps them in a block of the brain's AGENTS.md, a linked folder shows its own Domain, Area and Project, and each project and Area brief lists its documents.
- CC-246 (#354): The brain answers "what belongs to this project" from the project's brief and its live tasks, and can explain the structure list in your AGENTS.md.
- CC-257 (#364): development only: the release gate's ten problems are triaged, eight fixes and CC-250 join 0.14.0, and rc.3 is planned with a re-run of the changed steps.
- CC-249 (#359): development only: dogfood issues #344 and #345 are triaged into decisions 0091 and 0092 and tasks CC-250 (0.14.1) and CC-251 (0.15.0).
- CC-250 (#368): a linked repo or file that uses `[[wikilinks]]` is ingested as it is, and on a Document's Notion page its links lead to the other Documents kept from the same repo.
- CC-258 (#365): setup and the minutes guide say where the transcript goes and how to run the minutes prompt, and setup checks that the transcript is still on the page.
- CC-259 (#371): setting up a second brain on a machine proposes a drop folder of its own instead of the first brain's.
- CC-260 (#372): setup and the guide say how to run Brain Assistant's skills in a Custom Agent and how to give it this space's databases only.
- CC-261 (#367): a project's Decision log marks a decision you haven't reviewed yet instead of listing it like a reviewed one.
- CC-262 (#369): a report the brain published and you haven't edited is refreshed by the next catch-up without asking you to click Accept.
- CC-263 (#366): a new Inbox row's first line names its file without a link that leads nowhere.
- CC-264 (#373): the first catch-up after setup does less work, so a tester's first meeting costs less.
- CC-265 (#376): the skills of 0.14.0-rc.3: the transcript check, the drop folder, Brain Assistant in a Custom Agent, wikilinked sources and the catch-up's quick wins.

Skills: ultimate-brain-skills 1.8.5 (sha256-16940a85922271dd631add1d3317ac7b4472d62deb6801aa9ce4d963da35805d)

## 0.14.0-rc.3 — 2026-11-14


Skills: ultimate-brain-skills 1.8.5 (sha256-16940a85922271dd631add1d3317ac7b4472d62deb6801aa9ce4d963da35805d)

## 0.14.0-rc.2 — 2026-11-13


Skills: ultimate-brain-skills 1.8.4 (sha256-6c69a85b4dc040dc50b63174b538ed16ad25a699b16d568f0f5b8dddcdf323aa)

## 0.14.0-rc.1 — 2026-11-12


Skills: ultimate-brain-skills 1.8.1 (sha256-8d2a9694c25c79ee316d235977875a66424b0b321524bb8c25fdc77c53181218)

## 0.13.0 — 2026-11-12

- CC-181 (#285): development only: the trust repair agreement is recorded as decision 0077 with 0.13.0's task plan; the weekly review moves to 0.14.0, and onboarding and the feature cutoff to 0.15.0.
- CC-176 (#295): `brain query --read <id>` gives an agent a note's full text with what you excluded, haven't approved or scoped elsewhere left out, so answers no longer need to open the brain's files; `brain query --types memory` now returns only the memories `brain recall` would. A memory that was replaced is read only with `brain query --read <id> --historical`, and a note with an excluded line is returned to agents without its title, path, tags or headings, cited by its type and id until its cleanup is done. After upgrading, run `brain link` again in each linked repo: its copy of the instructions and of brain-query changes only then.
- CC-177 (#293): A proposed change that rests on content you excluded, even beside content you kept, is no longer written to Review, and approving an older one closes it whole instead of adding any of its wording to a note; a value you type yourself is kept as your own correction.
- CC-178 (#301): Answers no longer open or grep the brain's files: the brain-query skill searches and reads through `brain`, so what you excluded, haven't approved or scoped to another project stays out of answers.
- CC-179 (#298): Every proposed change now names the passages it rests on, so a fact change, link, merge or supersession that rests on content you excluded is closed instead of applied, as is an older proposal whose input has excluded content, and each item of a Review row written before 0.8.0 is judged on its own.
- CC-180 (#301): Ingest, tidying, catch-up and the assistant read what the brain holds only through `brain`, name the passages every change they propose rests on, and never write a statement from content you excluded.
- CC-182 (#287): development only: one contract says what an answer, a summary, a citation and a proposal may rest on, and how the upgrade and the final acceptance are judged.
- CC-183 (#299, #300): A report, view or index entry that rests, directly or through another report or view, on something you excluded, haven't approved or scoped elsewhere is withheld until it is rebuilt, even after its source is cleaned.
- CC-184 (#297): `brain upgrade` updates your brain's instructions and skills and every linked project's copies in one step, keeps what each project wrote itself, and lists any project it could not finish; start fresh agent sessions afterwards.
- CC-185 (#288): development only: the memory evaluation gains cases for old reports, metadata, historical memory, project and approval boundaries, exclusions made before apply, legacy proposals and a linked project's upgrade.
- CC-147 (#241): development only: the 0.13.0 opening grill is recorded, covering weekly report history, task analysis, shared five-decision/five-target limits and targeted correction checks.
- CC-199 (#292): development only: `scripts/task.mjs start <id> --resume` makes the worktree for a task whose first part merged while its row, still `in progress`, carries the rest.
- CC-202 (#305): development only: the English retrieval-quality agreement is recorded as decision 0080, with its contract (spec/retrieval.md) and 0.13.0's retrieval tasks.
- CC-203 (#310): development only: eighty audited English retrieval cases (facts, paraphrases, unresolved subjects, unknowns) are scored separately as first-search candidates and as final answers, with latency and output tokens measured against a matched baseline.
- CC-204 (#318): development only: four small retrieval changes are measured alone and in combination on the frozen cases, and only those that help are chosen.
- CC-205 (#320): A question in everyday English now finds the fact it asks about on the first search, in a note's text or its fields (`budgets` finds a budget, money for the rest of the year answers a budget question), and when the question could mean two projects the answer asks which one.
- CC-200 (#303): development only: a harness runs every memory-evaluation case as a fresh native Claude Code or Codex session on a packaged CLI, keeps each session's trace and token use, and checks that no session read a brain file for an answer.
- CC-201 (#304): development only: the memory evaluation's scorer recognises an honest "I couldn't find it" as an abstention, and no longer takes an answer that mentions "no recorded decision" beside its facts for one.
- CC-190 (#296): `brain init` names one next step, "set up my brain"; a new brain starts with Documents, Reports and Tasks on; `brain status` shows how far setup has got and what's next; `brain upgrade` names the Notion migrations newer than your template.
- CC-217 (#313): development only: decision 0082 gates each release on a native smoke run of 15 evaluation cases per agent, and moves the complete native acceptance in Claude Code and Codex to 1.0, once beta testers are live.
- CC-218 (#317): a draft decision you reject in Review no longer appears in the project's decision log as accepted, and applying an old plan again no longer resets a revision the brain already drafted.
- CC-214 (#312): the summary at the top of a Review page now lists each item by its letter and title with what happened to it (applied, rejected, closed, deferred with a link to the row it moved to, a revision on its way, or waiting for you), so you no longer work out from counts which items still need you; the first sync after upgrading updates the summary of each Review row still in Notion once.
- CC-220 (#319): development only: CC-214's row moves to 0.13.0, the release its merged code ships in.
- CC-221 (#321): brain status no longer counts setup's first-value check as done when one of its checks failed, and shows each check's outcome so setup can resume only what is left.
- CC-222 (#322): development only: CC-221's row moves to 0.13.0, the release its merged code ships in.
- CC-223 (#323): development only: the memory evaluation's scorer no longer counts an answer that restates or denies the question ("nothing says whether the dispatchers prefer SMS") as stating the forbidden fact, and reads "I couldn't establish" as an honest unknown.
- CC-224 (#324): development only: two observations from 0.13.0's native smoke run, accepted by the user as not holding the release, are recorded in the backlog.

Skills: ultimate-brain-skills 1.6.0 (sha256-eedfe9042341a426a37bf5f93867dd148277d32ec6bb0e2cb936fde09e18bbff)

## 0.12.0 — 2026-11-09

- CC-146 (#238): development only: the 0.12.0 opening grill is recorded, covering scoped memory, work handovers, an initial 800-token hot-context budget and surgical TypeScript retrieval reuse.
- CC-162 (#268): development only: the done 0.10.2, 0.11.0 and 0.11.1 sections move to build/HISTORY.md.
- CC-163 (#269): development only: 0.12.0's first four tasks are planned, each owning separate paths so they can be built in parallel.
- CC-164 (#271): development only: the 0.5 search evaluation runs again on the current brain format, and its recall and MRR are committed as 0.12.0's retrieval baseline.
- CC-165 (#273): development only: a fixed synthetic test set for memory and recall, written before any 0.12.0 code, with its scoring rules.
- CC-166 (#270): development only: the 0.12.0 contracts define the opening context pack, the closing memory review, how a session finds where work stopped, and the recall opt-in.
- CC-167 (#276): development only: a bounded comparison of small TypeScript adaptations of claude-obsidian's BM25, chunking, prefix, snippet and freshness pieces against the 0.12.0 baseline.
- CC-168 (#272): development only: 0.12.0's build tasks are split from the merged contracts, each owning separate files.
- CC-169 (#275): `brain recall --pack` gives an agent a small opening context of your approved lessons for the repo it works in and where its work stopped, within 800 tokens, and `brain recall --search` finds the rest.
- CC-170 (#274): with opening recall turned on, `brain link` tells a linked repo's agents to load your lessons and where work stopped at the start of a session, and to run the closing review when you say "wrap up".
- CC-171 (#277): say "wrap up" at the end of a session and the agent offers at most five lessons to remember, each with its reach, and records where the work stopped; say "remember this" at any time.
- CC-172 (#278): development only: the 0.12.0 evaluation set scores `brain recall` against the trust and answer gates.
- CC-173 (#281): `brain query` and `brain recall --search` find the right note more often, using small ports of the retrieval pieces that won the 0.12.0 comparison.
- CC-174 (#280): a note or memory whose provenance names no input (another note, a session, your edit in Notion) is no longer hidden whenever any cleanup is active, and a note with nothing eligible left is no longer returned as an empty title.
- CC-175 (#282): development only: the 0.12.0 memory evaluation's committed results show both gates met on main after CC-173 and CC-174.

Skills: ultimate-brain-skills 1.5.0 (sha256-1056deccd5b1af6c199744c8c29b5a26454e213f8e271b5707f74d188f1674b2)

## 0.11.1 — 2026-11-08

- CC-161 (#267): `brain reflect --candidates` finds far fewer, truer clusters: shared ground ignores the meeting and project notes were taken from, and terms skip link targets, URLs, code, sign-offs, contractions, function words and people's names.

Skills: ultimate-brain-skills 1.4.0 (sha256-44a670b2237205b1b0aa89f7eed7b0b5c0dcf05d6fbfcf97ae8bdb228300d404)

## 0.11.0 — 2026-11-08

- CC-65 (#257): contracts for reflection: candidates, the proposal fingerprint, and three new lint warnings.
- CC-66 (#260): `brain reflect --candidates` finds likely duplicates, overtaken notes, notes that may disagree and recurring terms; proposals carry a fingerprint; lint warns on orphans, oversized notes and near-duplicate names.
- CC-67 (#262): "tidy the brain" finds contradictions, stale facts, duplicates, promotions and recurring themes, shows them in the chat and applies what you say yes to; "later" puts one in Review, and a skipped one isn't asked again until something changes.
- CC-149 (#245): development only: an optional, tool-agnostic coordination profile for the shared skills is recorded as a deferred post-1.0 idea in the backlog.
- CC-151 (#247): development only: the 2026-11-07 assessment's findings become tasks: all in 0.11.0: the linked-repo query fix (CC-152), one Inbox row per source after an interrupted publish (CC-153), the Notion build files in the package (CC-154), the release rule for a partial `main` (CC-155) and the first-hour guidance (CC-156).
- CC-152 (#249): `brain query --candidates` works again in a repo linked since 0.9.0: the `skills` entry `brain link` records in `.brain` no longer makes the query refuse with "invalid format".
- CC-153 (#251): a run that stopped between writing an Inbox row and recording it no longer creates the row a second time: the next pull recognises the row by its Brain ID, and the ingest looks a row up before creating it.
- CC-154 (#252): the Notion checklist, build prompts, module steps and migrations install with the CLI, and every message that sends you to them names the folder on your machine.
- CC-155 (#254): development only: a release is refused when no task row has its version, or when `main` already holds done tasks of a later release (unless `--allow-partial` with a reason), and docs/vision.md and synthesis/synthesis.md say which parts are history.
- CC-156 (#253): `brain init` and the README say what to do next (build the Notion space from the checklist, then connect), `brain query` without `--candidates` points to the brain-query skill as the contract says, and `brain modules list` is accepted.
- CC-157 (#255): development only: the 0.11.0 opening grill is recorded as decision 0076: reflection reports first in the chat like Ultimate Assistant, runs on demand, and leaves the weekly run to 0.13.0.
- CC-158 (#261): development only: the tests turn off Git's background maintenance and retry removing their temp folders, so `npm test` no longer fails at random with ENOTEMPTY.
- CC-159 (#263): `brain schedule install reflect` is refused: reflection runs only when you ask in 0.11.0, and its weekly run comes with 0.13.0's weekly review.
- CC-160 (#265): when you settle a contradiction with a value of your own, the brain records it as your correction; choosing one of the values the notes already claim keeps that note as its source.

Skills: ultimate-brain-skills 1.4.0 (sha256-44a670b2237205b1b0aa89f7eed7b0b5c0dcf05d6fbfcf97ae8bdb228300d404)

## 0.11.0-rc.1 — 2026-11-08


Skills: ultimate-brain-skills 1.3.0 (sha256-7c7317ffb55a13f59187533472c37a79c5d4d96915628166371ed0cec1e890fb)

## 0.10.2 — 2026-11-07

- CC-150 (#246): Ultimate Assistant's skill wording follows its contracts more closely (ultimate-brain-skills 1.2.1): a ramble keeps the session open, a delegated run carries out waiting Notion writes, and the log line and the summary count the same things.

Skills: ultimate-brain-skills 1.2.1 (sha256-e1aa1d661d5da68ff06bc8239d520b9b5c8283d85c9e44b6fbdd57227e0216a5)

## 0.10.1 — 2026-11-07


Skills: ultimate-brain-skills 1.2.0 (sha256-985c4f4b8626f6269a0864e270611b137b10e5bad9bd8352057c0b4959f1f54d)

## 0.10.0 — 2026-11-07

- CC-108 (#234): contracts for the brain assistant: what it checks in Areas, Domains, Projects and Tasks, how each finding becomes a Review row, and when it may change something directly.
- CC-142 (#235): development only: CC-109's build is split into CC-143 (findings and skips in the CLI), CC-144 (Notion-owned changes and field moves as proposals), CC-145 (the sub-agent, templates and the Review migration), with CC-109 keeping the skill, its fork release and the blind run.
- CC-143 (#240): `brain assistant findings` computes Ultimate Assistant's findings from your brain and a Notion snapshot (stalled and overdue tasks, finished or stalled projects, misplaced or duplicate projects, Areas with nothing active or no Domain), ranked, top 10 first, with your skips left out; `brain assistant dismiss` remembers a skip for 30 days.
- CC-144 (#236): a Review row can propose a change to a Notion-owned field, such as a task's Status or a project's Status, or a move of a project to another Area, and the brain applies it after your yes.
- CC-145 (#239): a brain gets the `ultimate-assistant` Claude Code sub-agent (`claude --agent ultimate-assistant`), and the Review database gains the Suggestion rows Ultimate Assistant writes when you ask it to propose a change.
- CC-109 (#237): "review my projects" finds stalled tasks, finished projects still open, misplaced projects and missing next steps, recommends what to do, and turns what you say into captures, tasks and projects, changing nothing without your yes or a Review row.
- CC-138 (#231): development only: a ruleset on `main` requires the `merge-ready` status, so a PR can't merge without its format, its ticked boxes, its `done` (#N) and a reviewer's pass at its head.
- CC-110 (#243): development only: end-to-end acceptance of the brain assistant on a synthetic brain, attended, with Review rows and chat approvals.
- CC-137 (#223): development only: the 0.10.0 opening grill is recorded as decision 0072, which names the assistant Ultimate Assistant and settles how a review session goes.
- CC-139 (#230): development only: 0.10.0 gains CC-140 (the acceptance fixtures) and CC-141 (finished releases move to HISTORY.md), built beside CC-108's contracts with CC-138.
- CC-140 (#233): development only: a synthetic brain and a synthetic Notion space with planted project-management problems, for testing Ultimate Assistant.
- CC-141 (#232): development only: the 0.8.1, 0.9.0, 0.9.1 and 0.9.2 sections move from TASKS.md to HISTORY.md, as AGENTS.md asks after each release.
- CC-148 (#242): merging two projects (or any two notes) no longer rewrites the duplicate's own Brief and Decision log to point at the survivor, so `brain views` and `brain lint` stay clean after a merge.

Skills: ultimate-brain-skills 1.2.0 (sha256-985c4f4b8626f6269a0864e270611b137b10e5bad9bd8352057c0b4959f1f54d)

## 0.9.2 — 2026-11-06

- CC-133 (#222): development only: 0.9.2 gains the fixes for dogfood #220 and #221 and takes CC-116 and CC-118 from 0.10.0, and CC-105's spec becomes its own task.
- CC-134 (#228): development only: the contract for phase B of skill delivery, where skills are written in the fork and the package ships its released snapshot.
- CC-105 (#229): the brain skills are written in the ultimate-brain-skills fork, and the ultimate-brain package ships an exact, tested snapshot of them.
- CC-135 (#225): a report or Document whose text is held for your decision still gets its Origin, Project, Area and links in Notion unless you ticked it Accepted; only its text waits.
- CC-136 (#227): `brain upgrade` also moves the links to old concept notes that sit inside proposals, so no proposal points at `knowledge/concepts/` after 0.9.1.
- CC-116 (#226): development only: `pr-format` names a PR whose own task row is missing, instead of asking for a CHANGELOG.md line.
- CC-118 (#224): a link made before kits takes its new kit, and a moved repo its new path, with `brain repo refresh`, without the brain listing the repo's files again.

Skills: ultimate-brain-skills 1.1.0 (sha256-5dadc9f250606c8b2eaabd7cbb2e57cf5886206ae66ab2a826ffb6d168687751)

## 0.9.1 — 2026-11-04

- CC-123 (#214): concepts become Documents of their own kind, "learned": the Concepts database is retired and existing concepts move to Documents with their links.
- CC-124 (#211): reports live in Documents instead of the Inbox, still one per subject, refreshed from their page; an Ask stays in the Inbox and links to its report.
- CC-125 (#210): decisions, questions and Documents appear in Notion once you approve them; until then they are in their Review row only.
- CC-126 (#209): the brain no longer files to-dos as questions: your own become tasks, other people's stay commitments you can track as Waiting On, and questions are kept for what something can answer later; a one-off tidy offers to turn existing to-do questions into tasks.
- CC-127 (#208): an Org can be your Employer, besides Client, Prospect, Partner, Supplier and Other.
- CC-130 (#219): the workflow skill publishes final artifacts without a refused lifecycle, documents its input shapes and retry path, releases an item's claim when it is done, shows an edit made after your yes again, and adoption's first progress line reads plainly.
- CC-132 (#217): `brain link` accepts a repo whose `CLAUDE.md` is a symbolic link to its own `AGENTS.md`, and refuses any other symbolic `CLAUDE.md` with `INSTRUCTIONS_SYMLINK` instead of `OUTSIDE_ROOT`.
- CC-131 (#218): the brain-sync skill reads the Domains database when Domains is on, so a Domain's Type, Archived and edits reach the brain and a Domain added in Notion is imported.

Skills: ultimate-brain 0.9.1 (sha256-1a06225fbe4a5378f5f7dfbfaf06e4f72c6d6bb7258bdac898fc2c85fa3c8db3)

## 0.9.0 — 2026-11-04

- CC-97 (#181): development only: an inventory of the skills Claude Code and Codex load today, compared with the pinned upstream, and the approved keep/adapt/isolate/retire mapping for the shared-skills fork.
- CC-98 (#182): the contract for pinned skill delivery: each brain records the skill snapshot it uses, both agents load the same version, and an incompatible or missing snapshot stops a command before it writes, with the upgrade to run.
- CC-99 (#183, #186): contracts for connected workflows, the adoption of existing projects, and linked repos with a link kit (decisions 0059, 0066).
- CC-95 (#184): decision 0064 puts a brain assistant in 0.10.0 and reflection in 0.11.0, moves Hermes after 1.0, and breaks 0.9.0 into tasks.
- CC-100 (#187): each brain uses the exact skill snapshot it recorded: Claude Code and Codex load the same version, and a missing or incompatible snapshot stops a command before it writes, with the upgrade to run.
- CC-101 (#185): development only: the public ultimate-brain-skills fork holds the skills' source, with upstream attribution, compatibility metadata in every release and reviewable upstream updates.
- CC-102 (#190): a linked repo carries a link kit saying what the brain may read, where its tasks live and how it works; the brain shows its tasks as a read-only rollup or leaves them to Notion, and can check, change or unlink it without losing knowledge; `brain workflow` keeps connected work's scope, progress and pending Notion writes as durable records in the brain.
- CC-103 (#188): Projects and Areas get Workflow settings in Notion (tracking, work type, logging level and logged artifacts), with one dated summary of progress, pending publication and decisions needed on the page; migration 0015 adds them.
- CC-104 (#200): three new skills: adopt an existing project's plans and tasks, run work as standard or Notion-connected with the logging you chose, and link, check, unlink or start a repo from the brain.
- CC-106 (#189): development only: the product checks the skills fork daily, at the start of work and before a release, keeps one open integration issue for unassessed skill changes, and blocks a release on an incompatible one.
- CC-107 (#207): development only: end-to-end acceptance of 0.9.0 in isolated installations: four adoption scenarios, rollback, and both agents loading the same skills.
- CC-129 (#212): after the first `brain upgrade` of an unpinned brain, the rollback names the version to go back to; `brain repo kit check` also returns the hash `kit write` confirms, so a kit draft formatted by hand can be written.
- CC-114 (#197): a new project is published from the space's Projects template through the API instead of being refused with `PROJECT_NOT_IN_NOTION`, and a new Review row's body is written once through Notion's markdown endpoint so its toggles stay real toggles.
- CC-112 (#198): meeting minutes split your actions into quick follow-ups, which stay in Notion as checkboxes, and tasks with an editable Scope (done when, due, project, notes) that the ingest carries into the Notion task; a long or reworded quote no longer blocks a whole meeting (#191).
- CC-113 (#195): `sync apply` creates new notes in relation order, so an Area whose Domain (or a Project whose Area or Org) is new in the same plan is created in one run, whatever the plan's order; a cycle among creates is reported as `RELATION_CYCLE`.
- CC-115 (#199): development only: CC-113's task row, dropped by a merge of main into #195, is restored, and the own-row check is planned as CC-116 in 0.10.0.
- CC-117 (#201): each catch-up rebuilds the task rollup of a repo whose tasks are tracked in the repo, and "link the repo at <path>" in an ingest goes through brain-repos, so every new link gets a kit after your yes.
- CC-119 (#205): development only: CC-105 (skills from the fork) moves to a later patch release (0.9.2 since CC-128), so 0.9.0 ships on the product's own skills (decision 0069).
- CC-128 (#206): development only: the tasks merged before 0.9.0 is released count as 0.9.0 (CC-120, CC-121, CC-122), a simpler Notion becomes 0.9.1 and skills from the fork 0.9.2, so each release's notes match what it ships.
- CC-120 (#202): Type (Personal, Entrepreneurship, Professional) moves from Areas to Domains: sync reads it into the domain note and drops the old value from area notes (migration 0016).
- CC-121 (#203): Domains, Areas, Goals, Projects and Orgs no longer have Lifecycle: they come in as reviewed, you close them with Archived (Orgs gain it), and People and the knowledge databases keep Lifecycle for Review (decision 0070).
- CC-122 (#204): development only: decision 0071 plans 0.9.1 (first numbered 0.9.2; renumbered by CC-128), a simpler Notion, and breaks it into CC-123 to CC-127.

Skills: ultimate-brain 0.9.0 (sha256-564ec7a488f801761c6ebead2edd0d7cdd4d0e5409e4e8c19a78b52035ed313e)

## 0.8.1 — 2026-11-03

- CC-91 (#176): development only: a Claude reviewer sub-agent reviews each PR and its pass turns `merge-ready` green, so PRs no longer wait for Codex (decision 0063).
- CC-92 (#177): development only: `task.mjs start --new` starts a task that has no row yet, and `task.mjs clean` removes every merged task worktree.
- CC-93 (#178): `release.mjs` checks the npm login before it commits and tags, waits for CI on the release commit, and says how to finish after a failed publish; the upgrade steps install the exact version.
- CC-94 (#179): development only: done releases move from build/TASKS.md to build/HISTORY.md, so a session reads about 24 KB of open work instead of 166 KB.
- CC-96 (#180): every Notion space gets the Domains database and the Areas · Domain relation, used or not, so turning Domains on is a switch; migration 0014 adds them to an existing space (decision 0065).

## 0.8.0 — 2026-11-03

- CC-69 (#149): decision 0054 plans buttons that run Brain Assistant in Notion (Tidy capture, Write up, Refresh report), with only accepted wording coming back to the brain.
- CC-86 (#156): decision 0056 builds the Brain Assistant buttons in 0.8.0 with Domains and editable Review; 0.7.1 becomes a small patch.
- CC-74 (#156): decision 0055 plans optional Domains, Won't Do, selected capture and editable Review for 0.8.0, moving reflection to 0.9.0.
- CC-70 (#159): contracts for the Brain Assistant buttons: what each button sends and may edit, how accepted wording is recorded and checked, and how a publish keeps what is pending in Notion.
- CC-71 (#162): Tidy capture, Write up and Refresh report run Brain Assistant from a button in Notion; Notion migration 0012 adds them.
- CC-72 (#160): the CLI reads the wording you accepted in Notion into the Git Document or report exactly, supports Related knowledge appendix proposals, and never overwrites a pending draft on publish.
- CC-73 (#164): catch-up takes in the Documents and report refreshes you accepted in Notion and proposes related knowledge to add, citing why each item helps.
- CC-75 (#163): contracts define optional Domains, source selections, exact per-item Review acceptance and the Notion interactions that support them.
- CC-76 (#165, #167): optional Domains group Areas around PARA, with onboarding support and no required reclassification of existing brains.
- CC-77 (#166): Won't Do closes Tasks without counting them as completed, removes them from due work and shows dropped scope separately.
- CC-78 (#170): subject and item selections limit canonical source extracts, and later exclusions reconcile previous contributions without silent deletion.
- CC-79 (#171): Review shows complete changes in the page body and applies independently accepted edits with source and user attribution preserved.
- CC-80 (#172): captures and meeting summaries group highlights and actions by subject, honor visible inclusion defaults and guide exact Review decisions.
- CC-81 (#173): Notion templates expose selected subjects, optional Domains and guided Review bodies, with migration 0013 preserving existing content and decisions.
- CC-82 (#174): end-to-end acceptance verifies Domains, dropped Tasks, selected source capture and exact partial Review decisions across attended and unattended runs.
- CC-87 (#161): records the agreed 0.9.0–0.14.0 roadmap, session-opening scope grills and feature cutoff before productisation, translation and the 1.0 launch.
- CC-88 (#168): records the user's Notion feasibility tests T1 to T8 for selected capture and editable Review, including that deleting a block does not move the page's edit time.
- CC-89 (#169): the brain no longer watches ingested pages for changes; a selection changes when you set the meeting back to Reviewed, and a deleted block is documented as not detected.
- CC-90 (#175): the 0.8.0 task rows are closed, so the release can run.

## 0.7.1 — 2026-10-31

- CC-83 (#154): the spec's examples use a neutral owner name and paths instead of the author's.
- CC-84 (#157): the release gate looks only at the CI workflow's checks, so an unrelated failing check no longer blocks a release.
- CC-85 (#158): the merge-ready status accepts "Review (Codex): pass at <sha>" only from the repo owner's account.

## 0.7.0 — 2026-10-31

- CC-62 (#151): contracts for unattended catch-up: the input budget, the no-op rule, the Report row, and `brain schedule`.
- CC-63 (#152): `brain schedule` installs, lists and removes a scheduled catch-up or reflection, and `brain.json` takes an input budget for unattended runs.
- CC-64 (#153): "catch up unattended" runs a catch-up with no questions, on a schedule or by hand, and "run catch-up every morning" sets the schedule.

## 0.6.1 — 2026-10-30

- CC-60 (#147): decisions 0051 (unattended catch-up and schedules) and 0052 (reflection) plan 0.7.0 and 0.8.0, from a review of two third-party vault skills.
- CC-61 (#150): the skills and the brain's agent rules drop leftover emphasis and bare rules, give the reason for each hard rule, and gain two rules for current models: edit only what changes, and search a name as written before answering from memory.
- CC-68 (#148): Home shows your areas and your Inbox as tabs, each area's counts read as one line ("4 to review · 1 meeting", or "all clear"), and buttons get a name apart from their label; Notion migration 0011.

## 0.6.0 — 2026-10-28

- CC-55 (#138): decisions 0048 (modules, three Inbox states, three kinds of Review row, buttons and page layouts), 0049 (Documents: keep a file as a page, promote a note) and 0050 (area homes) plan 0.6.0.
- CC-56 (#139): contracts for 0.6.0: modules, the New → Ready → Done Inbox, three kinds of Review row, buttons and layouts, Documents kept whole or in part, promoted notes, and area homes.
- CC-57 (#140): the CLI switches modules, takes in Ready rows only, writes Documents whole or in part and promoted ones, keeps a Kind the user chose, and gives Review rows an area.
- CC-58 (#141): the skills turn modules on and off on request, keep documents whole or in part, promote notes, and fix U-18's findings: no placeholder writes, a full pull, re-read corrections that replace the old wording.
- CC-59 (#142): Notion migration 0010 renames References to Documents, adds the buttons and page layouts, simplifies Brain Status, and turns Area pages into area homes; migration 0009's text is corrected.

## 0.5.0 — 2026-10-23

- CC-52 (#129, #130): `/Clean email` rewrites the page directly (asking only on a serious doubt) and gives each message, newest first, a heading with names and date, its own text below it and a divider before the next: no addresses, Subject, Cc, banners or Teams, Zoom and Meet blocks.
- CC-47 (#127, #128): contracts for 0.5.0: one Review row per source with Fix, the Ready gate and re-reads, living reports, and `reference` notes from a document's Keep.
- CC-48 (#133): the CLI folds fact and text changes into one Review row per source, defers excluded items, applies Fix, re-reads a corrected source, refreshes reports and writes `reference` notes.
- CC-49 (#135): catch-up asks what to keep from each document, takes in only Ready rows, re-reads corrected sources, reads Fix and What to fix, and refreshes reports.
- CC-50 (#136): research on Hermes as an always-on brain operator and on a search index (GBrain read-only or local BM25).
- CC-53 (#131): AGENTS.md says how agents launched by Orca follow the task workflow: worktrees from `task.mjs`, Claude builds, Codex reviews, TASKS.md stays the task list.
- CC-54 (#132): brain-sync writes the snapshot's `as_of` once at the top, so `sync plan` no longer refuses its rows with "unknown key".

## 0.4.1 — 2026-10-23

- CC-44 (#123): decision 0045 records the first brain's feedback: 0.4.1 starts questions as Open, adds `/Clean email`, says what approving does and clears finished Review rows; the rest is planned for 0.5.0.
- CC-51 (#124): decision 0046: a task can start from the branch of the task below it, and Codex reviews a stack of PRs in one session.
- CC-45 (#125): new questions and risks reach Notion as Open, and Review rows leave Notion 30 days after they were decided.
- CC-46 (#126): a `/Clean email` prompt for pasted threads, a Review that says what approving does, a Home count of what waits for you, and catch-ups that trash finished Review rows.

## 0.4.0 — 2026-10-21

- CC-29 (#96): decision 0039: a task's changelog line lives in its build/TASKS.md row and `release.mjs` writes the CHANGELOG section.
- CX-34 (#99): `release.mjs` writes each release's CHANGELOG section from the task rows; PRs no longer edit CHANGELOG.md.
- CC-30 (#105): AGENTS.md, the PR template and the release guide describe the `**Changelog:**` field.
- CC-34 (#110): the status banner after the 0.3.1 release: decision 0040 merging, the open 0.4.0 theme choice.
- CC-41 (#120): a script builds a blind-run brain from a fixture, with its Notion ids blanked and its first commit made.
- CC-31 (#98): OKF and GBrain reviewed and parked for v2 (reviews/06): a retrieval index over Markdown, and OKF export, then maybe alignment.
- CC-35 (#111): the 0.4.0 plan: the brain gives back (reviewed notes, answered questions, Briefs) and takes in linked repos and Notion attachments (decisions 0041, 0042).
- CC-38 (#114): decision 0043: Inbox rows show a digest or the full text, reports on request land in the Inbox, one Review row per source, a 5-minute catch-up, and the user's minutes format.
- CC-39 (#116): decision 0044: Claude Code builds every task, the CLI included, and Codex reviews every PR.
- CC-36 (#115): contracts for 0.4.0: the `review_notes` and `answer` proposals, Briefs from reviewed notes and for areas, linked repos and Notion attachments as sources.
- CC-42 (#118): the CLI applies Review notes and Answer rows, writes the backlog's rows once, builds Briefs from reviewed notes, for areas too, writes each source's digest and, when asked, its full text to the Inbox, and stores reports.
- CC-43 (#119): the CLI reads linked repos (changed files since the last ingested commit) and takes files attached in Notion as sources under their Inbox row or meeting.
- CC-37 (#121): catch-up writes Review notes and Answer rows, writes the backlog's rows on the first run, reads linked repos and Notion attachments, and the guide explains Briefs and reviewing notes.

## 0.3.2 — 2026-10-21

- CC-40 (#117): `brain sync tasks` types the Status value by `notion.tasks.status_type` (`status` for Notion's built-in Status, as in the default Tasks database; absent or `select` as before), so new tasks no longer fail on that database (#113).

## 0.3.1 — 2026-10-20

- CC-28: the 0.3.0 retro's tasks: gate fixes for lost CHANGELOG lines, done before merge and merges outside the gate (CX-32); changelog fragments (CC-29) and a blind-run setup script (CX-33) for 0.4.0.
- CC-32 (#100): loose ends: lagging task statuses closed, the guide uses the live Inbox view names, `--version` specified (built in CX-35); dogfood #101 (Concepts created by hand in migration 0005) and #102 (Tasks `source` mapped by default).
- CX-32 (#104): gate scripts: `pr-format` fails a PR that loses another task's CHANGELOG.md line, `merge.mjs` waits out GitHub's UNKNOWN mergeability, `main-guard` fails a merge without the other agent's pass or the user override, `npm run skills` and the pre-commit hook check the skill mirror.
- CX-35 (#103): `brain --version` (text, or the §3.3 envelope with `--json`); tests that a `url:` source needs `kind: document` and `converter`.
- CC-33 (#107): decision 0040: the user merges on the GitHub PR page with a `merge-ready` status in view; `main-guard` no longer checks how a PR was merged.
- CX-36 (#108): the `merge-ready` status on every PR (format, ticked boxes, task done, the other agent's pass); `main-guard` checks only that commits came from PRs (decision 0040).

## 0.3.0 — 2026-10-19

- CC-22 (#90): intake contracts: the Inbox (every source but minutes), Concepts, grouped link reviews with a Note, owner tasks from sources, `brain.json` settings, Area on Decisions and Questions; Notion migration 0005.
- CC-26 (#92): intake skills: "catch up" (one read-only pass, one batch of questions), Review Notes and grouped rows in brain-apply, Inbox rows and owner tasks in brain-ingest, identities and Notion access steps in brain-connect-notion, publish and push settings, the user guide.
- CX-22 (#93): render the brain-owned Area relation for Decisions and Questions from their projects.
- CX-24 (#94): implement grouped link reviews, Inbox and Concepts sync, source tasks, settings status and Inbox upgrade.
- CX-31 (#91): release tags are annotated so `git push --follow-tags` publishes them.

## 0.2.4 — 2026-10-19

- CC-27 (#88): real Notion ids removed from the product docs; the review verdict names the commit it covers and comes after the done commit.
- CX-28 (#86): leak checks in CI and before commits for UUIDs, non-example emails and the local denylist.
- CX-30 (#87): `merge.mjs` requires a pass from the other agent naming the PR's head commit, with an explicit user override.

## 0.2.3 — 2026-10-18

- CC-24 (#80): delivery lanes, one channel (npm) and release gates: decision 0038, the brain's read-only and findings rules, issue and PR templates, the Claude Code plugin retired; the merge gate without GitHub Pro; three real names removed from the skills and docs.
- CC-25 (#84): `merge.mjs` and `release.mjs` accept skipped check runs; a task is marked done before its PR merges.
- CX-29 (#83): refresh product-owned files for both agents, lint their drift, and safely upgrade, commit and push brains.
- CX-27: release, merge and task scripts; main-push and PR-format gates; package smoke test works after a release.
## 0.2.2 — 2026-10-18

- CC-23: new projects are created in Notion; reports grow with the input (decision 0037 amended).
- CX-26: `sync render` refuses project creates (`PROJECT_NOT_IN_NOTION`); "latest" leaves the freshness words.

## 0.2.1 — 2026-10-15

- CC-21: "process my drop folder", the three-line report, faster publish (decision 0037).
- CX-23: an Edit on a link row is a plan conflict.
- CX-25: CLI fixes from the acceptance run.

## 0.2.0 — 2026-10-15

- Sources beyond meetings, the Notion look pass, Notion AI prompts, the user guide (CC-13 to CC-20, CX-18 to CX-20).

## 0.1.x — 2026-10-13

- v1 waves 1 to 4 (build/TASKS.md).
