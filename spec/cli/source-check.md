Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.35 `brain source check` (0.16.0, decision 0098 §4; capture-and-review §12)

```text
brain source check --input <file|->
```

Renders the Notion page of a **checked row**: the changed text of a document, written to the Inbox for the user to check before it goes in (capture-and-review §12.3). Writes nothing; the skill creates the page through the MCP. Like `sync tasks`, it is the deterministic part of a Notion write the skill makes.

An `original` that stays on your computer (`reach: local`, 0.21.0; [eligibility.md](../eligibility.md) §18) is `INPUT_INVALID`: the changed text is checked in the session.

**What you typed names a local note** (0.22.0, CC-641). A `title`, `file`, `text` or `changes` line that names a note that stays on your computer, as eligibility §18.6 finds one in a shared note's text (its id, Notion page id or source key, a link or a path to its file, or its file name alone), is `INPUT_INVALID` with that field's pointer (`/text`, `/changes/2`…) and the message `names a note that stays on your computer (reach: local)`: nothing is rendered, and the brain is unchanged. It is the check `sync tasks` makes on an item (§5.14.5), one rule for both. The session takes the name out of the text, in the user's words, or checks the changed text in the session, as for a local `original`.

Refused rather than changed to "a note" (eligibility §18.6), for two reasons. The row is the text the user checks before it goes in, and taking it in reads the body back from the page (below): a text the command changed would become the brain's own copy of the document, with the user's reference lost and nothing to say so. And a refusal sends nothing: the text stays as the user wrote it until the user decides what goes, where a rewrite would send the rest of it at once.

Input:

```json
{ "original": "src-4m9q2x7c", "file": null, "title": "Ops plan (changed)",
  "text": "## Pilot\nThe pilot covers 11 depots in three regions…\n",
  "changes": ["Dropped: Hiring (section 3)", "Dropped: Appendix A (budget)", "Altered: depot count 9 → 11"],
  "document_asked": false }
```

Each refused with `INPUT_INVALID` and its pointer:
- `original` an existing source (`UNKNOWN_ID`) of kind `document`, `email`, `chat` or `note`, never `minutes`, `capture` or `task` (capture-and-review §12.1, §12.9). The row links the original's Inbox row: for an attached file (`attached_to`), the page in its capture's `source_key` (always `notion:`, schema §4), which exists whether or not the capture was published; for any other original, its own `notion`, refused when it has none (`ORIGINAL_NOT_PUBLISHED`). The skill gets that `notion` first, in capture-and-review §12.3 step 1's order: `note new` (the original, and for a file attached to a row not taken in yet its capture and every file attached to it), then `sync render --ids <their ids> --plan plan.json` + MCP, behind the session's current pull, then `sync record`, which writes `notion` (§5.14.4, §5.14.6);
- `file`: `null`, or for an attached file its `file_name`, which must be the original's;
- `title` non-empty, at most 120 characters; `text` non-empty Markdown, LF;
- `changes` a non-empty list of one-line strings, each starting `Dropped: ` or `Altered: `, or from 0.24.0 `Descartado: ` or `Modificado: `, with text after it;
- `document_asked` a boolean (true for Keep as document with Only keep, or when the user asked for the changed text to be kept as a Document), refused true with the Documents module off (`MODULE_OFF`).

Output: `{ "data": { "database": "inbox", "action": "create", "properties": { … }, "body": "…" } }`, with `properties` in the normalized form of §5.14.1: Name = `title`; Kind = `Changed`; Changed from = `[<the original's notion>]` (for an attached file, its capture source's `notion`); What changed = the `changes` lines joined by line breaks, after a first line `File: <file>` when `file` is given; Brain Status = `New`; Document asked = `document_asked`; Project and Area = the original's `projects` and `area` as page ids, those without a page left out; no Brain ID. `body` = `text`. Nothing is published as a baseline: the row has no source until it is taken in.

**Taking it in** (capture-and-review §12.5). On "go", or when a catch-up takes in the row set Ready, the skill reads the row and writes its source with `note new` (§5.5): key `notion:<row page id>`; when the brain already has a source with that key (the row was taken in before, then edited and set Ready again), `replaces` = its latest version, found by following `replaces` forward from it (schema §4, "Versions"), and the same text is `DUPLICATE_SOURCE`; the original's `kind`, `checked_from` = the source whose `notion` is the row's Changed from (for a row whose What changed starts `File: <name>` or `Archivo: <name>`, the source with that `file_name` attached to it), `changes` = What changed's other lines, `notion` = the row's page id, `area` and `projects` from the row, the body read from the page. A row whose Changed from or file line names no source, or more than one, isn't taken in: the run names it under Needs you (`CHECKED_FROM_UNKNOWN`), and an attended session asks which original it is. The ingest then goes by subject (capture-and-review §7.3); with Document asked ticked, the same `note new` batch writes the `whole` Document, and the skill clears the box and publishes the row (§5.14.4: Brain ID, Brain Status Done, Summary).

**Which rows are checked rows.** An Inbox row with Changed from set and no Brain ID. The catch-up reads them in its read-only pass: the Ready ones are inputs (§6.1), and the ones still New are counted under an attended run's Needs you (capture-and-review §12.8). Changed from is the one marker: a Kind you changed by hand doesn't change what the row is.

**In a Spanish brain** (0.24.0, [language.md](../language.md)) `MODULE_OFF` is Spanish. The problems with their pointers stay English.

**In a Spanish space** (`notion.language`, [notion-manifest.md](../notion-manifest.md) §7) the row has the space's names and options (`Nombre`, `Tipo` = `Con cambios`, `Original`, `Qué cambió`, `Estado del cerebro` = `Nuevo`, `Documento pedido`, `Proyecto`, `Área`), and its What changed lines start `Archivo: `, `Descartado: ` and `Modificado: `, whichever language `changes` came in. The starts are read back in either language, whatever the space's; the note keeps the English ones ([note-new.md](note-new.md)).
