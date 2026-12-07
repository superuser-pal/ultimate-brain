# Prompt 7a — Home

Paste into Notion AI **while you are on the top page "Ultimate Brain"**, after [Prompt 6](06-templates.md). Other Spaces: [index](07-spaces-views.md). Every view, with its use case, is in [../views-guide.md](../views-guide.md) §1.

From 0.20.0 the top page is Home: there is no separate Home page (decision 0136 §2). Home leads with your own work; your Inbox sits with the buttons, and what the brain took in sits closed below. It has one layout, with the Domains module on or off, and every heading, tab and view on it is one or two words, never a question, but three: "What's in my inbox?", "What's active?" and "What did the brain take in?" (docs/notion-space-design.md §4, §5). The open rows with no Area are on the Sort page ([Prompt 7i](07i-sort.md)), not here.

First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md)).

```text
[Tasks] When mapping your own Tasks database, substitute its mapped status property and Done and Won't Do option names in every Tasks filter below, and add the New task button's page to that database, setting its mapped Kind property to Task, or nothing if it has none.
Ignore the module names in square brackets at the start of lines.
On this page ("Ultimate Brain"), below what it already holds, in two columns:

In the left column, top to bottom:
1. A callout "Domains" holding only the text "Put shortcuts to your Domains or Areas here: type @ and pick the page."
Then the navigation, as it is, if the page has one.
2. A callout "System" holding one line per page, each a link to that page: "First things first", "How it works", "Brain Data", "Archive".

In the right column, top to bottom:
First the "Start here" callout, moved here from the top of the page, unchanged.
Then a callout holding five columns, one button in each:
3. A button "Quick capture": Add page to "Inbox", set Kind = Capture and Brain Status = Ready, open the page after creation.
[Reports] 3b. A button "Ask the brain": Add page to "Inbox", set Kind = Ask and Brain Status = New, open the page after creation.
4. A button "New meeting": Add page to "Meetings", set Date = today, open the page after creation.
5. A button "New project": Add page to "Projects", set Status = Planned, open the page after creation.
[Tasks] 5a. A button "New task", right after New project: Add page to "Tasks", set Kind = Task, open the page after creation. Set nothing else: Status keeps the database's default, and the task has no Project and no Due.
In the same callout, below the buttons, a divider, then:
5b. A linked view of "Inbox", List, named "What's in my inbox?": filter Brain Status is New or Ready; sort Created ascending; show Name, Kind, Brain Status.

Below that callout, in the right column, a tabs block:
6. Tab "Areas", first: a linked view of "Areas", List, named "Areas": filter Archived is unchecked; sort Name; show Name, At a glance.
[Tasks] In the same tab, below it, a linked view of "Tasks", List, at most 5 rows, named "Due": filter Status is not Done and Status is not Won't Do and Due is on or before today; sort Due ascending; show Name, Area, Due.
7. Tab "Projects": linked view of "Projects", Gallery with small cards, named "What's active?": filter Status is Active and Archived is unchecked; sort Priority then Name; show Name, Countdown.
[Tasks] 8. Tab "Tasks": linked view of "Tasks", List, named "Due today": filter Status is To Do or Doing and Due is on or before today; sort Due ascending; show Name, Project, Due.
[Documents] 8a. Tab "Documents": one linked view of "Documents", List, with two views: "Recents": filter Lifecycle is not Archived; sort Last edited time descending; show Name, Origin, Area. "Favorites": filter Favorite is checked; sort Name; show Name, Origin, Area.
8b. Tab "Calendar", last: linked view of "Meetings", Calendar by Date, named "Calendar"; show Name.

Put the views in a tabs block (one linked view per tab, except the first tab, which holds both its views; tab labels as given). If you can't create tabs, add them as separate views of one linked view instead.

Below that, in the right column, a toggle heading 3 "What did the brain take in?", left closed, holding a tabs block of two tabs:
9. Tab "Came in": linked view of "Inbox", List, at most 10 rows, named "Came in": filter Brain Status is Done; sort Created descending; show Name, Kind, Project.
10. Tab "Meetings": linked view of "Meetings", List, at most 10 rows, named "Meetings": filter Brain Status is Done; sort Ingested At descending; show Name, Date, Project.

Rules: only add linked views of the existing databases on "Brain Data"; never create a new database on this page. Name each view exactly as written, and hide its database title. In every view hide the properties "Brain ID", "Last Synced", "Created time" and "Last edited time" unless the view lists them under show. Show only the properties listed. Leave the "Start here" callout's text, the pages and the navigation as they are. Do not add other content.
```

**By hand, after it:** in the System callout, add a link to **Skills** once [Prompt 9](09-assistant-and-guide.md) has made it (after How it works), and, if you published the Everyday guide as a page ([docs/guide.md](../../docs/guide.md)), the line "**Everyday guide** · Daily actions, buttons and Notion AI prompts." with "Everyday guide" linking it, last. The published template's System callout also ends with its `Template version: NNNN` line (docs/notion-space-design.md §10); a space built here has none.

## Verify
- [ ] The top page holds the two columns, and there is no separate Home page. There is no "Needs you" and no "Needs a place": the open rows with no Area are on Sort ([Prompt 7i](07i-sort.md)), and the minutes to review in the Meetings Space's "Which minutes need review?". You decide what the brain proposes in your agent session, and the week's review is an Inbox row, Kind Weekly, in "What's in my inbox?", whose actions and clean-up you tick there (decisions 0096, 0110).
- [ ] The right column starts with the "Start here" callout, above the buttons' callout.
- [ ] The left column starts with the "Domains" callout, holding its one line; you add a shortcut to each Domain or Area you want there (type @ and pick its page). Then the navigation, then the "System" callout.
- [ ] Quick capture creates an Inbox row with Kind Capture and Brain Status **Ready**; New meeting and New project open a page with the default template.
- [ ] (Tasks) New task sits right after New project and opens a new Tasks row with Kind Task, the default Status (To Do) and no project or due date (decision 0106 §12).
- [ ] The buttons' callout holds the buttons in five columns (those of your modules), a divider and the view "What's in my inbox?": the New and Ready rows, oldest first, with Name, Kind and Brain Status only (#146).
- [ ] The tabs below the buttons' callout are Areas, Projects, Tasks (Tasks module), Documents (Documents module) and Calendar, with Domains on or off.
- [ ] The Areas tab's "Areas" shows one line per area that reads on its own: "Agency · 1 meeting · 2 due", or "all clear" (decisions 0050, #145), every area with or without a Domain.
- [ ] (Documents) The Documents tab has two views, Recents and Favorites; ticking Favorite on a Document puts it in Favorites.
- [ ] (Reports) Ask the brain creates an Inbox row with Kind Ask and Brain Status New.
- [ ] "What did the brain take in?" is closed when the page opens, and holds two tabs, Came in and Meetings, each with the 10 latest rows.
- [ ] No heading, tab or view on Home is a question, but "What's in my inbox?", "What's active?" and "What did the brain take in?".
