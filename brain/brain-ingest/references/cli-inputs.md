# CLI inputs for an ingest

The JSON the ingest passes to the CLI, taken from a real run on the synthetic Acme brain (tests/fixtures/brain-acme) with the minutes in tests/fixtures/minutes/2026-12-10-acme-launch-review.md. The contracts are spec/cli.md §5.5 (`note new`), §5.6 (`proposal new`) and §5.14.5 (`sync tasks`). Write each input to a temporary file and pass `--input <file>`, or pipe it with `--input -`.

## 1. Source snapshot

```json
{ "notes": [ {
  "type": "source",
  "title": "Acme launch review (minutes)",
  "file_date": "2026-12-10",
  "frontmatter": { "source_key": "notion:3c4d5e6f-7a8b-4c0d-9e2f-3a4b5c6d7e8f", "origin_edited": "2026-12-10T16:40:00Z" },
  "body": "<the minutes, verbatim>"
} ] }
```

- **`source_key`:** `notion:<page id>` in Notion mode. In Markdown-only mode, use `url:https://…` if the minutes have a URL, else `agent:<agent>/<id>`, where `<id>` is any stable string you choose (e.g. `agent:claude-code/2026-12-10-acme-launch-review`). It records where the text came from; duplicates of minutes are detected by `content_hash`, not by this key.
- **Body:** in Notion mode, built exactly as [notion.md](notion.md) "What counts as minutes" says. In Markdown-only mode, the text the user gave, with LF line endings. Otherwise verbatim.
- **Source id:** take it from the same `brain id new` call as the other notes (step 7); the step 3 dry-run runs without one. Steps 3 and 7 use the same item; step 7 only adds the `id`. The CLI picks the folder from the key (`sources/notion/`, `sources/files/`, `sources/text/`).
- **`origin_edited`:** the Notion page's `last_edited_time` (Notion mode only).
- **Do not set `content_hash` or `captured`;** the CLI sets both. The body must use LF line endings.
- **Title:** `<meeting title> (minutes)`. `file_date` is the meeting date.

## 1b. Other sources (references/sources.md)

A document, a web page, then a pasted email:

```json
{ "notes": [
  { "type": "source", "title": "Acme website brief (document)", "file_date": "2026-12-04",
    "frontmatter": { "source_key": "file:sha256:<64 hex of the file>", "kind": "document",
                     "file_name": "acme-website-brief.pdf", "converter": "claude-read claude-opus-5-5" },
    "body": "<the converted text, verbatim>" },
  { "type": "source", "title": "Acme launch update (document)", "file_date": "2026-12-06",
    "frontmatter": { "source_key": "url:https://acme.example/news/launch-update", "kind": "document",
                     "converter": "markitdown 0.1.8" },
    "body": "<the fetched page, verbatim>" },
  { "type": "source", "title": "Budget approval from Carlos (email)", "file_date": "2026-12-05",
    "frontmatter": { "source_key": "agent:claude-code/2026-12-05-budget-approval-email", "kind": "email" },
    "body": "<the pasted thread, verbatim>" }
] }
```

