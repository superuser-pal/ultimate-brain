# The template's Example rows

> **Historical, from 0.20.0** ([decision 0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §4). The published template carries no Example rows and no Brain Data callout about them, and its copy is not seeded. This file is kept, unchanged below, as the record of the rows templates published before 0.20.0 carried: a duplicate of such a template still holds them, and setup's step 4 removes them after one yes (spec/setup.md §6.5). Nothing here is a step for the template any more, and no later release updates it.

The exact content of every `Example · ` row in the published Notion template, the Notion AI prompts that create them and the step that relates them, so a maintainer can rebuild them (decisions 0084 §3, 0087). [TEMPLATE.md](TEMPLATE.md) lists the rows; "Building and updating the template", step 7, uses this file.

Every row is invented. They tell one story with synthetic names only: a kickoff meeting with Sam Rivera of Northwind Studio, a client, about refreshing its website. Each title starts with `Example · ` (the word, a space, the middle dot `·`, a space), and each row is left in a state no skill acts on (spec/setup.md §6.5). "Set up my brain" moves them all to Notion's trash after one yes.

## The story

| Row | Database | Title | State | Related to (relation names as in the template) |
|---|---|---|---|---|
| 1 | Domains | `Example · Work` | | |
| 2 | Areas | `Example · Clients` | | Domain → 1 |
| 3 | Orgs | `Example · Northwind Studio` | Relationship Client | |
| 4 | People | `Example · Sam Rivera` | Role "Marketing lead" | Org → 3 |
| 5 | Projects | `Example · Website refresh` | | Area → 2 |
| 6 | Meetings | `Example · Kickoff with Northwind` | Brain Status New; Date the day you build it; the minutes below | Project → 5, Area → 2, Attendees → 4 |
| 7 | Tasks | `Example · Send the project plan` | Status To Do; Document asked unticked | Project → 5, Meeting → 6, Area → 2, Factory → 14 |
| 8 | Tasks | `Example · Brand guidelines from Sam` | Status Waiting On; Document asked unticked | Project → 5, Meeting → 6, Area → 2, People → 4 |
| 9 | Inbox | `Example · Notes from a call with Sam` | Kind Capture, Brain Status Done, Summary below; Document asked unticked, Only keep empty, Changed from and What changed empty, Brain ID empty | Project → 5, Area → 2, People → 4 |
| 10 | Tasks | `Example · Can the site go live by the end of March?` | Status Waiting On, Kind Question; Document asked unticked, Brain ID empty | Project → 5, Meeting → 6, Area → 2, People → 4 |
| 11 | Documents | `Example · Website refresh brief` | Origin Kept, Lifecycle Reviewed, Summary below; Accepted unticked, Accepted at empty, Refresh asked unticked, What to fix empty, Task empty, Brain ID empty | Project → 5, Area → 2, Sources → 9 |
| 12 | Goals | `Example · Launch three client websites this year` | Status Active, Why below | Area → 2, Projects → 5 |
| 13 | Key Results | `Example · Sites launched` | Kind Number, Start 0, Current 1, Target 3 | Goal → 12 |
| 14 | Factories | `Example · Northwind website` | Workflow empty, Overview as of the day you build it, Archived unticked, Brain ID empty; the Overview below | Area → 2, Projects → 5 |

Rows 1 to 7 are 0084's; rows 8, 9 and 11 to 13 are 0087's; row 10 is the kickoff's open question tracked as a task (decision 0099 §3 to §5, since 0.16.0); row 14 is the folder where the website is built (decision 0113, since 0.18.0): no brain entry stands behind it, so no session or catch-up ever reads or writes it. The Skills database (Notion Brain Assistant's skills) has no Example row. Every Brain ID stays empty: no Example row is ever a brain note.

There are no Decisions or Questions rows: those databases were retired in 0.16.0 (decision 0099), and the kickoff's decision and question live in the brain, shown in the project's Brief and Decision log. Row 10 is what the minutes' `Track: Waiting On —` on the question's line makes once the meeting is ingested (spec/capture-and-review.md §6.4); the examples show it at once, so the Tasks page's Questions tab has something in it.

## The Brain Data callout

The first block of Brain Data, above the databases, is a callout with Notion's default icon and exactly this text:

