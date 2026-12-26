Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.31 `brain assistant` (0064, 0072, [assistant.md](../assistant.md))

```text
brain assistant findings --input <file|-> [--scope <id>] [--signal <name>] [--limit <n>] [--exclude <file>] [--number-from <n>]
brain assistant dismiss --input <file|->
```

The deterministic half of Ultimate Assistant: the skill reads Notion and linked repos and talks with the user; these commands compute the findings and keep the skipped ones. The signals, thresholds, ranking and report text are normative in assistant.md §3 and §4; this section holds the commands.

**`assistant findings`** writes nothing. Input: the assistant snapshot (assistant.md §2.1, `$defs/snapshot` of `spec/schemas/assistant.schema.json`; `INPUT_INVALID` with pointers when it fails). The snapshot must agree with the Tasks module: on and live, `tasks` and `task_statuses` are required; off, they are refused (`INPUT_INVALID`, pointer `/tasks`). A status not in `task_statuses` has group `null`. It reads the brain (notes, `brain.json` modules and Tasks mapping, `repos`) and `_assistant/dismissals.json` (`DISMISSALS_UNREADABLE` when damaged; missing means none). `--scope` names an Area, Domain or Project (`UNKNOWN_ID`; another type is `INPUT_INVALID`); `--limit` and `--number-from` are integers of at least 1 (defaults 10 and 1), else `USAGE`. `--exclude` is a JSON file holding an array of strings, each a finding key or a subject key (`notion:<dashed page id>`, a `prj-` or `area-` id; anything else is `INPUT_INVALID`; `INPUT_UNREADABLE`): a finding key leaves out that finding, a subject key every finding whose subject is that task, project or Area (a pair when either of its projects is), after the dismissals; they are counted in `excluded` (assistant.md §3.5). The dismissals include findings whose key is the `finding` of a proposal rejected less than 30 days before `as_of` (assistant.md §3.5). `as_of` is the snapshot's, not `--now`.

**In a Spanish space** (0.24.0, `notion.language`, [notion-manifest.md](../notion-manifest.md) §7) the snapshot's rows, `task_statuses` and `project_statuses` may have the space's names and options. They are turned into English before the snapshot is checked, so the same rows give the same findings, and an option that `notion.tasks` names is read as that option. What stays the space's: a task's `status`, and the `value` and label of a `set_task_status`, since that name is written to the task. A `set_project_status` has the English `value`, which the write turns, and its label and the report say the space's name.

```json
{ "data": {
    "as_of": "2026-11-06T10:00:00Z",
    "mode": "live",
    "scope": null,
    "read": { "tasks": 42, "projects": 9, "areas": 6, "projects_not_in_brain": 0, "areas_not_in_brain": 0 },
    "statuses_as_of": null,
    "skipped_signals": [ { "signal": "area_no_domain", "reason": "MODULE_OFF" } ],
    "repos_failed": [],
    "total": 24, "dismissed": 3, "excluded": 0, "number_from": 1,
    "findings": [
      { "rank": 1, "key": "task_overdue:notion:2b8c4d6e-1f3a-4b5c-8d7e-9f0a1b2c3d4e", "signal": "task_overdue", "category": "overdue",
        "subject": { "kind": "task", "id": null, "page_id": "2b8c4d6e-1f3a-4b5c-8d7e-9f0a1b2c3d4e", "title": "Send the revised quote",
                     "current": { "status": "To Do", "due": "2026-10-29", "projects": ["7c6b5a49-3827-4615-a4b3-c2d1e0f9a8b7"], "areas": [] } },
        "project": "prj-9x4t1b7e", "area": "area-2m7c4h8n",
        "evidence": { "due": "2026-10-29", "days_late": 8, "status": "To Do" },
        "recommendations": [
          { "letter": "a", "action": "set_task_due", "value": null, "label": "give it a new due date" },
          { "letter": "b", "action": "set_task_status", "value": "Done", "label": "mark it Done" },
          { "letter": "c", "action": "set_task_status", "value": "Won't Do", "label": "mark it Won't Do" } ],
        "status_offers": [ { "action": "set_task_status", "value": "Waiting On" }, { "action": "set_task_status", "value": "Someday" } ] }
    ],
    "report": "Ultimate Assistant · whole brain · 6 Nov 2026\n…"
} }
```

