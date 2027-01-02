# The surface your own skills and Factories rely on (contract, decision 0123 §6)

**Status:** contract for 0.21.0, written in CC-455 and built in CC-456.

Your own skills ([skills-delivery.md](skills-delivery.md) §13) and your Factories call the brain by names: a command, a field of its answer, a field of a note, a property in Notion. This file lists the names they may use, and §2 lists every change to one. A listed name is removed, renamed or given another meaning only with a line in §2, in the same PR. A name that isn't listed can change in any release without one.

What each name means is in the contract of its command ([cli.md](cli.md) §5), [schema.md](schema.md) and [notion-space-design.md](../docs/notion-space-design.md) §3. How a skill of yours may use them is skills-delivery.md §13.6.

## 1. The names

### 1.1 Commands

**Every command of cli.md §4.1's two lists, by its name.** Of their options, those this section names, and `--brain` and `--json`. An added command, or an added option, is no change.

### 1.2 The JSON fields

Of every command run with `--json`: `ok`, `command`, `brain`, `data`, `warnings[].code`, `warnings[].message`; on a failure `error.code`, `error.message`, `error.details`; and the exit codes of cli.md §3.4. Of `data`, with `[]` for each entry of a list:

| Command | Fields |
|---|---|
| `status` | `schema_version`, `owner`, `modules`, `settings.publish`, `settings.push`, `notion.configured`, `notion.missing`, `index_stale`, `attention.warnings`, `branch.working`, `branch.on_working`, `skills.state`, `product.path` |
| `query --candidates` | `candidates[].id`, `.type`, `.title`, `.summary`, `.path`, `.date`, `.lifecycle`, `.assessment`, `.superseded_by`, `.snippets[].text` |
| `query --read` | `notes[].id`, `.type`, `.title`, `.path`, `.date`, `.lifecycle`, `.assessment`, `.frontmatter`, `.body`, `.restricted`, `.status` |
| `recall --search` | `results` |
| `recall --list` | `memories`, `rules` |
| `id new` | `ids`, `type` |
| `note new --input` | `created[].id`, `.path`; `skipped` |
| `proposal new --input` | `created[].id`, `.kind`, `.target`, `.path`; `skipped` |
| `proposal list` | `proposals[].id`, `.kind`, `.title`, `.target`, `.status`, `.path` |
| `proposal list --waiting` | `waiting[].id`, `.kind`, `.title`, `.target`; `counts.waiting` |
| `index` | `stale`, `written` |
| `views` | `written`, `errors` |
| `lint` | `errors`, `warnings`, `issues[].rule`, `.severity`, `.path`, `.line`, `.message` |
| `log` | `line`, `path` |
| `log find` | `lines[].at`, `.op`, `.id`, `.pairs` |
| `factory list` | `factories[].id`, `.name`, `.area`, `.projects`, `.archived` |
| `factory read` | `found`, `plan.items`, `plan.counts`, `plan.percent`, `changed` |
| `database list` | `databases` |

A copy of a product skill uses more fields than these. What the product changed in them reaches you as the difference your upgrade shows (`brain skills changes`, cli.md §5.52), since the product's own skill changed with them.

### 1.3 The frontmatter fields of a note

As `query --read` returns them in `frontmatter`, and as `note new` takes them:
- **every note:** `id`, `type`, `title`, `created`, `updated`;
- **knowledge notes:** `summary`, `lifecycle`, `aliases`, `tags`, `area`, `projects`, `sources`, `relations`, `facts`, `timeline`, `notion`, `notion_fields`;
- **by type:** area `domain`; goal `why`; project `goal`, `client`, `people`; person `org`; meeting `date`, `attendees`, `source`, `decisions`, `questions`; decision `date`, `assessment`, `decided_in`, `deciders`, `valid_from`, `valid_until`; question `kind`, `raised_in`, `answer`; reference `origin`; source `source_key`, `kind`, `captured`, `summary`, `digest`;
- **in an entry of `timeline`:** `field`, `value`, `from`, `until`, `learned`, `source`, `assessment`.

### 1.4 The Notion property names

Who owns each is in notion-space-design.md §2 and §3. The names of Tasks are the default database's; with your own, `brain.json` `notion.tasks` maps them.

