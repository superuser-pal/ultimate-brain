Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.47 `brain database` (0.20.0, decisions [0134](../../decisions/0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) §1 to §3 and §7, [0123](../../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2, [0133](../../decisions/0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §2; capture-and-review §14.9)

```text
brain database add <name> --title "<title>" --app notion|sheets (--area <id> | --project <id>) --purpose "<text>" --write no|yes [--id <id>] [--sheet "<tab>"] [--offered]
brain database add <name> --id <id>
brain database connect <name> --mode source|reference --input <file|->
brain database known <name>
brain database ignore <name> [--app notion|sheets --id <id> --title "<title>" [--sheet "<tab>"]]
brain database list
brain database show <name>
```

The registry of the databases you keep, `brain.json` `databases` (schema §12), is written only by these commands (and `pull record` for `check`); `config set` and `config unset` refuse it (§5.3). Each write is validated against brain.schema.json as `config set` does, writes nothing else and logs nothing; the skill commits `brain.json` and runs `brain index`, which writes the database's line in "Your structure" (§5.8.1). The CLI never creates a database, reads one or calls Notion (0015): the skill does that through the MCP. `<name>` is lowercase letters, digits and `-` (the switch is `database:<name>`, §5.44): `USAGE` otherwise. macOS and Windows: no difference.

- **`add`, the one door** (0134 §7). It registers a database as `known`, with `offered` today when `--offered` is given (the agent's one offer was made, capture-and-review §14.9.2). `--area` or `--project`, `--purpose` and `--write` are required (`USAGE` naming each one missing: "a database needs an Area or a Project, what it is for, and whether the brain may write to it"); `--area` and `--project` together are `USAGE`; an id that names no Area or Project → `UNKNOWN_ID`. `--purpose` is 1 to 200 characters and `--title` not empty. `sheets` needs `--id` and `--sheet`; `--sheet` with `notion` is `USAGE`. A name taken, or the same `app`, `id` (and `sheet`) registered → `DATABASE_EXISTS`.
  - **Without `--id`** (`notion` only), the database is about to be made: the command refuses with `PARENT_NOT_PUBLISHED` when the Area or Project has no `notion` page, and otherwise writes the entry and returns `parent`, the page to make it under. The skill makes the database there through the MCP, titled as the entry, then runs **`add <name> --id <id>`**, which records the id and nothing else (`DATABASE_EXISTS` when the entry has one; any other option beside it is `USAGE`).
  - **With `--id`**, it registers a database that exists: one the agent met (the offer's "keep it known"), or made and recorded at once.
  - **An entry ignored before it was registered** (`ignore` with `--app`, `--id` and `--title`) has no Area or Project, purpose or write setting. "Connect it" after all starts here: `add` with that entry's name, `--app`, `--id` (and `--sheet`) fills it in, with the same checks as a new entry, instead of `DATABASE_EXISTS`. It becomes `known`, keeps its place in the registry and its `offered`, and `connect` follows. Another name for that database, or another database under that name, is still `DATABASE_EXISTS`.
- **`connect`** maps a registered database and sets its mode (0123 §2). Input: `{ "map": { "<role>": { "name", "id" } | { "name" } }, "never": ["…"] }`, `never` only with `--mode source`. The entry needs an `id` (`INPUT_INVALID` otherwise). Checks, each `INPUT_INVALID` with its pointer: the roles are 0018's (`title`, `status`, `due`, `project`, `area`, `owner`) and `tag`; `title` is present, and `tag` with `source`; a `notion` role has a property `name` and `id`, a `sheets` role a column `name` only; two roles never name one property. It sets `state` to the mode and writes `map`; with `source` it writes `never` and sets `check` to `{ "state": "new" }` when the entry had no `check` or its `tag` changed; with `reference` it removes `never` and `check`. It sets `offered` to today when absent. It doesn't switch the database on: the skill runs `switch on database:<name>` after the same yes.
- **`known`** sets `state` to `known` and removes `map`, `never` and `check`: the database stays listed, never read. The skill switches it off; `lint` warns while the switch is on (`database-registry`).
- **`ignore`** sets `state` to `ignored` and `offered` to today when absent, and removes `map`, `never` and `check`; the rest is kept. For a database not registered yet (the offer's "ignore it", or a weekly finding, capture-and-review §14.9.7) it takes `--app`, `--id`, `--title` (and `--sheet` for `sheets`) and writes an entry of those keys, `state` and `offered` only (`USAGE` when one is missing; `DATABASE_EXISTS` as for `add`). An ignored entry has no line in "Your structure" and is never offered again.
- **`list`** reads only: `data` = `{ "databases": [ { "name", "title", "app", "id", "sheet", "area", "project", "state", "write", "offered" } ] }` in the registry's order, ignored ones included, absent keys `null`. The weekly review's comparison with the databases in your space reads it (CC-378, CC-380).
- **`show <name>`** reads only: the entry as `brain.json` holds it, plus `read`, what a read of it may ask for (capture-and-review §14.9.3, eligibility.md §16): for `notion`, `filter_properties`, the mapped properties' ids, `title`'s first, then in role order; for `sheets`, `columns`, the mapped headers in the same order, and the `sheet`. `read` is `null` for an entry that isn't connected. The skill runs `switch check database:<name>` before any read (§5.44).

```json
{ "data": {
    "name": "clients", "action": "added", "state": "known",
    "parent": { "type": "area", "id": "area-2m7c4h8n", "notion": "9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d" }
} }
```
`action` is `added`, `id-recorded`, `connected`, `known`, `ignored` or `unchanged` (nothing written); `parent` only for `add` without `--id`.

Errors: `USAGE`, `INPUT_UNREADABLE`, `INPUT_INVALID`, `UNKNOWN_ID`, `DATABASE_NOT_FOUND`, `DATABASE_EXISTS`, `PARENT_NOT_PUBLISHED`, `BRAIN_CONFIG_INVALID` (`brain.json` would fail its schema).
