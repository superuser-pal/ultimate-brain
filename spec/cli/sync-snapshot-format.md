Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.1 Snapshot (input to `sync plan`) and value conversion

Written by `brain sync snapshot` (§5.14.10) from the query replies the skill saved, with the rows that are no query reply (tracked tasks, `wording` objects) passed beside them in this same row format; normalized from MCP results:

```json
{
  "as_of": "2026-12-05T09:00:00Z",
  "rows": [
    {
      "database": "people",
      "page_id": "6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d",
      "last_edited": "2026-12-05T08:40:00Z",
      "properties": {
        "Name": "Maria López", "Summary": "Product lead at Acme.", "Role": "Product lead",
        "Email": "maria@acme.example", "Lifecycle": "Reviewed",
        "Brain ID": "per-3h8w2n6c", "Org": ["9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d"]
      }
    }
  ]
}
```

**What it says about its own read (0.20.0, [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.3).** Beside `as_of` and `rows`, `sync snapshot` writes:

```json
{ "version": 2, "brain": "acme-brain-3f9a1c7e", "read_from": "2026-12-05T08:57:12Z",
  "reads": [ { "database": "areas", "expected": true, "finished": true, "since": "2026-12-05T08:47:00Z" }, { "database": "tasks", "expected": false, "finished": true } ],
  "digest": "sha256:…" }
```

- `brain`: the brain's `<folder>-<hash>` (§5.21).
- `read_from`: when its oldest reply was saved (§5.14.10): nothing in the snapshot is newer than its own reply, so this is the time its freshness is counted from.
- `reads`: one entry per expected database (§5.14.10) and per other database a reply came from, sorted by `database`. `finished` is always `true` in a written snapshot: a read that didn't finish writes none. `since` (0.22.0, CC-268) is on a read made from the cut-off and names that time: its rows are those edited at or after it, and the read says nothing about any other row. A read without `since` is whole, and only a whole read can show that a row isn't in Notion.
- `digest`: the SHA-256 of the snapshot without `digest`, as JSON with sorted keys and no spaces, so a file that is only reformatted keeps it.

- `inputs`: what is Ready in Meetings and the Inbox, for the run ledger (§5.14.10, §5.50).

The skill writes none of these, and no rows file carries them.

- `database`: a key of `brain.json` `notion.databases` among `domains` (0065), `areas`, `goals`, `key_results`, `projects`, `people`, `orgs`, `documents`, `inbox` (`references` is read as `documents`, 0049; `concepts` is retired in 0.9.1, 0071, and a snapshot naming it is `INPUT_INVALID`). `review`, `decisions` and `questions` are retired in 0.16.0 (0096, 0099): a row of any of them is `ignored`, `RETIRED_DATABASE`, and nothing of it is read (§5.14.2). Meetings are not a snapshot database. `tasks` (the database of `notion.tasks.database`) is one for the tracked tasks, the tasks kept as documents and, from 0.18.0, the tasks with no Area only (below). The skill snapshots only the databases of modules that are on (schema §12, 0048). For `inbox`, the skill passes only:
  - the rows whose **Document asked** box is ticked (by the Keep as document button) and that have a Brain ID, with `Document asked`, `Only keep` and `Brain ID` (0049). A ticked row with no Brain ID isn't in the snapshot: the ingest takes it in, with its Only keep, when it is Ready;
  - every other row that has a Brain ID, with `Brain ID` only (ids, no other property; CC-153): `sync plan` links a source whose page was written but never recorded (§5.14.2) and compares nothing else. A row with no Brain ID (a capture not yet taken in, a Catch-up row) is not passed.
  Nothing else on an Inbox row is read back (an edit you make to an Inbox row's Summary or relations stays in Notion until the brain's value changes; 0043). (Up to 0.15.x a `decisions` row could carry **Promote asked**, ticked by the Promote to document button; since 0.16.0 you ask for Promote to document in the session, §5.5.)
  **Factories rows (0.18.0, 0113 §1)** are in no snapshot: `factories` is not a snapshot database, so `sync snapshot` refuses its query reply as any other (§5.14.10) and nothing on a Factory's row comes back through `sync plan`. The row is the brain's, as an Inbox row's Summary is: an edit stays in Notion until the brain's value changes, a row made by hand is never taken in, and a page in the trash is reported by the skill when a write to it fails. Workflow, and the Tasks of a Factory, are read by reconcile and by sessions (connected-workflows.md §8.4); the one Factory relation `sync plan` reads is that of a task with no Area, below.

  **Report rows (0071).** A Report row is a report's page: a Documents row with Origin = Report since 0.9.1, an Inbox row with Kind = Report before migration 0019 moved it. With Reports on, the skill passes, in the database where the row is (`documents`, or `inbox` in a space not yet on migration 0019):
  - the Report rows whose **Refresh asked** box is ticked or whose **What to fix** isn't empty, with `Refresh asked`, `What to fix` and `Brain ID` (0045). A snapshot from before migration 0010 may carry `Refresh` instead, read the same way;
  - the Report rows that §5.14.7 selects (Accepted ticked, or edited since `last_synced`), with its wording fields. These rows need neither Refresh asked nor What to fix.

  Nothing else on a Report row is read back: its Name, Project, Area and Asked in are the brain's and are not compared (an edit stays in Notion until the brain's value changes, as on the Inbox).

  **Tracked tasks (0.16.0, decision [0101](../../decisions/0101-where-notion-ai-and-the-brain-each-write.md) §6).** With Tasks on, the skill first runs `brain sync tracked` (read-only, no input; Tasks off → `MODULE_OFF`). It lists every **tracked** question (schema §4: open, with a `task`), sorted by id: `{ "data": { "tracked": [ { "question": "que-…", "page_id": "<its task>", "title": "<the question's title>" } ] } }`, the title as §5.14.4 names a note (its `cite`, §5.13, when the question is in the awaiting-cleanup form). The skill reads each page by its id (not by a query, so a trashed page is still found) and passes one `tasks` row per page:
  - a page it can read and that isn't in the trash: `{ "database": "tasks", "page_id": "…", "last_edited": "…", "properties": { "<the mapped title property>": "Can the site go live by the end of March?", "<the mapped status property>": "Done" }, "status_group": "complete" }`, where `status_group` is the option's group (`todo`, `in_progress`, `complete`) for a Notion Status property and `null` for a select, as assistant.md §2.1 reads it. With the status mapping empty, the status is left out;
  - a page in Notion's trash: the same, with `"gone": true`;
  - a page Notion can't find (not found: deleted for good, or outside the integration's access, which the brain can't tell apart): `{ "database": "tasks", "page_id": "…", "last_edited": null, "properties": {}, "unreadable": true }`. It is never passed as `gone`, so a permissions slip never unlinks a live task (the author's answer of 2026-11-16).

  A read that fails for another reason (a timeout, an expired login) passes no row for that page, and nothing is read for it. Nothing else of a task is read, and nothing of it is stored in a note: its status is a pointer (0018), read each time; only a waiting `tracked_task` records what was read, to ask its question (schema §11).

  **Tasks kept as documents (0.16.0, decision [0100](../../decisions/0100-keep-a-task-as-a-document.md) §1; capture-and-review §13).** With the Tasks module on and `notion.tasks.properties.document_asked` mapped, the skill queries the Tasks database for the rows whose Document asked box is ticked and passes each with its title, its Project and Area relations and Document asked, under the mapped names: `{ "database": "tasks", "page_id": "…", "last_edited": "…", "properties": { "Name": "Check go-live with hosting", "Document asked": true, "Project": ["…"], "Area": [] } }`. It reads the page body only when `sync plan` lists the row (§5.14.2). A task that is also tracked is passed once, with the properties of both. Nothing else of a task is read, nothing of it is stored in a note, and with `document_asked` empty or absent no row is passed for this.

  **Tasks with no Area (0.18.0, 0113 §9, 0114; capture-and-review §6.5).** At a catch-up, with the Tasks module on, `notion.tasks.properties.area` mapped, and `project` mapped or (Factories module on) the Factory relation mapped, the skill queries the Tasks database for the rows whose Area is empty and whose Project, or Factory, is not, and whose status is not finished. Finished is read as assistant.md §2.1 reads it from the status property: an option of its complete group (a select: `Done`), or `notion.tasks.wont_do_status`; with no status mapped, no task is finished. It passes each with its title, status, Area, Project and Factory under the mapped names: `{ "database": "tasks", "page_id": "…", "last_edited": "…", "properties": { "Name": "Draft the site copy", "Status": "To Do", "Area": [], "Project": ["…"], "Factory": [] } }`. Page bodies are never read for this, and nothing of the task is stored in a note. The Factory relation is `notion.tasks.properties.factory`, and a Factories page is the one whose id is an entry's `notion` (schema §12 `factories`). A task read for more than one of these three reasons is passed once, with the properties of each. `brain sync` outside a catch-up doesn't run this query.