- **`kind`:** `document`, `email`, `chat`, `note` or `capture`. Leave it out for minutes.
- **`file_name`** (the name only, no folder) and **`converter`** (`claude-read <model id>`, `codex-view-image <model id>`, `markitdown <version>`, `plain-text` for a `.txt` or `.md` file, `verbatim` for a repo file) are required with a `file:` key.
- **Web page** (0036): `source_key` is `url:<the https URL as given>`; `kind` `document` and `converter` (`markitdown <version>` or `web-fetch <model id>`) are required; no `file_name`.
- **Capture:** `source_key` is `notion:<row page id>`, `kind` is `capture`, `origin_edited` is the row's `last_edited_time`.
- **`summary`** (every kind except minutes, added in the real run of step 6, not the step 3 dry run), in `frontmatter` like every field below: one line on what the source taught. It is the Inbox row's Summary.
- **`digest`** (in `frontmatter`; every kind except minutes, captures and attachments, added with `summary`; decision 0043): the key points by section and the figures and dates as stated, in Markdown. It is the body of the Inbox row.
- **Never send `notion_text`, `notion_parts`, `notion_text_requested` or `keep`:** they are retired (decision 0049) and the CLI refuses them (`INPUT_INVALID`). A whole text to read in Notion is a `whole` Document (§2, "Documents").
- **A linked repo's file** (decision 0042) adds `"repo": "<name>", "repo_path": "decisions/0041-review.md", "commit": "<the listing's to, 40 hex>"` to a `document` with a `file:` key, `file_name` = the path's last segment and `converter: verbatim` for a text file.
- **`only_keep`** (decision 0049; any kind but `minutes` and `capture`, attached files included): what the user asked to keep as a Document, as written (`"only_keep": "just the requirements"`), from the row's Only keep, the drop folder's "only …" or the user's words. Leave it out when the whole input is kept, or none of it. An attached file takes its row's Only keep. Since 0.16.0 the part itself becomes a checked row, not a Document ([checked.md](checked.md)): the source records `only_keep` and is written alone.
- **`area`** and **`projects`** (decision 0050): the Area and Project the user set on the Inbox row (or the meeting), as brain ids. Each must be an existing area or project, else the CLI refuses the batch (`UNKNOWN_ID`). Leave them out when the row has none.
- **`replaces`** (decision 0045): on a re-read or a new version, the `src-` id of the version it follows. The CLI then dedupes it by content only, and refuses an id that isn't a source or that another source already replaces (`INPUT_INVALID`).
- **A file attached in Notion** adds `"attached_to": "<the parent's src- id>"` to a `document` with a `file:` key, and has no `digest`. The parent must exist already or come earlier in the same batch.
- **Title:** `<title> (<kind>)`; for a web page, `<title>` is the page's own title. **`file_date`:** the text's own date (a document's date, a web page's stated publication or update date, an email's sent date); for a capture, the row's Created date; else today.
- **Dates in the notes:** a new note's timeline `from` is the date the text gives, else the source's `file_date`; `learned` is always today (the day the brain learned it). `expires` (`YYYY-MM-DD`) only when the text states the last day the value holds (extraction.md, "Facts").
- **Duplicates:** the CLI also skips a source whose `file:` key, or whose `capture` row, was already ingested, even if the text differs.

**A checked row** (decision 0098 §4 and §5; [checked.md](checked.md)), when it is taken in on "go" or Ready:

```json
{ "type": "source", "title": "Ops plan (changed)", "file_date": "2026-12-08",
  "frontmatter": { "source_key": "notion:c3000000-0000-4000-8000-000000000009", "kind": "document",
                   "checked_from": "src-4m9q2x7c",
                   "changes": ["Dropped: Hiring (section 3)", "Dropped: Appendix A (budget)", "Altered: depot count 9 → 11"],
                   "notion": "c3000000-0000-4000-8000-000000000009", "origin_edited": "2026-12-08T09:12:00Z",
                   "projects": ["prj-9x4t1b7e"], "summary": "The pilot section of the ops plan, with 11 depots." },
  "body": "<the row's page body, as it is now>" }
```

- `source_key` and `notion` name the row's page; `kind` is the original's (`document`, `email`, `chat` or `note`); `checked_from` is the original's source id; `changes` is What changed, one line each as the row has it (`Dropped:` or `Descartado:`, `Altered:` or `Modificado:`), without a first `File:` or `Archivo:` line. No `only_keep`, no `digest`, no `file_name`.
- Read again after an edit, it adds `replaces` = the latest version with that key; the same text is `DUPLICATE_SOURCE`.

**A task page** (decision 0100; [task-document.md](task-document.md)):

```json
{ "type": "source", "title": "Check go-live with hosting", "file_date": "2026-12-08",
  "frontmatter": { "source_key": "notion:d4000000-0000-4000-8000-000000000004", "kind": "task",
                   "origin_edited": "2026-12-08T10:00:00Z", "projects": ["prj-9x4t1b7e"],
                   "summary": "Findings on whether hosting allows a go-live by the end of March." },
  "body": "<the task page's body, word for word>" }
```

- No `notion`, `digest`, `only_keep`, `attached_to`, `extract` or `checked_from`: the CLI refuses them on a task source.

## 2. The new-notes batch

All new notes of one meeting in one call, with ids from `brain id new`. **The complete batch from the real run is [example-batch.json](example-batch.json).** It is valid `note new` input for `tests/fixtures/brain-acme`: the source, meeting, person, two decisions, question and risk, all referencing each other. Only the source body is shortened.

An **excerpt** (not runnable on its own): the meeting and one decision, showing how the pair references each other.

```json
{ "type": "meeting", "id": "mtg-pcpyn31n", "title": "Acme launch review",
  "frontmatter": {
    "summary": "Launch fixed for 15 Feb 2027, Contentful chosen as blog CMS, budget raised to 95000 EUR.",
    "date": "2026-12-10",
    "attendees": ["per-3h8w2n6c", "per-9t2c6m4a", "per-zzvs98vn"],
    "source": "src-vdcsmjex",
    "decisions": ["dec-axker49q", "dec-xe9x6apm"],
    "questions": ["que-wtnyy4r6", "que-zv7ckbtk"],
    "area": "area-2m7c4h8n", "projects": ["prj-9x4t1b7e"], "sources": ["src-vdcsmjex"] },
  "body": "## Summary\n…" }
```
```json
{ "type": "decision", "id": "dec-xe9x6apm", "title": "Use Contentful as the blog CMS",
  "frontmatter": {
    "summary": "Acme's blog runs on Contentful rather than a custom CMS; chosen over Strapi for its editor.",
    "date": "2026-12-10", "assessment": "accepted", "decided_in": "mtg-pcpyn31n", "deciders": ["per-9t2c6m4a"],
    "area": "area-2m7c4h8n", "projects": ["prj-9x4t1b7e"], "sources": ["mtg-pcpyn31n"] },
  "body": "## Decision\n…\n\n## Context\n…\n\n## Consequences\n…\n\n## Sources\n- [Acme launch review, 10 Dec](../meetings/2026-12-10-acme-launch-review.md)\n" }
```

Things the CLI checks that are easy to get wrong:
- **Never set** `id` inside `frontmatter`, or `type`, `title`, `created`, `updated` or `lifecycle`. The CLI sets them, and new notes are `draft`.
- **A decision needs `sources`.** `decided_in` / `raised_in` must agree with the meeting's `decisions` / `questions` lists. Both sides must be in this batch, since the meeting is new.
- **Every `facts` key needs an accepted `timeline` entry with the same value.**
- **Every reference must exist** in the brain or in the batch, and every relative link must resolve. Get the paths from a `--dry-run` first (SKILL.md step 7).
- **`stance`** only on what comes from a document the user didn't write (extraction.md, "Whose claim it is"): on a `timeline` entry `fact`, `conclusion` or `recommendation`; on a decision `fact` or `conclusion`; on a question `recommendation`. Only an entry with `stance: fact` also sets its `facts` key:
  ```json
  { "type": "question", "title": "Move the launch to April?",
    "frontmatter": { "summary": "The Q3 review recommends moving the launch to April.", "kind": "question",
                     "stance": "recommendation", "projects": ["prj-9x4t1b7e"], "sources": ["src-5t8n2v6q"] },
    "body": "The Q3 review recommends moving the launch to April.\n" }
  ```
- **The meeting body uses relative links**, e.g. `../people/…`, `../decisions/…`, `../../projects/<slug>/project.md`.
- **Sources (`sources`) of knowledge notes are the meeting id.** The meeting itself cites the source snapshot.
- **A person or org may come back in `skipped` as `WITHHELD_MATCH`** (`{ "input_index": 2, "reason": "WITHHELD_MATCH", "existing": "per-3k8m2q7x", "cite": "person per-3k8m2q7x, title withheld: awaiting cleanup" }`, `cite` only when the title is withheld): its name matches a note the brain withholds. Use `existing` in its place (SKILL.md step 7.2). `distinct_from` (a list of ids, on a person or org item, next to `type` and not inside `frontmatter`) writes it anyway, and only when the user said it is someone else. An item that still references the skipped item's id is `INPUT_INVALID`.

### Documents (decisions 0045, 0049)

A Document is a `reference` note with an `origin` (references/extraction.md, "Documents"). In the same batch as its source when the input is new; on its own for a source already in the brain.

```json
{ "type": "reference", "id": "ref-6p2v8k4m", "title": "Acme website brief",
  "frontmatter": { "origin": "whole", "summary": "Acme's brief for the new website, as sent.",
                   "area": "area-2m7c4h8n", "projects": ["prj-9x4t1b7e"], "sources": ["src-5t8n2v6q"] },
  "body": "<the source's body, byte for byte>" }
{ "type": "reference", "id": "ref-4k8m2q7w", "title": "Check go-live with hosting",
  "frontmatter": { "origin": "whole", "summary": "Findings on the go-live date, kept from the task.", "projects": ["prj-9x4t1b7e"],
                   "question": "que-5b8n2k4w", "sources": ["src-7c2m9q4x"] },
  "body": "<the task source's body, byte for byte>" }
{ "type": "reference", "id": "ref-9w3c7n2t", "title": "Use Supabase for auth",
  "frontmatter": { "origin": "promoted", "promoted_from": "dec-3f7k9m2q", "summary": "Acme moves auth from Firebase to Supabase.",
                   "projects": ["prj-9x4t1b7e"], "sources": ["mtg-8c4n2p7w"] },
  "body": "Acme moves auth from Firebase to Supabase.\n\n## Decision\nUse Supabase for auth.\n" }
```

- **`origin` is required.** `whole`: `sources` is exactly that one `src-` id and the body is its body byte for byte, or the CLI refuses it; the CLI writes it as `reviewed`, and a second one of the same source comes back in `skipped` as `ALREADY_KEPT` (fine). `part` is refused since 0.16.0: a part is a checked row ([checked.md](checked.md)); a `part` Document written before stays as it is. `question` (the second example) only on a `whole` Document of a `task` source: the question the task tracks. `learned`: what the brain learned (extraction.md "Learned Documents"), a draft in `review_notes`; `sources` may be left out, but give them. `promoted`: `promoted_from` names an existing decision that has no promoted Document yet; it takes that note's lifecycle; `sources` may be left out.
- Leave `whole` and `promoted` Documents out of `review_notes`: they need no yes (a `whole` one is the input's own text, a `promoted` one is asked for in the session).

### A person or org skipped as WITHHELD_MATCH (SKILL.md step 7)

**A person or org skipped as `WITHHELD_MATCH`** (CLI 0.13.1 and later): the brain already has them but withholds their name until the cleanup of content you excluded is done (their whole note is withheld, or part of it), so step 4 found no match. Never write them again under another title. Take the new item out of the batch and use the skip's `existing` id wherever the batch named them (the meeting's `attendees`, a decision's `deciders`, step 8's `add_link`). With `cite` in the skip, the note's title and path are withheld: write the name as plain text, with no link. Without `cite`, read the note with `brain query --read <existing>` and link it by the `path` that returns. Name each one under Check by its `cite` label, or by the title the read returned: "Dana Whitfield → person per-3k8m2q7x, title withheld: awaiting cleanup; not created again. If that's someone else, say so." If the user says it is someone else, send the item again with `"distinct_from": ["<existing>"]` and the CLI writes it. The skip gives an id, not content: it is never evidence for an answer or a proposal (spec/eligibility.md §7).

### A meeting's or Document's Area (SKILL.md step 7)

**A meeting's or Document's Area follows its projects** (decision 0105 §2; spec/schema.md §4 meeting and reference). When the meeting note, or a Document this run writes, has `projects` and no `area` (the user set no Area on the row, and the source has none), set its `area` from those projects' `area`:
- every project has the same `area`: that Area;
- the projects have different `area`s: no `area`, and one line in the report (with the input's lines in an unattended run, under Check in an attended one): `<meeting or Document title>: its projects are in different Areas (<Area>, <Area>), so no Area was set.`;
- a project written in this batch counts by its own `area`.

An `area` the user set (on the row, or already in the note) stays, whatever its projects' Areas. Nothing older is backfilled. The Area is what Notion's read-only Domain rollup reads, so a meeting or Document with no Area shows no Domain.

## 3. The proposals batch

```json
{ "proposals": [
  { "kind": "update_fact", "title": "Acme budget: 80000 → 95000 EUR", "target": "prj-9x4t1b7e", "field": "budget",
    "after": "95000 EUR", "why": "Budget raised to 95000 EUR to cover the CMS licence.", "source": "mtg-pcpyn31n",
    "passages": ["mtg-pcpyn31n"] },
  { "kind": "update_fact", "title": "Carlos Ruiz role: Developer → tech lead", "target": "per-9t2c6m4a", "field": "role",
    "after": "tech lead", "why": "Carlos is now tech lead for the website.", "source": "mtg-pcpyn31n",
    "passages": ["mtg-pcpyn31n"] }
] }
```

- **`passages`** on every item (spec/eligibility.md §9.1; the CLI refuses an item without them, `INPUT_INVALID` at `/proposals/<i>/passages`): the passages the change rests on, a non-empty list, each once. Everything the change draws from counts: its value, its wording, its framing and `^[inferred]` lines, and the line that names a person for a link; every `^[src-…#¶n:…]` reference in its `content`, `answer` or `note.body` must be in the list.
  - **A selected input** (an extract, references/selection.md): the passage reference `src-…#¶n:<passage_hash>` of each paragraph it draws from, the hash from the extract's `passages`. A paragraph the extract doesn't hold is excluded: no change rests on it.
  - **An input with no paragraph ids** (minutes ingested whole, a document, a URL, a pasted text): the input itself, the same value as `source` (`"passages": ["mtg-pcpyn31n"]`, or the `src-` id). Add an owner ruling's source id when the change rests on the ruling too.
  - **A checked row** ([checked.md](checked.md)): the checked source, never its original. Once a checked source exists, an item that cites the original as `source` or in `passages` is refused (`CHECKED_ORIGINAL`): cite the checked source.
  - A change resting on a note the brain already has (a learned Document's own text) adds that note's id.

  A passage that is no longer live gets the item skipped as `SOURCE_EXCLUDED` (SKILL.md step 8). Never pad the list to look supported, and never leave out a passage the change draws from to get past the check: a change that restates an excluded paragraph is not written at all.

- **Don't send `before`;** the CLI fills it from the current fact, or with the list of `contested` entries when the field is held only as those. **`from`** (only `update_fact` and `contradiction` have one): leave it out for a meeting (the CLI uses the meeting's date). For any other source, send it: the date the text gives for the change ("approved on 5 December 2026" → `2026-12-05`), else the source's `file_date`; otherwise the CLI would use today. **`expires`** (the same two kinds): the last day the source states for the new value, else leave it out; put it in the title too (`Acme discount: 5% → 10%, until 31 Mar 2027`).
- **`add_link`** (decision 0028) adds one value to a list of an existing note. Send one item per link, each with its own `title` and `why`: inside a part, the CLI folds it into the part's `review_notes`, where the links of one `target` and `field` are one item, decided whole ("People on Acme website: + Lucía, + Tomás"); outside one, it groups the items with the same `target` and `source` into one proposal (decision 0037) and writes the group's title itself:
  ```json
  { "kind": "add_link", "title": "Acme website: add Lucía Fernández to People", "target": "prj-9x4t1b7e", "field": "people",
    "after": "per-zzvs98vn", "why": "Lucía Fernández (Acme, marketing lead)", "source": "mtg-pcpyn31n", "passages": ["mtg-pcpyn31n"] }
  ```
  `field` is one of `aliases`, `tags`, `projects`, `people`, `attendees`, `deciders`. A value that is already listed is skipped as `ALREADY_LINKED`.
- **`why`** is the sentence from the minutes, verbatim: a sentence of an included paragraph, never of an excluded one (SKILL.md, "The writing rule").
- **`title`** reads as the question the session asks: `<subject> <field>: <old> → <new>`.
- **Other kinds** (spec/schema.md §11):
  - `add_to_note`: `target`, `content`. A link in `content` is relative to the target note's folder.
  - **From the brain** (decision 0100 §3; [task-document.md](task-document.md)): an `add_to_note` with `"section": "from_the_brain"`, on a `whole` Document kept from a task. `content` is one or more lines `- <text> ([<title>](<relative link>))`, each link to an existing knowledge note other than the target, and every cited note's id is in `passages`. It is never folded into a `review_notes`; lines already in the section are dropped, and an item left with none is skipped as `ALREADY_ADDED`:
    ```json
    { "kind": "add_to_note", "section": "from_the_brain", "title": "Check go-live with hosting: from the brain",
      "target": "ref-4k8m2q7w", "source": "src-7c2m9q4x", "passages": ["dec-3f7k9m2q"],
      "content": "- The site goes live on 4 March in three regions ([Go-live date](../decisions/2026-11-02-go-live-date.md))",
      "why": "What the brain holds on the go-live date." }
    ```
  - `update_body` (decisions 0045, 0049): `target` = a Document (`reference` note) whose `origin` isn't `promoted`, `content` = its whole new body, every unchanged line copied exactly. The CLI stores the old body's hash, so a body changed meanwhile is caught as stale, and refuses a `content` equal to the body (`NO_CHANGE`).
  - `contradiction`: `target`, `field`, `after` (the target must have a current value).
  - `supersede`: `target` = the new note, `supersedes` = the old one.
  - `merge`: `target` = the duplicate, `merge_into` = the survivor.
  - `new_item`: `note`, a `note new` item without `id`, for a decision or question of a meeting that already existed.
- **`review_notes`** (decisions 0041, 0096, 0098): one per part, with the part's `subject` (a note id, or a plain name of at most 80 characters), in the same batch as the part's `add_link` and `add_to_note` items and its `update_fact` items for a fact the note doesn't have yet, each carrying the same `source` and `subject`; the CLI folds them into it as lettered items (changes first, then notes, then links). An `update_fact` for a fact the note already holds (as a current value or only as `contested` entries), and an `update_body`, are never folded: each is its own proposal, asked in its part. An item that could fold but whose `subject` has no `review_notes` in the batch, while its `source` has one, is refused (`INPUT_INVALID`):
  ```json
  { "kind": "review_notes", "source": "mtg-pcpyn31n", "subject": "prj-9x4t1b7e",
    "notes": ["mtg-pcpyn31n", "per-zzvs98vn", "dec-axker49q", "dec-xe9x6apm", "que-wtnyy4r6", "que-zv7ckbtk"],
    "note_passages": { "mtg-pcpyn31n": ["mtg-pcpyn31n"], "per-zzvs98vn": ["mtg-pcpyn31n"], "dec-axker49q": ["mtg-pcpyn31n"],
      "dec-xe9x6apm": ["mtg-pcpyn31n"], "que-wtnyy4r6": ["mtg-pcpyn31n"], "que-zv7ckbtk": ["mtg-pcpyn31n"] } }
  ```
  `source` is the meeting id for minutes, else the source's id: the same value the batch's other proposals carry. `notes` lists every knowledge note `note new` created for this part (never the source), or is `[]` when it created none (a re-read, or a part with only additions). `note_passages` gives each listed note its passages, by the rules of `passages` above (for a selected input, the `src-…#¶n:…` of the paragraphs its body and facts draw from); no key for a note not in `notes`, and none at all with `notes: []`. The review_notes itself takes no `passages`: each folded change and link brings its own. The CLI writes the title ("From Acme launch review, Acme website: 1 change, 6 new notes and 2 links"). A note can be in only one `review_notes`. The reply's `created` has one proposal per part, its `input_indexes` naming the items it holds.
- **Unsure flags and repeats** (decision 0090 §6, kept by 0096; spec/cli.md §5.6): each flagged item is asked in its part before the part's yes (references/parts.md), and the yes doesn't cover one the user turned down or left for later. Write them when you judge them, never as decoration:
  - `unsure` (a list of one-line strings) on a folded `update_fact`, `add_to_note` or `add_link` item, or on a note through `note_flags` (`{ "<note id>": { "unsure": [...] } }`, only notes of `notes`), when **two passages give different values** for what the item sets (a number, a date, a name, a status), when **you chose a value between readings** (a candidate count against a starting count, a suggestion against a decision), or when **you matched a person or project by name only**. Each flag names both passages, the reading you chose, and that the ingest judged it: `"¶1 lists eleven candidate depots and ¶4 says the pilot starts with nine: I chose 9 (the ingest's reading)."`
  - `repeat` (one short key, the same string on each) on items that record the same thing: a decision written as a fact, a body addition and a new decision note gets `"repeat": "pilot starts with nine depots"` on all three (on a note through `note_flags`). The part asks the user which to keep.
  - Anything else stays unflagged.
  ```json
  { "kind": "update_fact", "target": "prj-…", "field": "pilot_depots", "after": "9", "source": "mtg-…", "passages": ["src-…#¶4:…"],
    "unsure": ["¶1 lists eleven candidate depots and ¶4 says the pilot starts with nine: I chose 9 (the ingest's reading)."],
    "repeat": "pilot starts with nine depots" }
  ```
- **`answer`** (decision 0041), on an open question the input answers:
  ```json
  { "kind": "answer", "title": "Who owns the mobile app: Carlos Ruiz", "target": "que-8n3v5x1d",
    "answer": "Carlos Ruiz owns the mobile app.", "answer_note": "dec-axker49q",
    "why": "Carlos takes over the mobile app from January.", "source": "mtg-pcpyn31n", "passages": ["mtg-pcpyn31n"] }
  ```
  `answer_note` only when a note answers it (usually a decision of this batch). A question that already has an answer is skipped as `ALREADY_ANSWERED`.
- **A re-run is safe:** identical pending proposals are skipped as `DUPLICATE_PENDING`.

### One part's items, and the dry run (SKILL.md step 8)

- per part, **one `review_notes`**: `{ "kind": "review_notes", "source": "<mtg-id, or the src- id for any other input>", "subject": "<the part's note id, or its plain name>", "notes": [<the part's knowledge notes from step 7: the meeting, people, decisions, questions, `learned` and `part` Documents; never the source, and never a `whole` Document>], "note_passages": { … } }`, with `notes: []` when the part has no new note. It takes in what goes in with the part's yes, each sent as its own item with the same `source` and `subject`: a link → `add_link` (a person joining a project's `people`, an attendee missing from an existing meeting, a new alias, decision 0028); text added to a note → `add_to_note`; a fact the note doesn't have yet → `update_fact`. Mark what you are unsure of with `unsure`, `repeat` and `note_flags` (cli-inputs.md, "Unsure flags and repeats"): those items are asked in their part;
- every change that removes or replaces something the brain holds is a proposal of its own, asked in its part: a new value for a fact the brain holds → `update_fact` (the CLI sets `before`); two sources disagreeing → `contradiction`; a Document's new text from a new version of its file → `update_body` (references/extraction.md, "Documents"; never on a promoted Document); a new decision replacing an older one → `supersede` (the new decision is in step 7's batch); a likely duplicate → `merge`; a new decision or question for a meeting that existed before this run → `new_item`; the material answers an open question the brain already has → `answer` (the answer in one sentence, the quote as `why`, `answer_note` = the note that answers it, usually a decision of step 7).

