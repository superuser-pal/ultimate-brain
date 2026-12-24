Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.24 `brain recover` (0055, 0158, capture-and-review §7.11)

```text
brain recover
```

**Language** ([language.md](../language.md)): the result and every `RECOVERY_NEEDED` message are in the brain's language; `outcome` and each path's `reason` stay English. A place in Git that has no path (the staging area, the last commit) is named in the brain's language, in `details.paths` too.

Finishes or rolls back each interrupted journaled write, oldest first, and puts back what a failed write couldn't (§5.24.1). **It undoes only what it can prove the interrupted write left, it checks everything before it changes anything, and it says `restored` only after it has read the result back.** Anything else stays as it is, with the journal, and the answer is `RECOVERY_NEEDED`.

**The journal.** `_journal/<op>.json` is `{ op, written, entries }`, written before the first file. Each entry is `{ path, hash, new, removed }`:

| The write | `hash` | `new` | `removed` |
|---|---|---|---|
| creates a file | the SHA-256 of the bytes it will hold | `true` | left out |
| changes a file | the same | `false` | left out |
| adds its lines to the month's log | the same, for the whole log with those lines added | `true` when the month has no log yet | left out |
| removes a file | `null` | `false` | `true` |

A `null` `hash` without `removed` is from a journal written before 0.21.0. It proves nothing about the file. `path` is relative to the brain, with `/` on every system. `op` is `op-` and 8 hexadecimal digits, and is the file's name.

**A journal of earlier text.** A write with no journal (§3.6) whose files couldn't all be put back leaves `{ op, written, kept }` instead. Each entry of `kept` is `{ path, hash, before }`: the hash of what the write left, and the file's text before it, `null` when there was none. A file that isn't UTF-8 has `before_base64` in place of `before`. The earlier text is there because it may never have been committed. Recovery of it reads no Git, and works in a brain that isn't in one.

**Git ignores the journal folder.** Each write of a journal puts a `.gitignore` holding `*` in `_journal/` first, and it goes when the folder goes. So the user's own `git add -A` before `brain recover` never commits earlier text, in a new brain or an older one, with no upgrade. No command looks for a journal through Git. One that was committed before 0.21.0 still recovers; its removal then shows as a change to commit.

**Three answers to every read.** The journal folder, each journal, the Git history, the last commit, the staging area and each file are *there*, *not there* or *unknown*. Only the system's own "no such file", or a Git command that succeeded and listed nothing, means *not there*. Everything else (no permission, a folder or a symbolic link where a file should be, a Git command that failed) is *unknown*, and unknown stops recovery before any change.

**The check, over every path of every journal, before the first change:**

1. A journal that can't be read, isn't in the form above, or names a path outside the brain (`..`, an absolute path, a drive letter, a backslash) is unknown.
2. A commit with the trailer `Op: <op>` exists: the work is kept, its paths are not checked, and only the journal goes (`committed`).
3. A path whose file and staging area are both as the last commit has them needs nothing, whatever the journal says of it.
4. Any other path is undone only when the file is exactly what the entry says the write left (the same bytes, or not there for a removal), the last commit has the file when the entry isn't `new` and lacks it when it is, and the staging area holds either the last commit's version or the write's own.
5. One path that fails step 4 stops everything: no path of any journal is restored.

For a path of `kept`, the check is: it holds its earlier text (nothing to do); it holds exactly what the write left, or isn't there (put back); anything else stops everything, as in step 5. A missing file is put back here because the only copy of its earlier text is in the journal.

**The undoing.** A path the last commit has goes back to it in the folder and the staging area (`git restore --source=HEAD --staged --worktree`); a new one is unstaged and removed, with the folders it leaves empty. Paths are literal: a `*` or `[` in a name matches only itself. A path of `kept` gets its earlier text back, or is removed when it had none. Each file is checked again to be inside the brain just before it is removed or written. Then every path is read again. Only when all are as they were (as the last commit has them, or with their earlier text) is the journal deleted, last, and the operation reported (`restored`, printed as `RECOVERED <op> (restored)`). An interrupted recovery is run again: what is already back needs nothing. A second call does nothing.

**It runs with a `brain.json` that isn't valid JSON**, as `brain upgrade` does: that upgrade may have left the journal, and nothing here reads the settings.

**Result.** `data` = `{ recovered: [{ op, action }] }`, with `action` `committed` or `restored`; an empty list when there is nothing to do.

**When it stops:** `RECOVERY_NEEDED`, with every journal kept. `details` = `{ op, outcome, paths: [{ path, reason }] }`. `op` is `null` when the journal itself can't be read.

| `outcome` | Meaning |
|---|---|
| `not-restored` | read, and not as it was before the write: `paths` names each one |
| `unknown` | something couldn't be read, so nothing is claimed about it: `paths` names what |

