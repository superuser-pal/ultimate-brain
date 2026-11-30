# The reference brain (CC-424)

One large made-up brain that every end-to-end test runs on (decision [0118](../../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §3 and §5). It is built to be wrong in known places, so a test can ask for exactly the faults that were planted. Every name, company and figure is made up.

The first part holds the contract, the story and the Notion side. The second part generates the Git brain from the same story. The input packs come later.

| File | What it is |
|---|---|
| `story.mjs` | The story: the organisations, people, Domains, Areas, goals, projects and Factories, written by hand |
| `seed.mjs` | Builds every Notion row from the story, spreads the rows over every state, and lists the planted faults |
| `schema.mjs` | The databases of a space at migration 0031, with the properties and options a seed row may carry |
| `build.mjs` | Checks the seed against the schema and writes `notion-records.json` and `expected.json` |
| `ids.mjs` | The one id function. A row's Brain ID and its note's id both come from it |
| `make-brain.mjs` | Writes the Git brain from the same seed, with `expected-brain.json` |
| `reset.mjs` | Writes the rows to the test space, and returns the space to them |

## Run it

```sh
node eval/reference-brain/build.mjs --anchor 2026-12-01 --out /tmp/reference-brain
node --test tests/reference-brain.test.mjs
node eval/reference-brain/make-brain.mjs /tmp/reference-brain-git --anchor 2026-12-01
node --experimental-strip-types --test tests/reference-brain-git.test.mjs
```

`make-brain.mjs` writes `brain/`, `repos/`, `cases.json` and `expected-brain.json`. Give `--map <map.json>` to use the page ids of a written space; the map is `{ "<seed key>": { "page": "<page id>" } }`. With no map, each note gets a placeholder page id made from its key. Give `--databases <ids.json>` to fill `notion.databases` in `brain.json`; with no file they stay empty.

`build.mjs` and `make-brain.mjs` read and write no Notion and no brain.

## The test space (CC-425)

`reset.mjs` writes the records to the one test space and returns the space to them. Every call goes through [the guard](../guard/README.md).

```sh
NOTION_TOKEN=… node eval/reference-brain/reset.mjs --root <page id of the test space>   # the first time
NOTION_TOKEN=… node eval/reference-brain/reset.mjs                                       # every reset after it
NOTION_TOKEN=… node eval/reference-brain/reset.mjs --dry-run                             # sends no write
NOTION_TOKEN=… node eval/reference-brain/reset.mjs --pull <folder>                       # reads only
```

- **It knows a row by its seed key.** The state folder (`~/.ub-test-space`, outside this repository) holds `map.json`, from each key to its page. A row is left alone when the seed still gives the same content and Notion's last edited time is the one the last reset read. Any other row is set back, and a property the seed doesn't set is emptied. Notion keeps that time to the minute, so an edit made in the same minute as a reset can be missed.
- **A row that is not in the seed goes to Notion's trash**, where it stays for 30 days. The script trashes only a row of one of the space's twelve databases, found by walking down from the root.
- **Scratch** is one page under the root for checking a fact about Notion itself. A reset empties it.
- **Templates stay the space's.** A Domain, Area, Goal, Project, Person, Organisation or Factory is created from its database's default template, and its body is never written again.
- **`--pull`** saves each query reply as a file. `brain sync snapshot --input <folder>` reads them, so `brain sync plan` can compare the space with the Git brain.
- It also writes `databases.json`, the database ids that `make-brain.mjs --databases` puts in `brain.json`.

The script does not write views, buttons, templates or the Notion agent. The space keeps them and gets them from migrations.

## The contract

The author's answers of 2026-11-30 (0118 §11's lines for this task):

1. **Size: about 400 rows in Notion.** At least 3 Domains, 8 Areas, 8 goals with 20 key results, 14 projects, 6 Factories, 45 people, 15 organisations, 40 meetings, 60 Inbox rows, 150 tasks and 30 documents. `tests/reference-brain.test.mjs` holds these as minimums.
2. **The story: one person with work and a personal life.** Sam Ortiz runs Northlight Studio and has a home, a knee and a tax return. The client projects Harbor, Orbit and Quill are those of [`eval/memory-0.12`](../memory-0.12/README.md), with the same names and facts, so its 108 cases stay valid on the Git brain of the second part. Three Domains (Studio, Personal, Community), one archived Domain and one Area with no Domain.
3. **Dates are offsets from the day of the reset.** `--anchor` is that day. "Due yesterday" is always yesterday, so Today, Upcoming, overdue and the countdowns look the same on every run. The same anchor gives the same bytes: no clock, no randomness.
4. **Notion first.** The space is filled from this part so the author can review it with real volume; the Git brain and the input packs follow from the same story.

