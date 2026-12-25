---
name: brain-connect-notion
description: Connect the brain to the user's Notion space, duplicated from the Notion template or built from the notion/ prompts, and switch its modules. Use when the user says "connect the brain to Notion", "which modules do I have?", "turn on documents", "turn on factories", "turn planning off", "make a database for …", "connect my Reading list database", "others can edit my Notion space", after building the Notion space, when Notion is unreachable, or when a skill reports a Notion database is not configured or a module is off. Gives the agent access to Notion, finds its databases, checks their properties, stores their ids and the template version in brain.json, maps the Tasks database and records the owner's identities. Modules are Domains, Orgs, Documents, Reports, Tasks, Planning and Factories; turning one on walks the user through its Notion steps. Changes Notion only after a yes.
---

# Connect the brain to Notion

Find the user's Notion databases and record their ids in `brain.json` (decision 0015). This skill **only reads Notion**, but for what it asks first: a property on the user's own tasks database, the Factories module's agent steps, and the user's own databases. It writes `brain.json` through `brain config set`, and, only in step 6 and only with the user's answer as their approval, the owner's identities: an owner-ruling source note, plus either alias proposals on the owner's person note (applied in chat) or a new person note.

Run CLI commands as `brain <command> --brain <brain> --json`. If `brain` isn't found, install it with `npm install -g ultimate-brain`, then retry. Before writing, read `.agents/write-path.md`.

**Where the Notion files are.** The checklist, the build prompts, each module's steps, the migrations and the space design install with the CLI. `brain status` reports their folder as `product.path`: every `notion/…` and `docs/notion-space-design.md` path in this skill is under it. Read them there, and give the user the full path (`<product.path>/notion/modules/documents.md`), never a bare `notion/…` they can't find.

## Procedure

0. **Modules** (decision 0048), at the first connection, when the user hasn't chosen yet. In guided setup (the brain-setup skill) the user chose them on its settings screen: skip this step. Run `brain modules` and show the checklist, with what each module adds and its default:

   ```
   Core (always on): Inbox, Meetings, Projects, Areas, People
   [ ] Domains: group Areas by work or life context (its database is in every space)
   [x] Orgs: client and partner organizations
   [ ] Documents: keep a document, or part of one, as a page
   [ ] Reports: ask the brain in the Inbox, get a report in Documents you can refresh (turns Documents on too)
   [ ] Tasks: action items as Notion tasks
   [ ] Planning: Goals and Key Results
   ```

   Ask once: "Keep these, or change some? (e.g. "add documents")". Write each change with `brain modules on|off <module>`. A space duplicated from the Notion template already holds every module's databases (its top page has a Template version line in its System callout, step 4a), so the choice is only on or off: there are no Notion steps to walk through. The steps below look only for the databases of modules that are on; a database that exists for a module that is off is reported ("Goals found; Planning is off: say "turn on planning" to use it"), and its id is still stored.
1. **Check access.** The Notion connection (MCP) must reach the user's workspace. Search for the page **"Brain Data"** (**"Datos del cerebro"** in a Spanish space):
   - **No Notion tools in this session:** the agent isn't connected to Notion. Give the user the steps in "Connect your agent to Notion" below for the agent they are using, and stop.
   - **Not found:** the connection can't see the page. With the hosted Notion MCP, the user's own Notion account must have access to Brain Data; with an integration token, open Brain Data in Notion → `•••` → **Connections** → add the integration. When the user has no space yet, give the link to duplicate the Notion template from `<product.path>/notion/TEMPLATE.md` (**Link in Spanish** when `settings.language` is `es`; "set up my brain" walks through it), or name `<product.path>/notion/CHECKLIST.md` for someone who prefers to build it. Then stop.
   - **More than one:** ask which one.
