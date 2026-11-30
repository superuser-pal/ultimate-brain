# Prompt 6 — Templates

Paste into Notion AI. Before: [Prompt 5](05-ownership.md). Next: [Prompt 7](07-spaces-views.md).

Each template is the database's default. Every linked view sits under an H3 heading named by the question it answers, has its database title hidden, and shows only rows related to the page (docs/notion-space-design.md §4). Where a block lists several views, they appear as view tabs on that one linked view. On project pages, the brain writes only inside the "Project brief" and "Decision log" toggle headings (decision 0026), and on area pages inside "Area brain brief" (decision 0041; both were "Brief" before 0.19.0, decision 0121 §7): a project's or area's decisions and its open questions and risks show there, since there is no Decisions or Questions database (decision 0099); for connected work and linked repos it also appends "Workflow" and "Repo tasks · <repo>" toggles itself, so no template holds them (decision 0059). First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md)); a tag can sit in front of an indented line, so keep the indent after it. The brain also writes a Factory page's "Overview" toggle heading (decision 0113 §6). The Domains template, the Domain's home, isn't here: it is built by hand ([views-guide.md](../views-guide.md) §9a). Existing space? Use the migrations instead ([migration 0010](../migrations/0010-modules-documents-buttons-area-homes.md) for the area home).

```text
[Tasks] When mapping your own Tasks database, substitute its mapped status property and Done and Won't Do option names in every Tasks filter below.
Ignore the module names in square brackets at the start of lines.
Create a default page template for each database below. Each item "Heading: database (views)" means: an H3 heading with exactly that text, then a linked view of that database filtered to the current page, with the database title hidden; when views are listed, add them as separate views of that one linked view, in that order, with those names. Do not add callouts or any other content.

- Areas (the area's home, decision 0050):
[Domains]   Show the Domain relation on the area home.
  First a toggle heading 2 "Area brain brief" containing one empty paragraph.
  "What needs me here?": a tabs block with these tabs, each holding one linked view filtered to this area, with the database title hidden:
[Tasks]     tab "Today": Tasks where Area is this page, Status is not Done and Status is not Won't Do and Due is on or before today, sorted Due ascending, showing Name, Project, Due.
    tab "Meetings": Meetings where Area is this page, Brain Status is New and Date is on or before today, sorted Date descending, showing Name, Date, Project.
    tab "Inbox": Inbox where Area is this page and Brain Status is New or Ready, sorted Created ascending, showing Name, Kind, Brain Status.
[Planning]   "What am I working toward here?": Goals where Area is this page and Status is Active, showing Name, Progress, Countdown.
  "What's active here?": Projects where Area is this page (views: "Active" Status is Active; "Planned" Status is Planned; "Done" Status is Done), showing Name, Status, Countdown.
[Tasks]   "What's on my plate here?": Tasks where Area is this page (views: "Open" Status is To Do or Doing; "Waiting On" Status is Waiting On; "Done" Status is Done), showing Name, Project, Due.
  "Which meetings?": Meetings where Area is this page (views: "Upcoming" Date on or after today, Date ascending; "Past" Date before today, Date descending), showing Name, Date, Project.
  "What came in?": Inbox where Area is this page, sorted Created descending, showing Name, Kind, Summary.
[Documents]   "What do we know?": a view "Documents" (Documents where Area is this page and Origin is not Report, sorted Last edited time descending, showing Name, Summary, Project).
[Reports]   "Reports": Documents where Area is this page and Origin is Report, sorted Created time descending, showing Name, Refresh asked, What to fix.
  Then a toggle "My notes".
[Planning] - Goals:
[Planning]   "How are the key results moving?": Key Results where Goal is this page (views: "Open" Progress is less than 100%; "Done" Progress is 100%), showing Name, Current, Target, Unit, Progress, Done.
[Planning]   "Which projects serve it?": Projects where Goal is this page, showing Name, Status, Countdown.
[Planning]   Then a toggle "My notes".
- Projects:
  First a gray paragraph: "The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo."
  A toggle heading 2 "Project brief" containing one empty paragraph; a toggle heading 2 "Decision log" containing one empty paragraph.
[Tasks]   "What's on my plate here?": Tasks where Project is this page (views: "Open" Status is To Do or Doing; "Waiting On" Status is Waiting On; "Done" Status is Done), showing Name, Due, Status.
  "Which meetings?": Meetings where Project is this page (views: "Upcoming" Date on or after today, Date ascending; "Past" Date before today, Date descending), showing Name, Date, Brain Status.
  "Who's involved?": People where Projects contains this page, showing Name, Role.
  "What came in?": Inbox where Project is this page, sorted Created descending, showing Name, Kind, Summary.
[Documents]   "What do we know?": a view "Documents" (Documents where Project is this page and Origin is not Report, sorted Last edited time descending, showing Name, Summary).
[Reports]   "Reports": Documents where Project is this page and Origin is Report, sorted Created time descending, showing Name, Refresh asked, What to fix.
  Then a toggle "My notes".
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
- Inbox, a second template named "Voice note" (not the default; Brain Status New, Kind Capture; decision 0055, notion/voice-format.md):
  A gray callout: "All subjects included unless marked Meeting only. Mark Ready to confirm. Creating the summary never creates a task." followed by a gray line "Record with your phone or Notion, paste the transcript into the Transcript toggle, then ask Notion Brain Assistant: Voice summary."
  A heading 2 "[s1] Voice note", the line "Selection: Use in brain", and three heading 3s "Highlights", "Commitments", "Ideas to explore", each empty.
  A toggle "Transcript" containing one empty paragraph.
Set each of these templates as the database default, except the Inbox "Voice note", which stays a second template.
```

## Verify
- [ ] Create a new Project: the gray hint line ("The brain writes only inside its toggles: …") comes first, then "Project brief" and "Decision log" as **toggle** headings (with an arrow), then a headed view for each line you kept, and "My notes". Delete the test project.
- [ ] Create a new Area: it starts with an "Area brain brief" toggle heading, then "What needs me here?" with its tabs (Today only with Tasks), then a headed view for each line you kept, and its page header shows the "via projects" rollups (set in the page layout, [views-guide.md](../views-guide.md) §9). Delete the test area.
- [ ] (Factories) Create a new Factory: it starts with an "Overview" **toggle** heading, then (Tasks) the board "What should happen next here?", filtered to Factory is this page, and "My notes". Delete the test Factory. If Notion AI got the board or its filter wrong, build it by hand ([modules/factories.md](../modules/factories.md), step 5).
- [ ] No template shows a view of a database you left out.
- [ ] No template has a callout that prints "[Summary]", "[Role]" or "Why".
- [ ] Every template listed above is the default for its database, except the Inbox "Voice note".
- [ ] A new Meeting shows the gray notice about Meeting only and Ready above the notes block. A new Inbox row from the "Voice note" template starts at Brain Status New (not Ready), has the Transcript toggle, and nothing in it is ingested until you set Ready.
