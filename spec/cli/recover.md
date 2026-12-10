Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.24 `brain recover` (0055, capture-and-review §7.11)

```text
brain recover
```

Finishes or rolls back each interrupted journaled write, oldest first. For `_journal/<op>.json`: if a commit with the trailer `Op: <op>` exists, the work is kept and only the journal is deleted (`committed`); otherwise each listed path goes back to the last commit (`git restore --source=HEAD --staged --worktree -- <path>`), each listed new path is removed, and the journal is deleted last (`restored`, reported as `RECOVERED <op>`). Before restoring, every journaled path is checked: a path whose content is neither the operation's own write (the `hash` in the journal) nor the last commit was changed by someone since, and recovery stops with `RECOVERY_NEEDED` naming it, leaving the journal and the file as they are. An unreadable journal file is named the same way. Every step is idempotent, so an interrupted recovery is run again. Restoring puts both the index and the worktree back to the last commit (`git restore --source=HEAD --staged --worktree`), so a commit that failed after `git add` leaves nothing staged; new paths are unstaged and removed. If a step fails the journal is kept and every command keeps refusing with `RECOVERY_NEEDED`. `data` = `{ recovered: [{ op, action }] }`; an empty list when there is nothing to do.
