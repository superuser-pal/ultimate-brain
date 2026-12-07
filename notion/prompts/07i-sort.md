# Prompt 7i — Sort Space views

Paste into Notion AI **while you are on the "Sort" page**, after [Prompt 6](06-templates.md). Other Spaces: [index](07-spaces-views.md). Every view, with its use case, is in [../views-guide.md](../views-guide.md) §7a.

Sort is one place to go and put open rows in their place: fill in the Area, or whatever else a row lacks (decision 0136 §1). Each tab lists the open rows of one database whose Area is empty (decision 0120). It replaces Home's "Needs a place" of 0.19.0; the views keep the names 0120 gave them, "… with no place". Existing space? Use [migration 0033](../migrations/0033-sort-home-on-the-top-page-the-areas-buttons-and-no-example-rows.md), A1, which moves Home's block here.

First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md)).

```text
[Tasks] When mapping your own Tasks database, substitute its mapped area, status property and Done and Won't Do option names in the Tasks filter below; if it has no Area relation, leave the Tasks tab out.
Ignore the module names in square brackets at the start of lines.
On this page ("Sort") add one tabs block, with no heading above it, in the right column next to the navigation. Each tab holds one linked view, List layout, its database title hidden, in this order:
1. Tab "Meetings", named "Meetings with no place": "Meetings" where Area is empty and Brain Status is Done and Date is within the past 90 days; sort Date descending; show Name, Date, Project.
2. Tab "Inbox", named "Captures with no place": "Inbox" where Area is empty and Brain Status is Done and Kind is not Ask, Catch-up, Weekly or Changed and Created is within the past 90 days; sort Created descending; show Name, Kind.
[Documents] 3. Tab "Documents", named "Documents with no place": "Documents" where Area is empty and Origin is not Report and Lifecycle is not Archived; sort Last edited time descending; show Name, Origin, Project.
4. Tab "Projects", named "Projects with no place": "Projects" where Area is empty and Status is not Done and Status is not Cancelled and Archived is unchecked; sort Name; show Name, Status.
[Planning] 5. Tab "Goals", named "Goals with no place": "Goals" where Area is empty and Status is not Achieved and Status is not Dropped and Archived is unchecked; sort Name; show Name, Status.
[Tasks] 6. Tab "Tasks", named "Tasks with no place": "Tasks" where Area is empty and Status is not Done and Status is not Won't Do; sort Due ascending; show Name, Project, Due.

Put the views in a tabs block (one view per tab, tab labels as given). If you can't create tabs, add them as separate views of one linked view instead. The Meetings and Inbox filters use the relative date filter "within the past 90 days".

Rules: only add linked views of the existing databases on "Brain Data"; never create a new database on this page. Name each view exactly as written, and hide its database title. In every view hide the properties "Brain ID", "Last Synced", "Created time" and "Last edited time". Show only the properties listed. Leave the left column as it is: the Home button and the navigation go there ([Prompt 8](08-navigation.md)). Do not add other content.
```

## Verify
- [ ] One tabs block, with no heading above it, its tabs in the order Meetings, Inbox, Documents, Projects, Goals, Tasks (those of your modules).
- [ ] Each tab lists only open rows with no Area, or is empty. A capture you just made is in none of them; a meeting the brain took in that has no Area is in Meetings.
- [ ] "Sort" comes right after "Knowledge" in the navigation ([Prompt 8](08-navigation.md)), if you use it, and its left column starts with the Home button.
