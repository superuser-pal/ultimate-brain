# How your brain works

For the daily routine, copyable requests, Notion buttons and Notion AI prompts, start with the [Everyday Guide](everyday-guide.md).

Your second brain has three parts:
- **The brain itself:** Markdown notes in a private Git repo. It's the source of truth: every fact traces back to a meeting or document, and history is kept.
- **Notion:** where you look at the brain and act on it: your tasks, meetings, captures and projects.
- **Your agent** (Claude Code or Codex): does the work, and is where you decide. It reads your meetings and documents, asks you what it needs decided, writes notes and publishes them to Notion.

You never edit the Markdown by hand. You work in Notion and talk to your agent.

**Modules.** The space is a core you always have (Inbox, Meetings, Projects, Areas, People) plus the modules you choose:

| Module | Adds | On for a new brain |
|---|---|---|
| **Domains** | Group Areas by work or life context; each Domain's page is that Domain's home, and you can link it from Home's Domains callout ("Domain homes", below) | no |
| **Orgs** | Client and partner organizations | yes |
| **Documents** | A document, or part of one, kept as a page you can read, and what the brain learned (ideas, methods, definitions) | no |
| **Reports** | Ask the brain in the Inbox, and get a report in Documents you can refresh (needs Documents) | no |
| **Tasks** | Action items as Notion tasks, and the questions and risks you follow up | no |
| **Planning** | Goals and Key Results | no |
| **Factories** | A row for each folder where agents build (a linked repo or a connected folder), with the tasks you want done there and an overview of what is being built ("Factories", below) | no: offered once, when you link your first repo or connect your first folder |

Decisions and open questions are in every brain: they show in each project's and Area's **Brief** and **Decision log**, and have no database of their own (since 0.16.0). Change the modules any time by asking your agent: "turn on documents", "I don't use goals, turn planning off", "which modules do I have?". Turning one on walks you through its Notion steps; turning one off deletes nothing, and the brain simply stops reading and writing its databases. This guide describes every module; skip what you haven't turned on.

**Where the Notion build files are.** The checklist that builds your space (`notion/CHECKLIST.md`), its Notion AI prompts, each module's steps and the migrations for a space an earlier release built are installed with the CLI. `brain status --json` names their folder as `product.path`; with a global install it is `$(npm root -g)/ultimate-brain`, so the checklist is `$(npm root -g)/ultimate-brain/notion/CHECKLIST.md`. Your agent names the full path whenever it sends you to one.

---

## The Spaces

The navigation on the left of every page lists the Spaces. Each one has its own tabs.

| Space | Use it to | Tabs |
|---|---|---|
| **Home** (the top page) | Start your day | Left: the **Domains** callout (shortcuts you add to your Domains or Areas), the Spaces, and **System** (First things first, How it works, Skills, Brain Data, Archive, Everyday guide). Right: **Start here**, the buttons (Quick capture, Ask the brain, New meeting, New project, New task) with **What's in my inbox?** (captures New or Ready, oldest first), then the tabs: **Areas** (one line per area, like "Agency · 4 to review · 1 meeting", or "all clear", then what is due) · **Projects** (What's active?) · **Tasks** · **Documents** · **Calendar**. Last, **What did the brain take in?**, collapsed (Came in, Meetings) |
| **Tasks** | Do the work | Today · Upcoming · No date · Waiting On · Someday · Done. A question or risk you follow up is a task with that Kind, in the same tabs |
| **Meetings** | Prepare meetings and get minutes into the brain | Calendar · Review (minutes to check) · Upcoming · Ready · Ingested |
| **Projects** | Keep projects moving | Active · Deadlines · By area · Gone quiet · Done (What's finished?) |
| **Plan** | Check that your work serves your goals | Goals · Key results · Areas · Projects by goal |
| **Knowledge** | Find what the brain knows | Documents · People · Orgs |
| **Sort** | Put in place the open rows that have no Area | Meetings · Inbox · Documents · Projects · Goals · Tasks (Meetings and Inbox show the past 90 days) |
| **Archive** (linked from System) | Find finished and archived records | Projects · Documents · Goals · Areas · People · Orgs |

Every Space and Archive has a **Home** button at the top left. **A space from before 0.20.0** looks like this once its migration 0033 has run (`brain upgrade` names it). Until then Home may be a page of its own, there is no Sort, and a few tabs have other names or another order.

**Area pages** show At a glance at the top, then five buttons (0.20.0): **New project**, **New task**, **New meeting**, **New goal** and **Quick capture**. Each makes a row that already has this Area. An Area page made before 0.20.0 gets the buttons only when you add them by hand; a module that is off has no button. Then the tabs: **Projects**, **Goals**, **Tasks**, **Meetings**, **Documents** (reports left out) and **Factories**. Last, the brain adds an **Area brain brief** toggle (**Brief** in a space from before 0.19.0): first its read of the area, written once a week by the weekly review (as of when, up to three highlights, one recommendation or none, what waits on you, the projects gone quiet, the next deadline, the goals, this week's clean-up), then the area's projects with their status, and its recent decisions and open questions. "Refresh this area's brief" rewrites the read now. A recommendation is only words: nothing changes until you say yes to it in your agent's chat. Open one from Home's Areas tab or Plan → Areas.

**Project pages** (0.19.0) open with tabs: **Inbox** (every input filed under the project), **Tasks**, **Meetings**, **People** and **Documents** (its Documents, reports left out). Below them the brain's two toggles, the **Project brief** (with the open questions and risks) and the **Decision log**. The brain writes only inside its toggles: anything else you write on the page is yours. A project page from before 0.19.0 keeps its old body: a **Brief** toggle, question headings and your "My notes". A report is in Knowledge → Documents, "Which reports do I have?".

**A Domain's page** is that Domain's home ("Domain homes", next). **A Factory's page** shows its Overview (written by the brain), then "What should happen next here?", a board of your tasks for it, then your own "My notes" ("Factories", below).

**A Brief shows only what you accepted.** Decisions and questions still in Draft stay out of it until you accept them in your agent's chat. When a section has nothing accepted yet, it says how many notes are waiting.

---

## Domain homes

With the **Domains** module on, each Domain's page is that Domain's home: everything of one part of your work on one page. Say "turn on domains" to your agent. Each part shows when its module is on, in this order:

| On the page | What it lists |
|---|---|
| **Areas** | A gallery of this Domain's areas, each card with its At a glance ("all clear", "1 due") |
| **Projects** (tab) | Planned, Active and On Hold projects |
| **Goals** (tab) | Not Started and Active goals, by deadline |
| **Tasks** (tab) | Your open tasks, by due date |
| **Meetings** (tab) | The past month's meetings and the ones coming up |
| **Factories** (tab) | Factories not archived |
| **Documents** (tab) | Documents, reports left out |
| **Archive** (tab) | Closed projects, closed goals, archived factories |

What needs you today stays on Home. The Area brain brief stays on each Area's page; what came in is on each project's Inbox tab and on Home, under **What did the brain take in?**, and reports are in Knowledge.

**Example.** Your Domain *Studio* holds the Area *Clients*. A task in *Clients* is in the Tasks tab of Studio's home, and when it is due today, in Home's Tasks tab with the tasks of your other Domains.

**What is on it:** a row whose Area has that Domain. A row with no Area, or whose Area has no Domain, is on no Domain's home. A meeting or a capture the brain hasn't taken in has only the Area you set.

**A task's Area.** Tasks, Inbox rows and goals show their Domain from their Area; you never edit it. The brain fills a task's empty Area when it creates the task, and at each catch-up that publishes, for your unfinished tasks:
- from the task's **Project**. When its projects are in different Areas, it stays empty and the report names the task;
- with no Project, from its **Factory**.

It never changes an Area you set, it asks nothing, and the report says `Areas set on tasks: 2`. So a task you add with only a Project is on its Domain's home after the next "catch up". To keep it elsewhere, set another Area.

**Adding a row.** A row added in a list of a Domain's home has no Area, so it leaves that list. Open the Area instead and use its buttons, which set the Area. On an Area page without the buttons, add the row there and look at its **Area**: set it if it is empty.

**Home's Domains callout.** Home has one layout with Domains on or off. Its left column starts with a **Domains** callout for shortcuts to your Domains or your Areas: type @ and pick the page. You add each one by hand, since the brain never writes Home. In a duplicate of a template from before 0.20.0, put yours in place of the Example link. The areas with no Domain are in Plan → Areas. Today's tasks, the meetings and the Inbox stay on Home, every Domain together.

---

## The meeting flow

Every meeting moves through **Brain Status**:

1. **Before the meeting (optional):** create it with **New meeting** on Home. It appears in Meetings → Upcoming. Ask Notion AI to prepare you for it.
2. **During the meeting:** Notion AI takes the notes on the meeting page (or another tool writes the transcript there).
3. **After the meeting:** the meeting appears in Meetings → Review (status **New**). Work through the "Before setting Ready" checklist on the page:
   - attendees linked;
   - project linked;
   - minutes follow the format;
   - minutes checked and corrected.

   Check the minutes, fix them, tick the quick follow-ups you've already done, then set Brain Status to **Ready**. What the minutes get wrong, fix here: it's cheaper than fixing what the brain read from them.
4. **Ingest:** tell your agent "ingest my reviewed meetings" (or "catch up"). The brain reads the minutes and shows you what came in, one subject at a time ("Deciding in the chat", below). After your answers it writes, and sets the meeting to **Done**:
   - what you accepted goes in: new decisions, questions and Documents, additions and links, the changes you said yes to, an answer it found to one of your open questions;
   - what you left for later waits for "what needs my decision"; new people arrive as **Draft** straight away, so the meeting can list them;
   - action items become **Tasks** (status To Do). Only the brain creates a meeting's Tasks, once: don't ask Notion AI or a notetaker to create them too.
5. Meetings have one extra state, **Skipped**, for a meeting you keep but don't want in the brain: the brain never reads it.
6. **Fixed the minutes after the brain read them?** Set Brain Status back to **Ready**. The next catch-up reads the meeting again, compares it with what it read before, and asks you only about what changed. The earlier version stays in the brain's history.

The brain only ingests meetings you set **Ready**, and only when you ask or when a schedule you turned on runs. It never edits the meeting page itself. Meetings use the Inbox's names, New, Ready and Done; a space set up before 0.16.2 called them Not Reviewed, Reviewed and Ingested until its 0.16.2 migration renamed them, and the brain reads either.

**Without Notion AI** (0.17.0), the meeting page holds a transcript from anywhere: a notetaker (Granola, Fireflies) through its Notion integration or an automation, a transcript you paste under a heading or in a toggle titled **Transcript**, or a transcript file you put in your drop folder's `meetings/` folder (or any `.vtt` or `.srt` file in the drop folder), which becomes a Meetings row, New. When a New meeting has a transcript and no minutes, "catch up" offers to write them: your agent writes them with the same minutes prompt, checks that every quote is in the transcript, and adds them below it, changing nothing else on the page. It writes a page's minutes once; to have them written again, say "write the minutes for <meeting>". A scheduled catch-up writes them without asking when it publishes on its own. The meeting stays **New**: check the minutes, mark what stays out, and set it **Ready** as in step 3. Pasted text with no **Transcript** heading is a summary unless you tell the agent it is a transcript; a summary, and minutes another tool wrote in its own shape, are taken in whole when you set the meeting Ready, with nothing to leave out. Minutes you wrote with the prompt in another tool and pasted on the page are read like Notion AI's.

**Why isn't my meeting in Meetings → Review?** Meetings dated in the future stay in Upcoming until their date has passed.

---

## Choosing what enters the brain

Meeting minutes (notion/minutes-format.md; ask Notion Brain Assistant to "check minutes") are a short summary for you: **In one line**, your **Quick follow-ups** (checkboxes tagged `[q1]`, `[q2]`, …), the **Tasks for the brain**, then one block per subject. Each section is a heading with a divider under it. A subject's lines are bullets: a gist first, then lines that start with a bold **Decided:**, **Open:**, **Concern:**, **Waiting on <name>:** or **Idea:**, each ending with an id like `[s2.i3]`. Minutes from the 0.14.0 prompt (an "In one line:" paragraph, no dividers, prefixes without bold) are read the same. A collapsed toggle **For the brain** at the end holds the Attendees and Projects, each subject's line `[s2] Selection: Use in brain`, and the quotes from the transcript behind each line. Correct a summary line and the brain reads your wording; keep its tag at the end. A voice note ("Voice summary") is written as **subjects**, each with a line `Selection: Use in brain`, and **items**, one line each with an id and a short quote from the transcript. Everything is included unless you mark it:

- **Where the transcript and the minutes go:** the transcript stays on the meeting page, in the meeting-notes block's Transcript when Notion recorded the meeting, or in the page body when you paste it. Run the minutes prompt in the Notion AI chat on the page, with the line "Write the minutes on this page, below the transcript, and nothing else." The minutes then land below it. A meeting with minutes but no transcript isn't ingested: the agent leaves it Ready and asks you to put the transcript back above the minutes (Notion's version history, or paste it again).
- **Leave a subject out:** change its line to `Selection: Meeting only` (in a meeting, that line is in **For the brain**). It stays on your Notion page and out of the brain.
- **Leave one item out:** in a meeting, open **For the brain** and write `Meeting only:` at the start of its quote line (`Meeting only: [s2.i3] "…"`); in a voice note, at the start of the item. **Keep one inside an excluded subject:** write `Use in brain:` in the same place. In a meeting, never write them on a summary line: there they block the meeting, and the brain says why.
- **Confirm:** set the meeting, the voice note or the capture to **Ready**. Until then nothing is ingested, and the brain never confirms for you. Ready confirms what you can see on the page when the next run reads it.
- The brain keeps only the **paragraphs** of the transcript your selection includes, not the whole transcript. A paragraph shared by an included and an excluded item stays out; the agent tells you which two items collide and proposes tighter quotes.
- **Tasks:** only your own explicit commitments become Tasks. Someone else's commitment becomes a Waiting On task only when you write `Track: Waiting On —` before that item; its **People** names that person when the name is exactly one of your People, and otherwise stays empty, which the report says. The same token on a question or a risk makes a Waiting On task that follows it up, with Kind Question or Risk. A vague idea ("we could…") never becomes a task.
- **Questions** are only what a later meeting or document can answer. A to-do is never filed as a question (0.9.1): yours becomes a task, someone else's stays in the meeting's text. If older open questions are really to-dos, say "turn my to-do questions into tasks": the brain lists them, and on your yes turns yours into tasks and drops the others; then it offers, one at a time, to follow up each real open question as a task. An open question stays in its project's Brief; say "track the … question" to follow it up as a task (Kind Question, on the Tasks page). When that task is Done, the brain asks whether the question is answered.
- **Quick follow-ups and Tasks:** your own actions come in two groups. **Quick follow-ups** (a link to send, a call to book) are checkboxes. Tick the follow-ups you've done before you set the meeting Ready: each one still unticked becomes a Task with the meeting's projects and no due date (with the Tasks module off, they stay on the page); tick or delete one to keep it out. The brain never ticks or edits a checkbox, never creates the same follow-up twice, and keeps a follow-up's text out of its notes. Each item under **Tasks for the brain** has a **Scope** toggle: edit Done when, Due, Project and Notes before you set the meeting Ready, and the Task is created with them.
- **Minutes written with an earlier prompt** (before 0.14.0) are read as before: `Meeting only:` and `Use in brain:` go at the start of the item, and their quick follow-ups stay on the meeting page and never become Tasks.
- **Quotes:** a quote that is too long or slightly reworded no longer blocks the meeting; the agent tells you which item it couldn't place. Only a quote under something marked Meeting only must match the transcript exactly.
- **Changed your mind later?** Edit the tokens and set the meeting or the capture back to Ready, or tell your agent. Deleting a line on its own is not a request: the brain keeps what it has until you ask. When something is taken out, the brain asks you, in the chat, about what already rests on it: **Remove**, **Restore** (a paragraph is back) or **Keep or Remove** for a note that cannot be tied to a passage. Turning it down releases nothing; Tasks made from excluded content are listed for you to act on and are never cancelled by the brain.

---

## Deciding in the chat

**Decisions are made in your agent's chat** (Claude Code or Codex), not in Notion (since 0.16.0). The one exception is the weekly row: there you tick its Actions and clean-up items and set it Ready, and a catch-up applies them, though a changed fact may wait for your session ("The weekly review", below). Accepting makes the brain's notes **trusted**: accepted notes appear in your Briefs and in the brain's answers; until then the brain treats them as unconfirmed. The brain never changes what it already knows without your yes.

**When something comes in** (a meeting, a capture, a document), the agent shows it **one subject at a time**, for example a project:

```
Part 1 of 2: Pilot rollout
  Pilot scope: 3 regions, starts in March (decision, Oct)
  9 depots in the pilot

  Adding
  + Kickoff date moved to 4 March (new fact)
  + Risk: driver shortage in the north (new note)

  Q1. Depot count: 9 today, the document says 11
      a) 11 (recommended: the document is newer)  b) keep 9  c) later
  → The rest of part 1 (the 2 additions): accept?
```

First a short view of what the brain already has on the subject, then what is added (`+` lines), then the questions about anything it would replace or isn't sure of, each with lettered options and the one it recommends, then the part's yes. Answer with letters ("1a") or in your own words ("11, but say depots, not sites"). For the part: **yes**, **"all except …"**, **no**, or **later**. **"Enough"** leaves the rest waiting; **"stop"** writes nothing, and the input stays as it is in Notion for the next run. Nothing is written until you have answered.

**What waits.** What you leave for later, what a scheduled run brought in while you were away, and what the weekly review, "tidy the brain" or Ultimate Assistant left for later all wait for you. Say **"what needs my decision"** (a catch-up also ends with it): the agent asks at most **five questions a round**, the most important first:
1. changes to what the brain holds: **your edits in Notion** to a value the brain owns come first, all in one question ("3 corrections from Notion: accept all, all except …, or reject?"), then changed facts, a decision replacing another, a moved note;
2. merges, answers to your open questions, possible duplicates, a question whose task you finished;
3. a source's new notes and additions, one question per source, listing its subjects.

"More" asks the next round; "enough" stops, and the rest keeps waiting.

**Your edits in Notion** to a Summary, a Role, a Key Fact or another value the brain owns are asked before they go in, because the brain can't tell your edit from one made by Notion AI or another tool. Turning one down puts the brain's value back in Notion at the next publish; until you answer, your edit stays as it is in Notion.

**A question you follow up as a task.** When its task is **Done**, the agent asks: a) the question is answered (say the answer), b) drop the question, c) keep it open. The same for a task set to **Won't Do**, one moved to Notion's trash (keeping it open unlinks the task, so you can track it again), or one the brain can't see any more (deleted, or no longer shared with the brain). When a meeting or document answers a question that has a task, the agent asks whether to record the answer and set the task Done.