2. **Find the databases.** List the Brain Data page's child blocks; each `child_database` has a title. Match the titles exactly. **Titles in Spanish** (Áreas, Proyectos): follow [references/spanish-space.md](references/spanish-space.md), which writes `notion.language` before any id.

   | Title | `brain.json` key |
   |---|---|
   | Areas | `areas` |
   | Goals | `goals` |
   | Key Results | `key_results` |
   | Projects | `projects` |
   | Meetings | `meetings` |
   | People | `people` |
   | Domains | `domains` |
   | Orgs | `orgs` |
   | Inbox (called Capture Inbox before 0.3.0) | `inbox` |
   | Documents (called References before migration 0010) | `documents` |
   | Tasks | `notion.tasks.database` (below) |
   | Factories | `factories`, only with the Factories module on; with it off, leave the database alone without a word (linking a repo offers it) |

   A missing database is reported, not invented. **Review, Decisions and Questions** were retired in 0.16.0 (decisions 0096, 0099): never store one. When the space still has them, name the 0.16.0 Notion migration (run with `brain-notion-change`), which reads them once and archives them; decisions and questions show in the project's Brief, and a question you follow up is a task with Kind Question. A **Concepts** database in the space predates 0.9.1 (decision 0071): never write it in `brain.json`; name `notion/migrations/0018-concepts-become-documents.md` (run with `brain-notion-change`), which moves what it held to Documents and retires it. **Domains** is expected in every space, with the module on or off (decision 0065): when it is missing, the space predates 0.8.1, so name `notion/migrations/0014-domains-database-in-every-space.md` (run with `brain-notion-change`). A missing database of a module that is on is the module's Notion steps still to do ("Turning a module on" below); the brain works without it, and the skills that need it say so.
3. **Check each database** (read-only). Retrieve the database, then its data source (current Notion API: a database has `data_sources`, and its properties live on the data source). Check that every property in docs/notion-space-design.md §3 for that database exists with the right type: relations point to the right database, and selects have the listed options.
   - Report each difference as `Database · Property: expected …, found …`.
   - Report two select options that share an id, and suggest deleting and re-adding the option by hand.
   - **Workflow settings** (decision 0059, docs/notion-space-design.md §3.19): Projects and Areas each have **Workflow** (select: Standard, Connected), **Work type** (select: Software, General), **Logging level** (select: Tasks only, Tasks + final outputs, Full durable record, Custom) and **Log artifacts** (multi-select: Briefs, Plans, Specifications, Decisions, Final deliverables), in every space. Compare names and types exactly and option labels case-insensitively. When they are missing, the space predates 0.9.0: name `notion/migrations/0015-workflow-settings-on-projects-and-areas.md` (run with `brain-notion-change`). The brain works without them; only connecting work to Notion needs them. They are read by name, so nothing goes in `brain.json`, and this skill never reads or sets their values.
   - **Don't fix anything in Notion.** Structure changes go through the `brain-notion-change` skill (decision 0022).
