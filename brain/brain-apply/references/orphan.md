# A page or a note that is gone (`orphan`, spec/capture-and-review.md §7.5)

One question per `orphan`, where it comes in `waiting`'s order, with its note's subject when it has one. Never say the page was deleted: a page the brain lost access to reads the same, so the first line names both, and **c** stays the recommendation.

**`no_page`**, a note whose page is gone from Notion:
```
The page of the project "Site relaunch" is gone from Notion, or the brain can no longer reach it (in the trash, deleted, moved, or no longer shared with the brain). Its note is still in the brain.
  a) archive the note too
  b) publish it again: a new page
  c) keep the note as it is (recommended: nothing is lost either way, and I won't ask again)
```
**a** is `fix` with `[{ "archive": true }]`, **b** `fix` with `[{ "publish_again": true }]`. Each is taken only once the brain's latest read of Notion is applied: an item `failed` with `READ_NOT_APPLIED` waits, so say "I'll do it after the next sync" and ask again then. A page that came back withdraws the question (`PAGE_BACK`).

**`no_note`**, a page whose note is gone from the brain:
```
The page "Ana Ruiz" in People names a note (per-7q2m4k9x) that is gone from the brain.
  a) move the page to Notion's trash
  c) keep the page (recommended: I won't ask again)
```
**a** is `fix` with `[{ "trash": true }]`: the apply hands back a `notion_writes` entry with `action: trash` (below).

**c** is `reject` for both: nothing changes, and the same page isn't asked about again. "Later" records nothing. An unattended run never answers one.

## The trash write

For an entry `{ proposal, database, page_id, action: "trash", expect: { "Brain ID": <id> } }`, never a blind send:
1. **Read the page** through the MCP. Already in the trash, or not found: settle `applied`. `expect` names the property as the user's space has it (`ID del cerebro` in a Spanish one). A page that has no property of that name, or whose value there is empty or another id: settle `stale`, and never trash it (it is not the page asked about).
2. **Otherwise** move it to Notion's trash (`in_trash: true`), read it back, and settle `applied` once it reads in the trash.
3. **An end you can't tell** (no answer, a read-back that fails): settle nothing. The proposal stays `edited`, and the next apply hands the same entry back, to be read first again.

Settle with `brain proposal settle`, as SKILL.md's "Notion writes" step 4 says.
