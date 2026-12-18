Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.16 `brain sync publish`: the program writes Notion's properties (0.22.0, CC-646)

```text
brain sync publish (--render <render.json> [--tasks] | --tasks) [--json]
```

**Decisions:** [0169](../../decisions/0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md) (the program writes the property changes `sync render` gives, each after reading the page and with a read-back, and keeps a record that settles an interrupted save and can undo; page bodies, templates and every question stay with the agent); [0015](../../decisions/0015-notion-access-via-mcp.md) as amended by 0169; [0146](../../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) (a write whose end is unknown is read before it is sent again: "Settled by reading", CC-592); [0021](../../decisions/0021-notion-first-creation.md) (Brain ID links a page to its note); [0118](../../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) (tests on a stand-in, the end-to-end run through the guard with the test space's existing token); [0104](../../decisions/0104-product-design-principles.md) §7.

With the brain's Notion token in use (§5.57), the program writes the properties of a publication render (§5.14.4) itself: for each page it reads the page, writes only the fields the render names whose value in Notion is still the one the plan was made from, reads the page back, and records the pages it wrote as `sync record` records them (§5.14.6). The agent no longer copies a payload into its connection. It writes no page body, no section, no template and moves nothing to the trash: those wait for the agent, which writes them in a session (below). With no token, the skill takes today's path: the agent writes each item through its own connection, then `sync record`.

**Before anything is called.** Nothing is written, in Notion or the brain, when any of these fails.
1. **The token.** `notionAccess` (§5.57.4) is asked once. On `agent`, `NOTION_TOKEN_NOT_IN_USE` (exit 3), `details` `{ "reason" }`, as `sync pull` (§5.14.15): the skill takes today's path, saying `says` unless the reason is `not-set`.
2. **The render.** `--render` is the saved `data` of one `sync render` for a publication (`--changed --plan`, `--ids --plan`, `--pending` or `--first`). A preview (`"preview": true`), or a file that isn't a render's `data` (`rendered_at`, `snapshot`, `preview`, `items`, each item with `id`, `database`, `database_id`, `page_id`, `action`, `properties`, `published`) → `INPUT_INVALID`.
3. **Its pull.** The render's pull must still be the one in force, as for `sync render --pending` (§5.14.4, "A chain is held to where it started"): its `snapshot` is the pull record's (`PULL_REQUIRED`, `OTHER_SNAPSHOT`), the record's `read_from` is within the pull limit (`TOO_OLD`), and a render with `snapshot` `null` (a first publication) is within the limit of its own `rendered_at` while the brain has no pull record (`NO_RECORD` when the record is unreadable). The skill then pulls again and renders.

**Which items it writes.** In the render's order, one item at a time:

| The item | What the program does |
|---|---|
| `update` | reads the page, then writes its fields as below |
| `update` with `body` or `sections` | writes its properties only, as `sync render` holds a body (`--plan`'s `WORDING_PENDING`): Refresh asked is left out with the body, and `@content` and `@git_body` aren't recorded. The body waits (`waiting: "body"`) |
| `create` with no `body`, `sections` or `template` | looks for its page by Brain ID first, then creates it (below) |
| `create` with a `body`, `sections` or `template` | nothing; the whole item waits (`waiting: "page"`): the page is made with its body or its template in one go, by the agent |
| `trash` | nothing; it waits (`waiting: "trash"`): moving a page to the trash is asked in the session (§5.14.4, `--unpublish-drafts`) |
| any item whose `properties` hold nothing but Last Synced, or nothing | nothing; it waits for its `pending_relations` (`waiting: "relations"`) |

**A field the brain may write.** For each property of an `update`, the page's value now is read from `GET /pages/<page_id>` and compared with the value the plan was made from, by the **ownership comparison**: `sync plan`'s (§5.14.2: `Lifecycle` in any case, the renamed options of §5.14.4 as their new names, a list as a set, a page id with or without dashes, empty text as no value), with dates held strictly (below). For every property `sync render` sends, the plan found Notion holding the brain's baseline S (`notion_published`): a property Notion held otherwise is held back by the plan, until you answer or until the brain took your value in (§5.14.4, "What the plan holds back"), and a row the incremental pull didn't read was unchanged since the cut-off (§5.14). So:

| Notion now holds | Then |
|---|---|
| S, when S has the property | written |
| anything, when S has no such key, and the page's `last_edited_time` is earlier than the pull's `read_from`, at a whole minute | written: nobody edited the page since the plan was made from it |
| anything else | kept: `CHANGED_IN_NOTION` when S has the property (your edit since the pull), `NO_BASELINE` when it hasn't |

- **Dates, held strictly.** A date's `start` and `end` are each compared on their own. A date with no time (`2026-03-01`) matches only the same date with no time, so a time you added to it in Notion is your edit. A date with a time matches one with a time only when both carry an explicit offset (`Z` or `±hh:mm`) and they name the same instant. With an offset missing on either side, the two must be the same text: a time with no offset is never read in this computer's zone. Notion's `time_zone` must be the same on both sides, none counting as none.
- **What the comparison doesn't see** (as in `sync plan`, whose baseline holds neither): the formatting of rich text (bold, a link, a colour), since text is compared as its plain text, and the order of a multi-select's options. An edit of yours that only reformats text, or only reorders tags, is not seen, and the brain's value replaces it. An empty list and no value (`[]` and `null`) count as different, so such a field is kept and named, never overwritten (the safe side).
- **Modes.** A property with `"mode": "if_empty"` is written only when Notion holds no value (`null`, empty text or an empty list); otherwise it is kept, `NOT_EMPTY`, your value standing, as on today's path. A property with `"mode": "add"` writes Notion's list with the render's pages added, keeping yours. Neither compares with S.
- **Last Synced** is the brain's own and never compared: it is written with the item's other fields, and alone never.
- **What Notion can't give is never written** (three states kept apart): a property the page doesn't have, because its data source has no property of that name, is kept `ABSENT`; one whose value can't be read whole (a relation with `has_more`, or a type the brain doesn't read) is kept `UNREADABLE`; one whose type in the data source isn't the one the render gives (a `select` may be written to a `status`) is kept `OTHER_TYPE`. An item none of whose fields is written sends nothing and is `kept`. **An update whose every field to write Notion already holds** (Last Synced aside, by the read-back's comparison: a write a later read settled as `written`, CC-592) sends nothing: it is `written`, `how` `held`, and recorded as written, from the read just made, so a write proven once is never sent a second time.
- A kept field is left out of what is recorded, so S keeps its earlier value and the next pull finds your edit (N ≠ S) and asks about it (`BOTH_CHANGED`, §5.14.2). `NOT_EMPTY` is recorded as rendered, as on today's path, so the brain doesn't send it again.

