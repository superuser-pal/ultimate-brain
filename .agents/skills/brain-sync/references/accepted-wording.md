# Accepted wording (Documents, Reports; decision 0054, spec/cli.md §5.14.7)

The whole mechanism of accepted wording, steps 1 to 9. SKILL.md's Pull, Apply and Push steps and other skills name these steps as brain-sync "Accepted wording" step N.

**In a Spanish space** (`notion.language` is `es`), the names here are the English ones: every query and write takes the space's own, from `names` in `brain sync properties` (for Tasks, the mapped ones).

Notion Brain Assistant writes a promoted Document's body or a report's proposed refresh inside Notion. Only text the user **accepted** (the **Accept** button on Documents ticks **Accepted** and sets **Accepted at**; Accept write-up and Accept refresh before 0.9.1) comes back to Git, exactly. This section is the whole mechanism; brain-catch-up orders it.

1. **Which pages.** With Documents on, the promoted Documents; with Reports on, the Report rows (Documents, Origin Report, a `vw-` Brain ID; on the Inbox with Kind Report in a space not yet on migration 0019). **Get them from the CLI: `brain sync wording --json`** (spec/cli.md §5.14.11). It lists every `candidate` by `id`, `kind` (`document` for a promoted or workflow Document, `report`), `page_id` and `notion_body` (the hash recorded at the last publish, or `null`), even one an answer withholds, and gives `since`: `null` when there is none, with `no_since` naming why (`no_last_synced`, `no_baseline`). With no candidate, read no page for wording.

   **Never open, `cat`, `grep`, `sed`, `head` or list a note's or a report's file** for the candidates, their `origin`, `last_synced` or baselines, or their Git body, and never compare a page's text with the Git body by hand: `sync plan` makes every comparison (step 4). A file read this way fails the session's no-file-read check (spec/eligibility.md §7, §10).

   Then select the rows whose **Accepted** is ticked **or** whose last edit is at or after `since` (all of them when `since` is `null`), and keep those whose Brain ID is a candidate's `id`:
   - **From the Documents rows you read in Pull step 2** (or that `sync pull` saved in its `notion/` folder), when it read every row (Documents is on), from no cut-off (its `reads` entry in the pull record has no `since`), and that read is complete (you followed `next_cursor` from the first page until it was null and every page came back; a page that failed and was read again with its own cursor counts) and you have Brain ID (an empty one counts), Accepted and `last_edited_time` for every row. Don't query Documents again.
   - **Otherwise query the Documents database** with that filter (no filter when there is no `since`), following `next_cursor` to the end: when the read stopped before the end, or you didn't read one of the three on some row. Never take a partial read as the whole: a row on a page you didn't read could be a draft to protect.
   - In a space not yet on migration 0019, **always query the Inbox rows of Kind Report** this way: Pull step 2 doesn't read every one of them with its Accepted box.

   Use only rows read in this run, never an earlier run's (spec/cli.md §5.14.7). This changes which rows you select, not what you read: step 2 below still reads each selected page, and the re-reads before apply and publish stay.
