Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.20 `brain modules` (0048)

```text
brain modules
brain modules on <module>
brain modules off <module>
```

`brain modules list` is the same command as `brain modules` (an alias, CC-156): same output, and `command` is `modules` in the envelope.

Lists or switches the optional modules of schema §12: `domains`, `orgs`, `documents`, `reports`, `tasks`, `planning` and, from 0.18.0, `factories`. Core has no switch. `knowledge` is retired in 0.16.0 (0099): it isn't listed, and `on knowledge` or `off knowledge` is `USAGE`, as for an unknown module, with a message that says decisions and questions now show on project and area pages.

**`brain modules`** writes nothing:
```json
{ "data": { "modules": [
    { "name": "orgs", "on": true, "default": true, "databases": ["orgs"], "missing": [] },
    { "name": "documents", "on": false, "default": false, "databases": ["documents"], "missing": ["documents"] },
    { "name": "reports", "on": false, "default": false, "databases": ["documents"], "missing": ["documents"] },
    { "name": "tasks", "on": false, "default": false, "databases": [], "missing": ["tasks"] }
] } }
```
One item per module, in the order above. `on` follows schema §12 (all `true` except Domains and Factories when the block is absent). `databases` lists the module's `notion.databases` keys; `missing` lists those whose id is empty, and `tasks` when `notion.tasks.database` is empty. So the skill knows which Notion steps a module still needs before it can work.

**`on` / `off`** set `modules.<module>` to `true` or `false` in `brain.json`. When the block is absent it is written first with every key `true` except Domains, and without `factories` (as `brain upgrade` does), then the switch is applied. `brain.json` is validated and written as JSON with 2-space indent and a trailing newline. Nothing else changes: no note, no Notion page, no database id. Switching a module to the state it is already in writes nothing (`changed: false`). Logs `modules - "<module>" state=on|off` when it changes. `data` = `{ "module": "documents", "on": true, "changed": true, "missing": ["documents"] }`.

**Reports needs Documents (0071).** A report is a Documents row, so `on reports` also sets `documents` to `true`, and `off documents` also sets `reports` to `false`; the other two switches (`on documents`, `off reports`) touch only their own key. `data` then adds `"also": [{ "module": "documents", "on": true }]` (or `reports`, `false`), absent when nothing else changed; `changed` is true when either key changed, `missing` is the named module's, and each changed key logs its own `modules` line. In the list, `reports` lists `documents` in `databases` (and in `missing` while its id is empty), and a `brain.json` that still has `reports: true` with `documents: false` (written by hand, or before 0.9.1 and not yet upgraded) shows `reports` as `on: false`: Reports counts as off until Documents is on (schema §12).

**Factories (0.18.0, 0113 §1).** Its list item also has `"asked"`: `true` when `modules.factories` is present. Its `databases` is `["factories"]`, and `missing` also has `tasks.factory` while `notion.tasks.properties.factory` is empty and Tasks is on.
- `on factories` sets the key to `true` and, in the same write, gives every `repos` entry that has no Factory one (§5.16's rules, in `repos` order). `data` adds `"factories": ["fac-7k2m9q4x"]`, the ids made. Run again, it makes the missing ones, if any.
- `off factories` writes `false` even when the key was absent (that is the recorded "no", linked-repos.md §1.2): then `changed` is `true`, with `on` false before and after. It deletes no entry.
- The skill then follows `notion/modules/factories.md`, sets `notion.databases.factories` and `notion.tasks.properties.factory` with `config set`, publishes the rows, and writes each Factory's first overview.

Turning a module on in Notion is the skill's job, with the user: it follows the module's steps in `notion/modules/<module>.md` (Notion AI prompts for its databases, buttons and layouts by hand, then `config set` for each id), and the next catch-up uses the module. Turning one off deletes nothing (schema §12).

**Language** (0.24.0, [language.md](../language.md)): the human lines are in the brain's language; a module's name and the keys in `missing` are what `brain.json` holds, the same in both.

Errors: `USAGE` (an unknown module, `core`, or `on`/`off` without one).
