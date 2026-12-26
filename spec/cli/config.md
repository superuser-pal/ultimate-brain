Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.3 `brain config`

```text
brain config get [<dot.path>]
brain config set <dot.path> <json-value>
brain config unset <dot.path>
```

Reads or edits `brain.json` (used by the connect-notion skill). `get` without a path returns the whole file. `set` parses `<json-value>` as JSON (`'"abc"'`, `8`, `{"a":1}`), sets it at the path (creating intermediate objects), validates the result against brain.schema.json, then writes. `schema_version` cannot be set (`INPUT_INVALID`). From 0.20.0, a `set` or `unset` whose result changes `settings.switches` is refused with `INPUT_INVALID`, naming `brain switch on|off` (§5.44): a switch is turned on only by the user's yes, never by a settings write. A `set` or `unset` of `databases`, or of a path under it, is refused the same way, naming `brain database` (§5.47): the registry holds your answers and each database's tag check.

**Language** (0.24.0, [language.md](../language.md)): the line `set` and `unset` print and their warnings about `AGENTS.md` are in the brain's language. The path and the values are shown as `brain.json` holds them.

```sh
brain config set notion.databases.projects '"2c4e6a80-1b3d-4f50-9a7c-8e6d4b2a0f13"' --json
```
```json
{ "data": { "path": "notion.databases.projects", "previous": "", "value": "2c4e6a80-1b3d-4f50-9a7c-8e6d4b2a0f13" } }
```

**`notion.template_version`** (0078, from 0.14.0): the four-digit number of the last Notion migration the user's space includes, as a string (`'"0024"'`; schema §12, [setup.md](../setup.md) §9). Written by brain-connect-notion from the Template version line in the System callout on the space's top page (decision 0085), and by brain-notion-change after it applies a newer migration. Anything but four digits fails the schema (`INPUT_INVALID`).

**`settings.weekly.max_usd`** (0.24.0, CC-716), the weekly review's spending limit: a `set` of exactly this path records the amount and changes nothing else, and warns `LIMIT_BELOW_COST` when it is under what a run is known to cost (schedule.md §5.21.13).

**`settings.style`** (0081, from 0.14.0; schema §12). A `set` whose path is `settings`, `settings.style` or a path under it (`settings.style.length`) also rewrites the brain's style block (§5.3.1) from the result, after `brain.json` is written, and `data` gains `files`: `[ { "path": "AGENTS.md", "action": "created" | "updated" | "removed" | "unchanged" | "skipped" } ]` (`created` when a block is added, `removed` when one is taken out). Any other path leaves `AGENTS.md` alone and has no `files`. A symbolic `AGENTS.md` is `OUTSIDE_ROOT` before any write, `brain.json` included. `AGENTS.md` missing, or its rules or style markers missing, out of order or duplicated: `brain.json` is still written, `AGENTS.md` is `skipped` with warning `AGENTS_BLOCK_NOT_FOUND`, and `brain upgrade` restores the file. `config` never commits; the skill commits both files.

```sh
brain config set settings.style '{ "preset": "simple" }' --json
```
```json
{ "data": { "path": "settings.style", "previous": null, "value": { "preset": "simple" },
            "files": [ { "path": "AGENTS.md", "action": "created" } ] } }
```

**`unset`** (0.16.0, 0096, 0099) removes the key at the path. It is plumbing for the 0.16.0 Notion migration, which removes `notion.databases.review`, `notion.databases.decisions` and `notion.databases.questions` (run with a 0.16.x CLI from 0.22.0, §5.15), and for going back to an earlier version, which removes the keys that version can't read ([skills-delivery.md](../skills-delivery.md) §8.1, CC-663, CC-687); it is not a user setting. The result is validated against brain.schema.json, then written, and `data` = `{ "path", "previous" }`, where `previous` is the removed value. **Idempotent**: a path that does not exist (a key, or an object on the way to it, already absent) is success with `"previous": null` and writes nothing, so a migration step that stopped partway can be run again. `schema_version` cannot be unset (`INPUT_INVALID`). A `settings.style` path rewrites the style block as `set` does.

```sh
brain config unset notion.databases.questions --json
```
```json
{ "data": { "path": "notion.databases.questions", "previous": "9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d" } }
```

Errors: `INPUT_INVALID` (value not JSON, result fails schema, `schema_version`), `USAGE` (`get` on a path that does not exist; a malformed path), `OUTSIDE_ROOT` (a symbolic `AGENTS.md` on a `settings.style` write).

