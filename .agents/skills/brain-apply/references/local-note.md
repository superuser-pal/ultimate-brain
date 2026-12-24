# A note that stays on this computer

"Keep this one on my computer", "don't put this in Notion", about a note: it stays off Notion, Claude Desktop's answers and the context packs. A session in the brain, or in a linked repo on this computer, still reads it. The contract is spec/eligibility.md §18 (decision 0157).

**Only on the user's word.** Never suggest it, never add or remove it on your own, and never in a run without the user. "Keep this one local" about a task is another thing: brain-workflow.

## Mark it

1. **Find the note** with `brain query --candidates "<its name>"`. Two that fit: ask which. During an ingest, mark it before the publish step.
2. **Write `reach: local`** as a line of its frontmatter, and change nothing else. It is the one line this skill writes in a note by hand: no command does it.
3. **The note is `reviewed`:** `brain mine <id> --field reach`, so the change counts as the user's.
4. **It is a source:** its transcript or meeting, its other versions, its attachments and a Document kept whole from it follow it. The notes drawn from it don't: name them and ask once whether they stay here too.
5. **It belongs to a project or Area:** `brain views`, so the Brief is written without it and can be published.
6. `brain lint`, then commit the note and what those commands changed: `local: keep a note on this computer`. Push per `settings.push`.
7. **Tell the user,** both limits every time, in plain words:
   - **The page:** with `notion` in its frontmatter, "It already has a page in Notion. That page stays there, as it is, until you delete it yourself." Never remove, archive or empty it. With no page: "It has no page in Notion."
   - **Other notes:** "Another note can still name its subject in its own words, and that note is still shared. Tell me if one should stay here too."

```
Done: "Close the Lisbon office" stays on this computer. I won't send it to Notion, Claude Desktop or a context pack.
It already has a page in Notion. That page stays there, as it is, until you delete it yourself.
Another note can still name its subject in its own words, and that note is still shared. Tell me if one should stay here too.
```

It still goes to the brain's private Git repository with every push: say so when the user asks where it is, or says it must never leave the computer.

## Share it again

On the user's word, take the line out, then steps 3, 5 and 6 (`local: share a note again`). The next publish sends it like any other note.

## Afterwards

- **Never write its title, its id or what it says** in the Catch-up row, the weekly review, a task or any other text for Notion. The commands refuse or leave out a link to it; none of them sees a name in plain prose.
- **A proposal about it** is decided here, in the session, as any other.

| A command answers | Do |
|---|---|
| `REPORT_STAYS_LOCAL`, from `report new` | the report is written and stays off Notion: say so, and offer a version without those notes |
| `LOCAL` in `skipped`, from `sync render` | nothing: it is as the user asked |
| `INPUT_INVALID`, from `weekly record`, for a line or proposal that names one | leave that line or proposal out, and run it again |
| `INPUT_INVALID`, from `sync tasks`, for a meeting, source, question or item that is local | no task is made from it. If the user wants one, ask for its words and use `--direct` |
| `INPUT_INVALID`, from `source check`, for an original that is local | show the changed text in the session instead of a row in the Inbox |
