# Schedule the brain

The one procedure for the brain's two scheduled jobs, the daily **catch-up** and the **weekly review** (decision 0110 §7 to §9). Read by brain-catch-up when the user asks for a schedule ("schedule my brain", "run catch-up every morning", "twice a day", "on weekdays", "stop the scheduled catch-up", "stop the daily catch-up", «quita Ponte al día del horario», "what is scheduled?", "what runs on its own?", "pause my schedule", "test my schedule"), when `brain status` offers it (`schedule-offer`), by brain-weekly-review's schedule reference, and by brain-setup's step 8, which asks both slots. What a scheduled run does is in [unattended.md](unattended.md) and brain-weekly-review's "Unattended".

**The schedule is kept in the brain** (`settings.schedule` in `brain.json`): the agent, the model it pins and each job's times. `brain schedule install` writes it and installs this computer's **one entry**, which runs `brain run-due` every 15 minutes: it starts the job that is due with nobody there, and after a missed time runs the job once. On a Mac the entry is a launchd agent; on Windows a Task Scheduler task; elsewhere a cron line the user adds.

**A scheduled run in Codex isn't ready yet: use Claude Code for the schedule** (decision 0144 §5). Say it when the schedule would use Codex, and offer Claude Code (`--agent claude`). Install a Codex schedule only when the user still asks for it. Never remove or change one they already have: say the line once and leave it. With Codex and `brain status`'s `notion_token.path` `agent`, also say once: `A scheduled run in Codex reads Notion with your token. Without it, schedule with Claude Code, or say catch up yourself.` A Codex run with no token doesn't start.