| Database | Properties |
|---|---|
| Areas | Domain, Goals, Projects, Meetings, Documents, Inbox, Tasks, Archived |
| Goals | Why, Deadline, Status, Area, Key Results, Projects, Progress, Archived |
| Projects | Status, Priority, Dates, Area, Goal, Client, People, Meetings, Documents, Inbox, Tasks, Key Facts, Archived |
| Meetings | Name, Date, Attendees, Project, Area, Brain Status, Ingested At, Tasks |
| People | Role, Org, Email, Projects, Meetings, Sources, Tasks |
| Orgs | Relationship, People, Projects, Website, Archived |
| Inbox | Name, Kind, Summary, Project, Area, Brain Status, Document asked, Only keep, Documents, People, Report, Tasks |
| Documents | Project, Area, Sources, Origin, Task |
| Tasks | Name, Status, Due, Project, Area, Meeting, People, Kind, Factory |
| Factories | Name, Area, Projects, Tasks, Workflow, Archived |

**The guide for any AI** ([notion/guide-pages.md](../notion/guide-pages.md), 0.26.0) names databases, properties and options too, for an AI that reads the user's Notion and has no command. A PR that renames one of them changes that text in both languages (`tests/notion-guide-pages.test.ts` compares them with the manifest). It is no line of §2: that table is for what your own skills and Factories call.

### 1.5 The skills (0.26.0)

`brain-apply`, `brain-catch-up`, `brain-connect-notion`, `brain-howto`, `brain-ingest`, `brain-query`, `brain-reflect`, `brain-repos`, `brain-setup`, `brain-sync`, `brain-tasks`, `brain-weekly-review`.

A skill or a Factory of yours may send the agent to one of them by its name. What is inside one, its references included, isn't listed.

**Retired in 0.26.0 ([0194](../decisions/0194-what-leaves-in-0-26-0.md) §2 and §3).** The pack command and the Claude Desktop extension and local server leave the installed surface. For “make my context pack”, offer the [guide for connecting a chat app to Notion](../docs/chatgpt.md). Keep previously exported files and captures. The forward upgrade checks the legacy capture queue before writing ([upgrade](cli/upgrade.md) §5.15).

### 1.6 Rules loaded at the start of a session (0.26.0)

The installed `AGENTS.md` rules block carries the fixed rules and defaults of decision [0196](../decisions/0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md). First-write procedures and product-file handling live in `.agents/write-path.md`. The start of a write still loads that entire file. Product upgrades replace the managed block and write path, keeping the owner's rules below the block.

The shorter block ships only after comparison on the same packages apart from their rules text, using one model per agent for both texts. If a scenario that passed on the full text fails on the shorter text, keep the full block with the 0.26.0 corrections. On acceptance the measured size of the shorter block becomes its cap.

## 2. The changes

**This table only grows:** a line is added in the PR that makes the change, and is never edited or removed. 0.21.0 is where it starts, and 0.26.0 has the first lines (skills-delivery.md §9.15).

| Release | Kind | Command or database | Old name | New name | What to do |
|---|---|---|---|---|---|
| 0.26.0 | skill | - | ultimate-assistant | brain-tasks | Name brain-tasks instead. |
| 0.26.0 | skill | - | brain-workflow | brain-tasks | Name brain-tasks instead. |
| 0.26.0 | skill | - | brain-workflow-adopt | brain-tasks | Name brain-tasks instead. |
| 0.26.0 | skill | - | brain-notion-change | brain-connect-notion | Name brain-connect-notion instead. |
| 0.26.0 | skill | - | brain-grilling | brain-query | Name brain-query instead. |
| 0.26.0 | skill | - | brain-to-questionnaire | brain-query | Name brain-query instead. |
| 0.26.0 | skill | - | brain-research | brain-query | Name brain-query instead. |
| 0.26.0 | skill | - | brain-wait-what | none | Take the name out: the brain's rules do this without a skill. |

- **Release:** the first one with the change. **Kind:** `command`, `option`, `field`, `frontmatter`, `property` or `skill`. **Command or database:** where the name is used; `-` for a command, for a skill, and for a field of every note.
- **New name:** what replaces it, or `none`. A name that stays but means something else is a line too, with the same new name.
- **What to do:** one sentence, shown to you as it is.

An example, in a release that doesn't exist: `| 9.9.0 | field | proposal list --waiting | counts.waiting | counts.open | Read counts.open; it also counts held decisions. |`