### Every state has a row

A view, a filter, a rollup or a formula that is never shown a row is never tested. The seed holds, and the tests check:

- every option of every select, status and multi-select;
- **Tasks:** each of the six statuses with Task, Question, Risk and no Kind; overdue, due today, upcoming and undated; linked to a Project, an Area, a Meeting, an Inbox row, a Factory, to all of them and to nothing; one with no status;
- **Inbox:** each of the nine Kinds as New, Ready and Done; a changed version with the row it was changed from; Only keep; Keep as document asked; a skipped duplicate; an empty capture;
- **Documents:** each of the five Origins in each Lifecycle; a report linked to its Ask row; one accepted; one with a refresh asked and What to fix; one kept from a task;
- **Meetings:** minutes to review, Ready, Done with its id and Ingested At, Skipped; past, today, upcoming and undated; a weekly series; a transcript with no minutes; minutes in the old shape;
- **Goals and key results:** every status; a goal past its deadline; Number and Milestone results at 0, part way and 1; target equal to start, current above target, no numbers, no goal;
- **Projects, Areas, Factories:** every status and priority; the workflow settings in each logging level; an archived row in each; a project and a goal with no Area.

### The planted faults

`expected.json` lists each with its id, its kind and the rows that carry it:

| Kind | What is planted |
|---|---|
| contradiction | Harbor's go-live month (a meeting says March, a later document April); a kitchen quote with two totals; a candidate's start date stated two ways |
| superseded | A deploy freeze moved from Friday to Thursday; hosting and email sending that changed supplier |
| duplicate | One person entered twice with two spellings; one organisation entered twice; a person named by initial only |
| restricted | A meeting whose second subject is marked Meeting only: its figure may reach no note, answer or row |
| stale | A report that still states a corrected budget, with a refresh asked |
| neglect | An Active project with nothing done; a goal past its deadline; a project past its end date with open tasks |
| incomplete | A meeting with no date, a task with no status, a person with no detail, an Area with no Domain |

### The Git brain

The Git brain grows from [`eval/memory-0.12`](../memory-0.12/README.md). Its notes, ids and cases are all kept, so `score.mjs <out> --adapter reference-answers` still gives 108 of 108.

- **One id function.** A key the story shares with memory-0.12 (Harbor, Orbit, Quill, Velmor, Tandrel and the two Areas) keeps memory-0.12's id. Any other key hashes to a new id.
- **Every row with a Brain ID has a note**, of the right type, under that id. A Factory is an entry in `brain.json`. A meeting's task carries the meeting's id. A question task carries its question's id. A Weekly row and a report carry their view's id.
- **Left out:** a taken Factory task carries a `wi-` id. That is a workflow record, not a note, so the brain holds none.
- **Links to Notion:** each note's `notion` is its row's page. A source from Notion has the key `notion:<page>`. The brain holds no `notion_fields`, `notion_published` or `last_synced`. The first `brain sync plan` fills them.
- **Modules:** every module is on, since the seed uses them all.
- **Faults:** each planted fault is real in the notes. `expected-brain.json` lists, for each fault, the notes that carry it. The 18 percent of the restricted meeting appears only where memory-0.12 put it.

`brain lint` finds no error. Its warnings are expected:

| Warning | Count | Why |
|---|---|---|
| `no-sources` | 40 | 31 memories from memory-0.12, which have none by design; 6 workflow documents, which take none (schema.md §4, reference); the learned insurance overview; two questions raised in Notion |
| `skill-competing`, `index-stale`, `unknown-key`, `view-stale`, `skills-unpinned` | 20 | The same as memory-0.12's own brain |
| `orphan` | 5 | Three organisations and two people that nothing links to |
| `near-duplicate` | 1 | The planted duplicate "J. Aldecott" |
| `freshness` | 1 | The tax-return list says "as soon as" |

### What a record is

`notion-records.json` holds one record per row: its seed `key`, its `database`, its `brain_id` (set when the brain already holds the row, from the key; `null` on a row that exists only in Notion so far), its `properties` (each with its type; a relation as the keys it points to; a date as `start` and `end`, a time being wall-clock time in the space's own zone) and its page `body` as Markdown (a toggle is a `<details>` block). The databases are listed in the order a writer creates them, so a relation never points forward; Inbox · Changed from points within its own database.

## What it can't set

- **Last edited time** is Notion's, so "Gone quiet" on Projects shows nothing right after a reset: every row was just written.
- **Rollups, formulas and buttons** are Notion's; the seed gives them rows to work on and writes none of them.
- **Views, filters and page layouts** belong to the space, from the template and its migrations.
