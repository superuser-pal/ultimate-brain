Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.18 `brain report new` and `brain report fix` (0043, 0045)

```text
brain report new --input <file|->
brain report fix <vw-id> --text <text> --proposals <prp-id>[,<prp-id>…]
```

**`report new`** stores a report the brain-query skill wrote (schema §4 view, §16.4). Input: `{ "title": "Acme launch: where we stand", "question": "Everything about the Acme launch since August", "asked_in": "<Ask row page id>", "projects": ["prj-…"], "area": "area-…", "body": "## Where it stands\n…" }`; `asked_in`, `projects` and `area` optional.

The CLI writes a `view` with `view_kind: report`, `generated_at` = now and `generated_from` = the ids of the notes the body links to (relative links from `reports/`, sorted), at `reports/<date>-<slug of title>.md`. `INPUT_INVALID` when the body's `##` sections aren't exactly the six of §16.4 in order, a link doesn't resolve to a note, or a link names a memory (`link <target> is a memory: a report cites knowledge notes, never a memory`; §5.13.1, CC-345); `UNKNOWN_ID` for `projects` or `area`. A refresh is checked the same way. Logs `report-new <id> "<title>"`. `data` = `{ "id": "vw-…", "path": "reports/…", "generated_from": ["…"] }`.

**A report on a note that stays on your computer** (`reach: local`, 0.21.0; [eligibility.md](../eligibility.md) §18.4) is written and stays off Notion: the reply has the warning `REPORT_STAYS_LOCAL`, with how many notes it rests on that are local, so the session can offer a version without them.

**Refresh (0045):** the input names `"refresh": "vw-…"`, a report. The CLI rewrites that file in place: the new `body`, `generated_at` = now, `generated_from` from the new body, and, when given, the new `title`, `projects` and `area`; `question`, `notion` and the path stay. A report withheld by §5.13.1's rule (`rebuild: "refresh"`) comes back through a refresh: the skill reads the notes through `brain query --read` and writes the body from what it returned, citing a note in the awaiting-cleanup form by its `cite` label, not by a link; the new `generated_at` clears `stale`, and a new body that no longer links a restricted note clears `dependency` (eligibility.md §8 rules 2 and 6). The brain never edits a report's prose itself. An `asked_in` in the input is appended to the report's `asked_in` (stored as a list once there are two). `INPUT_INVALID` when `refresh` isn't a report. Logs `report-refresh <id> "<title>"`. The next render publishes the new body and clears the row's Refresh box (§5.14.4).

**`report fix`** (0045) records a What to fix the user wrote on a Report row (its Documents row since 0.9.1, 0071): it appends `{text, received: now, proposals}` to the report's `fixes`, where `proposals` are the ids the skill wrote for it with `proposal new` (they must exist; `UNKNOWN_ID`). An empty `--proposals` value is allowed when the text needs no change to the notes (the skill says why in its report). The next render clears the row's What to fix. Once every listed proposal is terminal, the skill refreshes the report. Logs `report-fix <id> "<title>"`. `data` = `{ "id": "vw-…", "fixes": <count> }`.