- A property missing from `properties` was not read and is not compared.

**Normalized values** (the one form used in snapshots, render payloads and `notion_published`):

| Notion type | Normalized value |
|---|---|
| title, text, select, status, url, email | string; empty → `null` |
| number | number or `null` |
| checkbox | boolean |
| date | `{"start": "<date or timestamp>", "end": "<…>" or null}` or `null` |
| relation | array of page ids, sorted |
| formula, rollup | their scalar result, except a rollup of a relation |
| rollup of a relation (Show original, e.g. Projects, Meetings and Documents · Domain, 0.16.1, and Tasks, Inbox and Goals · Domain, 0.18.0, [0105](../../decisions/0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md) §1) | a relation: array of page ids, sorted; empty → `[]`. Notion returns it as a list of relations, never one page id, so a reader expects a list even when the Area has one Domain |

**Notion → brain:**
- `null` values and `null` date ends are dropped: the key is left out of `notion_fields`, and a correction to `null` is only allowed for the optional references in the table below (it removes them).
- Dates go into brain date fields as their first 10 characters (`YYYY-MM-DD`).
- Numbers: a Key Facts value, or any other text becomes a number when the brain's current (or proposed) value for that field is a number and the text is a finite number (`80000` → `80000`); otherwise it stays a string.
- Relations map page ids to brain ids through the notes' `notion` fields. An unknown page → conflict `UNRESOLVED_RELATION`.

**Brain → Notion:**
- A month value (`2027-06`) renders as `{"start": "2027-06-01", "end": null}`. Because the comparison uses the stored published value, a month round-trips without a spurious correction.
- `lifecycle`, `assessment`, `kind`, proposal `kind` and `status` render as select labels: each word capitalized (`provisional` → `Provisional`, `update_fact` → `Update Fact`). Proposal status maps to State: `pending`/`approved`/`edited`/`rejected` → `Pending`, `applied` → `Applied`, `closed` → `Closed`.

**Names are always the English labels,** whatever the language of the space ([notion-manifest.md](../notion-manifest.md) §7); a Tasks row has the names you mapped.
