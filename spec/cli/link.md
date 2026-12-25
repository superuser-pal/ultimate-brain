Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.12 `brain link`

```text
brain link <repo-path> [--project <id>] [--area <id>] [--stack <name>]… [--repo-name <name>]
```

**Language** ([language.md](../language.md)): the result, the warnings, the refusals about the pinned skills and what it says when a write fails are in the brain's language. The block it writes into AGENTS.md and CLAUDE.md stays English.

Connects a consuming repo, or any working folder, to the brain (0006, 0009; CX-08). Allowed root: `<repo-path>`; writes only `.brain`, `AGENTS.md`, `CLAUDE.md`, and the folders of the linked skills in `.agents/skills/` and `.claude/skills/` there (`brain-query`; from the 0.9.2 snapshot also `brain-workflow` and `brain-workflow-adopt`, skills-delivery §9.7). Refuses if `<repo-path>` is the brain or the product repo, or if any part of a linked or retired skill folder is a symbolic link or the wrong file type (`OUTSIDE_ROOT`, before any write). The brain passes the pin guard first (§5.28); the linked repo has no pin and is not guarded.

1. **`.brain`** (JSON, committed with the repo; holds no machine paths):
   ```json
   { "repo": "acme-api", "project": "prj-9x4t1b7e", "area": "area-2m7c4h8n", "stacks": ["nextjs", "supabase"] }
   ```
   `repo` = `--repo-name`, else the folder name. `skills` (0059, skills-delivery §6.2) is replaced on every run: `{ "name", "version", "integrity", "names" }` of the snapshot the linked skills came from, `names` sorted; an existing `.brain` whose `skills` is not an object of three strings and a `names` list of kebab-case skill names fails `INPUT_INVALID`. `stacks`: lowercase kebab-case, deduped, sorted. If `.brain` exists, options given replace their keys; others are kept. When `--project` is given without `--area`, `area` is set to that project's `area` (replacing any old value). All keys optional; `project`/`area` must exist in the brain. Written as JSON with 2-space indent, keys in the order `repo`, `project`, `area`, `stacks`, `skills` (absent keys left out), and a trailing newline.
2. **Instruction block** in `AGENTS.md` (created if missing). If `CLAUDE.md` exists and has no line `@AGENTS.md`, the block is also written there; if `CLAUDE.md` does not exist, it is created with the single line `@AGENTS.md`. If `CLAUDE.md` is a symbolic link that resolves to this repo's `AGENTS.md` (a regular file), it is left alone and reported `unchanged`: the block reaches it through the link. Any other symbolic `CLAUDE.md` (to another file, out of the repo, or dangling) is refused with `INSTRUCTIONS_SYMLINK` before any write, and the message says to replace it with a file holding the line `@AGENTS.md` or to point it at `AGENTS.md` (CC-132). A symbolic `AGENTS.md` is still refused with `OUTSIDE_ROOT`. The block sits between the lines `<!-- ultimate-brain:start -->` and `<!-- ultimate-brain:end -->`; an existing block is replaced in place, otherwise it is appended after one blank line. Nothing outside the markers changes.

