Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.58 `brain memory`: the retirement review (0.23.0, decision [0172](../../decisions/0172-the-0-23-0-scope-review-memory-scheduling-and-the-rules-trial.md), CC-544)

```text
brain memory review
brain memory retire <mem-id> --hash <hash>
brain memory keep <mem-id> --hash <hash>
brain memory review-on <mem-id> (--date <YYYY-MM-DD> | --clear) --hash <hash>
```

The commands of [memory §6.5](../memory.md#65-retirement-review-0230): "review my memories" in an attended session lists the candidates with `review`, then records each answer with one of the other three. The weekly plan counts the same candidates (weekly-review.md §19) and never runs these commands.

**The check.** One function, used by `review` and by `weekly plan`, over every memory in the brain that memory §2 rules 1, 2 and 4 leave eligible, whatever its reach (memory §6.5: the one exception to rule 3, for this review only), on the UTC date of `--now`:
- **`no_delivery`:** `_runs/memory-deliveries.json` (memory §9.2) is readable and valid, its `since` is 90 or more days before today, the memory's `created` is 90 or more days before today, and the later of its `loads.last` and `searches.last` is absent or 90 or more days before today. A missing, unreadable, broken or newer-version file gives no `no_delivery` reason for any memory. Reading the file never creates, repairs or replaces it.
- **`review_date`:** the memory's `review_on` is today or earlier. It is evaluated with or without the file.
- **The keep pause:** a memory whose `review_snoozed_until` is later than today is no candidate, whatever its reasons.

A memory with both reasons is one candidate with both, in that order.

**`review`** (reading) writes nothing and counts no delivery (memory §9.1). `data` = `{ "count", "candidates" }`; `candidates` are sorted by `created`, oldest first, then by id. Each is `{ "id", "text", "confidence", "path", "version", "reasons", "review_on"? }`: `text`, `confidence` and `path` as `recall --list` gives them (§5.33; `path` `null` with a `cite` when the title is withheld), `version` the memory file's hash (below), `reasons` the list above, `review_on` when the memory has one, and `archived_projects` (memory §6.5) for a `project`-scope memory: the ids among its `projects` whose note is archived (`lifecycle: archived`, under `archive/`, or `notion_fields.archived` true) and left in by the restricted-evidence rule, sorted; absent when there is none. It is context only: it makes no candidate. Nothing from the delivery file is in the output: no count, date or `since`. The human output is one line, `<n> memories to review.` (`1 memory`, `0 memories`).

**The version** is the SHA-256 of the memory file's bytes, in lowercase hex. A write checks it against the file as it is read; a different hash is `MEMORY_CHANGED`, with `details` `{ "id", "version" }` naming the current one, and nothing is written: the session shows the memory again and asks again (memory §6.5).

**The writes** (`retire`, `keep`, `review-on`). Each takes one memory id that names a memory the check covers (above), or one this command already retired (`UNKNOWN_ID` for an id that names no note, `INPUT_INVALID` otherwise). The checks run in this order, before any write:
1. **Already recorded:** `retire` on a memory with `retired_on` and `lifecycle: archived`, or `keep` on a memory whose `review_snoozed_until` is later than today, writes nothing and gives `result: "unchanged"`, whatever `--hash` says, so a retry adds no second retirement and no longer pause.
2. **The version** above.
3. **Still a candidate** (`retire` and `keep` only): the memory still has a reason above, on today's state. The keep pause is left aside here: it only quiets the reminders, and a retirement the user asks for is their own explicit decision (memory §6.5). A memory with no reason gives `result: "not_a_candidate"` and nothing is written.

Then:
- **`retire`:** `lifecycle: archived`, `retired_on` = today, `updated` = today. The id, the file, its text and its reach stay; no `superseded_by` is written. From then on no current read returns it, and `query --read <id> --historical` does (eligibility.md §5). Logs `memory-retire <id> "<title>"`.
- **`keep`:** `review_snoozed_until` = today plus 30 days. `updated`, `lifecycle` and `review_on` are not changed: the memory stays eligible, and the pause only quiets the review. Logs `memory-keep <id> "<title>"`.
- **`review-on`:** `--date` sets `review_on`, `--clear` removes it (exactly one of the two, `USAGE` otherwise; a date that isn't `YYYY-MM-DD` is `USAGE`). Any date may be set, an earlier one too. `updated` is not changed. Setting the value it already has writes nothing and gives `result: "unchanged"`. Logs `memory-review-on <id> "<title>"`.

`data` = `{ "id", "result" }`, `result` one of `retired`, `kept`, `set`, `cleared`, `unchanged`, `not_a_candidate`; `kept` adds `until`. Lint runs on the written note; a lint error rolls it back (`INPUT_INVALID`). The command doesn't commit: the session commits the memory file and the log in the brain, `git -C <brain path>`, with the message `memory: retired: <title>`, `memory: kept: <title>` or `memory: review date: <title>`, and pushes per `settings.push`, as memory §3.3 says. Nothing goes to Notion.

**Attended only.** The three writes record what only the user can say, so they are governing commands (§4.2): a scheduled job gets `NOT_IN_A_JOB` and only counts.

Errors: `USAGE`, `UNKNOWN_ID`, `INPUT_INVALID`, `MEMORY_CHANGED`, `SUPPRESSIONS_UNREADABLE`, `NOT_IN_A_JOB`.

**In a Spanish brain** (0.24.0, [language.md](../language.md)) `MEMORY_CHANGED` and the output are Spanish. The memory's text is shown as it was written; `reasons`, `result`, the log lines and the commit messages stay English.
