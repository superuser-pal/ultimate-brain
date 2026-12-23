# Prompt 6 — Templates

Paste into Notion AI. Before: [Prompt 5](05-ownership.md). Next: [Prompt 7](07-spaces-views.md).

Each template is the database's default. Every linked view has its database title hidden and shows only rows related to the page (docs/notion-space-design.md §4). On Goals, People, Orgs and Factories each sits under an H3 heading named by the question it answers; from 0.19.0 the Areas and Projects templates hold one tabs block instead, labelled in one or two words, never a question (the author's layout, CC-433; [views-guide.md](../views-guide.md) §9). Where a line lists several views, they appear as view tabs on that one linked view. On project pages, the brain writes only inside the "Project brief" and "Decision log" toggle headings (decision 0026), and on area pages inside "Area brain brief" (decision 0041; both were "Brief" before 0.19.0, decision 0121 §7): a project's or area's decisions and its open questions and risks show there, since there is no Decisions or Questions database (decision 0099); for connected work and linked repos it also appends "Workflow" and "Repo tasks · <repo>" toggles itself, so no template holds them (decision 0059). First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md)); a tag can sit in front of an indented line, so keep the indent after it. The brain also writes a Factory page's "Overview" toggle heading (decision 0113 §6). The Domains template, the Domain's home, isn't here: it is built by hand ([views-guide.md](../views-guide.md) §9a). Existing space? Use the migrations instead ([migration 0010](../migrations/0010-modules-documents-buttons-area-homes.md) for the area home; [migration 0032](../migrations/0032-alert-archive-cancelled-people-countdown-and-needs-a-place.md), part B, for the 0.19.0 Areas and Projects layouts; [migration 0033](../migrations/0033-sort-home-on-the-top-page-the-areas-buttons-and-no-example-rows.md), A5, for the Areas buttons of 0.20.0). If Notion AI can't make the buttons or set Area to the template's own page, add them by hand ([views-guide.md](../views-guide.md) §9, "The Areas page template").