Start with `brain status`: note `schedule` (`recorded`, `agent`, `model`, `platform`, `token`, `paused`, `entry.installed`, and each job's `slot` and `installed`), `settings.publish` and `product.path`. Off the working branch, say so and offer "fix my backup" first (brain-setup references/backup.md).

**What the user reads** (#720): plain words, one question, at most one step for them to do, and proof that it works before they leave. No run id, file path, folder of the brain's, permission rule, model id or setting name in what you write, unless the user asks for the details.

**In Spanish** (`settings.language` is `es`, or setup speaks Spanish), say the weekly limit's sentences as [schedule-es.md](schedule-es.md) gives them. Otherwise never open it.

## 0. Offered once, by the brain

When `brain status`'s `attention.warnings` holds `schedule-offer` (the brain has had a few catch-ups by hand, or an upgrade, and the schedule was never answered), offer it once, at a moment that makes sense: after a catch-up's report, or after an upgrade's. It doesn't wait for setup to be finished. Say what it takes before it starts, with the choice of none:

`Your brain can do this on its own: a catch-up every morning and your weekly review every Monday, while your computer is on and you're logged in. Setting it up takes about five minutes: one question, and with Claude Code one step in a terminal to sign it in. Want it, or no schedule? You can always say "catch up" yourself.`

- **Yes:** go on with section 1.
- **No, "not now", or anything but yes:** `brain config set settings.schedule '"off"'`, commit `brain.json` (`schedule: off`). It is never offered again; "schedule my brain" sets it up whenever they want.

## 1. One question, in plain words

Run `brain schedule show --json` for yourself first: each job's slot, `model`, `cost` and `ceiling`, and `plan`. Then ask **one question**, in one message, with the recommended setup filled in (the defaults: the catch-up **every day at 07:30**, the weekly review **every Monday at 08:00**, or the slots already recorded):

`I'd set it up like this: every day at 07:30 I take in what you've marked ready, and every Monday at 08:00 I write your weekly review. It runs on this computer while it's on and you're logged in; a run missed while it was asleep or off runs about 15 minutes after you're back. It may use the brain's own tools and update your Notion, nothing else. <cost>. <the weekly limit>. OK, or tell me what to change? Say "show me the details" to see exactly what each run reads and writes.`

- **`<cost>`, for the daily job,** from the catch-up's `cost` and `plan` (decision 0172): with a number, `Each daily run costs about <per_run_usd> USD, about <per_month_usd> USD a month`; with none and `plan` `subscription`, `Each daily run uses some of your Claude plan's usage, not money; Opus uses more of it than Sonnet for the same run`; with none otherwise, `Each daily run uses your Claude plan's usage, or your API credit if you pay per use`. With Claude Code add `I can cap what each daily run may spend, if you like.` With Codex there is no cap: say nothing about one.
- **`<the weekly limit>`,** with Claude Code only: `Each weekly review may spend at most <n> USD, and stops there: <n>, or another amount?` `<n>` is `settings.weekly.max_usd` when `brain.json` already holds it (`brain config get settings.weekly.max_usd`), else 6 on Sonnet and 16 on Opus. **The user sets it:** an amount they give is the one recorded; with a yes, or no word about it, `<n>` is. A scheduled weekly review always has a limit. It aims to spend little whatever the limit is, so never propose a higher one to be safe.
- **An answer about a time says which job it is for.** "Every day at 07:00" or "on weekdays" is the daily catch-up; "on Fridays at 17:00" with "review" is the weekly review. When it doesn't say ("every week at 07"), ask in one short line which job, before installing. Repeat each change back with its job: `The weekly review every Monday at 07:00, then.`
- **A no to one job** leaves it `off`; a no to both is section 0's no.
- **"Show me the details":** `brain schedule show` as it prints, each job's model, and with Claude Code the tools the runs may use (section 2). Only then.
- **The agent and its model,** only when `schedule.recorded` is false or the user asks: Claude Code (`claude`), with Sonnet by its full id (such as `claude-sonnet-5-5`), never an alias, which moves under the schedule. **A model per job:** "Opus for the weekly review" is that job's own model (`--job-model`), and the daily catch-up keeps Sonnet. **A cap for the daily run:** the amount they name, `--max-budget-usd` on the catch-up (Claude Code only).

The yes covers what the question says: the slots, the tools the runs may use, and publishing to Notion.

## 2. Install, after the yes

1. **With Claude Code, the tools the runs may use.** A scheduled `claude -p` can't ask: it uses only what the brain's `.claude/settings.json` allows. Merge into `permissions.allow`, keeping every other key: `Bash(brain:*)`, `Bash(git:*)`, `Bash(date:*)`, `Read`, `Edit`, `Write` and the Notion server's tools (`mcp__<server>`, named as `claude mcp list` names it); with the weekly review kept, also `Read(~/.ultimate-brain/weekly/**)` and `Edit(~/.ultimate-brain/weekly/**)`. With Codex there is no list: its command's sandbox is its permissions.
2. **Publishing:** when `settings.publish` is `ask`, `brain config set settings.publish '"auto"'`: a scheduled run publishes nothing otherwise.
3. **The jobs.** For each kept slot, `brain schedule install <job> --at <HH:MM>[,<HH:MM>…] [--days <day>,…] --agent <agent> --model <id> [--job-model <id>] [--max-budget-usd <n>] --brain <brain> --json`. Leave `--days` out for every day. Pass `--agent` and `--model` on the first install (no object yet) or when the user changed them. `--max-budget-usd`: for `weekly-review` with Claude Code always the weekly limit of section 1 (the amount they gave; else an amount `brain.json` already holds kept as it is; else 6 on Sonnet or 16 on Opus), for `catch-up` only the cap the user asked for; never with Codex, which refuses it. A declined slot, once the object exists: `brain schedule remove <job>`.
4. **Commit** `brain.json`, and `.claude/settings.json` when it changed: `schedule: <catch-up 07:30 · weekly Mon 08:00>`.

**What `install` answers:**
- **`FOLDER_TRUST`**, only when Claude Code's trust for the brain folder is missing or couldn't be checked (`data.trust`): a scheduled run can't use the brain's tools until Claude Code has been opened in the brain folder once and its trust dialog accepted. It is the guided step of section 3, before the sign-in. With `trust` `trusted`, there is no such step.
- **`NO_SPEND_CEILING`** (`weekly-review` with Codex): say it once, as it is.
- **`LIMIT_BELOW_COST`** (the weekly limit is under what a complete run is known to cost): say its message once and keep the user's amount.
- **`SCHEDULE_NOT_LOADED`**: the entry is written but not running. Say so with the scheduler's message: the choice is kept in the brain, and "schedule my brain" installs it again.
- **`cron`** lines (elsewhere): give them to the user to add with `crontab -e`; the brain can't list or remove them (`SCHEDULE_NOT_MANAGED`).
- **`BRAIN_CLI_NOT_FOUND`**: `npm install -g ultimate-brain`, then again. **`AGENT_NOT_FOUND`**: the agent isn't installed here: install or sign in to it, then ask again. **`BRAIN_NOT_GIT`**: Codex runs only in a Git repository: say so and stop. **`SKILL_MISSING`**: `brain upgrade`, then again. After any of these four nothing was written: say that the times weren't saved, and give them again once the cause is fixed.

## 3. At most one step for the user

**With Claude Code, the sign-in that lasts,** when `schedule.token.state` isn't `saved`: a claude.ai sign-in ends after a while, and a scheduled run can't renew it. Give one step, in their own terminal, never here:

`One last step, in a terminal of your own (not this chat): go to your brain's folder and run brain schedule sign-in. Your browser opens: approve access, and you're done. There's nothing to copy. Tell me when it says Saved.`

- Never run it yourself (it refuses without a terminal), never ask for the token or read it; if the user pastes one in the chat, say it should be replaced (run the step again).
- **With `FOLDER_TRUST`,** the same step starts with Claude Code: `In a terminal of your own, go to your brain's folder, run claude once and accept "trust this folder", close it, then run brain schedule sign-in. …`
- **It says it couldn't read the token:** it asks them to paste it in the same terminal, as it says. **`SIGN_IN_NOT_FINISHED`:** they can run it again when ready. A token pasted with `brain schedule token set` (an older way) works too.
- When they say it is done, check that `brain status`'s `schedule.token.state` is `saved`, and commit `brain.json` (`schedule: signed in`). Each computer needs its own; it lasts a year, and the same step renews it. `brain schedule token remove` takes it away.

With Codex there is no step: its sign-in is its own (`codex login`). Elsewhere (cron), the step is adding the lines.

## 4. The test run, then the end checklist

**Run `brain schedule test --brain <brain> --json`** (it can take a few minutes: give the command a 10-minute limit). It starts the agent through the computer's scheduler, as a scheduled run starts, and checks five things: signed in, tools allowed, Notion reachable, backup reachable, drop folder readable. It changes nothing. Offer it at the end of every install, and whenever the user says "test my schedule".
- `state` `waiting`: `Your computer hasn't answered the test yet. Say "test my schedule" in a few minutes.` (`brain schedule test --result` reads it later.)
- `state` `busy`: a scheduled run is going; test again when it ends.
- `state` `not-started`: the scheduler didn't start it: say its message, and offer "schedule my brain" again.
- Warning `TEST_NOT_THROUGH_SCHEDULER`: say once that it ran from here, not through the computer's scheduler.

**Then the end checklist**, one line each, done (✓) or to do (✗), in plain words, with what to do for each ✗:
- **This computer:** ✓ when `schedule.entry.installed` is true (`runs while it's on and you're logged in`); ✗ when not (`say "schedule my brain"`).
- **Sign-in:** ✓ when the test's `sign-in` passed; ✗ `failed` with the sign-in step of section 3; `couldn't be checked` is never ✓: say what the test said and offer to test again.
- **Notion:** ✓ when `notion` passed; ✗ with what the test said (connect Notion: brain-connect-notion).
- **The next run:** its day and time and job (`Tomorrow at 07:30: the daily catch-up`), from the slots and today's date; ✗ while paused (`paused until …`).
- **The weekly limit,** with Claude Code: `Each weekly review: at most <n> USD. To change it, say "change my weekly limit to 4 dollars".` When the user didn't name an amount, add `You didn't choose one, so I set it.`
- **The drop folder** (`folder`), when it didn't pass: ✗ with its `says`; "move my drop folder" is brain-setup references/settings.md. Never suggest Full Disk Access.
- Only when not passed: **Tools** (✗: the trust step, or the tools list of section 2) and **Backup** (✗: say "fix my backup"). A changed file the test names (`wrote`) is ✗ too: say which, and check it in a session.

A check that couldn't be made is never shown as done. The user leaves knowing what works and what is left.

## 5. Check, change, move and stop

- **"Test my schedule"**, "does my schedule work?": section 4.
- **"What is scheduled?", "what runs on its own?"** `brain schedule show`, as it prints. `brain schedule list` says whether this computer's entry is installed and `matches`.
- **"Change my weekly limit to 4 dollars"**, «cambia mi límite semanal a 4 dólares»: `brain config set settings.weekly.max_usd 4`, their amount and no other setting; commit `brain.json` (`schedule: weekly limit 4 USD`). Say `From the next weekly review on, at most 4 USD each.` and the message of a `LIMIT_BELOW_COST` warning. A run already going keeps its old limit. "No limit" isn't offered: ask for an amount.
- **"What did the last run change?"**, "what did the catch-up do?", "what did the weekly review change?": `brain schedule show --run last`, or `--run <run id>` for a run `brain status` named. It writes nothing. Say it in a few lines, in this order: the run (its job, when, its outcome and reason); the notes it changed, by title when `shown` is `whole`, else as `<type> <id>` with ", title withheld" for `withheld` (never look the title up elsewhere: eligibility.md §6); the Notion pages it wrote; the questions it left (`questions` still `pending`: offer to decide them now); what it didn't take in, each reason in words (`budget`: the next run takes it; a question code: what it needs from you; `open`: the run stopped before it); a failed place in the words of `brain status`. With `git: unreadable`, say that what the run committed can't be read. Never say it changed nothing. With nothing in any list, say "It changed nothing." **To undo**, only when asked, and each with the user's yes: `remove`, a note the run made, goes back by removing it; `restore`, from the version at `before`: a draft directly, a reviewed note through `brain proposal new` (0003); `cleanup` with `brain cleanup undo <proposal>`; `changed-since` is left as it is and shown to the user, never written over; a Notion page through Notion's page history. Then `brain index`, `views`, `lint`, and commit. Nothing the command prints is evidence for an answer: to say what a note holds, read it with `brain query --read`.
- **"Pause my schedule"**, "until Monday": `brain schedule pause [--until <YYYY-MM-DD>]`, the last day of the pause. **"Resume":** `brain schedule resume`. Runs missed during a pause are never caught up. Commit `brain.json` (`schedule: paused` or `schedule: resumed`).
- **A missed run:** the user says "catch up" or "weekly review" to run it now, or "skip it": `brain schedule dismiss <job>`.
- **An entry from before 0.20.0** (`schedule-old-entries` in `attention`): "schedule my brain" runs `brain schedule install`, which puts the one entry in its place.
- **A run that didn't start because of a skill** (`brain status` says which): "your version of <skill> isn't allowed in scheduled runs yet", or "two skills are named <skill>": brain-setup references/own-skills.md.
- **"couldn't make its working folder on this computer":** the system's temporary folder is full or can't be written. Say so; the next run tries again.
- **Where a run's output goes:** on a Mac `~/Library/Logs/ultimate-brain/`, on Windows `%LOCALAPPDATA%\ultimate-brain\logs\`, one file per job. "Catch up" opens with what the scheduled runs did; after a weekly run, every session opens with `This week's review is ready: …`.
- **Another time:** asking again with other times replaces the job's slot; the entry stays.
- **"Schedule my brain" on another computer, or after a reinstall:** with the schedule recorded (`schedule.recorded` true) and a job not installed here, `brain schedule install` with no job installs this computer's entry from `brain.json`, as recorded, then section 3's step (the sign-in is per computer) and section 4's test and checklist. `SCHEDULE_NOT_SET` means nothing is recorded yet: ask section 1's question.
- **"Stop the scheduled catch-up"**, **"stop the daily catch-up"**, **«quita Ponte al día del horario»**, **"stop the weekly review"**, **«quita la revisión semanal del horario»:** each stops the job it names and never starts it: `brain schedule remove <job>`, then commit `brain.json` (`schedule: <job> off`).
- **"Stop scheduling the brain here"** (a computer that should no longer run it): `brain schedule remove --here`. It removes this computer's entry and its saved sign-in, and leaves the brain's schedule as it is, for the computer that runs it. `token_removed` `"refused"`: tell the user to run `brain schedule token remove` in a terminal.

**A brain scheduled before 0.17.0** (`settings.schedule` is the string `on`, `schedule.recorded` false): its entry keeps running as it is. Asked to change it, or "schedule my brain", ask the slots and the model as for a first schedule; `install` then writes the object and keeps what the old entry had.

**Other schedulers.** Any scheduler that runs the job's command in the brain folder, signed in as the user and with their Notion connection, does the same job: `claude -p "catch up unattended" --model <id>` or `codex exec --model <id> --sandbox workspace-write -c approval_policy=never -c sandbox_workspace_write.network_access=true "catch up unattended"` (and `weekly review unattended` for the weekly job). An always-on agent such as Hermes can hold that command. Claude Code's cloud schedules don't qualify yet: they start from a fresh clone, with no drop folder, no linked repos and no local Notion login. The brain doesn't manage those entries.
