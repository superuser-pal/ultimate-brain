# Spaces, views and page layouts: manual build guide

A by-hand alternative to [Prompt 7](prompts/07-spaces-views.md) and [Prompt 8](prompts/08-navigation.md). Every view is spelled out: database, layout, filters, sort, grouping, visible properties and what it is for. You can build it in Notion yourself at your own pace, one Space at a time.

It is derived from [docs/notion-space-design.md](../docs/notion-space-design.md) §3–§5. If the two ever disagree, the design document wins (decision 0022).

**Before you start:** Prompts 1–6 are done. The databases of Core and your modules live on **Brain Data**, the relations and the Domain rollups of Prompt 3 exist, the formulas and rollups of Prompt 4 exist (Progress, Countdown, Task Progress, the Areas counts, the "via projects" rollups), and the templates are the database defaults.

**Modules** (decision 0048). A view, tab, column or button of a module you left off is skipped: the Tasks Space needs Tasks, Plan needs Planning, and each row below names its module when it has one (*(Documents)*, *(Tasks)* …). A column of a module you left off is simply not shown.

---

## How to build a view in Notion

1. On the Space page, type `/linked view of database` (or `/linked`) and pick the database. **Always link to the database on Brain Data. Never create a new database on a Space page.**
2. Choose the layout (Table, Board, List, Gallery, Calendar, Timeline).
3. Click the view name and rename it to the name in this guide, exactly: in the Spaces a question, with its question mark (Sort keeps "… with no place"); on Home, the Domain home and the Area and Project pages one or two words, never a question, but for Home's three questions (docs/notion-space-design.md §4).
4. Use **Filter**, **Sort** and **Group** in the view's toolbar (the `•••` menu → *Filter* / *Sort* / *Group*).
5. **Properties** (in the `•••` menu) controls which columns or card fields are visible. Hide everything not listed under *Show*.
6. To hide the database title on a linked view: `•••` → turn off *Show database title*. The view's name then acts as the heading.

**Date filters.** "Relative" date filters, such as *Last edited time is within Past week*, are set by choosing **Relative** in the date filter's dropdown.

**Ownership reminder.** The brain writes only the properties marked "Owner: brain" or "Owner: system". Views can show those properties, but don't edit their values in Notion except to correct a mistake. An edit to a brain-owned value is asked in your agent session before it reaches the brain: the next sync finds it, and your next Claude Code or Codex session asks all such corrections as one question, since the brain can't tell your edit from one by Notion AI or another tool (decisions 0023, 0027, 0101 §4).

---

## How a Space is arranged

- **Left column (narrow),** top to bottom: a button **Home**, with Notion's home icon, whose one action is *Open page* → the top page (Home) (0.20.0, [0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §5), then the synced Spaces navigation (§10). Every Space has it, Sort included, and so has Archive (§8). Home itself, the top page, has no Home button.
- **Right column:** one **tabs** block (`/tabs`). Each tab holds one linked view, with *Show database title* turned off. The tab label is short ("Today"); in a Space the view's name is the question it answers ("What's due today?"). Home, the Domain home and the Area and Project pages use one or two words for both (§1, §9, §9a).
- **Lifecycle order:** tabs run from now, to later, to done, as in Easlo's dashboards. The Projects, Meetings and Archive tabs keep the author's order instead (0.20.0, 0136 §5; §3, §4, §8).
- **Properties:** each view shows what you need to act on from that view, usually 2–4 properties. Anything else is one click away, on the page.

---

## 1. Home (start of day)

**Job:** see in ten seconds what you have to do today, then what the brain took in.

**Home is the top page** (0.20.0, [0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §2): the page "Ultimate Brain" holds this layout, and there is no separate Home page. A space made before 0.20.0 may keep its Home page, laid out the same: [migration 0033](migrations/0033-sort-home-on-the-top-page-the-areas-buttons-and-no-example-rows.md)'s part C moves it, if you want. **One layout, with the Domains module on or off** (0.19.0, the author's layout, CC-433). Every heading, tab and view here is one or two words, never a question, but three the author keeps: **What's in my inbox?**, **What's active?** and **What did the brain take in?** (docs/notion-space-design.md §4).
**Left column,** top to bottom: a callout **Domains** holding the text "Put shortcuts to your Domains or Areas here: type @ and pick the page." (add a shortcut to each Domain or Area you want at hand, with the module on or off: type `@` and pick its page; the brain never writes Home); then the synced Spaces navigation callout; then the **System** callout: First things first, How it works, Skills, Brain Data, Archive, then the line "**Everyday guide** · Daily actions, buttons and Notion AI prompts." (a link to the Everyday guide page), then, in the published template, `Template version: NNNN` as inline code (docs/notion-space-design.md §10). A space built from the prompts keeps its System page, and the callout links it.
**Right column,** top to bottom: the **Start here** callout (docs/notion-space-design.md §10); then a callout holding the buttons in five columns, then a divider, then the view **What's in my inbox?** (view 5b); then one tabs block, **Areas**, **Projects**, **Tasks**, **Documents**, **Calendar** (views 0, 0b, 5, 3 and 5c to 5e); then a toggle heading 3 **What did the brain take in?**, collapsed, holding a tabs block **Came in** and **Meetings** (views 6–7). You decide what the brain proposes in your agent session, not here (decision 0096), except the weekly row's actions and clean-up, which you tick in that row (decision 0110); the week's review is an Inbox row, Kind Weekly, in the Inbox view ([the weekly row](#the-weekly-row)).