**A page that can't be read first** is not written: `GET /pages/<page_id>` answered `404`, or a page in the trash (`in_trash`), → `failed`, `GONE`; any other answer that isn't `2xx`, or none after the reads' retries, → `failed`, `NOT_READ`.

**A create** first queries the item's data source for `Brain ID` equal to the item's id, so a create sent twice makes one page. A reply that isn't `2xx`, or a page of results that isn't the last (`has_more: true`), is never taken for no page: the item is `failed`, `NOT_READ`, and nothing is sent (CC-592):
- **no page** → `POST /pages` under the data source, with the item's properties (each property the data source has; an absent one is kept `ABSENT`), then read back;
- **one page whose fields hold what the item sends** (Last Synced aside) → `found`: no create is sent, the page is recorded as the note's (`written`, `how: "found"`), and the write record gets a `found` line;
- **one page that holds something else** → `failed`, `FOUND`: nothing is sent and nothing recorded; the next pull's plan links that page to the note by its Brain ID (0021) and compares it;
- **two pages or more** → `failed`, `DUPLICATE_PAGES`, nothing sent.

**The write record** (`_runs/notion-writes.jsonl`, this computer's, gitignored with `_runs/`) holds one JSON line per event, appended and flushed before the next step:

```json
{"v":1,"write":"w-0f3c…","event":"sending","at":"2026-12-10T09:01:00Z","note":"per-3h8w2n6c","database":"people","page_id":"6a7b…","action":"update","rendered_at":"2026-12-10T09:00:00Z","snapshot":"sha256:…","fields":{"Summary":{"before":"Product lead at Acme.","sent":"Product manager at Acme."},"Last Synced":{"before":null,"sent":{"start":"2026-12-10T09:00:00Z","end":null}}}}
{"v":1,"write":"w-0f3c…","event":"written","at":"2026-12-10T09:01:01Z","page_id":"6a7b…","status":200,"fields":{"Summary":{"after":"Product manager at Acme."},"Last Synced":{"after":{"start":"2026-12-10T09:00:00Z","end":null}}}}
```

- **`sending`** is written before the call is sent, with each field's value **before** (as Notion held it when read just before, in the snapshot's form, §5.14.1) and the value **sent**, the item's `database_id`, and `published`: what the item would record once written (the render item's `published`, less what `sync publish` leaves out of it, below). A create's `page_id` is `null` and its fields have no `before`: the page didn't exist. So a write whose end is unknown can be settled by reading the page (below), and a written one undone from `before` (CC-541).
- **Its end**, one line: `written` (answered `2xx` and read back as sent: `after`), `differs` (answered `2xx`, read back otherwise: `after` holds what Notion has), `refused` (answered with a `4xx` other than `409`: `status` and Notion's `code`; Notion applies no part of a refused write), `unknown` (no answer, a `5xx`, a `409` (`conflict_error`, a transaction Notion couldn't finish, which may have applied in part), or answered `2xx` and the read-back got no answer: `status` the write's answer or `null`), or `found` (a create's lookup found its page, no `sending` before it), or `settled` (a write whose end was unknown, read back by a later command: below).
- `write` is a new id for each write sent. `at` is the command's clock. No line holds the token, a header, or a page body.
- **An unsettled write** is one whose last line is `sending` (the command stopped while it was out) or `unknown`. It is never sent again blind and never recorded as done without a read: it is settled by reading Notion first (below). While a note still has one after that, the program sends nothing for that note: the item is `failed`, `UNSETTLED`, naming the write.

