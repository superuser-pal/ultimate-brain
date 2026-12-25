Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.40 `brain area` (0.19.0, decision [0121](../../decisions/0121-the-area-brief-gets-the-brain-s-read-weekly-in-0-19-0.md) §1 to §5; schema §16.3.1)

```text
brain area read <area> [--snapshot <file>] [--week <report>]
brain area brief <area> --input <file|-> [--snapshot <file>] [--week <report>] --by weekly|session
```

`<area>` is an `area-` id or an area's title (trimmed, ignoring case); none, or an archived area (`notion_fields.archived` true or `lifecycle` `archived`) → `UNKNOWN_ID`; a title two live areas share → `INPUT_INVALID`, the message naming both ids (a read never lands on the wrong Area). `--snapshot` is the assistant snapshot (assistant.md §2.1; the weekly run's is at `weekly_snapshot`, §5.2); without it, or with `notion` not `live`, the lines that need Notion (Waiting on you's meetings and tasks, Next deadline's tasks) count nothing, and `data.warnings` holds `NO_SNAPSHOT` once. `--week` is a weekly report's path (`view_kind: weekly_review`, weekly-review.md §2); without it, the report of the ISO week of `--now` is used. The ISO week of `--now` is that of its local date, as weekly-review.md §2 names a report; a `--week` that isn't a weekly review → `INPUT_INVALID`. With no report for that week, the Clean-up line is left out, so a read never shows an earlier week's clean-up under a later As of. Neither command calls Notion or the model, and only `brief` writes.

- **`read`** writes nothing. It gathers what the area's read rests on (schema §16.3.1), in the form the exclusion rule leaves the notes (§5.9; a note in the awaiting-cleanup form or restricted whole is left out, a restricted line is cut):
  - A note with `reach: local` is left out of every field below, unless the area itself is local (0.21.0; [eligibility.md](../eligibility.md) §18).
  - `area`: `{ id, title, path }`; `previous`: the current read's `{ as_of, by, inputs }`, or `null`.
  - `since`: the previous read's `as_of`, or, with none, 7 days before `--now`.
  - `changes`: the notes that belong to the area (schema §16.3) created or updated after `since` (by date: a note dated the day of `since` counts), newest first, at most 40, each `{ id, type, title, path, date, summary }` (`summary` the note's own, else its first 300 characters); the model writes Highlights and the Recommendation from these and from `projects`.
  - `projects`: the area's projects that aren't archived, `{ id, title, status, path }`, by title.
  - `lines`: the computed lines of §16.3.1, already formatted: `waiting`, `gone_quiet`, `next_deadline`, `goals`, `cleanup`, each a string or `null` when left out. `gone_quiet` uses `brain assistant findings`' `project_stalled` rule (assistant.md §3.3) on the same snapshot, with its dismissals (§3.5): a project_stalled you dismissed is not listed.
  - `inputs`: `sha256:` of the UTF-8 JSON, no spaces, of `[projects' [id, status], lines]`. **`changed`**: true when `changes` is non-empty, or `inputs` differs from `previous.inputs`, or there is no read yet (0121 §3: a quiet week, the week after a read that had changes, keeps that read and its date).
  - `data` = `{ area, previous, since, changes, projects, lines, inputs, changed }`.
- **`brief`** builds and writes the read. Input: `{ "highlights": ["…"], "recommendation": "…"|null }`. `INPUT_INVALID` (pointer to the field): no highlight or more than 3, a highlight empty, with a line break or over 160 characters; a recommendation empty, with a line break or over 240 characters. It reads as `read` does, then builds schema §16.3.1's text with `--now` as As of and `--by`.
  - When `changes` is empty and `inputs` equals the current read's, it writes nothing: `unchanged: true` (0121 §3: the read and its date stay). An Area with no changes but a changed line (a new overdue task) is written, its Highlights `- Nothing new.` and its lines updated.
  - Otherwise it writes `areas/briefs/<area slug>.read.md` (schema §16.3.1), replacing it whole (it keeps the file's `id` and `created`), with the ids of its `changes` in `read_from` (0.21.0), and logs `area-read - "<title>" area=<id> by=<weekly|session>`. It doesn't commit; the skill owns the commit: in the weekly run, with step 9's other paths (weekly-review.md §1 step 9, §16.1); in a session, alone, with the message `area: read <area title>` (weekly-review.md §16.3). Then the skill renders the area (§5.14.4).
  - `data` = `{ path, markdown, as_of, inputs, unchanged }`.

**In a Spanish space** (0.24.0, `notion.language`, [notion-manifest.md](../notion-manifest.md) §7) the rows of `--snapshot` may have the space's names and options: they are read as `assistant findings` reads them ([assistant.md](assistant.md)), and the read is the one an English space gives. `projects[].status` is English data in both.

**In Spanish (0.24.0, [language.md](../language.md)).** `lines`, the text `brief` writes, the read's `title` and `NO_SNAPSHOT`'s message are in `settings.language`. `inputs` is always the hash of the English lines, so a change of the setting alone makes no read `changed`: the read is written in the new language the next time something it rests on changes. The Clean-up line finds the week's Clean-up section in either language.

Errors: `USAGE`, `UNKNOWN_ID`, `INPUT_INVALID`, `DISMISSALS_UNREADABLE` (as `assistant findings`, §5.31: a read never shows a finding you dismissed), `WEEKLY_STATE_UNREADABLE` (0.21.0: this week's report exists and `_weekly/state.json` can't be read, so the Clean-up line can't be counted; a state file that doesn't exist leaves the line out, as before), `BRAIN_BUSY`, `RECOVERY_NEEDED`.