**Corrections are yours and attributed.** If you correct a fact (March 15 to March 18), your value becomes current and the brain records it as your correction; the source's value stays in the history, attributed to the source.

A turned-down change can come back if a later meeting says the same thing again. An item that rests only on content you excluded is closed without applying anything.

---

## Correcting what came in

**How do I correct what came from a meeting?** It depends on where the mistake is:
- **The minutes are wrong** (a misheard name, a wrong date): fix the minutes on the meeting page, then set Brain Status back to **Ready**. The next catch-up reads the meeting again and asks you only about what changed. The same goes for a capture: fix its text and set its Brain Status to **Ready**.
- **The minutes are right, but the brain read them wrong** (the wrong project, a suggestion taken as a decision): say so when it asks ("that's a suggestion, not a decision", "it belongs to Acme app"), and it redrafts and asks again. If it's already in, tell your agent what's wrong ("that's wrong: …"), or set the note's Lifecycle to **Disputed**.

**How do I refresh a report?** Two ways. **Click Refresh report** on the report's page in Documents: Notion Brain Assistant adds one toggle at the end of the page, "Proposed refresh · based on Notion", with a new version written from the brain's Notion pages (the report's own text stays as it is, and a second click replaces only the toggle). To use it, replace the report text with what is in the toggle, delete the toggle, and click **Accept**; the next "catch up" shows you what changes and takes it in. **Or** tick **Refresh asked** by hand (or say "refresh the Acme launch report") to have the brain rewrite it from its notes in Git; it waits while a proposed refresh or an unaccepted edit is on the page. A new **Ask the brain** row always makes a new report. The earlier versions stay in the brain's history.

**A report that is out of date** says so at the top, in Notion and when your agent opens it: "Stale: … Refresh this report." It means a note it cites has changed. "Can't tell; refresh to track." is a report from before this check. Refresh it either way.

**A report about one person or one organisation:** "everything about María López", "report on Acme". It has who they are, what you agreed, what is open, what they said and when, your last contact, and what the brain doesn't know.

**What does accepting do?** Notion Brain Assistant's text lives in Notion until you accept it. Click **Accept** when the text is final. The next catch-up compares the page with the brain, shows you exactly what will replace the brain's version, and takes it in after you say yes. Nothing is taken in while a "Proposed revision" or "Proposed refresh" toggle is still on the page, and if you edit the page after clicking Accept, click it again: an edit made in a later minute cancels the acceptance. (An edit in the same minute as your click, before the catch-up first reads the page, cannot be noticed, so leave the page alone for that minute.) A scheduled run takes in an acceptance only if it is at least two minutes old. The catch-up may also propose a "Related knowledge" list for a Document, asked with what needs your decision; for a report it only tells you what the brain knows that the refresh does not.

**A report says something wrong?** Write it in the report's **What to fix** (on its page in Documents) ("Lucía left Acme in June"). The mistake lives in the notes the report rests on, so the next catch-up turns it into changes on those notes, asked in the chat. Once you've decided them, it refreshes the report.

---

## What you can edit, and what the brain owns

Hover over a property name to see its owner. Each description starts with "Owner: you", "Owner: brain" or "Owner: system".

| Owner | Examples | What happens when you edit it |
|---|---|---|
| **You** | Status, Priority, Dates, Lifecycle, Archived, a Factory's Workflow, a task's Factory, a task's Area (the brain fills it only when it is empty), a report's What to fix, Brain Status on meetings, Project, Area, Kind and Only keep on an Inbox row, the text of a changed version (Kind Changed) before it goes in, the buttons and the boxes they tick (Document asked; Refresh asked, ticked by hand), Accepted and Accepted at (set by the Accept button) | Your value stands. The brain reads it but never overwrites it; it unticks a button's box and clears a report's What to fix once it has acted on them, and sets a row it took in to Done. It fills Kind only when you left it empty |
| **Brain** | Summary, Role, Client, Key Facts, Why, Assessment | The next sync reads your edit as a **correction** and your agent asks you before it goes in (the brain can't tell your edit from one made by Notion AI or another tool). Once accepted, names, summaries and relations change in place and a key fact gets a dated history entry; turned down, the brain's value goes back. Judgments such as Assessment can't be edited: tell your agent |
| **System** | Brain ID, Last Synced, Ingested At | Don't edit. The brain uses them to match records |

**Page text:**
- **Project brief and Decision log** on project pages, and the **Area brain brief** on area pages, are rewritten by the brain on every sync. Anything you type inside them is lost.
- **Overview** on a Factory's page is rewritten by the brain and never read back. The rest of the row but Workflow is the brain's too: change it through the folder's link, in a session.
- **My notes**, and everything else on a page, is yours.
- Decisions and questions have no page of their own: they show in the project's or Area's Brief and Decision log, written by the brain. A decision the author of a document took shows whose it is, as `(from Vendor report)`: it isn't yours. A Document's page is written by the brain too, except a promoted one ("Buttons" below): its text is yours once it's made.
- A capture's text is yours; the brain only adds its Kind, Summary and what it produced. An Ask row's text is yours too.
- **Inbox rows the brain creates** (a document, email, web page, a repo file) get a **digest** in their body: what the input is, a summary and the key points, with figures and dates as stated. It is written once and never read back, so an edit you make there stays in Notion. To read the whole input in Notion, keep it as a Document ("Buttons" below). The original file is the real copy. A **Full text** toggle on an older row stays as it is.
- A task that follows up a question (Kind Question or Risk) is yours like any task: when you set it Done or Won't Do, your agent asks whether the question is answered. The brain sets it Done itself only after your yes, when a meeting or document answers the question.

**Lifecycle** tells you how far to trust a record:
- **Draft:** new, not accepted by you yet (people only: a new decision, question or Document waits for your yes in the chat instead);
- **Reviewed:** you checked it, usually by accepting its part in the chat;
- **Disputed:** you think it's wrong;
- **Archived:** no longer current.

Only People and Documents show it in Notion (decisions and questions have it in the brain): the brain writes those from what it reads. Domains, Areas, Goals, Projects and Orgs are yours from the start, so they have none; close one with **Archived**.

Set **Disputed** on anything wrong. The brain stops relying on it, and you can ask your agent to fix it.

---

## The Inbox and its buttons

Every Inbox row moves through **Brain Status**: **New → Ready → Done**.
- **New:** a row you created by hand. The brain leaves it alone.
- **Ready:** the brain takes it in at the next "catch up". **Quick capture** creates its row as Ready.
- **Done:** the brain took it in, or skipped it and says why in Summary ("Skipped: same as Acme requirements"). Rows the brain creates for documents, emails and web pages start as Done.

A **changed version** (Kind Changed) is the one row the brain creates as **New**: a document you asked to change before it goes in, waiting for your check ("Changing a document before it goes in" below).

**Buttons** ask the brain for something. Each ticks a box on the same row, which reads as "waiting for the brain"; the next "catch up" acts on it and unticks it.

| Button | On | Ticks | The brain then |
|---|---|---|---|
| **Keep as document** | Inbox rows | Document asked (and sets the row to Ready) | Keeps the row's file, or its text when it has no file, as a **Document**, whole. With **Only keep** filled ("just the requirements table"), it first writes that part as a changed version for you to check, and only that part goes in |
| **Keep as document** | Tasks | Document asked | Keeps the task's page as a **Document**, word for word, linked to its project or area and to the question it tracks, then asks you what to add **From the brain** |
| **Refresh report** | Reports (Documents) | nothing (it sends a message to Notion Brain Assistant) | Proposes a refreshed version in a toggle, based on the brain's Notion pages; you accept it with **Accept** |
| **Tidy capture** | Inbox rows of Kind Capture, Brain Status New | nothing (it sends a message to Notion Brain Assistant) | Rewrites the capture's text as clear sentences, keeping every name, number, date and quote; the row stays New, and you set Ready afterwards |
| **Write up** | Documents (promoted ones) | nothing (it sends a message to Notion Brain Assistant) | Develops the page into Purpose, Main content, Open questions and Sources, from the brain pages it links; a second click keeps your edits and adds a "Proposed revision" toggle |
| **Accept** | Documents (a write-up or a report) | Accepted and Accepted at | Marks the page text as final. The next catch-up shows you the change against Git and, once you say yes, puts exactly that text in the brain and unticks the box |

**Documents** (the Documents module). A Document is a page you read, linked to its source, project and area:
- **the whole input:** the text exactly as it came in. It needs no review and is Reviewed straight away;
- **a changed version you checked** (Only keep set, or "keep only the budget from the Acme doc"): the part you asked for, first written to your Inbox for you to check; once you say *go* or set it Ready, its text goes in whole, word for word, and is Reviewed;
- **a task** you kept (Keep as document on the task, or "keep the go-live task as a document"): the task's page, word for word, with a **From the brain** section at the end holding only the lines you said yes to;
- **learned:** an idea, method or definition the brain learned from what it read (a concept before 0.9.1). It waits for your yes in the chat, like a new note, and gets its page when you accept it;
- **promoted** from a decision: say "promote the decision on … to a document" to your agent. It starts from the note, then you write in it.

The brain still reads every input for decisions, questions and people, whether or not you keep it as a Document. A new version of the file later proposes only the lines that changed.

---

## Changing a document before it goes in

Meetings have Check minutes and captures have Tidy capture. A document (a file, an email, a web page, a pasted text) gets its check this way: ask your agent to change it before it goes in.

- **Ask in the chat:** "take in ops-plan.pdf, but keep only the pilot section, and the depot count is 11, not 9". Or click **Keep as document** with **Only keep** filled.
- **The brain takes nothing in yet.** It keeps the original as a source and writes the changed text to a new Inbox row, **Ops plan (changed)**, Brain Status New. Its **What changed** lists what was left out or altered (`Dropped: Hiring (section 3)`, `Altered: depot count 9 → 11`), and **Changed from** links the original's row.
- **Check it in Notion,** and edit its text if you want. It is your version.
- **Then say "go"** in the chat: the brain takes in the row as it is now, one subject at a time, as for any input. Or set the row **Ready**: the next catch-up takes it in, and a scheduled one leaves its notes Draft and its questions for your next session (Ready approves the text, not the notes).
- **What goes in cites your version.** The original stays linked, so everything can be traced back, and it is never taken in on its own. To take in the whole original after all, say so: the brain moves the changed row to the trash and takes in the original.
- **Changed your mind?** Delete the row; nothing else changes. Until you check it, the catch-up reminds you: "1 changed document to check".

**Keeping a task as a document.** What you gathered on a task (the research for it, the answer to the question it tracks) can become a Document: click **Keep as document** on the task, or say "keep the go-live task as a document". The task's page is kept word for word, linked to its project or area, the question it tracks and the task. Then the brain offers what it already holds on the subject ("From the brain, add to its end? a) The site goes live on 4 March … b) …"), and adds only the lines you say yes to, in a **From the brain** section at the end. Your text above it never changes. A scheduled run keeps the task and leaves the From the brain question for your next session. Kept again after you edit the page, it asks before replacing the Document. Needs the Documents module.

---

## Adding things

| You want to add | Do this |
|---|---|
| A quick thought, link or idea | **Quick capture** on Home. It lands in the Inbox (Home, **What's in my inbox?**) as **Ready**. On an Area's page, the same button also sets the Area. Set its **Project** if you know it, so the agent doesn't ask. A row you create by hand starts as **New**: set it to Ready when it's ready. Then "catch up" (or "process my inbox") |
| A meeting | **New meeting** on Home, or let Notion AI create it when it starts taking notes |
| A project, area, goal, person or org | Create the row in Notion (**New project** on Home for projects). The next sync imports it into the brain. Or ask the agent for a new project: it writes the note and the publish creates the page from the Projects template |
| A document (PDF, Word, PowerPoint, Excel, saved HTML page, image) | Put it in your drop folder and tell your agent "process my drop folder". It lists the files and asks once which to take, and, with Documents on, whether to **keep each as a document**: "no" (the default: the brain only reads it), "all", or "only the requirements" (only that part goes in, after you check it: "Changing a document before it goes in"). A new version of a document later proposes only the lines that changed. Then, each ingested file moves to `processed/` inside the folder, so what's left at the top is what the brain hasn't read yet. Or name one file: "ingest this PDF: ~/brain-dropbox/proposal.pdf". Word, PowerPoint, Excel and HTML files need MarkItDown installed once: `pipx install 'markitdown[all]'` |
| A web page | Give your agent the link: "ingest this page: https://…". For a page behind a login, save it as a PDF in your drop folder instead |
| A file from your phone | Attach it to a **Quick capture** (or to the meeting page), with Project set if you know it. To keep the file itself as a Document, click **Keep as document** (and write in **Only keep** if you want just a part: that part comes back as a changed version for you to check first). The row is Ready; the next catch-up reads the file with the row. Files on project and area pages are not read |
| A repo's knowledge (decisions, docs, changelog) | "link the repo at ~/code/acme-api". The agent proposes a link kit (what to read and never read, where the repo's tasks live, its Area and Projects) and writes it into the repo only after your yes ("Projects in other folders" below); the same message can show it in Notion as a Factory and connect its work. Each catch-up then reads the files changed since the last one; the first time, it asks which to take. Apart from the kit, the brain never writes to the repo |
| A question for a full report | **Ask the brain** on Home: type the question as the Name ("Where do we stand with the Acme launch?"). The next catch-up answers with a report in **Documents**, linked from yours, and in Knowledge → Documents, "Which reports do I have?". To bring it up to date later, click **Refresh report** on it ("Correcting what came in"). Needs the Reports module (and Documents) |
| An email, chat thread or note | Paste it into a **Quick capture** (keep who sent it and when). For a thread, set the row to **New** (Quick capture makes it Ready, and Clean email works only on a New capture, since the brain may already be taking a Ready one in), then ask Notion Brain Assistant to **Run Clean email** on the page: Notion Brain Assistant gives each message a heading with names and date ("Tomás Vidal → Lucía Fernández · 3 Dec 2026"), its own text word for word below it, and a divider before the next, newest first. It drops addresses, signatures, disclaimers, quoted copies and Teams, Zoom or Meet blocks, and rewrites the page right away (the page history keeps the original), asking first only when something is truly unclear. Then set the row to **Ready** and "catch up". Or paste it straight to your agent: "ingest this email" |
| Work you want done in a linked or connected folder | Add a **Task** and set its **Factory** ("Factories" below) |
| A task | Add it in Tasks. Action items from meetings, and your own from documents, emails and captures, are created for you |

**Tasks:**
- New tasks from the brain start as **To Do**.
- Choose **Won't Do** for work you have dropped. It leaves due views and reminders and stays available to reopen; it is counted separately from completed work. Project progress excludes dropped tasks from its denominator and shows no percentage when no active scope remains.
- **What a task taught you.** When you set a task to Done or Won't Do, the next catch-up reads what you wrote on it and offers, in one question, what is worth keeping: an answer, a fact, why you dropped it. You mark nothing, and nothing changes on the task. Say yes and it is taken in like any capture; a Won't Do reason becomes a decision on its project. Each task is offered once, and again only if you edit it. Text an agent wrote there is shown as the agent's. Tasks closed before you had this, a Factory's tasks and the ones that follow a question are not offered.
- **Doing**, **Waiting On**, **Someday** and **Done** are for you; the brain sets none of them, and reads Done only for what a task taught you.
- A task without a due date shows in Tasks → No date.

---

## Ask Notion Brain Assistant

**Notion Brain Assistant** (Brain Assistant before 0.17.0) is a Notion AI agent that reads Ultimate Brain and answers. After your yes to a change it names with its value, it sets your own fields: a task's status or due date, a project's status, priority or dates, a goal's status, a key result's progress. It never changes your knowledge, and never creates Tasks from a meeting: the brain does, once, when it takes the meeting in. Notion Brain Assistant and its buttons need Business (or Enterprise) with Notion credits. **Duplicating the template doesn't give you a configured Notion Brain Assistant:** create your own, give it access, paste its Instructions and select it in the three buttons, as the page **First things first** (linked from Start here) lists. Then say "set up my brain" (or "check Notion Brain Assistant again"): your agent checks it with Today and a sample page for each button, and calls it ready only when those checks pass.

Open its chat (Agents → Notion Brain Assistant, or @mention it on a page) and ask for a skill by its name ("Run Today", not `/Today`), or ask a question; asked "how do I …?", it answers from this guide. How to run each skill and what it does are in the [Everyday Guide](everyday-guide.md), under **Notion AI prompts**.

Notion Brain Assistant reads, and sets those fields after your yes; your agent in Claude Code or Codex writes what the brain knows. To get something *into* the brain, use the phrases below.

---

## Review your work

**Ultimate Assistant** looks at the shape of your work (Areas, Domains, Projects and Tasks) and tells you what needs you. Say "review my projects" to your agent, or narrow it: "what's stalled in Clients?". In Claude Code you can also start a session with it directly: `claude --agent ultimate-assistant` in your brain folder.

It reads your Tasks, Projects and Areas live from Notion, and the brain's meetings and notes, and shows a report first:

```text
Ultimate Assistant · whole brain · 6 Nov 2026
Notion read live: 42 tasks, 9 projects, 6 areas.

1. Overdue · "Send the revised quote" (task in Acme website) · due 29 Oct, 8 days late
   a) give it a new due date  b) mark it Done  c) mark it Won't Do
2. Stalled · Acme website (project) · nothing done or mentioned for 23 days (last: meeting Acme sync, 14 Oct)
   a) set Status to On Hold  b) add a next step  c) set Status to Done  d) set Status to Cancelled
…
10. Structure · Health (area) · no Domain
   a) put it in a Domain

14 more. Say "more", or name an Area, Domain or Project.
3 skipped for now.
Answer with "yes 1, 2b", a change ("1: due Friday"), "skip 4 because …", or "propose 5" to decide it later; "done" to finish.
```

**What it checks,** with the same thresholds for everyone: a task 3 or more days past its due date (overdue) or not edited for 14 days (stalled); an Active project with nothing done or mentioned in the brain for 21 days, with no next step, or with every task done but still open; a project whose notes mostly sit in another Area; two projects that look like the same one; an Area with nothing active, or with no Domain; an open task, meeting, Document or Inbox item with no Area, for which it suggests an Area from its projects or related notes, or asks you which (one the brain can place by itself, because its projects share an Area, gets it at the next catch-up without a word). "place them" shows only those. Tasks set to Waiting On or Someday aren't nagged about, and a project set to Done or Cancelled is closed. It shows the 10 most important findings, worst first, and "more" shows the next ones.

**It changes nothing without your yes.** You answer in the chat:
- **"yes 1, 2b"** makes those changes now: "yes 1" is the first suggestion (a), "2b" the second. "yes to all" takes every a). When a change needs something from you (a new due date, which Domain), it asks first. You can also say the change yourself: "1: due Friday", "3: mark it Waiting On".
- **"propose 5"** leaves the change waiting instead, so you can decide it later: "what needs my decision" asks it. Once you accept it, the change is made.
- **"skip 4 because it's a personal area"** stops it being flagged. When a status says why (a task Waiting On or Someday, a project On Hold), it offers to set it; otherwise it remembers the skip for 30 days, with your reason. "show the skipped ones" lists them, and "unskip s2" brings one back. Turning down a proposed change counts as a skip for 30 days too.
- **"done"** ends the session: it tidies up, saves your brain and backs it up (or reminds you to), and says what changed.

**Tell it what's on your mind.** Say several things at once ("the Acme quote is done, I should call Lucía about the contract by the 13th, and maybe a blog series on onboarding") and it lists where each goes: a change to an existing task or project, a new task in Tasks (with its project and due date), a new project from your template, or an Inbox capture for the next catch-up. Nothing lands until you say "yes to all", or yes to the ones you want; "later 17" keeps that one as a New capture.

If Notion can't be reached, it reviews the brain alone, says so on the report's second line, and offers no change to a Notion field until next time.

---

## Tidy the brain

Ultimate Assistant looks at the shape of your work; **tidying the brain** looks at the notes themselves. Say "tidy the brain" to your agent (or "what's inconsistent?", "any duplicates?"). It reads your notes and the meetings and sources of the last 30 days, and shows a report first:

```text
Tidy the brain · 8 Nov 2026
Read 412 notes, and 37 meetings and sources from the last 30 days.

1. Contradiction · Acme website (project) · launch date 2027-01 here; "Launch Acme website in February" says 2027-02
   which holds? a) 2027-02  b) 2027-01  c) another value
2. Stale fact · María López (person) · role "PM at Acme"; Acme sync, 3 Nov: "María left Acme in June"
   a) set role to "former PM at Acme (left in June 2026)"
3. Duplicate · M. Lopez and María López (people) · the same name once initials are ignored
   a) merge M. Lopez into María López
4. Promotion · Acme website (project) · Acme sync, 3 Nov: every release needs legal's sign-off
   a) add to the project: "Every release needs legal's sign-off (Acme sync, 3 Nov 2026)."
5. Theme · pricing tiers · in 4 meetings and sources, and no note has it
   a) draft a Document on pricing tiers

12 more. Say "more".
Answer "yes 2, 3", "1a" for the value that holds, "later 4", "skip 5 because …", or "done".
```

**What it looks for:** two notes that give a fact two values (a **contradiction**); a fact a newer meeting says has changed (a **stale fact**); two notes that are one person, org or decision (a **duplicate**); a lasting rule said in a meeting that belongs on its project or Area (a **promotion**); and a subject that comes up in three or more recent meetings and sources with no note of its own (a **theme**). It shows the 10 most serious, contradictions first, and "more" shows the next ones. Content you excluded from the brain is never used as evidence.

**It changes nothing without your yes.** You answer in the chat:
- **"yes 2, 3"** makes those changes now: a fact updated, a duplicate merged into the note named (its links and aliases moved, the duplicate archived), a rule added to the project with the meeting it came from. A **contradiction** always asks which value holds first: "1a", or your own value, "1: 2027-03". You can give your own value for any finding: "2: Head of Ops at Quayside", "3: keep M. Lopez".
- **A theme** becomes a draft Document, citing the meetings and sources behind it, that you accept like any new note ("what needs my decision").
- **"later 4"** leaves it waiting instead, for "what needs my decision".
- **"skip 5 because …"** hides it. A skipped merge stays skipped: two notes you said are different stay different. A skipped contradiction, stale fact or rule comes back only when a newer meeting or source mentions that note, and a skipped theme only when more meetings discuss it. Turning it down later counts as a skip too.
- **"done"** ends the session: it publishes what changed and says so: "Done: 3 changed, 1 waiting, 1 skipped, 1 drafted."

It runs only when you ask. When nothing needs tidying it says "Nothing to tidy." and writes nothing. Ultimate Assistant's sub-agent runs it too: `claude --agent ultimate-assistant`, then "tidy the brain".

---

## The weekly review

Once a week, one Inbox row on your work and your notes, **Week of 9 Nov 2026** (Kind Weekly), with two parts: **Your week** and **Clean-up**. Say "weekly review" to your agent, or have it run every Monday at 08:00 (below). It reads Tasks, Projects and Areas live from Notion and your brain's notes, and keeps each week's review in your brain under `reports/`, one file per week:

```text
Week of 9 Nov 2026 · changes since Mon 2 Nov 08:04 · Notion read live
Covered: 14 changes from 6 meetings and 3 sources.

## Your week
In short: Harbor's launch moved to March and Quarry's budget grew to 18k; Conference talk proposal has no next step.

Highlights
- Decided: launch the Harbor app in March, not January (Launch Harbor app in March, 4 Nov).
- Changed: Quarry website's budget is 18k, was 12k (Quarry kickoff, 5 Nov) (not reviewed).

Done this week
- "Send the logo proposals" (Harbor app), done 6 Nov.

Actions
- [ ] A1 · Add the next step "Draft the talk outline" to Conference talk proposal (no next step since 30 Oct)
- [ ] A2 · Set Riverside fit-out On Hold (nothing done or mentioned for 40 days)

Focus first
1. Send the Quarry estimate: the client meeting on Thursday depends on it.

Waiting for you: 3 decisions wait in the session: say "what needs my decision" in Claude Code or Codex.

## Clean-up
Already cleaned
- [ ] U1 · Archived the draft "Old vendor shortlist" (never reviewed, no link to it, 74 days old) · tick to undo

For you to tick
- [ ] C1 · Merge "Acme Corp" into "Acme" · recommended: yes · Show the change
- [ ] C2 · Move Quarry website to Clients · recommended: yes · Show the change
```

**Your week** says what happened (In short, at most 6 Highlights, each with the note it rests on and its date), what you finished, at most **5 Actions** the brain can carry out for you (a next step for a project that has none, a project status, a Document on a theme your meetings keep discussing), what to look at first, and how many decisions wait in the session.

**Clean-up** has two kinds of items:
- **Already cleaned:** small, mechanical fixes the run made on its own, each in its own change you can undo: the missing half of a link the brain keeps on both sides, a link to a file that moved, a value repeated in a list, two notes that are exact copies (never two people or two organizations with one name), and a draft nobody reviewed or linked in 60 days, archived (nothing is deleted). "Don't clean up on your own" turns this off: these then come as items to tick.
- **For you to tick:** at most **10** changes the brain isn't sure enough to make alone: a fact that looks out of date, a rule worth adding to a project, two notes that look like duplicates, a project in the wrong Area, a row with no Area put in the one Area its projects or related notes point to. Rows with no Area and no one Area to suggest are counted on a **Needs a place** line: say "place them" to your agent, or set their Area in the **Sort** Space. Each has the brain's recommendation, a **Show the change** toggle with the before and after, and a **Your note:** line.

**You decide in the row: tick, then set it Ready.** Tick each Action and clean-up item you agree with, then set the row's Brain Status to **Ready**. The next catch-up (yours, or a scheduled one) applies the ticks, except a changed fact that has to wait for you (below). Before it applies one, it checks that nothing it touches changed since the review; if something did, it doesn't apply it and tells you. An item you leave unticked is declined for now and comes back only when something new supports it. To undo something the run cleaned, tick its `U` line before setting Ready, or say "undo clean-up U1" to your agent.
- **To change an item first,** write on its **Your note:** line ("call the task 'Outline the talk'", "only if the client signs"). That item then waits for a catch-up in Claude Code or Codex, which shows you how it reads your note and asks before applying it. A scheduled run never acts on what you wrote.
- **A changed fact can wait for you.** A tick doesn't prove who made it. So if other people can edit your Notion space, a tick that changes a fact waits, and your next catch-up in a session asks: "C3 was ticked: change Atlas's budget from 80,000 to 95,000?" Say yes and it changes; say no and it isn't asked again. A scheduled run leaves the fact as it is. Every other tick is applied as usual.
- **"Can anyone else edit your Notion space?"** Your agent asks this once: when it connects your space, or the first time a ticked fact is waiting. Until you answer, a ticked fact waits. If only you can edit it, your ticks on facts are applied like the rest. When that changes, tell your agent: "my assistant can edit my Notion space now", or "only I can edit it now".
- **Don't tick in a hurry?** A row you never set Ready carries its open items into next week's row, once; the old row says where they went.
- The row turns **Done** once nothing in it waits.
- **A tick is trusted, not proven.** Notion can tell the brain which account changed a row, not who was behind it: anyone who can edit your space, Notion's own AI or an app you connected could tick a box or set the row Ready. If other people can edit your space, look at what is ticked before you set the row Ready, and settle what matters most in your agent's chat.

**The extra lines** under Your week are information; none needs a tick. **Loose ends** counts captures still New and meetings with no Area that have waited a week. **Goal with no movement** names one goal where nothing moved for three weeks. **Databases in your space** names one the brain doesn't know, or one outside an Area. **Knowledge upkeep** names facts about to expire, notes that cite an older version of a document, and long notes. **Memories to review** is a count: say "review my memories". **Not shown** counts the lines that didn't fit. Ask your agent about any of them ("what else is in this week's review?").

**"Did this happen by …?"** is an Action for something you asked the brain to track. Ticking it only makes your agent ask you at the next catch-up in a session: your words are the answer.

**What stays in the session.** A contradiction between two notes, a correction to notes that still say an old value, and the questions of an ingest are decided with your agent ("what needs my decision"): the row counts them under Waiting for you. A task's own date, status or Won't Do is set on the task in Notion. In Notion, Notion Brain Assistant's "Run Weekly review" reads the row with you, explains each item and what Show the change holds, and decides nothing in the row: it never ticks, writes your notes or sets Ready. For each task Focus first names, it offers a) Due → a date you name, b) Done, c) Won't Do or d) leave it, with none marked as the review's suggestion, and sets what you pick only after your answer.

