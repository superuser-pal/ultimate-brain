Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.42 `brain status-line` (0.20.0, decision 0112 §6)

```text
brain status-line [--brain <path>]
brain status-line on --agent <claude|codex>
brain status-line off
```

Prints **one short line naming what waits**, or nothing when nothing does. Offline: no network, no Notion and no agent; it reads the brain as `status` does, opening each note once and naming everything from that one reading, and it is exempt from the pin guard and the journal guard, since it names them. It takes under 1 second on the test fixture on a quiet machine. Its test holds the work that takes the time, not the clock, so a busy machine can't fail it (decision 0143 §4): on the fixture as a Git repository, at most 8 processes, all `git`, no note opened more than once and no other file read more than 4 times, no connection and no wait on a timer (the 200 ms for standard input, below, aside). It runs the same on macOS and Windows, with no script of any shell (0112 §6). It prints nothing at all while `settings.status_line.show` isn't `on`.

**The line** (#550 contract default 6). `Brain: ` and the items, joined by ` · `, at most **60 characters**. The items, in this order of priority:

| Priority | Item | From (§5.2) |
|---|---|---|
| 1. trust and recovery | `recovery needed` (a `_journal/` file), `not on its branch`, `restricted notes unreadable`, `skills broken`, then one item for the backup: `backup failed`, `backup unreadable`, `no backup`, `3 changes not backed up` (`1 change`) or `2 notes not saved` (`1 note`) | the journal; `off-working-branch`, `suppressions-unreadable`, `skills-invalid`; `backup.worst` (0142 §3.9) |
| 2. a failed or missed run | `can't sign in`, `catch-up failed`, `weekly failed`, `catch-up missed`, `weekly missed`, `catch-up needs you`, `weekly needs you` | `agent-sign-in`, `run-problem:<job>`, `run-missed:<job>`, `run-waiting:<job>` (not when acknowledged) |
| 3. decisions waiting | `3 decisions waiting` (`1 decision waiting`) | `proposal list --waiting`'s `total` (§5.6) |
| 4. the week's row unread | `week: 4 to tick` | the latest weekly report (weekly-review.md §2) that is published (its view has `notion`) and has Actions or doubtful items (`counts.actions` + `counts.doubtful` > 0), when no `weekly-ticks` log line has its week: no catch-up has read its ticks yet |

When the whole line would pass 60 characters, items are left out from the end and ` · +<k>` is added, `<k>` the number left out, so the line keeps to 60 (`not on its branch`, `weekly missed`, `3 decisions waiting` and `week: 4 to tick` print `Brain: not on its branch · weekly missed · +2`). Item 4 is read from Git, not from Notion, so it carries no snapshot age and needs no Notion read (0112 §6): a row the user ticked and set Ready shows until a catch-up takes it, and then it says nothing. `--json`: `{ "line": "<the line>" | null, "items": [ "<item>" ], "left_out": <k> }`.

**In Spanish (0.24.0, CC-689).** With `settings.language` `es` the line starts with `Cerebro: `, its items are the Spanish ones of `src/text/status.ts` in the same order of priority, and the 60 characters are the same: each item fits alone with its ` · +<k>`. The outputs of `on` and `off` and the `STATUS_LINE_CHANGED` warning are in `settings.language` too.

**The brain it reads.** `--brain`, else, when standard input isn't a terminal, the JSON Claude Code sends there (read for at most 200 ms and 64 KiB): the first of `workspace.project_dir`, `workspace.current_dir` and `cwd` that holds a `brain.json`; else §4's resolution. No brain found → prints nothing, exit 0. With `--json`, the envelope's `brain` is the brain it read, `null` when none was found (cli.md §4.1).

**`on --agent <claude|codex>`** (after the user's yes, asked once at setup, setup.md §7 item 14, or on "show my brain in the status line"):
- with `claude`: writes the brain's `.claude/settings.json` (created as `{}` when missing; every other key kept, the rules that deny reading sign-in files included, §5.15 step 4a; 2-space JSON and a newline), setting `statusLine` to `{ "type": "command", "command": "brain status-line" }`. What it replaced, the earlier `statusLine` value of that file or `null`, is kept in `settings.status_line.replaced`, unless the value was already this one. Only the brain's own project settings are written: never the user's `~/.claude/settings.json`, so the line appears in sessions in the brain folder only.
- with `codex`: writes no agent setting. Codex's `tui.status_line` is an "Ordered list of TUI footer status-line item identifiers" of its own ([configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference), read 2026-12-07), so no command can fill it: **Codex gets the same line as the session's first line** instead, from the rules block's line (`templates/brain/AGENTS.md`, which `brain upgrade` writes): `In Codex, at the start of a session, run brain status-line --brain . and, when it prints a line, give that line first in your first reply.` It is an agent difference, not a platform one (0112 §6).
- both write `settings.status_line.show` `on` (schema §12). Running `on` again changes nothing.
- `data` (CC-379): `{ "show": "on", "agent", "settings_written", "replaced" }`, `settings_written` `true` when `.claude/settings.json` was written now, `replaced` the value kept in `settings.status_line.replaced` (`null` when none).

**`off`** (on "remove it"): when the brain's `.claude/settings.json` still has this `statusLine`, it puts back `replaced` (or removes the key when `replaced` is `null`); when the user changed it since, it leaves it with the warning `STATUS_LINE_CHANGED`. Then `settings.status_line` becomes `{ "show": "off" }`. The skill commits `brain.json` and `.claude/settings.json`. `data` (CC-379): `{ "show": "off", "settings_written" }`. With `replaced` absent (the value was already this one when `on` ran), `off` removes the key, as for `null`.

**The store.** The status line never reads the secure store (§5.21.8), so `can't sign in` comes from a run that failed on sign-in, not from a missing token item, which `status` reports (CC-379).

**Claude Code** (checked on 2026-12-07 against [status line](https://code.claude.com/docs/en/statusline)): the setting is `statusLine` with `type` `command` and `command`, readable from a project's `.claude/settings.json`; the command gets the session's JSON on standard input, with `workspace.project_dir`; "Until you accept the workspace trust dialog, the status line stays blank", the same trust step a schedule needs (§5.21, `FOLDER_TRUST`); with `disableAllHooks` true only a status line set by managed settings runs; a command that exits non-zero or prints nothing leaves the line blank; updates are debounced and a run still going is cancelled. On Windows, "Claude Code runs status line commands through Git Bash when Git Bash is installed, or through PowerShell when Git Bash is absent": `brain status-line` is a plain command that both find on `PATH` (npm writes `brain` for Git Bash and `brain.cmd` for PowerShell), so nothing differs.

Errors: `INPUT_INVALID` (`.claude/settings.json` isn't a JSON object; nothing is written), `OUTSIDE_ROOT` (it is a symbolic link), `USAGE` (`on` without `--agent`). Warnings: `STATUS_LINE_CHANGED`.
