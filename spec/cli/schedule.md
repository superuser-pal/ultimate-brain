Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.21 `brain schedule` (0051; 0.17.0, decision [0110](../../decisions/0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) §7 to §9)

```text
brain schedule install [<job>] [--at <HH:MM>[,<HH:MM>…]] [--days <day>[,<day>…]] [--agent claude|codex] [--model <id>] [--max-budget-usd <n>] [--dry-run]
brain schedule list
brain schedule remove <job>
brain schedule remove --here
```

**From 0.20.0** one entry per brain runs `brain run-due` every 15 minutes, which starts the job that is due, records each run and catches up only the latest missed slot; `schedule show`, `pause`, `resume` and `dismiss` are added (§5.21.1 to §5.21.7). What follows describes the jobs, and the per-job entries of 0.17.0 to 0.19.x.

Runs a skill on a schedule, with nobody there, through the agent the brain is set up with: Claude Code (`claude -p`) or Codex (`codex exec`), the schedulers that see every input: the drop folder, linked repos and the user's Notion MCP (0051, 0110 §9). **From 0.17.0 the schedule is kept in the brain:** `settings.schedule` (schema §12) holds the runner, the agent, the model it pins and each job's slot, and `brain schedule` installs **the machine's entries** from it, so installing again, or on another computer, gives the same times (0110 §7). The entry itself is the machine's (a launchd agent, a Task Scheduler task, a cron line) and is never in the brain. `install` and `remove <job>` write `settings.schedule` (validated against brain.schema.json, as `config set` does) and nothing else in the brain: no log line, no commit; the skill commits `brain.json`. `remove --here` and `list` write nothing in the brain.

Reflection has no job of its own (0076 §5): it runs attended, and its weekly run is the weekly review's knowledge stream, job `weekly-review` ([weekly-review.md](../weekly-review.md) §11). The two jobs are separate entries, never chained, and neither runs the other.

**Jobs.** Each job runs one fixed prompt in the brain folder, so the schedule starts the skill the same way every time:

| `<job>` | Prompt | Needs | Its slot in `settings.schedule` | Default slot when asked (0110 §8) |
|---|---|---|---|---|
| `catch-up` | `catch up unattended` | brain-catch-up | `catch_up` | 07:30 every day |
| `weekly-review` | `weekly review unattended` | brain-weekly-review ([weekly-review.md](../weekly-review.md) §11) | `weekly_review` | Monday 08:00 |

The defaults are what setup and the skills offer (setup.md §7 item 12), and what `install <job>` takes when neither `--at` nor a stored slot gives the job's times (`weekly-review`'s Monday 08:00 is 0.15.0's default, kept).