4. **Store the ids.** For each database found, run `brain config set notion.databases.<key> '"<database id>"'`. Store the **database** id, not the data source id; skills resolve the data source when they query.
4a. **Template version** (decisions 0078, 0085). Read the text of the space's **top page** (the page the user duplicated, "Ultimate Brain": Brain Data's topmost parent page), including the blocks inside its callouts and its columns, for the line `Template version: NNNN` (four digits). In the template it is a line of its own in the **System** callout, which holds the links to Brain Data, Archive, How it works and Skills (System is not a page there). To match, split each block's text at its line breaks, so a line within a block counts like a block of its own; remove the whitespace and the inline-code backticks around each line; what is left must be exactly `Template version: ` followed by four digits, nothing before or after. Found: run `brain config set notion.template_version '"NNNN"'`, unless the stored value is already that one or higher (brain-notion-change keeps it current after a migration). Not found (a space built from the prompts, or made before the template existed): leave the key absent and say the version is unknown, so `brain upgrade` can't name the Notion migrations the space needs; never guess it.
5. **Tasks** (decision 0018):
   - **The default Tasks database on Brain Data:** set `notion.tasks.database` to its id. The template's mapping (Name, Status, Due, Project, Area, Meeting, Source, Brain ID) already matches it; set `notion.tasks.status_type` to `"status"` with `brain config set` when it's absent or different (its Status is Notion's built-in type; a brain made before 0.3.2 has no such field), and check `notion.tasks.properties.source` is `"Source"` when the database has that relation (built from 0.3.0 on, or after migration 0005), and set it to `""` when it doesn't, so sync never writes to a missing property.
   - **The user's own tasks database:** ask which one, read its properties, and propose a mapping for `title` (required), `status`, `due`, `project`, `area`, `owner`, either `meeting` (a relation to Meetings, preferred) or `meeting_url` (a URL property), and `source` (a relation to the Inbox, optional: the backlink for the owner's tasks from documents and emails).
     - Ask each question below once; again only when the user asks to change the mapping.
     - Show the mapping and get a yes before running `brain config set notion.tasks '<json>'`.
     - Ask which status means closed without doing the work (default `Won't Do`). If the user names an existing option, set `notion.tasks.wont_do_status` to that name. If none exists, leave the default mapping and explain that a dropped status can be added by hand; do not rename unrelated statuses.
     - Also set `new_task_status` to the status option new tasks should get, and `status_type` to the mapped Status property's type: `status` (Notion's built-in Status) or `select`. Always set it: absent means `select`.
    - **Kind** (decision 0099; spec/setup.md §6.2.1), once, in the same questions: when the database already has a select named Kind with the options Task, Question and Risk, map it without asking. Otherwise ask: "Add a Kind property (Task, Question, Risk) to your tasks database, so the questions and risks you track can be filtered? a) yes, add it (recommended) b) no: their titles will start with *Question:* or *Risk:*". On a), add the select through the MCP and read it back, then `brain config set notion.tasks.properties.kind '"Kind"'`. On b), or when the write fails, leave `kind` as `""`: a tracking task's title then carries the prefix.
    - **Document asked and Keep as document** (decision 0100), once, in the same questions: [references/modules.md](references/modules.md), "Document asked on the user's own tasks database".
    - **People** (decision 0119 §4; spec/setup.md §6.2.4), once, in the same questions, only when `owner` is mapped to nothing: "Add a People relation to your tasks database, so a task where you wait on someone names them? a) yes, add it (recommended) b) no". On a), add a relation to the brain's People database (two-way, People · Tasks) through the MCP and read it back, then `brain config set notion.tasks.properties.owner '"<its name>"'` and `brain config set notion.tasks.owner_type '"relation"'`. On b), or when the write fails, `owner` stays `""`. An `owner` already mapped (a person or text property) is kept and not asked about.
    - **Agent** (decision 0133 §7), once, in the same questions: [references/modules.md](references/modules.md), "Agent on the user's own tasks database".
   - **Kind on the default Tasks database** (spec/setup.md §6.2.1): it must have **Kind**, a select with the options Task, Question and Risk. Found: `brain config set notion.tasks.properties.kind '"Kind"'`. Missing, or missing an option: name what is missing and the 0.16.0 Notion migration that adds it (run with `brain-notion-change`); this step isn't done until it passes.
   - **People on the default Tasks database** (spec/setup.md §6.2.4), in the same pass: a relation named **People** to the People database. Found: `brain config set notion.tasks.properties.owner '"People"'` and `brain config set notion.tasks.owner_type '"relation"'`. Missing: name it and the 0.19.0 Notion migration 0032 that adds it; nothing waits on it, `owner` stays `""` until then.
   - **Agent on the default Tasks database** (spec/setup.md §6.2.5), in the same pass: a select named **Agent** with the option Brain. Found: `brain config set notion.tasks.properties.agent '"Agent"'`. Missing: name it and the 0.23.0 Notion migration 0034 that adds it; nothing waits on it, `brain config set notion.tasks.properties.agent '""'` until then (tasks for the brain stay off).
   - **Document asked on the default Tasks database** (spec/setup.md §6.2.2), in the same pass: it must have **Document asked** (a checkbox) and **Keep**, the button labelled Keep as document that ticks it (a button property; docs/notion-space-design.md §3.14). Found: `brain config set notion.tasks.properties.document_asked '"Document asked"'`. Missing: name it and the 0.16.0 Notion migration that adds them, as for Kind; this step isn't done until it passes. Neither needs the Documents module to be mapped, but a task is kept only with Documents on.
   - **Domain** *(Domains on)* **and Factory** *(Factories on)* on either database: [references/modules.md](references/modules.md), "Domain on Tasks" and "Factory on Tasks".
   - **No tasks database:** leave `notion.tasks.database` empty. The ingest then lists action items in its report instead.
