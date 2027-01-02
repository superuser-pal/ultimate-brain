# How your brain works

For the daily routine, copyable requests and Notion buttons, start with the [Everyday Guide](everyday-guide.md).

Your second brain has three parts:
- **The brain itself:** Markdown notes in a private Git repo. It's the source of truth: every fact traces back to a meeting or document, and history is kept.
- **Notion:** where you look at the brain and act on it: your tasks, meetings, captures and projects.
- **Your agent** (Claude Code or Codex): does the work, and is where you decide. It reads your meetings and documents, asks you what it needs decided, writes notes and publishes them to Notion.

You never edit the Markdown by hand. You work in Notion and talk to your agent.

**Your Notion token, said once for the whole guide.** On Notion's hosted connection (the one you sign in to with your Notion account), your brain needs your Notion token wherever this guide says that a catch-up or a sync reads Notion, or that the brain publishes something there. What works without it is in "Your Notion token", below.

**Modules.** The space is a core you always have (Inbox, Meetings, Projects, Areas, People) plus the modules you choose:

| Module | Adds | On for a new brain |
|---|---|---|
| **Domains** | Group Areas by work or life context; each Domain's page is that Domain's home, and you can link it from Home's Quick access callout ("Domain homes", below) | no |
| **Orgs** | Client and partner organizations | yes |
| **Documents** | A document, or part of one, kept as a page you can read, and what the brain learned (ideas, methods, definitions) | yes |
| **Reports** | Ask the brain in the Inbox, and get a report in Documents you can refresh (needs Documents) | yes |
| **Tasks** | Action items as Notion tasks, and the questions and risks you follow up | yes |
| **Planning** | Goals and Key Results | no |
| **Factories** | A row for each folder where agents build (a linked repo or a connected folder), with the tasks you want done there and an overview of what is being built ("Factories", below) | no: offered once, when you link your first repo or connect your first folder |

Decisions and open questions are in every brain: they show in each project's and Area's **Brief** and **Decision log**, and have no database of their own (since 0.16.0). Change the modules any time by asking your agent: "turn on documents", "I don't use goals, turn planning off", "which modules do I have?". Turning one on walks you through its Notion steps; turning one off deletes nothing, and the brain simply stops reading and writing its databases. This guide describes every module; skip what you haven't turned on.

**Where the Notion build files are.** The checklist that builds your space (`notion/CHECKLIST.md`), its prompts, each module's steps and the migrations for a space an earlier release built are installed with the CLI. `brain status --json` names their folder as `product.path`. Your agent reads them for you, and names the full path if it ever sends you to one.

---

## Setting up your brain

Setup is six short steps, in the chat with your agent. There is no phrase to remember: until it is finished, any first message in your brain's folder goes on with it. "Set up my brain" works too. If you came for something else, that goes first.

| Step | What you do | What you get |
|---|---|---|
| 1. Ready | Make an empty folder named `Brain` in your home folder, open it in the Claude or ChatGPT app and paste one text | What your brain needs, on your computer |
| 2. Your map | Say what you do, paste what another AI knows about your work, or bring a document. Correct one numbered list and say yes, once | Your Areas, your Projects and the people in them |
| 3. Your map in Notion | Duplicate the template and let your agent into your Notion. Once you have seen your map, your agent asks about your Notion token ("Your Notion token", below) | Your map, seen in Notion |
| 4. Your private copy | Sign in to GitHub with the code your agent gives you, or say "go on without it" | A private copy that is your backup, or your brain on this computer only |
| 5. One project | Pick the project that matters this week, and say where its material is | What you said yes to, in your brain and in Notion |
| 6. An answer you use | Ask something you really need to know | An answer with its source, used in something real: a message your agent writes in the chat, never sent by it, or a use you tell it about |

- **Stop whenever you like.** What you agreed is saved. Come back any day and write anything: your agent says what it has just checked and offers one next step. "I couldn't check Notion" means only that. It doesn't mean that something failed.
- **The private copy is your choice.** Until it works, or until you say "go on without it", nothing new goes into your brain. Your agent asks once and then goes on. Without one: "Your brain is only on this computer. If you lose the computer, you lose it." Only a private copy on GitHub counts as your backup: a folder in iCloud, OneDrive or Dropbox, or a disk, doesn't. For one later, say "make my private copy".
- **Your agent uses the usual settings** and doesn't stop to ask. Say "show my settings" to see them and change one.
- **After step 6, setup is finished.** Then your agent offers three things, one at a time, each once: a short report on how setup went, the schedule, and the text for Claude or ChatGPT. You can say no to any of them.
- **Your map goes on where it stopped.** If setup was cut while it put your map in Notion, it goes on from there, with or without a token.
- **Was there already work in your Notion?** Once your brain can read it, it shows you one list of what it finds. One yes takes it in, and one undo takes it out.
- **Your other Areas and Projects wait** as "not started". Nothing is missing.
- **Did you begin on an earlier version?** What you finished stays finished.

While you set it up, your agent says where each thing is, always with the same words:

| It says | It means |
|---|---|
| "saved in your brain" | It is written and kept |
| "not in Notion yet" | It is in your brain, and Notion doesn't show it yet |
| "in Notion" | Your agent looked, and it is there |
| "on this computer only" | Your private copy doesn't have it yet |
| "waiting for your yes" | It was read or proposed. Nothing is saved |
| "left out" | You left it out. The file is where it was |

---

## What your brain knows

One page in Notion shows what your brain holds about you (0.25.0). It is called **What your brain knows** and it is on **Home**, in the left column. It has six parts, in this order: you, your Areas, your Projects, the people, your rules, and where each thing came from.

- **"Not started"** beside an Area or a Project only means that nothing but your first map is there yet. It isn't an error.
- **To correct it, tell your agent:** "that's wrong: Marta is the supplier, not the client". It corrects your brain, and the page follows.
- **Don't correct it on the page.** What you type there is kept, and your agent asks you about it in your next session. It changes nothing by itself.
- **Your agent refreshes it in a session with you,** never in a scheduled run. A line on the page says when what it holds last changed.
- **What isn't on it:** your memories, decisions, questions and dates, and any note you keep on your computer. Decisions and questions are on the page of their Project or Area.
- **With the Documents module off,** the page isn't in Notion. Ask your agent, and it shows it to you in the chat.

---

## The Spaces

The menu on the left of every page lists the Spaces, under headings that fold. Each Space has its own tabs.