**The language settings** (0.24.0, [0181](../../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §8; [language.md](../language.md) §1). `settings.language` and `notion.language` take `"en"` or `"es"`.
- A `set` or `unset` of `settings.language` rewrites the brain's style block and returns `files`, as a `settings.style` path does: in Spanish the line for the agent (language.md §6) comes before the style lines. Setting it and unsetting it leaves `AGENTS.md` as it was, byte for byte.
- A `set` or `unset` that would change the language of a connected space (an id in `notion.databases`) is refused with `INPUT_INVALID` and writes nothing. No key means English.

```sh
brain config set settings.language '"es"' --json
```
```json
{ "data": { "path": "settings.language", "previous": null, "value": "es",
            "files": [ { "path": "AGENTS.md", "action": "created" } ] } }
```

#### 5.3.1 The style block and the style lines (0081)

The brain's `settings.style` (schema §12) reaches the agent as text in the instructions it reads every session: a **style block** in the brain's `AGENTS.md`, and a **style paragraph** in each linked folder's instruction block (§5.12). Both are made of the **style lines**, one per dial whose effective value isn't Standard's, in the order explain, length, directness:

| Dial | Level | Style line (normative) |
|---|---|---|
| explain | `expert` | `Don't define terms: the user knows them.` |
| explain | `plain` | `Use plain words and no jargon. When a term is needed, explain it with a short example the first time you use it.` |
| length | `short` | `Keep answers short: show at most five items at a time, say how many more there are, and show them when the user says "more".` |
| length | `full` | `Give full answers: the details and the reasons, not only the outcome.` |
| directness | `answer-first` | `Put the answer or the next action on the first line. In work with several steps, say where the user is ("step 3 of 5") in every reply.` |

`some`, `normal` and `context-first` have no line: they are the agent's ordinary behaviour. **No style lines** (Standard, `style` absent or `{}`, or every dial set to Standard's level) means **no block and no paragraph**, and a command that writes them removes one written before.

**The style block** in the brain's `AGENTS.md`, `{lines}` being the style lines, each as `- <line>`:

```markdown
<!-- ultimate-brain:style:start -->
## How to answer me

Written by `brain` from `settings.style` in `brain.json`; edits inside this block are overwritten. To change it, ask in this brain ("talk to me more simply", "shorter answers", "go back to normal"). It shapes your own words only: show text a command returns, such as a report, exactly as it is.

{lines}
<!-- ultimate-brain:style:end -->
```

- **Where:** right after the rules block's end marker `<!-- ultimate-brain:rules:end -->`, before the structure block when there is one (§5.8.1), outside the rules block, which `brain upgrade` copies byte for byte from the template (§5.15 step 1). A new block is inserted as one blank line and then the block, directly after the end marker's line, so the text that followed the marker (the blank line and `## My rules` in the template) follows the block's end marker unchanged. An existing block (both style markers, once each, in order) is replaced in place. Removing a block deletes its lines and the one blank line before its start marker, so adding and then removing it leaves the file's bytes as they were.
- **Written by** `brain config set` on a style path (§5.3) and `brain upgrade` (§5.15 step 1a). `brain init` writes none: a new brain is Standard.
- **Not written** when `AGENTS.md` is missing or a symbolic link, or its rules markers or style markers are missing, out of order or duplicated (warning `AGENTS_BLOCK_NOT_FOUND`, as §5.15 step 1). A style block whose start marker comes before the rules block's end marker is out of order. Nothing outside the style markers changes.
- `brain lint` does not check the style block: it is written from `brain.json`, and `brain upgrade` rewrites it.

**The style paragraph** in a linked folder's instruction block (§5.12), with the same lines, each as `- <line>`:

```markdown
The user's response style, from the brain's `settings.style`. It shapes your own words only; show text a command returns exactly as it is.
{lines}
```

The style is changed only from a session in the brain; a linked folder takes the change the next time its block is written: by `brain link` there, and from 0.13.0 by `brain upgrade` for a project registered in `brain.json` `repos`, whose upgrade writes what `brain link` would (0077 §4, CC-184).

**In a Spanish brain** (0.24.0) the block and the paragraph have the language line first, also with every dial at Standard, and their opening sentence names `settings.style` and `settings.language` in place of `settings.style`. Nothing else in them changes.
