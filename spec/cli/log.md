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

**`catch-up` with `mode=unattended`** (0.18.0): the command sets `waiting` itself, to `counts.waiting` of `proposal list --waiting` (§5.6) when it runs, as the pair before `failed`, or last when there is none. A `waiting` in the arguments (a skill from before 0.18.0) is replaced by the count. No other line is changed.

Errors: `USAGE` (bad op or key=value), `UNKNOWN_ID`; with `mode=unattended`, those of `proposal list --waiting`.
