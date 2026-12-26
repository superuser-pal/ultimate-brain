# The weekly run's pull (before it publishes)

`brain sync render` publishes only behind a pull at most 3 hours old (brain-sync [references/publishing.md](../../brain-sync/references/publishing.md)), so an edit the user made in Notion is never written over. The weekly run reads and plans, and **applies nothing**: the user's edits stay for the next catch-up, and render leaves out each value they changed.

Only when this run publishes: unattended with `publish: ask`, or when step 2 couldn't read Notion, skip all of this. When this session already pulled, use that plan while it is current. Otherwise, after step 9's commit:

The folder: in a scheduled run, `brain status`'s `run_folder`; otherwise a new folder beside `weekly_snapshot`, `<base>.pull-<run id>/`. Never reuse an earlier run's folder: its files count as old. Step 2's snapshot of this skill is another file and doesn't count.

1. **With `brain status`'s `notion_token.path` `program`:** `brain sync pull --output <folder>/pull/snapshot.json`, and read only its summary lines. What it settles first (a write an earlier publish never heard back from) it records in the notes: commit those paths with the publish (SKILL.md, "Publishing" step 3). On `NOTION_READ_INCOMPLETE` nothing it read counts: stop the pull (below). On `NOTION_TOKEN_NOT_IN_USE`, take step 2, saying its message unless `details.reason` is `not-set`. A Codex run with no token doesn't pull on a schedule: it doesn't start.
2. **With `agent`, in a scheduled run:** the same command, `brain sync pull --output <folder>/pull/snapshot.json`. While its `data.calls` isn't empty, make every call it lists, `input` exactly as given, all side by side, and run it again, as in SKILL.md step 2: it makes the snapshot from the replies the product saved, so you copy and type none. On `NOTION_READ_INCOMPLETE`, stop the pull (below).
   **With `agent`, in a session:** read and save as brain-sync's references/by-hand.md "Pull" says, one query at a time, each reply saved as soon as it comes back, before the next query, in `<folder>/notion/`. An inline reply is not a Notion read failure: save it whole. When you can't save one as it was returned, never retype it: stop the pull (below). Then `brain sync snapshot --input <folder>/notion --output <folder>/snapshot.json`.
3. **Plan** once: `brain sync plan --input <the snapshot> --output <folder>/pull/plan.json`: it saves the plan and prints its counts, so you save, open and copy nothing. Stop there: no `sync apply`.
4. **Render** every item of this run with `--plan <folder>/pull/plan.json`. With `notion_token.path` `program`, add `--output <folder>/pull/render-1.json` (a new name each time), the file `brain sync publish --render` takes. With `agent`, the row and the Areas go to Notion with the calls in [publish-calls.md](publish-calls.md), and `brain sync record` ends it: without that the week isn't published, and the run isn't complete.

One command per call, with no shell variable (`W=…`, `$?`): a scheduled run refuses the whole call. A refused command is no reason to stop the pull: send the plain command.

A refusal's message names its next step; take it once. Where that step is `sync apply`, when a reply can't be saved as returned, or when a read fails, stop and publish nothing: no row, no Area. The report stays committed, and the next catch-up publishes it. That is an allowed end; only a read that fails is a failure (`Notion read`). `record` already ran with `publish` true, so write the `weekly` line again: the pairs of `record`'s line, as `brain log find weekly week=<week>` shows its last one, given as `key=value` arguments (no file, no stdin), your `failures` as you gave them to `record` (a failed read adds `Notion read` and one to `failed`), and `published=no`:

```sh
brain log weekly - mode=unattended week=2026-W51 coverage=complete actions=3 doubtful=0 cleaned=2 targets=1 queued=0 changes=12 failed=1 failures="Notion read" published=no notes_read=40 seconds=610
```

Commit only the month's log file (`log: weekly <week> not published`). Unattended, the outcome line is `Run outcome: incomplete.`, and ends `not published: the next catch-up publishes it`.

A weekly review published as a Documents row in 0.15.x stays there as history: render skips it (`HISTORY`).
