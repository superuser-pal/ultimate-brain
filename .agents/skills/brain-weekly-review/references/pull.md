# The weekly run's pull (before it publishes)

`brain sync render` publishes only behind a pull at most 3 hours old (brain-sync [references/publishing.md](../../brain-sync/references/publishing.md)), so an edit the user made in Notion is never written over. The weekly run reads and plans, and **applies nothing**: the user's edits stay for the next catch-up, and render leaves out each value they changed.

Only when this run publishes: unattended with `publish: ask`, or when step 2 couldn't read Notion, skip all of this. When this session already pulled, use that plan while it is current. Otherwise, after step 9's commit:

1. **Read** as brain-sync's Pull step 2 says, one query at a time, each with its `filter_properties` ("Only what the plan reads": the ids come from the data source's schema, not the database's). Step 2's snapshot of this skill is another file and doesn't count.
2. **Save each reply as soon as it comes back, before the next query.** An inline reply (shown in the conversation, however long) is written whole with your file tool (Write in Claude Code); an inline reply is not a Notion read failure: save it whole. When you can't save one as it was returned, never retype it: stop the pull (below). Save the replies and snapshot as its step 3 says, in a new folder beside `weekly_snapshot`, `<base>.pull-<run id>/`: the replies in `notion/` (with this skill's tools: **an inline reply**'s text whole as shown, from its first `{` to its last `}`: nothing added, left out, reordered or re-indented. **A reply your agent saved to a file** ("Output has been saved to …", `<persisted-output>`) is copied with `jq -c . <that file> > <folder>/notion/<name>`, the identity filter and nothing else (a scheduled run has no `cp`). Either is the reply as returned; picking fields out of a reply, or writing rows from it, is retyping.), then `brain sync snapshot --input <folder>/notion --output <folder>/snapshot.json`. Never reuse an earlier run's folder: its files count as old.
3. **Plan** once: `brain sync plan --input <folder>/snapshot.json`, its `data` saved as `<folder>/plan.json`. Stop there: no `sync apply`.
4. **Render** every item of this run with `--plan <folder>/plan.json`.

A refusal has its next step in publishing.md's table; take it once. Where that step is `sync apply`, when a reply can't be saved as returned, or when a read fails, stop and publish nothing: no row, no Area. The report stays committed, and the next catch-up publishes it. That is an allowed end; only a read that fails is a failure (`Notion read`). `record` already ran with `publish` true, so write the `weekly` line again: the pairs of `record`'s line, as `brain log find weekly week=<week>` shows its last one, given as `key=value` arguments (no file, no stdin), your `failures` as you gave them to `record` (a failed read adds `Notion read` and one to `failed`), and `published=no`:

```sh
brain log weekly - mode=unattended week=2026-W51 coverage=complete actions=3 doubtful=0 cleaned=2 targets=1 queued=0 changes=12 failed=1 failures="Notion read" published=no notes_read=40 seconds=610
```

Commit only the month's log file (`log: weekly <week> not published`). The outcome line ends `not published: the next catch-up publishes it`.

A weekly review published as a Documents row in 0.15.x stays there as history: render skips it (`HISTORY`).