**Settled by reading (0.22.0, CC-592; [0146](../../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) §3, [docs/staged-publication.md](../../docs/staged-publication.md) §3.4).** The write record keeps what was **tried** (`sending`) apart from what is **confirmed** (`written`, `found`, or `settled` with fields read as sent). Before anything is sent, `sync publish` settles every unsettled write of the record, in the order of its `sending` lines, and so does `sync pull` before it reads (§5.14.15), so the plan compares against what is proven. A scheduled run and a session go through the same commands and the same steps (0146 §4).

- **Left for now:** a write whose last line is `sending` and less than 10 minutes old (by `at` and the command's clock) may still be out in another command on this computer (connected-workflows §10.2); it is left unsettled, and its note's item is `UNSETTLED`. An `unknown` line is settled at once: the command that wrote it is done with it.
- **An update, or a create whose page is known** (an `unknown` with `NOT_READ_BACK` names it): `GET /pages/<page_id>`, as a read (sent again as `sync pull`'s are). Each field of the `sending` line is read as Notion holds it now (`readValue`, as the read before a write) and placed, by the ownership comparison:
  - **`sent`**: it holds the value sent (with the read-back's looser rule for dates, since this is Notion's own form). A value sent that is also the value before counts as `sent`.
  - **`before`**: it holds the value it held before the write (strictly, as the read before a write compares). Notion didn't take this field.
  - **`other`**: it holds a third value. Someone changed it after the write: a person's edit.
  - **`absent`**: the page has no property of that name now. **`unreadable`**: its value can't be read whole (a relation with `has_more`, or a type the brain doesn't read).

  Last Synced is placed like the others and never decides the outcome.
- **A create with no page** (`page_id` `null`): one query of its data source for `Brain ID` equal to the note's id, as the create's own lookup does. A reply that isn't `2xx`, or one with `has_more: true` (a page of results that isn't the last), is **not read**. No page → every field `before`: the create didn't happen. One page → that page is read as above, with `sent` or `other` for each field (it has no `before`). Two or more → outcome `duplicate`.
- **The outcome**, written as one `settled` line, `{ "write", "event": "settled", "page_id", "outcome", "fields": { "<name>": { "now", "is" } } }`:

| What the read found | `outcome` | Then |
|---|---|---|
| every field `sent` | `written` | recorded in the brain as a written item is (below) |
| every field `before` (a create: no page) | `not-written` | nothing recorded: the next publication sends it again, if the brain still wants it (a create looks for its Brain ID first, as always) |
| some fields `sent`, the rest `before` (a `409` applied in part) | `part-written` | the `sent` fields recorded; the rest are sent again by the next publication |
| any field `other` | `edited` | the `sent` fields recorded; each `other` field is **kept and named**, never overwritten: S keeps its earlier value, so the next pull finds your edit and asks about it (`BOTH_CHANGED`, §5.14.2) |
| any field `absent` or `unreadable`, and none `other` | `unclear` | the `sent` fields recorded; the others are named with what they are, and nothing is sent for them until a pull reads them |
| the page is gone (`404`, or in the trash) | `gone` | nothing recorded: the pull's rules for a page in the trash take over (you deleted it, so it isn't made again) |
| a create found two pages or more | `duplicate` | nothing recorded, named; the create's own lookup refuses it (`DUPLICATE_PAGES`) |

  A page or a query that **can't be read** (no answer, or an answer that isn't `2xx` after the reads' retries, or a page of results that isn't the last) writes no line: the write stays unsettled, the item is `UNSETTLED`, and the next command tries again. Unknown, unreadable and absent are never taken for one another, nor for an empty value.