- `mode` is `live` or `brain_only` (the snapshot's `notion` is `unreachable`). `statuses_as_of` is, brain only, the oldest `notion_fields.as_of` over every project and Area note that has `notion_fields` and isn't `lifecycle: archived` or under `archive/` (`null` live, or when there is none). `read` counts the snapshot's rows and the Projects and Areas rows that match no note (assistant.md §2.1), over the whole snapshot whatever `--scope`; brain only, every count is 0.
- `skipped_signals` lists each signal not computed, once, in assistant.md §3.3's table order, with `reason` `NOTION_UNREACHABLE`, `MODULE_OFF` or `NOT_MAPPED` and, for `NOT_MAPPED`, `property` (`status`, `due` or `project`). `repos_failed` echoes the snapshot's `repos` entries that carry `error` (`[{ name, error }]`).
- `--signal <name>` (0.19.0, [0120](../../decisions/0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md) §4): only the findings of that signal count, after the scope and before the dismissals (assistant.md §3.5); a name that isn't a signal of assistant.md §3.3 → `USAGE`. `total`, `dismissed` and `excluded` count within it.
- `subject`: `kind` `task`, `project`, `area` or `project_pair`, and from 0.19.0 `meeting`, `document` or `source` (only on `no_area`): `id`, `page_id` (the note's `notion`, or `null`), `title` and `current` `{ area: null, projects }` (its `projects` ids, `[]` when none). A task has `id: null`, `page_id`, `title` and `current` `{ status, due, projects, areas }` (the snapshot's values); a project `id`, `page_id` (its page, assistant.md §2.1, or `null`), `title` and `current` `{ status, archived, area }`; an Area `id`, `page_id`, `title` and `current` `{ archived, domain }`; a pair `ids` `[duplicate, survivor]`, `titles` in the same order and no `current`.
- `project` and `area` place the finding ("first" by title, then id, assistant.md §3.1): for a task, its first live project in the brain and that project's `area`, else its first project in the brain and that project's `area`, else `null` and the first brain Area whose page (assistant.md §2.1) is in its `areas`; for a project, itself and its `area`; for an Area, `null` and itself; for a pair, the survivor and its `area`; for a meeting, Document or source (`no_area`), its first project in the brain and `null`. The skill copies `area` into the proposal it writes (§5.6), so the session names the right area when it asks.
- `recommendations` and `status_offers` follow assistant.md §3.4; `value` holds brain ids for notes (`prj-`, `area-`, `dom-`), `{ "target", "merge_into" }` for `merge_projects`, `{ "project" }` for `add_task`, `true` for `archive_area`; `label` is the report's wording (§4.1). The skill turns a note id into the page id a `notion_change` needs: the note's page (assistant.md §2.1), which is `subject.page_id` when the note is the subject.
- `read.projects_not_in_brain` and `read.areas_not_in_brain` count the rows that match no note, neither by `brain_id` nor by a note's `notion` equal to `page_id`, plus each row that loses a shared `brain_id` to a row with a lower `page_id` (assistant.md §2.1).
- `findings` holds the page: the first `--limit` findings, ranked (assistant.md §3.5; `rank` = `--number-from` + position − 1); `total` counts every finding after the scope, the dismissals and `--exclude`, `dismissed` those in scope the dismissals removed, `excluded` those in scope `--exclude` removed.
- `report` is the text of assistant.md §4.1 for this page, ending with one newline.

Exit 0, findings or not. Errors: `INPUT_UNREADABLE`, `INPUT_INVALID`, `UNKNOWN_ID`, `DISMISSALS_UNREADABLE`, `BRAIN_CONFIG_INVALID`.

**`assistant dismiss`** keeps the skipped findings (assistant.md §8). Input: `{ "dismissals": [ { "key": "<finding key>", "reason": "<the user's words, may be empty>" } | { "key": "<finding key>", "remove": true } ] }`, at least one item, each key once (`INPUT_INVALID` otherwise). A key is `<signal>:<subject key>` with a signal of assistant.md §3.3 and the subject key its signal takes: `notion:<dashed page id>` for a task signal, a `prj-` id for a project signal, `<prj id>+<prj id>` (two different ids, sorted) for `project_duplicate`, an `area-` id for an Area signal, and for `no_area` `notion:<dashed page id>` (a task) or an `mtg-`, `ref-`, `con-` or `src-` id (`con-`: a learned Document converted from a concept keeps its id, schema §4) (`INPUT_INVALID`); on an item that adds or replaces, a brain id must name a note (`UNKNOWN_ID`); a `remove` item isn't checked against the notes. Checks run before any write; one failing item writes nothing.

It reads `_assistant/dismissals.json` (`DISMISSALS_UNREADABLE` when it exists and is damaged), drops every entry whose `until` is at or before now (`--now`), then per item: a new key is `added`, an existing one `replaced` (new `reason`, `dismissed_at` and `until`), a `remove` deletes the entry (`removed`, or `unchanged` when there is none). `dismissed_at` is now and `until` now plus 30 days, both with seconds and `Z`. It writes the file atomically (creating `_assistant/`) in the format of assistant.md §8, or deletes it when no entry is left. Logs `assistant-dismiss - key=<key> result=<result>` per item.

`data` = `{ "path": "_assistant/dismissals.json", "items": [ { "key": "…", "result": "added" | "replaced" | "removed" | "unchanged", "until"?: "…" } ], "pruned": <n> }`. Exit 0. Errors: `INPUT_UNREADABLE`, `INPUT_INVALID`, `UNKNOWN_ID`, `DISMISSALS_UNREADABLE`.