6. **Your identities** (decision 0037), when `brain.json` has no `owner.person`. Ask once: "Which names and work email addresses do you appear under in meetings, documents and emails?" Find the owner's person note in `brain index --json` by the owner name in `brain.json` and its aliases. Then:
   - add each name and email the note doesn't list yet as an alias, with one `add_link` proposal per value (`field: aliases`, `why` = the user's answer, `source` = an owner-ruling source as in brain-ingest references/extraction.md, "Owner rulings"); the CLI groups them into one proposal, which the user approves here in chat with one yes (brain-apply). In a catch-up, the answer to its batch question is that approval: apply them with `decided_by: chat` without asking again;
   - run `brain config set owner.person '"<per- id>"'`.
   - No person note yet: create it with `brain note new` (a `person` with `title` = the owner name and the answer as `aliases`, citing the owner-ruling source), then set `owner.person`.
6a. **Who can edit the space** (decision 0181 §5, §9), when `brain config get notion` shows no `shared`. Ask once: "Can anyone else edit your Notion space? (yes / no) If they can, a ticked change to a fact in your weekly row waits until you confirm it in a session." In Spanish: «¿Alguien más puede editar tu espacio de Notion? (sí / no) Si es así, un cambio a un dato que esté marcado en tu fila semanal espera a que lo confirmes en una sesión.» Then `brain config set notion.shared true` or `false`. Never guess it from Notion's members. No clear answer: store nothing; it counts as shared, and the catch-up asks when a ticked fact waits. When the user says later that this changed ("my assistant can edit it now", "only I can edit it now"), set it, commit `connect: who can edit the Notion space`, and say in one line what changes.
7. **Verify.** When Tasks is on and its database and status property are mapped, retrieve the mapped Tasks data source and collect the names of the mapped status or select property's options. Write a temporary JSON snapshot with `database` (the mapped database id), `property` (the mapped status property name), `as_of` (the retrieval timestamp) and `options` (the option names). Run `brain status --tasks-schema <snapshot> --json` and report its `tasks_status_note` if present. Explain that the user can add the mapped option by hand in Complete, or map an existing closed-without-doing option with `brain config set notion.tasks.wont_do_status`; the names-only snapshot cannot check its group. If Notion cannot be read, run `brain status` without a snapshot and say the option was not checked. Otherwise run `brain status`. `notion.configured` lists the keys you set, and `notion.tasks_database` is true when Tasks is set. Then run `brain lint`: its `brain-config` rule validates the whole file.
8. **Commit** in the brain repo: `connect: Notion databases`.
9. **Report:**
   - the databases connected, and the template version (or that it is unknown);
   - anything missing or different from the design (step 3);
   - the modules on, and those with a database still missing;
   - what to do next: build the Notion space's missing parts, or run `brain-sync` to import the rows you already created in Notion (0021), then ingest reviewed meetings.

## Turning a module on or off

When the user asks ("turn on documents", "turn planning off", "which modules do I have?"), outside the procedure above:

