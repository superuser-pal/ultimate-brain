Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.18 `brain sync closed`, `closed-question` and `closed-record`: what a finished task taught you (0.23.0, CC-624)

```text
brain sync closed [--input <file|dir> …] [--json]
brain sync closed-question --plan <file> --input <file|-> [--from <n>] [--json]
brain sync closed-record --plan <file> --input <file|-> [--json]
brain sync closed-record --input <file|-> [--json]
```

The deterministic half of capture-and-review §18 (decision [0165](../../decisions/0165-what-a-finished-task-taught-you-is-offered-at-catch-up.md)): which closed tasks to read, the texts on their pages, the one question, and the bookmark and offers. The agent reads Notion through the MCP, judges what is worth keeping and talks with the user. `sync closed` and `sync closed-question` write nothing. All three need the Tasks module (`MODULE_OFF`).

**The file.** `_assistant/closed-tasks.json`, in the brain's Git (not under `_runs/`), so another computer goes on from the same bookmark:

```json
{ "version": 1,
  "bookmark": { "at": "2026-12-20T09:00:00Z", "passed": [] },
  "offers": [
    { "page_id": "…", "seen": "2026-12-21T10:04:00Z", "answer": "declined", "at": "2026-12-21T10:30:12Z" },
    { "page_id": "…", "seen": "2026-12-21T10:06:00Z", "answer": "taken", "at": "2026-12-21T10:31:40Z", "source": "src-4k7m2q9x" } ] }
```