Block text (normative; `{…}` filled from the brain; the `- Project:` and `- Area:` lines are left out when `.brain` has no project or area, and the line before them then ends with `.` instead of `:`; the `- Domain:` line (0089, from 0.14.0) is there only when the brain's Domains module is on and the Area's `domain` names a domain note that is not archived (`lifecycle: archived` or `notion_fields.archived: true`): a linked folder shows its own place, never the rest of the brain's structure, because its block is committed in a repository other people may read; the workflow lines below are added when their skills are linked):

```markdown
<!-- ultimate-brain:start -->
## Ultimate Brain

Managed by `brain link`; edits inside this block are overwritten.

This repo is linked to the user's second brain:
- Project: {project title} (`{project id}`)
- Area: {area title} (`{area id}`)
- Domain: {domain title} (`{domain id}`)

The brain holds decisions, key facts, people and meeting history that this repo does not.

Consult it before you:
- make or revisit a decision about scope, architecture, vendors or the client;
- answer why something was decided, who someone is, or a date, budget or owner;
- rely on a fact about the client or project that this repo does not state.

How: answer with the `brain-query` skill: it says how to search the brain and which notes to read. Without it, run `brain query --candidates "<the question, in the user's words>" --json` and `brain recall --search "<the question>" --json`, and read what they return with `brain query --read <id> --json`, not by opening the brain's files: only these commands leave out what the user excluded or has not approved. `brain recall` searches the user's lessons (memories), which `--candidates` doesn't: run both before you say the brain has nothing. For a date, budget, owner or other key fact, also read the note of the project, person or org it belongs to, whether or not the search returned it (find its id with `--types project`, `person` or `org`): its `facts` hold the current value, and its `timeline` marks a value `contested` when sources disagree. Cite each note by its path, or by its `cite` when it has none. Say when a fact is `contested` or `superseded`; read a replaced memory only with `--historical`, for a question about the past.

The brain is read-only from this repo. Never edit its files from here.
<!-- ultimate-brain:end -->
```

**The `How:` paragraph names `brain recall`** (CC-444, from 0.19.0; [memory.md](../memory.md) §7). `brain query --candidates` leaves memories out by default (§5.13 step 2), so an agent that follows the two commands without the `brain-query` skill also runs `brain recall --search` before it says the brain has nothing. **It sends the agent to the skill first, and its commands are the skill's own steps** (CC-448, from 0.19.0). Claude Code may answer from this paragraph without loading the skill, so the paragraph carries what the skill's steps 1 and 2 would have made it do: search with the question in the user's words, since a paraphrase can rank the note that holds the answer below `--limit` (§5.13 step 5), and read a fact where it lives, in the `facts` and `timeline` of the project, person or org it belongs to, where a disputed value is marked `contested`. In the brain itself, the rules block's "Reading notes" says the same of a fact (`templates/brain/AGENTS.md`, which `brain upgrade` writes, §5.15 step 1). A block an earlier release wrote differs only in this paragraph; `brain link`, and `brain upgrade` for a registered linked project (§5.15 step 9), writes the new one. Where this section says a block is "exactly as" in an earlier release, it means everything but this paragraph.

**Workflow lines** (skills-delivery §9.7). When the linked skills include `brain-workflow`:
- a paragraph goes between the `How:` paragraph and the read-only line, with one blank line before and after it: ``To track this repo's work, the standard way or connected to a Notion Project or Area, use the `brain-workflow` skill.`` When the linked skills also include `brain-workflow-adopt`, its final `.` is replaced by ``; to take over its existing plans and tasks, use `brain-workflow-adopt`.``
- the read-only line gains, after one space, ``A connected workflow's records change only through `brain workflow` commands.``
- **Where things go** (0.23.0, CC-475; [connected-workflows.md §16](../connected-workflows.md#16-where-things-go-in-a-connected-folder-or-a-factory-0230-0133-9-cc-475)): a paragraph goes right after the workflow paragraph, with one blank line before it:

  ```markdown
  Where things go: this folder's work is tracked as the `brain-workflow` skill says, on its Factory when it has one. Any other to-do or commitment goes to Notion's Tasks; anything else for the brain becomes an Inbox row. Plans stay here. Write a clear request at once; offer what was settled in one question at the close, as that skill's where-things-go reference says.
  ```

  It is the whole of 0133 §1 to §5 in a folder's block (63 words); the rules are in the skill's reference. A block an earlier release wrote lacks it, and `brain link`, or `brain upgrade` for a registered linked project (§5.15 step 9), writes it.

With all three skills linked, the end of the block reads:

```markdown
To track this repo's work, the standard way or connected to a Notion Project or Area, use the `brain-workflow` skill; to take over its existing plans and tasks, use `brain-workflow-adopt`.

Where things go: this folder's work is tracked as the `brain-workflow` skill says, on its Factory when it has one. Any other to-do or commitment goes to Notion's Tasks; anything else for the brain becomes an Inbox row. Plans stay here. Write a clear request at once; offer what was settled in one question at the close, as that skill's where-things-go reference says.

The brain is read-only from this repo. Never edit its files from here. A connected workflow's records change only through `brain workflow` commands.
<!-- ultimate-brain:end -->
```

With only `brain-query` linked and `settings.recall` not `opening`, the block is exactly as before 0.9.2: no workflow paragraph, and the last line ends after `from here.`.

**Factory paragraph** (0.18.0, 0113 §5; linked-repos.md §8, connected-workflows.md §15). When the brain's Factories module is on, the folder is the folder of a Factory that isn't archived (real paths compared), a workflow whose destination is that Factory isn't ended, and the linked skills include `brain-workflow`, a paragraph goes right before the workflow paragraph, with one blank line before and after it:

```markdown
This folder is the Factory **{factory name}** in Notion. Start a session here with the `brain-workflow` skill, which reads this Factory's open tasks (To Do and Doing). With no request from the user, list them and ask which one before you plan anything; with a request, stop only if one of them might be it. Agree how to do a task before you build it. At the end set its status and write the Factory's overview.
```

and the read-only line gains, after the workflow sentence and one space, ``Its overview changes only through `brain factory overview`.`` In every other case there is none, a run of `brain link` removes one an earlier run wrote, and the block is exactly as in 0.17.0. It names no task and nothing of the brain's content: the block is committed with the folder.

**Recall paragraph** (0074, [memory.md](../memory.md) §7). When the brain's `settings.recall` is `opening` (schema §12), a paragraph goes right after the `How:` paragraph, with one blank line before and after it:

```markdown
At the start of substantive work, run `brain recall --pack --json` here and read its `text`: the user's lessons for this repo and where its work stopped. Mention a memory only when it shapes your approach. When the user says "wrap up", run the closing review of the `brain-query` skill: the lessons and the rules about the brain the user approves there are the only writes this repo makes to the brain.
```

When `settings.recall` is `off` or absent, there is no recall paragraph, and a run of `brain link` removes one an earlier run wrote. **From 0.20.0** its last sentence names the rules too (memory.md §3.3, §3.4: a rule about how the brain works, said in a linked folder or a Factory, is a line of "My rules", 0125 Q18a); a block from an earlier release differs only there, and `brain link`, or `brain upgrade` for a registered project, writes the new one.

**Style paragraph** (0081, from 0.14.0; §5.3.1). When the brain's `settings.style` has style lines, the style paragraph goes right before the read-only line (after the workflow paragraph when there is one), with one blank line before and after it. With no style lines there is none, and a run of `brain link` removes one an earlier run wrote. The block of a brain with no style lines is exactly as before 0.14.0.

3. **Skills** (0029, 0038, 0059; skills-delivery §6.2): the **linked skills** are the skills of the source whose `targets` include `linked_repo`.
   - **Source.** A pinned brain (state `pinned` or `drift`): the files its lock lists, copied from the brain's `.agents/skills/<name>/`; before any write each must be a regular file with the locked bytes, and the first that isn't refuses `SKILLS_SNAPSHOT_MISSING` (§5.28) naming it. Unlisted files there and the brain's `.claude/skills` copy are ignored (lint covers them). A skill your own version stands in for (0.21.0) is the product's here, from the package snapshot (skills-delivery §13.7). An `unpinned` brain: the package snapshot, which must be compatible (else `SKILLS_SNAPSHOT_INVALID`), with warning `SKILLS_UNPINNED`.
   - **Writing.** For each linked skill, `.agents/skills/<name>/` and `.claude/skills/<name>/` are product-owned: files whose bytes differ are replaced, and files the snapshot doesn't list in that folder are removed.
   - **Retired linked skills.** A name in the previous `.brain` `skills.names` that is no longer linked has both its folders removed (each file `removed`, then the emptied folders). A `.brain` without `skills` retires nothing.
   - Nothing else under `.agents/` or `.claude/` is touched. Every skill file appears in `files` with its `action` (`created`, `updated` or `unchanged`), and a removed file appears with `action: "removed"`, e.g. `{ "path": ".agents/skills/brain-query/SKILL.md", "action": "created" }`.

4. **When a write fails (0.21.0, §5.24.1).** The files are written in the order of their paths, `.brain` last, so a run that stopped halfway never leaves a `.brain` that says the new skills are there, and the next run still knows which retired skills to remove. Each file's bytes are read again just before it is replaced or removed, and one that no longer holds what the plan read stops the run (`WRITE_CONFLICT`), as does one that appeared where the plan creates it. Then the files already written are put back and read again:
   - **All back:** the first error, `The link failed and was rolled back: …`, or its own code when it has one.
   - **Some not back, or unknown:** `INTERNAL`, with `details` `{ op: null, outcome, paths, cause }`. `The link failed: <the first error>.`, then each path and its reason, then: `Nothing is left in this folder to recover from. Fix the cause, copy out what you want to keep from a file named as changed, then run brain link "<folder>" again with the same options: it writes its own files afresh and keeps the rest of AGENTS.md and CLAUDE.md`. A file someone changed since the write is named and never overwritten, and then no other file is put back either.
   - The brain isn't touched, and no command is held back.

Idempotent: a second run with the same options changes no bytes.

`brain upgrade` writes the same files, with no options, in every project registered in `brain.json` `repos`, and reports a project it can't finish instead of refusing (§5.15 step 9, 0077 §4). A plain folder's Factory that isn't archived is registered too, by its `factories` entry (0.18.0). A folder linked here but not registered is refreshed only by running `brain link` there again.

```json
{ "data": {
    "repo_abs": "/Users/me/code/acme-api",
    "marker": { "path": ".brain", "written": true, "value": { "repo": "acme-api", "project": "prj-9x4t1b7e", "area": "area-2m7c4h8n", "stacks": ["nextjs", "supabase"] } },
    "files": [ { "path": "AGENTS.md", "action": "created" }, { "path": "CLAUDE.md", "action": "created" } ],
    "skills": { "source": "brain", "name": "ultimate-brain", "version": "0.9.0", "integrity": "sha256-…", "names": ["brain-query"], "competing": [] }
} }
```
`skills.source` is `brain` or `package`; `competing` (skills-delivery §5.2) covers duplicates in the linked repo's two trees, global copies of the linked skills, and the retired plugin in `~/.claude/settings.json` and the brain's `.claude/settings.json`, with warning `SKILLS_COMPETING` when non-empty. `action` is one of `created`, `updated`, `unchanged`, and `removed` for a stale skill file. Paths here are relative to the repo.

Errors: `WRITE_CONFLICT` (step 4), `UNKNOWN_ID`, `OUTSIDE_ROOT`, `USAGE` (path missing or not a directory), `INPUT_INVALID` (a malformed `.brain`), the pin guard's codes (§5.28), `SKILLS_SNAPSHOT_MISSING`, `SKILLS_SNAPSHOT_INVALID`.
