# Prompt 7d — Meetings Space views

Paste into Notion AI **while you are on the "Meetings" page**, after [Prompt 6](06-templates.md). Other Spaces: [index](07-spaces-views.md). Every view, with its use case, is in [../views-guide.md](../views-guide.md).

Meetings you create ahead of time appear in Upcoming; they stay out of Review until their date has passed. The tabs follow the author's order, Calendar first (decision 0136 §5).

First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md)).

```text
Ignore the module names in square brackets at the start of lines.
On this page ("Meetings") add five tabs, each a linked view of "Meetings":
1. Tab "Calendar": Calendar by Date, named "When did we meet?": show Name, Brain Status.
2. Tab "Review": Table, named "Which minutes need review?": filter Brain Status is New and Date is on or before today; sort Date descending; show Name, Date, Project, Brain Status.
3. Tab "Upcoming": List, named "What's coming up?": filter Date is on or after today; sort Date ascending; show Name, Date, Project, Attendees.
4. Tab "Ready": List, named "What's waiting for the brain?": filter Brain Status is Ready; sort Date ascending; show Name, Date, Project.
5. Tab "Ingested": Table, named "What did the brain take in this week?": filter Brain Status is Done and Ingested At is within the past week (relative date); sort Ingested At descending; show Name, Ingested At.

Put the views in a tabs block (one view per tab, tab labels as given, in this order). If you can't create tabs, add them as separate views of one linked view instead.

Rules: only add linked views of the existing databases on "Brain Data"; never create a new database on this page. Name each view exactly as written, question mark included, and hide its database title. In every view hide the properties "Brain ID", "Last Synced", "Created time" and "Last edited time" unless the view lists them under show. Show only the properties listed. Leave the navigation column as it is. Do not add other content.
```

## Verify
- [ ] Five tabs, in this order: Calendar, Review, Upcoming, Ready, Ingested.
- [ ] A meeting dated tomorrow shows in Upcoming, not in Review.
