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
  },
  "since": { "areas": "2026-12-05T08:47:00Z", "goals": null, "tasks": null } } }
```

**`databases`** has one key per database a pull reads (§5.14.1, brain-sync Pull step 2), by its snapshot key: each of `areas`, `projects`, `people`, `inbox`, `domains`, `orgs`, `documents`, `goals` and `key_results` that §5.14.10's table expects, and `tasks` when Tasks is on and `notion.tasks.database` is set. A database not configured or whose module is off has no key. Each list holds, in this order and without repeats:

The lists come from [the manifest of the Notion space](../notion-manifest.md) (§4): each database's `pull`, each property by its label and then its former labels (Documents' `Refresh asked`, then `Refresh`, its name before migration 0010). Lifecycle is only on People and Documents; Domains, Areas, Goals, Projects and Orgs have none (`note-new`). The table below is generated (`npm run manifest`), with every module on:

<!-- generated: notion manifest, pull -->
| Database | Properties |
|---|---|
| `areas` | `Name`, `Summary`, `Brain ID`, `Domain`, `Archived` |
| `documents` | `Name`, `Summary`, `Lifecycle`, `Brain ID`, `Project`, `Area`, `Accepted`, `Refresh asked`, `Refresh`, `What to fix` |
| `domains` | `Name`, `Summary`, `Brain ID`, `Org`, `Archived` |
| `goals` | `Name`, `Summary`, `Brain ID`, `Why`, `Deadline`, `Area`, `Status`, `Progress`, `Archived` |
| `inbox` | `Brain ID`, `Document asked`, `Only keep`, `Refresh asked`, `Refresh`, `What to fix` |
| `key_results` | `Name`, `Kind`, `Goal`, `Start`, `Current`, `Target`, `Unit`, `Done`, `Due` |
| `orgs` | `Name`, `Summary`, `Brain ID`, `Relationship`, `Website`, `Archived` |
| `people` | `Name`, `Summary`, `Lifecycle`, `Brain ID`, `Role`, `Org`, `Email` |
| `projects` | `Name`, `Summary`, `Brain ID`, `Key Facts`, `Area`, `Goal`, `Client`, `People`, `Status`, `Priority`, `Dates`, `Archived` |
<!-- end generated -->

`tasks` holds the mapped `title`, `document_asked`, `project`, `area`, `status` and, with Factories on, `factory` of `notion.tasks.properties`, each that isn't `""`: the user maps a Tasks database's properties, so the manifest gives it no list.

That is every property `sync snapshot` keeps of a reply (§5.14.10) and `sync plan` reads. A property of another kind (a rollup, a formula, a relation the plan doesn't compare) is never asked for. The two `ready` queries of a catch-up (`meetings.ready`, `inbox.ready`) and the pages read by id are not covered: they are read as before.

**How the skill uses it.** For each database it queries, it passes as the query's `filter_properties` the ids of the listed properties that the data source has (read from the data source's schema, `properties.<name>.id`), the title's included. A listed property the data source doesn't have is not passed: Notion refuses an unknown one (`validation_error`). It is then absent from the reply, as a column the user deleted is from a full reply, and the snapshot and the plan treat it the same way: a property missing from a row "was not read and is not compared" (§5.14.1), never read as empty. A connector whose query tool takes no `filter_properties` queries without it: the reply is whole, and the snapshot and the plan are the same. With one that takes it, a query without it is never the default (0.23.0, CC-685): whole rows are up to three times as long, and an agent's tool gives no reply above its limit (schedule.md §5.21.9).

**`also`** (0.24.0, CC-695), beside `databases` when it has `inbox`, is `{ "inbox": [...] }`: the labels in the other language of the two listed columns that limit what enters, Only keep and Document asked. The query passes the ids of those the data source has too, so that a limit written under the other name reaches the snapshot ([notion-manifest.md](../notion-manifest.md) §7). `sync pull` does this itself.

**`since`** (0.22.0, CC-268) has the same keys as `databases`. Each value is the cut-off the database is queried from, or `null` when it is read whole (§5.14, "The incremental pull"). The week since its last read in full is counted from `--now`. With a time, the skill adds `last_edited_time` `on_or_after` that time to the database's unfiltered query, and to the Inbox's `ids` query, as an `and` with that query's own filter. It also queries `asked` for the Inbox and for Documents, and then saves `since` as it came, as a file, and passes that file to `sync snapshot --since` (§5.14.10). With `null`, it queries as before 0.22.0. `tasks` is always `null`. Reading the pull record changes nothing in it, and an unreadable record gives `null` everywhere.

**A space that isn't in English** (0.24.0, CC-694; [notion-manifest.md](../notion-manifest.md) §7). `databases` holds the space's own names, and `data` has two more keys, which an English space never has: `language` (`"es"`), and `names`, one entry per database of `notion.databases` except Tasks: `{ "name": "Proyectos", "properties": { "Status": "Estado", … }, "options": { "Status": { "Active": "Activo", … }, … } }`, each English label with the space's. An agent builds from it every query and every write that a skill gives with English names, with a token or without one: each reference that has such a call says so.

The human output is one line per database: `<key>: <name>, <name>, …`, followed by ` (since <time>)` when its `since` isn't `null`.