**`install <job>`** sets that job's slot and installs its entry:
- `--at`: one or more local times, 24-hour `HH:MM`, comma-separated, kept sorted and without repeats (`07:00,13:00`). Absent, the stored slot is kept, or, with none, the job's default slot (the table above). While `settings.schedule` is a string or absent, the stored slot is this computer's entry for the job, when it has one.
- `--days`: `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun`, comma-separated, written in that order. Absent with `--at`: every day; absent without `--at`: the stored or default slot's days.
- `--agent`: `claude` or `codex`, the agent the brain is set up with (setup.md §2: the agent running setup; the skills always pass it). Absent while `settings.schedule` isn't an object yet: `claude`, the only agent before 0.17.0 (schema §12); absent while one exists: its `agent`. Given while an object exists, it changes the agent of **every** job: then `--model` is required too, and every other job's entry is installed again with the new agent and model.
- `--model`: the model every run pins (0051, 0110 §9), a full id of that agent's models, never a name that moves. For `claude`, an id starting with `claude-` (`claude-sonnet-5-5`), never an alias (`sonnet`, `opus`) that Claude Code resolves to whatever is current ([Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference): `--model` takes "a model alias such as `sonnet` … or a model's full name"). For `codex`, the model's name as Codex lists it, given explicitly ([Codex CLI options](https://learn.chatgpt.com/docs/developer-commands?surface=cli): `--model`, "Override the configured model for this run"); the CLI can't tell a moving name there, so the skill offers only a full name. Required when the object has no `model`; given while one exists, it changes the model of every job, as `--agent` does. Anything that isn't `^[a-z0-9][a-z0-9.\-]*$`, or a `claude` model without the `claude-` prefix → `USAGE`.
- `--max-budget-usd`: `weekly-review` with agent `claude` only (0.15.0): a positive number, added to the command as `--max-budget-usd <n>`, the hard ceiling of weekly-review.md §10, its default from `settings.weekly.max_usd` (§12 there). It is not stored in `settings.schedule`: `install` with no `--max-budget-usd` reads `settings.weekly.max_usd`. With agent `codex` → `USAGE`: `codex exec` documents no spend limit (checked on 2026-11-20 against [Codex non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode) and the [CLI options](https://learn.chatgpt.com/docs/developer-commands?surface=cli)), so `install weekly-review` with `codex` warns `NO_SPEND_CEILING`: `Codex has no spend ceiling for a run: the weekly review stops at its own time and judgment budget (settings.weekly).` (weekly-review.md §10). **From 0.20.0** the entry runs `brain run-due`, which builds the agent's command at each run (§5.21.4), so `--max-budget-usd <n>` is written to `settings.weekly.max_usd` (validated as `config set` does) and `run-due` reads it from there; `settings.schedule` still doesn't hold it (CC-379).
- `--dry-run`: returns what `install` would write, and writes nothing: neither `settings.schedule` nor an entry.

`install <job>` checks the agent, the brain command and the jobs' skills, then writes the object (runner `system`, the agent, the model, the job's slot; the other job's slot kept, or, from a string value or none, read as schema §12 says: this computer's entry for it, else `off`), then installs the entry. When it changes the agent or the model of an existing object, every other job with a slot is installed again with them, and `reinstalled` names their labels (empty otherwise). **Nothing is written,** neither the object nor the entry, when the command stops with `AGENT_NOT_FOUND`, `BRAIN_NOT_GIT`, `BRAIN_CLI_NOT_FOUND` or `SKILL_MISSING`: they are checked before the object, so an earlier schedule stays as it was and the new times aren't kept. An entry that fails to install after that (`SCHEDULE_NOT_LOADED`) leaves the object written: the choice is the user's and `status` shows the job not installed on this computer (§5.2), so the next `install` installs it.

**`install` with no job** installs this machine's entries for every job the object gives a slot, and removes this brain's entry for a job that is `off` or absent: a reinstall, or the same schedule on another computer. `settings.schedule` that isn't an object (the string `on` or `off`, or absent) → `SCHEDULE_NOT_SET`: `The schedule isn't in the brain yet: say "schedule my brain" to choose its times.` Nothing else is accepted with no job except `--dry-run`, which installs and removes nothing: `removed` then names the entries it would remove.

**`remove <job>`** removes this machine's entry for the job and writes its slot `off` in the object (elsewhere too, where it removes no cron line); when the object then has no slot left it stays, with both jobs `off` (the user declined: setup doesn't ask again, setup.md §7). With no entry it removes nothing (`removed: false`), exit 0. From a string value it removes the entry and writes no object. **`remove --here`** removes every entry of this brain on this computer, deletes this computer's token item for the brain (§5.21.8), and leaves `settings.schedule` as it is: for a computer that should no longer run the brain. A brain is meant to be scheduled on **one computer at a time**: installing on a second computer doesn't remove the first's entries, which no command can see, so the skill says so when it installs (CC-371) and offers `remove --here` on the old one.

**`list`** returns `setting` (the object, or the string, or `null`) and this brain's entries on this computer, read back from the scheduler, each with `matches`: whether its agent, model, times and days equal the object's slot for that job (`null` when the setting isn't an object).

**The command each agent runs** (the brain folder is the working directory, §4):

| Agent | Command | What it relies on (checked on 2026-11-20) |
|---|---|---|
| `claude` | `<claude> -p "<prompt>" --model <id>`, plus `--max-budget-usd <n>` for `weekly-review`, then `--permission-mode dontAsk --settings <limits> --add-dir <files> <weekly>` ("What limits a scheduled Claude Code run", below) | "Add the `-p` (or `--print`) flag to any `claude` command to run it non-interactively"; "a call that needs approval is denied unless something approves it" ([headless](https://code.claude.com/docs/en/headless)); `--max-budget-usd`: "Stop the run once estimated spend on API calls reaches this amount (print mode only)" ([CLI reference](https://code.claude.com/docs/en/cli-reference)). The run has the tools the user's and the brain's Claude Code settings allow, and a tool they don't allow is refused, which the run logs as a failure. The skill offers the allow list when it sets the schedule (CC-64) |
| `codex` | `<codex> exec --model <id> --sandbox workspace-write -c approval_policy=never -c sandbox_workspace_write.network_access=true "<prompt>"` | "By default, `codex exec` runs in a read-only sandbox"; "Allow edits: `codex exec --sandbox workspace-write`"; "`codex exec` reuses saved CLI authentication by default"; "Codex requires commands to run inside a Git repository" ([non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode)). `-c`: "Inline configuration override for the non-interactive run (repeatable)" ([CLI options](https://learn.chatgpt.com/docs/developer-commands?surface=cli)); `approval_policy`: "use `on-request` for interactive runs or `never` for non-interactive runs"; `sandbox_workspace_write.network_access`: "Allow outbound network access inside the workspace-write sandbox", which the run's `git push` needs (cli §6.1); "Command-network restrictions do not disable hosted search, MCP, or app tools" ([configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference)), so the user's Notion MCP server works either way |

`<claude>` and `<codex>` are the absolute path of the executable found on `PATH` at install time (on Windows `<agent>.exe`, else `<agent>.cmd` in the same folder, the shim an npm install of Claude Code or Codex writes, which `cmd.exe` runs as it runs an `.exe`; none → `AGENT_NOT_FOUND`, which replaces `CLAUDE_NOT_FOUND` and keeps its exit code), because a scheduler's `PATH` is short. `PATH` for the run is the folders of the agent, `node` and `brain` at install time, then the platform's own (`/usr/bin:/bin:/usr/sbin:/sbin`; on Windows the user's `PATH` follows them). Each is made absolute when `PATH` names a relative folder, since launchd, Task Scheduler and cron run from elsewhere. Codex refuses to run outside a Git repository, so `install` with `codex` in a brain folder that is not a Git working tree → `BRAIN_NOT_GIT` (a brain from `brain init` always is one).

**What limits a scheduled Claude Code run** (0.21.0, [0153](../../decisions/0153-sign-in-files-denied-in-the-brain-and-a-scheduled-claude-code-run-limited-on-its-command.md) §2; Claude Code's pages read on 2026-12-16). `run-due` adds two limits to the command, for both jobs, the same on macOS and Windows. They are on the command and not in the template, where they would also refuse "save this CV in my Documents" in a normal session.
- **`--permission-mode dontAsk`:** a call that would need an approval is denied, whatever `defaultMode` the user's own settings give ([permission modes](https://code.claude.com/docs/en/permission-modes)): an unlisted `curl` is refused also for a user who starts Claude Code in auto mode. The allow rules, reading in the working directories and read-only shell commands still work.
- **The file tools write only in the working directories:** `<limits>` is a settings file holding `"blockWritesOutsideWorkingDirectories": true` under `permissions`, and the rule below, with which Write, Edit and NotebookEdit refuse any other path in every permission mode, and an allow rule doesn't let one through ([settings reference](https://code.claude.com/docs/en/settings-reference)). It is a file and not inline JSON because `cmd.exe`, which runs the `.cmd` shim on Windows, would break the quotes.
- **The folders let through** are the brain, as the working directory, and the two `--add-dir` names: `<files>`, the run's own folder (below), and `<weekly>`, `~/.ultimate-brain/weekly` with `~` expanded, where the weekly review's files are (§5.34). `--add-dir` is used because a folder that only the brain's settings add isn't let through ([permissions](https://code.claude.com/docs/en/permissions)). It takes every word after it, so it comes last, and each folder must exist, so `run-due` makes a missing `<weekly>`. It also loads the skills, commands and agents of a folder's `.claude/` (same page), which would be instructions the brain never checked (skills-delivery §13.5): `<files>` is new for each run, and with a `.claude` in `<weekly>` the run doesn't start (§5.21.3). A folder the user's own Claude Code settings add stays let through.
- **One rule lets the shell save in `<files>` too** (CC-632). Claude Code saves a large Notion reply to a file of its own, and the skill copies it with `jq -c . <saved file> > <files>/notion/<name>` (brain-sync, Pull step 3). `--add-dir` covers the file tools' writes; with `dontAsk`, the target of a shell redirect needs an `Edit` allow rule as well ([permissions](https://code.claude.com/docs/en/permissions), "Redirections"; seen with 2.1.346). So `<limits>` also holds `"allow": ["Edit(<rule path>/**)"]` under `permissions`, for this run's `<files>` and no other folder. The run could already write there with its file tools, so the limit doesn't widen. `<weekly>` needs none: the offered list has its rule (weekly-review.md §11).
- **The rule's path** (same page, "How path patterns match", "Special characters" and "Symlinks") is the folder's real path, since an allow rule must match both the path asked for and the file it resolves to: on macOS `/private/var/…` and not `/var/…`, on Windows the long names. It is absolute, so it starts with `//`: `Edit(//private/var/…/files/**)`. On Windows the drive is a lowercase folder and the separators are `/`: `C:\Users\jo doe\…\files` gives `Edit(//c/Users/jo doe/…/files/**)`. Spaces and parentheses stand for themselves. **A path that can't be written safely gets no rule:** one with `*`, `?`, `[`, `]`, a control character or, outside Windows' separators, a `\`, which a pattern reads specially and which could match another folder, and a network path. The run then starts with the first two limits alone: its file tools still write in `<files>`, a redirect there is refused, and a catch-up that can't read a large reply in ends `incomplete`. It never gets a wider rule.

**The run's folder.** For each run, with either agent, `run-due` makes a new folder `ultimate-brain-<run id>` in the system's temporary folder, readable by this user only, holding `limits.json` (`<limits>`) and the folder `files` (`<files>`) with an empty folder `notion` in it. `limits.json` is outside `files`, so neither the run's file tools nor a redirect can change it. `notion` is made beforehand because brain-sync saves the replies there: a redirect makes no folder, and `mkdir` isn't in the offered list. It is the only folder a skill redirects into under `run_folder`; the file tools make any other they need. The run is told the path of `files` in `UB_RUN_FOLDER` (§5.21.4), which `brain status` returns as `run_folder` (§5.2). The skill keeps its working files there: saved Notion replies, inputs for commands, conversions. The folder is removed when the run ends, however it ends (§5.21.3).

**What each job writes outside the brain, and how it passes:**

| Job | Write | By | Passes because |
|---|---|---|---|
| `catch-up` | its working files | Write, Edit | they are in `<files>` |
| `catch-up` | a copy of a large Notion reply, `<files>/notion/<name>` | `jq` with a redirect | `Bash(jq:*)` is in the offered list, and `<limits>` has the rule for `<files>` |
| `catch-up` | a drop-folder file moved to `processed/` | `brain inputs move` (§5.50.8) | `Bash(brain:*)` is in the offered list, and shell commands aren't limited by folder |
| `weekly-review` | the snapshot and the skill's input files, `~/.ultimate-brain/weekly/<folder>-<hash>.*` | Write, Edit | they are in `<weekly>` |
| `weekly-review` | the plan and the selection, in the same folder | the `brain` command | shell, as above |
| both | Notion rows; `git push` | the Notion tools; the shell | not file tools |

**The drop-folder move is `brain inputs move`** (§5.50.8, CC-576; the author's answer of 2026-12-16). The list offers no `mkdir` or `mv`: such a rule matches the command's text only, so it would let the run move any file, while the command moves only a taken-in file inside the drop folder. **The two ship in the same release:** with these limits and without the command, every drop-folder file a scheduled run takes in would stay in the queue.

**What they don't limit:** shell commands, but for a redirect's target (`git -C <another folder>` still works, and so does an allowed script that writes a file), MCP tools, hooks, the files Claude Code keeps for itself (its memory, its session's scratch folder), and Codex, whose command has its own sandbox and is unchanged. They are no security boundary (0153 §4); `run-due`'s check of the write list (§5.21.5) is the record of what changed in the brain.

**An older Claude Code.** `blockWritesOutsideWorkingDirectories` needs 2.1.314. Before it, `dontAsk` still holds and the file tools' writes aren't blocked: the key does nothing there, though no page says what an older version does with a key it doesn't know. One that refuses the mode or a flag doesn't start, and the run is `failed`, `exit`: updating Claude Code fixes it. `run-due` doesn't read the version.

**What folder trust means for each agent.**
- **Claude Code** (0.15.0): "`permissions.allow` rules … in a project's `.claude/settings.json` grant capability, so Claude Code applies them only after you accept the workspace trust dialog for that folder", and "Claude Code shows the trust dialog in interactive terminal sessions, but not in `claude -p`" ([permissions](https://code.claude.com/docs/en/permissions)). A `-p` run in a folder never trusted therefore has none of the brain's allow rules. `install` with `claude`, for every job (and with `--dry-run`, on every platform), warns `FOLDER_TRUST`: `Open Claude Code in <brain> once and accept the trust dialog, or the scheduled run can't use the brain's allow rules.` The CLI doesn't read Claude Code's own settings to tell whether that happened. The skills' schedule sections pass the step on (brain-catch-up, brain-weekly-review).
- **Codex:** "Untrusted projects skip project-scoped `.codex/` layers, including project-local config, hooks, and rules", and "Local `codex exec` … runs load project configuration and project-defined MCP servers only for trusted projects" ([configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference), [non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode)). A brain has no `.codex/` layer: the run's sandbox, approvals and network come from the command above, and its Notion MCP server from the user's own Codex configuration. So trust changes nothing for a scheduled Codex run: `install` adds no `--trust` and gives no `FOLDER_TRUST` warning. A brain that gains a `.codex/` layer later is a new decision.

**The label** names the entry for this brain and job: `eu.ultimate-brain.<folder>-<hash>.<job>`, where `<folder>` is the brain folder's name as a slug (§3.8) and `<hash>` the first 8 hex characters of the SHA-256 of its absolute path, so two brains never share an entry. Every entry also holds, as a JSON string, `{ "brain", "job", "times", "days", "agent", "model", "prompt" }`, which `list` reads back (an entry from before 0.17.0 has no `agent`: it is read as `claude`).

**On macOS** (`process.platform` = `darwin`), the entry is a launchd agent at `<agents>/<label>.plist`, where `<agents>` is `~/Library/LaunchAgents`, or `UB_LAUNCH_AGENTS_DIR` when set (tests):
- `Label`; `ProgramArguments` = the agent's command above, as a list; `WorkingDirectory` = the brain; `EnvironmentVariables` = `{ "PATH": … }`; `StartCalendarInterval` = one `{ Hour, Minute }` per time, or, with days, one `{ Hour, Minute, Weekday }` per time and day (`Weekday` 0 = Sunday … 6 = Saturday), in the order times, then days; `StandardOutPath` and `StandardErrorPath` = `~/Library/Logs/ultimate-brain/<label>.log` (its folder created); `RunAtLoad` = false.
- The `ultimate-brain` key holds the JSON string above.
- It then loads the agent: `launchctl bootout gui/<uid>/<label>` (its failure ignored: nothing was loaded), then `launchctl bootstrap gui/<uid> <plist>`. With `UB_LAUNCH_AGENTS_DIR` set, `launchctl` is never called. A failed `bootstrap` leaves the file and warns `SCHEDULE_NOT_LOADED` with launchctl's message.
- A second `install` for the same brain and job replaces the file (`replaced: true`). `remove` unloads (`launchctl bootout`, failure ignored; never with `UB_LAUNCH_AGENTS_DIR`) and deletes the file. `list` reads each `<agents>/eu.ultimate-brain.<folder>-<hash>.*.plist`, sorted by job.

**On Windows** (`process.platform` = `win32`; 0.17.0, 0110 §9, amending 0097 §4), the entry is a Task Scheduler task named `<label>` in the root folder, registered for the user who runs `install`, from a task XML of the Task Scheduler schema:
- `RegistrationInfo/Description` = `ultimate-brain:` and the JSON string above.
- `Principals/Principal`: `UserId` = the user running `install` (`<USERDOMAIN>\<USERNAME>`), **`LogonType` `InteractiveToken`** ("User must already be logged on. The task will be run only in an existing interactive session", [TASK_LOGON_TYPE](https://learn.microsoft.com/en-us/windows/win32/api/taskschd/ne-taskschd-task_logon_type)), `RunLevel` `LeastPrivilege`. No password is stored: "you do not need to specify a password when registering the task if you register the task to run under the security context of your account and you use the S4U or interactive logon type" ([security contexts](https://learn.microsoft.com/en-us/windows/win32/taskschd/security-contexts-for-running-tasks)).
- `Triggers`: one `CalendarTrigger` per time, `StartBoundary` = the install date at that local time, with no offset (`2026-11-23T07:30:00`), and `ScheduleByDay` with `DaysInterval` 1 for every day, or `ScheduleByWeek` with `WeeksInterval` 1 and `DaysOfWeek` holding the days (`<Monday/>` …) ([ScheduleByWeek](https://learn.microsoft.com/en-us/windows/win32/taskschd/taskschedulerschema-schedulebyweek-calendartriggertype-element)).
- `Settings`: **`WakeToRun` true** ("the Task Scheduler will wake the computer when it is time to run the task", [WakeToRun](https://learn.microsoft.com/en-us/windows/win32/taskschd/tasksettings-waketorun)); **`StartWhenAvailable` true** ("Task Scheduler can start the task at any time after its scheduled time has passed"; such a start is queued and "started after a delay. The default delay is 10 minutes", [StartWhenAvailable](https://learn.microsoft.com/en-us/windows/win32/taskschd/tasksettings-startwhenavailable)); `DisallowStartIfOnBatteries` false and `StopIfGoingOnBatteries` false, whose defaults are True ([DisallowStartIfOnBatteries](https://learn.microsoft.com/en-us/windows/win32/taskschd/tasksettings-disallowstartifonbatteries), [StopIfGoingOnBatteries](https://learn.microsoft.com/en-us/windows/win32/taskschd/tasksettings-stopifgoingonbatteries)), so a laptop on battery runs it as a Mac does; `ExecutionTimeLimit` `PT2H` (the default is 72 hours, [ExecutionTimeLimit](https://learn.microsoft.com/en-us/windows/win32/taskschd/tasksettings-executiontimelimit); 2 hours is when `status` calls a weekly run unfinished, weekly-review.md §9.5); `MultipleInstancesPolicy` `IgnoreNew`; `Enabled` true.
- `Actions/Exec`: `Command` = `%SystemRoot%\System32\cmd.exe`; `Arguments` = `/d /s /c "set "PATH=<folders>;%PATH%" && "<agent>" <arguments> >> "<log>" 2>&1"`, where `<agent> <arguments>` is the agent's command above with each argument in double quotes and `<log>` is `%LOCALAPPDATA%\ultimate-brain\logs\<label>.log` (its folder created at install), so the run's last line is kept as launchd's log keeps it; `WorkingDirectory` = the brain.
- It is registered with PowerShell's ScheduledTasks module, `powershell.exe -NoProfile -NonInteractive -EncodedCommand` (the script in UTF-16LE, base64-encoded, so the XML's double quotes reach PowerShell intact through Windows' command line, [about_PowerShell_exe](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_powershell_exe)) running `Register-ScheduledTask -TaskName '<label>' -Xml <the XML> -Force` ([Register-ScheduledTask](https://learn.microsoft.com/en-us/powershell/module/scheduledtasks/register-scheduledtask)). Not `schtasks /create /xml`: its page says "Only Administrators can schedule tasks, regardless of the value of the **/ru** parameter" ([schtasks create](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/schtasks-create)), while the security-contexts page above lets a standard user register a task for themselves with the interactive logon type; the two pages don't agree, so U-43 runs `install` on a standard account. `-Force` replaces an existing task (`replaced: true`). A failed registration writes no entry and warns `SCHEDULE_NOT_LOADED` with PowerShell's message (`written: false`, `loaded: false`).
- **The local copy.** After a successful registration, the XML is also written to `<tasks>/<label>.xml`, where `<tasks>` is `%LOCALAPPDATA%\ultimate-brain\tasks`, or `UB_WINDOWS_TASKS_DIR` when set (tests): `brain status` reads these copies, offline and without starting PowerShell (§5.2). With `UB_WINDOWS_TASKS_DIR` set, PowerShell is never called and the copy is the entry, as `UB_LAUNCH_AGENTS_DIR` is on macOS.
- `remove` runs `Unregister-ScheduledTask -TaskName '<label>' -Confirm:$false` (its failure for a missing task ignored) and deletes the copy; `removed` is `true` when the task or its copy existed. `list` runs `Get-ScheduledTask -TaskName 'eu.ultimate-brain.<folder>-<hash>.*'` and reads each task's Description, sorted by job, each with its copy's path as `path`; with `UB_WINDOWS_TASKS_DIR` set it reads the copies instead; a task deleted in Task Scheduler's own window is therefore missing from `list` while its copy still says installed in `status` until the next `install` or `remove`.

**Elsewhere** (`UB_SCHEDULE_PLATFORM` overrides `process.platform` in tests: `darwin`, `win32` or any other value), `install` writes no entry and returns one cron line per time (with days, the days in cron's numbering on the same line), for the user to add with `crontab -e`, as 0051 has it:

```text
30 7 * * * mkdir -p "$HOME/.ultimate-brain/logs" && cd '/Users/alex/brain' && PATH='…' '/usr/local/bin/claude' -p 'catch up unattended' --model claude-sonnet-5-5 >> "$HOME/.ultimate-brain/logs/eu.ultimate-brain.brain-3f9a2c1d.catch-up.log" 2>&1
```

The line creates its log folder first, so it runs on a machine where it doesn't exist yet. Paths are single-quoted, with `'` written as `'\''`; a Codex line has the `codex exec` command of the table. `list` and `remove` manage no cron lines: they return no entries and `removed: false` with the warning `SCHEDULE_NOT_MANAGED` ("cron lines are yours: crontab -l"); `install` still writes `settings.schedule`.

**When the computer is asleep, off or logged out** (0110 §9, 0104 §7; checked on 2026-11-20 against the pages linked here):

| At the scheduled time | macOS (launchd) | Windows (Task Scheduler, the settings above) |
|---|---|---|
| asleep | runs when the Mac wakes; several missed times run once: "launchd will start the job the next time the computer wakes up. If multiple intervals transpire before the computer is woken, those events will be coalesced into one event upon wake from sleep" ([launchd.plist(5)](https://keith.github.io/xcode-man-pages/launchd.plist.5.html); [Scheduling Timed Jobs](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html)). launchd doesn't wake the Mac: none of Apple's pages says it does | the computer is woken and the task runs (`WakeToRun`) |
| off | skipped until the next scheduled time: "if the machine is off when the job should have run, the job does not execute until the next designated time occurs" ([Scheduling Timed Jobs](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html)) | runs after the computer is next on and the user logged on, about 10 minutes later (`StartWhenAvailable`). Microsoft's page adds that the setting "applies only to time-based tasks with an end boundary or time-based tasks that are set to repeat infinitely" and doesn't say whether a daily or weekly calendar trigger is one: U-43 checks it by turning the computer off over a slot |
| user logged out | not run: a user agent "executes only while that user is logged in" ([Creating Launch Daemons and Agents](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/CreatingLaunchdJobs.html)) | not run (`InteractiveToken`). That it then starts once the user logs on is read from `StartWhenAvailable`, not stated by Microsoft: U-43 checks it |

The differences and how each is closed are listed in weekly-review.md §11.1. From 0.20.0 the one entry changes the first two rows (§5.21.1): a slot missed while the computer slept, was off or the user was logged out runs within 15 minutes of awake, logged-in time on both systems, and neither system wakes the computer.

**Output.**

```sh
brain schedule install catch-up --at 07:30 --agent codex --model gpt-5.2-codex --json
```
```json
{ "data": {
    "job": "catch-up", "label": "eu.ultimate-brain.brain-3f9a2c1d.catch-up", "platform": "win32",
    "path": "C:\\Users\\alex\\AppData\\Local\\ultimate-brain\\tasks\\eu.ultimate-brain.brain-3f9a2c1d.catch-up.xml",
    "times": ["07:30"], "days": null, "agent": "codex", "model": "gpt-5.2-codex",
    "prompt": "catch up unattended", "command": ["C:\\Users\\alex\\AppData\\Local\\codex\\codex.exe", "exec", "--model", "gpt-5.2-codex", "--sandbox", "workspace-write", "-c", "approval_policy=never", "-c", "sandbox_workspace_write.network_access=true", "catch up unattended"],
    "setting": { "runner": "system", "agent": "codex", "model": "gpt-5.2-codex", "catch_up": { "at": ["07:30"] }, "weekly_review": "off" },
    "setting_written": true, "written": true, "replaced": false, "loaded": true, "cron": null, "dry_run": false
} }
```

`path` is the plist on macOS, the local copy on Windows and `null` elsewhere; elsewhere `written` and `loaded` are `false` and `cron` is the list of lines; with `UB_LAUNCH_AGENTS_DIR` or `UB_WINDOWS_TASKS_DIR` set, `loaded` is `false`, since nothing is loaded. `setting` is `settings.schedule` after the command; `setting_written` is `false` with `--dry-run`, and in each object of `install` with no job, which writes no setting. `install <job>` also returns `reinstalled` (above). `install` with no job → `{ "installed": [ <one object as above per job with a slot> ], "removed": [ <label>… ], "setting" }`. `list` → `{ "setting", "schedules": [ { "job", "label", "path", "times", "days", "agent", "model", "prompt", "matches" } ] }` (`days` `null` for every day). `remove` → `{ "job", "label", "path", "removed", "setting" }`; `remove --here` → `{ "removed": [ <label>… ], "setting" }`. The model ids in examples are illustrative.

Errors: `USAGE` (unknown job, a time that isn't `HH:MM` from 00:00 to 23:59, an unknown day, a missing `--model` that the object doesn't supply, `--agent` changed without `--model`, a moving or malformed model, `--max-budget-usd` with `codex` or on `catch-up`, `remove` with neither a job nor `--here`), `AGENT_NOT_FOUND`, `BRAIN_NOT_GIT`, `SCHEDULE_NOT_SET`, `SKILL_MISSING`, `BRAIN_CONFIG_INVALID` (the object written would fail the schema), `OUTSIDE_ROOT` (a plist, task copy or log path that is a symbolic link, or that resolves inside the brain, symbolic links followed: a schedule writes nothing there). Warnings: `FOLDER_TRUST`, `NO_SPEND_CEILING`, `SCHEDULE_NOT_LOADED`, `SCHEDULE_NOT_MANAGED`.

#### 5.21.1 From 0.20.0: one entry, and `brain run-due` (decision [0123](../../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §7; [0125](../../decisions/0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) Q9, Q10)

```text
brain schedule show
brain schedule pause [--until <YYYY-MM-DD>]
brain schedule resume
brain schedule dismiss <job>
brain schedule token set
brain schedule token remove
brain run-due
```

From 0.20.0 a brain has **one system scheduler entry on a computer**, whatever its jobs: it runs `brain run-due` every 15 minutes, and `brain run-due` reads `settings.schedule`, starts the job that is due, records the run and catches up only the latest missed slot. The per-job entries above are 0.17.0's to 0.19.x's, and `install` rewrites them once (§5.21.2). Everything above about the jobs, the slots, `settings.schedule`, `--agent`, `--model`, `--max-budget-usd`, the command each agent runs, folder trust, `PATH` and the scheduler log holds for the run that `run-due` starts, unless this section says otherwise. A slot's times and days are read when `run-due` runs, so changing a time writes `settings.schedule` and leaves the entry as it is.

**The entry.** Label `eu.ultimate-brain.<folder>-<hash>.run-due` (`<folder>-<hash>` as above). Its command is `<brain> run-due --brain <brain folder>`, where `<brain>` is the absolute path of the `brain` executable found on `PATH` at install time (on Windows `brain.cmd`, the shim an npm install writes, run by `cmd.exe` as it runs an `.exe`), not resolved through symbolic links, so an upgrade of the package keeps it working; none → `BRAIN_CLI_NOT_FOUND` (`Install the brain command first: npm install -g ultimate-brain.`), and nothing is written. `PATH` for the entry is the folders of `brain`, `node` and the brain's agent at install time, then the platform's own, as above. The entry's record (the plist's `ultimate-brain` key, the task's Description) is `{ "brain", "job": "run-due", "every": 15, "agent" }`, which `list` reads back. `install` writes the entry again when the agent changes, since `PATH` must hold the new agent's folder. In `list`, the one entry is the item `{ "job": "run-due", "label", "path", "every", "agent", "matches" }`; a per-job entry keeps its item as above (CC-379).

| | macOS (launchd) | Windows (Task Scheduler) | Elsewhere |
|---|---|---|---|
| Fires | `StartInterval` 900: "causes the job to be started every N seconds" | one `TimeTrigger`, `StartBoundary` the next quarter hour after install, local, no offset, with `Repetition` `Interval` `PT15M` and **no `Duration`**: "If no value is specified for the duration, then the pattern is repeated indefinitely" ([Duration](https://learn.microsoft.com/en-us/windows/win32/taskschd/taskschedulerschema-duration-repetitiontype-element), [Repetition](https://learn.microsoft.com/en-us/windows/win32/taskschd/taskschedulerschema-repetition-triggerbasetype-element)) | one cron line, `*/15 * * * *`, with the command above, its log and `PATH`, for the user to add (as above) |
| At load | `RunAtLoad` false (launchd's page: "should be avoided") | — | — |
| While a run is going | a firing is skipped: "If the job is running during an interval firing, that interval firing will likewise be missed" | `MultipleInstancesPolicy` `IgnoreNew` | `run-due`'s lock (§5.21.3) |
| A firing missed while asleep, off or logged out | missed: "If the system is asleep during the time of the next scheduled interval firing, that interval will be missed due to shortcomings in kqueue(3)". The page doesn't say when the next firing comes after a wake; the contract expects it within 15 minutes of awake, logged-in time, and **CC-379's check** (a Mac put to sleep over a slot, its next run's start read from `_runs/`) confirms it or names the delay | `StartWhenAvailable` true, which "applies only to time-based tasks with an end boundary or time-based tasks that are set to repeat infinitely" ([StartWhenAvailable](https://learn.microsoft.com/en-us/windows/win32/taskschd/tasksettings-startwhenavailable)): this trigger repeats infinitely, so it applies, with its default 10-minute delay | the next firing |
| Wakes the computer | no | **`WakeToRun` false** ([0137](../../decisions/0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) §2: a task that repeats every 15 minutes would wake the computer every 15 minutes) | no |
| Other settings | `WorkingDirectory`, `EnvironmentVariables`, the log paths, as above | `InteractiveToken`, `LeastPrivilege`, the battery settings false, `ExecutionTimeLimit` `PT2H30M` (above `run-due`'s 2-hour limit on the agent, so `run-due` records a timeout before Task Scheduler ends it), the `cmd.exe` action and its log, the local copy, as above | — |

Read against [launchd.plist(5)](https://keith.github.io/xcode-man-pages/launchd.plist.5.html) and the Microsoft pages linked, on 2026-12-07.

**The local run log** (0125 Q10). `_runs/<job>.json` in the brain, **gitignored** (schema §2; `brain upgrade` and `install` add `_runs/` to `.gitignore`, §5.15 step 1c), so it is this computer's and never in Git. It is written only by `install` and `remove` (its `bound`), `dismiss` (its `dismissed_to`) and `run-due` (its runs), atomically, 2-space JSON:

```json
{ "version": 1, "job": "weekly-review",
  "bound": { "since": "2026-12-07T09:12:00Z", "slot": { "at": ["08:00"], "days": ["mon"] } },
  "dismissed_to": null,
  "runs": [ { "id": "run-7k2m9q4x", "slot": "2026-12-07T07:00:00Z", "started": "2026-12-07T07:04:10Z", "ended": "2026-12-07T07:21:42Z",
              "outcome": "complete", "nothing": false, "says": "This week's review is ready: 3 actions and 4 clean-up items to tick." } ] }
```

- `bound`: when this job was bound on this computer, and the slot it was bound with. `install` writes it for each job with a slot whose `bound` is missing or holds another slot (`since` = now); `remove <job>`, and an `install` that finds the job `off`, delete the file's `bound`; `remove --here` deletes every `bound` of the brain. **A job is off until it is bound** (0123 §7): `run-due` starts nothing, and `status` counts no missed slot, before `bound.since`.
- `dismissed_to`: `brain schedule dismiss <job>` sets it to now; no slot at or before it is due or missed.
- `runs`: newest last, at most **30** (#550 default 32); the oldest is dropped at each write. A run is `{ id, slot, started, ended, outcome, … }`, `id` an id of prefix `run-` (§5.4's alphabet), `slot` the slot it ran for as a UTC timestamp, `ended` `null` while it runs. `outcome` is one of:

| `outcome` | When | Extra keys |
|---|---|---|
| `running` | from the start until it ends | — |
| `complete` | the run exited 0 and ended with `Run outcome: complete.` or `Run outcome: nothing.` (§5.21.4) | `nothing` (`true` for `nothing`), `says`: the line's sentence |
| `waiting` | the run exited 0 and ended with `Run outcome: waiting.`: it needs the user before its work can go on | `says`: the question |
| `failed` | the run started and didn't end well | `reason`: `sign-in`, `secret-store` (§5.21.8), `agent-not-found`, `skill-missing`, `run-folder` (0.21.0, §5.21.3), `timeout`, `exit`, `no-outcome`, `died`, `wrote-outside`, `git-unreadable` (§5.21.3 step 9); `exit` (the code) with `exit`; `paths` (at most 10, relative) with `wrote-outside` |
| `not-run` | the run decided not to start its work | `reason`: the skill's `Not run: <reason>.` (`off-working-branch`, §6.1), or `run-due`'s own `recovery-needed` (a `_journal/` file, capture-and-review §7.11), `skill-duplicate` or `skill-not-allowed`, with `skill` (0.21.0, skills-delivery §13.5) |
| `paused` | its slot fell while the schedule was paused | — |

`failed` also has the reason `incomplete`, with the keys `open` and `places` (§5.50.6; CC-512).

`says` is at most 200 characters, cut at a word with `…`. The log stays on this computer and is read by `status` and the status line only; the problem report reads only `outcome`, `reason` and the times (§5.43).

**A slot counts as run** when this computer's log has a run for it, or a log line in Git has `slot=` with it for that job (§3.9): a run on another computer that did work commits its line; one that found nothing writes no line, and this computer then runs the slot itself, which finds nothing too.

**Due and missed slots: one definition**, which `run-due` (§5.21.3) and `status` (§5.2) both use. A time `T` of a job's slot, in local time, is **due** when all hold: `T` ≤ now; `T` at or after `bound.since`; `T` after `dismissed_to`; `T` within the last **7 days** (#550 contract default 3); `T` inside no pause of `settings.schedule.pauses` (`since` ≤ `T` < `until`, or `until` `null`); and no run counted for `T` or for any later time of the slot (above). A due `T` is **missed** once now is at least 30 minutes after `T`: a run started at `T` has had time to record itself. So a due slot younger than 30 minutes is about to run and is not yet missed, and a later run of the job covers every slot before it, since both jobs take everything that waits (§6.1, weekly-review.md §4.1).

#### 5.21.2 `install`, from 0.20.0

`install` (with or without a job) writes `settings.schedule` as above, then:
1. removes this brain's per-job entries on this computer (`eu.ultimate-brain.<folder>-<hash>.catch-up` and `.weekly-review`), as `remove` does: the rewrite happens once, at the first `install` after the upgrade, on each computer (0125 Q9);
2. installs or replaces the one entry (§5.21.1) when a job has a slot, and removes it when none has;
3. writes each job's `bound` (§5.21.1) and adds `_runs/` to `.gitignore` as §5.15 step 1c does.

The output keeps its shape: `label` and `path` are the one entry's, `removed` lists the per-job labels it removed (`[]` once rewritten), and `command` is the entry's command. `list` returns the one entry, and any per-job entry still there, each with `matches`; a per-job entry still installed gives `status` the warning `schedule-old-entries` (§5.2). Until the first `install` after the upgrade, the per-job entries keep running their agents directly, as in 0.17.0, and record no run in `_runs/`: `status` counts no missed slot for a job with no `bound`.

`remove <job>` writes the slot `off` and deletes the job's `bound`; the entry stays while the other job has a slot. Its `data` is `{ "job", "label", "path", "removed", "setting" }`: `label` and `path` are those of the entry it removed, the job's per-job entry when one was still there, else the one entry; with the entry kept, `removed` is `false` and they name the one entry (CC-379). `remove --here` removes the one entry and every per-job entry, and deletes this computer's token item for the brain (§5.21.8: the Keychain item of service `eu.ultimate-brain.claude-token`, or the Credential Manager generic credential `eu.ultimate-brain/claude-token/<folder>-<hash>`); `settings.schedule.token` stays, since other computers may still hold theirs. Its `data` gains `token_removed`, one of three values: `true` when an item was deleted; `false` when there was none, or on a system with no store; `"refused"` when an item is there and the store refused to delete it. A refused delete doesn't stop the entries' removal, and the skill then tells the user to run `brain schedule token remove` in a terminal.

#### 5.21.4 The agent-start module, and a run's last line

**One module starts every agent run** (0123 §7): it owns the agent's executable, flags, model, permissions, environment and output reading, for `run-due` and for any later caller. A test fails when another file of `src/` starts `claude` or `codex`. It builds the command of §5.21's table ("The command each agent runs") and adds to the run's environment `UB_RUN_JOB` (the job), `UB_RUN_SLOT` (the slot, UTC) and `UB_RUN_ID` (the run's id), which the CLI's log lines read (§3.9), and, from 0.21.0, `UB_RUN_FOLDER` (the path of the run's `files` folder, §5.21). Claude Code passes its environment to the commands it runs. **Codex** filters its commands' environment by `shell_environment_policy` (`inherit` is `all`, `core` or `none`; the page states no default, [configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference), read 2026-12-07), so for Codex the module adds `-c shell_environment_policy.inherit=all`; its default `ignore_default_excludes` still drops variables named like `KEY`, `SECRET` or `TOKEN`. That is an agent difference, closed by the flag, and CC-379's test runs a command under each agent and reads `UB_RUN_SLOT` back.

**A run's last line.** Each job's skill, run unattended, ends its output with exactly one of these lines, its sentence being the report's first sentence (0123 §7, "two outcomes, by one test"):
- `Run outcome: complete. <what there is to read>`: it did its work, and nothing in it needs the user before it can go on;
- `Run outcome: nothing. <one sentence>`: it found nothing to do and wrote nothing (§6.1's no-op, weekly-review.md §9.1's quiet run); it raises nothing;
- `Run outcome: waiting. <the question>`: it needs the user before its work can go on; a question the user could answer is never `failed`;
- `Not run: <reason>. <sentence>`: it stopped before its work, as §6.1 says for `off-working-branch`.

The module reads, in this order: a sign-in failure (below) → `failed`, `sign-in`; a non-zero exit code, or none (the agent was ended by a signal) → `failed`, `exit`, whatever was printed (0142 §3.1); a `Not run:` line → `not-run`; a `Run outcome:` line → its outcome; else `failed`, `no-outcome`. Only the last non-empty line of standard output is read for the outcome; the whole output goes to the entry's log file, as before.

**The sign-in failure** (0125 Q3). The run could not sign in to its agent:
- **Claude Code:** standard error or output holds `Not logged in`, `Login expired` or `Login reached its time limit` (the messages of [authentication](https://code.claude.com/docs/en/authentication), read 2026-12-07). Its credentials are in the macOS Keychain on macOS and in `%USERPROFILE%\.claude\.credentials.json` on Windows (same page). Whether a launchd job and a Task Scheduler job read them is not stated, and **CC-379's check closes it**: one scheduled run on each system, signed in, its outcome named in its PR.
- **Codex:** the saved sign-in is `~/.codex/auth.json` or the system's credential store ([Codex authentication](https://learn.chatgpt.com/docs/auth), read 2026-12-07), and no page states what `codex exec` prints when it isn't signed in. CC-379's check (codex-cli 0.164.0 on macOS, an empty `CODEX_HOME`, no API key in the environment, 2026-12-07) recorded it: `codex exec` retries five times over WebSockets and five over HTTPS, then exits 1 with standard error holding `401 Unauthorized` (`unexpected status 401 Unauthorized: Missing bearer or basic authentication in header`); standard output is empty. So a Codex run whose standard error has a line holding `401 Unauthorized` and naming Codex's own endpoint, `api.openai.com` (seen with no sign-in) or `chatgpt.com` (a ChatGPT sign-in's endpoint, not yet seen: the release's end-to-end run confirms it), reads as `failed`, `sign-in`; a 401 from any other server, such as an MCP server's, doesn't (a coordinator call of 2026-12-07, open to the author's veto). OpenAI says "API keys are still the recommended default for automation" (same page); the product offers no API key: `codex login` is the fix it names.

**`claude setup-token`** (0125 Q3, [0137](../../decisions/0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md)): setup's step 8 and "schedule my brain" offer it for Claude Code jobs: "a one-year OAuth token… It does not save the token anywhere", used as `CLAUDE_CODE_OAUTH_TOKEN`, which ranks above a claude.ai sign-in; with it, claude.ai connectors don't load and "MCP servers you configure locally still work" ([authentication](https://code.claude.com/docs/en/authentication), read 2026-12-07), so the scheduled jobs, which pull from no app (§5.21.5), keep their Notion server. The token is kept in the system's secure store and read only by `run-due`, which gives it to the agent's environment and to nothing else (§5.21.8).

#### 5.21.5 Each job's write list, in plain words

The job table holds, per job, what `schedule show` prints (§5.21.6) and the **write list** that `run-due` checks (§5.21.3 step 9), from the same entries, so the words and the behaviour can't drift (0112 §5, 0123 §7). A path is **changed by the run** when it is in a commit made after the baseline (`git diff --name-only --no-renames <baseline>..HEAD`; with no commit at the baseline, every path in `HEAD`'s tree, `git ls-tree -r --full-tree --name-only HEAD`), or it is listed by `git status --porcelain --no-renames` at the end and wasn't listed in the baseline, or it was listed in the baseline and now has other content (§5.21.3 step 5), whether or not `git status` still lists it: a file edited before the run and put back to `HEAD`, deleted or edited again during it is changed by the run (0142 §3.1). A moved file is two changed paths, the old one and the new one, committed or not: rename detection is off in each read, since with it Git names only the new path of a committed move (#603). Work the user left uncommitted before the run, and the run left as it was, is therefore not the run's. Each of these Git commands must succeed, or the check fails (§5.21.3 step 9); a repository with no commit yet is read, not a failure. A file the user commits or edits in the brain while a run is going can't be told from the run's own and counts; the warning names its paths (§5.2), so the user can tell. `brain.json` is compared key by key, and `AGENTS.md` outside its structure block (§5.8.1) byte by byte.

| | `catch-up` | `weekly-review` |
|---|---|---|
| When | its slot (default 07:30 every day) | its slot (default Monday 08:00) |
| Reads | the Notion rows you set Ready, New meetings with a transcript, the drop folder, your linked repos' changes, the ticks of a Ready Weekly row; from 0.20.0 the rows you marked in each connected Notion database in source mode whose switch is on, only their mapped properties (0134 §6, capture-and-review §14.9.5); **no pull from your email, chat, file or sheet apps** (0125 Q1) | what changed in the brain this week, your Notion tasks and projects, the Weekly rows |
| May write, in the brain | notes (`domains/`, `areas/`, `goals/`, `projects/`, `archive/`, `knowledge/`, `sources/`, `reports/`), `_proposals/`, `_suppressions/`, `_journal/` while a write runs, `index.md`, `log/`, `AGENTS.md` inside its structure block, and in `brain.json` only `repos[].commit`, a Factory's `overview`, `notion`, `last_synced` and `published`, and a connected database's `check`; `_connected/passed.json` (both by `pull record`, §5.46.3); `_agreed/state.json` (§5.10.1) | `reports/` (the week's report), `_proposals/`, `_weekly/state.json`, `_agreed/state.json` (§5.10.1), the notes the clean-up changes alone and their views (`domains/`, `areas/` with `areas/briefs/` and its reads, `goals/`, `projects/`, `archive/`, `knowledge/`), `_journal/` while a write runs, `index.md`, `log/`, `AGENTS.md` inside its structure block; nothing in `brain.json`, `sources/` or `_suppressions/` |
| May write, elsewhere | Notion, only with `settings.publish: auto`; a drop-folder file moved to `processed/` | its snapshot under `~/.ultimate-brain/weekly/`; Notion (the week's row and Area reads), only with `settings.publish: auto` |
| Never | applies a change you haven't decided; writes a memory, "My rules" or a setting; changes a skill; touches a linked repo's files; creates a branch; writes to a database of yours, or offers to connect one (capture-and-review §14.9) | applies a proposal other than a mechanical clean-up item; reads or applies a tick; ingests; asks you anything |
| Spending ceiling | none with either agent; at most `settings.unattended.max_inputs` inputs a run | Claude Code: `settings.weekly.max_usd` (`--max-budget-usd`); Codex: none, its time and judgment budget only (weekly-review.md §10) |
| How to turn it off | "stop the daily catch-up" (`brain schedule remove catch-up`) | "stop the weekly review" (`brain schedule remove weekly-review`) |

A tool that needs an approval is assumed to fail when nobody is there (0123 §7): the run has only the tools the allow list gives, within the limits of its command (Claude Code), or the command's sandbox (Codex), as above. A job that would write outside its list stops and leaves the write for a session (the skill's rule, CC-381); `run-due`'s check is the record when it doesn't. A command that is only for the user to ask for refuses by itself while a job runs (cli.md §4.2).

#### 5.21.6 `brain schedule show`

Prints the job table's plain words (§5.21.5) for each job, with this brain's values filled in (its slot or `off`, `max_inputs`, `max_usd`, `settings.publish`), then the rules a run will apply: **every line of "My rules"** ([memory.md](../memory.md) §3.4's reader), under `These rules from My rules apply to every run:`, so nothing steers an unattended run unseen (0112 §5), and the pause when there is one. It answers "what runs on its own?" at any time, and setup's step 8 and "schedule my brain" show it before the yes (setup.md §7 item 12). It reads only the brain, and works with no schedule (each job `off`).

`--json`: `{ "jobs": [ { "job", "slot", "when", "reads", "writes", "writes_elsewhere", "never", "ceiling", "off", "write_list" } ], "rules": [ "<line>" ], "paused": <§5.2's schedule.paused> }`.

#### 5.21.7 Pause, resume and dismiss

- **`pause [--until <YYYY-MM-DD>]`** (0123 §7) appends `{ "since": <now>, "until": <the day after --until, 00:00 local, as UTC> | null }` to `settings.schedule.pauses` (schema §12), or, while the last pause is still on, sets its `until`. Every computer with the brain's entry obeys it once its copy of `brain.json` has it (a pull). `run-due` checks it before anything else it would start (§5.21.3 step 3).
- **`resume`** sets the last pause's `until` to now, keeping `since`, so the slots inside it stay known and are **never caught up** (0123 §7: "nothing before it was switched on is caught up"), whenever `run-due` next fires.
- **The pauses are kept as a list** so an earlier pause still holds after a later one starts. A pause whose `until` is more than 7 days ago is dropped at each write, since no slot that old is due (§5.21.1).
- **`dismiss <job>`** sets the job's `dismissed_to` to now in this computer's log: its missed slots so far are no longer shown or caught up (the user's "skip it", §5.2).
- **`data`** (CC-379): `pause` gives `{ "pauses", "paused" }` (the list as written, and §5.2's `schedule.paused`); `resume` gives `{ "pauses", "paused": null, "resumed" }`, `resumed` `false` when no pause was on (nothing is written then, unless a pause was dropped by the 7-day rule); `dismiss` gives `{ "job", "dismissed_to" }`.
- `pause` and `resume` write `brain.json` only, validated as `config set` does; the skill commits it. With `settings.schedule` not an object → `SCHEDULE_NOT_SET`. `--until` before today → `USAGE`.

Errors, from 0.20.0, besides those above: `BRAIN_CLI_NOT_FOUND`, and for `token` (§5.21.8) `NOT_A_TERMINAL` and `SECRET_STORE_UNAVAILABLE`. `status` gives the pause (§5.2), and the status line and the weekly header don't count a paused slot as missed.

#### 5.21.8 The scheduled sign-in, kept in the system's secure store (0.20.0, decision [0137](../../decisions/0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) §1; 0123 §3; 0125 Q3)

```text
brain schedule token set
brain schedule token remove
```

For scheduled **Claude Code** runs only: a token from `claude setup-token`, kept in this computer's secure store and read only by `run-due` (and once by `token set`, to check it before it is in use: 0.21.0, [0160](../../decisions/0160-the-command-that-saves-the-scheduled-sign-in-checks-it-first.md)), which puts it in the agent's environment as `CLAUDE_CODE_OAUTH_TOKEN` (§5.21.4). It is the first secret the product holds, and 0123 §3's rule holds for it: never in a file, in the brain, in `brain.json`, in a scheduler entry, in a log, in `_runs/`, on a command line or in any output; the brain's settings hold its name only; an agent sees a name and a state, never the value; a store that can't be read never falls back to a file or to the agent's own sign-in.

**The item.** One per brain on each computer, named by the brain's `<folder>-<hash>` (§5.21):

| | macOS | Windows | Elsewhere |
|---|---|---|---|
| Store | the user's default keychain, through `/usr/bin/security` | the Credential Manager: a generic credential (`CRED_TYPE_GENERIC`), `Persist` `CRED_PERSIST_LOCAL_MACHINE` ("visible to other logon sessions of this same user on this same computer and not visible to logon sessions for this user on other computers") | none: `token set` → `SECRET_STORE_UNAVAILABLE`, and runs use the agent's own sign-in |
| Name | service `eu.ultimate-brain.claude-token`, account `<folder>-<hash>`, label `Ultimate Brain: scheduled Claude Code runs` | target `eu.ultimate-brain/claude-token/<folder>-<hash>`, comment `Ultimate Brain: scheduled Claude Code runs` | — |
| Written by `token set` | `security add-generic-password -U -s <service> -a <account> -l <label> -w`, run on the user's terminal: with `-w` last, `security` itself prompts for the token, so the CLI never holds it while it is typed. From 0.21.0 this writes the item being checked, service `eu.ultimate-brain.claude-token.new`, and the checked value goes to the item in use through `security -i`, the command given on its standard input ("The check", below) | `powershell.exe -NoProfile -EncodedCommand`, run on the user's terminal: `Read-Host -AsSecureString` prompts (it shows asterisks), and the script checks the value (0.21.0) and writes the credential with `CredWriteW` (wincred), the value converted only in that process's memory | — |
| Read by `run-due` | `security find-generic-password -s <service> -a <account> -w`, its standard output read into memory: "Display the password(only) for the item found". The item's creator, `/usr/bin/security`, is "trusted to access its data without warning", so the same tool reads it with no prompt | `powershell.exe -NoProfile -NonInteractive -EncodedCommand` with `CredReadW`, its standard output read into memory | — |
| Presence (`status`) | `security find-generic-password -s <service> -a <account>` without `-w`: the item's attributes, not its value | `cmdkey /list:<target>`, which lists a credential's target and never its secret | — |
| Removed by | `security delete-generic-password -s <service> -a <account>` | `CredDeleteW`; the user also sees it, and can delete it, in Credential Manager under Windows Credentials | — |
| Locked | the login keychain is unlocked while the user is logged in, which is when the entry runs (§5.21.1); a locked keychain fails the read | the credential is the logged-on user's, which is the task's (`InteractiveToken`) | — |

Read against [security(1)](https://keith.github.io/xcode-man-pages/security.1.html), [CREDENTIALW](https://learn.microsoft.com/en-us/windows/win32/api/wincred/ns-wincred-credentialw) and [Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), on 2026-12-07. No vendor page says that a launchd job or a Task Scheduler task may read these items with nobody at the screen: **CC-379's check** reads the item from one scheduled run on each system, and names the outcome in its PR. On macOS it passed (2026-12-07, macOS 26.6.2, an unlocked login keychain): an item written by `security add-generic-password` in a terminal was read back by `security find-generic-password -w` from a launchd agent in the user's GUI domain, both from `/bin/sh` and from Node through `spawnSync`, as `run-due` does, with no prompt. The Windows read from Task Scheduler is still open, for the release's end-to-end run on Windows.

- **`token set`** needs `settings.schedule` with agent `claude` (`SCHEDULE_NOT_SET` without an object; `USAGE` with `codex`: `codex login` is Codex's fix), and a terminal on standard input and output: without one → `NOT_A_TERMINAL`, nothing written. So an agent's tool, which has no terminal, can't run it, and the token never passes through the agent session. Setup and "schedule my brain" tell the user to run, in a terminal of their own and not in the session: `claude setup-token`, copy the token it prints, then `brain schedule token set --brain <brain folder>` and paste it when asked. Running it again **replaces** the token (`-U` on macOS; `CredWriteW` on the same target on Windows): that is how a token that has ended after its year is renewed. It then writes `settings.schedule.token` `"claude-token"`, the name (schema §12), and `data` is `{ "name", "state": "saved", "setting" }`, never the value.
- **What to paste** (0.21.0, #720). Before the system's own prompt, `token set` prints on standard error, on macOS:

  ```text
  Paste the token that claude setup-token printed: all of it, on one line. It is not your computer's password.
  macOS asks for it twice and calls it a password: first "password data for new item", then "retype password for new item".
  Nothing shows while you paste. Paste it and press Enter, then paste it again and press Enter.
  ```

  and on Windows:

  ```text
  Paste the token that claude setup-token printed: all of it, on one line. It is not your computer's password.
  Windows asks for it once: "Paste the token from claude setup-token".
  Only asterisks show while you paste. Paste it and press Enter.
  ```
- **The check** (0.21.0, [0160](../../decisions/0160-the-command-that-saves-the-scheduled-sign-in-checks-it-first.md)). The value, without the spaces around it, is refused when it is clearly no sign-in token, for the first of these reasons that holds. The same list is used on both systems:

  | `reason` | Refused |
  |---|---|
  | `empty` | nothing was pasted |
  | `characters` | a character outside those of a bearer token (letters, digits, `-`, `.`, `_`, `~`, `+`, `/`, and `=` at the end), a space included |
  | `api-key` | an API key: it starts with `sk-ant-api`, `sk-ant-admin`, or `sk-` without `ant-` |
  | `too-short` | fewer than 40 characters |
  | `characters` | hexadecimal digits only, which is how `security` prints a value that isn't plain text |

  No prefix is required: the vendor's page states none ([authentication](https://code.claude.com/docs/en/authentication), read 2026-12-16), so a new one passes. No network call is made, so a token that has the shape and that Claude refuses is found by the first run (§5.21.4).
  - **Refused** → `INPUT_INVALID`, exit 4, `details` `{ "reason" }`, never the value, its length or a part of it. The item in use and `settings.schedule.token` stay as they were, so an earlier sign-in still works, and the message says so.
  - **macOS.** `security` prompts into the item being checked, which no run reads. The CLI reads it (`find-generic-password -w`), checks it, writes the item in use with `add-generic-password -U` through `security -i`, reads that back, and deletes the item being checked, also after a refusal or a failure. "Saved" needs the read-back to equal the new value. The value is never an argument of a process.
  - **Windows.** The prompt's script checks before `CredWriteW` and ends with an exit code that names the reason. The CLI never holds the value.
  - **Failures** → `SECRET_STORE_UNAVAILABLE`, exit 3. When the prompt fails (on macOS also when the two pastes differ) or the item being checked can't be read, nothing in use changed, and the message says so. When the read-back doesn't hold the new value, the message says it isn't known which sign-in is in use and to run the command again. In all of them `settings.schedule.token` is not written.
  - **An item being checked that can't be deleted** is the warning `SIGN_IN_COPY_LEFT`, or the last sentence of the error's message: it names the item, and the next `token set` or `token remove` deletes it.
- **`token remove`** deletes this computer's item and removes `settings.schedule.token`, so runs use the agent's own sign-in again, on every computer. An item on another computer stays until `token remove` or `schedule remove --here` runs there. `schedule remove --here` (§5.21) also deletes this computer's item for the brain. `data` is `{ "name", "removed" }`, `removed` `false` when this computer had no item. From 0.21.0 both also delete an item being checked that a stopped `token set` left on macOS. When an item is there and the store refuses to delete it (a locked keychain, a denied delete) → `SECRET_STORE_UNAVAILABLE`, exit 3, with the store's message, and nothing changes: `settings.schedule.token` stays, so the setting never says the token is gone while it is still stored.
- **`run-due`** reads the item at preflight only when the agent is `claude` and `settings.schedule.token` is set (§5.21.3 step 6). No item, or a read that fails → the run is `failed`, `secret-store`, the keyed problem `agent-sign-in` (§5.2), and no fallback. The value goes into the environment of the one agent process the agent-start module starts and is dropped from `run-due`'s memory once it has started; it is never passed to another process `run-due` starts. Whether Claude Code then passes the variable on to the commands it runs is not stated: CC-379's check runs one and records it, and no `brain` command reads `CLAUDE_CODE_OAUTH_TOKEN`.
- **Nothing else reads the token**, besides `token set`'s check: `status` checks presence only, and the status line, `schedule show`, the problem report and every other command don't touch the store.

#### 5.21.9 `brain schedule show --run`: what a run changed (0.22.0, decision [0144](../../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7, CC-541)

```text
brain schedule show --run <last | run id> [--json]
```

Answers "what did the last run change?" for one scheduled run recorded on this computer, in place of the job table: the notes it changed, the Notion pages it wrote, the questions it left, the inputs it didn't take in with their reason, and how each change can be undone. It is an option of `schedule show` and not a command of its own, because both read what runs on its own and neither writes (§4.1 lists `schedule show` as reading, whatever its options).

**It writes nothing.** No file, no log line, no ledger, no run, and no record of its own: it reads what 0.20.0 already records, the run log (`_runs/<job>.json`, §5.21.1), the run ledger (`_runs/inputs.json`, §5.50.1), the log (§3.9) and the brain's Git history, with read-only Git (`git log`, `git show`, `git status`). It makes no network call. It is administrative access (eligibility.md §7): nothing it prints is an answer's evidence.

**Which run.** `last` is the run started last of either job, a run `paused` left out (it did nothing). A run id names one of the runs the two logs keep (30 a job); one they don't hold → `UNKNOWN_ID`. With no run in either log, `last` is no error: `run` is `null`, every list is empty, and it prints `No scheduled run is recorded on this computer yet.` A run on another computer is that computer's to show: its log is gitignored (§5.21.1).

**The run's window** is from its `started` to its `ended`, or to now while `ended` is `null` (a run still going). What the run did is read inside it:
- **its commits:** the commits reachable from `HEAD` whose committer time is in the window, oldest first;
- **its log lines:** those whose timestamp is in the window;
- **its ledger:** a `catch-up` run's is the ledger with the run's `slot` that has an attempt in the window (§5.50.6 finds it the same way). A `weekly-review` run has none.

```json
{ "data": {
    "run": { "id": "run-7k2m9q4x", "job": "catch-up", "slot": "2026-12-10T06:30:00Z", "started": "2026-12-10T06:31:05Z", "ended": "2026-12-10T06:44:10Z", "outcome": "complete" },
    "git": "read", "ledger": "found",
    "commits": [ "4f1c2a9e0b7d…" ],
    "notes": [
      { "id": "dec-7k2m9q4x", "type": "decision", "change": "created", "title": "Vendor stays Acme", "path": "knowledge/decisions/vendor-stays-acme.md", "shown": "whole", "undo": "remove", "before": null },
      { "id": "src-4m9q2x7c", "type": "source", "change": "created", "title": null, "path": null, "shown": "id", "undo": "remove", "before": null },
      { "id": "mtg-8c4n2p7w", "type": "meeting", "change": "changed", "title": null, "path": null, "shown": "withheld", "undo": "changed-since", "before": "9a0b…" } ],
    "pages": [ { "id": "dec-7k2m9q4x", "type": "decision", "page": "6a7b…", "what": "note" }, { "id": null, "type": null, "page": "2b3c…", "what": "minutes" } ],
    "questions": [ { "id": "prp-3h8w2n6c", "status": "pending" } ],
    "left": [ { "id": "inp-3f9a1c7e5b20", "kind": "row", "place": "notion", "state": "left", "reason": "budget" },
              { "id": "inp-0b4e7d2a9c11", "kind": "file", "place": "drop-folder", "state": "skipped", "reason": "PRE_CHECK" } ],
    "failed_places": [] } }
```

- **`run`**: the run as recorded, with only these keys of §5.21.1: `id`, `job`, `slot`, `started`, `ended`, `outcome`, and when they apply `reason`, `nothing`, `open` and `places`. Never `says` (the run's own sentence, free text that may repeat what a source said) and never `paths` (a file's path can name a note: eligibility.md §6 rule 3; `status` names them, §5.2).
- **`git`**: `read`, or `unreadable` when the brain isn't a Git working tree or a Git command fails. Then `commits`, `notes` and `questions` are `null`, `pages` holds only what the log names, and the warning `RUN_CHANGES_UNREADABLE` says so: a history that can't be read is never shown as a run that changed nothing (0142 §3.1).
- **`ledger`**: `found`; `not-kept` for a `catch-up` run whose ledger isn't there (the file keeps 30, and a run that resumed it took its `slot`); `unreadable` when `_runs/inputs.json` exists and isn't of §5.50.1's shape; `none` for a `weekly-review` run. `left` and `failed_places` are `null` unless it is `found`.
- **`commits`**: the run's commits, oldest first, as full ids.
- **`notes`**: each note the run's commits added, changed or removed, in the folders a note lives in (schema §2) but `_proposals/`, which are `questions`. Sorted by type, then id. `change` is `created` (the run added it), `removed` (the run removed it) or `changed`. Files that aren't notes (`log/`, `index.md`, `_agreed/`, `brain.json`) are not listed.
- **`pages`**: the Notion pages the run wrote, by their ids: each listed note whose `last_synced`, in the version of its last commit in the run, is in the window (`what` `note`, `page` its `notion`); and each `minutes-written` and `meeting-file` log line of the run (`what` `minutes` and `meeting-row`, `page` the line's `page`, `id` and `type` `null`). A withheld note's page is `null` too (below). A page written and not recorded (the run stopped between the write and `sync record`) isn't seen.
- **`questions`**: each proposal the run's commits added, with its `status` now (`pending` while it waits for you; `removed` when the file is gone). A proposal is shown by its id only (eligibility.md §6 rule 1). An input set aside with a question is in `left`.
- **`left`**: each input of the ledger the run didn't take in: `state` `open` (nobody closed it), `left` (the budget), `skipped` (a blocker, a question, or a file that can't be read) or `failed`; `reason` the blocker's or the question's code, or `budget`, `unreadable` or `failed`, `null` when `open`. A `request` is in it only while open. Its `id`, `kind` and `place` are the ledger's (§5.50.2): a key, never a name. `failed_places` are §5.50.5's.

**What a note shows** (eligibility.md §6). `title` and `path` are shown only when `shown` is `whole`: the note is a kind the exclusion rule checks (an Area, a Goal, a Project, a person, an org, a meeting, a decision, a question, a concept, a reference, a Domain), it is in the brain now, and an answer surface would return it whole, title included. Otherwise both are `null`, and `shown` says why:
- `withheld`: restricted whole, or with a restricted part that withholds its title (§6 rules 1 to 3); shown by its type and id only, and its page by `null`;
- `id`: a source, whose title is often an item's subject or a file's name (capture-and-review §14.5); a memory, whose title is the memory itself, read with `recall`; and a view or a report, made from other notes;
- `gone`: no longer in the brain.

So the reply holds no text of a source and no title of a withheld note: ids, Notion page ids, keys, codes, counts, times and the titles and paths of notes shown whole.

**How each change is undone.** The program says what can be undone and from where; the skill does it with your yes, as any write (it changes no reviewed note without a proposal, 0003). Each note has `undo`:

| `undo` | When | `before` |
|---|---|---|
| `remove` | the run created it, and nothing changed it after the run's last commit | `null` |
| `restore` | the run changed or removed it, and nothing changed it after | the parent of the run's first commit that touched it: its version there is the one before the run |
| `cleanup` | it was changed by a clean-up commit of the run (trailer `Cleanup: <proposal>`): `brain cleanup undo <proposal>` takes it back (§5.38), with `proposal` | `null` |
| `changed-since` | a commit after the run's last commit touched it, or it has changes not committed: it is yours to look at in a session, never taken back over what came after | as for `restore` |

A question that waits is declined in the session like any other (capture-and-review §7). **A page in Notion isn't undone by the brain:** Notion keeps each page's version history, and the reply names the pages. An input isn't undone: it stays in its place until it is taken in.

**Human output.** One line for the run (`The catch-up for 2026-12-10 06:30 (run-7k2m9q4x): complete.`, with the reason when there is one), then one section each for what isn't empty: `Notes changed`, `Notion pages written`, `Questions left`, `Not taken in`, `To undo`. A note is `<type> <id>` with ` "<title>"` when shown whole; a withheld one adds `, title withheld`. A run with no commit, no page, no question and nothing left says `It changed nothing.`

**The limits.** A commit is the run's by its time, so a commit made in the window by someone else (on another computer, then pulled) is counted as the run's, and a commit with a wrong clock is missed. A run that stopped half way shows what it committed and what its ledger left open; what it wrote and didn't commit is in no commit, and `status` names it (`backup`, §5.2). macOS and Windows: no difference.

Errors: `USAGE` (`--run` with no value), `UNKNOWN_ID`.

---
