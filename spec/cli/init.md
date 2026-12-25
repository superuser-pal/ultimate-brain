Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.1 `brain init`

```text
brain init <path> [--owner <name>] [--force] [--no-git] [--set-default]
```

**Language** ([language.md](../language.md)): a brain that doesn't exist yet has no setting, so `brain init` speaks English.

Creates a brain from `templates/brain/` (CC-02, CX-03).

**The path and the home folder (0.15.2, 0097 §3).** A `<path>` that is `~` or starts with `~/` (or `~\` on Windows) has its `~` replaced by the user's home folder, whatever the shell did with it: Windows PowerShell 5.1 passes `~/brain` through unchanged. Any other `~` (`~alex/brain`, `a/~/b`) is kept as written. The home folder, here and for `--set-default`, is Node's `os.homedir()` (`HOME` on macOS and Linux, the user's profile folder on Windows), never the `HOME` variable read directly, which Windows doesn't set; tests inject it.

0. **Git identity (0.15.2, 0097 §3).** Unless `--no-git`, and when Git is found (`git --version`), check that Git can commit in a new repository: `git var GIT_AUTHOR_IDENT` and `git var GIT_COMMITTER_IDENT` both succeed, run outside any repository (in a new empty temporary folder), so they read what a new repository reads: the environment, the global and the system configuration. Either fails → `GIT_IDENTITY_MISSING` before anything is checked or written, the `<path>` folder not created. The human message:

   ```text
   Git doesn't know your name and email yet, and the brain saves every change with them. Run these two lines, with your own name and email:
     git config --global user.name "Your Name"
     git config --global user.email "you@example.com"
   Then run the same brain init command again. Nothing was written.
   ```

   Git not found keeps step 6's warning (unchanged): a missing Git is setup's prerequisite (setup.md §6.1), not `init`'s.
1. Refuse if `<path>` is the product repo (`BRAIN_IS_PRODUCT_REPO`) or already has `brain.json` (`ALREADY_A_BRAIN`, even with `--force`).
2. If `<path>` exists and is non-empty: refuse with `TARGET_NOT_EMPTY` unless `--force`. With `--force`, template files whose path already exists are **left untouched** and listed in `skipped`; nothing is ever overwritten.
   Then the package snapshot (skills-delivery §2.3) must be compatible with the running CLI, else `SKILLS_SNAPSHOT_INVALID` (§5.28) and nothing is written. A `<path>` that doesn't exist yet is refused before it is created.
3. Copy the template. npm never packs files named `.gitignore`, so the template stores it as `templates/brain/gitignore` and `init` writes it to the new brain as `.gitignore` (reported in `created` under that name; a `--force` run skips it like any other existing file). `templates/brain/gitattributes` is written as `.gitattributes` the same way (0.15.2, decision 0097): its line `* text=auto eol=lf` keeps every text file LF in the working tree on every system, as §3.6 rule 5 requires, so Git on Windows doesn't check notes out with CRLF. Write `brain.json` from the template with `schema_version: 1` and `owner.name` = `--owner` (default: the `user.name` from `git config`, else `"Owner"`).
   The template includes `.claude/agents/ultimate-assistant.md`, the Ultimate Assistant sub-agent ([assistant.md](../assistant.md) §10): product-owned, copied like every template file; and from 0.20.0 `.claude/agents/brain-reader.md`, the sub-agent that reads source text with reading tools only (capture-and-review §16.3), copied the same way; and from 0.23.0 `.agents/write-path.md`, the write path's file (§5.15 step 2b), copied the same way.
   From 0.21.0 it also includes `.claude/settings.json` (0153 §1), whose `permissions.deny` refuses Claude Code's file tools the files that hold sign-ins (capture-and-review §16.3). `init` copies it and writes its rules in the new `brain.json` as `settings.sign_in_rules` (schema §12), the list by which `brain upgrade` knows this brain was given them (§5.15 step 4a). From then on the file is the user's, not product-owned: lint doesn't check it. With `--force`, a `.claude/settings.json` that exists is left untouched and listed in `skipped`, and `settings.sign_in_rules` isn't written, so the first `brain upgrade` adds the rules to it.
   Copy every skill of the package snapshot, its listed files only, to `<path>/.agents/skills/` (Codex) and to `<path>/.claude/skills/` (Claude Code) (0029, 0038, 0059); `snapshot.json` and the snapshot's optional top-level files are not copied. Write `skills.lock.json` (skills-delivery §3) with `installed_by` = the running version. All are product-owned and listed in `created`; with `--force`, existing files, the lock included, are skipped like template files, and the result can be any pin state.
   Write `_agreed/state.json` (0.20.0, §5.10.1, the baseline), listed in `created`, or in `skipped` when the folder has one.
4. Run `index` (an empty index).
5. Log `- <timestamp> init - "<owner name>" schema=1` (no machine paths in the log).
6. Unless `--no-git`: `git init`, add all, commit `init: ultimate brain (schema v1)`, so the new brain starts clean. If Git is missing or the commit fails for another reason (step 0 already refused a missing identity), keep the files, skip the commit and add warning `GIT_COMMIT_SKIPPED`.
   6a. **The secret scan's hook** (0.20.0, §5.45.3): after the commit, `init` installs the brain's pre-commit hook in the new repository, as `upgrade` does (§5.15 step 8a); `data.secret_scan` is the same object. With `--no-git`, or when Git is missing, its `state` is `not_git`.
7. With `--set-default`: write `~/.config/ultimate-brain/config.json` = `{"brain": "<abs path>"}`, `~` being the home folder above (on Windows `C:\Users\<name>\.config\ultimate-brain\config.json`), replacing any existing one (its old value is reported).

```sh
brain init ~/brain --owner "Alex" --set-default --json
```
```json
{ "ok": true, "command": "init", "brain": "/Users/me/brain", "warnings": [],
  "data": {
    "path_abs": "/Users/me/brain",
    "created": [".gitignore", "AGENTS.md", "CLAUDE.md", "brain.json", "index.md", "log/2026-12.md"],
    "skipped": [],
    "git": { "initialized": true, "committed": true },
    "default_config": { "written": true, "path_abs": "/Users/me/.config/ultimate-brain/config.json", "previous": null },
    "skills": { "state": "pinned", "name": "ultimate-brain", "version": "0.9.0", "competing": [] }
  } }
```

`skills` is computed after the writes as `status` computes it (§5.28): `state`, and `name` and `version` from the lock on disk (`null` when `unpinned` or `invalid`), and `competing` for the installed snapshot's skills (skills-delivery §5.2), with warning `SKILLS_COMPETING` when it is non-empty; `init` never refuses because of it.

`created` lists every file written, sorted by path, including the `.gitkeep` placeholders of the empty note folders; the example above is shortened.

**Human output** (without `--json`): what was made, then **one next step** (0078 §2, from 0.14.0; before, CC-156's two steps named the checklist under `product.path`). It names no path under `product.path`: the setup skill gives the Notion template and every guide (setup.md §1).

```text
Initialized Ultimate Brain at /Users/me/brain
Next: open Claude Code or Codex in /Users/me/brain and say "set up my brain"
```

Errors: `GIT_IDENTITY_MISSING`, `TARGET_NOT_EMPTY`, `ALREADY_A_BRAIN`, `BRAIN_IS_PRODUCT_REPO`, `SKILLS_SNAPSHOT_INVALID`, `OUTSIDE_ROOT` (template path escapes, defensive).
