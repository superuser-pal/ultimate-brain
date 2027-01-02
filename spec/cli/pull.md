Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.46 `brain pull` (0.20.0, decisions [0123](../../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2, [0125](../../decisions/0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §1 and §2, [0134](../../decisions/0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) §5 and §6; capture-and-review §14)

```text
brain pull rule <app> --input <file|-> [--dry-run]
brain pull rule <app> --remove
brain pull plan <rule> --input <file|->
brain pull record <rule> --input <file|->
```

The CLI's part of a pull: it writes the source rule, checks what the agent listed, and records the result. It calls no app (0015, §1): the agent lists and reads each item through the app's own connector and writes the sources with `note new` (§5.5). `<app>` is `gmail`, `drive` or `slack`, and from 0.21.0 `teams` or `calendar` (Google Calendar; [0151](../../decisions/0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md)); `<rule>` is an `<app>` or `database:<name>`, a connected database in source mode, whose rule is its registry entry (schema §12). Anything else → `USAGE`. A file of `_connected/` that can't be read or fails its schema → `CONNECTED_UNREADABLE`, and nothing is written. macOS and Windows: no difference; Claude Code and Codex call the same commands (capture-and-review §14.2).

#### 5.46.1 `pull rule`

Writes `_connected/<app>.json` (schema §4 "Connected sources' files"). Input: `{ "take", "tag", "tag_name", "area", "areas"?, "never"?, "when" }`, the rule's keys but `app`, `check` and `updated`, which the CLI sets. Checks: the rule fits `$defs/rule` (`INPUT_INVALID`, `details` with pointers); `area` and each `areas[].area` name an existing Area (`UNKNOWN_ID`); `areas` only with `drive`; from 0.21.0 Slack's `tag` is a channel's id, so `saved` is refused at `/tag` ([0155](../../decisions/0155-slack-is-pulled-from-a-channel-you-name.md) §1). A rule written before with `saved` is still read: it can be removed or written again, and a plan under it refuses every item, since no channel is called that. `check` is `{ "state": "new" }` for a new rule or when `tag` changed, else kept as it was, so a rule refused stays refused until its tag changes; `updated` is now. It doesn't switch the app on: the skill runs `switch on <app>` after the same yes (§5.44). Logs `pull-rule` (§3.9).

`--remove` deletes the rule's file and its entries in `_connected/passed.json`, both lists, (`RULE_NOT_FOUND` when there is no file); the switch is left as it is. The skill commits.

```json
{ "data": { "app": "gmail", "path": "_connected/gmail.json", "action": "created", "check": { "state": "new" }, "dry_run": false } }
```
`action` is `created`, `changed`, `unchanged` (nothing written) or `removed`.

#### 5.46.2 `pull plan`

Reads only. In order: the switch (`requireSwitch`, §5.44: `SWITCH_OFF`, or `DATABASE_NOT_FOUND` for a database that isn't registered); the rule (`RULE_NOT_FOUND`; for `database:<name>`, `DATABASE_NOT_FOUND` unless the entry's `state` is `source`); a rule whose `check` is `refused` → `RULE_REFUSED`. Then the input, the agent's listing (capture-and-review §14.4 step 2), metadata only:

```json
{ "items": [
  { "id": "18c2f0a1b2c3d4e5", "tags": ["For the brain"], "changed": "2026-12-06T18:02:00Z" },
  { "id": "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", "tags": ["1FoLdErIdAbCdEfGhIjKlMnOpQrSt", "1RoOtFoLdErIdAbCdEfGhIjKlMn"], "changed": "2026-11-30T09:00:00Z", "mime": "application/pdf", "path": "Invoices/2026-11.pdf" },
  { "id": "C0123ABCD/1733500000.000100", "tags": ["C0123ABCD"], "changed": "2026-12-05T16:40:00Z" },
  { "id": "C0123ABCD/1733500100.000200", "tags": ["C0123ABCD"], "changed": "2026-12-05T16:42:00Z", "never": true },
  { "id": "19:a1b2c3d4@thread.tacv2/1733500200000", "tags": ["19:a1b2c3d4@thread.tacv2"], "changed": "2026-12-05T16:43:20Z" },
  { "id": "evt7k2m9q4x", "tags": ["brain@group.calendar.example"], "changed": "2026-12-04T10:00:00Z" },
  { "id": "5e6f7081-92a3-4b4c-8d5e-6f708192a3b4", "tags": ["checked"], "values": { "title": "Acme", "status": "Proposal", "owner": "Sam" } }
] }
```

- **`id`**: the app's own id: a Gmail thread id, a Drive file id, a Slack `<channel id>/<message ts>`, a Teams `<channel or chat id>/<message id>`, a Google Calendar event's id (its series' id, `recurringEventId`, when it has one), a Notion row's page id. A Sheet row has none: it gives `row`, its row number in the tab (required for a Sheet row, refused otherwise), and `values.title`, from which the plan computes its row key (below).
- **`tags`**: the tags as the connector returned them: Gmail, the label names of every message of the thread (from `labelIds`, by `list_labels`), read whole when the search returned only some of them (capture-and-review §14.4 step 2); Drive, the folder ids from the file's folder up to the rule's folder; Slack, the id of the channel the message came from; Teams, the id of the channel or chat the message came from, and Google Calendar, the id of the calendar whose title the reply gives (capture-and-review §14.4 step 2); a row, `checked` when the mapped `tag` is a ticked checkbox (Notion) or a cell that is not empty and not `FALSE` in any case (Sheet), else `unchecked`.
- **`changed`**: when the item last changed (UTC), as the connector gives it: a Gmail thread's newest labelled message, a Drive file's `modifiedTime`, a Slack message's `ts`, the time a Teams message was sent, an event's `updated`. Required for every app; absent for a row.
- **`mime`** and **`path`**: a Drive file's MIME type, and its path under the rule's folder with forward slashes; required for `drive`, refused otherwise. A folder (`application/vnd.google-apps.folder`) is not an item: the agent leaves it out.
- **`values`**: a row's mapped roles (`title` required, `tag` left out), each a string on one line, a relation as its pages' titles joined by `, `; required for a row, refused otherwise. A role the entry doesn't map → `INPUT_INVALID`.
- **`never`**: `true` when a never line matched what is listed (capture-and-review §14.3); absent otherwise.

An item breaking these → `INPUT_INVALID` with its pointer. Then:

1. **The tag check**, on every pull (0125 §2, 0141; capture-and-review §14.4 step 3). An item carries the tag when its `tags` holds the rule's `tag` (Gmail: the label name; Drive: the folder id; Slack and Teams: the channel or chat id, which the item's `id` must also start with; Google Calendar: the calendar id; a row: `checked`). If any item doesn't, the plan is **refused**: `refused: true`, `untagged` its count, and no item is returned. The skill then runs `pull record` with the plan, which records the refusal. An item with `never` is checked like the others.
2. **The key** of each item: `app:<app>/<id>` (`app:gmail/<id>`), `notion:<id>` for a Notion row, `app:sheets/<spreadsheet id>/<row key>` for a Sheet row, the row key being the first 16 hex digits of the SHA-256 of `<the entry's sheet>\n<values.title>`, the title with its keys removed (capture-and-review §14.7). An `id` listed twice (two pages of one search) is one item, with the later `changed`. **Two Sheet rows with one key** have the same title in one tab: the one with the lowest `row` goes on, and each other is `repeated`, returned as `{ "row", "title", "first" }` (`first` the row that went on) for the session to name, and not read. The plan never fails for it.

   An item's **digest** is `sha256:` of `<key>\n<stamp>`, the stamp being its `changed`, or for a row the `content_hash` of its body (below). Its **never digest** is `sha256:` of `<key>\n<stamp>\n` and the rule's never lines, one per line.
3. **Forgotten, never, and already in.** An item whose input (its key; a Notion row's page id) has a forget record in `_suppressions/` (capture-and-review §5.4; `source forget`, §5.59) is `forgotten`, whatever its `changed`, its body or its never lines, and is not read: forgetting holds for every later version of the item. A suppression record that can't be read stops the plan with `SUPPRESSIONS_UNREADABLE`, so a forgotten item is never planned because its record was damaged. An item with `never`, or whose never digest is in `skipped` with `why` `never` (schema §4 "Connected sources' files"), is `left_out`: a changed item or a changed never line no longer matches, and the item is judged again. An item whose digest is in `skipped` with `why` `same` is `duplicate`. Then the newest source with the key (the end of its `replaces` chain): a Slack or Teams message is `duplicate` whenever there is one; a Gmail thread, a Drive file or a calendar event is `duplicate` when its `changed` is not after that source's `captured`, else it is taken as a version, with `replaces` that source's id; a row is `duplicate` when the body the plan builds for it (below), with keys taken out as §5.5 does, has that source's `content_hash`, else it is a version.
4. **Passed over** (`drive`): a file whose key has an entry in the pass list with the file's digest is `passed`. With another digest, the file changed, and it is listed again. The path is never compared: two files of one name in one folder are two files.
5. **Kinds not read** (`drive`): by `mime`, `image/*` is `image`, `video/*` `video`, `audio/*` `audio`, an archive (`application/zip`, `x-tar`, `gzip`, `x-7z-compressed`, `vnd.rar`) `archive`, and any type not in the readable list `other`. The readable list: `text/*`, `application/pdf`, `application/json`, `application/rtf`, Google Docs, Sheets and Slides (`application/vnd.google-apps.document`, `.spreadsheet`, `.presentation`), Word, Excel and PowerPoint (`application/msword`, `application/vnd.ms-excel`, `application/vnd.ms-powerpoint`, `application/vnd.openxmlformats-officedocument.*`) and EPUB (`application/epub+zip`): what the drop folder's converters read. Not-read items are counted by kind, never listed.
6. **Batches by Area and the budget** (capture-and-review §14.6). Each remaining item's Area: a Drive file's nearest folder in `tags` that the rule's `areas` lists, else the rule's `area`; for a row, the entry's `area` or `project`; otherwise the rule's `area`. The budget counts only the items still here, after steps 2 to 5. Items are grouped by Area; groups go oldest first by their oldest `changed` (rows, which have none, in the order listed), and items within a group oldest first. The budget is `budgets.pull_max_items` (schema §12, default 20). Groups are taken in order, each one batch, and a batch is cut when the budget is spent; **no group starts with fewer than `ceil(pull_max_items / 4)` items of the budget left**. What isn't taken is `left`. An item whose digest is in `skipped` with `why` `failed` goes into a group after all the others, so an item that fails each time can't hold the rest back.

A row's **body** is its `values` as lines `<Role>: <value>`, in the order Title, Status, Due, Project, Area, Owner, a role without a value left out, ending with one newline; the skill writes it as the source's body unchanged, so the next plan can compare it.

```json
{ "data": {
    "rule": "drive", "refused": false, "untagged": 0,
    "listed": 40, "forgotten": 0, "left_out": 0, "duplicate": 0, "passed": 0, "repeated": [], "unread": { "image": 3 }, "stale": [],
    "batches": [
      { "area": "area-2m7c4h8n", "items": [
        { "key": "app:drive/1AbCdEfGhIjKlMnOpQrStUvWxYz012345", "id": "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", "path": "Invoices/2026-11.pdf", "mime": "application/pdf", "changed": "2026-11-30T09:00:00Z", "digest": "sha256:…", "never_digest": "sha256:…", "replaces": null }
      ] }
    ],
    "taken": 20, "left": 17
} }
```
A row's item has `body` and no `path`, `mime` or `changed`. `stale` is the digests of the rule's `skipped` entries that match no listed item, by its digest or its never digest: the item is gone or no longer tagged, it changed, or the never line that dropped it did. The list must therefore be whole, every page of it; an entry dropped because an item was missing from one list costs one more read of that item. The plan is the skill's to keep in the run's temporary folder, outside the brain, until `pull record`.

#### 5.46.3 `pull record`

Input: `{ "plan": <the data of pull plan>, "taken": [ "<key>" ], "never": [ "<key>" ], "same": [ "<key>" ], "failed": [ "<key>" ], "passed": [ { "key", "reason" } ] }`, every list optional. `taken` is the items written as sources; `never` those a never line dropped by their text; `same` those `note new` skipped as `DUPLICATE_SOURCE` (the brain already has that text: a thread, an event or a file whose time changed and whose words didn't, or a copy of another file) and, from 0.21.0, a forwarded copy that adds nothing to a source the brain holds (capture-and-review §14.5); `failed` those whose read or write failed; `passed` (`drive` only) the files passed over, with a `reason` of `transient`, `duplicate` or `empty`. Checks, each `INPUT_INVALID`: every key is one of the plan's items and is given once; a `taken` key has a source in the brain. An item given in no list (the session stopped) is listed again next time. With a refused plan every list is empty. The switch and the rule are checked as `pull plan` does; `RULE_REFUSED` doesn't apply to a refused plan. **The plan is not signed** (#625): `pull record` checks its shape and that it is this rule's, and takes its items, `path`, `digest`, `refused` and counts as given. It doesn't make the plan again. A plan changed by hand is recorded as changed, so the skill passes `pull plan`'s `data` as it came.

It writes, as one operation (§3.6, all or nothing):
- the tag check: the rule's `check` (`_connected/<app>.json`, or the entry's `check` in `brain.json` `databases`) becomes `{ "state": "refused", "at", "untagged" }` for a refused plan, else `{ "state": "passed", "at" }`, `at` being now;
- the pass list, `files`: each `passed` entry, with the plan's `path`, its keys removed as `note new` does (§5.5, capture-and-review §14.7), and `digest`, `rule` and `at`, replacing the entry of the same `key`;
- what isn't to be planned first again, `skipped`: each `never` key as its never digest, each `same` and `failed` key as its digest, with `rule` and `why`; a `failed` entry goes when its item is given in another list. It also takes out of `skipped` the plan's `stale` digests for this rule (none with a refused plan), and every entry whose rule is gone: an app with no rule file, or a database whose `state` isn't `source`. So the list holds entries only for items each rule's last pull still listed, and can't grow past them. Every item a plan returned and the skill settled is in the brain, in the pass list or here, and the next plan reaches the items behind it;
- one `pull` log line of counts (§3.9).

```json
{ "data": { "rule": "drive", "check": { "state": "passed", "at": "2026-12-07T09:20:00Z" }, "passed_added": 11, "skipped_added": 2, "log": "log/2026-12.md" } }
```

**Language** (0.24.0, [language.md](../language.md)): the human lines are in the brain's language; `action`, `check`, `why` and `reason` in `data` are the same in both.

Errors: `USAGE`, `INPUT_UNREADABLE`, `INPUT_INVALID`, `UNKNOWN_ID` (`pull rule`), `SWITCH_OFF`, `RULE_NOT_FOUND`, `RULE_REFUSED`, `DATABASE_NOT_FOUND`, `CONNECTED_UNREADABLE`, `SUPPRESSIONS_UNREADABLE` (`pull plan`).
