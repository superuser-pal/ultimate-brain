# 0119 — Five Notion changes, your views and the test setup in 0.19.0; the planned features one version up

**Status:** Accepted
**Date:** 2026-11-30
**Release:** 0.19.0
**Amends:** [0061](0061-roadmap-and-launch-boundary.md) (release scope: an explicit roadmap change after the cutoff); [0112](0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md), [0115](0115-obsidian-as-a-reading-room-in-0-19-0.md) and [0117](0117-a-factory-starter-for-repo-new-in-0-19-0.md) (their features ship in 0.20.0, their rules unchanged); [0113](0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) §C (the fourteen features in 0.20.0); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §7 and §8 (the access layer in 0.21.0, Español in 0.22.0, 1.0.0 after 0.22.0); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1 (the planned sets are 0.19.0, 0.20.0, 0.21.0, 0.22.0 and 1.0.0)
**Keeps:** [0105](0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md) (Domain is a rollup through the Area); [0045](0045-review-in-one-row-fix-before-ingest.md) and [0071](0071-a-simpler-notion.md) (Documents keep Lifecycle, Accepted and Refresh asked apart); [0109](0109-meetings-use-the-inbox-s-status-names.md) (Brain Status is a select); [0018](0018-notion-tasks-mapping.md) (a mapped tasks database is offered new properties at connect, never required); [0022](0022-architecture-changes-repo-first.md); [0104](0104-product-design-principles.md); docs/notion-space-design.md §3.15 (a state is a checkbox, a button only ticks it); every rule of 0112, 0115, 0117 and 0118 §2 to §9
**Amended by:** [0120](0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md) (2026-11-30; 0.19.0): §1's Alert asks for an Area on Tasks and Documents and is added to Meetings, Inbox and Goals; §6 records the author's Domain home as the template's.
**Amended by:** [0121](0121-the-area-brief-gets-the-brain-s-read-weekly-in-0-19-0.md) (2026-11-30; 0.19.0): 0.19.0 also holds the brain's weekly read in each area's Brief
**Amended by:** [0122](0122-the-0-19-0-template-is-made-from-the-author-s-space.md) (2026-11-30; 0.19.0): §6's views reach the published template through a copy of the author's space, emptied; the Favorite checkbox on Documents and Home's Recents and Favorites are recorded by CC-433
**Amended by:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) (2026-12-01; 0.20.0): §8's 0.21.0 (the access layer) joins 0.20.0, Español ships in 0.21.0, and 1.0.0 follows it
**Amended by:** [0136](0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) (2026-12-07; 0.20.0): §6's label rule on Home keeps three question names, "What's in my inbox?", "What's active?" and "What did the brain take in?"; Home is the top page, without Needs you

## Context

A beta tester adapted a copy of the published template to Spanish and kept a log of what they changed in its databases: about twenty changes made by hand in Notion (properties, buttons, formulas, automations, templates) and, beside them, a local adaptation of both repositories to Spanish names that never left their machine. On 2026-11-30 the author asked for the hand-made changes to be analysed, to port the good ones and leave the rest.

The analysis compared each change with docs/notion-space-design.md §3. The author chose five, ruled out the two that need Notion automations, asked for the reasons behind two others, and agreed with the rest being left out (§7). The author will also rearrange some views and layouts in their own space, to ship with these changes.

0118, recorded the same day, makes each release one planned set and builds the reference brain, the one test space and the end-to-end run in 0.19.0. A patch 0.18.1 with features would break its §1. The author's answer: these changes go in 0.19.0, and everything planned after them moves one version up.

## Decision

### 1. An Alert formula
- **Where:** Projects, Tasks, Documents and People.
- **What it shows:** the fields a row still needs, in one line starting with ⚠️ ("⚠️ Missing: Area, Priority"); empty when nothing is missing. The emoji is in the value, never in the property's name.
- **Owner:** you (derived, Notion-only). The brain never reads or writes it, and no view depends on it.
- **Which fields** each database asks for is settled in the contract with the author. **Default:** Projects: Status, Priority and an Area; Tasks: a Project or an Area; Documents: a Project or an Area; People: an Org or an Email.

### 2. Archive asks first
- **Where:** each database with an Archived checkbox that is yours: Domains, Areas, Goals, Projects and Orgs. Factories' Archived is the brain's and gets no button.
- **What it does:** a button labelled **Archive** asks for confirmation, then ticks Archived. Archived stays a checkbox (§3.15): unticking it restores the row, and the brain reads only the checkbox.
- **Check first:** that a Notion button can ask for confirmation before it edits a property. If it can't, §2 is dropped and the author is told.

### 3. Projects can be Cancelled
- Status gains **Cancelled**: closed without finishing, beside Done.
- It is yours: the brain never sets it; Notion Brain Assistant may, after your yes, as it may set Status today (0101 §3).
- A Cancelled project is closed everywhere a Done one is: active views and the area and Domain homes leave it out, Countdown is empty, and the assistant's signals treat it as closed (a task whose only project is Cancelled has a closed project; no stalled, no-next-step or done-but-open finding for it).

### 4. People on Tasks
- The default Tasks database gains a **People** relation to People (two-way, People · Tasks): who does the task, or who you are waiting on.
- It is yours. The brain sets it only on a task it creates, and only when the input names exactly one person who is a People row (for example the owner in "Waiting on Sam: can the site go live by March?"); otherwise it leaves it empty, and it never changes it afterwards.
- A database you map yourself is offered it at connect, as Kind is (spec/setup.md §6.2); without it, nothing changes.
- **To settle in the contract:** the property's name (**default:** People) and whether the brain sets it at all (**default:** as above).