Check the batch with `brain proposal new --dry-run`. `DUPLICATE_PENDING`, `ALREADY_LINKED` and `ALREADY_ANSWERED` skips are fine: the change already waits for a decision, is already made, or the question already has an answer; leave it out of the parts. `NOTHING_TO_REVIEW`: that part brings nothing new. `SOURCE_EXCLUDED` means the change rests on a passage that is no longer live: propose it again only from live passages, if they support it alone, and otherwise drop it; never reword it to get past the check. Name it under Check without its wording ("1 change left out: it rested on content you excluded").

## 4. Action items (Notion mode)

From a meeting:

```json
{ "items": [
  { "title": "Set up the Contentful space", "owner": "Carlos Ruiz", "due": "2026-12-17", "projects": ["prj-9x4t1b7e"] },
  { "title": "Write the blog launch post", "owner": "Lucía Fernández" }
] }
```

`brain sync tasks --meeting mtg-pcpyn31n --input <file>` turns these into Notion payloads using the Tasks mapping in `brain.json`. Leave out `due` when the minutes say "no date". `projects` is the project ids the task is about; leave it out when the task is about the meeting's own project(s), and the meeting's projects are used.

From any other source, the owner's tasks only ([extraction.md](extraction.md), "Tasks for the owner"); no `owner`:

```json
{ "items": [
  { "title": "Send Carlos the migration plan", "due": "2026-12-05", "projects": ["prj-9x4t1b7e"] }
] }
```

`brain sync tasks --source src-5t8n2v6q --input <file>`. A task with no `projects` gets no project.

From a selected extract with a Scope (decision 0067; [selection.md](selection.md) §6): `extract-plan` returned `{ "item": "s1.i2", "done_when": "Venue confirmed in writing", "due": "2026-12-17", "project": "Acme website", "notes": null, "problems": [] }` and the project resolves to `prj-9x4t1b7e`, so the item is

```json
{ "items": [ { "title": "Book the venue for the launch event", "item": "s1.i2", "due": "2026-12-17", "projects": ["prj-9x4t1b7e"] } ] }
```

and the page is created with the body `Done when: Venue confirmed in writing`. A quick follow-up never appears here. Its backlink is the source's Inbox row: until that row is published, the item lists it in `pending_relations`, so publish the source first ([notion.md](notion.md), "Publish").

### Who a Waiting On task names (0.19.0)

A `waiting_on` item names the person you wait on: `"owner": "<their name as written>"`. Give it `"owner_person": "<per- id>"` too when that name is the title or an alias of exactly one person note that `brain query --candidates "<name>" --types person` returns; the brain then puts the person in the task's **People** (a relation, the default Tasks database). Never guess: a name that matches no person, or two, gets no `owner_person`, and `sync tasks` answers with a `TASK_OWNER_NOT_SET` warning; the task is created with People empty, and the report names it under Check: `"<title>": People left empty, "<name>" matches no person` (or `matches <n> people`). Only a task the brain creates gets People, only a Waiting On one (your own tasks keep it empty, which means yours), and the brain never changes People on a task afterwards. A database whose owner is a person or text property takes the name as before; `owner_person` is checked there and not sent.

## 5. Log line

```sh
brain log ingest mtg-pcpyn31n created=7 proposals=3 tasks=2 --brain <brain> --json
```

- **`created`:** the number of notes `note new` wrote, the source included.
- **`proposals`:** the number `proposal new` created; skips don't count.
- **`tasks`:** the number of Notion tasks created, 0 in Markdown-only mode.