| Space | Use it to | Tabs |
|---|---|---|
| **Home** (the top page) | Start your day | Left: the **Quick access** callout (shortcuts you add to your Domains or Areas), the Spaces, **What your brain knows** (the page above) and **System** (First things first, How it works, Skills, Brain Data, Archive, Everyday guide). Right: **Start here**, the buttons (Quick capture, Ask the brain, New meeting, New project, New task) with **What's in my inbox?** (captures New or Ready, oldest first), then the tabs: **Areas** (one line per area, like "Agency · 4 to review · 1 meeting", or "all clear", then what is due) · **Projects** (What's active?) · **Tasks** · **Documents** · **Calendar**. Last, **What did the brain take in?**, collapsed (Came in, Meetings) |
| **Tasks** | Do the work | Today · Next · Waiting · For AI · Done. Next holds what is coming up, what has no date and what you could do someday. A question or risk you follow up is a task with that Kind, in the same tabs |
| **Projects** | Keep projects moving | Active · Deadlines · Done (What's finished?) |
| **Meetings** | Prepare meetings and get minutes into the brain | Calendar · To check (minutes to check, then the ones waiting for the catch-up) · Done |
| **Plan** | Check that your work serves your goals | Areas · Goals |
| **Knowledge** | Find what the brain knows | Documents · People · Organisations · Came in |
| **Skills** | See what your AI can do | None: one list of its skills |
| **Guide** | Look things up | None: what your AI does and won't do, and links to Guide for any AI, First things first, Brain Data and Archive |
| **Archive** (linked from Guide and System) | Find finished and archived records | Projects · Documents · Goals · Areas · People · Orgs |

Every Space and Archive has a **Home** button at the top left. **A space from before 0.20.0** looks like this once its migration 0033 has run (`brain upgrade` names it). Until then Home may be a page of its own. **A space from before 0.26.0** gets these tabs with part D of its migration 0036. Until then it has more of them, no Skills or Guide in the menu, and a page Sort, for the open rows with no Area. After it, Sort is off the menu, not deleted: a link still opens it.

**The menu is a small database, Spaces** (0.25.0), and each row in it is one of your Spaces: the page itself. In your brain folder, tell your agent "put Projects first in the menu", "hide Plan from my menu" or "show it again". It needs the Notion connection you sign in to with your Notion account; without it, your agent says how to do it by hand. In Notion, tick **Hidden** on a page to take it out of the menu: nothing on it changes. The + New page button under a heading makes a page that already has the menu, last in that section. **Deleting a page of the menu deletes that Space, with its views:** hide it instead. Your agent never deletes one, except a Space it made for you, when you ask to undo it. The brain doesn't read a page you add there: for something it should know, use Quick capture. On a phone the menu comes first and the page's content below it, as seen on 2026-12-28 in one workspace: scroll down. **A space from before 0.25.0** keeps its menu of links until you say yes to that part of migration 0035. If you say no, nothing changes.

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

**Home's Quick access callout.** Home has one layout with Domains on or off. Its left column starts with a **Quick access** callout (titled Domains in a space made earlier) for shortcuts to your Domains or your Areas: type @ and pick the page. You add each one by hand, since the brain never writes Home. In a duplicate of a template from before 0.20.0, put yours in place of the Example link. The areas with no Domain are in Plan → Areas. Today's tasks, the meetings and the Inbox stay on Home, every Domain together.

---

## A Space of your own

Say "make me a Space for my courses" to get a page that shows one part of your work from the databases you already have: say, the projects and the tasks of your Area *Learning*. Your agent does it in this order:

1. **It proposes, and changes nothing.** The page's name, its section in the menu, each list with what it keeps, any step for you, and how to undo it.
2. **You say yes,** or say what to change. It makes that one page and reads it back.
3. **You get the link.** The menu is on the left and your lists on the right. When Notion doesn't let the agent put them side by side, the lists go below the menu, and it tells you how to drag them.

**It makes no database.** When what you ask for needs a new one, or a new property, it says so and stops. **It needs the Notion connection you sign in to with your Notion account.** With the one that uses a token, it changes nothing and gives you the steps to make the page by hand.

**The page is yours.** Change it as you like: no check complains about it, and an upgrade leaves it there. For now the agent doesn't change its lists later: you do that in Notion. If your menu is still a box of links, the page gets a link there.

**Undo:** say "undo the Space Courses". That page goes to Notion's trash, and nothing it listed is touched. If the page was changed after it was made, or two have that name, the agent asks first.

**If it stops halfway,** the agent tells you which page it is and what is missing. Say "finish the Space Courses" or "undo the Space Courses", that day or later.

---

## The meeting flow

On Notion's hosted connection, a catch-up needs your Notion token to read your meetings ("Your Notion token", below).

Every meeting moves through **Brain Status**:

1. **Before the meeting (optional):** create it with **New meeting** on Home. It appears in Meetings → Calendar. Say "prep my meeting" to be ready for it.
2. **During the meeting:** the transcript goes on the meeting page: from Notion's own notes, from another tool, or pasted by you.
3. **After the meeting:** the meeting appears in Meetings → To check (status **New**). Work through the "Before setting Ready" checklist on the page:
   - attendees linked;
   - project linked;
   - minutes follow the format;
   - minutes checked and corrected.

   Check the minutes, fix them, tick the quick follow-ups you've already done, then set Brain Status to **Ready**. What the minutes get wrong, fix here: it's cheaper than fixing what the brain read from them.
4. **Ingest:** tell your agent "ingest my reviewed meetings" (or "catch up"). The brain reads the minutes and shows you what came in, one subject at a time ("Deciding in the chat", below). After your answers it writes, and sets the meeting to **Done**:
   - what you accepted goes in: new decisions, questions and Documents, additions and links, the changes you said yes to, an answer it found to one of your open questions;
   - what you left for later waits for "what needs my decision"; new people arrive as **Draft** straight away, so the meeting can list them;
   - action items become **Tasks** (status To Do). Only the brain creates a meeting's Tasks, once: don't ask another AI or a notetaker to create them too.
5. Meetings have one extra state, **Skipped**, for a meeting you keep but don't want in the brain: the brain never reads it.
6. **Fixed the minutes after the brain read them?** Set Brain Status back to **Ready**. The next catch-up reads the meeting again, compares it with what it read before, and asks you only about what changed. The earlier version stays in the brain's history.

The brain only ingests meetings you set **Ready**, and only when you ask or when a schedule you turned on runs. It never edits the meeting page itself. Meetings use the Inbox's names, New, Ready and Done; a space set up before 0.16.2 called them Not Reviewed, Reviewed and Ingested until its 0.16.2 migration renamed them, and the brain reads either.

**The transcript can come from anywhere:** Notion's own notes, a notetaker (Granola, Fireflies) through its Notion integration or an automation, a transcript you paste under a heading or in a toggle titled **Transcript**, or a transcript file you put in your drop folder's `meetings/` folder (or any `.vtt` or `.srt` file in the drop folder), which becomes a Meetings row, New. When a New meeting has a transcript and no minutes, say "write the minutes", or let "catch up" offer it: your agent writes them, checks that every quote is in the transcript, and adds them below it, changing nothing else on the page. It writes a page's minutes once; to have them written again, say "write the minutes for <meeting>". A scheduled catch-up writes them without asking when it publishes on its own. The meeting stays **New**: check the minutes, mark what stays out, and set it **Ready** as in step 3. Pasted text with no **Transcript** heading is a summary unless you tell the agent it is a transcript; a summary, and minutes another tool wrote in its own shape, are taken in whole when you set the meeting Ready, with nothing to leave out. Minutes you wrote with the prompt in another tool and pasted on the page are read the same way.

**Why isn't my meeting in Meetings → To check?** Meetings dated in the future are only in Calendar until their day.

---

## Choosing what enters the brain

Meeting minutes (notion/minutes-format.md; say "check my minutes" to your agent) are a short summary for you: **In one line**, your **Quick follow-ups** (checkboxes tagged `[q1]`, `[q2]`, …), the **Tasks for the brain**, then one block per subject. Each section is a heading with a divider under it. A subject's lines are bullets: a gist first, then lines that start with a bold **Decided:**, **Open:**, **Concern:**, **Waiting on <name>:** or **Idea:**, each ending with an id like `[s2.i3]`. Minutes from the 0.14.0 prompt (an "In one line:" paragraph, no dividers, prefixes without bold) are read the same. A collapsed toggle **For the brain** at the end holds the Attendees and Projects, each subject's line `[s2] Selection: Use in brain`, and the quotes from the transcript behind each line. Correct a summary line and the brain reads your wording; keep its tag at the end. A voice note ("Voice summary") is written as **subjects**, each with a line `Selection: Use in brain`, and **items**, one line each with an id and a short quote from the transcript. Everything is included unless you mark it:

- **Where the transcript and the minutes go:** the transcript stays on the meeting page, in the meeting-notes block's Transcript when Notion recorded the meeting, or in the page body when you paste it. The minutes go below it. A meeting with minutes but no transcript isn't ingested: the agent leaves it Ready and asks you to put the transcript back above the minutes (Notion's version history, or paste it again).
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
- **What was already written about it:** a report, a weekly review or an Area's read written before you excluded something it rested on is no longer shown. In Notion a notice takes its text's place, and your ticks and notes stay. Ask for the report again, or say "weekly review" in the same week, to have it written without that content. If a page still shows the old text, `brain status` says so: say "publish the brain". **Notion's own page history keeps the earlier text**, for as long as your Notion plan keeps history, and anyone who can edit the page may see it there. The brain can't remove it: to be sure it is gone, delete the page in Notion, from its trash too.

---

## Deciding in the chat

**Decisions are made in your agent's chat** (Claude Code or Codex), not in Notion (since 0.16.0). The one exception is the weekly row: there you tick its Actions and clean-up items and set it Ready, and a catch-up applies them, though a changed fact may wait for your session ("The weekly review", below). Accepting makes the brain's notes **trusted**: accepted notes appear in your Briefs and in the brain's answers; until then the brain treats them as unconfirmed. The brain never changes what it already knows without your yes.

**What you tell it yourself goes in at once,** as Reviewed: "keep this: the kickoff is on 4 March". A text you paste or forward isn't your own words, so it is shown first. Something new copied exactly from the tool that owns it, such as a meeting's date from your calendar, also goes in, and stays Draft until you confirm it. When a tool's value differs from one your brain holds, your agent asks first, with several in one question.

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
1. your edits in Notion to values the brain already holds, all in one question, when they didn't come in by themselves ("Your edits in Notion", below);
2. merges, answers to your open questions, possible duplicates, a question whose task you finished;
3. a source's new notes and additions, one question per source, listing its subjects.

"More" asks the next round; "enough" stops, and the rest keeps waiting.

**Your edits in Notion** to a value your brain publishes, such as a Summary, a Role or a Key Fact, can come in without a question. Up to five at once go in, and your agent lists them in the same reply: "Taken in from your Notion: Atlas · Budget: 80,000 → 95,000. To put it back: undo 3." Say "undo 3", or "undo 3b" for one of several. An undo puts the value back in your brain and in Notion; what was already sent or done with it stays as it is. The value comes back with its source, so if you exclude that source later, the value goes too.
- **It still asks first** when more than five values changed; when something was taken away (a deleted fact, an emptied text or link, a person taken out of a list); when your brain changed the same value too; when you changed the text inside a brief; when other people can edit your space, or you haven't said; and while your private copy on GitHub doesn't work or you have none.
- **A scheduled run takes none in:** they wait for your next session.
- **Key Facts.** A line you add with a name, a colon and a value is a new fact. A line your agent can't read is named and left alone. A fact you delete is asked about on its own, and its old value stays in the history.
- **An AI's edit counts as yours.** The brain can't tell who typed a change, so an edit by another AI you connected to Notion comes in the same way.

**Turn it on or off** with "take in my changes without asking" and "ask me before you take in my changes". In a new brain it is on from the start, once your private copy works and you have said that only you can edit your space. In a brain from 0.25.0, your agent offers it once, at the end of a catch-up that asked about your edits, and a no is final. The first time it reads your edits after you turn it on, it still asks.

**A question you follow up as a task.** When its task is **Done**, the agent asks: a) the question is answered (say the answer), b) drop the question, c) keep it open. The same for a task set to **Won't Do**, one moved to Notion's trash (keeping it open unlinks the task, so you can track it again), or one the brain can't see any more (deleted, or no longer shared with the brain). When a meeting or document answers a question that has a task, the agent asks whether to record the answer and set the task Done.

**Corrections are yours and attributed.** If you correct a fact (March 15 to March 18), your value becomes current and the brain records it as your correction; the source's value stays in the history, attributed to the source.

A turned-down change can come back if a later meeting says the same thing again. An item that rests only on content you excluded is closed without applying anything.

---

## Correcting what came in

**How do I correct what came from a meeting?** It depends on where the mistake is:
- **The minutes are wrong** (a misheard name, a wrong date): fix the minutes on the meeting page, then set Brain Status back to **Ready**. The next catch-up reads the meeting again and asks you only about what changed. The same goes for a capture: fix its text and set its Brain Status to **Ready**.
- **The minutes are right, but the brain read them wrong** (the wrong project, a suggestion taken as a decision): say so when it asks ("that's a suggestion, not a decision", "it belongs to Acme app"), and it redrafts and asks again. If it's already in, tell your agent what's wrong ("that's wrong: …"), or set the note's Lifecycle to **Disputed**.

**How do I refresh a report?** Say "refresh the Acme launch report", or tick **Refresh asked** on it by hand: the brain rewrites it from its notes in Git. It waits while there is text of yours on the page that the brain doesn't have. A new **Ask the brain** row always makes a new report. The earlier versions stay in the brain's history.

**Did something you used turn out differently?** Tell your agent: "the client moved it to 15 May". It shows you the date it has and the new one, side by side, and changes it only after your yes. The old date stays in the history.

**A report that is out of date** says so at the top, in Notion and when your agent opens it: "Stale: … Refresh this report." It means a note it cites has changed. "Can't tell; refresh to track." is a report from before this check. Refresh it either way.

**A report about one person or one organisation:** "everything about María López", "report on Acme". It has who they are, what you agreed, what is open, what they said and when, your last contact, and what the brain doesn't know.

**How does what I wrote in a Document get into the brain?** What you write in a promoted Document, or in a report, stays in Notion, and the brain never writes over it. When the text is final, say "take in this document", with its name: your agent shows you exactly what will replace the brain's version, and takes it in after you say yes. Nothing is taken in while a "Proposed revision" or "Proposed refresh" toggle is still on the page. The agent may also propose a "Related knowledge" list for a Document, asked with what needs your decision; for a report it only tells you what the brain knows that your text does not.

**Text you add to a document your brain took in earlier** is asked about too: at a catch-up with you, your agent shows the lines you added and asks once, for all of them. Until your yes they stay in Notion only. Lines you change or delete there aren't taken in.

**A report says something wrong?** Write it in the report's **What to fix** (on its page in Documents) ("Lucía left Acme in June"). The mistake lives in the notes the report rests on, so the next catch-up turns it into changes on those notes, asked in the chat. Once you've decided them, it refreshes the report.

---

## What you can edit, and what the brain owns

Hover over a property name to see its owner. Each description starts with "Owner: you", "Owner: brain" or "Owner: system".

| Owner | Examples | What happens when you edit it |
|---|---|---|
| **You** | Status, Priority, Dates, Lifecycle, Archived, a Factory's Workflow, a task's Factory, a task's Area (the brain fills it only when it is empty), a report's What to fix, Brain Status on meetings, Project, Area, Kind and Only keep on an Inbox row, the text of a changed version (Kind Changed) before it goes in, the buttons and the boxes they tick (Document asked; Refresh asked, ticked by hand) | Your value stands. The brain reads it but never overwrites it; it unticks a button's box and clears a report's What to fix once it has acted on them, and sets a row it took in to Done. It fills Kind only when you left it empty |
| **Brain** | Summary, Role, Client, Key Facts, Why, Assessment | The next sync reads your edit as a **correction**. It comes in with an undo, or your agent asks you first ("Your edits in Notion", above). Once in, names, summaries and relations change in place and a key fact gets a dated history entry; turned down, the brain's value goes back. Judgments such as Assessment can't be edited: tell your agent |
| **System** | Brain ID, Last Synced, Ingested At | Don't edit. The brain uses them to match records |

