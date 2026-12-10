Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.6 `brain sync record`

```text
brain sync record --input <file|->
```

Stores what the skill published. Input: `{ "records": [ { "id": "per-3h8w2n6c", "notion": "6a7b…", "synced_at": "2026-12-05T09:01:10Z", "published": { … }, "tasks": ["…"] } ] }`.

- `notion`: set if absent; if present and different → item `failed`, `NOTION_ID_MISMATCH`.
- `published` (the render item's `published`): merged into `notion_published`, key by key. **A value of `null` on a key that starts with `@` removes that key** (0054; a `null` on an ordinary property is a real empty baseline and is kept, as in the `Summary: null` example of §5.14.2): after a body is published but its read-back failed, the skill records `"@notion_body": null`, so the old baseline of a previously published page is dropped and the next plan finds the page without a baseline (row 9) instead of comparing a new `@git_body` with an old `@notion_body`.
- **A `fac-` id (0.18.0)** records on its `brain.json` entry: `notion`, `published` (merged into the entry's `published`) and `synced_at` as `last_synced`, with the same `NOTION_ID_MISMATCH`. Any other key → `failed`, `INVALID_RESULT`. An id that is no entry fails as an unknown note does.
- **A body written without its read-back (CC-262).** A record whose `published` carries `@git_body` (render put it there because the item sent a report's, a promoted Document's or a workflow Document's body, §5.14.7) but has **no `@notion_body` key** (neither a hash nor `null`) is still recorded in full: `notion`, `last_synced` and the rest of `published`, so the page is linked and never created twice. The command adds a warning `{ "code": "NOTION_BODY_MISSING", "message": "…", "id": "<note id>" }` to the envelope's `warnings` and keeps exit 0. It means the skill that wrote the body skipped the read-back of §5.14.7: without `@notion_body` the next plan has no Notion baseline, so it holds the page (row 9) and asks for an Accept on a page nobody edited. A `null` is not warned: it is the skill saying the read-back failed. A record with no `@git_body` (a properties-only write, a held body, any other note) is never warned.
- `synced_at` → `last_synced` (knowledge notes and sources), the time of the last publish.
- `tasks` (meetings and sources): appended to the note's `tasks`, deduped, order kept.
- `task` (a question only, 0099, capture-and-review §6.4): the page id of the task `sync tasks --question` rendered for it, set as the question's `task`. The record's id must be a question that is open and has no `task`, or already has this same `task` (a retry records nothing new); otherwise `failed`, `INVALID_RESULT`. It is the only field a question record carries since 0.16.0.
- `task_items` (an extract source only, 0055): `{ "<item id>": "<Notion task page id>" }`, merged into the source's `task_items`. Validation (a failed record, `reason`): the record's id must be an extract source (`extract: true`) and every key an item id of its `selection` or a follow-up's `q` id (`q` and digits, lower case; 0079, capture-and-review §6.3), and every value in the record's `tasks` or already in the source's `tasks`, otherwise `INVALID_RESULT`; an item id or `q` id already mapped to a **different** page is refused with `TASK_ITEM_EXISTS` and nothing is replaced. The skill sends one record for the meeting (its `tasks`) and one for the extract source (`tasks` and `task_items`) when a meeting was ingested from an extract.
- A source record changes only these system fields (schema §4: its body and content fields stay as captured). `@full_text` is merged like any other key.
- A report record (0043) sets the view's `notion`, `last_synced` and `notion_published`; nothing else. It is the only write to a report besides `report new` and `report fix` (§5.18).
- A trash record of a concept or reference (a decision or question too, before 0.16.0; `--unpublish-drafts`, 0071) is one whose `published` has `@trashed` and whose `notion` equals the note's: it **removes** the note's `notion`, `notion_published` and `last_synced`, so the note has no page again (a Draft until approved, then created as a new page). A `notion` that differs → `failed`, `NOTION_ID_MISMATCH`, and nothing changes. Restoring the page from Notion's trash links it again at the next `sync plan` (§5.14.2: a note with no `notion` gets the row's page id).
- **The pull record (0.20.0, [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.3).** When at least one record with `published` was stored, `published_at` in `_runs/sync.json` (§5.14) becomes now, by the command's own clock and not `synced_at`. With no readable record nothing is written there, and the notes are recorded all the same. `sync record` itself needs no pull and no plan, whatever their age: the page is already written, and refusing its record would lose the link and create the page a second time.
- Does not change `updated`; does not log (the skill logs `publish`).

`data` = `{ "records": [ { "id": "…", "result": "recorded"|"failed", "reason"?: "…", "changed": ["…"] } ] }`. Exit 1 if any failed.


> **0.8.0 (decision 0055):** the plan items for selected captures and exclusion cleanup are specified in [capture-and-review.md](../capture-and-review.md) §4 and §5 and added here by CC-78 and CC-79. Per-item decisions are given in the session since 0.16.0 (capture-and-review §7.6).
