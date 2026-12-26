---
name: brain-setup
description: Guide a new user through their brain's first-time setup, resuming where it stopped. Use when the user says "set up my brain", "continue setup", "fix my backup", "save my changes", "show my brain's warnings", "I know" about one, "where am I in setup?", "show my setup report", "set up my Notion token", "check the minutes prompt again", "check Notion Brain Assistant again", after `brain init`, or when `brain status` shows a Setup line; or "talk to me more simply", "talk to me in Spanish", "shorter answers", "go back to normal", "show my brain in the status line", "upgrade my brain", "change how catch-up works", "check my skills". Covers prerequisites, two questions (credits, where meetings come from), the settings screen, the Notion template, connection and token, the minutes prompt, Notion Brain Assistant, identities, seeding, first value, the schedule, and a report without names.
---

# Set up my brain

One guided setup for a new brain (decision 0078, spec/setup.md in the Ultimate Brain repository). The steps run once, in a fixed order, because each needs the one before. The user can stop at any point: asked again, the skill **resumes at the first unfinished step**.

Run every CLI command as `brain <command> --brain <brain> --json`. Exit 1 means some items need attention; read them. Exit 2 or 4 means your command or input was wrong: fix it. Exit 3 or 5 means stop and report. Exit 10: report a bug. If `brain` isn't found, install it with `npm install -g ultimate-brain`, then retry. Before writing, read `.agents/write-path.md`.

## Rules for the whole setup

- **Nothing is written without a yes,** in the brain or in the user's Notion workspace, except what setup records about itself: the `setup` log lines, and the settings the user confirmed on the settings screen. The CLI writes; you ask.
- **Never send the user to a path under `npm root -g`.** `brain status` gives `product.path`, the folder of the installed product. Read its files yourself (`<product.path>/notion/TEMPLATE.md`, `<product.path>/notion/minutes-format.md`, `<product.path>/notion/brain-assistant.md`) and give the user the link, or the text itself to paste.
- **Ultimate Assistant's voice** (decision 0064): short messages, one question at a time (the settings screen and the seeding preview are the two exceptions, answered as a whole), each message ending with what the user does next.
- **In Spanish** (`settings.language` is `es`, or it isn't answered yet and the user writes in Spanish): take every screen, question and sentence of this skill from [references/es.md](references/es.md). Otherwise never open it.
- **Required items stop setup** until they are done. Say what is missing and how to fix it, and stop there; the next "set up my brain" resumes at that step. A required item can't be skipped, and an optional one is a setting whose value is recorded, so it never counts as unfinished.
- **The user can stop any time** ("stop", "later"). Log nothing for the step in progress (unless one of its checks had started, a test page or a test task: then log it `failed` with `reason=user-stopped`), commit what was written, and say: "Stopped at <step>. Say "set up my brain" to continue from there."
- **Commit** each step's writes with its log line, as `setup: <step>`: log first, then commit. **No commit before the Git identity exists** (step 2): until then, the log lines stay uncommitted and go into step 2's `setup: settings` commit, so no commit carries an identity Git made up. With `settings.push` `auto` and a backup, push after each commit (`git push`); a failed push is said with [references/backup.md](references/backup.md)'s words ("Not backed up: <reason>. Say "fix my backup".") and logged with reason `push-failed`, and setup goes on.
- **One working branch, no pull requests** (decision 0086): every commit goes on the brain's working branch (`brain status`'s `branch.working`). Never create a branch, a worktree, a pull request or a merge request in the brain, and never ask the user to merge on GitHub. `brain status` with the warning `BRAIN_OFF_WORKING_BRANCH`: say its message in one line and offer "fix my backup" before the next step ([references/backup.md](references/backup.md), which also says how to pass on `attention.warnings`).
- **The remote is "the backup"** in everything the user reads, with no Git word unless they ask for the details ([references/backup.md](references/backup.md)).

## The `setup` log line

