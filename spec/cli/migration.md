Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.53 `brain migration`: the record of a Notion migration (0.21.0, decision [0123](../../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §6)

```text
brain migration record <NNNN> --input <file|->
brain migration show [<NNNN>]
```

The agent applies a Notion migration through its own connection (§1: the CLI calls nothing), and Git's recovery point doesn't reach Notion. So each write in Notion has a record in the brain: what was to change, what was there before, whether it was done, and how to undo it. CC-456 builds the two commands and `brain status`'s reading of the record (§5.2); the skill's words are brain-notion-change's (CC-527).

**The file** is `_migrations/<NNNN>.json`, committed, one per migration, written only by `record`:

```json
{ "format": 1, "migration": "0034", "file": "0034-a-new-property.md", "from": "0033",
  "started": "2027-01-10T09:00:00Z", "ended": null, "outcome": null,
  "steps": [
    { "n": 1, "what": "Add the property Stage to Projects", "who": "agent", "target": "<the data source's id>",
      "before": null, "undo": { "by": "agent", "how": "Remove the property Stage from Projects" },
      "state": "done", "at": "2027-01-10T09:01:10Z" },
    { "n": 2, "what": "Rename Summary to About on Projects", "who": "agent", "target": "<the property's id>",
      "before": "Summary", "undo": { "by": "agent", "how": "Rename About back to Summary, by the property's id" },
      "state": "planned", "at": "2027-01-10T09:01:30Z" } ] }
```

- `from` is the template version before it (`null` when unknown). `who` and `undo.by` are `agent`, `notion-ai` or `you`. `before` is the value the undo needs, `null` when nothing was there; a text longer than 2,000 characters isn't kept, and the undo then says where Notion keeps it (the page's version history).
- `undo` is `null` only when the step can't be undone, and `what` says so. A migration written from 0.21.0 on states each step's undo; for an earlier one, the agent derives it: added → removed, renamed → renamed back, moved to the trash → restored, rewritten → `before`, an option added by hand → removed by hand.
- `state` is `planned`, `done`, `failed` or `undone`. `outcome` is `null` while the migration runs, then `applied` or `undone`.

**`record`** takes one of three inputs, and refuses any other with `INPUT_INVALID`:
- `{ "step": { … } }`: adds the step with the next `n`, or updates the one whose `n` it gives. The first one for a migration makes the file. An update may change only `state`, `before` and `undo`.
- `{ "outcome": "applied" }`: every step must be `done`.
- `{ "outcome": "undone" }`: every step with an undo must be `undone` or never done (`failed`).

It stamps `at`, `started` and `ended`. A file that exists and can't be read is `MIGRATION_RECORD_INVALID` (5): nothing is written over it. `data` is the file, and `show` prints it, or with no number `{ "migrations": [ { "migration", "outcome", "done", "steps" } ] }`.

**The order of a write:** the step is recorded `planned`, with `before`, and committed, **then** the agent writes in Notion, reads it back, and records `done` or `failed`. The order is 0146's for a publication: intent first, so a session that dies between the two leaves a step to check and never an unrecorded write. A step you or Notion AI does is `planned` when you get its prompt and `done` when its check passes.

**A migration that stopped halfway** has a record with `outcome` `null`. `status` names it (§5.2), and the next session, before anything else on Notion's structure:
1. reads in Notion the target of each `planned` or `failed` step, and settles it: the change is there → `done`; `before` is there → still to do; anything else → asks you, with both values;
2. asks one question: **continue**, or **undo**.
   - **Continue:** the steps left, in order, as the migration says. Then `outcome` `applied` and the template version (brain-notion-change, Migrate step 5).
   - **Undo:** the steps done, from the last to the first, each with your yes, as any write in Notion's structure. Each is read first: a target that no longer holds what the migration wrote was changed since, so it is shown and asked, never written over. Then `undone` for the step; at the end `outcome` `undone`, and `notion.template_version` back to `from` when the migration had set it. A step with no undo is named in the report as what stays.

An applied migration is undone the same way ("undo Notion migration 0034"), the newest first. While a record is open, no other migration starts, and `brain upgrade` goes on: it writes nothing in Notion.

The record holds Notion ids and a few property values of your space, in your own brain, as `brain.json` does. A pack, a problem report or an answer never reads it.

Errors: `USAGE`, `INPUT_UNREADABLE`, `INPUT_INVALID`, `MIGRATION_RECORD_INVALID`.
