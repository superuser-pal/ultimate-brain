Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.11 `brain log`

```text
brain log <op> [<id>] [--title <title>] [<key>=<value>…]
```

Appends one line (§3.9) for operations the CLI cannot see, such as a whole ingest. `<op>` matches `^[a-z][a-z0-9-]*$`; `find` is taken by `brain log find` (§5.51), which reads the lines back. `<id>` must exist if given (`-` for none); title defaults to the note's title.

```sh
brain log ingest mtg-8c4n2p7w created=4 proposals=3 tasks=1 --json
```
```json
{ "data": { "path": "log/2026-12.md", "line": "- 2026-12-03T10:22:00Z ingest mtg-8c4n2p7w \"Acme sync\" created=4 proposals=3 tasks=1" } }
```

**What a question writes (0045).** This is the one place for the rule; other documents refer to it.
- **An ordinary answer changes no knowledge:** no note, source or proposal, and nothing in Notion.
- **Asked in the home brain,** the brain-query skill then logs the question's statistics, `brain log query - notes_read=<n> seconds=<s>`: how many notes it read and how long the answer took, never the question, the answer or a note's name. The line goes in with the brain's next commit.
- **Asked from a linked repository,** the skill skips that line, so nothing is written, there or in the brain.

`brain query` and `brain recall` write no log line themselves. A report you ask for, or an answer you ask to keep, is a write of its own, with its own steps ([cli.md](../cli.md) §6).

**`catch-up` with `mode=unattended`** (0.18.0): the command sets `waiting` itself, to `counts.waiting` of `proposal list --waiting` (§5.6) when it runs, as the pair before `failed`, or last when there is none. A `waiting` in the arguments (a skill from before 0.18.0) is replaced by the count. No other line is changed.

**Its other counts, from 0.20.0 ([0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.6).** With `mode=unattended` the command takes `inputs`, `left`, `skipped`, `open`, `failed`, `failures` and `complete` from the run's ledger (§5.50.5), in §3.9's order, and replaces any of them in the arguments. The run's ledger is the unattended one last `touched` and not logged yet, with the same `slot` when `UB_RUN_SLOT` is set. One that isn't finished is counted as it stands, with `complete=no` when an input is open or a place failed. With no such ledger the line is still written, so that a run is never lost: the counts as given, `complete=no`, and a warning `LEDGER_MISSING`. After the line is written, that ledger is marked `logged`, which closes it: no later run resumes it or counts it again. When the mark can't be written, the line stands and the command still succeeds, with a warning `LEDGER_NOT_CLOSED`: logging again would count the run twice. An attended `catch-up` line marks the attended ledger last touched that listed every place (`only` `null`) the same way, and its text is unchanged.

Errors: `USAGE` (bad op or key=value), `UNKNOWN_ID`; with `mode=unattended`, those of `proposal list --waiting`.
