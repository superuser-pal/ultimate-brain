Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.9 Question Status, read once (`sync plan --questions-transition`, the 0.16.0 migration only)

*Transition (decision 0099 §8).* From 0.16.0 decisions and questions have no Notion database (schema §4), and plain `sync plan` ignores a row of either (`ignored`, `RETIRED_DATABASE`, §5.14.2). Up to 0.15.x, the Status you set on a Questions row (Answered, Dropped) was yours and lived only in `notion_fields.status`, which is retired. So the 0.16.0 Notion migration, in an attended session, after the Review transition (§5.14.8), runs these steps in order:
1. **One read.** The skill snapshots every Questions row that has a Brain ID, with `Status` and `Brain ID` only, and runs `brain sync plan --questions-transition`.
2. **`sync apply`** of that plan records each Status you set in Git (below), then `index`, `views`, `lint` and a commit.
3. **Archive** the Decisions and Questions databases (nothing is deleted: their pages stay in Archive), remove their views, relations and toggles, and add Kind (Task, Question, Risk) and the Questions and Risks tabs to the default Tasks database (docs/notion-space-design.md §3.12, §5). On a Tasks database you mapped yourself, it offers Kind as the connect step does (setup.md §6.2.1).
4. **`brain.json`:** remove `notion.databases.decisions` and `notion.databases.questions` (`brain config unset`, §5.3: rerun after a partial failure, it succeeds and changes nothing), and set `notion.tasks.properties.kind` to the Kind property's name when the database has it now (`brain config set`). A `modules.knowledge` key is `brain upgrade`'s to remove (§5.15 step 5).
5. **The tidy** (capture-and-review §6.2) is offered once, so each open question you follow up becomes a task.

After step 4, `--questions-transition` refuses with `QUESTIONS_RETIRED`, as it does on a brain that never had a Questions database. An unattended run never uses the option, and a run that stops before step 4 is resumed by running the migration again: step 2 never records a question twice (below).

**In `sync plan --questions-transition`:** the snapshot holds `questions` rows only (any other `database` → `INPUT_INVALID`). For each row:
- a Brain ID naming no note → conflict `UNKNOWN_BRAIN_ID`; one naming a note that isn't a question → `ignored`, `NOT_A_QUESTION`; an empty Brain ID → `ignored`, `NOT_CREATED_IN_NOTION`;
- a question that already has an `answer` or `dropped` → nothing: Git already says more than the Status did;
- Status `Answered` → a `question_status` item `{ "note": "que-…", "page_id": "…", "status": "answered", "at": "<YYYY-MM-DD of last_edited>" }`;
- Status `Dropped` → the same item with `"status": "dropped"`;
- Status `Open`, empty or any other value → nothing: the question stays open.

The plan has `question_status`, `conflicts` and `ignored` (sorted by `page_id`), and no other item: nothing else of the row is compared, and no correction is read.

**In `sync apply`,** each `question_status` item, after every other item, atomic per item:
- `answered`: the question's `answer` = `Marked Answered in Notion on <at>; the answer was not recorded.` (schema §4: an `answer` closes the question; the Status says that it was answered, not what the answer was);
- `dropped`: `dropped` = `at` and `lifecycle: archived`, as `question drop` writes it (§5.30), for a risk too;
- `updated` = today; logs `sync-question <id> "<title>" status=answered|dropped`. Result `applied`, or `skipped` with `ALREADY_CLOSED` when the question has an `answer` or `dropped` by then (a second run), or `failed` with `UNKNOWN_ID`.

`data.question_status` lists the results. `notion_fields.status` is left as it is in every note, as history (schema §4).

**Retired with the two databases (0099).** What a brain kept for them, and what takes its place:

| Retired | Replaced by |
|---|---|
| The Decisions and Questions databases, their rows and pages; the Knowledge module and `modules.knowledge` | the notes in Git, shown in the project's or area's Brief and Decision log (schema §16) and in reports; `brain upgrade` removes `modules.knowledge` (§5.15), and `brain modules` refuses it with `USAGE` (§5.20) |
| `brain.json` `notion.databases.decisions` and `notion.databases.questions` | removed by step 4 above; a row of either is `ignored`, `RETIRED_DATABASE` (§5.14.2) |
| The rendered rows of §5.14.4 for decisions and questions, the publish of a decision or question page, and `--unpublish-drafts` for them | nothing: no page; `--ids` naming one → `skipped`, `NO_DATABASE` (§5.14.4) |
| Questions · Status, the question's `notion_fields.status`, and the publish of Answered and Dropped | `answer` and `dropped` in Git (schema §4), read once from Notion by this transition; a tracked question's task set Done (capture-and-review §6.4); `notion_fields.status` stays as history |
| Questions · Kind | the note's `kind`, and on a tracked question's task, Tasks · Kind (schema §12 `kind`) |
| The decision and question properties Date, Assessment, Project, Area, Decided In, Supersedes, Raised In, Lifecycle | nothing in Notion; the notes' own fields in Git |
| Promote and Promote asked on Decisions; `promote_requests` and its `ignored` reasons (`MODULE_OFF`, `NOT_REVIEWED` with `property: "Promote asked"`) | Promote to document asked in the agent session (§5.5) |
| Documents · From decision and Decisions · Documents | `promoted_from` in Git (schema §4 reference) |
| The Decisions and Questions relations on Areas, Projects, Meetings and Inbox (Produced) | nothing: a meeting's decisions and questions show on its project's Brief and Decision log |
| `NOT_CREATED_IN_NOTION` on a Decisions or Questions row | `RETIRED_DATABASE`; this transition keeps it for a Questions row with no Brain ID |
| The Brief's `## Open questions` | `## Open questions and risks` (schema §16.1, §16.3) |
| A connected workflow's decision page | its destination's Decision log or Brief (connected-workflows.md §6.3) |
