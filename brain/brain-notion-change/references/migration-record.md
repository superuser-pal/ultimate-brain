# The record of a Notion migration

Git's history doesn't hold what changes in Notion. So each step of a migration is recorded in the brain, in `_migrations/<NNNN>.json`: what changes, what was there before, whether it was done, and how to undo it. Only `brain migration record` writes the file (spec/cli/migration.md §5.53). One migration is open at a time.

## Each step, in this order

1. **Before the write,** record the step as planned and commit it (`migration <NNNN>: step <n>`):
   `brain migration record <NNNN> --input <file>` with
   ```json
   { "step": { "what": "Rename Summary to About on Projects", "who": "agent", "target": "<the property's id>",
               "before": "Summary", "undo": { "by": "agent", "how": "Rename About back to Summary, by the property's id" } } }
   ```
   - `who` and `undo.by` are `agent`, `notion-ai` or `you`. `target` is the id of what changes.
   - `before` is what the undo needs: `null` when nothing was there, and for a text over 2,000 characters, with the undo saying that Notion keeps it in the page's version history.
   - `undo` is the migration's own. A migration from before 0.21.0 gives none, so work it out: added, take it out; renamed, rename it back; moved to the trash, restore it; rewritten, put `before` back. `null` only when there is no undo, and `what` says so.
2. **Write in Notion,** and read it back.
3. **Record how it went:** `{ "step": { "n": 2, "state": "done" } }`, or `failed` when it changed nothing. Commit.

A step the user or Notion AI does is recorded when you give its prompt, and `done` when its check passes. **After the last step:** `{ "outcome": "applied" }`, then the template version (SKILL.md, Migrate step 5). Every step must be `done`.

## One that stopped halfway

`brain status` names it. Before anything else in Notion's structure, `brain migration show <NNNN>`, then:
1. **Read the target of each `planned` or `failed` step in Notion.** The change is there: `done`. What was there `before` is there: still to do. Anything else: show both values and ask.
2. **Ask one question:** `Migration 0034 stopped after 2 of 5 steps. Continue, or undo it?`
   - **Continue:** the steps left, in the migration's order, as above.
   - **Undo:** the `done` steps, from the last to the first, each with the user's yes. Read each first: one that no longer holds what the migration wrote was changed since, so show it and ask; never write over it. Record each as `undone`, and a planned step that never wrote as `failed`. At the end `{ "outcome": "undone" }`, and the template version back to the record's `from` when the migration had set it. Name what has no undo and stays.

**"Undo Notion migration 0034"** on an applied one is the same, the newest first.

`MIGRATION_RECORD_INVALID`: the file can't be read. Write nothing over it: offer to bring it back from Git.
