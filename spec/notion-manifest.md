# The manifest of the Notion space

**Status:** contract, 0.22.0 (CC-530)
**Decisions:** [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §9 (one machine-readable manifest; the tables kept in step by hand are generated from it); [0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7 (fixed keys, an English label beside each, Español a second label); [0167](../decisions/0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md) §1 and §3 (views and page sections too; what isn't in it is yours); [0106](../decisions/0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) §5 (the name map); [0022](../decisions/0022-architecture-changes-repo-first.md) (the product's design changes in this repo first).

One file, [`notion/manifest.json`](../notion/manifest.json), describes the Notion space the product ships: each database, its properties, their options, who owns each and who may write it, and the views and page sections of the product's pages. It is the machine-readable form of [docs/notion-space-design.md](../docs/notion-space-design.md) §1 to §5 and [notion/views-guide.md](../notion/views-guide.md), as of the template version it names. The design document stays the human description, and the two are tested equal (§6). The manifest ships in the npm package (`notion/` is in `files`), and the CLI reads it.

## 1. What it holds and what it doesn't

**It holds** the product's own design (0167 §1): the databases, properties, options, views, templates' views and page sections that the product ships and changes through a migration (0022).

**It never holds:**
- **An id of a real space.** No database, data source, page, property or view id. A space's ids are bound locally: the database ids in the brain's `brain.json` (`notion.databases`, spec/schema.md §12), and anything finer in the user's own brain, never here. A test refuses a Notion id in the file (§6).
- **Anything of yours.** A database you keep (0134), a view, property, option or page section you added: what isn't in the manifest is yours (0167 §1). A comparison with a live space reports it as yours, never as drift.
- **Rules about approval or how sync works.** When a correction is asked, how a plan is made or applied, what a run may change: those stay in their contracts (spec/cli/, spec/capture-and-review.md). The manifest says only which brain field a property carries and whether a pull reads it (§3.3).
- **Past migrations.** `notion/migrations/` stays as it is, each file versioned. The manifest describes the space after the newest one (`template_version`); a migration that changes the design changes the manifest in the same PR.

## 2. Keys and labels

Every database, property, option, page, view and section has a **key**: lower case ASCII letters, digits and `_`, starting with a letter (`^[a-z][a-z0-9_]*$`). A key is fixed: it never changes when a label does, and it is never reused for something else. The code reads keys; a label is only what Notion shows.

- **Database keys** are the `brain.json` keys of `notion.databases` (`areas`, `key_results`, …).
- **Property keys** are unique within their database; **option keys** within their property; **view and section keys** within their page. A view key is `<block>.<view>` when the view sits in a tab or under a heading, else `<view>`, each part the snake case of its English label when the key was made.
- A property is named elsewhere by `<database>.<property>` (`projects.key_facts`), an option by `<database>.<property>.<option>`, a view by `<page>.<view>`.

**Labels** are per language: `labels` maps a language code to the text Notion shows, `{ "en": "Key Facts" }`. `languages` at the top lists the codes every entry carries: `["en", "es"]` (0.24.0, CC-694). **A second language is a second label** (0144 §7): Español added `"es"` to `languages` and an `es` label to every entry, and changed no key, type, owner, writer or option list. A reader asks for a label in one language; English output never changes when another language is added (§6). Which language a space uses is `notion.language` ([language.md](language.md) §1), English when absent; §7 says how the program reads and writes a space that isn't in English.

**Former labels.** `former` maps a language to the labels an entry had before a migration renamed it, newest first: `{ "en": ["Refresh"] }` on Documents · Refresh asked (its name before migration 0010). A reader that looks a property up by label also accepts a former one, so a renamed field keeps its key and its owner. A former label is never shown and never written.

## 3. The format

`notion/manifest.json`, JSON with 2-space indent and a trailing newline, validated by [spec/schemas/notion-manifest.schema.json](schemas/notion-manifest.schema.json):

```json
{ "format": 1, "template_version": "0033", "languages": ["en", "es"],
  "databases": [ { "key": "areas", "labels": { "en": "Areas", "es": "Áreas" }, "module": "core", "mirrors": "area", "snapshot": true,
    "pull": ["name", "summary", "brain_id", "domain", "archived"],
    "properties": [ { "key": "domain", "labels": { "en": "Domain", "es": "Dominio" }, "type": "relation", "target": "domains",
      "owner": "brain", "writers": ["brain"], "module": "domains", "compare": "domain" } ] } ],
  "pages": [ { "key": "home", "labels": { "en": "Home", "es": "Inicio" }, "kind": "space",
    "views": [ { "key": "areas.areas", "labels": { "en": "Areas", "es": "Áreas" }, "block": { "en": "Areas", "es": "Áreas" } } ],
    "sections": [ { "key": "what_did_the_brain_take_in", "labels": { "en": "What did the brain take in?", "es": "¿Qué ha procesado el cerebro?" }, "kind": "heading", "owner": "you" } ] } ] }
```

| Top-level key | Meaning |
|---|---|
| `format` | `1`. A reader that meets another value refuses the file |
| `template_version` | the newest migration the manifest describes (`notion/migrations/<NNNN>-…`, `notion.template_version` of spec/schema.md §12) |
| `languages` | the label languages every entry carries, `en` first |
| `databases` | every database of the design, in the order the CLI sorts a plan by (§4), the retired ones included |
| `pages` | the product's pages that hold views or sections: the Spaces, Archive, the database templates and the pages of rows |

### 3.1 A database

| Key | Meaning |
|---|---|
| `key`, `labels` | §2 |
| `module` | `core` or the module it belongs to (spec/schema.md §12, docs/notion-space-design.md §1): `domains`, `orgs`, `documents`, `tasks`, `planning`, `factories` |
| `mirrors` | the note type whose notes it mirrors (`area`, `reference`, …), when it mirrors one |
| `snapshot` | `true` when a sync snapshot may carry its rows (spec/cli/sync-snapshot-format.md): the databases `sync plan` accepts, the retired ones included so their rows are recognized and ignored |
| `retired` | the release it left the space in (`"0.16.0"`), when it did. A retired database has no properties |
| `pull` | the keys of the properties a pull asks Notion for, in order (spec/cli/sync-properties.md). Absent for a database a pull doesn't read by this list: Tasks (the user maps its properties, `notion.tasks.properties`), Meetings (read by its Ready query), Factories and Skills (never read) |
| `properties` | its properties (§3.2), in the order of the design's tables |

### 3.2 A property

| Key | Meaning |
|---|---|
| `key`, `labels`, `former` | §2 |
| `type` | the Notion property type, by the API's name: `title`, `rich_text`, `select`, `multi_select`, `status`, `relation`, `rollup`, `formula`, `date`, `checkbox`, `button`, `number`, `url`, `email`, `created_time`, `last_edited_time` |
| `target` | for a relation, the key of the database it points to |
| `options` | for `select`, `multi_select` and `status`: the options, in order, each `{ key, labels }` |
| `owner` | whose value it is (docs/notion-space-design.md §2): `brain` (knowledge the brain maintains), `you` (operational, yours), `system` (bridge plumbing) or `notion` (derived by Notion: a rollup it computes) |
| `writers` | who may write its value, in this order: `you`, `brain`, `notion_ai` (Notion Brain Assistant, after your yes, 0101 §3), `notion` (Notion computes or fills it: formulas, rollups, timestamps). When and on what condition each may write stays in the design and the contracts |
| `module` | the module it needs, when it is not its database's |
| `retired` | the release it left the design in, for a property a pull still reads on an older space (Inbox · Refresh asked, 0.9.1) |
| `compare` | the note field `sync plan` compares it with (spec/cli/sync-plan.md, §5.14.1's table): `title`, `summary`, `lifecycle`, `facts`, `facts.<name>`, or a reference field |
| `keep` | the key under which `sync plan` keeps its value in the note's `notion_fields` (a Notion-owned field, read as a pointer) |

A property in `pull` that has neither `compare` nor `keep` is read for another purpose its contract names (Brain ID, Accepted, Document asked, Only keep, a report's asks, a Key Result's fields).

### 3.3 A page, its views and its sections

| Key | Meaning |
|---|---|
| `key`, `labels` | §2 |
| `kind` | `space` (a Space, Home and Archive), `template` (a database's default template), `database` (the views on a database itself) or `page` (a row's page that has no template, where the brain adds a section) |
| `database` | for a `template`, `database` or `page`: the database's key |
| `module` | the module the page needs, when it needs one |
| `views` | each `{ key, labels, block?, module? }`: `labels` is the view's name; `block` the label of the tab or heading it sits in, per language |
| `sections` | each `{ key, labels, kind, owner, former?, added_by?, pattern? }`: `kind` is `toggle`, `heading` or `callout`; `owner` `brain` (the brain writes its content) or `you`; `added_by` `skill` for one no template holds, which a skill appends where it is needed; `pattern` `true` when the label holds a `<placeholder>` (`Repo tasks · <repo>`) |

A view's filters, sorts and shown properties stay in the views guide: the manifest says which views the product ships, so a view that isn't one of them is known to be yours.

## 4. What reads it

**The CLI**, through `src/lib/notion-manifest.ts`, by key:
- the databases a snapshot may carry, in the order a plan is sorted by (`snapshot`);
- the properties a pull asks for, per database (`pull`, with each property's label in the space's language and its former labels after it): `brain sync properties` (spec/cli/sync-properties.md) and `brain sync snapshot`'s Report rows;
- the properties `sync plan` compares and their note fields (`compare`), and the Notion-owned fields it keeps (`keep`).
- the whole manifest, for `brain notion check` (spec/cli/notion-check.md): where a snapshot of a live space differs from it, what each difference holds back, and what in the space is yours (0.22.0, CC-648). Within a page, a tab's key (the part before the dot of its views' keys) is never the key of a view in no tab, so `--remove` names one thing (a test, §6).

**Tested against it** (§6): the design document's database tables, the views guide's views, `src/lib/modules.ts`'s databases of each module, and the skills' table below.

## 5. The tables made from it, in one command

```text
npm run manifest            # writes every generated table
npm run manifest -- --check # fails, naming each table, when one is not what the manifest gives
```

`scripts/notion-manifest.ts` writes, from the manifest alone:

| Table | Where | Read by |
|---|---|---|
| The properties a pull asks for, per database | spec/cli/sync-properties.md, between `<!-- generated: notion manifest, pull -->` and `<!-- end generated -->` | the contract of `brain sync properties` |
| The databases a pull reads, and when | [notion/generated/brain-sync-read.md](../notion/generated/brain-sync-read.md) | brain-sync step 2's table, in the fork (spec/skills-delivery.md §9.5): the fork's release copies it, and the product's test then requires the vendored table to equal it (§6) |
| Every database's properties, owner and writers | [notion/generated/properties.md](../notion/generated/properties.md) | the skills and guides that name a property's owner, through the fork's release; a reader of the space's design |

A property added to the manifest reaches all three with one `npm run manifest`. The generated files are committed; a test runs the `--check` (§6), so a manifest change without its tables fails CI. A table is never edited by hand: change the manifest, then run the command.

## 6. Tests

- **The manifest is valid:** it passes its schema; keys follow §2 and are unique where §2 says; every relation's `target`, every `pull` key and every page's `database` exists; every label language is in `languages`; and the file holds no Notion id (no run of 32 hexadecimal digits, with or without dashes).
- **The manifest equals today's design.** Read from docs/notion-space-design.md §3's tables (the common properties included where §3 says), each database has exactly the manifest's non-retired properties that its table lists, with the same type, relation target, options in order, and owner where the table has an Owner column. A property the manifest adds from the design's prose (Domains' properties, Documents' Accepted, Accepted at, Accept and Write, the Inbox's Tidy) must appear by its label in that database's part of the design. Read from notion/views-guide.md's tables, each page's views equal the manifest's, by block and name. Each section label appears in the design. A wrong declaration fails here, against text written by hand, not against a table made from the manifest.
- **The CLI agrees:** `brain sync properties` gives the lists of spec/cli/sync-properties.md for a synthetic brain; `src/lib/modules.ts`'s databases of each module equal the manifest's.
- **The generated tables are current:** `npm run manifest -- --check` passes. **The fork's table:** brain-sync step 2's table in `.agents/skills/` lists a row for every database the manifest says a snapshot carries; once a fork release carries the generated table (its header `| Database | Key | Read when |`), it must equal [notion/generated/brain-sync-read.md](../notion/generated/brain-sync-read.md) byte for byte.
- **A second language changes nothing in English** (0144 §7): on a synthetic manifest, one property given an `es` label, every reader's English output is the same, its Spanish output uses the label, and no key, owner or writer changed.
- **The Spanish labels are whole:** every entry has one, and within a database's properties, and within a property's options, no two are equal once case, spaces and Unicode form are set aside, nor is one equal to the English label of another entry.

## 7. A space that isn't in English (0.24.0, CC-694, decision [0181](../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §8)

**Inside the brain every name is the English label:** notes, `notion_published`, proposals, the snapshot, the record of writes and all the code. `src/lib/space-names.ts` translates where the brain meets Notion, by the manifest, and nowhere else. A space in English goes through none of it: the same objects, the same bytes. One thing is read in both spaces: a control that keeps text out, under its other name (below).

**The map is per database and per property:** `Tipo` is Kind in two databases, and one Spanish word may stand for two English ones. **Tasks is outside it:** you map its properties and three of its statuses in `notion.tasks`, in whatever language they are, so those pass as they are. **Two of its properties have fixed options, Kind and Agent,** and the brain writes them: in a Spanish space `Question`, `Risk` and `Brain` go out as `Pregunta`, `Riesgo` and `Cerebro`, unless the database has only the English option. A status that is a `select` has no groups to tell a finished task, so there the space's own `Done` counts as finished too, and its `Won't Do` is the one meant when `wont_do_status` is absent.

**Coming in** (a schema, a page of a reply):
- A name in the space is a property's when it is its label in the space's language. When none is it exactly, one equal once case, spaces and Unicode form are set aside counts (the rule of `brain notion check`, spec/cli/notion-check.md).
- **Two such names stand for neither,** so the property is as if the space had none.
- **A name equal to an English label, and to no label of the space's language, is yours,** and is left out: a `Status` you added to a Spanish space is never read as the product's. Any other name passes as it is. The controls below are the exception.
- An option of a `select`, `status` or `multi_select` follows the same rules within its property. A value that is left out leaves its property out of the row, so it is not compared.

**A control that keeps text out is never dropped because of its name** (CC-695). These columns limit what enters the brain, so in a space of any language each is read under its label in **every** language, whatever its case and spaces, and so are the options that limit (`src/lib/intake-controls.ts`):

| Column | Under its other name, with the space's own missing or empty | When two such columns disagree |
|---|---|---|
| Inbox, Only keep | is the Only keep of the row | the row is held |
| Inbox, Document asked | a tick in either is a tick | never: a tick wins |
| Inbox, Kind | Ask, Catch-up or Weekly (or the old Report) keeps the row from being taken as a capture; any other value is yours | the row is held when only the other one limits |
| Inbox, Changed from, and What changed beside it | the row is a checked row of that original | the row is held |
| Meetings, Brain Status | Skipped keeps the meeting out; any other value is yours | the meeting is held when the space's own says Ready |

They are honoured, not stopped, because what you wrote is clear; only two columns that say different things are not. **A held row** is left out of the run's inputs and gives no Document request, stays Ready in Notion, and is named in a `CONTROL_HELD` warning with its columns and what to do (spec/cli/sync-snapshot.md). The rest of the pull goes on. A control is read by its own type, so a column of another type under that name is yours.

**What doesn't need it:** a row is taken in only when the space's own Brain Status says Ready, so a Brain Status under the other name alone takes nothing in, and the pull stops and names the column it lacks. Every other column stays under the rules above. The program doesn't look again, after a cut-off, for an old tick of Document asked under the other name: nothing enters because of it.

**Going out** (a filter, a write, a render, a plan, a message's property name): the English label becomes the name the space's schema has or, where no schema is at hand, the label. `Key Facts/<key>` changes only before the slash. A template's section that the brain writes takes its label too.

**A stored value shown to you** outside a note (a context pack, a page of the space) is said with `optionShown`, in the language of the **space**, not of the replies: an English space keeps `Active` in a Spanish sentence (0181 §7). What is stored doesn't change.

**What stops when a name is missing or matches twice:** only what needs it. A property is `ABSENT` in `sync publish` and the rest of the page is written; a missing option holds its property (`NO_OPTION`, spec/cli/sync-publish.md), where Notion would otherwise add an English option; a property the pull asks for is absent from the snapshot and isn't compared.

**Rows an agent hands to another command** (an Assistant or weekly snapshot, a list of tasks) don't pass through the reads above, so the command that takes them calls `rowsInEnglish(config, database, rows)`, or `rowInEnglish` for one, **once, where it reads its input** and before it compares anything. Each row may name a property by its label in either language or by its manifest key (`status`, `brain_status`); a key stays a key. It gives the English labels and options, leaves a name or a value it doesn't know as it is, may be called again on its own result, and returns an English space's rows untouched. For Tasks, names stay as you mapped them, and so does a status that `notion.tasks` names, since the code compares it with that setting; every other product status, Kind and Agent become English. Three things are not turned at the input:
- **a status that is offered to be written back to a task** (`task_statuses`), and the status of a task in the same snapshot, which a change is checked against: keep the name the database gave and compare through `englishTaskOption`, or a wrong name would be written;
- **a query or a row that the command gives out:** `propertyName`, `propertyValue` and `taskOption` turn it on its way out;
- **a default for a status that `notion.tasks` doesn't name,** when the row beside it was not turned: `taskOption`.

**Files an agent hands back** (a rows file, a render, a plan, `sync record`'s input) are read with the names of either language.
