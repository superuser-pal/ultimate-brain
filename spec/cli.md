# CLI Contract (v1)

**Status:** Draft for review (task CC-03)
**Applies to:** the `brain` CLI in `src/` (tasks CX-02 to CX-11).
**Depends on:** [schema.md](schema.md) (field names, file formats, apply rules). When this document and schema.md disagree on a file format, schema.md wins and this document is fixed.

Decisions referenced: 0003, 0006, 0007, 0009, 0011, 0013, 0014, 0015, 0016, 0017, 0018, 0021, 0023, 0024, 0026, 0027, 0041–0043, 0045, 0064, 0072, 0101.

**Eligibility (0077, 0.13.0):** what search, a full read, a summary, a citation and a proposal's evidence may rest on is one rule, in [eligibility.md](eligibility.md); where a section here differs, that file wins until the task it names (its §13) changes the section.

---

## 1. Scope

The CLI does the **deterministic** work: IDs, file writes, validation, index, views, applying decided proposals, and turning Notion snapshots into plans. The **skills** (Claude Code / Codex) do the judgment and the Notion I/O: they read minutes, extract knowledge, call the Notion MCP (0015), and call the CLI to write.

Rules for every command:
- **No network.** The CLI never calls Notion or any other service. Notion data enters only as JSON files written by a skill. From 0.20.0 `run-due` starts the brain's agent for a scheduled job, through one module (§5.21.4); the agent makes its own calls. From 0.26.0 `run-due` and `status-line --session` ask the brain's own backup for newer changes, with Git and a time limit (§5.42). From 0.22.0 the commands that use your saved Notion token call Notion (§5.57), from 0.25.0 `inputs fetch` downloads a file attached there (§5.50.12), and from 0.26.0 `notion save` and `notion compare` read the whole space (§5.61).
- **No Git, except `init`, `upgrade`, `repo`, `source extract`, `recover`, `run-due` and `status-line --session`.** Commands write files; the skill commits. From 0.22.0 `run-due` saves your uncommitted changes in one commit before it launches a scheduled run (§5.21.3 step 6.3). From 0.26.0 `run-due` and `status-line --session` fetch the backup's working branch and move the brain forward to it, only when nothing has to be merged (§5.42). `source extract` and `recover` commit and restore their own journaled files (§5.23, §5.24). `init` creates the repository and its first commit, `upgrade` commits its own files (§5.15), and `repo` reads a linked repo with read-only Git commands (§5.16, 0042). `status` reads the brain's own Git identity and `origin` with read-only Git commands for its `setup` block (§5.2, 0078), and from 0.20.0 its uncommitted notes and its last known upstream for `backup` (0142 §3.9). `repo new` runs `git init` in the repo it creates and makes its first commit there, and never pushes (§5.29). The `workflow` write commands commit their own records under `_workflows/` as one journaled operation, and never push (connected-workflows.md §12). `factory overview` commits its one change to `brain.json` the same way, and `factory read` reads a Factory's plan files, at `HEAD` with read-only Git when the folder is a linked repo (§5.39, 0113). From 0.20.0 `run-due` reads what a run changed with read-only Git (`git rev-parse`, `git diff --name-only`, `git status --porcelain`) to check its write list (§5.21.3). From 0.22.0 `schedule show --run` reads a run's commits with read-only Git (`git log`, `git show`, `git status`) to say what it changed (§5.21.10).
- **No LLM.** Same input and same brain give the same output, except for new random IDs and the clock (see `--now`).
- **Writes only inside the brain**, except `init` (the new brain folder, and the global config file with `--set-default`), `link` (three files in the target repo), `repo kit write` (`brain-kit.json` in a linked repo) and `repo new` (the new repo's folder) (§5.29, 0066), and `workflow new` and `workflow set --pointer` (the pointer `.brain-workflow.json` in the working folder, connected-workflows.md §3.2). From 0.26.0 `notion save` writes one file, always outside every brain (§5.61).

### 1.1 Skill commands vs CLI commands

Decision 0024 lists user-facing commands. Some are skills that call the CLI; some are CLI commands. Users ask agents for the skill; agents call the CLI.

| User-facing (0024) | Runs as | CLI commands it calls |
|---|---|---|
| `brain init` | CLI | `init` |
| "set up my brain" (0078) | skill `brain-setup` (CC-191, [setup.md](setup.md)) | `status`, `config set`, `modules`, `log` (`setup` lines), `schedule install`; and the calls of brain-connect-notion, Ultimate Assistant's ramble (seeding), brain-tasks and the ingest |
| `brain connect-notion` | skill (CC-08) | `config set`, `modules` (the onboarding checklist, 0048) |
| `brain ingest` | skill (CC-06) | `status`, `index`, `id new`, `note new`, `proposal new`, `views`, `lint`, `log`, `sync tasks`, `sync render`, `sync record`; the to-do tidy: `question drop` (0071); tracking a question or risk: `sync tasks --question`, `sync record` (0099, capture-and-review §6.4); a changed document checked before it goes in: `source check` (0098 §4, capture-and-review §12); from 0.17.0 (0101 §8), the minutes for a meeting with a transcript and none: `minutes check`, `log` (`minutes-written`), and a transcript file in the drop folder: `minutes row`, `log` (`meeting-file`) (capture-and-review §3.4.2, §3.4.3) |
| `brain apply`, "what needs my decision" (0096) | skill (CC-09) | `proposal list --waiting`, `apply` (decisions given in chat, capture-and-review §7), `index`, `views`, `lint`, `sync render`, `sync record`; from 0.25.0 `sync shows` (the Notion pages that show a note, §5.14.19) |
| `brain sync` | skill (CC-08) | `sync tracked` (the tracked tasks to read, 0101 §6), `sync wording` (the accepted-wording candidates and their `since`, §5.14.11), `sync properties` (the properties each query asks for, §5.14.12), `sync snapshot` (the snapshot from the saved query replies, §5.14.10), from 0.22.0 with the brain's Notion token `sync pull` (the program reads Notion and writes that snapshot itself, §5.14.15; 0169), `sync plan`, `sync apply`, `index`, `views`, `sync render`, `sync record`; from 0.22.0 with the token `sync publish` (the program writes the render's properties and records them, §5.14.16; 0169), with `--tasks` the kept tasks too, and `sync added` (text you add to a document, §5.14.25; 0.26.0) and `sync sends` (the tasks kept until each is in Notion, given out to the agent with no token, your answer about a task it can't place, your word to drop a kept task whose note was never saved, and a task's Scope body once the agent wrote it, §5.14.17; 0146); from 0.23.0 `sync closed`, `sync closed-question` and `sync closed-record` (the closed tasks a catch-up reads, its one question about them, and the bookmark and offers, §5.14.18; 0165); from 0.26.0 `sync brief` (an Area's or a project's brief, read in Notion and changed line by line around what you wrote, §5.14.20; 0191) and `sync waiting` (the Documents whose text in Notion the brain doesn't have yet, §5.14.21; 0194), `sync places`, `sync places-fill`, `sync places-question` and `sync places-record` (the open rows with no Area: the sure ones placed, one question about the others, and what each answer writes, §5.14.22; 0193), `sync list`, `sync list-again`, `sync take` and `sync undo` (a Notion filled before the brain, shown as one list, taken in with one yes and out with one undo, §5.14.23; 0197) |
| `brain query` | skill (CC-10) | `query --candidates`, `query --read`, `index`; report mode (0043, 0045): `report new` (with `refresh`), `report fix`, `sync render`, `sync record` |
| refresh an area's brief (0.19.0, 0121 §3) | skill `brain-weekly-review` (weekly-review.md §16.3) | `status`, `area read`, `area brief --by session`, `sync render --ids`, `sync record`; from 0.26.0 `sync brief` |
| catch up | skill (0037) | from 0.18.0 with Factories on, `factory list`, `factory read` and `factory overview` (§6); the calls of ingest, apply and sync, plus `proposal backlog` (once, 0041), `repo changes` and `repo record` (0042), `source diff` (re-reads, 0045). (`source full-text`, 0043, is retired in 0.6.0, 0049) |
| what a run has to take in, and how each input ended (0.20.0, 0142 §3.6) | `brain ingest` and catch up, attended or not | `inputs list`, `inputs close`, `inputs finish`; from 0.21.0 `inputs move`, for a file of the drop folder; from 0.25.0 `inputs key` and `inputs fetch`, for an attachment, and `inputs text`, for a file that needs converting (§5.50) |
| choosing what goes in from a folder (0.25.0, 0163 §7) | the session (capture-and-review §19) | `inputs look`, `inputs look --first`, `inputs leave` (§5.50.9, §5.50.10), then `inputs list --file` and the ingest's calls for each file you said yes to |
| turn a module on or off (0048) | skill | `modules`, `config set` |
| `brain link` | CLI | `link` |
| link, show, change, unlink, check or start a repo (0066) | skill `brain-repos` (CC-104) | `repo kit check`, `repo kit write`, `repo add`, `repo refresh`, `repo show`, `repo health`, `repo tasks`, `repo unlink`, `repo new`, `link`; `repo record --reset` after a change that sets `reingest`; from 0.18.0 `factory list`, `modules on factories`, and for a folder's first overview `factory read` and `factory overview` (linked-repos.md §1) |
| `brain upgrade` | CLI | `upgrade` |
| `brain lint` / index | CLI | `lint`, `index` |
| `brain notion-change` | skill (CC-11) | none |
| "check my Notion space", and before a migration deletes a view or a tab (0.22.0, 0167 §1, §3) | skill `brain-connect-notion` (the skill's words are CC-638's) | `notion check` (§5.56), then `config set notion.properties` when its binding changed |
| "set up my brain", once the map was seen in Notion; "set up my Notion token" (0.22.0, 0169; 0.26.0, 0199) | skill `brain-setup` ([setup.md](setup.md) §17) | `notion token set --window`, where the user pastes the token in a password window, or the user runs `notion token set` in a terminal of their own; the skill reads `status`'s `notion_token` and writes the `setup` line `step=notion-token` |
| run work as standard or connected (0059) | skill `brain-tasks` (CC-104) | `workflow new`, `find`, `show`, `set`, `resolve`, `item put`, `item claim`, `artifact put`, `render`, `op state`, `reconcile`, `summary`, `publish-history`; `note new`, `proposal new`, `sync render`, `sync record` for artifacts (connected-workflows.md §6.3); from 0.18.0, in a Factory: `modules`, `factory add`, `factory set`, `factory read`, `factory overview`, `sync render`, `sync record` for its row, `sync tasks --direct` and `link` (connected-workflows.md §3.5, §15) |
| a task that names a process you approved; "I no longer approve …" (0.26.0, 0192 §2) | skill `brain-tasks` (capture-and-review §21) | `process read`, `process approve`, `process withdraw` (§5.62) |
| adopt an existing project (0059) | skill `brain-tasks` (CC-104) | `workflow adopt preview`, `workflow adopt apply`, `repo tasks` (its parsing rules), `workflow reconcile` |
| tidy the brain: contradictions, duplicates, stale facts, themes (0052, 0076) | skill `brain-reflect` (CC-67, §6.2; also loaded by the Ultimate Assistant sub-agent) | `status`, `reflect --candidates`, `proposal list`, `proposal new`, `apply`, `id new`, `note new`, `index`, `views`, `lint`, `sync render`, `sync record`, `log` |
| review the structure of your work (0064, 0072) | skill `brain-tasks` (CC-109, [assistant.md](assistant.md)) | `status`, `repo tasks`, `assistant findings`, `assistant dismiss`, `proposal list`, `proposal new`, `apply`, `proposal settle`, `note new`, `sync tasks --direct`, `index`, `views`, `lint`, `sync render`, `sync record`, `log` |
| a rule about how the brain works, kept in "My rules" (0.20.0, 0112 §1) | the closing review ([memory.md](memory.md) §3.4) | `status` (the brain's path), `recall --list` (the rules there, to find a contradiction) |
| "what do you use about me here?" (0.20.0, 0112 §2) | the session, in any folder ([memory.md](memory.md) §3.5) | `recall --list` |
| "I know" about a warning (0.20.0, 0112 §4) | any skill that shows `status`'s `attention` | `ack` |
| "what runs on its own?", "pause my brain", "resume", "skip it" (0.20.0, 0112 §5, 0123 §7) | setup's step 8 and the skills' "Run on a schedule" sections | `schedule show`, `schedule pause`, `schedule resume`, `schedule dismiss`; the entry runs `run-due` (§5.21.1) |
| "test my schedule", "sign my schedule in" (0.23.0, CC-600) | "schedule my brain" and setup's step 8, at the end of every install | `schedule test` (§5.21.12); `schedule sign-in` in the user's own terminal (§5.21.11) |
| "what did the last run change?" (0.22.0, 0144 §7) | the skills' "Run on a schedule" sections (the skill's words are 0.22.0's fork release's) | `schedule show --run last` (§5.21.10) |
| "what did my weekly reviews cost?" (0.25.0, 0188 §7) | brain-catch-up's schedule reference | `schedule show` (§5.21.14) |
| "show my brain in the status line", "remove it" (0.20.0, 0112 §6) | setup (setup.md §7 item 14), or any session in the brain | `status-line on`, `status-line off` |
| "report this problem" (0.20.0, 0112 §14) | the session | `problem-report`, then `gh issue create` (§5.43) |
| "bring in my emails labelled For the brain", "pull what I tagged" (0.20.0, 0123 §2, 0125 §1 and §2) | the session, at its catch-up or on request (capture-and-review §14.4; the skills' words are CC-381's) | `switch check`, `switch on`, `pull rule`, `pull plan`, `pull record`, and the ingest's calls (`note new` takes the keys out, §5.5) |
| "show my key context", or "show my key layer" (0.21.0, 0116 §4; 0188 §3) | the session (the skill's words are CC-527's) | `recall --key-layer` (§5.55) |
| "review my memories" (0.23.0, 0172; [memory.md](memory.md) §6.5) | the session in the brain (brain-query's references/memory.md) | `memory review`, then `memory retire`, `memory keep` or `memory review-on` for each answer (§5.58) |
| "grill me on the Atlas launch", "what do I need to ask Marta?", "research this", "wait, what?" (0.25.0, 0188 §8; [thinking.md](thinking.md)) | skill `brain-query` for the first three, and the rules block for the last (until 0.26.0, four skills of their own) | `query` and `recall`; research also makes one Inbox row through the MCP. Any other write is another skill's, after a yes |
| "audit my knowledge" (0.23.0, 0123 §8; [knowledge-upkeep.md](knowledge-upkeep.md) §4) | the session (brain-reflect's references/audit.md) | `audit questions read`, `query`, `reflect`, `repo health`, `audit repos`, `audit questions write` (§5.60) |
| a checked draft, a split (0.23.0, 0123 §8; knowledge-upkeep.md §1.1, §2) | skills `brain-weekly-review` and `brain-reflect` | `weekly mark-checked`, `weekly checked` (§5.34); `proposal new` with a `split_note`, `apply` (§5.6, §5.7) |
| making a database, a database met in the session, "connect it", "ignore it", "move it to another Area", "take it off the list" (0.20.0, 0134 §2, §3, §7; `change` and `remove` 0.22.0, 0167 §2) | the session (capture-and-review §14.9) | `database add`, `database connect`, `database known`, `database ignore`, `database change`, `database remove`, `database list`, `switch on`, `index` |
| "what stage is Acme in?" on a connected database; a change to one of its rows (0.20.0, 0123 §2) | the session (capture-and-review §14.9.3, §14.9.6, §14.11) | `switch check`, `database read` (0.26.0, §14.11; a sheet or no token: `database show`), and `log` (`row-write`) after a write |

---

## 2. Invocation

Until packaging (CX-12), run from the product repo:

```sh
node src/cli.ts <command> [options]                              # Node ≥ 23.6
node --experimental-strip-types src/cli.ts <command> [options]   # Node 22.6 – 23.5
```

After CX-12: `npx sentina-pcs <command>` or `brain <command>`. In this document `brain` means any of these.

---

## 3. Conventions

### 3.1 Global options

| Option | Meaning |
|---|---|
| `--brain <path>` | Brain directory (§4). Ignored by `init` |
| `--json` | Print exactly one JSON document (§3.3) on stdout. **Skills always pass it.** Without it, output is human-readable text, which is not part of this contract |
| `--now <timestamp>` | Use this ISO 8601 UTC timestamp (`2026-12-03T10:22:00Z`) as the current time. For tests and replays. Default: system clock. Every timestamp the CLI writes uses seconds precision with `Z` (`2026-12-03T10:22:00Z`), and every date is the UTC date of that time. Every timestamp the CLI **reads** (flags and JSON input, such as Notion's `last_edited`) may also carry fractional seconds (`2026-12-03T10:22:00.000Z`, as Notion returns them); the CLI truncates them to seconds before comparing or storing |
| `-h`, `--help` | Help for the CLI or a command. Exit 0 |
| `--hash` | Print the installed package's `version` (from its `package.json`) and exit 0, without resolving a brain. Any command and other options given with it are ignored, except `--json`, which prints the success envelope (§3.3) with `command` `"version"`, `brain` `null` and `data` `{ "version": "0.3.1" }` |

Options can appear anywhere after the command name. Unknown options are a usage error (exit 2). Repeated single-value options: last one wins.

### 3.2 Input

Commands that take structured input read **JSON** from `--input <path>`, or from stdin when the value is `-`. UTF-8, one document. Input shapes are defined per command. Unknown keys in input are an `INPUT_INVALID` error, so typos are not silently dropped.

### 3.3 Output envelope (`--json`)

Success:
```json
{
  "ok": true,
  "command": "index",
  "brain": "/Users/me/brain",
  "data": { },
  "warnings": [ { "code": "DUPLICATE_ID", "message": "…", "path": "knowledge/people/maria.md" } ]
}
```

Failure:
```json
{
  "ok": false,
  "command": "note new",
  "brain": "/Users/me/brain",
  "error": { "code": "INPUT_INVALID", "message": "2 problems in input", "details": [ { "pointer": "/notes/0/frontmatter/date", "message": "must match YYYY-MM-DD" } ] }
}
```

- `ok` is `true` when the command **completed**, even if it found problems (lint errors, a drifted `--check`, some apply items failed). Findings are in `data` and the exit code is 1.
- `command` is the command path joined by a space (`"sync plan"`).
- `brain` is the absolute resolved brain path, or `null` when not resolved (e.g. `init`, resolution failed).
- `warnings` is always present (may be empty). Each has `code`, `message`, optional `path` and `id`. Commands that write notes (`note new`, `proposal new`, `apply`, `sync apply`) also list every lint warning in the files they wrote, including warnings those files already had, so the agent sees each written file's full state. From 0.26.0 any command can also list `TAKEN_IN_FINISHED`, in an error's reply too: something came in from Notion or was undone, and no reply had said it yet, since the command that did it was cut. The command finished what was missing before its own work, and the message says what was done (§5.14.23).
- Paths inside `data` are **relative to the brain root** with forward slashes, unless named `*_abs`.
- Diagnostics for humans go to stderr; nothing but the JSON document goes to stdout.

### 3.4 Exit codes

| Code | Meaning |
|---|---|
| 0 | Completed, nothing to report |
| 1 | Completed with findings: lint errors, `--check` found drift, at least one batch item `failed` |
| 2 | Usage error: unknown command or option, missing argument |
| 3 | Brain problem: not configured, not found, is the product repo, `brain.json` invalid, unsupported `schema_version` |
| 4 | Invalid input: unreadable or invalid JSON, schema violation, unknown ID, stale `before` |
| 5 | Refused: would overwrite a non-empty folder, write outside the allowed root, or clash with an existing brain |
| 10 | Internal error (a bug). The command restored any files it had replaced, or says which it could not (§3.6, §5.24.1) |

**What an agent does with a 2 or a 4** ([0189](../decisions/0189-corrections-to-the-rules-block-join-0-25-0-and-the-smaller-block-waits-until-after-1-0-0.md) §2): it stops where the message or the skill says so (`SWITCH_OFF` is a 4, and retrying it would be wrong), else it fixes the command or the input and tries again. The rules block and each skill that names these codes say it.

### 3.5 Error codes

| Code | Exit | When |
|---|---|---|
| `USAGE` | 2 | bad command line |
| `BRAIN_NOT_CONFIGURED` | 3 | no `--brain`, no `BRAIN_DIR`, no config file |
| `BRAIN_NOT_FOUND` | 3 | resolved path missing, or has no `brain.json` |
| `WRONG_BRAIN` | 5 | a writing command run inside a brain other than the one §4 resolved, which neither `--brain` nor `BRAIN_DIR` chose; `details` `{ brain, inside }`, both absolute; nothing is written (§4.1; 0.20.0) |
| `NOT_IN_A_JOB` | 5 | a governing command, or an `inputs move` that follows your answer (§5.50.8), or a `sync sends --answer`, `--drop` or `--body-written` (§5.14.17; 0.22.0), or `inputs look` (§5.50.9; 0.25.0), or `database read` or `database look` (§5.47; 0.26.0), or a `sync added --answers` (§5.14.25; 0.26.0), run while a scheduled job runs; `details` `{ command, job }`; nothing is changed (§4.2; 0.20.0) |
| `GIT_IDENTITY_MISSING` | 3 | `init`, and `upgrade` when they have something to commit: Git has no name or email to commit with; nothing is written (§5.1; 0.15.2; §5.15, 0103) |
| `BRAIN_IS_PRODUCT_REPO` | 3 | the resolved path itself contains `spec/cli.md` and `src/cli.ts` |
| `BRAIN_CONFIG_INVALID` | 3 | the global config, or `brain.json` where a command needs it (§4), fails its schema |
| `SCHEMA_VERSION_UNSUPPORTED` | 3 | `brain.json` `schema_version` ≠ 1 |
| `BRAIN_VERSION_UNSUPPORTED` | 3 | the brain records an installed PCS version before 0.25.0, or `brain upgrade` can't know it: the record is missing or damaged and the Git history gives none (§4) |
| `DESKTOP_CAPTURES_PENDING` | 3 | the upgrade cannot clear the retired extension’s capture queue |
| `UNRELEASED_BUILD` | 3 | `upgrade` run from a source checkout of the CLI, not a published package (0038) |
| `INPUT_UNREADABLE` | 4 | input file missing or not JSON |
| `INPUT_INVALID` | 4 | input fails its shape or the note/proposal schema; `details` lists `{pointer, message}` (JSON Pointer into the input). Also `schedule token set` when what was pasted isn't a sign-in token: `details` `{ reason }`, never the value (§5.21.8; 0.21.0); and `notion token set` when the pasted value isn't a Notion token or Notion refuses it: `details` `{ reason }`, with `unreached` for `top-page-not-shared` (§5.57.2; 0.22.0) |
| `UNKNOWN_ID` | 4 | an input refers to an ID that does not exist |
| `ID_IN_USE` | 4 | an input supplies an ID that already exists |
| `BEFORE_MISMATCH` | 4 | `proposal new` got a `before` that differs from the note's current value |
| `GIT_UNREADABLE` | 5 | `upgrade` and a `repo` or `factory` command on a linked repo: Git is there and a read of it fails, such as a damaged repository, a folder Git doesn't trust, or Git itself missing where the folder has a `.git` (for `upgrade`, also a `.git` there and Git answering that the folder isn't in a work tree); `details` `{ path, reason }`, `reason` the first line of Git's error. Never read as no Git, no commit yet, nothing ignored or a missing folder; nothing is written (§5.15, §5.29; 0.21.0) |
| `PATH_UNREADABLE` | 5 | a linked repo's or a Factory's folder, or a linked repo's `brain-kit.json`, exists and can't be read (no permission, an I/O error); `details` `{ path, reason }`. Never read as missing (§5.29, §5.39; 0.21.0). Also a journaled write (§5.24) whose month's log is there and can't be read: the journal needs it, so nothing is written. A write without a journal finds it out after its files, puts them back and answers `INTERNAL` (§5.24.1) |
| `FOLDER_NO_ANSWER` | 5 | `inputs move` on the drop folder or a file in it, and a `repo` or `factory` command on a linked repo's or a Factory's folder: it said nothing within the limit (20 seconds in a scheduled run, 60 in a session, §5.50.2), and nothing was read or moved; `details` `{ path }` (0.24.0, CC-725). `inputs look` on a folder you named (§5.50.9; 0.25.0) |
| `TARGET_NOT_EMPTY` | 5 | `init` target is non-empty and `--force` not given |
| `ALREADY_A_BRAIN` | 5 | `init` target already has `brain.json` |
| `OUTSIDE_ROOT` | 5 | a write would land outside its allowed root; `notion save`: `--output` is inside a brain's folder, any brain's (§5.61; 0.26.0); `inputs key`, `inputs text` and `inputs fetch --from`: the file is not in a place the command may read, and was not read (§5.50.3, §5.50.11, §5.50.12; 0.25.0) |
| `REPLY_NOT_SAVED` | 2 | `run-due reply`: the folder isn't a run's, a link leads out of it, the input isn't one whole Notion reply (one too large for the agent's tool is named as such, with the smaller query to send; 0.23.0), or no free name was found; with `--name`, a name `sync snapshot` doesn't read, a file the hook didn't save, or a target already there; nothing is written. Exit 2 because Claude Code shows a `PostToolUse` hook's standard error to the agent only on exit 2 (§5.21.9; 0.22.0) |
| `BRAIN_DIRTY` | 5 | `upgrade`: uncommitted work conflicts with what the upgrade would write; `details` lists every conflicting path, why and how to resolve it, and the unrelated paths it would leave alone (§5.15, 0103; before 0.16.1, any uncommitted change, 0038). |
| `GIT_OPERATION_IN_PROGRESS` | 5 | `upgrade`: Git is in the middle of a merge, cherry-pick, revert, rebase or bisect, or has unresolved conflicts; nothing is written (§5.15, 0103) |
| `BRAIN_CHANGED` | 5 | `upgrade`: a file it planned from, or Git's `HEAD` or uncommitted work, changed between planning and the first write; nothing is written, run it again (§5.15, 0103). |
| `UPGRADE_NOT_COMMITTED` | 5 | `upgrade`: Git refused the upgrade's commit (a hook, or `HEAD` moved); its files are back as they were, and the index too unless the message names what is still staged (§5.15, 0103) |
| `MIGRATION_0027_FIRST` | 5 | `upgrade` (`--dry-run` included) and `sync plan` on a brain whose `brain.json` still has `notion.databases.review` or `notion.databases.questions`: the 0.16.0 Notion migration (0027) hasn't run, and only a 0.16.x CLI can do its one read of those databases. The message says to install the latest 0.16.x, run migration 0027 with it, then upgrade; `details` `{ keys }` names the keys found; nothing in the brain is changed (§5.15, §5.14.2; 0.22.0, CC-347) |
| `REPO_NOT_FOUND` | 4 | a `repo` command's repo isn't in `brain.json`, or its `path` isn't a Git working tree (0042) |
| `REPO_IS_BRAIN` | 4 | `repo add` was given the brain itself (0042) |
| `INSTRUCTIONS_SYMLINK` | 4 | `link`: the repo's `CLAUDE.md` is a symbolic link that doesn't resolve to its own `AGENTS.md` (§5.12) |
| `REPO_COMMIT_UNKNOWN` | 4 | a commit given to, or recorded for, a `repo` command doesn't exist in the repo, or isn't an ancestor of the commit it is compared with |
| `MODULE_OFF` | 4 | a command needs a module that `brain.json` `modules` turns off (0048, schema §12): `sync tasks` with Tasks off, and from 0.23.0 `sync closed`, `sync closed-question` and `sync closed-record` (§5.14.18); from 0.18.0 the `factory` write commands, `factory read` and a Factory's workflow whose module was turned off later, with Factories off (§5.39, connected-workflows.md §12) |
| `KIT_MISSING` | 4 | a `repo` command needs a linked repo's `brain-kit.json` and there is none; or `kit write --replace` names a kit that isn't there (§5.29) |
| `KIT_INVALID` | 4 | a link kit fails its schema or a check of linked-repos.md §2.2; `details` lists `{pointer, message}` (§5.29) |
| `KIT_EXISTS` | 4 | `kit write` without `--replace` found a `brain-kit.json` (§5.29) |
| `KIT_CHANGED` | 4 | `kit write --replace` names a hash that isn't the current kit's: it changed since the user saw it (§5.29) |
| `NO_KIT` | 4 | `repo tasks` on an entry linked without a kit, or `repo refresh` on one whose repo has no kit file, without `--path` (§5.29) |
| `MODE_CONNECTED` | 4 | `repo tasks` on a repo whose tasks are connected to Notion (§5.29) |
| `NO_TASKS` | 4 | `repo tasks` on a kit without `tasks` (§5.29) |
| `CONFIRMATION_REQUIRED` | 4 | `kit write` or `repo new` without `--confirm` (§5.29, linked-repos.md §3) |
| `CONFIRMATION_MISMATCH` | 4 | `--confirm` isn't the hash of the kit bytes the command would write (§5.29) |
| `MEMORY_CHANGED` | 4 | `memory retire`, `keep` or `review-on`: the memory file's hash isn't the `--hash` the user answered about; `details` `{ id, version }` names the current one; nothing is written (§5.58; 0.23.0) |
| `STALE_RECORD` | 4 | a workflow record changed since the caller read it (`--rev`, or a change between the command's read and write); nothing is written (connected-workflows.md §10.1) |
| `CLAIMED` | 4 | `workflow item claim` on an item another session holds; `details` `{ holder }` (§10.1) |
| `NOT_APPROVED` | 4 | `workflow item claim` on an item whose scope and criteria aren't approved (§7); `workflow item put` with a `process` that isn't approved as it is now, and `process approve` of a page not read whole (§5.62; 0.26.0) |
| `DESTINATION_TAKEN` | 4 | `workflow new` for a destination, or a linked repo, that an open workflow already has (§3.1); from 0.18.0 `workflow set` with a Factory that has one (§3.5); from 0.21.0 `inputs move` for a capture whose name is taken where it would go (§5.50.8) |
| `TASK_TAKEN` | 4 | `workflow item put` with `task`: another work item, or another clone's, holds that task; `details` `{ workflow, item, holder }`, each `null` when unknown here (connected-workflows.md §8.4; 0.18.0) |
| `FACTORY_NOT_FOUND` | 4 | a `factory` command's id or name is no entry of `brain.json` `factories` (§5.39; 0.18.0) |
| `FACTORY_EXISTS` | 4 | `factory add`: the folder is a linked repo, or a Factory that isn't archived has it, or the name is another entry's (§5.39; 0.18.0) |
| `POINTER_EXISTS` | 4 | `workflow new` in a folder whose pointer names an open workflow (§3.1) |
| `WORKFLOW_NOT_FOUND` | 4 | a `workflow` command names no workflow in the brain (§12) |
| `WORKFLOW_UNREADABLE` | 5 | a record under `_workflows/` or, from 0.26.0, `_tasks/` exists and can't be read, or isn't a JSON record: every command that looks a workflow up or loads its records refuses, so an open workflow is never taken for none; `details` `{ path, reason }`; nothing is written (`lint` flags it, `workflow-record`; connected-workflows.md §12; 0.21.0) |
| `WORK_NOT_MOVED` | 4 | a `workflow` command that would write on work still tied to a Project or an Area, other than the move, the end and bringing back what an AI finished; `details` `{ workflow, folder, destination }`; nothing is written (connected-workflows.md §3.6; 0.26.0) |
| `WORKFLOW_ENDED` | 4 | a `workflow` command other than `find` and `show` on an ended workflow (§12) |
| `BRAIN_BUSY` | 5 | Git's index stayed locked for 10 seconds; run the command again (connected-workflows.md §10.1). `upgrade` and `upgrade --back` (0.26.0): a scheduled run is going on; nothing is written (§5.15). |
| `RETIRED` | 2 | a command retired in this version (`source full-text`, 0049; `proposal revise`, 0096); the message names what replaces it |
| `SNAPSHOT_INCOMPLETE` | 4 | `sync snapshot`, `sync plan`: a database the pull was to read has no finished read (§5.14.10, §5.14.2; 0.20.0) |
| `CUT_OFF_NOT_RECORDED` | 4 | `sync snapshot --since`: the pull record has no cut-off, or a time it gives is after it; read every database whole, with no `--since` (§5.14.10; 0.22.0) |
| `SNAPSHOT_NOT_CURRENT` | 5 | `sync plan`: the snapshot isn't this computer's newest pull, or the brain published since it was read (§5.14.2; 0.20.0) |
| `PLAN_INVALID` | 4 | `sync apply`, `sync render`: the plan is from before 0.20.0, was edited, is another brain's, or is resumed with other options (§5.14.3; 0.20.0) |
| `PLAN_OTHER_SNAPSHOT` | 5 | `sync apply`: the plan was made from another snapshot than the newest pull's (§5.14.3; 0.20.0) |
| `PLAN_APPLIED` | 5 | `sync apply`: the plan is already fully applied (§5.14.3; 0.20.0) |
| `PLAN_STALE` | 5 | `sync apply`: the brain changed since the plan was made, or a later plan was started (§5.14.3; 0.20.0), or another `sync apply` applies the plan (0.22.0); `sync closed-record`: the plan's bookmark isn't the file's (§5.14.18; 0.23.0) |
| `PULL_FIRST` | 5 | `sync edits on`: this computer has no pull whose plan was applied to its end (§5.14.24; 0.26.0) |
| `PULL_REQUIRED` | 5 | `sync render` for a publication without the run's pull behind it (§5.14.4; 0.20.0); `sync publish` on a render whose pull is no longer the one in force (§5.14.16; 0.22.0) |
| `LEDGER_NOT_OPEN` | 5 | `inputs close`, `inputs finish`: the run has no ledger that can be read, or the run's log line closed it; `inputs list` gives one (§5.50; 0.20.0) |
| `INPUT_NOT_SETTLED` | 4 | `inputs close`: the program doesn't see the outcome given, such as a source that isn't there or a budget that isn't spent; `details` `{ id, missing }`; the input stays open (§5.50.4; 0.20.0). `inputs move`: the brain hasn't taken the file in; the file stays where it is (§5.50.8; 0.21.0). `sync tasks --keep`: the note has a kept task `sending` or `unsure`; `details` `{ id, keys }`; nothing is saved (§5.14.5; 0.22.0) |
| `WRITE_CONFLICT` | 5 | a file appeared at a path the command was creating, after it read the brain (another writer), or a file that `link` was replacing changed since it was read (0.21.0), or a run's record changed since it was read, or its lock stayed held (§3.6 item 8; 0.22.0), or `sync publish`, or a form of `sync sends` that changes the send list, found another holding `_runs/publish.lock` (§5.14.16, §5.14.17; 0.22.0). Nothing is kept (§3.6); re-run the command |
| `AGENT_NOT_FOUND` | 3 | `schedule install` found no executable of the brain's agent (`claude`, or `codex` from 0.17.0) to schedule, on `PATH` or, for `claude` from 0.25.0, where Anthropic's installer puts it (0051, 0110 §9, §5.21); `schedule sign-in` the same for `claude`; it replaces `CLAUDE_NOT_FOUND`, with the same exit code |
| `FOLDER_PROTECTED` | 3 | `schedule install` on macOS, for a brain in a folder macOS protects and with no entry on this computer yet: a scheduled run may never start there, so nothing is written (§5.21; 0.25.0) |
| `BRAIN_NOT_GIT` | 3 | `schedule install` with agent `codex` in a brain folder that is not a Git working tree: `codex exec` refuses to run there (§5.21; 0.17.0); from 0.20.0 `secrets scan` there, which has no commit to check (§5.45) |
| `SCHEDULE_NOT_INSTALLED` | 4 | `schedule test` on macOS or Windows with no entry of the brain installed on this computer (§5.21.12; 0.23.0) |
| `SIGN_IN_NOT_FINISHED` | 3 | `schedule sign-in` when `claude setup-token` didn't finish or couldn't start: nothing is saved (§5.21.11; 0.23.0) |
| `SCHEDULE_NOT_SET` | 4 | `schedule install` with no job while `settings.schedule` isn't an object: there is no schedule in the brain to install (§5.21; 0.17.0) |
| `CLEANUP_OFF` | 4 | `cleanup apply` while `settings.cleanup.auto` is `off`: nothing is applied alone (§5.38; 0.17.0) |
| `NOT_A_CLEANUP` | 4 | `cleanup undo` on a proposal that the clean-up didn't apply alone, or whose commit isn't found (§5.38; 0.17.0) |
| `ALREADY_UNDONE` | 4 | `cleanup undo` on a clean-up already undone (§5.38; 0.17.0) |
| `UNDO_STALE` | 5 | `cleanup undo`: a file the clean-up wrote changed since; `details` lists each; nothing is written (§5.38, weekly-review.md §15.3; 0.17.0) |
| `SKILL_MISSING` | 3 | `schedule install` for a job whose skill the brain doesn't have (`catch-up` without brain-catch-up) |
| `SKILLS_PIN_INVALID` | 3 | the brain's `skills.lock.json` is invalid (§5.28) |
| `SKILLS_INCOMPATIBLE` | 3 | the brain's pinned skills exclude the running CLI (§5.28) |
| `SKILLS_SNAPSHOT_MISSING` | 3 | a pinned skill's `SKILL.md` is missing from a tree; for `link`, a pinned file it copies is missing or differs (§5.28) |
| `SKILLS_SNAPSHOT_INVALID` | 3 | the package snapshot is invalid or excludes the running CLI (`init`, `upgrade`, `link` on an unpinned brain), or a released snapshot changed content under the same version (`upgrade`) (§5.28) |
| `SKILLS_DOWNGRADE` | 5 | `upgrade` would lower the pin's version under the same snapshot name (§5.28) |
| `RECOVERY_NEEDED` | 5 | an interrupted multi-file write left `_journal/<op>.json`, or `_journal/` can't be read: every command except `recover` refuses until `brain recover` ran; from `recover` itself, what stopped it, with `details` `{ op, outcome, paths }`; from a write that failed and couldn't put every file back, the same with `cause`, the first error (§5.24.1; 0.21.0) (§5.24, capture-and-review §7.11) |
| `CLOSED_TASKS_UNREADABLE` | 5 | `_assistant/closed-tasks.json` cannot be read or isn't of its shape and version: `sync closed`, `sync closed-question` and `sync closed-record` refuse rather than offer a task again or replace the file (§5.14.18; 0.23.0) |
| `PROCESS_UNREADABLE` | 5 | a file of `_assistant/processes/` cannot be read, isn't of its shape and version, or is another page's: `process read`, `approve` and `withdraw`, and `workflow item put` with `process`, refuse rather than take it for an approval or replace it (§5.62; 0.26.0) |
| `PLACES_UNREADABLE` | 5 | `_assistant/places.json` cannot be read or isn't of its shape and version: the `sync places` commands and `assistant findings` refuse rather than ask again about what the user left without a place, or replace the file (§5.14.22; 0.26.0) |
| `TAKEN_IN_UNREADABLE` | 5 | `_assistant/taken-in.json`, or the `taken-in-unfinished.json` beside it, cannot be read or isn't of its shape and version: every command that reads Notion's new rows refuses, rather than take a row in twice or ask again about one the user left in Notion (§5.14.23; 0.26.0) |
| `DISMISSALS_UNREADABLE` | 5 | `_assistant/dismissals.json` cannot be read or fails its schema: `assistant findings`, `assistant dismiss` and `area read`/`area brief` (§5.40) refuse rather than show skipped findings again or replace the file (`lint` flags it; [assistant.md](assistant.md) §8) |
| `LOG_UNREADABLE` | 5 | `log find`: `log/` or a month's file exists and can't be read; `details` `{ path }`; no line is shown, so a log that can't be read is never taken for one with no such line (§5.51; 0.20.0) |
| `WEEKLY_STATE_UNREADABLE` | 5 | `_weekly/state.json` cannot be read or fails its schema: `weekly plan` and `weekly record` refuse rather than show every finding again or replace the file, and from 0.21.0 `area read` and `area brief` rather than leave out the Clean-up line (§5.40) (`lint` flags it; [weekly-review.md](weekly-review.md) §9.5; 0.15.0) |
| `WEEKLY_TOO_LONG` | 4 | `weekly record`: the report's body is over 450 words, the header and link targets not counted; nothing is written, and the skill shortens its own prose ([weekly-review.md](weekly-review.md) §3.4; 0.15.0) |
| `SUPPRESSIONS_UNREADABLE` | 5 | a `_suppressions/` record cannot be read or is malformed: `query`, `views`, `source extract`, `source cleanup-plan`, `source forget` and `pull plan` refuse rather than treat the brain as unrestricted, and never replace the damaged file (`status` reports it, `lint` flags it; capture-and-review §5.3) |
| `DIRTY_TREE` | 5 | `source extract`, and from 0.17.0 `cleanup apply` and `cleanup undo`, and from 0.18.0 `factory overview` with `--written`, found the brain not a Git work tree, or with uncommitted changes and no journal |
| `FILE_ALREADY_A_ROW` | 4 | `minutes row`: a `meeting-file` log line already holds the file's hash; `details` `{ page }` names its row (§5.37) |
| `BRAIN_CLI_NOT_FOUND` | 3 | `schedule install` from 0.20.0 found no `brain` executable on `PATH` for the one entry to run (§5.21.1) |
| `NOT_ACKNOWLEDGEABLE` | 4 | `ack` on a warning that is never silenced: trust, data loss, recovery, a failed or missed run, the agent's sign-in (§5.2, §5.41; 0.20.0) |
| `UNKNOWN_WARNING` | 4 | `ack` on a key that is no current warning of `status`'s `attention` (§5.41; 0.20.0) |
| `NOTION_UNREACHABLE` | 3 | `notion token set`: Notion didn't answer the check (a `429`, a `5xx`, no answer in 10 seconds, no network); nothing was saved and a token saved before stays in use (§5.57.2). A command's `notionCall` with no answer at all: `details` `{ method, path }`, whether the call reached Notion unknown (§5.57.4) (0.22.0) |
| `NOTION_TOKEN_REFUSED` | 3 | a command calling Notion with the brain's token got `401`: the refusal is recorded, no other call is made, and runs take today's path until `notion token set` (§5.57.4, §5.57.5; 0.22.0) |
| `NOTION_TEST_API_SET` | 2 | `notion token set` while `UB_TEST_NOTION_API` is set: a token is checked only with Notion itself; nothing is asked or called (§5.57.2; 0.22.0) |
| `NOTION_TOKEN_NOT_IN_USE` | 3 | `notion save`, `notion compare`, `database read`, `database look` and `database connect --field` too, which have no path without the token (§5.61; 0.26.0); `sync pull`, `sync publish`: `notionAccess` gave today's path (no token, none on this computer, no store, unreadable, or refused); `details` `{ reason }`; nothing is called, and the skill reads or writes Notion with the local connection's tools, or says that it can't on the hosted one (§5.14.15, §5.14.16, §5.57.7; 0.22.0) |
| `NOTION_READ_INCOMPLETE` | 3 | `database read`, `database look`, `database connect --field`: the table couldn't be read (`details` `{ database, why, status }`); no row is printed (§5.47; 0.26.0). `notion save`, `notion compare`: Notion stopped answering (`details` `{ pages, databases, status }`), didn't give the page of `--page` (`{ page, why, status }`), or opened nothing of the space (`{ unread }`); no file is written (§5.61.2; 0.26.0). `sync pull`: a database's read stopped before its last page (a `400`, `403` or `404`, or retries that ran out); `details` `{ database, query, pages, status }`; no snapshot is written and the pull record stays as it was (§5.14.15; 0.22.0) |
| `NOT_A_TERMINAL` | 2 | `schedule sign-in` too (§5.21.11; 0.23.0); `notion token set` without `--window` too (§5.57.2; 0.22.0); `schedule token set` without a terminal on standard input and output: the token is typed only by the user, never through an agent's tool (§5.21.8; 0.20.0) |
| `SECRET_STORE_UNAVAILABLE` | 3 | `notion token set` and `remove` as `schedule token`'s (§5.57; 0.22.0); `schedule token set` on a system with no secure store the product uses (neither macOS nor Windows), or whose store didn't save or confirm the token (§5.21.8), or `schedule token remove` whose delete the store refuses (§5.21.8; 0.20.0) |
| `WINDOW_NOT_OPENED` | 3 | `notion token set --window`: the password window couldn't open, or nobody would see it; `details` `{ reason, error }`, `reason` `sandbox`, `remote` or `system`; nothing was asked or saved (§5.57.2.1; 0.26.0) |
| `REPORT_NOT_SAFE` | 5 | `problem-report`: the private-content scan found something private after redaction; `details` lists `{ line, kind }`, never the value; nothing is offered for sending (§5.43; 0.20.0) |
| `SWITCH_OFF` | 4 | what the command was asked to do reaches outside the computer through a switch that is off; `details` `{ switch, label, turn_on }`; nothing is read or written (§5.44; 0.20.0) |
| `SECRET_FOUND` | 5 | `secrets scan`: what is being committed holds a key or token; `details` lists `{ path, line, rule, fingerprint }`, never the value; the brain's pre-commit hook stops the commit (§5.45; 0.20.0). Also `audit questions write`, before it writes (§5.60.2; 0.23.0) |
| `TEST_QUESTIONS_UNREADABLE` | 5 | `audit questions read`: `test-questions.md` isn't of the form `audit questions write` writes; `details` `{ line }` (§5.60.3; 0.23.0) |
| `RULE_NOT_FOUND` | 4 | `pull plan` or `pull record` for an app with no source rule (`_connected/<app>.json`), or `pull rule --remove` with none (§5.46; 0.20.0) |
| `RULE_REFUSED` | 4 | `pull plan` under a rule, or a connected database, whose tag check refused it; `details` `{ rule, at, untagged }`; nothing is planned until `pull rule` (or `database connect`) gives it a new tag (§5.46.2; 0.20.0) |
| `CONNECTED_UNREADABLE` | 5 | a file of `_connected/` cannot be read or fails its schema: `pull` refuses rather than read the rule wrongly or replace the file (`lint` flags it, `connected-record`; §5.46; 0.20.0) |
| `DATABASE_NOT_FOUND` | 4 | a `database` or `pull` command, or `switch check` (0.26.0), names no entry of `brain.json` `databases`, or, for `pull plan` and `pull record`, one whose `state` isn't `source`, and for `database read` one that isn't `reference` (0.26.0); `details` `{ name, state }` (§5.46, §5.47; 0.20.0) |
| `DATABASE_EXISTS` | 4 | `database add`: another entry has the name, or the same `app`, `id` (and `sheet`); or `--id` alone for an entry that already has one (§5.47; 0.20.0) |
| `PARENT_NOT_PUBLISHED` | 4 | `database add` without `--id` (a Notion database about to be made), or `database change` of an entry with no `id` yet, whose Area or Project has no Notion page to make it under; nothing is written; publish the Area or Project first (§5.47; 0.20.0) |
| `TASK_BOUND` | 4 | `sync tasks --source` on a source with `pulled_by`: more than 3 items without `--asked`; `details` `{ source, items, bound: 3 }`; nothing is rendered (§5.14.5; capture-and-review §14.8; 0.20.0) |
| `AGREED_UNREADABLE` | 5 | `_agreed/state.json` cannot be read or fails its schema: the commands §5.10.1 names refuse rather than lose what was agreed (`lint` flags it, `agreed-state`; 0.20.0) |
| `UPGRADE_NEEDS_YOU` | 5 | `upgrade`: an edit, a file or a name of yours would be lost, or a skill or Factory of yours uses a name the release changed; `details` `{ items }` names each with its answers; nothing is written (§5.15.1; 0.21.0). `upgrade --back` (0.26.0): also what still waits in Notion (§5.15.2) |
| `BACK_NOT_POSSIBLE` | 5 | `upgrade --back`: this brain can't go back to 0.25.0; `details.reason` says why; nothing is written (§5.15.2; 0.26.0) |
| `SKILL_NOT_FOUND` | 4 | a `skills` command's name is no product skill, or there is nothing of it in the brain to act on (§5.52; 0.21.0) |
| `SKILL_TREES_DIFFER` | 4 | `skills own`: the two trees hold different edits, or two folders have the name; the message says how to choose (§5.52; 0.21.0) |
| `SKILL_VERSION_MOVED` | 4 | `skills looked`: the package has another version of the skill than the one named (§5.52; 0.21.0) |
| `SKILL_NOT_COMMITTED` | 5 | `skills product`: your version isn't all in Git, so it would be lost (§5.52; 0.21.0) |
| `SKILL_EDITED` | 5 | `skills check`: the commit changes a product skill, sub-agent or, from 0.23.0, the write path's file; `details` lists `{ path, skill }`; the brain's pre-commit hook stops the commit (§5.52.2; 0.21.0) |
| `MIGRATION_RECORD_INVALID` | 5 | `migration`: the record of a Notion migration is there and can't be read; nothing is written over it (§5.53; 0.21.0) |
| `INTERNAL` | 10 | unexpected failure |


**`LOG_UNREADABLE` is also a warning** (0.25.0), from `status`: a month file of the log can't be read (`path`), so no setup step recorded up to then counts as done ([status](cli/status.md)). `log find` still stops on it.

**`TASK_ORPHANED` and `SENDS_UNREADABLE` are warnings, not errors** (0.22.0): `TASK_ORPHANED`, from `sync publish --tasks` and `sync sends`, names a kept task whose note was never saved (`id` its note's id; §5.14.17); `SENDS_UNREADABLE`, from `status`, says the send list `_runs/sends.json` is there and can't be read, so `kept_tasks.orphaned` is `null`, never `[]` ([status](cli/status.md)).

Batch commands (`note new`, `proposal new`, `apply`, `sync apply`) also report **per-item** results with their own `reason` codes, listed under each command.

### 3.6 Write safety

1. **Validate, then write.** A command builds every file it will write in memory and validates it (schema + the lint rules that concern those files) before the first write.
2. **Atomic files.** Each file is written to a temp file in the same directory and renamed (CX-02 `fs-safe.ts`).
3. **Atomic batches.** `note new` and `proposal new` write all items or none. `apply` and `sync apply` are atomic **per item** (schema §11.2): an item's writes all land or none do; other items still proceed. If a write fails mid-way, the command restores the files it had already replaced, from the bytes each held just before, and deletes the files it had created. From 0.21.0 it reads them back: it says they were put back only when they were, and otherwise names each one, keeps their earlier text in a journal and answers `RECOVERY_NEEDED` (§5.24.1).
4. **Containment.** Each command has one allowed root (the brain, except `init`, `link`, `init --set-default`, and `inputs move`, whose root is the drop folder). Paths are resolved (symlinks included) before writing; anything outside → `OUTSIDE_ROOT`.
5. **Format (normative, so golden files and source hashes are stable).**
   - Files are UTF-8 with LF line endings and end with exactly one newline.
   - Frontmatter is serialized with the `yaml` package (v2), YAML 1.2 core schema, options `{ lineWidth: 0, flowCollectionPadding: false }`. Mappings and lists of mappings use block style. **Lists of scalars use flow style** (`projects: [prj-9x4t1b7e]`), and an empty list is `[]`. Strings are plain unless the library must quote them.
   - **Key order for new notes:** `id`, `type`, `title`, `summary`, `lifecycle`, then the type's own fields in the order of their table in schema §4, then `aliases`, `tags`, `area`, `projects`, `sources`, `relations`, `facts`, `timeline`, then `created`, `updated`, then `notion`, `last_synced`, `notion_fields`, `notion_published`. A key listed twice (e.g. `area` for goals and projects) takes its first position. **Sources** follow their table in schema §4, except that `summary` and `digest` take their positions after `title`, and the system fields go last in the order `notion_text`, `notion_parts`, `notion_text_requested`, `notion`, `last_synced`, `notion_published`, `tasks`. **Views** follow their table in schema §4. **Proposals** follow the order of the schema §11 example: `id`, `type`, `title`, `created`, `updated`, then the fields of the §11 table in order, then `notion`, `notion_published`. Absent keys are skipped. A key a command adds to an existing file goes at the position this order gives it among the keys present; existing keys never move and unknown keys are kept (CX-02 round-trip).
   - **Body separator:** a new note is written as `---\n<frontmatter>---\n\n<body>` (one blank line before the body), except a **source**, which is `---\n<frontmatter>---\n<body>`, so its `content_hash` covers exactly the body given. A note with an empty body (proposals) ends right after the closing `---\n`.
   - The CX-02 serializer (`src/lib/frontmatter.ts`) is brought in line with these rules by CX-06, the first task that edits existing notes.
6. **`updated` (one rule).** Every command that changes a note's content sets `updated` to today (the UTC date of `--now`), whatever date the change was decided or observed. Changes to system fields only (`notion`, `last_synced`, `tasks`, `notion_fields`, `notion_published`) do not change `updated`.
7. **Array order in output.** Unless a command says otherwise, path lists (`created`, `changed`, `written`) are sorted by path, and item lists follow input order.
8. **The records lock (0.22.0, CC-640).** The run's records `_runs/inputs.json` (§5.50.1) and `_runs/sync.json` (§5.14) are read again and written only while the command holds `_runs/records.lock`, so two commands that write one record at the same moment never lose a write. The lock is made exclusively, which works the same on macOS and Windows, holds `{ "pid", "host", "started" }`, and is read back. The command removes it once its write is done, only while it is still the lock this command made. A command that finds the lock held tries again for about two seconds, then stops with `WRITE_CONFLICT`, `details` `{ "record": "_runs/<file>" }`, and writes nothing. **A lock left by a stopped process** is settled as `run-due` settles `_runs/lock` (§5.21.3 step 4): a lock whose process is gone on this host, made on another host, or 3 hours old, and a lock that can't be read once its file is 3 hours old by its modification time, is left. The command removes it only while it holds `_runs/records.lock.change`, made exclusively, and only when it is still, byte for byte, the lock it found left; then it tries again. A `_runs/records.lock.change` that is 3 hours old by its modification time was left by a command that stopped mid-change, and the command that finds it removes it.

### 3.7 What counts as a note

The CLI scans these folders under the brain root: `areas/` (with `areas/briefs/`), `domains/`, `goals/`, `projects/`, `archive/`, `knowledge/`, `sources/`, `reports/`, `memories/`, `_proposals/`. Every `*.md` file there must have frontmatter with an `id` (lint error `not-a-note` otherwise). Files elsewhere (root `AGENTS.md`, `CLAUDE.md`, `README.md`, `index.md`, `log/`, dot-folders) are not notes.

### 3.8 Slugs and paths for new files

Slug of a title: Unicode NFKD, drop combining marks, lowercase, replace every run of characters outside `[a-z0-9]` with `-`, trim `-` at both ends, and if longer than 60 characters, keep the first 60 and then, if they contain a `-`, drop everything from the last `-` on (so a word is never cut in half); use `note` if the result is empty. `"María López — PM"` → `maria-lopez-pm`.

Path by type (schema §2). Dated types use the note's `date`, else `file_date` from input, else `created`:

| Type | Path |
|---|---|
| area, goal | `areas/<slug>.md`, `goals/<slug>.md` |
| project | `projects/<slug>/project.md` |
| person, org, question | `knowledge/people/<slug>.md`, `knowledge/orgs/…`, `knowledge/questions/…` (concepts are learned references since 0.9.1, 0071) |
| meeting, decision | `knowledge/meetings/<date>-<slug>.md`, `knowledge/decisions/<date>-<slug>.md` |
| source | `sources/notion/<date>-<slug>.md` for a `notion:` key (a Notion database row included), `sources/files/…` for `file:`, `sources/text/…` for `url:` and `agent:` (0032), `sources/apps/…` for `app:` (0.20.0, capture-and-review §14.2) |
| memory | `memories/<YYYY>/<MM>/<date>-<slug>.md` |
| view | `projects/<slug>/brief.md` and `decision-log.md`; `areas/briefs/<area file slug>.md` (`area_brief`); `reports/<date of generated_at>-<slug of title>.md` (`report`) |
| proposal | `_proposals/<created>-<slug>.md` |

If the path exists (for projects: the folder), append `-2`, `-3`, … to the slug until it is free.

### 3.9 Log lines

Write commands append to `log/<YYYY-MM>.md` (month of `--now`), creating it with the first line `<!-- GENERATED by brain. Append-only. -->` and a blank line. One line per item written (schema §13):

```text
- <timestamp> <op> <id> "<title>"[ <key>=<value>]…
```

`"` and `\` in titles are escaped with `\`, and CR and LF become `\r` and `\n`, so every entry is exactly one line. Values with spaces, quotes, backslashes or line breaks are quoted and escaped the same way. The file is created exclusively with its header, then lines are appended; an unreadable log is an error, never a reason to start the file over. Ops written by the CLI (`correct`, a correction sync applied up to 0.15.x, is history): `init`, `note-new`, `proposal-new`, `apply`, `sync-create`, `sync-update`, `upgrade`, `repo-add`, `repo-record`, `full-text` (before 0.6.0), `modules`, `report-new`, `report-refresh`, `report-fix`, `question-drop`, `sync-question` (the 0.16.0 read-back of Questions · Status, up to 0.21.x), `assistant-dismiss`, `weekly-corrections` (0.15.0, §5.34). Skills add their own (`ingest`, `publish`, `catch-up`, `query`, `assistant`, `reflect`, `setup`; from 0.25.0 `notion-read` (§5.11); from 0.17.0 `minutes-written` and `meeting-file`, which `minutes check` and `minutes row` read, §5.36, §5.37; `weekly` is written by `brain weekly record`, weekly-review.md §9.2) with `brain log` (§5.11). `setup` lines are setup.md §4.1's, and `brain status` reads them (§5.2). `index` and `views` do not log.

**The clean-up lines (0.17.0, weekly-review.md §15, §5.38).** Each mechanical item applied alone logs `tidy <proposal id> "<title>" tidy=<pair_half|moved_link|repeated_value|exact_duplicate|stale_draft>` in its own commit; an undo logs `tidy-undo <proposal id> "<title>" restored=<n>`; `cleanup ticks` logs `weekly-ticks - week=<YYYY-Www> applied=<n> declined=<n> open=<n> stale=<n> waiting=<n> undone=<n> skipped=<n>`.

**The area read line (0.19.0, §5.40).** `area brief` logs `area-read - "<area title>" area=<area id> by=<weekly|session>` when it writes a read; an unchanged read logs nothing.

**The left-out line (0.25.0, §5.50.10).** `inputs leave` logs `left-out - "" ids=<input id>,<input id>`: ids only, one line a call.

**The Factory lines (0.18.0, §5.39).** `factory-add`, `factory-set` and `factory-archive` log `<op> - "<name>" factory=<fac id>`; `factory overview --written` logs `factory-overview - "<name>" factory=<fac id> by=<session|catch-up>` when it records a new text. `repo add`, `repo unlink` and `modules on factories` log their own lines only.

**The connected-source lines (0.20.0, capture-and-review §14).** Counts and codes only: never an item's text, subject, sender, file name or a value (#550 default 18).
- `pull record` (§5.46.3) logs `pull - rule=<gmail|drive|slack|teams|calendar|database:<name>> listed=<n> taken=<n> duplicate=<n> passed=<n> left_out=<n> repeated=<n> unread=<kind>:<n>,… left=<n> failed=<n> refused=no`, `unread` left out when nothing was unread; `duplicate` counts what was already in, unchanged items found on reading included, `passed` the files passed over in this pull or before it, and `left_out` what a never line dropped, in this pull or before it; a refused rule logs `pull - rule=<rule> listed=<n> untagged=<n> refused=yes`.
- `pull rule` logs `pull-rule - rule=<app> action=<created|changed|removed>`.
- The `note-new` line of a source with `pulled_by` has an empty title (`note-new <id> ""`): the title is often the item's subject or file name (capture-and-review §14.5).
- The skill logs a write to a row of your database (capture-and-review §14.9.6) with `brain log row-write - database=<name> role=<role> outcome=<written|changed|declined|failed>`: `changed` when the value moved since you saw it and the write was asked again, `declined` when you said no.

**The mark's line (0.20.0).** `brain mine` logs its line as §5.49 gives it: ids and field names only.

**The run's slot (0.20.0, §5.21.1).** When the CLI writes a `catch-up` line with `mode=unattended` (`brain log`, §5.11) or a `weekly` line with `mode=unattended` (`brain weekly record`, or `brain log weekly`, weekly-review.md §9.2), and the environment has `UB_RUN_SLOT` holding a UTC timestamp and `UB_RUN_JOB` naming that line's job (`catch-up`, or `weekly-review` for `weekly`), it adds `slot=<that timestamp>` as the line's last pair. A `slot` in the arguments is replaced. So a run that did work on any computer marks its slot in Git, and `status` and `run-due` count that slot as run (§5.2, §5.21.3). A run that found nothing writes no line, as before.

**The catch-up line (0045, 0051).** An attended catch-up logs `catch-up - notes_read=<n> seconds=<s>`. Before 0.20.0, whose line and counts are in the next paragraph, an unattended one (§6.1) logged `catch-up - mode=unattended inputs=<n> left=<n> skipped=<n> waiting=<n> failed=<n>[ failures="<reason>; <reason>"] report=<yes|no> notes_read=<n> seconds=<s>`: `inputs` taken in (failed ones included), `left` the inputs beyond the budget, `skipped` the inputs skipped for a blocker, `waiting` the decisions the next session asks, from this run or before it (`proposal list --waiting`'s `counts.waiting`, §5.6; counted by `brain log` since 0.18.0, §5.11), `failed` the steps that failed, `failures` their reasons in a few words each ("Notion login"), `report` whether it wrote a Catch-up row (§6.1; the line comes after the row). A `catch-up` line without `mode=unattended` is attended, as every line before 0.7.0 is. `brain status` reads these lines (§5.2).

**The catch-up line from 0.20.0 ([0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.6).** An unattended one is `catch-up - mode=unattended inputs=<n> left=<n> skipped=<n> open=<n> waiting=<n> failed=<n>[ failures="<reason>; <reason>"] complete=<yes|no> report=<yes|no> notes_read=<n> seconds=<s>`. `brain log` writes every count, `failures` and `complete` from the run's ledger (§5.11), and what each one counts is §5.50.5's, which also settles the two cases of CC-420: a conflicted row with a request, and a report with a What to fix, are not inputs and not in `skipped`. A line without `complete` is from before 0.20.0: it is read as it always was, and nothing is said about its completeness. An attended line is unchanged.

### 3.10 A secret the product holds (0.20.0, decision [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §3; [0137](../decisions/0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) §1)

The rule for every secret the product holds: a token, a key or a password the CLI keeps for the user. It is built for the first one, the scheduled Claude Code runs' token (§5.21.8), and any later secret reuses that module and these rules, with no second mechanism (#550 check 12 found none before it; 0125 §4 recorded the rule, and 0137 built it).

- **Only in the computer's secure store.** The macOS Keychain, through `/usr/bin/security`; on Windows, the Credential Manager, a generic credential kept on this computer (`CRED_PERSIST_LOCAL_MACHINE`). Never in a file, in the brain, in `brain.json`, in a scheduler entry, in a log, in `_runs/`, on a command line or in any output. On a system with neither store the feature that needs the secret isn't offered, and the command that would save one fails with `SECRET_STORE_UNAVAILABLE`.
- **One item per secret, per brain, per computer,** named after the secret and the brain's `<folder>-<hash>` (§5.21): on macOS service `eu.ultimate-brain.<secret>` and account `<folder>-<hash>`; on Windows target `eu.ultimate-brain/<secret>/<folder>-<hash>`. Each computer holds its own item; another computer's is saved there.
- **The brain holds the name only,** in the setting of the feature that uses it (schema §12), so every computer knows a secret is expected, and none holds its value.
- **Typed only by the user,** in a terminal of their own: the command that saves it refuses without a terminal (`NOT_A_TERMINAL`), and the store's own prompt reads the value, so neither the CLI's arguments nor the agent session ever hold it. From 0.26.0 the Notion token alone can also be typed in the system's password window, which the agent's command opens and whose text the agent never sees: `notion token set --window` (§5.57.2.1, [0199](../decisions/0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) §2). From 0.23.0 `schedule sign-in` (§5.21.11) takes the token from `claude setup-token`'s output in that terminal instead, holds it in memory only to check and save it, and replaces it with `(the token: kept, not shown)` in what it passes on to the screen. From 0.21.0 the same command checks the value before it replaces the one in use ([0160](../decisions/0160-the-command-that-saves-the-scheduled-sign-in-checks-it-first.md)), and puts it on no command line and in no output. An agent sees a name and a state (saved, missing), never the value.
- **Read only by the one command that uses it,** at the moment it is used, and passed only in the environment of the one process that needs it; dropped from memory once that process has started. Nothing else reads it, besides the check of the command that saves it: `status` checks that the item exists, without its value.
- **A store that can't be read never falls back** to a file, to a value in the environment or to another sign-in: the use fails with a keyed problem (§5.2), which the next good use withdraws.
- **Replaced** by saving again; **removed** by the feature's remove command, which also removes the name from the brain's settings, and on one computer by `brain schedule remove --here` for the schedule's item there (a `notion-token` stays: it isn't the schedule's, §5.57.3). When the store refuses the delete, the feature's remove command fails with `SECRET_STORE_UNAVAILABLE` and changes nothing; `schedule remove --here` still removes the entries and reports the item as `refused` (§5.21).

| Secret | Its name in the brain | Saved, removed | Read by |
|---|---|---|---|
| `claude-token`, from `claude setup-token` (0.20.0) | `settings.schedule.token` | `brain schedule token set` and `remove` (§5.21.8) | `brain run-due`, for a scheduled Claude Code run |
| `notion-token`, the API token of an internal connection that the workspace's owner makes, or from 0.26.0 a personal access token (0.22.0, [0169](../decisions/0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md)) | `notion.token` | `brain notion token set` and `remove` (§5.57) | `notionAccess`, for the program's own Notion reads and writes (§5.14), in the command that makes them (§5.57.4), and for the address of an attached file (§5.50.12) |

From 0.22.0 the program calls one service with a secret, Notion, with `notion-token` (0169 amends 0137's "the brain's program calls no service"). From 0.25.0 `inputs fetch` also downloads an attached file from the hosts where Notion keeps them, without the token (§5.50.12). A token Notion refuses is kept no longer in use: the command stops, and runs take today's path, with what the agent's own connection can do (§5.57), until the user saves a new one (§5.57.5). That is the one case where a run goes on without the secret.

A later secret adds a row here, in the decision or contract that brings it, and is built in the store module of §5.21.8.

---

## 4. Brain resolution

Every command except `init` resolves the brain in this order (CX-02 `brain-path.ts`, 0014):

1. `--brain <path>`
2. `BRAIN_DIR` environment variable (non-empty)
3. `~/.config/ultimate-brain/config.json` → `{"brain": "<path>"}` (`~` expanded; relative paths resolved against the config file's folder)

The first one present wins; later ones are not consulted even if the first is invalid. There is **no** discovery from the current directory. Then:

- path missing, not a directory, or no `brain.json` → `BRAIN_NOT_FOUND`
- the path itself contains both `spec/cli.md` and `src/cli.ts` → `BRAIN_IS_PRODUCT_REPO`. Only the path itself is checked, so a test fixture brain inside the product repo (`tests/fixtures/brain-acme/`) resolves normally
- `brain.json` is not a JSON object → `BRAIN_CONFIG_INVALID`; `schema_version` ≠ 1 → `SCHEMA_VERSION_UNSUPPORTED`
- From 0.26.0, a valid `skills.lock.json` whose `installed_by` precedes 0.25.0 → `BRAIN_VERSION_UNSUPPORTED` before any writes, even for an upgrade or a dry run. The message in the brain’s language says to upgrade the brain with 0.25.0 first, then install 0.26.0 and run the upgrade again. When the lock is absent or invalid, the version is read from the brain's Git history: the newest commit that added or changed `skills.lock.json` and holds a valid one gives its `installed_by`. The brain's creation, every upgrade and every step back commit that file, and a `git revert` of an upgrade brings the earlier one back, so the newest is the version the brain is on. No commit message is read, since a person can write one. 0.25.0 or later → the command goes on, to the existing pin checks and repair path. An earlier version → `BRAIN_VERSION_UNSUPPORTED` for every command that opens a brain, with the same two steps and nothing written. When no version is found (no such commit, no Git, or a history that can't be read), `brain upgrade` refuses the same way, with `installed_by: null` in the error's details, so an old brain is never marked as a new one; the other commands go on to the existing pin checks, which say that the brain isn't pinned or that its lock is damaged. Git is read only when the lock is absent or invalid.

Resolution does not run the full [brain.schema.json](schemas/brain.schema.json) check, so `lint` can still report a bad `brain.json` (rule `brain-config`). Commands that use a section of it (`config set`, `sync …`, `status` for `notion`) validate the whole file first and fail with `BRAIN_CONFIG_INVALID`.

Global config schema: `{"brain": string}`, no other keys.

### 4.1 Writing commands, and the brain you are in (0.20.0, decision [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.2)

Every command is in exactly one of two lists. A **writing command** can change a file, the schedule's entry or the secure store, in the brain or outside it. A **reading command** changes nothing, with one exception: `query` and `recall` count the memories they deliver in `_runs/memory-deliveries.json`, on this computer only (memory.md §9, 0.21.0). A command is listed by its name, whatever its options: `index --check` and `note new --dry-run` are writing commands. The lists are kept once in the code, in `src/lib/command-lists.ts`, and every rule about writing commands uses them; a new command is added there and here, and a test fails while it is in neither. Here and in the code, each list holds one command per line, in alphabetical order.

- **Writing:**
  - `ack`
  - `apply`
  - `area brief`
  - `assistant dismiss`
  - `audit questions write`
  - `cleanup apply`
  - `cleanup ticks`
  - `cleanup undo`
  - `config set`
  - `config unset`
  - `database add`
  - `database change`
  - `database connect`
  - `database ignore`
  - `database known`
  - `database remove`
  - `factory add`
  - `factory archive`
  - `factory overview`
  - `factory set`
  - `index`
  - `init`
  - `inputs close`
  - `inputs finish`
  - `inputs leave`
  - `inputs list`
  - `inputs move`
  - `link`
  - `log`
  - `memory keep`
  - `memory retire`
  - `memory review-on`
  - `migration record`
  - `mine`
  - `modules off`
  - `modules on`
  - `note new`
  - `notion save`
  - `notion token remove`
  - `notion token set`
  - `process approve`
  - `process withdraw`
  - `proposal backlog`
  - `proposal new`
  - `proposal settle`
  - `pull record`
  - `pull rule`
  - `question drop`
  - `recover`
  - `repo add`
  - `repo kit write`
  - `repo new`
  - `repo record`
  - `repo refresh`
  - `repo unlink`
  - `report fix`
  - `report new`
  - `run-due`
  - `run-due reply`
  - `schedule dismiss`
  - `schedule install`
  - `schedule pause`
  - `schedule remove`
  - `schedule resume`
  - `schedule sign-in`
  - `schedule token remove`
  - `schedule token set`
  - `secrets allow`
  - `skills check`
  - `skills looked`
  - `skills own`
  - `skills product`
  - `source cleanup-propose`
  - `source extract`
  - `source forget`
  - `status-line off`
  - `status-line on`
  - `switch off`
  - `switch on`
  - `sync added`
  - `sync apply`
  - `sync brief`
  - `sync closed-record`
  - `sync edits`
  - `sync edits off`
  - `sync edits on`
  - `sync list-again`
  - `sync places-fill`
  - `sync places-record`
  - `sync publish`
  - `sync pull`
  - `sync record`
  - `sync sends`
  - `sync snapshot`
  - `sync take`
  - `sync tasks`
  - `sync undo`
  - `upgrade`
  - `views`
  - `weekly corrections done`
  - `weekly evidence`
  - `weekly mark-checked`
  - `weekly plan`
  - `weekly record`
  - `weekly select`
  - `weekly snapshot`
  - `workflow adopt apply`
  - `workflow artifact put`
  - `workflow item claim`
  - `workflow item put`
  - `workflow new`
  - `workflow op state`
  - `workflow reconcile`
  - `workflow resolve`
  - `workflow set`
  - `workflow summary`
- **Reading:**
  - `area read`
  - `assistant findings`
  - `audit questions read`
  - `audit repos`
  - `cleanup plan`
  - `config get`
  - `database list`
  - `database look`
  - `database read`
  - `database show`
  - `factory list`
  - `factory read`
  - `id new`
  - `inputs fetch`
  - `inputs key`
  - `inputs look`
  - `inputs text`
  - `lint`
  - `log find`
  - `memory review`
  - `migration show`
  - `minutes check`
  - `minutes row`
  - `modules`
  - `notion check`
  - `notion compare`
  - `problem-report`
  - `process read`
  - `proposal list`
  - `proposal revise`
  - `pull plan`
  - `query`
  - `recall`
  - `reflect`
  - `repo changes`
  - `repo health`
  - `repo kit check`
  - `repo show`
  - `repo tasks`
  - `schedule list`
  - `schedule show`
  - `schedule test`
  - `secrets scan`
  - `skills changes`
  - `source check`
  - `source cleanup-plan`
  - `source diff`
  - `source extract-plan`
  - `source full-text`
  - `status`
  - `status-line`
  - `switch`
  - `switch check`
  - `sync closed`
  - `sync closed-question`
  - `sync list`
  - `sync places`
  - `sync places-question`
  - `sync plan`
  - `sync properties`
  - `sync render`
  - `sync shows`
  - `sync tracked`
  - `sync waiting`
  - `sync wording`
  - `weekly checked`
  - `weekly corrections list`
  - `workflow adopt preview`
  - `workflow find`
  - `workflow publish-history`
  - `workflow render`
  - `workflow show`

**The brain you are in** never chooses the brain; it is only compared with the one §4 resolved. Going up from the current folder (symbolic links resolved), the first of these decides:
1. a folder with a `brain.json` file: you are in that brain;
2. a linked folder or a Factory, which is a folder with a `.brain` or a `.brain-workflow.json` file, or the `path` of an entry of the resolved brain's `repos`, or of its `factories` that isn't archived: you are in no brain, even when the folder is inside one, and every command runs as before;
3. none: you are in no brain.

**When you are in a brain other than the resolved one**, and neither `--brain` nor `BRAIN_DIR` chose it (the global config did):
- **A writing command** stops with `WRONG_BRAIN` before it reads its input or writes anything. The message names both folders and says to pass `--brain` with the one you mean. `details` is `{ "brain": "<the resolved brain>", "inside": "<the brain you are in>" }`, and the envelope's `brain` is the resolved one.
- **A reading command** runs, on the resolved brain, and names it: with `--json` in the envelope's `brain` (§3.3), with no new key; without it, in one line on standard error that names both folders. `status-line` prints no such line, since it looks first for the brain of the session it is shown in (§5.42), and `repo kit check` reads no brain.

`--brain` and `BRAIN_DIR` still choose any brain from any folder, and `init` and `run-due reply` (§5.21.9), which resolve no brain, run anywhere.

**A scheduled job** has no exception. A job of the configured brain, and any command of a job that passes `--brain`, runs as before; `run-due` itself is started with `--brain` (§5.21.1). A writing command in a job that would change another brain stops like any other: nobody is there to see the wrong write.

### 4.2 What an unattended run may not change (0.20.0, decision [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.5)

A **governing command** is a writing command (§4.1) that can change what governs the brain: `brain.json` (its settings, switches, modules, allowed secrets, acknowledged warnings, linked repos, Factories and the databases you keep), the sources' rules, the schedule with its entry and its token, your Notion token (0.22.0), the installed version, or which brain is the default; or one that makes a copy of the brain meant to leave it, or of your whole Notion (`notion save`, 0.26.0), or that records what only the user can say: that a change is theirs (`mine`), or their answers about the tasks they closed (`sync closed-record`, 0.23.0), about what has no place (`sync places-record`, 0.26.0), which processes they approve (`process approve`, `process withdraw`, 0.26.0) and about what a Notion filled before the brain holds (`sync take`, `sync undo`, `sync list-again`, 0.26.0). Those are a person's to change, to ask for or to say. Every writing command is in exactly one of these lists, by its name, whatever its options; a new one gets its line here, and in `GOVERNING_COMMANDS` in `src/lib/command-lists.ts` when it governs, and a test fails while it has no line.

- **Refused while a job runs:**
  - `ack`
  - `config set`
  - `config unset`
  - `database add`
  - `database change`
  - `database connect`
  - `database ignore`
  - `database known`
  - `database remove`
  - `factory add`
  - `factory archive`
  - `factory set`
  - `init`
  - `inputs leave`
  - `memory keep`
  - `memory retire`
  - `memory review-on`
  - `migration record`
  - `mine`
  - `modules off`
  - `modules on`
  - `notion save`
  - `notion token remove`
  - `notion token set`
  - `process approve`
  - `process withdraw`
  - `pull rule`
  - `repo add`
  - `repo new`
  - `repo refresh`
  - `repo unlink`
  - `schedule dismiss`
  - `schedule install`
  - `schedule pause`
  - `schedule remove`
  - `schedule resume`
  - `schedule sign-in`
  - `schedule token remove`
  - `schedule token set`
  - `secrets allow`
  - `skills looked`
  - `skills own`
  - `skills product`
  - `source forget`
  - `status-line off`
  - `status-line on`
  - `switch off`
  - `switch on`
  - `sync closed-record`
  - `sync edits off`
  - `sync edits on`
  - `sync list-again`
  - `sync places-record`
  - `sync take`
  - `sync undo`
  - `upgrade`
  - `workflow set`
- **Allowed while a job runs:**
  - `apply`
  - `area brief`
  - `assistant dismiss`
  - `audit questions write`
  - `cleanup apply`
  - `cleanup ticks`
  - `cleanup undo`
  - `factory overview`
  - `index`
  - `inputs close`
  - `inputs finish`
  - `inputs list`
  - `inputs move`
  - `link`
  - `log`
  - `note new`
  - `proposal backlog`
  - `proposal new`
  - `proposal settle`
  - `pull record`
  - `question drop`
  - `recover`
  - `repo kit write`
  - `repo record`
  - `report fix`
  - `report new`
  - `run-due`
  - `run-due reply`
  - `skills check`
  - `source cleanup-propose`
  - `source extract`
  - `sync added`
  - `sync apply`
  - `sync brief`
  - `sync edits`
  - `sync places-fill`
  - `sync publish`
  - `sync pull`
  - `sync record`
  - `sync sends`
  - `sync snapshot`
  - `sync tasks`
  - `views`
  - `weekly corrections done`
  - `weekly evidence`
  - `weekly mark-checked`
  - `weekly plan`
  - `weekly record`
  - `weekly select`
  - `weekly snapshot`
  - `workflow adopt apply`
  - `workflow artifact put`
  - `workflow item claim`
  - `workflow item put`
  - `workflow new`
  - `workflow op state`
  - `workflow reconcile`
  - `workflow resolve`
  - `workflow summary`

`workflow set` is in the first list because ending a workflow archives its Factory in `brain.json`, and it changes the workflow's own settings; `init`, because it writes a `brain.json` and, with `--set-default`, the global config. `pull rule` is there too: a source's rule (`_connected/<app>.json`, §5.46.1) chooses what comes into the brain. And `source forget`: forgetting a pulled item can't be undone (§5.59), so only you ask for it. And `mine`, because only you can say a change is yours (§5.49). `sync edits` is allowed, and in a run it only reads: the edits it would ask about stay queued (§5.14.24). `sync sends` is allowed, for the run's own tasks, except `--answer`, `--drop` and `--body-written`, which record what only you can say or what only a session writes and is refused as a governing command is (§5.14.17). `inputs move` is allowed, for a file the run took in; with `--skipped` it follows your answer and is refused too (§5.50.8). `skills own`, `skills looked` and `skills product` decide whose instructions the brain runs (§5.52), and `migration record` goes with a change of your Notion space's structure (§5.53); `skills check` is allowed, since the commit hook runs it on a job's own commit.

**The refusal.** While a job runs, a governing command stops with `NOT_IN_A_JOB` (exit 5) before it reads its input or changes anything, also when it would have changed nothing. The message names the command and the job and says to leave it for a session with the user; `details` is `{ "command": "switch on", "job": "catch-up" }`. `WRONG_BRAIN` (§4.1) comes first when both apply. `--help` still prints the help.

**The exceptions**, all in the second list, with their reason:
- **The mechanical clean-up** (`cleanup apply`): it changes notes under the rules of weekly-review.md §15.2, which the user left on in `settings.cleanup.auto`; each item is its own commit, and `cleanup undo` takes it back. The job can't change that setting.
- **A Factory's publication fields** (`factory overview`, and `sync record` for a Factory's row): `overview`, `notion`, `last_synced` and `published` in its `brain.json` entry record what was published, and choose nothing.
- **The job's own log and state** (`log`, `weekly record`, `run-due`, `repo record`, whose `repos[].commit` says how far the run read, and `pull record`, which keeps the tag check's result, a connected database's in its `brain.json` entry, and the pass list): without them the next run would repeat the work.

The other allowed commands write notes, proposals and records, which the job's write list bounds (§5.21.5).

**How the job is known.** A job runs when the command's environment has `UB_RUN_JOB` with any value but the empty one: the agent-start module sets it for the run it starts (§5.21.4). So your own session isn't refused while a job runs beside it, and a per-job entry from before 0.20.0, which starts its agent directly (§5.21.2), isn't covered until `schedule install` rewrites it. **This stops a mistake by a cooperating agent. It is no security boundary:** an agent that clears the variable, or edits `brain.json` with its own tools, gets past it; `run-due`'s check of the write list is the record of such an edit (§5.21.3).

**The line each unattended skill gets** (brain-catch-up and brain-weekly-review; CC-381): "A command that answers `NOT_IN_A_JOB` is only for the user to ask for: don't try it another way, clear `UB_RUN_JOB` or edit `brain.json` yourself. Go on with the rest of the run, and name it in the report for the next session."

### 4.3 What an app may be offered (0.21.0, decision [0152](../decisions/0152-the-local-server-s-contract-three-marks-names-pass-captures-wait-and-the-version-range.md) §1)

Every command has one of three marks:

- **Act:** every writing command (§4.1).
- **Answer:** `query`, `reflect`, `recall`. What they print may be used as evidence, since each reads through an answer surface ([eligibility.md](eligibility.md) §1).
- **Administrative:** every other reading command. They only read, but what they print is never answer evidence (eligibility.md §7): `status` and `proposal list` count and name things the rule would withhold.

The marks add one list to the code, `ANSWER_COMMANDS` in `src/lib/command-lists.ts`; the other two follow from §4.1's lists, and a test fails when an answer command isn't a reading one.

---

## 5. Commands

Each command lists: synopsis, behavior, `data` shape, an example, and errors beyond the common ones in §3.5. Examples use the synthetic Acme brain from `spec/examples/`. Envelopes are abbreviated to `data` where obvious.

**Index.** Each command's section is in its own file under `spec/cli/`, under the number it has always had: "cli.md §5.14.2" is the file named beside 5.14.2 here. A new command takes the next free number, its own file and a row in this table.

| § | Section | File |
|---|---|---|
| 5.1 | `brain init` | [init.md](cli/init.md) |
| 5.2 | `brain status` | [status.md](cli/status.md) |
| 5.3 | `brain config` | [config.md](cli/config.md) |
| 5.3.1 | The style block and the style lines | [config.md](cli/config.md) |
| 5.4 | `brain id new` | [id-new.md](cli/id-new.md) |
| 5.5 | `brain note new` | [note-new.md](cli/note-new.md) |
| 5.6 | `brain proposal new` / `brain proposal list` | [proposal.md](cli/proposal.md) |
| 5.7 | `brain apply` | [apply.md](cli/apply.md) |
| 5.8 | `brain index` | [index.md](cli/index.md) |
| 5.8.1 | The structure block | [index.md](cli/index.md) |
| 5.9 | `brain views` | [views.md](cli/views.md) |
| 5.10 | `brain lint` | [lint.md](cli/lint.md) |
| 5.10.1 | An edit nobody agreed | [lint.md](cli/lint.md) |
| 5.10.2 | A quote, a number and a date against the passage they cite | [lint.md](cli/lint.md) |
| 5.11 | `brain log` | [log.md](cli/log.md) |
| 5.12 | `brain link` | [link.md](cli/link.md) |
| 5.13 | `brain query --candidates`, `--read` and `--place` | [query.md](cli/query.md) |
| 5.13.1 | `brain query --read` | [query.md](cli/query.md) |
| 5.13.2 | `brain query --place` | [query.md](cli/query.md) |
| 5.14 | `brain sync …` | [sync.md](cli/sync.md) |
| 5.14.1 | Snapshot (input to `sync plan`) and value conversion | [sync-snapshot-format.md](cli/sync-snapshot-format.md) |
| 5.14.2 | `brain sync plan` | [sync-plan.md](cli/sync-plan.md) |
| 5.14.3 | `brain sync apply` | [sync-apply.md](cli/sync-apply.md) |
| 5.14.4 | `brain sync render` | [sync-render.md](cli/sync-render.md) |
| 5.14.5 | `brain sync tasks` | [sync-tasks.md](cli/sync-tasks.md) |
| 5.14.6 | `brain sync record` | [sync-record.md](cli/sync-record.md) |
| 5.14.7 | Accepted wording from Notion | [sync-accepted-wording.md](cli/sync-accepted-wording.md) |
| 5.14.10 | `brain sync snapshot` | [sync-snapshot.md](cli/sync-snapshot.md) |
| 5.14.11 | `brain sync wording` | [sync-wording.md](cli/sync-wording.md) |
| 5.14.12 | `brain sync properties` | [sync-properties.md](cli/sync-properties.md) |
| 5.14.13 | Notion's Markdown v2 | [notion-markdown.md](cli/notion-markdown.md) |
| 5.14.14 | Page bodies read as Markdown | [page-body-markdown.md](cli/page-body-markdown.md) |
| 5.14.15 | `brain sync pull`: the program reads Notion | [sync-pull.md](cli/sync-pull.md) |
| 5.14.16 | `brain sync publish`: the program writes Notion's properties | [sync-publish.md](cli/sync-publish.md) |
| 5.14.17 | `brain sync sends`: your tasks kept until each is in Notion | [sync-sends.md](cli/sync-sends.md) |
| 5.14.18 | `brain sync closed`, `closed-question` and `closed-record`: what a finished task taught you | [sync-closed.md](cli/sync-closed.md) |
| 5.14.19 | `brain sync shows`: the Notion pages that show a note | [sync-shows.md](cli/sync-shows.md) |
| 5.14.20 | `brain sync brief`: a brief is read before it is written | [sync-brief.md](cli/sync-brief.md) |
| 5.14.21 | `brain sync waiting` | [sync-waiting.md](cli/sync-waiting.md) |
| 5.14.22 | `brain sync places`, `places-fill`, `places-question` and `places-record`: what has no place | [sync-places.md](cli/sync-places.md) |
| 5.14.23 | `brain sync list`, `list-again`, `take` and `undo`: a Notion filled before the brain | [sync-list.md](cli/sync-list.md) |
| 5.14.24 | `brain sync edits` and `sync apply --take-edits`: your edits in Notion count, listed with an undo | [sync-edits.md](cli/sync-edits.md) |
| 5.14.25 | `brain sync added`: text you add to a document the brain already took in | [sync-added-text.md](cli/sync-added-text.md) |
| 5.15 | `brain upgrade` | [upgrade.md](cli/upgrade.md) |
| 5.15.1 | What needs your answer first | [upgrade.md](cli/upgrade.md) |
| 5.15.2 | `brain upgrade --back`: one step back to 0.25.0 | [upgrade.md](cli/upgrade.md) |
| 5.16 | `brain repo` | [repo.md](cli/repo.md) |
| 5.17 | `brain source full-text` | [source-full-text.md](cli/source-full-text.md) |
| 5.18 | `brain report new` and `brain report fix` | [report.md](cli/report.md) |
| 5.18.1 | Evidence freshness | [report.md](cli/report.md) |
| 5.19 | `brain source diff` | [source-diff.md](cli/source-diff.md) |
| 5.20 | `brain modules` | [modules.md](cli/modules.md) |
| 5.21 | `brain schedule` | [schedule.md](cli/schedule.md) |
| 5.21.1 | From 0.20.0: one entry, and `brain run-due` | [schedule.md](cli/schedule.md) |
| 5.21.2 | `install`, from 0.20.0 | [schedule.md](cli/schedule.md) |
| 5.21.3 | `brain run-due` | [run-due.md](cli/run-due.md) |
| 5.21.4 | The agent-start module, and a run's last line | [schedule.md](cli/schedule.md) |
| 5.21.5 | Each job's write list, in plain words | [schedule.md](cli/schedule.md) |
| 5.21.6 | `brain schedule show` | [schedule.md](cli/schedule.md) |
| 5.21.7 | Pause, resume and dismiss | [schedule.md](cli/schedule.md) |
| 5.21.8 | The scheduled sign-in, kept in the system's secure store | [schedule.md](cli/schedule.md) |
| 5.21.9 | Each Notion reply saved by the run's hook: `brain run-due reply` | [schedule.md](cli/schedule.md) |
| 5.21.10 | `brain schedule show --run`: what a run changed | [schedule.md](cli/schedule.md) |
| 5.21.11 | `brain schedule sign-in`: the scheduled sign-in in one guided command | [schedule.md](cli/schedule.md) |
| 5.21.12 | `brain schedule test`: a test run, through the scheduler | [schedule.md](cli/schedule.md) |
| 5.21.13 | A model per job, the daily cost, and the offer | [schedule.md](cli/schedule.md) |
| 5.21.14 | What each scheduled weekly review cost | [schedule.md](cli/schedule.md) |
| 5.22 | `brain source extract-plan` | [source-extract-plan.md](cli/source-extract-plan.md) |
| 5.23 | `brain source extract` | [source-extract.md](cli/source-extract.md) |
| 5.24 | `brain recover` | [recover.md](cli/recover.md) |
| 5.24.1 | When a write fails | [recover.md](cli/recover.md) |
| 5.25 | `brain source cleanup-plan` | [source-cleanup-plan.md](cli/source-cleanup-plan.md) |
| 5.26 | `brain source cleanup-propose` | [source-cleanup-propose.md](cli/source-cleanup-propose.md) |
| 5.27 | `brain proposal revise` | [proposal-revise.md](cli/proposal-revise.md) |
| 5.28 | Pinned skills | [pinned-skills.md](cli/pinned-skills.md) |
| 5.29 | `brain repo` link kits, rollup and unlink | [repo-link-kits.md](cli/repo-link-kits.md) |
| 5.30 | `brain question drop` | [question-drop.md](cli/question-drop.md) |
| 5.31 | `brain assistant` | [assistant.md](cli/assistant.md) |
| 5.32 | `brain reflect --candidates` | [reflect.md](cli/reflect.md) |
| 5.33 | `brain recall` | [recall.md](cli/recall.md) |
| 5.34 | `brain weekly` | [weekly.md](cli/weekly.md) |
| 5.35 | `brain source check` | [source-check.md](cli/source-check.md) |
| 5.36 | `brain minutes check` | [minutes-check.md](cli/minutes-check.md) |
| 5.37 | `brain minutes row` | [minutes-row.md](cli/minutes-row.md) |
| 5.38 | `brain cleanup` | [cleanup.md](cli/cleanup.md) |
| 5.39 | `brain factory` | [factory.md](cli/factory.md) |
| 5.40 | `brain area` | [area.md](cli/area.md) |
| 5.41 | `brain ack` | [ack.md](cli/ack.md) |
| 5.42 | `brain status-line` | [status-line.md](cli/status-line.md) |
| 5.43 | `brain problem-report` | [problem-report.md](cli/problem-report.md) |
| 5.43.1 | The private-content scan | [problem-report.md](cli/problem-report.md) |
| 5.44 | `brain switch` | [switch.md](cli/switch.md) |
| 5.45 | `brain secrets` | [secrets.md](cli/secrets.md) |
| 5.45.1 | The rules | [secrets.md](cli/secrets.md) |
| 5.45.2 | `secrets scan` | [secrets.md](cli/secrets.md) |
| 5.45.3 | The hook, installed by `init` and `upgrade` | [secrets.md](cli/secrets.md) |
| 5.45.4 | `secrets allow` | [secrets.md](cli/secrets.md) |
| 5.46 | `brain pull` | [pull.md](cli/pull.md) |
| 5.46.1 | `pull rule` | [pull.md](cli/pull.md) |
| 5.46.2 | `pull plan` | [pull.md](cli/pull.md) |
| 5.46.3 | `pull record` | [pull.md](cli/pull.md) |
| 5.47 | `brain database` | [database.md](cli/database.md) |
| 5.49 | `brain mine` | [mine.md](cli/mine.md) |
| 5.50 | `brain inputs`: the run ledger | [inputs.md](cli/inputs.md) |
| 5.50.1 | The ledger file | [inputs.md](cli/inputs.md) |
| 5.50.2 | The places, and what is an input | [inputs.md](cli/inputs.md) |
| 5.50.3 | `inputs list` | [inputs.md](cli/inputs.md) |
| 5.50.4 | `inputs close` | [inputs.md](cli/inputs.md) |
| 5.50.5 | `inputs finish`, and the counts | [inputs.md](cli/inputs.md) |
| 5.50.6 | What a scheduled run's ledger does to its outcome | [inputs.md](cli/inputs.md) |
| 5.50.7 | What stays with the skill, and the limits | [inputs.md](cli/inputs.md) |
| 5.50.8 | `inputs move`: a file leaves the queue | [inputs.md](cli/inputs.md) |
| 5.50.9 | `inputs look`: what a folder holds, before anything is read | [inputs.md](cli/inputs.md) |
| 5.50.10 | `inputs leave`: what you left out isn't proposed again | [inputs.md](cli/inputs.md) |
| 5.50.11 | `inputs text`: the whole text of a Word, PowerPoint or Excel file | [inputs.md](cli/inputs.md) |
| 5.50.12 | `inputs fetch`: a file attached in Notion, or a linked repo's | [inputs.md](cli/inputs.md) |
| 5.50.13 | A file that fails doesn't use up the run | [inputs.md](cli/inputs.md) |
| 5.51 | `brain log find` | [log-find.md](cli/log-find.md) |
| 5.52 | `brain skills` | [skills.md](cli/skills.md) |
| 5.52.1 | What the agent does with them | [skills.md](cli/skills.md) |
| 5.52.2 | `skills check`: the commit hook's second check | [skills.md](cli/skills.md) |
| 5.53 | `brain migration`: the record of a Notion migration | [migration.md](cli/migration.md) |
| 5.55 | The key layer, shown and checked | [key-layer.md](cli/key-layer.md) |
| 5.55.1 | Where the user sees it | [key-layer.md](cli/key-layer.md) |
| 5.55.2 | Maintain's checks | [key-layer.md](cli/key-layer.md) |
| 5.55.3 | "What your brain knows", the page | [key-layer.md](cli/key-layer.md) |
| 5.56 | `brain notion check`: where a Notion space differs from the manifest | [notion-check.md](cli/notion-check.md) |
| 5.56.1 | The snapshot | [notion-check.md](cli/notion-check.md) |
| 5.56.2 | Which database is which | [notion-check.md](cli/notion-check.md) |
| 5.56.3 | A property | [notion-check.md](cli/notion-check.md) |
| 5.56.4 | Views and sections | [notion-check.md](cli/notion-check.md) |
| 5.56.5 | The binding: a renamed field keeps its key | [notion-check.md](cli/notion-check.md) |
| 5.56.6 | Before a migration removes a view or a tab | [notion-check.md](cli/notion-check.md) |
| 5.56.7 | Output | [notion-check.md](cli/notion-check.md) |
| 5.56.8 | Tests | [notion-check.md](cli/notion-check.md) |
| 5.57 | `brain notion token`: your Notion token, in the secure store | [notion-token.md](cli/notion-token.md) |
| 5.57.1 | The item, and its name in the brain | [notion-token.md](cli/notion-token.md) |
| 5.57.2 | `token set` | [notion-token.md](cli/notion-token.md) |
| 5.57.3 | `token remove` | [notion-token.md](cli/notion-token.md) |
| 5.57.4 | How another command reads the token | [notion-token.md](cli/notion-token.md) |
| 5.57.5 | A token that stopped working, and `brain status` | [notion-token.md](cli/notion-token.md) |
| 5.57.6 | Tests | [notion-token.md](cli/notion-token.md) |
| 5.57.7 | With no token: what each connection does, and what you are told | [notion-token.md](cli/notion-token.md) |
| 5.58 | `brain memory`: the retirement review | [memory.md](cli/memory.md) |
| 5.59 | `brain source forget`: a pulled item left out for good | [source-forget.md](cli/source-forget.md) |
| 5.60 | `brain audit`: the helpers of "Audit my knowledge" | [audit.md](cli/audit.md) |
| 5.60.1 | `audit repos` | [audit.md](cli/audit.md) |
| 5.60.2 | `audit questions write` | [audit.md](cli/audit.md) |
| 5.60.3 | `audit questions read` | [audit.md](cli/audit.md) |
| 5.60.4 | Tests | [audit.md](cli/audit.md) |
| 5.61 | `brain notion save` and `notion compare`: a saved file of your Notion | [notion-save.md](cli/notion-save.md) |
| 5.61.1 | What is read | [notion-save.md](cli/notion-save.md) |
| 5.61.2 | Complete, incomplete, stopped | [notion-save.md](cli/notion-save.md) |
| 5.61.3 | The file | [notion-save.md](cli/notion-save.md) |
| 5.61.4 | `notion compare` | [notion-save.md](cli/notion-save.md) |
| 5.61.5 | Restoring from the file | [notion-save.md](cli/notion-save.md) |
| 5.61.6 | Tests | [notion-save.md](cli/notion-save.md) |
| 5.62 | `brain process`: the processes you approve | [process.md](cli/process.md) |

## 6. Standard sequences (for skills)

| Flow | Sequence |
|---|---|
| **Ingest one meeting** (CC-06) | `status` → `index` (JSON, for matching) → `note new --dry-run` with the source (check `DUPLICATE_SOURCE`; a meeting set back to Ready after an ingest is a re-read: the source gets `replaces`, then `source diff`, and only the changed lines are extracted, 0045) → `id new` for the new notes → `note new` (source, meeting, people, decisions, questions) → the preview and its yes (capture-and-review §4.4, §7.3) → `proposal new` (one `review_notes` for the source, which takes in its `add_link` and `add_to_note` items and its `update_fact` items with no `before`; each other change its own proposal, 0041, 0043, 0045, 0096) → attended: the flags asked, `apply` of the `review_notes` with `decided_by: chat` (its notes become `reviewed`), then the asked changes in rounds (capture-and-review §7.3, §7.5) → `index` → `views` → `lint` → `log ingest <mtg> created=… proposals=… tasks=…` → `git commit` → `sync tasks` + MCP → the pull, when the session has no current one (§5.14.4) → `sync render --changed --plan plan.json` + MCP → `sync record` → `git commit` |
| **Ingest a document, email, chat, note or capture** (0032, 0037) | as above, with the source's own procedure (brain-ingest `sources.md`); the source records the row's Project, Area and Only keep (0049, 0050); with Keep as document, the same batch writes a `whole` reference (Only keep empty), one per attached file when the row has files (0049); with Only keep set, or a change asked before it goes in, the source alone is written and the changed text goes to a checked row instead (`source check`, §5.35; capture-and-review §12, 0098 §4), taken in on "go" or when set Ready; owner action items → `sync tasks --source` + MCP; the source is published to the Inbox by `sync render --changed --plan plan.json`, behind the same pull |
| **Catch up** (0037, 0041–0043, 0045, 0048, 0049) | read-only pass (`status` for the modules; MCP reads of Meetings, the Inbox's **Ready** rows, with Reports on the Ask rows and the Report rows (Documents, 0071) with Refresh asked ticked or a What to fix, and the Inbox rows with Keep as document ticked, the checked rows (Changed from set, no Brain ID, §5.35), with Tasks on and `document_asked` mapped the Tasks rows with Document asked ticked (§5.14.1), and from 0.18.0 the unfinished tasks with a Project or a Factory and no Area (§5.14.1); `sync plan`; drop-folder listing, asking for each file "keep as document? no / all / only …" (from 0.17.0, a transcript file of capture-and-review §3.4.3, or one the user marks "meeting", becomes a Meetings row: `minutes row` + MCP + `log meeting-file`); from 0.17.0 the New meetings with a transcript and no minutes, offered (capture-and-review §3.4.2); `repo changes` per linked repo; attachments on the Ready rows and Ready meetings; from 0.17.0 the to-dos and Your note lines of each **Ready Weekly row**, weekly-review.md §15.4; one batch of questions) → `proposal backlog` → `sync apply` of the plan → from 0.17.0 `cleanup ticks --attended` per Ready Weekly row (§5.38), its notes asked with the batch's questions, its Notion writes made through the MCP and settled → from 0.17.0, for each meeting the user said yes to, the minutes written after `minutes check` + MCP + `log minutes-written` → **Ingest one meeting** for each Ready meeting → **Ingest a …** for each Ready Inbox row, each attachment, each chosen drop-folder file and each changed repo file, then `repo record` → `note new` per `document_requests` (a `whole` reference; with Only keep, a checked row of the part, §5.35) and per `task_documents` (the `task` source and its `whole` Document, then the From the brain question, capture-and-review §13), then the boxes unticked through the MCP → with Reports on, `report new` with `refresh` per `refresh_requests`, `proposal new` + `report fix` per `report_fixes`, **Report** for each new Ask row → `views` → `sync render --changed --plan plan.json` + MCP → `sync record` → from 0.18.0 the Area of each `task_areas` item + MCP (§5.14.2), when the run publishes → from 0.26.0 what has no place: `sync places` in the pass, its question in the batch, `sync places-fill` and `sync places-record` after the questions of the apply, and once more over the notes this run wrote before the render (§5.14.22, capture-and-review §20) → commit → from 0.18.0 with Factories on, per Factory that isn't archived: `factory read` (with `--issues` when its tasks are issues) → when `changed`, the Plan sentences → `factory overview` + MCP (the Overview toggle and Overview as of) → `factory overview --written` (§5.39, connected-workflows.md §9.1); it takes the place of `repo tasks` and its toggle, which run only with Factories off → push per `settings.push` → `log catch-up - notes_read=<n> seconds=<s>` (0045) → the session's questions: this run's first, then a round of the waiting ones (`proposal list --waiting`, capture-and-review §7.5). Steps of a module that is off are skipped, and so are its questions (0048) |
| **Catch up unattended** (0051) | as **Catch up**, with no batch of questions: each takes its default or skips its input, within a budget of inputs, publishing only with `settings.publish: auto`; nothing written when nothing waits. §6.1 |
| **Report** (0043) | `query --candidates` and the notes → the skill writes its subject's sections (schema §16.4) → `report new` → commit → the pull, when the session has no current one (§5.14.4) → `sync render --changed --plan plan.json` + MCP (the Report row; the Ask row's Brain Status set to Done) → `sync record` → commit |
| **What needs my decision** (CC-09; 0096) | `proposal list --waiting` → a round of at most five questions, in its order → `apply` with `decided_by: chat`, `note` = the user's words, `fixes` or `exclude` as they answered (capture-and-review §7.5, §7.6) → "more": the next round → `index` → `views` → `lint` → commit → the pull, when the session has no current one (§5.14.4) → `sync render --changed --plan plan.json` + MCP → `sync record` → commit. The one apply flow |
| **Sync** (CC-08) | as §5.14 |
| **Forget a pulled item** (CC-669; capture-and-review §5.4) | `query` to find the source → the user's yes → `switch off <app>` or `pull rule <app> --remove` when they want nothing more read → `source forget <src-id|key>` or `--from <switch>` → `source cleanup-propose --input <input>` for each input → its items as one question → `apply` → say what stays (§5.59) |
| **Query** (CC-10) | `query --candidates` → read the top notes → answer with citations → in the home brain only, `log query - notes_read=<n> seconds=<s>` (0045; what a question writes: §5.11) |
| **Reflect** (0052, 0076) | `status` → `reflect --candidates` → the skill judges each cluster → the report, 10 findings at a time → per answer: yes (`proposal new` + `apply`, decided in chat), later (`proposal new`, left pending for a session), skip (`proposal new` + `apply` reject) → `index` → `views` → `lint` → commit → at the end, the pull, when the session has no current one (§5.14.4) → `sync render --changed --plan plan.json` + MCP → `sync record` → commit → `log reflect …`. Attended only. §6.2 |
| **Weekly review** (0075, 0093, 0110) | `status` → from 0.24.0 `weekly snapshot`, the Notion read (with the brain's Weekly rows and their Brain Status) → `weekly plan` → quiet: stop, nothing written → attempt marker → from 0.17.0, with `settings.cleanup.auto` on, `cleanup apply` (§5.38: each mechanical item its own commit) → the skill judges clusters and correction targets within the budget → `weekly select` → `proposal new` (all pending, none published) → `weekly record` → from 0.19.0, for each Area not archived, `area read`, then the model's Highlights and Recommendation and `area brief --by weekly` when it says `changed`, within the budget (§5.40, [weekly-review.md](weekly-review.md) §16) → `index` → `views` → `lint` → commit → per [weekly-review.md](weekly-review.md) §9.3, a pull that stops at `sync plan` and applies nothing ([sync.md](cli/sync.md)), `sync render --ids … --plan plan.json` + MCP (the week's Inbox row, Kind Weekly, §5.34, with `--row-state`; an earlier row whose items moved; and from 0.19.0 the Areas whose read changed) → `sync record` → commit → push. Applies nothing but the mechanical items of weekly-review.md §15.2, asks nothing unattended. [weekly-review.md](weekly-review.md) §1 |

A run never leaves lint errors it introduced: if `lint` reports new errors after a write, the skill stops before committing and reports them.

### 6.1 Catch up unattended (0051)

The skill brain-catch-up, started by the prompt `catch up unattended` (a schedule, §5.21, or the user by hand). It is **Catch up** above, in one turn, with nobody to ask: the read-only pass runs as usual, then each question of the batch takes its default or skips its input, and the run goes on. It applies the user's explicit decisions, interprets no text the user wrote, and decides nothing itself (0003 as amended by 0051). **From 0.20.0 it also applies, as written, each rule the user stated in "My rules"** (0051 as amended by 0111; 0112 §1; [memory.md](memory.md) §3.4): a stated rule is the user's explicit decision about how the brain works, and a rule the agent inferred is never there. It writes only what its job's write list allows (§5.21.5), and its output ends with its outcome line (§5.21.4): `Run outcome: nothing. Nothing waited.` for the no-op below, else `complete` or `waiting`, or `Not run: …`. From 0.17.0 those decisions include the **plain ticks of a Ready Weekly row** (0110 §4: a tick is the user's explicit decision, word for word; below). The 5-minute bar (0043) doesn't apply; the budget does.

**The one authority (assessment finding F-0007).** This section is the only place that says what an unattended run does. Its three tables below cover every question of the batch, every kind of Notion edit, and every selected input, proposal and module case of capture-and-review §4 to §8 (that file's §8 points here). The unattended tables in the skills (brain-catch-up's "One batch of questions" and its references) are renderings of these: where one differs, this section governs and the skill is corrected in the fork. A case none of the tables names is treated as a question with no default: the run skips that input and names it under Needs you.

**Reflection runs attended only** (0076 §5): `catch up unattended` never runs brain-reflect, and no table here has a reflection row. The weekly review (0.15.0, [weekly-review.md](weekly-review.md)) is its scheduled run: a separate job and skill that ingests nothing and applies nothing but its mechanical clean-up (0.17.0, weekly-review.md §15.2), so this section is unchanged by it (0075 §6), except that a catch-up reads a Ready Weekly row for its ticks (below).

**Off the working branch (0086 §2).** The run's first command is `brain status`. When its `branch` has `on_working` `false` (another branch checked out, a detached `HEAD`) or `working` `null` (§5.2), the run stops there: no read, no Notion call, no commit, no push and no log line, nothing written in the brain or in Notion. Its last line of output, which the scheduler's log keeps (§5.21), is `Not run: off-working-branch. The brain is not on its working branch; say "fix my backup" in a session in the brain.`, with `off-working-branch` the reason. The next attended session sees the warning `BRAIN_OFF_WORKING_BRANCH` in `status` and offers the fix (setup.md §15). A branch with commits the working branch lacks, while the brain is on its working branch (`unmerged` alone), doesn't stop the run: its writes land on the working branch, and the warning waits for the attended session.

**Sequence.** read-only pass (as **Catch up**; a failed read, such as an expired Notion login, is a failure: the parts that need it are skipped, the rest goes on; a failed Notion read skips every Notion write of the run, below) → if nothing is waiting (a Ready Weekly row with an item not yet decided counts, 0.17.0; so does a `task_areas` item with `settings.publish: auto`, 0.18.0; a `task_areas_unset` item does not; so does an item of `sync places`'s `sure.notes`, whatever `settings.publish` is, 0.26.0, §5.14.22; so does a Factory whose overview would be rewritten, with `publish: auto`, 0.18.0; so does a weekly review with no `notion`, with `publish: auto`, 0.20.0, weekly-review.md §1 step 10, found in `brain index --json` as a view whose `fields.view_kind` is `weekly_review`; so does a page in `old_text_in_notion` of `brain status`, with `publish: auto` and `notion_token.path` `agent`, 0.24.0, weekly-review.md §15.8, unless the plan holds that page back or it is no longer in Notion; so does an entry of `new_texts` in `brain status` with `waits`, with `publish: auto` and `notion_token.path` `program`, 0.26.0, cli/status.md) and nothing failed, stop: **no commit, no Notion call, no log line** → `proposal backlog` → `sync apply --input plan.json --skip-conflicted` (without `--record-only`) → from 0.17.0 `cleanup ticks` (without `--attended`) per Ready Weekly row, then `index`, `views`, `lint` and a commit, with `settings.publish: auto` its Notion writes through the MCP and `proposal settle` → from 0.26.0 `sync places` for its `pages`, and `sync places-fill` (§5.14.22) → the inputs within the budget, oldest first, each as **Ingest one meeting** or **Ingest a …** → `note new` per `document_requests` → with Reports on, `report new` with `refresh` per report to refresh (the table below: `refresh_requests` and the reports whose fixes are all decided; none for a report with a `report_fixes` item) and **Report** per Ask row → `views` → with `settings.publish: auto`, `sync render --changed --plan plan.json --skip-conflicted` + MCP → `sync record` → commit, and the boxes cleared → with Reports on and something for the user (below), the Report row → `log catch-up - mode=unattended …` (§3.9) → commit → push per `settings.push`.

**Every question of the batch** (brain-catch-up, "One batch of questions"):

| Question | Unattended |
|---|---|
| A sync conflict (`BOTH_CHANGED` on a Lifecycle, `MISSING_REQUIRED`, `UNRESOLVED_RELATION`, `UNKNOWN_BRAIN_ID`, `NOTION_ID_MISMATCH`, `REQUIRED_EMPTY`) | **skip** the whole row, in and out: `sync apply --skip-conflicted` leaves its corrections unwritten and its updates and decisions unapplied, and `sync render --plan … --skip-conflicted` publishes nothing to it (both `ROW_CONFLICTED`), and from 0.20.0 `sync apply` leaves out any `document_requests`, `refresh_requests` or `report_fixes` item with that `page_id` (§5.14.3; the skill dropped them before); named under Needs you |
| A meeting's pre-check blocker | **skip** the meeting: it stays Ready |
| An Inbox row's pre-check blocker | **skip** the row: it stays Ready, with its attachments |
| A capture that repeats a source the brain has | **default**: skipped, set to Done with "Skipped: same as <title>" when the run publishes; without a publish it stays Ready and is skipped again |
| "Which parts matter?" for a long attachment (on a Ready row or a Ready meeting) | **skip** the row or meeting whole, with its attachments: it stays Ready |
| A likely new version (of a meeting, a row or a file) | **skip** the input: it waits in its place (the meeting or the row Ready, the file in the queue) |
| The session's questions (`proposal list --waiting`, capture-and-review §7.5) | **default**: none asked; every proposal is left pending, asked at the next attended session |
| No `Drop folder:` line in AGENTS.md (the path question, and the offer to add the line) | **skip** the drop folder; Needs you says "Drop folder not set: say where it is" |
| The drop-folder list, and "keep as document?" | **default**: every readable file taken, none kept as a document; a file already in the brain, or the same file as another, moved to `processed/` as attended; a file that can't be read stays, named under Check |
| "Which parts matter?" for a long drop-folder file (sources.md, "The drop folder", step 2) | **skip** the file: it stays in the queue |
| A transcript file in the drop folder (0.17.0, capture-and-review §3.4.3: `meetings/`, or a `.vtt` or `.srt`) | with `settings.publish: auto`: its Meetings row **made** (`minutes row`, §5.37), the file moved to `processed/`, then its minutes as for any meeting with a transcript and no minutes; not an input. With `publish: ask`: the file stays in the queue, named under Needs you. Marking another file "meeting" is attended only |
| Attachments | **default**: all of them |
| An attachment the run can't get: `inputs fetch` gave no file, or `inputs text` answered `no-converter`, `too-large` or `no-answer` (0.25.0, CC-741, CC-743) | **skip** the row or meeting whole, with its attachments, before anything of it is written: it stays Ready, never Done, closed as `question` `OTHER`, and Needs you names the file |
| A linked repo with more than 10 changed files (which to take, and whether the rest is skipped for good) | **default**: all of them, none skipped for good; the budget takes the oldest that fit, and the repo gets no `repo record` until every listed file is in (budget, below). This replaces sources.md's "never run it unattended" for this run (CC-64 updates sources.md) |
| *(Reports)* An Ask row: "Report on …?" | **default**: yes, a new report |
| *(Reports)* A Report row to refresh: Refresh asked ticked (`refresh_requests`), or a report whose last `fixes` entry lists only proposals now applied, rejected or closed and whose `generated_at` is older than the last of those decisions (brain-catch-up, step 1.9) | **default**: yes, refreshed, unless the same report has a `report_fixes` item (previous row) or a wording row (`wording_waiting`, `wording_held`, `accepted_wording`, §5.14.7): then it waits, its Refresh asked box still ticked |
| *(Reports)* A report's What to fix and the proposals it becomes (`report_fixes`) | **skip** the report whole: the fix waits for an attended run, and the report isn't refreshed meanwhile, whether its refresh was asked or due (next row) |
| *(Reports, Documents)* Accepted wording whose acceptance is current (`accepted_wording`, §5.14.7) | **default**: imported when `unattended_ok` (accepted at least 2 minutes before the snapshot) and the skill's re-read confirms it is unchanged; otherwise **waits** (`TOO_FRESH`) |
| *(Reports, Documents)* Any other wording row (`wording_waiting`, `wording_held`) | **skip**: nothing is imported, and the body is not published over; `wording_waiting` rows are named in the report |
| The identities question | **skip**: asked again at the next attended catch-up |
| "Publish to Notion at the end?" | **default** from `settings.publish`: `auto` publishes; `ask` publishes nothing and leaves it to the next attended run |

A request that asks no question runs as attended: a re-read, a `document_requests` item, the backlog rows. With Only keep, a `document_requests` item writes its checked row only with `settings.publish: auto`, and otherwise keeps its box ticked for the next run (capture-and-review §12.3). A `task_documents` item keeps the task as a `whole` Document and clears the box, and the From the brain question is written as a pending `add_to_note` for the next session (0100 §4, capture-and-review §13.7); a changed task page kept again writes its `update_body` pending. An input whose ingest raises a new question during the run that blocks it (its selection, its placement, a blocker of brain-ingest's "Without the user") is skipped, as attended (brain-catch-up step 3). A value that differs from the brain's is not such a question: it is proposed and left waiting while the rest of the input goes in (the third table below, capture-and-review §7.2).

**Every kind of Notion edit** (`sync plan`, §5.14.2):

| In the plan | Unattended |
|---|---|
| `corrections`: a brain-owned property changed in Notion (Key Facts, Role, Name, Summary, Why, Deadline, Area, Goal, Client, Org, People) | **waits**, as attended: written as a pending `notion_correction` and applied by nobody (0101 §4); the next attended session asks it with the others as one question, and `sync render` doesn't publish over it meanwhile (§5.14.4). With your edits counting (0.26.0, §5.14.24) it is also noted as queued, and that session takes it in and lists it, when there are five or fewer |
| Text added to a Document the brain already took in (0.26.0, §5.14.25) | **waits**: no page is read for it, and `@text_waits` keeps its place, so the next attended catch-up asks. A page the run replaces keeps the lines typed on it |
| `withdrawn`: a waiting correction or tracked task that Notion no longer shows | **closed**, as attended (`closed_reason: withdrawn`) |
| `tracked_tasks`: the task that tracks an open question is finished, in the trash or unreadable | **waits**, as attended: written as a pending `tracked_task`; the next attended session asks whether the question is answered (0101 §6) |
| `updates`: Lifecycle you set (Reviewed, Archived), Notion-owned fields (Status, Priority, Dates, Progress, Archived, Email, Relationship, Website, Type, Key Results), a `notion` page id | **applied** |
| `create`: an area, goal, project, person or org row you created | **applied** (an addition) |
| *(Reports)* `report_fixes`: a What to fix on a Report row | **waits**: named in the report and in the Catch-up row; that report's refresh waits with it (first table), and `sync render --skip-conflicted` doesn't publish it (`FIX_WAITING`), so its What to fix, Refresh asked and body stay as they are in Notion, and any earlier change to it in Git waits for the attended run |
| `ignored` (`NOT_CORRECTABLE`, `MODULE_OFF`, `RETIRED_DATABASE`, …) | nothing, as attended; `NOT_CORRECTABLE` is named under Check |
| Chat decisions | none: nobody is in the chat |

**Every selected input, proposal and module case** (capture-and-review §4 to §8, 0055, 0096; moved here from capture-and-review §8, where the attended column stays):

| Situation | Unattended |
|---|---|
| Domains off | no Domain surface, as attended |
| Voice template; Tasks module off | summary written, no Task items, as attended |
| Input unconfirmed | **skip** the input; named under Needs you |
| Selection unreadable, stale or unmappable | **skip** the input; named under Needs you |
| Confirmed, the page settled for at least 2 minutes | **ingested** as the extract; the report states the confirming-minute limit |
| Selection changed after ingestion (tokens only) | the page settled for at least 2 minutes: the new version is written, its restriction and views at once, and the cleanup only proposed; otherwise it **waits** (`TOO_FRESH`) |
| Page set back to Ready, and the transcript changed | **skip** the input; named under Needs you |
| A source's new notes, additions, links and new facts (one `review_notes` per part, by subject, capture-and-review §7.3) | written: the notes `draft`, the rest waiting in its parts' `review_notes`; nothing applied; asked at the next attended session, one question per source (capture-and-review §7.4, §7.5) |
| A change to what the brain holds, a merge, an answer, an unsure flag (capture-and-review §7.2) | **proposed**, left pending; nothing applied |
| Exclusion cleanup | **proposed**; nothing removed |
| Tasks from excluded content | listed, as attended |
| Lean minutes: an unticked follow-up with a `q` id, Tasks module on (capture-and-review §6.3) | **created** with the input's ingest, once per `q` id, as attended but with no question; the report counts them |
| A Ready capture row with no text, no file and a blank or default Name (capture-and-review §8, "An empty Inbox row"; a row with a real Name is an input) | as attended: not an input and not counted in the budget, nothing written in the brain. With `settings.publish: auto`: set Done with the Summary "Empty: nothing to take in", named under Check. With `ask`: nothing is written, it stays Ready and doesn't by itself make a run go on; a run that has other work names it under Check |
| A Ready row with Keep as document and Only keep, not taken in yet (0098 §4, capture-and-review §12.3) | with `settings.publish: auto`: the original recorded as a source and its row Done, the checked row written (`source check`), nothing taken in; with `ask`: **skip**, the row stays Ready |
| A checked row set Ready (capture-and-review §12.6) | **ingested** as any Ready row once its page settled for at least 2 minutes (`TOO_FRESH` otherwise): its notes `draft`, its parts and asked changes waiting; with Document asked, its `whole` Document `reviewed`. It counts in the budget |
| A checked row still New | nothing: not taken in, not named (an attended catch-up names it, capture-and-review §12.8) |
| A checked row whose original can't be found (`CHECKED_FROM_UNKNOWN`, §5.35) | **skip**; named under Needs you |
| The original of a checked row that waits, set back to Ready (capture-and-review §12.7) | **skip**; named under Needs you |
| A task with Document asked ticked (`task_documents`, 0100 §4) | **kept** as a `whole` Document, box cleared; its From the brain question written pending (capture-and-review §13.7) |
| An unfinished task with no Area and a Project or a Factory (`task_areas`, 0.18.0, capture-and-review §6.5) | with `settings.publish: auto`: its Area **set**, with no question, counted in the report; with `ask`: nothing is written, reported or kept as waiting, and it doesn't by itself make a run go on; the next attended catch-up reads the task again. Not an input: it doesn't count in the budget |
| Any other open row with no Area (0.26.0, capture-and-review §20.4) | a meeting, Document or source with one sure place: its Area **written** in the brain (`sync places-fill`), named in the report and committed with the run. Every other row: nothing asked, suggested or recorded; the next attended catch-up asks. The pages that `sync places` names are read first, never its queries. Not an input. A sure place is waiting work: it makes a run go on; the others don't |
| … whose Projects, or Factories, are in different Areas, or in an archived one (`task_areas_unset`) | nothing set; named under Check of a run that had other work |
| A New meeting with a transcript and no minutes (0.17.0, capture-and-review §3.4.2) | with `settings.publish: auto`: **minutes written** after `minutes check` (§5.36) passes, oldest first by Date, at most `max_inputs` pages, not counted as inputs; logged `minutes-written`; named in the report as written. One that doesn't pass after one rewrite: nothing written, named under Needs you. With `publish: ask`: nothing written to Notion, named under Needs you |
| A New meeting with unmarked text and no minutes (capture-and-review §3.4.1) | read as a summary: no minutes, nothing asked; named under Needs you |
| A Factory whose folder or tasks changed (`factory read` `changed`; 0.18.0, Factories on; connected-workflows.md §9.1) | with `settings.publish: auto`: its overview **written**, as attended, with no question; it is not an input and not counted in the budget. With `ask`: nothing written, nothing recorded, and it waits for the next attended run. A folder that isn't on this machine, a `DIRTY_TREE` brain, or issues that can't be fetched: **skip**; named under Check |
| Reports module off | reports not touched, as attended |
| A Ready Weekly row (0.17.0, weekly-review.md §15.4) | read for its ticks, not an input and not counted in the budget: each plain tick **applied** after the stale check (`decided_by: tick`), a stale item **closed** and named under Check, an unticked item **declined**, a ticked `U` item **undone**; an item with text on its Your note line **waits** for an attended catch-up and is named under Needs you; so does a ticked `update_fact`, from 0.24.0, unless `notion.shared` is `false` (weekly-review.md §15.4); a ticked `notion_change` or `new_task` applied only with `settings.publish: auto`, else it **waits** and is named. With `publish: auto` the row is published after, `Done` when nothing in it waits |
| A Weekly row still New | nothing: not read for ticks (weekly-review.md §15.4) |
| A marked row of a connected Notion database in source mode, its switch on (0.20.0, 0134 §5, §6; capture-and-review §14.9.4, §14.9.5) | listed with its mapped properties only, checked by `pull plan` (`database:<name>`), and **ingested** as an input: a source of kind `row`, its notes `draft`, its parts waiting, as for a Ready row; at most 3 tasks without a question (`sync tasks` without `--asked`), the rest waiting as the source's question; nothing written back, the mark left ticked; `pull record` logs it. Each row counts in the budget, after the Ready meetings and rows. A rule refused or a mapping out of date (`validation_error`): nothing read, named under Needs you. Its switch off (`SWITCH_OFF`, §5.44): nothing read and nothing named, since what you turned off is never a warning (§5.2) |
| An unmarked row, a reference-mode database, a Google Sheet, Gmail, Drive, Slack, Teams and Google Calendar | nothing: not read (0125 §1; the unattended pull from an app is in `1.next`, 0150 §1 and 0170) |
| A database of yours met for the first time, or one not in the registry | nothing: never offered unattended (0133 §5); the weekly review names it (capture-and-review §14.9.7) |

0051 also lists "an Edit with a value" as applied. Since 0.16.0 every decision is given in the session (capture-and-review §7.6), so nothing of that kind reaches an unattended run: an `edit` with a `value` is passed to `brain apply` only in chat, by an attended run.

**The budget.** `settings.unattended.max_inputs` (default 10, schema §12) counts inputs: each Ready meeting, each Ready Inbox row (its attachments with it), each drop-folder file (except a transcript file of capture-and-review §3.4.3, which becomes a row and is not an input) and each changed file of a linked repo. They are taken oldest first, by the meeting's Date, the row's created time, the drop-folder file's modified time, the repo file's `committed_at`. Skipped inputs don't count; failed ones do. A repo whose files didn't all fit gets no `repo record`: the next run lists them again, and the ones already in skip as `DUPLICATE_SOURCE` (sources.md, "Linked repos", step 4). An input whose source the brain already has (`note new --dry-run` reports `DUPLICATE_SOURCE`: a repo file taken by an earlier run, or a row an earlier run wrote but didn't publish) is not an input again and isn't counted; a row or meeting waits for the publish. The inputs beyond the budget are `left`, named in the report ("4 more wait for the next run"), and taken by the next run. Requests (Documents, promotions, refreshes, Ask rows, the backlog) aren't inputs and aren't counted. When `brain status` gives `unattended.backlog: true`, the report says "Backlog growing: run more often or raise the budget".

**A step that fails** is logged in the run's `failures` and the run goes on with the next input. A lint error in a file the run wrote stops the run there, as attended, and is a failure. **A failed input never stops the publish** (0.24.0, CC-751): what the run did write is still published, and `publish` is given as failed only when a publish was tried and failed.

**A refused command isn't a failed input (0.24.0, CC-751).** One command that isn't allowed refuses the whole call it is in, the allowed ones included ([schedule.md](cli/schedule.md) §5.21.4, "One command a call"). The run leaves the refused command out, runs the others again, one a call, and goes on with the input. It closes the input as `failed` only when it can't be taken in without the refused command.

**No Notion token on the hosted connection** (0.26.0, CC-805; cli/notion-token.md §5.57.7) is no failed read: nobody tried. The run makes no pull and no publication, lists its inputs with `--notion-failed no-token`, and does the rest: the drop folder, the linked repos, the files, the notes, and with `settings.publish` `auto` the tasks `sync sends --start` gives out. It makes no Catch-up row. A weekly review, a new Document or old text that waits for a publication isn't waiting work there. Its report says once that Notion wasn't read or updated, and so does its last line when nothing else waited: never `Nothing waited.` alone.

**A failed Notion read (CC-471).** The run's Notion read fails when Notion can't be read at all: the Notion MCP is missing or not logged in (a login that expired), or a database query of the read-only pass fails after one retry, as assistant.md §2.3 has it. The run then skips **every Notion write**: no publish, no other write through the MCP (minutes, a Meetings row, a task's Area, a box cleared, a row set Done or Skipped) and **no Catch-up row**. Every part that needs Notion is skipped with it (the plan, `sync apply`, the Notion inputs and their rows, which stay as they are), what needs only the brain still runs, and the run ends with its log line, its commit and the push. The failure is in the log line's `failures` (`Notion unreachable`, or `Notion login`) and in the run's report, and the next attended `brain status` shows it (`unattended.catch_up.failures`, §5.2), with which the next attended catch-up opens (below). **One page whose read fails** while the database reads succeed (a timeout on one meeting, Inbox row, attachment or tracked task) is not this case: only that page's input or item is skipped, as a step that fails (above): the input stays as it is in Notion and counts in the budget as failed ("The budget"), a tracked task passes no row (§5.14.1, "Tracked tasks"), the page is named in `failures` and the report, and the run's other Notion writes go on. **From 0.22.0** a scheduled run that logs `Notion unreachable`, ran out of time or was cut off is tried once more about an hour later, and then waits for its next slot; one that logs `Notion login` gets no retry and waits for you (§5.21.3, "One retry about an hour later"; [0146](../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) §3). A write whose end was unknown is read before anything is sent again, by the next pull or publication (§5.14.16, "Settled by reading").

**The run ledger (0.20.0, §5.50).** Three commands join the sequence. `inputs list --unattended` is the last step of the read-only pass, with the snapshot, or with `--notion-failed` after a failed Notion read; "nothing is waiting" also means that no place failed and that every input listed closed as a duplicate or empty, and such a run ends with `inputs finish`, still with no commit, Notion call or log line. `inputs close` follows each input's commit, and each input skipped, failed or left by the tables and the budget above. `inputs finish` comes after the publish and before the report; a run it calls incomplete goes back for the inputs it names. The log line's counts are the ledger's. From 0.21.0 a drop-folder file is moved to `processed/` with `inputs move` (§5.50.8), after its input is closed and, with Notion, published: a scheduled run is allowed no `mv` (0153 §2).

**What needs the user** is the skipped inputs, the decisions waiting (`proposal list --waiting`), the report fixes, the conflicts, the failures, and from 0.17.0 the Weekly row items that wait for an attended run (a note, a ticked fact in a space others can edit, or a Notion write under `publish: ask`) and the stale ticks. The report is the attended three lines (Done, Needs you, Next) with What came in and Check, written:
- **in the log line** (§3.9), always, unless the run was a no-op;
- **in one Inbox row of Kind Catch-up** (Kind Report before 0.9.1, 0071), only with Reports on (`modules.reports`), with `settings.publish: auto` (an unattended run with `ask` writes nothing to Notion, 0051), and when something needs the user or failed. The skill creates it through the MCP in the publish step: Name `Catch-up <D Mon>: <n> in, <n> need you` (`, <n> failed` added when one did; "1 meeting in, 1 needs you"), Kind = Catch-up, Brain Status = Done, no Brain ID, the report as its body. It is not a note and has no file in Git; its facts are in the log line. It is history, not a living report, so it stays in the Inbox (0071). A Refresh asked or What to fix on it (an Inbox that still has them) is ignored (`NOT_A_REPORT`, §5.14.2). A Notion failure can't write it, and after a failed Notion read (above) none is made; the log line still holds the run;
- with Reports off or `publish: ask`, nowhere else: what needs the user waits where they act on it (the meeting or the row Ready, the decisions in `_proposals/`), and the next attended catch-up opens with the summary below. The skill's "Run on a schedule" section says so when it sets a schedule (CC-64): the summary row needs Reports on and `publish: auto`.

**The backup in the report (0.20.0, decision 0142 §3.9).** After its push (or, with `settings.push` `remind`, its last commit) a run that isn't a no-op calls `brain status` again, and the report it prints ends, just before the outcome line, with one line about the backup: `backup.line` (0.26.0, [status.md](cli/status.md)) when it isn't `null`; when its own push failed, setup.md §15.1's `Not backed up: <reason>. Say "fix my backup".`; else the message of `backup.worst` (§5.2), in place of §15.1's `remind` line; nothing when `worst` is `null`. The Catch-up row is written before the push, so it doesn't carry it. The unattended weekly review does the same after its own push.

**The next attended catch-up** opens with the summary of the unattended runs since the last attended one, from `brain status` `unattended.catch_up` (§5.2), before its batch: "Since last time: 4 scheduled runs, 6 inputs in, 1 skipped, 3 decisions waiting, 1 failed: Notion login". Nothing when `catch_up` is `null`. Its own log line has no `mode`, which starts the count again.

### 6.2 Reflect (0052, 0076)

The skill brain-reflect, started when the user asks: "tidy the brain", "what's inconsistent?", "any duplicates?". It reports first in the chat and changes nothing without a yes, as Ultimate Assistant does (0072): each finding comes with a recommendation, and the user says **yes** (applied now), **later** (a pending proposal) or **skip** (0076 §1). Every answer is a proposal carrying the finding's fingerprint (schema §11.4), so Git says what changed and why, and a skip is remembered. It runs **on demand only** (0076 §5, §6.1).

**1. Candidates.** `brain status` (modules, a dirty tree), then `brain reflect --candidates` (§5.32).

**2. Judging.** The skill reads each cluster, in rank order: its members and its inputs (their `path`s, and the notes they link when it needs them). It writes **zero or more findings** per cluster, each of one kind, with the proposal a yes writes:

| Finding | From | What it is | The proposal (§5.6, schema §11.2) |
|---|---|---|---|
| Contradiction | `shared_ground`, `overtaken` | two claims about one fact that can't both hold, where the brain can't tell which is current: a member's `facts.<field>` and the other member, or an input | `contradiction` on the note that holds the fact (from `shared_ground`, when both members hold it: the one whose `updated` is older, then the lower id): `field`, `after` = the other claim; `source` = the other member, or the input (schema §11.4) |
| Stale fact | `overtaken` | an input says a fact of the note has changed since it was written | `update_fact`: `field`, `after` = the new value, `source` = that input |
| Duplicate | `near_duplicate` | the two notes are one thing | `merge`: `merge_into` = the survivor (the `reviewed` note over a `draft`, then the one more knowledge notes reference, then the older `created`, then the lower id), `target` = the other; `title` = `Merge <target title> into <survivor title>` |
| Promotion | `overtaken`, on a project or an Area | an input states a lasting rule, a commitment or a constraint that belongs on that note | `add_to_note`: `content` = the text to add, ending with the input's title and date in parentheses; `source` = that input |
| Theme | `recurring_term` | the inputs discuss a subject the brain has no note for | a draft learned Document (schema §4 reference: `origin: learned`, `sources` = the inputs that discuss it, `area` and `projects` when they agree), in its own `review_notes` whose `source` is the newest input (0076 §4) |

- A disagreement that no fact holds (two bodies that say different things) gives no contradiction in 0.11.0: the proposal kinds can't express it. A cluster that shows nothing wrong gives no finding.
- **Held findings.** A finding whose fingerprint is in its cluster's `held` is dropped. A released skip (schema §11.4) is proposed again only when the new input bears on that field (for a promotion, on that rule); otherwise it is dropped too, and nothing is written.
- `why` is the evidence in one sentence, quoting the input ("Acme sync, 3 Nov: María left Acme in June"). Every proposal also has `fingerprint` and `evidence` (schema §11.4).

**3. Ranking.** Findings by kind, in 0052's order of severity (contradictions, stale facts, duplicates, promotions, themes), then by their cluster's `rank`, then in the order the skill found them. They are numbered from 1 for the whole session: a number names the same finding until the session ends.

**4. The report** shows the first 10 (0076 §2). Layout (normative):

```text
Tidy the brain · 8 Nov 2026
Read 412 notes, and 37 meetings and sources from the last 30 days.

1. Contradiction · Acme website (project) · launch date 2027-01 here; "Launch Acme website in February" says 2027-02
   which holds? a) 2027-02  b) 2027-01  c) another value
2. Stale fact · María López (person) · role "PM at Acme"; Acme sync, 3 Nov: "María left Acme in June"
   a) set role to "former PM at Acme (left in June 2026)"
