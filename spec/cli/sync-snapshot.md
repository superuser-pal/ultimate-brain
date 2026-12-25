Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.10 `brain sync snapshot` (0.16.2, CC-269)

```text
brain sync snapshot --input <file|dir> [--input <file|dir> …] --output <snapshot.json> [--since <file>] [--json]
```

Writes the snapshot of §5.14.1 from the Notion replies the skill saved, so the agent never copies a row by hand. From 0.22.0, with the brain's Notion token in use, `sync pull` (§5.14.15) makes the queries, saves the replies as below and runs these same steps on them. It reads the brain's `brain.json` and the input files, writes only `--output` (replaced when it exists) and, from 0.20.0, the pull record `_runs/sync.json` (§5.14; a brain whose `.gitignore` has no `_runs/` line gets it first, as §5.15 step 1c adds it), and changes nothing else in the brain. `--input` is repeated, one per file; a directory stands for every `.json` file directly in it, in name order. `as_of` is `--now`.

**Read since the cut-off (0.22.0, CC-268).** `--since <file>` names a JSON file that holds the `since` object `sync properties` gave (§5.14.12), with database keys and a time or `null` for each. The `data` object of `sync properties` that holds it, or its whole reply, is read the same way. The file says the skill read each database with a time only from that time on (§5.14, "The incremental pull"). The snapshot records `"since": "<time>"` on that database's `reads` entry. A database whose value is `null`, or that has no key, is recorded as read whole, with no `since`. The snapshot takes the file as it was given and never counts the week again. A database that was given a cut-off is never recorded as whole, however late the read comes. Other values (not an object of times or `null`) → `USAGE`. When some database has a time and the record has no cut-off, or that time is after the record's `at`, the snapshot refuses with `CUT_OFF_NOT_RECORDED`, writes nothing and says to read every database whole. An earlier time is accepted and recorded as given, because a read from an earlier time holds more rows. A file whose values are all `null` is the same as no `--since`. Without `--since`, every read is whole, as before 0.22.0. The `asked` queries (`inbox.asked.<n>.json`, `documents.asked.<n>.json`) are named queries like the others, finished by the same rule below.

**Input files.** Each file is one of two shapes, told apart as below; any other JSON → `INPUT_INVALID` naming the file:
- **A query reply:** an object with `"object": "list"` and a `results` list: one page of a Notion data source query, saved as the MCP returned it, each result an object with `"object": "page"`. The skill saves every page of every query (each `next_cursor` page its own file).
- **Rows:** an object whose only key is `rows`, a list of rows in exactly §5.14.1's row format (no other key, no new field), checked as `sync plan` checks them. These are the rows that are no query reply: the tracked tasks read by page id (`status_group` is not in a page's reply) and a Documents or Report row carrying its `wording` object.

**The name of a reply file (0.20.0)** says which query it is a page of: `<database>.<n>.json`, or `<database>.<query>.<n>.json` when the skill makes more than one query of a database. `<database>` is the snapshot key (`key_results`, `documents`), `<query>` a word of the skill's choice (`[a-z0-9-]+`), `<n>` the page, from 1: `areas.1.json`, `inbox.asked.1.json`, `inbox.ids.1.json`, `inbox.ids.2.json`. `<n>` counts the replies saved, not rows: a query whose `page_size` changes part way goes on with the next number, from the same `start_cursor`, and a reply that couldn't be saved takes none (0.23.0, CC-685). The name is what tells the CLI which database an **empty** reply came from, since Notion's reply doesn't say. A result whose database isn't the name's → `INPUT_INVALID`. A file with any other name is still read, by its results' database: it finishes a database as before 0.20.0 (below), and with no results it says nothing about any.

