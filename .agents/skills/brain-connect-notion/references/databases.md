# The databases you keep

A database of the user's own (clients, a reading list) is **known** to the brain: listed in `brain.json` `databases`, placed under an Area or a Project, and read only when it is connected and switched on. It is never copied. The contract is spec/capture-and-review.md §14.9, the command spec/cli.md §5.47 (`brain database`). Only that command writes the list: `config set` refuses it.

Read "The smallest structure first" when the user asks for a database, a tracker or a space. For a database that exists, go to "Connect it".

## The smallest structure first (decision 0138 §1)

Before you make anything new, look for the smallest thing that already carries the work. Offer it **once**, in one line with its reason: "Tasks already holds this, with a view *Reading list*. Use that, or make the database?" A no isn't asked again. When nothing smaller fits, make what was asked with no extra question.

**One question first, only when the request doesn't say:** what repeats? A new row each time (a client, a book), or a new run of the same steps (a monthly report)?

| They want | Look at, in this order |
|---|---|
| A new kind of thing to keep | 1. a database that already holds it: the brain's own, or one under "Your structure" in the brain's AGENTS.md. 2. a view or a template on one of those; a new property only on a database of theirs whose line says the brain may write. 3. a new database, under its Area or Project |
| A process that repeats | 1. a line in "My rules" in the brain's AGENTS.md, when it is how the agent should work. 2. a Factory ([modules.md](modules.md)), when it makes files in a folder over several steps |
| A "space" for something | an Area, a Domain, a Project or a module. Never a page at the top of the space |

- **Nothing is built for a thing done once.** Do the work, and say a structure can follow if it repeats.
- Work tracked in a folder is brain-workflow's, as before.
- When the Notion MCP can't make a view or a template, name the step for the user to do.

## Make a database

1. **Its Area or Project.** When the user named none, ask, and create nothing until there is one. Never make a database or a page at the top of the space.
2. **Register it first:**
   `brain database add reading-list --title "Reading list" --app notion --area <area id> --purpose "Books and articles to read" --write no --offered`
   (`--project <id>` in place of `--area`). `--write` says whether the brain may change its rows: `no` unless the user says yes. `--offered` records the offer you make in step 6: `brain database known` doesn't.
   - `PARENT_NOT_PUBLISHED`: the Area or Project has no page yet. Publish it (brain-sync references/publishing.md), then run the command again.
   - `DATABASE_EXISTS`: it is registered already. Use that entry (`brain database show <name>`).
3. **Make it** under the page the reply gives as `parent.notion`, with that title, with `notion-create-database` on Notion's hosted connection. The local connection can't make a database: never use its `API-create-a-data-source` for one (Notion refuses it: "Use the Create Database API instead"). Go straight to "When it can't be made" and give the steps by hand. Nothing else: no call with a token of your own.
4. **Record its id:** `brain database add reading-list --id <database id>`.
5. Commit `brain.json` (`databases: add Reading list`), run `brain index`, and commit what it changed: "Your structure" now has its line.
6. Make the offer below, in the same turn.

### When it can't be made

**No create tool, or an error that says nothing was made** (a 400 such as `validation_error`, a 401, 403 or 404, a refusal): say so in one line, in plain words, never Notion's text, and give the steps in the same turn: "Notion wouldn't let me make Reading list. To make it yourself: open Personal (<its link>), type /database, name it Reading list, and send me its link. Or shall I leave it?"
- **They made it:** find it by the id in its link, or among the page's children by its title, and check it is under that page. Then steps 4 to 6. Found somewhere else: say where, and ask.
- **They leave it, or move on:** `brain database remove reading-list`, then commit `brain.json` (`databases: remove Reading list`). No entry is left without an id.

**The reply doesn't say whether it was made** (no reply in time, a dropped connection, a 409 or a 5xx): don't send it again yet. Look among the page's children (`API-get-block-children`; on the hosted connection, `notion-fetch` the page) for a database with that title. One there: it was made, so go to step 4. None: send it once more. If that fails the same way, handle it as above, and start the steps with "first look under Personal for a Reading list database".

## The one offer

