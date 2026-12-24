Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.10 `brain lint`

```text
brain lint [<path>…] [--strict]
```

Validates the brain against schema §15 (CX-05). With paths (relative to the brain), only issues **in those files** are reported, but cross-file checks still read the whole brain. `brain.json` is always checked. Exit 1 if any error, or any warning with `--strict`.

**Language** (0.24.0, [language.md](../language.md)): every finding is English in every brain, the ones about the skills included: the agent says what is wrong in its own words. A view is still compared with the one the brain would write today, in its language. The same trouble shown by `brain status` or by a refusal is in the brain's language.

```json
{ "data": {
    "errors": 1,
    "warnings": 1,
    "files": 24,
    "issues": [
      { "severity": "error", "rule": "missing-ref", "path": "knowledge/decisions/2026-12-03-use-supabase-for-auth.md", "line": 9, "id": "dec-7k2m9q4x", "message": "decided_in mtg-0000aaaa does not exist" },
      { "severity": "warning", "rule": "freshness", "path": "knowledge/people/maria-lopez.md", "line": 18, "id": "per-3h8w2n6c", "message": "\"currently\" in an undated note without (as of YYYY-MM-DD)" }
    ]
} }
```

The skill rules (`product-file` for skills, `skills-*`, `skill-*`) have `line` 1 and `id` `null`, and are reported at the path the table names; a path filter keeps them only when it matches that path. Issues have severity `error`, `warning`, or `info`. Information is listed in `issues` but is counted as neither an error nor a warning, and does not make `--strict` fail. Domains remain linted even while their module is off. Issues are sorted by `path`, `line`, `rule`, then `message`. `line` is 1-based: the line of the offending frontmatter key or body line, or 1 when not locatable. `id` is `null` when the file has no readable id.

