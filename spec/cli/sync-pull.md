Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.15 `brain sync pull`: the program reads Notion (0.22.0, CC-645)

```text
brain sync pull --output <snapshot.json> [--ready | --catch-up] [--json]
```

**Decisions:** [0169](../../decisions/0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md) (the program reads every database the pull needs, to its last page, with your own token; page bodies and every judgement stay with the agent); [0015](../../decisions/0015-notion-access-via-mcp.md) as amended by 0169; [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.3 (a read that didn't finish is never a snapshot); [0118](../../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) (tests on a stand-in, the end-to-end run through the guard with the test space's existing token); [0104](../../decisions/0104-product-design-principles.md) §7.

With the brain's Notion token in use (§5.57), the program makes Brain-sync's Pull step 2 queries itself, saves each reply as the skill saves it, and writes the snapshot `sync snapshot` writes (§5.14.10) from those files, by the same code. So the snapshot is the one today's path makes from the same replies, and `sync plan` and everything after it are unchanged. The agent no longer reads a reply or copies one into a file. It writes nothing to Notion and reads no page body.

**Before anything is called.**
1. **The token.** `notionAccess` (§5.57.4) is asked once. On `agent` the command stops with `NOTION_TOKEN_NOT_IN_USE` (exit 3), `details` `{ "reason": "<its reason>" }`, and calls nothing: the skill takes today's path (the agent reads Notion, then `sync snapshot`), saying `says` unless the reason is `not-set`. The message is the fix: `brain notion token set`, in a terminal, for the workspace's owner; for `not-set` only that Notion is read through the agent.
2. **The replies folder** is `notion/` in `--output`'s folder, made when missing. A folder that already holds a file → `USAGE` (`Pass an --output in a new folder: <folder> already holds files, and a reply from an earlier read is never taken as this one's`), and nothing is called.

**What is read.** The databases and queries are Brain-sync's Pull step 2, from `brain.json`, for the modules that are on. Each database's data source is its `data_sources[0]` (`GET /databases/<id>`, then `GET /data_sources/<id>` for its properties). Each query is `POST /data_sources/<id>/query` with `page_size` 100, followed by `next_cursor` until `has_more` is false; each reply page is saved as it arrives, whole, as `<database>.<n>.json` or `<database>.<query>.<n>.json` (§5.14.10's names), an empty one too.

| Query | When | Filter | Properties asked |
|---|---|---|---|
| `<database>.<n>` | each database `sync properties` lists (§5.14.12) other than `inbox` and `tasks` | none | `sync properties`' list |
| `inbox.ids.<n>` | always (Inbox is expected) | `Brain ID` is not empty | `sync properties`' list |
| `inbox.receipts.<n>` | `sync properties` and the Inbox's data source both list `Submission ID` | `Submission ID` is not empty | all |
| `tasks.asked.<n>` | Tasks and Documents are on and `notion.tasks.properties.document_asked` is mapped | that checkbox is ticked | `sync properties`' `tasks` list |
| `tasks.no-area.<n>` | `--catch-up`, Tasks is on, `area` is mapped, and `project` or (Factories on) `factory` is mapped | Area is empty, and Project or Factory is not, and the status is no option of the status property's complete group (a select: `Done`) and not `notion.tasks.wont_do_status`, each only when the data source has that option; no status mapped: no status condition | `sync properties`' `tasks` list |
| `inbox.asked.<n>`, `documents.asked.<n>` | that database is read since a cut-off (below) | any of Document asked, Refresh asked and Refresh is ticked, or What to fix is not empty: an `or` of those the data source has; with none of them the query isn't made | `sync properties`' list |
| `meetings.ready.<n>`, `inbox.ready.<n>` | `--ready` or `--catch-up`, and that database's id is set | Brain Status is `Ready` (on Meetings also `Reviewed`), each only when the data source has that option | all |

**Since the cut-off (0.22.0, CC-268).** The cut-off of each database is the one `sync properties` gives (§5.14.12), from the pull record as it is when the command starts, with its `--now` as the time of the read (§5.14, "The incremental pull"). With a time, the database's unfiltered query and the Inbox's `ids` query add `{ "timestamp": "last_edited_time", "last_edited_time": { "on_or_after": "<time>" } }`, as an `and` with the query's own filter, and the `asked` query above is made. With `null`, every query is made as before 0.22.0. The snapshot is written with the same time as `sync snapshot --since` would write it, so the `reads` of the databases read from the cut-off carry `since`.

"Properties asked" are sent as `filter_properties`, each by its schema id, only those the data source has. A filter's property that the data source doesn't have (the Brain ID, a mapped Tasks property, Brain Status), or a Brain Status with neither option, stops the read as below, with `details.missing` naming it: a query never runs unfiltered in its place. No other database is read: not a retired one, not Factories, and Meetings only by its `ready` query.

**The tracked tasks** (Tasks on): the pages of `brain sync tracked`'s list (§5.14.1), each `GET /pages/<id>`, become one rows file, `notion/tracked.json`, in §5.14.1's row format: read, `gone` (in the trash), or `unreadable` (a `404`, or a `400` whose code is `object_not_found`). Its `status_group` is read from the Tasks data source's status groups, as assistant.md §2.1 names them; a select gives `null`. A page whose read fails for any other reason passes no row, as on today's path, and doesn't make the read incomplete (§5.14.10). The Tasks database's own read (for the status groups) is a database read: one that fails stops the read as below. No file is written with no tracked task.

**Within Notion's limit.** Calls go one at a time, each begun at least 334 ms after the one before (about 3 a second, Notion's request limit). Every call is a read, so sending one again is safe:
- a `429` is waited out: its `Retry-After` seconds, or 1 second without one, then the same call again, as often as Notion asks, up to ten minutes of waiting for one call;
- a `500`, `502`, `503` or `504`, or no answer (`notionCall`'s `NOTION_UNREACHABLE`, after its 10 seconds), is sent again after 1, 2, 4, 8 and 16 seconds, five times at most;
- a `401` is the token refused: `notionCall` records it and the command stops with `NOTION_TOKEN_REFUSED` (§5.57.4), before any other call;
- anything else (a `400`, a `403`, a `404` on a database or a query), and a retry that runs out, stops the read (below).

**A read cut short (AR-02).** A database's read that stops before its last page → `NOTION_READ_INCOMPLETE` (exit 3), `details` `{ "database", "query", "pages": <saved>, "status": <the last answer's status, or null with none> }` (and `missing`, above), its message naming the database. No snapshot is written and the pull record (`_runs/sync.json`) stays as it was, so nothing can be planned, applied or published from a read cut short, and no row it didn't read is taken as removed. The pages saved before the stop stay in the folder; the last of them has `has_more: true`, so `sync snapshot` on that folder also refuses it (`INCOMPLETE_READ`). The read is never reported as complete. A run that gets this takes today's path for this pull, or says the pull didn't finish.

**The snapshot.** Once every query finished, the command runs `sync snapshot`'s steps (§5.14.10) on the folder, with `--output`: the same checks, the same snapshot, `read_from` from the files' times, and the same pull record, written last. Any of its errors (`INPUT_INVALID`, `SNAPSHOT_INCOMPLETE`) is returned as it is.

**Page bodies stay with the agent (0169, CC-270).** A Documents or Report row's `wording` object (§5.14.7) needs the page body: the agent reads it, writes the rows file of §5.14.10 with those rows only, and runs `brain sync snapshot --input <folder>/notion --input <its rows file> --output <same snapshot.json>`, which replaces this snapshot and its pull record from the same replies.

**Uncertain writes are settled first (0.22.0, CC-592).** After the checks above and before the first read, the command settles every unsettled write of this computer's write record, by reading Notion, as `sync publish` does (§5.14.16, "Settled by reading"), and records what it proves in the brain as `sync publish` records it (the notes' `notion_published`, `notion` for a create found, and the pull record's `published_at`); the skill commits, as after a publication. So a write the last run sent and never heard back from is the brain's baseline when Notion holds it, and the plan doesn't take it for your edit. A write left unsettled (less than 10 minutes old, or not read) changes nothing here: its note's next publication refuses it (`UNSETTLED`). The reply gains `settled`, as `sync publish`'s, and its human output a line for each write settled `edited`, `unclear`, `gone` or `duplicate`, or left. **Under the publish lock** (§5.14.16, "One publish at a time"): when the write record holds an unsettled write, the command settles while holding `_runs/publish.lock`, taken before the first settling read and released once what it proves is recorded, before the pull's own reads; the records lock is taken inside it only to move `published_at`, never the other way round. A lock that is held → `WRITE_CONFLICT`, `details` `{ "record": "_runs/publish.lock" }`, at once: the pull settles nothing, records nothing and reads nothing. With nothing to settle, the pull takes no lock. A `401` while settling stops the command with `NOTION_TOKEN_REFUSED` and reads nothing. Settling never makes the read fail: a write left is named, and the read goes on.

**The reply.** `sync snapshot`'s `data` (§5.14.10), with:

```json
"replies": "/tmp/run/notion",
"notion": { "calls": 41, "retries": 1, "waited_ms": 2000, "ms": 15230,
            "queries": [ { "database": "areas", "query": null, "pages": 1, "results": 5 },
                         { "database": "inbox", "query": "ids", "pages": 2, "results": 112 } ] }
```

`calls` counts the answers Notion gave, `retries` the calls sent again, `waited_ms` the time spent waiting out a `429` or before a retry, `ms` the read's time from the first call to the last answer. Human: `<rows> rows read from Notion in <s> s and written to <output>; <n> example rows left out`.

**The token** is read only by `notionAccess`, held in memory for this command's calls, and is in no reply file, `tracked.json`, snapshot, pull record, log, output or error. A reply file holds what Notion returned and nothing else.

**With the test API** (`UB_TEST_NOTION_API`, §5.57.4) every call goes to that address, which authenticates it: in the end-to-end run that is the guard's local server ([eval/guard](../../eval/guard/README.md)), which holds the test space's existing token and lets only calls inside the test space through.

**Tests** run on a stand-in Notion (a local HTTP server through `UB_TEST_NOTION_API`, and a stand-in store for the token's own cases), never the real Notion: a write left unknown by a publication is settled before the read and recorded, so the plan sees no edit of yours, and while a publish holds its lock the pull is refused `WRITE_CONFLICT` and settles nothing; a database of several pages of results is read whole, each row once; with a cut-off, each query that takes it carries the `last_edited_time` filter and the `asked` queries are made, while `goals`, `key_results` and a database with no entry are queried with no time; a `429` is waited out; a read cut halfway names its database and leaves the snapshot and the pull record as they were; the snapshot equals the one `sync snapshot` makes from the same replies saved as the skill saves them (a fixture); no token and a refused token each give their key and call nothing more; the token is in no output, file or record; macOS and Windows give the same outcome.
