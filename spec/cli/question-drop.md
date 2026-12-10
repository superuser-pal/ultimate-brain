Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.30 `brain question drop` (0071, capture-and-review §6.2)

```text
brain question drop --input <file|->
```

Drops questions the user agreed, in the to-do tidy, are not questions: an owner's to-do that became a Task, or someone else's commitment. Attended only: the skill runs it after the user's yes for each item, never in an unattended run. Input: `{ "items": [ { "id": "que-…", "task": "<Notion task page id>" } ] }`, `task` optional, at least one item, each id once (`INPUT_INVALID` otherwise, with the pointer `/items/<n>`).

Checks, all before any write (one failing item writes nothing; `INPUT_INVALID` unless named):
- `id` names a note (`UNKNOWN_ID`) that is a `question` with `kind: question`: a risk is never dropped this way;
- the question has no `answer` and no `task` of a tracked question (a `task` without `dropped`, schema §4: a question you track is followed up, not a to-do; the tidy never lists one), and, unless it is already dropped (below), its lifecycle is not `archived`: an archived question is history (superseded, merged or archived by you), not a to-do;
- `task`, when given, is a non-empty string held in the `tasks` of the question's `raised_in` meeting or of one of its `sources`: the skill creates the Task with `sync tasks` and records it with `sync record` (§5.14.5, §5.14.6) **before** the drop, so a drop never names a Task the brain has not recorded.

Per item:
- **`dropped`**: the question gets `lifecycle: archived`, `dropped` = today (the `--now` date), `task` when given, and `updated` = today. Nothing is published: the question has no Notion row (schema §4), and it leaves the Brief's open list (schema §16.1). Up to 0.15.x the next publish set its Notion Status to Dropped. Logs `question-drop <id> "<title>"`.
- **`unchanged`**: the question already has `dropped` and the same `task` (or none in both): nothing is written, so a retry after a failure is safe.
- A question that already has `dropped` with a different `task`, or a `task` where it had none, is `INPUT_INVALID`: a dropped question keeps its first record.

Then lint runs on the changed notes; a lint error (none is expected) rolls the whole input back (`INPUT_INVALID`). The meeting's `questions` and the question's `raised_in` stay as they are: the dropped question is history (schema §4 question).

`data` = `{ "items": [ { "id": "que-…", "result": "dropped" | "unchanged", "task": "…"? } ] }`. Exit 0.

Errors: `UNKNOWN_ID`, `INPUT_INVALID`.
