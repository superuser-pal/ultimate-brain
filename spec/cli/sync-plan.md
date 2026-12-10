Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.2 `brain sync plan`

```text
brain sync plan --input <snapshot|-> [--review-transition]
```

Read-only. Compares each row with the brain and returns a plan. Notes are matched by `Brain ID`.

**The snapshot it takes (0.20.0, [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.3).** The one the pull record names (§5.14). Before comparing anything it refuses, and says to pull again:
- `SNAPSHOT_NOT_CURRENT`, `details.reason`:
  - `NOT_RECORDED`: its digest isn't the record's, or there is no record. This is an older pull, a file written or changed by hand, another brain's or computer's, or a snapshot from before 0.20.0, which has no digest;
  - `PUBLISHED_SINCE`: the brain published after the read, so the snapshot's N may be older than S, and the brain's own write would read as your edit. It is so when the record's `published_at` is at or after `read_from`, or when a note that a row names (by Brain ID or page) has a `last_synced` at or after `read_from` (a publish from another computer);
- `SNAPSHOT_INCOMPLETE`: a database expected now (§5.14.10) isn't among its finished `reads`, such as one whose module was turned on after the pull.

**What a plan is bound to (0.20.0, 0142 §3.4).** The plan carries `binding`:

```json
"binding": { "version": 1, "id": "sha256:…", "brain": "acme-brain-3f9a1c7e", "snapshot": "sha256:…", "read_from": "2026-12-05T08:57:12Z",
             "baseline": "sha256:…", "options": { "review_transition": false, "questions_transition": false } }
```

- `id`: the SHA-256 of the whole plan without `id` (each `wording_waiting` row's `adopt` included, §5.14.7), as JSON with sorted keys and no spaces. Saving the plan reformatted keeps it; changing any value doesn't. **The plan file is never edited**, by a person or an agent: what a run decides about an item is an argument of `sync apply`.
- `brain`, `snapshot` and `read_from`: the snapshot's `brain`, `digest` and `read_from`.
- `baseline`: one hash over what the comparison read in the brain: the bytes of each note a row matched and of each pending `notion_correction` and `tracked_task`, by id, and the `id` of the last plan in the pull record's `plans` (none → `null`).
- `options`: the options `sync plan` ran with.

Planning the same snapshot again is free until the brain publishes: it needs no new Notion read, and gives a new plan with its own `id`.

**The two transition plans** (`--review-transition`, §5.14.8; `--questions-transition`, §5.14.9) are the 0.16.0 migration's one read of databases nothing else reads. They take a snapshot that isn't recorded or complete, holding rows of that one database only (any other → `INPUT_INVALID`), and their `binding` has `snapshot`, `read_from` and `baseline` `null`. `sync apply` applies them by their own rules, which already skip what a first run decided, and records no plan for them. The Review one is the exception to "never edited": §5.14.8 has the skill add `verified` to its items, so its `id` isn't checked. `sync render` refuses one (§5.14.4).

**Modules (0048).** A row of a database whose module is off is `ignored`, `MODULE_OFF`, whatever it holds: no create, update, correction or request. So is a Report row while Reports is off, in Documents as on the Inbox: a Documents row whose Brain ID names a report follows the Reports module, not Documents (0071).

**Rows with empty `Brain ID`:** first, a note whose `notion` equals the row's `page_id` is that row's note (a create whose publish failed); the row is then treated as if it had that Brain ID, and the next render writes the Brain ID. Otherwise:
- In `domains`, `areas`, `goals`, `projects`, `people`, `orgs` → a `create` item (0021, 0065): a `note new` input with a pre-generated id and:
  - `title` = Name; `summary` = Summary, or Name if empty; `lifecycle` from Lifecycle (default `draft`), and `reviewed` for areas, goals, projects, orgs and domains, which have no Lifecycle (0070);
  - `notion` = page id; `sources: ["notion:<page_id>"]`;
  - brain-owned properties mapped as in the table below, relations resolved to brain ids (other rows created in the same plan count);
  - for each fact set this way, one timeline entry `{field, value, from: <date of last_edited>, learned: <date of as_of>, source: "notion:<page_id>", assessment: accepted}`;
  - `notion_fields` from the Notion-owned properties, and `notion_published` = the row's brain-owned values (the baseline).

  A required field that cannot be filled (goal without Why or Area, project without Area) → conflict `MISSING_REQUIRED` instead.
- In `documents` → `ignored`, `NOT_CREATED_IN_NOTION` (those rows are created by the brain only). A `review` row → `ignored`, `REVIEW_ROW` (below).
- `key_results` rows never have a Brain ID; see below.

**Rows with a `Brain ID`:**
- No such note → conflict `UNKNOWN_BRAIN_ID`. The note's `notion` differs from `page_id` → conflict `NOTION_ID_MISMATCH`. The note has no `notion` → `updates` sets it.
- **Notion-owned** properties → the type's `notion_fields` (table below), plus `as_of`. If any value differs from the stored snapshot (ignoring `as_of`) → an `updates` item with the full new `notion_fields` (a goal's with its Key Results, below: one item per note). Notion is the authority; no three-way comparison.
- **Lifecycle** (yours; agents also set `draft` and `archived`) → three-way comparison; "your correction" here is an `updates` item that sets `lifecycle`. Not read on domains, areas, goals, projects and orgs (0070): a Lifecycle still in such a database is ignored, with no conflict or `ignored` entry.
- **Brain-owned** properties → three-way comparison; "your correction" is a `corrections` item when the property is correctable (table below), otherwise `ignored`, `NOT_CORRECTABLE`. A `corrections` item is never applied by sync: `sync apply` writes it as a pending `notion_correction` (below). For Key Facts, the comparison runs **per key** on the parsed texts (N, S and B each parsed as §5.14.4 says), so a change to one key never conflicts with a change to another; each key is reported as `property: "Key Facts/<key>"`. A key in S that is missing from N → `ignored`, `FACT_REMOVAL_NOT_SUPPORTED`. A Name, Summary or Lifecycle emptied in Notion → conflict `REQUIRED_EMPTY`; a Lifecycle option the brain does not know → `ignored`, `UNKNOWN_OPTION`. Lifecycle is compared case-insensitively (Notion shows `Draft`, the brain stores `draft`).
- **Your corrections wait for your yes (0.16.0, decision [0101](../../decisions/0101-where-notion-ai-and-the-brain-each-write.md) §4).** The brain can't tell your edit from one made by Notion AI, an agent or an automation, so it asks. For each correctable property (for Key Facts, each key) the plan also reads the pending `notion_correction` proposals (schema §11) whose `target` is the note and whose `field` is the property's:
  - N ≠ S and B = S, with no pending one → a `corrections` item: `{target, field, value, before?, observed_at, database, page_id, property, notion_value}`, `value` being N in the brain's form and `before` the brain's current value (absent when it has none);
  - the same, with a pending one whose `after` is `value` → nothing: the edit is already waiting;
  - the same, with a pending one whose `after` differs (you edited it again) → a `corrections` item with `"proposal": "<its id>"`: `sync apply` updates that proposal to the new value, `observed_at` and `notion_value`, and it stays one question;
  - N = S (the edit was set back in Notion), or B ≠ S (the brain's value changed meanwhile, so the property is a convergence or a `BOTH_CHANGED` conflict, as in the table above) with a pending one → a `withdrawn` item `{proposal, reason}`, reason `SET_BACK` or `BRAIN_CHANGED`: `sync apply` closes it, `closed_reason: withdrawn`.

  A pending correction's property is held back by `sync render` until it is decided (§5.14.4), so your edit stays in Notion while it waits. The session asks every pending correction as one question (capture-and-review §7.5); `brain apply` applies an accepted one as 0027 says and puts a rejected one's S to N, so the next publish restores the brain's value (§5.7). An unattended run writes them and decides none (0096 §4, §6.1).
- **Tracked tasks (0.16.0, 0101 §6).** A `tasks` row (§5.14.1) is matched to the tracked question whose `task` is its `page_id`; a row no tracked question names → `ignored`, `NOT_TRACKED`, unless it was passed for Document asked or for its empty Area (below: then only those rules read it). Its state, by assistant.md §3.1's task states on the mapped status (compared case-insensitively after trimming):
  - `"gone": true` → `gone` (in the trash);
  - `"unreadable": true` → `unreadable`;
  - the status is the dropped status (`notion.tasks.wont_do_status`, default `Won't Do`) → `dropped`;
  - else, its `status_group` is `complete`, or (a select, `status_group` `null`) the status is `Done` → `done`;
  - anything else, an empty status included, or no status read → not finished: nothing to ask.

  A finished state (`done`, `dropped`, `gone`, `unreadable`) → a `tracked_tasks` item `{ question, page_id, page_title?, state, status, observed_at }` (`status` the name read, `null` when gone or unreadable; `observed_at` the row's `last_edited`, `null` when unreadable), unless a `tracked_task` proposal for that question and page that is pending, or was answered (c) (`reject`), already has this `task_state` and `task_edited` = `observed_at`: that is the same observation, either waiting or kept open, which is not asked again while the task stays as it is. A withdrawn one (`closed_reason: withdrawn`) is a different observation: a page that was unreadable, could be read again and open, and is unreadable again is asked again. A pending one with another state or `task_edited` → the item carries `"proposal": "<its id>"`, and `sync apply` updates it. A pending `tracked_task` whose task now reads not finished (you reopened it, or an unreadable page can be read again and is open), or whose question is no longer tracked → a `withdrawn` item, reason `TASK_REOPENED` or `NOT_TRACKED`. A tracked question with no row in the snapshot was not read: nothing changes for it. `page_title` is the task's title as read, absent when the row has none (an unreadable page): the question's title then stands in.
- **Decisions and Questions rows** (0.16.0, decision 0099): a row of `decisions` or `questions`, with a Brain ID or without, is `ignored`, reason `RETIRED_DATABASE`, and nothing of it is read: decisions and questions have no database (schema §4). Only the 0.16.0 migration's one read, `sync plan --questions-transition`, reads Questions rows, by §5.14.9. (Up to 0.15.x, Questions · Status went into `notion_fields.status`, and Promote asked on a Decisions row made a `promote_requests` item; both are retired.)
- **Review rows** (0.16.0, decision 0096): a row of `review` is `ignored`, reason `REVIEW_ROW` (an ignored reason, not an error), and nothing of it is read. Only the 0.16.0 migration's one read, `sync plan --review-transition`, reads Review rows, by the rules of §5.14.8.
- **Inbox** rows: a row whose Brain ID names no note → `UNKNOWN_BRAIN_ID` (CC-153). A row whose Brain ID names a source that has an Inbox row of its own (§5.14.4: any kind but `minutes`, not an attached file, not a `capture`, whose page is the one in its key) follows the Brain ID rules above: the source's `notion` is another page → `NOTION_ID_MISMATCH`; no `notion` → `updates` sets it, so a page a run created and never recorded (`sync record` not reached) is linked at the next pull instead of created again by `render --changed`. Then (0049): a row with `Document asked` = true and a Brain ID naming a source (any kind but `minutes`) → a `document_requests` item `{ "page_id": "…", "source": "src-…", "files": ["src-…"], "only_keep": "…" | null }`. `source` is the latest version of that source (following `replaces` forward, schema §4); `files` is the sources attached to it (`attached_to` = it), sorted by id, possibly empty: when it isn't, the Document is made from each file, not from the capture's text. `only_keep` is the row's Only keep, `null` when empty; with it set, the skill writes a checked row of the part, not a Document (0.16.0, 0098 §4; capture-and-review §12.2, §12.3). With `only_keep` null and a `whole` Document of each source in question already there, the item carries `"existing": ["ref-…"]`: nothing is left to write, and the skill only clears the box. A Brain ID naming no note → conflict `UNKNOWN_BRAIN_ID`; one naming a report, any other note that isn't a source, or minutes → `ignored`, `NOT_A_SOURCE`; a ticked row with no Brain ID (not taken in yet, so not meant for the snapshot) → `ignored`, `NOT_INGESTED`; with Documents off, a ticked box → `ignored`, `MODULE_OFF`, `property: "Document asked"`. A `Full text` property in a snapshot (a skill from before 0.6.0) → `ignored`, `RETIRED`.
- **Tasks with Document asked** (0.16.0, 0100; capture-and-review §13): a `tasks` row passed for Document asked (§5.14.1) with the box ticked → a `task_documents` item `{ "page_id": "…", "title": "…", "projects": ["prj-…"], "area": "area-…" | null, "question": "que-…" | null, "source": "src-…" | null, "existing": "ref-…" | null }`: `projects` and `area` are the row's Project and Area mapped to notes by their `notion` (a page no note has is left out); `question` the question whose `task` is the page, when there is one; `source` the latest version of the `task` source keyed `notion:<page_id>`, when the brain has one, and `existing` the `whole` Document of it. The skill reads the page body, writes the source and the Document (capture-and-review §13.3 to §13.5) and clears the box. With Documents off, a ticked row → `ignored`, `MODULE_OFF`, `property: "Document asked"`. A `tasks` row whose box isn't ticked → nothing.
- **Tasks with no Area** (0.18.0, 0113 §9, 0114; the rule is capture-and-review §6.5). A `tasks` row whose mapped Area was read and is `[]`, with a non-empty Project or (Factories module on) Factory, and whose status was read (when mapped) and is neither `Done` nor the Won't Do status (compared case-insensitively after trimming), gives one of:
  - a `task_areas` item `{ "page_id": "…", "title": "…", "area": "area-…", "from": "project" | "factory", "property": "Area", "payload": { "type": "relation", "value": ["<the Area's page id>"], "mode": "if_empty" } }`, when every page of its Project relation is a project note's `notion` and their `area` is one; or, with an empty Project, when the same holds of its Factories. A project or area row that this same plan creates counts, with the Area its `create` item gives; a Factory's row is never created by a plan: its Area is its entry's or its link's (schema §12 `factories`, linked-repos.md §1.1), archived or not;
  - a `task_areas_unset` item `{ "page_id": "…", "title": "…", "reason": "DIFFERENT_AREAS" }`, when they all resolve and their Areas differ;
  - a `task_areas_unset` item with reason `NOT_IN_BRAIN`, when a Project or Factory page, or the Area's own page, isn't known to the brain yet: nothing is set, and a later catch-up reads it again.

  A Project or Factory property that was left out (`RELATION_TRUNCATED`, §5.14.10), or that is `[]` while the other one was left out, gives nothing. The skill of a catch-up makes each `task_areas` write in its publish step, with *if empty* as on Meetings (§5.14.4): it reads the page's Area again and writes only while it is still empty. No note changes and there is no `sync record`; the report counts the Areas written and names the `DIFFERENT_AREAS` tasks under Check (`NOT_IN_BRAIN` is not named).
- **Clearing the boxes (0048).** `sync render` never sends Document asked: once the skill has acted on a request (or found it already done, `existing`), it unticks the box through the MCP, and for an Inbox row also sets Brain Status back to Done. A `task_documents` item's box is unticked the same way (0100 §1), and nothing else of the task is written. A request the run skipped keeps its box ticked, so the next catch-up sees it again. **Report rows** (0045, Brain ID a `vw-` report; a Documents row, or an Inbox row before migration 0019, §5.14.1): only Refresh asked, What to fix and §5.14.7's wording are read, and no property of the row goes through the three-way comparison. Refresh asked (or `Refresh`) = true → a `refresh_requests` item `{ "page_id": "…", "report": "vw-…" }`; a non-empty What to fix whose text isn't the `text` of the report's last `fixes` entry → a `report_fixes` item `{ "page_id": "…", "report": "vw-…", "text": "…" }`. The skill refreshes the report (§5.18) and turns each fix into proposals. An Inbox row with no Brain ID holds no report (an unattended run's summary row, §6.1, is one: Kind Report before 0.9.1, Catch-up since; the snapshot carries no Kind, so none is needed): a ticked Refresh asked (or `Refresh`) or a non-empty What to fix on it → `ignored`, `NOT_A_REPORT`, with the property; while Reports is off → `ignored`, `MODULE_OFF`, as for any Report row. Every other Inbox property is ignored.
- **Key Results** rows (Notion-owned entirely, 0020) are grouped by their `Goal` relation into the goal's `notion_fields.key_results` (CC-458): **one** `updates` item per goal, holding its whole list beside its other Notion-owned fields (Status, Progress, Archived), never an item per Key Result. Each Key Result becomes `{page_id, name, kind, start, current, target, unit, done, due}` (schema §4 goal): Name → `name`, Kind → `kind`, Start, Current and Target → `start`, `current`, `target`, Unit → `unit`, Done → `done`, Due → `due` as a date (the first 10 characters of its start); an empty value is left out, as everywhere in `notion_fields`. Its Goal relation and its Progress formula are not kept: the goal's Progress (the rollup of its Key Results) is the goal's `notion_fields.progress`, which Notion computes and owns; the brain never publishes it and never asks about it as a correction. The list is sorted by name, then page id, and holds the goal's Key Results in this snapshot, so one deleted in Notion or moved to another goal leaves it. A snapshot with no Key Results row at all (the database not read) leaves every goal's stored list as it is. A goal whose own row isn't in the snapshot takes the new list on its stored `notion_fields`. The list is compared like the other Notion-owned fields: when it or any of them differs from the stored snapshot (ignoring `as_of`), the goal's one `updates` item carries the full new `notion_fields`, its list included. A Key Result whose goal the brain does not know → `ignored`, `UNKNOWN_GOAL`. A Key Result whose Name or Kind is empty → conflict `REQUIRED_EMPTY` with `property` `Name` or `Kind`, and a Kind the brain does not know (not `Number` or `Milestone`) → `ignored`, `UNKNOWN_OPTION`, `property` `Kind`: either is left out of the list, and the goal keeps that Key Result's stored entry (the same `page_id`) when it has one, so a half-made Key Result never fails its goal's update.

**Property ownership per database** (schema §14). Name and Summary are brain-owned everywhere; Brain ID and Last Synced are system:

| Database | Notion-owned → `notion_fields` | Correctable brain-owned → correction `field` |
|---|---|---|
| domains | Archived → `archived` (Type until 0.16.0) | Name → `title`, Summary → `summary`, Org → `org` |
| areas | Archived → `archived` | Name → `title`, Summary → `summary`, Domain → `domain` |
| goals | Status → `status`, Progress → `progress`, Archived → `archived`, Key Results → `key_results` | Name, Summary, Why → `why`, Deadline → `facts.deadline`, Area → `area` |
| projects | Status → `status`, Priority → `priority`, Dates → `dates`, Archived → `archived` | Name, Summary, Key Facts → `facts.<key>` (§5.14.4), Area → `area`, Goal → `goal`, Client (first) → `client`, People → `people` |
| people | Email → `email` | Name, Summary, Role → `facts.role`, Org (first) → `org` |
| orgs | Relationship → `relationship`, Website → `website`, Archived → `archived` (0070) | Name, Summary |
| documents | — | Name, Summary |

**Not read (0.16.1, [0105](../../decisions/0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md)).** A property this table and the rules above don't name is not read: it gives no `notion_fields` key, no correction, no conflict and no `ignored` entry. That holds for Domains · **Type**, retired in 0.16.1 (0105 §3): a space that keeps it doesn't import it again, and since `notion_fields` is rebuilt from the mapped properties at each pull, a domain note's old `type` is dropped at the next `sync apply` (an `updates` item that sets `notion_fields` without it; the row's Archived, a checkbox, is always read, so the row has a mapped value to rebuild from; as an area's old `type` since 0.9.0); lint accepts the old value until then (schema §4 domain). It holds too for the **Domain** rollup on Projects, Meetings and Documents (0105 §1) and, from 0.18.0, on Tasks, Inbox and Goals (0113 §9, 0114 §3), which Notion owns: no note gets a `domain` from it.

Other brain-owned properties (Project and Area on Documents) are not correctable in v1 (decision 0027): a change you make there is `ignored`, `NOT_CORRECTABLE`, so the skill can tell you to use a proposal instead.

```json
{ "data": {
    "as_of": "2026-12-05T09:00:00Z",
    "binding": { "version": 1, "id": "sha256:…", "…": "…" },
    "create": [ { "type": "org", "id": "org-5h2k8q1w", "title": "Globex", "lifecycle": "draft",
                  "frontmatter": { "summary": "Globex", "notion": "…", "sources": ["notion:…"],
                                   "notion_fields": { "as_of": "2026-12-05T09:00:00Z", "relationship": "Prospect" },
                                   "notion_published": { "Name": "Globex", "Summary": null } },
                  "body": "" } ],
    "updates": [ { "id": "prj-9x4t1b7e", "notion_fields": { "as_of": "2026-12-05T09:00:00Z", "status": "Active", "priority": "High", "dates": { "start": "2026-10-01" }, "archived": false } } ],
    "corrections": [ { "target": "per-3h8w2n6c", "field": "facts.role", "value": "Product lead", "before": "Designer", "observed_at": "2026-12-05T08:40:00Z", "database": "people", "page_id": "…", "property": "Role", "notion_value": "Product lead" } ],
    "withdrawn": [ { "proposal": "prp-6k2m8q4w", "reason": "SET_BACK" } ],
    "tracked_tasks": [ { "question": "que-5b8n2k4w", "page_id": "…", "page_title": "Can the site go live by the end of March?", "state": "done", "status": "Done", "observed_at": "2026-12-05T08:10:00Z" } ],
    "document_requests": [ { "page_id": "…", "source": "src-4m9q2x7c", "files": ["src-3m8q2v7c"], "only_keep": null } ],
    "task_documents": [ { "page_id": "…", "title": "Check go-live with hosting", "projects": ["prj-9x4t1b7e"], "area": null, "question": "que-5b8n2k4w", "source": null, "existing": null } ],
    "task_areas": [ { "page_id": "…", "title": "Draft the site copy", "area": "area-2m7c4h8n", "from": "project", "property": "Area", "payload": { "type": "relation", "value": ["…"], "mode": "if_empty" } } ],
    "task_areas_unset": [ { "page_id": "…", "title": "Compare the two hosts", "reason": "DIFFERENT_AREAS" } ],
    "refresh_requests": [ { "page_id": "…", "report": "vw-4c7n2k9p" } ],
    "report_fixes": [ { "page_id": "…", "report": "vw-4c7n2k9p", "text": "Lucía left Acme in June" } ],
    "conflicts": [ { "database": "goals", "page_id": "…", "brain_id": null, "code": "MISSING_REQUIRED", "message": "goal \"Write a book\" has no Area" } ],
    "ignored": [ { "database": "documents", "page_id": "…", "brain_id": "ref-4m8q2k6p", "property": "Project", "reason": "NOT_CORRECTABLE" } ]
} }
```

- `observed_at` of a correction is the row's `last_edited`; `property` and `notion_value` (N, normalized) let the decision on it set S (§5.7). For Key Facts, `notion_value` is the key's value in N, and S changes for that key only.
- An `updates` item is `{id, notion?, lifecycle?, notion_fields?, published?}`: each optional key is set only when it changes; `published` is a map of S values to set (the converged case of the three-way table).
- A conflict item is `{database, page_id, brain_id, code, message, property?, notion_value?, brain_value?}`.
- Every array is sorted by database (in the order of the snapshot `database` list above, `tasks` last), then `page_id`, then `field` or `property`; `withdrawn` by `proposal`, `tracked_tasks` by `question`, `task_documents`, `task_areas` and `task_areas_unset` by `page_id`. `sync apply` echoes `document_requests`, `task_documents`, `task_areas`, `task_areas_unset`, `refresh_requests` and `report_fixes` without executing them.

Errors: `INPUT_UNREADABLE`, `INPUT_INVALID` (unknown database key, bad value shape), `SNAPSHOT_NOT_CURRENT`, `SNAPSHOT_INCOMPLETE`.