> These are examples. Every row titled "Example · " is a sample. When you say "set up my brain", it moves them all to Notion's trash after one yes. You can also delete them yourself.

## Page bodies

Only these rows have a body. Every other Example row's page is empty below its properties, or holds only its database template's parts.

### Row 6: the Meeting's minutes

Short lean minutes (decision 0079, [minutes-format.md](minutes-format.md)), in the divided layout of 0.16.2 (decision 0106 §13), so a new duplicate shows minutes as the user's own will look. They go below the blocks the Meetings template puts on the page (the "Before setting Ready" callout, the gray notice, the Meeting notes block and the toggles), which all stay. There is no transcript: the quotes are invented, like the meeting. `▸` is a toggle, and the lines under it are its children.

```text
## In one line
---
Kickoff for the Northwind website refresh: the blog stays as it is, and the launch date waits on the brand guidelines.

## Quick follow-ups
---
- [ ] Send Sam the link to today's notes [q1]

## Tasks for the brain
---
Send the project plan to Sam [s2.i4]
▸ Scope
    Done when: Sam has the plan with the milestones up to launch.
    Due:
    Project: Website refresh
    Notes:

## Scope of the refresh [s1]
---
- The refresh covers the home, services and contact pages; the blog already works. [s1.i1]
- **Decided:** keep the blog as it is. [s1.i2]

## Timeline [s2]
---
- The launch date depends on when Northwind's brand guidelines arrive. [s2.i1]
- Track: Waiting On — **Waiting on Sam:** can the site go live by the end of March? [s2.i2]
- Track: Waiting On — **Waiting on Sam:** send the brand guidelines. [s2.i3]

▸ For the brain
    Attendees: Sam Rivera (Northwind Studio, marketing lead)
    Projects: Website refresh
    All subjects included unless marked Meeting only. Set Ready to confirm.
    [s1] Selection: Use in brain
    [s1.i1] "the blog is fine, the rest of the site is the problem"
    [s1.i2] "let's leave the blog exactly as it is"
    [s2] Selection: Use in brain
    [s2.i1] "nothing goes live before we have the brand guidelines"
    [s2.i2] "could we realistically launch by the end of March"
    [s2.i3] "I'll send you the brand guidelines next week"
    [s2.i4] "I'll put together the project plan and send it over"
```

### Row 9: the Inbox capture

**Summary** (property): `Sam's brief for the website refresh, kept as a document; the brand guidelines are still to come.`

Body:

```text
Call with Sam, quick notes.
- Sam sent the brief for the refresh. Keep it as a document.
- The brand guidelines are still to come.

Brief, as Sam sent it:
Refresh the home, services and contact pages. Keep the blog as it is.
Launch by the end of March if the brand guidelines arrive in time.
```

### Row 11: the Document

**Summary** (property): `What the Northwind website refresh covers, what it leaves out, and when it launches.`

Body:

```text
Website refresh brief

Goal: a clearer site that brings Northwind new clients.
In scope: the home, services and contact pages.
Out of scope: the blog, which stays as it is.
Launch: by the end of March, if the brand guidelines arrive in time.
```

### Row 14: the Factory's Overview

Inside the toggle heading **Overview** that the Factory template puts first, as plain paragraphs, in the form the brain writes (spec/connected-workflows.md §9.1). The date is the row's Overview as of. Invented, like the rest:

```text
As of 23 Nov 2026, 18:40 · from the last session
Plan: Refresh the home, services and contact pages; the blog stays as it is. Kept in TASKS.md.
Building now: Services page
Next: Contact page
Done lately: Home page (20 Nov)
1 completed · 2 open (1 in progress, 1 to do) · 33%
```

### Row 12: the Goal

**Why** (property): `Each site launched is a reference for the next client.`

## The prompts

Run each prompt in Notion AI **on the copy's Brain Data page** (open Brain Data in the template copy, then ask Notion AI there), in this order, then step 7, which sets the relations. Each prompt starts by limiting itself to that page's databases, so a same-named database elsewhere in your workspace is never touched. Check the result after each prompt; run one again if something is missing: each prompt leaves alone what is already there.

Rows 1 to 7 may already exist from U-27; prompt 2 adds only the ones missing, and prompt 3 writes the minutes only when the Meeting lacks the lines rows 8 to 11 come from.

### Prompt 1: the callout

