Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.8 `brain index`

```text
brain index [--check]
```

Regenerates `index.md` exactly as schema §13 specifies (CX-04), and from 0.14.0 the structure block of the brain's `AGENTS.md` (§5.8.1, 0089). `--check` writes nothing and exits 1 if `index.md` or the structure block would change. A file whose frontmatter cannot be parsed is left out, with a warning `UNPARSEABLE` (lint reports it as an error); a duplicate ID keeps the first by path order, with a warning `DUPLICATE_ID`. Index never fails on content problems.

**Language** (0.24.0, [language.md](../language.md)): what it prints and its warnings are in the brain's language. `index.md` itself, the structure block and each file's parse error stay English.

`data` (the agent-facing index):
```json
{ "data": {
    "written": true,
    "stale": false,
    "path": "index.md",
    "counts": { "area": 1, "project": 1, "person": 2, "org": 1, "meeting": 2, "decision": 2, "question": 1, "source": 2, "view": 2, "proposal": 2, "memory": 1, "goal": 1, "reference": 0 },
    "notes": [
      {
        "id": "prj-9x4t1b7e", "type": "project", "title": "Acme website",
        "path": "projects/acme-website/project.md",
        "summary": "Rebuild of Acme's marketing website, launching February 2027.",
        "lifecycle": "reviewed", "aliases": ["acme site"], "tags": [],
        "area": "area-2m7c4h8n", "projects": [], "updated": "2026-12-03", "notion": "2c4e6a80-1b3d-4f50-9a7c-8e6d4b2a0f13",
        "fields": { "status": "Active", "client": "org-6d1f9z3k", "goal": "gol-4p9r2w6t" }
      }
    ],
    "backlinks": {
      "mtg-8c4n2p7w": [ { "type": "decisions", "source": "dec-7k2m9q4x" }, { "type": "questions", "source": "que-8n3v5x1d" } ],
      "prj-9x4t1b7e": [ { "type": "project_of", "source": "dec-7k2m9q4x" }, { "type": "project_of", "source": "mtg-8c4n2p7w" } ]
    }
} }
```

