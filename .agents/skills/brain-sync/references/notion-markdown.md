# Notion's two Markdown forms (spec/cli.md §5.14.13)

Notion gives a page's text as Markdown in two forms: **v1** (enhanced Markdown, deprecated) and **v2** (Notion-flavored Markdown). The brain's records hold the **v1 text**, so every reading of a page's text starts from the v1 text: a v1 reply is used as it is, a v2 reply is first made the v1 text by the table below. Then write each date mention by "Dates in a page's text" (accepted-wording.md), then follow your reading's own rules (a source body's rules 1 to 6, a transcript's one block a paragraph, the toggles kept whole). Never rewrite what Git holds; never "tidy" the text. Write the characters themselves: a reply's JSON escapes (`\u003c`, `\"`) are decoded first.

You don't choose the form: read what your Notion tool returns. The local Notion MCP reads v1; the hosted one may return either.

## Which form a reply is

- **v1:** it holds a form of the v1 column below and none of the v2 column.
- **v2:** it holds a tag of the v2 column, a blank line between two blocks outside code, a callout whose lines aren't indented, or list items nested by spaces, and no v1 form.
- Plain text and lists on consecutive lines with no tag: the same in both; use it as it is.
- **Neither form:** both columns in one reply, a tag in neither column, or a form under "Not known" below. Never guess: see "Neither form".

## v2 → v1

| What | v2 | write it as (v1) |
|---|---|---|
| bold, italic, strikethrough | `<b>x</b>`, `<i>x</i>`, `<s>x</s>` | `**x**`, `*x*`, `~~x~~` |
| underline | `<u>x</u>` | `<span underline="true">x</span>` |
| inline code | `<code>x</code>` | `` `x` `` (nothing inside it is escaped) |
| inline color | `<span color="c">x</span>` | the same |
| toggle | `<toggle>`, the title on the next line, a blank line, the children, `</toggle>` | `<details>`, then `<summary>title</summary>`, then each child on its own line one tab deeper, then `</details>`; each tag on its own line |
| toggle heading | `<toggle heading="h2">`, the title, a blank line, the children, `</toggle>` | `## title {toggle="true"}`, then each child one tab deeper (`h1` → `#`, `h3` → `###`) |
| colored block | `<p color="c">` / `<h1 color="c">` / `<quote color="c">`, the text on the next line, the closing tag | `text {color="c"}` / `# text {color="c"}` / `> text {color="c"}` |
| colored to-do | `<todo checked="false" color="c">`, the text, `</todo>` | `- [ ] text {color="c"}` (`checked="true"` → `- [x]`) |
| callout | `<callout icon="E" color="c">`, its lines not indented, `</callout>` | the same tag, its lines one tab deeper, `</callout>` |
| children | inside the parent's tag, not indented; list items nested by 2 spaces (`-`) or 3 (`1.`) | one tab deeper than the parent, per level |
| between two blocks | a blank line; two items of one list on consecutive lines | one line break, no blank line |
| line break inside a block | `<br />`, or `\` at the end of a line | `<br>` |
| empty block | `<p />` | `<empty-block/>` |
| escapes (outside code) | only `<` is escaped, as `\<` | v2's `\<` is already the v1 escape: keep it as `\<`, one backslash. Put `\` before each other one of these that is text: the backslash, `*`, `~`, the backtick, `$`, `[`, `]`, `>`, `{`, `}`, the vertical bar and `^`; never inside a tag, a to-do's box `- [ ]`, a list or heading marker, or code |
| page mention | `<mention url="URL">Title</mention>` | `<mention-page url="URL">Title</mention-page>` |
| database mention | `<mention url="URL" type="database">Name</mention>` | `<mention-database url="URL">Name</mention-database>` |
| date mention | `<date start="…" end="…" start-time="…" end-time="…" time-zone="…" />` | read `start-time`, `end-time`, `time-zone` as `startTime`, `endTime`, `timeZone`; write the date's **text** by "Dates in a page's text" |
| to-do | `- [ ] x`, `- [x] x` | the same |
| meeting-notes block | `<meeting-notes view-url="URL">` holding `<meeting-notes-section-summary>`, `<meeting-notes-section-notes>`, `<meeting-notes-section-transcript>` | `<meeting-notes readOnlyViewMeetingNoteUrl="URL">` holding `<summary>`, `<notes>`, `<transcript>`, each tag and child one tab deeper than its parent |

## Not known

Notion's documentation doesn't show the v1 text for these, so a reply that holds one, where your reading needs its text, is **neither form**: a user mention (`<mention url="user://…" />`), an agent, group or data-source mention, a column, a table, a synced block, an embed, a bookmark, an `<unknown … />` block, and a date mention with a named time zone (`Europe/Madrid`) unless you read its block's `plain_text` with the block read.

## The transcript

Read a meeting's transcript with `include_transcript: true`. A transcript section that holds only `Transcript omitted.` is no transcript: never store, quote or number it.

## Neither form

- A Document's or report's `body_markdown`: `unconvertible: true` (accepted-wording.md step 3).
- Any other page (a meeting, a capture, a checked row, a task page, a Weekly row): a blocker of this run. Write nothing for it, leave it Ready, and name it under Needs you: "<page>: Notion gave its text in a form the brain doesn't read yet. Nothing was taken in; it waits for the next catch-up."

## When you show it to the person

The v1 text is for the brain's records, not for reading. When your reply gives a page's text to the person (a summary, a toggle, minutes, a row's body), show it as readable text made from the v1 text, with no Notion tag of either column:
- a toggle: its title on its own line, then its lines, without `<details>`, `<summary>` or `<toggle>`; a toggle heading: the heading without `{toggle="true"}`;
- a callout or a meeting-notes block: what it holds, without its tags;
- a color or underline: the text alone; a page or database mention: its title; a date: its text; `<br>`: a new line; `<empty-block/>`: an empty line; a v1 escape (`\[`): the character;
- a blank line between two blocks, two items of one list on consecutive lines, a nested list item two spaces deeper per level;
- headings, lists, to-dos, bold, italics, links and code as they are.

A form under "Not known" isn't guessed: say that part can't be shown yet and name the page. What you show is for the reply only: never write it to the brain, a source, a temporary file or Notion. When you name a form, name it in words ("a v2 toggle") or in code.

## When you write

You write page text as blocks (unchanged). When a write goes as Markdown, send plain Markdown, and a toggle as `<details>`/`<summary>` to a v1 write or `<toggle>` to a v2 one. A `deprecated_tag` warning in the reply means Notion converted a v1 tag: the page is right, never send it again, and name it in the report ("<page>: Notion converted a v1 tag in what I wrote").
