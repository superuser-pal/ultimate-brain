Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.13 Notion's Markdown v2 (0.22.0, CC-404)

Notion serves a page's text as Markdown in two forms: its enhanced Markdown (**v1**), now deprecated, and Notion-flavored Markdown (**v2**). This section says how every skill that reads or writes a page's text as Markdown reads either form as **the same text**, so that nothing the brain recorded reads as edited when Notion moves a page to v2. The skills convert: the CLI reads no page (§1, decision 0015), and no rule of `src/` changes (below, "What the CLI reads"). CC-270 (page bodies read as Markdown) inherits this section.

**Notion's documentation, read on 2026-12-17.** No page shows a last-updated date; the newest Notion-Version they name is `2026-12-01`.
- [Migrate to Notion-flavored Markdown](https://developers.notion.com/guides/data-apis/migrate-to-notion-flavored-markdown): the table of v1 forms and their v2 forms, `markdown_version`, the warning codes.
- [Notion-flavored Markdown](https://developers.notion.com/guides/data-apis/notion-flavored-markdown) (the v2 format) and [Enhanced Markdown](https://developers.notion.com/guides/data-apis/enhanced-markdown) (the v1 format).
- [Retrieve a page as Markdown](https://developers.notion.com/reference/retrieve-page-markdown), [Update a page as Markdown](https://developers.notion.com/reference/update-page-markdown) and [Working with Markdown content](https://developers.notion.com/guides/data-apis/working-with-markdown-content): the reply `{ "object": "page_markdown", "id", "markdown", "truncated", "unknown_block_ids", "warnings"? }`, and `include_transcript`.

What they say: a request picks the form with `markdown_version` (`v1` or `v2`; a query parameter on the read, a body parameter on a write; any other value is a `400`). Without it, the `Notion-Version` header decides: `2026-03-11` and older read and write v1; `2026-12-01` reads and writes v2 and refuses `v1` with a `400`. Notion plans to retire v1 on every version and will post the date in its changelog at least three months ahead; no date is given yet. A write in v2 that holds a v1 tag (`<details>`, `<mention-date>` …) is converted and answered with a warning `deprecated_tag`; `warnings` comes only on a synchronous update.

#### Which form each read asks for, while both exist

| Connection | The form it reads | Why |
|---|---|---|
| The local Notion MCP (`@notionhq/notion-mcp-server`, the integration token) | **v1** | its version 2.6.2 sends `Notion-Version: 2026-03-11` for `API-retrieve-page-markdown` and `API-update-page-markdown` and offers no `markdown_version` input, so a skill can't ask for v2 through it. If the person set a `Notion-Version` in `OPENAPI_MCP_HEADERS`, that header wins for every tool, and a `2026-12-01` there reads v2 |
| The hosted Notion MCP (recommended by brain-connect-notion) | **not established** | it was not connected for this contract (no new connection, decision 0118), and Notion's pages above don't say which form its fetch returns. The end-to-end run's scenario `r-markdown-form` (since 0.22.0) records it on the release's candidate |
| The block read (`API-get-block-children`) | blocks | not Markdown: unchanged by this section |

So a skill never asks for a form: it reads what its tool returns and recognizes the form by the reply (below). Once Notion retires v1, every Markdown read is v2 and this section still holds.

#### The inventory: every Markdown read and write of the skills

The skills' text is the fork's (`.agents/skills/` is its snapshot). "Unchanged" names why.

| Skill file (step) | What it reads or writes | Today | Contract | What changes |
|---|---|---|---|---|
| brain-sync references/accepted-wording.md (steps 2, 3, 5, 6, 7) | a Document's or report's body, `body_markdown`; its re-reads and read-back | blocks (step 3's conversion) | §5.14.7 "Blocks to Markdown" | from 0.22.0 the Markdown read, made the same text and fingerprint as the block read, which stays for what the reply can't give (§5.14.14, CC-270); a v2 reply is first made the v1 text |
| brain-sync references/accepted-wording.md ("Dates in a page's text") | the date rule every reading uses | Markdown v1 (`<mention-date …/>`), v2's `<date … />` named | §5.14.7 "Date mentions" | the v2 attribute names (`start-time`, `end-time`, `time-zone`) join the table, read as `startTime`, `endTime`, `timeZone` |
| brain-ingest references/notion.md ("What counts as minutes", the source body's rules 1 to 6) | a meeting's minutes, the user's notes, a thin summary's transcript | the MCP's Markdown (v1, or the hosted form) | capture-and-review §3.4, §4.2 | a v2 reply is first made the v1 text (below), then rules 1 to 6 apply as they are |
| brain-ingest references/selection.md (§2 step 1) | the summary (its For the brain and Scope toggles kept whole) and the transcript of a meeting or capture | the MCP's Markdown | capture-and-review §3.4, §4.1, §4.2 | as above; the toggles reach `extract-plan` in the v1 form |
| brain-ingest references/minutes.md (§2, §3) | the transcript the agent writes minutes from | the MCP's Markdown | capture-and-review §3.4.2 | as above |
| brain-ingest references/checked.md (step 1) | a checked row's body, edits included | the MCP's Markdown | capture-and-review §12.5 | as above |
| brain-ingest references/task-document.md (step 1) | a task page kept as a document | the MCP's Markdown | capture-and-review §13.3 | as above |
| brain-ingest references/desktop.md, the Inbox capture (its text, summary and Transcript toggle) | a capture's text | the MCP's Markdown | capture-and-review §12.5 | as above |
| brain-weekly-review references/row.md, brain-catch-up references/weekly-ticks.md | a Weekly row's labelled to-dos and Your note lines | the MCP's Markdown or blocks | [weekly-review.md](../weekly-review.md) | as above: `- [ ]` and `- [x]` are the same in both forms; a v2 `<todo checked="…">` is read as the v1 to-do |
| brain-ingest references/notion.md (Publish), brain-query references/report.md, brain-sync SKILL.md (Push) | Documents, Inbox and report bodies; the Project brief, Decision log and Area brain brief sections | written as blocks (sections through the block API only, decision 0043) | §5.14.4 | unchanged: a block write |
| brain-ingest references/minutes.md (§3 step 5, the drop-folder row of §3.4.3) | the minutes appended to a meeting; a Meetings row's Transcript toggle (`brain minutes row`'s `body`) | blocks through the block API; the row "with its paragraphs as children" | capture-and-review §3.4.2, §3.4.3; §5.37 | unchanged when written as blocks; a Markdown write follows "What a skill writes" below |
| brain-ingest references/checked.md (step 3) | a checked row's page from `source check`'s `body` | "through the MCP" | capture-and-review §12 | plain Markdown, the same in both forms; "What a skill writes" below |
| brain-workflow SKILL.md (step 9), references/notion.md, references/overview.md; brain-repos SKILL.md | the Workflow, Work record and Overview toggles, a repo's toggle | `toggle.markdown` appended as blocks | connected-workflows.md | unchanged: a block write of the CLI's text |

`src/` reads a Markdown form in four places, and none changes: the Scope and For the brain toggles (`extract-plan`, capture-and-review §4.1), the fingerprints (`@notion_body`, §5.14.7), a source's `content_hash` (§5.5) and an extract's `transcript_hash` (capture-and-review §4.2). Each reads the text in the brain's form, below.

#### The brain's form: the v1 text

What Git holds was read in v1 (or from blocks), and **what Git holds is never rewritten** (§5.14.7, "A page read before"). So the text every reading starts from is the **v1 text** of the page: a skill that gets a v1 reply uses it as it is, and a skill that gets a v2 reply makes the v1 text from it by the table below, then writes each date mention by §5.14.7, then follows its reading's own rules (a source body's rules 1 to 6, a transcript's one block a paragraph, the toggles kept whole). A page read in v1 and unchanged reads, from v2, as the same bytes: the same `@notion_body`, the same `content_hash`, the same `transcript_hash`, the same toggles, and no file of the brain changes.

| What | v1 (the brain's form) | v2 (read as the v1 text) | In the docs |
|---|---|---|---|
| bold, italic, strikethrough | `**x**`, `*x*`, `~~x~~` | `<b>x</b>`, `<i>x</i>`, `<s>x</s>` | both |
| underline | `<span underline="true">x</span>` | `<u>x</u>` | both |
| inline code | `` `x` `` | `<code>x</code>` | both |
| inline color | `<span color="c">x</span>` | the same | both |
| a toggle | `<details>`, then `<summary>title</summary>`, then each child one tab deeper, then `</details>`, each on its own line | `<toggle>`, the title on the next line, a blank line, the children not indented, `</toggle>` | both (v2's line layout from its table and its container rule) |
| a toggle heading | `## title {toggle="true"}`, then each child one tab deeper | `<toggle heading="h2">`, then the title, a blank line, the children, `</toggle>` (`h1` to `h3` alike) | both |
| a block's color | `text {color="c"}` at the end of the block's first line (`# Heading {color="blue"}`) | the block's own tag with `color`: `<p color="c">`, `<h1 color="c">`, `<todo checked="false" color="c">`, `<quote color="c">`, the text on the next line, then the closing tag | both (v2's line layout from its table) |
| children | one tab deeper than the parent | inside the parent's tag, not indented; list items nested by spaces (two under `-`, three under `1.`), read as one tab each | both |
| between two blocks | one line break | a blank line; two items of one list stay on consecutive lines | both |
| a line break inside a block | `<br>` | `<br />`, or `\` at the end of the line | both |
| an empty block | `<empty-block/>` | `<p />` | both |
| escapes, outside code | `\` before each of `` \ * ~ ` $ [ ] < > { } | ^ `` in text | `\<` only; every other character is written as itself. Made the v1 text by keeping v2's `\<` as it is (it is already v1's escape) and escaping each other v1 character in text, never in a tag, a to-do's box (`- [ ]`) or inside code | both; that v2 escapes nothing but `<` is the migration table's own note |
| a page mention | `<mention-page url="URL">Title</mention-page>` | `<mention url="URL">Title</mention>` | both; that both forms carry the same URL is **not established** (below) |
| a database mention | `<mention-database url="URL">Name</mention-database>` | `<mention url="URL" type="database">Name</mention>` | both; the URL as for a page |
| a date mention | `<mention-date start="…" end="…" startTime="…" endTime="…" timeZone="…"/>` | `<date start="…" end="…" start-time="…" end-time="…" time-zone="…" />` | both (v1's `endTime` is in CC-402's read of a synthetic page, not in v1's page). **Both are written as the date's text by §5.14.7's table**, so the tag's form never reaches a record |
| a callout | `<callout icon="E" color="c">`, its lines one tab deeper, `</callout>` | `<callout icon="E" color="c">`, its lines not indented, `</callout>` | both, read again on 2026-12-17 for CC-270 (§5.14.14): v1's page shows the form, v2's spec an example |
| a to-do | `- [ ] x`, `- [x] x` | the same; with a color, `<todo checked="true\|false" color="c">` | both |
| a meeting-notes block | `<meeting-notes readOnlyViewMeetingNoteUrl="URL">` holding `<summary>`, `<notes>` and `<transcript>`, each child one tab deeper | `<meeting-notes view-url="URL">` holding `<meeting-notes-section-summary>`, `<meeting-notes-section-notes>` and `<meeting-notes-section-transcript>` | both name the tags; neither shows a whole example, so the line layout of both is **not established** |
| a transcript left out | not shown | `<meeting-notes-section-transcript>` holding a text that starts `Transcript omitted.` when the read did not set `include_transcript: true` | v2 only; the local MCP's read says the same of its own placeholder |

**Forms not established.** Notion's pages don't show these, so a skill never guesses them:
- whether a page or database mention carries the same `url` in v1 and v2;
- a user mention: v1 writes `<mention-user url="URL">Name</mention-user>`, v2 `<mention url="user://ID" />` with no name, so v2 can't give the v1 text;
- the line layout of a meeting-notes block in either form, and whether v2 puts a title line in it;
- a column, a table, a synced block, an embed, a bookmark and an `<unknown …/>` block (v2 writes a block it can't express as `<unknown url="…" alt="…" />`);
- an agent, group or data-source mention.

A reply that holds one of these, where its reading needs the text, is read as in "Neither form" below. A meeting-notes block is the exception that is settled: every reading drops its wrapper tags and their indentation and reads only what its sections hold (capture-and-review §3.4), so its layout changes no text.

**The transcript.** A skill that needs a meeting's transcript reads it with `include_transcript: true` (both MCPs offer it). A section that holds only the placeholder `Transcript omitted.` is not a transcript: it is never stored, quoted or numbered, and the meeting is read as having none (selection.md's blocker) until a read with the transcript succeeds.

#### Recognizing the form, and neither form

A reply is **v1** when it holds a v1 form and no v2 form, and **v2** when it holds a v2 form (a tag of the v2 column, or a blank line between two blocks outside code) and no v1 form. A reply with neither (plain text and lists on consecutive lines) is the same text in both. A reply that holds forms of both, or a form of neither column, or one of the forms not established above where its reading needs the text, is **neither form**: it is never guessed.
- A Document's or report's `body_markdown`: `unconvertible: true`, held by §5.14.7's row 2 (accepted: `UNCONVERTIBLE_BLOCK`; not accepted: `wording_held`), as an unconvertible block is today.
- Any other reading (a meeting, a capture, a checked row, a task page, a Weekly row): the input is a **blocker** of that run: nothing is written for it, it stays Ready, and it is named under Needs you: "<page>: Notion gave its text in a form the brain doesn't read yet. Nothing was taken in; it waits for the next catch-up." Attended and scheduled alike.
- Given to the CLI unconverted, a v2 summary doesn't read as a lean one: `extract-plan` finds its For the brain lines outside a toggle and stops with `SELECTION_UNREADABLE` (`ok: false`), so nothing can be written from it.

#### A page read before

A page read before 0.22.0 holds its record in the v1 text, so a v2 reply made the v1 text by the table matches it when the page is unchanged: no second form is tried. §5.14.7's rule for a date (a record made with the tag) still applies after the table, as it does to a v1 reply. When neither matches, the page did change, as before. A record in neither form (a mix) reads as a change, §5.14.7's known limit.

#### What you are shown (0.23.0, CC-662)

The v1 text is the brain's form: what Git records, fingerprints and `extract-plan` read. It is not what a person reads. When a skill gives a page's text to the person in its reply (a meeting's summary, a toggle, a row's body, minutes), it gives the **shown text**, made from the v1 text (a v2 reply is made the v1 text first, by the table above), and no tag of either column reaches it:

| In the v1 text | In the shown text |
|---|---|
| a toggle: `<details>`, `<summary>title</summary>`, its children one tab deeper, `</details>` | the title, then its children, each one tab less deep; the three tag lines are left out |
| a toggle heading: `## title {toggle="true"}` and its children | `## title`, then its children, each one tab less deep |
| a callout, a meeting-notes block and its `<summary>`, `<notes>` and `<transcript>` sections | what they hold, each one tab less deep; their tag lines are left out (as capture-and-review §3.4 reads them) |
| `{color="c"}` at the end of a block, `<span color="c">x</span>`, `<span underline="true">x</span>` | the text alone (`x`) |
| a page or database mention | its title |
| a date mention | its text, by §5.14.7 (already so in the v1 text a skill reads) |
| `<br>` | a line break in the same block |
| `<empty-block/>` | an empty line |
| a v1 escape outside code (`\[`, `\<`, `\*` …) | the character itself |
| a tab of a list item left after the above | two spaces, so a nested list stays nested |
| one line break between two blocks | a blank line, so each block reads as its own paragraph; two items of one list stay on consecutive lines |
| headings, lists, to-dos, `**`, `*`, `~~`, links, code | as they are; inside code nothing changes, a tag included |

A form not established (above) is never guessed: the reply says that part of the page can't be shown yet and names the page. The shown text is for the reply only: it is never written to the brain, a source, a run's temporary file or Notion, and reading a page to show it takes nothing in, changes no row and leaves the page and its record as they are. Outside the shown text, a reply that has to name a form names it in words ("a v2 toggle") or in code.

#### What a skill writes

The skills write a page's text as **blocks** (the table above): nothing they write changes. A write made as Markdown (a page created through an MCP that takes Markdown, such as `source check`'s row or `brain minutes row`'s Meetings row) sends only forms both versions read the same, plain Markdown (headings, lists, to-dos, paragraphs, `**`, `*`, links), and a toggle in the form of the version its tool writes: `<details>` with `<summary>` to a v1 write, `<toggle>` to a v2 one. A `deprecated_tag` warning in a write's reply means a v1 tag reached a v2 write: Notion converted it, so the page is right and the write is never sent again. The skill names it in the run's report ("<page>: Notion converted a v1 tag in what I wrote"). A write never adds anything this contract doesn't already allow (no new property, block or database).