Each step that only an online or by-hand check can prove, and each step's outcome, is recorded with `brain log`:

```sh
brain log setup - step=<step> result=<done|failed|declined> [<key>=<value>…] --brain <brain> --json
```

- `<step>`: `started`, `prerequisites`, `settings`, `notion-mcp`, `connect`, `minutes-prompt`, `brain-assistant`, `identities`, `seeding`, `first-value`, `schedule`, `notion-token`, `finished`. (`first-meeting` is brain-catch-up's.) Write `started` once, the first time this skill runs in a brain with no `setup` line.
- `result=failed` adds `reason=<code>` from [references/report.md](references/report.md), "Reason codes". `declined` is used only by `schedule` (both slots declined) and `notion-token` (step 4c). `first-value` is `done` only when first value passes, else `failed` with `reason=first-value-unresolved`. A step can be logged several times: its latest line is its state.
- Extra keys: `prerequisites` adds `credits=yes|no meetings=<list>` (the list is one or more of `notion-ai`, `tool`, `paste`, `files`, in that order, joined by commas); `connect` adds `examples=<n>`, the template's Example rows moved to the trash (`0` when none was left); `seeding` adds `notes=<n> documents=<n>`; `brain-assistant` adds `agent=custom|instructions`, `mentions=pass|fail`, and `tidy_capture=`, `write_up=` and `refresh_report=`, each `pass`, `fail` or `skip`, and leaves out a check not run yet; `first-value` adds `tasks=`, `report=`, `organised=` and `answer=`, each `pass`, `fail` or `unsuitable` (`tasks` also `skip`, with Tasks off), and leaves out a check not run yet.
- **Values never carry names, paths, ids or the user's words.** Only the codes and counts above.

Read the lines back with `brain log find setup --brain <brain> --json`, oldest first: `pairs.step` and `pairs.result`. `LOG_UNREADABLE` never means "no line": stop and say so.

## Start or resume

On "set up my brain" (or "continue setup"):

1. **Status.** Run `brain status`, and `brain config get settings` (status shows only `publish`, `push` and `unattended`; `recall`, `markitdown`, `gh` and `schedule` are in `brain.json`, absent meaning `off`). Note `product.path`, `modules`, `notion`, `branch` and its warning, and the `setup` block: `checks` (`git_identity`, `remote`, `databases`, `drop_folder`, `language`, `owner_person`), `recorded` (the timestamps of `notion-mcp`, `minutes-prompt`, `brain-assistant`, `seeding`, `first-value`, `schedule`), `first_value` (the latest first-value attempt, when `status` has it), `template_version`, `required`, `next`, `finished`. Read the `setup` log lines too, for the steps `recorded` doesn't hold (`prerequisites`, `settings`, `connect`, `identities`, `finished`). No `setup` line at all: log `step=started result=done`.
2. **Online checks**, the cheap ones `status` can't make:
   - **Notion:** search for the page **Brain Data** (**Datos del cerebro** in a Spanish space) through the Notion MCP. Found once: the connection works. No Notion tools in this session, or not found: step 3 is unfinished again, even when it was recorded.
   - **The Example rows,** in a duplicate of the template (`notion.template_version` set) whose latest `connect` line isn't `result=done`: step 4 is unfinished, even when `checks.databases` passes, and runs again to remove what is left ([references/notion.md](references/notion.md), "The Example rows").
   - **The backup is private** (`gh` is required, references/prerequisites.md): `gh repo view --json isPrivate` in the brain folder, when `origin` is set. `false`: step 2 is unfinished again, logged with reason `remote-public` ("Your backup is a public repository. Make it private? I'll run `gh repo edit --visibility private --accept-visibility-change-consequences`."). `gh` missing or signed out: step 1 is unfinished again, and its message (`gh-missing`, `gh-signed-out`) is the fix.
   - **A recorded step whose online check fails now** is logged `failed` with its reason (`notion-unreachable`, `brain-data-not-found`, `remote-failed`, `remote-public`, `gh-missing`, `gh-signed-out`), then `brain status` is run again, so the count below is the one after the checks.
   - **Never re-run a by-hand check recorded as done** (the minutes prompt, Notion Brain Assistant): its log line is the proof.
3. **Find the first unfinished step,** in this order:

   | # | Step | Done when | Guide |
   |---|---|---|---|
   | 1 | Prerequisites | the latest `prerequisites` line is `done` | [references/prerequisites.md](references/prerequisites.md) |
   | 2 | Settings screen | the latest `settings` line is `done`, `checks` `git_identity`, `remote`, `drop_folder` and `language` pass, and the backup is private | [references/settings.md](references/settings.md) |
   | 3 | Notion template and connection | `notion-mcp` is recorded and the search above finds Brain Data once | [references/notion.md](references/notion.md), "Step 3" |
   | 4 | Connect the brain to Notion | `checks.databases` passes and, in a duplicate of the template, the latest `connect` line is `result=done`, written only once no Example row is left (in a space built from the prompts, log `connect` done with `examples=0` when it has no line yet) | [references/notion.md](references/notion.md), "Step 4" |
   | 4a | The minutes prompt, only when `meetings` holds `notion-ai` | `minutes-prompt` is recorded | [references/notion.md](references/notion.md), "Step 4a" |
   | 4b | Notion Brain Assistant, only with `credits=yes` | `brain-assistant` is recorded | [references/notion.md](references/notion.md), "Step 4b" |
   | 4c | Your Notion token, for the workspace's owner: never required or counted | `notion-token` is recorded, or `notion_token.name` is set | [references/notion.md](references/notion.md), "Step 4c" |
   | 5 | Identities | `checks.owner_person` passes (log `identities` done when it has no line yet) | [references/notion.md](references/notion.md), "Step 5" |
   | 6 | Seeding | `seeding` is recorded | [references/seeding.md](references/seeding.md) |
   | 7 | First value | first value passes: the latest `first-value` line is `result=done`, every applicable check `pass` (`tasks` `skip` only with Tasks off). An attempt that didn't pass is unresolved: resume runs only the checks not passed | [references/first-value.md](references/first-value.md) |
   | 8 | The schedule: the weekly review and the daily catch-up | `schedule` is recorded (done or declined); offered only once first value passes, on macOS and Windows | [references/first-value.md](references/first-value.md), "Step 8" |
   | end | Setup report | a `finished` line exists, written only once steps 1 to 8 are done | [references/report.md](references/report.md) |

   A step the answers leave out (see "The two answers" below) is skipped, and `brain status`'s `next` already skips it. On a line from before 0.17.0, `notion_ai=no` leaves out both 4a and 4b, as before. A check that failed in an earlier step (a Git identity removed since) makes that step the first unfinished one: fix only the failing item, then go on.
4. **Say where setup stands,** in one line, then start that step: "Setup: 6 of 9 done. Next: paste the minutes prompt." The counts are `setup.required.done` and `setup.required.total`, the required items only; once they are all done, say "All <total> required items done. Next: <the next step>." (describe your work, check the first results, or choose the schedule). A first run says instead: "Let's set up your brain. It takes about an hour, and you can stop any time: say "set up my brain" to pick up where you left off."
5. **Run the steps** from there, each by its guide, in order. After each, run `brain status` again before the next.
6. **Unresolved first value stops setup at step 7,** like a required item: say what is left and how to resume; no schedule, no `finished` line.
7. **Everything done:** say so in one line, and offer only what is left: the setup report when no `finished` line exists (then log `finished`), the schedule when it was never answered, and Spanish replies (references/settings.md, "Spanish replies, offered once").

**A brain set up before 0.14.0** (no `setup` line, `status` says `finished`) runs the same way: it writes `started`, records what passes, and goes on from the first unfinished step.

## The two answers (0.17.0, spec/setup.md §13)

Notion AI is optional. Step 1 asks two questions ([references/prerequisites.md](references/prerequisites.md)), logged on the `prerequisites` line and nowhere else. What each answer installs or leaves out:

| Answer | Installs | Leaves out |
|---|---|---|
| Credits: yes | step 4b, Notion Brain Assistant as a Custom Agent with its three buttons | nothing |
| Credits: no | nothing | step 4b. The personal-Instructions path is not installed. **The buttons' line**, said once on the settings screen and once with the setup report: "Tidy capture, Write up and Refresh report message Notion Brain Assistant, so they do nothing on your plan. Ask me instead: "tidy that capture", "write up this document", "refresh this report"." Notion Brain Assistant's skills run from this session by name ("prep my 3pm", "what's due today": the ultimate-assistant skill) |
| Meetings hold `notion-ai` | step 4a, the minutes prompt walked through and checked in the Notion AI chat | nothing |
| Meetings without `notion-ai` | nothing | step 4a. Say once where the minutes come from instead: the agent writes them for a meeting that has a transcript and none, for the user to check before Ready ("catch up" offers them); with `tool`, give the minutes prompt's text (`<product.path>/notion/minutes-format.md`'s text block) and the guide for other tools (`<product.path>/docs/setup.md`), to use in that tool, unchecked and not a step; with `files`, say where transcript files go: the drop folder's `meetings/` folder (or any `.vtt` or `.srt` file in the drop folder) |