### 5. Countdown in time bands
- Projects' Countdown shows bands: **Overdue**, **Due today**, **3 days or less**, **7 days or less**, then "N days left". It stays empty with no end date, and when the Status is Done or Cancelled.
- Tasks gain a Countdown with the same bands, from Due, empty when the status is Done or Won't Do.
- It replaces the tester's separate traffic-light formula, which compared the status with a name it no longer had.

### 6. The author's views and layouts
- The author rearranges views and page layouts in their own space before 0.19.0's contracts close.
- A task then reads them back and records them in docs/notion-space-design.md, notion/views-guide.md, the template and migration 0032, so every space gets them (0022: the repository is the record; the author's hand-rework of the Meetings template was recorded the same way).
- Views, layouts, labels and order only. A change that adds or removes a property, or changes what the brain reads, goes back to the author as a question before it is recorded.

### 7. What is not taken, and why
- **Notion automations** (filling Area and Project from a linked Task or Project; naming an Inbox row from its Kind): they need a paid Notion plan, and the template must work without one.
- **Domain as a relation on Meetings,** filled by an automation: it goes stale when an Area moves to another Domain, it can contradict the Area, and it needs automations. The rollup (0105) is always right and is never filled in.
- **One Lifecycle status for Documents** holding Draft, In review, Sync, Refresh asked and Accepted: a request would overwrite your state (a refresh moves an accepted document back to In review); you and the brain would write the same field; two requests could not coexist; and Accepted at, which tells whether you edited after accepting, would have to be kept in step with a status by hand.
- **Brain Status as Notion's status type, Document asked in three states, a status asking for an AI summary:** more state, a CLI change, and nothing new for the user; the brain already writes minutes from a transcript (0101 §8.3), and Tidy capture rewrites a capture.
- **Goal replaced by Key Results on Projects:** it breaks the Planning module's chain from Goal to Project.
- **Templates in tabs with headings inside callouts:** the brain writes the Brief and Decision log toggles by name; this layout would make it write duplicate or missing sections.
- **An item status replacing Archived, emoji in option names, a person's state "Inactive", "last edited by" on Domains:** each overlaps what exists or adds nothing for one user.

### 8. The release and the sequence
- **0.19.0:** §1 to §6, and 0118's reference brain, test space and end-to-end run (its rows unchanged). The end-to-end run gates 0.19.0 as 0118 §6 says. The seed carries the new properties, and migration 0032 is run on the seeded space, so it is tested on a full space.
- **0.20.0:** everything 0.19.0 held before this decision, with every rule unchanged: the fourteen features of 0112, Obsidian (0115), the factory starter (0117), and the follow-ups that ride along (CC-404, CC-413, CC-420 to CC-422).
- **0.21.0:** the access layer (0116 §7).
- **0.22.0:** Español (0116 §8); it translates the texts of 0.18.0 to 0.21.0.
- **1.0.0:** after 0.22.0, with 0106's bar unchanged.
- 0118 §1's planned sets are therefore 0.19.0, 0.20.0, 0.21.0, 0.22.0 and 1.0.0.

### 9. Design principles (0104)
- **Reuse:** no new database. One select option, one relation, two Countdown formulas, four Alert formulas and five buttons on databases that exist.
- **Effort:** the Alert says what is missing instead of you finding it; Archive costs one confirmation, on purpose; People is optional.
- **Lifecycle:** Cancelled closes a project the way Won't Do closes a task.
- **macOS and Windows:** Notion-only, apart from §4's CLI change, which is the same on both.

## Consequences

- 0.19.0 gains CC-430 (the checks and the contract for §1 to §5), CC-431 (the CLI for §3 and §4), CC-432 (migration 0032, the template and its examples for §1 to §5), CC-433 (the author's views and layouts recorded, after U-52), CC-434 (the skill text for §3 and §4, in one fork release), U-52 (the author's views and layouts) and U-53 (0.19.0 in the author's space and brain). Its rows from 0118 (CC-424 to CC-427, U-51) stay.
- Every row of 0.19.0 that is not done gets `**Release:** 0.20.0` and a Moved line: CC-376 to CC-382, CC-404, CC-406 to CC-408, CC-413, CC-415 to CC-417, CC-420 to CC-422, U-44, U-49 and U-50. Done planning rows keep 0.19.0: they are on `main` and ship in the next release.
- 0.20.0's rows (CC-410) move to 0.21.0, and 0.21.0's (CC-354, CC-411, U-40) to 0.22.0.
- spec/assistant.md, spec/cli.md, spec/setup.md and docs/notion-space-design.md change in CC-430, not in this decision's PR.
- The tester's local Spanish adaptation is input for 0.22.0's opening review (CC-354): it shows which names the CLI reads and where a batch with two naming profiles breaks. No code from it is taken.

## Evidence

- The tester's change log, 38 rows, and its six review pages, read on 2026-11-30 through the Notion connection; no row, name or id from it is copied here.
- The author's answers on 2026-11-30: port the Alert formula, Archive with confirmation, Projects Cancelled and People on Tasks, and fold the time bands into Countdown; no automations; the reasons for leaving out the Meetings Domain relation and the Documents lifecycle (§7); "put it in 0.19.0 but the scope of the rest move one version up"; the author makes the view changes and a task records them; 0118's tasks stay in 0.19.0.
- Read on 2026-11-30: docs/notion-space-design.md §2, §3.4 to §3.7, §3.11, §3.12, §3.14, §3.15 and §3.17; spec/capture-and-review.md §2 and §6.4; spec/assistant.md §3; decision 0118 (PR #518).
