Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.29 `brain repo` link kits, rollup and unlink (0066, linked-repos.md)

```text
brain repo kit check (--path <path> | --input <file|->) [--name <name>]
brain repo kit write --path <path> --input <file|-> --confirm <sha256> [--replace <sha256>]
brain repo add <name> --path <path> --kit
brain repo refresh <name> [--path <path>] [--dry-run]
brain repo show <name>
brain repo health [<name>] [--input <file|->] [--rollup-as-of <timestamp>]
brain repo tasks <name> [--input <file|->]
brain repo unlink <name>
brain repo new --path <path> [--starter generic|factory] --input <file|-> --confirm <sha256>
```

The model, the kit's fields and their checks, the rollup text and the health checks are in [linked-repos.md](../linked-repos.md); this section holds the commands. They read linked repos with read-only Git commands (as §5.16), and they write only `brain.json` `repos`, except for `kit write` and `new`, which also write in a linked repo. Every command that reads a kit validates it against `spec/schemas/link-kit.schema.json` and runs the checks of linked-repos.md §2.2 (`KIT_INVALID`, exit 4; `details` lists every problem as `{pointer, message}`, and the message names the first). Hashes in `--confirm`, `--replace` and `data` are written `sha256:<64 hex>`.

**§1's rules gain these exceptions.** `repo kit write` writes exactly one file, `<path>/brain-kit.json`. `repo new` writes the starter into a new folder, runs `git init` there and makes its first commit. They are added to "Writes only inside the brain" and "No Git" respectively. Neither ever writes another file in a linked repo, and neither ever pushes.

**`repo kit check`** writes nothing. It reads `<path>/brain-kit.json`, or `--input`; exactly one of the two must be given (`USAGE`). It returns `{ kit, sha256, confirm_sha256, canonical, problems: [{pointer, message}] }`:
- `sha256` is the hash of the bytes it read (the `--replace` value for an existing file);
- `confirm_sha256` is the hash of the bytes `kit write` would write for this kit (2-space indent, keys in linked-repos.md §2.1 order, trailing newline): the `--confirm` value. It is `null` when `kit` isn't a JSON object (CC-129);
- `canonical` is `true` when the bytes read are already that form, so `sha256` equals `confirm_sha256`;
- `kit` is the parsed JSON, or `null` when the bytes aren't JSON;
- `problems` holds a JSON parse failure (pointer `""`, message `not JSON: <reason>`), every schema error, and the checks of linked-repos.md §2.2.

It exits 0 even with problems: this is the command the skill uses to show them. A missing file is `KIT_MISSING` (exit 4). `--name` adds the check that `name` equals it.

**`repo kit write`** writes the input kit to `<path>/brain-kit.json`, after the user's yes to that exact content (linked-repos.md §3).
- Order of checks, all before the write:
  1. `path` is the top of a Git working tree (`REPO_NOT_FOUND`) and isn't the brain (`REPO_IS_BRAIN`) or the product repo (`OUTSIDE_ROOT`; the product repo is recognised as in `BRAIN_IS_PRODUCT_REPO`).
  2. The kit is valid: the schema, and every check of linked-repos.md §2.2 (`KIT_INVALID`). `kit write` needs the brain (§4) for these checks. For a repo already linked, the entry found by `path` must have the kit's `name`.
  3. `brain-kit.json` isn't a symbolic link or a folder (`OUTSIDE_ROOT`).
  4. An existing file needs `--replace` equal to its current hash (`KIT_EXISTS` without the flag, `KIT_CHANGED` when the hash differs); a missing file with `--replace` is `KIT_MISSING`.
  5. `--confirm` equals the hash of the bytes it will write (linked-repos.md §3). Without it: `CONFIRMATION_REQUIRED`; a different hash: `CONFIRMATION_MISMATCH`.
- It writes with 2-space indent, keys in linked-repos.md §2.1 order, and a trailing newline, atomically (§3.6). It never stages or commits. Input bytes that aren't JSON are `KIT_INVALID` (pointer `""`).
- `data` = `{ path_abs, sha256, action: created|updated|unchanged }`; `unchanged` when the bytes are the same.
- Logs `repo-kit - "<name>" sha=<first 12 hex>`.

