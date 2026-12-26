# Where things go, in a folder that isn't the brain

spec/connected-workflows.md §16 (decision 0133 §9, the author's answers of 2026-12-23). In the brain's own folder its rules block says where things go. Here, in a folder linked to the brain, this reference does, in every mode: standard, connected to a Project or Area, or a Factory. The brain stays read-only from here: you never edit its files, only the `brain` commands below write to it, and you make no note, proposal or saved Document from here.

## Where it goes

| The user asks for or settles… | Goes to |
|---|---|
| work on this folder, when it is a Factory | a Task with its Factory, and its Project when the Factory has exactly one ("Write a task" below) |
| work on this folder, connected to a Project or an Area | a work item of its workflow, with the user's yes (SKILL.md step 5): reconcile makes its task |
| work on this folder, standard | the folder's own tracker (SKILL.md section 2) |
| any other to-do, or someone else's commitment ("call Felix Friday about the Kessel proposal", "Ana sends the logo Monday") | Tasks, placed as in the brain: its Project or Area; for a commitment, Waiting On and the person's name |
| anything else for the brain: an idea, a fact or a decision about something the brain holds, a new person, project or goal, "read this later: <link>" | an Inbox capture (below), which the brain takes in at its next catch-up |
| "remember that I…" | a memory, through `brain-query`'s closing review ("wrap up") |
| a plan, a brief, a decision record or a document of this folder's work | the folder, its own way: never a Notion row |
| status, priority, dates | Notion only |

**Which is this folder's work?** What changes the folder: its code, its documents, its deliverables. A call, an email or a purchase is a to-do of the user's, unless they say it is for this work. When you can't tell, ask (below).

**What you read to place it.** `brain factory list --json`: the entry whose `repo` or `path` is this folder gives the Factory (`id`), its `area` and `projects`. None: the folder isn't a Factory; its `.brain` gives the Project and Area this folder serves. For anything else, `brain index --json` lists the Projects and Areas, as in the brain.

## Write a task

`brain sync tasks --direct --input <file>`, then create each returned page through the MCP in its `database_id` with its `properties` (leave out `pending_relations`). Nothing is recorded: no `sync record`.
- **This folder's work, on its Factory:** `{ "items": [ { "title": "Add a health check", "factory": "<fac id>", "projects": ["<prj id>"] } ] }`, with `projects` only when the Factory has exactly one; without it the CLI gives the task the Factory's Area. Leave out a title an open task of the Factory already has. With Tasks' Factory property unmapped (`INPUT_INVALID`), say so and name the title in the report.
- **Any other to-do:** `{ "items": [ { "title": "…", "projects": ["<prj id>"] } ] }`, or `"area": "<area id>"` with no Project, and `"due"` when the user gave a day. A commitment of someone else's: `"status": "waiting_on"` and `"owner": "<their name>"`. Never `factory`.

## Write an Inbox capture

Through the MCP, a row in the Inbox database, whose id is `brain config get notion.databases.inbox --json`: Name, a short title; Kind **Capture**; Brain Status **Ready**, or **New** for "later" and for "read this later"; Project and Area when the user named one whose entry in `brain index --json` has a `notion` page; the body is the user's words for that item, as they said them. Nothing is written in the brain's Git.

**In a Spanish space** (`notion.language` is `es`), the names here are the English ones: every query and write takes the space's own, from `names` in `brain sync properties` (for Tasks, the mapped ones).

## When

- **A clear request is the yes.** Write it at once and confirm it in one line naming where: `Added to Tasks: Add a health check · Factory harbor-api · Harbor booking platform`, `Added to the Inbox: A blog post on booking latency`. Several in one message: one numbered list, each with where it goes, and one yes ("yes to all", "yes 1, 3", "2: due Friday").
- **Ask first** only when the place is unclear (this folder's work or not, two candidate Projects, no Project or Area for a to-do) or the request reads two ways (a task, or an idea for the Inbox), in one question with the choices.
- **What is settled without being asked for** (the user decides something in passing: "we'll move the booking endpoint to v2 next sprint") is not offered when it comes up. It waits for the one question at the close, each item with where it would go: a Factory's close (factory.md step 10), a connected run's end, or the end of the work in a standard folder. Offer an item once; never repeat a no. Brainstorming, maybes and your own suggestions are not settled.
- **Notion unreachable:** write nothing, and name each item under Needs you in the report, so the user can say it again later.
- **Never in a run with nobody there.**

## Never

- A line in the folder's tracker for a task written to Notion, or a Notion row for an item of the folder's own plan (a Factory's plan stays here).
- A `TODO.md`, or task lines in a note, for something that belongs in Tasks.
- A note, a proposal or a Documents row from this folder: what the brain should learn goes in as an Inbox row.
