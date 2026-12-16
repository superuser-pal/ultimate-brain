# 0154 — An unnamed capture is known by its row

**Status:** Accepted
**Date:** 2026-12-15
**Release:** 0.21.0
**Amends:** [0150](0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) §2 (its rule also covers a capture with no text of its own) and, through it, [0032](0032-sources-beyond-meetings.md) and [0045](0045-review-in-one-row-fix-before-ingest.md)
**Keeps:** the file dedupe of 0032; one source for two captures with the same text of their own
**Amended by:** —

## Context
An Inbox row that holds only a file and keeps its default name has that name as its whole text. Two such rows have one text, so `note new` skipped the second as `DUPLICATE_SOURCE` (#635). On a synthetic brain the second row closed as a duplicate of the first, the run was complete, and its file was nowhere in the brain. A default name says nothing about what the row holds, so it can't show that two rows are the same.

## Decision
1. **A capture with no text of its own is known by its key,** as a pulled message is (0150 §2). "No text" is the `EMPTY_CAPTURE` check's (spec/cli/note-new.md): a blank body, or only a default name. A new one is a duplicate only when a source has the same `source_key`, the row's; a version (`replaces`) only when its text is that of the source it replaces.
2. **Notion's empty block is no text.** Notion's Markdown gives an empty line as `<empty-block/>`, alone on its line. The check reads such a line as blank. Any other mark (`#`, `-`, `***`, `<br>`, `&nbsp;`) is text: someone put it there.

3. **A capture that names a file is known by its key too,** whatever its text (amended 2026-12-16, CC-527, #708). "Names a file" is the same check's: a `file_name`, or a file of its batch attached to it. The skills name a file for every row that holds one (brain-v1.16.0), so the CLI can see it. Example: two rows named "Invoice", one with `january.pdf` and one with `february.pdf`, are two sources, each with its file.

**Not taken:** comparing every capture by its row. The same text captured twice would come in twice (0032).

**Design principles (0104):** one more case of an existing condition; no field, command or question is added. It costs the user nothing, and it is the same in both agents and on macOS and Windows.

## Consequences
- `spec/cli/note-new.md` §5.5, `spec/capture-and-review.md` §8; `src/lib/note-new.ts` and its tests.
- One file on two unnamed rows is one file, attached to the first; the second row is its own source with no file.
- Two rows with the same text and the same file are two sources, as two unnamed ones are; the file is attached to the first.
- **A limit:** the CLI takes the skill's word. Two rows with the same text whose files the skill doesn't name are still one source by their text.
- A row skipped before 0.21.0 comes in when it is set back to Ready.

## Evidence
- #635, #636 and the reproduction in CC-572's row.
- [Notion, Enhanced Markdown](https://developers.notion.com/guides/data-apis/enhanced-markdown), "Empty line", read 2026-12-15: `<empty-block/>` "must be on its own line. Plain empty lines are stripped out." The page doesn't say what a page with no block returns. No Notion call was made.
