Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.49 `brain mine` (0.20.0, decision [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.7)

```text
brain mine <note id>… [--field <field>]…
```

Marks a change to a reviewed note as yours: its value now is the agreed one (§5.10.1). The skill runs it when you say so about a change it named ("that change is mine"), for the notes and fields you meant.

- Without `--field`, every unmatched field of each note; with it, only those, and one note id. A field a weekly row has already named can still be marked.
- The field's hash goes to `agreed` and its `reported` entry is removed. A note with no agreed state gets its whole entry, whatever `--field` says. A note that is no longer `reviewed`, once its `lifecycle` is marked, loses its entry.
- It writes `_agreed/state.json` and one log line per note with something marked, `mine - note=<id> fields=<field>,<field>`; never the note, so `updated` stays. The skill commits both files.
- A note or a field with nothing unmatched is no error: it is left out of `marked`, and nothing is written when nothing is marked.

**Who may set it:** you, in a session. Never an unattended run: this is one of the commands that refuse while a job runs (`NOT_IN_A_JOB`, [cli.md](../cli.md) §4.2). Like `decided_by` (schema §11.6), the mark records what the caller said.

`data` = `{ "marked": [ { "id", "fields": ["body"] } ], "changed": ["_agreed/state.json", "log/2026-12.md"] }`, never a value.

Errors: `UNKNOWN_ID` (no knowledge note has the id; nothing is marked), `AGREED_UNREADABLE`, `USAGE` (`--field` with several notes, or no `_agreed/state.json` yet: run `brain upgrade`).
