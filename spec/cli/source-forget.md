Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.59 `brain source forget` (0.23.0, CC-669; decisions [0055](../../decisions/0055-domains-capture-and-review.md), [0077](../../decisions/0077-trust-repair-in-0-13-0.md), [0123](../../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2, [0150](../../decisions/0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) §2; capture-and-review §5.4)

```text
brain source forget <src-id|key> [--dry-run]
brain source forget --from <switch> [--dry-run]
```

Takes what a pull brought in out of every answer, pack, view and report, and keeps the next pull from bringing it back. It reuses the exclusion of capture-and-review §5: one forget record per input in `_suppressions/`, then the existing cleanup proposal for the notes built on it. It calls no app, and turns no switch off: stopping new reads is `switch off` (§5.44) or `pull rule --remove` (§5.46.1), which the session asks about in the same question as the forgetting, when the request is for a whole app, names the app or the guide, wants the item gone from everywhere, or wants no more of the kind. After the yes, the switch goes first. It asks nothing the request already answers.

**What it forgets.** Exactly one of:
- `<src-id>`: a source with `pulled_by` (schema §4), any version of the item. An id that names no source → `UNKNOWN_ID`; a source with no `pulled_by` → `INPUT_INVALID` at `/id`: a meeting or a capture is left out with **Meeting only** (§5.23), a note is kept off Notion and packs with `reach` (schema §4).
- `<key>`: the `source_key` of a pulled source, `app:<app>/…` or `notion:<page id>`. A key no pulled source has → `UNKNOWN_ID`.
- `--from <switch>`: every source whose `pulled_by` is `<switch>`: `gmail`, `drive`, `slack`, `teams`, `calendar` or `database:<name>`. Any other value, or none, or `--from` with an id → `USAGE`. A switch with no source forgets nothing and writes nothing.

**The input** of a source is its lineage (capture-and-review §5.1): its `source_key`, or for `notion:<page id>` the page id. Every source with that lineage, every version of the item, is in the record's `full_copies`.

**What it writes**, as one operation, after `RECOVERY_NEEDED` and `SUPPRESSIONS_UNREADABLE` are checked (§3.5):
- for each input with no forget record yet, one record appended to `_suppressions/<file>.json`, `{ input, records: [ … ] }` as §5.23 defines it: `{ "kind": "forget", "version": 0, "passages": [], "full_copies": [<src ids>], "written": <now>, "status": "active" }`. `<file>` is the input with every character other than a letter, a digit, `.`, `_` or `-` written as `%` and its two hex digits, upper case (`app:gmail/18c2…` → `app%3Agmail%2F18c2…`), so the name is valid on macOS and Windows; a Notion page id is its own name, the file §5.23 writes. The file's `input` field, not its name, says which input it is;
- the derived views, regenerated (`brain views`, §5.9), as `source extract` does;
- one `source-forget` log line with the counts (`inputs`, `sources`), never a title.

All of it is written or none of it (§3.6); the skill commits.

An input that already has a forget record is listed in `already` and nothing is written for it, so forgetting twice writes nothing the second time. A forget record is never removed or edited but for its `status` (capture-and-review §5.3): the brain has no command that brings a forgotten item back.

**What follows from the record**, by the rules already in force (capture-and-review §5.1 to §5.4, eligibility.md):
- every source of the input is restricted whole: `query`, `recall`, `reflect`, `pack`, the local server and `index.md` leave it out, whatever the record's status;
- a claim resting on the input as a whole source is restricted; a note with no other support, or with text that names no passage, is restricted whole until its cleanup item is decided; a claim also citing another input stays;
- a report written before `written` is withheld until it is refreshed (§5.13.1);
- `pull plan` counts the input's items as `forgotten` and never returns them (§5.46.2 step 3).

**Then the session** runs `source cleanup-propose --input <input>` (§5.26) for each input forgotten, and asks its items as one question (capture-and-review §7.5). A note resting on several of them is in the first proposal only, whose item names each (`inputs`); an input left with nothing else to ask answers `PENDING_EXISTS` with that proposal, and one whose clean-up the user turned down answers `TURNED_DOWN` and is not asked again (§5.26). Accepted knowledge changes only on those answers.

**What stays**, which the session says in one line: the source's file in the brain's folder, and its text in Git history and the backup (the brain never rewrites history); the item in the app it came from; a pack already uploaded, until it is made again and the old one deleted in the app; a Notion page's history.

```json
{ "data": {
    "forgotten": [ { "input": "app:gmail/18c2f4a9b0d1e3f5", "file": "_suppressions/app%3Agmail%2F18c2f4a9b0d1e3f5.json", "sources": ["src-3m7q2w9k"] } ],
    "already": [], "views": [], "dry_run": false
} }
```

`--dry-run` returns the same `data`, with `dry_run: true`, and writes nothing.

Errors: `USAGE`, `UNKNOWN_ID`, `INPUT_INVALID`, `SUPPRESSIONS_UNREADABLE`, `RECOVERY_NEEDED`. macOS and Windows: no difference; Claude Code and Codex call the same command.
