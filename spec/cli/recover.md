Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.24 `brain recover` (0055, 0158, capture-and-review §7.11)

```text
brain recover
```

Finishes or rolls back each interrupted journaled write, oldest first. **It undoes only what it can prove the interrupted write left, it checks everything before it changes anything, and it says `restored` only after it has read the result back.** Anything else stays as it is, with the journal, and the answer is `RECOVERY_NEEDED`.

**The journal.** `_journal/<op>.json` is `{ op, written, entries }`, written before the first file. Each entry is `{ path, hash, new, removed }`:

| The write | `hash` | `new` | `removed` |
|---|---|---|---|
| creates a file | the SHA-256 of the bytes it will hold | `true` | left out |
| changes a file | the same | `false` | left out |
| adds its lines to the month's log | the same, for the whole log with those lines added | `true` when the month has no log yet | left out |
| removes a file | `null` | `false` | `true` |

A `null` `hash` without `removed` is from a journal written before 0.21.0. It proves nothing about the file. `path` is relative to the brain, with `/` on every system. `op` is `op-` and 8 hexadecimal digits, and is the file's name.

**Three answers to every read.** The journal folder, each journal, the Git history, the last commit, the staging area and each file are *there*, *not there* or *unknown*. Only the system's own "no such file", or a Git command that succeeded and listed nothing, means *not there*. Everything else (no permission, a folder or a symbolic link where a file should be, a Git command that failed) is *unknown*, and unknown stops recovery before any change.

**The check, over every path of every journal, before the first change:**

1. A journal that can't be read, isn't in the form above, or names a path outside the brain (`..`, an absolute path, a drive letter, a backslash) is unknown.
2. A commit with the trailer `Op: <op>` exists: the work is kept, its paths are not checked, and only the journal goes (`committed`).
3. A path whose file and staging area are both as the last commit has them needs nothing, whatever the journal says of it.
4. Any other path is undone only when the file is exactly what the entry says the write left (the same bytes, or not there for a removal), the last commit has the file when the entry isn't `new` and lacks it when it is, and the staging area holds either the last commit's version or the write's own.
5. One path that fails step 4 stops everything: no path of any journal is restored.

**The undoing.** A path the last commit has goes back to it in the folder and the staging area (`git restore --source=HEAD --staged --worktree`); a new one is unstaged and removed, with the folders it leaves empty. Paths are literal: a `*` or `[` in a name matches only itself. Then every path is read again. Only when all are as the last commit has them is the journal deleted, last, and the operation reported (`restored`, printed as `RECOVERED <op> (restored)`). An interrupted recovery is run again: what is already back needs nothing. A second call does nothing.

**Result.** `data` = `{ recovered: [{ op, action }] }`, with `action` `committed` or `restored`; an empty list when there is nothing to do.

**When it stops:** `RECOVERY_NEEDED`, with every journal kept. `details` = `{ op, outcome, paths: [{ path, reason }] }`. `op` is `null` when the journal itself can't be read.

| `outcome` | Meaning |
|---|---|
| `not-restored` | read, and not as the last commit has it: `paths` names each one |
| `unknown` | something couldn't be read, so nothing is claimed about it: `paths` names what |

| `reason` | The path |
|---|---|
| `changed` | holds something that is neither the write's nor the last commit's: a later edit, or a removed file made again |
| `missing` | isn't there, and the write didn't remove it |
| `staged` | has something else in the staging area |
| `committed-since` | was committed, or taken out of Git, since the write began |
| `no-proof` | is in an older journal that doesn't say what the write left, and differs from the last commit |
| `not-undone` | is still the write's own after a restore that failed |
| `unreadable` | couldn't be read |

The message names the paths and the two ways on, and never quotes a file. For `not-restored`: put each named file back as the last commit has it (after copying out what is worth keeping) and run `brain recover` again, or delete the journal to leave every file as it is now. For `unknown`: make it readable and run it again.

**The other commands.** Every command refuses with `RECOVERY_NEEDED` while a journal waits, and also while `_journal/` is there and can't be read: an interrupted write can't be ruled out. `status-line`, `secrets scan` and `run-due` keep working, as before, and treat the two alike (`recovery needed`, and `not-run` with `recovery-needed`).
