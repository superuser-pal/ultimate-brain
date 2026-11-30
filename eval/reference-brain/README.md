# The reference brain (CC-424)

One large made-up brain that every end-to-end test runs on (decision [0118](../../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §3 and §5). It is built to be wrong in known places, so a test can ask for exactly the faults that were planted. Every name, company and figure is made up.

This first part holds the contract, the story and the Notion side. The Git brain generated from the same story, and the input packs, are the second part of CC-424.

| File | What it is |
|---|---|
| `story.mjs` | The story: the organisations, people, Domains, Areas, goals, projects and Factories, written by hand |
| `seed.mjs` | Builds every Notion row from the story, spreads the rows over every state, and lists the planted faults |
| `schema.mjs` | The databases of a space at migration 0031, with the properties and options a seed row may carry |
| `build.mjs` | Checks the seed against the schema and writes `notion-records.json` and `expected.json` |

## Run it

```sh
node eval/reference-brain/build.mjs --anchor 2026-12-01 --out /tmp/reference-brain
node --test tests/reference-brain.test.mjs
```

It reads and writes no Notion and no brain. Writing the records to the test space, and returning the space to them, is CC-425.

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

### What a record is

`notion-records.json` holds one record per row: its seed `key`, its `database`, its `brain_id` (set when the brain already holds the row, from the key; `null` on a row that exists only in Notion so far), its `properties` (each with its type; a relation as the keys it points to; a date as `start` and `end`, a time being wall-clock time in the space's own zone) and its page `body` as Markdown (a toggle is a `<details>` block). The databases are listed in the order a writer creates them, so a relation never points forward; Inbox · Changed from points within its own database.

## What it can't set

- **Last edited time** is Notion's, so "Gone quiet" on Projects shows nothing right after a reset: every row was just written.
- **Rollups, formulas and buttons** are Notion's; the seed gives them rows to work on and writes none of them.
- **Views, filters and page layouts** belong to the space, from the template and its migrations.