| `reason` | The path |
|---|---|
| `changed` | holds something that is neither the write's nor the last commit's: a later edit, or a removed file made again |
| `missing` | isn't there, and the write didn't remove it |
| `staged` | has something else in the staging area |
| `committed-since` | was committed, or taken out of Git, since the write began |
| `no-proof` | is in an older journal that doesn't say what the write left, and differs from the last commit |
| `not-undone` | is still the write's own after a restore that failed |
| `still-staged` | is back, and the version of the failed `upgrade` or `pack` is still in the staging area (§5.15, Uncommitted work item 9; §5.48.4; never from `recover`) |
| `unreadable` | couldn't be read |

The message names the paths and the two ways on, and never quotes a file. For `not-restored`: put each named file back as the last commit has it (after copying out what is worth keeping) and run `brain recover` again, or delete the journal to leave every file as it is now. For a journal of earlier text the first way is to remove the file, after copying out what is worth keeping, and run `brain recover` again: the earlier text is in the journal, not in the last commit. For `unknown`: make it readable and run it again.

**The other commands.** Every command refuses with `RECOVERY_NEEDED` while a journal waits, and also while `_journal/` is there and can't be read: an interrupted write can't be ruled out. `status-line`, `secrets scan` and `run-due` keep working, as before, and treat the two alike (`recovery needed`, and `not-run` with `recovery-needed`).

#### 5.24.1 When a write fails (0.21.0, 0158 §4)

**What failed and what became of the files are two facts, and the command says both.** It holds for every write of several files: a batch of notes (§3.6), a journaled write (`cleanup apply` and `undo`, `factory overview --written`, `sync apply` with review decisions), `source extract`, a workflow write, `pack`, `brain upgrade` (§5.15), `skills own`, `looked` and `product` (§5.52), and `brain link` (§5.12). Each puts its files back under the rules above (it undoes only what it wrote, checks every path first, and reads the result back), then reports one of these:

| The files | What the command says | What it leaves |
|---|---|---|
| all back, and read to be so | the first error with its own code when it has one (`WRITE_CONFLICT`), otherwise `INTERNAL`: `The write failed and was rolled back: <the first error>`, `details` `{ outcome: "restored", cause }` | nothing |
| some not back, or unknown | `RECOVERY_NEEDED`: `The write failed: <the first error>.`, then each path and its reason, then what to do | the journal |
| some not back, or unknown, and the journal couldn't be written | `INTERNAL`, the same words, and that nothing holds other commands back, since no journal does | the files as they are |

`details` of the last two is recovery's own, `{ op, outcome, paths }`, with `cause` `{ code, message }`, the first error. `op` is `null` when no journal was left. **`rolled back` is never said of a file that wasn't read afterwards.**

- **The journal is the evidence, and it holds other writes back.** A journaled write keeps the one it had. A write without one leaves a journal of earlier text, only in this case, so an ordinary write costs nothing more. Every other command then refuses with `RECOVERY_NEEDED` until `brain recover` has put the rest back.
- **Work that was committed stands.** When the failure came after the commit with the `Op` trailer, recovery finds it: the command ends as if nothing had failed, and nothing is done twice.
- **Running it again.** After `brain recover` the same command starts from the files as they were. What an earlier item already committed or recorded isn't repeated: `cleanup apply` plans again from the brain, and `sync apply` continues its plan (§5.14.3).
- **`brain upgrade` and `brain skills` leave the journal of earlier text.** They keep each file's bytes from just before it was replaced, an edit nobody committed included, and write a journal only when not all are back. `brain recover` runs whatever the pin says, so a brain with half an upgrade's skills recovers with the CLI that is installed then. After it, or after the journal is deleted as its message says, `brain upgrade` starts again: its own journal never holds it back for good. A CLI older than 0.21.0 can't read this journal: its `brain recover` says so, changes nothing, and names the file.
- **A linked folder gets no journal.** It isn't a brain: `brain recover` doesn't run there, and a file with earlier text doesn't belong in someone's repository. Nothing the user wrote is at stake either, since `brain link` writes its own files and keeps the rest of `AGENTS.md` and `CLAUDE.md` in the new text. So the answer is `INTERNAL` with `op` `null`, the named paths, and one next step: the `brain link` command that finishes the work (§5.12 step 4).
- **What isn't a file isn't claimed.** Folders the write created are removed when they are empty. One that can't be removed stays, empty, and isn't named. On macOS and Windows, where `Brain-Notes` and `brain-notes` are one folder, a folder of files put back may keep the new spelling.
- **A command of several items stops.** After a write whose files aren't all back, `cleanup apply` tries no further item (§5.38).