## 3. The check before an upgrade

`brain upgrade`, dry run included, reads your skills and Factories for the old names of §2 before it writes anything. What it does with a find is cli.md §5.15.1: a skill's old name is listed and the upgrade goes on, any other stops it.

**The lines that apply** are those whose release is later than the brain's recorded version (cli.md §5.15.1) and no later than the running one; with no recorded version, every line up to the running one. A candidate counts as its release when it runs (0.22.0-rc.1 reads 0.22.0's lines). With none, nothing is read.

**What is read,** as text, files up to 1 MB that are UTF-8:
- each skill of yours: every file of every folder in the two trees that isn't a product skill as pinned; your version of a product skill, and an edited one, included;
- each Factory that isn't archived, at its folder on this computer: the files Git tracks there, leaving out what its kit's `never_read` matches, the linked skills and the managed block of `AGENTS.md` and `CLAUDE.md`. In a folder without Git: `AGENTS.md`, `CLAUDE.md`, `TASKS.md` and the two skill trees. A folder that isn't here is named as not checked;
- **for a skill's old name only** (0.26.0): in the brain, the instructions you wrote: `AGENTS.md` after the rules block, `CLAUDE.md`, your sub-agents in `.claude/agents/` (not the product's two) and your commands in `.claude/commands/`, as far as Git tracks them;
- **for the folder of a skill that goes, and nothing else** (0.26.0): the files Git tracks in the brain outside the two trees, but Markdown and JSON, which are notes and records; and in each linked folder with no Factory, the files that its `patterns` let the brain read and its `never_read` doesn't.

**A name is found** when the file has, in any place:
- `command`: `brain <old name>`, as whole words;
- `option`: the option as a whole word, and `brain <its command>`;
- `field`: the last part of the old name as a whole word, and `brain <its command>`, whose options may stand anywhere in the file;
- `frontmatter`: the old name as a whole word, and `brain query`, `brain note new` or `brain proposal new`;
- `property`: the old name, exactly, and the database's name;
- `skill`: the old name as a whole word, but not as the name of the file `.claude/agents/ultimate-assistant.md`, of the sub-agent after `--agent`, of the source `agent:ultimate-assistant/…`, or of the files `.brain-workflow.json` and `brain-workflow.lock`, which keep theirs. A skill of yours that has the old name isn't a find in its own folder. **Its folder** is `skills/<old name>` with either slash, and it is found also in the files that are read for nothing else. An old name that is still a skill of yours in the brain, or in that linked folder, has its folder, so it isn't reported as gone.

Each find is `{ "where": "<your skill's name, or the Factory's>", "path", "line", "release", "kind", "old", "new", "do" }`, one per file and changed name, at its first line. `path` is relative to the brain or to the Factory's folder.

**Its limits.** It matches words and runs nothing. A script that builds a command's name from parts, or that reads the field in another file than the one that calls the command, isn't found; a word that is there for another reason is. **An old skill's name stays unseen,** and the upgrade says nothing of it, in:
- a linked folder's file that the link's `patterns` leave out or its `never_read` matches, such as a script at the top of a folder linked for `docs/**`: a link says what the brain may read, and an upgrade doesn't read more;
- a linked folder's file that names the skill without its path, when the folder has no Factory;
- a file Git doesn't track, a folder no brain is linked to, and instructions kept for the whole computer, such as `~/.claude/`.

It reads a Factory's files only to match them: none of their text is printed or kept.

## 4. The test

A test holds the names and this file together, and fails when one changes alone (`tests/surface.test.ts`):
1. **The code's lists equal this file's** (`src/lib/surface.ts` with §1 and §2), as `command-lists.ts` equals cli.md §4.1. The package ships no spec, so the code's copy is what the upgrade reads.
2. **Real output has every listed field.** Each command of §1.2 runs on a synthetic brain that is a Git repository and has an entry in every list, and each field of its row is in what it printed. A list in the code can't vouch for itself.
3. **The frontmatter fields are in `note.schema.json`,** under the type named.
4. **The properties are in notion-space-design.md §3,** under the database named.
5. **The skills of §1.5** are the folders of the snapshot.
6. **The table only grows:** against the last released tag, every line of §2 is there unchanged, and each name of §1 that was there and isn't now is the old name of a line. Where the tags aren't fetched, the test says it was skipped; CI fetches them.
