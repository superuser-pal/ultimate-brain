Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.55 The key layer, shown and checked (0.21.0, decision [0116](../../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §4; [0125](../../decisions/0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §7)

```text
brain recall --key-layer
```

What is in the key layer, and what marks an item in or out, is §5.48.1's table, with no second definition: a pack, the local server (§5.54) and the three places below read the same selection, `keyLayer`, `listReach` and `openingPack` of the answer module. New material lands underneath and rises only by the user's agreement; nothing on this page moves an item in or out.

#### 5.55.1 Where the user sees it

| Where | What |
|---|---|
| `brain status` | `key_layer` (below): counts, and the ids each check names |
| the session, on "show my key layer" | `brain recall --key-layer`, shown whole: the rules, the memories, the Areas, the projects and the people, then what the checks found |
| the weekly review | one header line with the counts ([weekly-review.md](../weekly-review.md) §3.1) |

No Notion change: no card, property, view or database (0125 §7).

**`recall --key-layer`** reads only, with the brain itself as the caller; `--repo` and every other option are `USAGE` with it. `data` = `{ "rules", "memories", "areas", "projects", "people", "withheld", "checks" }`: the items as §5.48.1 takes them in and in the pack's order, each note with its `id`, `title` and `path`, with no size limit and nothing left out for size, and each check with its `check`, `id` and `text`, the sentence of §5.55.2. It is an answer surface ([eligibility.md](../eligibility.md) §1). The private-content scan doesn't run: the list stays on the computer.

**`status.key_layer`** = `{ "areas": 6, "projects": 11, "people": 9, "rules": 4, "memories": 18, "withheld": 1, "checks": [ { "check": "project-ended", "id": "prj-9x4t1b7e" } ] }`. Counts and ids, no title. It is `null` when the answer module refuses to read, which has its own warning. A check is no warning of `attention`: it waits for the week's review or for the user to ask.

#### 5.55.2 Maintain's checks

They keep the layer compact. Each is computed from the brain's files alone, on an item that is in the layer. `today` is the local date.

| `check` | Fires when | In the session it reads | What changes it, after a yes |
|---|---|---|---|
| `project-ended` | the project's end date (`notion_fields.dates.end`) is before today | `<title> ended on <D Mon> and is still active.` | its Status or its date, in Notion |
| `project-idle` | `project_stalled` fires on it, computed with no Notion read ([assistant.md](../assistant.md) §3.3: 21 days) and not `project-ended` | `Nothing done or mentioned in <title> for <n> days.` | its Status, in Notion |
| `brief-old` | an Area's or project's note was last changed (`updated`) 60 or more days before the newest reviewed decision or meeting that belongs to it, as §5.48.1 says what belongs to an Area or a project | `<title> has newer decisions than its summary.` | the summary: a proposal, decided in the session |
| `person-quiet` | the newest meeting, decision or source that names them (`attendees`, `people` or `deciders`) is 60 or more days old; with none, their own note is (`created`) | `No meeting or note with <title> for <n> days.` | the people of the project: a proposal |
| `memory-old` | the memory's `updated` is 180 or more days ago | `You approved "<text>" on <D Mon YYYY>: still true?` | "still true" confirms it, so its `updated` is today's: [memory.md](../memory.md) §6.4; otherwise memory.md §6.2 |

- An item can have several. They are listed in the table's order, then by title, then id.
- **An excluded note counts for nothing:** the dates come from the notes the eligibility rule lets through, so a check never hints at one it keeps out. A finding the user dismissed in the assistant still shows here: this list is asked for, and says what is.
- **A check only says.** It writes no proposal, dismisses nothing and changes nothing. The weekly report doesn't list them one by one: its line counts them, and "show my key layer" names them.
- **A rule nobody applies is not checked.** A session and a run read every rule of "My rules" whole and nothing records which one they applied, so the program can't tell. The rules are shown so the user can judge.

Errors: `USAGE`, and the answer module's (`RECOVERY_NEEDED`, the pin's errors, `SUPPRESSIONS_UNREADABLE`). macOS and Windows, Claude Code and Codex: no difference.