- `bookmark.at`: a whole minute (Notion gives a page's last edit to the minute). Every closed task last edited before it was dealt with, or closed before the start. `bookmark.passed`: the pages last edited in that very minute that were dealt with already, so a run that stops in the middle of a minute's tasks (two hundred closed at once) goes on after them; it is empty whenever the bookmark moves to a new minute. It is part of the bookmark, not a list of tasks.
- `offers`: one entry per task offered, sorted by `page_id`: `seen` the task's last edit when it was offered, `answer` `waiting` (later, or not shown yet), `accepted` (a yes, not yet taken in), `taken` (with `source`, the `task` source it became), `declined` or `skipped` (a "why?" not answered), and `at` when the answer was recorded. A task passed over has no entry.
- Missing: the first look. Damaged, of another version, or failing this shape: `CLOSED_TASKS_UNREADABLE` from every command, and nothing is written (`brain lint` doesn't read it).

**What is closed.** The mapped `notion.tasks.properties.status` is `Done`, or `notion.tasks.wont_do_status` (default `Won't Do`), compared case-insensitively after trimming: `state` `done` or `wont_do`. With no status mapped, `sync closed` answers `query: null`, `reason: "NOT_MAPPED"` and reads nothing.

##### `brain sync closed`

**Without `--input`** it gives the query to make. It reads `brain.json` and the file, and nothing in Notion.

```json
{ "data": {
    "as_of": "2026-12-22T09:30:00Z",
    "start": false,
    "bookmark": { "at": "2026-12-20T09:00:00Z", "passed": [] },
    "query": {
      "filter": { "and": [
        { "or": [ { "property": "Status", "status": { "equals": "Done" } }, { "property": "Status", "status": { "equals": "Won't Do" } } ] },
        { "timestamp": "last_edited_time", "last_edited_time": { "on_or_after": "2026-12-20T09:00:00Z" } } ] },
      "sorts": [ { "timestamp": "last_edited_time", "direction": "ascending" } ],
      "page_size": 100 },
    "by_id": ["…"],
    "bookmark_after": null
} }
```

- `query` is the Tasks data source's query, as it is sent: the status filter takes `status` with `status_type` `status`, else `select`. The skill follows `next_cursor` to the end and saves each reply. It is the only Notion read that finds closed tasks: no snapshot or plan of a pull reads them (sync-snapshot.md, sync-plan.md).
- `by_id`: the offers `waiting` or `accepted`, whose pages the skill reads by id (`API-retrieve-a-page`), since the bookmark has moved past them.
- **The first look** (no file): `start: true`, `bookmark: null`, `query: null`, `by_id: []`, an empty `read` (with `left`, `left_out`, `reopened` and `gone` empty, as below) and `bookmark_after` `{ "at": <now, to the minute>, "passed": [] }`. Nothing is read: the skill records it at once with `sync closed-record` and no answers. That minute is **the start** (capture-and-review §18.3).

**With `--input`**, repeated, each a file or a directory (its `.json` files, in name order), it gives the pages to read:
- **the query's replies** (`"object": "list"` of pages): at least one, and one with `has_more` false, else `INPUT_INVALID` (`INCOMPLETE_READ: …`), as `sync snapshot` says;
- **each `by_id` page** (`"object": "page"`), or its id in a file `{ "gone": ["<page id>"] }` when the read answered 404 or the page is in the trash. A `by_id` page given neither way → `INPUT_INVALID`;
- **the block reads** of the pages it gave to read, each saved as `blocks.<page or block id>.<n>.json` (`API-get-block-children` of that id, page `n` from 1): the children of a block with `has_children` are read and saved too. A block with `has_children` whose children aren't given → `INPUT_INVALID`.

A page whose parent isn't the mapped tasks database → `INPUT_INVALID`.

```json
{ "data": {
    "as_of": "2026-12-22T09:31:00Z", "start": false,
    "bookmark": { "at": "2026-12-20T09:00:00Z", "passed": [] },
    "read": [
      { "page_id": "…", "title": "Call the hosting company", "state": "done", "status": "Done",
        "last_edited": "2026-12-21T10:06:00Z", "projects": ["prj-9x4t1b7e"], "area": "area-2m7c4h8n", "agent": false, "offer": null,
        "text": { "yours": "They need 5 days' notice before go-live.\n", "agents": "", "unconverted": 0 } } ],
    "left": 0,
    "left_out": { "factory": 1, "tracked_question": 1, "document_asked": 1, "offered": 0 },
    "reopened": [], "gone": [],
    "bookmark_after": { "at": "2026-12-21T10:06:00Z", "passed": ["…"] }
} }
```

How the pages are chosen, in this order:
1. **Before the bookmark:** a task last edited before `bookmark.at`, or in that minute and in `passed`, is not read. That is how a task closed before the start is left out (capture-and-review §18.3: Notion gives no closing date).
2. **Not closed:** a page whose status isn't Done or Won't Do is not read. When it is an offer's page, `waiting` or `accepted`, its id is in `reopened`, and `sync closed-record` removes the offer. A `gone` page's offer is removed the same way.
3. **Left out,** counted in `left_out` and dealt with (capture-and-review §18.6): `factory`, with Factories on and the mapped Factory not empty; `tracked_question`, a page that an open question's `task` names; `document_asked`, the mapped Document asked ticked; and `offered`, a page with an offer `declined`, `skipped` or `taken` whose `seen` is its last edit (a later edit makes it new again).
4. **Read,** at most **50** pages a run: first each `accepted` offer (`offer: "accepted"`: taken in without asking again), then each `waiting` one (`offer: "waiting"`), then the rest, oldest edit first (then by page id). `left` counts the pages not read this run.

Each item: `title` (the mapped title), `state`, `status` as read, `last_edited`, `projects` and `area` the task's Project and Area mapped to notes by their `notion` (a page the brain doesn't know is left out; `area` the first), `agent` true when the mapped Agent is `Brain` (spec/assistant.md §15), `offer`, and `text` once its blocks are given:
- `yours`, `agents`: the two texts of capture-and-review §18.5, each block converted by sync-accepted-wording.md's "Blocks to Markdown" and laid out as page-body-markdown.md says, `""` when empty. An empty block, and a heading with no text under it before the next heading of its level or higher, are in neither. A block whose `created_by.type` is `bot`, and a paragraph whose text starts `Done by the brain, `, go to `agents`, with their children; every other block goes to `yours`.
- `unconverted`: how many blocks the conversion doesn't name (an image, a table, an embed): left out of both texts and counted, never guessed.

`bookmark_after` is the bookmark once every page read is answered or passed over: the minute of the first closed task after the bookmark that is not dealt with (not read and not left out), with `passed` the dealt-with pages of that minute (and the old `passed` when it is the same minute); when every one is dealt with, the minute of `as_of`, with `passed` empty. It never goes back. Offers read by id don't move it.

Exit 0. Errors: `MODULE_OFF`, `INPUT_UNREADABLE`, `INPUT_INVALID`, `CLOSED_TASKS_UNREADABLE`, `BRAIN_CONFIG_INVALID`.

##### `brain sync closed-question`

`--plan` is `sync closed`'s reply (the `--json` envelope or its `data`) with the texts. `--input` is the agent's judgement, one entry for each item of `read` whose `offer` isn't `accepted` (`INPUT_INVALID` for one missing, twice, or not in the plan):

```json
{ "items": [
    { "page_id": "…", "keep": "They need 5 days' notice before go-live" },
    { "page_id": "…", "keep": "Ready in staging, the FAQ answers the five questions", "by": "agent" },
    { "page_id": "…", "why": true },
    { "page_id": "…", "nothing": "tracking" } ] }
```

- `keep`: one line, not empty, of what it would keep; with `"by": "agent"` when it is an agent's text (an item with `agent` true is the agent's anyway).
- `why`: only on a `wont_do` item with a project (`INPUT_INVALID` otherwise): the question asks for the reason.
- `nothing`: `empty` (only a title or headings), `tracking` (progress on the work), `known` (the brain holds it) or `no_reason` (a Won't Do with no reason and no project). It is passed over.

The question holds the `keep` and `why` items: the Won't Do ones first (`keep`, then `why`), then the Done ones, each group in the plan's order. `--from <n>` (default 1) starts at the `n`th; it shows 10 from there, lettered `a)` on. Its text is capture-and-review §18.3's:

```json
{ "data": {
    "text": "3 tasks you closed have something to keep:\n  a) Build a phone app (Won't Do): \"Too expensive for this year\" → a decision on Website refresh\n  b) Compare newsletter tools (Won't Do): no reason given. Why?\n  c) Call the hosting company (Done): \"They need 5 days' notice before go-live\"\n  Take in all, all except …, or none?\n",
    "shown": [ { "letter": "a", "page_id": "…" }, { "letter": "b", "page_id": "…" }, { "letter": "c", "page_id": "…" } ],
    "waiting": [], "passed": ["…"], "total": 3
} }
```

- The first line counts every task to offer (`total`): `1 task you closed has something to keep:`. A Won't Do `keep` ends `→ a decision on <the first project's title>`, or its Area's, or `→ a decision` with neither. An agent's line reads `(Done, by an agent)`. With more after the ten shown, the line before the last is `  <k> more wait: say "more" to see them.`
- `waiting`: the items to offer after the ten shown (a "more" shows them); `passed`: the `nothing` items. No item to offer: `text` is `""`.

Exit 0. Errors: `MODULE_OFF`, `INPUT_UNREADABLE`, `INPUT_INVALID`.

##### `brain sync closed-record`

**With `--plan`** (`sync closed`'s reply, as above) it records the run's answers and moves the bookmark. The input holds one answer for every item of the plan's `read`, and nothing else (`INPUT_INVALID`):

```json
{ "answers": [ { "page_id": "…", "answer": "passed" }, { "page_id": "…", "answer": "accepted" }, { "page_id": "…", "answer": "waiting" } ] }
```

- `answer`: `passed` (nothing to keep), `waiting` (later, or not shown), `accepted`, `declined` or `skipped`. An item with `offer: "accepted"` takes only `accepted` (still to take in) or `passed` (the page turned out empty).
- **The plan must be the newest:** its `bookmark` must be the file's (both `null` at the first look), else `PLAN_STALE`, and nothing is written. So a run that stopped and a run on another computer never record over each other.
- It writes each answer: `passed` removes the task's offer, if any; another sets it to `{ page_id, seen: <the item's last_edited>, answer, at: now }`. It removes the offers of `reopened` and `gone`, and sets `bookmark` to the plan's `bookmark_after`. At the first look the input is `{ "answers": [] }`.

**Without `--plan`** it records what a yes became: `{ "taken": [ { "page_id": "…", "source": "src-…" } ] }`. Each page's offer must be `accepted`, and its source a `task` source keyed `notion:<page id>` (`UNKNOWN_ID` otherwise). The offer becomes `taken`, with `source`. The bookmark doesn't move.

The file is written atomically (creating `_assistant/`), offers sorted by `page_id`, and committed with the run. It logs `closed-tasks - answers=<n> taken=<n> bookmark=<at>`.

```json
{ "data": { "path": "_assistant/closed-tasks.json", "bookmark": { "at": "2026-12-21T10:06:00Z", "passed": [] },
            "offers": { "waiting": 0, "accepted": 1, "taken": 3, "declined": 2, "skipped": 0 }, "removed": 1 } }
```

`removed` counts the offers removed by this record. It is refused while a job runs (`NOT_IN_A_JOB`, §4.2): an answer is the user's.

Exit 0. Errors: `MODULE_OFF`, `INPUT_UNREADABLE`, `INPUT_INVALID`, `UNKNOWN_ID`, `PLAN_STALE`, `CLOSED_TASKS_UNREADABLE`, `NOT_IN_A_JOB`.

**In a Spanish brain** (0.24.0, [language.md](../language.md)) the question, the output and the errors a person meets are Spanish. What a task says, the texts to keep and the status names are shown as they are. The values of `answer`, `state` and `reason` are English in every brain.

**In a Spanish space** (`notion.language`, [notion-manifest.md](../notion-manifest.md) §7) the query asks for the space's `Completado`, and for `Descartada` when `wont_do_status` is absent; a `wont_do_status` you set is asked for as you wrote it. The pages are turned into English as they are read, so their `state` and `agent` are the ones an English space gives, and `status` keeps the name the task shows. In every space the line that the brain leaves on a task's page is read in either language: `Done by the brain, ` or `Completado por el cerebro, `.
