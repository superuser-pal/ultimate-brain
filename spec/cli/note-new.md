Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.5 `brain note new`

```text
brain note new --input <file|-> [--dry-run] [--user-stated]
```

Writes **new** notes (lifecycle `draft`, 0003; an attended ingest's notes become `reviewed` when their part's yes approves the part's `review_notes`, capture-and-review §7.3). Used by the ingest skill, by `apply` for `new_item` (written `reviewed`: the approval is the review, 0071), and by `sync apply` for Notion-created rows (which keep the lifecycle set in Notion). Never modifies an existing note; changes go through `proposal new`. Types `view` and `proposal` are refused (use `views` and `proposal new`).

**From the owner (0.26.0, [0196](../../decisions/0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) §2).** Use `--user-stated` for a batch of new knowledge the owner themselves gave the brain in this conversation. The new notes start `reviewed`; existing validation and provenance requirements still apply. Use separate batches for what the owner stated and what came from another source. A source in either batch is still a source. The option never changes an existing note or decides a proposal, and the CLI stores no new field on any note.

**Input:**
```json
{
  "notes": [
    {
      "type": "decision",
      "id": "dec-3f7k9m2q",
      "title": "Use Supabase for auth",
      "file_date": "2026-12-03",
      "frontmatter": {
        "summary": "Acme moves auth from Firebase to Supabase, agreed at the 3 Dec sync.",
        "date": "2026-12-03",
        "assessment": "provisional",
        "area": "area-2m7c4h8n",
        "projects": ["prj-9x4t1b7e"],
        "sources": ["mtg-8c4n2p7w"]
      },
      "body": "## Decision\nUse Supabase for auth.\n\n## Context\n…\n"
    }
  ]
}
```

| Key | Req | Rule |
|---|---|---|
| `type` | ✔ | any v1 type except `view` and `proposal` |
| `id` | | from `id new`; must match the type's prefix and be unused. Generated if absent |
| `title` | ✔ | |
| `file_date` | | for dated types without `date` (sources) |
| `frontmatter` | ✔ | every other field. Must not contain `id`, `type`, `title`, `created`, `updated`, `lifecycle`, or for sources `content_hash` |
| `body` | ✔ | Markdown; a trailing newline is added if missing |

The CLI sets `created` = `updated` = today, `lifecycle: draft` (knowledge types; `reviewed` for domain, area, goal, project and org, 0070; a `whole`, `promoted`, `workflow` or `session` reference is the exception, see "Documents" below), or `reviewed` for knowledge supplied with `--user-stated`, and for sources `content_hash` (schema §4, over the body as written) and `captured` (default now). Files are laid out as §3.6.5 says. References in `frontmatter` may point to existing notes **or to other notes in the same batch**. The batch is validated as if written: schema, IDs, folder, references, and every lint error rule (§5.10) that concerns the new files. So a new decision whose `decided_in` names an *existing* meeting fails `meeting-backref`: put the meeting in the same batch, or use a `new_item` proposal, whose apply updates the meeting. Any error → `INPUT_INVALID`, with `details` pointing into the input (a reference to a missing note included), and nothing is written.

**An archived Area** (0.26.0, CC-822, #951 item 21): a `meeting`, `reference`, `source`, `project` or `goal` whose `area` is archived (its `lifecycle`, its folder, or Archived in Notion) is `INPUT_INVALID` at `/notes/<n>/frontmatter/area`, also with `--dry-run`, and nothing is written. The message says what to do: leave `area` out and ask for another one, or, for a project or goal, ask for another one. An item that is skipped (an input the brain has) isn't checked. `proposal new` checks a `new_item`'s note the same way ([proposal.md](proposal.md)), and `apply` again when it writes it ([apply.md](apply.md)). Nothing else refuses it: a row the user made in Notion keeps the Area they gave it (`sync apply`).

**Source fields (0042, 0043).** A source item is also refused (`INPUT_INVALID`) when:
- `repo`, `repo_path` and `commit` are not all present or all absent; `repo` doesn't name an entry of `brain.json` `repos`; `commit` isn't 40 lowercase hex; or the key isn't `file:`;
- `attached_to` isn't the id of an existing source (or one earlier in the batch) that has no `attached_to` itself, or the key isn't `file:`;
- `digest`, `notion_text` or `notion_parts` is given on a `minutes` or `capture` source or one with `attached_to`;
- `notion_parts` is given without `notion_text: full`, or breaks schema §4 (malformed, out of order, overlapping, or above the body's part count);
- `notion_text_requested` is given (only `source full-text` writes it);
- `replaces` doesn't name an existing source (or one earlier in the batch), or names one that another source already replaces (0045);
- `only_keep` is given on a `minutes` or `capture` source, or is empty (0049). An attached file may carry it: it takes its row's Only keep;
- `keep` is given: it is the name before 0.6.0, still read on existing sources, never written again (use `only_keep`);
- `notion_text` or `notion_parts` is given: retired in 0.6.0 (0049). The CLI no longer writes `notion_text` by the kind;
- `area` isn't an existing area, or an entry of `projects` isn't an existing project (`UNKNOWN_ID`) (0050);
- **a checked row's source** (0.16.0, 0098 §4 and §5, capture-and-review §12.5): `checked_from` doesn't name an existing source (or one earlier in the batch) of kind `document`, `email`, `chat` or `note`; or the key isn't `notion:`, or `kind` isn't `checked_from`'s; or `changes` is absent, empty, or has an entry that isn't one line starting `Dropped: ` or `Altered: ` with text after it; or `changes` is given without `checked_from`. `only_keep` is refused on it: its Document, when asked, is a whole one;
- **a task source** (0.16.0, 0100 §2, capture-and-review §13.3): `kind: task` with a key that isn't `notion:`, or with `notion`, `digest`, `only_keep`, `attached_to`, `extract` or `checked_from`.
- **a pulled item** (0.20.0, capture-and-review §14.5, schema §4 source): a key `app:` without `pulled_by`, or whose app isn't `pulled_by`'s (`app:gmail/` with `gmail`, `app:drive/` with `drive`, `app:slack/` with `slack`, from 0.21.0 `app:teams/` with `teams` and `app:calendar/` with `calendar`, `app:sheets/` with a `database:<name>` whose entry has `app` `sheets`); `pulled_by` on a key that is neither `app:` nor a row's `notion:`; `keys_removed` given (only the CLI writes it); `replaces` on an `app:slack/` or `app:teams/` source (a message is never a version); from 0.21.0, `replaces` on a source with `pulled_by`, an `app:drive/` one excepted, that names a source of another key (0151 §3);
- **a database row** (kind `row`): its key isn't `notion:` or `app:sheets/`; `pulled_by` isn't `database:<name>` of an entry of `brain.json` `databases` whose `state` is `source` and whose `app` fits the key; or it has `notion`, `digest`, `only_keep`, `attached_to`, `extract`, `checked_from` or `file_name`.
- **its switch is off:** a source with `pulled_by` is refused with `SWITCH_OFF` while that switch is off (§5.44, `requireSwitch`), checked before anything is written.

**An empty capture is not a source (`EMPTY_CAPTURE`, 0.20.0, capture-and-review §8, "An empty Inbox row").** A source of kind `capture` with no text and no file is refused: `INPUT_INVALID`, with one entry in `details` for each empty capture of the batch, pointer `/notes/<i>/body`, message starting `EMPTY_CAPTURE: `. As with every refused item, nothing of the batch is written: the skill leaves out the captures named and runs the rest again.
- **No text:** the body (the row's Name, then its page body) is no text by the default-title rule of capture-and-review §8 (0.22.0, CC-591): blank, or only a default name (`Untitled`, `Untitled capture` or `New page`), case ignored, once invisible format characters are taken out, a line that holds only `<empty-block/>`, which is how Notion's Markdown gives an empty line, is blank (0.21.0, [0154](../../decisions/0154-an-unnamed-capture-is-known-by-its-row.md) §2), and every run of Unicode spaces (U+0085 included) counts as one plain space. The rule is for the comparison alone; the body and the `title` are written as given. Any other mark on its own (`#`, `-`, `***`, `<br>`, `&nbsp;`) is text. The names are one list in the CLI (`DEFAULT_TITLES`), the one `sync snapshot` reads a Name with. Any other one-line body is text and is taken in; the note's `title` is not looked at.
- **A file:** a source of the same batch has `attached_to` = the capture's `id`, or the capture's own `file_name` names a file that is on the row (schema §4), for a capture written before its files, one whose file can't be read, and a row read again.
- **The message** says both ways to give the file, that `file_name` is only for a file that is on the row, that a row whose Name is a real one has that Name as its text, and that a row with no text and no file is left out and named under Check.
- **What it does not touch:** every other kind (a checked row's source has its original's kind; a pulled item, a database row, a task, minutes), and an extract (`extract: true`), which `source extract` writes by its own rules (§5.23). Ask and Report rows are never written as captures.
- **A limit:** the CLI can't see the row. It takes the skill's word for the text and for `file_name`, and it doesn't know whether Document asked is ticked: an empty row with that tick and no file is refused too.

**Keys and tokens in a pulled item (0.20.0, capture-and-review §14.7).** For each source with `pulled_by`, before dedupe and before `content_hash`, the slug and the path are computed, the CLI takes out what the secret rules find (§5.45.1, `src/lib/secret-rules.ts`) in the body, in `title` and in every other string of its frontmatter; the brain's `secret_scan.allowed` fingerprints don't apply. In this order:
1. **Private-key blocks,** over the whole text, not line by line. From the start of a `private-key` match to the end of the next END marker (`-----END `, optional words, `PRIVATE KEY`, ` BLOCK` for PGP, `-----`), on the same line or a later one, everything is replaced by one `[key removed: private-key]`; with no END marker after it, everything to the end of the text is. What is before the block and after its END marker stays. The rule itself is §5.45.1's and doesn't change: this is what removal does with its match.
2. **Every other rule,** line by line: each match is replaced by `[key removed: <rule>]`.

It writes `keys_removed: <n>` when `n` > 0, a block counting once, and the item's entry in `created` gains `keys_removed: [ { "rule", "count" } ]`, sorted by rule, with `"to_end": true` on `private-key` when a block had no END marker. The value is never printed, logged or hashed. A `whole` Document of such a source holds the body as written, keys removed. Other sources are not changed: a key in text you paste is the commit scan's (§5.45).

**The original of a checked row is not taken in (`CHECKED_ORIGINAL`, capture-and-review §12.7).** Once a source with `checked_from` = X exists (in the brain or earlier in the batch), a knowledge note of the batch whose `sources` lists X is refused: `INPUT_INVALID`, pointer `/notes/<i>/frontmatter/sources`, message `CHECKED_ORIGINAL: <X> was taken in as its checked version <id>; cite that`. A `whole` Document of X, written before its checked version, is not a new note and isn't touched.

**Documents (0049, schema §4 reference).** A `reference` item is also refused (`INPUT_INVALID`) when:
- `origin` is absent;
- `origin: whole` and `sources` isn't exactly one source id (`src-`), or the body isn't byte for byte that source's body (its hash isn't the source's `content_hash`);
- `origin: promoted` and `promoted_from` doesn't name an existing decision, or another `promoted` Document already names it, or names one whose `lifecycle` isn't `reviewed` or `disputed` (Promote is on decisions only since 0.9.1, and only reviewed knowledge is promoted, since the Document of a draft or archived note would get no page: 0071). **Promote to document is asked in the session** (0.16.0, 0099 §9): "promote the decision on … to a document"; the skill resolves the decision by title and alias, as for any value, and writes the Document with this command after the user's yes. Up to 0.15.x it came from a ticked Promote asked on a Decisions row (§5.14.2);
- `promoted_from` is set without `origin: promoted`;
- `origin: workflow` without `workflow: { id, artifact }`, or `workflow` set with another `origin` (connected-workflows.md §6.3);
- `origin: session` (0.23.0, 0133 §3; capture-and-review §17.4) with `sources`: a Session Document is the session's own text, never a source's;
- `origin: part` (0.16.0, 0098 §4): a part of an input is a checked row now (capture-and-review §12.2), whose Document is a whole one; a `part` Document written before stays valid;
- `question` is given and isn't an existing question (`UNKNOWN_ID`, `INPUT_INVALID`), or the Document isn't `whole` with a `task` source (0100 §2, capture-and-review §13.4).

The CLI writes `lifecycle: reviewed` for `origin: whole` (the source's own text needs no decision), for `origin: workflow` (the user approved the artifact), for `origin: session` (0.23.0: the user's "save it" is the review) and for a decision with `workflow` (the same approval, 0071), the note's current `lifecycle` for `origin: promoted`, and `draft` otherwise (`learned`). A second `whole` Document of the same source is not written: it is reported in `skipped` with reason `ALREADY_KEPT` and the existing id, like a duplicate source.

**A quote that is not in the passage its line cites (0.20.0, 0138 §2).** A new note with `lifecycle: draft` is refused when a quote on a line with a passage reference is not in the passages that line cites, as [lint.md](lint.md) §5.10.2 compares them: `INPUT_INVALID`, pointer `/notes/<i>/body`, message `quote-not-in-passage: line <n> of the body: a quote is not in <reference>`, never the quote or the passage. Nothing of the batch is written, as for any invalid item. Every other finding of that rule (a number, a date, a quote on a line with no reference, a passage that was not compared) is a warning in the result. Only `note new` refuses: a `new_item` the user approved (§5.7) and a row the user created in Notion (§5.14) are written, with the warning.

**Source dedupe:** a source is a duplicate if an existing source, or one earlier in the same batch, has the same `content_hash`, **or** the same `source_key` when that key is `file:` (the same original file, whatever the converter produced) or the source's `kind` is `capture` (the same Inbox row, even after an edit) (0032), `task` (the same task page, 0100) or it has `checked_from` (the same checked row, 0098), or, from 0.20.0, its key is `app:` or its `kind` is `row` (the same item of an app or row of a database: capture-and-review §14.5). **A version (0045):** a source with `replaces` is compared by `content_hash` only, so a corrected capture or file can be read again; the same text is still a `DUPLICATE_SOURCE`. **A pulled message or row (0.21.0, [0150](../../decisions/0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) §2):** a source with `pulled_by` whose key isn't `app:drive/` is compared by its key, never by its text against other sources. Without `replaces` it is a duplicate only when a source has the same `source_key`; with `replaces`, only when its `content_hash` is that of the source it replaces. So two messages that both say "Approved", or that differ only by a key taken out of them, are two sources, each with its own key, and a text that goes back to an earlier version is a new version. **A Drive file (0.21.0, [0161](../../decisions/0161-a-changed-drive-file-is-compared-with-the-version-it-replaces.md)):** without `replaces` it keeps the rule above, so a copy of a file adds nothing; with `replaces` it is compared only with the source it replaces, so a file set back to an earlier text, or changed to another file's, is a new version. **A capture with no text of its own, or that names a file (0.21.0, 0154 §1 and §3)**, as the `EMPTY_CAPTURE` check above defines both ("No text", "A file"), is compared the same way: by its key, the row's, and with `replaces` only against the source it replaces. So two unnamed rows that each hold a file are two sources, and so are two rows named "Invoice" that hold `january.pdf` and `february.pdf`; each file is attached to its own row, and the same row read again is still a duplicate. The skill names a file for every row that holds one. A capture with text of its own and no file keeps the rule above. A duplicate is not written and is reported in `skipped` with the existing id. This is how the ingest skips minutes it has already ingested (synthesis §5 step 2). Other items in the batch that reference the skipped source's input `id` are an error, so the skill must check `skipped` with `--dry-run` first, or snapshot the source in its own batch.

**A person or org the brain withholds (CC-207; eligibility.md §6, §7).** The ingest finds the people and orgs a new input names through `brain query`, which returns no name it withholds: a note restricted whole shows nothing, a note in the awaiting-cleanup form (§5.13) shows no title or aliases, and a note whose only change is a dropped summary shows no aliases. Without this rule the ingest would write a second note for the same person (`dana-whitfield-2.md`) on every input that names them. So a `person` or `org` item is **not written** when the slug (§3.8) of its `title`, or of one of its `frontmatter.aliases`, equals the slug of a **withheld name** of an existing note of the same type: its title and aliases when an answer surface leaves it out whole or returns it in the awaiting-cleanup form, and otherwise each alias the answer surface leaves out. It is reported in `skipped`:

```json
{ "input_index": 2, "reason": "WITHHELD_MATCH", "existing": "per-3k8m2q7x", "cite": "person per-3k8m2q7x, title withheld: awaiting cleanup" }
```

- `existing` is the matching note's id (when several match, the lowest id), and `cite` the label an answer cites it by (eligibility.md §6 rules 3 and 4), present only when its title is withheld. A note whose title is shown (only an alias matched) has no `cite`: `brain query --read <existing>` returns its title and path. The skip never carries the note's title, path, aliases or any other field, and the human output names it by id: `skipped notes[2]: matches person per-3k8m2q7x, whose name the brain withholds; not created again`.
- **Administrative, not an answer** (eligibility.md §7). The rule runs only on this write path, against a name the caller supplied, and returns an id and a label, as a lookup by `source_key` returns a location. It is no wider than the `-2` a taken slug already gives a title. `brain query` does not change, and the skip is never answer evidence: an agent that asks "is Dana Whitfield in the brain?" reads `query`, which still shows nothing.
- **Names the brain shows are not compared.** A person `brain query` returns by name is the ingest's to match and judge (a namesake at another org is a question for the user); this rule doesn't refuse a duplicate of it.
- **`distinct_from`** (optional item key, a list of ids): the user said the new person or org is not that note ("that's another Dana"). A note it lists is not a match, so the item is written (with the usual `-2` path when the slug is taken). Each entry must be the id of an existing note of the item's type (`INPUT_INVALID` otherwise); it goes only with `person` and `org` and is not written to the file. A `new_item`'s `note` (§5.6) does not take it.
- **Where it applies:** `brain note new` only. A `new_item` the user approved (§5.7) and a Notion row the user created (`sync apply`, §5.14) are the user's own and are written as before.
- As for a duplicate source, other items in the batch that reference the skipped item's input `id` are an error: the skill runs `--dry-run` first and uses `existing` in their place (a meeting's `attendees`, a project's `people`). With no suppression record in the brain nothing is withheld and nothing is compared. A batch with a `person` or `org` item reads `_suppressions/`, and an unreadable record fails it with `SUPPRESSIONS_UNREADABLE` (eligibility.md §3).

Input ids are checked (`ID_IN_USE`) before dedupe, so re-running a batch that supplies its own ids fails instead of being skipped; skills that re-run should let the CLI generate ids or check with `--dry-run`. A body's CRLF line endings are written as LF, except in a source, where they are an `INPUT_INVALID` error (its hash covers the exact bytes). The batch is refused if it adds a lint error to **any** note, not only the new ones (for example a new meeting whose id an existing question already names in `raised_in`).

Each written note logs `note-new <id> "<title>"`.

```json
{ "data": {
    "created": [
      { "id": "src-4m9q2x7c", "type": "source", "title": "Acme sync (Notion minutes)", "path": "sources/notion/2026-12-03-acme-sync-notion-minutes.md" },
      { "id": "dec-3f7k9m2q", "type": "decision", "title": "Use Supabase for auth", "path": "knowledge/decisions/2026-12-03-use-supabase-for-auth.md" }
    ],
    "skipped": [],
    "dry_run": false
} }
```
Skipped item: `{ "input_index": 0, "reason": "DUPLICATE_SOURCE", "existing": "src-7w3c9k5m" }` (or `ALREADY_KEPT` with a `ref-` id, or `WITHHELD_MATCH` with a `per-` or `org-` id and, when its title is withheld, `cite`).

Errors: `INPUT_UNREADABLE`, `INPUT_INVALID` (incl. refused type, forbidden key, missing reference, lint error in a new file, a bad `distinct_from`, an empty capture), `ID_IN_USE`, `SUPPRESSIONS_UNREADABLE` (exit 5; a batch with a `person` or `org` item), `SWITCH_OFF` (a source with `pulled_by`, 0.20.0).

**In a Spanish brain** (0.24.0, [language.md](../language.md)) `MODULE_OFF` is Spanish, and nothing else changes: a problem with its pointer is for the agent and stays English, and the headings of a note's `body` are written as given.

**A checked row's `changes`** (0.24.0) are taken with the starts of either language, `Dropped: ` or `Descartado: `, `Altered: ` or `Modificado: `, and are always saved with the English ones: the schema of the note holds those alone, so 0.23.0 can still read the note after a rollback. A first line `File: <name>` or `Archivo: <name>`, which `source check` writes above them for an attached file ([source-check.md](source-check.md)), is left out and never saved: What changed can be given as the row holds it. Only the first line is, and with nothing after it `changes` is empty, `INPUT_INVALID`.
