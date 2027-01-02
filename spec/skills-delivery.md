# Pinned skill delivery (contract, decision 0059)

**Status:** contract for release 0.9.0, written in CC-98. **CC-100** builds the CLI side (§2 to §9, §12.1, §12.3) against local fixture snapshots; **CC-101** builds the fork side (§10, §11.1's fork artifacts, §11.4, §12.2); CC-105 switches the package to the fork's snapshot (§9, phase B; in 0.9.2, [decision 0069](../decisions/0069-skills-from-the-fork-in-0-9-2.md)), from the phase B contract CC-134 wrote (§9.1 to §9.11, §12.5); CC-106 builds update awareness on the product side (§11.2, §11.3). Each section names its builder.

**0.23.0 transition.** CC-664 specifies product-owned delivery in §9.12 and §10.6 under [0168 §4](../decisions/0168-where-the-product-s-skills-live.md#4-the-authors-answer-b). The current fork workflow applies until CC-642 merges. Then the new sections govern product development and publication, and the existing phase B rules describe earlier products and releases. CC-638 and its 0.22.0 release keep the phase B workflow.

How this file fits: [cli.md](cli.md) §5.28 holds the CLI rules every command follows (the pin guard, error codes, messages, `status` output); this file holds the formats and the changes to `init`, `link`, `upgrade`, `lint` and the package check. Sections of cli.md this file amends (§3.5, §5.1, §5.2, §5.10, §5.12, §5.15) are rewritten by the task that implements the change, in the same PR as its code. The JSON Schemas are [skills-snapshot.schema.json](schemas/skills-snapshot.schema.json) and [skills-lock.schema.json](schemas/skills-lock.schema.json), with examples in `spec/examples/skills/`.

**Choices this contract makes that the user may veto** (each is the simplest reading of 0059; none contradicts it):
1. The brain records its pin in a new product-owned file, `skills.lock.json`, not in `brain.json`, so the pin changes only through `brain upgrade` and `brain.json` stays the user's. (§3)
2. The brain's committed skill copies are the pinned snapshot. `brain link` copies `brain-query` from the brain, not from the CLI package, so a linked repo gets the brain's version. (§6.2)
3. A pin that excludes the running CLI stops every brain command except `status`, `lint`, `upgrade` and `recover`. Drifted bytes in a skill file are a lint error, not a stop. (cli.md §5.28)
4. Competing copies are reported and never deleted: an error inside the brain, a warning in the user's global skill folders. (§5)
5. The CLI never installs general skills. They float globally and are never pinned. (§4)
6. The assessed revision and the classified changes live in the one open integration issue, in a machine-readable block, so the daily check writes no commits. (§11; retired by CC-668 and CC-671)
7. Until CC-105, the package keeps building its snapshot from the product's `skills/` folder, under the snapshot name `ultimate-brain`. (§9)
8. The fork keeps merge commits only and keeps its own `.github/` on every upstream merge, so the upstream base stays an ancestor and upstream workflows never run in the fork. (§10.5; the upstream merges are retired in 0.25.0)

The user chose two more on 2026-11-05 (CC-134):
9. `brain link` installs brain-workflow and brain-workflow-adopt next to brain-query, pinned to the brain's version, so they reach any folder the brain links (CC-107's finding 9). (§9.7)
10. A product PR that vendors a fork release needing a newer CLI also sets `package.json` to the release it lands in, so `main` carries that unpublished version until the release. (§9.4)

---

## 1. Terms

- **Operational skill:** a skill that operates a brain (`brain-*`). It is pinned per brain. Product-owned once installed.
- **General skill:** any other skill (engineering, writing, workflows). Installed globally by the user and released independently; the fork held Matt Pocock's until 0.25.0 (§10.5). Never pinned, never written by the CLI.
- **Snapshot:** an immutable, released set of operational skills plus its manifest, `snapshot.json` (§2).
- **Pin:** the snapshot a brain uses, recorded in `skills.lock.json` (§3) and installed in the brain's `.agents/skills/` and `.claude/skills/` (the **two trees**).
- **Package snapshot:** the snapshot the installed npm package ships, at `<package root>/.agents/skills/` (cli.md §5.15 defines the package root).
- **Running CLI version:** the `version` of the package root's `package.json`.
- **Precedence:** SemVer 2.0.0 precedence, prerelease identifiers included (`1.0.0-rc.1` < `1.0.0`). Versions never carry build metadata; the schemas reject it.

## 2. Snapshot format (CC-100 reads it, CC-101 produces it)

A snapshot is a folder:

```text
snapshot.json
README.md   LICENSE   NOTICE.md        (optional; ignored by readers)
<skill name>/SKILL.md
<skill name>/<other files…>
```

`snapshot.json` follows [skills-snapshot.schema.json](schemas/skills-snapshot.schema.json):

```json
{
  "format": 1,
  "name": "ultimate-brain-skills",
  "version": "1.2.0",
  "cli": ">=0.9.0 <0.10.0",
  "source": { "repository": "https://github.com/example/ultimate-brain-skills", "commit": "4b1e…(40 hex)" },
  "upstream": { "repository": "https://github.com/mattpocock/skills", "commit": "a496…(40 hex)" },
  "integrity": "sha256-…(64 hex)",
  "skills": [
    { "name": "brain-apply", "targets": ["brain"],
      "files": [ { "path": "SKILL.md", "sha256": "…(64 hex)", "bytes": 5120 } ] },
    { "name": "brain-query", "targets": ["brain", "linked_repo"],
      "files": [ { "path": "SKILL.md", "sha256": "…", "bytes": 3010 },
                 { "path": "references/report.md", "sha256": "…", "bytes": 1404 } ] }
  ]
}
```

| Field | Meaning |
|---|---|
| `format` | `1`. A reader that meets another value treats the snapshot as invalid (`manifest-schema`). |
| `name` | `ultimate-brain-skills` in phase B and from CC-642 (§9.12). `ultimate-brain` for the phase A snapshot built from `skills/` (§9). |
| `version` | SemVer 2.0.0 of this snapshot. Comparable only between snapshots with the same `name`. |
| `cli` | Declared CLI range (§2.1). |
| `source` | Where it was built. `repository` is an `https://` URL. `commit` (40 lowercase hex) is required when `name` is `ultimate-brain-skills`, and absent for `ultimate-brain` (§9). |
| `upstream` | The upstream repository and the exact upstream revision the builder records for the shipped skill text. In phase B this is the fork's merged upstream base. From CC-642 it follows §9.12. Required (an object) for `ultimate-brain-skills` and `null` for `ultimate-brain`. |
| `integrity` | `sha256-` + 64 lowercase hex (§2.2). Required, except in a development copy (`version` `0.0.0-local`, §9.13), which goes without it. |
| `skills` | Sorted by `name` in byte order, unique names. Each skill: `name` (lowercase kebab-case, equal to its folder), `targets` (sorted, unique, always contains `brain`; `linked_repo` when `brain link` installs it), `files` (sorted by `path` in byte order, unique paths, contains `SKILL.md`). |
| `files[]` | `path` relative to the skill folder, `/` separators, no `.` or `..` segment, no empty segment, no leading `/`. `sha256` of the file's bytes, lowercase hex. `bytes` its size. |

Files are compared and written as bytes. Snapshots carry no file modes, symbolic links or empty folders. The writer serialises `snapshot.json` as JSON with 2-space indent, keys in the order of the example above (and `repository` before `commit`, `name`, `targets`, `files`, then `path`, `sha256`, `bytes`), and a trailing newline.

### 2.1 CLI range

Grammar: one or more comparators separated by single spaces. Each comparator is an operator `>=`, `>`, `<=`, `<` or `=` followed by a SemVer 2.0.0 version without build metadata (`0.9.0`, `0.9.0-rc.1`). The schema enforces the grammar.

A version **satisfies** the range when it satisfies every comparator under precedence. This is not npm's range rule: `0.9.0-rc.1` does not satisfy `>=0.9.0`, and it does satisfy `<0.10.0`. A snapshot that should accept the release candidates of 0.9.0 declares `>=0.9.0-0`. No dependency is added for this: the comparison fits in a small function with its own tests.

A version is **newer than the range** when it fails a `<` or `<=` comparator, or an `=` comparator whose version it exceeds. It is **older than the range** when it fails a `>` or `>=` comparator, or an `=` comparator whose version exceeds it.

### 2.2 Integrity

1. For every file of every skill, form the line `<sha256 hex>  <skill name>/<path>\n` (two spaces, LF).
2. Sort the lines by `<skill name>/<path>` in UTF-8 byte order.
3. `integrity` = `sha256-` + the lowercase hex SHA-256 of the concatenated lines, UTF-8 encoded.

The hashes come from the manifest's `files` entries. §2.3 rule 5 separately checks that those hashes match the bytes on disk. `snapshot.json`, `README.md`, `LICENSE` and `NOTICE.md` are not covered.

**The development copy goes without it** (0.23.0, CC-673). One hash over every skill makes any two changes to different skills conflict, so the committed `0.0.0-local` copy leaves the field out. A reader that finds it absent there computes it from the manifest before the manifest checks, so whatever it writes from that manifest (a brain's lock, a linked repo's `.brain`) carries it. A development copy that does carry one is checked as any other. Every released snapshot, and so every published package, carries it, and one without it is `manifest-schema`. A lock's manifest always carries it: rule 4 refuses one without it.

### 2.3 Validating a snapshot

A folder is a **valid** snapshot when every rule below holds. Rules run in order and stop at the first failure. Within a rule, skills are taken in manifest order and files in manifest order. Unlisted entries are taken in byte order of their path.

The failure is reported as the **reason** `<id>` or `<id>: <path>`, with the path relative to the snapshot folder. The ids are normative, since tests and messages use them; the wording around them is not.

| # | Rule | Reason id |
|---|---|---|
| 1 | `snapshot.json` exists as a regular file and can be read | `manifest-missing` |
| 2 | it parses as JSON and passes the schema | `manifest-unparseable`, `manifest-schema` |
| 3 | `skills` sorted and unique by `name`; each skill's `targets` and `files` sorted and unique (`targets` by value, `files` by `path`) | `manifest-order` |
| 4 | `integrity` equals §2.2 computed from the manifest | `integrity` |
| 5 | each listed file exists as a regular file (not a symbolic link, folder or other type) with the listed `bytes` and `sha256` | `file-missing`, `not-a-file`, `file-mismatch` |
| 6 | no other entry exists: at the top level only `snapshot.json`, the three optional files and the listed skill folders; inside a skill folder only the listed files and the folders on their paths. A hidden file, a symbolic link, an empty folder or a stray file all count. An unlisted folder is one entry: its contents are not listed separately. | `unlisted-entry` |

Rules 1 to 4 need only the manifest. They are the **manifest checks**, also applied to the copy of the manifest inside a lock (§3).

A snapshot is **compatible** with a CLI version when it is valid and that version satisfies its `cli` range.

## 3. The brain's pin: `skills.lock.json` (CC-100)

A product-owned file at the brain root, committed with the brain, written only by `brain init` and `brain upgrade`. It follows [skills-lock.schema.json](schemas/skills-lock.schema.json):

```json
{
  "format": 1,
  "installed_by": "0.9.0",
  "snapshot": { "format": 1, "name": "ultimate-brain", "version": "0.9.0", "cli": ">=0.9.0 <0.10.0", "…": "the manifest, verbatim" }
}
```

- `installed_by`: the highest CLI version that upgraded the brain while this pin stood: the brain's recorded version (cli.md §5.15.1). Rollback and the `SKILLS_INCOMPATIBLE` message use it.
- `snapshot`: the installed snapshot's `snapshot.json` object, copied field for field.
- Written as JSON with 2-space indent, the keys in the order above (the manifest's keys as in §2), and a trailing newline. Nothing time-dependent is written.

**What the pin means** (from 0.21.0, except a skill your own version stands in for, §13.3): the brain's two trees hold, for each skill in `snapshot.skills`, exactly the listed files and bytes. Both agents therefore read the same version (§5.1).

**States.** The CLI determines the state by checking each row in order; the first match wins:

| # | State | When |
|---|---|---|
| 1 | `unpinned` | no entry at `skills.lock.json` (a brain made before 0.9.0; §9) |
| 2 | `invalid` | the entry is not a regular file, can't be read, is not JSON, fails its schema, or its `snapshot` fails a manifest check (§2.3 rules 3 and 4) |
| 3 | `incompatible` | the running CLI version doesn't satisfy `snapshot.cli` |
| 4 | `missing` | a pinned skill's `SKILL.md` is not a regular file (absent, a folder or a symbolic link) in either tree |
| 5 | `drift` | leaving out each skill your own version stands in for (§13.3), some pinned file in either tree is missing, is not a regular file or has other bytes, or a pinned skill's folder holds an entry the lock doesn't list (§2.3 rule 6, applied to the skill folders only; folders of skills the lock doesn't name are not checked) |
| 6 | `pinned` | none of the above |

The guard needs only rows 1 to 4, which never hash a file. Row 5 hashes every pinned file and is evaluated only by `status`, `lint`, `upgrade` and `link`.

The **invalid reason** is one of `not a file`, `unreadable`, `not JSON`, `schema: <first schema error, as cli.md describes errors for INPUT_INVALID>`, `manifest-order` or `integrity`. The **first missing skill** is the first pinned skill in manifest order whose `SKILL.md` fails, checked in `.agents/skills` before `.claude/skills`.

## 4. Global general skills vs brain-pinned operational skills

| | Operational | General |
|---|---|---|
| Source | the product's `brain/` folder (§9.12); the fork supplied them from CC-105 until CC-642 | any other repository; until 0.25.0, also the other skill folders in the fork (§10.5) |
| Released as | a snapshot (§2), in the product tag and npm package (§9.16); also a fork asset through 0.25.0 | its own repository's releases, outside this contract |
| Installed by | `brain init` / `brain upgrade` into the brain; `brain link` (only `targets` with `linked_repo`) into a linked repo or folder | the user, by that repository's instructions, into `~/.claude/skills/` and `~/.agents/skills/` |
| Pinned | per brain, by `skills.lock.json` | never |
| Updated by | `brain upgrade` only | the user, any time |

- **Names are disjoint.** A general skill never uses an operational skill's name. The fork's CI enforces it (§10.3).
- **A global update cannot replace a pin.** The CLI never reads or writes a global skill folder except to report competing copies (§5). A global copy named like an operational skill is a competing copy, never a source.

## 5. Duplicate and competing copies (CC-100)

### 5.1 How Claude Code and Codex resolve the same version

- Both agents load the operational skills from the brain repo itself: Claude Code from `.claude/skills/<name>/`, Codex from `.agents/skills/<name>/`.
- `init` and `upgrade` write both trees from one snapshot in one commit, and lint checks both against the lock. So when the state is `pinned`, both agents see identical bytes.
- An agent can confirm its version by calling `brain status --json` (`data.skills`, cli.md §5.28).
- The only way to break this is a second definition of the same skill name that the agent also loads. §5.2 detects those.

### 5.2 What is detected

The **names checked** depend on the command:
- `status` and `lint`: the pin's skills (while `unpinned`, the package snapshot's; when the lock is `invalid` and the package snapshot is invalid too, none).
- `init` and `upgrade`: the snapshot being installed.
- `link`: the skills it writes to the linked repo.

For each checked name `N`:

| Kind | Where | Lint rule | Severity |
|---|---|---|---|
| `duplicate` | in a tree of the brain (for `link`, of the linked repo): a folder other than `N/` whose name, or whose `SKILL.md` frontmatter `name`, is `N`, compared without case from 0.21.0 (§13.4) | `skill-duplicate` | error |
| `global` | an entry of any type (a folder, a file, a symbolic link even if broken) at `~/.claude/skills/N`, `~/.agents/skills/N` or `~/.codex/skills/N` | `skill-competing` | warning |

Plus, once per command, independent of names:

| Kind | Where | Lint rule | Severity |
|---|---|---|---|
| `plugin` | `~/.claude/settings.json` or the brain's `.claude/settings.json` parses as a JSON object whose `enabledPlugins["ultimate-brain@ultimate-brain"]` is exactly `true` (the retired plugin, 0038); one entry per file, `name` `ultimate-brain` | `skill-competing` | warning |

Detection rules:
- **Frontmatter** is read with the CLI's frontmatter parser. A `SKILL.md` that can't be read or parsed, or that has no string `name`, is skipped. A folder `N/` whose own `SKILL.md` names something else is drift (§3), not a duplicate.
- **Names** compare exactly (case-sensitive).
- **`~`** is the `HOME` environment variable, which tests point at a temporary folder. When `HOME` is unset or empty, the `global` checks and the home `plugin` check are skipped.
- **Paths are reported** as brain-relative (or repo-relative for `link`) for `duplicate` and the brain's settings file, and with the literal `~/` prefix for home paths. A path is never expanded, so no machine path appears in output, lint or logs.
- **Identical bytes still count.** A global copy whose bytes equal the pin is reported anyway: it loads next to the pin, and the next upgrade makes them differ.
- **Nothing is changed.** The CLI never deletes, edits or renames a competing copy. The message says what to remove; removing it is the user's or the setup skill's job (migration plan step 6).

### 5.3 Where it is reported

- `lint`: the rules above. Each issue has `path` = the reported path (`.claude/skills/old-query`, `~/.claude/skills/brain-query`, `~/.claude/settings.json`), `line` 1, `id` null.
- `status`, `init`, `upgrade` and `link`: `data.skills.competing`, a list of `{ "kind", "name", "path" }` sorted by `path`, then `kind`, then `name`.
- `init`, `upgrade` and `link` also add one warning `SKILLS_COMPETING` when the list is non-empty. These commands never refuse because of it.

## 6. Command changes

These amend the cli.md sections named. The task that implements a change rewrites that section.

### 6.1 `brain init` (cli.md §5.1, CC-100)

- **Before any write**, after today's refusals (`BRAIN_IS_PRODUCT_REPO`, `ALREADY_A_BRAIN`, `TARGET_NOT_EMPTY`): the package snapshot must be compatible with the running CLI version (§2.3). Otherwise refuse with `SKILLS_SNAPSHOT_INVALID`. Nothing is written.
- **Step 3 changes:**
  - Copy every skill of the package snapshot (each skill's listed files only) into both trees.
  - Write `skills.lock.json` (§3) with `installed_by` = the running version, listed in `created`.
  - The optional top-level files and `snapshot.json` are not copied.
- **`--force`:** existing skill files are skipped, as today, and listed in `skipped`. An existing entry at `skills.lock.json` is skipped too. The result can be any state, and the output reports it.
- **Output:** `data.skills` is computed after the writes as `status` computes it: `{ "state", "name", "version", "competing" }`, where `name` and `version` come from the lock on disk (`null` when `unpinned` or `invalid`).

### 6.2 `brain link` (cli.md §5.12, CC-100)

- **Guard:** the resolved brain must pass the pin guard (cli.md §5.28). The linked repo has no pin and is not guarded.
- **Linked skills:** the skills of the source below whose `targets` include `linked_repo`.
- **Source:**
  - **Pinned brain** (state `pinned` or `drift`): the files listed in the lock, copied from the brain's `.agents/skills/<name>/`; a skill your own version stands in for comes from the package snapshot (§13.7). Before any write, link checks that each of those files is a regular file with the locked bytes. The first failure refuses with `SKILLS_SNAPSHOT_MISSING`, naming that file. Unlisted files in the brain's folder and the `.claude/skills` copy are ignored; lint covers them.
  - **`unpinned` brain:** the package snapshot, which must be compatible with the running CLI (else `SKILLS_SNAPSHOT_INVALID`), with warning `SKILLS_UNPINNED`.
- **Writing:** for each linked skill, both folders in the linked repo (`.agents/skills/<name>/`, `.claude/skills/<name>/`) are written and pruned exactly as §5.12 step 3 says, against that skill's file list.
- **Retired linked skills:** a name in the previous `.brain` `skills.names` that is no longer a linked skill has both its folders removed (each file `removed`). Folders named in `skills.names` are product-owned in the linked repo, as `brain-query` is today. A `.brain` without `skills.names` (written before 0.9.0) retires nothing.
- **`.brain` gains `skills`**, written after `stacks`:
  ```json
  "skills": { "name": "<snapshot name>", "version": "<version>", "integrity": "<integrity>", "names": ["brain-query"] }
  ```
  It is replaced on every run. `names` lists the linked skills, sorted. The `brain-query` skill compares `name` and `version` with `brain status --json` `data.skills` and, when they differ, tells the user to run `brain link` again.
- **Output:** `data.skills` = `{ "source": "brain" | "package", "name", "version", "integrity", "names", "competing" }`, where `competing` covers `duplicate` in the linked repo's two trees, `global` for the linked skills, and the `plugin` check (home and the brain's settings file) (§5.2). Warning `SKILLS_COMPETING` when it is non-empty.

### 6.3 `brain upgrade` (cli.md §5.15, CC-100)

**Before any write**, after today's checks (`UNRELEASED_BUILD`, `BRAIN_DIRTY` (since 0.16.1 the Git state check, and the uncommitted-work check after the pin: cli.md §5.15, 0103), the `OUTSIDE_ROOT` safety checks, which now also cover `skills.lock.json`), in this order. `--dry-run` applies the same pin checks and refusals; since 0.16.1 it refuses nothing for Git state, uncommitted work or the identity, and reports them in `would_refuse` instead (cli.md §5.15).
1. **Package snapshot.** It must be compatible with the running CLI version. Otherwise refuse with `SKILLS_SNAPSHOT_INVALID`.
2. **Existing lock** (the brain's state doesn't matter here: upgrade is the repair path):
   - `unpinned`: `from` is `null`.
   - `invalid`: the lock will be replaced, with warning `SKILLS_LOCK_REPLACED`, and `from` is `null`.
   - Otherwise `from` is the lock's `{ name, version }`.
3. **Same `name`, lower version.** When the lock's snapshot has the same `name` as the package snapshot and a version of higher precedence, refuse with `SKILLS_DOWNGRADE`.
4. **Same `name`, same `version`, different manifest.** When the two manifests are not deep-equal (any field: `integrity`, `cli`, `source`, `upstream`, `skills`), a released snapshot changed, which violates immutability. Refuse with `SKILLS_SNAPSHOT_INVALID`, reason `same version, different content`.
5. A **different `name`** (the switch from `ultimate-brain` to `ultimate-brain-skills`, §9) is an ordinary upgrade. No version comparison applies.

**Step 3 changes** (from 0.21.0, an edit of yours, an added file and a name of yours stop the upgrade first, and your version of a skill is never written: §13, cli.md §5.15.1):
- For each skill of the package snapshot, in both trees: write each listed file whose bytes differ (`created` or `updated`), and remove every other entry in that skill's folder (`removed`), as today.
- **Retired skills:** a skill in the old (valid) lock but not in the new snapshot has its folder removed from both trees. Every file in it is listed as `removed`, including files the user added: a product folder is product-owned. The emptied folder goes too. Without a valid old lock, folders the snapshot doesn't name are left alone, as today, since the CLI can't tell a retired skill from the user's own.
- **New step 3a:** write `skills.lock.json` when the lock is `unpinned` or `invalid`, or its snapshot has another `name` or `version` than the package snapshot (rule 4 has already refused a changed manifest under the same version). From 0.21.0 it is also written when its `installed_by` is lower than the running version, so the brain's recorded version moves with a release that changed no skill (cli.md §5.15.1, "The recorded version"). Otherwise it stays unchanged. A lock that is written gets `installed_by` = the running version, is listed in `files`, and is staged and committed with the other files (§5.15 step 8).

**Output and commit:**
- `data.skills` = `{ "from", "to": { "name", "version" }, "retired": [names, sorted], "previous_cli", "competing" }`. `previous_cli` is the old lock's `installed_by` when step 3a wrote a lock over a valid one. From 0.21.0 there is also `yours` (cli.md §5.15.1). When it wrote a lock over a missing or invalid one (the first pin, as when a brain moves to 0.9.0), it is the version named by the newest commit of the brain whose subject is `upgrade: ultimate brain <version>`, alone or followed by `, skills …`, skipping a version equal to the running CLI's (CC-129). Otherwise it is `null`: no lock was written, or the brain was never upgraded since `init` (whose commit names no version), or Git can't be read.
- When anything changed, the commit message is `upgrade: ultimate brain <version>, skills <snapshot name> <snapshot version>`. When nothing changed, nothing is committed, as today. An immediate second upgrade with the same CLI reports `files: []`.
- `--dry-run` reports the same fields and writes nothing.
- Lint after the upgrade (step 7) reads the new lock. As today, its findings never fail or undo the upgrade.

### 6.4 `brain lint` (cli.md §5.10, CC-100)

**`product-file` for skills**, by state:

| State | Skill trees compared against |
|---|---|
| `pinned`, `drift`, `missing`, `incompatible` | the lock |
| `invalid` | nothing (the `skills-lock` error stands in) |
| `unpinned` | the package snapshot, as today; an invalid package snapshot is today's broken-install case: one `product-file` error with message `installed package not found: <reason>` |

- A skill your own version stands in for isn't compared (§13.3).
- The cases are those of today: a pinned skill folder missing from a tree, a listed file missing or with different bytes, an entry in a pinned skill's folder that isn't listed.
- **Claude Code's sandbox leftover** (0.19.0, CC-459) is not an unlisted entry: an empty folder `.cc-writes`, or a folder `.claude` holding nothing but an empty `.cc-writes`, which Claude Code's OS sandbox leaves wherever its shell stood. A `.cc-writes` that holds any file or folder is reported as before. The guard's `drift` (cli.md §5.28) follows lint.
- One issue per case, `path` = the folder or the file, brain-relative. The message names the snapshot (`ultimate-brain-skills 1.2.0`) and says `run brain upgrade, or file a finding`.
- The `AGENTS.md` rules block is still compared against the package; it is not part of a snapshot.

**New rules:**

| Rule | Sev | Path | When and message |
|---|---|---|---|
| `skills-lock` | error | `skills.lock.json` | state `invalid`. `skills.lock.json is invalid (<reason>); run brain upgrade to rewrite it` |
| `skills-incompatible` | error | `skills.lock.json` | state `incompatible`. The `SKILLS_INCOMPATIBLE` message (cli.md §5.28) |
| `skills-unpinned` | info | `skills.lock.json` | state `unpinned`. `skills are not pinned; run brain upgrade to pin them` |
| `skills-update-available` | info | `skills.lock.json` | state `pinned` or `drift`, and the package snapshot is compatible with the running CLI and either has the pin's `name` and a higher version, or has another `name`. `<package name> <version> is available (pinned: <name> <version>); run brain upgrade` |
| `skill-duplicate` | error | the duplicate folder | §5.2. `<path> and <tree>/<N> both define the skill <N>, and neither is your version of the other: rename one, or remove it` |
| `own-skill` | warning | your version's folder | §13.3 (0.21.0) |
| `skill-competing` | warning | the reported path | §5.2. `global` kind: `<path> competes with the pinned skill <N>; remove it`. `plugin` kind: `the retired ultimate-brain plugin is enabled in <path>; disable it` |

`info` issues count as neither errors nor warnings, as cli.md §5.10 already says.

### 6.5 `brain status` (cli.md §5.2, CC-100)

It gains `data.skills`, defined in cli.md §5.28.

## 7. Missing or incompatible snapshot: stop before writes

The pin guard (cli.md §5.28) decides which commands stop and which messages they print. Summary:

| Situation | Who stops | Code | What the message tells the user |
|---|---|---|---|
| Package snapshot invalid or excludes the running CLI | `init`, `upgrade`, and `link` on an `unpinned` brain | `SKILLS_SNAPSHOT_INVALID` | reinstall the CLI |
| Lock `invalid` | every guarded command | `SKILLS_PIN_INVALID` | run `brain upgrade` (it replaces the lock) |
| Lock `incompatible`, CLI newer than the range | every guarded command | `SKILLS_INCOMPATIBLE` | run `brain upgrade`, or keep these skills with the CLI that pinned them |
| Lock `incompatible`, CLI older than the range | every guarded command | `SKILLS_INCOMPATIBLE` | install the CLI that pinned them |
| State `missing` | every guarded command | `SKILLS_SNAPSHOT_MISSING` | run `brain upgrade` (it rewrites the pinned files) |
| A file `link` copies is missing or drifted | `link` | `SKILLS_SNAPSHOT_MISSING` | as above |
| Same name, lower version, during `upgrade` | `upgrade` | `SKILLS_DOWNGRADE` | install the CLI that pinned them, or roll back (§8) |

A skill that gets one of these codes stops the operation and passes the message to the user. It never falls back to another skill copy, another tracker or a guess (0059).

## 8. Rollback (CC-100)

**From 0.26.0 to 0.25.0 there is one step,** `brain upgrade --back` (§8.4), and this list isn't used. It stays for a version older than 0.25.0, and for two versions with the same settings and Notion space.

**After an upgrade the user wants to undo:**

**Before step 1,** only when `<previous_cli>` is older than 0.20.0 and this computer runs the schedule: `brain schedule remove --here` with the newer CLI, while its skills are still pinned (the command is guarded), since the older one has no `brain run-due` and neither lists nor removes the one entry that calls it (cli.md §5.21.1); after the last step, `brain schedule install` with the older CLI installs its own entries from `settings.schedule`.

**Before step 1,** only when `<previous_cli>` is older than 0.24.0: remove the settings it can't read (§8.1) and, in a brain that uses Spanish, follow the order of §8.3.

1. In the brain: `git revert <upgrade commit>`. This restores the old lock and the old skill files in one commit. **It stops with a conflict on `log/<YYYY-MM>.md`** when anything was logged since the upgrade in the same month, since both add lines at the end of that file. The log is kept: `git checkout --ours -- log`, `git add log`, `git revert --continue`. Another file in conflict is one the user changed since: they choose.
2. `npm install -g sentina-pcs@<previous_cli>` (the `previous_cli` the upgrade reported; also the old lock's `installed_by` when there was a lock). After a first pin the revert removes the lock, and the brain is `unpinned` again, as before the upgrade. When `previous_cli` is `null` the upgrade can't name the version: reinstall the one you ran before (`npm ls -g` shows it before you install the new one). A version before 0.25.0 is in the old package, so there the lines are `npm uninstall -g sentina-pcs` and, for example, `npm install -g ultimate-brain@0.24.0` ([product-name.md](product-name.md) §5).
3. Only when `<previous_cli>` is older than 0.20.0: delete the brain's secret scan hook, `.git/hooks/pre-commit`, which that version can't run and which would stop every commit (cli.md §5.45.3). The next `brain upgrade` to 0.20.0 or later installs it again.
3. `brain lint` exits 0. Info issues such as `skills-update-available` don't count.

Two consequences follow:
- The order of steps 1 and 2 doesn't matter: `git revert` is not a brain command, so the guard doesn't apply to it.
- **Your own version of a skill stays on disk and in use** (0.21.0, §13). A CLI older than 0.21.0 doesn't know it: its lint reports `product-file`, and its `brain upgrade` would overwrite your version, so don't run that there (§13.9).
- A later `brain upgrade` with the newer CLI re-applies the upgrade. `SKILLS_DOWNGRADE` only stops an older CLI from silently lowering a pin.

**A failed upgrade** restores every file it replaced (cli.md §3.6), lock included, so the last working pin stays.

CC-100 adds these three steps to docs/releasing.md and to the brain's AGENTS.md block.

### 8.1 Settings an earlier version can't read (CC-663, #787, CC-687)

Every `brain.json` schema has `additionalProperties: false`, so a CLI refuses a file with a key that a later version added:

| Added in | Key | Written by |
|---|---|---|
| 0.22.0 | `notion.token`, the name of the Notion token in each computer's secure store | `brain notion token set` (cli.md §5.57) |
| 0.22.0 | `notion.properties`, the binding of the space's properties | brain-connect-notion (cli.md §5.56.5) |
| 0.23.0 | `notion.tasks.properties.agent`, the Tasks database's Agent select, also when it is `""` | brain-connect-notion (setup.md §6.2.5) |
| 0.23.0 | `settings.schedule.catch_up.model`, `settings.schedule.weekly_review.model` | `brain schedule install --job-model` (cli.md §5.21.13) |
| 0.23.0 | `settings.unattended.max_usd` | `brain schedule install catch-up --max-budget-usd` (cli.md §5.21.13) |
| 0.24.0 | `settings.language`, the language you are spoken to in | brain-setup or a session, `brain config set` (cli.md §5.3) |
| 0.24.0 | `notion.language`, the language the Notion space was made in | brain-connect-notion, before the database ids (language.md §1) |
| 0.24.0 | `notion.shared`, whether anyone else can edit the Notion space | brain-connect-notion or a session, `brain config set` (weekly-review.md §15.4) |

In a CLI older than the key's version, `brain lint` reports `brain-config`, and a command that validates the file (`status`, `sync …`; cli.md §4) stops with `BRAIN_CONFIG_INVALID`. Its `config unset` validates its result (`INPUT_INVALID`), so it can't remove one key while another stands, and a CLI before 0.22.0 has no command that deletes the token from the secure store.

**An older CLI stays strict.** No release loosens an earlier version's validation, and no earlier version is patched to accept keys a later one added. Going back is made safe by removing those keys with the newer CLI first. A release that adds a key to `brain.json` adds it to this table, to the recovery below and to the two guides that repeat it (docs/setup.md, docs/releasing.md). **A key added since 0.25.0** is declared for the step of §8.4 instead, which takes it out by itself: from 0.26.0, going back to any earlier version starts with that step.

**The recovery,** with the CLI that wrote the keys or a later one whose version the brain's pin admits (the commands are guarded, §4), before step 1 of §8:

1. **Going back before 0.24.0:** once, in the brain, `brain config unset notion.shared`, `brain config unset settings.language` and `brain config unset notion.language`; then `brain upgrade` with the same CLI, on each computer. An earlier version applies every ticked fact, in a space others can edit too. §8.3 has the reason for the order, and why a connected Spanish space can't go back.
2. **Going back before 0.23.0, also, once, in the brain:** `brain config unset notion.tasks.properties.agent`, `brain config unset settings.schedule.catch_up.model`, `brain config unset settings.schedule.weekly_review.model` and `brain config unset settings.unattended.max_usd` (cli.md §5.3).
3. **Going back before 0.22.0, also:**
   - on each computer that saved a Notion token, `brain notion token remove` (cli.md §5.57.3), in that computer's own terminal or through the agent (it reads no value and asks nothing). It deletes this computer's item from the secure store, the item being checked included, and removes `notion.token` and the refusal record. On a computer whose `brain.json` no longer has the key, it still deletes this computer's item, so a second computer is cleaned after the first one's change has been pulled. No token is moved out of the store, copied or shown;
   - once, in the brain, `brain config unset notion.properties`.
4. **Commit and push** the changes as one ordinary commit (the agent's "save my changes"). The history is never rewritten: a removed value stays in the brain's history and its backup.
5. **Check:** `brain config get notion` holds no `language` and no `shared`, before 0.23.0 no `tasks.properties.agent`, and before 0.22.0 neither `token` nor `properties`. The file then passes the earlier version's schema.

Each `unset` and `remove` is idempotent and a no-op for a key that is absent (`removed: false`, `previous: null`, `brain.json` unchanged), so the same steps hold for any of the keys, alone or together. They change only those keys: every other key of `brain.json` keeps its value, and other secrets (the scheduled runs' sign-in, `settings.schedule.token`, cli.md §5.21.8) and their names stay. Without a slot's `model` the job runs with `settings.schedule.model`, and without the ceiling a catch-up has none, as in 0.22.0.

**Already gone back** (the earlier CLI says `BRAIN_CONFIG_INVALID` or `brain-config`): install the CLI that wrote the keys again. If the upgrade was already reverted (step 1 of §8), the guard asks for `brain upgrade` (`SKILLS_INCOMPATIBLE`, CLI newer than the range); run it. Then the recovery above, then §8 again, from the newest upgrade commit. Editing `brain.json` by hand isn't the supported path: it leaves a token in the secure store, where no command of a version before 0.22.0 deletes it.

**Coming forward again,** `brain upgrade`; the workspace's owner runs `brain notion token set` on each computer that should use the token (cli.md §5.57.2), "check my Notion space" (brain-connect-notion) saves the binding again, brain-connect-notion maps the Agent select, and "schedule my brain" (brain-catch-up) sets a job's model and the ceiling. For Spanish, `brain config set settings.language '"es"'`. Whether others can edit your space is asked again when a ticked fact waits for the answer.

**Its tests** (`tests/rollback-before-0-22-0.test.ts`) keep the published 0.21.0 and 0.22.0 `brain.schema.json` byte for byte, from their tags. They compare today's schema with both, and fail when a key either one refuses isn't in this section and the two guides. They prove on synthetic brains, for each key, that the recovered `brain.json` passes the earlier schema, keeps every other value, and that no secret is in a file or an output. The end-to-end scenario `r-rollback-notion-settings` (since 0.23.0) runs the recovery on the reference brain with the candidate. A run of the token's step against the real Keychain and Credential Manager is native coverage, recorded with the release's native run, not here.

### 8.2 Facts a version before 0.23.0 can't read (CC-678)

0.23.0 added `expires` to a fact's timeline entry and to the proposal that carries it (schema §5, §11). Nothing is converted: a brain without the key is valid as it is, and `brain upgrade` writes none. A CLI before 0.23.0 still reads such a note and applies changes to it (checked with 0.22.0), but its `brain lint` reports a `schema` error on it (`must NOT have additional properties`), and its `note new` and `proposal new` refuse an input with the key (`INPUT_INVALID`). The way out is to upgrade again. To stay on the older version, take out the `expires` line of each file its lint names, in one ordinary commit, after the user's yes: the value, its source and its dates stay, and only the weekly notice is lost. No older version is patched (§8.1).

### 8.3 Spanish, and a version before 0.24.0 (CC-688)

0.24.0 added `settings.language` and `notion.language` ([language.md](language.md) §1). An English brain has neither key, and its recovery steps do nothing. Its third key, `notion.shared`, has nothing to do with the language and is removed as §8.1 says, at any point before step 4.

**The order matters for a brain that speaks Spanish,** all with the newer CLI, before step 1 of §8:

1. `brain config unset settings.language`. It removes the key and the line for the agent in `AGENTS.md` in one step.
2. `brain config unset notion.language`. It is refused for a connected Spanish space, which has its own rule below.
3. `brain upgrade`. It puts the English commit hook back in this clone (cli.md §5.45.3) and takes the line for the agent out of each linked repository. Git doesn't carry the hook, so run it on each computer that uses the brain, once the change has reached it. When it answers `BRAIN_DIRTY`, commit the change first and run it again.
4. Commit and push, as in §8.1. Only then go back.

**If step 3 was skipped,** the older version takes the Spanish hook for one the user changed and leaves it there. It still works. To get the older version's own: delete `.git/hooks/pre-commit`, then run that version's `brain upgrade`.

**A Spanish space stays on 0.24.0 or later.** A version before it knows only the English names, and nothing translates a space that exists. So `config unset notion.language` refuses with `INPUT_INVALID` while an id is in `notion.databases`. Checked with 0.23.0's code:

| Under 0.23.0 | What happens |
|---|---|
| The key is still there | `brain status` and every command that validates `brain.json` stop with `BRAIN_CONFIG_INVALID`; `brain lint` reports `brain-config` |
| The key was taken out by hand, or by 0.23.0's own `config unset`, which has no such refusal | the brain opens, and Notion goes quiet, as the next rows say |
| Reading with the brain's token | it stops, loudly: `NOTION_READ_INCOMPLETE`, `its data source has no Brain ID` |
| Reading through the agent | **it says nothing is wrong:** a row marked Listo isn't seen as Ready, so it is never taken in, and an edit to a published row is never compared. A row made in Notion is listed as a conflict, `Name is required` |
| Writing to Notion | it sends the English property names, which the space doesn't have |
| Notes, questions, captures and the drop folder | they work: they don't use the space's names |

Nothing in the notes is lost or changed by this, but the brain and the space drift apart with no warning. So don't take the key out by hand.

**The one way back with a Spanish space is without Notion.** With the newer CLI, in this order: `brain config set notion.databases '{}'`, `brain config set notion.tasks.database '""'`, `brain config unset notion.language`; then steps 1, 3 and 4 and §8.1's `notion.shared`, everything in one commit of its own. The older version then works as a brain with no Notion: it reads nothing from the space and writes nothing to it, and the pages stay as they are. To connect the space again: install 0.24.0 or later, `git revert` that commit, `brain upgrade`.

**Its test** (`tests/language-settings.test.ts`) keeps 0.23.0's `brain.schema.json` byte for byte. On synthetic brains it runs the steps above and the way back without Notion, and proves what each leaves. It also reads the same rows from an English and a Spanish space with no key, which is how an older version reads them.

### 8.4 One step back from 0.26.0 to 0.25.0 (CC-772, CC-801, #787, #650)

"Take my brain back to 0.25.0" keeps everything added since. **Before it, the agent asks the user to catch up on each of their computers:** what one computer hasn't sent yet, and its own record of what it wrote to Notion, can't be seen from another.

It has two parts, in this order, both with 0.26.0 installed:

1. **Notion, by the agent** (brain-connect-notion): the **Back to 0.25.0** line of each step of migration 0036, from the last step to the first, each with the user's yes and recorded (cli.md §5.53), then the outcome `undone` with the steps that stay.
2. **The brain, by the program:** `brain upgrade --back` (cli.md §5.15.2), one commit. It refuses, and names what is left, while part 1 isn't done.

Then 0.25.0 is installed, and its own `brain upgrade` and `brain index` put back the projects' folders, the schedule's text and the generated lists. A folder linked with `brain link` alone needs that command again. On each other computer with the brain, `git pull --ff-only` in its folder comes first, once the first has finished and its commit is in the private copy: 0.25.0 refuses a brain that is still on 0.26.0 (cli/upgrade.md §5.15).

**It names first what 0.25.0 would do badly** (cli.md §5.15.2), in the dry run, in the refusal and at the end, so the user can settle it while 0.26.0 is there:
- **It stops for a key fact's deletion** that waits for an answer, or that has a yes not yet applied. 0.25.0 refuses that yes and leaves the fact.
- **It names each edit of theirs that came in from Notion and is still in,** with its undo (`edits_in`). One that the brain has replaced since isn't in any more.
- **It names each link held for a page the brain doesn't have,** in a field that also links a note with no page (`held_links`): once 0.25.0 makes that page it sends the field whole, without the held link.
- **It names each Document or report whose page Notion may have made** with no answer (`unsure_pages`), and each weekly review 0.25.0 can write whole (`weekly_rows`).
- **It names each Factory whose Overview may hold lines the user typed,** so they look and copy theirs out first (`overviews`).

**It shows, renames and moves, and deletes nothing of the user's.** 0.26.0 deletes no field. A field that someone deleted comes back only by hand in Notion, and the agent says so. Notes, the log, tasks, values and the user's own skills stay as they are at that moment, not as they were before the upgrade.

**Why it isn't a revert** of the upgrade's commit: that stops on the log (§8 step 1), and would leave what later commands wrote with 0.26.0's formats. The step reads from Git's history the product's files as 0.25.0 left them, and writes those alone.

**What a later change declares.** A row that gives 0.25.0 something to undo adds its declaration in its own PR; nobody rewrites the step. Tests fail on the first, second and fourth when one is missing (`tests/step-back.test.ts`).

| The change | What declares it | What the step does |
|---|---|---|
| Any rule of `brain.schema.json` that isn't 0.25.0's: a key, a value, a name's pattern, a limit, a type | an entry of `ADDED_SINCE_0_25_0` (`src/lib/added-settings.ts`), a row in the table below, and in the test the rule as it reads today with an example, which must go and come back | takes it out, keeps its value in `_back/settings.json`; the next `brain upgrade` puts it back |
| Another stored file that 0.25.0 also reads (a note, a proposal, a workflow, a weekly state, the lock) | 0.26.0 adds to it nothing that 0.25.0 refuses. When its schema's rules change all the same, a row below says what 0.25.0 does with the new form, and the test holds the schema's hash, so the next change is asked about too | what the row says |
| Something 0.25.0 accepts and reads wrongly | a row below, its code in `src/lib/step-back.ts` and its test | what the row says |
| A step of migration 0036 | its line `**Back to 0.25.0:**`, starting with **undone**, **stays** with why 0.25.0 works with it, or **instead** with what is done | names the migration as waiting until its record is `undone` |
| A file only 0.26.0 reads | a row below that says it stays | nothing |
| A skill, its name, the rules block, the two sub-agents, the write path's file | nothing: the lock and Git's history hold them | puts 0.25.0's back. What a person wrote under the name of a skill that 0.26.0 retired stops it first |
| A linked folder, the schedule | nothing, while 0.25.0's own `brain upgrade` or `brain link` writes it whole. Otherwise, a row below | nothing; `next` names the commands |
| The commit hook's text | a row below: 0.25.0 would take a text it doesn't know for one the user changed | what the row says |

**How a setting is written in `ADDED_SINCE_0_25_0`:** `{ "path", "also" }`.
- `path` is `settings.notion_edits` for a key; `settings.switches.notion-edits` for a name 0.25.0's pattern refuses; `databases[].fields` for a key of each entry of a list, whose entries are told apart by `name`; `settings.mode=new` for a value 0.25.0 doesn't know, of a key it does. For a limit or a type that got wider it is the key: 0.25.0 then uses its default.
- `also` changes neighbours, only where the key was there: a value sets one, `null` takes it out. It is for a neighbour the schema ties to the key, or when 0.25.0 would otherwise do more than the user allowed.
- **A setting and its neighbours go back together** or not at all.

**A worked example.** CC-614 saves the fields it may read as `databases[].fields`. Without that key 0.25.0 would answer from the row's name alone. So the entry is `{ path: "databases[].fields", also: { state: "known", map: null, never: null, check: null } }`: the table goes back as known and not read, with no mapping, since 0.25.0 refuses one on a table that isn't connected. The next upgrade restores all of it in one go.

**Declared so far:**

| Row | What 0.26.0 left | Going back |
|---|---|---|
| CC-614 | `databases[].fields`, the fields a table of yours is read for when you ask (capture-and-review §14.11). 0.25.0 refuses the key | taken out, and the table goes back as `known` and not read, with no mapping. Its switch stays on, which 0.25.0's `lint` names and which reads nothing. The next upgrade restores the fields, the mapping and the state together |
| CC-764 | `@lines` in an area's or a project's `notion_published`. 0.25.0 keeps it and never updates it, so a later 0.26.0 would take the brain's lines for the user's | taken out of every note. A page where the user kept lines of their own is named: 0.25.0 writes a brief whole |
| CC-765 | a waiting proposal that a key fact you deleted in Notion be removed from the brain (`after` is `null`), or one with a yes that wasn't applied. 0.25.0 refuses that yes (`INVALID_RESULT`) and leaves the note as it was. In Key Facts, 0.26.0 holds a line it can't read as a fact, and 0.25.0 drops it at the next change of a fact | waited for: it is answered, or applied, first, with 0.26.0. "Put it back in Notion" ends the wait only after a catch-up. The agent tells the user to copy such a line out of Key Facts first, since only the page shows it |
| CC-808 | a waiting question about a value both sides changed: an ordinary `notion_correction` with the brain's value as `before`. 0.25.0 doesn't ask it: at its first pull that reads the row, the brain's value isn't what was last published, so it closes the question (`withdrawn`, `BRAIN_CHANGED`) and reports the conflict `BOTH_CHANGED`, as it does for any value both sides changed. If the user answers before that pull, it applies the answer. **A waiting question about an emptied Name, Summary or Why** (`after: null`): 0.25.0 asks it as any correction, a no puts the value back, and a yes fails (`INVALID_RESULT`) and changes nothing. No setting, key or file. A `plan.json` with `both`, outside the brain, is one 0.25.0 refuses | nothing. **What is lost with it:** in 0.25.0 a yes that comes after the brain changed the value closes the question again, and what the user typed is kept by the conflict, as always in 0.25.0, until they settle it. The next pull starts from a new plan |
| CC-766 | nothing in a note that 0.25.0 lacks: the records of a new Document or report are 0.25.0's own. In `_runs/notion-writes.jsonl`, a `sending` with `with_body` for a Document, `database_id` on a `found`, `page_id` on an `unknown` answered `503`, `marks_differ` on a `settled`, and the line `not-made`, which 0.25.0 passes over. 0.25.0 settles such a create, when its end is still unknown, as `no-body` and records nothing. Its next pull links a Document's page by its Brain ID; a report's page is found by no pull, and 0.25.0's agent would make it again (both seen with the published 0.25.0) | for each Document or report with no `notion` whose last create in the write record names a `page_id` and isn't `refused`, the note's `notion` is written from that `page_id`, with no `notion_published`: a link with no baseline, so 0.25.0 renders an `update` and never a `create`. Settling it first isn't enough: a page whose text wasn't found whole ends `differs` or `no-body`, which closes the write and leaves a report unlinked. A create whose end isn't known and that names no page is settled by a catch-up first, with 0.26.0; the step names it while it isn't (`unsure_pages`), and doesn't stop for it. The write record is this computer's, so a page made from another one isn't seen. The file itself needs nothing: 0.25.0 reads every line of it |
| CC-769 | `@lines` in a weekly review's `notion_published`, and `@carried`, the items whose text of yours came along from an earlier week. 0.25.0 keeps `@carried` and never reads it. It writes a week's row whole when the week is run again, when its open items move to the next week, or at its first publish when the row still waited for a text. Only the tick and the note of an item that stays in the row are kept. **An item that moves or leaves goes from the page with its tick and its note,** every line you typed on the page goes, and nothing of it reaches the next week's row | `@lines` is taken out. `@carried` stays, so a later 0.26.0 brings no line a second time, and is written empty where there was none, so it still brings along what waited to move. **Each week whose row 0.25.0 can write is named** (`weekly_rows`, cli.md §5.15.2), whether or not something was typed there, since only the page shows it, also when the step stops for something that waits. Before the install line the skill reads each page and shows everything of the user's on it, ticks not yet sent and notes included, to copy first |
| CC-772 | `migration-record.schema.json`: the input takes `stays`. The file's own form is 0.25.0's | nothing |
| CC-773, CC-774 | `notion.tasks.properties.agent` with the new name, and migration 0036 | waited for: the name is set back with the field's, and the record is `undone` |
| CC-775 | nothing in the brain's files. In Notion, the steps H1 to H5 of 0036: the page New Home, and its place in the menu | their lines: New Home stays, out of the menu, so the earlier Home, which was never hidden or changed, is the only one the menu leads to. A Home button the user pointed at New Home goes on opening it: no program can read or change one. Forward again, H1 finds the page by its id in the earlier record, asks nothing and shows it in the menu again |
| CC-776 | the steps F1 and E1 to E4 of 0036. The brain still reads Accepted, as 0.25.0 does | their lines: the buttons, Accept, the skill pages and the texts as they were; what was settled stays |
| CC-777 | nothing in the brain's files that 0.25.0 refuses: no setting, no field of a note, and the `apps` line of the log is 0.25.0's own. In Notion, the steps G1 and G2 of 0036: the page Guide for any AI, and the lines on Guide. Outside both, the text the user pasted in the Claude or ChatGPT app, which sends it to that page | their lines: Guide for any AI stays, with one text that tells an app to do nothing there. One the user changed stays as they left it, so an app may still follow it, and the agent says so. Coming forward fills it again, also when G1 is in `stays`; Guide loses the product's lines on 0.26.0. **No program reaches the pasted text:** the user is told to take it out, and 0.25.0 gives its own |
| CC-803 | nothing in the brain that 0.25.0 refuses: the token, its name and the log line are 0.25.0's own. `assistant.schema.json` and `weekly.schema.json`: `not_read` takes `some_databases` in the weekly snapshot, outside the brain, and in the plan made from it. 0.25.0 would refuse that snapshot, but its own review writes the file again before it reads it. "Later" is a `setup` line with `result=failed reason=later`, which 0.25.0 reads as not answered, so it may ask once after a yes to the schedule | the line stays, and the token stays in use; nothing for the snapshot |
| CC-778 | `_assistant/places.json`, what the user said to leave without a place, and the lines `place` and `places` of the log | all stay. 0.25.0 never reads the file: its weekly review and "place them" name those rows again, and a later 0.26.0 still knows the answers. The Areas written are ordinary Areas |
| CC-812 | nothing: no setting, field or file is added. A map that stopped halfway is finished in 0.25.0 behind a pull, as before | nothing |
| CC-805 | nothing in the brain that 0.25.0 refuses. In `_runs/`, on this computer, `notion` `no-token` on a run and `not-set` for the place Notion: 0.25.0 reads both files and keeps them, and shows neither. `assistant.schema.json`: the weekly snapshot, outside the brain, takes `why` `no-token`. 0.25.0 would refuse that snapshot, but its own review writes the file again before it reads it | nothing |
| CC-767 | `_assistant/taken-in.json`: which rows of a Notion filled before the brain came in, which stay in Notion and which wait, with each joined note's earlier `lifecycle`. The lines `taken-in`, `taken-in-undo` and `taken-in-again` of the log. Planning may be on because a goal came in. A relation in a note's `notion_published` may be `null`: held, since in Notion it points at a row that isn't in the brain. A note joined with a row may have `notion`, no `notion_fields` and no `Name` in `notion_published`. 0.25.0 knows neither: its next publish would send the relation without the link, and the whole joined note over its row | **Code, `src/lib/step-back.ts`.** Each held relation gets as its baseline what the brain itself would send, and so does every property of a joined note (area, goal, project, person, org or domain). So after the step no relation is `null`, and 0.25.0's `sync render --changed` sends none of those properties while the brain's value stays as it is, whether the plan has the row or not. With the row, 0.25.0 asks. A change to that same relation made in the brain with 0.25.0 is sent, whole, as 0.25.0 always does. So is a link the brain already had to a note with no page, once 0.25.0 makes that page: no baseline 0.25.0 understands prevents it, so the step names them first (`held_links`). The file and the log lines stay, and nothing in them is refused; `_assistant/taken-in-unfinished.json` is finished first, as by any command. **0.25.0 never reads the file,** so its next sync takes in each row that waits or that the user left in Notion or undid: the agent says so before going back. A later 0.26.0 still knows the rest, and holds the links again when it next reads the row |
| CC-768, CC-810 | `settings.notion_edits`, the user's answer, or the `true` a new brain starts with. 0.25.0 refuses the key. In `_assistant/taken-in.json`, `queued`, `edits_from` and entries with `edits`, `lifecycle` and `back`, and the log lines `edits-in` and `edits-undo`. Proposals of what came in, `applied` with `decided_by: notion`, which 0.25.0's schema has | the setting is taken out, and put back with the user's answer. `queued` and `edits_from` leave the file, so after the next upgrade the first plan asks about everything again. The file and the lines stay, and 0.25.0 never reads them. **Edits taken in stay.** Before part 2, while 0.26.0 is there to undo them, the step lists those still in, each with its undo (`edits_in`), and the agent asks which to undo. **What is queued** is a waiting `notion_correction`, which 0.25.0 asks about |
| CC-800 | `autoMemoryEnabled` in the brain's `.claude/settings.json`, and the answer on a log line | both stay: 0.25.0 leaves the key as it finds it |
| CC-779 | The folder `_tasks/`: the record of the tasks given to an AI with no Factory, in the form of `_workflows/` with a `destination` 0.25.0 doesn't know (connected-workflows.md §8.5) (all else new in `workflow.schema.json` is in a snapshot, an input that isn't stored). In `_workflows/`, nothing in form: an item is never `done` without `accepted`, which 0.25.0 accepts too, and `back_to_review` is only in a reply. A Factory's `review` items are 0.25.0's own | `_tasks/` stays: 0.25.0 never reads the folder, and its lint names nothing in it. **What it means there:** 0.25.0 lists a task in Doing for you to go on with, doesn't know who had it, doesn't list one in To review, and marks its own work Done again. A later 0.26.0 reads the records and takes each status from Notion |
| CC-780 | `_assistant/processes/`, the processes you approved, and the log lines `process-approved` and `process-withdrawn`. Nothing in `_workflows/` or `_tasks/`: an item started by a process has an ordinary `approved_at` and a progress line | all stay. 0.25.0 never reads the folder, so it agrees the plan of every task, also of one that names a process. A later 0.26.0 compares each page with its copy again |
| CC-781 | nothing in form (`workflow.schema.json` changes only in a snapshot, an input that isn't stored): a moved workflow is an ordinary one on a Factory, in `_workflows/` with its ids, and the entry, the row, the relation on its tasks and `modules.factories` are 0.25.0's own. In Notion, the step C2 of 0036 hides the eight settings on Areas and Projects, and no value of them was changed | all stays, and C2's line shows the eight settings again. A `review` that the move set on To review goes back with A5's line of 0036. **What it means there:** moved work goes on in its Factory in 0.25.0, which can't move it back, and the page of its Project or Area has no Workflow toggle. Work that wasn't moved goes on where it was: 0.25.0 writes its tasks again, and reads its level from the page, as before. What an AI brought back to its record is in it. The old page may still say Connected for work that moved: 0.25.0 doesn't read a Project or an Area with no work tied to it, unless you connect another folder there |
| CC-786 | nothing in the brain's files that 0.25.0 refuses: twelve skills, whose names the lock holds. In Notion, the pages Test my plan, Questions for someone and Research of Skills, made in step E1 of 0036 | the 19 skills are back from the lock and Git's history, `brain-tasks` goes, and 0.25.0's own `brain upgrade` does the same in each linked folder. The schedule's entry names no skill, so it isn't touched. The three pages that step E1 made go to Notion's trash, each only when it still has the text it was made with; one you changed since stays, and the agent names it. 0.25.0 reads none of them. **A skill or a Factory of yours that you changed to say `brain-tasks`** keeps that text: no program looks for it on the way back, and the agent says so |
| CC-788 | nothing that 0.25.0 refuses. `note.schema.json` no longer takes the type `concept`, and `brain.json` no longer takes `capture_inbox` under `notion.databases`: 0.25.0 still does, and no file of 0.26.0 holds them. The files in `packs/` and the extension's earlier captures stay where they are | all stay. 0.25.0 brings back its own pack and extension commands |
| CC-809 | `@asked_text`, `@text_seen`, `@text_waits` and `@text_kept` in a Document's `notion_published`, all strings with no text, and the log lines `text-added` and `text-left`. Text the user took in is an ordinary body, or a source of `kind: note` | all stay: 0.25.0 keeps the keys and never reads them, so it asks nothing. It replaces a page without looking for the user's lines, as it always did |
| CC-818 | nothing that 0.25.0 refuses. The record of an Overview (`factories[].overview`) has 0.25.0's own form, also when the program wrote the page (`factory overview --publish`). What it knows of the page's blocks is in `_runs/notion-text/`, on this computer. An undone fact's new timeline entry is a copy of an earlier one, with its `source` and `passage` | all stay. 0.25.0 reads the record, and its agent writes the next Overview over the same toggle. It hides an undone value whose source is excluded, as any other of that source. An Overview cut halfway has no record, so 0.25.0 writes it again |
| CC-819 | in a Factory's `published`, `@lines` and `@content`: hashes of the lines in the Overview, with a `+` on each one that isn't known as the program's. In the page's record in `_runs/notion-text/`, on this computer, `kept_earlier`: older lines were kept and no reply has said so yet. 0.25.0 doesn't read that folder. 0.25.0 takes any key there, keeps both and sends neither to Notion | both stay. **0.25.0's agent replaces everything inside the toggle,** so what a person typed there goes to Notion's trash at its next Overview, as before 0.26.0. The step names those Factories first (`overviews`). After coming forward, `@content` is no longer the recorded overview's, so the hashes don't count: 0.25.0's text is replaced only when the toggle holds exactly it, and otherwise every line stays |
| CC-798 | nothing in form: the line that closes "Your structure" and the steps of two skills. `brain query --place` writes nothing | the skills go back with the lock, and 0.25.0's `brain index` writes its own closing line again |
| CC-787 | nothing that 0.25.0 refuses: a shorter rules block, a new `.agents/write-path.md`, and notes of what the user said that start as `reviewed`, a value 0.25.0 has | the notes stay as they are. 0.25.0's own `brain upgrade` writes its block and its file again. "My rules" isn't touched |

**Coming forward again** is `brain upgrade` with 0.26.0: it installs the files, puts the kept settings back and deletes `_back/settings.json`. **Nothing is dropped in silence** (warning `SETTINGS_NOT_PUT_BACK`): a setting that can't go back, since its table is gone or the schema refuses it, stays in the file and is named at each upgrade; one you changed meanwhile keeps your newer value, and is named once. Then migration 0036 again: what stayed counts as done, and the tasks that moved to Doing go back to To review, only those still in Doing.

**A step cut short.** Part 1 is a migration's record: its first new step is **Go back to 0.25.0**, so a later session knows which way it was going and goes on from the step it reached (cli.md §5.53). Part 2 is one journaled commit (cli.md §3.6): nothing of it is kept, or `brain recover` takes back what was written, and it is run again. Run once more after it ended, it changes nothing and gives the last steps again, unless 0.26.0 left something since, here or on another computer: that waits or is taken out as the first time.

**A space with no record of 0036,** made or connected with 0.26.0, goes back too: the agent runs the same lines on what the space holds, records what it does, and sets the template version to `0035`.

**Not possible:** a brain made on 0.26.0 was never on 0.25.0, so there is nothing to go back to (it waits for the author's yes, as leaving the old tabs merged does). A brain without Git, or whose lock can't be read, neither. A version before 0.25.0 is two trips: this step, then §8 with 0.25.0.

**The step leaves the program** with CC-795, which deletes what 0.26.0 hid: after it there is no way back.

**Its tests** (`tests/step-back.test.ts`) keep the published 0.25.0 `brain.schema.json` byte for byte, and hashes of the rules of its other schemas of stored files. They compare every rule, whatever its keyword, and leave out only descriptions. On synthetic brains they go forward, use the brain, go back, use it and go forward again. 
- **With the published 0.25.0** (CC-801), taken from its tag: a test that needs it fails without the tag and never skips, and CI fetches it. `tests/step-back-trip-*.test.ts` go forward, use the brain, go back, use it and go forward again on `tests/edits-world.ts`, in both languages, with a linked folder: no note, text or value changes, 0.25.0 finds no error, and it would send nothing that 0.26.0 wouldn't. `tests/step-back-faults.test.ts` plants a fault in each of three places.
- **Cut** (`tests/step-back-cut-*.test.ts`): the step, and the upgrade that comes forward again, are killed at writes spread from the first to the last, recovered and run again. The files are then those of a run that wasn't cut.
- **With the packed files:** `scripts/package-step-back.mjs`, part of `npm run test:package`, takes 0.25.0 from npm. It checks that each page 0.25.0 writes whole was named before.
- **The run on the test space** isn't a test of the repo: it is CC-801's live part.

## 9. Transition: today's delivery keeps working

| Phase | Package snapshot | Brain |
|---|---|---|
| Before 0.9.0 | `.agents/skills/` with no manifest | no lock |
| **A** (CC-100, 0.9.0) | `.agents/skills/` + a generated `snapshot.json` (below) | `unpinned` until its first `brain upgrade`, then pinned to `ultimate-brain <version>` |
| **B** (CC-105) | the fork's released snapshot, copied verbatim (its `snapshot.json`, `LICENSE` and `NOTICE.md` included) | the next `brain upgrade` switches the pin to `ultimate-brain-skills <version>` (§6.3 rule 5) |
| **From CC-642** (0.23.0) | built from the product's `brain/`, with a standalone public copy (§9.12, §10.6) | the next `brain upgrade` keeps the pin's name and uses the new release's manifest and integrity |

**The phase A manifest:**
- `name`: `ultimate-brain`;
- `version`: the package version;
- `cli`: `>=<package version> <<major>.<minor + 1>.0` (for `0.9.0-rc.1`, `>=0.9.0-rc.1 <0.10.0`);
- `source`: `{ "repository": "https://www.npmjs.com/package/ultimate-brain" }`, with no `commit`, so the build depends on nothing but the files;
- `upstream`: `null`;
- `targets`: `["brain", "linked_repo"]` for `brain-query` (the skill §5.12 writes today) and `["brain"]` for every other skill. The list lives in `scripts/build-skills.ts`.

**Phase A rules:**
- `skills/` stays the one editable source. `scripts/build-skills.ts` mirrors it to `.agents/skills/` as today, except that entries whose name starts with `.` (such as `.DS_Store`) are neither copied nor listed, and a symbolic link in `skills/` is a validation error. The mirror's `README.md` stays and is ignored.
- **`snapshot.json` is generated, not committed.** `npm run build` (so also `prepack`) and `npm test` (its `pretest` step) write it to `.agents/skills/snapshot.json`, from the mirror and `package.json`'s version (`node --experimental-strip-types scripts/build-skills.ts --snapshot`). It is listed in `.gitignore`, and `build-skills.ts --check` ignores it. A source checkout that has run neither has no package snapshot: its CLI treats it as invalid (`manifest-missing`). Tests that need a package snapshot build one in a temporary folder with the same generator; `npm test` writes the checkout's for scripts that run the source CLI against the checkout (`scripts/score-ingest.mjs`).
- **An `unpinned` brain works as before,** except that from 0.26.0 one whose Git history says an earlier version than 0.25.0 is refused, and `brain upgrade` needs that history to say 0.25.0 or later ([cli.md](cli.md) §4): the guard lets every command through, lint compares against the package, and the only new output is the `skills-unpinned` info.
- **CLIs before 0.9.0** ignore `skills.lock.json`, which is not in a note folder. If one runs `brain upgrade` on a pinned brain, it rewrites the skill files without touching the lock. The next 0.9.0+ lint reports the result as `product-file` drift, and `brain upgrade` with 0.9.0+ repairs it.
- **No step needs both repositories upgraded at once.** Phase A ships without the fork. Phase B needs only a fork release whose range includes the CLI being released.

Phase B (CC-105, 0.9.2) is §9.1 to §9.11, accepted by §12.5. It keeps the package path `.agents/skills/`, the manifest format and the lock format: only the snapshot's origin changes, so `init`, `status`, `upgrade` and `lint` keep their rules (§9.6).

### 9.1 Where skills are written (CC-105)

- **The fork's `brain/<name>/`** is the one place operational skills are written, from the merge of CC-105's product PR on (0059, 0069). Every change reaches it through a fork PR (§9.5).
- **The product repo has no `skills/` folder.** CC-105 deletes it, with `skills/README.md`, `scripts/build-skills.ts` and every use of that script: `npm run skills`, the `pretest` and `build` steps, `scripts/task.mjs start`'s step, the daily integration check's step (§9.8), and `.githooks/pre-commit`'s `skills/` step, which §9.3 replaces. Its style rules (name = folder, only `name` and `description`, description length, references one level deep, no capitals for emphasis) are the fork's `skills` check (§10.3). `package.json` keeps no `skills` script. Tests of that script (`tests/skills.test.ts`, `tests/skills-phase-a.test.ts`) go with it; the new tests (§12.5 items 1 to 4) live in `tests/skills-vendor.test.ts`. "The skill checks" from then on are `vendor-skills.mjs --check` (in `pretest`) and the `tests/skills-*.test.ts` files; a test that needs a synthetic snapshot builds one with the fixtures' generator (`tests/skills-fixtures.ts`).
- **A product test fails when Git tracks anything under `skills`** at the repo root (`git ls-files -- skills` prints a line), with the message `skills are written in the fork ultimate-brain-skills (brain/<name>/), not here: spec/skills-delivery.md §9.1`.
- **`.agents/skills/` is the vendored snapshot:** one released fork snapshot, committed whole (its `snapshot.json`, `LICENSE` and `NOTICE.md` included), written only by `scripts/vendor-skills.mjs` (§9.2) and never edited (§9.3). `.agents/skills/snapshot.json` leaves `.gitignore`, which gains `.agents/skills.new/` and `.agents/skills.old/` (§9.2 step 7). The phase A `README.md` there goes: the folder holds exactly the release's entries.
- **`.gitattributes`** (created, since the repo has none) holds `.agents/skills/** -text`, so every checkout keeps the released bytes. No test checks the file: a checkout that rewrote line endings fails the offline check (§9.3) anyway.
- **The leak check** scans the vendored files like any other: `scripts/leak-check.mjs` already excludes only `tests/`, `sources/`, `node_modules/` and its allowlist, so it needs no change. `scripts/leak-allow.txt` gains an entry for a line of the vendored `LICENSE` or `NOTICE.md` only if a rule matches it: the upstream copyright line is required attribution (§10.1).
- **Product files that read skill text read `.agents/skills/<name>/…`:** the tests that tie skill text to CLI contracts (`tests/brain-sync-databases.test.ts`, `tests/notion-workflow-settings.test.ts`, `tests/init.test.ts` and any other reading `skills/`), `tests/helpers.ts` and `scripts/blind-brain.mjs`. The last two copy the vendored snapshot as it is, its manifest included, instead of writing a phase A manifest (the test package root of `tests/helpers.ts`; its `fixtureCopy` gives a brain's two trees only the skill folders, as `brain init` does). A contract test that fails against a newly vendored snapshot is a coordinated change: the fix is a fork PR or a product change, never an edit of `.agents/skills/`.
- **Text that says where skills are written**, changed by CC-105:
  - `AGENTS.md` (the product repo's): the Layout row for `skills/` becomes `.agents/skills/` | "Vendored snapshot of the ultimate-brain-skills fork; never edited here (skills-delivery §9)" | "the fork, through fork PRs (§9.5)"; Conventions gains "Skills are written in the fork's `brain/` and reach this repo as a released snapshot (spec/skills-delivery.md §9.5)."
  - `.claude/agents/pr-reviewer.md`: a PR that names a fork PR (§9.5 step 3) is reviewed with that fork PR's diff, and the verdict on the product PR covers both.
  - `templates/brain/AGENTS.md`: in the rules block, the product-owned files rule adds, after the skills the product ships, "written in the public sentina-pcs-skills repository and installed only by `brain upgrade`" (from 0.25.0, "written in its repository", since `brain/` is where they are written, §9.13; [0189](../decisions/0189-corrections-to-the-rules-block-join-0-25-0-and-the-smaller-block-waits-until-after-1-0-0.md) §2). Filing a finding stays as it is: skill findings are still `dogfood` issues in the product repo. Like any change to the rules block, each brain takes it at its next `brain upgrade` (cli.md §5.15 step 1), and `product-file` compares against the new text.
  - `docs/guide.md` stays a short pointer, now saying the guide is written in the fork's `brain/brain-howto/references/guide.md` and read here at `.agents/skills/brain-howto/references/guide.md`. After vendoring a release that changes it, the "How it works" page in Notion is updated from the vendored copy, as today from `skills/`.
  - **Every other live reference to `skills/`** becomes `.agents/skills/` where a file reads skill text, or the fork's `brain/` where it says where to write: `README.md`, `docs/` (except the dated records below), `notion/` (except `notion/migrations/`), `templates/`, `spec/`, `scripts/`, `tests/`, `.claude/` and `.github/`. Dated records keep their text: `decisions/`, `reviews/`, `synthesis/`, `eval/`, `notion/migrations/`, `build/`, `CHANGELOG.md`, `docs/acceptance-*.md`, `docs/skills-inventory.md` (the inventory of 2026-10), `docs/v2-ideas.md` (ideas, not instructions), and this file, which describes phase A as well as phase B. So `notion/brain-assistant.md` is live: its guide link points to the vendored copy. In `spec/`, that leaves the lines saying a skill is "written in `skills/` until CC-105" (connected-workflows.md's opening list and §13, linked-repos.md §10), which then say it is written in the fork's `brain/`. The check is `git grep -nE '(^|[^-./a-z])skills/' -- README.md docs notion templates spec scripts tests .claude .github ':!docs/acceptance-*' ':!docs/skills-inventory.md' ':!docs/v2-ideas.md' ':!notion/migrations' ':!spec/skills-delivery.md'`, (the pattern skips every `…/skills/` path, such as `.agents/skills/` and `~/.codex/skills/`, and `ultimate-brain-skills/` in fork URLs, such as §9.5's `Fork:` line). Every hit left must be a sentence saying the product's `skills/` folder is gone and skills are written in the fork's `brain/`.
  - `scripts/leak-allow.txt`: every line names a file that exists after the vendoring. So the `skills/…` lines go, and an `.agents/skills/…` line stays only while the vendored snapshot holds its file.
  - `docs/releasing.md`: vendoring (§9.2), the version rule (§9.4) and the release gate's new refusals (§9.8).
  - `docs/skills-migration-plan.md` step 4: done by CC-105, with a link to §9.
  - In the fork, a root file upstream doesn't have, `BRAIN-SKILLS.md`: operational skills are written in `brain/<name>/`; a PR passes the checks of §10.3 and declares its impact (§10.4); a release is a `brain-v` tag (§10.2, §9.5). `NOTICE.md` links it.
- **Skill findings** still arrive as `dogfood` issues in the product repo. The task that fixes one makes its skill change as a fork PR (§9.5).

### 9.2 Vendoring a release: `scripts/vendor-skills.mjs` (CC-105)

```text
node --experimental-strip-types scripts/vendor-skills.mjs <version> [--repo <owner/name>]
node --experimental-strip-types scripts/vendor-skills.mjs --local <fork checkout> [--commit <ref>]
node --experimental-strip-types scripts/vendor-skills.mjs --check [--online] [--repo <owner/name>]
```

A Node script with no build step and no new dependency. It imports the product's validator and range functions from `src/lib/`, so it runs with `--experimental-strip-types`, as the daily integration check did (§11, retired); `package.json`'s `pretest` and `build` call it that way. The text below shortens the command to `vendor-skills.mjs`.

**GitHub access.** The API base is `UB_GITHUB_API`, else `https://api.github.com`, as in the daily integration check (§11, retired; tests point it at the mock of §12.4). JSON requests use that check's `github()` client. The token is §11.4's product row (`GH_TOKEN`, else `GITHUB_TOKEN`, else `gh auth token`); with none, requests go anonymous, since the fork is public. A rejected token, a network error or a 5xx answer is the reason `status unknown (<error>)`. `--repo` names the product repo, else `GITHUB_REPOSITORY`, else the `origin` remote, as in §11.3; the fork is `<that owner>/sentina-pcs-skills`. Credentials are §11.4's product row. Exit 0 on success, 1 on a refusal or a failed check (the reason on stderr), 2 on a usage error (an unknown or repeated flag, two modes at once, `--online` without `--check`, `--commit` without `--local`, `--repo` with `--local` or with an offline `--check`, or a `<version>` that isn't SemVer). A refusal of `<version>` or `--local` prints one line `vendor-skills: <reason>`, with the reasons below; a failed `--check` prints §9.3's message. A passing `--check` prints `vendored skills OK: <name> <version>` on stderr, so `npm pack --json`, whose `prepack` runs it, keeps a clean stdout. Tests run the script against a temporary product checkout named by `UB_ROOT`, as `scripts/release.mjs` does.

**`<version>`** writes the fork release `brain-v<version>` into `.agents/skills/`. The steps run in order, and the first failure writes nothing:
1. **The release.** `GET /repos/<fork>/releases/tags/brain-v<version>`: it exists (else `no release brain-v<version>`) and is not a draft (`brain-v<version> is a draft`). Its body holds exactly one line matching each of `^Integrity: sha256-[0-9a-f]{64}$`, `^Tarball-SHA256: [0-9a-f]{64}$` and `^CLI: .+$` (§10.2), checked in that order (`release notes of brain-v<version>: need exactly one <Integrity|Tarball-SHA256|CLI>: line`), and it has an asset named `ultimate-brain-skills-<version>.tar.gz` (`brain-v<version> has no asset ultimate-brain-skills-<version>.tar.gz`).
2. **The tag's commit.** `GET /repos/<fork>/git/ref/tags/brain-v<version>`. When the ref names a tag object, `GET /repos/<fork>/git/tags/<sha>`, whose `object.sha` is the commit.
3. **The tarball.** `GET <api>/repos/<fork>/releases/assets/<id>` with `Accept: application/octet-stream`, by `fetch` with `redirect: "manual"` (the JSON client can't read bytes): a 200 answer is the tarball; a 302 answer's `Location` is then fetched without the `Authorization` header (it is a signed URL); any other answer is `status unknown (release asset <id>: HTTP <status>)`. Its SHA-256 equals the `Tarball-SHA256` line (`tarball SHA-256 differs from Tarball-SHA256`).
4. **Unpacking.** Before anything is unpacked, `tar -tzf` lists the member paths and `tar -tvzf` their types, line for line in the same order; the two listings must have the same number of lines, else the reason is `member path: unreadable listing` (a name holding a newline ends here). Each path, after a leading `./` is removed (and a folder member's one trailing `/`, which marks its type and is not an empty segment), is empty (the root itself, skipped) or a relative path with no `..` segment, no empty segment and no leading `/`; else the reason is `member path: <path>`. Each type, the first character of its `-tvzf` line, is `-` (a regular file) or `d` (a folder); else the reason is `member type: <path>`, so a symbolic link, a hard link or a device never reaches the disk. Then `tar -xzf` unpacks it into a new, empty temporary folder. After unpacking, every entry there is a regular file or a folder (`lstat`), and every file has a link count of 1; else the reason is `member type: <path>`, which covers a tar that lists a hard link as a file. The fork packs with `tar -czf` (§10.2), whose members these rules accept.
5. **The snapshot.** The folder is a valid snapshot (§2.3, the product's validator in `src/lib/skills-snapshot.ts`; else `snapshot: <§2.3 reason>`) with, checked in this order: `name` `ultimate-brain-skills` (`snapshot name is <name>, not ultimate-brain-skills`); `version` equal to `<version>` (`snapshot version is <v>, not <version>`); `integrity` equal to the `Integrity:` line (`snapshot integrity differs from the Integrity: line`); `cli` equal to the `CLI:` line (`snapshot cli differs from the CLI: line`); `source.repository` equal to `https://github.com/<fork>` (`snapshot source.repository is <url>, not https://github.com/<fork>`); `source.commit` equal to the tag's commit (`snapshot source.commit is <sha>, not the tag's commit <sha>`); and `LICENSE` and `NOTICE.md` at its top level (`snapshot has no <file>`).
6. **The product version.** The snapshot is compatible with `package.json`'s `version` (§2.3). Otherwise the reason is `brain-v<version> needs sentina-pcs <cli>; package.json is <v>. Set package.json to the release this lands in (npm version <x.y.z> --no-git-tag-version), then run again` (§9.4), where `<x.y.z>` is the version of the range's `>=` (or `>`) comparator without its prerelease part (`0.9.2` for `>=0.9.2-0 <0.10.0`), and stays the literal `<x.y.z>` when the range has none. For `--local` the label is `the local snapshot of <ref>` instead of `brain-v<version>`.
7. **Writing.** Only now, after steps 1 to 6 passed (a refusal there touches nothing, leftovers included), leftovers of an interrupted run are cleared: when `.agents/skills/` is missing and `.agents/skills.old/` exists, `.old` is renamed back to `.agents/skills/`; then any `.agents/skills.new/` and `.agents/skills.old/` are removed. `.gitignore` lists both, so neither is ever committed, and the checks (§9.3) read only `.agents/skills/`. The folder's entries are written to `.agents/skills.new/`; then `.agents/skills/` is renamed to `.agents/skills.old/`, `.agents/skills.new/` to `.agents/skills/`, and `.agents/skills.old/` is removed. A failure before the second rename removes `.agents/skills.new/` and leaves `.agents/skills/` as it was. Either failure is reported as `writing .agents/skills failed (<error code>)`, followed by `; .agents/skills is unchanged` or `; run the same command again to recover`. A failure at or after it (the second rename, or removing `.agents/skills.old/`) is reported with exit 1 and left as it is: running the same command again recovers by the clearing rule above, and until then the offline check fails. Nothing else in the repo is written.
8. **The report.** One line on stdout: `vendored ultimate-brain-skills <version> (<integrity>), was <old name> <old version>; added: <names>; changed: <names>; retired: <names>`, each list comma-separated in byte order, or `none`. It compares the old and new manifests: a skill is changed when its `targets` or any of its `files` entries (`path`, `sha256` or `bytes`) differ. `<old name> <old version>` is `none` when the old folder has no manifest that passes its schema. Only the manifests are compared, so a phase A `README.md` is not a skill; the swap in step 7 drops it with every other old entry.

**`--local <fork checkout>`** tries unreleased skill text in a product branch. It runs `node <fork checkout>/tools/build-snapshot.mjs --commit <ref> --version 0.0.0-local --out <new empty temporary folder>` (`<ref>` defaults to `HEAD`; the fork's build reads Git, so only committed changes are in it, §10.2; its tools need `npm ci` in `tools/` first), with `GITHUB_REPOSITORY` set to the fork when the product repo is known (the fork's builder takes `source.repository` from it), then steps 5 to 8. A builder that exits non-zero is `the fork's build failed: <its last output line>`. The fork's builder writes `source.repository` and `source.commit` (the commit built, §10.2), so a local snapshot carries them, as it carries `LICENSE` and `NOTICE.md`; the tests' stub builder must write all four, with a `cli` range that admits the test's `package.json` version. In step 5 only the validity and the `name` check apply, and `version` must be `0.0.0-local`. Step 6 applies in full: on a branch whose `package.json` is below the fork's range, make §9.4's version change first. A local snapshot passes `--check` and always fails `--check --online`, so a PR holding one can't pass CI (§9.3) and can't reach `main`.

**`--check`** writes nothing (§9.3). Without `--online` it reads only the repo: no network, no `--repo`, no `git remote`.

### 9.3 A vendored snapshot is never edited (CC-105)

| Check | Runs in | Fails when |
|---|---|---|
| `vendor-skills.mjs --check` (offline) | `npm test` (its `pretest`), `npm run build` (so `prepack`), and `.githooks/pre-commit` when a staged path starts with `.agents/skills/` (it checks the working tree, so stage the whole vendoring) | `.agents/skills/` is not a valid snapshot (§2.3), its `name` is not `ultimate-brain-skills`, its manifest has no `source.commit`, `LICENSE` or `NOTICE.md` is missing at its top level, or it is not compatible with `package.json`'s version |
| `vendor-skills.mjs --check --online` | CI's `test` job (with `GH_TOKEN` set to the workflow token), and the release gate (§9.8) | the offline check fails; or no non-draft release `brain-v<version>` exists for the manifest's `version`; or that release's `Integrity:` line, `CLI:` line or tag commit differs from the manifest's `integrity`, `cli` or `source.commit`; or the API can't be read, which is status unknown and a failure, never a pass |

The message, for both: `.agents/skills is not a released ultimate-brain-skills snapshot (<reason>). Skills are written in the fork; restore with git checkout -- .agents/skills and git clean -fdx .agents/skills, or vendor a release: node scripts/vendor-skills.mjs <version>`. The reasons are checked in this order, and the first failing one is reported: the §2.3 reason (`manifest-missing`, `file-mismatch: brain-sync/SKILL.md`, …), then `name <name>`, `no source commit`, `no LICENSE`, `no NOTICE.md`, `not compatible with <v> (<cli>)`, `no release brain-v<version>`, `differs from brain-v<version>: <integrity|cli|commit>` or `status unknown (<error>)`.

So an edited, added or removed file under `.agents/skills/` fails `npm test` and CI. Rule 6 of §2.3 applies in full: the check reads the working tree, so a hidden or Git-ignored file such as `.DS_Store` there is an `unlisted-entry` too, and `git clean -fdx` in the message removes it (`-x` includes ignored files). An edit that also rewrites `snapshot.json` to match passes the offline check but fails CI and the release gate. In a brain, an edited copy stays a `product-file` lint error (§6.4). The hook's test in `tests/scripts-hooks.test.mjs` becomes: staging an edited vendored file is refused with the message, and staging a whole vendored release is accepted.

### 9.4 The product version and the snapshot's range (CC-105; the user's choice, 2026-11-05)

- **Invariant:** at every product commit, the vendored snapshot is compatible with `package.json`'s version. The offline check (§9.3) enforces it.
- **A fork release's range** starts at the release candidates (`-0`, §2.1) of the first product release that has every command, flag and field its skills use, so a release candidate of that release can ship them, and ends before the next minor: `>=0.9.2-0 <0.10.0` for CC-105's release. The fork's `snapshot.config.json` holds it (§10.1).
- **When that range starts above `main`'s version,** the product PR that vendors the release sets `package.json` and `package-lock.json` to the release it lands in, the range's lower bound without its `-0` (`npm version <x.y.z> --no-git-tag-version`). `main` then carries that unpublished version until it is released. CC-105 sets `0.9.2`, in the same commit as its vendoring, since neither passes `npm test` without the other.
- **`scripts/release.mjs <version>`** refuses a version of lower precedence than `package.json`'s, with `package.json is already <v>; release <v> or later`, except a prerelease of that same version (`0.9.2-rc.1` when `package.json` is `0.9.2`; the user's choice, 2026-11-06), which is released to npm `next` as today and leaves `package.json` at the prerelease until the final release. For an equal version it runs `npm version <version> --no-git-tag-version --allow-same-version`. Its other checks still refuse a version already tagged or on npm.
- An unpublished version on `main` never pins a user's brain: `brain upgrade` from a source checkout is refused (`UNRELEASED_BUILD`, cli.md §5.15).
- Phase A's rule that the generated range follows `package.json` goes with the generator.

### 9.5 Changing a skill, from CC-105 on

A product task that changes a skill:
1. **The product first,** when the skill needs a CLI change: spec, then CLI, as usual. The vendored skills must keep passing the product's tests with it; otherwise the vendoring (step 5) is in the same product PR.
2. **A fork PR.** In a clone of the fork, a branch `claude/<task-id>-<slug>` from the fork's `main`, in its own worktree next to that clone. It edits `brain/<name>/`, and `snapshot.config.json` when the range or `linked_repo` changes. It passes the fork's checks (§10.3) and declares its impact (§10.4). When a product PR vendors it, the PR has a `Product:` line linking that PR, and its impact is `coordinated` only when the skill needs that PR's product change (a new command, field or range); a skill change that works with every CLI in the range, such as a wording fix, is `compatible` (§10.4; CC-150).
3. **One review.** The product PR body has a line `Fork: https://github.com/<owner>/sentina-pcs-skills/pull/<n>`. The pr-reviewer reviews both diffs against the task and posts its findings and its verdict on the product PR; the verdict covers both. While the fork PR is open, the product branch may hold a `--local` snapshot of its head (§9.2) to run the product's tests; CI stays red on it until step 5.
4. **Fork merge and release.** Once the review has no findings left, the user merges the fork PR (a merge commit). After the fork's push CI succeeds on that merge commit, and only on the user's yes, Claude Code pushes an annotated tag `brain-v<version>` on it, with the message `<task id>: <the task's Changelog line>` (CC-105's message is §9.10's). The fork's release workflow publishes it (§10.2). The yes is needed because a released tag can never be moved or deleted.
   - **Version:** of higher precedence than every earlier release (§10.2). By convention: major when a skill is retired or renamed, minor when a skill is added or the range moves, patch otherwise.
5. **Vendoring.** The product branch runs `node scripts/vendor-skills.mjs <version>` (and §9.4's version change when the range needs it) and commits `.agents/skills/`, with `package.json` and `package-lock.json` when §9.4 changed them, in one commit `<task id>: vendor ultimate-brain-skills <version>`. When the snapshot raises an operation's word count, the branch also runs `node scripts/word-budget.mjs update`, commits `scripts/word-budget-baseline.json`, and the product PR names the reason (0139 §2). The reviewer checks that the release's `source.commit` is the fork PR's merge commit and that `--check --online` passes; then come the done commit and the pass, as usual.
6. **The integration issue.** The release appears as a change with its PRs' impact and their `Product:` links (§11, retired). The session that vendors it classifies it `brain-work`, linked to the product PR, before the product release; it leaves the issue once the product's tested revision includes it.

A product task with no skill change makes no fork PR. A fork change with no product task (an upstream sync, a general skill) follows the fork's rules (§10.4, §10.5) and reaches the product only when a product task vendors a release that includes it.

No step needs both repositories to change at once: a fork release changes nothing for any user until a product PR vendors it, and that PR changes nothing in a brain until the user runs `brain upgrade` with the release that ships it.

### 9.6 What `init`, `link`, `upgrade`, `lint` and `status` do differently (CC-105)

| Command | In phase B |
|---|---|
| `brain init` | Same rules (§6.1). It copies the vendored snapshot's skills, each skill's listed files only (an `UPSTREAM-LICENSE.md` that a skill lists is copied like any other file, §10.2), and writes a lock naming `ultimate-brain-skills <version>`. The snapshot's `snapshot.json`, `LICENSE` and `NOTICE.md` stay in the package, as in phase A. |
| `brain link` | Same rules (§6.2): the linked skills are those whose `targets` include `linked_repo`. CC-105's release adds brain-workflow and brain-workflow-adopt to them (§9.7). The instruction block gains a paragraph when brain-workflow is linked (cli.md §5.12). A folder linked before keeps its skills until `brain link` runs there again; its brain-query, comparing `.brain` `skills` with `brain status`, asks for it. |
| `brain upgrade` | Same rules (§6.3). Rule 5 makes the switch from `ultimate-brain` to `ultimate-brain-skills` an ordinary upgrade. CC-105's release carries every skill phase A shipped, so nothing is retired. The commit is `upgrade: ultimate brain 0.9.2, skills ultimate-brain-skills 1.1.0`. |
| `brain lint` | Same rules (§6.4). `skills-update-available` already reports a package snapshot with another `name`; `product-file` messages name `ultimate-brain-skills <version>`. |
| `brain status` | No change. |

So the CLI's code changes only in `brain link`'s instruction block. The rest of phase B is the vendored data, the product's scripts and the skills' text.

### 9.7 The workflow skills in any working folder (CC-107's finding 9; the user's choice, 2026-11-05)

**From 0.26.0 the two workflow skills are one, `brain-tasks`** (§9.15), and what follows holds for it. The names below are the ones of 0.9.2.

- **Through `brain link`.** CC-105's fork release sets `snapshot.config.json`'s `linked_repo` to `["brain-query", "brain-workflow", "brain-workflow-adopt"]`. `brain link <folder>` then installs the three skills, pinned to the brain's version, in any folder it links, a Git repo or not (cli.md §5.12). A later `brain link` there refreshes them, and a later release that drops one from `linked_repo` retires it from the folder (§6.2).
- **The instruction block** names the workflow skills and lets a connected workflow write its records through `brain workflow` commands (cli.md §5.12). A block written before is replaced in place, as every link run replaces it. A snapshot that links brain-workflow-adopt without brain-workflow gets no workflow lines: adoption runs brain-workflow's setup (brain-workflow-adopt step 1), so such a snapshot is a fork mistake, which the block doesn't hide.
- **Never global.** The CLI still never writes a global skill folder (§4). A global copy of a workflow skill is a competing copy (§5). Without a brain, standard tracking is the fork's general skills' job (0059).
- **Skill edits, in CC-105's fork PR** (§9.10):
  - brain-workflow `references/setup.md`, "Find what you can", step 1: when the working folder is not the brain and has no `.brain`, or its `.brain` `skills.names` lacks `brain-workflow`, the setup summary asks a second question in the same message: "Install the brain skills in this folder too, so a session started here finds them? `brain link` adds `.brain`, a block in AGENTS.md, and the brain-query, brain-workflow and brain-workflow-adopt skills." On yes, after `brain workflow new`, run `brain link <folder>` with `--project <id>` or `--area <id>` for the destination, pass on its warnings in a few words, and tell the user to commit what it wrote when the folder is a Git repo. On no, write nothing. It is asked only in setup. The offer is in the skill text from brain-v1.1.0 on, whose `linked_repo` lists the three skills, so the brain running it links them; the skill still reports the names `brain link` returns in `data.skills.names`, not the ones it promised.
  - brain-workflow `SKILL.md`: the brain resolves from `--brain`, `BRAIN_DIR` or the user's config. Drop "a `.brain` file" from that sentence: brain resolution has no such step (cli.md §4).
  - brain-repos `SKILL.md`, link step 5: the offer reads "Let this repo read the brain too? It adds `.brain`, a block in AGENTS.md, and the brain-query, brain-workflow and brain-workflow-adopt skills there." It reports the names `brain link` returns, as above.
  - brain-howto `references/guide.md`: the linked-repo paragraph's "(it adds `.brain`, a block in AGENTS.md and the brain-query skill there)" names the three skills the same way.
- **The specs already say so:** CC-134 amended cli.md §5.12, linked-repos.md §8 and connected-workflows.md §3.1. CC-105 builds them and edits no spec for this.

### 9.8 The release gate and the checks in phase B (CC-105; amended §11.3, now retired)

- `scripts/release.mjs` (through the daily integration check's `--release` mode) also refuses, with the reason, when:
  - the online check of §9.3 fails. `vendor-skills.mjs` exports it as `checkVendored({ root, fork, online, request })`: `root` is the product checkout, `fork` the fork's `owner/name`, `request` a GitHub request function of the shape the daily check's `github()` returns; `fork` and `request` are needed only when `online` is true, and the offline `--check` passes neither. It resolves to `null` when the check passes and to §9.3's reason string otherwise, `status unknown (<error>)` included; it never throws for a failed check. The daily check imports it and calls it with its own GitHub client, so `--repo`, the token and the mock API (`UB_GITHUB_API`, §12.4) are the same for both. The refusal is `vendored skills: <reason>`, with §9.3's reason;
  - the vendored snapshot's `version` is a prerelease and `<version>` is not: `a release ships released skills: vendor a brain-v release without a prerelease part`.
- `releaseSnapshotProblem` in the daily check loses its phase A branch, which let a snapshot named `ultimate-brain` pass, and becomes `releaseSnapshotProblems(root, version, { fork, request })`, which resolves to a list: an invalid snapshot or a range that excludes `<version>` is the only problem; otherwise the online check's refusal, then the prerelease one. The range check applies to every snapshot, and the online check runs after it, so a phase A manifest is refused on `name`.
- Nothing regenerates the manifest any more: `npm test`, `task.mjs start` and the daily workflow read the committed `.agents/skills/snapshot.json`, so their `build-skills.ts --snapshot` steps go.
- The CHANGELOG's line is `Skills: ultimate-brain-skills <version> (<integrity>)` (§11.1); `release.mjs` already takes the vendored `version` for any name other than `ultimate-brain`.

### 9.9 Brains on 0.8.1 and 0.9.x

**The order of events.** (1) The fork releases brain-v1.1.0: no CLI ships it, so no user is affected. (2) CC-105's product PR vendors it on `main`: no brain changes. (3) The 0.9.2 release ships it. (4) Each brain moves when its user runs `brain upgrade` with 0.9.2. Each step can happen without the next, and each can be undone on its own.

| Brain | With the 0.9.2 CLI |
|---|---|
| Made or last upgraded by 0.8.1 or earlier (no lock, `unpinned`) | From 0.26.0 `brain upgrade` refuses it (cli.md §4). Up to 0.25.0: the guard lets every command through (cli.md §5.28). `brain upgrade`: `from: null`; the lock is written for `ultimate-brain-skills 1.1.0`; skill folders the snapshot doesn't name are left alone (no old lock); the 0.9.0 and 0.9.1 steps (the `modules` block, the concept conversion, the retired keys) run in the same upgrade; `previous_cli` comes from the last `upgrade:` commit (§6.3). Rollback (§8) leaves it `unpinned` again. |
| Pinned `ultimate-brain 0.9.0` or `0.9.1` | Its lock's range (`>=0.9.0 <0.10.0` or `>=0.9.1 <0.10.0`) admits 0.9.2, so every command runs, and lint reports `skills-update-available`. `brain upgrade`: rule 5, an ordinary upgrade; nothing retired; only the files that differ are written, plus the lock; `previous_cli` is the old lock's `installed_by`. Rollback (§8) restores the `ultimate-brain` pin, which the restored CLI accepts. |
| Upgraded to 0.9.2, then run with a 0.9.0 or 0.9.1 CLI | The guard refuses with `SKILLS_INCOMPATIBLE` (older than `>=0.9.2-0`): install 0.9.2. If the user runs `brain upgrade` with the older CLI instead, its rule 5 switches the pin back to its own `ultimate-brain` snapshot, since another `name` is an ordinary upgrade in both directions. The brain is then consistent with that CLI, as after a rollback without the revert. |
| Upgraded to 0.9.2, then run with a CLI before 0.9.0 | That CLI ignores the lock (§9, phase A rules); a later 0.9.2 `brain upgrade` repairs the skill files. |
| A linked folder | Keeps its copied skills and `.brain` until `brain link` runs there again (§9.6). What a new link copies depends on the brain: an `unpinned` brain links from the package snapshot (brain-v1.1.0, so all three skills, with `SKILLS_UNPINNED`); a brain still pinned to `ultimate-brain 0.9.x` links from its own lock, so brain-query only, until its `brain upgrade`. |

Removing superseded global copies of the skills is step 6 of the migration plan, a deliberate switch with the user, not CC-105's. Until then lint keeps reporting them as `skill-competing` warnings (§5).

### 9.10 Skill changes since brain-v1.0.0 and how they reach the fork

brain-v1.0.0 is the product's `skills/` at product commit `458a94e` (its `Product-skills:` line). On 2026-11-05 its `brain/` and that `skills/` were identical, apart from `skills/README.md`, which the fork doesn't carry. Every later change to `skills/` reaches the fork in **CC-105's fork PR**, which:
1. replaces the fork's `brain/` with the product's `skills/` at commit **P**, byte for byte, without `README.md`. P is the product `main` commit that CC-105's branch last merged; the PR body names it on a line `Product-skills: <40 hex>`;
2. adds §9.7's skill edits in a separate commit;
3. sets `snapshot.config.json` to `{ "cli": ">=0.9.2-0 <0.10.0", "linked_repo": ["brain-query", "brain-workflow", "brain-workflow-adopt"] }`;
4. adds to `tools/leak-allow.txt` the synthetic ids the new skill text uses, as the product's `scripts/leak-allow.txt` lists them;
5. declares `Brain impact: coordinated` with a `Product:` line linking CC-105's product PR.

The fork then releases **brain-v1.1.0** on that PR's merge commit. If the changes after P (below) need a further release, CC-105 vendors that one instead, and its version replaces 1.1.0 wherever this spec names CC-105's release (§9.6, §9.9, §9.11, §12.5). Its annotated tag message is `CC-105: the product's skills at <P>, the workflow skills linked`, then the line `Product-skills: <P>` (a further release adds the `Product-skills:` line of the `main` it carries).

The changes it carries, from `git log --format='%h %s' 458a94e..<P> -- skills/` (the 0.9.0 and 0.9.1 rows are complete; the 0.9.2 row is whatever merged before P):

| Release | Task | Skill files changed |
|---|---|---|
| 0.9.0 | CC-103 | brain-connect-notion `SKILL.md` |
| 0.9.0 | CC-104 | brain-repos, brain-workflow and brain-workflow-adopt (new skills); brain-howto `SKILL.md` and `references/guide.md` |
| 0.9.0 | CC-112 | brain-howto `references/guide.md`; brain-ingest `references/cli-inputs.md`, `extraction.md`, `selection.md` |
| 0.9.0 | CC-114 | brain-howto `references/guide.md`; brain-ingest `SKILL.md`, `references/notion.md`, `sources.md`; brain-sync `SKILL.md` |
| 0.9.0 | CC-117 | brain-catch-up `SKILL.md`; brain-ingest `SKILL.md`, `references/sources.md` |
| 0.9.0 | CC-121 | brain-howto `references/guide.md` |
| 0.9.0 | CC-129 | brain-repos `SKILL.md` |
| 0.9.1 | CC-123 | brain-catch-up, brain-connect-notion and brain-sync `SKILL.md`; brain-howto `references/guide.md`; brain-ingest `SKILL.md`, `references/cli-inputs.md`, `extraction.md`, `notion.md`, `sources.md`; brain-sync `references/formats.md` |
| 0.9.1 | CC-124 | brain-catch-up, brain-connect-notion, brain-query and brain-sync `SKILL.md`; brain-howto `references/guide.md`; brain-ingest `references/notion.md`; brain-sync `references/formats.md` |
| 0.9.1 | CC-125 | brain-apply, brain-catch-up, brain-notion-change and brain-sync `SKILL.md`; brain-howto `references/guide.md`; brain-ingest `references/notion.md`; brain-workflow `references/notion.md` |
| 0.9.1 | CC-126 | brain-howto `references/guide.md`; brain-ingest `SKILL.md`, `references/extraction.md`, `selection.md`, `sources.md`, `todo-tidy.md` (new) |
| 0.9.1 | CC-130 | brain-workflow `SKILL.md`, `references/notion.md` |
| 0.9.1 | CC-131 | brain-sync `SKILL.md`, `references/formats.md` |
| 0.9.1 | CC-132 | brain-repos `SKILL.md` |
| 0.9.2 | CC-118, CC-135 when merged before P | brain-repos (CC-118); brain-sync and brain-catch-up (CC-135) |

**Changes after P.** Whether a further release is needed is CC-105's call at its last merge of `main`, by the rule below; its version is the next patch or minor (§9.5). A skill change merged to product `main` after P reaches the fork by another commit on the same fork PR while it is open, or by a further fork PR and release once it has merged, before CC-105's product PR merges. That PR merges only when its vendored skill files equal `skills/` on the `main` it last merged (its final merge of `main`, before the done commit), apart from §9.7's files. The evidence is `git archive <that main> skills | tar -x -C <empty temp>` and `diff -r <temp>/skills .agents/skills`, which may list only `README.md`, `snapshot.json`, `LICENSE`, `NOTICE.md` and §9.7's four files; in those four, the only differences are §9.7's edits (a change after P to one of them is carried with §9.7's edit on top). Once CC-105 has merged, `skills/` is gone: a branch that still edits it meets a modify/delete conflict when it merges `main`, re-adding it fails §9.1's test, and its change goes to the fork (§9.5).

### 9.11 The integration issue (#213)

- **Its open change,** the release `1.0.0` (to fork commit `5d450c2`), stays `ready`, as decision 0069 classified it. CC-105 never vendors 1.0.0: its range admits 0.9.2, but it lacks every change in §9.10, so its text doesn't match the 0.9.1 CLI's contracts (concepts became learned Documents, reports became Documents). brain-v1.1.0 is built on a fork commit after `5d450c2`, so once the product's tested revision is 1.1.0, the 1.0.0 change is at or before `tested.commit` and §11.2 drops it.
- **brain-v1.1.0** enters the issue as a `release` change from `5d450c2`, with impact `coordinated` and CC-105's product PR in its `links`, `unclassified`. Unclassified, it blocks the 0.9.2 release (§11.3). CC-105 classifies it `brain-work` (its link is CC-105's PR) before the release. Once the product's tested revision is 1.1.0, the check drops both changes and closes the issue.

### 9.12 Product-owned operational skills (from CC-642)

**Source and first build.** The product owns `brain/<name>/` and `snapshot.config.json`. CC-642 imports both from the exact fork commit named by the last vendored snapshot, with the attribution needed for the same top-level `LICENSE` and `NOTICE.md` and each skill's own upstream licence. Build once from the untouched import and compare with the last shipped snapshot. Every skill path and byte, `linked_repo` target and §2.2 integrity must match. Carry the imported upstream revision as the provenance of any upstream-derived text being shipped. Advance that revision only when a product PR takes and attributes newer upstream text. Nothing in the public repository changes it.

**One product PR per change.** Edit the skill source and, when needed, the CLI contract, implementation, tests and config in the same product PR. Regenerate the committed `.agents/skills/` copy with the product builder, update the existing word-budget baseline when the budget check requires it, and record compatibility impact in the product PR when the change adds a dependency on a CLI interface, moves the declared range, or renames or retires a skill. Retain the operational-skill style, name, snapshot and leak checks from §10.3. As part of the name check, test operational names against the public repository's general skills during the handoff and when names change. There is one product review path under the current review rules (§9.5's fork PR, fork tag, vendoring and combined fork-diff review end with CC-642).

**One builder, two uses.** In both cases build the §2 folder from an explicit Git input. Use the staged source for the staged check and the commit's blobs for CI and release. Source and output paths with Git-preserved bytes give macOS and Windows the same inputs regardless of checkout line-ending settings. Reject invalid source entries as in §10.2. Build in a temporary location, then replace the generated folder as a whole when regeneration succeeds. Check the listed bytes, targets, manifest and attribution files against a fresh build and fail on missing, extra or changed entries, including a hand edit that also updates the manifest. The ordinary build, test, pack checks and relevant hook use this check. They neither download a fork release nor run `scripts/vendor-skills.mjs`.

| Use | Snapshot inputs and manifest |
|---|---|
| Development and ordinary CI | Use `ultimate-brain-skills 0.0.0-local` for newly generated development copies. Its `cli` accepts the checkout's `package.json` version; do not move the declared release range or the npm version just to run tests. Use the recorded fork import repository and commit as the stable development `source`, identifying the import baseline. The current paths and bytes are identified by the generated file list, with each file's hash. The staged or checked-out source and generated copy must agree. Neither the output commit's eventual hash nor the local Git remote is an input. An unchanged copy from a product release can stay committed when it agrees byte for byte with the release build and the current source. |
| An approved product candidate or stable release | Build from the exact source commit that passed the product's release preflight on `main`. The manifest's `source` names the canonical product repository and that already existing commit. From 0.26.0 derive the snapshot version from the product version (§9.16), and use the declared `snapshot.config.json` CLI range. The range must accept the requested product version, including a candidate under §2.1. Commit the generated copy with the product release metadata. The product tag identifies this release commit, whose parent supplies the source. |

Development copies are for source checkouts and tests. They cannot be released or installed over an existing published pin under §6.3. Test that upgrade path with a release-shaped fixture or a published candidate. At the move, preserve the original config for the import proof, then ensure the chosen range admits 0.23.0 and its candidates before CC-642 merges. A stable product release must ship a stable skills version.

**Release gate.** Validate the generated folder and its compatibility before any external write. Prepare one snapshot for the product tag and npm package (§9.16). Record the shipped version and integrity in the existing `Skills:` changelog line (§11.1). The public asset was also shipped through 0.25.0 (§10.6). The old online vendoring check and separate fork integration gate (§11, retired) do not run for this path. Product PRs now carry the relevant operational compatibility work. During cutover, review and disposition any outstanding operational entries in the integration issue before retiring the product workflow. General skills and upstream-only work stayed in the public repository until 0.25.0 (§10.5).

**Installed brains.** Keep format 1, the name `ultimate-brain-skills`, and the §2.2 integrity calculation. Version, range and source can change between releases even when file integrity is the same. Never change any manifest field of a released version. Continue to install through the current `init`, `link` and `upgrade` paths, preserve personal overrides, and use §8's rollback to restore the previous lock and files with the previous CLI. No additional setup, agent plugin or Notion change follows from this move.

### 9.13 The source, the builder and the check (CC-642)

**Source layout.** CC-642 imports these paths byte for byte from the fork commit the last vendored snapshot names (brain-v1.18.0, `c2845eddc08f54b5751a41c9f98d15a3137b1397`):

| Product path | Fork path | Use |
|---|---|---|
| `brain/<name>/` | `brain/<name>/` | the skill files, one folder per skill |
| `snapshot.config.json` | `snapshot.config.json` | `cli` (the declared range) and `linked_repo`, the §10.1 keys only |
| `skills-provenance/LICENSE`, `skills-provenance/NOTICE.md` | `LICENSE`, `NOTICE.md` | the snapshot's top-level attribution files |
| `skills-provenance/upstream.json` | `upstream.json` | the manifest's `upstream` (§9.12), changed only by a PR that takes newer upstream text |

After the import, and in a separate commit, `snapshot.config.json`'s `cli` moves from the fork's `>=0.22.0-0 <0.23.0` to `>=0.23.0-0 <0.24.0`, the release the moved source first ships in; `linked_repo` and every other imported byte stay as imported. `skills-provenance/import.json` is new: `{ "repository": "https://github.com/superuser-pal/ultimate-brain-skills", "commit": "<the fork commit above>" }`, the development `source` (§9.12). `.gitattributes` marks `brain/**`, `snapshot.config.json` and `skills-provenance/**` `-text`, as it does `.agents/skills/**`.

**The builder.** `scripts/skills-snapshot.mjs`, a Node script with no new dependency, builds §2's folder from a Git input, never the working tree: the index (`--staged`, the default) or a commit (`--commit <ref>`). The files of a skill are the blobs under `brain/<name>/` that `git ls-files -s` (the index) or `git ls-tree -r` (a commit) lists, with §10.2's refusals: a symbolic link, a submodule, a file directly in `brain/`, a folder name that isn't lowercase kebab-case, a folder without `SKILL.md`, a `linked_repo` name with no folder. `snapshot.config.json` and the four `skills-provenance/` files come from the same input. The manifest is §2's, serialised as §2 says:

| Field | Development copy | Release copy (§9.16) |
|---|---|---|
| `version` | `0.0.0-local` | derived from the product version (§9.16) |
| `cli` | phase A's rule on `package.json`'s version from the same input: `>=<v> <<major>.<minor + 1>.0` | `snapshot.config.json`'s `cli` |
| `integrity` | absent (§2.2) | §2.2 |
| `source` | `import.json` | `https://github.com/<owner>/<name>` from `package.json`'s `repository`, and the commit built |

Commands:
- `node scripts/skills-snapshot.mjs build [--commit <ref>]` writes the development copy to `.agents/skills/`, building in `.agents/skills.new/` and swapping the folder whole, as §9.2 step 7 does, so a failed build leaves `.agents/skills/` as it was. It prints `built ultimate-brain-skills 0.0.0-local (<integrity>): <n> skills`. `npm run skills` runs it. Stage `brain/` first: the index is the source.
- `node scripts/skills-snapshot.mjs check [--staged | --commit <ref>]` writes nothing. Without a flag it compares the index's build with the working tree's `.agents/skills/` and fails when `brain/`, `snapshot.config.json` or `skills-provenance/` have unstaged changes; `--staged` compares the index's build with the index's `.agents/skills/` blobs; `--commit` compares a commit's build with that commit's blobs. It passes when the copy is the development build, byte for byte (its `snapshot.json` included), or a release copy: `version` SemVer other than `0.0.0-local`, `cli` equal to `snapshot.config.json`'s, `source.repository` the product's, `source.commit` 40 hex, and every other manifest field and every file equal to the build. The copy holds nothing else: §2.3 rule 6 on the folder, and no other path under `.agents/skills/` in the Git listing. On success it prints `skills OK: <name> <version>` on stderr; on failure it exits 1 with `.agents/skills is not the build of brain/ (<reason>). Skills are written in brain/<name>/: stage your change, then run npm run skills`. The reasons, in order: a refusal of the build, `unstaged: <path>`, §2.3's reason, `manifest differs: <field>`, `missing: <path>`, `extra: <path>`, `changed: <path>`.

Where it runs: `npm test` (its `pretest`) and `npm run build` (so `prepack`) without a flag; `.githooks/pre-commit` with `--staged` when a staged path starts with `brain/`, `skills-provenance/` or `.agents/skills/`, or is `snapshot.config.json`; CI's `test-windows` also runs it in a second clone made with `core.autocrlf=true`, so a checkout that converts line endings builds the same bytes.

**The style check.** `node scripts/skills-style.mjs` applies the fork's `skills` check (§10.3 item 1) to `brain/` unchanged, with its messages, and runs in `pretest`. The leak check scans `brain/` and `skills-provenance/` like any tracked path; `scripts/leak-allow.txt` holds the fork's `brain/` entries.

**A rule is cited by its name** (CC-757, [0189](../decisions/0189-corrections-to-the-rules-block-join-0-25-0-and-the-smaller-block-waits-until-after-1-0-0.md) §5). A skill or a template that cites a trust rule of the brain's `AGENTS.md` writes the rule's bold lead, whole and without its final period: `AGENTS.md, Decision gate`, never `AGENTS.md rule 6`. `tests/rule-names.test.mjs` fails on a rule cited by its number in `brain/` or `templates/`, and on a name that the rules block doesn't have. A rule that gets a new lead changes in the skills that cite it, in the same PR. A numbered list of a file's own may be cited by number: its phrase is listed in that test.

**The old checks go.** `scripts/vendor-skills.mjs`, `tests/skills-vendor.test.ts` and CI's `vendor-skills.mjs --check --online` steps are removed. The daily integration check keeps running (§11) until the owner retires it (§9.12; CC-668 and CC-671 did) and loses its `--release` gate; its `tested.commit` is set only while the package copy's `source.repository` is the fork's.

### 9.14 Four skills that follow a general one (CC-735, 0.25.0)

**Until 0.25.0.** From 0.26.0 none of the four is a skill of its own (§9.15). The credits stay, and name where each text is now.

`brain-grilling`, `brain-to-questionnaire`, `brain-research` and `brain-wait-what` are written for the brain from the general skills `grilling` (with `grill-me`), `to-questionnaire`, `research` and `wait-what` of mattpocock/skills ([0188](../decisions/0188-the-scope-review-of-0-25-0.md) §8). What they do is in [thinking.md](thinking.md).

- **Name:** `brain-` and the general skill's own name, so the names stay disjoint (§4) when a user has both. The description of the two a user could mean either way, grilling and research, says that in the brain's folder it takes the general one's place.
- **Attribution:** `skills-provenance/NOTICE.md` names the skill each one follows, and `LICENSE` holds its licence. They were read at the commit `upstream.json` already records, so it doesn't move (§9.12).
- **Targets:** `brain` only. `linked_repo` doesn't change.
- **One text, in English** ([0181](../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §6). The phrases a user says are in both languages in `PHRASES` (`src/text/words.ts`), and a test holds each description to them.

### 9.15 Twelve skills instead of nineteen (CC-786, 0.26.0)

[0195](../decisions/0195-twelve-skills-in-one-repository.md) §1 to §3 as amended by [0202](../decisions/0202-compare-the-skill-phrases-after-0-26-0.md). The table maps the 0.25.0 prompts to their destinations. The live comparison of skill selection is deferred to CC-817.

**What a request reads gets no longer.** A merged skill's `SKILL.md` says what all its requests share and names one reference for each, so a review doesn't read how to adopt a plan. For each request, the rules block, `SKILL.md` and the reference it names add up to no more words than in 0.25.0, by more than the phrase that was added here (`tests/twelve-skills.test.mjs`). **One exception:** a request that names a place ("where do we stand with Harbor") reads `references/place.md` too, at most 385 words more. That is a step 0.25.0 didn't have: it opens the place's brief first ([0198](../decisions/0198-name-a-place-and-the-agent-opens-its-brief-first-and-says-what-it-lacks.md)).

| 0.25.0's skill | Its text goes to |
|---|---|
| `brain-ingest` | stays. Gains a command for a Word file the user names, and for one in a linked repo (#901, item 74) |
| `brain-apply` | stays. After "forget", the reply says what a note can still repeat, and that the note's own file stays, archived (#901, item 140) |
| `brain-query` | stays. Gains `references/grilling.md`, `references/questions.md` and `references/research.md` |
| `brain-catch-up`, `brain-setup`, `brain-howto`, `brain-sync`, `brain-weekly-review`, `brain-reflect`, `brain-repos` | stay. Only names of other skills change, and the descriptions of the table below |
| `ultimate-assistant` | `brain-tasks`: its session is `references/review.md`; its seven references keep their names |
| `brain-workflow` | `brain-tasks`: its `SKILL.md` is `references/folder-work.md`; its `references/where-things-go.md` is `references/folder-places.md`, since `ultimate-assistant` has a file with that name; the other five keep theirs |
| `brain-workflow-adopt` | `brain-tasks`: its `SKILL.md` is `references/adopt.md`; its `references/input.md` is `references/adopt-input.md` |
| `brain-connect-notion` | stays. Its procedure is `references/connect.md` |
| `brain-notion-change` | `brain-connect-notion`: Migrate is `references/migrate.md`, Check is `references/check.md`, and its three references keep their names. **Change, the product's own design, is no longer a skill:** it is [docs/changing-the-notion-design.md](../docs/changing-the-notion-design.md). "Add a property to Projects" says so, and lets the agent do no more in the user's space than 0.25.0's skills did: a view or a template, and a property only on a database of theirs that the brain may write (0138 §1) |
| `brain-grilling`, `brain-to-questionnaire`, `brain-research` | three pages in Notion's Skills, in English and Spanish, for any AI ([thinking.md](thinking.md)). In the brain's folder the phrase opens `brain-query`, whose reference also uses what a page can't: citations, the saved Document, the Inbox row |
| `brain-wait-what` | one line of the rules block, "How to reply" |

**Which description holds each phrase.** Each phrase that a 0.25.0 description had is in exactly one description, and so is each one the release added:

| Phrase | Its description |
|---|---|
| all of `ultimate-assistant`'s, `brain-workflow`'s and `brain-workflow-adopt`'s | `brain-tasks` |
| "connect this folder" («conecta esta carpeta»), from CC-781 | `brain-tasks` |
| "what has no place?" («¿qué no tiene lugar?»), from CC-778, beside "place them" | `brain-tasks`. The steps are still brain-catch-up's `references/places.md` |
| "what's ready for me to review?", "that's good, mark it done", from CC-779. It says that a task goes to To review, never to Done | `brain-tasks` |
| "approve this process", "I no longer approve …", from CC-780 | `brain-tasks` |
| all of `brain-notion-change`'s, and "take my brain back to 0.25.0" («lleva mi cerebro de vuelta a la 0.25.0»), from CC-772 | `brain-connect-notion` |
| the English ones of `brain-grilling`, `brain-to-questionnaire` and `brain-research`. Their Spanish ones are in its body, since a description has 900 characters at most | `brain-query` |
| "take in my changes without asking" («toma mis cambios sin preguntar»), "ask me before you take in my changes" («pregúntame antes de tomar mis cambios»), "undo 3" («deshaz 3»), from CC-768. It says that edits are taken in or asked about, and so does `brain-catch-up`'s | `brain-sync` |
| "make my private copy" («haz mi copia privada»), from CC-784. "Go on without it" stays in the body: it only answers a question of setup | `brain-setup` |
| "wait, what?" and its others | none: the rules answer them, and no skill opens |

Two more become true again. `brain-repos` says that a repo's Factory and its connected work are one thing, and `brain-tasks` names no Project or Area as the place of a folder's work (CC-781).

**A linked folder gets** `brain-query` and `brain-tasks` (`linked_repo`). `brain-tasks` says there which of its requests are for the brain's folder.

**What the upgrade does with the old names:**
1. **The brain's trees and each linked folder:** as §6.2 and §6.3 already say. A skill the new snapshot lacks is retired: its folder goes, and a name in `.brain`'s `skills.names` too.
2. **A skill you made your own stays,** whatever became of the product's. The upgrade names it and says what does its work now: `Your ultimate-assistant stays. The product does that in brain-tasks now.` `data.skills.yours` has it in `replaced_by`, `null` for a skill that is still the product's and for `brain-wait-what`, whose line says that the rules do it. The same line follows a `retired_edited` item. The list is `RETIRED_SKILLS` (`src/lib/own-skills.ts`).
3. **Your own skills, sub-agents, commands, rules and Factories that name an old one** are listed with the new name, and the upgrade goes on (upgrade.md §5.15.1). It says which of them stop working until changed: one that has the path of the old skill's folder, and your own version of a skill that a scheduled job uses. A skill's name is part of the surface from 0.26.0 ([surface.md](surface.md) §1.5).
4. **The schedule is paused, changed, tried and started again:**
   - **Paused.** From before its first write until its end, the upgrade holds the lock of the scheduled runs, `_runs/lock`, so a run that comes due waits for the next quarter of an hour and loses nothing (run-due.md §5.21.3). When a scheduled run is going on, the upgrade writes nothing and stops: `BRAIN_BUSY` (exit 5). `brain upgrade --back` does the same.
   - **Changed.** The computer's entry names no skill: it calls `brain run-due`. Which skills a job needs is the installed version's list (§13.5), so nothing on the computer is rewritten, on macOS or Windows.
   - **Tried.** After the commit, each job with a time is checked as a run checks itself before it starts (run-due.md §5.21.3 step 6): its skill is there, each skill it uses is defined once, yours may run, the agent is found. No agent is started, so it costs nothing. `data.schedule` has one `{ "job", "ready", "reason", "skill" }` for each, `[]` with no schedule. When a check fails, one line says so plainly, and the schedule stays as it was found. "Test my schedule" still makes a real test.
   - **Started again.** The lock goes. The next pass runs the latest time that was missed, if any.

**Older text that names an old skill.** A migration before 0036, a decision, a finished release and a recorded result keep the name they were written with. The migrations' README says which skill does it now. Anywhere else `tests/old-skill-names.test.mjs` fails on an old name, and it lists the places where one may stay:
- the sub-agent `.claude/agents/ultimate-assistant.md`, which a user starts by that name, and `agent:ultimate-assistant/…`, the source written in proposals that exist;
- `.brain-workflow.json` and the lock `brain-workflow.lock`, which are files;
- this section, §8.4, surface.md §2 and the code's one list, `RETIRED_SKILLS`.

**If a chat app can't use a page in Skills** (trial 4 of [0190](../decisions/0190-work-in-notion-with-any-ai-in-0-26-0.md)), 14 skills are shipped, by one separate change:
1. `brain-query`'s `references/grilling.md` and `references/research.md` go back to `brain/brain-grilling/SKILL.md` and `brain/brain-research/SKILL.md` with the frontmatter they had; their phrases leave `brain-query`'s description, and their two rows come back to the Operations table.
2. `references/questions.md` stays in `brain-query`, as 0195 §1 says.
3. The three pages leave `notion/brain-assistant.md` and its Spanish copy.
4. The two lines of surface.md §2 and of `RETIRED_SKILLS` for them go, and the lists of names in the tests.

Nothing else changes: not `brain-tasks`, `brain-connect-notion`, the schedule or the linked folders.

### 9.16 Releases use the product repository alone (CC-789, 0.26.0)

The release builds the managed skills from the product commit that passed preflight. It checks that the committed copy agrees with the source, that the declared CLI range includes the requested version and that the release manifest and files are valid. The snapshot version uses the product version with one added to its major number, so `0.26.0-rc.1` ships `1.26.0-rc.1` and `0.26.0` ships `1.26.0`. That keeps the version above the last shipped fork snapshot, `1.21.0`, and preserves version order for future releases. The manifest identifies the commit of `brain/` in its `source`. The shipped archive keeps the installed snapshot name, format, integrity calculation, original credits and licences. The fork's previous version numbers are historical. The installed CLI reads the bundled copy and its range and integrity as before.

A dry run prints the `Skills:` changelog line for the snapshot it built. A release commits the same bytes with the version and publishes them in npm. The product tag and npm package supply the released snapshot. There is no separate publication or asset to retry, and the product release does not read or write the fork. The archived fork and its already published releases remain available. Upgrading from 0.25.0 and stepping back use the two product packages and the saved record (§8).

## 10. The fork: sentina-pcs-skills (CC-101)

Historical through 0.25.0. Starting in 0.26.0, §9.16 supersedes the fork release steps below.

**What CC-101 delivers:**
- The public repository on GitHub, created only after the user says yes (0059; grill 2026-11-03). It holds the upstream repository's full Git history but isn't a GitHub fork: the account's one GitHub fork of upstream is already used by another collection, so the user chose a standalone repository (2026-11-03). `LICENSE` and `NOTICE.md` carry the attribution.
- Its files and workflows (§10.1 to §10.5).
  - **Creation:** the repository is created with Actions disabled, and upstream's history up to the base is pushed to `main` unchanged, so upstream's workflows never run. Then Actions is enabled and CC-101 applies the protection (§10.3).
  - **Bootstrap:** one PR adds every file of §10.1, `brain/` and the workflows, and removes upstream's `.github/`. It declares `coordinated` with a `Product:` link to CC-101's product PR, and the user merges it. The push-to-`main` CI must succeed on its merge commit before the first release.
  - Every change reaches `main` through a PR.
- Its first snapshot release, `brain-v1.0.0`: `brain/` holds the product's `skills/` as on product `main` when CC-101 runs (the commit is named in the release notes as `Product-skills: <40 hex>`), and `snapshot.config.json` declares `>=0.9.0 <0.10.0`.
- The fork's tooling lives in `tools/`. It is Node (≥ 22.6, the product's floor), with `ajv` and `yaml` as its only dependencies (`yaml` parses skill frontmatter the way the product does).

### 10.1 Layout and attribution

- **`LICENSE`:** upstream's licence file, kept verbatim with its copyright line, plus a line for the fork's own additions.
- **`NOTICE.md`:** the upstream repository URL, a statement that the fork is derived from it, and the rule below for telling local additions from upstream content.
- **`upstream.json`:** `{ "repository": "https://github.com/mattpocock/skills", "commit": "<40 hex>" }`, the upstream commit last merged. Initially it is `a496f5513d4a4cf889bc48e189e579f4b0bdf6aa`, the base CC-97's inventory compared against (the user's choice, 2026-11-03). Upstream-sync PRs moved it until 0.25.0; nothing there moves it now (§10.5).
- **Where content lives:**
  - Operational skills live in `brain/<name>/`.
  - The rest is the fork's own: `tools/`, `schemas/`, `.github/`, and the pages at the top, `README.md` and `CONTRIBUTING.md` (decision 0095) among them.
  - A general skill of another author sits in `third-party/<name>/`, with its origin and licence. There is one, humanizer, and no brain installs it.
  - Until 0.25.0 upstream's content stood in upstream's paths. It left with the general skills (§10.5) and is in the history. The rest of `LICENSE` is upstream's, verbatim, and `NOTICE.md` lists each path and whose it is.
- **`snapshot.config.json`:** `{ "cli": "<range>", "linked_repo": ["brain-query"] }`, no other keys. `cli` is the declared range of the next snapshot release (§2.1 grammar). `linked_repo` lists the operational skills `brain link` installs; each must be a folder in `brain/`. PRs change it.
- **`schemas/skills-snapshot.schema.json`:** a copy of this repo's schema. When the product changes the schema, a coordinated PR updates the copy.
- **`.gitattributes`:** `* -text`, so the bytes in a checkout are the bytes in Git.
- **Leak check:** no credentials, personal paths, emails or brain content anywhere (0014, 0059). The fork's CI runs a copy of this repo's `scripts/leak-check.mjs` as `tools/leak-check.mjs`, with its own allowlist `tools/leak-allow.txt`. The upstream copyright line in `LICENSE` is required attribution, not personal data. It needs no allowlist entry unless a rule matches it.

### 10.2 Building and releasing a snapshot

**Build.** A build script produces the §2 folder from Git, never from the working tree. The source is `brain/` at one commit, and the files of a skill are the Git blobs under `brain/<name>/` at that commit, as `git ls-tree -r` lists them. A symbolic link, a submodule, a file directly in `brain/` or a folder without `SKILL.md` fails the build. The manifest takes:
- `name`: `ultimate-brain-skills`;
- `version`: from the tag, or from `0.0.0-ci.<PR number>` in PR CI;
- `cli` and the `linked_repo` targets: from `snapshot.config.json` at that commit;
- `source`: `repository` = `https://github.com/<GITHUB_REPOSITORY>`, `commit` = the commit built (for a tag, the commit it points to, annotated or not);
- `upstream`: `upstream.json` at that commit;
- files and `integrity`: per §2.2.

The snapshot also carries `LICENSE` and `NOTICE.md` at the top level. Brains receive only skill folders. An operational skill that contains upstream-derived text therefore carries upstream's licence file verbatim as `UPSTREAM-LICENSE.md` inside its own folder (listed in `files`, not linked from `SKILL.md`), so the notice reaches every brain that installs it. `brain-v1.0.0` ships no such file: its skills are the product's own writing.

**Reproducible:** building the same commit and version twice yields byte-identical `snapshot.json` (§2 serialisation) and identical files. The tarball doesn't need to be byte-identical.

**Release.** Pushing a tag matching `brain-v*` runs the release workflow. It refuses, creating nothing and leaving the tag for the user to delete, when:
- the tag isn't `brain-v<SemVer without build metadata>`;
- the commit isn't reachable from `main`;
- CI did not succeed on that commit on `main`;
- a GitHub release with that tag already exists;
- the version isn't higher in precedence than every earlier `brain-v` tag that has a release.

Otherwise it builds the snapshot, validates it (§2.3, with the fork's own implementation and the vendored schema), and creates the release:
- asset `ultimate-brain-skills-<version>.tar.gz`, whose root holds the snapshot folder's entries;
- release notes that start with the message of an annotated tag (`brain-v1.0.0`'s carries the `Product-skills:` line) and end with the lines `Integrity: <integrity>`, `Tarball-SHA256: <hex>` and `CLI: <range>`.

Prereleases (`brain-v1.1.0-rc.1`) are marked as prereleases on GitHub.

**Immutable:** a released tag is never moved or deleted, and its asset never replaced. A fix is a new version. A tag that was refused was never released, so deleting it is allowed. The product side detects a violation (§6.3 rule 4).

### 10.3 The fork's CI on every PR to `main`

Runs on `opened`, `edited`, `synchronize` and `reopened`, including drafts and PRs from other forks. A push to `main` runs the same checks except `impact`, building the snapshot with version `0.0.0-main`; "CI succeeded on that commit" (§10.2) means those four check runs (`skills`, `names`, `snapshot`, `leak`) concluded `success` on it.

**Branch protection** on `main` is applied by CC-101 with the user's `gh` login once the repository exists:
- a PR is required, also for admins, so nothing reaches `main` undeclared;
- the checks `skills`, `names`, `snapshot`, `impact` and `leak` are required;
- **merge commits only**.

The PR's evidence is the output of `gh api repos/<owner>/sentina-pcs-skills/branches/main/protection`. The checks:
1. **`skills`:** the same frontmatter and style rules as this repo's `scripts/build-skills.ts` (name = folder, only `name` and `description`, description ≤ 1024 characters, references one level deep, no capitals for emphasis), for every skill folder in `brain/`.
2. **`names`:** a general skill is any folder outside `brain/` holding a `SKILL.md`. Its folder name and its frontmatter `name` must both differ from every operational skill's. It looks at every folder, though the one left is `third-party/humanizer/` (§10.1). On a clash the user decides whether to rename the operational skill (a `coordinated` PR) or drop the general one.
3. **`snapshot`:** builds and validates the snapshot of the PR's merge commit, with version `0.0.0-ci.<PR number>`.
4. **`impact`:** §10.4.

### 10.4 Impact declaration (every PR)

**Parsing the PR body:**
- Line endings are normalised to LF.
- Each line's trailing whitespace is trimmed.
- Lines inside fenced code blocks and HTML comments are ignored. The PR template lists the options inside a comment.
  - A fence opens and closes with a line of up to three spaces followed by three or more backticks or tildes (CommonMark); an unclosed fence runs to the end.
  - A comment runs from `<!--` to the next `-->`, across lines; an unclosed comment runs to the end. Hiding the declaration that way makes it missing, so the check fails.

**What the body must contain:**
- Exactly one line matching `^Brain impact: (none|compatible|coordinated)$`.
- Any number of lines matching `^Product: https://github\.com/[^/]+/(ultimate-brain|sentina-pcs)/(issues|pull)/[0-9]+$`: the product repository's name before and after its rename ([product-name.md](product-name.md) §9), both accepted from PR #91 of the skills' repository on. With `none` or `compatible` they are allowed and ignored.

**"Operational change":** the diff from the merge base to the PR head (three-dot), renames and deletions included, touches `brain/` or `snapshot.config.json`.

| Value | Meaning | Rule |
|---|---|---|
| `none` | no operational change | fails if there is an operational change |
| `compatible` | operational skills change but keep working with every CLI in the declared range | fails without an operational change; fails if `cli` in `snapshot.config.json` changed |
| `coordinated` | needs a product change: a new CLI command or field, a range change, a renamed or retired skill | fails without a `Product:` line |

The check also fails when the `Brain impact:` line is missing, appears twice, or has another value (including `unassessed`).

It checks the link's form only. The product repo is private, and the fork's token can't read it. The product's daily check followed the link until it was retired (§11).

### 10.5 Upstream changes

**Retired in 0.25.0** ([0188](../decisions/0188-the-scope-review-of-0-25-0.md) §8, U-56). Matt Pocock's general skills leave the public repository, and with them the daily workflow that read his and opened one `upstream-sync` PR, its tools and its tests. A person who wants those skills installs them from [his repository](https://github.com/mattpocock/skills).

What stays: his licence, the credit in `NOTICE.md`, the full history, and `upstream.json` with the commit last merged, which each snapshot's manifest names (§10.2). A brain skill takes newer text of his only through a product PR that credits it (§9.12).

### 10.6 Standalone publication from a product release (from CC-642)

The public repository holds what each product release publishes, with the tools that check it and the credits (§10.1). From 0.25.0 it has no upstream sync and none of Matt Pocock's general skills (§10.5). Its `brain/` at each new `brain-v` tag is a generated copy of the exact product release source. Its `main` isn't moved by a release, so the `brain/` there may be older than the newest tag. Keep earlier release tags and assets as published. Product releases write the copy through the authorized public release ref and tag, without a second skills PR or a direct write to the fork's protected default branch. The tag must contain `brain/` and the config and attribution used to build the asset. The public repository's own PRs keep the names check (§10.3) and the impact declaration (§10.4), and cannot edit the published operational source.

**Version and public asset.** Use a snapshot version higher in precedence than every previous public skills release, including a release the product never vendored. Keep the §9.5 SemVer convention for rename, retirement, addition and range changes, using the last stable standalone snapshot as the comparison base. Candidates use a prerelease of the intended skills version. Advance the prerelease sequence on that base for another candidate, and keep the base at least as high as one already used by a candidate in the same product release series. A stable cut uses the stable version of that base, or a higher base if a later change requires it. Record the chosen skills version with the product release inputs before publication. Publish `brain-v<version>` with `ultimate-brain-skills-<version>.tar.gz` and the §10.2 `Integrity:`, `Tarball-SHA256:` and `CLI:` lines. Name the associated product version and source commit in the release notes. The public tag points to the generated public commit. The manifest's `source.commit` points to the product input from §9.12. Mark candidates as prereleases.

**Cutover and recovery.** Use the product's established release approval and authorized publishing identity. Confirm that the public publication route is ready before the first product cut. Any necessary public workflow or branch-protection change follows the public repo's approval and PR rules. The old fork-only workflow cannot independently publish a tag belonging to this path. A dry run prepares and checks the inputs but performs no external writes. Reuse the product's existing npm and tag publication path, then complete standalone publication from those fixed inputs. Before any external write, retain the exact prepared archive or enough fixed inputs to reproduce it byte for byte, and record the target versions, source commit, expected tag target and archive digest. If a response is uncertain or one destination succeeds first, read back npm, product Git and the public release as applicable. Retry only missing steps using the originally prepared versions, commit and bytes. A matching existing release is complete. A conflicting tag, asset or release, or an unreadable publication state, stops the retry and reports the affected destination and version. Never replace a published tag, version or asset. Report a partially published release as incomplete until both npm and the public release have been verified.

**CC-642 acceptance evidence.** Show the byte-for-byte import comparison and a deterministic staged and committed build on macOS and Windows, with line-ending conversion enabled in at least one checkout. Prove a single skill PR can change the source and build while an independently edited generated folder fails. Test release preparation, development snapshot refusal, candidate and stable version/range selection, and partial publication and retries with local fixtures or mocks. On the release candidate, compare the installed package snapshot with the verified public asset. Exercise the upgrade from the prior published pin and rollback in an isolated brain and check the same snapshot name, correct integrity and restored prior pin.

### 10.7 How `release.mjs` publishes it (CC-642)

**Preparation,** after `release.mjs`'s other checks pass and before any write, in a dry run too:
1. `skills-snapshot.mjs check` passes on `HEAD`. Its range, `snapshot.config.json`'s `cli`, satisfies the product version (§2.1), else the refusal `skills range <cli> excludes <version>: set snapshot.config.json`.
2. **The public releases.** `gh api repos/<owner>/sentina-pcs-skills/releases --paginate` lists every `brain-v` release, the owner being the product repository's. An unreadable list is the refusal `public skills releases unreadable (<error>)`.
3. **The skills version.** The comparison base is the highest stable public release. Its skill names are the folders under `brain/` at its tag and its range is its `CLI:` line. Against the build: a base skill gone is major, a skill added or a changed range is minor, anything else is patch. The candidate base is the base bumped that way, raised to the highest core version of any public prerelease, so it stays above a candidate's release even when that candidate never became stable. A product prerelease takes `<base>-rc.<n>`, `n` one more than the highest published `<base>-rc.` number, else 1; a stable product release takes `<base>`. A version that isn't higher than every public release is refused, `skills version <v> is not above brain-v<w>`. A stable product release always takes a stable skills version.
4. **Names.** The general skills of the public repository's `main` (each `SKILL.md` outside `brain/`, its folder name and its frontmatter `name`; from 0.25.0 only humanizer's, §10.1) don't take an operational name, else the refusal `general skill <path> takes the operational name <name>`. A `SKILL.md` whose frontmatter has no readable string `name` is refused too, since its name can't be checked: `general skill <path> has no readable name`.
5. **The release copy.** `skills-snapshot.mjs` builds it from `HEAD` (§9.13) into a folder under `.git/ub-release/<version>/`, validates it (§2.3), and packs `ultimate-brain-skills-<skills version>.tar.gz` there with `tar -czf -C <folder> <entries>`. `record.json` holds the product version, the source commit, the skills version, the integrity, the tarball's SHA-256, the public tag's expected commit, and the commit's timestamp. A dry run prints `Skills: ultimate-brain-skills <skills version> (<integrity>)` and stops.

**Publication,** from those fixed inputs:
1. **The product.** The release copy replaces `.agents/skills/` and is committed with `package.json`, `package-lock.json` and `CHANGELOG.md`; the CHANGELOG's `Skills:` line names it. Then npm and the product tag, as before.
2. **The public commit.** In a bare repository under `.git/ub-release/<version>/`, the public repository's `main` tree with `brain/` replaced by the release's `brain/`, and `snapshot.config.json`, `LICENSE` and `NOTICE.md` by the product's, is committed during preparation, with the parent `main`'s head, the release checkout's Git identity and the recorded timestamp; `.git/ub-release/<version>/public.git` keeps it and its tag for the retry. Only the annotated tag `brain-v<skills version>` is pushed, never a branch. Its message is `sentina-pcs <version>: the skills of <source commit>`. The package was `ultimate-brain` before 0.25.0, and the tags of those releases say so.
3. **The public release** `brain-v<skills version>`: the tarball, a prerelease when the version has one, and notes ending with `Product: sentina-pcs <version> at <source commit>`, then §10.2's `Integrity:`, `Tarball-SHA256:` and `CLI:` lines.

**The public repository's check of that tag** runs with the tools of its `main`. It takes either package name in the message, and wants the same one in the notes' `Product:` line. The tools from before 0.25.0 know only the old name and refuse the tag, so the PR that teaches them the new one is on that `main` before 0.25.0's first candidate (U-56).

**Retry.** `node scripts/release.mjs <version> --publish-skills` reads `record.json` and the tarball, and reads back npm, the product tag on `origin` and the public tag and release. A step already done with matching values is skipped; a missing one is done with the recorded bytes, an asset missing from a matching release included; a public tag on another commit, or a release whose `Integrity:`, `Tarball-SHA256:` or `CLI:` line differs is a conflict, reported with the destination and version, and nothing is replaced. Until npm, the product tag and the public release all read back, the release is reported `incomplete: <what is missing>` with this command.

## 11. Update awareness

**Retired (CC-668, CC-671; decision [0168](../decisions/0168-where-the-product-s-skills-live.md)).** The daily check that tracked the fork's releases in one product issue, its workflow, its script and its schema are gone: since CC-642 the skills are written in this repository (§9.12), so a skills change is a product PR and there is no fork revision left to track. `task.mjs start` prints no skills line, and `release.mjs` reads no integration issue. What stays is below.

### 11.1 Revisions

- **Tested revision under phases A and B:** the snapshot the product's `main` ships, i.e. its package `snapshot.json`.
  - In phase A, `name` `ultimate-brain` and the package version.
  - In phase B, the fork's `version` and `source.commit`.
  - Each product release from 0.9.0 on records it: the release's CHANGELOG section ends with one line `Skills: <name> <version> (<integrity>)`, which `release.mjs` writes (CC-106). In phase A `<version>` is the version being released: `prepack` regenerates the manifest with it, and the integrity covers the files only, so it is the same as on `main`.
- **From CC-642:** the product release records the manifest it actually ships in the same `Skills:` line. The release tag's package snapshot is the record of what shipped (§9.12).

### 11.4 Credentials

| Job | Credential | Scope |
|---|---|---|
| Fork: release, CI checks | the fork's `GITHUB_TOKEN` | its own repository for its historical tooling |
| Fork: upstream sync (retired in 0.25.0, §10.5: nothing reads this token) | `UPSTREAM_SYNC_TOKEN`, a fine-grained token or GitHub App installation | the fork only; contents, pull requests, issues and workflows write. Workflows write is needed because the pushed upstream commits may touch `.github/`, even though the merge keeps the fork's version. A PR opened with `GITHUB_TOKEN` would not start the fork's CI, so the impact check would never run on it. |
| Product: release | the user's `gh` login, through `release.mjs` | the product repo (§9.16); releases through 0.25.0 also used the fork (§10.7) |

Credentials live only in the repositories' Actions secrets or the user's `gh` login. They are never stored in a file, an issue, a snapshot or a log. A lost credential is recovered by reauthorising (a new token in the secret), never by committing one. A missing or rejected credential is a failed check, never a pass.

## 12. Acceptance tests

### 12.1 CC-100 (product repo, fixture snapshots, no network)

**Fixtures** live in `tests/fixtures/skills-snapshots/`, with synthetic content CC-100 writes:
- **A:** `ultimate-brain-skills 1.0.0`, `cli` `>=0.9.0 <0.10.0`, skills `brain-apply`, `brain-old` and `brain-query` (linked).
- **B:** `1.1.0`, the same range: `brain-apply` changed, `brain-old` retired, `brain-new` added.
- **Invalid:** one snapshot per §2.3 reason id.

Integrity values are computed by the fixtures' generator, not fixed in the spec. Tests inject the package root and the running CLI version through the same seam the installed-package lookup uses (cli.md §5.15), and set `HOME` to a temporary folder.

1. **Range:** comparator parsing and satisfaction, prereleases included; newer and older (§2.1).
2. **Validation:** integrity is recomputed equal for A and B, and each invalid fixture fails with its §2.3 reason id.
3. **`init`:** writes both trees and a lock equal to `{format, installed_by, snapshot}`. An invalid package snapshot refuses with nothing written.
4. **States and guard:** one test per state (§3). The guard (cli.md §5.28) refuses a write command for `invalid`, `incompatible` (both directions, both messages) and `missing`, and a read command (`query`) too. `status`, `lint`, `upgrade` and `recover` run.
5. **`upgrade`:**
   - A→B: files written, `brain-old` removed from both trees, lock updated, `previous_cli` set, commit message names the snapshot.
   - A second run reports `files: []`.
   - B→A with the same name: `SKILLS_DOWNGRADE`.
   - Same version, different content: `SKILLS_SNAPSHOT_INVALID`.
   - `ultimate-brain`→`ultimate-brain-skills`: allowed.
   - Unpinned → pinned. An invalid lock is replaced with `SKILLS_LOCK_REPLACED`.
   - `--dry-run` refuses the same way.
6. **`lint`:** `product-file` against the lock (a newer compatible package reports no drift, plus `skills-update-available`), `skills-lock`, `skills-incompatible`, `skills-unpinned`, `skill-duplicate`, `skill-competing` (each global folder, a broken symbolic link, the plugin entry), and no global checks when `HOME` is empty.
7. **`link`:** copies from the brain's pinned copy, not the package. A drifted file refuses. `.brain` gets `skills`. A retired linked skill is removed. Unpinned uses the package with a warning.
8. **Rollback** (§8): upgrade A→B, revert the commit, run with a version in A's range: state `pinned`, lint exits 0.
9. **Package check** (§12.3).

### 12.2 CC-101 (fork repo)

1. **Build:** a tag builds a snapshot that the fork's validator and the vendored schema accept. A second build of the same commit is byte-identical. Once CC-100 has merged, the PR's evidence also shows CC-100's validator accepting the built folder.
2. **Release refusals:** an existing version, a lower version, a malformed tag, and a commit not on `main` are each refused, with nothing created.
3. **Impact check:** each failing case of §10.4, each passing value, CRLF bodies, and the options inside an HTML comment ignored.
4. **Upstream sync** against a test upstream (retired with it in 0.25.0, §10.5):
   - a new commit opens one PR with `Brain impact: unassessed`;
   - a second run with the same head leaves the body alone;
   - a newer head updates the PR;
   - a conflict closes the PR and opens one issue;
   - rewritten history opens the issue;
   - nothing merges.
5. **Repository rules:** the `names` check fails on a clash; the leak check passes; `LICENSE`, `NOTICE.md`, `upstream.json`, `snapshot.config.json` and `.gitattributes` are present; branch protection requires the checks and allows merge commits only.

### 12.3 Package check (CC-100: `scripts/test-package.mjs`)

In addition to today's checks, the packed tarball:
- contains `.agents/skills/snapshot.json`, valid (§2.3) and compatible with the packed version.

Then:
- `init` from the installed tarball writes a lock whose `snapshot` equals the packed manifest;
- `brain status --json` reports `data.skills.state` `pinned`;
- `lint` passes;
- an immediate `upgrade` reports `files: []`.

### 12.4 CC-106 (product repo, mocked GitHub API, no network)

The update check is retired (§11), and its tests with it. `tests/fixtures/github-mock.mjs` still mocks the fork's releases, history and PRs for the release tests: `tests/scripts-release-gate.test.mjs` covers the release gate and the `Skills:` line.

### 12.5 CC-105 (both repos; product tests with a mocked GitHub API, no network)

**Product tests**, with the mock of §12.4 extended by the fork's release tags, tag objects and assets, and tarballs the tests build from the fixture snapshots of §12.1 (renamed and re-versioned where a case needs it):
1. **Vendoring** (§9.2): `vendor-skills.mjs <version>` writes `.agents/skills/` equal to the release's entries and prints the report line with its added, changed and retired skills. Each refusal of steps 1 to 6 writes nothing: no release, a draft, a missing or doubled notes line, no asset, a tarball whose hash differs, a member with a `..` segment, an invalid snapshot, each mismatch of step 5, and a range that excludes `package.json`'s version (with its message). A failure while writing leaves the old folder.
2. **`--local`:** with a stub `tools/build-snapshot.mjs` in a temporary fork checkout, the built snapshot is vendored as `0.0.0-local`; `--check` passes on it and `--check --online` fails.
3. **The checks** (§9.3): `--check` passes on a vendored release and fails with its reason on an edited skill file (`file-mismatch`), an added file (`unlisted-entry`), a phase A manifest (`name ultimate-brain`), and a `package.json` version the range excludes. `--check --online` also fails on a manifest rewritten to match edited bytes, on a release that doesn't exist, and on an unreachable API (`status unknown`).
4. **No `skills/`** (§9.1): the test fails with its message when Git tracks a file under `skills/`, and passes when it tracks none, whatever untracked files lie there.
5. **Release scripts** (§9.4, §9.8): a version lower than `package.json`'s is refused, except a prerelease of the same version (`0.9.2-rc.1` with `package.json` at `0.9.2`), which passes; an equal one passes the version step; a prerelease vendored snapshot refuses a release without a prerelease part; a failing online check refuses; the `Skills:` line names `ultimate-brain-skills` and its version.
6. **`brain link`** (§9.7, cli.md §5.12): from a snapshot whose `linked_repo` skills are brain-query, brain-workflow and brain-workflow-adopt, link writes the three into both trees, `.brain` `skills.names` lists them, and the block has the workflow paragraph and the extended read-only line. From fixture A (only brain-query linked) the block is byte for byte as before. A `.brain` with `names: ["brain-query"]` gains the two new skills on the next link.
7. **`brain upgrade`** (§9.9): a brain pinned to a phase A `ultimate-brain` snapshot upgrades to an `ultimate-brain-skills` one with the same skill names: the lock switches, `retired` is empty, only differing files are written, and the commit message names the new snapshot. An unpinned brain upgrades to it too.
8. The existing tests, `npm run typecheck`, the leak check and `npm run test:package` pass, the last with the vendored snapshot (offline, the files match the manifest; that the manifest matches the fork's release is the online check of item 9 and §9.3): the packed `.agents/skills/` passes the offline check (§9.3; it holds the fork's `snapshot.json`, `LICENSE` and `NOTICE.md`, and nothing else beside the skills), `init` pins `ultimate-brain-skills`, and an immediate `upgrade` reports `files: []`.

The tests build their tarballs with `tar -czf -C <folder> <entries>`, as the fork does (§10.2), from snapshots `tests/skills-fixtures.ts` writes; that generator and the tests that use it stay. Tests that need a version read it from the vendored manifest: `1.1.0` in this spec is CC-105's expected release, not a literal to assert. In the test product root (`tests/helpers.ts`), the vendored `LICENSE` and `NOTICE.md` are top-level snapshot files, which readers ignore (§2).

**Evidence in the PRs:**
9. **The fork:** CC-105's fork PR passes `skills`, `names`, `snapshot`, `impact` and `leak`; brain-v1.1.0 is released on its merge commit, with `Product-skills: <P>` in its notes and `CLI: >=0.9.2-0 <0.10.0`; `vendor-skills.mjs --check --online` passes on the product branch.
10. **Nothing lost** (§9.10): the `diff -r` against `skills/` on the `main` CC-105 last merged lists only the allowed files.
11. **Upgrade trial** on synthetic brains in an isolated `HOME`, as `eval/acceptance-0.9.0/harness/rollback.mjs` does: a brain made by `ultimate-brain@0.8.1` and one pinned by `ultimate-brain@0.9.1`, both from npm, each upgraded with the packed 0.9.2: `brain status` reports `pinned`, `ultimate-brain-skills` `1.1.0`, and lint has no errors. Then the §8 rollback restores each, and `brain lint` exits 0 with the old CLI.
12. **The integration issue** (§9.11): no change is `unclassified`, and `node scripts/release.mjs 0.9.2 --dry-run` passes the skills gate.

## 13. Your own skills (0.21.0, decision [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §6, [0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §10)

**Status:** contract, written in CC-455 and built in CC-456. It amends §3, §5.2, §6.2, §6.3 and §6.4 above, as §13.10 lists.

Two kinds of skill are yours:
- **a new skill of yours:** a folder in the two trees whose name no product skill has. Nothing here changes it: no upgrade has ever touched it. It follows §13.6, and the surface check reads it ([surface.md](surface.md) §3);
- **your version of a product skill**, which takes the product skill's place (§13.1). The rest of this section is about it.

### 13.1 Your version of a product skill

Your version keeps the product skill's **folder and name**, in both trees, so whatever calls the skill by its name (the rules block, another skill, a scheduled run) finds yours. Its `SKILL.md` says what it is, in the `metadata` map the Agent Skills format keeps for such keys ([specification](https://agentskills.io/specification), read 2026-12-15: "A map from string keys to string values"):

```yaml
---
name: brain-catch-up
description: …
metadata:
  replaces: brain-catch-up
  baseline: "1.9.0"
  unattended: "no"
---
```

| Key | Meaning |
|---|---|
| `replaces` | the product skill it stands in for: always its own folder's name |
| `baseline` | the version of the product's snapshot you last looked at: the one your copy started from, then each one you said you looked at (`brain skills looked`, cli.md §5.52). `none` when yours was never a copy of it (§13.4) |
| `unattended` | `yes` once you said it may run in scheduled runs (§13.5); `no`, or absent, until then |

A folder **is your version** of skill `N` when, in **both** trees, `N/SKILL.md` is a regular file whose frontmatter has `name: N`, `metadata.replaces: N` and a `metadata.baseline` that is a version (§1) or `none`. Anything less is not: it is an edited product skill, and the upgrade asks about it (cli.md §5.15.1). `brain skills own` (§5.52) writes these keys, so nobody has to type them; a skill that has them by hand counts the same. When the two files say different values, `unattended` is `yes` only if both say it, and `baseline` is `.agents/skills`'s.

**The two trees hold the same files.** When they differ, Claude Code and Codex follow different instructions: lint names the first file that differs (§13.3), and an edit is made in both.

### 13.2 The baseline's text: `_skills/<name>.json`

To show what the product changed since your baseline, the brain keeps the product's text of that version. Git's history can't give it: once your version is in place, the product's files of later versions are never written in the brain. So `brain skills own` and `brain skills looked` write one committed JSON file per skill, outside the trees, where no agent loads it as a skill:

```json
{ "format": 1, "skill": "brain-catch-up", "version": "1.9.0",
  "files": [ { "path": "SKILL.md", "sha256": "…(64 hex)", "bytes": 5120, "text": "…" } ] }
```

- `files` is the skill's entry in that version's manifest (§2), each with its `text`, `null` for a file that isn't UTF-8.
- **It is used only when it can be trusted:** `version` equals the skill's `baseline`, and every `text` has its `sha256`. Otherwise, and when it is missing, the baseline's text is **unknown**, and the comparison shows the product's whole text and says why. It is never guessed.
- **Where `own` finds the text** of the version the lock names, file by file, each accepted only with the lock's `sha256`: a file of either tree, then the package snapshot, then the versions of that path in the brain's Git history. With a file found in none, no record is written, and the baseline's text is unknown until the next `looked`.
- With `baseline: none` there is no record.

### 13.3 The pin with your version in place

The lock doesn't change: it names the product's whole snapshot, and no key is added to it. A pinned skill is in one more state of its own, **replaced by yours**, read from the two `SKILL.md` files (§13.1):

- **§3's states skip it.** Row 5 (`drift`) and lint's `product-file` don't compare the files of a skill replaced by yours, so a brain with one is `pinned`. Row 4 (`missing`) stays as it is: it only asks whether `SKILL.md` is there. So the pin guard (cli.md §5.28) reads no more than before.
- **If you delete your version,** the skill is `missing`, and `brain upgrade` writes the product's, as for any missing skill.
- **`brain status`** lists them in `data.skills.yours`: `[ { "name", "baseline", "behind", "unattended" } ]`, sorted by `name`, `[]` when there are none. `behind` is `true` when the product's files of that skill in the package snapshot differ from the baseline's record, `false` when they are the same, and `null` when the baseline's text is unknown or `none`, or the package snapshot is invalid or has no such skill.
- **Lint rule `own-skill`** (warning, path = the folder): the `metadata` is there in one tree only, or `baseline` isn't a version or `none` (`<path> says it replaces <N>, but <reason>: run brain skills own <N>`); `replaces` names another skill than its folder (`<path> says it replaces <N>, but a version of yours stands in for a product skill only in the folder <N>: rename it, or take out replaces`); or the two trees differ (`your <N> isn't the same in both trees: <first file>; copy the one you mean over the other`).

### 13.4 Two skills with one name

Two skills have one name when a skill that isn't your version of the other (§13.1) has the folder or the frontmatter `name` of a product skill. **Both are reported, and neither is taken:** the program never picks one, merges them or removes one. Names are compared without case here, on every system, since the file systems of macOS and Windows make one folder of `Brain-Notes` and `brain-notes`.

| Where they meet | What is said |
|---|---|
| A folder `N` of yours, and the release being installed **starts to ship** `N` | the upgrade stops before it writes anything (cli.md §5.15.1, `name_taken`) |
| Another folder of the two trees whose `SKILL.md` has `name: N` | the same stop when the release starts to ship `N`; when `N` was pinned already, lint's `skill-duplicate` error, which names both: `<path> and <tree>/<N> both define the skill <N>, and neither is your version of the other: rename one, or remove it`. The upgrade then updates the product's `N` and leaves the other as it is |
| A scheduled job needs `N` | the run doesn't start (§13.5) |
| A global copy | as §5.2: `skill-competing`, a warning |

**Your three ways out of `name_taken`,** each of which keeps your text:
1. **Yours stands in for the product's:** `brain skills own N`. Your text stays as it is, with `baseline: none`, since yours was never a copy of it. A skill of yours that has the name in another folder, or in another case, moves to the folder `N`.
2. **Both, under two names:** rename your folder in both trees, and its `name`.
3. **The product's:** `brain skills product N`, which takes every folder of yours with that name out of the trees. Your version stays in Git (§13.9).

### 13.5 Scheduled runs

**Your version runs in a scheduled job only after you said so, once, for that skill.** A scheduled run has nobody to notice that a changed instruction went wrong. The agent asks when it makes your version, in the same message as the rest: "Use your version in scheduled runs too?". `brain skills own <N> --unattended yes` keeps the answer, and `no` takes it back. The yes is for the skill: a later edit of yours, or an upgrade, doesn't ask again.

`run-due`'s preflight (cli.md §5.21.3 step 6) checks the skills of its job, after `skill-missing`:

| Job | Its skills |
|---|---|
| `catch-up` | brain-catch-up, brain-ingest, brain-sync, brain-apply, brain-query |
| `weekly-review` | brain-weekly-review, brain-sync, brain-reflect, brain-query, brain-tasks (ultimate-assistant before 0.26.0) |

- One is your version without `unattended: "yes"` → the run is `not-run`, reason `skill-not-allowed`, with the key `skill`. `status` says it (cli.md §5.2, `run-problem:<job>`): `The catch-up at <when> didn't run: your version of <skill> isn't allowed in scheduled runs yet; say "let my <skill> run on schedule".`
- One has a second definition in the two trees (§13.4) → `not-run`, reason `skill-duplicate`, with the key `skill`: `The catch-up at <when> didn't run: two skills are named <skill>; say "check my skills".`

Everything else that bounds a scheduled run holds for your version as for the product's: the job's write list, the governing commands it may not run (cli.md §4.2), the run ledger and the outcome line, without which the run is `failed`.

### 13.6 How a skill of yours reads the brain and proposes to it

A skill of yours, or a Factory's, works **as a product skill does, through the listed surface** ([surface.md](surface.md)), and has no other way in:
- **It reads** with `brain query --candidates`, `brain query --read` and `brain recall`, which apply the eligibility rule ([eligibility.md](eligibility.md) §2). A file it opens or greps itself is never evidence.
- **It adds** with `brain note new`: the note lands as `draft` (0003).
- **It changes** existing knowledge with `brain proposal new`: you decide it in the session, and `brain apply` makes the change.
- **It writes nothing else:** not a note's file, `index.md`, the log, a view, the trees of another skill or a row of Notion that the brain owns.

The commands enforce what they can (a draft, a proposal's passages, what is withheld). That the skill uses them is an instruction, checked by lint's "a change nobody agreed" (cli.md §5.10.1) and not by a lock.

### 13.7 Linked folders

`brain link` installs brain-query and the workflow skills in a linked folder. **There it always installs the product's version,** also when yours stands in for it in the brain: a linked folder may be shared with other people, and your version may hold private instructions. With your version in the brain, the files come from the package snapshot, which must have the lock's `name`, `version` and hashes for that skill; otherwise `link` refuses with `SKILLS_SNAPSHOT_MISSING`, whose message already says to run `brain upgrade`. `link` says it in one line: `brain-query here is the product's; your version stays in your brain.`, and lists them in `data.skills.yours`.

### 13.8 What a complete edition installs through

This section is the seam of 0116 §10, and there is no other. A package of more skills installs them as skills of yours: new names, or a version that `replaces` a product skill, in both trees, on the listed surface. It writes no product-owned file, no lock and no record of another package, and the core treats its skills as yours in every rule above: never overwritten by `brain upgrade`, asked about when a name meets another, checked against the surface. Updating them is that package's work. The core never asks whether such a package is there, and works the same without it.

### 13.9 Recovery, the same on macOS and Windows

Every step below is a `git` or `brain` command that reads the same in every shell, with `/` in its paths.

| What happened | What is kept, and the way back |
|---|---|
| The upgrade stopped (`UPGRADE_NEEDS_YOU`) | nothing was written: your files, the lock and Git are as they were. Answer each item, commit, run `brain upgrade` again |
| A name collision, and you kept yours | your files are byte for byte yours, with the three `metadata` keys added (and the folder and `name` put right, if they differed); the upgrade's commit doesn't hold them, so `git revert <upgrade commit>` leaves them in place |
| You took the product's version and want yours again | `brain skills product` names the commit that has yours: `git checkout <commit> -- .agents/skills/<N> .claude/skills/<N>`, then commit. The skill is your version again if it was before, else `brain skills own <N>` makes it so |
| You want the product's again | `brain skills product <N>` |
| You rolled back to a CLI older than 0.21.0 (§8) | your version stays on disk and in use. That CLI doesn't know `replaces`: its lint reports `product-file`, and **its `brain upgrade` would overwrite your version**, so don't run it there; `_skills/` and the commit hook's second check (cli.md §5.52.2) are ignored |

### 13.10 What CC-456 changed elsewhere

A rule lives in one place: the sections above, and the files named here, which point at it.

| Section | Change |
|---|---|
| §3, §6.4; cli.md §5.10, §5.28 | a skill replaced by yours is left out of `drift` and `product-file`; `data.skills.yours`; lint's `own-skill`; `skill-duplicate`'s message (§13.3, §13.4) |
| §6.2; cli.md §5.12 | §13.7 |
| §6.3; cli.md §5.15 steps 2a, 3 and 3a | the stop of cli.md §5.15.1 comes first, and the folders it names are never written; a retired skill's folder is removed only when nothing in it is yours; the lock's `installed_by` (cli.md §5.15.1, "The recorded version") |
| §8 | the last row of §13.9 |
| cli.md §3.5 | the codes `UPGRADE_NEEDS_YOU`, `SKILL_NOT_FOUND`, `SKILL_TREES_DIFFER`, `SKILL_NOT_COMMITTED`, `SKILL_VERSION_MOVED`, `SKILL_EDITED`, `MIGRATION_RECORD_INVALID` |
| cli.md §4.1, §4.2 and `src/lib/command-lists.ts` | writing: `skills own`, `skills looked`, `skills product`, `skills check`, `migration record`; reading: `skills changes`, `migration show`. Refused while a job runs: `skills own`, `skills looked`, `skills product`, `migration record`. Allowed: `skills check`, which the commit hook of a job's own commit runs |
| cli.md §5.21.1, §5.21.3 | the two reasons of §13.5 |
| schema.md §2's tree, with `src/lib/carried-text.ts` and every list of the brain's own folders | `_skills/<name>.json` (§13.2) and `_migrations/<NNNN>.json` (cli.md §5.53), both committed: in no pack, problem report or answer. A test holds the tree to the list |
| `spec/schemas/` | [skill-baseline.schema.json](schemas/skill-baseline.schema.json) (§13.2) and [migration-record.schema.json](schemas/migration-record.schema.json) (cli.md §5.53), with examples in `spec/examples/skills/` |
| cli.md §5.45.3 | the hook's second check (cli.md §5.52.2), and the SHA-256 of 0.20.0's hook among the earlier versions |
| `templates/brain/AGENTS.md`, "Product files and findings" | "Never edit them" gains the way to your own version: `brain skills own <name>` |
| `notion/migrations/README.md` | a migration's steps each say their undo (cli.md §5.53) |

### 13.11 Acceptance tests (CC-456)

On the fixture snapshots of §12.1, each on macOS and Windows (the Windows CI job):
1. **Your version across an upgrade that changed the product's:** A→B with `brain-apply` replaced by yours: both folders byte for byte as before, the report names the changed files, `behind` is `true`; `skills changes` shows the difference from the baseline's text; after `skills looked` the baseline is B's and `behind` is `false`.
2. **The upgrade's questions,** one test per kind of cli.md §5.15.1: each stops with nothing written (the tree, the index and `HEAD` compared), and passes after each of its answers. A file that differs only in line endings, a `.DS_Store` and the sandbox leftover (§6.4) ask nothing.
3. **A name collision (CC-563):** a skill of yours named `brain-new` before A→B: the upgrade stops; `own` keeps its bytes but the three keys; `product` installs B's and the command it prints brings yours back; a rename leaves both; `Brain-New` collides too; a revert of the upgrade keeps yours.
4. **Two skills with one name** in two folders: both named, neither changed by the upgrade.
5. **The state:** `pinned` with a skill replaced by yours; `metadata` in one tree only is an edit; a deleted version is `missing`, and the upgrade writes the product's.
6. **The baseline's text** from a tree, from the package, from Git's history, and unknown; a changed record is unknown.
7. **Scheduled runs:** not started without the yes, started with it, not started with two definitions.
8. **The commit check** (cli.md §5.52.2): an edit to a product skill is refused with the way to your own; the upgrade's own commit, its revert, your version and a brain with no valid lock pass; a CLI without the command stops no commit.
9. **`link`** with brain-query replaced by yours writes the product's files.
10. **The version check** (cli.md §5.2) and **the migration's record** (cli.md §5.53), a test per state.