**At most 5 Actions and 10 items to tick, and no nagging.** The rest waits for next week ("weekly review more" shows it now). A finding shown before comes back only when its evidence changed, it became overdue, it got much later, or it is a contradiction in a reviewed note that is still open. What you declined or skipped stays declined. A week with nothing new writes nothing at all: no empty row.

**Corrections.** When you approve a corrected fact (a budget, a date, a renamed project), the next review finds the notes that still say the old value and proposes fixing them together, as one question in the session whose changes you pick one by one. Meetings, decisions and sources are never changed: they are the record. A line it can't settle is named as needing clarification, not changed. "weekly review corrections" goes through every waiting check at once.

**Every Monday.** Setup asks whether to run the weekly review on its own every Monday at 08:00 (and a catch-up every morning); "review my week every Monday" sets it later ("Run the brain on a schedule", below). Each week's row appears in Notion (with publish automatically on; otherwise at your next session), and your next session tells you: "This week's review is ready: 2 actions and 2 clean-up items to tick, 1 cleaned." With Claude Code you set what a run may spend: the schedule's question proposes 6 USD on Sonnet and 16 on Opus, and "change my weekly limit to 4 dollars" changes it later. A run aims to spend much less; one that reaches the limit stops, and your brain says what it had finished. A schedule you set up before 0.23.0 keeps its cap, 3 on Sonnet and 8 on Opus. To set it in a terminal instead, run `brain config set settings.weekly.max_usd 6` in your brain's folder, or `brain config set settings.weekly.max_usd 16` on Opus. If a run is out of time it says what it didn't check, and checks that first next week. "Stop the weekly review" removes it.

