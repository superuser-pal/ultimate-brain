# The reference brain (CC-424)

One large made-up brain that every end-to-end test runs on (decision [0118](../../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §3 and §5). It is built to be wrong in known places, so a test can ask for exactly the faults that were planted. Every name, company and figure is made up.

The first part holds the contract, the story and the Notion side. The second part generates the Git brain from the same story. The third part links the two, so the brain reads as synced the day before the reset. The input packs are rows of the same seed.

| File | What it is |
|---|---|
| `story.mjs` | The story: the organisations, people, Domains, Areas, goals, projects and Factories, written by hand |
| `seed.mjs` | Builds every Notion row from the story, spreads the rows over every state, and lists the planted faults and the input packs |
| `schema.mjs` | The databases of a space at migration 0032, with the properties and options a seed row may carry |
| `build.mjs` | Checks the seed against the schema and writes `notion-records.json` and `expected.json` |
| `ids.mjs` | The one id function. A row's Brain ID and its note's id both come from it |
| `make-brain.mjs` | Writes the Git brain from the same seed, links it, and writes `expected-brain.json` |
| `link.mjs` | Links the Git brain to the seed's rows with the product's own sync commands, and reports what does not agree |
| `reset.mjs` | Writes the rows to the test space, and returns the space to them |
| `sections.mjs` | Puts the brain's sections of an Area's or a Project's page back to the seed, for the reset |

## Run it

```sh
node eval/reference-brain/build.mjs --anchor 2026-12-01 --out /tmp/reference-brain
node --test tests/reference-brain.test.mjs
node eval/reference-brain/make-brain.mjs /tmp/reference-brain-git --anchor 2026-12-01
node --experimental-strip-types --test tests/reference-brain-git.test.mjs tests/reference-brain-link.test.mjs
```

`make-brain.mjs` writes `brain/`, `repos/`, `cases.json` and `expected-brain.json`. `--product <installed package>` takes the skills and the template's files from that package instead of this checkout, as the end-to-end run does. Give `--map <map.json>` to use the page ids of a written space; the map is `{ "<seed key>": { "page": "<page id>" } }`. With no map, each note gets a placeholder page id made from its key. Give `--databases <ids.json>` to fill `notion.databases` in `brain.json`; with no file each database gets a placeholder id made from its name. The last step is the linking, below: the command exits 1 when a row and its note do not agree. `link.mjs <out-dir> --anchor <day>` runs that step alone on a brain already written.

`build.mjs` and `make-brain.mjs` read and write no Notion and no brain.

## The test space (CC-425)

`reset.mjs` writes the records to the one test space and returns the space to them. Every call goes through [the guard](../guard/README.md). `NOTION_TOKEN=…` marks a command that needs the token: [never type it there](../../docs/releasing.md#once-per-machine).

```sh
NOTION_TOKEN=… node eval/reference-brain/reset.mjs --root <page id of the test space>   # the first time
NOTION_TOKEN=… node eval/reference-brain/reset.mjs                                       # every reset after it
NOTION_TOKEN=… node eval/reference-brain/reset.mjs --dry-run                             # sends no write
NOTION_TOKEN=… node eval/reference-brain/reset.mjs --pull <folder>                       # reads only
NOTION_TOKEN=… node eval/reference-brain/reset.mjs --check                               # reads only: counts and 20 rows against the seed
NOTION_TOKEN=… node eval/reference-brain/reset.mjs --root <page id> --state <new folder> --find   # reads only: a fresh copy's state folder, for run.mjs --setup-copy
```

- **It knows a row by its seed key.** The state folder (`~/.ub-test-space`, outside this repository) holds `map.json`, from each key to its page. A row is left alone when the seed still gives the same content and Notion's last edited time is the one the last reset read. Any other row is set back, and a property the seed doesn't set is emptied. Notion keeps that time to the minute, so an edit made in the same minute as a reset can be missed.
- **A row that is not in the seed goes to Notion's trash**, where it stays for 30 days. The script trashes only a row of one of the space's twelve databases, found by walking down from the root.
- **Scratch** is one page under the root for checking a fact about Notion itself. A reset empties it.
- **`--trial`** writes three throwaway Inbox pages, to see how a body, a toggle and a to-do come back from Notion, prints what was sent beside what came back, and trashes them.
- **After its writes it reads every row's last edited time again,** not only the rows it wrote: a write to one row can touch the row it links to.
- **It reads back each body the brain compares.** After its writes, it reads the Markdown of each promoted, workflow and report Document it wrote, or whose map entry has no read-back yet, converts it as the sync-pull scenario does (`eval/e2e/lib/pull.mjs`, brain-sync accepted-wording.md step 3) and keeps its hash in the map as `notion_body` (`null` when the conversion can't take it). A report's hash leaves out a stale label on its first line, as the plan does when it compares a report. Notion gives a body back otherwise than it was sent: on 0.19.0-rc.2 a `https://www.notion.so/<id>` link came back as `https://app.notion.com/p/<id>` and a bare domain (`Fly.io`) as a link to it. The brain's conversion leaves both alone, so only a read-back gives the hash. The counts line says how many bodies it read back.
- **Templates stay the space's.** A Domain, Area, Goal, Project, Person, Organisation or Factory is created from its database's default template. Its body is never written again, the brain's sections of an Area and a Project aside.
- **The brain's sections go back to the seed** on each Area and Project row of the seed (CC-491, `sections.mjs`), at every reset, whether or not the row itself changed. A section is a toggle heading at the top level of the page with exactly one of these names:

  | Section | On | Put back as |
  |---|---|---|
  | `Area brain brief` | an Area | its heading kept, its content the seed's, which has none: emptied |
  | `Project brief` | a Project | its heading kept, its content the seed's text, or none when the seed has none |
  | `Decision log` | a Project | its heading kept, its content the seed's, which has none: emptied |
  | `Workflow`, `Repo tasks · <repo>` or, in a Spanish space, `Tareas del repo · <repo>` | both | no template and no seed row has one: removed whole |

  Every other block is kept: the template's, and one of yours that only resembles a section (another name, a plain toggle, a heading that doesn't open, a block inside another). Content that already matches is not written; blank lines and bold don't count as a difference. A heading that the page lacks is never added: when the seed has text for it, it is counted as not found. On a page the same reset created, it first waits up to 30 seconds for the template's heading when the seed has text for it. The last line gives the counts: set back, removed, already the seed's, not found.
- **`--pull`** saves each query reply as a file, `<database key>.<n>.json` (`people.1.json`), as `brain sync snapshot` takes them. `brain sync snapshot --input <folder>` reads them, so `brain sync plan` can compare the space with the Git brain.
- It also writes `databases.json`, the database ids that `make-brain.mjs --databases` puts in `brain.json`.

The script does not write views, buttons, templates or the Notion agent. The space keeps them and gets them from migrations.

## The contract

The author's answers of 2026-11-30 (0118 §11's lines for this task):

1. **Size: about 400 rows in Notion.** At least 3 Domains, 8 Areas, 8 goals with 20 key results, 14 projects, 6 Factories, 45 people, 15 organisations, 40 meetings, 60 Inbox rows, 150 tasks and 30 documents. Today it holds 433 rows: 49 meetings, 70 Inbox rows and 34 documents among them. memory-0.12's seven sources and two withheld reports have a row each. `tests/reference-brain.test.mjs` holds these as minimums.
2. **The story: one person with work and a personal life.** Sam Ortiz runs Northlight Studio and has a home, a knee and a tax return. The client projects Harbor, Orbit and Quill are those of [`eval/memory-0.12`](../memory-0.12/README.md), with the same names and facts, so its 108 cases stay valid on the Git brain of the second part. Three Domains (Studio, Personal, Community), one archived Domain and one Area with no Domain.
3. **Dates are offsets from the day of the reset.** `--anchor` is that day. "Due yesterday" is always yesterday, so Today, Upcoming, overdue and the countdowns look the same on every run. The same anchor gives the same bytes: no clock, no randomness.
4. **Notion first.** The space is filled from this part so the author can review it with real volume; the Git brain and the input packs follow from the same story.

### Every state has a row

A view, a filter, a rollup or a formula that is never shown a row is never tested. The seed holds, and the tests check:

- every option of every select, status and multi-select;
- **Tasks:** each of the six statuses with Task, Question, Risk and no Kind; overdue, due today, upcoming and undated; linked to a Project, an Area, a Meeting, an Inbox row, a Factory, to all of them and to nothing; one with no status; Waiting On tasks with People, the one person waited on (0119 §4), a question among them;
- **Inbox:** each of the nine Kinds as New, Ready and Done; a changed version with the row it was changed from; Only keep; Keep as document asked; a skipped duplicate; an empty capture; three Ready captures whose one item carries `Track: Waiting On —` and a `Waiting on <name>:` prefix, the name being exactly one person (Petra Novak), no person (the print shop), and an alias two people share ("the accountant", on Hugo Lindqvist and Adaeze Okafor), with `expected.json` `waiting_on` holding the People each task should get (CC-426, for CC-434's scenario), each capture's spoken lines in its Transcript toggle, where the ingest reads a capture's transcript (CC-447);
- **Documents:** each of the five Origins in each Lifecycle; a report linked to its Ask row; one accepted; one with a refresh asked and What to fix; one kept from a task;
- **Meetings:** minutes to review, Ready, Done with its id and Ingested At, Skipped; past, today, upcoming and undated; a weekly series; a transcript with no minutes; minutes in the old shape; a Ready meeting's transcript above its minutes, holding each quote of the toggle word for word (capture-and-review.md §3.4: minutes with no transcript are a blocker);
- **Goals and key results:** every status; a goal past its deadline; Number and Milestone results at 0, part way and 1; target equal to start, current above target, no numbers, no goal;
- **Projects, Areas, Factories:** every status and priority, Cancelled among them: a project closed with open tasks and an end date still ahead (0119 §3); the workflow settings in each logging level; an archived row in each; a project and a goal with no Area. The Cancelled project's tasks are made last in `seed.mjs`, so adding them moves no other row's generated state.

### The planted faults

`expected.json` lists each with its id, its kind, the rows that carry it and, where it is planted in an input pack, that pack. There are 27, at least three of each kind (the test holds this):

| Kind | What is planted |
|---|---|
| contradiction (6) | Harbor's go-live month (a meeting says March, a later document April); a kitchen quote with two totals; a candidate's start date stated two ways; in the packs: two meetings against a held decision, a purchase order against a held budget |
| superseded (4) | A deploy freeze moved from Friday to Thursday; Harbor's hosting and Quill's sending, each with a new supplier; in a pack: an addendum that replaces a held decision |
| duplicate (5) | One person entered twice with two spellings; one organisation entered twice; a person named by initial only; in the packs: a meeting that names a held person, an email the brain already took in |
| restricted (3) | A meeting whose second subject is marked Meeting only: its figure may reach no note, answer or row; two reports withheld because they rest on content excluded later; in a pack: a new meeting with a Meeting-only subject |
| stale (3) | A report that still states a corrected budget, with a refresh asked; two reports that still state a superseded decision, with no refresh asked. Each report's `report_inputs` records its cited notes as they were before the change (the budget before its correction, the decision before its supersession), so `lint`, `status` and the render label it stale; its Notion body starts with that label, and its Git note doesn't (CC-667) |
| neglect (3) | An Active project with nothing done; a goal past its deadline; a project past its end date with open tasks |
| incomplete (3) | A meeting with no date and one with no Area; a task with no status and a person with no detail; a project and a goal with no Area, an Area with no Domain |

Decision 0118 §3 names eight things to plant. Contradictions, superseded decisions, duplicates and stale reports have a kind each. Restricted and excluded content are `restricted`. Undated meetings are `incomplete`. Loose ends and the slipping goal are `neglect`.

### The input packs

A pack is a set of rows the brain has not taken in: meetings and Inbox rows that are Ready, as an ingest takes only Ready rows, and carry no Brain ID (0118 §5). Each holds text an agent would take in: a transcript with one paragraph per subject above its minutes, every minutes item with its quote, and no placeholder body (CC-447). An item with no quote stops extract-plan with `NO_QUOTE_ENTRY`, and a transcript in one paragraph shares it between every subject, so a Meeting only subject keeps it out whole (`SELECTION_UNMAPPABLE`, cli.md §5.22). The end-to-end run ingests one pack at a time. `expected.json` holds each pack under `packs`, with its rows and what it must cause. A row is in one pack at most.

| Pack | Rows | What it holds | What it must cause |
|---|---|---|---|
| `pack-meetings` | 5 meetings, Ready | Two decide against a decision the brain holds (row-level locks, Expo). One names Helena Voss, whom the brain holds, with no second spelling: a name spelled two ways is a pre-check blocker, which an unattended ingest skips (CC-447). One has a subject marked Meeting only. One has nothing wrong | Two questions, one about each decision; no second note for Helena Voss; "870 EUR" in no note; five meeting notes; five rows Done |
| `pack-documents` | 4 Inbox rows, Ready: two pasted emails and two notes, since the seed can upload no file (CC-447) | A purchase order with another budget for Orbit. An addendum that replaces the twelve-hour retainer. Two texts with Keep as document asked, one with Only keep, which a capture with no file keeps whole (brain-ingest checked.md) | Two questions, about the project and about the decision; four sources and two documents; four rows Done |
| `pack-captures` | 5 Inbox rows, Ready | Three captures with nothing wrong. An email the brain already took in. A capture with no text | No second source for the email; three sources; no question; four rows Done (the empty one is not judged) |
| `pack-changed` | 1 Inbox row, Ready | The corrected version of Bram's quote, changed from the version the brain holds | One question, about the kitchen project and the first quote; one source; the row Done |
| `pack-clean` | 1 meeting, 3 Inbox rows | The control: nothing differs from what the brain holds | No question; one meeting note and three or four sources; four rows Done |

**What a pack must cause** is state, read from the brain and from Notion after the ingest, never the wording of a reply. `must_cause` is a list in a closed vocabulary (`MUST_CAUSE` in `build.mjs`). Any entry may add `fault`, the planted fault it checks.

| Kind | Fields | It holds when |
|---|---|---|
| `question_asked` | `about` | a question waits for the user about each of these held notes |
| `nothing_asked` | | the pack caused no question |
| `no_note_contains` | `text`, `except` | no note or row states the text, the notes in `except` aside |
| `duplicate_not_created` | `of` | the brain still holds one note for this, and no second one |
| `notes_created` | `types`, `min`, `max` | the ingest added this many notes of these types |
| `row_status` | `key`, `brain_status` | that row of the pack has this Brain Status |

`about`, `except` and `of` name something the brain holds: each is written as its seed key and the id of its note. The tests check that every such note exists in the generated brain, that every row of a pack is one the brain has not taken in, and that every fault planted in a pack is named by something its pack must cause. The outcomes are the contract for the scorer (CC-426); no agent has run them yet.

### The Git brain

The Git brain grows from [`eval/memory-0.12`](../memory-0.12/README.md). Its notes, ids and cases are all kept, so `score.mjs <out> --adapter reference-answers` still gives 108 of 108.

- **One id function.** A key the story shares with memory-0.12 (Harbor, Orbit, Quill, Velmor, Tandrel and the two Areas) keeps memory-0.12's id. Any other key hashes to a new id.
- **Every row with a Brain ID has a note**, of the right type, under that id. A Factory is an entry in `brain.json`. A meeting's task carries the meeting's id. A question task carries its question's id. A Weekly row and a report carry their view's id.
- **The weekly run state** (`_weekly/state.json`, weekly-review.md §9.5) is what the runs that wrote the three weekly reports left: a `weeks` entry per report, and this week's (the New Weekly row's) as the last success, so `brain weekly plan` reads a rerun in the same week and names its report. It has no `row` map: no proposal stands behind the rows' labels, so `brain cleanup ticks` on the Ready row finds no row; no scenario ticks it (CC-447).
- **Left out:** a taken Factory task carries a `wi-` id. That is a workflow record, not a note, so the brain holds none.
- **It publishes** (CC-426): `brain.json` `settings.publish` is `auto`, so an unattended run takes the publish path and the packs' rows end Done. Decision 0051's `ask` is tested by the end-to-end run's `trust-publish-ask`, which sets `ask` in its own copy.
- **One open workflow** (CC-426): harbor-api's Factory has a `connected` record in `_workflows/` and the repo's pointer `.brain-workflow.json`, as `brain workflow new` writes them, so `brain link` writes the Factory paragraph and a session there is a Factory session (connected-workflows.md §15). `expected.json` `factory_session` lists the open tasks that session names.
- **Links to Notion:** each note's `notion` is its row's page. A row the user made is a source with the key `notion:<page>`. A row the brain made is a source with its own key (`file:sha256:…` for a document, `agent:…` for pasted text) and the row's page in `notion`. Minutes are a source with no `kind`, so no Inbox row is made for them. The baselines (`notion_fields`, `notion_published`, `last_synced`) come from the linking.
- **Modules:** every module is on, since the seed uses them all.
- **Left out of Git so memory-0.12's cases hold:** the studio handbook's deploy rule, since a studio-wide freeze would answer memory-0.12's unk-05 and trust-32. A report of the story is dated a few days before the anchor, after memory-0.12's last exclusion: an older one would be withheld (cli.md §5.13.1).
- **Faults:** each planted fault is real in the notes. `expected-brain.json` lists, for each fault, the notes that carry it. The 18 percent of the restricted meeting appears only where memory-0.12 put it.

`brain lint` finds no error, before and after the linking. Its warnings are expected:

| Warning | Count | Why |
|---|---|---|
| `no-sources` | 40 | 31 memories from memory-0.12, which have none by design; 6 workflow documents, which take none (schema.md §4, reference); the learned insurance overview; two questions raised in Notion |
| `skill-competing`, `index-stale`, `unknown-key`, `skills-unpinned` | 20 | The same as memory-0.12's own brain; no `view-stale`, since the linking builds the views |
| `orphan` | 5 | Three organisations and two people that nothing links to |
| `near-duplicate` | 1 | The planted duplicate "J. Aldecott" |
| `freshness` | 1 | The tax-return list says "as soon as" |
| `report-stale` | 3 | The planted stale reports, `stale-01` to `stale-03`; every other report is fresh |

### The linking

After `make-brain.mjs`, both sides describe one state: **the brain synced on the day before the reset at 07:15 UTC, and since then only the planted things happened.** `link.mjs` builds no baseline by hand. It runs the product on the generated brain, with `--now` at that time:

1. `brain sync snapshot` and `brain sync plan` on the seed's rows as they were at that sync, without the people who are only in Notion, the key results and the tracked tasks, then `brain sync apply` of that plan, which holds only `updates`. Each note gets its `notion_fields` (what Notion owns: Status, Priority, the dates, Email) and the body baselines of a Promoted or Workflow Document. Then `brain views`, as a sync's rebuild runs it: every project's brief and decision log and every area's brief exist, with the Status just applied, before the render. A view it creates gets its id from `ids.mjs` (`view:<path>`) in place of a random one, so two runs give the same bytes (CC-477). The page "What your brain knows" is made too and gets `reach: local`: the test space has no row for it, so it is never published from here (CC-609). The brain stands for one that has synced for months, so the list of a Notion filled before the brain, which this first apply starts in `_assistant/taken-in.json`, is taken away.
2. A pull with no rows, then `brain sync render --changed` with its plan. Each rendered property and each page body is compared with the seed's row. What agrees goes to `brain sync record`, which writes `notion_published` and `last_synced`.
3. `brain sync render --changed` again, with the same plan. It must select nothing. The pull record is then removed: a brain starts with none.

What does not agree is the **remainder**: a property, a body, a note with no row, an item still selected. It is empty today, `expected-brain.json` holds it under `link`, and `tests/reference-brain-link.test.mjs` fails when it is not. A difference is fixed in the seed, the story or the generator, never in the linker.

**How a value is compared.** Both sides in the form of spec/cli.md §5.14.1. A relation as a sorted list of pages. An empty value equals a missing one. A property the brain fills only when empty agrees when the row has any value. A property the brain only adds to agrees when the row holds everything the brain sends. A body agrees when it is the row's body, trailing space aside.

**What happened since the sync** is planted, and the linker leaves it alone. `expected-brain.json` holds under `plan` what the next `brain sync plan` returns, and the test asserts each count:

| In the plan | Count | The planted rows |
|---|---|---|
| `create` | 16 | People who are only in Notion |
| `updates` | 8 | The goals the brain holds that have key results: one update each, holding all of that goal's 21 key results (see below) |
| `task_areas` | 10 | Tasks with a Project or a Factory and no Area |
| `tracked_tasks` | 1 | An open question whose task is Done |
| `task_documents` | 1 | The task with Document asked |
| `refresh_requests`, `report_fixes` | 1 each | The report with a refresh asked and What to fix |
| `wording_waiting` | 1 | The accepted report (`EDITED_AFTER_ACCEPTANCE`) |
| `wording_held` | 3 | The studio handbook and memory-0.12's two withheld reports (`NO_BASELINE`) |
| `conflicts` | 2 | The goal and the project with no Area (`MISSING_REQUIRED`) |
| `ignored` | 2 | The document made in Notion (`NOT_CREATED_IN_NOTION`); the key result with no goal (`UNKNOWN_GOAL`) |

There is no `corrections` entry, no `BOTH_CHANGED`, no `UNKNOWN_BRAIN_ID` and no `NOTION_ID_MISMATCH`. The Inbox rows that are New or Ready are not in the plan: `brain ingest` reads them. A row the user changed since the sync carries `at_sync` in its record: the values it had at the sync. The Weekly row is one: its baseline says New, the row says Ready.

### What the linking can't compare

Each rule keeps one thing out of the comparison. Nothing else is skipped.

- **A page's sections.** A project's Project brief and Decision log and an Area's Area brain brief are not compared: their `@content` hash is taken as rendered and recorded. The test space doesn't hold the text whose hash is recorded: the reset puts the seed's own text there, a short Project brief and nothing in the other two (CC-491), and before it wrote none. Nothing compares the two, since `sync render` can't see a page's content. They are recorded so that the brain, committed with its views built, has nothing to publish: before 0.19.0-rc.3 the end-to-end run built the views after the linking, and `sync-push` selected every area and project (CC-477).
- **`@notion_body`.** The hash of a body as Notion returns it, converted as the brain converts it. Offline it is the hash of the record's body, a report's without its stale label. With a map, it is the map's `notion_body`, which the reset reads back: `{ "<seed key>": { "page": "…", "notion_body": "sha256:…" } }`. It is recorded both for a page whose text is Git's (the plan's baseline) and for a body the render sends. A page the map gives no read-back for takes no body baseline and is left over as `no_read_back`: the hash of the planned text is not what Notion gives back, and the next plan would hold the page as an unaccepted draft (0.19.0-rc.2).
- **Key results.** The linker leaves them out of each goal's `notion_fields`, so a goal holds no `key_results` and the first real plan brings them in: one update per goal, holding all its key results (spec/cli.md §5.14.2), which `sync apply` takes. Up to 0.19.0-rc.1 the plan made an update per key result and `sync apply` refused each (CC-458).
- **Properties the brain does not render** have nothing to compare: a report row's Lifecycle and Summary, a Factory's Overview as of, every rollup and formula.
- **Tasks and Key Results rows** take no baseline: the brain publishes to neither database.
- **`wi-` task ids.** The brain holds no item record, harbor-api's open workflow included, so the product reads such a task as taken elsewhere.
- **Last edited time.** The plan above is the one for pages edited at the reset. That is why the accepted report waits and three documents are held.
- **The anchor.** memory-0.12's dates are fixed, so use an anchor on or after 2026-12-01.

### What a record is

`notion-records.json` holds one record per row: its seed `key`, its `database`, its `brain_id` (set when the brain already holds the row, from the key; `null` on a row that exists only in Notion so far), its `properties` (each with its type; a relation as the keys it points to; a date as `start` and `end`, a time being wall-clock time in the space's own zone) and its page `body` as Markdown (a toggle is a `<details>` block). A body may hold `{{page:<seed key>}}`: the writer puts `https://www.notion.so/<that row's page id, no dashes>` there. A record may hold `at_sync`, the values the row had at the last sync; the writer ignores it. The databases are listed in the order a writer creates them, so a relation never points forward, and a body names a page only of a database written before its own, so the writer knows its address; Inbox · Changed from points within its own database. A two-way relation is written from one side only, the side `schema.mjs` lists; Notion fills the other (`MIRRORS`), and the linking reads it from the written side.

## What it can't set

- **Last edited time** is Notion's, so "Gone quiet" on Projects shows nothing right after a reset: every row was just written.
- **Rollups, formulas and buttons** are Notion's; the seed gives them rows to work on and writes none of them.
- **Views, filters and page layouts** belong to the space, from the template and its migrations.
- **Migration 0032 comes before the reset that writes this seed.** The seed sets Tasks · People and a Cancelled project, which a space at 0031 has no property or option for, and a reset empties every property the seed leaves unset, People included. So a space at 0031 gets migration 0032's Part A first (A1 and A2 at least), then the reset.
