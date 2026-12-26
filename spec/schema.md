# Brain Schema Specification (v1)

**Schema version:** `1`
**Status:** Draft for review (task CC-01)
**Machine-readable:** [schemas/note.schema.json](schemas/note.schema.json), [schemas/proposal.schema.json](schemas/proposal.schema.json), [schemas/brain.schema.json](schemas/brain.schema.json)
**Examples:** [examples/valid/](examples/valid/), [examples/invalid/](examples/invalid/). Every valid example passes the JSON Schemas and every invalid one fails (checked with Ajv, draft 2020-12); CX-05 should keep this as a test.

This is the contract for every file in a user's brain repo. The CLI (`src/`) validates against it, and the skills write to it. When this document and the JSON Schemas disagree, the JSON Schemas win and this document is fixed.

Decisions referenced: 0001–0005, 0008–0011, 0013, 0017, 0018, 0020, 0021, 0023, 0032, 0041–0043, 0045, 0048–0050, 0064, 0072, 0098, 0100, 0101, 0112, 0123, 0125, 0134, 0157.

---

## 1. Conventions

| Topic | Rule |
|---|---|
| Encoding | UTF-8, LF line endings, one trailing newline |
| Frontmatter | YAML between `---` lines at the very top. Exact serialization (flow style for scalar lists, key order, body separator) is in [cli.md](cli.md) §3.6.5. Unknown keys are preserved by tools and flagged by lint as warnings |
| YAML parsing | Tools parse with the **YAML 1.2 core schema**, so dates stay strings (`2026-12-03`, not a date object). Writers quote values that would otherwise change type |
| Dates | `YYYY-MM-DD`. Fact values that are months use `YYYY-MM`. Timestamps use ISO 8601 UTC: `2026-12-03T10:22:00Z` |
| IDs | `<prefix>-<8 chars>`, chars from `0123456789abcdefghjkmnpqrstvwxyz` (0017). Permanent; never reused |
| References in frontmatter | Always by **ID** (`projects: [prj-9x4t1b7e]`), never by path or title |
| Links in bodies | In every note the brain writes: standard relative Markdown links, `[Maria López](../people/maria-lopez.md)` (0002), and no `[[wikilinks]]`. A source's body and the body of a Document with `origin: whole` are someone else's text, kept as it is: their links, wikilinks included, are never stripped or rewritten (0091) |
| File names | Kebab-case slug of the title, ASCII only. Dated types prefix `YYYY-MM-DD-` (meeting, decision, source). Renaming a file never changes its `id` |
| Source keys | External: `notion:<page-id>`, `url:<https-url>`, `agent:<agent>/<session-id>`, `file:sha256:<64 hex>` (the original file's bytes, 0032), and from 0.20.0 `app:<app>/<item id>`, an item pulled from a connected app: `app:gmail/<thread id>`, `app:drive/<file id>`, `app:slack/<channel id>/<message ts>`, `app:sheets/<spreadsheet id>/<row key>` (0123 §2; capture-and-review §14.2); from 0.21.0 `app:teams/<channel or chat id>/<message id>` and `app:calendar/<event id>` ([0151](../decisions/0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md)). A connected Notion database's row is a page: `notion:<row page id>`. Internal: a note ID |

### ID prefixes

| Prefix | Type | | Prefix | Type |
|---|---|---|---|---|
| `area` | area | | `dec` | decision |
| `gol` | goal | | `que` | question |
| `prj` | project | | `con` | concept (retired in 0.9.1: a former concept is a learned Document that keeps its `con-` id, 0071) |
| `per` | person | | `src` | source |
| `org` | org | | `mem` | memory |
| `mtg` | meeting | | `prp` | proposal |
| `vw` | view | | `ref` | reference |
| `dom` | domain | | `fac` | Factory: an entry of `brain.json` (§12), not a note, so no note has it and `brain id new` doesn't mint it (0.18.0, 0113 §1) |

The prefix is fixed at creation even if `type` later changes; `type` is the truth.

---

## 2. Folder layout

```text
<brain>/
├── AGENTS.md, CLAUDE.md         product-owned sections fenced (see templates)
├── brain.json                   §11
├── index.md                     GENERATED §12
├── log/YYYY-MM.md               GENERATED §12
├── domains/<slug>.md            type: domain
├── areas/<slug>.md              type: area
├── areas/briefs/<slug>.md       type: view, view_kind area_brief (GENERATED, 0041)
├── areas/briefs/<slug>.read.md  type: view, view_kind area_read (the brain's weekly read, 0121; §16.3.1)
├── goals/<slug>.md              type: goal
├── projects/<slug>/
│   ├── project.md               type: project
│   ├── brief.md                 type: view (GENERATED)
│   └── decision-log.md          type: view (GENERATED)
├── archive/
│   ├── projects/<slug>/…        finished project containers
│   └── goals/<slug>.md          finished goals
├── knowledge/
│   ├── people/<slug>.md         type: person
│   ├── orgs/<slug>.md           type: org
│   ├── meetings/YYYY-MM-DD-<slug>.md    type: meeting
│   ├── decisions/YYYY-MM-DD-<slug>.md   type: decision
│   ├── questions/<slug>.md      type: question
│   └── references/<slug>.md     type: reference, shown as Document (0045, 0049; a learned Document too, 0071)
├── sources/notion/YYYY-MM-DD-<slug>.md  type: source (immutable), key notion:
├── sources/files/YYYY-MM-DD-<slug>.md   type: source, key file: (0032)
├── sources/text/YYYY-MM-DD-<slug>.md    type: source, key url: or agent: (0032)
├── sources/apps/YYYY-MM-DD-<slug>.md    type: source, key app: (0.20.0; capture-and-review §14)
├── _connected/<app>.json        a connected app's source rule (JSON, not a note; §4 "Connected sources' files"; 0.20.0)
├── _connected/passed.json       the pass list of files passed over (JSON, not a note; 0.20.0)
├── reports/YYYY-MM-DD-<slug>.md   type: view, view_kind report (0043); Notion: a Documents row, Origin Report (0071)
├── reports/YYYY-MM-DD-weekly-review.md   type: view, view_kind weekly_review, one per ISO week, dated by its Monday (0075; weekly-review.md §2)
├── memories/YYYY/MM/YYYY-MM-DD-<slug>.md type: memory (v2 loop)
├── _proposals/YYYY-MM-DD-<slug>.md      type: proposal
├── packs/<destination>.md, packs/chatgpt-short.md   GENERATED context packs (not notes; cli.md §5.48; 0.20.0)
├── _assistant/dismissals.json   Ultimate Assistant's skipped findings (JSON, not a note; assistant.md §8)
├── _assistant/closed-tasks.json catch-up's bookmark and offers of the tasks you closed (JSON, not a note; cli.md §5.14.18, 0.23.0)
├── _weekly/state.json          the weekly review's coverage, shown findings and correction cursor (JSON, not a note; weekly-review.md §9.5; 0.15.0). `_weekly/attempt.json` beside it is gitignored
├── _agreed/state.json          the last agreed state of each reviewed note, as hashes (JSON, not a note; cli.md §5.10.1; 0.20.0)
├── _skills/<name>.json         the product's text of the version your own version of a skill started from (JSON, not a note; skills-delivery §13.2; 0.21.0)
├── _migrations/<NNNN>.json     what a Notion migration changed, and how to undo it (JSON, not a note; cli.md §5.53; 0.21.0)
├── _runs/<job>.json, _runs/lock   this computer's scheduled runs, their bound and the run lock (JSON, not a note; gitignored, never in Git; cli.md §5.21.1; 0.20.0)
├── _runs/push.json             the last push a command saw fail on this computer (JSON, not a note; gitignored, never in Git; cli.md §5.2, §5.15; 0.20.0)
├── _runs/sync.json       this computer's newest Notion pull and the plans applied from it (JSON, not a note; gitignored, never in Git; cli.md §5.14; 0.20.0)
├── _runs/inputs.json     the run ledger: what this computer's runs had to take in, and how each input ended, by id (JSON, not a note; gitignored, never in Git; cli.md §5.50; 0.20.0)
├── _runs/memory-deliveries.json   how often this computer's commands and its local server delivered each memory: ids, counts and dates (JSON, not a note; gitignored, never in Git; memory.md §9; 0.21.0)
├── _runs/skill-refusals.jsonl   the edits to product skills the commit hook refused on this computer, by skill (not a note; gitignored, never in Git; cli.md §5.52.2; 0.21.0)
├── .claude/agents/ultimate-assistant.md   the Ultimate Assistant sub-agent (product-owned; assistant.md §10)
├── .agents/write-path.md      the rules block's sections on writing, in a file the skills that write load (product-owned; cli.md §5.15 step 2b; 0.23.0)
└── .claude/agents/brain-reader.md   the sub-agent that reads source text, with reading tools only (product-owned; capture-and-review §16; 0.20.0)
```

Each type must live in its folder (lint error otherwise). A `view` lives inside a project folder (`brief`, `decision_log`), in `areas/briefs/` (`area_brief`) or in `reports/` (`report`, `weekly_review`). `archive/` may hold `project` and `view` (inside project folders) and `goal`.

---

## 3. Common fields

**Owner** says who may change a field after creation (0021): **brain** (agents, via proposals or as new notes), **you** (in Notion, read back by sync), **system** (tools only).

### 3.1 Core (every file)

| Field | Type | Req | Owner | Notes |
|---|---|---|---|---|
| `id` | ID | ✔ | system | §1 |
| `type` | enum | ✔ | system | one of the v1 types |
| `title` | string | ✔ | brain (you on Notion creation) | ≤120 chars |
| `created` | date | ✔ | system | |
| `updated` | date | ✔ | system | last content change |
| `reach` | enum `local` | | you | 0.21.0, [0157](../decisions/0157-one-field-keeps-a-note-on-your-computer.md). Optional on every type here; a proposal has none. `local`: the note stays off Notion, the local server's answers and the context packs, and the agent in a brain session still reads it. Absent: as before 0.21.0. Any other value is a schema error, and until it is fixed the note is treated as `local`. Written by the agent at your word, or by you in the file; never proposed. It may be added to a source too: it isn't part of the snapshot. What it covers and what each surface does: [eligibility.md](eligibility.md) §18. It isn't a memory's reach (`scope`, §4 memory), which says which folders a memory is for |

### 3.2 Knowledge fields (all types except `source`, `view`, `proposal`)

| Field | Type | Req | Owner | Notes |
|---|---|---|---|---|
| `summary` | string | ✔ | brain | aim for ≤200 chars (lint warning above 200, error above 400); feeds `index.md` and Notion "Summary" (0013) |
| `lifecycle` | enum `draft`·`reviewed`·`disputed`·`archived` | ✔ | you (agents set `draft` on creation, `archived` via supersession); for domain, area, goal, project and org the brain (`reviewed` on creation, 0070) | 0005, 0070 |
| `lineage_cleared` | list of input ids | | system | inputs (Notion page ids) the user marked this note independent of in the exclusion cleanup proposal; a second input adds to the list (capture-and-review §5.1, §5.2) |
| `aliases` | list of strings | | brain | names used for matching ("Maria", "María López") |
| `tags` | list of strings | | brain | lowercase kebab-case |
| `area` | ID (`area-`) | | brain | |
| `projects` | list of IDs (`prj-`) | | brain | |
| `sources` | list of source keys | | brain | where the knowledge came from (§1) |
| `relations` | list of relation | | brain | §6 |
| `facts` | map | | brain | current key facts (§5) |
| `timeline` | list of timeline entries | | brain | history of `facts` (§5) |
| `notion` | string (Notion page id) | | system | set once published |
| `last_synced` | timestamp | | system | time of the last publish to Notion (written only by `sync record`) |
| `notion_fields` | map | | system (snapshot of you-owned fields) | §7 |
| `notion_published` | map | | system | Notion property name → value the brain last published or imported, in the normalized form of [cli.md](cli.md) §5.14.1, plus `@content` (hash of the published page content); on an area or a project, `@content_failed` (0.22.0) when its sections couldn't be written: `{ hash, reason, notion_code? }`, cli.md §5.14.6; on a proposal written before 0.16.0, `@trashed` (when its Review row was moved to Notion's trash, 0045; history, decision 0096). Baseline for the three-way comparison of cli.md §5.14 |

---

## 4. Note types

> **0.8.0 additions (decision 0055), specified in [capture-and-review.md](capture-and-review.md):** the optional `domain` note type and `area.domain` (§1), the Won't Do task status (§2), selected-extract sources with `extract`, `extract_of`, `extract_version`, `transcript_hash`, `selection` and per-paragraph `passage_hash` (§4.5), passage references on claims (`passage`, `^[src-…#¶n:hash]`, §5.1), and per-item decisions in a proposal (`item_id`, `item_decisions`, §7). Their fields are added to this file by CC-76, CC-78 and CC-79 with the code that reads them.

Each row lists fields **in addition to** §3. "Notion" names the database the type is mirrored to ([notion-space-design.md](../docs/notion-space-design.md) §3).

**Decisions and questions have no Notion database (0.16.0, decision [0099](../decisions/0099-notion-without-decisions-and-questions.md) §1, §2).** They are notes in Git only. Every ingest extracts them as before, and every answer, report and view uses them as before, but no publish creates, updates or reads a row for one. Notion shows them on the pages that need them: a project's Brief and Decision log (§16.1, §16.2), an area's Brief (§16.3) and reports (§16.4). A decision with no project and no area shows on none of these pages: you reach it on request, with an Ask and its report or in the agent session. Up to 0.15.x they had the Decisions and Questions databases of the Knowledge module. The 0.16.0 Notion migration reads back the Status you set on questions, then archives both databases (migration 0027; from 0.22.0 with a 0.16.x CLI); nothing is deleted.
- The `notion`, `notion_published` and `last_synced` a decision or question got before 0.16.0 stay as history and name its archived page. `brain upgrade` leaves them as they are, and nothing reads them after the migration's read-back. No new ones are written.

**What the 0.16.0 migration's one read wrote stays as history** (up to 0.21.x; its rules are under `spec/cli/` at tag `v0.21.0`): a proposal's `decided_by: notion`, `item_decisions` and `revisions`, a question's `answer` `Marked Answered in Notion on <date>; the answer was not recorded.`, and the log's `sync-question` lines (cli.md §3.9).

**Retired with the two databases (0099).** What a brain kept for them, and what takes its place:

| Retired | Replaced by |
|---|---|
| The Decisions and Questions databases, their rows and pages; the Knowledge module and `modules.knowledge` | the notes in Git, shown in the project's or area's Brief and Decision log (§16) and in reports; `brain upgrade` removes `modules.knowledge` (cli.md §5.15), and `brain modules` refuses it with `USAGE` (cli.md §5.20) |
| `brain.json` `notion.databases.decisions` and `notion.databases.questions` | removed by the 0.16.0 migration; a row of either is `ignored`, `RETIRED_DATABASE` (cli.md §5.14.2) |
| The rendered rows of cli.md §5.14.4 for decisions and questions, the publish of a decision or question page, and `--unpublish-drafts` for them | nothing: no page; `--ids` naming one → `skipped`, `NO_DATABASE` (cli.md §5.14.4) |
| Questions · Status, the question's `notion_fields.status`, and the publish of Answered and Dropped | `answer` and `dropped` in Git (§4), read once from Notion by the 0.16.0 migration, up to 0.21.x; a tracked question's task set Done (capture-and-review §6.4); `notion_fields.status` stays as history |
| Questions · Kind | the note's `kind`, and on a tracked question's task, Tasks · Kind (§12 `kind`) |
| The decision and question properties Date, Assessment, Project, Area, Decided In, Supersedes, Raised In, Lifecycle | nothing in Notion; the notes' own fields in Git |
| Promote and Promote asked on Decisions; `promote_requests` and its `ignored` reasons (`MODULE_OFF`, `NOT_REVIEWED` with `property: "Promote asked"`) | Promote to document asked in the agent session (cli.md §5.5) |
| Documents · From decision and Decisions · Documents | `promoted_from` in Git (§4 reference) |
| The Decisions and Questions relations on Areas, Projects, Meetings and Inbox (Produced) | nothing: a meeting's decisions and questions show on its project's Brief and Decision log |
| `NOT_CREATED_IN_NOTION` on a Decisions or Questions row | `RETIRED_DATABASE` |
| The Brief's `## Open questions` | `## Open questions and risks` (§16.1, §16.3) |
| A connected workflow's decision page | its destination's Decision log or Brief (connected-workflows.md §6.3) |

### area · `areas/` · Notion: Areas
An ongoing responsibility (e.g. "Clients", "Health").
- `domain`: optional scalar `dom-` ID, naming at most one Domain (0055).
- `notion_fields`: `archived` (bool). Before 0.9.0 it also held `type` (`Business`·`Personal`) from Areas · Type; the property moved to Domains (CC-120), lint still accepts the old value, and the next `sync apply` drops it.
- `track`: optional list of 1 to 8 short lowercase strings, the kinds of thing worth extracting in this Area (`[budget, deadlines, scope changes, risks]`): the minimal per-area tracking preference (0061, from 0.14.0; [setup.md](setup.md) §11). Owner: brain; set in setup's seeding preview or on the user's request; not published to Notion. Absent means the ingest's generic list. "Short" is at most 40 characters; a phrase has no capital letter in any script, no leading or trailing space, and no phrase repeats in the list. A `track` key on a note that isn't an area is not reported.
- Body: description.

### domain · `domains/` · Notion: Domains (0055)
A work or life context that groups Areas; distinct from an Org.
- `org`: optional scalar `org-` ID, naming an Org.
- `notion_fields`: `archived` (optional boolean). `type` (`Personal`·`Entrepreneurship`·`Professional`) is **legacy** since 0.16.1 ([0105](../decisions/0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md) §3): it held Domains · Type from 0.9.0 to 0.16.0. Domains · Type is retired, `sync plan` no longer reads it, lint still accepts the old value, and the next `sync apply` drops it, as an area's old `type` since 0.9.0. Nothing is edited by hand. A Domain's name and summary say what kind of context it is.
- Body: description. With Domains off, notes remain in Git and are still indexed and linted.