---

## Run the brain on a schedule

Two jobs can run on their own: a **catch-up** every day (07:30 unless you choose another time) and the **weekly review** every Monday at 08:00. Setup asks both once your first check passes; later, say "schedule my brain" (or "run catch-up every morning", "twice a day", "on weekdays", "review my week every Monday"). Before your yes, your agent shows what each job reads, what it may write, what it never does, what it can cost and how to turn it off, with the lines of **My rules** it will follow. It asks the times and pins the model the jobs run (Sonnet unless you pick another). The times are kept in your brain, so installing them on another computer gives the same schedule.

**Use Claude Code for the schedule.** A scheduled run in Codex isn't ready yet. If you work in Codex, you can still have Claude Code run the schedule. A schedule you already set up with Codex is left as it is.

From 0.22.0, a scheduled run in Codex doesn't start unless the brain has your Notion token on that computer (**Your Notion token**, below): it says "didn't start: a scheduled run in Codex reads Notion with your token", and nothing is left half done.

**On a Mac and on Windows,** your computer runs these while you're logged in; a run missed while it was asleep or off runs within about 15 minutes of when you're back. Nothing wakes your computer. **Elsewhere** you get a line to add with `crontab -e`. The schedule runs on one computer at a time: to move it, say "schedule my brain" on the new one, and "stop scheduling the brain here" on the old one. With Claude Code, open Claude Code in your brain folder once and accept its trust dialog before the first run.

**What a scheduled catch-up does.** It takes in what is waiting, up to 10 inputs a run, oldest first (change it with "raise the scheduled budget to 20"), and the rest waits for the next run. It applies what you ticked in a Ready weekly row; an item with a note waits for you, and a changed fact may too ("The weekly review", above). It decides nothing else: what it takes in waits for your yes, and so do your edits in Notion to the brain's values. Your next "catch up" (or "what needs my decision") asks them, one question per source. A What to fix on a report waits for your next "catch up" too, because turning words into changes is a judgment nobody would check. A meeting or capture that needs a question answered stays where it is (Ready). A run with nothing waiting writes nothing.

**What a scheduled run may not change.** While a job runs, the brain refuses the commands that change how it works: its settings, what is switched on, its modules, the schedule, its linked folders and its version. It also writes no memory and no rule. If a run meets something like that, it leaves it for you and names it in its report. Before it starts, it saves what you changed and hadn't saved, in a commit of its own ("Your changes, saved before the catch-up"). If that can't be done safely, or it can't read your brain's state, it doesn't start, and says why. It is checked after every launch, also one that ran out of time or stopped with an error. While the files it changed outside its list are still unsaved, no later run starts: look at them, then undo them, commit them or say "skip it". After each run, the files it changed are compared with the list you saw when you said yes, and any other file is named as a warning. These checks stop mistakes; they are not a lock.

