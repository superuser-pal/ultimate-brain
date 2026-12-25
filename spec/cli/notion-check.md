Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.56 `brain notion check`: where a Notion space differs from the manifest (0.22.0, CC-648)

```text
brain notion check --input <file|-> [--remove <page>.<tab|view>]... [--json]
```

**Decisions:** [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §9 (the brain reports where a live space differs from the manifest); [0167](../../decisions/0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md) §1 and §3 (what isn't in the manifest is yours; an upgrade leaves it in place or asks first); [0144](../../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7 (a renamed or translated field keeps its key); [0015](../../decisions/0015-notion-access-via-mcp.md) (the CLI calls no Notion).

It compares a **snapshot** of a Notion space's structure with the product's design in [`notion/manifest.json`](../../notion/manifest.json) ([spec/notion-manifest.md](../notion-manifest.md)) and says, for each difference, what it holds back. It reads one file and writes nothing: no Notion call, no file in the brain. Who made the snapshot doesn't matter: the agent through its Notion connection today (brain-notion-change, after a migration or when you say "check my Notion space"), the program with a token once CC-645 reads Notion. A reading command (§4.1), allowed while a job runs.

**Language** (0.24.0, [language.md](../language.md)): `lines` and `held` are in the language the user is spoken to in, whatever the space's is; a label is written as the space has it, and a key as the manifest has it. A line about a removal says one of three things in either language: it holds these views of yours, so ask first; what it holds couldn't be read, so ask first; or it holds nothing of yours. The skill reads `removal`, not the line.

#### 5.56.1 The snapshot

`--input` is JSON (§3.2), validated by [notion-snapshot.schema.json](../schemas/notion-snapshot.schema.json); an unknown key is `INPUT_INVALID`.

```json
{ "format": 1, "language": "en",
  "databases": [
    { "id": "<the database's id>", "title": "Projects",
      "properties": [
        { "id": "<the property's id>", "name": "Summary", "type": "rich_text" },
        { "id": "<the property's id>", "name": "Status", "type": "select", "options": ["Active", "Paused", "Done"] },
        { "name": "Budget", "type": "number" } ] } ],
  "pages": [
    { "page": "home", "views": [ { "name": "Areas", "tab": "Areas" }, { "name": "My clients", "tab": "Areas" }, { "name": "What's in my inbox?", "tab": null } ],
      "sections": ["What did the brain take in?"] },
    { "page": "projects_space", "views": null } ] }
```

| Key | Meaning |
|---|---|
| `format` | `1` |
| `language` | the label language of the space (manifest §2); absent means the language of the brain's space (`notion.language`), and `en` when it has none. A language the manifest doesn't carry is `INPUT_INVALID` |
| `databases[]` | each database read: `id` when the connection gave it, `title`, and `properties` |
| `properties[]` | `name`, `type` (the API's name, manifest §3.2), `id` when the connection gave it, and `options` (their names, in order) for a `select`, `multi_select` or `status` whose options were read; absent means not read |
| `pages[]` | each product page read, by its manifest key (`page`, manifest §3.3): `views`, each with `name` and `tab` (the tab or heading it sits in; `null` when it sits in none; absent when the connection couldn't say), and `sections`, the labels of its headings, toggles and callouts. `views` or `sections` `null` or absent: the connection couldn't read them. A `page` the manifest doesn't have is `INPUT_INVALID` |

The snapshot holds the ids of a real space, as `brain.json` does. It is read and never kept: the CLI writes none of it, and the manifest never holds an id (manifest §1).

#### 5.56.2 Which database is which

A snapshot database is the product's database `<key>` when its `id` equals the brain's id for that key (`notion.databases.<key>`, or `notion.tasks.database` for `tasks`; dashes and case ignored). When the brain has no id for a key, a database whose `title` is one of that key's labels or former labels (manifest §2) is it. Any other database is **yours** (0167 §1), a database you keep included (0134). One whose title is a retired database's label (Decisions, Questions, Review) is listed in `retired`: the product's, left from an older release, neither drift nor yours.

Only the databases of the modules that are on are expected (`modules`, spec/schema.md §12). **Tasks** is expected only for the properties `notion.tasks.properties` maps (0018): each mapped role is looked up by the name it maps (the role `title` is the manifest's `name`, `owner` is `people`, every other role has its own key), and an empty or absent role is not expected. A product database the snapshot doesn't hold is **not checked**, never missing: a snapshot may cover part of a space.

#### 5.56.3 A property

For each property of a database checked, of the module that is on and not retired, its **candidates** are the snapshot's properties of that database that have the id the brain binds it to (§5.56.5), or whose name is its label or a former label in the snapshot's language. When none has the name exactly, a name equal once case, spaces and Unicode form are set aside counts. Then:

- **No candidate: missing.** Reported by label and key, with the writes it holds.
- **One:** it is the property. If its type isn't the manifest's, it is **changed type**, and holds the same writes as a missing one. A select's options are checked when the snapshot read them: an option missing (by label or former label) is reported by key and holds the brain's writes of that option; another option is yours.
- **Two or more: ambiguous**, with the names it could be. It holds the writes that need it, and only those: the database's other properties are written as before.
- **Renamed or translated.** A candidate found by the binding whose name is no label of the property keeps the property's key and owner: it is listed under `renamed`, holds nothing and is not drift. A former label found by name is not listed: it is the property under its old name (manifest §2).

**The writes it holds:** `publish` when the brain writes it (`brain` in its `writers`), `pull` when a pull reads it (its key in the database's `pull`). A property no one but you or Notion writes holds nothing, and is still reported. Each line says it: `projects: Key Facts (key projects.key_facts) is missing: publishing Key Facts is held`; `projects: Summary (key projects.summary) is ambiguous (Summary, summary): publishing and pulling Summary are held`; `inbox: Kind has no option Weekly (key inbox.kind.weekly): publishing Kind Weekly is held`; `goals: Countdown (key goals.countdown) is missing: nothing is held`.

**Yours:** every snapshot property that is no product property's candidate. It is listed under `yours` and never as drift.

#### 5.56.4 Views and sections

For each page the snapshot holds, of a module that is on (the page's `module`, and its database's module for a template, a database's views or a row's page):

- **Views.** A manifest view is found when a snapshot view has one of its labels and sits in its tab (`tab` is the view's `block` label, or `null` for a view in no tab). A view whose `tab` is absent is matched by name alone, and its tab is **not checked**. No match: the view is **missing**; it holds no write (the brain writes no view). `views` `null` or absent: the page's views are **not checked**. A second view with the product's name and tab, and any other view, is **yours**.
- **Sections.** A manifest section is found when a label in `sections` is one of its labels or former labels, a `<placeholder>` matching any text for a `pattern` section. A section a skill appends where it is needed (`added_by: skill`) is never missing. A missing section that the brain writes holds `write`: `projects_template: the section Decision log (key projects_template.decision_log) is missing: writing Decision log is held`. `sections` `null` or absent: not checked. Any other label is yours.

A product page the snapshot doesn't hold is not checked.

#### 5.56.5 The binding: a renamed field keeps its key

The ids of your space are bound in your brain, never in the manifest: `notion.properties` in `brain.json` (spec/schema.md §12) maps `<database>` to `<property key>` to the property's id, `{ "projects": { "key_facts": "<the property's id>" } }`. A property found by its binding keeps its key and owner whatever its name, so a field you renamed or translated in Notion is still the brain's field.

The check writes no binding. It gives `binding`: the brain's `notion.properties` with the id of every property it found exactly once that has an id in the snapshot, added or corrected, and `binding_changed`. The agent saves it with `brain config set notion.properties '<binding>'` when it changed, in the session's commit, so the next rename is recognized. An ambiguous or missing property keeps the binding it had.

#### 5.56.6 Before a migration removes a view or a tab

`--remove` (repeatable) names what a migration step is about to delete, by its manifest key: `<page>.<tab>` for a tab (the part before the dot of its views' keys, home's `areas` for the tab Areas) or `<page>.<view>` for one view (`home.areas.due`). A view key is matched first; a page, tab or view the manifest doesn't have is `USAGE`. Then `removal` lists, for each:

- `yours`: the views of yours that the snapshot shows in that tab (or the view itself, when it is yours under a product name), by name;
- `not_checked`: `true` when the snapshot can't show what the tab holds (the page's views not read, or a view in it whose tab wasn't read);
- `ask`: `true` when `yours` isn't empty or `not_checked` is `true`.

With `ask` `true`, the agent doesn't delete: it names your views and asks first (0167 §1), as brain-notion-change does for any write in Notion's structure. With `ask` `false` the step goes on. *Example*, migration 0031 step 3, "Delete the tabs Areas and Projects": `--remove home.areas --remove home.projects` on a space where you added "My clients" to the Areas tab gives `{ "remove": "home.areas", "yours": ["My clients"], "not_checked": false, "ask": true }` and `{ "remove": "home.projects", "yours": [], "not_checked": false, "ask": false }`.

#### 5.56.7 Output

```json
{ "data": {
    "template_version": "0033", "language": "en",
    "checked": { "databases": ["areas", "projects"], "pages": ["home"] },
    "drift": [
      { "kind": "missing", "database": "projects", "key": "projects.key_facts", "label": "Key Facts", "owner": "brain", "held": ["publish"] },
      { "kind": "ambiguous", "database": "projects", "key": "projects.summary", "label": "Summary", "owner": "brain", "held": ["publish", "pull"], "names": ["Summary", "summary"] },
      { "kind": "missing_view", "page": "home", "key": "home.calendar.calendar", "label": "Calendar", "held": [] } ],
    "renamed": [ { "database": "areas", "key": "areas.summary", "label": "Summary", "name": "Resumen", "owner": "brain" } ],
    "yours": [ { "kind": "property", "database": "projects", "name": "Budget" }, { "kind": "view", "page": "home", "tab": "Areas", "name": "My clients" } ],
    "not_checked": [ { "kind": "views", "page": "projects_space" }, { "kind": "database", "database": "people" } ],
    "retired": [],
    "held": ["publishing Key Facts", "publishing and pulling Summary"],
    "binding": { "projects": { "summary": "<the property's id>" } }, "binding_changed": true,
    "removal": [],
    "lines": ["projects: Key Facts (key projects.key_facts) is missing: publishing Key Facts is held", "…"]
} }
```

- `drift[].kind`: `missing`, `ambiguous`, `changed_type` (with `type`, the snapshot's), `missing_option` (`key` the option's, `property` the property's), `missing_view` (`page`), `missing_section` (`page`). `held` lists `publish`, `pull` or `write`, in that order, and the top-level `held` says each in words, once.
- `yours[].kind`: `database` (`name`), `property` (`database`, `name`), `option` (`database`, `property`, `name`), `view` (`page`, `tab` when read, `name`), `section` (`page`, `name`).
- `not_checked[].kind`: `database`, `page`, `views`, `sections`, `view_tab` (`page`, `key`).
- `lines`: one per drift item, then `<n> of yours: <names>` and `Not checked: <what>` when there are any, then each removal's line: `Removing home.areas: ask first, it holds your view My clients` or `Removing home.projects: nothing of yours`. The human output prints them; nothing found prints `The Notion space matches the design.`
- Every list is in the manifest's order, then yours in the snapshot's order. The output is the same on macOS and Windows.

The exit code is 0 whatever is found: drift is a finding, not a failure.

Errors: `USAGE` (no `--input`, a `--remove` the manifest doesn't have), `INPUT_UNREADABLE`, `INPUT_INVALID` (§3.2, with pointers).

#### 5.56.8 Tests

On snapshots written by hand in the tests, never made from the manifest, so a wrong declaration can't pass by agreeing with a table made from it: a missing property by name and key with the writes it holds; a renamed and a translated field found by the binding, with their key and owner; an ambiguous field holding only its own writes; a changed type; a missing and an extra option; your property, view and section listed as yours and never as drift; a view whose tab can't be read and a page whose views can't be read, not checked; a module that is off expects nothing; Tasks by the user's mapping; the binding given back; 0031's removal of Home's Areas and Projects tabs, asking for the tab that holds a view of yours and not for the other; nothing written in the brain.