**The databases it was to read (0.20.0, [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.3).** From `brain.json`, each with a non-empty id, the **expected** databases are:

| Database | Expected |
|---|---|
| `areas`, `projects`, `people`, `inbox` | always |
| `domains` | Domains is on |
| `orgs` | Orgs is on |
| `documents` (or `references`) | Documents is on |
| `goals`, `key_results` | Planning is on |
| `tasks` | Tasks and Documents are on and `notion.tasks.properties.document_asked` is mapped |

No other database is expected: not a retired one, not Meetings or Factories, and not the Tasks query of a catch-up for tasks with no Area. Nor the closed tasks (0.23.0, CC-624): Done and Won't Do tasks are found by their own query, filtered in Notion on the status and on a last edit at or after a bookmark, and never pass through a snapshot ([sync-closed.md](sync-closed.md), §5.14.18, which also says how a task closed before the start is left out). The tasks read by id are pages, not a database: one that couldn't be read passes no row (§5.14.1) and doesn't make the read incomplete.

**Each read finished.** A database's read is finished when every one of its queries is. A named query is finished when its files are pages 1 to n with none missing, each but the last with `has_more: true` or a capped result's mark, and the last with neither. Files with no such name are one query of their database, finished when one of them has neither. **A capped result's mark** (0.22.0, CC-631) is `request_status.type` `incomplete`: Notion answers at most 10,000 results to one query, and every page of a result it cut there carries it, the last with `has_more: false` (§5.14.15, "Past Notion's 10,000"). Such a page is never a query's last: the read goes on past it, in the pages after it, or it didn't finish. Then:
- a query that didn't finish → `INPUT_INVALID`, with `INCOMPLETE_READ` in the message, the database and the query, whether the database was expected or not;
- an expected database with no reply at all → `SNAPSHOT_INCOMPLETE`, `details` `{ "missing": ["orgs"] }`.

Either way no snapshot is written, and the pull record stays as it was, so nothing can be planned or published from a read cut short. `RELATION_TRUNCATED` (below) is neither: the database was read, one relation of one page came in part, and that relation is left out and not compared, as before 0.20.0.

**When it was read.** `read_from` is the earliest of `as_of` and the modification times of the reply files, in whole seconds. The skill saves each reply as it arrives and never copies an earlier run's. Making a snapshot again from the same files therefore doesn't make it newer.

**The database of a row** is its page's `parent.database_id` (compared without dashes, in lower case) matched against `notion.databases` and `notion.tasks.database` (key `tasks`). A page whose database is not configured, or whose key is not a snapshot database (§5.14.1: `meetings`, `capture_inbox`) → `INPUT_INVALID`; a page of Meetings in a file named `meetings.ready.<n>.json` is read for the inputs only (below). A `references` key is written as `documents` (0049). Following `next_cursor` to the end stays the skill's job; whether it did is checked above (`INCOMPLETE_READ`, U-18). A result in the trash (`in_trash` or `archived` true) is left out.

**Each page becomes a row** `{ database, page_id, last_edited, properties }` (`page_id` = `id`, `last_edited` = `last_edited_time`), with these rules, which are the skill's (§5.14.1):
- **Example rows (0084):** a page whose title (its property of type `title`) starts with `Example · `, or `Ejemplo · ` (0.24.0), whatever the language, is left out and counted in `examples_left_out`, for the report.
- **Inbox:** a row with an empty Brain ID is left out. A Report row (Brain ID `vw-`, a space before migration 0019) asking for something is passed as under Report rows below. A row whose Document asked is ticked has `Brain ID`, `Document asked` and `Only keep`; every other row has `Brain ID` only.
- **Documents:** a Report row (Brain ID `vw-`) is passed only when its Refresh asked (or Refresh) is ticked or its What to fix isn't empty, with `Brain ID`, `Refresh asked` (or `Refresh`, whichever the page has) and `What to fix`. Every other row has every property.
- **Tasks:** with `notion.tasks.properties.document_asked` mapped, a row whose Document asked is ticked has the mapped title, Document asked, Project and Area properties (an unmapped one is left out). From 0.18.0 a row whose mapped Area is empty and whose mapped Project (or, with the Factories module on, Factory) isn't has the mapped title, Status, Area, Project and Factory, a row of both kinds the properties of both, and a Factory is kept only with that module on. Every other Tasks result is left out.
- **Every other database:** every property the reply holds: those `sync properties` names when the skill asked for them (§5.14.12).

**The run's inputs (0.20.0, [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.6).** A catch-up, and an ingest of what is Ready in Notion, also save two queries: `meetings.ready.<n>.json` and `inbox.ready.<n>.json`, the rows whose Brain Status is Ready (on Meetings also Reviewed, its name before 0.16.2). They are read to their end like any other, empty ones included. The snapshot then has `inputs`, which its `digest` covers:

```json
"inputs": { "databases": ["inbox", "meetings"],
            "rows": [ { "database": "inbox", "page_id": "…", "last_edited": "…", "at": "…", "default_name": false, "files": true, "document_asked": false, "only_keep": false, "changed_from": [], "file": null } ] }
```

- `databases`: those whose `ready` query finished. `brain sync` on its own saves neither: the list is empty, and the snapshot is as good for `sync plan` as before. Neither query is expected (above), and neither is the read of its database: an Inbox read by `inbox.ready` alone is `SNAPSHOT_INCOMPLETE`, since the rows the brain published are not in it.
- `rows`: one per page in any reply of the two databases whose Brain Status is Ready, whatever the query's name, so a Ready row with a Brain ID is here too. A page that isn't Ready, an `Example · ` one, one in the trash, and an Inbox row of Kind Ask, Report, Catch-up or Weekly are left out. A row is here **and** in the snapshot's own `rows` when the rules above pass it there; a row with no Brain ID is only here.
- `at` is a meeting's Date, else the page's created time. `default_name` says whether the Name is no text by the default-title rule of capture-and-review §8, the one `note new` checks a body with (0.22.0, CC-591): blank or a default name, whatever its spaces, its case and its invisible characters. `files`, `document_asked` and `only_keep` say whether the property holds something. `changed_from` and `file` are a checked row's original and the name of its `File: ` line (§5.35). No other value is copied.
- **A control under its name in the other language** (0.24.0, CC-695; [notion-manifest.md](../notion-manifest.md) §7) counts as the control. When two columns of one control say different things, a row that is Ready, or that asks for a Document, is **held**: it is not in `inputs`, its Document asked is left out of the snapshot's row, and the reply has a warning `{ "code": "CONTROL_HELD", "message": "…" }` that names the page, the columns and what to do. In a rows file the same is `INPUT_INVALID`.

`sync plan` compares nothing of `inputs`; `brain inputs list` (§5.50) reads it.

**Property values** are §5.14.1's normalized values: title and text are their segments' `plain_text` joined (empty → `null`); select and status their option's name or `null`; url and email the string or `null` (empty → `null`); number; checkbox; date `{start, end}` (`end` `null` when absent) or `null`; relation its page ids, sorted. A formula is its result by its type (a date result as a date). A rollup is its number or date; an `array` rollup whose items are all relations is a relation (their page ids, sorted, without repeats; an empty one → `[]`); any other array rollup is left out. A relation with `has_more: true` (Notion returned only part of it) is left out, with a warning `{ "code": "RELATION_TRUNCATED", "message": "…" }` naming the page and property: a property left out is not compared. Every other property type (people, files, multi-select, phone, created and edited times and people, buttons, unique ids, verification) is left out.

A page in two replies is passed once: the reply with the later `last_edited`, and with the same one, the two must give the same row (otherwise `INPUT_INVALID`).

**Joining the rows files.** A row of a rows file whose page has no row from a query reply is passed as it is. One whose page has a row from a query reply joins it only in these two cases:
- a `tasks` row (a tracked task) joins that page's Tasks row (its Document asked or its empty Area read): `properties` are joined, `status_group` and `gone` added;
- a `documents` or `inbox` row with a `wording` object joins that page's row: its `wording` is added and `properties` are joined.

In both, a property in both rows must have the same value; `last_edited` is the later of the two. A different value for the same property, a different `database` for the same page, an `unreadable` row joining a read one, a page twice in the rows files, or any other row whose page also came from a query reply → `INPUT_INVALID`: nothing is overridden in silence.

**Output.** `snapshot.json` is §5.14.1's object (`as_of` = `--now`), rows sorted by `database` then `page_id`; `sync plan` takes it as it is. The reply:

```json
{ "ok": true, "command": "sync snapshot", "warnings": [],
  "data": { "output": "/tmp/run/snapshot.json", "rows": 42, "examples_left_out": 2, "databases": { "areas": 5, "inbox": 12, "people": 25 },
            "reads": [ { "database": "areas", "expected": true, "finished": true } ] } }
```

`databases` counts the rows written per database; `reads` is the snapshot's (shortened here). The pull record is written last, once the snapshot is on disk. Nothing is written on an error.

**A space that isn't in English** (0.24.0, CC-694; [notion-manifest.md](../notion-manifest.md) §7): the names and options of each reply become the English labels before any rule above, so the snapshot is the one the same space in English gives, `RELATION_TRUNCATED` names the property as the space does, and a rows file may use the names of either language. The same property given twice in a row, once in each, is `INPUT_INVALID`.