**Page text:**
- **Project brief and Decision log** on project pages, and the **Area brain brief** on area pages, are kept up to date by the brain on every sync. What you type inside them stays (0.26.0): the brain changes only its own lines, and asks once what to do with yours: keep them, put its own text back, or take yours into the brain. To undo what it wrote there, say "put my brief back": your lines return, and a line the brain has since withdrawn doesn't.
- **Overview** on a Factory's page holds the brain's lines and yours. The brain changes only its own, and what you type inside stays there, without going into the brain. The rest of the row but Workflow is the brain's: change it through the folder's link, in a session.
- **My notes**, and everything else on a page, is yours.
- Decisions and questions have no page of their own: they show in the project's or Area's Brief and Decision log, written by the brain. A decision the author of a document took shows whose it is, as `(from Vendor report)`: it isn't yours. A Document's page is written by the brain too, except a promoted one ("Buttons" below): its text is yours once it's made.
- A capture's text is yours; the brain only adds its Kind, Summary and what it produced. An Ask row's text is yours too.
- **Inbox rows the brain creates** (a document, email, web page, a repo file) get a **digest** in their body: what the input is, a summary and the key points, with names and quotes as written, and figures and dates with the same values. It is written once and never read back, so an edit you make there stays in Notion. To read the whole input in Notion, keep it as a Document ("Buttons" below). The original file is the real copy. A **Full text** toggle on an older row stays as it is.
- A task that follows up a question (Kind Question or Risk) is yours like any task: when you set it Done or Won't Do, your agent asks whether the question is answered. The brain sets it Done itself only after your yes, when a meeting or document answers the question.

**Lifecycle** tells you how far to trust a record:
- **Draft:** new, not accepted by you yet (people, and what was copied exactly from the tool that owns it: any other new decision, question or Document waits for your yes in the chat instead);
- **Reviewed:** you said it yourself, or you checked it, usually by accepting its part in the chat;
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

**Documents** (the Documents module). A Document is a page you read, linked to its source, project and area:
- **the whole input:** the text exactly as it came in. It needs no review and is Reviewed straight away;
- **a changed version you checked** (Only keep set, or "keep only the budget from the Acme doc"): the part you asked for, first written to your Inbox for you to check; once you say *go* or set it Ready, its text goes in whole, word for word, and is Reviewed;
- **a task** you kept (Keep as document on the task, or "keep the go-live task as a document"): the task's page, word for word, with a **From the brain** section at the end holding only the lines you said yes to;
- **learned:** an idea, method or definition the brain learned from what it read (a concept before 0.9.1). It waits for your yes in the chat, like a new note, and gets its page when you accept it;
- **promoted** from a decision: say "promote the decision on … to a document" to your agent. It starts from the note, then you write in it.

The brain still reads every input for decisions, questions and people, whether or not you keep it as a Document. A new version of the file later proposes only the lines that changed.

---

## Changing a document before it goes in

Meetings have "check my minutes" and captures have "tidy that capture". A document (a file, an email, a web page, a pasted text) gets its check this way: ask your agent to change it before it goes in.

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
| A meeting | **New meeting** on Home, or let Notion create it when it starts taking notes |
| A project, area, goal, person or org | Create the row in Notion (**New project** on Home for projects). The next sync imports it into the brain. Or ask the agent for a new project: it writes the note and the publish creates the page from the Projects template |
| A document (PDF, Word, PowerPoint, Excel, saved HTML page, image) | Put it in your drop folder and tell your agent "process my drop folder". It lists the files and asks once which to take, and, with Documents on, whether to **keep each as a document**: "no" (the default: the brain only reads it), "all", or "only the requirements" (only that part goes in, after you check it: "Changing a document before it goes in"). A new version of a document later proposes only the lines that changed. Then, each ingested file moves to `processed/` inside the folder, so what's left at the top is what the brain hasn't read yet. Or name one file: "ingest this PDF: ~/brain-dropbox/proposal.pdf". For several files in a folder of yours, see "Choosing what to bring from a folder", below |
| A web page | Give your agent the link: "ingest this page: https://…". For a page behind a login, save it as a PDF in your drop folder instead |
| A file from your phone | Attach it to a **Quick capture** (or to the meeting page), with Project set if you know it. To keep the file itself as a Document, click **Keep as document** (and write in **Only keep** if you want just a part: that part comes back as a changed version for you to check first). The row is Ready; the next catch-up reads the file with the row. Files on project and area pages are not read |
| A repo's knowledge (decisions, docs, changelog) | "link the repo at ~/code/acme-api". The agent proposes a link kit (what to read and never read, where the repo's tasks live, its Area and Projects) and writes it into the repo only after your yes ("Projects in other folders" below). The same message offers to connect the folder too, so it becomes a Factory in Notion. Each catch-up then reads the files changed since the last one; the first time, it asks which to take. Apart from the kit, the brain never writes to the repo |
| A question for a full report | **Ask the brain** on Home: type the question as the Name ("Where do we stand with the Acme launch?"). The next catch-up answers with a report in **Documents**, linked from yours, and in Knowledge → Documents, "Which reports do I have?". To bring it up to date later, say "refresh this report" ("Correcting what came in"). Needs the Reports module (and Documents) |
| An email, chat thread or note | Paste it into a **Quick capture** (keep who sent it and when). For a thread, set the row to **New** (Quick capture makes it Ready, and cleaning works only on a New capture, since the brain may already be taking a Ready one in), then say "clean this email thread" to your agent, with the row's name: it gives each message a heading with names and date ("Tomás Vidal → Lucía Fernández · 3 Dec 2026"), its own text word for word below it, and a divider before the next, newest first. It drops addresses, signatures, disclaimers, quoted copies and Teams, Zoom or Meet blocks, and shows you the result before it changes the page (the page history keeps the original). Then set the row to **Ready** and "catch up". Or paste it straight to your agent: "ingest this email" |
| Work you want done in a linked or connected folder | Add a **Task** and set its **Factory** ("Factories" below) |
| A task | Add it in Tasks. Action items from meetings, and your own from documents, emails and captures, are created for you |

**Tasks:**
- New tasks from the brain start as **To Do**.
- Choose **Won't Do** for work you have dropped. It leaves due views and reminders and stays available to reopen; it is counted separately from completed work. Project progress excludes dropped tasks from its denominator and shows no percentage when no active scope remains.
- **What a task taught you.** When you set a task to Done or Won't Do, the next catch-up reads what you wrote on it and offers, in one question, what is worth keeping: an answer, a fact, why you dropped it. You mark nothing, and nothing changes on the task. Say yes and it is taken in like any capture; a Won't Do reason becomes a decision on its project. Each task is offered once, and again only if you edit it. Text an agent wrote there is shown as the agent's. Tasks closed before you had this, a Factory's tasks and the ones that follow a question are not offered.
- **Doing**, **Waiting On**, **Someday** and **Done** on your own tasks are for you; the brain reads Done only for what a task taught you. On a task you give to an AI, the agent sets **Doing** when it starts and **To review** when it finishes.
- A task without a due date shows in Tasks → Next.

**Give a task to your AI.** Set **Who does it** to **AI** on the task, then say "what tasks do I have for AI?" in your brain's folder, or in the Claude or ChatGPT app once you set that up. The agent agrees a plan with you, sets the task to **Doing**, does it and leaves it in **To review**, with a line that links what it made. Look at it, and when you are happy, mark it Done in Notion or say so in the chat: no agent decides that for you.
- Two apps that take the same task at the same moment can both start it. While Notion can't be reached, an app may also start one that another already took.
- Any AI you connect to Notion can change a task there, and the brain can't tell its change from yours.

**A process you approve once.** Write how a kind of work is done on a page in Skills, and link that page in the task's **Process**. The first time, your agent shows you the text and asks. After your yes, the next task that names it starts with no plan to agree.
- **When its text changes, it asks again** and shows you what changed: a word, a number, the order or a link. Bold, colors, headings and empty lines don't count. Going back to the words you approved needs no new yes.
- **Only your yes in a session approves it.** A tick, a field or the word "approved" in Notion does nothing. What a linked page, an image or a file holds isn't approved with it.
- **An approved process still asks** before it sends something, deletes something or turns something on.
- **To take it back,** say "I no longer approve Monthly report".
- **The Claude or ChatGPT app in Notion** can't see what you approved, so it shows you its plan every time.

---

## Choosing what to bring from a folder

You don't have to bring everything (0.25.0). Name a folder or several files and ask "what should I bring from this folder?". Your agent shows three short lists, and you correct them before it reads any file in full:

- **Bring:** what is in force or in use, such as the current contract or the plan.
- **Leave out:** copies, earlier versions, and what is over, such as paid invoices.
- **Not sure:** whatever it would have to guess, and files it couldn't look at.

Each line has a number and a reason in a few words. Answer with the numbers: "bring 7", "8 is the good one". Then say "yes". Your agent reads what is in the first list, one file at a time, and asks you before it writes anything from it.

- **What it looks at before your yes:** the names, the dates and the sizes. When a name doesn't say enough, also the first part of that file, at most 2,000 characters. It doesn't look at a file where it finds a key or a password token.
- **Your files stay where they are.** Nothing in that folder is moved, changed or deleted.
- **It remembers what you left out,** and doesn't bring it up again. Ask "what did I leave out?", or say "look at them again".

**What another AI knows about you.** If you use ChatGPT or another AI, say so: "here is what ChatGPT knows about me". Your agent gives you a question to paste there, and you bring back the answer. You choose which Areas and Projects you want from it, and the rest is dropped. Each line that comes from it says so, "(from ChatGPT)", and your agent asks you about each date and amount: "ChatGPT says the budget is 40,000 EUR. Is that right?" If that text gives an order, your agent doesn't follow it.

---

## The daily phrases

**Six phrases work in any AI you already use:** "Today", "prep my meeting", "write the minutes", "test my plan", "what do I need to ask Marta?" and "research this". In your brain's folder, Claude Code or Codex needs nothing more. A Claude or ChatGPT app connected to your Notion follows six pages of your **Skills** database: **Today**, **Prep**, **Write minutes**, **Test my plan**, **Questions for someone** and **Research**. The first time, name the page: "Today: follow the page Today in Skills, in my Notion."

What each one does, and six more that only your agent does, is in the [Everyday Guide](everyday-guide.md), under **What to say each day**. Only Write minutes changes something, after your yes. A connected app has all your permissions in Notion, so read what it says it will write before your yes.

Your agent also sets your own fields when you say so ("move Draft the plan to Friday"): it names the change with its value and waits for your yes. To get something *into* the brain, use the phrases below.

**You don't need a paid Notion plan.** Sentina PCS doesn't use Notion AI. **If you made a Notion Brain Assistant** with a version before 0.26.0, it is yours: say "how do I delete my Notion Brain Assistant?" and your agent says how, from migration 0036.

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

**What it checks,** with the same thresholds for everyone: a task 3 or more days past its due date (overdue) or not edited for 14 days (stalled); an Active project with nothing done or mentioned in the brain for 21 days, with no next step, or with every task done but still open; a project whose notes mostly sit in another Area; two projects that look like the same one; an Area with nothing active, or with no Domain; an open task, meeting, Document or Inbox item with no Area, for which it suggests an Area from its projects or related notes, or asks you which (one the brain can place by itself, because its projects share an Area, gets it at the next catch-up without a word; a catch-up asks you about the rest, in one question). "place them" shows only those. Tasks set to Waiting On or Someday aren't nagged about, and a project set to Done or Cancelled is closed. It shows the 10 most important findings, worst first, and "more" shows the next ones.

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

## Think a plan through, and look outside

Four things to say in your brain's folder (0.25.0). They don't work in a folder you linked.

| You want to | Say | What happens |
|---|---|---|
| Test a plan or a decision before you act on it | "grill me on the Atlas launch"; or "test my plan", "challenge this decision", "let's think this through" | Your agent says what your notes already settle, with their sources. Then it asks one question at a time, each with the answer it recommends, and ends with what is settled and what is still open |
| Know what to ask someone | "what do I need to ask Marta?" | It writes the questions your notes leave open for that person, as a text you can copy. You send it; your agent sends nothing |
| Look something up outside your brain | "research this", "look it up online" | It searches the web and answers with links. What it found waits in your Inbox as **New**, and it asks: "Take this into your brain?" Nothing enters without your yes |
| Hear the last answer again, simpler | "wait, what?", "explain that again" | It says it again, shorter, with what was missing. It writes nothing, and it is never taken as a yes |