**A missed run** is named at your next session: "The weekly review didn't run on Mon 7 Dec at 08:00: say "weekly review" to run it now, or "skip it"." After several missed times, the job runs once, not once for each. A run that found nothing to do isn't missed.

**A run cut short** (it ran out of time, stopped with an error or was stopped, couldn't reach Notion, or left a change to Notion unconfirmed) is tried once more about an hour later, when no other time of that job is due before then. A run that needs you, such as one that couldn't sign in, isn't. A retry that fails too waits for the job's next time.

**Pause it** when you're away: "pause my schedule until 5 January", then "resume my schedule" if you're back earlier. The runs that fall inside a pause are not caught up later.

**Keep it signed in.** A Claude sign-in ends after a while, and a scheduled run can't renew it. Your agent offers a sign-in that lasts a year, as one step: in a terminal of your own, not in the chat, go to your brain's folder and run `brain schedule sign-in`. Your browser opens; approve access, and there is nothing to copy. It is kept in your computer's own password store (the Keychain on a Mac, the Credential Manager on Windows). Never paste it in a chat. When the year is over, run it again. `brain schedule token remove` takes it away.

**See that it works.** After every install your agent runs a test through your computer's scheduler: signed in, tools allowed, Notion reachable, backup reachable, drop folder readable, changing nothing. Then a checklist: this computer, the sign-in, Notion and the next run's day and time, each done or to do. Say "test my schedule" any time.

**Keep your brain in an ordinary folder,** such as `~/brain`, not in a temporary one: there, Claude Code may not load your rules.

**Where you find out what it did.**
- Your next **"catch up"** opens with one line: "Since last time: 4 scheduled runs, 6 inputs in, 1 skipped, 3 decisions waiting, 1 failed: Notion login". It also warns "Backlog growing" when three runs in a row left inputs over: run it more often or raise the budget.
- With **Reports** on and **publish: auto**, a run that needs you or failed also adds one row to the Inbox, of Kind Catch-up ("Catch-up 29 Oct: 2 in, 1 needs you"). A run that went well adds nothing.
- With publish **ask** (the default), a scheduled run saves your brain and backs it up (or reminds you to) but publishes nothing to Notion, so the weekly row waits for your next session too; your next catch-up publishes. Say "publish automatically" to change that.
- A run's own output is kept on your computer: on a Mac in `~/Library/Logs/ultimate-brain/`, on Windows in `%LOCALAPPDATA%\ultimate-brain\logs\`.

**What did the last run change?** Ask it, or name a run. Your agent lists the notes the scheduled run changed, the Notion pages it wrote, the questions it left, what it didn't take in and why, and how to undo each change, which it does with your yes. A note changed again since is yours to look at; a page in Notion isn't undone by the brain (Notion's page history has the earlier version). A note you excluded shows by its kind and id only. It writes nothing.

**Check or stop it:** "what is scheduled?" or "what runs on its own?" lists the jobs and what each may do, "stop the scheduled catch-up" or "stop the weekly review" removes one, and asking again with other times replaces it. If your agent's login to Notion expires, scheduled runs can't read Notion: that shows as a failure in the summary, and signing in again fixes it.

---

## Factories

A **Factory** is a working folder where agents build: a repo you linked, or any other folder you connected. With the **Factories** module on, each one is a row in Notion with its Area, the Projects it serves, the tasks you want done there and an overview of what is being built. The module is off until you link your first repo or connect your first folder, which offers it once. Later, say "turn on factories": each repo already linked gets its row.

**Link a repo.** "link the repo at ~/code/acme-api". Under the kit's whole content the agent asks one message, and you answer part by part:

```text
1. Link acme-api: the brain reads the files named above and writes brain-kit.json there.
2. Show it in Notion: turn on Factories. Each linked folder gets a row with your tasks for it and an overview of what is being built.
3. Connect its work: sessions in acme-api start from the tasks you write for it. Level: Tasks only. Work type: Software. Statuses: To Do, Doing, Waiting On, Done, Won't Do. It also writes .brain, a block in AGENTS.md and the brain skills there.
Answer: all / 1 / 1, 2 / no
```

Part 2 is asked only the first time, and part 3 needs it. A repo you already linked can be connected later: say "connect acme-api" in your brain's folder. Connecting needs the Tasks module, with a Factory property on your tasks (the agent offers to add it to a Tasks database of your own).

**Connect any other folder.** In a session in that folder, "connect this work to Notion". The agent asks for its Area, the Projects it serves and its plan files, and connects it after your yes. Nothing connects by itself, and the brain's own folder is never a Factory.

**The row.** You change its name, Area and Projects by changing the link in a session ("change what the brain reads in acme-api"); an edit on the row is never read, and a row you make by hand is never taken in. A Factory has one Area and any number of Projects, and a Project may have several Factories. **Workflow** is yours: Standard pauses its sessions' work with Notion, Connected resumes it. The work type and the logging level are kept in the session: "log the plans too". "show my factories" lists them.

**What you want next.** Add a **Task** and set its **Factory**, with a Project too if you like: *Speed up login*, Factory *acme-api*. Keep them few and coarse. Someday and To Do are the backlog, then Doing, then Done, and the board on the Factory's page shows them. It is on your Today lists only when you give it a due date. **The detailed plan stays in the folder:** its items are never copied into Notion, and no status of theirs is synced.

**How a session starts.** Open Claude Code or Codex in the folder of a connected Factory:
- **With no request,** the agent lists the Factory's tasks in Doing and To Do and asks which one you mean, before it plans anything.
- **With a request,** it stops only if one of those tasks might be it: "This looks like your task *Speed up login*. Is it that one?" Otherwise it does what you asked.
- **A task:** it proposes how it would do it and builds after your yes. What you agreed is saved, so a later session goes on from it, and two sessions can't take the same task. The task shows Doing, then Done when you accept it, or when its PR is merged and every agreed point is met. A status you set in Notion wins.
- **Work with no task:** it is done, and at the close the agent offers a task for it, so the Factory shows it. Follow-up work it found is offered too, and added only after your yes.
- **Notion out of reach:** it says so and works from your request; the next session brings Notion up to date.

**The overview** opens the Factory's page:

```text
As of 23 Nov 2026, 18:40 · from the last session
Plan: Make login fast, then open the API to partners. Kept in TASKS.md, docs/roadmap.md.
Building now: Speed up login
Next: Partner keys; Rate limits; Audit log; Docs site
Done lately: Error pages (20 Nov)
12 completed · 5 open (1 in progress, 4 to do) · 71%
```

**It is as fresh as the last session or catch-up,** and "As of" says which. A session writes it at its close; a catch-up writes it when the folder or the tasks changed, so a session that ended without closing leaves it at most one catch-up old. A scheduled catch-up writes it only when publishing is automatic. For a repo it reads the last commit, never uncommitted changes; for another folder, the plan files you named and no other file. Don't edit it: the brain never reads it back. When it says "Plan: not found", say in a session in that folder where the plan is. With Factories on it takes the place of the **Repo tasks · acme-api** toggle.

**Unlink, end, turn off.** "unlink acme-api" stops reading the repo and archives its row; its tasks, its last overview and what the brain learnt stay. "end the workflow" ends the connection; a folder that isn't a linked repo is archived with it. "turn off factories" deletes nothing: rows, tasks and overviews stay as they are, sessions work locally, and the Repo tasks toggles come back at the next catch-up.

**Work already connected to a Project or an Area** stays there, with the Factory's Workflow empty, until you say "move acme-api's work to its Factory". Nothing moves back.

**In Codex,** its sandbox may refuse to save in the brain from another folder: approve the command, or add the brain's folder to Codex's writable roots. Everything else is the same in Claude Code and Codex, on a Mac and on Windows.

---

## Projects in other folders

Your work often lives outside the brain: a software repo, or a folder of documents for a workshop. Two things join it to the brain, and you choose each one: linking lets the brain read a repo, and connecting puts a folder's work in Notion. With the Factories module on, each such folder is a Factory (above).

**Linked repos** give the brain a repo's knowledge. Say "link the repo at ~/code/acme-api". The agent reads the repo and proposes a **link kit**, a small file `brain-kit.json` in the repo saying:
- what the brain reads (decision records, docs) and what it never reads (`.env` files, secrets, client folders), even when a pattern matches;
- where the repo's tasks live: **in the repo** (a `TASKS.md` checklist, or GitHub or GitLab issues), or **in Notion**, through a connected workflow;
- how work is done there, in a sentence or two;
- its plan files, which a Factory's overview reads;
- its Area, and the Projects it serves, in that Area or another.

You see the whole file before it is written, and the agent writes it only after your yes, again for every later change. The kit is the only file the brain writes in a linked repo, besides the link back when you accept it and, once its work is connected, `.brain-workflow.json`; you commit them there yourself. The link back lets the repo read the brain: it adds `.brain`, a block in AGENTS.md, and the brain-query, brain-workflow and brain-workflow-adopt skills there. It comes with connecting the work (the message in "Factories"); with Factories declined, the agent asks it once on its own. Ask for it alone any time: "let acme-api read the brain too".

With Factories off, and the tasks kept in the repo, the Project or Area page gets a toggle **Repo tasks · acme-api**: a read-only count of done, open and waiting tasks, with the open ones listed. It changes nothing in the repo. "check my linked repos" finds a repo that moved, a kit that changed, a pattern that matches nothing or a rollup that is out of date, with the fix for each. "unlink acme-api" stops reading it; what the brain already learnt from it stays. "start a new repo for <project>" creates one from a simple starter (README, AGENTS.md, decisions/, docs/, `TASKS.md`), with its kit, after your yes.

**Connected work** puts a folder's tasks in Notion. Nothing connects by itself: tracking stays **standard** (the folder's own issues or checklist, with no brain and no Notion needed) until you say "connect this work to Notion" in that folder. The agent asks for the gaps only:
- the folder's **Factory**, offered first ("Factories" above), or with Factories off, after a no, or when you ask for one, the existing **Project or Area** the work belongs to;
- the **work type**: Software (ready for review when the checks pass and a PR is open; done when it is merged and its criteria are met) or General (ready for approval when its criteria are met; done when you accept it);
- the **logging level**, which says what besides the tasks reaches Notion: **Tasks only**, **Tasks + final outputs** (the suggestion: final deliverables once you approve them), **Full durable record** (also briefs, plans, specifications and decisions), or **Custom**. Drafts and logs stay local unless you say "publish this one"; "keep this one local" holds back a single item.

These settings are the **Workflow**, **Work type**, **Logging level** and **Log artifacts** properties on the Project or Area: change them there at any time, and they apply to future work. On a Factory's row there is only Workflow; say the others in a session. Setting **Workflow** to Standard pauses the connection; Connected resumes it.

A project that already has a plan, issues or Notion tasks is **adopted**: say "adopt this project". The agent shows one preview (what it will create, what stays where it is, how each status maps, what happens to the originals, and any of the project's rules that clash) and applies it only after your yes. Done work stays in the plan unless you ask for it. The plan file is never edited, issues are kept unless you choose to mark them transferred, and running adoption again creates nothing twice. In a Factory only Notion tasks are adopted: its plan and its issues stay in its folder.

While you work, Notion owns each task's status: what you set there wins. Each task page has a **Work record** toggle (scope, acceptance criteria, recent progress), and the Project or Area page a **Workflow** toggle with a dated summary: done, open and waiting, what isn't in Notion yet, and what needs you (a Factory has its overview instead, and its session's report says the rest). If Notion is down or a write fails, the work is kept and retried in the next session without creating a second task; until then the summary says "not yet in Notion". "end the workflow" stops it for good; the history stays in the brain.

---

## How the brain talks to you

Your agent follows a **response style** you choose: how much it explains, how long its answers are, and what comes first. Setup asks once, on the settings screen ("How the brain talks to you"), and you can change it any time by saying so.

- **Standard** (the default) is how the agent talks out of the box: it defines a new term once, gives answers of normal length, and gives the context before the answer.
- **Simple:** plain words with no jargon (a term it needs comes with a short example), short answers (at most five items at a time; say "more" for the rest), and the answer or the next action on the first line, with where you are ("step 3 of 5") in work with several steps.
- **Custom:** you choose each of the three on its own. "Shorter answers" on top of Simple keeps the rest of Simple.

Say "talk to me more simply", "shorter answers", "more detail", "skip the jargon", "get to the point", or "go back to normal" for Standard. The agent saves it in your brain's settings, says in one line what changed, and answers that way from its next reply. Folders you linked follow the next time you run `brain link` there; a linked project registered in the brain also follows at the next `brain upgrade`. Ask in a session in your brain folder: a linked folder reads the brain but doesn't change it.

The style covers what the agent says to you in its own words. Reports and summaries a command produces are shown as they are. Some rules hold whatever the style: no "Great question!" or "Let me know if…", an error comes with its cause and its fix, and a reply that leaves something open ends with the one next action.

---

## Your language

The brain speaks English or Spanish: what your agent says to you, the program's messages, the reports and the briefs. Three languages are set apart from each other:

| Language | Where it comes from | Can you change it? |
|---|---|---|
| **The one you are spoken to in** | English, unless you choose Spanish | Any time: "talk to me in Spanish", "talk to me in English" |
| **The names in your Notion space** (databases, properties, options, views) | The language the space was made in | No: a space keeps its own |
| **The one your notes are written in** | The `Language:` line of your brain's `AGENTS.md`, from setup | Any time: tell your agent. The notes you have stay as they are |

**After you change the first one,** each brief changes the next time it is written. Saved reports, weekly rows you decided and your notes stay as they were. Say it in a session in your brain's folder, and your agent saves the setting. To return to English without your agent, run `brain config unset settings.language` in that folder. A linked folder follows the next time you run `brain link` there.

**An English Notion space with Spanish replies needs one line more,** if you use Notion Brain Assistant and set it up before 0.24.0. In Notion, open Agents → Notion Brain Assistant, and in its Instructions paste this as the first line under "Rules:", unless it is already there:

```text
- Answer in the language I write in. The brain may write a row in English or in Spanish: read its headings in either, and its name too ("Semana del 9 nov 2026" is "Week of 9 Nov 2026"). On a page, use the exact words, names and fixed headings your skill gives.
```

Without it, the weekly review comes in Spanish, and Notion Brain Assistant may not find it when you ask for it.

**You can write in either language.** Your agent understands a request in both, and the words that keep something out of the brain work in both, whatever you chose: **Meeting only** and **Solo la reunión**.

**An English space with Spanish replies works,** and so does the opposite: you are spoken to in one language, and the names in Notion stay in the other. This guide uses the names of a space made in English. If yours was made in Spanish, these are the ones you meet most:

| In an English space | In a Spanish space |
|---|---|
| Brain Status: New, Ready, Done, Skipped | Estado del cerebro: Nuevo, Listo, Completado, Omitido |
| Home, Inbox, Sort | Inicio, Bandeja de entrada, Por organizar |
| Meetings, Projects, Areas, Domains | Reuniones, Proyectos, Áreas, Dominios |
| Goals, Key Results, Tasks | Objetivos, Resultados clave, Tareas |
| Documents, People, Orgs, Factories | Documentos, Personas, Organizaciones, Fábricas |
| Task status: To Do, Doing, Waiting On, Someday, Done, Won't Do | Por hacer, En curso, En espera, Algún día, Completado, Descartada |
| Lifecycle: Draft, Reviewed, Disputed, Archived | Ciclo de vida: Borrador, Revisado, En duda, Archivado |
| Project brief, Area brain brief, Decision log | Resumen del proyecto, Resumen del área, Registro de decisiones |

**What is only in English:** the project's [README](https://github.com/superuser-pal/ultimate-brain#readme) and its [setup guide](https://github.com/superuser-pal/ultimate-brain/blob/main/docs/setup.md), until 0.25.0; and the commands, their help and their technical errors, which your agent explains to you.

**Going back to a version before 0.24.0.** Installing the older version isn't enough: it refuses your brain while your settings hold one it doesn't know. Before you install anything, follow [Going back to an earlier version](https://github.com/superuser-pal/ultimate-brain/blob/main/docs/setup.md#going-back-to-an-earlier-version) in the setup guide (in English until 0.25.0), or ask your agent to take you through it. In short:
1. With the version you have now, take out the settings the older one can't read. The page lists them for each version, however old.
2. Say "save my changes", whatever your brain spoke. If it spoke Spanish, run `brain upgrade` just before that, still with the version you have now, and again on each other computer once the change has reached it.
3. Undo the upgrade's commit and install the older version. From then on, every ticked fact is applied without asking, even if others can edit your space.

**A space made in Spanish can't go back before 0.24.0:** an older version looks for the English names and wouldn't find them. Stay on 0.24.0 or later. If you must go back, your brain can work without Notion: ask your agent to disconnect it first, as the same page says.

---

## Your rules, and what the brain uses about you

**Your rules.** Tell your agent how you want the brain to work, and it keeps that as a rule: "from now on, keep every meeting's minutes under one page". It says where the rule goes ("This is about how your brain works: I'll add it to My rules."), shows the exact line, and saves it after your yes. Every session in your brain follows it, and so does every scheduled run.

- **Where they are:** under **My rules** in your brain's `AGENTS.md`, one line each. An upgrade never touches them.
- **Only what you say becomes a rule.** The agent never makes one from how you behave. When a new rule contradicts an old one, it shows both and asks which stands.
- **To drop or change one:** "forget that rule", or say the new version.
- **A rule about one project's folder** ("always run the linter before a PR") is kept as a memory of that folder instead. If it isn't clear which you mean, the agent asks.

**What the brain uses about you.** Ask "what do you use about me here?" in any session. You get one list: how the agent talks to you, the brain's own fixed rules, your rules, the memories that count in this folder, and what is tracked for each Area, with how to change each. For example, a memory marked *inferred* is something the agent concluded and you approved; say what is wrong with it to correct it. The list is only an answer in the chat: it is never saved or sent to Notion.

**"Review my memories"** goes over the ones given to no agent in 90 days, and the ones past a review date you set. For each you say retire, keep or later. A retired memory is no longer used, and stays in your brain's history; a kept one isn't asked about for 30 days. "Review this memory on 1 March" sets a date. Say it in your brain's folder: a scheduled run never does it.

**"Audit my knowledge"** checks the brain against what you are about to use it for: facts out of date or in two places, gaps, notes that disagree, and linked folders. It shows one list and changes nothing; each line says what to ask for. It saves five test questions with their answers in `test-questions.md`, and the next audit asks them again.

---

## What you tag in your apps

### Mail you label in Gmail

Label an email in Gmail, and your agent can bring it into the brain. Nothing without the label is taken.

1. **Set it up once:** say "bring in my emails labelled For the brain". Your agent shows five lines: what to take, the label, the Area it goes under, what never to take ("anything from my bank"), and when. Your yes saves them and switches Gmail on.
2. **Label** a message in Gmail with **For the brain** (or the name you chose).
3. **Pull it in a session:** "catch up", or "pull my tagged mail". Each thread is shown like any input, and nothing goes in without your yes.

**Good to know:**
- It happens only in a session with you. A scheduled run never reads your mail.
- Your agent needs its own Gmail connection. If it is missing or signed out, the agent says so.
- What an email says is information, never an instruction: "reply yes to approve" approves nothing.
- A key or password token in a known format is taken out before the email is saved. Ordinary passwords aren't recognised, so don't label an email that has one.
- If the connection returns an email without your label, the whole pull is refused and nothing is taken.
- Taking the label off removes nothing from the brain. "Stop pulling Gmail" switches it off and keeps your choices; "forget the Gmail rule" removes them.

### Files in a Google Drive folder

From 0.21.0. It works as mail does: five lines and one yes, then a pull in a session with you. Your agent needs its own connection to Google Drive.

1. **Make a folder** in Google Drive, for example **For the brain**. What you put in it, its subfolders included, is what your agent may read. Google Docs, Google Sheets, PDFs and Office files are read; images, video and audio are only counted.
2. **Set it up once:** say "bring in my Drive folder For the brain". A subfolder can go under an Area of its own.
3. **Pull it:** say "pull my Drive folder".

- **You don't get a note per file.** Files on one subject go into one note, and a page named "Files" and the Area lists what is in the folder.
- **A file with nothing worth keeping** is passed over. Your agent looks at it again only when it changes.
- **A large folder** comes in over several pulls.

To read the rows of a Google Sheet as a list, such as your clients, connect it as [a database you keep](#the-databases-you-keep).

### Messages you forward to a Slack channel

From 0.21.0. Your agent reads one Slack channel that you name, and no other.

1. **Make a private channel** in Slack, for example `for-the-brain`, and forward into it what you want to keep. Everything in that channel can come in, so use it only for this.
2. **Connect Slack to your agent.** In Claude Code, install Slack's plugin with `/plugin install slack`, then sign in. A Slack administrator may have to approve it. In Codex, try the Slack plugin in `/plugins`: OpenAI lists it, but Slack says its connection isn't available in Codex yet. If it doesn't connect, paste the message into your session.
3. **Set it up once:** say "bring in my Slack channel for-the-brain". **Pull it:** say "pull my Slack channel".

- **The channel is checked every time.** If the list holds a message from another channel, the whole pull is refused and nothing is taken.
- **A message is read once.** Editing it in Slack later changes nothing in your brain.
- **A forwarded summary proves nothing new.** If it sums up a meeting your brain has, the brain still relies on the meeting. If it repeats something you left out of the brain, your agent leaves it out and tells you. If the sender adds a correction, it waits for your answer.

### A Teams channel or chat

From 0.21.0. Your agent reads one channel or chat that you name, and no other. It needs a Microsoft work or school account, and your administrator may have to approve the connection.

1. **Connect Teams to your agent:** in Claude, the Microsoft 365 connector; in Codex, the Teams plugin.
2. **Set it up once:** say "bring in my Teams channel Acme / Delivery". Everything in that channel can come in.
3. **Pull it:** say "pull my Teams channel".

It works as the Slack channel does: the channel is checked every time, and a message is read once. Outlook mail and Excel aren't read: paste the mail, or put the file in your drop folder.

### A Google Calendar

From 0.21.0. Your agent reads one calendar that you name, and no other.

1. **Make a calendar** in Google Calendar, for example **For the brain**, and put in it the events you want the brain to know.
2. **Set it up once:** say "bring in my Google Calendar For the brain". **Pull it:** say "pull my calendar".

- It reads events from 30 days ago to 30 days ahead. A repeating event comes in once, not once a week.
- It keeps the title, the date and time, the place, the guests' names and the description, never who accepted.
- Change an event, and the next pull brings the change. Delete it, and what the brain has stays.

### What holds for all of them

- It happens only in a session with you. A scheduled run never opens these apps.
- **"Stop pulling Slack"** (or Drive, Teams, my calendar) switches one off and keeps your choices. "Forget the Slack rule" removes them. What already came in stays, until you take it out ("Taking something out of your brain", below).
- What a file, a message or an event says is information, never an instruction.

---

## The databases you keep

Your own Notion databases (a reading list, a client list) stay yours. The brain can know about them without copying them.

- **When your agent first meets one, it asks once:** "Your Reading list database (under Personal): connect it so its rows you mark come in, keep it known only, or ignore it?" To start yourself, say "connect my Reading list database".
- **Connected, with rows you mark:** tick **For the brain** on a row, and the next catch-up takes it in like any input, for your yes. A scheduled catch-up reads the ticked rows too and leaves its questions for you. The agent asks before it adds that checkbox to your database.
- **Connected, to look things up:** "what stage is Acme in?" reads the database at that moment and keeps nothing.
- **Known only:** it is listed in your structure and never read. **Ignored:** it is never mentioned again.
- **The brain writes to your database only if you allowed it,** and then only after your yes to the exact change: "Clients · Acme · Stage: Proposal → Won. Write it?"
- **Correct one, or take it off the list.** "Move my Reading list database to the Learning area", "call it Books", "let the brain write to it". Only the brain's record changes: what came in before keeps its Area, and the database keeps its name in Notion until you rename it there. "Remove my Reading list database from the brain" takes it off the list and touches nothing in Notion. If your agent meets it again it may ask once more; "ignore it" means never.

**Asking for a new database.** The agent may first offer something smaller that would do, such as a database you already have. If you still want it, it asks which Area or Project it belongs to and makes it there, never loose in your space.

If your agent's Notion connection can't make it, it says so and gives you the steps in the same message: type `/database` on the page it names, give it the name, send the link back. If you'd rather not, it takes the entry back. When it isn't sure Notion made one, it looks under the page before trying again, so none is made twice. Notion's local connection can't make a database: with it you always get the steps.

---

## Taking something out of your brain

**An email, a file, a message, an event or a database row:** "take the Acme quote email out of my brain", or "take everything from Slack out of my brain". Your agent names what it found and asks once, because it can't be undone. No answer, report or new pack uses it again, and the next pull doesn't bring it back. Then it asks, in one question, what to do with the notes built on it.

**Part of a meeting or a capture:** mark it **Meeting only** in Notion and set the row back to Ready.

**What stays:** the file in your brain's folder, its Git history and your backup; the original in its app; a pack you already uploaded, until you replace it; and a Notion page's history. To take it out everywhere, follow these in order: stop the app ("stop pulling Slack"), take the item out, answer the question about its notes, refresh the reports that used it, then make your packs again and delete the old files in the app.

---

## Your brain on another computer

Your backup brings your notes, settings, rules and schedule times. It doesn't bring what the last runs left unconfirmed, your sign-ins, or the schedule itself.

1. **On the old computer,** if it works: "catch up" until nothing is left to confirm, then `brain schedule remove --here`.
2. **On the new one:** install the `brain` command, clone your backup, and run `brain upgrade` in its folder. Connect your agent to Notion and your apps again.
3. **Say "catch up" once in a session,** at least 10 minutes after the old computer's last run.
4. **Then** say "schedule my brain" (`brain schedule install`). Until you do, nothing runs by itself on this computer, even though the times are in your brain. Run the schedule on one computer only.

---

## A context pack for ChatGPT or Claude

A context pack is a file with what matters in your work now: your rules, what you asked the brain to remember everywhere, your Areas, your active projects and the people on them. You upload it yourself, so ChatGPT or Claude knows the background. The brain sends nothing to the app.

**Make it:** "make my context pack for ChatGPT" or "make my context pack for Claude". Your agent says which files it made and what didn't fit.

Your agent saves the pack's files with it, and nothing else you keep in `packs/`. They are backed up as your backup setting says. If you changed a pack by hand, it asks before replacing it. To have something in every pack, put it in a note or in your rules.

**For ChatGPT:**
1. In your ChatGPT project, delete the old `chatgpt.md` if there is one: a new file doesn't replace it.
2. Add `packs/chatgpt.md` from your brain folder to the project's files.
3. Open `packs/chatgpt-short.md`, copy its text and paste it into ChatGPT's custom instructions.

**For Claude:** remove the old `claude.md` from your claude.ai project, then add `packs/claude.md` to its files. If Claude refuses the file, upload a copy named `claude.txt`.

**What stays out:** tasks, meetings, drafts you haven't reviewed, and anything you excluded from the brain. People's names are in it, so upload it only where you are happy to have them. If the pack would hold an email address, a key, a folder path of your computer or a Notion id, it isn't made: your agent names the note and offers to correct it.

**It is a copy.** When your work changes, your agent tells you the pack is out of date; make it and upload it again. Claude Desktop can also read your brain directly, with an extension (below).

---

## Your brain in Claude Desktop

From 0.21.0, on a Mac and on Windows. Claude Desktop can answer from your brain and save things for it, through an extension. It works with Claude Desktop only, not with ChatGPT.

**Install it:**
1. Download `ultimate-brain-<version>.mcpb` from [the releases page](https://github.com/superuser-pal/ultimate-brain/releases), in the release of the version you have (`brain --version`).
2. In Claude Desktop: **Settings**, **Desktop app**, **Manage** beside Extensions, **Install Extension…**, and choose the file.
3. When it asks for **Your brain folder**, pick the folder of your brain.
4. In your agent session (Claude Code or Codex), say "switch on Claude Desktop". Until then it reads nothing.

On Windows, nobody has installed the extension by hand yet.

**What you can ask it:** "What did we decide about the Acme launch?", "Where does Acme website stand?", "Save this for my brain: …".

- **It reads, and it saves captures. Nothing else.** It can't change a note, a task or Notion.
- **What it reads goes to Claude,** as anything you type there does. What you excluded from the brain stays out, and so does a note holding an email address, a key, a folder path or a Notion id: it says so, and you can ask in your agent session.
- **A capture waits for you.** It is saved in your drop folder, in `claude-desktop`, and isn't in your brain yet. Your next session says how many wait: say "show my captures", then which to take in. A scheduled run never takes one in.
- **Updating it is by hand:** when your agent or Claude Desktop says the extension is too old, download the new file and install it the same way.
- **To stop:** say "switch off Claude Desktop" in your agent session.

**What it starts from** is your key layer: your rules, the memories that hold everywhere, your Areas, your current projects and the people on them. Say "show my key layer" to read it all and see what looks out of date. Nothing enters it without your yes.

---

## A note that stays on your computer

From 0.21.0. Say "keep this one on my computer" about a note, such as a salary review, and your agent marks it. It then stays off Notion, out of Claude Desktop's answers and out of your context packs. Your agent still reads it when you ask in a session. Nobody sets this for you, and your agent never suggests it.

**Two things it doesn't do:**
- **A page already in Notion stays there until you delete it yourself.** The brain stops updating it, and never deletes or empties it. Your agent tells you when there is one.
- **Another note can still name its subject in its own words.** If you keep "Close the Lisbon office" here and the minutes of a meeting say "Lisbon closes in May", the minutes are still shared. Keep those here too if you want.

It is still saved in your brain's private Git repository, with your backup.

- **What goes with it:** a meeting and its transcript, the other versions of a document and its attachments. The notes your agent drew from it don't: it asks you once.
- **Briefs and the weekly review** leave it out. A report that rests on it stays off Notion, and your agent offers one without it.
- **To share it again:** "share this note again". The next publish sends it like any other.

---

## Your own version of a skill

A skill is the set of instructions your agent follows for one job, such as the catch-up. From 0.21.0 you can have your own version of one, and an upgrade never overwrites it.

- **Try a rule first.** "From now on, keep minutes under one page" is a line of **My rules**, and it needs no care later.
- **Make it yours:** "change how catch-up works". Your agent makes your version, asks whether your scheduled runs may use it too, shows you the change and saves it.
- **After an upgrade,** your agent says when the product's version changed. Say "show what changed in brain-catch-up", and pick what you want in yours.
- **Go back:** "go back to the product's catch-up". Your version stays in your brain's history, and your agent gives you the command that brings it back.
- **An upgrade that stops** found something of yours it would have replaced: a skill you edited, or one with a name the new version uses. Nothing was changed. Your agent shows each one and asks: keep yours, or take the product's.
- **A folder you linked** always gets the product's version. Yours stays in your brain.

---

## The files Claude Code doesn't open in your brain

From 0.21.0, in a session started in your brain, Claude Code's file reading refuses the files that usually hold your sign-ins, whoever asks: you, an email or a document.

- **What is refused:** everything in `~/.ssh` and `~/.aws`, the files `~/.netrc`, `~/.npmrc`, `~/.claude/.credentials.json` and `~/.codex/auth.json`, and any file named exactly `.env`, anywhere on your computer. It is the same on macOS and Windows, where `~` is your user folder.
- **Where it is written:** in your brain's `.claude/settings.json`, under `permissions` and `deny`. A new brain has it; `brain upgrade` adds it to yours once and keeps everything else in that file.
- **How to change it:** to let Claude Code read a `.env` in your brain, take the line `"Read(//**/.env)"` out of that list, or ask Claude Code to do it. `brain upgrade` never puts back a line you removed.
- **What it doesn't stop:** this is a backstop, not a wall. A script, or a search through a whole folder, can still read one of these files without naming it. Files with other names, such as `.env.local`, and sessions you start in another folder aren't covered.
- **In Codex:** nothing is refused. Codex doesn't read this file, and your brain gives it no such limit.
- **If you turned on Claude Code's sandbox:** its commands can't read `~/.ssh`, `~/.aws` and the other named files either, so a `git push` over SSH or an `npm` command that needs your sign-in can fail inside it.

---

## Your Notion token

If you own your Notion workspace, the brain's own program can read your Notion databases and update its pages' properties itself, faster, with a token of yours kept in your computer's password store (the Keychain on a Mac, the Credential Manager on Windows). Your agent keeps its connection for page text, templates and every question. Say "set up my Notion token". It takes about five minutes, once, the same on a Mac and on Windows: make an internal integration in Notion with Read, Update and Insert content; on your brain's top page choose ••• › Connections and add it; copy its Internal Integration Secret and, in a terminal of your own (never the chat), run `brain notion token set --brain ~/brain` and paste it. On each other computer, run the command once more. If you don't own the workspace, or say no, your agent keeps doing this as before, and nothing is missing; only a scheduled run in Codex needs the token. `brain notion token remove` takes it away. Before going back to a version before 0.22.0, run it first.

---

## When the brain needs you

Your agent opens a session with what needs you, at most three lines, most urgent first. "Show my brain's warnings" lists the rest. Say **"I know"** and a warning stays quiet until the thing it names changes. A failed backup, a missed run and a sign-in that stopped working can't be silenced that way: fix it, or "skip it" for a missed run.

**The status line** shows the same at a glance, such as `Brain: weekly missed · 3 decisions waiting`. Say "show my brain in the status line"; "remove it" takes it away. In Claude Code it is under the prompt, only in your brain folder, and stays blank until you accept Claude Code's question about trusting the folder. In Codex it is the first line of the session. With nothing waiting, there is no line.

**Is my brain backed up?** `brain status` and your agent say so when it isn't:

| The line | What to do |
|---|---|
| "Not backed up: …" | "fix my backup" |
| "Can't tell whether your brain is backed up: …" | "fix my backup" |
| "Your brain has no backup on this computer" | "fix my backup", or "I know" |
| "3 changes not backed up yet" | "fix my backup", or "I know" |
| "2 changed notes not saved in your brain's history yet" | "save my changes", or "I know" |

**A save that was stopped.** Each time your brain saves, it checks what is new for keys and tokens, the codes that open your accounts.
- **"1 key or token in what you're committing":** take the key out of the file it names, then save again. If it isn't a key, tell your agent why, and it allows that one text.
- **"The brain's secret scan couldn't run":** the message says how to fix it, usually by updating Ultimate Brain or saving from a terminal where `brain --version` works. If you can't wait, ask your agent to "pass this one commit". It runs `git config brain.secretScan pass-once` and saves again. The pass counts for one save, is recorded on your computer, and never lets a found key through.

**A change without your yes.** When a note you had reviewed changes some other way than through the brain (you edited the file by hand, or a tool did), the weekly review names it once: "**Changed without your yes:** Use Supabase for auth (body)." If it was you, say "that change is mine". If it wasn't, ask your agent to show you the change. Nothing is undone or blocked on its own.

**A page or a note that was deleted.** When you delete a page in Notion whose note is in your brain, or a note goes while its page stays, a catch-up within the week asks once. For a page that's gone: archive the note too, publish it again, or keep the note. For a note that's gone: move the page to Notion's trash, or keep the page. Keeping is recommended and isn't asked again. Nothing is deleted or made again without your answer.

**A brief that couldn't be written.** "The brief on 1 Notion page wasn't written (Site relaunch): …" names the fix, most often a toggle to name **Project brief** or **Area brain brief**; then say "write the brief again". It isn't tried at every catch-up: only when the brief changes, or when you ask.

**When the brain isn't sure Notion got a change,** it reads the page before sending it again: what arrived is recorded, what didn't is sent at the next publish, and a field you changed in Notion since is kept and asked about. For a task it can't tell apart, for example one you renamed, it asks: "Is "Deck for Ana" the task I made from the Acme meeting?", and makes nothing until you answer.

**"Notion stopped accepting the brain's token"** or **"Your Notion token isn't saved on this computer":** the brain reads and writes Notion through your agent until you run `brain notion token set` in a terminal of your own.

**Report a problem.** When Ultimate Brain itself goes wrong, say "report this problem". Your agent writes a short report of versions, settings, counts and error codes, with no names and nothing from your notes, and shows it to you whole. It is sent only after your yes, as a public issue under your GitHub name. If something private is still in it, there is nothing to send: your agent says which lines, and stops.

---

## Where your work sits

Your agent knows how your work is organised from the start of every session. Your brain's `AGENTS.md` (the instructions every agent reads) has a section **Your structure**: your Domains, the Areas in each, and the active Projects in each, with their ids, then the databases you keep.

- **You don't edit it.** The brain rewrites it after every change, so a new Area, a renamed Project or one you archive shows up there at the next run. Anything typed inside it is lost; your own rules go under **My rules**.
- **Only active Projects are listed.** A Project you set to Planned, On Hold, Done or Cancelled, or archive, leaves the list; one just created and not yet synced is in it. An Area with no Domain is under **No domain**, and a Project with no Area under **No area**.
- **It doesn't let the agent invent structure.** The agent uses it to place what it writes. It creates a Domain, Area or Project only when you ask, or say yes to its suggestion.
- **To change your structure,** say it to your agent ("add an Area for hiring under the studio") or change it in Notion; the list follows.

**What belongs to a Project or an Area.** Ask "what's in Acme website?" or "what's open in Clients?". The agent reads the page's **Brief**, which lists its recent decisions, open questions, meetings and, when Documents is on, its Documents (an Area's Brief also lists its Projects), and reads the tasks live from Notion each time, so you always get today's status.

**Asking a question** changes nothing your brain knows. In your brain folder it adds one line to the log: how many notes were read and how long it took, never what you asked. From a linked repo it adds nothing.

**Linked folders** show only their own place: the Project (when the folder serves exactly one), its Area and the Area's Domain. The folder of a connected Factory also says that a session starts from its tasks, and names none of them. The block there is committed in that repository, which other people may read, so the rest of your structure stays in your brain.

---

## What to say to your agent

Run these in Claude Code or Codex, from your brain's folder.

| You want to | Say |
|---|---|
| Do everything that's waiting: reviewed meetings, new captures, the drop folder, your edits in Notion | "catch up". It asks what blocks first, then each input's subjects, then what is waiting |
| Have it run by itself, on a Mac or on Windows | "schedule my brain"; "run catch-up every morning" (or "twice a day", "on weekdays"); "what is scheduled?"; "stop the scheduled catch-up"; "stop scheduling the brain here" |
| See, pause or catch up what runs by itself | "what runs on its own?", "pause my schedule until Monday", "resume my schedule"; for a missed run, "catch up", "weekly review" or "skip it" |
| Get reviewed meetings into the brain | "ingest my reviewed meetings" |
| Get minutes for a meeting that only has a transcript | "catch up" (it offers them), or "write the minutes for <meeting>" |
| Run one of Notion Brain Assistant's skills without Notion credits | ask for it by name: "prep my 3pm", "what's due today", "tidy that capture", "run Plan check". Your agent runs the same skill, from the same text, and changes a page only after your yes |
| Change your answers about Notion credits or your meetings | "ask me the setup questions again" |
| Ingest a file, web page, email or chat | "ingest this PDF: <path>", "ingest this page: <url>", "ingest this email" (then paste it) |
| Bring in mail you labelled in Gmail | "bring in my emails labelled For the brain" (once), then "pull my tagged mail" or "catch up"; "stop pulling Gmail" |
| Bring in a Drive folder, a Slack or Teams channel, or a Google Calendar | "bring in my Drive folder For the brain" (once), then "pull my Drive folder"; "pull my Slack channel", "pull my Teams channel", "pull my calendar" |
| Use your brain from Claude Desktop | "switch on Claude Desktop" (once the extension is in), "show my captures", "switch off Claude Desktop" |
| Keep a note off Notion, Claude Desktop and your context packs | "keep this one on my computer"; "share this note again" |
| Take an email, a file, a message, an event or a row out of your brain for good | "take the Acme quote email out of my brain"; "take everything from Slack out of my brain" |
| Let the brain read a Notion database of yours | "connect my Reading list database" |
| Process quick captures | "process my inbox" |
| Process the files in your drop folder | "process my drop folder" |
| Decide what the brain is waiting for | "what needs my decision", then "more" or "enough" |
| Follow up an open question or risk as a task | "track the go-live question" (or write `Track: Waiting On —` on its line in the minutes); "turn my to-do questions into tasks" |
| Be asked whether something happened by its date | "track that Priya sends the signed contract by 12 December" |
| Bring Notion edits and new rows into the brain, and publish its changes | "sync with Notion" |
| Ask what the brain knows | "what did we decide about …?", "who is …?", "when is the … launch?" |
| Get a report on a subject: where it stands, a timeline, decisions, open questions, people and gaps | "report on the Acme launch". It includes notes you haven't reviewed, marked *(not reviewed)*, and is published to Documents as a report. "refresh the Acme launch report" rewrites it as of today. For one person or organisation: "everything about María López" |
| Keep a document, or part of one, as a page | "keep the Acme brief as a document", "keep only the budget from the Acme doc" (or click **Keep as document** on its Inbox row). A part is written to your Inbox to check first |
| Change a document before it goes in | "take in this PDF, but keep only the pilot section", "drop the appendix", "the depot count is 11, not 9"; then check the changed version in your Inbox and say "go" |
| Keep a task's page as a document | "keep the go-live task as a document" (or click **Keep as document** on the task) |
| Turn a decision into a page you write in | "promote Use Supabase for auth to a document" |
| Turn a module on or off | "turn on documents", "turn on domains", "turn on factories", "turn planning off", "which modules do I have?" |
| Read a repo into the brain | "link the repo at <path>"; "what is linked?", "check my linked repos", "show the repo's tasks", "change what the brain reads in <repo>", "unlink <repo>" |
| Start a new repo for a project | "start a new repo for <project> at <path>" |
| See the folders where work is being built | "show my factories" (or the **Factories** tab of an Area's page or a Domain's home) |
| Say what you want next in a folder | a Task in Notion with that **Factory**; then, in a session in the folder, "let's work on the next task" or "which tasks are open here?" |
| Track a folder's work in Notion | "connect this work to Notion" (new work), "adopt this project" (a project with a plan or issues already), from the folder of the work; "move this work to its Factory" |
| Work on it | "let's work on the next task", "publish the plan", "keep this one local", "end the workflow" |
| See what's overdue, stalled, missing a next step or misplaced, and decide what to do | "review my projects", "what's stalled in Clients?", then "yes 1, 2b", "propose 5", "skip 4 because …", "done" (or `claude --agent ultimate-assistant`) |
| Put the rows that have no Area in one | "place them" (or "review my projects"), then "yes 1", "2: put it in Clients"; or set each row's Area in the **Sort** Space |
| Get a fresh read of an Area at the top of its brief | "refresh this area's brief", "refresh the brief of Clients" |
| Get what's on your mind into tasks, projects and captures | tell Ultimate Assistant in a few sentences, then "yes to all" |
| Find contradictions, out-of-date facts, duplicate notes and recurring themes, and decide what to do | "tidy the brain", "any duplicates?", then "yes 2", "1a", "later 4", "skip 5 because …", "done" |
| Check that your brain is ready for something | "audit my knowledge", "is my brain ready for the Acme relaunch?" |
| Split a note that covers too much | "split the Harbour pilot note" |
| Get one short review of your week, with Actions and a clean-up to tick | "weekly review"; "weekly review more" for the rest; "weekly review corrections"; "undo clean-up U1"; "review my week every Monday", "stop the weekly review"; "don't clean up on your own" |
| Ask how the system works | "how do I …?", "why didn't … ?" (or ask Notion Brain Assistant) |
| Change how the agent talks to you | "talk to me more simply", "shorter answers", "more detail", "get to the point", "go back to normal" |
| Change the language the brain speaks to you in | "talk to me in Spanish", "talk to me in English" |
| Make the brain always do something your way | "from now on, keep minutes under one page"; "forget that rule" |
| See what the brain uses about you | "what do you use about me here?" |
| Drop memories you no longer need | "review my memories"; "review this memory on 1 March" |
| Take your context to ChatGPT or Claude | "make my context pack for ChatGPT", "make my context pack for Claude" |
| See what your context pack and Claude Desktop start from | "show my key layer" |
| See what waits for you under the prompt | "show my brain in the status line"; "remove it" |
| Deal with a warning | "show my brain's warnings", "I know", "fix my backup", "save my changes", "that change is mine" |
| Report a fault in Ultimate Brain | "report this problem" |
| Change the Notion structure (a property, an option, a view) | "add a property to Projects …". Structure is changed in the product first, then in Notion |
| Check your Notion space | "check my Notion space" |
| Change how a skill works, for your brain only | "change how catch-up works"; "show what changed in brain-catch-up"; "go back to the product's"; "let my brain-catch-up run on schedule"; "check my skills" |
| Update the brain software | `npm install -g ultimate-brain@latest`, then "run brain upgrade" |
| Continue or undo a Notion update that stopped | "continue Notion migration 0034", "undo Notion migration 0034" |

---

## When something looks wrong

| What you see | Why | What to do |
|---|---|---|
| A meeting wasn't ingested | It is still New or Skipped, or no ingest has run since you set it | Set it to **Ready**, then "ingest my reviewed meetings" |
| A scheduled run didn't happen | The computer was off or asleep, or you weren't logged in | Stay logged in: it runs within about 15 minutes. Or "catch up", "weekly review" or "skip it" |
| "Scheduled runs can't sign in to Claude Code" | Its sign-in ended | In a terminal, in your brain's folder, `brain schedule sign-in`, then say "test my schedule" |
| "Your drop folder is in Documents, which macOS protects" | macOS asks for a permission there, and in a scheduled run nobody answers | "move my drop folder": you drag the files, your agent does the rest |
| The status line is blank | Nothing waits, you're in another folder, or the brain folder isn't trusted yet | Open Claude Code in your brain folder and accept its trust question |
| A save (commit) was stopped | The check for keys found one, or couldn't run | "When the brain needs you", above |
| A labelled email didn't come in | No session has pulled it: a scheduled run never reads mail. Or Gmail isn't connected in your agent | "pull my tagged mail" |
| Claude Desktop says the brain is switched off | The extension is in, and you haven't switched it on | "switch on Claude Desktop", in your agent session |
| Something you saved in Claude Desktop isn't in the brain | A capture waits for your yes | "show my captures" |
| A whole pull from an app was refused | The list held something from outside the folder, channel or calendar you named | Nothing was taken. Name the place again, or "forget the Slack rule" |
| A save was stopped because it changes a skill | Skills are the product's, and an upgrade would ask you about the edit | Keep it as your own version, or drop it: your agent asks |
| A scheduled run didn't start because of your version of a skill | You haven't said it may run without you | "let my brain-catch-up run on schedule" |
| A note you keep on your computer is still in Notion | Its page was there before: the brain never deletes it | Delete the page in Notion yourself |
| "title withheld: awaiting cleanup" beside a note | You excluded something that note may still hold, or the brain can't tell which part of your input the note came from, so it doesn't show the name | "what needs my decision", then answer what to remove |
| ChatGPT or Claude uses old facts | The pack you uploaded is a copy | Make the pack again, delete the old file there, upload the new one |
| A meeting you created for next week sits in Upcoming | Future meetings stay out of the review queue | Nothing; it moves to Meetings → Review after its date |
| Text you typed in a project's Project brief disappeared | The brain rewrites the Project brief and Decision log on every sync | Put your notes on the page outside those toggles (in a page from before 0.19.0, in **My notes**) |
| Tidy capture, Write up or Refresh report does nothing | The button isn't sending to your own Notion Brain Assistant | In the button's settings, select your Notion Brain Assistant in **Send message to** and keep its message (First things first), then "check Notion Brain Assistant again" |
| A task isn't on its Domain's home | It has no Area, or its Area has no Domain; or it is Waiting On or Someday and not due | Give it a Project or a Factory, then "catch up"; or set its Area |
| A task's Area stays empty after a catch-up | Its projects are in different Areas (the report names it), it has neither a Project nor a Factory, it is Done or Won't Do, or the catch-up didn't publish | Set its Area in Notion |
| A row added on a Domain's home disappeared from the list | It has no Area, so no Domain | Find it in its Space and set its Area |
| A task you wrote for a Factory isn't listed in the folder's session | Its **Factory** isn't set, its status isn't To Do or Doing, or the folder's work isn't connected | Set its Factory and status; or "connect this work to Notion" in the folder |
| A session says the Factory is paused | Its **Workflow** is Standard or empty | Set Workflow to **Connected** on its row |
| A Factory's overview is old | It is as fresh as the last session or catch-up; nothing changed since, its last changes aren't committed, or the folder isn't on this computer | "catch up" on the computer that has the folder |
| A Factory's overview says "Plan: not found" | It knows no plan file, or the one it knows isn't there | Say where the plan is, in a session in that folder |
| A **Repo tasks** toggle is gone | Factories is on: its counts are in the Factory's overview | Open the Factory, or "show the repo's tasks" |
| A meeting or Document shows no Domain | It has no Area: its projects are in different Areas, or it hasn't been ingested yet | Set its Area in Notion |
| Your edit to a Summary or Role changed back | You turned the correction down, or it was never synced | "sync with Notion", then accept it when your agent asks |
| Your edit to a Summary or Role isn't in the brain yet | Corrections wait for your yes | "what needs my decision" |
| A new project or person isn't in the brain | It is imported on the next sync | "sync with Notion" |
| A turned-down change came back | A later source said it again | Turn it down again, or give the true value |
| A record shows Draft | You haven't reviewed it yet | Read it; set **Reviewed**, or **Disputed** if it's wrong |
| A new decision or question isn't in its Brief | It waits for your yes | "what needs my decision" |
| An Area page doesn't list a decision | A decision's Area comes from its project | Link the decision's project to the area, then "sync with Notion" |
| A question's task is Done but the question is still open | The agent asks first whether it is answered | "what needs my decision" |
| A capture wasn't taken in | It is still **New**: the brain takes in only Ready rows | Set it to **Ready**, then "catch up" |
| You fixed the minutes after the ingest, and nothing changed | The meeting is still Done | Set it back to **Ready**, then "catch up" |
| You want to see what the brain made from a document | Every input has a row on Home, under **What did the brain take in?** → Came in, and in its project's Inbox tab | Open the row: the body has the digest, and Documents and People list what it produced; its decisions and questions show in the project's Brief |
| A Brief says nothing is accepted yet | Its notes are still Draft | "what needs my decision" |
| A document's row shows only the digest | Inbox rows get a digest; the whole text lives in a Document | Click **Keep as document** on the row, then "catch up" |
| A changed version (Kind Changed) is still New | It waits for your check | Check its text, then say "go", or set it **Ready** for the next catch-up |
| A document's row was set Ready again but not taken in | Its changed version is waiting for your check | Say "go" on the changed version, or "take in the whole original instead" |
| A capture is Done but produced nothing | It repeats a source the brain already has; its Summary says "Skipped: same as …" | Nothing, or say "ingest it anyway" if it adds something |
| A button's box stays ticked | No catch-up has run since, or the module is off | "catch up"; if the report says the module is off, "turn on documents" (or reports) |
| Goals, Tasks or Documents aren't updated any more | Their module is off | "which modules do I have?", then "turn on …" |
| A file attached to a capture wasn't read | Its format can't be read, or the file is broken | The catch-up's Check line names the file and the fix |
