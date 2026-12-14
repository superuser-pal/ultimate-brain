Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.12 `brain sync properties` (0.20.0, CC-556)

```text
brain sync properties [--json]
```

The properties a pull asks Notion for, per database, so that each query reply holds what `sync snapshot` and `sync plan` read and little else. A reply with every property is mostly rollups, formulas and relations nothing compares, and a session that saves an inline reply writes all of it out (§5.14.10). Read-only, no input, no Notion call. It is an administrative command (eligibility.md §7): it prints database keys and property names from the brain's configuration and the CLI, never a value or a note's text.

```json
{ "ok": true, "command": "sync properties", "warnings": [],
  "data": { "databases": {
    "areas": ["Name", "Summary", "Brain ID", "Domain", "Archived"],
    "tasks": ["Name", "Document asked", "Project", "Area", "Status"]
} } }
```

**`databases`** has one key per database a pull reads (§5.14.1, brain-sync Pull step 2), by its snapshot key: each of `areas`, `projects`, `people`, `inbox`, `domains`, `orgs`, `documents`, `goals` and `key_results` that §5.14.10's table expects, and `tasks` when Tasks is on and `notion.tasks.database` is set. A database not configured or whose module is off has no key. Each list holds, in this order and without repeats:

| Database | Properties |
|---|---|
| every one but `inbox`, `key_results` and `tasks` | `Name`, `Summary`, `Lifecycle` (not on Domains, Areas, Goals, Projects and Orgs, which have none, `note-new`), `Brain ID`, then the properties `sync plan` compares for its type (§5.14.1: Areas `Domain`; Domains `Org`; Goals `Why`, `Deadline`, `Area`; Projects `Key Facts`, `Area`, `Goal`, `Client`, `People`; People `Role`, `Org`; Documents `Project`, `Area`), then its Notion-owned fields (Domains and Areas `Archived`; Goals `Status`, `Progress`, `Archived`; Projects `Status`, `Priority`, `Dates`, `Archived`; People `Email`; Orgs `Relationship`, `Website`, `Archived`) |
| `documents`, also | `Accepted` (§5.14.7 selects its rows from this read), `Refresh asked`, `Refresh`, `What to fix` (the Report rows, §5.14.10) |
| `key_results` | `Name`, `Kind`, `Goal`, `Start`, `Current`, `Target`, `Unit`, `Done`, `Due` |
| `inbox` | `Brain ID`, `Document asked`, `Only keep`, `Submission ID`, `Refresh asked`, `Refresh`, `What to fix` |
| `tasks` | the mapped `title`, `document_asked`, `project`, `area`, `status` and, with Factories on, `factory` of `notion.tasks.properties`, each that isn't `""` |

That is every property `sync snapshot` keeps of a reply (§5.14.10) and `sync plan` reads. A property of another kind (a rollup, a formula, a relation the plan doesn't compare) is never asked for. The two `ready` queries of a catch-up (`meetings.ready`, `inbox.ready`) and the pages read by id are not covered: they are read as before.

**How the skill uses it.** For each database it queries, it passes as the query's `filter_properties` the ids of the listed properties that the data source has (read from the data source's schema, `properties.<name>.id`), the title's included. A listed property the data source doesn't have is not passed: Notion refuses an unknown one (`validation_error`). It is then absent from the reply, as a column the user deleted is from a full reply, and the snapshot and the plan treat it the same way: a property missing from a row "was not read and is not compared" (§5.14.1), never read as empty. A connector whose query tool takes no `filter_properties` queries without it: the reply is whole, and the snapshot and the plan are the same.

The human output is one line per database: `<key>: <name>, <name>, …`.
