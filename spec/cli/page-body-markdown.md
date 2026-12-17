Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.14 Page bodies read as Markdown (0.22.0, CC-270)

A Document's or a report's body (`body_markdown`, §5.14.7) is read with the **Markdown read** (`API-retrieve-page-markdown`), not the **block read** (`API-get-block-children`). The block read of one report body was about 46k characters of block JSON (CC-264's breakdown); its Markdown read holds the same text in a fraction of that. Both reads give **one text and one fingerprint**: §5.14.7's "Blocks to Markdown" stays the definition of `body_markdown`, and this section says how the Markdown reply gives that same text, and when the page is still read as blocks. The skills convert: the CLI reads no page (decision 0015), and nothing in `src/` changes. §5.14.13 holds: a v2 reply is first made the v1 text by its table.

**Where it applies.** brain-sync "Accepted wording" step 2 (the snapshot's read), step 5 (the re-read before apply), step 6 (the read-back after a publish or an import), step 7 (the re-read before Accepted is cleared) and the guards before a render and a refresh (§5.14.7, decision 0062). The other readings of a page's text (a meeting, a capture, a checked row, a task page, a Weekly row) read Markdown already and are §5.14.13's. **Not here:** a project's Project brief and Decision log and an area's Area brain brief are written through the block API with their toggles' block ids (decisions 0037, 0043): the read before that write needs the ids, which Markdown doesn't carry, so it stays a block read.

#### The layout of the text (normative, both reads)

"Blocks to Markdown" (§5.14.7) gives each block's text. Between two blocks, **one blank line**, except between two blocks that are each a list item (bulleted, numbered, to-do) or a toggle: one line break, so the items of one list are on consecutive lines. A list item's children follow it, two spaces deeper per level. A toggle is `<details>`, then `<summary>title</summary>`, then its children's lines, converted as at the top of the page and not indented, then `</details>`, each on its own line, with no blank line inside. An empty paragraph adds nothing. The text ends with exactly one newline; an empty page is the empty text. The end-to-end run's pull has read Documents in this layout since 0.19.0 (eval/e2e/lib/pull.mjs).

**The layout before 0.22.0.** §5.14.7 said only "blocks are joined by one blank line". A baseline recorded before 0.22.0 may hold that literal reading: every block, an empty paragraph and a toggle's children included, joined by one blank line, and a toggle's first line `<details><summary>title</summary>`, as §5.14.7 wrote it. A text compared with a recorded hash (below) matches when it does in either layout, as a date's form alone is never an edit (§5.14.7, "A page read before"); the matching text is the one the run uses.

#### From the Markdown reply to the text

A v1 reply, or a v2 reply made the v1 text (§5.14.13), is converted line by line:

| The reply (v1 text) | The text |
|---|---|
| a heading `#`, `##`, `###` | the same |
| `- `, `- [ ] `, `- [x] ` | the same |
| a numbered item `2. ` (any number; in a v2 reply a nested `a.` or `i.` too) | `1. ` |
| a list item's children, one tab deeper | two spaces deeper |
| `> text` (a quote) | the same; a `<br>` in it is a line break |
| `<callout icon="E" …>` holding exactly one line, `</callout>` | `> E text`; with no `icon`, `> text` |
| `<details>`, `<summary>title</summary>`, its children one tab deeper, `</details>` | the toggle's layout above |
| a fenced code block (three backticks and a language) | the same, its lines as they are |
| `---` | the same |
| `<empty-block/>` | an empty paragraph |
| `{color="c"}` at the end of a block's first line; `color` on `<details>` | left out |
| `**`, `*`, `~~`, `` ` ``, `[text](url)` | the same |
| `<span color="c">x</span>`, `<span underline="true">x</span>` | `x` |
| `<br>` in a paragraph | a line break |
| `\` before one of `` \ * ~ ` $ [ ] < > { } | ^ `` in text | the character alone (v1 escapes them; the block read's `plain_text` doesn't) |
| `<mention-page url="URL">Title</mention-page>`, `<mention-database url="URL">Name</mention-database>` | `[Title](notion-page:<id>)`: the id is the last 32 hexadecimal digits of the URL's path, written `8-4-4-4-12` in lower case |
| `<mention-date …/>` (v2: `<date … />`) | its text, by §5.14.7's "Date mentions" |
| a toggle titled exactly `Proposed revision` or `Proposed refresh · based on Notion`, with its children | left out; `pending_revision` or `pending_refresh` is true |

**Read as blocks instead.** A reply this table can't take is never guessed: the page is read with the block read, which gives the text as before 0.22.0 (and refuses an unconvertible block, §5.14.7's row 2, as before). That is a reply with `truncated: true` or a non-empty `unknown_block_ids`; a reply in neither form (§5.14.13); and a reply that holds anything the table doesn't name: a toggle heading (`{toggle="true"}`), a heading `####`, a block's children other than a list item's or a toggle's, a callout with more than one line or with an icon that isn't one emoji, a code fence of four backticks, a table, columns, an equation, an image or other media, a child page or database, a synced block, a table of contents, any other tag (a user, agent or data-source mention, a `<page>`, a custom block), inline math (an unescaped `$`), a citation (`[^`), a mention URL without 32 hexadecimal digits, and a date mention §5.14.7 writes from its block (a named zone, another attribute). A body with such a block costs both reads; the text is the block read's.

#### When the Markdown text is used

The Markdown text is used **only where it matches the hash its step compares it with**; anywhere else the page is read as blocks and the block text is used, as before 0.22.0. So a page that changed, an accepted import and a page with no baseline rest on the block read; the Markdown read decides only that a page is unchanged, which is the common case.

| Step | The hash it compares with | When the Markdown text doesn't match, or there is no hash |
|---|---|---|
| step 2, the snapshot's read | the candidate's `notion_body` (`brain sync wording`, §5.14.11) | the block read's text is `body_markdown` |
| the guards before a render and a refresh | the same `notion_body` | the block read decides, as §5.14.7 says |
| step 5, the re-read before apply, and step 7, the re-read before Accepted is cleared | the item's `fingerprint` | the block read's text is compared |
| step 6, the read-back after a publish or an import | none: the read-back makes the baseline | the Markdown text is recorded when the reply converts; otherwise the block read's |

A Markdown text matches when its hash is the one compared, in either layout, with each date mention as its text or, for a page recorded before 0.18.0, as its tag (§5.14.7, "A page read before"). A read-back recorded from the Markdown text is matched by the next unchanged read, which converts the same reply the same way; if the page then changes, the block read gives N and the page reads as changed, as it did.

**Known limit.** The text of a page whose Markdown text doesn't match is read twice (Markdown, then blocks): an unaccepted draft left in Notion costs both reads at each catch-up until it is accepted or undone. A baseline recorded in neither layout (an agent's own reading of §5.14.7 before 0.22.0) reads as a change, as a mix of date forms does: its page is held (row 11) until it is accepted or published again.

**Its live check** is the end-to-end run's scenario `r-body-markdown` (since 0.22.0): on the release's candidate the agent reads every published Document's and report's body by this section and names the read and the hash; each is the one the brain recorded, and an unchanged page needs no block read.

**Not changed.** `sync plan`, `sync apply`, `sync record`, `sync wording`, the snapshot's `wording` object and every hash (§5.14.7, "Four hashes") are as they were: the CLI can't tell which read gave a text. No baseline is migrated: a matching text is found by the comparison above, and a read-back records the next one.
