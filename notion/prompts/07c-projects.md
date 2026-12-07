# Prompt 7c — Projects Space views

Paste into Notion AI **while you are on the "Projects" page**, after [Prompt 6](06-templates.md). Other Spaces: [index](07-spaces-views.md). Every view, with its use case, is in [../views-guide.md](../views-guide.md).

The Done tab lists the projects you finished; Archive (Prompt 7h) holds every closed one, Cancelled and archived ones too, in a view of the same name. The tabs follow the author's order (decision 0136 §5). There is no Factories tab since 0.20.0 (decision 0136 §5): Factories are in each Area page's tab.

First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md)).

```text
Ignore the module names in square brackets at the start of lines.
On this page ("Projects") add these tabs, each a linked view of "Projects" unless its line names another database:
1. Tab "Active": Board, named "What's active?": filter Archived is unchecked and Status is not Done and Status is not Cancelled; group by Status with columns Planned, Active, On Hold; sort Priority high to low; show Name, Priority, Countdown.
[Orgs] In "What's active?", also show Client.
[Tasks] In "What's active?", also show Task Progress.
2. Tab "Deadlines": Timeline by Dates (or Table if Timeline is unavailable), named "What's due soon?": filter Status is Active or Planned and Archived is unchecked; sort Dates (end) ascending; show Name, Countdown.
3. Tab "By area": Board, named "What's in each area?": filter Archived is unchecked and Status is not Done and Status is not Cancelled; group by Area, showing the empty group; sort Priority high to low; show Name, Status, Countdown.
4. Tab "Gone quiet": Table, named "Which projects have gone quiet?": filter Status is Active and Last edited time is before one month ago (relative date); sort Last edited time ascending; show Name, Last edited time, Last Synced. (Last Synced is the one exception to the hide rule: show it here.)
5. Tab "Done": List, named "What's finished?": filter Status is Done; sort Last edited time descending; show Name, Area, Dates.

Put the views in a tabs block (one view per tab, tab labels as given, in this order). If you can't create tabs, add them as separate views of one linked view instead.

Rules: only add linked views of the existing databases on "Brain Data"; never create a new database on this page. Name each view exactly as written, question mark included, and hide its database title. In every view hide the properties "Brain ID", "Last Synced", "Created time" and "Last edited time" unless the view lists them under show. Show only the properties listed. Leave the navigation column as it is. Do not add other content.
```

## Verify
- [ ] Five tabs, in this order: Active, Deadlines, By area, Gone quiet, Done. No Factories tab.
- [ ] The Done tab's "What's finished?" lists the Done projects only: a Cancelled one is in Archive's view of the same name.
- [ ] "Which projects have gone quiet?" uses a relative date filter, not a fixed date.