2. **Read each page** and put its row, with a `wording` object, in `rows.json` (Pull step 3, formats.md): `accepted`, `accepted_at`, `page_edited_at` (the page's `last_edited_time`), `pending_revision` (a toggle titled exactly "Proposed revision" or "Revisión propuesta" is on the page), `pending_refresh` (a toggle titled exactly "Proposed refresh · based on Notion" or "Actualización propuesta · según Notion"), and `body_markdown`. Read the body as "Reading a body" below says.
3. **Convert the blocks** (the block read, when "Reading a body" sends you to it) to Markdown, leaving out the two toggles above: paragraph → its text; headings → `#`, `##`, `###`; bulleted and numbered items → `- ` and `1. ` (nested by two spaces); to-do → `- [ ]`/`- [x]`; quote → `> `; callout → `> ` plus its icon, a space and its text; toggle → `<details>`, `<summary>title</summary>`, its children, `</details>`; code → a fenced block with its language; divider → `---`; link → `[text](url)`; bold, italic, strikethrough, inline code → `**`, `*`, `~~`, `` ` ``; a page or database mention → `[title](notion-page:<page id>)`; a date mention → its text, by "Dates in a page's text" below. Lay the blocks out as "Reading a body" says (one blank line between blocks, the items of one list on consecutive lines) and end with exactly one newline. A block this list does not name (embed, synced block, table, column) means you set `unconvertible: true` and `body_markdown: null`; never guess. Never trim or "tidy" the text.
4. **Plan, then show.** The plan holds the arrays `accepted_wording`, `wording_waiting`, `wording_held` and `clear_accepted`. Attended: for each `accepted_wording` item show the user the exact change as a diff of the whole file (the Git body, read with `brain query --read <id>` and never from the file, against `markdown`) with its Document or report and `diff` counts, and import after a yes. Show only what `--read` returns: a withheld note gets no Git text (say "the brain's current text is withheld" and show Notion's text with the `diff` counts), and text the user excluded comes back blank (spec/cli.md §5.13.1). So the diff you show can differ from what the import writes: the import replaces the whole Git body with `markdown`, so the text the diff leaves out is replaced too. Say that plainly in one line: "the import replaces the whole text with the accepted one; text this diff doesn't show is replaced too" (a no leaves the page accepted and the Git body unchanged; say "skipped"). Name each `wording_waiting` row with its reason in plain words ("edited after you accepted: click Accept again", "a Proposed revision is still on the page", "accepted but has no time: click Accept again", "emptied page") and each `wording_held` of `UNACCEPTED_DRAFT` or `UNCONVERTIBLE_BLOCK` not at all (they only stop a publish from overwriting the page).
5. **Verify, then apply.** Just before `sync apply`, re-read every `accepted_wording` page (the same fields, `body_markdown` read again as "Reading a body" says, compared with the item's `fingerprint`). If Accepted is no longer ticked, `Accepted at`, `page_edited_at` or the fingerprint of `body_markdown` differs from the item's, or a proposal toggle appeared, leave the item out with `--hold <note id>` and put it on the Needs you line as "changed since I looked: click Accept again". An item the user said no to gets `--hold` too. The others go in one file outside the brain, given to `sync apply` (brain-sync step 6) as `--verified <file>`: `{ "verified": [ { "note": "<note id>", "fingerprint": <the item's>, "page_edited_at": <the item's> } ] }`. Never edit `plan.json`. A held item's page is still protected from a publish. An item the CLI fails (`UNVERIFIED`, `GIT_CHANGED`, `INVALID_REPORT_SHAPE`, `KIND_MISMATCH`, `NOTION_ID_MISMATCH`) goes on the Needs you line with its reason; nothing was written for it.
6. **After a publish or an import, record the read-back.** After you write a Document's or report's body (create, or a refresh) and after an import, read the page back once with the Markdown read and convert it ("Reading a body"; the block read only when the reply can't be converted), hash the text with `shasum -a 256` on a file holding exactly those bytes, and add `"@notion_body": "sha256:<hex>"` to that page's record (formats.md). (The page's body is the one thing you read back after writing: the CLI needs it, because what Notion returns is not byte-equal to what was sent.)
7. **Clear Accepted** for each `clear_accepted` item and each applied `accepted_wording` item: re-read the page (its body as "Reading a body" says, compared with the item's `fingerprint`); only if Accepted is still ticked with the **same** Accepted at, the same `page_edited_at`, no proposal toggle, and a body that hashes to the item's `fingerprint`, untick Accepted and clear Accepted at through the MCP. Otherwise leave the page alone; the next run plans it afresh. Skip a `clear_accepted` entry the CLI dropped (a failed update, a conflicted row).
8. **Rows with no baseline** (attended only), both states: a `wording_waiting` `NO_BASELINE` row (the page is **accepted**) and a `wording_held` row with reason `NO_BASELINE` (not accepted). Show Notion's text beside Git's (read with `brain query --read <id>`; a withheld note shows no Git text, so say so and offer nothing) as a full diff: the page is a Document or report published before 0.8.0, or its baseline was lost. **Adopt Notion** is offered only on the accepted one, which has a real Accepted at: after the user confirms the diff, re-read the page as in step 5 against the row's `adopt` object, and add it to the `--verified` file with `adopt`'s `fingerprint` and `page_edited_at` and `"adopt": true`. Nothing else imports it. On a page that is not accepted, say: "click Accept, then catch up again". **Adopt Git:** never rewrite a Notion body; show the Git text for the user to paste into the page. Record nothing; the next run finds them equal and records the baselines itself.
9. **Publish.** `sync render --changed --plan plan.json` already holds the body of every note named by a waiting, held or accepted row (`skipped`, `WORDING_PENDING`): never work around it, and never write a body to a page that row names. **Only the text waits** on a page that is not accepted (every row naming it has `"accepted": false`): its item still comes with its properties (Origin, Project, Area, Asked in…) and `body: null`; write those properties, read nothing back and add no `@notion_body`. An accepted page gets no item at all: any write would move its edit time and make the Accept look stale.

## Reading a body (spec/cli.md §5.14.14)

Steps 2, 5, 6 and 7 and the checks before a publish or a refresh read a Document's or report's body. Read it with the **Markdown read** (`API-retrieve-page-markdown`), which is a fraction of the size of the block read (`API-get-block-children`). Both must give the same `body_markdown`, byte for byte, so convert the reply as below. A v2 reply is first made the v1 text (notion-markdown.md). Never guess: anything the table doesn't take means you read the page with the block read and convert its blocks as step 3 says.

**The text's layout** (both reads): between two blocks one blank line, except between two blocks that are each a list item (`- `, `1. `, `- [ ] `) or a toggle: one line break. A list item's children follow it, two spaces deeper per level. A toggle is `<details>`, `<summary>title</summary>`, its children (converted as at the top of the page, not indented, no blank line between them), `</details>`, each on its own line. Leave out an empty paragraph. End with exactly one newline.

**From the Markdown reply (v1 text), line by line:**

| The reply | Write |
|---|---|
| `#`, `##`, `###`, `- `, `- [ ] `, `- [x] `, `> `, `---` | the same |
| a numbered item `2. ` (any number) | `1. ` |
| a list item's children, one tab deeper | two spaces deeper |
| `<callout icon="E" …>`, exactly one line one tab deeper, `</callout>` | `> E text` (no `icon`: `> text`) |
| `<details>` (or `<details color="c">`), `<summary>title</summary>`, children one tab deeper, `</details>` | the toggle's layout above |
| a code block fenced by three backticks | the same, its lines as they are |
| `<empty-block/>` | an empty paragraph (left out) |
| `{color="c"}` at the end of a line | left out |
| `<span color="c">x</span>`, `<span underline="true">x</span>` | `x` |
| `<br>` | a line break |
| `\` before the backslash, `*`, `~`, the backtick, `$`, `[`, `]`, `<`, `>`, `{`, `}`, the vertical bar or `^` (not in code) | the character alone |
| `<mention-page url="URL">Title</mention-page>`, `<mention-database url="URL">Name</mention-database>` | `[Title](notion-page:<id>)`: the last 32 hexadecimal digits of the URL, written `8-4-4-4-12` |
| a date mention | its text, by "Dates in a page's text" |
| a toggle with one of the four proposal titles of step 2, in either language | left out with its children; set `pending_revision` or `pending_refresh` |

**Read it as blocks instead** when the reply has `truncated: true` or any `unknown_block_ids`, is in neither form, or holds anything else: a toggle heading (`{toggle="true"}`), `####`, children under a block that isn't a list item or a toggle, a callout of more than one line or with an icon that isn't one emoji, a four-backtick fence, a table, columns, an equation, an image or other media, a child page or database, a synced block, any other tag (a user mention, a `<page>`…), an unescaped `$`, a `[^` citation, a mention URL without 32 hexadecimal digits, or a date written from its block (a named zone).

**Use the Markdown text only where it matches.** Hash it as step 6 says and compare it with the hash its step names: step 2 and the checks before a publish or a refresh with the candidate's `notion_body` (step 1); steps 5 and 7 with the item's `fingerprint`. It matches when the hash is equal for the text above, or for the same text laid out as before 0.22.0 (every block, an empty paragraph and a toggle's children included, joined by one blank line, a toggle's first line `<details><summary>title</summary>`), or, for a page recorded before 0.18.0, with its date tags ("A page read before"). Use the matching text. **When nothing matches, or there is no hash to compare (no baseline), read the page with the block read and use that text**: a changed page, an import and a page with no baseline always rest on the blocks. Step 6's read-back compares with nothing: record the Markdown text's hash when the reply converts, else the block read's.

## Dates in a page's text

The one rule for every read of a page's text (spec/cli.md §5.14.7, "Date mentions"): a Document's or report's body, a meeting's minutes, summary and transcript, an Inbox capture, a checked row, a task page kept as a document.

**Write a date mention as its `plain_text`.** The block read (`API-get-block-children`) gives it. The Markdown read (`API-retrieve-page-markdown`) gives a tag: write the same text in its place, so both reads give one Markdown:

| Markdown read | Written as |
|---|---|
| `<mention-date start="2026-11-14"/>` | `2026-11-14` |
| `<mention-date start="2026-11-14" startTime="10:30" timeZone="Etc/GMT-1"/>` | `2026-11-14T10:30:00.000+01:00`: start, `T`, startTime, `:00.000`, the offset |
| `<mention-date start="2026-11-14" end="2026-11-16"/>` | `2026-11-14 → 2026-11-16` |
| `<mention-date start="2026-11-14" startTime="22:00" end="2026-11-15" endTime="01:15" timeZone="Etc/GMT-1"/>` | `2026-11-14T22:00:00.000+01:00 → 2026-11-15T01:15:00.000+01:00` |

- **The offset:** an `Etc/GMT` name has its sign **reversed** (`Etc/GMT-1` is `+01:00`, `Etc/GMT+5` is `-05:00`); `UTC` is `+00:00`. For a **named zone** (`Europe/Madrid`) never work it out from memory: read the block that holds the mention with the block read and write the item's `plain_text`. Only for a block the block read doesn't reach, use the zone's offset on that day, each end its own.
- **A tag with any other attribute:** write its block's `plain_text` the same way. If that block can't be read, a Document's or report's body is `unconvertible: true`; in any other reading the tag stays as it is.
- Read `<date … />`'s `start-time`, `end-time` and `time-zone` as `startTime`, `endTime` and `timeZone`; every other v2 form is made the v1 text first ([notion-markdown.md](notion-markdown.md)). Emphasis on a mention stays around its text (`**2026-11-14**`). A date typed as text (`14 Nov 2026`) and a tag inside code stay as they are.

**A page read before.** A page read before 0.18.0 may be recorded with the tags, and a date's form alone is never an edit. When such a page holds a date mention and its text doesn't match the record, make the text once more with each date mention as the Markdown read gives it (the tag, byte for byte; nothing else different) and compare again:

| The record | It matches when |
|---|---|
| `@notion_body` of a Document or report | the text's hash is the candidate's `notion_body` from `brain sync wording` (step 1) |
| a source (minutes stored whole, a capture, a checked row, a task page) | `brain note new --dry-run`, the item with `replaces`, skips it as `DUPLICATE_SOURCE` |
| an extract | `brain source extract-plan --previous` gives `transcript_changed: false`, the summary and the transcript both with the tags |

- **It matches:** the page is unchanged. Use that text, with the tags, everywhere in this run.
- **It doesn't:** the page changed. Use the text without the tags, and don't analyse a changed line that differs only in how a date is written.

Never rewrite what Git holds to change a date's form.