- **Recorded in the brain** through `sync record`'s steps (§5.14.6), with the other records of the command: `id` the note, `notion` the page (a create's found page), `synced_at` the command's clock, and `published` the `sending` line's `published` restricted to the fields read as `sent` (and to the keys that aren't fields, such as `Brain ID` on a create that is `written`), so nothing is recorded that wasn't read back. A `written` create links the note to its page; a create that is `edited` is not linked here, and the next pull's plan links it by its Brain ID (0021) and compares it.
- **The reply** gains `settled`: one entry per write read, `{ "write", "id", "database", "page_id", "outcome", "fields": { "sent": […], "before": […], "other": […], "absent": […], "unreadable": […] } }` (only the non-empty lists), and `{ "write", "id", "result": "left", "reason": "RECENT" | "NOT_READ" }` for one left unsettled. Its human output names each `edited`, `unclear`, `gone` and `duplicate` write, and each field `other`, by its note's id. A write left unsettled is named too.
- **A `401`** while settling stops the command with `NOTION_TOKEN_REFUSED`, as for a write; the settled writes before it are recorded first.
- **Exit 1** when a write is left unsettled or settled `edited`, `unclear` or `duplicate`, as for an item `unknown` or `failed`.

**Your tasks (`--tasks`, 0.22.0, CC-649).** With `--tasks` the program also creates the tasks kept in the send list (§5.14.17), after the render's items, so a task's links to pages just published are there: under the send list's lock, it settles every task create of the write record that is still open, by the query of §5.14.17, then sends each `ready` entry as §5.14.17 says (rendered again, waiting for its pending relations, noted `sending` first, recorded in its note). A task create is sent once, as any write: it is never sent again here when its end is unknown. `--tasks` alone needs no render and no pull: a task compares with no baseline. The reply gains `tasks`: `{ "settled": [ { "key", "write", "outcome", "page_id"? } ], "items": [ { "key", "note", "result": "written" | "waiting" | "unknown" | "refused" | "dropped" | "unsure" | "left", "page_id"?, "write"?, "waiting"?, "code"? } ] }`, and its human output one line for each task that isn't `written`, by its note's id. An `unsure` task makes nothing in any run; a scheduled run names it and leaves it for your next session, which asks (§5.14.17, `--answer`). Exit 1 as §5.14.17 says.

**Within Notion's limit.** One call at a time, each begun at least 334 ms after the one before, as `sync pull`. The reads (`GET /databases`, `GET /data_sources`, the Brain ID query, `GET /pages`) are sent again as `sync pull`'s are (a `429` waited out; a `5xx` or no answer after 1, 2, 4, 8 and 16 seconds). **A write is sent once:** a `429` is waited out and the same write sent again, since Notion refused it whole; a `5xx`, a `409`, no answer, or a read-back with no answer makes it `unknown`, and it is never sent again here. A `401` stops the command with `NOTION_TOKEN_REFUSED` (§5.57.4) before any other call; the pages written before it are recorded first.

**The read-back** is `GET /pages/<page_id>` after the write's `2xx`. Each field written is compared with the value sent, by the ownership comparison with one looser rule for dates, since Notion answers in its own form: a date with a time that the brain sent without an offset is read as UTC (never in this computer's zone), so `2026-12-10T09:00:00Z` sent and `2026-12-10T09:00:00.000+00:00` read back are the same value. A date with no time still matches only a date with no time. All the same → `written`. Otherwise → `differs`, naming the fields, and the item isn't recorded, so its S stays as it was and the next pull asks about what Notion holds.

**Recorded in the brain.** Once every item is done, or the command stops, every item `written` (or `found`) is recorded through `sync record`'s steps (§5.14.6), in one record: `id`, `notion` the page (a create's new one), `synced_at` the command's clock, and `published` the item's, less the fields kept (other than `NOT_EMPTY`) and, when the body waits, less `@content` and `@git_body`. The pull record's `published_at` moves as `sync record` moves it. Nothing else in the brain changes; the skill commits.

**Page bodies stay with the agent (0169).** Every item that waits is listed with what waits. In a session the agent writes them: it renders again (`sync render --changed --plan`, then `--pending` while relations wait), and the new render's items are the bodies, the pages to make with a body or a template, and the trash, which it writes through its own connection and records with `sync record`, as today. An unattended run writes no body: it says how many pages wait for the next session, which writes them. A render whose items wait for relations is followed by `sync render --pending` on the same `data`, then `sync publish` on that render.

