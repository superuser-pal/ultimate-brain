Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.17 `brain sync sends`: your tasks kept until each is in Notion (0.22.0, CC-649)

```text
brain sync sends [--json]
brain sync sends --start [--json]
brain sync sends --end <key> --write <w-id> (--page <page id> | --refused | --unknown) [--json]
brain sync sends --settle <key> --rows <file|-> [--json]
brain sync sends --answer <key> (--yes <page id> | --no) [--json]
brain sync sends --drop <key> [--json]
```

**Decisions:** [0146](../../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) §2 (a task the brain can't place is asked in the next session, and nothing is made until the answer), §3 and §4 (sessions follow the same steps as a scheduled run); [0169](../../decisions/0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md) (with a token the program creates the tasks, `sync publish --tasks`, §5.14.16; with none the agent does, through this command); [docs/staged-publication.md](../../docs/staged-publication.md) §3.1 to §3.4, whose working names this section fixes.

Which to-dos become tasks is the agent's reading, held only in the session. So the tasks are the one send kept on this computer, from before their input's commit until each is in Notion: a run that stops, or that doesn't publish (`settings.publish: ask` in a run without you), leaves them for any later publication on this computer, which makes each one once (#624, #661).

**The send list** is `_runs/sends.json` (this computer's, gitignored with `_runs/`), written whole by a rename, so a reader sees the file before or after a change, never half of one:

```json
{ "version": 1,
  "sends": [
    { "key": "task/mtg-8c4n2p7w/1", "note": "mtg-8c4n2p7w", "form": "meeting", "asked": false,
      "item": { "title": "Send Ana the deck", "projects": ["prj-9x4t1b7e"] },
      "state": "ready", "write": null, "at": null, "kept": "2026-12-10T07:40:02Z" },
    { "key": "task/src-4m9q2x7c/2", "note": "src-4m9q2x7c", "form": "source", "asked": false,
      "item": { "title": "Book the venue", "item": "s1.i3" },
      "state": "unsure", "write": "w-0f3c…", "at": "2026-12-10T07:48:10Z",
      "candidates": [ { "page_id": "5d6e…", "title": "Venue booked?" } ] } ] }
```

- **`key`** is `task/<note id>/<n>`, `n` the item's place (from 1) in the `sync tasks --keep` input that kept it. It names the task, not an attempt: a key is in the list once.
- **`kept`** is when `sync tasks --keep` kept the entry.
- **`form`** is `meeting`, `source` or `question`: the form of `sync tasks` that renders it again (§5.14.5); `asked` is `--asked`. `item` is the input item as given, the only text in the file with `candidates[].title`.
- **`state`**: `ready` (kept, not sent), `sending` (sent, its end not proven: its write is in the write record, §5.14.16) or `unsure` (a row was found that may be it, and only you can tell). There is no "done": a task proven in Notion is recorded in its note and its entry removed, so on a good day the list is empty at the end of a run.
- **A missing file** is an empty list. A file that can't be read, or isn't this shape, is never taken for an empty one: every form of this command, `sync tasks --keep` and `sync publish --tasks` stop with `INPUT_UNREADABLE` naming it and change nothing.
- **One command at a time.** Every command that changes the list (`sync tasks --keep`, `sync publish --tasks`, and `sync sends` with `--start`, `--end`, `--settle`, `--answer` or `--drop`) holds `_runs/publish.lock`, the lock of `sync publish` (§5.14.16, "One publish at a time"), from before it reads the list to its end, so task creates, property writes and every settling are one at a time. One that finds it held stops with `WRITE_CONFLICT` at once, changing nothing. The publish lock is never taken while the records lock is held. `sync sends` with no option reads only and takes no lock.

**Kept** by `sync tasks --keep` (§5.14.5). An entry is sent only when its note is in the brain (its input was committed); until then it waits (`waiting: "note"`).

**A note never saved.** A run can stop between `--keep` and its input's commit, and the next ingest of that input may give its note another id, so the note an entry waits for may never come. An entry still `ready` whose note isn't in the brain **24 hours after `kept`** (or with no `kept`) is **orphaned**. It is never dropped on its own, because its `item` holds what you said and is the only copy: each publication names it (result `orphaned`, exit 1) and `sync sends` lists it (`orphaned: true`), every time, so it can't wait unseen. It ends when its note arrives (it is then sent as any other entry, since orphaned is only how a waiting entry is named), or when you drop it in a session with `--drop`. A wait under 24 hours is the ordinary one of a run between `--keep` and its commit.

**The write record.** Each task create is a write of the record of §5.14.16 (`_runs/notion-writes.jsonl`), on both paths, so `run-due`'s one retry and the two settlings see one record. Its `sending` line carries, beside the record's usual keys (`note` the task's note, `database` `tasks`, `database_id`, `page_id` `null`, `action` `create`, `fields` with each field's `sent` value), the entry's `key`, `title` (the mapped title property's name) and `backlink`: the backlink fields sent, by name, with their values (`Brain ID`, and the `meeting`, `meeting_url` or `source` relation the render gave). The settling of §5.14.16 leaves these lines alone: a task create is settled here, never by a Brain ID lookup, which its sibling tasks would answer.

**A task is sent** (`sync publish --tasks` with a token, or `--start` and `--end` by the agent) only from a `ready` entry, and only after every task create of the record that is still open is settled (below):
1. **Rendered again** from `item`, by its `form`, as `sync tasks` renders it today (§5.14.5), so an item you excluded meanwhile, a question answered or a follow-up already made is refused as it would be: the entry is **dropped**, named with the error's code and message, and removed. An entry whose note isn't in the brain is never dropped: it waits (`waiting: "note"`), as above.
2. **A render with `pending_relations`** (the meeting, a project, the Area, the person or the source not yet in Notion) is not sent: the entry stays `ready`, `waiting` names the relations, and a later publication, after those pages are published, sends it with its links.
3. **Noted** `sending` in the list and in the write record, with a new `write` id, before the create is sent.
4. **Its end.** A create answered with its page is `written`: the page is recorded in the note (below) and the entry removed. A create refused (a `4xx` other than `409`, which Notion applies no part of) is `refused` in the record, and the entry is `ready` again, named. Anything else (no answer, a `5xx`, a `409`, or a `2xx` with no page id) is `unknown` in the record and the entry stays `sending`: it is settled before anything is sent again.

**Recorded in the note**, through `sync record`'s steps (§5.14.6): a meeting's or a source's `tasks` gains the page; a source's `task_items` maps the item's `item` or `follow_up` to it; a question's `task` is set to it. Recording the same page twice changes nothing, so an entry proven twice is still one task.

**Settled by reading** ([docs/staged-publication.md](../../docs/staged-publication.md) §3.4, with the rules CC-649 fixed: the backlink settles, a title alone never does). A task has no id of its own in Notion, and its Brain ID is its note's, which its sibling tasks share. So a create whose end is unknown (its write's last line `sending` and no longer left for now under §5.14.16's "Left for now", or `unknown`) is settled by one query of Tasks for the rows **created from the minute of the send until 10 minutes after it**. That window is only a filter; what settles is the row's backlink and title:

| What the query finds, among its rows that no note or write of this brain already holds | Outcome (the record's `settled` line) | Then |
|---|---|---|
| one row with the same backlink and the same title | `written` | recorded in the note, as a create answered with its page; the entry removed |
| no row with the same backlink | `not-written`, under §5.14.16's rule for a create with no page ("once its `sending` is at least 10 minutes old"); before that, no line (`left`, `RECENT`) | the entry is `ready` again, and sent again by this or the next publication |
| a row with the same backlink and another title (a task you renamed), or more than one with the same title | `unsure` | the entry is `unsure` with its `candidates`; nothing is made for it until you answer (below) |
| a page of results that isn't the last and can't be read on, or a reply that isn't `2xx` | none: no line | the write stays unsettled, the entry `sending`, and the next command tries again |

- **The same backlink**: any backlink field the `sending` line names holds its value on the row (Brain ID's text equal; a relation holding the page, ids compared without dashes; the URL equal). A relation that can't be read whole (`has_more`) may hold it: such a row is never `written`, and it makes the task `unsure` rather than `not-written`.
- **The same title**: the row's title, as plain text and trimmed, equals the title sent.
- **No backlink.** When the `sending` line's `backlink` holds no value (the brain maps none of `brain_id`, `meeting`, `meeting_url` and `source` to a Tasks property, or the render gave none of them a value), no row can be told apart as this create, so "no row found" proves nothing either: such a create is never `written` or `not-written` by a query. It is `unsure`, its `candidates` the rows of its window that aren't held and have the title sent (none, when none has it), and the session asks: *"Did 'Book the venue' reach Notion?"*. `--yes` names a candidate; `--no` makes it again. A scheduled run reports it and makes nothing, as any `unsure` task. A write whose page Notion gave is still `written` (below).
- **A backlink you changed, or a row you trashed.** A row whose backlink you edited after a lost reply no longer has the same backlink, and a trashed row isn't in the query's results, so the create is `not-written` and made again once it is 10 minutes old: a second task. This duplicate is accepted: you changed or removed the only evidence that the row is the brain's, and a title alone never settles a create (next item).
- **A title alone never settles a create**: a row with the same title and no backlink is someone else's task, and the create is `not-written` when no row has the backlink.
- **Rows already held** are left out first: pages in any note's `tasks`, `task_items` or `task`, and pages a confirmed write of the record names. The writes being settled are taken in the order of their `sending` lines, each `written` one held before the next is judged, so two tasks of one meeting don't take each other's row.
- A write whose page Notion gave (an `unknown` line with `page_id`: the create was answered `2xx` and its read-back got no answer) was made: it is `written` with no query.

**`brain sync sends`** (no option) settles nothing and calls nothing. It lists the entries for the agent and for the session: `{ "sends": [ { "key", "note", "form", "state", "title", "write"?, "candidates"?, "look"?, "orphaned"? } ], "summary": { "ready", "sending", "unsure" } }`. `look` is set on a `sending` entry whose write may be settled now: `{ "database_id", "created_from", "created_to" }`, the window the agent queries on today's path. Human: one line per entry that isn't `ready`, and per orphaned one, by its note's id and title; `unsure` and orphaned ones with the question to ask.

**Today's path (no token): the agent sends and settles, and the program decides.**
- **`--start`** gives out up to 10 `ready` entries whose note is in the brain, each rendered again (steps 1 and 2 above), and notes each one it gives out `sending` (step 3) in the same command, so no create starts unnoted: `{ "started": [ { "key", "write", "database_id", "properties" } ], "waiting": [ { "key", "pending_relations"?, "orphaned"? } ], "dropped": [ { "key", "code", "message" } ] }`. It gives out nothing while a task write of the record is still open: it lists them, with their `look`, to settle first. The agent creates each through its own connection.
- **`--end <key> --write <w>`** reports one create's end: `--page` the page Notion gave (`written`, recorded in the note, the entry removed), `--refused` (Notion answered with an error that says nothing was saved: the entry is `ready` again) or `--unknown` (anything else: the entry stays `sending`). A write that isn't the entry's open one → `INPUT_INVALID`, and nothing changes.
- **`--settle <key> --rows <file>`** settles one `sending` entry from the rows the agent read with its `look`: `{ "complete": true, "rows": [ { "page_id", "created_time", "properties": { "<name>": <value> } } ] }`, each value in the snapshot's form (§5.14.1: text as a string, a relation as its page ids); a value the agent couldn't read whole is left out, and a backlink left out counts as one that may hold the page, as a relation with `has_more` does. `complete` says every page of the reply was read; without it, or with a row outside the window, nothing is settled (`INPUT_INVALID` for a row outside the window, `left` with `NOT_READ` for an incomplete reply). The program applies the table above, as it does with a token.

**`--answer <key>`** records your answer to the session's question, asked once per candidate: *"Is 'Venue booked?' the task I made from the Acme meeting?"*. `--yes <page id>` names the candidate that is it: it is recorded in the note and the entry removed. `--no` says none of them is: the entry is `ready` again, and the next publication makes the task (the window of that send is new, so the rows you said no to aren't in it). It calls nothing. A key that isn't `unsure`, a page that isn't one of its candidates, or one already recorded as another task (a note's, or another answer's) → `INPUT_INVALID`. The record gets an `answered` line (`{ "write", "event": "answered", "answer": "yes" | "no", "page_id" }`).

**`--drop <key>`** removes an orphaned entry (above) on your word, after the session has read you its title and its note's id: *"A task 'Book the venue', kept on 10 December for mtg-8c4n2p7w, was never saved with its meeting. Drop it?"*. It calls nothing and writes no record line. An entry that isn't `ready`, or whose note is in the brain → `INPUT_INVALID`, and nothing changes.

**An unattended run asks nothing.** `--answer` and `--drop` with `UB_RUN_JOB` set stop with `NOT_IN_A_JOB` and change nothing (§6.1). A scheduled run's publication reports each `unsure` task, by its note, makes nothing for it and leaves it for your next session, which asks.

**Exit 1** when a task is left unsettled, is `unsure`, `dropped` or `orphaned`, or a record failed; `--answer`, `--drop`, `--end` and `--settle` exit 0 when they recorded what they were given. Errors: `USAGE` (no or two forms, `--end` without one end, `--answer` without `--yes` or `--no`, `--drop` with another form), `MODULE_OFF` (Tasks off), `UNKNOWN_ID` (a key not in the list), `INPUT_INVALID`, `INPUT_UNREADABLE`, `WRITE_CONFLICT` (the publish lock held), `NOT_IN_A_JOB`.

**No token, no header and no page body** is in the list, the write record or any output. On the program's path every Notion call goes through `notionCall` (§5.57.4); `run-due` and the local server read neither the token nor this list's Notion calls.

**Tests** run on a stand-in Notion (a local HTTP server through `UB_TEST_NOTION_API`) and with rows given by hand on today's path, each the same in a scheduled run (`UB_RUN_JOB` set) and in a session: kept tasks of a run that stopped, or didn't publish, after its ingest are each made once by a later publication (#624); a selected input's tasks are made at its first publish with their `task_items` (#661); a task whose Area isn't in Notion yet waits and is made with its Area (#718); a lost reply with the row there is recorded with no second create; a create Notion didn't take is sent again; a renamed row is `unsure`, makes nothing, and `--answer` records it or sends it again; a row with the same title and no backlink never settles a create; a brain that maps no backlink property makes a lost create `unsure`, never sends it again on a query that found nothing, and makes it again only on your `--no`; an entry whose note isn't in the brain 24 hours after it was kept is named `orphaned` by each publication and listing, is still sent if its note arrives, and goes only on your `--drop`; two unknown tasks of one meeting don't take each other's row; a query not read whole leaves the task unsettled; the agent's path gives the same outcomes from the same rows; while another command holds the publish lock, the agent's `--start` and a `--keep` are refused with `WRITE_CONFLICT` and change nothing; the token is in no output or file; macOS and Windows give the same outcome.
