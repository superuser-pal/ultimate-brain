# "Take that out of my brain": forgetting something pulled in

For an email, a file, a message, a calendar event or a database row that a pull brought in, and for everything one app brought in. It leaves every answer, view, report and pack, and the next pull doesn't bring it back. **There is no way back,** so it needs one clear yes. The contract is spec/cli/source-forget.md. A scheduled run never does it.

**Something else was meant?**
- A meeting or a capture: tick **Meeting only** on it in Notion; the next catch-up proposes the clean-up.
- A note that should stay in the brain but off Notion and out of packs: [local-note.md](local-note.md).
- A memory or a rule: brain-query references/memory.md.

## Steps

1. **Find it.** `brain query --candidates "<the user's words>" --types source --json`, then `--read` the likely ones. A pulled source has `pulled_by` and `source_key` in its frontmatter. Name it by title, date and app, and ask when more than one fits. A source with no `pulled_by` can't be forgotten this way (above). For a whole app: `gmail`, `drive`, `slack`, `teams`, `calendar`, or `database:<its name>`.
2. **Look first:** `brain source forget <src id> --dry-run`, or `brain source forget --from <app> --dry-run`: `forgotten` lists what it would take out, with every version. Nothing there, and nothing in `already`: say the brain holds nothing from it, and stop.
3. **Ask once,** with what stays. For a whole app, or when the user doesn't want more of the kind, offer first to stop new ones: `brain switch off <app>`, or `brain pull rule <app> --remove` to drop its rule. Forgetting doesn't turn the app off.
   ```
   Take "Quote approval" (email, 12 Nov) out of your brain for good? No answer, report or pack will use it again, and a pull won't bring it back. This can't be undone.
   What stays: its file in the brain's folder and its Git history and backup, the email in Gmail, any pack you already uploaded (make it again and delete the old one), and the history of a Notion page that used it.
   ```
4. **After the yes:** the same command without `--dry-run`. Then for each `input` in `forgotten` **and in `already`**, `brain source cleanup-propose --input "<input>"`: it proposes what to remove from the notes built on it. `already` holds what an earlier session forgot, perhaps without getting this far: `NOTHING_TO_CLEAN` means that one is finished, and `PENDING_EXISTS` names a clean-up that still waits; ask that one in step 5 too. It can be another item's, which already asks about that note. `TURNED_DOWN` means the user said no to that clean-up: don't ask it again. Add `--again` only when the user asks for it.
5. **Ask the clean-up as one question,** across all those proposals: each item lettered, Remove, or Keep where the list allows it (SKILL.md, "Each kind of question", a cleanup `review_notes`). Name every input in an item's `inputs`: one answer holds for all of them. Until it is answered, a note that rested only on the forgotten item stays out of answers. "Later" leaves it waiting.
6. **Finish** as SKILL.md step 4 says, the commit naming no title: `forget: <n> items`. A report written before is withheld until it is refreshed: offer it when the user uses that report. End with one line: `Forgotten: <n>. <n> notes cleaned, <n> wait. Its file, Git history and the original stay.`

Never quote a forgotten item afterwards, in the report or later in the chat.