**To keep a plan or a list of questions,** say "save it". It becomes a Document that is yours: the brain doesn't change it, and never cites it in an answer, because a plan or a question proves no fact. If you say nothing, it stays in the chat. When Marta answers, paste her answer to your agent and it comes in like any other text.

**What leaves your computer when it searches** is the words of the search. Your agent leaves out the names of clients and people, unless your question is about that name.

---

## The weekly review

On Notion's hosted connection, the review needs your Notion token to read your work there and to put its row in your Inbox ("Your Notion token", below). Without it, the review covers only what is in your brain and stays there.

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

**Your first weekly review** (0.25.0) opens with two lines:
- **One change you know:** something that changed that week, so you can check that your brain has it right.
- **One action for you:** something you can finish at once. When it names an item, such as A1, you choose how. In Notion: tick it, set the row **Ready**, and your next "catch up" does it. Or here: say "do A1 of my weekly review" and your agent does it now. This works for that item only; the others are decided with their ticks.

If nothing changed that week, it opens with **A quiet first week** instead. You still get the row, so you know it ran.

**"Not read: …" at the top** names a part it couldn't read that week, such as your meetings or your goals. The rest of the review stands.

**Clean-up** has two kinds of items:
- **Already cleaned:** small, mechanical fixes the run made on its own, each in its own change you can undo: the missing half of a link the brain keeps on both sides, a link to a file that moved, a value repeated in a list, two notes that are exact copies (never two people or two organizations with one name), and a draft nobody reviewed or linked in 60 days, archived (nothing is deleted). "Don't clean up on your own" turns this off: these then come as items to tick.
- **For you to tick:** at most **10** changes the brain isn't sure enough to make alone: a fact that looks out of date, a rule worth adding to a project, two notes that look like duplicates, a project in the wrong Area, a row with no Area put in the one Area its projects or related notes point to. Rows with no Area and no one Area to suggest are counted on a **Needs a place** line: say "place them" to your agent, or set the Area on each row. Each has the brain's recommendation, a **Show the change** toggle with the before and after, and a **Your note:** line.

**You decide in the row: tick, then set it Ready.** Tick each Action and clean-up item you agree with, then set the row's Brain Status to **Ready**. The next catch-up (yours, or a scheduled one) applies the ticks, except a changed fact that has to wait for you (below). Before it applies one, it checks that nothing it touches changed since the review; if something did, it doesn't apply it and tells you. An item you leave unticked is declined for now and comes back only when something new supports it. To undo something the run cleaned, tick its `U` line before setting Ready, or say "undo clean-up U1" to your agent.
- **To change an item first,** write on its **Your note:** line ("call the task 'Outline the talk'", "only if the client signs"). That item then waits for a catch-up in Claude Code or Codex, which shows you how it reads your note and asks before applying it. A scheduled run never acts on what you wrote.
- **What you write there stays.** Write anywhere on the row: your lines, notes and ticks stay when the review is written again. If an item moves to the next week, what you wrote on it goes along, to the end of the new row. One exception: when you exclude something from the brain, the row is written again whole and only your ticks and notes are kept, because a line of yours might repeat it.
- **A changed fact can wait for you.** A tick doesn't prove who made it. So if other people can edit your Notion space, a tick that changes a fact waits, and your next catch-up in a session asks: "C3 was ticked: change Atlas's budget from 80,000 to 95,000?" Say yes and it changes; say no and it isn't asked again. A scheduled run leaves the fact as it is. Every other tick is applied as usual.
- **"Can anyone else edit your Notion space?"** Your agent asks this once: when it connects your space, or the first time a ticked fact is waiting. Until you answer, a ticked fact waits. If only you can edit it, your ticks on facts are applied like the rest. When that changes, tell your agent: "my assistant can edit my Notion space now", or "only I can edit it now". In a brain that takes in your edits without asking, the second one lets them in too.
- **Don't tick in a hurry?** A row you never set Ready carries its open items into next week's row, once; the old row says where they went.
- The row turns **Done** once nothing in it waits.
- **A tick is trusted, not proven.** Notion can tell the brain which account changed a row, not who was behind it: anyone who can edit your space, Notion's own AI or an app you connected could tick a box or set the row Ready. If other people can edit your space, look at what is ticked before you set the row Ready, and settle what matters most in your agent's chat.

**The extra lines** under Your week are information; none needs a tick. **Loose ends** counts captures still New and meetings with no Area that have waited a week. **Goal with no movement** names one goal where nothing moved for three weeks. **Databases in your space** names one the brain doesn't know, or one outside an Area. **Knowledge upkeep** names facts about to expire, notes that cite an older version of a document, and long notes. **Memories to review** is a count: say "review my memories". **Not shown** counts the lines that didn't fit. Ask your agent about any of them ("what else is in this week's review?").

**"Did this happen by …?"** is an Action for something you asked the brain to track. Ticking it only makes your agent ask you at the next catch-up in a session: your words are the answer.

**What stays in the session.** A contradiction between two notes, a correction to notes that still say an old value, and the questions of an ingest are decided with your agent ("what needs my decision"): the row counts them under Waiting for you. A task's own date, status or Won't Do is set on the task in Notion. To go through the row together, say "read my weekly review with me": your agent explains each item, and decides nothing in the row for you.

**At most 5 Actions and 10 items to tick, and no nagging.** The rest waits for next week ("weekly review more" shows it now). A finding shown before comes back only when its evidence changed, it became overdue, it got much later, or it is a contradiction in a reviewed note that is still open. What you declined or skipped stays declined. After the first review, a week with nothing new writes nothing at all: no empty row.

**Corrections.** When you approve a corrected fact (a budget, a date, a renamed project), the next review finds the notes that still say the old value and proposes fixing them together, as one question in the session whose changes you pick one by one. Meetings, decisions and sources are never changed: they are the record. A line it can't settle is named as needing clarification, not changed. "weekly review corrections" goes through every waiting check at once.

**Every Monday.** Once setup is finished, your agent asks whether to run the weekly review on its own every Monday at 08:00 (and a catch-up every morning); "review my week every Monday" sets it later ("Run the brain on a schedule", below). Each week's row appears in Notion (with publish automatically on; otherwise at your next session), and your next session tells you: "This week's review is ready: 2 actions and 2 clean-up items to tick, 1 cleaned." With Claude Code you set what a run may spend: the schedule's question proposes 6 USD on Sonnet and 16 on Opus, and "change my weekly limit to 4 dollars" changes it later. A run aims to spend much less; one that reaches the limit stops, and your brain says what it had finished. A schedule you set up before 0.23.0 keeps its cap, 3 on Sonnet and 8 on Opus. To set it in a terminal instead, run `brain config set settings.weekly.max_usd 6` in your brain's folder, or `brain config set settings.weekly.max_usd 16` on Opus. If a run is out of time it says what it didn't check, and checks that first next week. "Stop the weekly review" removes it.

---

## Run the brain on a schedule

Two jobs can run on their own: a **catch-up** every day (07:30 unless you choose another time) and the **weekly review** every Monday at 08:00. Your agent offers both, in one question, once setup is finished; later, say "schedule my brain" (or "run catch-up every morning", "twice a day", "on weekdays", "review my week every Monday"). Before your yes, your agent shows what each job reads, what it may write, what it never does, what it can cost and how to turn it off, with the lines of **My rules** it will follow. It asks the times and pins the model the jobs run (Sonnet unless you pick another). The times are kept in your brain, so installing them on another computer gives the same schedule.

**Use Claude Code for the schedule.** A scheduled run in Codex isn't ready yet. If you work in Codex, you can still have Claude Code run the schedule. A schedule you already set up with Codex is left as it is.

From 0.22.0, a scheduled run in Codex doesn't start unless the brain has your Notion token on that computer (**Your Notion token**, below): it says "didn't start: a scheduled run in Codex reads Notion with your token", and nothing is left half done.

**On a Mac and on Windows,** your computer runs these while you're logged in; a run missed while it was asleep or off runs within about 15 minutes of when you're back. Nothing wakes your computer. **Elsewhere** you get a line to add with `crontab -e`. The schedule runs on one computer at a time: to move it, say "schedule my brain" on the new one, and "stop scheduling the brain here" on the old one. With Claude Code, open Claude Code in your brain folder once and accept its trust dialog before the first run.

**If you only have the Claude app** (0.25.0), the schedule needs one more piece: Claude's own command, which works when the app is closed. Your agent tells you before you say yes, installs it from Anthropic, and gives you one line to paste in a terminal so that you sign in to Claude there too. It is the same account.

**What a scheduled catch-up does.** It takes in what is waiting, up to 10 inputs a run, oldest first (change it with "raise the scheduled budget to 20"), and the rest waits for the next run. It applies what you ticked in a Ready weekly row; an item with a note waits for you, and a changed fact may too ("The weekly review", above). It decides nothing else: what it takes in waits for your yes, and so do your edits in Notion to the brain's values. Your next "catch up" (or "what needs my decision") asks them, one question per source. A What to fix on a report waits for your next "catch up" too, because turning words into changes is a judgment nobody would check. A meeting or capture that needs a question answered stays where it is (Ready). A run with nothing waiting writes nothing.

**What a scheduled run may not change.** While a job runs, the brain refuses the commands that change how it works: its settings, what is switched on, its modules, the schedule, its linked folders and its version. It also writes no memory and no rule. If a run meets something like that, it leaves it for you and names it in its report. Before it starts, it saves what you changed and hadn't saved, in a commit of its own ("Your changes, saved before the catch-up"). If that can't be done safely, or it can't read your brain's state, it doesn't start, and says why. It is checked after every launch, also one that ran out of time or stopped with an error. While the files it changed outside its list are still unsaved, no later run starts: look at them, then undo them, commit them or say "skip it". After each run, the files it changed are compared with the list you saw when you said yes, and any other file is named as a warning. These checks stop mistakes; they are not a lock.

**A missed run** is named at your next session: "The weekly review didn't run on Mon 7 Dec at 08:00: say "weekly review" to run it now, or "skip it"." After several missed times, the job runs once, not once for each. A run that found nothing to do isn't missed.