1. **List:** `brain modules`. Report each module as on or off; for one that is on, its `missing` databases.
2. **Off:** `brain modules off <module>`, commit `modules: <module> off`. Say what stops: "Planning off: catch-up no longer reads Goals or Key Results. Nothing is deleted; turn it on again any time." Nothing changes in Notion.
3. **On:** `brain modules on <module>`. Then check what Notion still needs. With `notion.template_version` set, the space was duplicated from the Notion template, which holds every module's databases, properties and buttons: check only that the module's databases are found and stored (steps 2 to 4), and walk through nothing unless step 3 finds a difference. `missing` lists only the module's empty database ids, so it can't tell whether the module's properties, relations and buttons exist (and Reports has no database at all): read the databases `notion/modules/<module>.md` touches (step 3 above) and compare them with the file's steps, through each step's Verify item.
   - **Everything there:** commit `modules: <module> on`, and say what the next catch-up does with it.
   - **Something missing** (a database, a property, a relation, a button): walk the user through `<product.path>/notion/modules/<module>.md`, from its first step that isn't done, step by step: the Notion AI prompts they paste, the buttons and layouts they set by hand, then find the new database under Brain Data (step 2 above), check it (step 3) and store its id with `brain config set notion.databases.<key> '"<id>"'` (Tasks: step 5). This skill doesn't build anything in Notion itself (decision 0022), except a step the file marks for the agent. Run `brain modules` again (`missing` is empty) and the file's Verify list. Commit `modules: <module> on`.
   - **The user stops halfway:** the module stays on with a part missing; with a database id missing, its notes are skipped with `DATABASE_NOT_CONFIGURED` until the id is set, and a missing property or button means the requests it carries never arrive. Say so, and that "turn on <module>" picks up where they left off.
   - **"Turn on domains"** also looks at Domain on Tasks and says the line for Home's Domains callout; **"turn on factories"** gives each linked folder its row and overview: [references/modules.md](references/modules.md), "Domains turned on" and "The Factories module".
4. **Report** in three lines: what changed, what still needs them in Notion, and the next step.

## The user's own databases

When the user asks for a database, a tracker or a "space", wants to connect a database of theirs, or asks about or changes a row in one: [references/databases.md](references/databases.md).

## Connect your agent to Notion

The agent reads and writes Notion through a Notion MCP server (decision 0015). Give the user the steps for their agent; they run them in their own terminal, then restart the agent in the brain folder.

**Hosted Notion MCP (recommended).** Notion runs it; the user signs in with their Notion account, and the agent can reach what that account can.
- **Claude Code:** `claude mcp add --transport http notion https://mcp.notion.com/mcp`, then in Claude Code run `/mcp`, choose notion and sign in.
- **Codex:** add to `~/.codex/config.toml`:
  ```toml
  [mcp_servers.notion]
  url = "https://mcp.notion.com/mcp"
  ```
  then run `codex mcp login notion` and sign in.

**Integration token (access limited to Brain Data).** For users who want the agent to see only the brain's pages. Notion no longer maintains this server, so prefer the hosted one.
1. Open notion.so/profile/integrations, create an internal integration for the workspace, and copy its secret (`ntn_…`) from its Configuration tab.
2. Open **Brain Data** → `•••` → **Connections** → add the integration. Do the same for the **How it works** page if the user wants the agent to update it.
3. Add the server, with the secret in place of `ntn_…`:
   - **Claude Code:** `claude mcp add notion --env NOTION_TOKEN=ntn_… -- npx -y @notionhq/notion-mcp-server@2.6.1`
   - **Codex:** `codex mcp add notion --env NOTION_TOKEN=ntn_… -- npx -y @notionhq/notion-mcp-server@2.6.1`

The version is fixed. For one added earlier without a version, remove it (`claude mcp remove notion` or `codex mcp remove notion`) and add it again.

The secret is a password: the user types it in their own terminal, never in the chat.

## Re-running

Re-running is safe: correct ids are left alone, and changed ones are updated. If an id changes for a database the brain has already published to, warn the user: the notes keep their old page ids, and the next sync reports `NOTION_ID_MISMATCH` for them.