| Rule | Sev | Schema §15 item |
|---|---|---|
| `not-a-note` | error | `.md` in a note folder without frontmatter `id` (§3.7) |
| `unparseable` | error | frontmatter is not valid YAML |
| `schema` | error | frontmatter fails the JSON Schema (incl. missing required field, summary > 400) |
| `brain-config` | error | `brain.json` fails its schema (lint runs even then, §4) |
| `id-format` | error | malformed ID, or a prefix that is not one of schema §1 (the prefix may differ from the current `type`, which can change) |
| `id-duplicate` | error | same ID in two files |
| `wrong-folder` | error | type outside its folder (schema §2); a source outside the folder of its key (`sources/notion/`, `sources/files/`, `sources/text/`, from 0.20.0 `sources/apps/`); a view outside the folder of its `view_kind` |
| `missing-ref` | error | frontmatter reference or relation target does not exist |
| `broken-link` | error | relative Markdown link to a missing file, in a note the brain writes: not checked in a source or a Document with `origin: whole` (0091) |
| `wikilink` | error | `[[…]]` in the body of a note the brain writes (0002): not checked in a source or a Document with `origin: whole`, whose text is kept as it is (0091) |
| `unknown-marker` | error | `^[…]` other than `^[inferred]`, `^[ambiguous]`, in a note the brain writes: not checked in a source or a Document with `origin: whole` (0091) |
| `source-hash` | error | source body does not match `content_hash` |
| `view-cited` | error | a note's `sources` cites a view |
| `fact-timeline` | error | `facts` key without matching accepted timeline entry (unless contested) |
| `supersession-pair` | error | one side of `supersedes`/`superseded_by` missing |
| `meeting-backref` | error | `decided_in`/`raised_in` disagree with the meeting's lists |
| `superseded-valid-until` | error | superseded decision without `valid_until` |
| `superseded-unlinked` | error | superseded decision without a `superseded_by` relation (0005) |
| `decision-sources` | error | decision without `sources` (0005) |
| `memory-scope` | error | memory reach lists do not match `scope` |
| `proposal-status` | error | proposal `status` and `decision` do not match schema §11.1 |
| `notion-parts` | error | a source's `notion_parts` names a part above its body's part count (schema §4) |
| `review-notes` | error | a `review_notes` lists a note that isn't a knowledge note, or a note another `review_notes` also lists (0041), unless one excluded it and the other has `deferred_from` = that one (0045) |
| `source-replaces` | error | a source's `replaces` names a note that isn't a source (a missing id is `missing-ref`), or a source two others replace (0045) |
| `unknown-lineage` | warning | a knowledge note's `sources` names a source or meeting whose input cannot be determined (no `source_key`, `extract_of` or meeting `source`): its evidence is never live while any suppression is active (0055, capture-and-review §5.1) |
| `report-source-excluded` | warning | a line of a report links a note that a suppression restricts (whole, or some of its lines, timeline entries or facts): flagged "(source excluded)" at that line, never edited by the brain; the next refresh is written from `brain query`, which leaves the restricted claims out (capture-and-review §5.1) |
| `workflow-record` | error | a record under `_workflows/` that isn't readable JSON or fails its `spec/schemas/workflow.schema.json` definition, a record whose id isn't its file name, or an item's `depends_on`, an artifact's `item`, an operation's `target` or an adoption map entry naming a record that doesn't exist (connected-workflows.md §12) |
| `factory-record` | error | an entry of `brain.json` `factories` that breaks a check of schema §12 (a repeated id, name, repo or path; a repo, Area or Project that doesn't exist), or a non-ended workflow whose `destination.factory` is no entry (0.18.0). One issue per problem, at `brain.json`, line 1 |
| `connected-record` | error | a file of `_connected/` (when present) that isn't readable JSON or fails `spec/schemas/connected.schema.json` (`$defs/rule` for `<app>.json`, whose `app` must be its file name; `$defs/passList` for `passed.json`), a rule's `area` or an `areas` entry naming no Area, a `files` entry whose `rule` has no rule file, a `files` entry repeated (`key`) or a `skipped` one (`rule` and `digest`) (0.20.0, capture-and-review §14.3, §14.6); `pull` refuses with `CONNECTED_UNREADABLE`. Any other file in `_connected/` is an error too. One issue per problem, at that path, line 1 |
| `database-registry` | error | an entry of `brain.json` `databases` that breaks a check of schema §12 (a repeated `name`, or `app`, `id` and `sheet`; an `area` or `project` that doesn't exist); a warning for a `database:<name>` switch that is `on` with no entry in `source` or `reference` (0.20.0, 0134 §7). One issue per problem, at `brain.json`, line 1 |
| `assistant-dismissals` | error | `_assistant/dismissals.json` (when present) isn't readable JSON, fails `$defs/dismissals` of `spec/schemas/assistant.schema.json`, or repeats a `key` ([assistant.md](../assistant.md) §8); `assistant findings` refuses with `DISMISSALS_UNREADABLE`. One issue per problem, at that path, line 1 |
| `weekly-state` | error | `_weekly/state.json` (when present) isn't readable JSON, fails the state schema of `spec/schemas/weekly.schema.json`, or repeats a `key` in `shown` or `queued` or a week in `weeks` ([weekly-review.md](../weekly-review.md) §9.5; 0.15.0); `weekly plan` refuses with `WEEKLY_STATE_UNREADABLE`. One issue per problem, at that path, line 1 |
| `suppression-record` | error | a file of `_suppressions/` (or the folder) cannot be read or is malformed (0055, capture-and-review §5.3); retrieval commands refuse with `SUPPRESSIONS_UNREADABLE` |
| `proposal-items` | error | a `review_notes` `items` list that does not give every note, link and change exactly one immutable `it-` id, an item that refers to something the proposal does not hold, or an `item_decisions` entry that names no item or repeats one (0055, capture-and-review §7.2) |
| `proposal-fingerprint` | error | a proposal's `fingerprint` that doesn't match it (schema §11.4): its `target`, `field`, merge pair (`target` and `merge_into`, different and sorted), a promotion's `source`, a theme's one learned Document; or an `evidence` id that names no meeting or source (0052, 0076) |
| `extract-passages` | error | an extract source's `passages` does not list the `<!-- passage ¶n -->` paragraphs of its body in order, or a paragraph no longer matches its 8-hex hash (0055, capture-and-review §4.5) |
| `passage-ref` | error | a `^[src-…#¶n:hash]` in a note body names a source that is not an extract, a passage it does not hold, or the wrong hash; or a note lists an extract in `sources` but cites none of its passages and isn't marked independent of its input (`lineage_cleared`, 0178) (0055, capture-and-review §5.1) |
| `update-body` | error | an `update_body` proposal, or an `update_body` entry of a `review_notes`'s `changes`, whose target isn't a `reference` (0045) or is a `promoted` (0049) or `session` (0.23.0, 0133 §3) one; an `update_body` entry is folded only in a proposal written before 0.16.0 (§5.6) |
| `promoted-from` | error | a Document's `promoted_from` names a note that isn't a decision, or a learned Document with a `con-` id (a concept promoted before 0.9.1) (a missing id is `missing-ref`; set without `origin: promoted` is `schema`) (0049, 0071) |
| `concept-retired` | error | a `type: concept` note: `concepts are learned Documents since 0.9.1; run brain upgrade` (0071, §5.15 step 5a) |
| `product-file` | error | product-owned content differs from the installed package (§5.15, 0038) or, for skills, from the pin (0059, skills-delivery §6.4). Skills are compared against the lock (`pinned`, `drift`, `missing`, `incompatible`), against the package snapshot while `unpinned`, and not at all while `invalid`; a skill your own version stands in for isn't compared (0.21.0, skills-delivery §13.3). One issue per case: a pinned skill's folder missing from `.agents/skills/` or `.claude/skills/` (path = the folder); a listed file in it missing, not a regular file or with different bytes; an entry in it the snapshot doesn't list (an unlisted folder is one issue; **Claude Code's sandbox leftover is not an entry**: an empty folder `.cc-writes`, or a folder `.claude` that holds nothing but an empty `.cc-writes`, which Claude Code's OS sandbox leaves wherever its shell stood; a `.cc-writes` that holds anything is reported, CC-459); `AGENTS.md` missing, its rules markers missing, out of order or duplicated, or its block differing from the template's (path `AGENTS.md`; always against the package); `.claude/agents/ultimate-assistant.md` missing or differing from the template's (that path; always against the package, [assistant.md](../assistant.md) §10). Folders the snapshot doesn't name are not checked. The message names the snapshot (`ultimate-brain-skills 1.2.0`; `ultimate-brain <version>` for `AGENTS.md`) and says: run `brain upgrade`, or file a finding. While `unpinned`, an invalid package snapshot is the broken-install case (§5.15) |
| `skills-lock` | error | `skills.lock.json` is invalid (§5.28): `skills.lock.json is invalid (<reason>); run brain upgrade to rewrite it` |
| `skills-incompatible` | error | the pin excludes the running CLI: the `SKILLS_INCOMPATIBLE` message (§5.28) |
| `skills-unpinned` | info | no `skills.lock.json`: `skills are not pinned; run brain upgrade to pin them` |
| `skills-update-available` | info | the pin is `pinned` or `drift` (lint doesn't tell them apart) and the package snapshot is compatible and has the pin's name with a higher version, or another name: `<package name> <version> is available (pinned: <name> <version>); run brain upgrade` |
| `skill-duplicate` | error | a folder of a tree other than `N/` whose name or `SKILL.md` names a checked skill `N`, without case (skills-delivery §5.2, §13.4): `<path> and <tree>/<N> both define the skill <N>, and neither is your version of the other: rename one, or remove it` |
| `own-skill` | warning | a version of yours of a product skill that isn't whole: its `metadata` in one tree only or without a baseline, a `replaces` that isn't its folder's name, or two trees that differ; the messages are skills-delivery §13.3's (0.21.0) |
| `skill-competing` | warning | a global copy (`~/.claude/skills/N`, `~/.agents/skills/N`, `~/.codex/skills/N`, any entry type) or the retired plugin enabled in `~/.claude/settings.json` or the brain's `.claude/settings.json` (skills-delivery §5.2). Paths keep the literal `~/`; without `HOME` the home checks are skipped |
| `orphan` | warning | a `reviewed` knowledge note other than a domain, area, goal, project, meeting or memory, with no `area` and no `projects`, that no other knowledge note references or links (its id in any frontmatter field, a relation, or a body link to its file); proposals, views and sources don't count: `nothing links to it and it has no project or area` (0052) |
| `note-size` | warning | a knowledge note whose body is over 1,500 words or over 10 KB (10,240 bytes of UTF-8): every knowledge type except Documents (`reference`) whose `origin` is `whole`, `part` (or absent), `workflow` or `session` (0.23.0), which hold whole texts on purpose; learned and promoted Documents are checked, since they hold the brain's or the user's own text (0076 §7). Sources aren't knowledge notes and aren't checked |
| `near-duplicate` | warning | a pair the `near_duplicate` signal finds (§5.32: one type, `draft` or `reviewed`, the same types left out, a name of one matching a name of the other), unless the pair's `merge:` fingerprint is held (schema §11.4: waiting for a decision, or skipped): one warning per pair, at the path of the note whose path sorts first, `may be the same <type> as "<title>" (<path>)` naming the other (0052) |
| `unknown-key` | warning | frontmatter key that the type's schema does not declare: the core fields, plus the knowledge fields (knowledge types), plus the type's own fields. `why` on a person is unknown |
| `freshness` | warning | schema §10 |
| `summary-length` | warning | summary longer than 200 characters |
| `no-sources` | warning | knowledge note without `sources`, except area, goal and project (often created in Notion), decisions (an error, above) and a Session Document (`origin: session`), which names no source by design (0133 §3) |
| `view-stale` | warning | a view's generated block is out of date |
| `report-stale` | warning | one per readable report with changed evidence, with the label from [report §5.18.1](report.md#5181-evidence-freshness-0112-7-cc-376-q15) |
| `report-freshness-unknown` | warning | one per readable report whose evidence freshness is unknown, with that section's refresh message |
| `index-stale` | warning | `index.md` would change on `brain index` (path `index.md`), or the structure block of `AGENTS.md` would (path `AGENTS.md`, §5.8.1) |
| `agents-md-size` | warning | the brain's `AGENTS.md` is 28 KiB (28,672 bytes) or more: `AGENTS.md is <n> KiB; Codex reads only its first 32 KiB, so "My rules", at its end, may be cut: shorten "My rules".` (0.20.0, 0125 §4; [memory.md](../memory.md) §3.4) |

#### 5.10.1 An edit nobody agreed (0.20.0, decision [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.7)

| Rule | Sev | When |
|---|---|---|
| `unmatched-edit` | warning | a field of a reviewed note differs from its last agreed value, and no weekly row has named it yet: `<field> changed without your yes: say "that change is mine" if it is` |
| `agreed-state` | error | `_agreed/state.json` isn't readable JSON, fails `spec/schemas/agreed.schema.json`, or repeats a note id. One issue, at that path, line 1; `unmatched-edit` then reports nothing |
| `agreed-state` | warning | the file is missing, and `skills.lock.json`'s `installed_by` is 0.20.0 or later (its release candidates included). One issue, at that path, line 1: `missing, so no change to a reviewed note is checked: put it back from Git, or run brain upgrade, which takes today's notes as agreed` |

**What is compared.** The note as it is in the working tree against its last agreed state, which `_agreed/state.json` keeps. Lint reads no commit, so:
- an edit reads the same committed or not;
- a commit that holds an applied proposal and another change gives a finding for the other change only;
- a note is known by its `id`, so a renamed or moved file is no change. A changed `title` is a change of the field `title`.

A note is compared when it has an agreed state, whatever its `lifecycle` says now (a hand edit from `reviewed` to `archived` is a finding on `lifecycle`). A note with `lifecycle: reviewed` and no agreed state was set reviewed by nobody's yes: one finding, on `lifecycle`. A draft that was never reviewed isn't compared. A reviewed note whose file was deleted gives no finding of this rule; its entry stays, so the file put back reads as before.

**The fields.** Each frontmatter key on its own, each fact as `facts.<key>`, and the `body` as one field. Left out: `id`, `notion_fields`, and every field whose Owner is system (schema §3, §4), except `type`, which is compared. Keys the type's schema doesn't declare, and a fact whose key isn't a fact key (schema §5), are one field, `other`, so a key made of someone's words is never named.

**The finding** is one issue per note and field, with the note's path and id and the field's name in the message; never the old or the new text. `line` is the key's line, the first line of the body, or 1 when the field was removed.

**`_agreed/state.json`** is JSON, not a note, and is committed with the notes it describes. It holds ids, field names and hashes, never text. One line per note, sorted by id, so two computers that changed different notes seldom conflict:

```json
{ "version": 1, "notes": {
"dec-7k2m9q4x": { "agreed": { "assessment": "5b1e09c7d2f4a836", "body": "c04f7a1be2965d38", "title": "91d3e6f2087ab45c" }, "reported": { "body": { "hash": "7e20b9d4f1c6a385", "week": "2026-W50" } } }
} }
```

- `agreed`: each field the note had when it was last agreed, with its hash. A field not in it was absent. A note nobody agreed has no `agreed`, only the `reported` `lifecycle` once a row has named it.
- `reported`: each unmatched field a weekly row has named, with the hash of the value it had then (`null` when the field was removed) and the row's week. `week` is `null` for a value that was uncommitted when the baseline was taken (below): no row named it, and none will. Absent when there is none.
- **The hash** is the first 16 hex characters of the SHA-256 of the value as JSON (keys sorted, no spaces, UTF-8), so YAML's layout doesn't count. The body is hashed as text, with CRLF read as LF and blank lines at its start and end dropped.

**What counts as agreed.** Three things, and nothing else:
1. **An applied proposal**, whoever applied it under its rules: `chat`, `tick` or `cleanup` (schema §11.6).
2. **Any other write by a command of the program**: a note created, a Lifecycle you set in Notion, accepted wording, a relation's other half. A skill or an agent that edits the file itself is no command.
3. **A change you marked as yours** (§5.49).

**How a command keeps it.** Every command that writes a knowledge note updates `_agreed/state.json` in the same operation (§3.6, and its journal when it has one), and lists it among the paths it changed, so it goes in the same commit. **The notes are written first, this file last.** A failure restores both (§3.6), and `recover` undoes both when there is a journal. A crash between the two, in a command with no journal, leaves the new note with its old agreed state: a finding you can mark (§5.49), never a change that passes as agreed and never a lost one.
- **The note becomes `reviewed`**, or is created so: its entry is the whole note as written. Your yes covers the draft as it was, hand edits included.
- **The note stays `reviewed`:** only the fields the write changed. A field that matched `agreed` gets its new hash there. A field that didn't match stays unmatched, since adding to a text doesn't agree the rest of it; when it matched `reported`, the new hash goes there, so it isn't named again. **A whole value you decided is agreed, whatever was there before:** the value an `update_fact`, `contradiction`, `set_field`, `notion_correction` or `answer` sets, the body of an `update_body`, accepted wording, a value you set in Notion.
- **The note leaves `reviewed`:** its entry is removed.
- **`cleanup undo`** (and a ticked `U`) gives each field it restores the hashes it had in the commit's parent, and a note whose entry the clean-up removed its whole entry from there. A field it doesn't change keeps what was marked or named since. With no such file in the parent, the undo counts as any other write.

The file is no part of a Weekly row item's base, nor of the files an undo checks for changes: every command touches it.

**Once.** A finding ends, and lint stops naming it, when a weekly row has named it ([weekly-review.md](../weekly-review.md) §3.2), when you mark it (§5.49), or when the field has its agreed value again. Until then each lint names it; lint writes nothing. A later edit of a field a row has named is a new finding, since the value differs from `reported`.

**The baseline.** `init` writes the file from the reviewed notes the folder already has, usually none. `upgrade` writes it when it is missing, from every reviewed note as it is that day (§5.15 step 5b): nothing that happened before is ever a finding. With no file, `unmatched-edit` reports nothing and no other command creates it.

**An uncommitted edit on that day** is in the baseline and in no commit yet, so both forms are accepted: `agreed` is the committed note, and each field the working tree has otherwise goes to `reported` with its hash there and `week: null`. Whether you then commit the edit or discard it, and on another computer that pulls the upgrade without it, nothing is a finding; a third value is. A note counts when either form is reviewed, matched by `id`; one with no committed form is taken as it is.

**An unreadable file** (a merge left unfinished): a command that would write a knowledge note (`upgrade` too, when step 5a converts one), `brain mine`, `weekly plan` and `weekly record` refuse with `AGREED_UNREADABLE` and write nothing, rather than lose what was agreed. The message says to finish the merge, or to remove the file and run `brain upgrade`, which takes that day's notes as the new baseline.

**What it is not.** It shows a change that went around the program. It is no lock: who can edit a note can edit this file too.

#### 5.10.2 A quote, a number and a date against the passage they cite (0.20.0, [0138](../../decisions/0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md) §2, [0140](../../decisions/0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md) §2)

| Rule | Sev | What it finds |
|---|---|---|
| `quote-not-in-passage` | warning | a quote, a number or a date on a body line that is not in the passage the line cites |

**The level.** `brain lint` gives a warning for every note on disk, whenever it was written: a note doesn't record the version that wrote it. The stop is at the writing: `brain note new` refuses a new draft with a wrong quote (§5.5). A draft written by hand, without the CLI, gets only the warning. Numbers and dates are a warning everywhere.

**Which notes.** Knowledge notes, except a Document with `origin: whole` (someone else's text, kept as it is). Code blocks and HTML comments are not read.

**What a line is compared with.**
- **A line with passage references** (`^[src-…#¶n:hash]`): the passages it cites. With several, one that holds the value is enough. If one of them can't be read exactly (no such source or passage, or a hash that doesn't match), the line is not compared: `passage-ref` and `extract-passages` report that.
- **A line with none:** by schema §9 it is stated by a source in `sources`, so it is compared with the inputs listed there, when they have no paragraph identities. A meeting leads to its `source`, and a source to the versions it `replaces`. One input that holds the value is enough. The line is not compared when:
  - `sources` is empty, or an entry leads to no text the brain holds, to an extract, or to a source whose body doesn't match its `content_hash`;
  - it is a heading, a `Source:` line, or carries `^[ambiguous]`;
  - it links a decision, a question, a Document, a meeting or a memory that isn't in `sources`: it may say what that note holds;
  - the text is the user's: a Document with `origin: promoted`, `workflow` or `session`, or a note with a `Source: user-correction:…` line.
- **A line with `^[inferred]`** is never compared.
- **What the brain stores with an input counts as part of it:** its title and its date, and a meeting's title, date and attendees (names and aliases).

**Kept-out text.** A finding never depends on text that eligibility.md §2 rule 3 keeps out, so it can't be used to guess what that text holds:
- on a line that cites a passage that is not live, a quote that no live passage of the line holds always gets the finding "was not compared" below, whatever the kept-out passage holds; a number or a date there gets none;
- a line with no reference is not compared when any input, meeting or attendee it would be read with is restricted, wholly or in part;
- while a suppression record can't be read, nothing is compared (`suppression-record` reports it).

**Quotes.** Text between “ ”, " ", « » or „ “ on one line, of three words or more. Single quote marks are not read, since they are also apostrophes; neither are straight marks that don't pair up on the line.
- **The normal form:** case, spacing, the kind of quote mark and the kind of dash are ignored, and so are Markdown's own marks and punctuation at the quote's two ends. A full date counts by its day, as below. Words are compared whole.
- **A cut** (`…` or `...`, in brackets or not): each piece must be in the same passage, in order. A cut that drops a "not" is no finding.
- A quote that is only a link to a note is that note's title, and is not compared.

**Numbers.** Four kinds: a number with a currency, a number with a unit, a percentage, and a number of four or more digits. A number that is part of a word, a code, a time, a version or a link is not read.
- **The normal form:** digit grouping, the decimal mark and the currency's place are ignored, and `80k` is 80,000. Where a number can be read two ways (`1.234`), either reading may match.
- **The currency or unit** must not be another one: 95,000 USD doesn't match 95,000 EUR. A number with none in the passage matches. Only common units are known, in English and Spanish.
- A number the passage writes in words before the same unit ("three weeks", in English or Spanish) can't be read exactly: no finding.
- A year that is the year of the input's own date is in the input.

**Dates.** A full date: a day, a month and a year.
- **The normal form** is the calendar day, whatever the written form: `2026-11-14`, `14 November 2026`, `Nov 14, 2026`, `14 de noviembre de 2026`, `14/11/2026`. Where day and month can be read two ways, either may match.
- **A date mention the ingest resolved** (§5.14.7, "Date mentions") is read as its day, without its time; a range is its two days; the tag of a page read before 0.18.0 is read the same way.
- A day and month with no year in the passage match that day in any year, and a month name the CLI doesn't know matches any month.
- `(as of YYYY-MM-DD)` (schema §10) is the brain's own stamp and is not read.

**The finding** is one per line and kind, with the note's path, id and line. The message names the kind and the reference (or the ids in `sources`), never the quote, the value or any text of the passage:
- `a quote on this line is not in src-4m9q2x7c#¶4:3fa1c2d9` (or `a number`, `a date`);
- `a number on this line is not in mtg-8c4n2p7w, which this note cites`;
- `a quote on this line was not compared: src-4m9q2x7c#¶4:3fa1c2d9 is kept out of the brain`.

It approves nothing and changes nothing: no finding is no proof that a line is true, and an old note's fix is a proposal (0003). A draft with a finding doesn't get the checked mark (0123 §8), once that exists. The check calls no Notion and gives the same result on macOS and Windows.
