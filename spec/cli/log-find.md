Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.51 `brain log find` (0.20.0, CC-486)

```text
brain log find <op> [<key>=<value>…] [--json]
```

Finds the log's lines (§3.9) of one op, and only those whose pairs hold every `<key>=<value>` given. Read-only: it writes nothing and reads no note. It is how a skill reads the log; a skill never opens or searches the files of `log/`. It is administrative access (eligibility.md §7), so nothing it prints is an answer's evidence. `minutes check --page` (§5.36) stays how a skill asks whether a page has minutes.

**Language** (0.24.0, [language.md](../language.md)): the warning about a line that can't be read is in the brain's language. The log is English.

It is a command of its own, not an option of `brain log`, because `log` writes: a rule that holds for a writing command must not stop a lookup. So `find` is no op `brain log` can write.

```sh
brain log find setup step=first-value --json
```
```json
{ "data": { "lines": [ { "at": "2026-12-03T10:22:00Z", "op": "setup", "id": null, "pairs": { "step": "first-value", "result": "done", "report": "pass" } } ] } }
```

**What a line shows.** `at`, its timestamp; `op`; `id`, the line's note id, `null` for `-`; and `pairs`, as strings, in the line's order. Never its title, and of its pairs only these keys, each only with a value of its form. Any other pair is left out, so free text (`failures`), a name (`database`, `rule`) and a folder (`path`) are never shown, and a key this list doesn't name isn't either:

| Keys | Form |
|---|---|
| `page`, `target`, `area`, `factory` | a Notion page id, with or without dashes, or an id of the brain |
| `hash`, `commit`, `sha` | 12 to 64 hexadecimal digits, with or without `sha256:` |
| `slot`, `week` | a UTC timestamp; `<YYYY>-W<ww>` |
| `step`, `result`, `reason`, `mode`, `kind`, `status`, `state`, `by`, `tidy`, `coverage`, `published`, `outcome`, `action`, `refused`, `credits`, `meetings`, `notion_ai`, `custom_agents`, `agent`, `mentions`, `tidy_capture`, `write_up`, `refresh_report`, `report`, `organised`, `answer`, `tasks`, `complete` | a code: lowercase letters, digits, `-` and `_`, starting with a letter, or several joined by commas; or a count |
| `items`, `passing`, `pages`, `created`, `proposals`, `notes`, `documents`, `examples`, `inputs`, `left`, `skipped`, `waiting`, `failed`, `notes_read`, `seconds`, `actions`, `doubtful`, `cleaned`, `targets`, `queued`, `changes`, `applied`, `declined`, `open`, `stale`, `undone`, `restored`, `finished`, `clusters`, `findings`, `shown`, `drafted`, `converted`, `dropped`, `files`, `listed`, `taken`, `duplicate`, `passed`, `left_out`, `repeated`, `untagged` | a count |

**The filter** compares with what is shown, so a pair left out never matches. Two Notion page ids are compared without their dashes and case; every other value is compared as it is.

**Order.** The month files oldest first, and each file's lines as they stand, the order `brain status` reads them in: the last line is the latest. No line found is `lines: []`, exit 0. A month with no log file has no lines, and neither has a brain with no `log/`. Line endings may be LF or CRLF.

**What can't be read** is never taken for "not logged". When `log/` or a month's file exists and can't be read, the command fails with `LOG_UNREADABLE` and shows no line. A line of the op that can't be parsed (damaged by hand, or by a merge; a line whose spacing changed is one) is left out with one warning, `LOG_LINE_UNREADABLE`, which names the file in `path` and the line's number, and none of its text.

Human output: one line per line found, `<at> <op> <id or -> <key>=<value>…`.

Errors: `USAGE` (no op, a bad op, or an argument that isn't `<key>=<value>`), `LOG_UNREADABLE`.
