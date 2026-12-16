# Publish only behind a current pull (spec/cli.md §5.14.4)

The one rule for every skill that writes the brain's pages to Notion with `brain sync render`. A publication needs the plan of a pull that is **at most 3 hours old**, so an edit the user made in Notion is read before the brain writes over it. The CLI refuses anything else (`PULL_REQUIRED`).

1. **Did this session already pull?** Use that pull's `plan.json` while it is current, for any number of publications: after a catch-up, the catch-up's plan. Don't pull again for each one.
2. **Otherwise pull first:** commit what you wrote, then run brain-sync's Pull, steps 1 to 8, its apply included, and keep its `plan.json`.
3. **Publish** with `--plan <plan.json>` on every render: `brain sync render --changed --plan <plan.json>`, or `--ids <id>,… --plan <plan.json>`. Then write, record and commit as brain-sync's Push says.
4. **When the pull fails** (Notion can't be reached, a database can't be read to its end), publish nothing. The notes stay in Git and the next publication sends them: say so in one line.

With `settings.publish: ask`, ask before step 2: a no needs no pull.

**`LOCAL` in `skipped`:** the user keeps that note on this computer. Nothing to do, and never send it another way (brain-apply references/local-note.md).

**Renders without a plan.** Three, and no other:
- `--preview`: to look at or show what would be sent. Its payloads are never written to Notion.
- `--pending <render.json>`: the pending relations of an earlier render of this publication, from the saved `data` of its reply, not the whole reply. Repeat with each new reply's `data` until none is left. `--changed --plan <plan.json>` again does the same.
- `--first`: the brain's first publication, while nothing of it is in Notion (brain-setup's seeding).

**Never edit `plan.json` or `snapshot.json`.** What a run decides about an item is an option of `sync apply` (`--verified`, `--hold`: accepted-wording.md step 5).

## When a command refuses

Each of these has a next step: take it once, and report only if it is refused again. `details.reason` is in the reply.

| Code | Reason | Next step |
|---|---|---|
| `PULL_REQUIRED` | `NO_PLAN` | render again with the current pull's `--plan`; with none, pull (step 2) |
| | `NO_RECORD`, `TOO_OLD` | pull again (an unattended catch-up: its unattended.md, step 6) |
| | `OTHER_SNAPSHOT` | there is a newer pull: render `--changed` with its plan; without that plan, pull again |
| | `APPLY_UNFINISHED` | run the same `sync apply` again, with the same options, then render |
| | `OTHER_PLAN` | render with the plan applied last |
| | `NOT_FIRST` | the brain has pages in Notion: pull, then `--plan` |
| `SNAPSHOT_INCOMPLETE` | | read each database in `details.missing` to its end, save its replies, run `sync snapshot` again |
| `SNAPSHOT_NOT_CURRENT` | `NOT_RECORDED`, `PUBLISHED_SINCE` | read Notion again: an old snapshot can't be planned |
| `PLAN_INVALID` | `EDITED` | save `sync plan`'s `data` again as it came, or plan again |
| | `OTHER_OPTIONS` | run `sync apply` with the options in `details.options` |
| | `NO_BINDING`, `OTHER_BRAIN` | pull again, in this brain |
| `PLAN_OTHER_SNAPSHOT` | | plan the newest snapshot; without it, pull again |
| `PLAN_STALE` | `BASELINE_CHANGED` | `sync plan` again on the same snapshot, and show what changed |
| | `OTHER_PLAN` | use the later plan |
| `PLAN_APPLIED` | | nothing is missing: go on with the publication |