**The reply.**

```json
{ "rendered_at": "2026-12-10T09:00:00Z", "snapshot": "sha256:…",
  "items": [
    { "id": "per-3h8w2n6c", "database": "people", "page_id": "6a7b…", "action": "update", "result": "written", "fields": ["Summary", "Last Synced"], "kept": [{ "property": "Role", "reason": "CHANGED_IN_NOTION" }] },
    { "id": "per-9k2m4x7q", "database": "people", "page_id": "5c4d…", "action": "create", "result": "written", "how": "created", "fields": ["Name", "Summary", "Lifecycle", "Brain ID", "Last Synced"], "kept": [] },
    { "id": "prj-9x4t1b7e", "database": "projects", "page_id": "1a2b…", "action": "update", "result": "written", "fields": ["Summary", "Last Synced"], "kept": [], "waiting": "body" },
    { "id": "ref-4k8m2n6p", "database": "documents", "page_id": null, "action": "create", "result": "waiting", "waiting": "page" },
    { "id": "org-6d1f9z3k", "database": "orgs", "page_id": "7e8f…", "action": "update", "result": "unknown", "reason": "NO_ANSWER", "write": "w-…" }
  ],
  "summary": { "written": 2, "kept": 0, "waiting": 2, "differs": 0, "unknown": 1, "failed": 0 },
  "records": [ { "id": "per-3h8w2n6c", "result": "recorded", "changed": ["knowledge/people/maria-lopez.md"] } ],
  "notion": { "calls": 14, "retries": 0, "waited_ms": 0, "ms": 5210 } }
```

- `result`: `written` (`how` `updated`, `created`, `found` or `held`), `kept` (nothing sent: each field in `kept`), `waiting` (nothing sent: `waiting` says what waits), `differs` (`fields` the ones read back otherwise), `unknown` (`reason` `NO_ANSWER`, `SERVER_ERROR`, `CONFLICT` (a `409`) or `NOT_READ_BACK`, with `write`), or `failed` (nothing written: `reason` `REFUSED` with `status` and `code`, `GONE`, `NOT_READ`, `FOUND`, `DUPLICATE_PAGES` or `UNSETTLED` with `write`).
- `waiting` is also set on a `written` update whose body waits (`body`).
- `kept[].reason`: `CHANGED_IN_NOTION`, `NO_BASELINE`, `NOT_EMPTY`, `ABSENT`, `UNREADABLE`, `OTHER_TYPE`.
- `records` is `sync record`'s `records` (§5.14.6); `notion` counts as `sync pull`'s do.
- **Exit 1** when an item is `differs`, `unknown` or `failed`, or a record failed; the other items are written and recorded all the same. Human: `<n> pages written to Notion, <k> fields of yours kept, <w> pages wait for the agent; <u> writes not confirmed`, followed by one line for each field kept as your edit, each unknown or failed item and each item that waits, by its note's id.

**The token** is read only by `notionAccess`, held in memory for this command's calls, and is in no output, error, write record, run log or brain file.

**With the test API** (`UB_TEST_NOTION_API`, §5.57.4) every call goes to that address, which authenticates it: in the end-to-end run, the guard's local server (eval/guard), with the test space's existing token.

**Tests** run on a stand-in Notion (a local HTTP server through `UB_TEST_NOTION_API`, and a stand-in store for the token's own cases), never the real Notion: the planned fields and no others are written, compared field by field with the render; a field edited in Notion after the pull is kept, named and not recorded; a create sent twice makes one page; a write with no answer, one answered `5xx` and one answered `409` are `unknown` in the record and in the reply, never recorded as done without a read and never sent again blind; a second command settles each by reading it: a lost acknowledgement that Notion applied is recorded with no second write, a write Notion didn't take is sent again, a `409` applied in part records only what it applied, a person's edit in between is kept and named, a lookup whose page of results isn't the last makes nothing, and a `sending` less than 10 minutes old is left; each the same in a scheduled run (`UB_RUN_JOB` set) and in a session; each write's former value is in the record before it is sent; an item with a body writes no body and names what waits; `if_empty` and `add` keep what you set; an absent, an unreadable and a wrongly typed property are kept apart; a refused token and no token each give their key and write nothing; a date-only baseline against a date with a time in Notion is kept and named, a time with no offset is never read in the computer's zone, and the read-back takes Notion's own form of a date; the token is in no output or file; macOS and Windows give the same outcome.