```text
Use only this page. At the very top of this page, above the databases, add one callout with Notion's default icon and exactly this text, nothing else:

These are examples. Every row titled "Example · " is a sample. When you say "set up my brain", it moves them all to Notion's trash after one yes. You can also delete them yourself.

If this callout is already there, change nothing.
```

### Prompt 2: 0084's seven rows (only the missing ones)

```text
Use only the databases on this page. Don't change any row that already exists, and don't create anything except the rows below. A row "exists" when its database has a row with exactly that title. Create each missing row with these properties, and leave every other property empty:

1. Domains: "Example · Work".
2. Areas: "Example · Clients". Domain: Example · Work.
3. Orgs: "Example · Northwind Studio". Relationship: Client.
4. People: "Example · Sam Rivera". Role: Marketing lead. Org: Example · Northwind Studio.
5. Projects: "Example · Website refresh". Area: Example · Clients.
6. Meetings: "Example · Kickoff with Northwind". Date: today. Brain Status: New. Project: Example · Website refresh. Area: Example · Clients. Attendees: Example · Sam Rivera.
7. Tasks: "Example · Send the project plan". Status: To Do. Project: Example · Website refresh. Meeting: Example · Kickoff with Northwind.

Then list each of the seven titles with "created" or "already there".
```

### Prompt 3: the Meeting's minutes (only when they lack the story)

Paste the minutes of "Row 6: the Meeting's minutes" above where the prompt says so.

```text
Use only the databases on this page. Open the Meetings row "Example · Kickoff with Northwind". If its page already has minutes with a heading "In one line", a bullet containing "keep the blog as it is", a bullet containing "can the site go live by the end of March?" and a bullet containing "send the brand guidelines", change nothing and say so.

Otherwise, add the minutes below at the end of the page, below every block the page already has. Keep every existing block exactly as it is, where it is: the "Before setting Ready" callout, the gray notice, the Meeting notes block and the toggles. Don't delete, move, replace or edit any of them, and don't write inside them. Write each "## " line as a heading 2, each "---" line as a divider, "- [ ]" lines as unticked to-do checkboxes, other "- " lines as bulleted list items, text between "**" and "**" in bold (without the asterisks), each "▸" line as a toggle (not a toggle heading) whose children are the indented lines under it, collapsed, and every other line as a plain paragraph. Copy every character as written, the tags in square brackets and the quotes included. Don't change any property.

<the minutes>
```

### Prompt 4: the other six rows

This prompt sets no relation: Notion AI created these rows but left every relation empty. Step 7 sets them.

```text
Use only the databases on this page. Don't change any row that already exists, and don't create anything except the rows below. A row "exists" when its database has a row with exactly that title. Create each missing row with these properties, and leave every other property empty, every relation empty and every checkbox unticked:

1. Tasks: "Example · Brand guidelines from Sam". Status: Waiting On.
2. Tasks: "Example · Can the site go live by the end of March?". Status: Waiting On. Kind: Question.
3. Inbox: "Example · Notes from a call with Sam". Kind: Capture. Brain Status: Done. Summary: "Sam's brief for the website refresh, kept as a document; the brand guidelines are still to come."
4. Documents: "Example · Website refresh brief". Origin: Kept. Lifecycle: Reviewed. Summary: "What the Northwind website refresh covers, what it leaves out, and when it launches."
5. Goals: "Example · Launch three client websites this year". Status: Active. Why: "Each site launched is a reference for the next client."
6. Key Results: "Example · Sites launched". Kind: Number. Start: 0. Current: 1. Target: 3.

Then list each of the six titles with "created" or "already there", and any property you could not set.
```

### Prompt 5: the bodies of the Inbox row and the Document

Paste the two bodies of "Page bodies" above (rows 9 and 11) where the prompt says so.

```text
Use only the databases on this page. For each of these two rows, write the text below as its page body, only when the page has no text of its own yet (leave a page that already has text as it is). Write each line as a plain paragraph and each "- " line as a bulleted item, copying every character as written. Don't change any property.

Inbox "Example · Notes from a call with Sam":
<row 9's body>

Documents "Example · Website refresh brief":
<row 11's body>
```

There is no prompt 6 since 0.16.0: it wrote the Review row's page, which went with the Review database.

### Row 14 (agent, through the API, with your yes; or by hand)