**Gone in 0.20.0** (0136 §1, §2): the heading **Needs you** with its view **To review** (view 2; the Meetings Space's "Which minutes need review?" lists the same meetings), and **Needs a place** (views 8a to 8f), which is now the Sort Space (§7a). In 0.19.0 the tabs block and the toggle heading sat below the two columns. **Gone in 0.19.0:** the heading "What's on today?" and its Domains tab, with the cards "Which domain?" (the Domains callout replaces them) and "Which areas have no domain?" (now in Plan, §5, view 3b, with the Domains module; every Area is also in the Areas tab); the Meetings tab "Which meetings are today?" (the Calendar tab shows today); and the two variants: the Areas and Projects tabs are there with Domains on too. The views below that had another name before say it in their row.

| # | Tab | View name | Database | Layout | Filter | Sort | Show | Use case |
|---|---|---|---|---|---|---|---|---|
| 5b | — | What's in my inbox? | Inbox | List | Brain Status is New or Ready | Created, ascending | Name, Kind, Brain Status | In the buttons' callout, below the divider: rows waiting for the brain, oldest first: set one Ready when it can be taken in. The week's review (Kind Weekly) and a catch-up's summary (Kind Catch-up) show here until they are Done; they are never taken in. On the week's review, tick what you agree with and set it Ready ([the weekly row](#the-weekly-row)). A changed version of a document waiting for your check (Kind Changed) shows here too: read it, edit it if you want, then say *go* in your agent session or set it Ready (decision 0098 §4). The buttons and the boxes they tick are on each row's page (#146). "What's in my inbox?", the last tab of "What's on today?", before 0.19.0, and "Inbox" in 0.19.0 |
| 0 | Areas | Areas | Areas | List | Archived is unchecked | Name | Name, At a glance | Your areas, each line readable on its own: "Day job · 1 meeting · 2 due", or "all clear" (#145). Open one for its home (0050). The first tab, with every Area, with or without a Domain. "How are my areas?" before 0.19.0 |
| 0b | Areas | Due *(Tasks)* | Tasks | List, 5 rows | Status is not Done · Status is not Won't Do · Due is on or before today | Due, ascending | Name, Area, Due | Below the areas: due today or overdue, in every area. "What's due across areas?" before 0.19.0 |
| 5 | Projects | What's active? | Projects | Gallery (small cards) | Status is Active · Archived is unchecked | Priority (High→Low), then Name | Name, Countdown, *(Orgs)* Client, *(Tasks)* Task Progress | What you're working on, and how far along each is. "Active" in 0.19.0 |
| 3 | Tasks *(Tasks)* | Due today | Tasks | List | Status is To Do or Doing · Due is on or before today | Due, ascending | Name, Project, Due | Today's work, overdue first. "What's due today?" before 0.19.0; the Tasks Space keeps that name |
| 5c | Documents *(Documents)* | Recents | Documents | List | Lifecycle is not Archived | Last edited time, descending | Name, Origin, Area | What you and the brain touched lately (decision 0122) |
| 5d | Documents *(Documents)* | Favorites | Documents | List | Favorite is checked | Name | Name, Origin, Area | The Documents you ticked Favorite on (docs/notion-space-design.md §3.14): yours, and the brain never reads it. A second view of the same linked view as 5c |
| 5e | Calendar | Calendar | Meetings | Calendar, by Date | — | — | Name | Your meetings by day: today's, and the days around it |
| 6 | Came in | Came in | Inbox | List, 10 rows | Brain Status is Done | Created, descending | Name, Kind, Project | Under "What did the brain take in?": the Brain feed (0043), every document, email and capture the brain took in, newest first (reports are in Documents since 0.9.1). "What came in lately?" before 0.19.0 |
| 7 | Meetings | Meetings | Meetings | List, 10 rows | Brain Status is Done | Ingested At, descending | Name, Date, Project | Under "What did the brain take in?": the meetings the brain ingested, newest first. Together with view 6, everything the brain did. "Which meetings did it take in?" before 0.19.0 |

Each tab holds one linked view with *Show database title* off; the Areas tab holds two (0 and 0b), and the Documents tab one linked view with two views (5c, 5d). View 2 and views 8a to 8f keep their numbers: view 2, To review, left Home in 0.20.0, and 8a to 8f are Sort's (§7a).

**Buttons** (`/button`, each with *Open page after creation* on), in the buttons' callout, one per column:

| Button | Action |
|---|---|
| Quick capture | Add page to *Inbox*, Kind = Capture, Brain Status = **Ready**: the next catch-up takes it in (0048) |
| Ask the brain *(Reports)* | Add page to *Inbox*, Kind = Ask, Brain Status = New. Type your question as the Name; the next catch-up answers it with a report in Documents, linked to the row (0043, 0071) |
| New meeting | Add page to *Meetings*, Date = today. The default template applies |
| New project | Add page to *Projects*, Status = Planned. The default template applies |
| New task *(Tasks)* | Add page to *Tasks*, Kind = Task. Status keeps the database's default (To Do); no Project, Area or Due is set. The row you would add by hand in Tasks (decision 0106 §12). On your own Tasks database (0018), add the page to it and set your Kind property to Task if you mapped one; set nothing else |

A module that is off loses its button and its column.

---

## 2. Tasks (do the work) *(Tasks)*

**Job:** know what to do now, what's coming, what you're waiting on, and what you've done. Waiting On and Someday are Notion-only: the brain creates tasks as To Do and reads Status back only on a task that tracks a question (decision 0101 §6). A question or risk you follow up (decision 0099 §4) is a task of Kind Question or Risk, which the brain creates when you say "track it", or from `Track: Waiting On —` on a question or risk line in the minutes: it shows in the tabs below like any task, mostly Waiting On. The tabs **Questions** and **Risks** went in 0.20.0 ([0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §5).

| # | Tab | View name | Layout | Filter | Sort | Group | Show | Use case |
|---|---|---|---|---|---|---|---|---|
| 1 | Today | What's due today? | List | Status is To Do or Doing · Due is on or before today | Due, ascending | — | Name, Project, Due, Status | Your day, overdue first. Set Doing when you start |
| 2 | Upcoming | What's coming up? | List | Status is To Do or Doing · Due is after today | Due, ascending | Due (by day) | Name, Project | The days ahead, one group per day |
| 3 | No date | What has no date? | List | Status is To Do or Doing · Due is empty | — | Project | Name, Meeting | Meeting tasks often arrive without a date. Give each a Due, or move it to Someday |
| 4 | Waiting On | What am I waiting on? | List | Status is Waiting On | Due, ascending | — | Name, People, Project, Due | Things that depend on someone else. Chase them, or set them back to To Do |
| 5 | Someday | What could I do someday? | List | Status is Someday | — | Project | Name | Ideas you're not committing to yet |
| 6 | Done | What did I finish? | List | Status is Done | Last edited time, descending | Last edited time (by week) | Name, Project | Easlo's logbook: what you got done, week by week |
| 7 | For the brain | What have I given the brain? | List | Agent is Brain · Status is To Do or Doing | Status (Doing first), then Due, ascending | — | Name, Status, Project, Due | The tasks you gave the brain (0.23.0, [0133](../decisions/0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §7): the next session in the brain lists them and does them with you. A finished one shows in Done, its Agent kept |

All views use the Tasks database. Using your own Tasks database (0018)? Map the same filters to your own properties.

---

## 3. Meetings (prepare, review minutes, track ingestion)

**Job:** prepare upcoming meetings, then move each one from New (raw minutes) → Ready (you checked them) → Done (taken in by the brain). Meetings use the Inbox's names (decision 0109).

The tabs run in the author's order, Calendar first (0.20.0, [0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §5): before 0.20.0 they ran Upcoming, To review, Ready, Ingested, Calendar, and the tab Review was labelled To review. The views, their names and filters are unchanged.

| # | Tab | View name | Layout | Filter | Sort | Group | Show | Use case |
|---|---|---|---|---|---|---|---|---|
| 1 | Calendar | When did we meet? | Calendar (by Date) | — | — | — | Name, Brain Status | Find a meeting by when it happened |
| 2 | Review | Which minutes need review? | Table | Brain Status is New · Date is on or before today | Date, descending | — | Name, Date, Project, Brain Status | Check the minutes with the checklist in the page, then set Ready (or Skipped) in this view |
| 3 | Upcoming | What's coming up? | List | Date is on or after today | Date, ascending | — | Name, Date, Project, Attendees | Meetings you created ahead of time. Open one to prepare |
| 4 | Ready | What's waiting for the brain? | List | Brain Status is Ready | Date, ascending | — | Name, Date, Project | The next ingest takes these. If one sits here for days, run the ingest |
| 5 | Ingested | What did the brain take in this week? | Table | Brain Status is Done · Ingested At is within *Past week* (relative) | Ingested At, descending | — | Name, Ingested At | What each ingest took in; what it produced shows on the project's page (Brief, Decision log, Tasks) |

**The meeting flow, for reference:**
1. You create the meeting ahead of time (New meeting on Home), or Notion AI or another tool creates it when it starts taking notes.
2. Notion AI writes the minutes, or another tool, or your agent for a transcript with none (0.17.0; [docs/meetings-from-other-tools.md](../docs/meetings-from-other-tools.md)). Use [minutes-format.md](minutes-format.md) for the sections.
3. You tick the "Before setting Ready" checklist and set **Ready**.
4. The ingest sets **Done** (and Ingested At), fills in Attendees and creates the meeting's Tasks, once. Never let Notion AI or a notetaker create Tasks from the meeting: the ingest would create them again (decision 0101 §5).
5. Meetings have one extra state, **Skipped**, for a meeting you keep but don't want in the brain: the brain never reads it.

A space built before 0.16.2 named these Not Reviewed, Reviewed and Ingested; [migration 0029](migrations/0029-new-task-on-home-clean-email-and-the-minutes-layout.md) renames them in place, and the brain reads the old names as the new ones until then.

---

## 4. Projects (run projects)

**Job:** keep each project moving, notice the ones that stall, and see what you finished. Archive (§8) holds every closed project, Cancelled and archived ones too. The Factories tab (0.18.0) went in 0.20.0 (0136 §5): Factories are in each Area page's and each Domain home's Factories tab (§9, §9a), and in Brain Data (§9b). The tabs run in the author's order, Deadlines before By area (0.20.0, 0136 §5). The Done tab's view and Archive's Projects tab (§8) are both named "What's finished?": this one lists Status Done only, Archive's adds Cancelled and archived projects.

| # | Tab | View name | Layout | Filter | Sort | Group | Show | Use case |
|---|---|---|---|---|---|---|---|---|
| 1 | Active | What's active? | Board | Archived is unchecked · Status is not Done · Status is not Cancelled | Priority (High→Low) | Status (Planned, Active, On Hold) | Name, Priority, Countdown, *(Orgs)* Client, *(Tasks)* Task Progress | Move projects between stages; see time left and work done on each card |
| 2 | Deadlines | What's due soon? | Timeline (by Dates) | Status is Active or Planned · Archived is unchecked | Dates (end), ascending | — | Name, Countdown | Deadlines in order; the timeline shows overlap |
| 3 | By area | What's in each area? | Board | Archived is unchecked · Status is not Done · Status is not Cancelled | Priority (High→Low) | Area (show "No area") | Name, Status, Countdown | Balance across areas; link projects with no area |
| 4 | Gone quiet | Which projects have gone quiet? | Table | Status is Active · Last edited time is **before** *one month ago* (relative) | Last edited time, ascending | — | Name, Last edited time, Last Synced | Active projects nobody has touched in 30 days. Restart, pause (On Hold) or close each one |
| 5 | Done | What's finished? | List | Status is Done | Last edited time, descending | — | Name, Area, Dates | Projects you finished, newest first (0.20.0, [0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §5). Cancelled and archived ones are in Archive (§8) |

**Key Facts** (for example "Budget: 80000 EUR · Launch date: 2027-02") is kept current by the brain and sits first in the project page's panel.

---

## 5. Plan (areas → goals → key results → projects) *(Planning)*

**Job:** check that what you do serves what you want. Areas are the way into each Area page, which collects everything for that area.

| # | Tab | View name | Layout | Filter | Sort | Group | Show | Use case |
|---|---|---|---|---|---|---|---|---|
| 1 | Goals | What am I working toward? | Gallery (medium cards) | Status is Active · Archived is unchecked | Deadline, ascending | — | Name, Progress (bar), Countdown, Area | Your active goals with progress and time left. Glance at it weekly |
| 2 | Key results | How are my key results moving? | Table | Goal → Status is Active (if your Notion can't filter through a relation, use Done is unchecked) | Due, ascending | Goal | Name, Current, Target, Unit, Progress, Done | Update Current and tick milestones here |
| 3 | Areas | Which areas do I own? | Gallery (small cards) | Archived is unchecked | Name | — | Name | Open an area to see its projects, goals, tasks, meetings, documents and factories, and its Area brain brief |
| 3b | Areas *(Domains)* | Which areas have no domain? | List | Domain is empty · Archived is unchecked | Name | — | Name, At a glance | Below the gallery, in the same tab: the Areas on no Domain's home. Open one and give it a Domain, or leave it. On Home's Domains tab before 0.19.0 (CC-433) |
| 4 | Projects by goal | Which projects serve each goal? | Board | Archived is unchecked · Status is not Done · Status is not Cancelled | Priority (High→Low) | Goal (show "No goal") | Name, Status | Spot projects with no goal, and goals with no project |

**Progress as a bar:** click Progress → *Show as* → **Bar**, color green, show the number.

---

## 6. Review (retired in 0.16.0)

There is no Review page or Review database since 0.16.0 (decision 0096): the week's review is an Inbox row, Kind Weekly. Since 0.17.0 you decide its actions and clean-up items in that row, by ticking them ([below](#the-weekly-row), decision 0110); everything else the brain proposes you decide in your Claude Code or Codex session ("what needs my decision"). A space built before 0.16.0 archives both with [migration 0027](migrations/0027-one-place-to-decide.md). The section number stays, so the references to §9 hold.

### The weekly row

Claude Code or Codex writes the row, when the weekly review runs on its schedule or you say "weekly review", and does its clean-up. Nothing to build: the row is an Inbox row of Kind Weekly, shown in Home's view What's in my inbox? (view 5b) until it is Done. It adds no property, option, view or database (decision 0110 §1). The brain writes its page body in two parts:
- **Your week:** In short, Highlights, Done this week, **Actions** (at most 5 to-dos, `A1 · <what the brain will do on your tick>`), Focus first, and **Waiting for you** (how many decisions wait in your agent session).
- **Clean-up:** **Already cleaned** (what the weekly run did on its own, each a to-do `U1 · … · tick to undo`), then **For you to tick** (at most 10 to-dos, `C1 · <the change> · recommended: …`).
- Under each Action and each item to tick: a toggle **Show the change**, with the before and after, and an empty line **Your note:**.

How you use it:
1. Read it. If you like, ask Notion Brain Assistant "Run Weekly review" to read it with you: an optional companion that only reads the row, explains each item and decides nothing.
2. Tick what you agree with. To change an item, write what you want on its **Your note:** line: that item waits for your next session in Claude Code or Codex, where your agent reads your note with you. Tick a `U` item to undo what the run did.
3. Set the row's Brain Status to **Ready**. The next catch-up, on its schedule or asked for, applies each plain tick after checking that nothing changed since the row was written (an item that changed isn't applied, and the catch-up's report names it). One kind waits: from 0.24.0 a ticked change to a fact waits for your session when others can edit your space, or while you haven't said whether they can. An item you left unticked is declined for now, once nothing else in the row waits; until then you can still tick it. The row turns **Done** once nothing in it waits.

The ticks, your notes and Ready are yours: neither the brain nor Notion Brain Assistant ticks, unticks or writes a note, and every publish of the row keeps them as you left them. Anything else you write on the page is replaced at the next publish. A row you never set Ready hands its open items to next week's row, which says where they went. **Waiting for you** is decided in your agent session: say "what needs my decision".

Example (synthetic): in *Week of 9 Nov 2026*, you tick `A3 · Draft a Document on pricing tiers` and `C1 · Merge "Acme Corp" into "Acme"`, write "only for the 2027 releases" on C4's Your note line, leave C2 unticked and set the row Ready. The 07:30 catch-up drafts the Document and merges the two, and leaves C4 for your next session; C2 stays open meanwhile, so you could still tick it. In that session you answer C4, C2 is declined, and the row turns Done.

---

## 7. Knowledge (what the brain knows)

**Job:** find what the brain learned and what you kept, and people and organisations, in Easlo's Notes Dashboard pattern: one tab per database, and inside each tab one linked view with several views (Recent, Current, History).

| Tab | View name | Layout | Filter | Sort | Group | Show | Use case |
|---|---|---|---|---|---|---|---|
| Documents *(Documents)* | What did we keep? | List | Lifecycle is not Archived · Origin is not Report | Last edited time, descending | — | Name, Project, Summary | Documents (0049): whole inputs, the parts you asked for (requirements, price lists), and pages promoted from decisions (asked in your agent session), kept up to date as new versions arrive |
| Documents *(Documents)* | What did we learn? | List | Origin is Learned and Lifecycle is not Archived | Created time, descending | — | Name, Project, Summary | Ideas, methods and definitions the brain learned from your documents and meetings (0071; Concepts before 0.9.1) |
| Documents *(Reports)* | Which reports do I have? | List | Origin is Report | Last edited time, descending | — | Name, Project, Area, Refresh asked, What to fix | Your living reports, one per subject (0045, 0071). Open one to refresh it or say what it gets wrong |
| People | Who's who? | Gallery (small cards) | Lifecycle is not Archived | Name | *(Orgs)* Org | Name, Role, *(Orgs)* Org | Find a person by company and role |
| People | Who's disputed? | List | Lifecycle is Disputed | Name | — | Name, Summary | People records you marked as wrong |
| Orgs *(Orgs)* | Which clients do I have? | Table | Relationship is Client · Archived is unchecked | Name | — | Name, People, Projects | Your clients with their contacts and projects |
| Orgs *(Orgs)* | Who else do we work with? | Table | Relationship is not Client · Archived is unchecked | Name | Relationship | Name, Relationship, People | Prospects, partners, suppliers and your employer |

There is no Decisions or Questions tab since 0.16.0 (decision 0099): a project's decisions and its open questions and risks are in its Brief and Decision log, and the ones you follow up are tasks of Kind Question or Risk. The Inbox tab (What came in?) went in 0.20.0 (0136 §5): Home's Came in lists what the brain took in, and each project's Inbox tab what came in for it. There is no Notes database on purpose: notes typed there would never reach the brain. Quick notes go to the Inbox, and notes about a record go in its "My notes" toggle.

---

## 7a. Sort (put each row in its place)

**Job:** one place to go and put open rows in their place: fill in the Area, or whatever else a row lacks (0.20.0, [0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §1). A row with no Area is on no area home and no Domain home (decision 0120 §1).

**Layout:** the Space pattern ([How a Space is arranged](#how-a-space-is-arranged)): the narrow left column holds the Home button, then the synced navigation, and the right column one tabs block, with no heading above it. The tabs, in this order, each holding one linked view, List layout, with *Show database title* off. The views keep the numbers and names 0120 gave them (decision 0120 §7); Home's left column held them as **Needs a place** in 0.19.0.

| # | Tab | View name | Database | Layout | Filter | Sort | Show | Use case |
|---|---|---|---|---|---|---|---|---|
| 8b | Meetings | Meetings with no place | Meetings | List | Area is empty · Brain Status is Done · Date is within the past 90 days | Date, descending | Name, Date, Project | Meetings the brain took in and couldn't place. One not taken in yet never shows here |
| 8c | Inbox | Captures with no place | Inbox | List | Area is empty · Brain Status is Done · Kind is not Ask, Catch-up, Weekly or Changed · Created is within the past 90 days | Created, descending | Name, Kind | What came in with no Area. A fresh capture never shows here |
| 8d | Documents *(Documents)* | Documents with no place | Documents | List | Area is empty · Origin is not Report · Lifecycle is not Archived | Last edited time, descending | Name, Origin, Project | Documents on no area home |
| 8e | Projects | Projects with no place | Projects | List | Area is empty · Status is not Done · Status is not Cancelled · Archived is unchecked | Name | Name, Status | A project the brain can't take in until it has an Area (sync's `MISSING_REQUIRED`) |
| 8f | Goals *(Planning)* | Goals with no place | Goals | List | Area is empty · Status is not Achieved · Status is not Dropped · Archived is unchecked | Name | Name, Status | As for projects: a goal needs an Area to come into the brain |
| 8a | Tasks *(Tasks)* | Tasks with no place | Tasks | List | Area is empty · Status is not Done · Status is not Won't Do | Due, ascending | Name, Project, Due | Open tasks on no area home. A task with a Project gets its Area at the next catch-up (spec/capture-and-review.md §6.5); the rest wait for you or the review's suggestion |

A tab of a module you left off is left out. The Meetings and Inbox filters use Notion's relative date filter, *within the past 90 days*. **Your own tasks database** (0018): the Tasks tab filters on your Area, Done and Won't Do names; with no Area relation, leave the tab out. Each tab is an empty list once every open row has a place. Open a row and set its Area, or let the next review suggest one (spec/assistant.md §3.3, `no_area`).

---

## 8. Archive (under System)

**Job:** find what's finished without cluttering the Spaces. A page named "Archive" on System, linked from the navigation, with one tab per database. Its narrow left column is a Space's: the Home button, then the navigation ([How a Space is arranged](#how-a-space-is-arranged)). In a space migrated to 0.16.0 it also holds the archived Review, Decisions and Questions databases, as full pages, with no tab. The tabs run in the author's order, Documents second (0.20.0, [0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §5; before 0.20.0 Documents came after Areas).

| Tab | View name | Database | Layout | Filter | Sort | Show |
|---|---|---|---|---|---|---|
| Projects | What's finished? | Projects | Table | Status is Done **or** Status is Cancelled **or** Archived is checked (filter group joined with Or) | Dates (end), descending | Name, Dates, Status |
| Documents *(Documents)* | Which documents are archived? | Documents | List | Lifecycle is Archived | Name | Name, Project |
| Goals *(Planning)* | Which goals are closed? | Goals | Table | Status is Achieved or Dropped, **or** Archived is checked | Deadline, descending | Name, Status, Deadline |
| Areas | Which areas did I close? | Areas | List | Archived is checked | Name | Name |
| People | Who is archived? | People | List | Lifecycle is Archived | Name | Name, Role |
| Orgs *(Orgs)* | Which orgs are archived? | Orgs | List | Archived is checked | Name | Name, Relationship |

---

## 9. Database page layouts

Notion lets you shape how each database page opens. Set it once per database: open any row as a full page → `•••` → **Customize layout**. It applies to every page of that database.

- **Heading:** the title plus pinned properties, left to right. Pin what *you* change; keep it to 2–4 so nothing falls into the side scroller.
- **Property group:** placed in the **main** page area or the **details panel**; pinned properties leave it. A layout may hold several groups, each of which can be collapsed (the Areas layout does, from 0.19.0).
- **Hidden:** shown only on *Show all properties*.
- **Backlinks:** *Show always*, *On hover* or *Off*.

**The rule** (decision 0048; docs/notion-space-design.md §3.15): what you act on is **pinned in the heading**; what the brain wrote comes next, in the property group; system fields (Brain ID, Last Synced, timestamps) are **hidden**. Relations the template already shows as linked views (meetings, tasks) stay in the panel, out of the way. A property of a module you left off isn't there: skip it.

**Buttons** (decision 0048) are properties too, so they go in the heading; the box each one ticks goes at the top of the property group (#144). The API can't create them; add each by hand: database `•••` → Properties → **New property** → **Button**, action **Edit property** on **This page**:

| Property name | Button label | Database | Action | Module |
|---|---|---|---|---|
| Keep | Keep as document | Inbox | Document asked → checked; Brain Status → Ready | Documents |
| Keep | Keep as document | Tasks | Document asked → checked (nothing else: decision 0100) | Tasks (the brain acts on it with Documents on) |
| Update | Refresh report | Documents (on the Inbox before 0.9.1, 0071) | Send message to Notion Brain Assistant (0054; before 0.8.0: Refresh asked → checked). Refresh asked is now ticked by hand to queue a full refresh | Reports |
| Tidy | Tidy capture | Inbox | Send message to Notion Brain Assistant | core |
| Write | Write up | Documents | Send message to Notion Brain Assistant | Documents |
| Accept | Accept | Documents | Accepted → checked; Accepted at → now: a write-up or a refreshed report (0071; Accept write-up on Documents and Accept refresh on the Inbox before 0.9.1) | Documents |
| Archive | Archive this | Domains, Areas, Goals, Projects, Orgs | First **Show confirmation dialog** (`Archive this? It leaves your views. Untick Archived to bring it back.`, options Archive and Cancel), then Archived → checked (0.19.0, decision 0119 §2). Unticking Archived brings the row back | the database's |

The name and the label differ, so the layout doesn't show the same text twice (#144). The brain reads the boxes the checkbox buttons tick (and Accepted and Accepted at), never a button.

**The Notion Brain Assistant buttons (decision 0054)** use the action **Send message to** → Notion Brain Assistant. The page a button sits on is not identified implicitly (verified for Tidy capture on a test Inbox row; that nothing else is passed is an inference, and the Write up and Refresh report messages are not yet run, docs/notion-space-design.md §3.16), so each message names the skill, references the row with an @ mention of **This page**, carries your confirmation and says what not to touch (verified on a test row, docs/notion-space-design.md §3.16). Type `@` and pick the current page where `@This page` is shown below:

| Button | Message |
|---|---|
| Tidy capture | `Run your Tidy capture skill on this Inbox page: @This page. I confirm: replace the text below the title with the rewrite, as the skill says. Do not change the title, Brain Status or any property.` |
| Write up | `Run your Write up skill on this Documents page: @This page. I confirm: do it as the skill says. Do not change any property or any other page.` |
| Refresh report | `Run your Refresh report skill on this report: @This page. I confirm: add or replace the Proposed refresh toggle as the skill says. Do not change the report's text outside it, or any property.` |

**Select your own agent** (decision 0103 §1). In **Send message to**, select the Notion Brain Assistant you created in your workspace: a duplicate of the template never carries a configured agent, so in a duplicate each of the three buttons is opened (database ••• → Properties → the button) and your agent selected, as **First things first** lists. Selecting the agent says who receives the message; the **@This page** in the message says which page it is about: keep the message as it is, one never replaces the other. The buttons that message Notion Brain Assistant need Notion's Business or Enterprise plan with Notion credits, as Notion Brain Assistant does (decision 0101 §7). A message without the page reference makes Notion Brain Assistant stop and say so. A message carries the confirmation for its skill's page text only, never a yes to set a field: Notion Brain Assistant sets your operational fields only in its chat, after your yes to the change it names with its value (decision 0101 §3, docs/notion-space-design.md §2). The Accept button uses **Edit property** on **This page**: Accepted → checked and Accepted at → Now.

| Database | Heading (in order) | Property group: where · order | Hidden | Backlinks | Why |
|---|---|---|---|---|---|
| Areas | At a glance, *(Domains)* Domain, Archive | Panel, in collapsed property groups · Meetings to review, Due, Summary, People via projects, Clients via projects, Goals, Projects, Meetings, Documents, Inbox, Tasks, Factories, Archived, Workflow, Work type, Logging level, Log artifacts | Brain ID, Last Synced | Off | The area's home (0050), in the author's layout from 0.19.0 (CC-433): its counts as one line in the heading, with its Domain; everything else collapsed, and in its tabs ("The Areas page template", below). Its **Area brain brief** toggle ("Brief" before 0.19.0) is the brain's: its weekly read first, then the facts (0121; spec/schema.md §16.3.1) |
| Goals | Alert, Status, Progress, Countdown, Archive | Panel · Deadline, Why, Area, Domain, Key Results, Projects, Summary, Archived | Brain ID, Last Synced | Off | Progress and status at a glance |
| Key Results | Progress, Current, Target | Main · Goal, Kind, Start, Unit, Done, Due | — | Off | No body; you edit Current in the heading |
| Projects | Alert, Status, Priority, Countdown, Task Progress, Archive | Panel · Dates, Key Facts, Client, Area, Domain, Goal, People, Summary, Archived, Meetings, Documents, Inbox, Tasks, Factories, Workflow, Work type, Logging level, Log artifacts | Brain ID, Last Synced, Last edited time | Off | Body = the tabs block, then the Project brief and Decision log toggles ("Brief" before 0.19.0; "The Projects page template", below); Key Facts first in the panel. The Workflow settings close the panel (decision 0059) |
| Meetings | Alert, Brain Status, Date, Project | Panel · Attendees, Area, Domain, Tasks | Brain ID, Ingested At | Off | Brain Status is the one field you change per meeting |
| People | Alert, Role, Org | Panel · Email, Projects, Meetings, Sources, Tasks, Summary, Lifecycle | Brain ID, Last Synced | On hover | Who they are and where they work |
| Domains | Archive, Archived | Panel · Areas, Org, Summary | Brain ID, Last Synced | Off | No Type (decision 0105): a Domain's Name and Summary say what kind of context it is. The body is the Domain's home (§9a) |
| Orgs | Relationship, Website, Archive | Panel · Meetings via projects, People, Projects, Summary, Archived | Brain ID, Last Synced | On hover | — |
| Inbox | Alert, Keep, Tidy, Brain Status, Project, Area | Main · Domain, Document asked, Only keep, Kind, Changed from, What changed, Summary, Documents, People, Tasks, Report | Brain ID, Last Synced, Created | Off | What came in, and what the brain made from it. The body is the brain's digest, and the "Full text" toggle when you chose it (0043); on a changed version (Kind Changed), the text you check (0098 §4) |
| Documents | Alert, Write, Update, Accept, Lifecycle, Project, Area, Sources | Panel · Domain, Accepted, Accepted at, Refresh asked, What to fix, Asked in, Task, Origin, Summary, Favorite | Brain ID, Last Synced, Created time, Last edited time | Show always | The body is brain-written, or yours on a promoted Document (0049) |
| Tasks | Alert, Keep, Status, Due, Kind | Panel · Document asked, Countdown, Project, Area, Domain, Factory, Agent, People, Meeting, Source | Brain ID, Last edited time | Off | Only if you use the default Tasks database |
| Factories | Workflow, Area, Projects | Panel · Domain, Tasks, Overview as of, Archived | Brain ID, Last Synced | Off | The Overview and your board are the page (§9b). Pause work there with Workflow |

**Alert and Archive (0.19.0, decisions 0119 §1, §2, 0120 §3; [migration 0032](migrations/0032-alert-archive-cancelled-people-countdown-and-needs-a-place.md) A8).** Alert is the first pinned property wherever a database has it, and shows nothing once the row is complete, or closed (a project Done or Cancelled, a task Done or Won't Do, a goal Achieved or Dropped, an archived document). The Archive this button is pinned last on Goals, Projects and Orgs, after At a glance on Areas, and before Archived on Domains; Factories, People and Documents have none.

**Domain on Projects, Meetings, Documents, Tasks, Inbox, Goals and Factories** (decisions 0105, 0113, 0114) is the rollup of Prompt 3: Notion computes it from the Area, and you never edit it. With the Domains module on, it sits in the property group right after Area (on Documents, Inbox and Factories, first in the group, since Area is pinned); with it off, hide it.

**Hide system properties everywhere.** Brain ID, Last Synced, Created time and Last edited time are plumbing (owner "system"). Hide them in every view and layout, except where a view lists one to show (for example Last edited time in "Which projects have gone quiet?"). Don't delete them, because the brain matches records by Brain ID.

### The Areas page template (0.19.0, the author's layout; CC-433, decision 0121 §7)

Open **Areas** → the **New** arrow (▾) → the default template → **Edit**. In the heading, **At a glance** and, *(Domains)*, **Domain** (the layout above). First, a callout holding five columns of equal width, one button in each (0.20.0, below). Then one tabs block (`/tabs`), the tabs in this order, each labelled with its name and holding one linked view with *Show database title* off, filtered by **Area** is **This page** (on Factories, **Area** contains **This page**), with the views the area home's stacked sections had before 0.19.0. Last, a toggle heading 2 **Area brain brief** holding one empty paragraph, outside the tabs.

| Tab | Database | Views (filter, besides Area is This page) | Sort | Show | Module |
|---|---|---|---|---|---|
| Projects | Projects | Active (Status is Active) · Planned (Status is Planned) · Done (Status is Done) | — | Name, Status, Countdown | core |
| Goals | Goals | Goals (Status is Active) | — | Name, Progress, Countdown | Planning |
| Tasks | Tasks | Open (Status is To Do or Doing) · Waiting On (Status is Waiting On) · Done (Status is Done) | — | Name, Project, Due | Tasks |
| Meetings | Meetings | Upcoming (Date is on or after today, Date ascending) · Past (Date is before today, Date descending) | as in each view | Name, Date, Project | core |
| Documents | Documents | Documents (Origin is not Report) | Last edited time, descending | Name, Summary, Project | Documents |
| Factories | Factories | Factories (Archived is unchecked) | Name | Name, Workflow | Factories |

- **Documents leaves reports out**, as "What do we know?" did: a report is in Knowledge → Documents, "Which reports do I have?", which shows its Area.
- **Factories** had no section on the area home: its tab takes the Domain home's Factories filter (§9a), without the Area column.
- **The buttons** (0.20.0, [0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §3; docs/notion-space-design.md §3.15), in the callout above the tabs, in this order, each a button block (`/button`) with *Open page after creation* on, adding a page with **Area** = **This page** (offered while you edit the template; every row a button creates on an area made from the template gets that Area, the author's test of 2026-12-07):

  | Button | Action | Module |
  |---|---|---|
  | New project | Add page to *Projects*, Area = This page, Status = Planned | core |
  | New task | Add page to *Tasks*, Area = This page, Kind = Task; Status keeps the database's default (To Do) | Tasks |
  | New meeting | Add page to *Meetings*, Area = This page, Date = today; Brain Status stays New | core |
  | New goal | Add page to *Goals*, Area = This page, Status = Active | Planning |
  | Quick capture | Add page to *Inbox*, Area = This page, Kind = Capture, Brain Status = **Ready**: the next catch-up takes it in (0048) | core |

  A button of a module you left off is left out, with its column. **Your own Tasks database** (0018): New task adds the page there, sets your Kind to Task if you mapped one and your Area relation to This page.
- **Gone from the template:** "What needs me here?" (Today, Meetings to review and Inbox: what needs you is on Home), "What came in?" (on each project's Inbox tab, and in Home's Came in), "Reports" and "My notes". Before 0.19.0 the page held them as stacked sections, each under a question heading.
- A tab of a module you left off is left out. **Your own Tasks database** (0018): use your Status, Done and Won't Do names, and your Area relation; with none, leave the Tasks tab out.
- **An existing Area page** keeps its body: rebuild it by hand from this table, or have the agent apply the template (docs/notion-space-design.md §4.1; migration 0032, B7). Nothing deletes your My notes. It gets the buttons the same way: by hand, each with Area set to that page, or with the template applied ([migration 0033](migrations/0033-sort-home-on-the-top-page-the-areas-buttons-and-no-example-rows.md), A5).

### The Projects page template (0.19.0, the author's layout; CC-433)

Open **Projects** → the **New** arrow (▾) → the default template → **Edit**. First one tabs block (`/tabs`), the tabs in this order, each labelled with its name and holding one linked view with *Show database title* off, filtered by **Project** is **This page** (on People, **Projects** contains **This page**), with the views the project page's stacked sections had before 0.19.0. Then, outside the tabs, a toggle heading 2 **Project brief** and a toggle heading 2 **Decision log**, each holding one empty paragraph, and then a gray line: `The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo.`

| Tab | Database | Views (filter, besides Project is This page) | Sort | Show | Module |
|---|---|---|---|---|---|
| Inbox | Inbox | Inbox | Created, descending | Name, Kind, Summary | core |
| Tasks | Tasks | Open (Status is To Do or Doing) · Waiting On (Status is Waiting On) · Done (Status is Done) | — | Name, Due, Status | Tasks |
| Meetings | Meetings | Upcoming (Date is on or after today, Date ascending) · Past (Date is before today, Date descending) | as in each view | Name, Date, Brain Status | core |
| People | People | People | — | Name, Role | core |
| Documents | Documents | Documents (Origin is not Report) | Last edited time, descending | Name, Summary | Documents |

- **No Reports and no My notes** in the template: a report is in Knowledge → Documents, "Which reports do I have?". The brain creates a project's page from this template and waits for its **Project brief** and **Decision log** toggles (spec/cli.md §5.14.4), so it stays the Projects default, and the toggles stay outside the tabs.
- A tab of a module you left off is left out. **Your own Tasks database** (0018): use your Status, Done and Won't Do names and your Project relation.
- **An existing Project page** keeps its body, My notes included: rebuild it by hand, or have the agent apply the template (docs/notion-space-design.md §4.1; migration 0032, B7).

## 9a. The Domains page template: a Domain's home (decisions 0105, 0113 §8; the layout from 0.19.0, [0120](../decisions/0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md) §5)

*(Domains)* A Domain's page is that Domain's home: its areas, then its projects, goals, tasks, meetings, factories and documents, and what it has closed. It is a page template, so it is built by hand. Open **Domains** → the **New** arrow (▾) → the default template (create one if there is none, and set it as the default) → **Edit**. Under the title, the page shows **Areas**, with Orgs **Org**, and **Summary**, and no Type. Then the blocks below, in this order. **Every filter also holds the Domain filter:** **Domain** contains **This page**.

| Block | View name | Database | Layout | Filter, besides **Domain** contains **This page** | Sort | Show | Module |
|---|---|---|---|---|---|---|---|
| Areas | Areas | Areas | Gallery, *Card preview* None | Archived is unchecked | Name | Name, At a glance | core |
| Tabs: Projects | Projects | Projects | List | Status is Planned, Active or On Hold · Archived is unchecked | Name | Name, Status, Area, Countdown | core |
| Tabs: Goals | Goals | Goals | List | Status is Not Started or Active · Archived is unchecked | Deadline, ascending | Name, Progress, Countdown | Planning |
| Tabs: Tasks | Tasks | Tasks | List | Status is not Done · Status is not Won't Do | Due, ascending | Name, Project, Due, Area | Tasks |
| Tabs: Meetings | Meetings | Meetings | List | Date is within the past month, **or** Date is on or after today | Date, descending | Name, Date, Project | core |
| Tabs: Factories | Factories | Factories | List | Archived is unchecked | Name | Name, Area, Workflow | Factories |
| Tabs: Documents | Documents | Documents | List | Origin is not Report · Lifecycle is not Archived | Last edited time, descending | Name, Origin, Area | Documents |
| Tabs: Archive | Closed projects | Projects | List | Status is Done or Cancelled, **or** Archived is checked | Last edited time, descending | Name, Status | core |
| | Closed goals | Goals | List | Status is Achieved or Dropped, **or** Archived is checked | Last edited time, descending | Name, Status | Planning |
| | Archived factories | Factories | List | Archived is checked | Last edited time, descending | Name, Area | Factories |

- **Areas** is a gallery under the page's properties: one card per Area of this Domain, showing At a glance ("all clear", "1 due"); click a card for that area's home.
- **The tabs** are one tabs block (`/tabs`), one tab per row above, in that order, each tab labelled with its name and holding its linked view with *Show database title* off. **Archive** holds its three views, each with its database title shown.
- **Domain** is the rollup on each database; on Areas it is the relation Areas · Domain. *This page* is offered in the filter's value menu only while you edit a page template: **build the views in the template**, not on a Domain page, or the filter can only name one Domain by hand.
- A tab of a module you left off is left out. **Your own Tasks database** (0018): use your Status, Done and Won't Do names, and leave the Tasks tab out when it has no Domain.

**What is on it:** a row whose Area has this Domain. A row with no Area, or whose Area has no Domain, is on no Domain's home: an open row with no Area is in the **Sort** Space (§7a, views 8a to 8f; Home's Needs a place in 0.19.0). A meeting or Document gets its Area from its projects at the ingest, when they share one (decision 0105 §2), and an unfinished task at a catch-up, from its Project or its Factory (decision 0114). Catch-up and Weekly rows have no Area: they are in Home's Inbox view.

**Add a row where its Area is known:** open the Area from the Areas gallery. A row added in a Domain's home has no Area yet, since the Domain is computed, so it leaves the view.

A Domain page made before the template changed keeps its old body: [migration 0031](migrations/0031-domain-homes-factories-and-home-cards.md), part B, gave it 0.18.0's; migration 0032, part B (B4, B5), gives it this one (0120 §5).

## 9b. Factories (decision 0113 §1, §3, §6)

*(Factories)* A Factory is a working folder where agents build. The brain makes its row; you write what you want done there as tasks, and read what is being built.

**The database's views,** on Factories in Brain Data:

| View name | Layout | Filter | Sort | Group | Show |
|---|---|---|---|---|---|
| Open | Table | Archived is unchecked | Name | Area (show "No area") | Name, Projects, Workflow, Overview as of |
| Archived | Table | Archived is checked | Name | — | Name, Area, Overview as of |

**The Factory page's template,** the default, named Factory ([modules/factories.md](modules/factories.md) step 5 builds it):

| Part | What it holds |
|---|---|
| **Overview** | A toggle heading 2, empty in the template. The brain writes in it at the end of each session there and at a catch-up: what is being built, what comes next, what was done lately, with its date. Don't write in it: it is replaced, and never read back |
| **What should happen next here?** *(Tasks)* | An H3 heading, then a linked view of Tasks named Tasks: Board grouped by Status · **Factory** contains **This page**, and (Last edited time is within *Past month* (relative), **or** Status is not Done and Status is not Won't Do) · sort Due, ascending · cards show Name, Due, Project |
| **My notes** | A toggle. Yours |

**Writing a task for a Factory:** add a task in that board (or set **Factory** on any task) and leave it To Do. The next session in that folder lists it and agrees with you how to do it.

---

## 10. Navigation (instead of Prompt 8)

1. **On the "System" page,** create a synced block named "Tier 1 nav": one line of links, Home · Tasks · Meetings · Projects · Plan · Knowledge · Sort · Archive · How it works, unthemed (Tasks with the Tasks module, Plan with Planning). **Home** links the top page, which is Home from 0.20.0, and **Sort** comes right after Knowledge (decision 0136 §1, §2). For questions, use Notion Brain Assistant ([brain-assistant.md](brain-assistant.md)).
2. **Still on "System",** create one synced block per Space, "Tier 2 nav – Plan" and so on. Each lists that Space's view names as links (right-click a view tab → *Copy link to view*), with its own icon and a light background color.
3. **On each Space page,** Sort included, **and on Archive,** add a narrow left column containing: first a button **Home**, with Notion's home icon, whose one action is *Open page* → the top page (Home) (by hand: `/button` → name it `Home`, pick the home icon → **Add action** → **Open page** → the top page; or by Notion AI, Prompt 8), then Tier 1 nav, a divider, then that Space's Tier 2 nav. Home, the top page, gets only Tier 1, in its left column below the Domains callout (§1).
4. **Above each page title,** add a small gray text label with the page name. It's a plain block, not synced.

**Check:** edit Tier 1 on System, and the change appears everywhere.

---

## 11. Done checklist

- [ ] Every Space holds only linked views (plus the buttons on Home); no database lives outside Brain Data.
- [ ] The Meetings Space's "Which minutes need review?" leaves out meetings dated after today.
- [ ] Tasks has the statuses Waiting On and Someday, and the Done tab groups by week.
- [ ] Archive is on System and linked from the navigation, its tabs Projects, Documents, Goals, Areas, People, Orgs (those of your modules).
- [ ] View names match this guide exactly: question marks included in the Spaces, and no question on Home, the Domain home and the Area and Project pages.
- [ ] Home has no Review list, and no page or view shows a Review, Decisions or Questions database; the Tasks Space has no Questions or Risks tab, and Knowledge no Inbox tab.
- [ ] Quick capture creates an Inbox row with Kind Capture and Brain Status Ready; New meeting and New project open a page with the default template.
- [ ] (Tasks) New task, next to New project, opens a new Tasks row with Kind Task, the default Status and no project or due date.
- [ ] Brain ID and Last Synced are hidden in every view and page layout.
- [ ] (Domains) A Domain made from the Domains template is that Domain's home: §9a's headings, in order, with that Domain's rows only; no page or view shows a Domains · Type.
- [ ] Home is the top page, in one layout with Domains on or off: the Domains callout holds its line and your shortcuts; the System callout follows the navigation; the buttons' callout holds five columns, a divider and "What's in my inbox?"; the tabs are Areas, Projects ("What's active?"), Tasks, Documents and Calendar; "What did the brain take in?" is a collapsed toggle heading; there is no Needs you, no Needs a place, no Domains tab and no "What's on today?".
- [ ] Every Space and Archive start their left column with the Home button (Notion's home icon), above the navigation; clicking it opens the top page.
- [ ] Sort, after Knowledge in the navigation, holds one tabs block, with no heading above it: Meetings, Inbox, Documents, Projects, Goals, Tasks (those of your modules); a capture you just made is in none of them.
- [ ] (Domains) (Planning) Plan's Areas tab holds "Which areas have no domain?" below the gallery.
- [ ] A new Area opens with At a glance (and Domain) in its heading, the callout of five buttons (those of your modules; each new row gets the Area), the tabs Projects, Goals, Tasks, Meetings, Documents, Factories, and the Area brain brief last; a new Project with the tabs Inbox, Tasks, Meetings, People, Documents, then Project brief, Decision log and the gray line.
- [ ] (Factories) A new Factory opens with Overview, the board of its own tasks and My notes; a new Area has the tab Factories, and the Projects Space has none (0.20.0).
- [ ] The Projects Space's tabs are Active, Deadlines, By area, Gone quiet, Done, and Done's view is "What's finished?" (Status is Done); the Meetings Space's are Calendar, Review, Upcoming, Ready, Ingested.
- [ ] Editing Tier 1 nav on System updates every Space.