**`repo add <name> --path <path> --kit`** links a repo from its kit. It is §5.16's `repo add` with the kit's values: `area` = `placement.area`, `patterns` = `knowledge.patterns`, `never_read` and `projects` when the kit has them (a kit's `project` is written as `projects` with that one id; 0.18.0), and `kit: { sha256 }`. The kit's `name` must equal `<name>` (`KIT_INVALID`, pointer `/name`); a repo with no kit is `KIT_MISSING`. `--kit` can't be combined with `--area` or `--pattern` (`USAGE`). §5.16's other checks apply unchanged. `data` = the new entry.

**`repo refresh <name>`** re-reads the kit of a linked repo and copies `area`, `patterns`, `never_read`, `projects` (from the kit's `projects` or `project`; the entry's old `project` is removed, 0.18.0) and the hash into its entry. It never changes `commit`, so the next `repo changes` lists only what changed since the last ingest (CC-118).
- **A legacy entry** (no `kit`) whose repo now has a `brain-kit.json` (written by `repo kit write` after the user's yes) adopts it: the entry gets the kit's copies and `kit: { sha256 }`, as `repo add --kit` would give it. A legacy entry whose repo has no kit file is `NO_KIT` (exit 4), unless `--path` is given: then only the path changes and the entry stays legacy.
- **`--path <path>`** records a repo's new location, when it moved (`PATH_MISSING` in the health check). It is absolute or starts with `~/` (`INPUT_INVALID`), and is stored as given. It must resolve to the top of a Git working tree (`REPO_NOT_FOUND`) that isn't the brain (`REPO_IS_BRAIN`, compared after resolving symbolic links). The kit is read there. When `commit` isn't `""`, it must be a commit of the repo at the new path and an ancestor of its `HEAD` (`REPO_COMMIT_UNKNOWN`): this is how the command knows the path holds the same repo. The old path isn't read, so it may be gone.
- Order of checks, all before any write: the name (`REPO_NOT_FOUND`); `--path` as above, or else the entry's own path (`REPO_NOT_FOUND`); the kit: a kit-linked entry needs one (`KIT_MISSING`), a legacy entry with no kit and no `--path` is `NO_KIT`, and a kit read must be valid for this entry, its `name` the entry's (`KIT_INVALID`, as for `kit write`); then, with `--path`, the commit.
- `data` = `{ name, changed, placement_changed, added_patterns, removed_patterns, added_never_read, removed_never_read, reingest }`. `changed` is true when the entry would change: the kit's hash isn't `kit.sha256` (always, for a legacy entry adopting a kit), or `--path` differs from the stored `path`. When it is false, nothing is written. `placement_changed` is true when `area` or the Projects differ, as lists in order, an entry's or a kit's `project` read as a list of one (0.18.0), a project added or removed included. With Factories on, the next `sync render --changed` then sends the row's Area and Projects. The four lists compare the kit with the entry, in the kit's (added) or the entry's (removed) order; they are empty when no kit is read.
- `reingest` is true when patterns were added or never-read paths removed: files that are now readable but older than the recorded commit are only listed after `repo record --reset` (§5.16), and the skill offers that. A legacy entry adopting a kit is compared with its own `patterns` and `never_read`.
- `--dry-run` writes nothing and reports the same `data`, after the same checks.
- Logs `repo-refresh - "<name>"` when it writes, with `sha=<first 12 hex>` when the entry has a kit after the write, and `path=<path>` when the path changed.

**`repo show <name>`** writes nothing. `data` = `{ entry, kit, kit_sha256, kit_status: current|changed|missing|invalid|none, workflow, factory }`.
- `kit` is `null` unless the status is `current` or `changed`. `kit_sha256` is the hash of the file's bytes, `null` for `missing` (the file or the repo's path is gone, or the path isn't a repo's top) and `none`. From 0.21.0 a repo or a kit that is there and can't be read is `GIT_UNREADABLE` or `PATH_UNREADABLE`, and a workflow record that can't be read is `WORKFLOW_UNREADABLE`: never `missing`, never `workflow: null`.
- `workflow` is `{ id, state }` of the workflow in state `connected` or `paused` whose `folder.repo` is this name, or, from 0.18.0, whose destination is the repo's Factory, or `null` (connected-workflows.md §3.1 allows at most one).
- `factory` (0.18.0) is the repo's `factories` entry (schema §12), or `null` when it has none; given with the module off too, since the record stays.

**`repo health [<name>]`** writes nothing. `--rollup-as-of` (with `<name>`) enables `ROLLUP_STALE`. It runs the checks of linked-repos.md §6 on one repo, or on all repos in `brain.json` order. `--input` takes the issue data of `repo tasks` for a GitHub or GitLab source, so `STATUS_UNMAPPED` can be checked; it needs `<name>`. `data` = `{ repos: [{ name, checks: [{code, severity, message, path?}] }] }`, checks in the table's order; a repo with no finding has `checks: []`. `path` is the repo-relative file a check is about, when there is one. `--input` or `--rollup-as-of` without `<name>` is `USAGE`. The exit code is 1 when any check is an error.

**`repo tasks <name>`** writes nothing. It builds the read-only rollup (linked-repos.md §4) of a `tracked-in-repo` repo.
- Refusals, all exit 4: a legacy entry is `NO_KIT`, a kit whose mode is `connected` is `MODE_CONNECTED`, and a kit without `tasks` is `NO_TASKS`.
- `markdown`: no input (`USAGE` with `--input`); the CLI reads the file at `HEAD`. A file missing at `HEAD` is `KIT_INVALID` (pointer `/tasks/source/path`). The warning `REPO_DIRTY` is given when that file has uncommitted changes, or isn't tracked.
- `github` and `gitlab`: `--input` is required (`USAGE`): `{ fetched_at, items: [{ number, title, state, state_reason?, labels: [string], url, closed_at? }] }`. `closed_at` (a UTC timestamp or `null`, 0.18.0) is read only by `factory read` (§5.39), so `repo tasks` ignores it. `state` is `open` or `closed` (GitHub; `state_reason` `completed` or `not_planned`), or `opened` or `closed` (GitLab).
- `target` is the Project when the placement names exactly one, else the Area (0.18.0; linked-repos.md §4). With Factories on the skill doesn't write the toggle (§4).
- `data` = `{ name, target: { project } | { area }, as_of, counts: { todo, in_progress, waiting, review, done, dropped, unmapped }, percent, items: [{ key, title, raw, meaning, url? }], unmapped: [{ raw, count }], toggle: { heading: "Repo tasks · <name>", markdown } }`. `toggle` goes to Notion, so it is in the language of the space (`notion.language`): `Tareas del repo · <name>` in a Spanish one. What the command prints is the same toggle in the brain's language ([language.md](../language.md) §1).
  - `items` holds every item, in source order (issues in input order); an unmapped item has `meaning: null`.
  - `percent` is `null` when there are no non-dropped items.
  - `as_of` is `--now` for markdown, `fetched_at` for issues.
  - The skill writes `toggle.markdown` under `toggle.heading` on the target's page.

**`repo unlink <name>`** removes the entry from `repos` (the `repos` key stays, even when empty). It changes no source, note or file in the repo (linked-repos.md §9). `data` = `{ name, removed: <the entry>, sources: <the number of sources with this repo>, workflow: <as in repo show>, factory: <fac id or null> }`. Logs `repo-unlink - "<name>"`. **Its Factory (0.18.0, 0113 §1),** if it has one, is archived in the same write, with the module on or off: `archived: true`, with the link's Area and Projects copied in as `area` and `projects` (schema §12; linked-repos.md §9). Its `overview`, `notion` and `published` stay.

**`repo new`** creates a new repo from one of the [repo starters](../linked-repos.md#7-repo-starters).
- `--starter` accepts `generic` or `factory` (`USAGE` otherwise). Omit it to use `generic`. `--input` is the kit with `starter` left out. The command sets `starter.name` to the chosen starter and `starter.version` to the installed package's version, replacing any input `starter`.
- `path` is absolute or starts with `~/` (`INPUT_INVALID`). It must not exist, or must be an empty folder (`TARGET_NOT_EMPTY`), and must not be inside the brain (`OUTSIDE_ROOT`, compared after resolving symbolic links).
- The kit is checked as for `kit write`, including `--confirm` on the bytes of the kit file it writes (with `starter` set), plus the chosen starter's kit rules in linked-repos.md §7. Use `repo kit check` on the proposed kit with the chosen starter name and version to get that confirmation hash.
- It writes the starter's files of linked-repos.md §7 and the kit, runs `git init`, and commits everything with `Start from the Ultimate Brain generic starter` or `Start from the Ultimate Brain factory starter` according to the choice. A commit that fails (no Git identity) gives the warning `GIT_COMMIT_SKIPPED` and keeps the files.
- It doesn't link the repo: the skill runs `repo add --kit` next.
- `data` = `{ path_abs, files: [path], sha256, commit }`, with `files` sorted by path (code points) and `commit` the short hash (`git rev-parse --short`), or `null` when the commit was skipped.
- Logs `repo-new - "<name>"`.

**Changes to §5.16.** `repo changes` leaves out the files that match the entry's `never_read`, and always leaves out `brain-kit.json`. For `repo add` without `--kit`, `never_read`, `project` and `projects` can't be set; they come only from a kit.

New error codes, all with exit 4: `KIT_MISSING`, `KIT_INVALID`, `KIT_EXISTS`, `KIT_CHANGED`, `NO_KIT`, `MODE_CONNECTED`, `NO_TASKS`, `CONFIRMATION_REQUIRED`, `CONFIRMATION_MISMATCH`. Existing codes used: `REPO_NOT_FOUND`, `REPO_IS_BRAIN`, `OUTSIDE_ROOT`, `TARGET_NOT_EMPTY`, `UNKNOWN_ID`, `USAGE`. CC-102 adds the new codes to §3.5, the rows of §1.1 (the link skill: `repo kit check`, `repo kit write`, `repo add`, `repo refresh`, `repo show`, `repo health`, `repo tasks`, `repo unlink`, `repo new`, `link`) and §1's exceptions.