- `notes` lists **every** note (§3.7), including sources, views, proposals and memories, sorted by `path`. Keys absent in the file are `null` (scalars) or `[]` (lists). `lifecycle` is `null` for source, view, proposal.
- `fields` per type, raw values (IDs, not titles); absent → key omitted:

  | Type | `fields` keys |
  |---|---|
  | goal | `status` (`notion_fields.status`), `deadline` (`facts.deadline`) |
  | project | `status` (`notion_fields.status`), `client`, `goal` |
  | person | `org`, `role` (`facts.role`) |
  | org | `relationship` (`notion_fields.relationship`) |
  | decision | `date`, `assessment` |
  | question | `kind`, `status` (`answered`, `dropped`, `tracked` or `open`, derived as in schema §13; `notion_fields.status` until 0.16.0) |
  | meeting | `date` |
  | source | `source_key`, and from 0.20.0 `file_name` and `attached_to` (schema §4): a file attached to a row or a meeting is found by an exact match on both |
  | view | `view_kind`, `project` |
  | proposal | `kind`, `status`, `target` |
  | memory | `scope` |
  | area, reference | — (a reference's place is in `area` and `projects`, 0045) |

- `backlinks` (schema §6): computed inverses. Keyed by target id (sorted); each list sorted by `type`, then `source`. Built from relation types `about` → `mentioned_in`, `depends_on` → `needed_by`, `contradicts` → `contradicts`, `derived_from` → `used_by`, `related_to` → `related_to`, and from fields `projects` → `project_of`, `area` → `area_of`, `goal` → `goal_of`, `client` → `client_of`, `org` → `member`, `attendees` → `attended`, `decided_in` → `decisions`, `raised_in` → `questions`. The persisted pair `supersedes`/`superseded_by` is not included. Links to missing IDs are left out (lint reports them). Notes with no backlinks have no key.
- `written`: the file was rewritten (only when its bytes change). `stale`: `index.md` or the structure block is still out of date after the command, so it is `true` only with `--check`.
- `structure` (0089, §5.8.1): `{ "path": "AGENTS.md", "action": "created"·"updated"·"removed"·"unchanged"·"skipped" }`, what the command did to the structure block; with `--check`, what a run would do, and nothing is written. `skipped` comes with warning `AGENTS_BLOCK_NOT_FOUND` when there was a block to write or remove.
- Scan warnings: `UNPARSEABLE`, `NOT_A_NOTE` (no frontmatter, or no `id`), `UNREADABLE`, `SKIPPED_SYMLINK` (symbolic links are not followed), `DUPLICATE_ID`. Each names the file's path and a fixed reason, never the file's text; the commands that answer give only a count (eligibility.md §3). A leading byte-order mark is ignored.

**Restricted evidence (0055, capture-and-review §5.1; eligibility.md §6 rule 5, §8).** The index is a published surface: it describes each note in the form the exclusion rule leaves it, and every note stays listed, since it may be independently supported.
- **A note restricted whole, or with a restricted claim** (a blanked body line, a dropped timeline entry or fact: the awaiting-cleanup form of §5.13) keeps no title, alias, summary or tags. In `index.md` its line is `- (title withheld: awaiting cleanup) — <id>` followed by its per-type fields that name no content (dates, enumerations, `notion_fields` values, a live fact, and references rendered as schema §13 says), with no link, so the file name, which repeats the title, isn't shown either; it sorts as an empty title, before the titled notes of its section. A reference from another note's line to it renders its id, not its title. In the JSON index its `title`, `path` and `summary` are `null` (the file name repeats the title), its `aliases` and `tags` `[]`, and a restricted fact is left out of `fields`; the list keeps its order by the file's path.
- **A note whose only change is a dropped `summary`** (it rests on a changed input it isn't resolved for, but every claim it makes is live) keeps its title, path and aliases and loses its summary (eligibility.md §6 rule 3, last sentences).
- **A source** keeps its title, the name of the input it records (a file name, the page's title in Notion), in the JSON index; one restricted whole loses its `summary`. One restricted whole or with a restricted line also has no `file_name` in `fields` (0.20.0), since a file name can repeat a title (eligibility.md §6); `source_key` and `attached_to` name no content and stay. Sources are not listed in `index.md`.
- **A view the derived-content rule withholds** (§5.13.1, "Views", judged with no caller as §5.14.4 says) has `title` and `summary` `null` in the JSON index. Views are not listed in `index.md`.
- **A proposal that holds something you excluded after it was written** (0.21.0, CC-578; eligibility.md §9.4) has in the JSON index the `title` that rule leaves it, written again from its fields, or `null` when it is held, and its `path` is `null`, since the file name repeats the title. Proposals are not listed in `index.md`.

The entry comes back in full at the next `brain index` once the note has no restricted claim. `brain lint` and `brain status` compute `index-stale` the same way, so an exclusion or a cleanup makes `index.md` stale until `brain index` runs. A damaged suppression record fails the command with `SUPPRESSIONS_UNREADABLE`.

#### 5.8.1 The structure block (0089, from 0.14.0)

The brain's Domains, Areas and active Projects reach every session as a **structure block** in the brain's `AGENTS.md`, which `CLAUDE.md` imports. It orients: it says where things go, never authorises a new Domain, Area or Project ("Add only what was asked for"), and is never a source for an answer (trust rule 2).

**Who is listed.** Built from the notes in the form `index.md` uses (§5.8, restricted evidence):
- **Live** means not `lifecycle: archived` and not `notion_fields.archived: true`.
- **Domains:** every live domain, only when the Domains module is on (schema §12).
- **Areas:** every live area.
- **Projects:** every live project whose `notion_fields.status` is `Active` or absent (absent: written and not yet synced). `Planned`, `On Hold`, `Done` and any other status are left out.
- Nothing else: no goal, task, Document, person or other type.
- **The databases you keep** (0.20.0, 0134 §1, §2; 0133 §2): each entry of `brain.json` `databases` that has an `id` and whose `state` isn't `ignored`, in the registry's order; and, with the Tasks module on and `notion.tasks.database` set, the Tasks database (0018). They are listed apart from the notes, under `Databases you keep:` (below).

**Where each one goes.** With the Domains module on, an Area is under its `domain` when that is a listed Domain, else under the entry `No domain`, last among the Domains. With it off there is no Domain level: the Areas are at the top. A Project is under its `area` when that is a listed Area, else under the entry `No area`, last at the top level. A Domain with no listed Area, and an Area with no listed Project, are still listed. Within each level, entries are sorted as `index.md` sorts a section (schema §13 item 3; a note in the awaiting-cleanup form as an empty title), then by id.

**No block.** When nothing is listed (no live Area, no listed Project, no live Domain with the module on, and no database line), there is no block, and a command that writes it removes one written before.

**The block** (normative; `{entries}` are the nested list lines, two spaces of indent per level):

```markdown
<!-- ultimate-brain:structure:start -->
## Your structure

Written by `brain index` from your Domain, Area and Project notes (active Projects only); edits inside this block are overwritten. Use it to place what you write. It never authorises a new Domain, Area or Project, and it is not a source for an answer.

{entries}

{databases}

When the user names a Domain, Area or Project to ask about or work on, use `brain query --place "<their words>" --brain . --json` first and read its briefs. Use brain-query to say which place it found, ask when several match, or search when none does. Read its tasks from Notion every time you state a task or status, including in this session.
<!-- ultimate-brain:structure:end -->
```

- **An entry** is `- <title> — <id>`, followed by ` · Notion <page id>` when the note has `notion`. `<title>` is the title on one line, as schema §13 item 4 turns line breaks into spaces; nothing is escaped. A note in the awaiting-cleanup form is `- (title withheld: awaiting cleanup) — <id>`, with its Notion page id.
- **The grouping entries** are `- No domain` and `- No area`, with no id.
- **`{databases}`** (0.20.0) is the line `Databases you keep (write to one only where its line says "may write", and only after the user's yes; never create a database outside an Area or a Project: brain database add; a notion id below is the database's: retrieve it, then query its data source):` and then one line per database; with no database line, `{databases}` and the blank line before it are left out. The line says how to read the rows (0.26.0, CC-787, #951 item 73) because Notion answers `404` when a database's id is queried as a data source's, and a short session may open no other file; a Google Sheet's line, `sheets`, isn't concerned. A registry line is `- <title> (<name>) — <app> <id>[ · tab <sheet>] · under <Area or Project title> — <its id> · <state> · <write> · <purpose>`, where `<state>` is `known only, never read`, `connected: the rows you mark come in` (`source`) or `connected: read when asked, nothing kept` (`reference`), and `<write>` is `may write` (`write: yes`) or `read-only`. An Area or Project in the awaiting-cleanup form is `(title withheld: awaiting cleanup)`. The Tasks line is `- Tasks — notion <id> · your tasks (0018) · may write: the tasks an ingest creates (capture-and-review §6)`. Titles and purposes are on one line, as for an entry.

Example, Domains on:

```markdown
- Acme — dom-3k8m2p4q · Notion 6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d
  - Clients — area-2m7c4h8n · Notion 9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d
    - Acme website — prj-9x4t1b7e · Notion 2c4e6a80-1b3d-4f50-9a7c-8e6d4b2a0f13
- No domain
  - Health — area-5t2v8k1m

Databases you keep (write to one only where its line says "may write", and only after the user's yes; never create a database outside an Area or a Project: brain database add; a notion id below is the database's: retrieve it, then query its data source):
- Clients (clients) — notion 4d5e6f70-8192-4a3b-9c4d-5e6f708192a3 · under Clients — area-2m7c4h8n · known only, never read · read-only · Our clients: stage and owner
```

**Where:** after the rules block's end marker and, when there is one, after the style block's end marker (§5.3.1); never inside either block or below `## My rules`. A new block is inserted as one blank line and then the block, directly after the line of the last of those end markers. An existing block (both structure markers, once each, in order, after those end markers) is replaced in place. Removing a block deletes its lines and the one blank line before its start marker, so adding then removing restores the bytes. Writing the style block keeps a structure block after it (§5.3.1).

**Written by** `brain index` (every skill runs it after every write, so every path that creates, takes in, renames, archives, merges or moves a Domain, Area or Project refreshes the block) and `brain upgrade` (§5.15 step 1b). `brain init` writes none: a new brain has no structure.

**Not written** when `AGENTS.md` is missing or a symbolic link, or its rules, style or structure markers are missing, out of order or duplicated: `action` `skipped`. A symbolic link or bad markers also give warning `AGENTS_BLOCK_NOT_FOUND` when there is a block to write or one to remove; a missing `AGENTS.md` gives none (`brain upgrade` creates it, with the block). Nothing outside the structure markers changes, and `index.md` is still written.

**Stale:** `brain index --check`, and the `index-stale` check of `brain lint` and `brain status` (§5.10, §5.2), count a structure block that `brain index` would write, replace or remove. A file it would skip is not stale.