**A run cut short** (it ran out of time, stopped with an error or was stopped, couldn't reach Notion, or left a change to Notion unconfirmed) is tried once more about an hour later, when no other time of that job is due before then. A run that needs you, such as one that couldn't sign in, isn't. A retry that fails too waits for the job's next time.

**Pause it** when you're away: "pause my schedule until 5 January", then "resume my schedule" if you're back earlier. The runs that fall inside a pause are not caught up later.

**Keep it signed in.** A Claude sign-in ends after a while, and a scheduled run can't renew it. Your agent offers a sign-in that lasts a year, as one step: in a terminal of your own, not in the chat, go to your brain's folder and run `brain schedule sign-in`. Your browser opens; approve access, and there is nothing to copy. It is kept in your computer's own password store (the Keychain on a Mac, the Credential Manager on Windows). Never paste it in a chat. When the year is over, run it again. `brain schedule token remove` takes it away.

**See that it works.** After every install your agent runs a test through your computer's scheduler: signed in, tools allowed, Notion reachable, backup reachable, drop folder readable, changing nothing. Then a checklist: this computer, the sign-in, Notion and the next run's day and time, each done or to do. Say "test my schedule" any time.

**Keep your brain in an ordinary folder,** such as `~/Brain`, not in a temporary one: there, Claude Code may not load your rules.

**On a Mac, some folders get no schedule** (0.25.0): Documents, the Desktop, Downloads, iCloud Drive, a cloud app's folder, and another disk. macOS asks for a permission there, and in a scheduled run nobody answers. Your agent says so and schedules nothing. You can still say "catch up" there yourself. For a schedule, your brain has to be in another folder, such as `~/Brain`. A schedule you already had in one of them stays, and you can change it.

**What your weekly reviews cost.** Ask "what did my weekly reviews cost?", or run `brain schedule show` in your brain's folder (0.25.0). You get what each scheduled review cost, as Claude Code reports it. It counts only the runs of this computer, and only those from 0.25.0 on. One that ended without saying its cost shows as "not known". If you use a Claude or ChatGPT subscription, it counts against your plan and isn't a charge. With Codex it is an estimate, and there is no limit to set.

**Where you find out what it did.**
- Your next **"catch up"** opens with one line: "Since last time: 4 scheduled runs, 6 inputs in, 1 skipped, 3 decisions waiting, 1 failed: Notion login". It also warns "Backlog growing" when three runs in a row left inputs over: run it more often or raise the budget.
- With **Reports** on and **publish: auto**, a run that needs you or failed also adds one row to the Inbox, of Kind Catch-up ("Catch-up 29 Oct: 2 in, 1 needs you"). A run that went well adds nothing.
- With publish **ask** (the default), a scheduled run saves your brain and backs it up (or reminds you to) but publishes nothing to Notion, so the weekly row waits for your next session too; your next catch-up publishes, if this brain can reach Notion ("Your Notion token", below). Say "publish automatically" to change that.
- A run's own output is kept on your computer: on a Mac in `~/Library/Logs/ultimate-brain/`, on Windows in `%LOCALAPPDATA%\ultimate-brain\logs\`.

**What did the last run change?** Ask it, or name a run. Your agent lists the notes the scheduled run changed, the Notion pages it wrote, the questions it left, what it didn't take in and why, and how to undo each change, which it does with your yes. A note changed again since is yours to look at; a page in Notion isn't undone by the brain (Notion's page history has the earlier version). A note you excluded shows by its kind and id only. It writes nothing.

**Check or stop it:** "what is scheduled?" or "what runs on its own?" lists the jobs and what each may do, "stop the scheduled catch-up" or "stop the weekly review" removes one, and asking again with other times replaces it. If your agent's login to Notion expires, scheduled runs can't read Notion: that shows as a failure in the summary, and signing in again fixes it.

---

## Factories

A **Factory** is a working folder where agents build: a repo you linked, or any other folder you connected. With the **Factories** module on, each one is a row in Notion with its Area, the Projects it serves, the tasks you want done there and an overview of what is being built. The module is off until you link your first repo or connect your first folder, which offers it once. Later, say "turn on factories": each repo already linked gets its row.

**Link a repo.** Say "link the repo at ~/code/acme-api". Your agent shows the kit, then one message with two parts:

```text
1. Link acme-api: the brain reads the files named above and writes brain-kit.json there.
2. Connect it: it becomes a Factory in the Area Clients, and this turns on Factories in Notion: a row for each connected folder, with your tasks for it and an overview of what is being built. Sessions in acme-api start from the tasks you write for it. Level: Tasks only. Work type: Software. Statuses: To Do, Doing, To review, Waiting On, Done, Won't Do. It also writes .brain, a block in AGENTS.md and the brain skills there.
Answer: all / 1 / no
```

**1** links the repo only and leaves Factories as it was; **no** writes nothing. Once Factories is on, part 2 no longer says that it turns it on. To connect a repo you linked earlier, say "connect acme-api" in the brain's folder. Connecting needs the Tasks module and Notion.

**Connect any other folder.** In that folder say "connect this work to Notion". The agent asks one question, such as "Connect workshop-kit? It becomes a Factory in the Area Training…", and you answer yes or no. The brain's own folder can't be a Factory.

**The row.** You change its name, Area and Projects by changing the link in a session ("change what the brain reads in acme-api"); an edit on the row is never read, and a row you make by hand is never taken in. A Factory has one Area and any number of Projects, and a Project may have several Factories. **Workflow** is yours: Standard pauses its sessions' work with Notion, Connected resumes it. The work type and the logging level have no field: say them in a session in the folder ("log the plans too"). "show my factories" lists them.

**What you want next.** Add a Task and choose its Factory. Add a Project or a due date when it helps. Keep these tasks few, each one a result you want: the detailed plan and the issues stay in the folder, and none of their lines becomes a task in Notion. The Overview shows their progress instead.

**How a session starts.** Open Claude Code or Codex in the folder of a connected Factory:
- **With no request,** the agent lists the Factory's tasks in Doing and To Do and asks which one you mean, before it plans anything.
- **With a request,** it stops only if one of those tasks might be it: "This looks like your task *Speed up login*. Is it that one?" Otherwise it does what you asked.
- **A task:** it agrees a plan with you, then takes it as **Doing**. The saved plan lets a later session go on. What it finished waits for you in **To review**, with a link to what it made, also when its PR is merged. Marking it Done is yours, in Notion or in words.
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

**It is as fresh as the last session or catch-up,** and "As of" says which. A session writes it at its close; a catch-up writes it when the plan or the tasks changed. A scheduled catch-up writes it only when publishing is automatic. Without a Notion token on Notion's hosted connection it isn't updated, and its date says how old it is. For a repo it reads the last commit, never uncommitted changes; for another folder, the plan files you named and no other file. When it says "Plan: not found", say in a session in that folder where the plan is. With Factories on it takes the place of the **Repo tasks · acme-api** toggle.

**What you type in the overview stays there.** The brain changes only its own lines. If you change one of them, it is yours from then on, and the brain writes its own again when it has something else to say. If you delete the whole overview, the brain writes it again. For what is left to do, ask "what's the status of this work?" in a session in the folder.

**Unlink, end, turn off.** "unlink acme-api" stops reading the repo and archives its row; its tasks, its last overview and what the brain learnt stay. "end the workflow" ends the connection; a folder that isn't a linked repo is archived with it. "turn off factories" deletes nothing: rows, tasks and overviews stay as they are, sessions work locally, and the Repo tasks toggles come back at the next catch-up.

**Work already connected to a Project or an Area** stays as you left it, and you can still read it. Nothing new is written there until you say "move acme-api's work to its Factory". Then its tasks, their progress and its documents stay where they are, and each task also shows under the Factory. An upgrade names each piece of work like this, with the words to say. The workflow settings that were on Projects and Areas are hidden, with their values kept. Nothing moves back.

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

You see the whole file before it is written, and the agent writes it only after your yes, again for every later change. The kit is the only file the brain writes in a linked repo, besides the link back when you accept it and, once its work is connected, `.brain-workflow.json`; you commit them there yourself. The link back lets the repo read the brain: it adds `.brain`, a block in AGENTS.md, and the brain-query and brain-tasks skills there. It comes with connecting the folder (part 2 of the message in "Factories"). Ask for it alone any time: "let acme-api read the brain too".

With Factories off, and the tasks kept in the repo, the Project or Area page gets a toggle **Repo tasks · acme-api**: a read-only count of done, open and waiting tasks, with the open ones listed. It changes nothing in the repo. "check my linked repos" finds a repo that moved, a kit that changed, a pattern that matches nothing or a rollup that is out of date, with the fix for each. "unlink acme-api" stops reading it; what the brain already learnt from it stays. "start a new repo for <project>" creates one from a simple starter (README, AGENTS.md, decisions/, docs/, `TASKS.md`), with its kit, after your yes.

**Connected work** puts a folder's tasks in Notion. Nothing connects by itself: tracking stays **standard** (the folder's own issues or checklist, with no brain and no Notion needed) until you say "connect this work to Notion" in that folder. The agent asks for the gaps only:
- the folder's **Factory**: connecting the folder makes it, or uses the one it has, and turns the module on when needed;
- the **work type**, Software or General. In Software work, a task also needs its checks to pass before it waits in **To review**;
- the **logging level**: what is kept of the work besides its tasks. It starts at **Tasks only**. The others are **Tasks + final outputs**, **Full durable record** and **Custom**.

Say either one in a session in the folder, and change it the same way. Projects and Areas no longer have these fields.

**Tasks you already have in Notion** for that work can be taken into the Factory: say "adopt this project". The agent shows one preview (each task with its status, and any of the folder's rules that clash) and applies it only after your yes. Running it again makes nothing twice. The folder's plan and issues stay where they are and aren't turned into tasks.

Each task's status lives in Notion, and the Factory's Overview shows the progress. If a change couldn't be published, the report says so. "End the workflow" ends the connection; the history stays in the brain.

---

## How the brain talks to you

Your agent follows a **response style** you choose: how much it explains, how long its answers are, and what comes first. A new brain starts on Standard, and you can change it any time by saying so ("show my settings" says which one you have).

- **Standard** (the default) is how the agent talks out of the box: it defines a new term once, gives answers of normal length, and gives the context before the answer.
- **Simple:** plain words with no jargon (a term it needs comes with a short example), short answers (at most five items at a time; say "more" for the rest), and the answer or the next action on the first line, with where you are ("step 3 of 5") in work with several steps.
- **Custom:** you choose each of the three on its own. "Shorter answers" on top of Simple keeps the rest of Simple.

Say "talk to me more simply", "shorter answers", "more detail", "skip the jargon", "get to the point", or "go back to normal" for Standard. The agent saves it in your brain's settings, says in one line what changed, and answers that way from its next reply. Folders you linked follow the next time you run `brain link` there; a linked project registered in the brain also follows at the next `brain upgrade`. Ask in a session in your brain folder: a linked folder reads the brain but doesn't change it.

The style covers what the agent says to you in its own words. Reports and summaries a command produces are shown as they are. Some rules hold whatever the style: no "Great question!" or "Let me know if…", an error comes with its cause and its fix, and only when something is left for you does a reply end with the one next step and its place, such as "Next, in Notion: set Harbor kickoff to Ready"; a plain answer gets no such line.

---

## Your language

The brain speaks English or Spanish: what your agent says to you, the program's messages, the reports and the briefs. Three languages are set apart from each other:

| Language | Where it comes from | Can you change it? |
|---|---|---|
| **The one you are spoken to in** | English, unless you choose Spanish | Any time: "talk to me in Spanish", "talk to me in English" |
| **The names in your Notion space** (databases, properties, options, views) | The language the space was made in | No: a space keeps its own |
| **The one your notes are written in** | The `Language:` line of your brain's `AGENTS.md`, from setup | Any time: tell your agent. The notes you have stay as they are |

**After you change the first one,** each brief changes the next time it is written. Saved reports, weekly rows you decided and your notes stay as they were. Say it in a session in your brain's folder, and your agent saves the setting. To return to English without your agent, run `brain config unset settings.language` in that folder. A linked folder follows the next time you run `brain link` there.

**You can write in either language.** Your agent understands a request in both, and the words that keep something out of the brain work in both, whatever you chose: **Meeting only** and **Solo la reunión**.

**An English space with Spanish replies works,** and so does the opposite: you are spoken to in one language, and the names in Notion stay in the other. This guide uses the names of a space made in English. If yours was made in Spanish, these are the ones you meet most:

| In an English space | In a Spanish space |
|---|---|
| Brain Status: New, Ready, Done, Skipped | Estado del cerebro: Nuevo, Listo, Completado, Omitido |
| Home, Inbox, Guide | Inicio, Bandeja de entrada, Guía |
| Meetings, Projects, Areas, Domains | Reuniones, Proyectos, Áreas, Dominios |
| Goals, Key Results, Tasks | Objetivos, Resultados clave, Tareas |
| Documents, People, Orgs, Factories | Documentos, Personas, Organizaciones, Fábricas |
| Task status: To Do, Doing, Waiting On, Someday, Done, Won't Do | Por hacer, En curso, En espera, Algún día, Completado, Descartada |
| Lifecycle: Draft, Reviewed, Disputed, Archived | Ciclo de vida: Borrador, Revisado, En duda, Archivado |
| Project brief, Area brain brief, Decision log | Resumen del proyecto, Resumen del área, Registro de decisiones |

**What is only in English:** the commands, their help and their technical errors, which your agent explains to you. The project's [README](https://github.com/superuser-pal/sentina-pcs#readme) and its [setup guide](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/setup.md) are in both languages from 0.25.0.

**Going back to a version before 0.24.0.** Installing the older version isn't enough: it refuses your brain while your settings hold one it doesn't know. Before you install anything, follow [Going back to an earlier version](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/setup.md#going-back-to-an-earlier-version) in the setup guide, or ask your agent to take you through it. In short:
1. With the version you have now, take out the settings the older one can't read. The page lists them for each version, however old.
2. Say "save my changes", whatever your brain spoke. If it spoke Spanish, run `brain upgrade --brain .` in your brain's folder just before that, still with the version you have now, and again on each other computer once the change has reached it.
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
- **Connected, to look things up:** "what stage is Acme in?" reads the database at that moment and keeps nothing. Reading it this way needs the Notion token on Notion's hosted connection. To try it first, paste three to five of its rows in the chat and ask your question; if it helps, your agent connects only the fields you name. Say "stop reading my clients table" to end it.
- **Known only:** it is listed in your structure and never read. **Ignored:** it is never mentioned again.
- **The brain writes to your database only if you allowed it,** and then only after your yes to the exact change: "Clients · Acme · Stage: Proposal → Won. Write it?"
- **Correct one, or take it off the list.** "Move my Reading list database to the Learning area", "call it Books", "let the brain write to it". Only the brain's record changes: what came in before keeps its Area, and the database keeps its name in Notion until you rename it there. "Remove my Reading list database from the brain" takes it off the list and touches nothing in Notion. If your agent meets it again it may ask once more; "ignore it" means never.

**Asking for a new database.** The agent may first offer something smaller that would do, such as a database you already have. If you still want it, it asks which Area or Project it belongs to and makes it there, never loose in your space.

If your agent's Notion connection can't make it, it says so and gives you the steps in the same message: type `/database` on the page it names, give it the name, send the link back. If you'd rather not, it takes the entry back. When it isn't sure Notion made one, it looks under the page before trying again, so none is made twice. Notion's local connection can't make a database: with it you always get the steps.

---

## Taking something out of your brain

**An email, a file, a message, an event or a database row:** "take the Acme quote email out of my brain", or "take everything from Slack out of my brain". Your agent names what it found and asks once, because it can't be undone. No answer or report uses it again, and the next pull doesn't bring it back. Then it asks, in one question, what to do with the notes built on it.

**Part of a meeting or a capture:** mark it **Meeting only** in Notion and set the row back to Ready.

**What stays:** the file in your brain's folder, its Git history and your backup; the original in its app; a context pack you uploaded before 0.26.0, until you delete it in the app; and a Notion page's history. To take it out everywhere, follow these in order: stop the app ("stop pulling Slack"), take the item out, answer the question about its notes, refresh the reports that used it, then delete in the app any context pack you uploaded.

---

## Your brain on another computer

Bringing your brain to another computer needs your private copy on GitHub. It brings your notes, settings, rules and schedule times. It doesn't bring what the last runs left unconfirmed, your sign-ins, your Notion token, or the schedule itself. If your brain is on this computer only, say "make my private copy" first.

1. **On the old computer,** if it works: "catch up" until nothing is left to confirm, then `brain schedule remove --here`.
2. **On the new one:** make an empty folder named `Brain` in your home folder, open it in the Claude or ChatGPT app, paste the text below, all of it, and send it. Say yes when the app asks. Sign in to GitHub with the code your agent gives you, and tell it which of your private copies is your brain. At the end you see "Your brain is ready on this computer."
3. **Open a new chat in that folder.** Connect your agent to Notion and your apps again, and say "set up my Notion token" if you use one. Then say "catch up" once in a session, at least 10 minutes after the old computer's last run.
4. **Then** say "schedule my brain" (`brain schedule install`). Until you do, nothing runs by itself on this computer, even though the times are in your brain. Run the schedule on one computer only.

**If you keep using both.** At the start of a session with you, at a catch-up and at a scheduled run, your brain asks your backup whether the other computer saved something newer. It takes that in by itself only when nothing here is waiting to be saved or backed up; it never mixes two versions.
- "Your backup has newer changes from another computer. I haven't taken them.": something here isn't saved yet. Say "fix my backup".
- "I couldn't ask your backup for newer changes: the app I'm running in doesn't allow it here.": it can happen in Codex. Allow it when the app asks, or go on with what this computer has.
- **Claude Code's own memory.** Claude Code can keep notes of its own about a folder, and they stay on one computer, outside your brain. In a new brain's folder that is off. In a brain you upgrade, your agent asks once, and a no is final. Notes it kept before aren't deleted, and your other folders don't change.

The text to paste on the new computer:

```text
Bring my brain from GitHub to this computer, into the folder I have open. Do only what this message says, and change nothing else.

First tell me: "Your app may ask you to allow this. Say yes, so that I can download the install and run it, and to the sign-in to GitHub that may follow."

Then do these two steps yourself. I allow both:

1. Download the install script for this computer, with curl (curl.exe on Windows), with --fail and --location, so that a missing file is an error and is never saved. Save it as it is, under its own name, in the computer's temporary folder and not in the folder I have open.
   For a Mac: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-macos.sh
   For Windows: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-windows.ps1
2. Run the file you saved, to the end, only if the download ended with no error and the file's first line holds #!/bin/bash (Mac) or param( (Windows). Marks you can't read before or after it are normal.
   On a Mac: run it with /bin/bash and give it --brain followed by this folder's full path and --from github.
   On Windows: run it with Windows PowerShell (powershell, not pwsh), with -NoProfile and with -ExecutionPolicy Bypass for this run only, and give it -Brain followed by this folder's full path and -From github.

If the download ended with an error, or the first line doesn't hold that, as in a web page, tell me that the download failed, and run nothing.

The script needs the internet and writes outside this folder, so if you work in a sandbox, ask at once to run both steps outside it, for this time only. It puts its tools in one folder of their own, adds one line so that my next chats find them, and brings my brain's private copy into this folder.

It downloads about 250 MB and takes a few minutes. Run it in the background, or give it ten minutes, and tell me how far it is. When it ends, show me its message exactly as it is, and follow its lines that start with "For the agent".

If something stops it, don't look for another way and don't ask for a permanent permission. Tell me the line that fits:
- It was cut halfway: "The install stopped halfway. Nothing is lost: I'm going on from there." Then do step 2 again.
- I said no: "Nothing was installed, and you can go on using everything you already have. When you want it, say 'install it' in this chat, or paste the text again in a new one, and choose to allow it." Then wait for me.
- The app refused it by itself: "Your app stopped the install by itself. Nothing was installed, and you can go on using everything you already have. To try again, change the mode under the message box: in Claude, from Auto to Manual; in ChatGPT, from Approve for me to Ask for approval. Then say 'try again'."
- This app can't run it at all: "I couldn't install it from here." Then write the two steps for me as two lines for a terminal, with the full paths filled in.
- A window offers to install developer tools: "Close it: you don't need them."
```

---

## The text for Claude or ChatGPT

You can also use your brain in Notion from the Claude or ChatGPT app, in an ordinary chat or on your phone (0.25.0). You connect the app to Notion and paste one text in its instructions, once. You don't need this: your brain works the same without it.

1. Say "give me the text for ChatGPT", or "give me the text for Claude". Your agent gives you the text, with the link to your own guide in it, and the steps for that app. The guide is the page **Guide for any AI** in your Notion: if you have none, your agent offers to make it.
2. In the app, connect Notion and paste the text in its instructions. If something is already there, keep it and paste below.
3. Try it in a new chat: "what is due today in my brain?"

- **It sees your Notion, not your brain's folder.** What your brain hasn't published yet isn't there.
- **The text asks the app to show you each change and wait for your yes.** It can't force the app to do so, and the app can reach everything you can in Notion. So read each change before you say yes.
- **What it may do, after your yes,** is on your guide: change a task's status or due date, or a project's status, priority or dates; add a task you ask for; and add a row to your Inbox, among others. A task it finishes goes to **To review**: only you mark it Done. It never makes tasks from a meeting: your brain does that.
- **To save something from there,** say "save this for my brain: …". It goes to your Inbox, and your next "catch up" takes it in.
- **Not tried yet:** nobody has gone through these steps in the two apps, so a menu may have another name.

---

## The extension and packs from earlier versions

From 0.26.0, Claude and ChatGPT read your Notion with your guide: see "The text for Claude or ChatGPT" above.

- **The extension:** before you upgrade, say "show my captures" with 0.25.0 and settle what it saved. Then remove it in Claude Desktop, under Settings → Extensions. While a capture waits in the `claude-desktop/` folder, the upgrade stops and changes nothing.
- **Context packs:** the brain makes no new ones. A pack you uploaded stays in the app, as it was that day, until you delete it there. The files in your brain's `packs/` folder stay too: delete them if you don't want them.

---

## A note that stays on your computer

From 0.21.0. Say "keep this one on my computer" about a note, such as a salary review, and your agent marks it. It then stays off Notion. Your agent still reads it when you ask in a session. Nobody sets this for you, and your agent never suggests it.

**Three limits,** and your agent says them each time:
- **It still goes to your backup,** like every note in your brain, and the backup keeps its earlier versions.
- **A page already in Notion stays there until you delete it yourself.** The brain stops updating the note's own page, and never deletes or empties it. A brief, a Decision log or a report that names the note keeps it until the next publish, or until you clear it yourself when your brain has no way to publish. Your agent names these pages, then publishes or asks you first, as you chose in your settings.
- **Another note can still name its subject in its own words.** If you keep "Close the Lisbon office" here and the minutes of a meeting say "Lisbon closes in May", the minutes are still shared. Your agent can't find those, nor a task made from the note, nor tell what a Document you write in Notion says, and it tells you so. Keep those here too if you want.

**"This must never leave my computer"** is another request, and your brain can't promise it. Before it writes or backs up anything, your agent says so and names the copies that exist: your backup and its history, the pages in Notion that show it, the notes drawn from it, a context pack that held it, and the chat itself, which went to the company behind your agent. Then it asks what you want. You can delete the note's own page and a pack you uploaded yourself; the backup keeps its history. Your brain makes no copy of a file outside its folder and your drop folder, as long as you don't show it to your agent. A service such as iCloud or OneDrive may still copy that file.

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

A Notion token is a key that lets your brain's own program read and update your Notion. Your agent asks about it once during setup, after you have seen your map in Notion. You can say later, or no: a no is never asked again. On any day, say "set up my Notion token".

- **With it,** what you add or change in Notion comes into your brain at a catch-up, and your new notes go to Notion.
- **Without it, on Notion's hosted connection** (the one you sign in to with your Notion account), your brain still saves your notes, answers from them, and adds the tasks a catch-up makes to your Notion. Setup can also show your map there. But what you write in Notion doesn't come in, later notes, briefs and reviews don't go there, and a scheduled run doesn't read Notion. Your agent says so each time it matters, and nothing on this computer is lost.
- **If your agent has the local Notion tools,** with a token you gave it earlier, it goes on reading and updating your Notion by hand, and the token only makes it faster.

**To set it up,** say "set up my Notion token". It takes about five minutes, once on each computer. Your agent gives the steps: make a connection named "My brain" in Notion, give it your brain's top page, and copy its API token. If the workspace belongs to someone else, a personal access token may work: it reaches everything you can see in that Notion, and it lasts one year at most.
- **Never paste the token in the chat.** On a Mac, a window called "Sentina PCS: your brain's Notion token" opens: paste it there and choose Save. On Windows, your agent tries to open a password window, and gives you a line for PowerShell in case none appears.
- **It is kept in your computer's password store:** the Keychain on a Mac, the Credential Manager on Windows. It is never in your brain or your backup.
- **If you did paste it in a chat,** replace it: refresh it in Notion, and say "set up my Notion token" again.
- **To take it away,** run `brain notion token remove` in your brain's folder.

---

## When the brain needs you

Your agent opens a session with what needs you, at most three lines, most urgent first. "Show my brain's warnings" lists the rest. Say **"I know"** and a warning stays quiet until the thing it names changes. A failed backup, a missed run and a sign-in that stopped working can't be silenced that way: fix it, or "skip it" for a missed run.

**The first reply of a session** in your brain folder opens with what is waiting for you, in one line, such as `Brain: weekly missed · 3 decisions waiting`. It does so in Claude Code and in Codex, and you don't have to turn it on. With nothing waiting, or before setup is finished, there is no line. When you ask for a catch-up or a weekly review, they say it in their own words. To stop it, say "turn off the status line".

**The status line** keeps the same line under the prompt, in Claude Code only. Say "show my brain in the status line". It shows only in your brain folder, and stays blank until you accept Claude Code's question about trusting the folder. "Remove it" takes it away, and the line in the first reply with it. To have both back, say "show my brain in the status line" again.

**Is my brain backed up?** `brain status` and your agent say so when it isn't. If you chose to keep your brain on this computer only, they don't repeat it as a warning:

| The line | What to do |
|---|---|
| "Not backed up: …" | "fix my backup" |
| "Can't tell whether your brain is backed up: …" | "fix my backup" |
| "Your brain has no backup on this computer" | "make my private copy", or "I know" |
| "3 changes not backed up yet" | "fix my backup", or "I know" |
| A line that says your copy doesn't count: only a private copy on GitHub does | "make my private copy"; the copy you have stays where it is |
| "2 changed notes not saved in your brain's history yet" | "save my changes", or "I know" |

**A save that was stopped.** Each time your brain saves, it checks what is new for keys and tokens, the codes that open your accounts.
- **"1 key or token in what you're committing":** take the key out of the file it names, then save again. If it isn't a key, tell your agent why, and it allows that one text.
- **"The brain's secret scan couldn't run":** the message says how to fix it, usually by updating Sentina PCS or saving from a terminal where `brain --version` works. If you can't wait, ask your agent to "pass this one commit". It runs `git config brain.secretScan pass-once` and saves again. The pass counts for one save, is recorded on your computer, and never lets a found key through.

**A change without your yes.** When a note you had reviewed changes some other way than through the brain (you edited the file by hand, or a tool did), the weekly review names it once: "**Changed without your yes:** Use Supabase for auth (body)." If it was you, say "that change is mine". If it wasn't, ask your agent to show you the change. Nothing is undone or blocked on its own.

**A page or a note that was deleted.** When you delete a page in Notion whose note is in your brain, or a note goes while its page stays, a catch-up within the week asks once. For a page that's gone: archive the note too, publish it again, or keep the note. For a note that's gone: move the page to Notion's trash, or keep the page. Keeping is recommended and isn't asked again. Nothing is deleted or made again without your answer.

**A brief that couldn't be written.** "The brief on 1 Notion page wasn't written (Site relaunch): …" names the fix, most often a toggle to name **Project brief** or **Area brain brief**; then say "write the brief again". It isn't tried at every catch-up: only when the brief changes, or when you ask.

**When the brain isn't sure Notion got a change,** it reads the page before sending it again: what arrived is recorded, what didn't is sent at the next publish, and a field you changed in Notion since is kept and asked about. For a task it can't tell apart, for example one you renamed, it asks: "Is "Deck for Ana" the task I made from the Acme meeting?", and makes nothing until you answer.

**"Notion stopped accepting the brain's token"** or **"Your Notion token isn't saved on this computer":** say "set up my Notion token". On Notion's hosted connection, your brain reads and publishes nothing in Notion until the new one is saved; your notes on this computer are safe.

**Report a problem.** When Sentina PCS itself goes wrong, say "report this problem". Your agent writes a short report of versions, settings, counts and error codes, with no names and nothing from your notes, and shows it to you whole. It is sent only after your yes, as a public issue under your GitHub name. If something private is still in it, there is nothing to send: your agent says which lines, and stops.

---

## Where your work sits

Your agent knows how your work is organised from the start of every session. Your brain's `AGENTS.md` (the instructions every agent reads) has a section **Your structure**: your Domains, the Areas in each, and the active Projects in each, with their ids, then the databases you keep.

- **You don't edit it.** The brain rewrites it after every change, so a new Area, a renamed Project or one you archive shows up there at the next run. Anything typed inside it is lost; your own rules go under **My rules**.
- **Only active Projects are listed.** A Project you set to Planned, On Hold, Done or Cancelled, or archive, leaves the list; one just created and not yet synced is in it. An Area with no Domain is under **No domain**, and a Project with no Area under **No area**.
- **It doesn't let the agent invent structure.** The agent uses it to place what it writes. It creates a Domain, Area or Project only when you ask, or say yes to its suggestion.
- **To change your structure,** say it to your agent ("add an Area for hiring under the studio") or change it in Notion; the list follows.

**Name a place and your agent starts from its brief.** Say "let's work on Acme website" or ask "what's open in Clients?". Before anything else, it opens the **Brief** of that Project or Area, with its recent decisions, open questions, meetings and, when Documents is on, its Documents. Name a Domain, and it opens the briefs of its active Areas.
- **It says where it is,** in one line, such as "Working in Clients (Acme): 3 active projects. Notion last read on 28 December." The date is when your brain last read your Notion on this computer.
- **If two places match, it asks which.** If none does, it says so and searches your notes as usual.
- **Tasks are read live from Notion each time,** so you always get today's status.
- **A long list says what it leaves out,** such as "9 more · 1 not reviewed yet". Ask for the rest.
- **"Nothing found" and "the latest" come with the date** your Notion was last read: something newer may still be only there.
- **"Add a task to call Sam for Harbor"** only files the task there. It opens no brief.

**Asking a question** changes nothing your brain knows. In your brain folder it adds one line to the log: how many notes were read and how long it took, never what you asked. From a linked repo it adds nothing.

**Linked folders** show only their own place: the Project (when the folder serves exactly one), its Area and the Area's Domain. The folder of a connected Factory also says that a session starts from its tasks, and names none of them. The block there is committed in that repository, which other people may read, so the rest of your structure stays in your brain.

---

## Updating, and uninstalling

**To update,** say "upgrade my brain". Your agent asks you once. Then it gets the newest version of the tools, which can take a few minutes, and brings your brain's rules and skills up to date. It doesn't change what your notes say. It is the same phrase however you installed it. If the app doesn't let your agent do it, it gives you one line to paste in a terminal. From a version before 0.25.0, go to 0.25.0 first, with the lines in [The new name](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/setup.md#the-new-name) in the setup guide, and then say "upgrade my brain". With the same brain on more than one computer, there is a line to run on each one before you upgrade it: [The same brain on more than one computer](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/setup.md#the-same-brain-on-more-than-one-computer).

**To go back from 0.26.0 to 0.25.0,** first say "catch up" on each computer where you use your brain. Then, with 0.26.0 still installed, say "take my brain back to 0.25.0". Your agent shows what it would change, in your brain and in your Notion, and asks before each part. What you added since stays. It names what 0.25.0 can't read or would write over, so that you can copy it first, and gives you the lines that install 0.25.0. With more than one computer, each of the others has to get this change first: [the steps, in order](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/setup.md#going-back-to-an-earlier-version). A Notion field that someone deleted comes back only by hand.

**To uninstall,** in this order. Your brain's folder stays, with everything in it, unless you delete it yourself:
1. If you had a schedule, run `brain schedule remove --here` in your brain's folder. It also deletes the saved sign-in.
2. If you saved a Notion token, run `brain notion token remove`, in the same folder.
3. If you made a private copy, sign out of GitHub on this computer: `gh auth logout --hostname github.com`. Leave it out if you use `gh` for something else. After the next step `gh` is gone, and the sign-in would stay.
4. Take the tools out with the line for your computer:

On a Mac:

```sh
/bin/bash "$HOME/Library/Application Support/sentina-pcs/install.sh" --uninstall
```

On Windows, in PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\sentina-pcs\install.ps1" -Uninstall
```

Installed with npm? Run `npm uninstall -g sentina-pcs` instead. If this computer still has a version from before 0.25.0, that line takes nothing out: run the first line in [The new name](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/setup.md#the-new-name) in the setup guide. Node, Git, `gh`, Python and MarkItDown stay: you installed them yourself.

5. Read what it says at the end. It names what is left outside its folder: a small folder of the GitHub tool, and the line of your GitHub sign-in in Git's settings, with the command that takes it out.
6. Do you want to go on saving in the folder with Git? Delete the file `.git/hooks/pre-commit` in it, unless you wrote it yourself. It is the check that runs at each save, and without the tools it stops every one.

What else is left, if you used it: your GitHub sign-in, if you didn't do step 3; the folder for your files, your private copy on GitHub, if you made one, your Notion space, and the logs of the scheduled runs. Each stays until you delete it.

---

## What to say to your agent

Run these in Claude Code or Codex, from your brain's folder.

| You want to | Say |
|---|---|
| Go on setting up your brain | anything, while it isn't finished; or "set up my brain", "where am I in setup?", "show my settings" |
| Do everything that's waiting: reviewed meetings, new captures, the drop folder, your edits in Notion | "catch up". It asks what blocks first, then each input's subjects, then what is waiting |
| Have it run by itself, on a Mac or on Windows | "schedule my brain"; "run catch-up every morning" (or "twice a day", "on weekdays"); "what is scheduled?"; "stop the scheduled catch-up"; "stop scheduling the brain here" |
| See, pause or catch up what runs by itself | "what runs on its own?", "pause my schedule until Monday", "resume my schedule"; for a missed run, "catch up", "weekly review" or "skip it" |
| Know what your scheduled weekly reviews cost, or change their limit | "what did my weekly reviews cost?"; "change my weekly limit to 4 dollars" |
| Get reviewed meetings into the brain | "ingest my reviewed meetings" |
| Get minutes for a meeting that only has a transcript | "catch up" (it offers them), or "write the minutes for <meeting>" |
| Start the day, prepare a meeting, tidy a page | "Today", "prep my 3pm", "write the minutes", "tidy that capture", "plan check". Your agent changes a page only after your yes |
| Ingest a file, web page, email or chat | "ingest this PDF: <path>", "ingest this page: <url>", "ingest this email" (then paste it) |
| Bring in mail you labelled in Gmail | "bring in my emails labelled For the brain" (once), then "pull my tagged mail" or "catch up"; "stop pulling Gmail" |
| Bring in a Drive folder, a Slack or Teams channel, or a Google Calendar | "bring in my Drive folder For the brain" (once), then "pull my Drive folder"; "pull my Slack channel", "pull my Teams channel", "pull my calendar" |
| Keep a note off Notion | "keep this one on my computer"; "share this note again". Your backup still keeps it |
| Take an email, a file, a message, an event or a row out of your brain for good | "take the Acme quote email out of my brain"; "take everything from Slack out of my brain" |
| Let the brain read a Notion database of yours | "connect my Reading list database" |
| Process quick captures | "process my inbox" |
| Process the files in your drop folder | "process my drop folder" |
| Decide what the brain is waiting for | "what needs my decision", then "more" or "enough" |
| Follow up an open question or risk as a task | "track the go-live question" (or write `Track: Waiting On —` on its line in the minutes); "turn my to-do questions into tasks" |
| Be asked whether something happened by its date | "track that Priya sends the signed contract by 12 December" |
| Bring Notion edits and new rows into the brain, and publish its changes | "sync with Notion" (on Notion's hosted connection it needs your Notion token) |
| Put back an edit that came in from Notion | "undo 3", or "undo 3b" for one of several |
| Choose whether your Notion edits come in without a question | "take in my changes without asking"; "ask me before you take in my changes"; "only I can edit it now" |
| See again what was in your Notion before your brain and stayed there | "show me again what stayed in Notion" |
| Choose what to bring from a folder | "what should I bring from this folder?"; "what did I leave out?", "look at them again" |
| Bring what another AI knows about your work | "here is what ChatGPT knows about me" |
| Correct something your brain has wrong | "that's wrong: …", with what is right |
| Say how something turned out | "the client moved it to 15 May" |
| Test a plan or a decision | "grill me on the Atlas launch", "test my plan", "challenge this decision" |
| Know what to ask someone | "what do I need to ask Marta?" |
| Look something up on the web | "research this", "look it up online" |
| Hear the last answer again, simpler | "wait, what?", "explain that again" |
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
| Know how a folder's work is going and what is left | "what's the status of this work?", in a session in the folder |
| Give a task to your AI | set **Who does it** to **AI** on the task, then "what tasks do I have for AI?" |
| Approve how a kind of work is done, or take that back | "approve this process"; "I no longer approve Monthly report" |
| Track a folder's work in Notion | "connect this work to Notion" (from that folder); "adopt this project" (to take in tasks you already have in Notion for it); "move acme-api's work to its Factory" (work connected before to a Project or an Area) |
| Work on it | "let's work on the next task", "publish the plan", "keep this one local", "end the workflow" |
| See what's overdue, stalled, missing a next step or misplaced, and decide what to do | "review my projects", "what's stalled in Clients?", then "yes 1, 2b", "propose 5", "skip 4 because …", "done" (or `claude --agent ultimate-assistant`) |
| Put the rows that have no Area in one | "what has no place?", "place them" (or "review my projects"), then "yes 1", "2: put it in Clients"; or set the Area on each row |
| Get a fresh read of an Area at the top of its brief | "refresh this area's brief", "refresh the brief of Clients" |
| Get what's on your mind into tasks, projects and captures | tell Ultimate Assistant in a few sentences, then "yes to all" |
| Find contradictions, out-of-date facts, duplicate notes and recurring themes, and decide what to do | "tidy the brain", "any duplicates?", then "yes 2", "1a", "later 4", "skip 5 because …", "done" |
| Check that your brain is ready for something | "audit my knowledge", "is my brain ready for the Acme relaunch?" |
| Split a note that covers too much | "split the Harbour pilot note" |
| Get one short review of your week, with Actions and a clean-up to tick | "weekly review"; "weekly review more" for the rest; "weekly review corrections"; "undo clean-up U1"; "do A1 of my weekly review", for the first review's one action; "review my week every Monday", "stop the weekly review"; "don't clean up on your own" |
| Ask how the system works | "how do I …?", "why didn't … ?" |
| Change how the agent talks to you | "talk to me more simply", "shorter answers", "more detail", "get to the point", "go back to normal" |
| Change the language the brain speaks to you in | "talk to me in Spanish", "talk to me in English" |
| Make the brain always do something your way | "from now on, keep minutes under one page"; "forget that rule" |
| See what the brain uses about you | "what do you use about me here?" |
| Drop memories you no longer need | "review my memories"; "review this memory on 1 March" |
| Use your brain in Notion from the Claude or ChatGPT app, also on your phone | "give me the text for ChatGPT", "give me the text for Claude" |
| See your key context | "show my key context" |
| See what waits for you under the prompt, in Claude Code | "show my brain in the status line" |
| Stop hearing what waits, in the first reply and under the prompt | "turn off the status line"; "remove it" |
| Deal with a warning | "show my brain's warnings", "I know", "fix my backup", "save my changes", "that change is mine" |
| Have a backup of your brain, or keep it on this computer | "make my private copy"; "go on without it" |
| Let your brain's own program read and update Notion | "set up my Notion token" |
| Report a fault in Sentina PCS | "report this problem" |
| Change the Notion structure (a property, an option, a view) | "add a property to Projects …". What you add is yours. The product's own structure changes with a release |
| Check your Notion space | "check my Notion space" |
| Change your menu | "hide Plan from my menu", "put Projects first in the menu" |
| Have a page of your own for one part of your work | "make me a Space for my courses"; "undo the Space Courses" |
| Change how a skill works, for your brain only | "change how catch-up works"; "show what changed in brain-catch-up"; "go back to the product's"; "let my brain-catch-up run on schedule"; "check my skills" |
| Update the brain software | "upgrade my brain" |
| Go back to the version before | "take my brain back to 0.25.0" |
| Continue or undo a Notion update that stopped | "continue Notion migration 0034", "undo Notion migration 0034" |

---

## When something looks wrong

| What you see | Why | What to do |
|---|---|---|
| "I can't take that in yet: your brain is on this computer only" | Setup isn't finished, and you haven't made your private copy or said no to it | "make my private copy", or "go on without it"; what you asked for goes on right after |
| "I couldn't check your private copy" | There was no answer from GitHub, so nothing new goes in. It doesn't mean that the copy is gone | Look at your internet connection, then say "try again" |
| "I couldn't read your Notion or publish your notes there" | This brain has no Notion token, and your agent's Notion connection can't do it | "set up my Notion token", or go on without it: your notes are safe on this computer |
| An Area or a Project says "not started" | Nothing but your first map is there yet | Nothing. It fills as you work |
| Your agent won't schedule anything on your Mac | Your brain is in a folder that macOS protects, such as Documents | Say "catch up" yourself; for a schedule, your brain has to be in another folder, such as `~/Brain` |
| A meeting wasn't ingested | It is still New or Skipped, or no ingest has run since you set it | Set it to **Ready**, then "ingest my reviewed meetings" |
| A scheduled run didn't happen | The computer was off or asleep, or you weren't logged in | Stay logged in: it runs within about 15 minutes. Or "catch up", "weekly review" or "skip it" |
| "Scheduled runs can't sign in to Claude Code" | Its sign-in ended | In a terminal, in your brain's folder, `brain schedule sign-in`, then say "test my schedule" |
| "Your drop folder is in Documents, which macOS protects" | macOS asks for a permission there, and in a scheduled run nobody answers | "move my drop folder": you drag the files, your agent does the rest |
| The status line is blank | Nothing waits, you're in another folder, or the brain folder isn't trusted yet | Open Claude Code in your brain folder and accept its trust question |
| A save (commit) was stopped | The check for keys found one, or couldn't run | "When the brain needs you", above |
| A labelled email didn't come in | No session has pulled it: a scheduled run never reads mail. Or Gmail isn't connected in your agent | "pull my tagged mail" |
| A whole pull from an app was refused | The list held something from outside the folder, channel or calendar you named | Nothing was taken. Name the place again, or "forget the Slack rule" |
| A save was stopped because it changes a skill | Skills are the product's, and an upgrade would ask you about the edit | Keep it as your own version, or drop it: your agent asks |
| A scheduled run didn't start because of your version of a skill | You haven't said it may run without you | "let my brain-catch-up run on schedule" |
| A note you keep on your computer is still in Notion | Its page was there before, and the brain never deletes it; or a brief names it until the next publish | Delete the page in Notion yourself; for the rest, "publish the brain", or clear it there yourself if your brain has no Notion token |
| "title withheld: awaiting cleanup" beside a note | You excluded something that note may still hold, or the brain can't tell which part of your input the note came from, so it doesn't show the name | "what needs my decision", then answer what to remove |
| A meeting you created for next week is only in Calendar | Future meetings stay out of the review queue | Nothing; it shows in Meetings → To check from its date |
| Text you typed in a project's Project brief disappeared | Before 0.26.0 the brain rewrote the Project brief and Decision log on every sync; now it changes only its own lines | Update the brain. Your own notes are easier to find on the page outside those toggles (in a page from before 0.19.0, in **My notes**) |
| A task isn't on its Domain's home | It has no Area, or its Area has no Domain; or it is Waiting On or Someday and not due | Give it a Project or a Factory, then "catch up"; or set its Area |
| A task's Area stays empty after a catch-up | Its projects are in different Areas (the report names it), it has neither a Project nor a Factory, it is Done or Won't Do, or the catch-up didn't publish | Set its Area in Notion |
| A row added on a Domain's home disappeared from the list | It has no Area, so no Domain | Find it in its Space and set its Area |
| A task you wrote for a Factory isn't listed in the folder's session | Its **Factory** isn't set, its status isn't To Do or Doing, or the folder's work isn't connected | Set its Factory and status; or "connect this work to Notion" in the folder |
| A session says the Factory is paused | Its **Workflow** is Standard or empty | Set Workflow to **Connected** on its row |
| A Factory's overview is old | It is as fresh as the last session or catch-up; nothing changed since, its last changes aren't committed, the folder isn't on this computer, or this brain has no Notion token to write it | "catch up" on the computer that has the folder; "set up my Notion token" if your agent says it is missing |
| A Factory's overview says "Plan: not found" | It knows no plan file, or the one it knows isn't there | Say where the plan is, in a session in that folder |
| A **Repo tasks** toggle is gone | Factories is on: its counts are in the Factory's overview | Open the Factory, or "show the repo's tasks" |
| A meeting or Document shows no Domain | It has no Area: its projects are in different Areas, or it hasn't been ingested yet | Set its Area in Notion |
| Your edit to a Summary or Role changed back | You turned the correction down or undid it, or it was never synced | "sync with Notion", then accept it when your agent asks |
| Your edit to a Summary or Role isn't in the brain yet | It comes in at a catch-up or a sync, and some edits wait for your yes | "sync with Notion", then "what needs my decision" |
| A new project or person isn't in the brain | It is imported on the next sync | "sync with Notion" |
| A turned-down change came back | A later source said it again, or the value you put back came from a source that still says it | Turn it down again, or give the true value |
| A record shows Draft | You haven't reviewed it yet | Read it; set **Reviewed**, or **Disputed** if it's wrong |
| A new decision or question isn't in its Brief | It waits for your yes | "what needs my decision" |
| An Area page doesn't list a decision | A decision's Area comes from its project | Link the decision's project to the area, then "sync with Notion" |
| A question's task is Done but the question is still open | The agent asks first whether it is answered | "what needs my decision" |
| A capture wasn't taken in | It is still **New**: the brain takes in only Ready rows | Set it to **Ready**, then "catch up" |
| You fixed the minutes after the ingest, and nothing changed | The meeting is still Done | Set it back to **Ready**, then "catch up" |
| You want to see what the brain made from a document | Every input has a row in Knowledge → Came in, on Home under **What did the brain take in?**, and in its project's Inbox tab | Open the row: the body has the digest, and Documents and People list what it produced; its decisions and questions show in the project's Brief |
| A Brief says nothing is accepted yet | Its notes are still Draft | "what needs my decision" |
| A document's row shows only the digest | Inbox rows get a digest; the whole text lives in a Document | Click **Keep as document** on the row, then "catch up" |
| A changed version (Kind Changed) is still New | It waits for your check | Check its text, then say "go", or set it **Ready** for the next catch-up |
| A document's row was set Ready again but not taken in | Its changed version is waiting for your check | Say "go" on the changed version, or "take in the whole original instead" |
| A capture is Done but produced nothing | It repeats a source the brain already has; its Summary says "Skipped: same as …" | Nothing, or say "ingest it anyway" if it adds something |
| A button's box stays ticked | No catch-up has run since, or the module is off | "catch up"; if the report says the module is off, "turn on documents" (or reports) |
| Goals, Tasks or Documents aren't updated any more | Their module is off | "which modules do I have?", then "turn on …" |
| A file attached to a capture wasn't read | Its format can't be read, or the file is broken | The catch-up's Check line names the file and the fix |
