# The row's extra lines: what they need, and what each leads to

From 0.23.0 the week's row can also show **Loose ends**, two lines about goals, **Databases in your space**, **Knowledge upkeep** and **Memories to review**, and ask as an Action whether something expected has happened (spec/weekly-review.md §17 to §19). `plan` works them out and `record` writes them: you write none of them yourself.

## The snapshot, by hand

`brain weekly snapshot` makes all of this by itself (SKILL.md step 2). **Only when it answered `NOTION_TOKEN_NOT_IN_USE`** do you read Notion and write the snapshot, with the Write tool, to `weekly_snapshot`: Tasks, Projects and Areas, every row, and `meetings_to_review`, as ultimate-assistant references/snapshot.md says (its "Notion, live", "Linked repos" and "Notion unreachable"), and the fields below, asked for the same way (`page_size` 15, fewer after a reply not shown whole, only the properties named here). `as_of` is `date -u +%Y-%m-%dT%H:%M:%SZ` when the reads start. **A failed read** means the unreachable snapshot and one failure: `Notion unreachable` only when Notion gave no answer, `Notion login` when it refused the sign-in, `Notion read` when it answered and a database still couldn't be read. **Leave out a field you couldn't read whole:** left out means "not looked at", while `[]` says there is nothing.

**`weekly_rows`,** the brain's Weekly rows: every Inbox row of Kind Weekly with a Brain ID, `[ { "page": "<page id>", "week": "<YYYY-Www>", "brain_status": "New" | "Ready" | "Done" } ]`, where `week` is the ISO week of the Monday its Name gives (`Week of 9 Nov 2026` is `2026-W46`). `plan` reads them to carry a row never set Ready into this week's.

**In a Spanish space** (`notion.language` is `es`), the names here are the English ones: every query and write takes the space's own, from `names` in `brain sync properties` (for Tasks, the mapped ones).

**One Inbox query** gives `inbox_captures` and `weekly_rows`: Name, Kind, Brain Status and Brain ID, filtered to the rows whose Brain Status is New or whose Kind is Weekly.

```json
{
  "inbox_captures": [ { "page_id": "…", "brain_status": "New", "created": "2026-11-02T08:00:00Z" } ],
  "goals": [ { "page_id": "…", "brain_id": "goal-…", "last_edited": "2026-10-12T09:00:00Z" } ],
  "databases": [ { "id": "…", "title": "Reading list", "parent": "…" } ],
  "tasks": [ { "…": "…", "kind": "Question", "check": "the signed contract is in the shared folder" } ]
}
```

- **`inbox_captures`:** every Inbox row still New but those of Kind Weekly or Ask, with its Brain Status and its created time. Never its text.
- **`meetings_to_review`:** as snapshot.md says. One with no Area has `areas: []`.
- **`goals`** *(Planning on)*: every row of the Goals database (Name, Brain ID), with its Brain ID (`null` when empty) and last edited time.
- **`databases`:** every database the connection can see, from `API-post-search` filtered to data sources, `page_size` 50, every page. `id` is the **database's** id (`parent.database_id` of the result), never the data source's. `parent` is the page it sits on: from `database_parent`, climbing a block to its page; `""` at the top of the space. Only ids, titles and places: read no row of any of them. A search that fails or stops halfway: leave the field out.
- **`kind`** on each task: the mapped Kind (`Task`, `Question`, `Risk`), `null` when empty or not mapped. Its id joins the Tasks query's `filter_properties`.
- **`check`** on a task: only for an open task of Kind Question, or with `kind` `null`, that is due this ISO week. Read its page and take the text after `To check:`, at most 200 characters; `null` when the page has none. No other task's page is opened.

## Keep the additions (step 3)

In every week that isn't quiet, write `{ "week": "<the plan's week>", "additions": <the plan's additions as they are, or {}> }` with the Write tool to `<base>.additions.json` in the working folder, over the last one. The next session answers "what isn't shown?" from it. It is private to this computer: never commit or publish it.

## Checked drafts (steps 6 and 9)

For each note of the plan's `changes` with `draft: true`, after the targets and clusters and while the time budget lasts:
1. Read it and every passage and source it cites, with `brain query --read`.
2. Compare it claim by claim: each number, date, name, quote and statement against the passage it cites. It is checked only when **every** claim is there. One you can't find, a passage the read withholds, or a claim with no citation: it isn't checked, and nothing is said about it.
3. In step 9, right after `record`, write `{ "drafts": ["<id>", …] }` with the checked ones to `<base>.checked.json` and run `brain weekly mark-checked --input <that file>`. A draft in `refused` stays unchecked. With none checked, skip it. `_weekly/state.json` goes in the step's commit.

A mark accepts nothing: the user decides the checked drafts as one question in a session (brain-apply references/checked-drafts.md). An unattended run may mark, never more.

## In a session: what each line leads to

The row's lines are information. Nothing below happens in the weekly run, attended or not: it starts when the user asks, in this chat or later.

| The line | What to do |
|---|---|
| **Loose ends:** Inbox captures still New | "catch up" takes in the ones the user sets Ready; name the oldest from Notion when asked |
| **Loose ends:** meetings with no Area | show them by date and title, ask for each one's Area, set it in Notion after the yes. Setting the meeting Ready stays the user's |
| **Goal with no movement**, **Goals with no open work** | ask what the next step is: a task on one of its projects, a new date, or its Status (Achieved, Dropped) in Notion. Never call the goal late or rank it |
| **Databases:** not known to the brain | the one offer, once per database: connect, keep it known only, or ignore (brain-connect-notion references/databases.md, "The one offer"). `brain database ignore` ends the line |
| **Databases:** outside an Area | say which Area it is registered under and that its page sits elsewhere; the user moves it in Notion, or changes its Area ("move it to another Area") |
| **Knowledge upkeep:** facts that expire | read the note and ask if the fact still holds; a new value is an `update_fact` proposal. Nothing expires a fact by itself |
| **Knowledge upkeep:** notes that cite an earlier source version, long notes | brain-reflect references/upkeep.md |
| **Memories to review** | "review my memories" (brain-query references/memory.md §8) |
| An Action **Did this happen by …?** | brain-apply references/expectation.md. A tick asks for the question; it answers nothing |
| **Not shown:** n more notices | read `<base>.additions.json` with the Read tool. When its `week` is the ISO week of the row the user means (`Week of 9 Nov 2026` is `2026-W46`), tell the user the lines that row left out, in the words above. No file, or another `week`: say you no longer have them, and that the next review shows them again if they still hold |
