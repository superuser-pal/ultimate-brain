# The schedule's test

The prompt `test the schedule unattended`, which `brain schedule test` starts the way a scheduled run starts: through the computer's scheduler, with the scheduled run's sign-in, tools and limits (spec/cli/schedule.md §5.21.12). Nobody is there. It checks, with read-only tools, that a scheduled run would have what it needs. **It changes nothing:** no file in the brain or anywhere else, no commit, no push, nothing in Notion. It is not a catch-up: read no input, apply nothing, publish nothing, write no log line.

1. **Tools.** Run `brain status --json`, then `git status --short`, then read `brain.json` with the Read tool. If any of the three is refused or blocked, the tools check failed: name the one.
2. **Notion.** Make one read with the Notion tool: a search for the word `Brain`. No Notion tool, or a call that fails: the notion check failed. A Notion write is never part of it.
3. **Backup.** Run `git ls-remote origin HEAD`. It fails, or there is no `origin`: the backup check failed.

A check you couldn't make (it timed out, or you aren't sure) is `unknown`, never `passed`. End with exactly these three lines, in this order, each with one short sentence of what you saw:

```text
Check tools: <passed|failed|unknown>. <sentence>
Check notion: <passed|failed|unknown>. <sentence>
Check backup: <passed|failed|unknown>. <sentence>
```

The sign-in is read by the product from how the run started; never write a line for it. Never print a token, a path's contents or a Notion reply in a sentence.