For a database you just made, or one of the user's that you first meet in a session and `brain database list` doesn't hold, offer once, in one line: "Your Reading list database (under Personal): connect it so its rows you mark come in, keep it known only, or ignore it?"

| Answer | Do |
|---|---|
| Connect | the next section. One that isn't registered is first added with its `--id` |
| Known only, or no | not registered: `brain database add <name> … --id <id> --offered`. Registered: nothing more, it is known already (`brain database known <name>` for one that was connected) |
| Ignore | `brain database ignore <name>`. Not registered: add `--app notion --id <id> --title "<title>"` |

After known or ignore, run `brain switch off database:<name>`. Commit `brain.json` and run `brain index`. An entry with `offered` is never offered again, and a run without the user never offers. When the user wants an ignored database after all, run `add` with the same name and id and its Area, purpose and write setting, then connect it. A database the user made elsewhere keeps its place.

## Connect it: "connect my Reading list database"

1. **Which mode?** **Source:** the rows the user marks come in, each part with their yes. **Reference:** read live when they ask, and nothing is kept.
2. **Map it,** once, from the data source's properties: `title` (required), and those of `status`, `due`, `project`, `area` and `owner` it has. Source mode also needs `tag`, the mark: a **For the brain** checkbox. When the database has none, offer to add it, and add it through the MCP only after the yes. It is the only property the brain adds here.
3. **Show the mode, the mapping and the never lines, and ask once.** On the yes:
   `brain database connect clients --mode source --input <file>`, then `brain switch on database:clients`.
   ```json
   { "map": { "title": { "name": "Name", "id": "title" }, "status": { "name": "Stage", "id": "a%3Bc1" },
              "tag": { "name": "For the brain", "id": "x%7Cb2" } },
     "never": ["closed clients"] }
   ```
   `never` is for source mode only: what not to take, in the user's words.
4. Commit `brain.json` (`databases: connect Clients`), run `brain index`, and commit what it changed.

**In source mode** the marked rows come in as brain-ingest references/pull.md says, at each catch-up.

**"Stop reading my Clients database":** `brain switch off database:clients`, then commit `brain.json`. The mapping stays.

## Correct or remove one

**"Move my Clients database to Personal", "rename it", "the brain may write to it":** after the user's yes, `brain database change clients --area <area id>` (or `--project <id>`, `--title "<title>"`, `--purpose "<text>"`, `--write yes|no`). The mapping, the tag check and the switch stay, and nothing in Notion changes: a new title is the brain's name for it. Commit `brain.json` (`databases: change Clients`), run `brain index`, and commit what it changed. The next pull files its rows under the new Area.

**"Take my Clients database off the list":** after the yes, `brain database remove clients`. Its switch goes with it. The captures, sources and notes it brought in stay, and nothing in Notion changes. Commit `brain.json` (`databases: remove Clients`), run `brain index`, and commit what it changed. A removed database may be offered again when you next meet it; when the user never wants it offered, use `brain database ignore` instead.

## Read one in reference mode

When the user asks something it holds ("what stage is Acme in?"):
1. `brain switch check database:<name>`; off: say its message and stop.
2. `brain database show <name>`: pass its `read.filter_properties` to the query and read nothing else, in that database only.
3. Answer and say where it is from: "Your Clients database says Proposal, read now." Keep nothing of it: no source, note, file or log line. It is never a note's evidence, and never stands in for what the brain withholds. What should last becomes a capture, after the user's yes.

**Notion's `validation_error`:** a mapped property is gone. Say the mapping is out of date, offer to map it again, and read nothing meanwhile. A database that is known only is never read: offer to connect it when the user asks about it.

## Change a row

Only with `write: yes` on its entry, in a session, after a yes to the exact change: "Clients · Acme · Stage: Proposal → Won. Write it?"
1. Read the value again just before writing. If it changed, show the change again and ask again.
2. Write that one value through the MCP.
3. `brain log row-write - database=<name> role=<role> outcome=<written|changed|declined|failed>`, never a value or the row's title, then commit the log.

With `write: no`, say the database is read-only for the brain, and change nothing.
