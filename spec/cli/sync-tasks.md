Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.5 `brain sync tasks`

```text
brain sync tasks (--meeting <mtg-id> | --source <src-id> [--asked] | --direct | --question <que-id>) --input <file|->
```

Renders Notion task payloads for a meeting's action items, or for the **owner's** action items in any other source (`--source`, 0037), or for tasks the user dictated in a live chat (`--direct`, 0072, below), or for the task that tracks a question or risk (`--question`, 0099, below), using the `brain.json` Tasks mapping (0018, schema §12); writes nothing. Exactly one of `--meeting`, `--source`, `--direct` and `--question` (`USAGE` otherwise).

Input: `{ "items": [ { "title": "Send Supabase migration plan", "owner": "Carlos Ruiz", "due": "2026-12-10", "projects": ["prj-9x4t1b7e"] } ] }` (`owner`, `due`, `projects` optional). An item may also carry `owner_person` (0.19.0, [0119](../../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) §4): the `per-` id of the one person the skill matched to `owner`. An item may carry `"status": "waiting_on"` (capture-and-review §6): someone else's commitment that the user tracks. It needs `owner` (their name, `INPUT_INVALID` otherwise), takes the status `notion.tasks.waiting_on_status` (schema §12; default `Waiting On`) instead of `new_task_status`, and, unlike an owner Task from `--source`, sends the owner. Any other `status` is `INPUT_INVALID`. Without `waiting_on` the owner-only rule holds. For an extract input (0055) an item also carries `"item": "s1.i3"`, the id of the item that authorized it; it is echoed on the item's payload and must be an item of the extract's `selection` whose effective selection is `use` **and one of whose paragraphs the extract holds** (an item that depends on excluded context and was not imported creates no Task); `item` is required for a source that is an extract (`INPUT_INVALID` otherwise: an excluded item, or an item-less Task, creates no Task).

**A follow-up (0079, capture-and-review §6.3).** For an extract source, an item may carry `"follow_up": "q1"` instead of `item`: an unticked quick follow-up of lean minutes. `{ "title": "Send Ana the deck", "follow_up": "q1", "projects": ["prj-9x4t1b7e"] }`. Its rules, each refused with `INPUT_INVALID` and the pointer `/items/<n>/<key>`:
- only with `--source` naming an extract source (`extract: true`); with `--meeting`, `--direct` or another source it is refused;
- the value is a `q` id, `q` and one or more digits in lower case;
- `item`, `due`, `status`, `owner` and `owner_person` are refused beside it: a follow-up Task names no item, has no due date, and is the owner's own;
- a `q` id that is a key of `task_items` on the source or on any source along its `replaces` chain is refused, the message naming the page id it maps to (it already has its Task); so is a `q` id given on two items of one input.
The payload is the `--source` one (title, `new_task_status`, the project and area relations from `projects`, the backlink, `brain_id`) and echoes `follow_up` like `item`. `projects` follows the `--source` rule: the skill passes the meeting's projects. Unlike every other item, a follow-up is checked against what is recorded: this is the one dedupe `sync tasks` does.

`projects` (dogfood finding 7): the projects this task is about, as project ids. Absent or empty → the meeting's `projects`. Errors, disjoint: an id with no note → `UNKNOWN_ID`; an entry that isn't a string, or an existing note that isn't a project → `INPUT_INVALID` with the pointer `/items/<n>/projects/<m>`.

