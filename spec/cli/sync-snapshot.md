Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.10 `brain sync snapshot` (0.16.2, CC-269)

```text
brain sync snapshot --input <file|dir> [--input <file|dir> …] --output <snapshot.json> [--json]
```

Writes the snapshot of §5.14.1 from the Notion replies the skill saved, so the agent never copies a row by hand. It reads the brain's `brain.json` and the input files, writes only `--output` (replaced when it exists), and changes nothing in the brain. `--input` is repeated, one per file; a directory stands for every `.json` file directly in it, in name order. `as_of` is `--now`.

**Input files.** Each file is one of two shapes, told apart as below; any other JSON → `INPUT_INVALID` naming the file:
- **A query reply:** an object with `"object": "list"` and a `results` list: one page of a Notion data source query, saved as the MCP returned it, each result an object with `"object": "page"`. The skill saves every page of every query (each `next_cursor` page its own file).
- **Rows:** an object whose only key is `rows`, a list of rows in exactly §5.14.1's row format (no other key, no new field), checked as `sync plan` checks them. These are the rows that are no query reply: the tracked tasks read by page id (`status_group` is not in a page's reply) and a Documents or Report row carrying its `wording` object.

**The database of a row** is its page's `parent.database_id` (compared without dashes, in lower case) matched against `notion.databases` and `notion.tasks.database` (key `tasks`). A page whose database is not configured, or whose key is not a snapshot database (§5.14.1: `meetings`, `capture_inbox`) → `INPUT_INVALID`. A `references` key is written as `documents` (0049). A database whose saved replies all have `has_more: true` → `INPUT_INVALID` (`INCOMPLETE_READ` in the message): its last page wasn't saved, and a database read in part is never sent as read (U-18). The CLI can't see the cursor chain, so following `next_cursor` to the end stays the skill's job. A result in the trash (`in_trash` or `archived` true) is left out.

**Each page becomes a row** `{ database, page_id, last_edited, properties }` (`page_id` = `id`, `last_edited` = `last_edited_time`), with these rules, which are the skill's (§5.14.1):
- **Example rows (0084):** a page whose title (its property of type `title`) starts with `Example · ` is left out and counted in `examples_left_out`, for the report.
- **Inbox:** a row with an empty Brain ID is left out. A Report row (Brain ID `vw-`, a space before migration 0019) asking for something is passed as under Report rows below. A row whose Document asked is ticked has `Brain ID`, `Document asked` and `Only keep`; every other row has `Brain ID` only.
- **Documents:** a Report row (Brain ID `vw-`) is passed only when its Refresh asked (or Refresh) is ticked or its What to fix isn't empty, with `Brain ID`, `Refresh asked` (or `Refresh`, whichever the page has) and `What to fix`. Every other row has every property.
- **Tasks:** with `notion.tasks.properties.document_asked` mapped, a row whose Document asked is ticked has the mapped title, Document asked, Project and Area properties (an unmapped one is left out). From 0.18.0 a row whose mapped Area is empty and whose mapped Project (or, with the Factories module on, Factory) isn't has the mapped title, Status, Area, Project and Factory, a row of both kinds the properties of both, and a Factory is kept only with that module on. Every other Tasks result is left out.
- **Every other database:** every property.

**Property values** are §5.14.1's normalized values: title and text are their segments' `plain_text` joined (empty → `null`); select and status their option's name or `null`; url and email the string or `null` (empty → `null`); number; checkbox; date `{start, end}` (`end` `null` when absent) or `null`; relation its page ids, sorted. A formula is its result by its type (a date result as a date). A rollup is its number or date; an `array` rollup whose items are all relations is a relation (their page ids, sorted, without repeats; an empty one → `[]`); any other array rollup is left out. A relation with `has_more: true` (Notion returned only part of it) is left out, with a warning `{ "code": "RELATION_TRUNCATED", "message": "…" }` naming the page and property: a property left out is not compared. Every other property type (people, files, multi-select, phone, created and edited times and people, buttons, unique ids, verification) is left out.

A page in two replies is passed once: the reply with the later `last_edited`, and with the same one, the two must give the same row (otherwise `INPUT_INVALID`).

**Joining the rows files.** A row of a rows file whose page has no row from a query reply is passed as it is. One whose page has a row from a query reply joins it only in these two cases:
- a `tasks` row (a tracked task) joins that page's Tasks row (its Document asked or its empty Area read): `properties` are joined, `status_group` and `gone` added;
- a `documents` or `inbox` row with a `wording` object joins that page's row: its `wording` is added and `properties` are joined.

In both, a property in both rows must have the same value; `last_edited` is the later of the two. A different value for the same property, a different `database` for the same page, an `unreadable` row joining a read one, a page twice in the rows files, or any other row whose page also came from a query reply → `INPUT_INVALID`: nothing is overridden in silence.

**Output.** `snapshot.json` is `{ "as_of": "<--now>", "rows": [...] }`, rows sorted by `database` then `page_id`; `sync plan` takes it as it is. The reply:

```json
{ "ok": true, "command": "sync snapshot", "warnings": [],
  "data": { "output": "/tmp/run/snapshot.json", "rows": 42, "examples_left_out": 2, "databases": { "areas": 5, "inbox": 12, "people": 25 } } }
```

`databases` counts the rows written per database. Nothing is written on an error.