Only when no Factories row has that title. **The agent** creates it from the Factories database's default template, sets its properties, reads the page back until its Overview toggle is there, and writes row 14's Overview inside that toggle. **By hand:** **New** in Factories, with the default template, then the same. Nothing is written outside the toggle. Set "As of" in the text and Overview as of to the same date and time.

### Step 7: the relations, and the properties Notion AI missed (agent, through the API, with your yes; or by hand)

Notion AI creates the rows but doesn't reliably set relations, so this step sets them outside Notion AI. **The agent** (the `brain-notion-change` skill, on the copy, after your yes) finds each row on the copy's Brain Data by its exact title, sets what's missing below, and reads every row back: the API can answer 200 and still ignore a write. **By hand:** open each row and pick the related rows in the property. Only fill what is empty: a value already there stays.

The relations of prompt 4's rows. Each relation points to the row with exactly that title:

| Row | Relation | Points to |
|---|---|---|
| Tasks `Example · Brand guidelines from Sam` | Project | `Example · Website refresh` |
| | Meeting | `Example · Kickoff with Northwind` |
| Inbox `Example · Notes from a call with Sam` | Project | `Example · Website refresh` |
| | Area | `Example · Clients` (since 0.19.0: every Example row has a place, decision 0120) |
| | People | `Example · Sam Rivera` |
| Tasks `Example · Can the site go live by the end of March?` | Project | `Example · Website refresh` |
| | Meeting | `Example · Kickoff with Northwind` |
| Documents `Example · Website refresh brief` | Project | `Example · Website refresh` |
| | Area | `Example · Clients` |
| | Sources | `Example · Notes from a call with Sam` |
| Goals `Example · Launch three client websites this year` | Area | `Example · Clients` |
| | Projects | `Example · Website refresh` |
| Key Results `Example · Sites launched` | Goal | `Example · Launch three client websites this year` |
| Factories `Example · Northwind website` | Area | `Example · Clients` |
| | Projects | `Example · Website refresh` |
| Tasks `Example · Send the project plan` | Factory | `Example · Northwind website` |
| The three Example Tasks | Area | `Example · Clients` (since 0.18.0: the Area the brain gives a task from its Project, decision 0114) |
| Tasks `Example · Brand guidelines from Sam` and `Example · Can the site go live by the end of March?` | People | `Example · Sam Rivera` (since 0.19.0: who you wait on, the one person the minutes name, decision 0119 §4) |

What prompt 2 can miss, set the same way:

| Row | Property | Value |
|---|---|---|
| People `Example · Sam Rivera` | Role | `Marketing lead` |
| Orgs `Example · Northwind Studio` | Relationship | Client |
| Meetings `Example · Kickoff with Northwind` | Date | the day you build it |
| | Area | `Example · Clients` (a relation) |

Then check prompt 2's other relations against "The story" (Domain on the Area, Org on Sam, Area on the Project, Project and Attendees on the Meeting, Project and Meeting on `Example · Send the project plan`) and set any that are empty.

## Check by hand

- Brain Data starts with the callout, word for word.
- Each of the fourteen rows exists once, with its title exactly as in "The story" (the prefix `Example · ` with the middle dot), its state and every relation of step 7 and "The story"; every Brain ID is empty. Sam's Role is Marketing lead, Northwind's Relationship is Client, and the Meeting has its Date and Area, and the Document and the Inbox row their Area. The two Example tasks that wait on Sam have People `Example · Sam Rivera`; `Example · Send the project plan`, yours, has none.
- The Meeting is **New**, and its page still has the template's blocks (the "Before setting Ready" callout, the notice, the Meeting notes block and the toggles), with the minutes below them. The question's Task is **Waiting On** with Kind **Question**. The Inbox row is **Done**, and its Changed from and What changed are empty. Nothing on the Document is ticked, and its Task is empty. No task's Document asked is ticked: a ticked one would be kept as a Document by the next catch-up.
- The pages link to each other: the Project page lists the Meeting, the three Tasks, the Inbox row and the Document; the Project, the Meeting and the Document each show Domain `Example · Work`, and the `Example · Work` page lists all three in its views (decision 0105), with the Goal and the Factory (decision 0113); the Factory's page shows its Overview, and `Example · Send the project plan` on its board under To Do; Projects → Factories lists it; the Tasks page lists the question's Task under Questions; Plan shows the Goal at 33%.
- The coordinator's read-only scan (TEMPLATE.md, step 10) lists these fourteen rows as Example rows, and nothing else.