### goal · `goals/` · Notion: Goals (0020)
| Field | Type | Req | Owner |
|---|---|---|---|
| `why` | string ≤300 | ✔ | brain |
| `area` | ID | ✔ | brain |
| `facts.deadline` | date or month | | brain (history in `timeline`) |
- `notion_fields`: `status` (`Not Started`·`Active`·`Achieved`·`Dropped`), `progress` (0–1), `archived`, `key_results` (list of `{page_id, name, kind, start, current, target, unit, done, due}`, one per Key Results row of the goal, by cli.md §5.14.2: `name` and `kind` always, the rest when Notion has a value; `page_id` the row's page) — a dated snapshot, never written back. `progress` is the Goals · Progress rollup, Notion's; a Key Result's own Progress formula is not kept.

### project · `projects/<slug>/project.md` · Notion: Projects
| Field | Type | Req | Owner |
|---|---|---|---|
| `area` | ID | ✔ | brain |
| `goal` | ID (`gol-`) | | brain |
| `client` | ID (`org-`) | | brain |
| `people` | list of IDs (`per-`) | | brain |
- Common `facts` keys: `launch_date`, `budget`, `owner` (person ID), `deadline`. Others allowed.
- `notion_fields`: `status` (`Planned`·`Active`·`On Hold`·`Done`·`Cancelled`; `Cancelled` from 0.19.0, [0119](../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) §3), `priority` (`High`·`Medium`·`Low`), `dates` (`{start, end}`), `archived`.
- Body: why, scope, narrative. The brief and decision log are separate generated views.

### person · `knowledge/people/` · Notion: People
| Field | Type | Req | Owner |
|---|---|---|---|
| `org` | ID (`org-`) | | brain |
- `facts.role` holds the current role (history in `timeline`). `notion_fields`: `email`.

### org · `knowledge/orgs/` · Notion: Orgs
- `notion_fields`: `relationship` (`Client`·`Prospect`·`Partner`·`Supplier`·`Employer`·`Other`; `Employer` from 0071), `website`, `archived` (bool, 0070).

### meeting · `knowledge/meetings/YYYY-MM-DD-<slug>.md` · Notion: Meetings (relations only, 0007)
| Field | Type | Req | Owner |
|---|---|---|---|
| `date` | date | ✔ | brain |
| `attendees` | list of IDs (`per-`) | ✔ (may be empty) | brain |
| `source` | ID (`src-`) | ✔ | system |
| `decisions` | list of IDs (`dec-`) | | brain |
| `questions` | list of IDs (`que-`) | | brain |
| `tasks` | list of Notion page ids | | system |
- `notion` is the Notion **meeting** page id. Body: the brain's meeting summary (for agents), sections fixed by the ingest skill.
- **`area` follows its projects (0.16.1, [0105](../decisions/0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md) §2).** `area` and `projects` are the §3.2 fields. When an ingest writes a meeting that has `projects` and no `area` (the user set no Area on the row), it sets `area` from those projects' `area`:
  - every project has the same `area` → that Area;
  - the projects have different `area`s → no `area`, and the ingest's report says so in one line (`<meeting title>: its projects are in different Areas (<Area>, <Area>), so no Area was set.`);
  - a project written in the same batch counts by its own `area`, which a project always has (§4 project).

  An `area` the user set (on the row, or already in the note) is kept, whatever its projects' Areas. Render's modes don't change: Meetings · Area is sent *if empty* (cli.md §5.14.4), so an Area you set in Notion stands. A meeting not taken in (New, Ready, Skipped) has only the Area you set. There is no backfill: an older meeting gets this `area` only when it is ingested again, and the next render sends it only if the row's Area is empty. The Area is what Notion's read-only Domain rollup reads (§14).

### decision · `knowledge/decisions/YYYY-MM-DD-<slug>.md` · Notion: none (a project's Brief and Decision log; Decisions until 0.16.0)
| Field | Type | Req | Owner |
|---|---|---|---|
| `date` | date | ✔ | brain |
| `assessment` | enum §8 | ✔ | brain |
| `passage` | `src-…#¶n:<8 hex>` | | the passage of a selected extract the entry rests on (0055, capture-and-review §5.1); present on a claim written from an extract |
| `decided_in` | ID (`mtg-`) | | brain |
| `deciders` | list of IDs (`per-`) | | brain |
| `stance` | `fact`·`conclusion` | | brain (0.20.0, 0112 §10; capture-and-review §15.2): on a decision taken from a document you didn't write, whether the document reports a decision someone took (`fact`) or its author reached it about their own work (`conclusion`); never `recommendation`, which is a question note's. Absent on every other decision |
| `valid_from` | date | | brain; defaults to `date` when absent (0005) |
| `valid_until` | date | required when `assessment: superseded` | brain; the superseding decision's `valid_from` (or `date`) |
| `workflow` | `{id: wf-…, artifact: art-…}` | | brain; the connected workflow and artifact this decision records (connected-workflows.md §6.3). `note new` writes such a decision `reviewed`: the user approved the artifact, so it shows at once in its destination's Decision log or Brief (0071, 0099) |
- Supersession uses `relations`: the newer decision has `supersedes: <old>`, the older has `superseded_by: <new>` (both persisted, §6). A superseded decision has `assessment: superseded`, `valid_until` set, and lifecycle `archived`.
- `decided_in` and the meeting's `decisions` list must agree (lint error otherwise); same for question `raised_in` and the meeting's `questions`.
- Body sections: `## Decision`, `## Context`, `## Consequences`, `## Sources`.

### question · `knowledge/questions/` · Notion: none (the Brief's "Open questions and risks"; Questions until 0.16.0)
| Field | Type | Req | Owner |
|---|---|---|---|
| `kind` | `question`·`risk` | ✔ | brain |
| `stance` | `recommendation` | | brain (0.20.0, 0112 §10; capture-and-review §15.2): the question carries a recommendation of a document you didn't write, asked of you, never recorded as your decision |
| `raised_in` | ID (`mtg-`) | | brain |
| `answer` | string or ID | | brain: set by an applied `answer` proposal (0041), or by the 0.16.0 read-back of a question you had set Answered in Notion (up to 0.21.x) |
| `dropped` | date | | brain: the day it was dropped, by the to-do tidy because it was a to-do, not a question (`brain question drop`, cli.md §5.30, 0071), or by the 0.16.0 read-back of a question you had set Dropped in Notion (up to 0.21.x), or by answer (b) to a `tracked_task`, "drop the question", when its task was finished, in the trash or unreadable (0101 §6, §11.2) |
| `task` | string (Notion task page id) | | brain. **With `dropped`:** the Task a to-do became when the tidy converted it (capture-and-review §6.2), or the Task that tracked the question when a `tracked_task`'s (b) dropped it (§11.2), kept as history. **Without `dropped`:** the Task that tracks the open question or risk (0099 §3, capture-and-review §6.4), recorded by `sync record` (cli.md §5.14.6) |
- **Open, tracked, closed (0099).** A question (either `kind`) is **open** while it has no `answer` and no `dropped` and its `lifecycle` isn't `archived`. An open question with a `task` is **tracked**. An `answer` closes it, and so does a drop (`dropped`, with `lifecycle: archived`). All of this is read from Git: a question has no Notion row and no Status.
- **`notion_fields.status` is retired (0.16.0).** It held Questions · Status (`Open`·`Answered`·`Dropped`) up to 0.15.x. Nothing writes or reads it now: the migration's read-back turns a Status you set into `answer` or `dropped` (up to 0.21.x), and a value left in a note is history. `note.schema.json` follows with CC-314: it drops the rule that `task` needs `dropped`, and keeps accepting the old `status`.
- A line someone has to act on is never a question (0071, capture-and-review §6.1): the owner's to-do is a Task, someone else's a commitment in the text.

### concept · retired in 0.9.1 (0071)
Concepts are **learned Documents** since 0.9.1: a `reference` with `origin: learned` (below). `brain upgrade` converts every `type: concept` note (cli.md §5.15 step 5a): it becomes `type: reference`, `origin: learned`, moves from `knowledge/concepts/<slug>.md` to `knowledge/references/<slug>.md` and keeps its `con-` id (§1: the prefix is fixed at creation), so no frontmatter reference changes. A `type: concept` note left in a brain is the lint error `concept-retired` (§15); `note new` refuses the type.

### reference · `knowledge/references/` · Notion: Documents (0049; References before 0.6.0)
A **Document** (0049): something the user wants to keep as a readable page and refer to from any database, or what the brain learned (`learned`, 0071). The type keeps its name `reference`, its `ref-` prefix and its folder (0045); everything the user sees calls it a Document. The §3.2 fields, plus:

| Field | Type | Req |
|---|---|---|
| `origin` | `whole`·`part`·`learned`·`promoted`·`workflow`·`session` (0.23.0) | absent = `part` (written before 0.6.0); `note new` requires it (cli.md §5.5) |
| `promoted_from` | ID: the decision it was promoted from (`dec-`); a Document promoted from a concept before 0.9.1 keeps its `con-` id, which now names a learned Document (0071) | ✔ with `origin: promoted`; refused otherwise |
| `workflow` | `{ id: wf-…, artifact: art-… }`: the workflow and artifact the Document publishes (connected-workflows.md §6.3) | ✔ with `origin: workflow`; refused otherwise |
| `question` | ID (`que-`): the question the task tracks (0099 §3), on a Document kept from a task that tracks one (0.16.0, 0100 §2; capture-and-review §13.4) | only on a `whole` Document whose source is a `task` source; refused otherwise |

`sources` is required (at least one) except on a `learned`, `promoted`, `workflow` or `session` Document (a learned one keeps the concept's rule: its `sources` say where it came from, and a former concept may have none). `area` and `projects` place it. **An ingest's Document follows its projects (0.16.1, [0105](../decisions/0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md) §2):** when an ingest writes a Document that has `projects` and no `area` (none from the row or the source), it sets `area` by §4 meeting's rule (one shared Area, that Area; different Areas, none and a line in the report). An `area` given stays; nothing older is backfilled; render sends a Document's `area` as it is (cli.md §5.14.4).

| `origin` | Made from | Body | Lifecycle at creation | Body owner |
|---|---|---|---|---|
| `whole` | Keep as document with Only keep empty (0049); a checked row with Document asked, once taken in (0098 §4, capture-and-review §12.5); a task kept as a document (0100, capture-and-review §13) | the source's body, byte for byte (its converted text); `sources` = exactly that source. On a Document kept from a task, the From the brain section may follow it (below) | `reviewed`: it is the source's text, not the brain's claim, so it needs no decision | brain |
| `part` | written up to 0.15.x: Keep as document with Only keep set, or a request in chat ("also keep the budget from …"). **Not written since 0.16.0** (0098 §4): such a part is a checked row, whose Document is `whole` (capture-and-review §12.2); a `part` Document written before stays valid | only what Only keep named, chosen by the brain: a list or a table, every figure and date as stated | `draft`, listed in the source's `review_notes` (0045) | brain |
| `learned` | the ingest: an idea, method or definition the brain learned from an input (0071; a concept before 0.9.1) | the brain's explanation | `draft`, listed in the source's `review_notes` | brain |
| `promoted` | Promote to document, asked in the agent session ("promote the decision on … to a document", 0099 §9); the Promote to document button on a Decisions row before 0.16.0 (0049; on a concept too before 0.9.1, 0071) | seeded from the note: its summary, a blank line, then its body; `projects`, `area` and `sources` copied from it | the note's `lifecycle` when promoted | **you** |
| `workflow` | An approved artifact of a connected workflow (connected-workflows.md §6.3) | the artifact's text, or its file line and link; no `sources` | `reviewed`: the user approved it | brain; accepted wording returns from Notion as for `promoted` (cli.md §5.14.7) |
| `session` (0.23.0, 0133 §3) | "save it" on a plan, brief, write-up or draft the agent wrote with the user in a session (capture-and-review §17.4) | the text as last agreed; no `sources` | `reviewed`: the user's yes is the review | **you**: sent once, on create |

- **A brain-owned body** (`whole`, `part`, `learned`) changes only through proposals: an `update_body` (§11), asked in the session (capture-and-review §7.2) when the source that brought a new version is ingested (§4 source, "Versions"). It is never rebuilt from the source.
- **A promoted body is yours.** The brain writes it once, when the page is created in Notion, and never again: an `update_body` on it is refused, and later edits live in Notion, like "My notes". The file keeps the seed **until the user accepts wording in Notion** (0054): then `sync apply` replaces the body with that text exactly (cli.md §5.14.7), the only way a promoted body changes in Git, and approved `add_to_note` appendices follow it. The decision stays as it is, and the Document keeps its `promoted_from` in Git; it has no relation to the decision in Notion, since the decision has no row (0099; From decision until 0.16.0). A Document promoted from a concept before 0.9.1 keeps its `promoted_from` too (0071).
- **A session body is yours, and never read for an answer** (0.23.0, 0133 §3; capture-and-review §17.4). The brain writes it once, when the page is created, and never again: an `update_body` or a `replace_line` on it is refused, and no accepted wording is imported into it (the file keeps the text as saved). `brain query` neither finds nor reads it, and reflection leaves it out: the brain doesn't learn from its own prose.
- One source may give several Documents: the whole text once, and (up to 0.15.x) any number of parts.
- **The From the brain section (0.16.0, 0100 §3; capture-and-review §13.6).** A `whole` Document kept from a task may end with what the brain holds on its subject: after the source's body, one blank line, the line `<!-- from-the-brain -->`, the heading `## From the brain`, a blank line, then one line per item, `- <text> ([<title>](<relative link>))`, each citing one knowledge note. Only an applied `add_to_note` with `section: from_the_brain` (§11.2) writes it, so the body is always the source's body, byte for byte, then at most this section; the text above it never changes. A changed task page kept again proposes an `update_body` whose `content` is the new text followed by the section as it is (capture-and-review §13.5).

### source · `sources/<notion|files|text>/YYYY-MM-DD-<slug>.md` · Notion: Inbox (every kind except `minutes`, 0037)
Immutable snapshot of input. **Its body and the fields above `summary` in the table, `summary` and `digest` are never edited after creation** (lint error if `content_hash` no longer matches the body), with one exception: `area` changes through an applied `set_field`, and only that way (0092; cli.md §5.7); lint doesn't treat a changed `area` as an edit of the snapshot. Only the system fields change later: `notion`, `notion_published`, `last_synced` and `tasks`, written by `sync record` (cli.md §5.14.6). (`notion_text`, `notion_parts` and `notion_text_requested` were written by `source full-text` until 0.6.0, 0049.) The folder follows the key: `notion:` → `sources/notion/`, `file:` → `sources/files/`, `url:` and `agent:` → `sources/text/` (0032), `app:` → `sources/apps/` (0.20.0).
| Field | Type | Req |
|---|---|---|
| `source_key` | source key | ✔ |
| `content_hash` | `sha256:<64 hex>` of the body, defined below | ✔ |
| `captured` | timestamp | ✔ |
| `origin_edited` | timestamp (Notion `last_edited_time`) | |
| `kind` | `minutes`·`document`·`email`·`chat`·`note`·`capture`·`task`·`row`; absent means `minutes`; `document` with a `url:` key; with an `app:` key, `email` for `gmail`, `document` for `drive`, `chat` for `slack` and `row` for `sheets` (0.20.0), `chat` for `teams` and `note` for `calendar` (0.21.0) | ✔ with a `file:`, `url:` or `app:` key (0036), and on a `row` |
| `file_name` | the original file's name, without its folder (`acme-brief.pdf`). On a `capture` (0.20.0) it is the name of a file that is on the Inbox row, given for every row that holds one (from 0.21.0; before, only when the capture has no text of its own: cli §5.5, `EMPTY_CAPTURE`, 0154 §3); the capture is still the row, never that file: the file's own source has a `file:` key and `attached_to`, which a capture can't have | ✔ with a `file:` or `app:drive/` key |
| `converter` | what turned the file into text, with its version: `markitdown 0.1.8`, `claude-read`, `web-fetch <model id>`, or `verbatim` for a text file taken as it is (0042) | ✔ with a `file:`, `url:` or `app:drive/` key (0036) |
| `repo` | the name of the linked repo the file came from (§12 `repos`, 0042) | with `repo_path` and `commit`, all three or none; only with a `file:` key |
| `repo_path` | the file's path in that repo, forward slashes | as `repo` |
| `commit` | the full commit hash (40 hex) the file was read at | as `repo` |
| `attached_to` | the `src-` id of the Inbox row's or meeting's source this file was attached to in Notion (0042) | only with a `file:` key; must name an existing source without `attached_to` |
| `extract` | `true` on a selected extract of a Notion input: the body holds only the selected paragraphs (0055, [capture-and-review.md](capture-and-review.md) §4.5) | |
| `extract_of` | the Notion page id of the full input; the full text stays in Notion | ✔ with `extract` |
| `extract_version` | integer ≥ 1; a new version `replaces` the one before | ✔ with `extract` |
| `transcript_hash` | sha256 hex (64) of the normalized transcript paragraphs | ✔ with `extract` |
| `selection` | list of `{id, effective, explicit}` for every subject and item; `effective` and `explicit` are `use` or `meeting only`, `explicit` also `null` | ✔ with `extract` |
| `passages` | list of `{n, hash, items}` for each paragraph in the body: its number, an 8-hex check hash and the item ids that cite it | ✔ with `extract` |
| `replaces` | the `src-` id of the earlier version of this input: a corrected meeting or Inbox row read again, or a new version of a document (0045) | must name an existing source that no other source replaces |
| `checked_from` | the `src-` id of the original a checked row was changed from (0.16.0, 0098 §4 and §5; capture-and-review §12): a `document`, `email`, `chat` or `note` source. This source is the row, the text the user checked; its items cite it, never the original, and the original stays linked here. The two are one input for eligibility (capture-and-review §5.1) | only with a `notion:` key and the original's `kind`; with `changes` |
| `changes` | non-empty list of one-line strings, each `Dropped: …` or `Altered: …`: what the change dropped or altered compared with the original, as the row's What changed showed it when taken in (0098 §5) | ✔ with `checked_from`; refused without it |
| `only_keep` | string: what the user asked to keep as a Document when only part ("the requirements table and the deadlines"), from the Inbox row's Only keep, the drop folder's question or the user's words (0049). Absent = the whole input, when a Document is asked for at all | only on a `document`, `email`, `chat` or `note` source, attached files included (an attached file takes its row's Only keep) |
| `keep` | the same, written before 0.6.0 (0045); read as `only_keep`. Never written again | as `only_keep` |
| `area`, `projects` | the Area and Project(s) the user set on the Inbox row or meeting when it was taken in (0050). `area` changes later only through an applied `set_field`, which also moves the source's whole Documents (0092) | |
| `summary` | string, aim for ≤200 chars: one line on what the source taught, written at creation; the Inbox Summary | |
| `digest` | Markdown, written at creation by the ingest skill: the key points by section and the figures and dates as stated (0043). The Inbox row body (cli.md §5.14.4) | |
| `notion_text` | `digest` or `full`. Whether the Inbox row also shows the source's text (0043). **Retired in 0.6.0 (0049):** kept on sources written before, never written again; Keep as document replaces it | |
| `notion_parts` | non-empty list of part ranges, each `"<n>"` or `"<n>-<m>"` (1-based, inclusive, `n < m`), ascending and not overlapping; absent = all parts. Only with `notion_text: full`. Parts are defined below | |
| `notion_text_requested` | timestamp of the last request for the text (system; retired with `notion_text`) | |
| `notion` | the Inbox row's page id (system). For a `capture`, the id in its `notion:` key | |
| `notion_published`, `last_synced` | as §3.2 (system) | |
| `tasks` | list of Notion task page ids created from the source's owner action items (system, cli.md §5.14.5) | |
| `task_items` | on an extract: map `{<item id>: <Notion task page id>}`, the Task each item authorized (system, written by `sync record`, capture-and-review §4.8); from 0.14.0 a key may also be a follow-up's `q` id (`q1`), the Task an unticked quick follow-up of lean minutes became (capture-and-review §6.3, decision 0079) | |
| `pulled_by` | the switch it was pulled under (0.20.0, capture-and-review §14; cli.md §5.44): `gmail`, `drive`, `slack`, `teams`, `calendar` or `database:<name>` | ✔ with an `app:` key and on a `row`; refused on every other source |
| `keys_removed` | integer ≥ 1: how many keys or tokens `note new` took out of the source's text before it was written, each now `[key removed: <rule>]`, a private key's whole block counting once (0.20.0, capture-and-review §14.7) | only with `pulled_by`; absent means none |

**Kinds (0032):** `minutes` is a meeting (Notion or a minutes file); `document` a converted file or a web page fetched by URL (0036); `email` and `chat` pasted threads; `note` text the user wrote or pasted; `capture` an Inbox row the user created: its `source_key` must be `notion:<row page id>` (the JSON Schema enforces it), and its `notion`, once recorded, is that same id; `task` (0.16.0, 0100 §2) a task page kept as a document: its `source_key` is `notion:<task page id>`, its body the page body as Markdown, word for word, `area` and `projects` the task's; it has no `notion` and no Inbox row (cli.md §5.14.4), never `digest`, `only_keep`, `attached_to`, `extract` or `checked_from`. `row` (0.20.0, capture-and-review §14.9.3) a marked row of a connected database of yours in source mode: its `source_key` is `notion:<row page id>` or `app:sheets/<spreadsheet id>/<row key>`, its body the mapped roles as `<Role>: <value>` lines, it has `pulled_by` and no Inbox row, and never `notion`, `digest`, `only_keep`, `attached_to`, `extract` or `checked_from`. **A pulled item** (0.20.0, capture-and-review §14) is a source with `pulled_by`: an `app:` key, or a `row`. A pulled `email`'s body is what its reader found in the labelled messages, not the mail (capture-and-review §16.2, decision 0148). **A checked row** (0.16.0, 0098 §4) is a `document`, `email`, `chat` or `note` source with `checked_from`: its key is `notion:<row page id>` and its `notion` that same id, as a capture's, and its body the row's text as read when it was taken in (capture-and-review §12.5). The JSON Schemas follow with CC-309: `note.schema.json` gains the kind `task`, `checked_from`, `changes` and a reference's `question`, and `proposal.schema.json` gains `section`. The body is the text verbatim, as the ingest skill defines it per kind; for a file, the converter's output.

**Versions (0045).** Fixing an input and setting it back to Ready (a meeting or an Inbox row) makes the next ingest read it again. It writes a **new** source with `replaces` = the version it read before. The earlier version stays as it was (sources are immutable, 0032). A new version of a document (v2 of a requirements file) is linked the same way when the user or the ingest says so; its `only_keep`, when the user gave none, is the earlier version's, and it proposes the changed lines to each brain-owned Document of the earlier version (0049). `brain source diff` (cli.md §5.19) gives the lines that changed, and the ingest proposes only what changed. A pulled message, row or Drive file whose text goes back to an earlier version's is a new version too (0.21.0, 0150 §2, 0161; cli.md §5.5). A meeting's `source` keeps naming the first version; the latest is found by following `replaces` forward. A capture read again keeps its Inbox row: the row's Brain ID moves to the new source, and the replaced one keeps its `notion` (the same page). So does a checked row read again (0098). A task page kept again after it changed is a new `task` source with `replaces` too; it has no row (0100, capture-and-review §13.5).

**Linked repos and attachments (0042):** a file from a linked repo is a `file:` source keyed by the hash of its bytes at `commit`, with `kind: document`; its `file_name` is the last segment of `repo_path`. A file attached in Notion is a `file:` source with `attached_to`; it has no Inbox row of its own (cli.md §5.14.4). `digest`, `notion_text` and `notion_parts` are refused on a `minutes` or `capture` source and on one with `attached_to`, which have no brain-written Inbox body. An attached file is still read whole into its own source, and Keep as document on its row makes a Document from that file's text, not from the capture's (0049).

**Parts (normative, 0043).** A source body is split into numbered parts, counted from 1:
- **Slides,** when the body has at least one line that is exactly `<!-- Slide number: <n> -->` (markitdown's slide marker): each part starts at such a line and runs to the next one.
- **Sections** otherwise: the ATX headings (`#` to `######` followed by a space) outside fenced code blocks, at the smallest level present; each part starts at such a heading and runs to the next one at that level.
- A body with neither has one part, the whole body.
- Text before the first part is the **preamble**. It is always included.

The part count is fixed by the body, so a range above it is invalid.

**Hash input (normative):** the body is every byte after the newline that ends the closing `---` frontmatter line, up to the end of the file, **including** the final trailing newline. No normalization is applied (files are LF and UTF-8 by §1, so writers write exactly the bytes they hashed). Hash = lowercase hex SHA-256 of those UTF-8 bytes, prefixed `sha256:`. Example: for a file `---\n<frontmatter>\n---\n## Attendees\n…\n`, the hash covers `## Attendees\n…\n`.

### Connected sources' files · `_connected/` · not notes (0.20.0, capture-and-review §14) · see [schemas/connected.schema.json](schemas/connected.schema.json)

JSON files of the brain, committed, never notes (cli.md §3.7) and never published. Written only by `brain pull` (cli.md §5.46); `brain lint` checks them (`connected-record`, cli.md §5.10).

**A source rule**, `_connected/<app>.json`, one per app (`gmail`, `drive`, `slack`, and from 0.21.0 `teams`, `calendar`; #550 default 19), `$defs/rule`:

```json
{
  "app": "gmail",
  "take": "Client emails about our projects",
  "tag": "For the brain",
  "tag_name": "For the brain",
  "area": "area-2m7c4h8n",
  "never": ["anything from my bank"],
  "when": "catch-up",
  "check": { "state": "passed", "at": "2026-12-07T09:12:00Z" },
  "updated": "2026-12-07T09:10:00Z"
}
```

| Key | Req | Value |
|---|---|---|
| `app` | ✔ | `gmail`, `drive`, `slack`, `teams` or `calendar`, the file's name |
| `take` | ✔ | what to take, in your words, 1 to 300 characters |
| `tag` | ✔ | what the connector filters on: the Gmail label's display name; the Drive folder's id; the Slack channel's id (0.21.0, [0155](../decisions/0155-slack-is-pulled-from-a-channel-you-name.md); `saved` before); the Teams channel's or chat's id; the calendar's id |
| `tag_name` | ✔ | the tag as you see it: the label's, folder's, channel's, chat's or calendar's name |
| `area` | ✔ | the default Area (`area-` id, which must exist) |
| `areas` | — | `drive` only: `[ { "folder": "<subfolder id>", "area": "area-…" } ]`, an Area per subfolder, each folder once; a file takes the Area of its nearest listed folder, else `area` |
| `never` | — | what never to take, in your words: up to 20 lines of 1 to 200 characters; absent means none |
| `when` | ✔ | `catch-up` (each session's catch-up pulls it, and on request) or `asked` (on request only) |
| `check` | ✔ | the tag check (capture-and-review §14.4): `{ "state": "new" }` until a pull; `{ "state": "passed", "at" }` once a pull found every item tagged; `{ "state": "refused", "at", "untagged" }` once a pull found `untagged` items without the tag. Written by `pull record`; set back to `new` by `pull rule` when the tag changes |
| `updated` | ✔ | when `pull rule` last wrote it (UTC) |

**The pass list**, `_connected/passed.json` (#550 default 20), `$defs/passList`: `{ "files": [ … ], "skipped": [ … ] }`. Never an item's content, title, sender or summary.
- **`files`**, the files passed over: `{ "rule", "key", "path", "digest", "reason", "at" }`, sorted by `key`, one entry per `key`: passing a file again replaces its entry. `rule` is the app (`drive`); `key` the file's source key, `app:drive/<file id>`, which says which file it is, since Drive allows two files of one name in one folder; `path` its path under the rule's folder when it was passed over, forward slashes, for you to read, never compared; `digest` `sha256:` and 64 hex of `<key>\n<modifiedTime>` (cli.md §5.46.2), so a file that changes no longer matches; `reason` `transient` (a one-off: a receipt, a draft, a notice), `duplicate` (another file holds the same) or `empty` (no readable text); `at` when it was passed over (UTC).
- **`skipped`**, the items a pull read and didn't keep, so that the next pull doesn't begin with them again (capture-and-review §14.3): `{ "rule", "digest", "why" }`, sorted by `rule`, then `digest`, each pair once. `rule` is an app or `database:<name>`; `why` is `never` (a never line matched its text), `same` (the brain already had its text) or `failed` (its read or write failed: it goes last in the next pull, and is not left out). `digest` is the digest, or for `never` the never digest, of cli.md §5.46.2: it names nothing, and no longer matches once the item, or for `never` the rule's never lines, change. **An entry goes** at the rule's next `pull record` once it matches no item listed (the item is gone, untagged or changed, or the never lines changed), when a `failed` item is settled, and when its rule is gone (cli.md §5.46.1, §5.46.3): the list never holds more than what the last pulls listed.

### view · `projects/<slug>/`, `areas/briefs/`, `reports/` · rendered into Notion
Generated; never evidence (lint error if any note's `sources` cites a view).
| Field | Type | Req |
|---|---|---|
| `view_kind` | `brief`·`decision_log`·`area_brief`·`area_read` (0.19.0)·`report`·`weekly_review` | ✔ |
| `read_from` | list of IDs | `area_read` only (0.21.0): the notes whose changes the read was written from, sorted (§16.3.1) |
| `project` | ID | ✔ for `brief` and `decision_log`; absent otherwise |
| `area` | ID | ✔ for `area_brief` and `area_read`; optional for `report`; absent otherwise |
| `as_of`, `by`, `inputs` | timestamp; `weekly`·`session`; `sha256:<64 hex>` | ✔ for `area_read` (§16.3.1); absent otherwise |
| `projects` | list of IDs | optional, `report` only |
| `question` | string | ✔ for `report`: what you asked, as you asked it |
| `asked_in` | the Ask row's Notion page id, or a list of them: every Ask row that asked for this report or refreshed it, oldest first (0043, 0045) | optional, `report` only |
| `subject` | a person (`per-…`) or organisation (`org-…`) note ID | optional, `report` only; written by `report new`, kept on refresh |
| `report_inputs` | map from cited note ID to its evidence fingerprints | `report` only, written at generation or refresh; optional on existing reports. [Report freshness](cli/report.md#5181-evidence-freshness-0112-7-cc-376-q15) defines the fingerprints |
| `fixes` | list of `{text, received, proposals}`: each What to fix the user wrote on the Report row, when the brain read it (timestamp), and the proposals it became (system, cli.md §5.18, 0045) | optional, `report` only |
| `generated_from` | list of IDs | ✔ |
| `generated_at` | timestamp | ✔ |
| `notion`, `last_synced`, `notion_published` | as §3.2 (system); on a `weekly_review`, its Inbox row's page id (a weekly review published in 0.15.x keeps its Documents row's id as history) | `report` and `weekly_review` only |
| `week`, `window`, `coverage`, `omitted`, `counts` | the ISO week (`2026-W46`); `{from, to}` timestamps; `complete`·`partial`; `{clusters, correction_targets}`; `{decisions, new_items, targets, queued}` | ✔ for `weekly_review` ([weekly-review.md](weekly-review.md) §2, §10; 0.15.0), absent otherwise |
Body of `brief`, `decision_log` and `area_brief`: `<!-- @generated:start -->` … `<!-- @generated:end -->`, then optional `<!-- @user:start -->` … `<!-- @user:end -->`. Tools replace only the generated block. The content of each view kind is fixed in §16.

**A weekly review** (`weekly_review`, 0075, 0.15.0) is a report of its own shape: three sections, one file per ISO week, rewritten in place by a rerun in the same week, published as one Inbox row, Kind Weekly (below), never evidence, never a proposal target, never reviewed ([weekly-review.md](weekly-review.md) §2, §3). **Its Inbox row (0.16.0, decision 0096 §7):** Kind Weekly, Name `Week of <D Mon YYYY>` (the Monday), Brain ID = the view's id, Brain Status New when first published, then Done once every proposal its items name is terminal (`applied` or `closed`; a task item doesn't count); a rerun in the same week updates that row. It needs neither the Documents nor the Reports module, and it is never taken in as an input. A weekly review published in 0.15.x as a Documents row (Origin Report) stays there as history. The rest of this paragraph is about `report`.

**Reports (0043, 0045)** are the one view the CLI doesn't build: the brain-query skill writes the body, and `brain report new` (cli.md §5.18) stores it. A report is **living**: one report per subject, rewritten in place when the user asks for a refresh (`report new` with `refresh`), with a new `generated_at` (its "as of"). Git keeps every earlier version. It is never rebuilt by `brain views`, never edited otherwise, and never cited as a source, so the brain doesn't learn from its own summaries. Its body is the sections of §16.4. It is published as a **Documents** row with Origin = Report (0.9.1, decision 0071; an Inbox row with Kind = Report before), and it stays a view: never a source, never a proposal target (0057), never reviewed. It has no Lifecycle and goes out whatever the lifecycle of the notes it cites (their lines say *(not reviewed)*). The Ask rows it answers stay in the Inbox and link to it (§14).

### memory · `memories/YYYY/MM/` · never published (0008, 0009)
| Field | Type | Req |
|---|---|---|
| `scope` | `general`·`area`·`project`·`stack` | ✔ |
| `areas` / `projects` / `stacks` | lists | exactly the list matching `scope`, non-empty; the other two must be absent |
| `confidence` | `verified`·`inferred`·`unverified` | ✔ |
| `origin` | string (repo identity from `.brain`) | ✔ |
| `review_on` | date (`YYYY-MM-DD`) | optional, set explicitly by the user |
| `review_snoozed_until` | date (`YYYY-MM-DD`) | optional, the private keep pause from [memory §6.5](memory.md#65-retirement-review-0230) |
| `retired_on` | date (`YYYY-MM-DD`) | optional, present only for a memory archived by that attended retirement path |

- **Reach is exclusive** (0009): `general` → none of `areas`, `projects`, `stacks`; `area` → only `areas`; `project` → only `projects`; `stack` → only `stacks`. A memory that should reach two levels is two memories.
- Supersession via `relations` (`supersedes` / `superseded_by`, both persisted).
- **Eligibility for recall** (0074, [memory.md](memory.md) §2): `reviewed`, not superseded, in the caller's reach, and not left out by the restricted-evidence rule. A `draft` memory is a candidate the user hasn't approved. Approval never changes `confidence`.

---

## 5. Key facts and timeline (0010, 0011)

`facts` holds **current** values. `timeline` holds their history. Every key in `facts` must have at least one timeline entry with `assessment: accepted` whose `value` equals the current value, except when the latest entries for that key are `contested` (then `facts.<key>` holds the most recent accepted value, or is absent).

```yaml
facts:
  launch_date: 2027-02
  budget: 80000 EUR
timeline:
  - field: launch_date
    value: 2027-01
    from: 2026-10-01
    until: 2026-12-03
    learned: 2026-10-01
    source: mtg-5r2k8v3a
    assessment: superseded
  - field: launch_date
    value: 2027-02
    from: 2026-12-03
    learned: 2026-12-03
    source: mtg-8c4n2p7w
    assessment: accepted
```

| Key | Type | Req | Meaning |
|---|---|---|---|
| `field` | string | ✔ | key in `facts` |
| `value` | string, number or date | ✔ | |
| `from` | date or month | ✔ | when it became true (event time) |
| `until` | date or month | | when it stopped being true |
| `expires` | date (`YYYY-MM-DD`) | | 0.23.0: the day the source says this value stops being current ("the price holds until 31 March 2027"), below; [upkeep §3](knowledge-upkeep.md#3-facts-that-expire) governs weekly notices and reads |
| `learned` | date | ✔ | when the brain learned it (transaction time) |
| `source` | ID or source key | ✔ | evidence; `notion-edit` for your corrections in Notion, accepted in the session since 0.16.0 (0023, 0027, 0101 §4); `user-correction:<prp id>` for a value you gave in the session instead of the proposed one (0055, 0096; capture-and-review §7.7) |
| `assessment` | enum §8 | ✔ | |
| `note` | string | | e.g. why it is contested |
| `stance` | `fact`·`conclusion`·`recommendation` | | 0.20.0 (0112 §10; capture-and-review §15): an entry taken from a document you didn't write, as a fact it reports, its author's conclusion or its author's recommendation; an ambiguous one is a `conclusion`. Absent on entries from every other input |

**`expires`: who sets it, and when (0.23.0, decision [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §8, CC-678).**
- **Only the source's own day.** The agent copies it when the source says up to which day the value holds. A day named against the source's date ("until Friday") counts. A month, a length of time ("for six months"), a review date or the agent's own expectation is not such a day: the entry has no `expires`, and nobody is asked for one. The CLI never sets, moves or removes it on its own.
- **At ingest,** in the `timeline` entry of a new note (`brain note new`, cli.md §5.5).
- **On a note the brain already has,** through the proposal that carries the fact: `expires` on an `update_fact` or a `contradiction` (§11), with the day in its title and in its part, so the yes covers it. The same value with a day the entry doesn't hold (a first day, or a renewal) is an `update_fact` too: the entry it replaces keeps its own day as history.
- **A value of yours** given instead of the proposed one takes no `expires`: the source's day was about the source's value (§11.2).
- **It is not `until`:** `until` is written when a later value replaced this one. An entry may hold both, and a day that has passed changes nothing by itself.

---

## 6. Relations

```yaml
relations:
  - type: supersedes
    target: dec-2p9f6h1r
```

| Type | Meaning | Inverse |
|---|---|---|
| `supersedes` | this replaces target | `superseded_by` (**persisted**) |
| `superseded_by` | this was replaced by target | `supersedes` (**persisted**) |
| `about` | note is about a project/org/person | `mentioned_in` (computed) |
| `depends_on` | this needs target | `needed_by` (computed) |
| `contradicts` | conflicting claims | `contradicts` (computed) |
| `derived_from` | built from target | `used_by` (computed) |
| `related_to` | general link | `related_to` (computed) |

**Persisted vs computed (normative):**
- Only the supersession pair is written on **both** notes. Whoever creates one side writes the other in the same operation (CX-06 apply). Lint error if one side is missing.
- Every other inverse is **computed, never written**. Computed inverses are exposed by `brain index --json` as `backlinks` (see spec/cli.md): for each note id, a list of `{type, source}` sorted by `type`, then `source` id. They also include the field-based links: `projects` → `project_of`, `area` → `area_of`, `goal` → `goal_of`, `client` → `client_of`, `org` → `member`, `attendees` → `attended`, `decided_in` → `decisions`, `raised_in` → `questions`. They are **not** rendered in `index.md`.
- `decided_in` is a field on decisions, not a relation type. Targets of every relation must exist (lint error).

---

## 7. Notion-owned fields snapshot

You-owned operational fields live in Notion. Sync stores a **dated snapshot** so agents can read them without calling Notion, and lint treats it as a dated fact (0011):

```yaml
notion_fields:
  as_of: 2026-12-03T10:22:00Z
  status: Active
  priority: High
```
Only sync writes `notion_fields`. The CLI never pushes these values to Notion: `sync render` never sends them, and no command calls Notion.

**Ultimate Assistant (0064, 0072, [assistant.md](assistant.md) §6).** A task's Status, Due, Project and Area, a project's Status and Archived, and an Area's Archived are still yours, and the assistant reads them live without storing them. It changes one only through the Notion MCP, by the skill, in two cases: after your yes to that change in a live chat, or after you approve its pending `notion_change` proposal in a later session (§11, capture-and-review §7.5). Either way a `notion_change` proposal records the change first, and `brain apply` hands the skill the exact write. The next `sync` pulls the new value into `notion_fields` as usual. One other skill sets a task's Status, by the same route: when you say yes to the answer of a tracked question, its task is set Done once (0099 §6, capture-and-review §6.4).

---

## 8. Lifecycle and assessment (0005)

- **lifecycle** (every **knowledge** note; not `source`, `view` or `proposal`, which have their own states: immutable, regenerated, `status`; decision 0025): `draft` → `reviewed` | `disputed` → `archived`. Agents set `draft` (creation) and `archived` (supersession). They also set `reviewed`, or `archived` with no successor, when, and only when, they apply a `review_notes` you decided in the session (a part's yes in an attended ingest, or your answer to the source's question; 0041, 0096, 0098, capture-and-review §7.3, §7.5) or an approved `new_item` (§11.2). You set the rest in Notion, on the types that have a Lifecycle property (§14). A reference (a Document) gets its Notion page only once it is `reviewed` or `disputed` (so did a decision, question or concept, until each lost its database); a draft lives in Git, with its `review_notes` in `_proposals/`, until you decide it (0071, cli §5.14.4). Decisions and questions have no page since 0.16.0 (§4).
- **Types you create (0070):** a `domain`, `area`, `goal`, `project` or `org` note is `reviewed` from creation (a Notion row, or `note new` after your yes), and its Notion database has no Lifecycle property: you close one with Archived. When the brain retires one (merge, supersession) it becomes `archived`, and the next publish ticks its Archived once (cli.md §5.14.4). People keep Lifecycle: ingest writes them from meetings for you to confirm.
- **assessment** (decisions, timeline entries): `accepted`, `provisional` (mentioned once, unconfirmed), `contested` (conflicting sources; keep both entries), `superseded` (replaced; kept as history).

---

## 9. Provenance markers (0004)

In bodies, a sentence or bullet not stated by a cited source ends with `^[inferred]`; one where sources disagree or are unclear ends with `^[ambiguous]`. Unmarked = stated by a source in `sources`. No other `^[...]` markers are valid.

**A quote, a number or a date** must be in the passage its line cites; one worked out from others (a sum, a difference, a share) carries `^[inferred]` (0138 §2, 0140 §2; 0.20.0). What is compared, and how: [cli/lint.md](cli/lint.md) §5.10.2.

## 10. Freshness (0011)

Every stored fact is **timeless**, **dated** (inside a dated note, a timeline entry, `notion_fields`, or carrying `(as of YYYY-MM-DD)`), or a **pointer** ("see Notion tasks"). An explicit expiry follows [upkeep §3](knowledge-upkeep.md#3-facts-that-expire). Lint warns (v1) on body lines in undated notes that contain time-relative words (`currently`, `now`, `at the moment`, `this week`, `latest`, `recently`, `soon`) without a date.

---

## 11. Proposal file (0003) · `_proposals/`

```yaml
---
id: prp-4n8c2w7t
type: proposal
title: "Acme launch: Jan → Feb"
created: 2026-12-03
updated: 2026-12-03
kind: update_fact
target: prj-9x4t1b7e
field: launch_date
before: 2027-01
after: 2027-02
why: "Maria (now PM) confirmed launch moves to February."
source: mtg-8c4n2p7w
status: pending
notion: 7c6b…
---
```

| Field | Type | Req | Notes |
|---|---|---|---|
| `kind` | `update_fact`·`add_to_note`·`update_body`·`add_link`·`supersede`·`contradiction`·`merge`·`new_item`·`review_notes`·`answer`·`notion_change`·`set_field`·`replace_line`·`notion_correction`·`tracked_task`·`orphan`·`archive_draft`·`fix_structure`·`new_task`·`split_note` | ✔ | **0.17.0 ([0110](../decisions/0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md), [weekly-review.md](weekly-review.md) §15):** `archive_draft`: a never-reviewed draft with no link to it, 60 days old or more, archived (the clean-up's `stale_draft`); `fix_structure`: one structural fix of the clean-up's closed list (`pair_half`, `moved_link`, `repeated_value`, in `tidy`); `new_task`: a next-step task the brain wrote from a project's evidence, created in Notion on the user's tick (a weekly Action). `new_item`: a new note the agent is unsure about (e.g. possible duplicate person). `add_link`: add values to list fields of one note (0028); one proposal groups the routine links of one ingest for that note (0037). `review_notes`: one per part of an ingest (one per subject, 0098; one per ingest before 0.16.0), what goes in with the part's yes in an attended ingest: the new notes, the additions (`add_to_note`), the links and the facts the note doesn't have yet (`update_fact` with no `before`); an unattended run's wait, with the other parts of their source, for the source's one question in a later session (0041, 0043, 0045, 0096, 0098; capture-and-review §7.2, §7.5). `update_fact` with `before` and `update_body` are proposals of their own since 0.16.0; older `review_notes` may still hold them. `update_body`: a new body for a brain-owned `reference` note, a Document (0045, 0049). `answer`: an answer to an open question (0041). `notion_change`: a change to a Notion-owned property, carried out by the skill (§7, 0072). `set_field`: a change to a brain-owned placement field: the `area` of a project, a decision or question without `projects`, a Document or a source, or an Area's `domain` (0072, 0092). `replace_line` (0.15.0, 0075 §4): one exact body line of a current note replaced after an approved correction, standalone or as a change of a correction group; stale when the body hash or the line changed ([weekly-review.md](weekly-review.md) §8.3). `notion_correction` (0.16.0, decision [0101](../decisions/0101-where-notion-ai-and-the-brain-each-write.md) §4): an edit to a brain-owned value found in Notion, waiting for your yes before the brain takes it; written only by `sync apply` (cli.md §5.14.2, §5.14.3). `tracked_task` (0.16.0, 0101 §6): the task that tracks an open question is finished, in the trash or unreadable in Notion, so the session asks whether the question is answered; written only by `sync apply`. `orphan` (0.22.0, CC-531, 0142 §9): a note whose page is gone from Notion, or a page whose note is gone from the brain, asked once; written only by `sync apply` (cli.md §5.14.2). `split_note` (0.23.0, CC-666, [knowledge-upkeep.md](knowledge-upkeep.md) §1.1): a long note split into a hub, which keeps its id and path, and one new draft per subject |
| `target` | ID | ✔ (except `new_item`, `review_notes`, a `notion_change` on `tasks` and an `orphan` `no_note`) | see per-kind rules below; for `answer` and `tracked_task`, a question; for an `orphan` `no_page`, the note whose page is gone; for `notion_change`, the project or Area of the page (none for a task, which has no note); for `notion_correction`, the note whose value was edited |
| `field` | string | for `update_fact`, `contradiction`, `set_field`, `notion_correction`; `add_link` written before 0.3.0 | fact key; for an old single `add_link`, the list field; for `set_field`, `area` (a project, decision, question, Document or source, 0092; a meeting from 0.19.0, 0120 §4) or `domain` (an Area); for `notion_correction`, the correction field of cli.md §5.7 (`facts.<key>`, `title`, `summary`, `why`, `area`, `goal`, `client`, `org`, `domain`, `people`) |
| `links` | list of `{field, value}`, at least one; on `review_notes` a list of `{target, field, value}`, possibly empty | for `add_link` written from 0.3.0 on; for `review_notes` | the values to add (0037). `field` is the list field: `aliases`, `tags`, `projects`, `people`, `attendees` or `deciders`, declared by the target's type; `value` is a note id with the field's prefix (`prj-`, `per-`) for reference fields, else a non-empty string. Pairs (triples on `review_notes`) are unique. A proposal with `field` and `after` (before 0.3.0) is read as `links: [{field, value: after}]` |
| `notes` | list of knowledge note IDs, unique | for `review_notes` (with `links` and `changes`, at least one entry in all) | the new notes of the ingest, in the order the ingest wrote them; on a cleanup proposal, `[]` |
| `changes` | list of change objects | optional, `review_notes` only (0045) | the `add_to_note` items and the `update_fact` items with no `before` of the same ingest (from 0.16.0; a `review_notes` written before may also hold `update_fact` with `before` and `update_body`), and, in a correction group, its `update_fact` and `replace_line` items (0.15.0), each `{kind, target, why?, …}` with that kind's own fields (`field`, `before`, `after`, `from`, `expires` · `content`, `before_hash` · `content` · `line_before`, `line_after`, `before_hash`). Stored in item order: every `update_fact`, then every `update_body`, then every `add_to_note`, then every `replace_line`, each group in input order (§11.3) |
| `before_hash` | `sha256:<64 hex>` | for `update_body` and `replace_line` | the target's body hash when the proposal was written (the source hash rule of §4); the stale check |
| `deferred_from` | ID (`prp-`) | | a `review_notes` holding the items the user left out of an approved one ("all except e"): that proposal's id (0045, §11.3) |
| `dropped` | list of `{change: <index>, reason: stale·source_excluded}`, `{note: <id>, reason: source_excluded}` or `{link: <index>, reason: source_excluded}` | system, set by apply | the changes of an applied `review_notes` that were not applied because their target changed first (`stale`, §11.3), and, on a `review_notes` without `items`, each change, note and link withheld for want of eligible support (`source_excluded`, §11.5) |
| `items` | list of `{item_id, kind: note·link·change, ref, passages?, unsure?, repeat?}` | `review_notes` written from 0.8.0 on | the independently decidable items in the order the session lists them (changes, notes, links, §11.3), one immutable `it-` id each. `ref` is the note id, or the index into `links` or `changes`. `passages`: the item's passages, as the `passages` field below, written from 0.13.0 on; an item without it is legacy (§11.5). A deferred item keeps its `passages` with its `item_id`. **A grouped link item (0.15.0, 0088 Q5):** from 0.15.0 the links of one `target` and `field` are one item whose `ref` is the list of their indexes into `links` (ascending), decided together ("People on Website refresh: + Ana Ortiz, + Lee Chen"); a link item written before keeps its single index. `unsure`: one-line flags the ingest judged (0090 §6's flags, kept by 0096), non-empty strings; a flagged item is asked in the session (capture-and-review §7.2, §7.3). `repeat`: a short key, the same on every item that records the same thing. Absent on a proposal written before 0.8.0, which is judged as a whole (eligibility.md §9.3) |
| `revisions` | list of `{item_id, instruction, requested_at, status: requested·drafted, previous?, drafted_at?}` | `review_notes`, system; history | written before 0.16.0 by a Request revision on a Review page; never written since (a redraft happens in the turn, capture-and-review §7.8, §7.10), kept and readable in older files |
| `cleanup` | `{input, version?, tasks?}` | the exclusion cleanup proposal | marks a `review_notes` as the cleanup proposal of the input, asked in the session as one question (capture-and-review §5.2, §7.5); its `items` are `remove`, `restore` (with `n`) and `independence`, each `ref` a note id, with `inputs` when the note rests on several forgotten inputs and the item answers for all of them (0.23.0, 0178; cli §5.26) |
| `item_decisions` | list of `{item_id, decision: accept·reject·defer, decided_at, decided_by, proposed_hash?, base_hash?, snapshot_hash?, state?, edited?, agreed?, values?}` | `review_notes`, system | decided items, one per item, written in the same commit as their write set (capture-and-review §7.6, §7.11). Lint rejects them on a proposal without `items`. A deferred item keeps its `item_id` in the proposal it moves to (`ref` re-indexed); its entry has `state: deferred` and `deferred_to`. An accepted item whose wording the user edited has `edited: true`. `proposed_hash`, `base_hash`, `snapshot_hash`, `agreed` and `values` were written by the Review page before 0.16.0 and are history (capture-and-review §7.10); a decision given in the session writes none of them. An Accept on an item that rests on excluded evidence, and an item `brain apply` withholds from an approved row, are recorded as `decision: reject`, `state: closed`, `reason: source_excluded` (capture-and-review §5.1, cli.md §5.7) |
| `answer` | string | for `answer` | the answer in a sentence |
| `answer_note` | ID | | for `answer`: the note that holds the answer, usually a decision the same ingest created |
| `before` / `after` | string, number or date; on `notion_correction` also a note id, a list of `per-` ids, or `null` | `after` for `update_fact` (and an old single `add_link`), `set_field` and `notion_correction`; both for `contradiction` | `before` = current value at proposal time (absent if the fact is new, or, on `set_field` and `notion_correction`, if the field is unset); on an `update_fact` or `contradiction` whose field is held only as contested (0.20.0, cli.md §5.6), the list of the contested `timeline` entries it contradicts, each `{value, source}`, in timeline order; on `set_field` both are note ids. On `notion_correction`, `after` is the value read in Notion, in the brain's form (cli.md §5.14.1), and `null` removes an optional reference |
| `database` | `tasks`·`projects`·`areas`, and on `notion_correction` any database of cli.md §5.14.2's correctable table; on `orphan` `domains`·`areas`·`goals`·`projects`·`people`·`orgs`·`documents` | for `notion_change`, `notion_correction`, `orphan` | the Notion database of `page` |
| `page` | Notion page id (dashed, lowercase) | for `notion_change`, `notion_correction`, `tracked_task`, `orphan` | the row the change is for; on `tracked_task`, the task's page (the question's `task` when sync read it); on `orphan`, the page that is gone (`no_page`) or whose note is gone (`no_note`) |
| `page_title` | string | for `notion_change`, `tracked_task`, `orphan` | the row's Name when the change was proposed (a task has no note to take a title from); on `orphan`, the note's title (`no_page`) or the row's Name, else its Brain ID (`no_note`) |
| `orphan` | `no_page`·`no_note` | for `orphan` | `no_page`: the note's page is absent from a whole read of its database; `no_note`: a row's Brain ID names no note (cli.md §5.14.2) |
| `brain_id` | ID | for an `orphan` `no_note` | the Brain ID the row holds, whose note is gone |
| `property` | `status`·`due`·`project`·`area`·`archived`; on `notion_correction` a property name | for `notion_change`, `notion_correction` | `tasks`: `status`, `due`, `project`, `area`; `projects`: `status`, `archived`; `areas`: `archived`. The Notion property name comes from the Tasks mapping (§12) or is Status or Archived. On `notion_correction`: the Notion property as `sync plan` reports it (`Role`, `Key Facts/<key>`) |
| `notion_value` | a normalized Notion value (cli.md §5.14.1) | for `notion_correction` | N, the value Notion showed; deciding the correction sets the published value S of `property` to it (cli.md §5.7). For `Key Facts/<key>`, that key's value only |
| `observed_at` | timestamp | for `notion_correction`, `orphan` | the row's `last_edited` when sync read the edit; on an `orphan`, the `read_from` of the whole read that missed the page (`no_page`) or the row's `last_edited` (`no_note`) |
| `task_state` | `done`·`dropped`·`gone`·`unreadable` | for `tracked_task` | what sync read (cli.md §5.14.2): the task's status is done or dropped (assistant.md §3.1's task states); `gone`: the page is in Notion's trash; `unreadable`: Notion can't find the page, which may be deleted for good or outside the integration's access (the author's answer of 2026-11-16: a permissions slip is never read as gone) |
| `task_status` | string or `null` | for `tracked_task` | the status name read, for the question's wording; `null` when `gone` or `unreadable` |
| `task_edited` | timestamp or `null` | for `tracked_task` | the task row's `last_edited` when read; `null` when `unreadable`. While it stays the same, a kept-open answer is not asked again; a withdrawn proposal is a different observation (cli.md §5.14.2) |
| `value_before` / `value_after` | per `property`: `status` a string or null, `due` a `YYYY-MM-DD` date or null, `project` and `area` a sorted list of page ids, `archived` a boolean | both for `notion_change` | the value read when proposed, and the value to write; `value_after` is never null on `status` |
| `area` | ID (`area-`) | | on `notion_change` and `set_field`: the Area the change belongs to, which the session names with the question |
| `correction` | `<claim key>` | | on a `review_notes` that groups the restatements of one corrected claim (0075 §4, [weekly-review.md](weekly-review.md) §8.4; 0.15.0): `<target>:<field>`, `<decision id>` or `<target>:rule:<proposal id>` |
| `line_before` / `line_after` | string, one line each | for `replace_line` | the exact line replaced and its replacement ([weekly-review.md](weekly-review.md) §8.3); `before_hash` is the body hash, as for `update_body` |
| `needs_clarification` | list of `{note, line}` (a note id and one line, or `null` for a fact) | | on a correction `review_notes` only: the uncertain matches of its claim, named and not drafted ([weekly-review.md](weekly-review.md) §8.2, §8.4); shown with its question in the session, never an item |
| `tidy` | `pair_half`·`moved_link`·`repeated_value`·`exact_duplicate`·`stale_draft` | for `fix_structure` and `archive_draft`; on a `merge` the clean-up wrote | the mechanical kind of the weekly clean-up ([weekly-review.md](weekly-review.md) §15.2; 0.17.0). `fix_structure`: `pair_half` and `repeated_value` change `field` from `before` to `after` (the field's whole value, a list or a relation list included); `moved_link` replaces `line_before` with `line_after` and checks `before_hash`, as `replace_line`. `archive_draft` has `stale_draft`; a `merge` of two exact duplicates has `exact_duplicate`. Not 0055's `cleanup` (above), which is unrelated |
| `task_title` | string, one line | for `new_task` | the task's words, written by the brain from the project's own notes and inputs, which `why` cites ([weekly-review.md](weekly-review.md) §6.1). `target` is the project |
| `weekly` | ISO week `YYYY-Www` | | on a proposal a Weekly row offers (an Action or a doubtful item, 0.17.0): the week of the row it is in ([weekly-review.md](weekly-review.md) §15.6). Decided by its tick, not asked in the session (`proposal list --waiting` leaves it out, cli.md §5.6); moved to a later week by the carry-over, or cleared when it is queued |
| `finding` | `<signal>:<subject key>` | | the Ultimate Assistant finding the proposal comes from ([assistant.md](assistant.md) §3.3). |
| `fingerprint` | `<finding kind>:<ids or term>[:<field or source>]` | with `evidence` | the reflection finding the proposal records, so the brain remembers the user's answer (§11.4, 0052, 0076). Never with `finding` |
| `evidence` | list of `mtg-` and `src-` ids, sorted, unique | with `fingerprint` | the inputs the finding rested on when the user answered it (§11.4); `[]` for a duplicate or a contradiction between two notes, which rest on notes |
| `from` | date or month | for `update_fact`, `contradiction` | event time of the new value; defaults to the source meeting's `date`, else `created` |
| `expires` | date (`YYYY-MM-DD`) | optional, `update_fact` and `contradiction` only (0.23.0) | the day the source says `after` stops being current (§5); absent when it states none |
| `content` | string | for `add_to_note`, `update_body` | `add_to_note`: Markdown to append. `update_body`: the whole new body |
| `section` | `from_the_brain` | | only on an `add_to_note` whose target is a `whole` Document kept from a task (0.16.0, 0100 §3; capture-and-review §13.6): `content` is lines of the From the brain section (§4 reference), each citing a note, added at the end of that section. Never folded into a `review_notes` (cli.md §5.6) |
| `note` | object | for `new_item` | one `brain note new` input item without `id`: `{type, title, frontmatter, body, file_date?}` ([cli.md](cli.md) §5.5) |
| `supersedes` | ID | for `supersede` | the older note |
| `merge_into` | ID | for `merge` | survivor |
| `hub_body` | string | for `split_note` | the old note's whole new body, as it will be written: the text that stays, then the `## Split into` list the CLI ends it with (cli.md §5.6) |
| `split_into` | list of `{id, type, title, file_date, path, frontmatter, body}`, at least one | for `split_note` | the new drafts, one per subject: each a `brain note new` input item with its `id` (from `brain id new`) and the `file_date` and `path` the CLI gave it when the proposal was written (cli.md §5.5, §5.6) |
| `file_hash` | `sha256:<64 hex>` | for `split_note` | the hash of the old note's whole file (frontmatter and body) when the proposal was written: the base its stale check compares |
| `why` | string | ✔ | the source sentence that triggered it |
| `source` | ID or source key | ✔ | |
| `subject` | ID, or a plain name (one line) | | the subject the ingest assigned the change to (0.16.0, 0098; capture-and-review §7.3): the id of an existing knowledge note (a project, an Area, or another note: the topic), or a plain name of a few words for a new subject ("Hiring"). The ingest records it on every proposal it writes, attended or not; other writers may. A later session groups its questions by it without recomputing (capture-and-review §7.5). Proposals written before 0.16.0 have none |
| `passages` | list of strings, at least one, unique | written from 0.13.0 on, on every kind except `review_notes` (its items carry them), `notion_change` (it changes Notion, not the brain), `notion_correction`, `tracked_task` and `orphan` (they rest on what you did in Notion or Git, not on an input; their `source` is `notion:<page id>`) | the passages the change rests on (0077 §3, eligibility.md §9.1): every passage its value, wording, framing and `^[inferred]` lines draw from, the references in its text among them. Each is a passage reference `src-…#¶<n>:<hash>` (capture-and-review §5.1), or, for an input with no paragraph identities, the input itself (a `src-` or `mtg-` id, or a source key); an entry that names no input (a note id, an `agent:<agent>/<session>` key) is allowed and is live. A proposal without `passages` is **legacy** (§11.5) |
| `status` | `pending`·`approved`·`rejected`·`edited`·`applied`·`closed` | ✔ | |
| `decision` | `{action: approve·reject·fix·edit, value?, note?, fixes?, exclude?, reject?, decided_at, decided_by: notion·chat·tick·cleanup, proposed_hash?}` | when decided | `decided_by` is `chat` from 0.16.0; from 0.17.0 also `tick` (a tick in a Ready Weekly row, or an item left unticked there, declined; [weekly-review.md](weekly-review.md) §15.4) and `cleanup` (a mechanical item the weekly run applied alone, §15.2 there); `notion` is history (a Review row decided before 0.16.0, or read once by the migration, capture-and-review §7.9). `note`: the user's answer in their words, kept as written (capture-and-review §7.6; before 0.16.0 the Review row's What to fix, Note before 0.5.0). `fixes`: on `fix`, the corrected values the skill read from `note` (§11.3). `edit` with `value` is the form before 0.5.0, still read. `exclude`: only on an approved or fixed `add_link` or `review_notes` ("all except X"): on `add_link`, a list of `{field, value}` from its `links`; on `review_notes`, a list of `{note: <id>}` from its `notes`, `{target, field, value}` from its `links` and `{change: <index>}` from its `changes`. `reject` (0.16.0): only on an approved or fixed `review_notes` with `items`, entries of the same shapes: the items the user turned down, rejected at once (§11.3). `proposed_hash` (0.20.0): system; the fingerprint of the proposal that was decided (§11.6) |
| `closed_reason` | `stale`·`withdrawn`·`undone` | only with `status: closed`: `stale` with a non-reject decision, `withdrawn` with no decision, `undone` with `decided_by: cleanup` and `undone_at` (0.17.0: the clean-up item was undone, `brain cleanup undo`, cli.md §5.38) | `stale`: the target changed before apply (§11.1), or the proposal is withheld: it rests on a passage that is not live, even beside a live one, or its support can't be established (a legacy proposal whose input has a suppression record, §11.5; cli.md §5.7, "Excluded evidence"; eligibility.md §4.2). `withdrawn` (0.16.0): a pending `notion_correction` or `tracked_task`, or from 0.22.0 `orphan`, that sync no longer reads in Notion, closed by `sync apply` before anyone decided it (cli.md §5.14.2) |
| `notion` | Review row page id | | history: written before 0.16.0 only (capture-and-review §7.10) |

**From 0.13.0 (0077):** every proposed change names the passages it rests on (`passages`, above; on a `review_notes`, one list per item), checked when it is created and before it is applied; a proposal without them is legacy (§11.5, [eligibility.md](eligibility.md) §9).

### 11.1 Status and decision (normative)

| `status` | `decision` | Meaning |
|---|---|---|
| `pending` | absent | waiting for you |
| `approved` | `action: approve` | decided, not yet applied (a `notion_change`: waiting for the skill's Notion write, cli.md §5.7) |
| `edited` | `action: fix` + `fixes`, or `action: edit` + `value` (before 0.5.0) | decided with your corrections, not yet applied |
| `rejected` | `action: reject` | decided, not yet closed |
| `applied` | `approve`, `fix` or `edit` | applied to the target; terminal |
| `closed` | `reject` | rejected and closed; terminal |
| `closed` + `closed_reason: stale` | `approve`, `fix` or `edit` | the target's value changed after the proposal was written, so it was not applied; or it rests on evidence the user excluded before apply, wholly or in part (cli.md §5.7); terminal. A new proposal may be written against the current value |
| `closed` + `closed_reason: undone` | `approve`, `decided_by: cleanup` | a mechanical clean-up item applied alone, then undone: its write set restored (cli.md §5.38, [weekly-review.md](weekly-review.md) §15.3); terminal; it holds its fingerprint as a reject does (§11.4), so the clean-up never applies it alone again (0.17.0) |
| `closed` + `closed_reason: withdrawn` | absent | a `notion_correction`, `tracked_task` or `orphan` that sync no longer reads in Notion (the edit was set back, the brain's value changed, the task was reopened, the page or the note came back), closed by `sync apply` before anyone decided it (cli.md §5.14.2); terminal |

`brain apply` moves `approved`/`edited` → `applied` and `rejected` → `closed`. Applying a proposal already in a terminal state is a **no-op** (exit 0, reported as skipped). `fix` is allowed on every kind (0045; §11.3 gives the `fixes` each kind takes). A `tracked_task` or an `orphan` takes `fix` or `reject` only: `approve` names no answer, so it fails `INPUT_INVALID` and leaves the proposal unchanged. `edit` stays allowed only for `update_fact`, `contradiction`, `add_to_note`, `update_body`, `replace_line` (0.15.0, a one-line value) and `answer`; an `edit` on any other kind is an error (exit non-zero, proposal left unchanged).

**A split proposal (0.23.0).** `split_note` uses the session's approval and apply path with the version and complete write set in [upkeep §1.1](knowledge-upkeep.md#11-a-proposed-split). It is never a mechanical clean-up item or a Weekly tick. It takes `approve` or `reject` only: a `fix` or an `edit` fails `INPUT_INVALID` and leaves the proposal unchanged, since a changed split is a fresh proposal (CC-666). A decision with `decided_by` `tick` or `cleanup` fails `INPUT_INVALID` too.

### 11.2 How each kind is applied (normative)

Let **D** = `decision.decided_at` (date part), **V** = `decision.value` for `edit`, else the proposal's own value. Every note changed below also gets `updated` = today ([cli.md](cli.md) §3.6.6).

| Kind | `target` is | On approve / edit | On reject |
|---|---|---|---|
| `update_fact` | the note owning the fact | In `timeline`, each entry for `field` with `assessment: accepted` gets `until: <from>` and `assessment: superseded`. Append `{field, value: V(after), from, expires?, learned: D, source, assessment: accepted}`, with the proposal's `expires` only when V is its `after` (0.23.0). Set `facts.<field> = V`. **When `before` is a list of contested entries** (0.20.0), each `timeline` entry it names also gets `until: <from>` and `assessment: superseded`, whatever V is: the yes settles the dispute. They stay in the timeline with their source and dates, and a contested entry `before` doesn't name (it rests on excluded content) is not changed. **The user's own value** (an edit or fix V that differs from `after` and cites no passage, cli.md §5.7; eligibility.md §9.5) is a separately attributed correction, as for a value the user gives in the session (capture-and-review §7.7): append `{field, value: after, from, until: <from>, expires?, learned: D, source, assessment: superseded}`, then `{field, value: V, from, learned: D, source: user-correction:<this proposal's id>, assessment: accepted}`; when the proposal rests on excluded evidence, its `after` is excluded text and only the second entry is appended | nothing changes |
| `contradiction` | the note owning the fact | **approve:** keep both claims. Existing accepted entries for `field` become `contested`; append `{field, value: after, from, expires?, learned: D, source, assessment: contested}`; remove `facts.<field>`. **edit:** V is the accepted truth. Only entries for `field` whose assessment is `accepted` or `contested` change: if one or more of them has value V, the latest of those (by `learned`, then position) becomes `accepted`; every other one becomes `superseded` with `until: <from>`. If none has value V, every one of them becomes `superseded` with `until: <from>`, and `{field, value: V, from, learned: D, source, assessment: accepted}` is appended (with the proposal's `expires` when V is its `after`), where `source` is the proposal's own when V is its `after` (the value that source claims: choosing a claim is not a correction), and `user-correction:<this proposal's id>` for any other value, which is the user's, not the source's (0076 §1 as clarified by CC-160; as for a value the user gives in the session, capture-and-review §7.7). Already-superseded entries are left as they are, and so, when `before` is a list (0.20.0), is a contested entry it doesn't name. Set `facts.<field> = V` | nothing changes |
| `add_link` | the note whose lists grow | For each entry of `links` not in `decision.exclude`, in order: append `value` to `target.<field>` if it is not already there (0028). No edit. Excluding every entry applies nothing to the target; the proposal is still `applied` | nothing changes |
| `add_to_note` | the note to extend | Append V(content) to the end of the body, separated by exactly one blank line, followed by a line `Source: <source>`. Add `source` to `sources` if missing. For the user's own V (it differs from `content` and cites no passage, cli.md §5.7) the line is `Source: user-correction:<this proposal's id>` and `sources` is not changed. **With `section: from_the_brain`** (0.16.0, 0100 §3): V's lines go at the end of the target's From the brain section, which is created after the body (one blank line, `<!-- from-the-brain -->`, `## From the brain`, a blank line) when it has none; a line already there is not added again; no `Source:` line is written and `sources` is not changed, since each line cites its note. A V whose lines aren't of the section's form (§4 reference) → `INVALID_RESULT` (cli.md §5.7), proposal unchanged | nothing changes |
| `update_body` | a `reference` note whose `origin` isn't `promoted` (0045, 0049) | Replace the body with V(content). Add `source` to `sources` if missing, except for the user's own V (as `add_to_note`). **On a `whole` Document** (one source, §4 reference; 0.16.0, CC-309), `sources` becomes `[source]` instead, whatever V is: `source` is a later version of its source (cli.md §5.6), so the Document keeps one source, the latest, and the earlier one stays reachable through `replaces` (0077). **Stale** when the target's body hash differs from `before_hash` (§11.1, closed with `closed_reason: stale`) | nothing changes |
| `supersede` | the **newer** note (already written as `draft` by the ingest, 0003) | `target.relations` += `{supersedes: <supersedes>}`; `<supersedes>.relations` += `{superseded_by: target}`; older note `lifecycle: archived`; if both are decisions, older gets `assessment: superseded` and `valid_until: <target.valid_from or target.date>` | the newer note stays, without the relation |
| `merge` | the **duplicate** X to retire, merged into the survivor Y = `merge_into` | Steps, in order: **1. References.** In every note except X, Y, sources, proposals and views (proposals are a record of what was decided about X; views are generated, so `brain views` rebuilds them from their sources, and the duplicate's own Brief and Decision log stay with the archived duplicate, naming it, CC-148), rewrite frontmatter references to X's id into Y's id (then dedupe each list, keeping the first occurrence) and relative links to X's file into links to Y's file. **Persisted pairs are left alone**: a meeting's `decisions`/`questions` entries, a decision's `decided_in`, a question's `raised_in`, and other notes' `supersedes`/`superseded_by` relations keep pointing at X, whose side of those pairs stays in place (X is archived, not deleted). **2. Into Y:** union `aliases` (plus X's `title`), `tags`, `sources`, `projects`; add X's `relations` except `supersedes`/`superseded_by` and any whose target is X or Y (dedupe); append X's `timeline` entries (dedupe exact entries); a `facts` key only X has is copied to Y; for a key both have, Y's value stays and X's `accepted` entries with a different value become `superseded` with `until: <today>`; append X's body under `## Merged from <X title>`. **3. Pair:** X gets `lifecycle: archived` and `relations` += `{superseded_by: Y}`; Y gets `{supersedes: X}`. If X is a decision, it also gets `assessment: superseded` and `valid_until` = Y's `valid_from` or `date` | nothing changes |
| `new_item` | — | Write `note` as a new note with the `brain note new` rules, lifecycle `reviewed`: approving it in the session is the review, so it gets its Notion page (0071; `draft` before 0.9.1). If it has `decided_in` or `raised_in`, add its id to that meeting's `decisions` or `questions`. **A theme's `new_item` approved by a tick** (`fingerprint` `theme:…`, `decided_by: tick`; 0.17.0, a weekly Action, [weekly-review.md](weekly-review.md) §6.1): the note is written `draft` instead, with its own pending `review_notes` (`notes: [<it>]`, `source` the newest input of `evidence`, the same `fingerprint`), which the session asks as any new note (0076 §4); the `new_item` is `applied` | discard |
| `review_notes` | — (the notes, link targets and change targets it lists) | In this order: every entry of `changes` not excluded is applied with its kind's rule above, or dropped when stale (§11.3); every listed note not excluded and still `draft` gets `lifecycle: reviewed`; every entry of `links` not excluded is applied to its `target` as an `add_link` entry (append if not already there). A listed note that is no longer `draft` is left as it is and reported (cli.md §5.7). Excluded items are **deferred** to a new pending `review_notes` (§11.3); an excluded note stays `draft` until that proposal is decided (the session rejects it at once when the user turned the items down, capture-and-review §7.3). `fix` corrects items first (§11.3) | Every listed note still `draft` gets `lifecycle: archived`, with no successor; nothing is deleted. No link or change is applied |
| `notion_change` | — (a Notion row; `target` names its note when it has one) | Nothing in Git: apply records the decision and returns the write (`notion_writes`, cli.md §5.7); the proposal stays `approved` or `edited` until the skill reports the write with `proposal settle`: `applied` when Notion now holds `value_after` (or the fix's value), `closed` with `closed_reason: stale` when Notion held neither `value_before` nor that value. The next `sync` pulls the value into `notion_fields` | closed; nothing is written |
| `set_field` | the project, decision, question, Document, source or (0.19.0) meeting (`area`), or the Area (`domain`) | `target.<field>` = V(`after`); on a source or a whole Document, every other note of its group (the source and each `origin: whole` Document whose `sources` is exactly it, cli.md §5.6) gets `area` = V too (0092). **Stale** when `target.<field>` isn't `before` (both absent counts as equal), or when a decision or question target has `projects`: closed with `closed_reason: stale` | nothing changes |
| `replace_line` | a current note of [weekly-review.md](weekly-review.md) §8.2 (0.15.0) | The one body line equal to `line_before` becomes V(`line_after`). **Stale** when the body hash differs from `before_hash` or `line_before` isn't there exactly once: closed with `closed_reason: stale` (as a `review_notes` change: dropped as stale, §11.3). `sources` is unchanged; the line carries the corrected claim's passages | nothing changes |
| `archive_draft` (0.17.0) | the draft | `lifecycle: archived`, with no successor; nothing is deleted. **Stale** when the target is no longer `draft`, a note now references it or links its file, or a waiting proposal names it: closed with `closed_reason: stale` | nothing changes |
| `fix_structure` (0.17.0) | the note it fixes | By `tidy`: `pair_half` and `repeated_value` set `target.<field>` = V(`after`); `moved_link` replaces the one body line equal to `line_before` with V(`line_after`). **Stale** when `target.<field>` isn't `before`, or, for `moved_link`, when the body hash differs from `before_hash` or `line_before` isn't there exactly once: closed with `closed_reason: stale` | nothing changes |
| `new_task` (0.17.0) | the project | Nothing in Git: apply records the decision and returns the write (`notion_writes`: create a Tasks row with Name = V(`task_title`), its project the project's page, cli.md §5.7), as `notion_change` does; the skill creates it through the MCP and reports it with `proposal settle`: `applied` with the new page, `closed` `stale` when the project is no longer live or has no page. With the Tasks module off, the skill writes an Inbox capture instead (assistant.md §7) and settles it `applied` | closed; nothing is written |
| `split_note` (0.23.0, CC-666) | the old note, which becomes the hub | **Stale**, and closed with `closed_reason: stale` with nothing written, when the old note's file hash isn't `file_hash`, when the decision was recorded on another version of the proposal (its `proposed_hash` isn't the proposal's fingerprint now, §11.6), when an id of `split_into` is in use, or when a new draft can't be written at its `path`. Otherwise, in one operation: the old note's body becomes `hub_body`, every other field of it unchanged; each entry of `split_into` is written at its `path` by the `brain note new` rules with its `id`, `lifecycle: draft`; and every link of the write set must resolve, as `brain note new` checks a batch (cli.md §5.5) | nothing changes |
| `answer` | the question | The question's `answer` = `answer_note` when set, else V(`answer`). **edit:** `answer` = V (your Note, as text); `answer_note` is not used. A tracked question's task is asked to be set Done (capture-and-review §6.4) | nothing changes; the question stays open |
| `notion_correction` (0.16.0, 0101 §4) | the note whose value you edited in Notion | Applied as decision 0027 says, by the corrections table of cli.md §5.7 with `value` = V(`after`): a key fact gets its `timeline` entry with `source: notion-edit`, the old accepted entries `superseded`; text and references are replaced. **fix:** V = the value you gave in the session instead; a key fact's entry then has `source: user-correction:<this proposal's id>` (capture-and-review §7.7). Then the published value S of `property` (`notion_published`; for `Key Facts/<key>`, that key only) = `notion_value`, so the next render publishes the brain's value only where it differs from Notion's. **Stale** when the target's current `field` isn't `before` (both absent counts as equal): closed with `closed_reason: stale`, nothing else written | nothing changes in the brain's value; S of `property` = `notion_value`, so the next publish puts the brain's value back in Notion (cli.md §5.14.4) |
| `tracked_task` (0.16.0, 0101 §6) | the question the task tracks | **fix `{answer}`** (a): the question's `answer` = the sentence you gave, as an `answer` edit; your yes is the one an answer needs (capture-and-review §7.5). **fix `{drop: true}`** (b): the question is dropped: `lifecycle: archived`, `dropped` = D, its `task` kept (cli.md §5.30's effect). Nothing is written to Notion: the task is already finished, in the trash or unreadable. **Stale** when the question is no longer open or its `task` isn't `page`: closed with `closed_reason: stale` | (c), keep it open: on `done` or `dropped` nothing changes, and sync doesn't ask again while the task's `last_edited` is `task_edited` (cli.md §5.14.2); on `gone`, the question's `task` is removed when it is still `page`, so it is open and untracked, and "track it" can give it a new task; on `unreadable` nothing changes, the link kept (the task may still exist), and sync doesn't ask again while the page stays unreadable |
| `orphan` (0.22.0, CC-531, 0142 §9) | `no_page`: the note whose page is gone; `no_note`: none (the note is gone) | **`no_page`, fix `{archive: true}`** (a): the note gets `lifecycle: archived` and keeps its `notion`, so a page restored from the trash is still its own; what the brain would send for the archiving is recorded as sent, so nothing goes to the gone page: `notion_published.Lifecycle` = `Archived` on a type with a Lifecycle, `notion_published.Archived` = `true` on a domain, area, goal, project or org (cli.md §5.14.4). **`no_page`, fix `{publish_again: true}`** (b): the note's `notion`, `notion_published` and `last_synced` are removed, as a trash record removes them (cli.md §5.14.6), so the next `render --changed` makes a new page (a Document only once reviewed or disputed). **Stale** when the note is gone or its `notion` isn't `page`. **`no_note`, fix `{trash: true}`** (a): nothing in Git; the page leaves Notion through the skill, as a `notion_change` does: apply returns the write (`notion_writes`, cli.md §5.7), and the proposal stays `edited` until `proposal settle`. **Stale** when a note with its `brain_id` exists. Nothing else is deleted or created, and nothing is ever done without one of these answers | (c), keep it: nothing changes, in the brain or in Notion, and sync doesn't ask about the same page again (cli.md §5.14.2) |

**Merge caveats.** A still-pending proposal that targets X keeps pointing at the archived X; apply it or reject it. If X is already a superseded decision, merging overwrites its `valid_until` with Y's `valid_from` or `date`.

**Write sets.** Besides the proposal file itself and, from 0.20.0, `_agreed/state.json` (cli.md §5.10.1), applying a proposal writes only: `update_fact`, `contradiction`, `add_to_note`, `update_body`, `replace_line`, `add_link`, `answer`, `set_field`, `notion_correction` (approved, fixed or rejected) → the target (a `set_field` on a source or a whole Document also every other note of its group whose `area` changes, 0092); `tracked_task` → the question, except a (c) on `done`, `dropped` or `unreadable`, which writes only the proposal file; `orphan` → on `no_page` (a) and (b) the note, else only the proposal file; `notion_change` and `new_task` → nothing but the proposal file (its decision, then its status at `proposal settle`); `archive_draft` and `fix_structure` → the target; a theme's `new_item` applied by a tick → the Document and its `review_notes`; `supersede` → the target and the older note; `split_note` → the target and its new drafts; `merge` → X, Y and the notes whose references step 1 rewrites; `new_item` → the new note and its meeting; `review_notes` → every listed note whose lifecycle or fixed fields change, every link and change target that changes, and the deferred proposal when it excludes anything. All writes for one proposal happen in one operation; if any write fails, none are kept.

### 11.3 One row per source, deferral and Fix (normative, 0045)

**Item order and letters.** A `review_notes`'s items are, in this order: its `changes` (as stored: `update_fact`, then `update_body`, then `add_to_note`, then `replace_line`), its `notes`, its `links`. They are lettered `a`, `b`, … `z`, `aa`, `ab`, … in that order when the session lists them; when one question lists several `review_notes` (a source's parts, capture-and-review §7.5), the letters run on across them in the order listed. The skill maps the letters the user answers with ("all except b") back to these entries: `{change: <index>}` (0-based in `changes`), `{note: <id>}`, `{target, field, value}`.

**Deferral.** When an approved or fixed `review_notes` has `exclude`, apply writes **one** new proposal holding every excluded item: `kind: review_notes`, `status: pending`, the same `source`, `deferred_from` = this proposal's id, `correction` = this proposal's when it has one (0.15.0), `subject` = this proposal's when it has one (0.16.0), `notes` = the excluded notes, `links` = the excluded links, `changes` = the excluded changes (each as stored, `before` and `before_hash` included, so a stale one is still caught), all in their original order; `title` = `Deferred from <source title>: <counts>` (cli.md §5.6 counts rule); `why` = this proposal's `why`. The excluded notes stay `draft`. The user decides that proposal like any other, in a later session (capture-and-review §7.5): `exclude` is "later" for those items.

**Turned down at once (0.16.0, 0098).** When an approved or fixed `review_notes` with `items` has `reject`, apply rejects those items in the same operation and defers nothing for them: a rejected note is archived, as a rejected draft is (§11.2), a rejected change or link is not applied, and each is recorded in `item_decisions` as `{item_id, decision: reject, decided_at, decided_by}`. The rest of the proposal is applied as decided. An item may be in only one of `exclude`, `reject` and `fixes`. A grouped link item is decided together (§11), so it is turned down whole: a `reject` that names some of its links and not all of them fails the decision item, `INPUT_INVALID` (cli.md §5.7). On a cleanup `review_notes` an entry is `{item: <it- id>}` (cli.md §5.7). A `review_notes` without `items` (written before 0.8.0) takes no `reject`: the skill excludes the items and rejects the deferred proposal with a second `apply`, as before 0.16.0. On an `add_link`, `exclude` keeps its meaning before 0.5.0: the excluded links are not applied and nothing is deferred.

**Stale changes.** A change of an `update_fact` kind whose target's `facts.<field>` no longer equals its `before`, or of an `update_body` kind whose target's body hash no longer equals its `before_hash`, or of a `replace_line` kind whose target's body hash differs from its `before_hash` or no longer holds `line_before` exactly once, is not applied. Apply records `{change: <index>, reason: stale}` in `dropped` and applies the rest; the proposal is `applied`. A standalone `update_fact`, `contradiction`, `update_body` or `replace_line` is still closed as stale, as §11.1 says.

**Fix.** `decision.action: fix` applies the proposal **corrected** by `fixes` (at least one entry; `note` required: the user's words in the session, capture-and-review §7.6). Each kind takes these entries:

| Kind | `fixes` entries | Effect |
|---|---|---|
| `update_fact`, `contradiction`, `add_to_note`, `update_body`, `answer` | exactly one `{value}` | as `edit` with V = `value` (§11.2) |
| `replace_line` | exactly one `{value}`, one non-empty line | as `edit` with V = `value`: the line becomes `value` (§11.2) |
| `supersede` | exactly one `{value: <id>}` | the older note is `value` instead of `supersedes` (same checks as `proposal new`) |
| `merge` | exactly one `{value: <id>}` | the survivor is `value` instead of `merge_into` |
| `notion_change` | exactly one `{value}`, of `value_after`'s shape | the value written is `value` instead of `value_after` |
| `notion_correction` | exactly one `{value}`, of `after`'s shape | the value applied is `value` instead of `after`, as the user's (§11.2) |
| `tracked_task` | exactly one `{answer: <one sentence>}` or `{drop: true}` | (a) records the answer, (b) drops the question (§11.2) |
| `orphan` | exactly one: `{archive: true}` or `{publish_again: true}` on `no_page`, `{trash: true}` on `no_note` | (a) or (b) of §11.2 |
| `set_field` | exactly one `{value: <id>}` | `after` is `value`, a note of the field's type |
| `new_item` | one or more `{field, value}` | `field` is `title` or a key of `note.frontmatter`; set before the note is written, then validated as `note new` |
| `add_link` | one or more `{link: {field, value}, value}` | that link is applied with the new `value` |
| `review_notes` | one or more of `{change: <index>, value}`, `{note: <id>, field, value}`, `{link: {target, field, value}, value}` | a change is applied with `after` (`update_fact`), `content` (`update_body`, `add_to_note`) or `line_after` (`replace_line`, one line) = `value`; a listed note gets `field` = `value` before it is reviewed, where `field` is one a correction may set (cli.md §5.7) or `projects` (a list of `prj-` ids); a link is applied with the new `value` |
| cleanup `review_notes` (cli.md §5.7) | one or more `{item: <it- id>, value}` | a `remove` writes `value` as the note's text; an `independence` is `Keep` or `Remove` |

A fixed item can't also be excluded. A `fixes` entry that names no item of the proposal → `FIX_UNKNOWN`; a value of the wrong shape → `INVALID_RESULT` (cli.md §5.7). Both leave the proposal unchanged.

### 11.4 Reflection fingerprints (normative, 0052, 0076)

Every proposal brain-reflect writes carries a `fingerprint` and its `evidence` (cli.md §6.2): a yes (approved in chat, then applied), a "later" (pending, asked again in a later session, capture-and-review §7.5) and a skip (rejected in chat, then closed). The fingerprint names the **finding**, not the proposal: a finding answered twice has two proposals with one fingerprint, and the latest answer is the one that counts.

| Finding | `fingerprint` | Proposal kind | Parts |
|---|---|---|---|
| Contradiction | `contradiction:<target>:<field>` | `contradiction` | the proposal's `target` and `field` |
| Stale fact | `stale:<target>:<field>` | `update_fact` | the proposal's `target` and `field` |
| Duplicate | `merge:<id>+<id>` | `merge` | `target` and `merge_into`, sorted by code point, so the pair has one fingerprint whichever note survives |
| Promotion | `promotion:<target>:<source>` | `add_to_note` | the proposal's `target`, and its `source`: the meeting or source the rule was said in |
| Clean-up item (0.17.0) | `tidy:<tidy>:<subject>`: `tidy:pair_half:<target>:<field>`, `tidy:moved_link:<target>:<sha256 of line_before, first 8 hex>`, `tidy:repeated_value:<target>:<field>`, `tidy:stale_draft:<target>`; an exact duplicate takes the Duplicate row's `merge:<id>+<id>` | `fix_structure`, `archive_draft`, `merge` | as its kind's row ([weekly-review.md](weekly-review.md) §15.2) |
| Theme | `theme:<term>` | `review_notes` for a yes or a "later" (its one note: the draft learned Document, §4 reference); `new_item` for a skip (the Document that would have been drafted, never written) | the term's tokens (cli.md §5.32) joined by `-`: `theme:pricing-tiers` |

- **`evidence`** lists the inputs of the cluster the finding came from: every id of its `evidence` in `reflect --candidates` (cli.md §5.32), not only the ones the report showed; sorted, unique; `[]` for a duplicate and for a contradiction between two notes (`shared_ground`), which rest on notes, not inputs.
- **`source`** is what the finding rests on: the input whose words the proposal's `why` quotes (a stale fact, a contradiction or a promotion from an `overtaken` cluster); the other member, a note id, for a contradiction from a `shared_ground` cluster; the newest input of `evidence` (by date, then id) for a theme (0076 §4); `agent:brain-reflect/<session>` for a duplicate, which rests on names (the session's start, compact: `20261108T100000Z`).
- **Lint** (`proposal-fingerprint`, cli.md §5.10) checks that the fingerprint matches its proposal: the kind (also in the JSON Schema), `target` and `field`; a merge's two ids are `target` and `merge_into`, different and sorted; a promotion's source is `source`; a theme's `review_notes` lists exactly one note, a `reference` with `origin: learned`; a theme's `new_item` holds such a Document; every `evidence` id exists.

**What a fingerprint holds back.** `reflect --candidates` (cli.md §5.32) leaves out, or marks, a finding whose fingerprint is **held**:
1. **Waiting:** a proposal with the fingerprint is `pending`, `approved` or `edited` (a question not yet answered, or a decision not yet applied).
2. **Skipped:** otherwise, the latest of its proposals that has a `decision` (by `decision.decided_at`, then `id`) is a reject (`rejected` or `closed`), whether the user said "skip" during reflection or rejected it in a later session (or, before 0.16.0, on its Review row). A skip lasts as long as its reason (0076 §3):
   - **a duplicate** (`merge`) stays skipped: two notes the user said are different stay different;
   - **a clean-up item** (0.17.0) stays skipped, and a proposal `closed` `undone` counts as its reject: the clean-up never applies or offers it again while the fingerprint is the same ([weekly-review.md](weekly-review.md) §15.2);
   - **a contradiction, stale fact or promotion** is released when an input that is not in the skip's `evidence`, and whose `created` is on or after the date of its `decided_at`, names the target (cli.md §5.32, "names"). The skill proposes it again only when that input bears on the field (for a promotion, the rule); otherwise it treats the finding as still skipped and writes nothing;
   - **a theme** is released when an input not in its `evidence`, created on or after the skip's date, holds the term in its text (cli.md §5.32): the term's source count has grown.

An applied proposal, or one closed as stale, holds nothing: the change is made, or its target moved on, and the signals see the note as it is now. A finding the user didn't answer leaves no proposal and can come back in the next run.

### 11.5 Passages and legacy proposals (normative, 0077 §3, eligibility.md §9)

**Where the passages are.** A proposal of any kind but `review_notes` and `notion_change` names its passages in `passages`. A `review_notes` names them per item, in `items[].passages`: a change's and a link's come from the `proposal new` item folded into it, a note's from the input's `note_passages` (cli.md §5.6). A cleanup proposal's items (`remove`, `restore`, `independence`) carry none: they are the exclusion's own repair, not a change resting on evidence.

**Legacy.** A proposal is legacy when it was written before the field: a proposal without `passages`, and an item of a `review_notes` whose `items` entry has no `passages` (or a `review_notes` without `items`, whose every change, note and link is a legacy item). Nothing marks it otherwise, and nothing is rewritten to add the field: a legacy proposal stays as it was written.

**How support is judged** (cli.md §5.7, "Excluded evidence"; eligibility.md §9.2, §9.3). Only while the brain has a suppression record; with none, every passage is live. An item is withheld, never applied whole or in part, when:
- **it names passages:** any of them is not live (a passage reference by capture-and-review §5.1; a whole input when that input has no suppression record; an entry that names no input is live), or a passage reference in its text is not live. The passages decide, whatever version its `source` is: a proposal written against a version that a later exclusion replaced still applies when every passage it names is live;
- **it is legacy:** the input of its `source`, read as a whole-source entry, has a suppression record (active or reconciled), or a passage reference in its text is not live, or its `source` is an older version or a full copy of a changed input. A legacy item whose input has no suppression record and whose text cites only live passages has adequate support and applies normally (the user's reading of 0077 §3, 2026-11-10);
- **it is a note of a `review_notes`:** also when the draft is restricted in any part (capture-and-review §5.1). A legacy note (no `passages` on its item, or a row without `items`) is judged by its draft alone, by retrieval's rule: a restricted line, or uncited text resting on the suppressed input, makes the draft restricted and the note withheld; a draft whose own claims are all live stays reviewable (its summary, which retrieval drops for any note on a suppressed input, is not a claim), whatever the row's `source` (the user's choice of 2026-11-11, reading eligibility.md §9.3 for note items). A legacy change or link has no claims of its own and keeps the legacy rule above.

A withheld standalone proposal is closed with `closed_reason: stale` (§11.1). A withheld item of a `review_notes` with `items` is recorded in `item_decisions` (`reason: source_excluded`); one of a `review_notes` without `items` in `dropped` (`reason: source_excluded`). A withheld draft is archived. The next ingest of the input's current version may propose the change again with passages (eligibility.md §9.3).

### 11.6 The record of a decision (normative, 0.20.0, [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.8)

Every decided proposal keeps the record of its decision in its own file, applied or declined. It is four keys of `decision`; only the last is new:

| Key | What it records |
|---|---|
| `action` | the decision |
| `decided_at` | the time, as the caller gave it |
| `decided_by` | the route, as the caller gave it |
| `proposed_hash` | the proposal's fingerprint: what was decided on |

- **It records what the caller said. It is no proof that a person answered:** an agent that passes `decided_by: chat` is recorded as `chat`. Proof would need a confirmation channel the product doesn't have.
- **The fingerprint** is `sha256:<64 hex>` of the proposal's frontmatter as it is in the file when the decision is written, as JSON (keys sorted, no spaces, UTF-8), without the keys that change after a proposal is written: `updated`, `status`, `decision`, `closed_reason`, `undone_at`, `dropped`, `item_decisions`, `revisions`, `weekly`, `notion`, `notion_published`, `last_synced`. It is not the reflection `fingerprint` of §11.4, which names a finding. It covers the proposal's file, not the drafts a `review_notes` lists.
- **Written by the program, never given:** every command that writes a `decision` (`apply`, with `--record-only` too, `cleanup apply`, `cleanup ticks`) writes it in the same operation; one in the input is `INPUT_INVALID`. When a later decision replaces one not applied yet (cli.md §5.7), the record is the later one's. Nothing else changes it afterwards: applying, settling, an undo and an upgrade leave it as it is. It isn't compared when a decision is given again.
- **One record per proposal:** a `review_notes`'s `item_decisions` are written with its decision and get no fingerprint of their own. The `proposed_hash` an entry from before 0.16.0 may have (§11.2; 64 hex, no `sha256:`) is another thing, the hash of that item's proposed text on its Review page: it is history, and nothing reads it as this record. A proposal closed `withdrawn` was decided by nobody and has no record. One closed `stale` keeps its record: it was decided, and not applied.
- **Decided before 0.20.0:** a `decision` without `proposed_hash` is valid and stays as it is, also when it is applied later. No upgrade fills it in: a hash made today would say what the file holds today, not what was decided.
- The record adds no text: the new key is a hash.

## 12. `brain.json` · see [schemas/brain.schema.json](schemas/brain.schema.json)

```json
{
  "schema_version": 1,
  "owner": { "name": "Alex", "person": "per-3h8w2n6c" },
  "budgets": { "ingest_max_notes": 8, "pull_max_items": 20 },
  "settings": { "publish": "ask", "push": "auto", "unattended": { "max_inputs": 10 }, "markitdown": "on", "gh": "on",
                "schedule": { "runner": "system", "agent": "claude", "model": "claude-sonnet-5-5",
                              "catch_up": { "at": ["07:30"] }, "weekly_review": { "at": ["08:00"], "days": ["mon"] } },
                "cleanup": { "auto": "on" },
                "style": { "preset": "simple", "length": "normal" } },
  "modules": { "domains": false, "orgs": true, "documents": true, "reports": true, "tasks": true, "planning": true, "factories": true },
  "repos": [
    { "name": "acme-api", "path": "~/code/acme-api", "area": "area-2m7c4h8n",
      "patterns": ["decisions/**", "docs/vision.md", "CHANGELOG.md"], "commit": "" },
    { "name": "acme-web", "path": "~/code/acme-web", "area": "area-2m7c4h8n", "projects": ["prj-9x4t1b7e", "prj-4k2r8m6t"],
      "patterns": ["docs/**"], "never_read": [".env*"], "commit": "", "kit": { "sha256": "sha256:<64 hex>" } }
  ],
  "factories": [
    { "id": "fac-7k2m9q4x", "name": "acme-api", "repo": "acme-api" },
    { "id": "fac-3n8w5t2c", "name": "Workshop kit", "path": "~/work/workshop-kit", "area": "area-2m7c4h8n",
      "projects": [], "plan": ["PLAN.md"] }
  ],
  "databases": [
    { "name": "clients", "title": "Clients", "app": "notion", "id": "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3", "area": "area-2m7c4h8n",
      "purpose": "Our clients: stage and owner", "write": "no", "state": "reference", "offered": "2026-12-07",
      "map": { "title": { "name": "Name", "id": "title" }, "status": { "name": "Stage", "id": "Xq%3Fv" } } }
  ],
  "notion": {
    "template_version": "0024",
    "databases": { "domains": "", "areas": "", "goals": "", "key_results": "", "projects": "", "meetings": "",
                   "people": "", "orgs": "", "inbox": "", "documents": "", "factories": "" },
    "tasks": {
      "database": "",
      "properties": { "title": "Name", "status": "Status", "due": "Due", "project": "Project",
                      "area": "Area", "owner": "People", "meeting": "Meeting", "meeting_url": "", "source": "Source",
                      "brain_id": "Brain ID", "kind": "Kind", "document_asked": "Document asked",
                      "factory": "Factory" },
      "new_task_status": "To Do",
      "status_type": "status",
      "owner_type": "relation"
    }
  }
}
```

**Owner** (0037): `name` is how the brain addresses you; `person` (optional) is your person note, whose `aliases` hold every name and work email you appear under.

**Settings** (0037, 0038), read by the skills; the CLI only validates them:
- `publish`: `ask` (default) asks before each publish to Notion; `auto` publishes after each run without asking.
- `push`: `auto` (default) pushes the brain to its backup (`origin`) after a run's commits, from its working branch (0086 §1, cli.md §5.2); `remind` leaves it to you, and the report says how many commits are not backed up. The user reads it as "Back up after each run: on / remind me" (`auto` is on), and a failed push as "Not backed up: <reason>." ([setup.md](setup.md) §7, §15); the key and its values keep their names (0086 §4).
- `unattended.max_inputs` (0051): how many inputs one unattended run takes in, oldest first; an integer of at least 1, default 10. The rest waits for the next run (cli.md §6.1). `unattended` absent, or `max_inputs` absent from it, means 10.
- `unattended.max_usd` (0.23.0, CC-600): the scheduled catch-up's hard ceiling with Claude Code, `claude -p --max-budget-usd`, a number above 0; absent, a catch-up has no ceiling. Written by `brain schedule install catch-up --max-budget-usd` (cli.md §5.21).
- `weekly` (0075, 0093; 0.15.0): `{ minutes, max_judged, max_usd, schedule }`, the weekly review's budgets and whether the user chose its schedule ([weekly-review.md](weekly-review.md) §10 to §12). The defaults are set from the trials (weekly-review.md §12); absent keys take them. From 0.17.0 the weekly review's slot is `schedule.weekly_review` (below), and `weekly.schedule` is written no more: a brain that has it keeps it, and it is read only while `schedule` is not an object.
- `cleanup` (0.17.0, decision [0110](../decisions/0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) §3): `{ auto }`, `on` (default) or `off`. With `on`, the weekly run applies the mechanical clean-up items alone, each in its own commit with its undo ([weekly-review.md](weekly-review.md) §15, cli.md §5.38); with `off`, the same items are offered in the row's Clean-up as doubtful items and nothing is applied alone. `cleanup` absent, or `auto` absent from it, means `on`. Nothing asks it: the user turns it off in chat ("don't clean up on your own"), which writes it with `brain config set`.
- `recall` (0074): `off` (default) or `opening`. With `opening`, `brain link` adds the recall paragraph to a linked repo's instruction block, so its agents load the opening context (cli.md §5.12, [memory.md](memory.md) §7). Setup asks once; absent means `off`.
- `markitdown`, `gh` (0078, from 0.14.0; [setup.md](setup.md) §7): settings of the guided setup, each `on` or `off`; absent means `off`. `markitdown` was optional until 0.15.2 and is now required for early access (0097 §5): setup always writes it `on`, and a brain with `off` or no key, set up before, converts files as it did (the ingest still uses MarkItDown whenever it is installed).
- `schedule` (0078 as a choice, from 0.14.0; an object from 0.17.0, decision [0110](../decisions/0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) §7 to §9): **the schedule itself, kept in the brain**, so installing it again, or on another computer, gives the same times (cli.md §5.21). Setup asks it ([setup.md](setup.md) §7 item 12). An object with these keys, and no others:
  - `runner`: `system`, the only runner in 0.17.0 (the computer's own scheduler: launchd on macOS, Task Scheduler on Windows, a cron line elsewhere); absent means `system`. The apps' own schedules (the Claude Desktop and Codex apps) and Hermes are later runners (0110 §10) and are not values yet.
  - `agent`: `claude` (Claude Code, `claude -p`) or `codex` (Codex, `codex exec`): the agent the brain is set up with, which runs every job. Required.
  - `model`: the model the runs pin (0051), a full id of that agent's models, never a name that moves: for `claude`, an id starting `claude-` (`claude-sonnet-5-5`), never `sonnet`; for `codex`, the model name as Codex lists it, given explicitly (cli.md §5.21). Required.
  - `catch_up`: the daily catch-up's slot, or `off`. Its default when asked is **07:30 every day** (0110 §8).
  - `weekly_review`: the weekly review's slot, or `off`. Its default when asked is **Monday 08:00** (0075 §6).
  - `pauses` (0.20.0, decision [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §7, #550 contract default 31): a list of `{ since, until }`, oldest first, UTC timestamps, the last one's `until` `null` while paused with no end. Every scheduled run checks it first: a slot from a pause's `since` to its `until` is never due, never run and never caught up (cli.md §5.21.1, §5.21.3, §5.21.7). A list, so an earlier pause still holds after a later one; a pause that ended more than 7 days ago is dropped at each write. Kept in the brain, so every computer with the brain's entry obeys it once it has the commit. Written by `brain schedule pause` and `resume`; absent means never paused.
  - `token` (0.20.0, decision [0137](../decisions/0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) §1): the name `claude-token`, present when scheduled Claude Code runs sign in with a token kept in each computer's secure store (cli.md §5.21.8). Only the name is kept here, never the token (0123 §3). Written by `brain schedule token set` and removed by `token remove`.

  A **slot** is `{ at, days, model }`: `at` one or more local times, `HH:MM` 24-hour, sorted, without repeats; `days` (optional) `mon` … `sun`, in that order, without repeats, absent meaning every day; `model` (optional, 0.23.0, CC-600) this job's own model, a full id of the agent's models as `model` above, absent meaning the job runs with the schedule's `model` (cli.md §5.21.13). A job absent from the object, or `off`, has no entry. Written by `brain schedule install` and `remove` (cli.md §5.21), never by hand.

  **The value a brain has from 0.14.0 to 0.16.x** (0110 §7: "read as before") is the string `on` or `off`, still valid:
  - `off`: the user declined a scheduled catch-up. Setup never asks again (setup.md §7), and `brain schedule install` with no job installs nothing (`SCHEDULE_NOT_SET`, cli.md §5.21). Asked in chat later ("schedule my brain"), the skill asks the two slots and writes the object.
  - `on`: the user chose a scheduled catch-up, installed on that computer by `brain schedule install` before 0.17.0, whose times are in its entry and not in the brain. The entries keep running as they are (an entry from before 0.17.0 runs `claude -p` directly, cli.md §5.21). `brain status` reports the schedule as not recorded (`schedule.recorded: false`, cli.md §5.2), and the next `brain schedule install <job> --at …` writes the object: `agent` `claude` (the only agent before 0.17.0), the `model` it is given, that job's slot, and the other job's slot read from this computer's entry for it, or `off` when it has none.
  - absent: as `off` for setup's question, which is asked (setup.md §7).

  From `off` or absent, `brain schedule install <job>` writes the object as from `on`: `agent` as given (`claude` when not), the `model` it is given, that job's slot, and the other job's slot read from this computer's entry for it, or `off` (cli.md §5.21).

  `brain upgrade` doesn't change the value. A brain's `weekly.schedule` is read the same way for the weekly job while `schedule` is a string.
- `gh` (0086 §3): whether skills may use the GitHub CLI (the backup, its privacy check, the setup report and "fix my backup"). For early access `gh` is required, so setup always records `on` (setup.md §6.1, §7). `off` stays a valid value, for a brain set up before 0.14.0 and for 1.0, when `gh` becomes optional again; the CLI only validates it.
- `switches` (0.20.0, decision [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §3; cli.md §5.44): **what reaches outside the computer, each off until the user switches it on.** An object mapping a switch's name to `on` or `off`; a name absent means `off`, so every brain made before 0.20.0, and every new one, starts with everything off. The names are a closed list: `teams` and `calendar` (0.21.0, 0151); `gmail`, `drive` and `slack`, the connected sources of 0.20.0 (decision [0125](../decisions/0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) Q2: Google Drive covers the sheets in a tagged folder); `database:<name>`, one per connected database, `<name>` being its mapping's name (CC-451); and `claude-desktop`, the local MCP server, whose answers go to an app that sends them to its model (0123 §4). Kept in the brain, so every computer with the brain obeys it once it has the commit (as `schedule.pauses`, #550 contract default 31). Written only by `brain switch on` and `off`, and `brain config set` and `unset` refuse a change to it (cli.md §5.3); the skill commits it.
- `status_line` (0.20.0, decision [0112](../decisions/0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §6; cli.md §5.42): `{ show, replaced }`. `show` is `on` or `off`; absent, or `show` absent, means `off` (opt-in, [setup.md](setup.md) §7 item 14). `replaced` is the `statusLine` value the brain's `.claude/settings.json` held before `brain status-line on --agent claude` wrote its own (any JSON value, `null` when there was none), kept so `off` can put it back; absent when nothing was replaced. Written only by `brain status-line on` and `off`.
- `sign_in_rules` (0.21.0, decision [0153](../decisions/0153-sign-in-files-denied-in-the-brain-and-a-scheduled-claude-code-run-limited-on-its-command.md) §1; cli.md §5.15 step 4a): the deny rules `brain init` and `brain upgrade` have given the brain's `.claude/settings.json`, each as its text there (`Read(~/.ssh/**)`). It is a record of what was given, not the rules in force, which are the file's: a rule listed here and gone from the file was removed by the user, and upgrade never puts it back. Absent in a brain made before 0.21.0 until its first upgrade. Written only by `brain init` and `brain upgrade`.
- `style` (0081, from 0.14.0): how the agent talks to the user, in its own words. An object with up to four keys, each optional, and no others:
  - `preset`: `standard` or `simple`; absent means `standard`.
  - `explain`: `expert`, `some` or `plain`; how much the agent explains.
  - `length`: `short`, `normal` or `full`; how long its answers are.
  - `directness`: `answer-first` or `context-first`; what comes first.

  A dial that is set overrides the preset's value for that dial; a dial that isn't takes the preset's value. **`standard`** is `some`, `normal`, `context-first`: the agent's ordinary behaviour, so these three levels add no instruction. **`simple`** is `plain`, `short`, `answer-first`. `style` absent, or `{}`, is Standard. The CLI writes the style into the brain's `AGENTS.md` and into linked folders' blocks (cli.md §5.3.1); skills read it only through those. Setup offers it, and the user changes it in chat ([setup.md](setup.md) §7). The JSON schema gains it with CC-210.

**Language** (0.24.0, decision [0181](../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §8): `settings.language` is the language you are spoken to in, and `notion.language` the language your Notion space was made in; each is `en` or `es`, and absent means English. An English brain has neither. Who writes them, when `notion.language` is refused, and what each changes: [language.md](language.md) §1. The language of your notes is the `Language:` line in `AGENTS.md`, not a setting.

**Who can edit the space** (0.24.0, decision [0181](../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §5, §9): `notion.shared` is your answer to "Can anyone else edit your Notion space?", `true` or `false`. Absent means you never said, and counts as shared: only `false` lets a tick on a fact be applied without your session (weekly-review.md §15.4). The program never guesses it from Notion. Written with `brain config set`, by brain-connect-notion or a session, after your answer; changed any time.

**Acknowledged** (0.20.0, decision 0112 §4; cli.md §5.2, §5.41): the top-level `acknowledged` object, absent until the first acknowledgement, maps a warning key of `brain status`'s `attention` (cli.md §5.2's closed list, never a key marked **never**) to `{ fingerprint, at }`: the warning's fingerprint (`sha256:` and 64 hex digits) and when the user acknowledged it. The warning stays quiet while its fingerprint is the same, and speaks again when it changes; an entry never expires (#550 contract default 5). Kept in the brain, so it follows it to another computer (0112 §4's default); a key about one computer hashes that computer's host name into its fingerprint. Written only by `brain ack`, which also drops the entries whose key is no current warning.

**Secret scan** (0.20.0, decision [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §3; cli.md §5.45): the top-level `secret_scan` object, absent until the first allowance, holds `allowed`: the findings of the brain's secret scan the user said are not keys, each `{ fingerprint, reason, at }`: the finding's fingerprint (`sha256:` and 64 hex digits, never the value), the user's reason in their own words (at most 200 characters) and when it was allowed. A finding whose fingerprint is listed passes the scan. An entry never expires; since the fingerprint covers the file's path, the same text in another file is a new finding. Written only by `brain secrets allow`; the skill commits it.

**Modules** (0048): the optional parts of the space. Core (Inbox, Meetings, Projects, Areas, People) is always on and has no key. Review was core until 0.16.0, when the migration archived it (decision 0096, capture-and-review §7.9). **Knowledge** (`knowledge`: the Decisions and Questions databases, and Concepts until 0.9.1) is retired in 0.16.0 (0099 §1): decisions and questions are always extracted and never published as rows (§4). A `modules.knowledge` key, whatever its value, is accepted and never read, and `brain upgrade` removes it (cli.md §5.15 step 5); `brain modules` no longer lists it.

| Key | Default | New brain (0.14.0) | Databases (`notion.databases` keys) and what else it covers |
|---|---|---|---|
| `domains` | `false` | `false`; seeding turns it on (below) | `domains` |
| `orgs` | `true` | `true` | `orgs` |
| `documents` | `false` | `true` | `documents` (0049) |
| `reports` | `false` | `true` | `documents`, shared with the Documents module: a report is a Documents row (0071); Ask rows on the Inbox (0043, 0045). **Needs `documents` on:** Reports counts as off while Documents is off; `brain modules` turns Documents on with Reports and Reports off with Documents (cli.md §5.20), and `brain upgrade` turns Documents on in a brain that has Reports on (cli.md §5.15) |
| `tasks` | `false` | `true` | `notion.tasks` |
| `planning` | `false` | `false` | `goals`, `key_results` |
| `factories` (0.18.0, 0113 §1) | `false` | absent | `factories`, and Tasks · Factory. **Absent also means "never asked":** the first link, or the first folder connected, offers it once: a yes writes `true`, and linking or connecting without it writes `false`. Refusing the link itself writes nothing, and the next one offers it (linked-repos.md §1.2, connected-workflows.md §3.5, cli.md §5.20). `brain upgrade` and the brain template don't write it, and setup doesn't ask it |

- **`modules` absent:** every module except Domains and Factories is on; those two are off. That is every brain made before 0.6.0; `brain upgrade` writes the block with every key `true` except Domains (cli.md §5.15). **A key absent from a present block** takes its default. **A new brain** (0078 §4, from 0.14.0) gets the block from `templates/brain/brain.json` with the "New brain" column: Orgs, Documents, Reports and Tasks on, Planning and Domains off (Knowledge too, until 0.16.0); setup's seeding turns Domains on when the user's work has two or more contexts ([setup.md](setup.md) §8). The Default column is unchanged, so a brain made before 0.14.0 keeps its modules.
- **A module off** means the CLI neither reads nor writes Notion for it: `sync plan` ignores its databases' rows, `sync render` publishes none of its notes and leaves out the relations to them, `sync tasks` refuses with `MODULE_OFF`, and reports are not published (cli.md §5.14, §5.20). It is off even when its database ids are set. **Nothing is deleted:** the notes stay in Git and are still indexed, linted and listed; Notion keeps its databases and rows. Turning it on again publishes what changed meanwhile.
- **The Domains database is in every Notion space** (0065), with the module on or off; `notion.databases.domains` is set whenever it exists. Like any module, Domains off means the brain neither reads nor writes it.
- **A module on with an empty database id** behaves as today: its notes are skipped with `DATABASE_NOT_CONFIGURED`.
- Written by `brain modules` (cli.md §5.20) and `brain config`.

**Repos** (0042): the linked repos the brain reads, never writes. Each has a unique `name` (lowercase kebab-case), a `path` (absolute for the platform, `/…` or on Windows `C:\…`, or starting with `~/`; the machine's own clone), the `area` its knowledge belongs to (an existing `area-` id), `patterns` (non-empty list of Git glob pathspecs, relative to the repo root, e.g. `decisions/**`), and `commit`, the last commit ingested (40 hex, or `""` before the first ingest). Written by `brain repo add` and `brain repo record` (cli.md §5.16), and `path` also by `brain repo refresh --path` (§5.29); `repos` absent means none. Three optional keys come from a link kit (0066, [linked-repos.md](linked-repos.md) §5): `never_read` (Git glob pathspecs never read, even when a pattern matches; absent means none), `project` (a `prj-` id the repo is placed under) and `kit` (`{ "sha256": "sha256:<64 hex>" }`, the kit last applied). With `kit`, `area`, `patterns`, `never_read` and `project` are copies of the kit, written only by `repo add --kit` and `repo refresh`; removed by `repo unlink` (cli.md §5.29).

From 0.18.0 a kit's Projects are copied to **`projects`**, a list of `prj-` ids without repeats (0113 §2). `project` is the key written until 0.17.0, still valid and read as a list of one; an entry holds one of the two (the JSON schema), and `repo refresh` replaces the old one (linked-repos.md §5).

**Factories** (0.18.0, decision [0113](../decisions/0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) §1; [linked-repos.md](linked-repos.md) §1.1): the working folders where agents build, one entry per folder, each a row of Notion's Factories database. `factories` absent means none, so every `brain.json` from 0.17.0 is valid as it is. Entries are in the order they were made and are never deleted. Written by `brain factory` (cli.md §5.39), `repo add` and `repo unlink` (§5.16, §5.29), `brain modules on factories` (§5.20), `workflow set` (connected-workflows.md §12) and, for the row's `notion` and `last_synced`, `sync record` (§5.14.6); never by hand.

| Key | Req | Value |
|---|---|---|
| `id` | ✔ | `fac-` and 8 characters of the 0017 alphabet, permanent, unique among the entries |
| `name` | ✔ | The row's Name: the `repos` name for a linked repo, else the folder's own name or what the user calls it. Not empty, unique ignoring case |
| `repo` | one of the two | The name of the `repos` entry. Its path, Area and Projects are read from there, and never repeated here while it is linked |
| `path` | one of the two | A folder that is not a linked repo: the same forms as `repos` `path`, unique by real path, never the brain's |
| `area` | with `path` | Its `area-` id. Also on an archived `repo` entry, copied from the link when it was removed |
| `projects` | — | `prj-` ids without repeats, as `area`; absent means none |
| `plan` | — | With `path` only: the plan files, relative to the folder, without repeats, in the order the user named them (connected-workflows.md §3.5). A repo's are in its kit (linked-repos.md §2.2) |
| `archived` | — | `true` once unlinked or ended (linked-repos.md §9, connected-workflows.md §3.5); removed when it is linked or connected again |
| `notion` | — | The row's page id, as a note's |
| `last_synced`, `published` | — | As on a note (§3.1, §7): when the row was last sent, and the values sent |
| `overview` | — | What Git keeps of the last overview written (connected-workflows.md §9.1), and no text of it: `{ as_of, by, sha256, folder, tasks }`, all required. `as_of` a UTC timestamp; `by` `session` or `catch-up`; the other three `sha256:<64 hex>` |

**What a 0.17.0 entry becomes when the module is turned on:** its `repos` entry is not changed, and `factories` gains `{ id, name, repo }` for it (linked-repos.md §1.1). Its Area and its one `project`, if any, are the row's Area and Projects.

**Checks** (`brain lint`, `BRAIN_CONFIG_INVALID` where a command reads them): `id`, `name`, `repo` and `path` unique as above; an unarchived `repo` names a `repos` entry; `area` and `projects` exist; a non-ended workflow's `destination.factory` names an entry.

**Budgets:** `ingest_max_notes` (1 to 20, default 8), the notes one ingest loads for context; `pull_max_items` (0.20.0, capture-and-review §14.4, §14.6; 1 to 200, default 20), the items one pull of a connected app or database takes in, in batches by Area, none started with less than a quarter of it left. Absent keys take their defaults.

**Databases you keep** (0.20.0, decisions [0134](../decisions/0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) §1 and §7, [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2; capture-and-review §14.9): `databases`, the registry of every database you keep, connected or not, each a database of yours in Notion or a Google Sheet, never one of the product's. It is never a copy of the database: what lasts from one becomes a capture. `databases` absent means none, so every `brain.json` before 0.20.0 is valid as it is. Entries are in the order they were registered and are never deleted; an ignored one stays as `ignored`. `brain index` writes a line in "Your structure" for each entry that has an `id` and is not `ignored` (cli.md §5.8.1). Written only by `brain database` (cli.md §5.47) and, for `check`, `pull record` (§5.46.3); never by hand.

| Key | Req | Value |
|---|---|---|
| `name` | ✔ | Its name in the brain: lowercase letters, digits and `-`, unique; the switch is `database:<name>` (cli.md §5.44) |
| `title` | ✔ | The database's title as you see it, not empty |
| `app` | ✔ | `notion` or `sheets` (a Google Sheet; Excel waits for 0.21.0, 0125 §2) |
| `id` | — | `notion`: the database's id (as a Notion id). `sheets`: the spreadsheet's id. Absent only while the agent is about to create it (`database add` before the database exists; a `notion` entry only); then the entry is `known` |
| `sheet` | with `sheets` | The tab's name |
| `area` | one of the two, but for `ignored` | The `area-` id it belongs to: its parent page in Notion when the brain made it |
| `project` | one of the two, but for `ignored` | A `prj-` id instead of an Area, for a database of one project |
| `purpose` | ✔ but for `ignored` | What it is for, in your words, 1 to 200 characters |
| `write` | ✔ but for `ignored` | `no` (the default the agent proposes) or `yes`: whether the brain may write to its rows, each change only after your yes in a session (capture-and-review §14.9.6) |
| `state` | ✔ | `known` (listed, never read), `source` (marked rows come in as captures), `reference` (read live when asked, nothing kept) or `ignored` (never listed, offered or flagged) |
| `offered` | — | The date the agent made the one offer to connect it (0134 §3); with it, the agent never offers again |
| `map` | ✔ with `source` or `reference`, refused otherwise | Roles to properties: each of `title` (required), `status`, `due`, `project`, `area`, `owner` (0018's) and `tag` (required with `source`) is `{ "name", "id" }` for `notion` (the property's name and its id in the data source's schema, which a read passes as `filter_properties`) or `{ "name" }` for `sheets` (the column's header). Two roles never name one property |
| `never` | — | With `source`: what never to take, as a source rule's `never` (above) |
| `check` | — | With `source`: the tag check, as a source rule's `check` (above) |

An entry other than `ignored` that lacks its Area or Project, its purpose or its write setting fails the schema (0134 §7: `brain lint`'s `brain-config`, and `BRAIN_CONFIG_INVALID` where a command reads it). **Checks** (`brain lint`'s `database-registry`): `name` and (`app`, `id`, `sheet`) unique; `area` and `project` exist; a `database:<name>` switch names an entry in `source` or `reference` (a warning otherwise).

**The binding of your space's properties** (0.22.0, CC-648): `notion.properties`, optional, maps a database's key, then a property's key in [notion/manifest.json](../notion/manifest.json), to that property's id in your space: `{ "projects": { "key_facts": "<the property's id>" } }`. A field you renamed or translated in Notion is then still found by its id, with its key and owner ([cli.md](cli.md) §5.56.5). `brain notion check` gives it, and the agent saves it with `brain config set`. The manifest never holds an id. A version before 0.22.0 refuses a `brain.json` that has it: going back, it is removed first ([skills-delivery.md](skills-delivery.md) §8.1).

**Your Notion token's name** (0.22.0, decision [0169](../decisions/0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md)): `notion.token` is the constant `"notion-token"`, the name of the token the brain's program uses for its own Notion reads and property writes, kept in each computer's secure store (cli.md §3.10, §5.57). Never the token itself. Written by `brain notion token set` and removed by `brain notion token remove`; absent means today's path, through the agent's own connection. A version before 0.22.0 refuses a `brain.json` that has it: going back, `brain notion token remove` runs first on each computer that saved one (skills-delivery.md §8.1).

**Template version** (0078, from 0.14.0): `notion.template_version` is the four-digit number of the last Notion migration the user's space includes, as a string (`"0024"`), from the Template version line in the Notion template's System callout, on its top page (decision 0085); absent means unknown, never guessed. `brain upgrade` names the migrations with a higher number (cli.md §5.15, [setup.md](setup.md) §9). The JSON schema gains it, and the `markitdown`, `gh` and `schedule` settings above, with CC-190; `schedule`'s object and `cleanup` with CC-368 (0.17.0).

**Databases:** `inbox` is the database formerly called Capture Inbox; a `brain.json` that still has `capture_inbox` is read as `inbox` when `inbox` is absent, and `brain upgrade` renames the key (cli.md §5.15). `documents` holds reference notes, shown as Documents (0045, 0049), learned ones included (0071), and a brain without the key publishes none (warning `DATABASE_NOT_CONFIGURED`, cli.md §5.14.4). A `brain.json` that still has `references` is read as `documents` when `documents` is absent, and `brain upgrade` renames the key (cli.md §5.15). `concepts` is retired in 0.9.1 (0071): a `brain.json` that still has it is valid, the key is never read, and `brain upgrade` removes it (cli.md §5.15 step 5). `decisions` and `questions` are retired in 0.16.0 (0099): their databases are archived by the 0.16.0 Notion migration, which reads only `questions`, once (up to 0.21.x), and then removes both keys; until then they are kept, and nothing else reads them. Like `review`, a `brain.json` that still has them is valid; the JSON Schema keeps accepting them. From 0.22.0 a `brain.json` that still has `questions` or `review` makes `brain upgrade` and `sync plan` refuse with `MIGRATION_0027_FIRST` until the migration has run with a 0.16.x CLI (cli.md §5.15).

`factories` (0.18.0, 0113 §1) is the Factories database, set when the module is turned on (cli.md §5.20).

**Tasks mapping (0018):** each value is the name of a property in your Tasks database; an empty string means "this database has no such property", and the field is skipped.
- `title` is required.
- `notion.databases.review`, `notion.review_sections` (0055) and `notion.review_format` (0.15.0): the Review database's id and its page layout, until 0.16.0. The 0.16.0 migration removes all three (decision 0096, capture-and-review §7.9); a `brain.json` that still has them is read without error, `notion.review_sections` and `notion.review_format` are ignored, and from 0.22.0 `notion.databases.review` makes `brain upgrade` and `sync plan` refuse with `MIGRATION_0027_FIRST` (cli.md §5.15). The JSON Schema keeps accepting them (CC-296 decides whether it marks them deprecated).
- `waiting_on_status` (0055): non-empty name of the status for a commitment someone else made and the user tracks; absent means `Waiting On`. A mapping, as `wont_do_status`: sync reads a task's status only for the task that tracks an open question (0101 §6, cli.md §5.14.2), and Git stores none in a note; Ultimate Assistant reads them live and sets one only after your yes in the session, given at once or to its pending proposal later (§7, [assistant.md](assistant.md)).
- `wont_do_status` (0055): non-empty name of the closed-without-doing status; absent means `Won't Do`. This is a mapping, not a status the ingest or sync writes; Ultimate Assistant may set it only after your yes (§7).
- `status_type` (#113): the Notion type of the mapped `status` property, `status` (Notion's built-in Status, as in the default Tasks database) or `select`. Absent means `select`, the type every brain made before 0.3.2 was sent, so an existing mapping to a select property keeps working; the template `brain.json` sets `status` for the default Tasks database. It isn't a property name, so it sits next to `new_task_status`, outside `properties`.
- `owner`: the property for who a task is for: a person or text property, or (0.19.0, [0119](../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) §4) the default Tasks database's **People**, a relation to People. Empty → no owner is sent.
- `owner_type` (0.19.0, 0119 §4): `person_name` (absent means this: the owner's name, written as text or resolved to a Notion user by the skill, as before 0.19.0) or `relation` (a relation to the brain's People database; the template `brain.json` sets it, with `owner` = `People`). With `relation`, the brain sends an owner only on a Waiting On task, as the person's page (cli.md §5.14.5); your own tasks keep it empty, which means yours. Like `status_type`, it isn't a property name, so it sits next to `properties`.
- **Backlink to the meeting** (required by 0018): `meeting` = a relation property to the Meetings database (preferred), or `meeting_url` = a URL property when your Tasks database has no relation to Meetings. Once `tasks.database` is set, `title` and at least one of the two must be non-empty (the JSON Schema enforces it).
- `source` (0037): a relation property to the Inbox, the backlink for an owner task taken from a document, email, chat, note or capture (cli.md §5.14.5). Empty → such tasks have no backlink.
- `brain_id`: a text property holding the brain's id for the task's source meeting (or source), so a re-run never duplicates tasks; on a task that tracks a question, the question's id (cli.md §5.14.5).
- `kind` (0099 §4, from 0.16.0): a select property with the options Task, Question and Risk, on which the Tasks page filtered its Questions and Risks tabs until 0.20.0 (0136 §5); the tasks keep their Kind. The default Tasks database has it (`Kind`), and the connect step offers to add it to a database you mapped yourself ([setup.md](setup.md) §6.2.1). A task the brain creates to track a question gets Kind Question, one that tracks a risk Kind Risk; the brain sends no Kind on any other task, which you may set to Task. Empty or absent means the database has none: a tracking task's title then starts with `Question: ` or `Risk: `, so a title filter still finds it (cli.md §5.14.5).
- `document_asked` (0.16.0, 0100 §1, §5): the checkbox the **Keep as document** button on a task ticks, asking the brain to keep the task as a Document (capture-and-review §13). The default Tasks database has it (`Document asked`) with the button, and the connect step offers both to a database you mapped yourself ([setup.md](setup.md) §6.2.2). The snapshot passes the ticked rows and the skill clears the box once it has acted (cli.md §5.14.1, §5.14.2); sync reads nothing else of the task for it. Empty or absent means the database has none: you ask in the session instead ("keep the go-live task as a document").
- `agent` (0.23.0, [0133](../decisions/0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §7): the select whose option **Brain** marks a task for the brain ([assistant.md](assistant.md) §15). Yours: you set it (or the For the brain template does), and the brain sends it only on a task it creates for itself after your yes (`sync tasks --direct`'s `agent`, cli.md §5.14.5) and never changes it. Nothing of it is stored: a session reads the tasks through it, live. The default Tasks database has it (`Agent`) from migration 0034, and the connect step offers it to a database you mapped yourself ([setup.md](setup.md) §6.2.5). Empty or absent means the database has none: tasks for the brain are off.
- `factory` (0.18.0, 0113 §3): the relation → Factories that says in which folder a task is to be done. Yours: you write it, and the brain sends it only on a task its own workflow or your yes creates there (connected-workflows.md §6.1, cli.md §5.14.5), and never changes it afterwards. Nothing of it is stored: a session and reconcile read the tasks through it (connected-workflows.md §8.4), and a catch-up reads it on a task with no Area (capture-and-review.md §6.5). Turning Factories on adds it to the default Tasks database and offers it for one you mapped yourself (docs/notion-space-design.md §3.20). Empty or absent means the database has none: a Factory still has its row and its overview, and no work can be connected to it.

## 13. Generated files

- **`index.md`** (0013), normative format:
  1. First line `<!-- GENERATED by brain index. Do not edit. -->`, a blank line, then `# Index`.
  2. One section per type, in this order, headed `## Areas`, `## Goals`, `## Projects`, `## People`, `## Orgs`, `## Decisions`, `## Questions`, `## Meetings`, `## Documents` (0045, 0049; `## Concepts` until 0.9.1, 0071: learned Documents are listed under Documents). Each heading is preceded by one blank line; the note lines follow it directly. Sections with no notes are omitted. Sources, views, proposals and memories are not listed.
  3. Within a section, notes are sorted by `title` compared as lowercase Unicode NFC code points, then by `id`.
  4. Each note is one line:
     `- [<title>](<path>) — <id>[ · <field>: <value>]… · <summary>[ · aliases: <a>, <b>][ · <lifecycle>]`
     - `<path>`: relative to the brain root, forward slashes.
     - `<title>`: `\`, `[` and `]` escaped as `\\`, `\[`, `\]`. In every interpolated value (title, summary, field values, referenced titles, aliases), each line break (`\r\n`, `\r` or `\n`) together with the spaces and tabs around it becomes a single space, and the value is trimmed. A value that is not a string or number is left out. Nothing else is escaped: the line is for reading, not parsing back, so a ` · ` or `, ` inside a value is kept as is. Agents that need structure use `brain index --json`.
     - Per-type fields, in this order. References render the **title** of the referenced note (its id if it does not exist); lists join titles with `, ` in listed order; a missing value omits that `<field>: <value>` segment entirely:

       | Type | Fields |
       |---|---|
       | area | — |
       | goal | `area`, `status` (`notion_fields.status`), `deadline` (`facts.deadline`) |
       | project | `area`, `status` (`notion_fields.status`), `client` |
       | person | `org`, `role` (`facts.role`) |
       | org | `relationship` (`notion_fields.relationship`) |
       | decision | `date`, `assessment`, `project` (`projects`) |
       | question | `kind`, `status`: `answered` when it has `answer`, else `dropped` when it has `dropped`, else `tracked` when it has `task`, else `open` (§4 question; `notion_fields.status` until 0.16.0) |
       | meeting | `date`, `project` (`projects`) |
       | reference | `origin`, `area`, `project` (`projects`) (0045, 0049) |
     - `aliases` segment only when the list is non-empty. `<lifecycle>` segment only when lifecycle is `disputed` or `archived`.
     - **A note in the awaiting-cleanup form** (restricted whole, or with a restricted claim; cli.md §5.8, eligibility.md §6 rule 5): `- (title withheld: awaiting cleanup) — <id>[ · <field>: <value>]…[ · <lifecycle>]`, with no link, summary or aliases; it sorts as an empty title. A reference to it from another line renders its id.
  5. File ends with exactly one newline. Running `brain index` twice produces identical bytes.

  Example: `- [Acme website](projects/acme-website/project.md) — prj-9x4t1b7e · area: Clients · status: Active · client: Acme · Rebuild of Acme's marketing website, launching February 2027. · aliases: acme site`
- **`log/YYYY-MM.md`**: append-only. First line `<!-- GENERATED by brain. Append-only. -->`, a blank line, then one line per operation (format details in [cli.md](cli.md) §3.9):
  `- 2026-12-03T10:22:00Z ingest mtg-8c4n2p7w "Acme sync" created=4 proposals=3`

## 14. Notion property mapping

| Notion database · property | Brain field |
|---|---|
| all · Name / Summary / Lifecycle / Brain ID / Last Synced | `title` / `summary` / `lifecycle` / `id` / `last_synced`; no Lifecycle on Domains, Areas, Goals, Projects, Orgs (0070) |
| Decisions, Questions (the databases, their properties, Promote and Promote asked, and the Decisions and Questions relations on Projects, Areas, Meetings and the Inbox) | **retired in 0.16.0** (0099): no note type maps to them (§4). The 0.16.0 Notion migration reads Questions · Status once (up to 0.21.x), then archives both databases and removes their relations, views and toggles. Documents · From decision goes with them: a promoted Document keeps its `promoted_from` in Git |
| Domains · Archived | `notion_fields.archived` (0.9.0) |
| Domains · Type | **retired in 0.16.1** ([0105](../decisions/0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md) §3): not read by `sync plan`; 0.16.1's migration removes it after your yes. A domain's old `notion_fields.type` is legacy (§4 domain) |
| Projects, Meetings, Documents · Domain (0.16.1, [0105](../decisions/0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md) §1) | Notion-owned, derived: a read-only rollup (Area → Domain, Show original). The brain never writes or reads it; it maps to no field, and a note has no `domain` from it (capture-and-review §1.3) |
| Orgs · Archived | `notion_fields.archived` (0070) |
| Areas · Archived | `notion_fields.archived` |
| Goals · Why, Deadline | `why`, `facts.deadline` |
| Goals · Status, Progress, Archived | `notion_fields.status`, `.progress`, `.archived` |
| Goals · Area, Projects | `area`, inverse of project `goal` |
| Key Results · all | `notion_fields.key_results` on the goal (snapshot) |
| Projects · Key Facts | rendered from `facts` ("Launch: 2027-02 · Budget: 80000 EUR") |
| Projects · Status, Priority, Dates, Archived | `notion_fields.*` |
| Projects · Area, Goal, Client, People | `area`, `goal`, `client`, `people` |
| Projects · Meetings | inverse of `projects` on meetings |
| Meetings · Date, Attendees, Project, Area | `date`, `attendees`, `projects`, `area` (the brain only adds to these; cli.md §5.14.4) |
| Meetings · Brain Status | `New` → `Ready` → `Done`, the Inbox's names (0109 §1), plus `Skipped`. `New` and `Ready` are yours: you check the minutes, then set Ready to have the brain take the meeting in; the ingest sets `Done`. `Skipped` is yours alone, on Meetings only: a meeting you keep but don't want in the brain, never read (0109 §2). The minutes' confirmation sentence is "Set Ready to confirm." (capture-and-review §4.4). Not stored in the note. Read before 0.16.2: `Not Reviewed` = `New`, `Reviewed` = `Ready`, `Ingested` = `Done`; the brain writes only the new names (0109 §4) |
| Meetings · Ingested At | set by ingest (timestamp), with Brain Status `Done`; the name stays (0109 §5); not stored in the note |
| People · Role, Org, Email | `facts.role`, `org`, `notion_fields.email` |
| Orgs · Relationship, Website | `notion_fields.relationship`, `.website` |
| Areas · Area brain brief toggle ("Brief" before 0.19.0) | the area's `area_read` view, then its `area_brief` view (§16.3, §16.3.1; 0041, 0121) |
| Factories · Name, Area, Projects, Overview as of, Archived (0.18.0, 0113) | the `factories` entry (§12): `name`; its Area and Projects; `overview.as_of`; `archived`. Brain-owned, never read back, as an Inbox row's (cli.md §5.14.4) |
| Factories · Brain ID, Last Synced | the entry's `id`, `last_synced` |
| Factories · Workflow | yours (select: Standard, Connected); read by reconcile and by a session only, as Projects · Workflow (connected-workflows.md §4.1, §8.4); not stored in the entry |
| Factories · Domain, Tasks | Notion-owned, derived: the rollup Area → Domain, as on Projects (0105 §1), and the other side of Tasks · Factory. The brain never writes them |
| Factories · Overview toggle | connected-workflows.md §9.1; no text of it in Git |
| Tasks · Factory (0.18.0, 0113 §3) | yours (`notion.tasks.properties.factory`, §12) |
| Tasks · Agent (0.23.0, 0133 §7) | yours (`notion.tasks.properties.agent`, §12): Brain marks a task for the brain. The brain sets it only on a task it creates for itself after your yes; on a task for the brain it writes Status (Doing, Done) and appends one dated line to the page, live, never stored ([assistant.md](assistant.md) §15.2) |
| Documents · Area, Project, page body | `area`, `projects`, the body (0045, 0049). A `promoted` or `session` Document's body is sent on create only: after that it is yours. On a report: its `area`, `projects` and body (0071) |
| Documents · Origin | select, brain-owned, written from the note (0071): `whole` and `part` (and a reference with no `origin`) → Kept, `learned` → Learned, `promoted` → Promoted, `workflow` → Workflow, `session` → Session (0.23.0), a report view → Report. Never read back: a changed Origin is not a correction (it is not in the correctable table of cli.md §5.14.2) |
| Documents · Task (0.16.0, 0100 §2) | on a Document kept from a task: the task (a one-way relation → Tasks), from the page id in its `task` source's key; brain-owned, never read back (cli.md §5.14.4) |
| Tasks · Document asked (0.16.0, 0100 §1) | yours (a checkbox, ticked by the Keep as document button on a task): keep the task as a Document. The brain clears it once it has acted (capture-and-review §13.1; `notion.tasks.properties.document_asked`, §12) |
| Documents · Asked in | a report's `asked_in`: the Ask rows it answers (relation → Inbox, two-way with Inbox · Report, 0071; was Inbox · Ask, a relation within the Inbox, before 0.9.1) |
| Documents · Refresh asked, on a report | yours (a checkbox, ticked by hand): ask for a full refresh from the notes in Git; the brain clears it when it rewrites the report (0045, 0048). On the Inbox before 0.9.1 (0071), and called Refresh before migration 0010; `sync plan` still reads `Refresh` |
| Documents · What to fix, on a report | yours: what the report gets wrong; the brain records it in the report's `fixes`, turns it into proposals and clears it (0045; on the Inbox before 0.9.1) |
| Documents · Accepted, Accepted at | yours (0054): the **Accept** button (0071; *Accept write-up* on a Document and *Accept refresh* on a Report row before 0.9.1), on a Document after a write-up or on a report after its proposed refresh sets Accepted and Accepted at. Never compared or corrected; read only by `sync plan`'s accepted-wording rules (cli.md §5.14.7); the skill unticks Accepted and clears Accepted at after the wording is imported. The page body of a `promoted` Document or of a report stays Notion's until accepted wording is imported exactly; after that `notion_published` holds `@notion_body` (the Markdown read back from the page at the last sync) and `@git_body` (the Git body then), the baselines of cli.md §5.14.7; `@content` stays render's own bookkeeping (what it would send) |
| Documents, People · Sources | inverse of the Inbox relations below (Notion fills it) |
| Inbox · Name | the source's `title` (on rows the brain creates; a capture's Name is yours) |
| Inbox · Kind, Summary | source `kind` (`Capture`, `File` for `document` (Document before 0.6.0), `Email`, `Chat`, `Note`), written only when Kind is empty in Notion, so a Kind you chose stands (0048); source `summary`; `Ask` is yours (0043); `Catch-up` on the run summary an unattended catch-up writes (no note, cli.md §6.1); `Weekly` on a weekly review's row (a `weekly_review` view, §4 view; 0.16.0, decision 0096 §7). `Changed` on a checked row, set when the brain creates it (0.16.0, 0098 §4; cli.md §5.35): it stays after the row is taken in, since Kind is sent only when empty. `Report` is retired in 0.9.1: reports are Documents (0071) |
| Inbox · page body | a brain-created row's digest (0043). Never a capture's or an Ask row's (a report's body is on its Documents row since 0.9.1, 0071). ("Full text" toggles written before 0.6.0 stay as they are; no new one is written, 0049) |
| Inbox · Report | on an Ask row, the reports that answer it: the other side of Documents · Asked in, which Notion fills (0071) |
| Inbox · Document asked | yours (a checkbox, ticked by the Keep as document button, which also sets Brain Status to Ready): keep the input as a Document. The brain clears it once it has acted (0048, 0049) |
| Inbox · Changed from, What changed (0.16.0, 0098 §4, §5) | on a checked row (Kind Changed): the original's row (a relation within the Inbox, one-way) and what the change dropped or altered, one line each, written once by the brain when it creates the row (cli.md §5.35) and never sent again; read when the row is taken in, as the source's `checked_from` and `changes` (§4 source; capture-and-review §12.4) |
| Inbox · Only keep | yours: when only part should be kept ("the requirements table and the deadlines"); the ingest stores it as the source's `only_keep`. Empty = the whole input (0049; was Keep, 0045) |
| Inbox · Refresh asked, What to fix, on a Report row | retired in 0.9.1: reports are Documents rows, and these two are Documents properties (above, 0071). Migration 0019 moves the Report rows; the old properties stay unused for you to delete |
| Inbox · Documents, People | derived: the published notes of those types whose `sources` lists the source's id (Documents was References before 0.6.0; learned Documents are in Documents, and Inbox · Concepts is retired in 0.9.1, 0071) |
| Inbox · Project, Area | yours; the brain fills them only when empty, from the produced notes' `projects` and `area` |
| Inbox · Brain Status | `New` → `Ready` → `Done` (0048). `New` and `Ready` are yours; the brain sets `Done` when it publishes the row, and on a row it skipped, whose Summary then says why ("Skipped: same as <title>"). On a Kind Weekly row the brain also sets `Done` once every proposal its items name is terminal (§4 view). A catch-up takes in only `Ready` rows, and never a Kind Weekly or Catch-up row. Read before 0.6.0: `Processed` = `Done`; `Skipped` is retired (migration 0010 moves those rows to `Done`) |

## 15. Lint rules derived from this spec

Errors: `.md` file in a note folder without frontmatter `id`; unparseable frontmatter; invalid frontmatter vs schema; missing required field; malformed or duplicate ID; type in wrong folder; frontmatter reference to a missing ID; in a note the brain writes, a broken relative link, a `[[wikilink]]` or an unknown `^[...]` marker (not checked in a source or a Document with `origin: whole`, someone else's text kept as it is, 0091); source body hash mismatch (§4 source); a view cited as a source; `facts` key without a matching accepted timeline entry (unless contested); one side of a `supersedes`/`superseded_by` pair missing (§6); `decided_in`/`raised_in` disagreeing with the meeting's lists; superseded decision without `valid_until`; superseded decision without a `superseded_by` relation (0005); decision without `sources` (0005); memory reach lists not matching `scope`; proposal `status` and `decision` not matching §11.1; a product-owned file (shipped skill file, AGENTS.md rules block) differing from the installed package (0038); a source's `notion_parts` naming a part above its body's part count (§4 source); a `review_notes` listing a note that isn't a knowledge note, or a note listed by two `review_notes` proposals, unless one excluded it and the other has `deferred_from` = that one (0041, 0045); a source's `replaces` naming no source, or a source replaced by two others (0045); a `reference` with no `sources` unless `learned`, `promoted`, `workflow` or `session`, or an `update_body` whose target isn't a `reference` or is a `promoted` or `session` one (0045, 0049, 0133 §3); `promoted_from` naming a note that isn't a decision or a learned Document with a `con-` id (a former concept), or set without `origin: promoted` (0049, 0071); a `type: concept` note (`concept-retired`: run `brain upgrade`, 0071); `_assistant/dismissals.json` unreadable, invalid, or with a repeated key (`assistant-dismissals`, 0072).
Warnings: unknown frontmatter key; freshness (§10); summary longer than 200 chars; knowledge note with no `sources` (except area, goal, project; decisions are an error above); generated block of a view out of date (re-run `brain views`); `index.md` out of date (re-run `brain index`); a reviewed note changed without your yes (0.20.0, cli.md §5.10.1).
Also a warning (0.20.0): a quote, a number or a date that is not in the passage its line cites (§9).
Rule codes, output format and the folders scanned are in [cli.md](cli.md) §5.10 and §3.7.

## 16. Derived view contract (normative)

Views are rebuilt by `brain views` for every project and every area (CX-07, 0041); reports (§16.4) are not rebuilt. Inputs are canonical notes only, in the form the exclusion rule leaves them (cli.md §5.9). All links are relative to the view file. Dates render as stored. Every item line links to the note it came from (headings and `- None` lines have no link), except a note in the awaiting-cleanup form (cli.md §5.13): wherever a line would show `[<title>](<path>)` for it, it shows `<type> <id>, title withheld: awaiting cleanup`, with no link, and the note is not added to `generated_from`; it sorts as an empty title. The view's frontmatter `title` is `<project title> — brief`, `<project title> — decision log` or `<area title> — brief`; the body has no heading of its own. Its layout is: one blank line, the generated block, one blank line, the user block. Inside the generated block, sections are separated by one blank line.

**A note that stays on your computer** (`reach`, 0.21.0; [eligibility.md](eligibility.md) §18) makes no line, adds to no count and isn't named in a view of a project or area that is published; a fact whose value is such a person has no line. The views of a project or area that itself stays on your computer show everything.

**Idempotence:** if the new generated block and `generated_from` equal the current ones, the file is not rewritten (so `generated_at` only changes when content changes). `generated_from` is the project's id plus the id of every note that produced an item line and of every source a line names (§16.1, "Whose it is"), sorted.

### 16.1 `brief.md` (`view_kind: brief`)
The generated block contains these sections in this order; a section with no items renders a single line `- None`.

1. `## Status`
   - `- Status: <notion_fields.status> · Priority: <notion_fields.priority> (as of <notion_fields.as_of date>) ([project](project.md))`, omitting absent parts; omitted entirely if `notion_fields` is absent.
   - One line per `facts` key, sorted by key: `- <Key>: <value> ([project](project.md))`, where `<Key>` is the key with `_` → space and the first letter capitalized (`launch_date` → `Launch date`). Person-id values render as the person's linked title.
2. `## Goal` — `- [<goal title>](<path>)` or `- None`.
3. `## People` — project `people`, sorted by title then id: `- [<title>](<path>)[ — <facts.role>]`.
4. `## Recent decisions` — decisions whose `projects` contains the project, `assessment` is `accepted`, `provisional` or `contested`, and `lifecycle` is `reviewed` (0041); sorted by `date` descending, then id; at most 5: `- <date> — [<title>](<path>) (<assessment>)`; one with a `stance` says whose it is (below).
5. `## Open questions and risks` (0099 §7; `## Open questions` until 0.16.0) — questions of either `kind` whose `projects` contains the project, with no `answer` and no `dropped`, and whose `lifecycle` is `reviewed` (0041); sorted by `created` descending, then id: `- [<title>](<path>)[ (risk)][ · [task](https://www.notion.so/<task page id without dashes>)]`. `(risk)` labels a `kind: risk`; a question has no label, and one with a `stance` says whose it is (below). A tracked question (one with `task`, §4) links its task, the Notion page the brain created for it (capture-and-review §6.4).

**Waiting line (0041).** In sections 4 and 5, when no note qualifies but N ≥ 1 notes would qualify if their `lifecycle` were `reviewed` (they are `draft`), the section renders the single line `- Nothing reviewed yet: N notes waiting for your decision` (`1 note` for one; `waiting in Review` before 0.16.0) in place of `- None`. Those draft notes produce no item line and are not in `generated_from`.

**Whose it is (0.21.0, CC-573, #655; [0112](../decisions/0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §10, capture-and-review.md §15.3).** A decision with `stance` `fact` or `conclusion`, or a question with `stance` `recommendation`, came from a document you didn't write, and reviewing it doesn't make it yours. Its line says which document, as `from <document>`:
- **Section 4:** in place of `accepted`: `- 2026-12-05 — [Use Stripe](<path>) (from Vendor report)`. `provisional` and `contested` follow it, since they say something the document doesn't: `(from Vendor report, contested)`.
- **Section 5:** in the question's label: `(from Vendor report)`, and on a risk `(risk, from Vendor report)`.
- **`<document>`** is the `title` of the source it was taken from: the note's `sources` of kind `document`. A source has no author field, so no author is named. The title is on one line, as plain text with its brackets escaped; one over 50 characters is cut at the last word that fits, with `…`.
- **With no clear title** it is `someone else's document`: when no source of the note is a `document`, when its document sources have different titles (two versions with one title are one document), when the exclusion rule leaves the source or its title out, or when a published view would name a source that stays on your computer (`reach`, §16).
- The source is not linked. When its title is shown, its id is in `generated_from`, so the view is withheld if you exclude that source later (cli.md §5.13.1).

6. `## Recent meetings` — meetings whose `projects` contains the project; sorted by `date` descending, then id; at most 5: `- <date> — [<title>](<path>)`.
7. `## Documents` (0089, from 0.14.0; only when the Documents module is on) — Documents (`reference`) whose `projects` contains the project, not `archived`; only `reviewed` ones make item lines, with the waiting line of items 4 and 5 when none qualifies; sorted by `updated` descending (`created` when absent), then id; at most 10: `- [<title>](<path>)[ — <origin>]`, then, when more qualify, one last line `- <N> more` with no link.

### 16.2 `decision-log.md` (`view_kind: decision_log`)
The decision log lists every decision of the project, whatever its lifecycle: it is the history, not a summary of what you reviewed. One exception: an `archived` decision whose `assessment` is not `superseded` is in neither section and not in `generated_from` (CC-218). Archived without a successor means the decision was not taken: a draft you rejected in the session (or in Review, before 0.16.0), one withheld because it rested only on excluded evidence (§11.5), or one you archived; listing it under Current would show it as decided (eligibility.md §8 rule 7). A draft still waiting for your decision stays listed, and a superseded decision stays under Superseded.

Two sections, each sorted by `date` descending (`valid_until` descending for superseded), then id; empty section renders `- None`:

1. `## Current` — decisions for the project with `assessment` `accepted`, `provisional` or `contested`:
   `- <date> — [<title>](<path>) — <assessment>[ — supersedes [<old title>](<old path>)]`
2. `## Superseded` — decisions for the project with `assessment: superseded`:
   `- <valid_from or date> → <valid_until> — [<title>](<path>) — superseded by [<new title>](<new path>)`

**A draft waits for your decision (CC-261; wording changed by 0096).** A decision whose `lifecycle` is `draft` keeps its place in the history, but its line says it is not reviewed yet, in the words of §16.1's waiting line, and states no assessment you haven't given: under Current, `waiting for your decision` takes the place of `<assessment>` (`- 2026-12-05 — [Use Postgres row-level security](<path>) — waiting for your decision`); under Superseded, ` — waiting for your decision` follows the link. Its line still links its note here and the note is in `generated_from`, so approving it changes the line to the reviewed form at the next `brain views`. A reviewed decision's line is unchanged.

**Whose it is (0.21.0, CC-573).** A decision with `stance` `fact` or `conclusion` that isn't a draft says which document it came from, in the words of §16.1: under Current, `from <document>` takes the place of `accepted` (`- 2026-12-05 — [Use Stripe](<path>) — from Vendor report`), with `, provisional` or `, contested` after it when that is its assessment; under Superseded, ` — from <document>` follows the link. A draft's line keeps only its waiting words, which already say you haven't decided it.

In Notion no line of the Decision log or the Brief links a decision or question, since they have no page (§4; before 0.16.0 a reviewed one linked its page, a draft none): each shows its title as text (cli.md §5.14.4, `sections`).

### 16.3 `areas/briefs/<area slug>.md` (`view_kind: area_brief`, 0041)
One per area, rebuilt with the project views; `<area slug>` is the slug of the area note's file name. A note **belongs to the area** when its `area` is the area, or any note in its `projects` has that `area`. Sections in this order; a section with no items renders `- None`, and sections 2 and 3 use the waiting line of §16.1:

1. `## Projects` — projects whose `area` is the area and whose `notion_fields.archived` is not `true`, sorted by title then id: `- [<title>](<path>)[ — <notion_fields.status>]`.
2. `## Recent decisions` — decisions that belong to the area, with the filters and format of §16.1 item 4, whose it is included; at most 5.
3. `## Open questions and risks` (`## Open questions` until 0.16.0) — questions and risks that belong to the area, with the filters and format of §16.1 item 5, whose it is included; at most 10.
4. `## Documents` (0089, from 0.14.0; only when the Documents module is on) — Documents that belong to the area, with the filters, order, cap and format of §16.1 item 7.

`generated_from` is the area's id plus every note that produced an item line and every source a line names, sorted. The publish writes the area's read (§16.3.1), when it has one, then the generated block into the **Area brain brief** toggle heading of the area page (cli.md §5.14.4; the toggle was named "Brief" before 0.19.0, 0121 §5). `brain views` rebuilds the generated block only: it never reads, writes or removes the read, which is a file of its own.

#### 16.3.1 `areas/briefs/<area slug>.read.md` (`view_kind: area_read`, 0.19.0, [0121](../decisions/0121-the-area-brief-gets-the-brain-s-read-weekly-in-0-19-0.md))

The brain's read of one area: the first part of the area's brief, written by the model once a week by the weekly review run and on request in a session (weekly-review.md §16), never by a catch-up and never by `brain views`. One file per area, replaced whole; Git keeps the earlier ones. `brain area brief` (cli.md §5.40) is its only writer. It is a view: never evidence, never ingested, searched, recalled or cited, and it changes no knowledge (0121 §4).

**Frontmatter:** `type: view`, `view_kind: area_read`, `title` `<area title> — read`, `area`, `as_of` (the run's time, UTC), `by` (`weekly` or `session`), `inputs` (the hash of what the read rests on, cli.md §5.40 `area read`), `generated_from` (the area's id plus every note the read's lines name, sorted), `read_from` (0.21.0: the ids of the `changes` the read was written from, sorted), `generated_at`.

**Body (normative;** `{…}` filled in; a line with nothing to show is left out, except Highlights and Recommendation):

```markdown
As of {D Mon YYYY} · from {the weekly review|a session}
Highlights:
- {highlight}
Recommendation: {one sentence}
Waiting on you: {n} meetings to review · {n} tasks overdue · {n} proposals waiting
Gone quiet: {project}; {project}; and {n} more
Next deadline: {title} · {D Mon}
Goals: {goal} · {p}%; {goal} · {p}%; and {n} more
Clean-up: {n} cleaned · {n} wait for you in this week's review
```

- **As of** is the run's date with an English month abbreviation (`30 Nov 2026`), and which kind of run wrote it.
- **Highlights:** what moved in the area and what matters now, one to three lines (the author, 2026-11-30), each one line of at most 160 characters, written by the model from what `area read` gives. With nothing new to say, the one line `- Nothing new.`
- **Recommendation:** at most one, one sentence of at most 240 characters, on how the area is organised (two projects that are one, a project that belongs to another Area, an Area that could be archived), or `None.` It is words only: nothing it suggests is applied except through an action that exists (a proposal, a `set_field`, a merge) after a yes in a session (0003, 0096; 0121 §4).
- **Singular for one:** a count of 1 takes the singular (`1 meeting to review`, `1 task overdue`, `1 proposal waiting`, `1 waits for you`).
- **Waiting on you:** the area's meetings to review (Brain Status New, held today or earlier), its tasks overdue (open, Due before today) and its proposals waiting for a decision in a session (`pending`, targeting a note that belongs to the area); a zero part is left out, and the line when all are zero. A row that needs a place has no Area, so it is on no area's read: it is in the Sort Space (0136 §1; Home's Needs a place in 0.19.0, 0120 §2).
- **Gone quiet:** the area's projects that the assistant's `project_stalled` signal names (assistant.md §3.3: Active, nothing done or mentioned for 21 days), less those you dismissed (assistant.md §3.5), by title, at most 3, then `and {n} more`.
- **Next deadline:** the nearest date on or after today among the area's open tasks' Due, its live projects' end date (`notion_fields.dates.end`) and its open key results' `due` (of its goals not archived and not Achieved or Dropped), with that row's title; on a tie, a task first, then a project, then a key result, then by title.
- **Goals:** the area's goals with status Not Started or Active and not archived, each with its progress (`notion_fields.progress`, a whole percentage; a goal with none shows no percentage), by title, at most 3, then `and {n} more`.
- **Clean-up:** this week's clean-up for the area, from the week's report (weekly-review.md §3.3): the Already cleaned items and the For you to tick items whose target belongs to the area. A zero part is left out, and the line when both are zero or the week has no report.
- **Belongs to the area** is §16.3's rule; a task belongs to it when its `areas` holds the area or one of its projects has that area. The lines of Waiting on you, Gone quiet, Next deadline and Goals are computed by the CLI, never by the model.
- **The eligibility rule** (eligibility.md): the read is made only from what `area read` gives, which is what §16's views may show (a note in the awaiting-cleanup form or restricted whole is not given, and a restricted line is left out), and it names no such note (0077, 0121 §4).

**Withheld:** a read the derived-content rule withholds (cli.md §5.13.1) is left out of the Area brain brief; the facts are still published.

**Unchanged:** when the read has no `changes` (cli.md §5.40) and `inputs` equals the file's, the read is not rewritten, and keeps its text and date (0121 §3: an Area with nothing new keeps last week's read with its date).

### 16.4 `reports/YYYY-MM-DD-<slug>.md` (`view_kind: report`, 0043)
Written by `brain report new` from the skill's text; no `@generated` markers. The body has the exact `##` sections for its subject, in the order below, with nothing before the first. Without `subject`, use the existing general, Area or Project shape:

1. `## Where it stands` — 3 to 5 lines, as of the report's date.
2. `## Timeline` — one bullet per dated event, oldest first: `- <YYYY-MM-DD> · <what happened> ([<note title>](<path>))`.
3. `## Decisions in force`
4. `## Open questions and risks`
5. `## People involved`
6. `## Gaps` — what the brain doesn't know.

**Person** (0112 §8, CC-376 default 7): `Who` (recorded role and organisation), `Agreed`, `Open`, `What they said and when`, `Last contact`, `Gaps`. **Organisation:** the same sections with `People involved` after `Who`; `Who` describes the organisation. The names above are the heading text. Each substantive line states what the notes record, with its citation and a date for each dated statement, agreement or contact. Use the latest evidenced contact for Last contact. When little is recorded, keep the report short and say so under Gaps. No person score, inferred trait or invented detail. Attribution follows [capture-and-review §15.3](capture-and-review.md#153-before-the-yes-and-after).

A section with nothing renders `- None`. Each line that rests on a `draft` note ends with ` *(not reviewed)*`. Links are relative to the report file, as for every view. `generated_from` lists every note the body links to, sorted.

**Refreshing (0045).** A refresh rewrites the same file: the sections of its subject (above) from what the brain knows now, a new `generated_at` and `generated_from`. The path, id, `question` and `notion` stay. "Where it stands" is as of the new date.
