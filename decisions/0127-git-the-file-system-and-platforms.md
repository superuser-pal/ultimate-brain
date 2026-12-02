# 0127 — Git, the file system and platforms

**Status:** Accepted
**Date:** 2026-12-02
**Release:** 0.20.0
**Keeps:** [0126](0126-code-carries-no-comments.md); every spec section and decision these rules sit beside

## Context

How the CLI calls Git, reads and writes files, and behaves the same on macOS, Windows and Linux. These 21 rules lived only in comments in src/. Decision 0126 removes the comments (CC-465), and no spec section or decision held these reasons, so they are recorded here. Each is a reason the code alone does not show: a change that drops one should read it first.

## Decision

### Atomic writes
- atomicCreateFile in fs-safe.ts links the finished temporary file into place instead of renaming it, because link fails with EEXIST while rename would silently overwrite a file a concurrent writer created after the scan. (`src/lib/fs-safe.ts`)

### Reading Git history
- titleChanges in weekly-corrections.ts relies on git log listing commits newest first, so the first commit seen for a path is its newest and the last its oldest. (`src/lib/weekly-corrections.ts`)
- titleChanges in weekly-corrections.ts skips a path with no frontmatter before its oldest commit in the window, because a new file or the repository's first commit renamed nothing. (`src/lib/weekly-corrections.ts`)

### Telling Git operations apart
- gitOperation in upgrade-git.ts reads the sequencer todo list to name a multi-commit cherry-pick or revert, because Git uses one sequencer directory for both. (`src/lib/upgrade-git.ts`)

### Pathspecs and paths given to Git
- indexEntries in upgrade-git.ts passes literal pathspecs on the command line because `git ls-files` has no --pathspec-from-file option, unlike add and commit. (`src/lib/upgrade-git.ts`)
- restoreIndex in upgrade-git.ts writes work-tree-top paths (prefix included) because `git update-index --index-info` reads paths from the top of the work tree, not the brain folder. (`src/lib/upgrade-git.ts`)

### Branch names
- readBranches in branch.ts reads full `refs/heads/` names and strips the prefix itself because `%(refname:short)` turns refs/heads/main into heads/main when a tag `main` exists too. (`src/lib/branch.ts`)

### A brain inside a larger repository
- assertCleanTree in journal.ts runs git status on the path "." only, so a brain that sits inside a larger repository is judged by its own files and not refused for changes elsewhere in that repository. (`src/lib/journal.ts`)

### Parsing `git status`
- readStatus in upgrade-git.ts still skips the origin path of a `2` (rename) record although it runs with --no-renames, so the NUL-separated porcelain parse stays aligned if Git ever prints one. (`src/lib/upgrade-git.ts`)

### Listing a linked repo's files
- filesAtHead in repos.ts lists every file with git ls-tree and leaves pattern matching to globMatch, because ls-tree accepts no glob pathspecs and the CLI must match patterns exactly as Git's :(glob) does. (`src/lib/repos.ts`)

### Case in paths
- caseSensitiveExists in lint.ts compares each path segment against the directory listing so a link that only resolves on a case-insensitive macOS disk is reported as broken there too, matching Linux. (`src/lib/lint.ts`)

### Windows paths
- checkPlan in factory.ts turns backslashes into `/` on Windows so Factory plan paths are stored the same on every platform and need not exist yet. (`src/commands/factory.ts`)

### Ordering
- byName in branch.ts sorts branch names by code point rather than localeCompare so the branch block's order is the same on every machine and locale. (`src/lib/branch.ts`)

### Line endings and encodings
- textOf in factory-overview.ts decodes plan files as strict UTF-8 (null for other bytes) and folds CRLF to LF so the folder hash and parse do not change with a checkout's line endings. (`src/lib/factory-overview.ts`)

### Symbolic links in linked repos and folders
- headReader in factory-overview.ts follows a symbolic link in a linked repo only to a target inside that repo and never into a never_read path, so a link cannot leak files the kit excludes or files outside the repo. (`src/lib/factory-overview.ts`)
- diskReader in factory-overview.ts reads a plain folder's plan file only when it is a regular file whose real path stays inside the folder, so a symbolic link cannot pull in files outside what the connection named. (`src/lib/factory-overview.ts`)

### Which package the CLI writes from
- installedProduct in skills.ts locates the product package from the running module's own file, never from a package found on PATH, so the templates and skills a command writes always belong to the CLI version actually running. (`src/lib/skills.ts`)

### Dates given on the command line
- resolveNow in time.ts rejects impossible --now dates such as 2026-02-30 because JavaScript's Date silently rolls them over into the next month. (`src/lib/time.ts`)

### Command dispatch
- The cli.ts dispatcher tries three-word, then two-word, then one-word command paths so a longer command such as "repo kit check" wins over its prefix "repo kit". (`src/cli.ts`)

### CJK terms
- `withCjkNgrams` in cjk.ts cuts CJK runs out of a query before the words' NFKD normalisation, so marks such as the dakuten in が are never stripped from them. The adapted upstream code keeps its MIT notice in the file's first line (0126 §1). (`src/lib/cjk.ts`)

### Test seams
- CommandContext in command.ts takes an optional injected scheduler process for brain schedule so tests can exercise launchctl and PowerShell registration without touching the real macOS or Windows scheduler. (`src/lib/command.ts`)

## Consequences

- A change to one of these functions keeps its rule, or changes it through a new decision that amends this one.
- When a rule becomes part of a contract, it moves into the spec section and this decision points there.
- The code no longer points here. Search this file for the function name.

## Evidence

- CC-465's PR: the classification of every comment in src/; these are the ones marked as a decision recorded nowhere else.
- The comments' own text is in Git history, at the commit before CC-465's `strip` commit.
