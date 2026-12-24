Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.16 `brain repo` (linked repos, 0042)

```text
brain repo add <name> --path <path> --area <area-id> --pattern <glob> [--pattern <glob>]…
brain repo changes <name>
brain repo record <name> (--commit <sha> | --reset)
```

**Language** ([language.md](../language.md)): what each command says to you is in the brain's language. A kit's problems, the text a starter writes in a new repo, its commit's subject and the heading `Repo tasks · <name>`, which a session looks for on the page, stay English.

A linked repo is a read-only source: these commands read it with Git (`git -C <path> …`) and write only `brain.json` `repos` (schema §12). The skill reads each file's text with `git -C <path> show <commit>:<repo_path>` and ingests it as a document (brain-ingest).

**`repo add`** appends `{name, path, area, patterns, commit: ""}` to `repos`. `name` is lowercase kebab-case and unused (`INPUT_INVALID`); `area` must exist (`UNKNOWN_ID`); `path` is stored as given, and must resolve to the top of a Git working tree (`REPO_NOT_FOUND`) that is not the brain (`REPO_IS_BRAIN`, compared after resolving symbolic links). At least one `--pattern`; each is a Git glob pathspec relative to the repo root. `brain.json` is written as JSON with 2-space indent and a trailing newline. Logs `repo-add - "<name>"`. **With Factories on (0.18.0, 0113 §1)** it also gives the repo its Factory, in the same write: an archived entry with this `repo` name is the same Factory again (`archived`, `area` and `projects` removed); else an entry whose `path` is the same folder (real paths; on Windows compared without case) becomes it (`repo` set, `archived`, `path`, `area`, `projects` and `plan` removed, its id, name, row and overview kept); else a new one, with a fresh id and `name` the repo's. `data` adds `factory: <fac id>` (absent with the module off), and the skill sets the kit's `plan` from the folder's when it proposes the kit. A fresh name that another entry already has (ignoring case) gets `-2`, `-3`, …

**`repo changes`** writes nothing. With **to** = the repo's `HEAD` commit and **from** = the recorded `commit`:
- `from` is `""` (first ingest): every file matching the patterns at `to` is `added`.
- Otherwise `from` must be an ancestor of `to` (`REPO_COMMIT_UNKNOWN`). Files added or modified between them that match the patterns are listed, without rename detection (a rename is a deletion and an addition); deleted ones go to `deleted`.
- Each file carries the last commit in the range that touched it, and the files are ordered by that commit's committer time, oldest first, then by path. `sha256` is the hash of the file's bytes at `to`, so the skill can build its `file:` key; `bytes` is their size.
- Uncommitted changes in the working tree are not read; when there are any, warning `REPO_DIRTY`.

```json
{ "data": {
    "name": "acme-api", "area": "area-2m7c4h8n", "from": "", "to": "9f3c…(40 hex)",
    "files": [ { "path": "decisions/0001-use-supabase.md", "status": "added", "commit": "4b1e…", "committed_at": "2026-11-02T10:00:00Z", "sha256": "…", "bytes": 1840 } ],
    "deleted": []
} }
```

**`repo record`** sets the repo's `commit` after an ingest: `--commit` must exist in the repo and have the recorded commit (when not `""`) as an ancestor (`REPO_COMMIT_UNKNOWN`). `--reset` sets `""`, so the next `changes` lists every matching file again (their sources are found as duplicates by `note new`). Logs `repo-record - "<name>" commit=<sha>`. `data` = `{ "name": "…", "previous": "…", "commit": "…" }`.

Errors: `REPO_NOT_FOUND`, `GIT_UNREADABLE` and `PATH_UNREADABLE` (from 0.21.0: the linked repo is there and can't be read, so it isn't reported as not found), `REPO_IS_BRAIN`, `REPO_COMMIT_UNKNOWN`, `UNKNOWN_ID`, `INPUT_INVALID`, `USAGE` (missing `--path`, `--area` or `--pattern`).