## Updating a copy to 0.16.0

A template copy built before 0.16.0 has the fifteen rows of 0.15.x. After migration 0027 has archived Review, Decisions and Questions (with their three Example rows inside), on the copy's Brain Data:
1. **The Meeting's minutes:** on `Example · Kickoff with Northwind`, change the line `Open: can the site go live by the end of March? [s2.i2]` to `Track: Waiting On — Waiting on Sam: can the site go live by the end of March? [s2.i2]`, by hand. Nothing else on the page changes.
2. **Row 10:** run prompt 4 (it creates only the missing rows), then set row 10's relations as step 7 says.
3. **Check by hand** as below: thirteen rows on Brain Data. If you clicked Keep as document on an Example task to check migration 0027's button (C4), untick its Document asked.

## Updating a copy to 0.16.2

The Meeting's minutes move to the divided layout (decision 0106 §13; migration 0029's template part, applied in U-41 before republishing). On `Example · Kickoff with Northwind`, delete the minutes in 0.14.0's layout, from the paragraph that starts `In one line:` to the For the brain toggle, both included. The Meetings template's blocks above them stay. Then run prompt 3, which writes "Row 6: the Meeting's minutes" in the new layout. Check by hand: the page starts its minutes with the heading **In one line** and a divider, every subject line is a bullet with its prefix in bold, and the For the brain toggle is collapsed with its quote lines unchanged. The Meeting keeps its Brain Status, which migration 0029's Part D renames from Not Reviewed to **New** (decision 0109). Nothing else on Brain Data changes.

## Updating a copy to 0.16.1

After migration 0028 has added the Domain rollups and the Domains page template's views (part B, B1 to B4):
1. **Row 11:** set the Document's Area to `Example · Clients` if it is empty (migration 0028, B5; step 7 above).
2. **Row 1:** `Example · Work` keeps its page. If it was made before the template's views, apply the Domains template to it, or add the three views by hand ([views-guide.md](views-guide.md) §9a).
3. **Check by hand** as above: `Example · Work`'s page lists the Project, the Meeting and the Document, and shows no Type.

## Updating a copy to 0.18.0

After migration 0031 has added the Domain rollups, the Domains page template, Home's Domains tab and the Factories database with its template (parts A to D):
1. **Row 14:** create it as "Row 14" above says, with its two relations, and set **Factory** on row 7 and **Area** on the three Example tasks (step 7's table).
2. **Row 1:** `Example · Work`'s page gets the Domain's home (migration 0031, B2).
3. **Check by hand** as above: fourteen rows on Brain Data; `Example · Work`'s page lists the Area, the Project, the Goal, the Factory, the Meeting and the Document, and `Example · Send the project plan` under No date; its Inbox view is empty (the Example Inbox row has no Area).

## Updating a copy to 0.19.0

After migration 0032's Part A has added People on Tasks, the Alert lines and Needs a place (A1 to A12), its A13, on the copy's Brain Data (the agent through the API with your yes, or by hand):
1. **People on two tasks:** set **People** to `Example · Sam Rivera` on `Example · Brand guidelines from Sam` (row 8) and `Example · Can the site go live by the end of March?` (row 10), the two tasks that wait on Sam, as the brain would have set them from the minutes' "Waiting on Sam" lines (decision 0119 §4). `Example · Send the project plan` (row 7) is yours, so its People stays empty. The agent reads each row back: People holds exactly that page.
2. **The Inbox row's Area:** set **Area** to `Example · Clients` on `Example · Notes from a call with Sam` (row 9), so every Example row has a place and Home's Needs a place stays empty (decision 0120 §2). Read it back.
3. **Nothing else changes:** no other property of any Example row, and no page body. The Example Area's and the Example Project's toggles are renamed by A9 like any page's: `Example · Clients` shows **Area brain brief** and `Example · Website refresh` **Project brief**, when they have one.
4. **Check by hand** as above: fourteen rows on Brain Data; every tab of Home's Needs a place is empty; the Example rows' Alert lines show only what the story leaves empty (the Project's Status, Priority and Dates, the Tasks' Due), never an Area.
