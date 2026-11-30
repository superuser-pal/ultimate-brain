# Prompt 7a — Home Space views

Paste into Notion AI **while you are on the "Home" page**, after [Prompt 6](06-templates.md). Other Spaces: [index](07-spaces-views.md). Every view, with its use case, is in [../views-guide.md](../views-guide.md).

Home leads with your own work; the brain's queues sit small in the left column, and your Inbox sits with the buttons. From 0.19.0 it has one layout, with the Domains module on or off, and every heading, tab and view on it is one or two words, never a question (docs/notion-space-design.md §4, §5; CC-433). If your Home is the root "Ultimate Brain" page, paste it there.

First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md)). Lines tagged `[Domains]` are for a space **with** the Domains module: delete them when you didn't choose Domains.

```text
[Tasks] When mapping your own Tasks database, substitute its mapped status property and Done and Won't Do option names in every Tasks filter below, and add the New task button's page to that database, setting its mapped Kind property to Task, or nothing if it has none.
Ignore the module names in square brackets at the start of lines.
On this page ("Home"), in two columns:

In the left column:
[Domains] 1. First, a callout "Domains" holding one line per page of the "Domains" database that isn't archived, each a link to that page.
Then the navigation, as it is. Under it, a heading 3 "Needs you" and one linked view, List layout, at most 5 rows:
2. "To review" of "Meetings": filter Brain Status is New and Date is on or before today; sort Date descending; show Name.
Below it, a heading 3 "Needs a place" and a tabs block, each tab holding one linked view, List layout, its database title hidden (decision 0120 §2; the open rows with no Area):
[Tasks] 2a. Tab "Tasks", named "Tasks with no place": "Tasks" where Area is empty and Status is not Done and Status is not Won't Do; sort Due ascending; show Name, Project, Due.
2b. Tab "Meetings", named "Meetings with no place": "Meetings" where Area is empty and Brain Status is Done and Date is within the past 90 days; sort Date descending; show Name, Date, Project.
2c. Tab "Inbox", named "Captures with no place": "Inbox" where Area is empty and Brain Status is Done and Kind is not Ask, Catch-up, Weekly or Changed and Created is within the past 90 days; sort Created descending; show Name, Kind.
[Documents] 2d. Tab "Documents", named "Documents with no place": "Documents" where Area is empty and Origin is not Report and Lifecycle is not Archived; sort Last edited time descending; show Name, Origin, Project.
2e. Tab "Projects", named "Projects with no place": "Projects" where Area is empty and Status is not Done and Status is not Cancelled and Archived is unchecked; sort Name; show Name, Status.
[Planning] 2f. Tab "Goals", named "Goals with no place": "Goals" where Area is empty and Status is not Achieved and Status is not Dropped and Archived is unchecked; sort Name; show Name, Status.

In the right column, a callout holding, in one row:
3. A button "Quick capture": Add page to "Inbox", set Kind = Capture and Brain Status = Ready, open the page after creation.
[Reports] 3b. A button "Ask the brain": Add page to "Inbox", set Kind = Ask and Brain Status = New, open the page after creation.
4. A button "New meeting": Add page to "Meetings", set Date = today, open the page after creation.
5. A button "New project": Add page to "Projects", set Status = Planned, open the page after creation.
[Tasks] 5a. A button "New task", right after New project: Add page to "Tasks", set Kind = Task, open the page after creation. Set nothing else: Status keeps the database's default, and the task has no Project and no Due.
In the same callout, below the buttons:
5b. A linked view of "Inbox", List, named "Inbox": filter Brain Status is New or Ready; sort Created ascending; show Name, Kind, Brain Status.

Below the two columns, a tabs block:
6. Tab "Areas", first: a linked view of "Areas", List, named "Areas": filter Archived is unchecked; sort Name; show Name, At a glance.
[Tasks] In the same tab, below it, a linked view of "Tasks", List, at most 5 rows, named "Due": filter Status is not Done and Status is not Won't Do and Due is on or before today; sort Due ascending; show Name, Area, Due.
7. Tab "Projects": linked view of "Projects", Gallery with small cards, named "Active": filter Status is Active and Archived is unchecked; sort Priority then Name; show Name, Countdown.
[Tasks] 8. Tab "Tasks": linked view of "Tasks", List, named "Due today": filter Status is To Do or Doing and Due is on or before today; sort Due ascending; show Name, Project, Due.
[Documents] 8a. Tab "Documents": one linked view of "Documents", List, with two views: "Recents": filter Lifecycle is not Archived; sort Last edited time descending; show Name, Origin, Area. "Favorites": filter Favorite is checked; sort Name; show Name, Origin, Area.
8b. Tab "Calendar", last: linked view of "Meetings", Calendar by Date, named "Calendar"; show Name.

Put the views in a tabs block (one linked view per tab, except the first tab, which holds both its views; tab labels as given). If you can't create tabs, add them as separate views of one linked view instead.

Below that, a toggle heading 3 "Taken in", left closed, holding a tabs block of two tabs:
9. Tab "Came in": linked view of "Inbox", List, at most 10 rows, named "Came in": filter Brain Status is Done; sort Created descending; show Name, Kind, Project.
10. Tab "Meetings": linked view of "Meetings", List, at most 10 rows, named "Meetings": filter Brain Status is Done; sort Ingested At descending; show Name, Date, Project.

Rules: only add linked views of the existing databases on "Brain Data"; never create a new database on this page. Name each view exactly as written, and hide its database title. In every view hide the properties "Brain ID", "Last Synced", "Created time" and "Last edited time" unless the view lists them under show. Show only the properties listed. Leave the navigation as it is. Do not add other content.
```

## Verify
- [ ] "Needs you" shows one short list, "To review", and a meeting dated tomorrow is not in it. There is no Review list: you decide what the brain proposes in your agent session, and the week's review is an Inbox row, Kind Weekly, in the Inbox view, whose actions and clean-up you tick there (decisions 0096, 0110).
- [ ] "Needs a place" sits below "Needs you", its tabs in the order Tasks, Meetings, Inbox, Documents, Projects, Goals (those of your modules); a capture you just made is in none of them.
- [ ] (Domains) The left column starts with the "Domains" callout, one link per Domain; a link opens that Domain's home. Notion AI writes the links it can see; add a Domain made later by hand.
- [ ] Quick capture creates an Inbox row with Kind Capture and Brain Status **Ready**; New meeting and New project open a page with the default template.
- [ ] (Tasks) New task sits right after New project and opens a new Tasks row with Kind Task, the default Status (To Do) and no project or due date (decision 0106 §12).
- [ ] The buttons' callout holds the view "Inbox": the New and Ready rows, oldest first, with Name, Kind and Brain Status only (#146).
- [ ] The tabs below the columns are Areas, Projects, Tasks (Tasks module), Documents (Documents module) and Calendar, with Domains on or off. Nothing sits above the two columns (#143).
- [ ] The Areas tab's "Areas" shows one line per area that reads on its own: "Agency · 1 meeting · 2 due", or "all clear" (decisions 0050, #145), every area with or without a Domain.
- [ ] (Documents) The Documents tab has two views, Recents and Favorites; ticking Favorite on a Document puts it in Favorites.
- [ ] (Reports) Ask the brain creates an Inbox row with Kind Ask and Brain Status New.
- [ ] "Taken in" is closed when the page opens, and holds two tabs, Came in and Meetings, each with the 10 latest rows.
- [ ] No heading, tab or view on Home is a question.
