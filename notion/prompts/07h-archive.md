# Prompt 7h — Archive page views

Paste into Notion AI **while you are on the "Archive" page**, after [Prompt 6](06-templates.md). Other Spaces: [index](07-spaces-views.md). Every view, with its use case, is in [../views-guide.md](../views-guide.md).

The Archive page sits on "System" and is linked from the navigation. It keeps finished records out of the Spaces. The tabs follow the author's order, Documents second (decision 0136 §5). A space migrated to 0.16.0 also holds the archived Review, Decisions and Questions databases there, as full pages ([migration 0027](../migrations/0027-one-place-to-decide.md)); no tab shows them.

First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md)).

```text
Ignore the module names in square brackets at the start of lines.
On this page ("Archive") add one tab per numbered item, each with one linked view:
1. Tab "Projects": "Projects", Table, named "What's finished?": filter Status is Done or Status is Cancelled or Archived is checked (a filter group joined with Or); sort Dates (end) descending; show Name, Dates, Status.
[Documents] 2. Tab "Documents": "Documents", List, named "Which documents are archived?": filter Lifecycle is Archived; sort Name; show Name, Project.
[Planning] 3. Tab "Goals": "Goals", Table, named "Which goals are closed?": filter Status is Achieved or Dropped, or Archived is checked (a filter group joined with Or); sort Deadline descending; show Name, Status, Deadline.
4. Tab "Areas": "Areas", List, named "Which areas did I close?": filter Archived is checked; sort Name; show Name.
5. Tab "People": "People", List, named "Who is archived?": filter Lifecycle is Archived; sort Name; show Name, Role.
[Orgs] 6. Tab "Orgs": "Orgs", List, named "Which orgs are archived?": filter Archived is checked; sort Name; show Name, Relationship.

Put the views in a tabs block (one view per tab, tab labels as given, in this order). If you can't create tabs, add them as separate views of one linked view instead.

Rules: only add linked views of the existing databases on "Brain Data"; never create a new database on this page. Name each view exactly as written, question mark included, and hide its database title. In every view hide the properties "Brain ID", "Last Synced", "Created time" and "Last edited time" unless the view lists them under show. Show only the properties listed. Leave the navigation column as it is. Do not add other content.
```

## Verify
- [ ] One tab per database you have, in this order (six with every module: Projects, Documents, Goals, Areas, People, Orgs).
- [ ] The Projects (and Goals) filter groups are joined with Or.
