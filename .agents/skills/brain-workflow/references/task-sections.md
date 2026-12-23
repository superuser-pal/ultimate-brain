# A `TASKS.md` in task sections

spec/linked-repos.md §7.2 (decision 0117). The factory starter writes `TASKS.md` with one section per task, headed ``### FT-1 · title · `status` ``, the statuses `todo`, `in progress`, `review`, `done` and `dropped`, and an AGENTS.md that says how a task is taken and closed. Keep it that way, in a standard folder and in a connected Factory (factory.md) alike. The brain reads the same file for the overview, the task count and recall.

- **Take:** "the next task" is the first open one (`todo`, `in progress` or `review`) in the file's order, unless the user named another. Work with no section yet gets one before work starts: the next free id with the file's prefix, the title, `**Output:**` (what it produces), `**Acceptance:**` (checkable criteria) and `**Stopped:**`. Set it to `in progress` when you start.
- **The session ends with it open:** replace its Stopped line with where work stopped and the next step, in one line (`**Stopped:** the form is drafted; next: its test`). Set `review` once the work waits only on its acceptance checks.
- **Close:** the pull request template gets each acceptance criterion with its evidence (a test name, or a command and its output). `done` only when every criterion has evidence, `dropped` when it closes without delivery; then remove the Stopped line.
- Change only the headings and lines of the tasks you worked on. The file is the repo's: commit it with the work, the folder's way.