3. Duplicate · M. Lopez and María López (people) · the same name once initials are ignored
   a) merge M. Lopez into María López
4. Promotion · Acme website (project) · Acme sync, 3 Nov: every release needs legal's sign-off
   a) add to the project: "Every release needs legal's sign-off (Acme sync, 3 Nov 2026)."
5. Theme · pricing tiers · in 4 meetings and sources, and no note has it
   a) draft a Document on pricing tiers

12 more. Say "more".
Answer "yes 2, 3", "1a" for the value that holds, "later 4", "skip 5 because …", or "done".
```

- Line 1: `Tidy the brain · <D Mon YYYY>` (the UTC date of `as_of`). Line 2: `Read <read.notes> notes, and <read.inputs> meetings and sources from the last 30 days.` (singular for 1).
- A blank line, then one block per finding: `<number>. <Kind> · <subject> · <evidence>`, then one line indented three spaces with its recommendations, `<letter>) <label>` joined by two spaces. Kinds: `Contradiction`, `Stale fact`, `Duplicate`, `Promotion`, `Theme`. Subject: `<title> (<type>)`, the type being the note's `type`, except `Document` for a `reference`; a duplicate `<target title> and <survivor title> (<plural>)`, the plural being `people` for `person`, else the type plus `s` (`orgs`, `decisions`, `Documents`); a theme its term as the inputs write it most often (ties: the earliest input). The evidence is the skill's words, one line, at most 160 characters.
- Recommendations: a contradiction starts with `which holds?` and gives the values, newest claim first, then `another value`; a stale fact gives the new value; a duplicate names the survivor; a promotion shows **the whole text** it adds (0076 §1); a theme `draft a Document on <term>`.
- After the blocks, a blank line, then `<n> more. Say "more".` when there are more (findings judged and not shown, plus `, and more to check` when clusters beyond the page are still unjudged), and always the answer line.
- **Nothing found:** after line 2, a blank line and `Nothing to tidy.` The session ends there and writes nothing: no proposal, no log line, no commit.

**5. The answers** (0076 §1, §2):
- **"yes N"** applies finding N's recommendation `a`, **"yes Nb"** its `b`; "yes 1, 3" each; **"yes to all"** every recommendation `a` of the last report. **A contradiction is never applied on a bare yes:** "yes 1" (or "yes to all" reaching it) makes the skill ask which value holds, and nothing is applied for it until the user picks one ("1a") or gives their own ("1: 2027-03"). Any finding takes a value of the user's own instead of its recommendation ("2: Head of Ops at Quayside", "3: keep M. Lopez").
- A yes writes `proposal new` with the finding's proposal, then `apply` with `{ proposal, action, decided_at: <now>, decided_by: "chat" }`: `approve` for the recommendation; `fix` with `fixes: [{ value }]` and `note` = the user's words for a value of their own or a contradiction's chosen value (schema §11.3; a contradiction fixed to a value no claim holds is attributed to the user, schema §11.2). **A theme** isn't applied: a yes writes the draft with `note new`, then its `review_notes` with `proposal new`, and the user reviews the Document as any new note: the session shows the draft and asks (0076 §4, capture-and-review §7.5).
- **"later N"** writes the proposal and no decision: it is `pending`, asked by a later session (capture-and-review §7.5). For a theme, "later" writes the draft as a yes does, and its `review_notes` waits. Pending proposals come only from "later", so 0052's cap of 10 per run is gone (0076 §2).
- **"skip N"** (with "because …" or not; the skill doesn't ask why) writes the proposal and rejects it in chat: `apply` with `action: "reject"`, `note` = the reason when given. No proposal is published (§5.14.4). A theme's skip is a `new_item` holding the Document it would have drafted: title, summary, `origin: learned`, `sources`, a one-line body. How long a skip lasts depends on the kind (schema §11.4).
- **A finding already proposed.** When `proposal new` skips the item `DUPLICATE_PENDING` (an earlier "later" of this session, or one still pending from before), the `existing` proposal is decided instead: a yes approves or fixes it, a skip rejects it.
- **"more"** shows the next 10 judged findings; when they run out and `total` is beyond the page, `reflect --candidates --offset <offset + limit>` is run and judged first (step 2), continuing the numbers. **"done"** ends the session.
- A finding the user doesn't answer writes nothing; it can come back next time.

**6. After the answers.** After each answer that wrote: `brain index`, `brain views`, `brain lint`, commit (`reflect: <what changed>`). At "done": when anything changed, the pull, when the session has no current one (§5.14.4), `brain sync render --changed --plan plan.json` and the MCP, then `brain sync record`, commit, with `settings.publish` as an attended catch-up uses it (`auto` publishes; `ask` asks once), then push per `settings.push`. No proposal is rendered (§5.14.4); the changed notes and the reviewed drafts are.

**7. Closing summary.** One line: `Done: <n> changed, <n> waiting, <n> skipped, <n> drafted.` (parts at 0 left out; `Nothing changed.` when all are 0). **changed** counts the proposals applied after a yes, **waiting** the "later" proposals still pending at "done" (a "later" the user then said yes or skip to counts as changed or skipped instead), **skipped** the skips written, **drafted** the theme Documents written (after a yes or a "later").

**8. The log.** One line at the end, except after `Nothing to tidy.` (step 4), which writes nothing (CC-67's acceptance): `reflect - clusters=<total> findings=<n> shown=<n> applied=<n> proposals=<n> skipped=<n> drafted=<n> notes_read=<n> seconds=<s>`: `clusters` is the first `reflect --candidates` call's `total`, `findings` the findings judged, `shown` those the reports showed, and the next four the closing summary's counts.

**The Ultimate Assistant sub-agent loads brain-reflect too** (0076 §8), so "tidy the brain" works in the same chat as "review my projects" ([assistant.md](assistant.md) §10). Asked with `report only`, it returns the report above as its whole answer and changes nothing; the session that called it runs its own session of the skill when the user wants to act, and the user's numbers refer to that report.

**In the brain's files** (CC-67): the brain's `AGENTS.md` operations table gains the row "tidy the brain: contradictions, duplicates, stale facts and recurring themes in your notes | `brain-reflect`", and the sub-agent's text names the skill (assistant.md §10).

**Not in 0.11.0:** a schedule, an unattended run, and the light pass inside catch-up (0052) that 0075 §4's targeted check after an approved correction replaces (0076 §5).

### Domains (0055)

Domains use `dom-` ids and `domains/<slug>.md`. When Domains is off, sync ignores Domain rows and Area · Domain with `MODULE_OFF`, and render omits them. When on, Area · Domain is a correctable optional single relation: multiple values conflict as `MULTIPLE_DOMAINS` and hold the whole row. Domain · Org follows the Orgs module. Lint checks the types of both relations and reports `DOCUMENT_DOMAIN_MISMATCH` when a Document’s Area and a linked Project’s Area have different Domains. Since 0.16.1 (0105) sync reads no Domains · Type (§5.14.2) and never reads the Domain rollup that Notion shows on Projects, Meetings and Documents.