Each item → `{ "database_id": "…", "properties": { "<mapped name>": {type, value} } }` with:
- title; due; status = `new_task_status`, typed as `notion.tasks.status_type` (`{ "type": "select", "value": "To Do" }` when absent or `select`, `"status"` when the mapping says `status`; schema §12, #113);
- project relation from the item's `projects`, else the meeting's; area relation by **A task's Area** below (each when published and mapped). A project not yet in Notion is left out and listed in the item's `pending_relations`, as in `render`;
- owner as `{ "type": "person_name", "value": "Carlos Ruiz" }`: the skill writes it as text, or resolves it to a Notion user when the mapped property is a people property;
- **with `owner_type` `relation`** (schema §12; the default Tasks database's People, 0.19.0, 0119 §4) instead: the owner is sent only on a `waiting_on` item, and only from `owner_person`, as `{ "type": "relation", "value": ["<the person's page>"] }`. A person with no page yet is left out and listed in `pending_relations` as `{ "property": "<the mapped owner property>", "ids": ["per-…"] }` (`People` in the default database), as a project is. A `waiting_on` item without `owner_person` (the name matched no person, or more than one) sends no owner, and the envelope has the warning `{ "code": "TASK_OWNER_NOT_SET", "message": "…" }`, naming the item by its place and title, which the skill's report names under Check. An item that isn't `waiting_on` sends no owner: your own tasks keep People empty. `owner_person` naming no note is `UNKNOWN_ID`, and a note that isn't a person `INPUT_INVALID`, with the pointer `/items/<n>/owner_person`, in every mode; with `person_name` it is checked the same way and not sent;
- the backlink: the meeting relation (`meeting`), else the meeting's Notion URL (`meeting_url`);
- brain_id = the meeting id.

**A task's Area (0.18.0, 0113 §9, 0114; capture-and-review §6.5).** At most one Area is sent, when published and mapped. It is the one Area the task's projects share. When they are in different Areas no Area is sent, and the envelope has a warning `{ "code": "TASK_AREA_NOT_SET", "message": "…" }`, its message naming the item by its place and title, which the skill's report names under Check. With no project, it is the meeting's `area` (`--meeting`) or the question's own `area` (`--question`), else the one Area the task's Factories share when the task has a Factory, else none. The task's projects are the item's `projects`, else (`--meeting`) the meeting's: with any project, the meeting's `area` is never used, so a meeting of Area A whose projects are in B and C gives a task with no Area and the warning. An item's own `area` (`--direct`) is used as given, before this rule. (Until 0.18.0 a meeting's task took the meeting's `area` whatever its projects, and the other forms sent every Area of the projects: 0114.) A new row has no Area, so *if empty* always holds.

Unmapped (empty) properties are left out. After creating the tasks, the skill records their page ids with `sync record`.

**With `--source`** (a document, email, chat, note or capture; a `minutes` source → `INPUT_INVALID`, since its tasks belong to its meeting), the same rules apply with these differences:
- `projects`: absent or empty → no project (a source has no projects of its own). The skill passes the projects the action item is about, or the capture's Project (0037).
- area relation by **A task's Area** below.
- the backlink: the `source` relation to the source's Inbox row, when mapped and the source has `notion` (else left out and listed in `pending_relations` as `{ "property": "source", "ids": ["src-…"] }`, so the skill publishes the Inbox row first). No `meeting` or `meeting_url`. A source of kind `row` (0.20.0) has no Inbox row (schema §4 source): no `source` relation is sent for it and nothing is listed in `pending_relations` for it; `brain_id` still names the source.
- brain_id = the source id.
- `owner` is left out: these tasks are yours.
- **The bound for a pulled source** (0.20.0, 0123 §2, #550 default 21; capture-and-review §14.8): when the source has `pulled_by`, at most 3 items are rendered in one run without `--asked`. The count is the items of this input plus the page ids already in the source's `tasks` (a source is ingested once, so its tasks are one run's; a new version is a new source with its own count): above 3 → `TASK_BOUND`, nothing rendered. An item rendered again after `pending_relations` held it back is not counted twice, since it was never recorded. `--asked` says the user chose these items in the session, so the bound doesn't apply; an unattended run never passes it (§6.1). `--asked` with any other source, or another form → `USAGE`.

**With `--direct`** (0072, [assistant.md](../assistant.md) §7: a task the user said yes to in a live chat; there is no meeting or source), the same rules apply with these differences:
- an item may carry `area` (an existing `area-` id: `UNKNOWN_ID` when no note has it, `INPUT_INVALID` when the note isn't an Area); `item` is refused (`INPUT_INVALID`);
- `projects`: absent or empty → no project;
- area relation: the item's `area` when given, else by **A task's Area** below;
- no backlink (`meeting`, `meeting_url` and `source` are left out) and no `brain_id`;
- an item may carry `factory` (0.18.0, 0113 §5): the `fac-` id of a Factory that isn't archived, for a follow-up the user said yes to at a session's close (connected-workflows.md §15.4). It sends the relation `notion.tasks.properties.factory` = the Factory's page, listed in `pending_relations` while the row isn't published. With Factories off or the property unmapped → `INPUT_INVALID`, pointer `/items/<n>/factory`; an id that is no entry, or an archived one → `UNKNOWN_ID`. It sets no project; its Area is by **A task's Area** below (0113 §9, capture-and-review.md §6.5). No other form of `sync tasks` accepts `factory`;
- `owner` is left out, except on a `waiting_on` item: `"status": "waiting_on"` with `owner` (their name, as text) is accepted as for a meeting, and sends that owner and `waiting_on_status`;
- nothing is recorded afterwards: the task belongs to no note, so the skill doesn't call `sync record` for it.

**With `--question`** (0099 §3 to §5, capture-and-review §6.4: you said "track it", or the line carried `Track: Waiting On —`), the input is exactly one item, `{ "items": [ { "status": "waiting_on", "owner": "Sam", "due": "2026-12-10" } ] }`, every key optional (`{ "items": [ {} ] }` is a To Do task with no owner or date). Checks, each `INPUT_INVALID` unless named:
- `--question` names a note (`UNKNOWN_ID`) that is a `question`, of either `kind`, and is **open** (schema §4: no `answer`, no `dropped`, not `archived`) and not tracked yet (no `task`): a question is tracked once;
- one item; `title`, `projects`, `area`, `item` and `follow_up` are refused beside it (they come from the question); `status` is absent or `waiting_on`; `owner` and `owner_person` are allowed only with `waiting_on`, and, unlike a meeting's, a `waiting_on` item may leave it out (you asked someone and didn't say whom, or the line names nobody).

The payload is built from the question:
- title: the question's `title`. When `notion.tasks.properties.kind` is empty or absent (a mapped database without Kind, schema §12), the title starts with `Question: ` for `kind: question` and `Risk: ` for `kind: risk`;
- **Kind** (the mapped `kind` property, when there is one): `{ "type": "select", "value": "Question" }` or `"Risk"`, from the question's `kind`. No other form of `sync tasks` sends Kind;
- status: `new_task_status`, or `waiting_on_status` with `waiting_on`, typed as `status_type`; owner as `--meeting` sends it; due when given;
- project relation from the question's `projects` (when published and mapped); area relation by **A task's Area** below;
- the backlink: the meeting relation (`meeting`, else `meeting_url`) of the question's `raised_in` meeting; else, when the question has no `raised_in`, the `source` relation to the Inbox row of its first source that has one; else none. A target not yet in Notion is listed in `pending_relations`, as above;
- brain_id = the question's id, so the task points back to its question.

The skill creates it once and records it with `sync record` `{ "id": "que-…", "task": "<page id>" }` (§5.14.6), which sets the question's `task`. Nothing else is recorded: the task is not added to the meeting's or the source's `tasks`.

Who the item is for and its due date are the skill's judgment. The skill gives `owner_person` only when `owner` is the title or an alias of exactly one person note it may show (eligibility.md), and never guesses between two: only action items addressed to the owner become tasks, and `due` only when the text gives one (0037). A to-do is never written as a question instead (capture-and-review §6.1, 0071); other people's commitments become a Task only as `waiting_on`, above.

**No dedupe here, for either form,** except a follow-up's `q` id (above). `sync tasks` renders exactly the items it is given, every time; it never compares them with the note's `tasks`. Tasks are created once, in the run that ingests the meeting or source: a second ingest of the same input is skipped as `DUPLICATE_SOURCE` (§5.5) before any action item is extracted, so there is no rerun to dedupe. Within that run, the skill creates each rendered item once and records the page ids it created (§5.14.6); an item held back by `pending_relations` is rendered again with only the held-back items, as above. The note's `tasks` is a record of page ids (appended, deduped by id), not a dedupe key.

With Tasks off (schema §12, 0048), the command refuses with `MODULE_OFF` before reading its input; so a question is never tracked with Tasks off (capture-and-review §6.4).

Errors: `MODULE_OFF`, `UNKNOWN_ID` (the meeting, source or question, or an item's project id), `INPUT_INVALID` (an item's `projects` entry that isn't a string or isn't a project; `--source` naming a `minutes` source or a note that isn't a source; `--question` naming a note that isn't an open question, or one already tracked), `BRAIN_CONFIG_INVALID` (no Tasks database, or `brain.json` fails its schema, which requires a title mapping and a backlink mapping once a Tasks database is set).