```text
[Tasks] When mapping your own Tasks database, substitute its mapped status property and Done and Won't Do option names in every Tasks filter below.
Ignore the module names in square brackets at the start of lines.
Create a default page template for each database below. Each item "Heading: database (views)" means: an H3 heading with exactly that text, then a linked view of that database filtered to the current page, with the database title hidden; when views are listed, add them as separate views of that one linked view, in that order, with those names. Do not add callouts or any other content, except the Areas template's callout of buttons.

- Areas (the area's home, decision 0050; the author's layout from 0.19.0):
[Domains]   Show the Domain relation on the area home, in its heading next to At a glance.
  First a callout holding columns of equal width, one button in each, in this order (decision 0136 §3). Each button adds a page to its database with Area set to this page, sets what its line says, and opens the page after creation:
    button "New project": Add page to "Projects", set Area = this page and Status = Planned.
[Tasks]     button "New task": Add page to "Tasks", set Area = this page and Kind = Task; Status keeps the database's default.
    button "New meeting": Add page to "Meetings", set Area = this page and Date = today; Brain Status keeps its default, New.
[Planning]     button "New goal": Add page to "Goals", set Area = this page and Status = Active.
    button "Quick capture": Add page to "Inbox", set Area = this page, Kind = Capture and Brain Status = Ready.
  Then a tabs block with these tabs, in this order, each holding one linked view where Area is this page, with the database title hidden:
    tab "Projects": Projects (views: "Active" Status is Active; "Planned" Status is Planned; "Done" Status is Done), showing Name, Status, Countdown.
[Planning]     tab "Goals": Goals where Status is Active, showing Name, Progress, Countdown.
[Tasks]     tab "Tasks": Tasks (views: "Open" Status is To Do or Doing; "Waiting On" Status is Waiting On; "Done" Status is Done), showing Name, Project, Due.
    tab "Meetings": Meetings (views: "Upcoming" Date on or after today, Date ascending; "Past" Date before today, Date descending), showing Name, Date, Project.
[Documents]     tab "Documents": Documents where Origin is not Report, sorted Last edited time descending, showing Name, Summary, Project.
[Factories]     tab "Factories": Factories where Archived is unchecked, sorted Name, showing Name, Workflow.
  Then, below the tabs block and outside it, a toggle heading 2 "Area brain brief" containing one empty paragraph.
[Planning] - Goals:
[Planning]   "How are the key results moving?": Key Results where Goal is this page (views: "Open" Progress is less than 100%; "Done" Progress is 100%), showing Name, Current, Target, Unit, Progress, Done.
[Planning]   "Which projects serve it?": Projects where Goal is this page, showing Name, Status, Countdown.
[Planning]   Then a toggle "My notes".
- Projects (the author's layout from 0.19.0):
  First a tabs block with these tabs, in this order, each holding one linked view with the database title hidden:
    tab "Inbox": Inbox where Project is this page, sorted Created descending, showing Name, Kind, Summary.
[Tasks]     tab "Tasks": Tasks where Project is this page (views: "Open" Status is To Do or Doing; "Waiting On" Status is Waiting On; "Done" Status is Done), showing Name, Due, Status.
    tab "Meetings": Meetings where Project is this page (views: "Upcoming" Date on or after today, Date ascending; "Past" Date before today, Date descending), showing Name, Date, Brain Status.
    tab "People": People where Projects contains this page, showing Name, Role.
[Documents]     tab "Documents": Documents where Project is this page and Origin is not Report, sorted Last edited time descending, showing Name, Summary.
  Then, below the tabs block and outside it, a toggle heading 2 "Project brief" containing one empty paragraph and a toggle heading 2 "Decision log" containing one empty paragraph.
  Then a gray paragraph: "The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo."
- Meetings:
  A gray callout containing a heading 3 "Before setting Ready", a divider, and the to-do items "Attendees linked", "Project linked", "Minutes follow the format", "Minutes checked and corrected", then a gray line "Check the minutes, fix them, then set Brain Status to Ready. Fixed them after the brain took them in? Set Ready again: it reads only what changed."
  A gray callout (the notice, decision 0055): "All subjects included unless marked Meeting only. Set Ready to confirm." followed by a gray line "Tick the quick follow-ups you've done: the ones left unticked become Tasks when you set Ready. To leave a subject out, open For the brain and change its line to Selection: Meeting only. To leave one item out, write Meeting only: at the start of its quote line there. Nothing is added to the brain until you set Ready."
  A Notion AI meeting notes block.
  A toggle "My notes".
[Tasks]   A toggle "Tasks" containing a linked view of Tasks where Meeting is this page.
- People:
  "Which meetings were they in?": Meetings where Attendees contains this page (views: "Upcoming" Date on or after today, Date ascending; "Past" Date before today, Date descending), showing Name, Date, Project.
  "What are they working on?": Projects where People contains this page, showing Name, Status.
  Then a toggle "My notes".
[Orgs] - Orgs:
[Orgs]   "Who works there?": People where Org is this page, showing Name, Role.
[Orgs]   "Which projects?": Projects where Client is this page, showing Name, Status, Countdown.
[Orgs]   Then a toggle "My notes".
[Factories] - Factories:
[Factories]   First a toggle heading 2 "Overview" containing one empty paragraph.
[Factories] [Tasks]   "What should happen next here?": a Board of Tasks grouped by Status, where Factory is this page and (Last edited time is within the past month, or Status is not Done and Status is not Won't Do), sorted Due ascending, showing Name, Due, Project.
[Factories]   Then a toggle "My notes".
[Tasks] - Tasks, a template named "For the brain" (not the default; Agent Brain, Status To Do; decision 0133 §7):
[Tasks]   A heading 3 "What I want" with one empty paragraph under it, then a heading 3 "Done when" with one empty paragraph under it.
- Inbox, a second template named "Voice note" (not the default; Brain Status New, Kind Capture; decision 0055, notion/voice-format.md):
  A gray callout: "All subjects included unless marked Meeting only. Mark Ready to confirm. Creating the summary never creates a task." followed by a gray line "Record with your phone or Notion, paste the transcript into the Transcript toggle, then ask Notion Brain Assistant: Voice summary."
  A heading 2 "[s1] Voice note", the line "Selection: Use in brain", and three heading 3s "Highlights", "Commitments", "Ideas to explore", each empty.
  A toggle "Transcript" containing one empty paragraph.
Set each of these templates as the database default, except the Inbox "Voice note", which stays a second template.
```

## Verify
- [ ] Create a new Project: a tabs block comes first, with the tabs Inbox, Tasks, Meetings, People and Documents (those you kept), then "Project brief" and "Decision log" as **toggle** headings (with an arrow), outside the tabs, then the gray hint line ("The brain writes only inside its toggles: …"). No "Reports" and no "My notes". Delete the test project.
- [ ] Create a new Area: a callout of five buttons comes first (those of your modules: New project, New task, New meeting, New goal, Quick capture, each in its own column); each opens a new row whose Area is the new area. Then a tabs block, with the tabs Projects, Goals, Tasks, Meetings, Documents and Factories (those you kept), then the "Area brain brief" toggle heading, last and outside the tabs; its heading shows At a glance (and Domain), and the other properties sit in collapsed groups (set in the page layout, [views-guide.md](../views-guide.md) §9). Move the test area and every row its buttons made to the trash before any catch-up: the capture is Ready.
- [ ] (Factories) Create a new Factory: it starts with an "Overview" **toggle** heading, then (Tasks) the board "What should happen next here?", filtered to Factory is this page, and "My notes". Delete the test Factory. If Notion AI got the board or its filter wrong, build it by hand ([modules/factories.md](../modules/factories.md), step 5).
- [ ] No template shows a view of a database you left out.
- [ ] No template has a callout that prints "[Summary]", "[Role]" or "Why".
- [ ] Every template listed above is the default for its database, except the Inbox "Voice note".
- [ ] A new Meeting shows the gray notice about Meeting only and Ready above the notes block. A new Inbox row from the "Voice note" template starts at Brain Status New (not Ready), has the Transcript toggle, and nothing in it is ingested until you set Ready.