- **The count.** `brain status` counts 7 required items, plus the minutes prompt with `notion-ai`, plus Notion Brain Assistant with `credits=yes`. Say the count it gives ("Setup: 4 of 8 done"), never a fixed number.
- **Changing an answer later** ("ask me the setup questions again", or "I have Notion credits now"): ask the two questions again and log a new `prerequisites` line; the latest counts. A step newly taken (credits now yes) is next. A step newly left out stays recorded but no longer counts. Nothing installed in Notion is removed.
- **Meetings without Notion AI** come from any tool, a paste or a file, and are read the same way (brain-ingest references/minutes.md).
- **How-to questions** go to the agent (brain-howto), with or without Notion Brain Assistant.

## Asked outside the steps

- **"Show my setup report":** [references/report.md](references/report.md), also while first value is unresolved. Showing or filing it marks nothing done and unlocks nothing.
- **"Check the report again"** (or any first-value check): run that check (references/first-value.md) and log a new attempt.
- **"Set up my Notion token":** step 4c, whatever was recorded.
- **"Check the minutes prompt again"** or **"check Notion Brain Assistant again":** run that check (references/notion.md) and log it again, whatever was recorded.
- **"Ask me the setup questions again"** (or the user says their plan or their meetings changed): "The two answers", above.
- **"Back up: remind me"**, **"change my drop folder":** the settings item, applied alone (references/settings.md, "Changing one setting later"); **"move my drop folder"**: its section there. **"Turn off gh"** or **"turn off markitdown"**: early access needs it (references/settings.md, items 10 and 11); nothing is written.
- **"Fix my backup"**, **"save my changes"**, **"show my brain's warnings"**, **"I know"**, **"skip it"**: [references/backup.md](references/backup.md). No `setup` line.
- **"Show my brain in the status line"**, **"remove it"**: references/settings.md, "Item 14".
- **"Upgrade my brain"**, a refused commit of a skill, or **your own version of a skill:** [references/own-skills.md](references/own-skills.md). After an upgrade, Spanish replies as above.
- **"Talk to me in Spanish"**, **"answer in English"**: references/settings.md, "Item 5".
- **"Talk to me more simply"**, **"shorter answers"**, **"go back to normal"**: [references/settings.md](references/settings.md), "Changing the response style". Not a setup step.
- **Something setup doesn't cover** (a catch-up, a question to the brain): say setup is paused at its step, and hand over to the skill for it.
