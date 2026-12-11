# The setup report

At the end of setup, and whenever the user asks "show my setup report", write the report, show it **whole**, then ask: "Send this to the product as a `beta-setup` issue, to help fix setup? The issue is public and appears under your GitHub name. Nothing else is sent." It is filed **only after a yes**. There is no telemetry: nothing is sent any other way.

## What it holds

Counts and codes only, from the `setup` log lines, `brain status` and your own name as the agent:

```text
Ultimate Brain setup report
CLI 0.14.0 · skills ultimate-brain-skills 1.4.0 · agent Claude Code · platform darwin
Notion credits: yes · meetings: notion-ai, files · modules: orgs, documents, reports, tasks
Time: 52 min (first setup line to the last)
1 prerequisites: done
2 settings: done (markitdown on, gh on)
3 notion-mcp: failed once (notion-unreachable), then done
4 connect: done (template 0024, 15 examples removed)
4a minutes-prompt: failed once (shape-wrong), then done
4b brain-assistant: done (custom agent, mentions pass, buttons 3 of 3)
5 identities: done
6 seeding: done (14 notes, 4 documents)
7 first value: passed on attempt 2 · tasks pass · report pass · organised pass · answer pass
8 schedule: weekly review Mon 08:00 · catch-up 07:30 · Claude Code
```

- **Header:** the CLI version (`brain --version`), the skills snapshot's name and version (`skills` in `brain status`), the agent (Claude Code or Codex), the platform (`node -p process.platform`).
- **Plan and modules:** `credits` and `meetings` from the latest `prerequisites` line (`Notion credits: yes|no · meetings: <list>`, the list with `, ` between its values); on a line from before 0.17.0, `Notion AI: yes|no · Custom Agents: yes|no` from its `notion_ai` and `custom_agents`; then the modules that are on.
- **Time:** from the first `setup` line to the last, in minutes (hours and minutes above 90).
- **One line per step,** from all its lines in order, the latest deciding its state: `done`, `failed (<reason>)`, `failed <n> times (<reason>, <reason>), then done` (a step done, then failed on a re-check, then done again, counts its one failure), `declined` (shown as `off` for the schedule), or `not reached`. Step 8, when done, shows the kept slots and the agent from `brain status`'s `schedule` (`weekly review Mon 08:00 · catch-up 07:30 · Claude Code`; a declined slot left out; `Codex` for Codex), never the model's name. Add in brackets only what the examples show: the `markitdown` and `gh` settings, the template version (`unknown` when `template_version` is null) and the Example rows removed (from the latest `connect` line's `examples=`, left out when `0`), the seeding counts. Step 4b's brackets: the agent kind, `custom agent` or `personal instructions` (from the line's `agent=`, else the `prerequisites` line's `custom_agents`), then `mentions <pass|fail>` and `buttons <passed> of <applicable>` (`buttons skipped` with personal Instructions); a line written before these keys existed shows the agent kind alone. Step 7 has its own form, below.
- **Step 7:** `passed on attempt <n>` or `unresolved after <n> attempts`, counting its `first-value` lines, then each check from the latest line (`not run` for a check left out, `skip (Tasks off)`). While first value is unresolved, step 8 reads `not offered (first value unresolved)`.
- A step the answers leave out reads `not taken (no Notion credits)` (4b) or `not taken (meetings without Notion AI)` (4a). On a line from before 0.17.0, `notion_ai=no` gives both 4a and 4b `not required (no Notion AI)`, as before.
- Asked before setup is finished, the steps not reached say so, and the Time line counts up to now.

**Never in the report:** a person, org, project, area or document name, a path, a Notion id or URL, an email, the user's words, or an error message as printed (only its code). **Before showing it,** pass the text to `brain problem-report --check -` on standard input. `REPORT_NOT_SAFE`: show nothing for sending. Name the lines and kinds in `details` ("line 4: an email"), never their text.

## Filing it, after a yes

The product repository is the one named by the `repository` field of `<product.path>/package.json` (a string, or an object with a `url`; take its GitHub `owner/name`).

- **`settings.gh` `on`:** `gh issue create --repo <owner/name> --label beta-setup --title "Setup report: <CLI version>, <agent>" --body-file <a temporary file holding the report>`. Give the user the issue's link. A failure (no network, the label missing): give the text and the link below instead.
- **`gh` off, or no `repository` field:** give the text, ready to copy, and the new-issue link `https://github.com/<owner/name>/issues/new?labels=beta-setup` (with no `repository` field, only the text, and say the report can be sent to whoever invited them).
- **No:** nothing is sent.

At the end of setup (steps 1 to 8 done), after the answer, log `step=finished result=done` and commit `setup: finished`. A report shown while setup is unfinished, first value unresolved included, writes no `finished` line and unlocks nothing. Then say, in two lines: setup is done, and what to do tomorrow ("Set a meeting Ready after it's summarised, then say "catch up".").

## Reason codes

The `reason=` of a `result=failed` line:

| Code | When |
|---|---|
| `missing-prerequisite` | Node, Git or the agent is missing (step 1) |
| `markitdown-missing` | `markitdown --version` fails (step 1; decision 0097) |
| `schedule-unsupported` | step 8 on Windows, on a `result=declined` line, written from 0.15.2 to 0.16.x only (decision 0097); from 0.17.0 Windows is offered the schedule |
| `schedule-not-loaded` | step 8: the scheduler refused the entry (`SCHEDULE_NOT_LOADED`; 0.17.0) |
| `gh-missing` | `gh` is not installed: `gh --version` fails (step 1) |
| `gh-signed-out` | `gh` is not signed in to github.com: `gh auth status --hostname github.com` fails (step 1) |
| `notion-ai-missing` | before 0.17.0 only: the plan had no Notion AI and the user didn't choose the path without it (step 1). From 0.17.0 no answer stops setup, so no new line has it |
| `notion-unreachable` | no Notion tools in the session, or the MCP call failed |
| `brain-data-not-found` | the search found no Brain Data page |
| `database-missing` | a database of Core or of a module on is still missing after connect |
| `examples-left` | the template's `Example · ` rows were not removed: the user declined, or a write failed |
| `shape-wrong` | the minutes check found the shape wrong |
| `transcript-missing` | the minutes check found the minutes but not the sample's transcript on the page |
| `assistant-reads-outside` | Today returned something from outside the brain's databases (another space, or elsewhere in the workspace) |
| `assistant-missing` | the user has no Notion Brain Assistant of their own to ask yet (step 4b) |
| `mentions-outside` | a mention in a Skills page opens a page outside the user's space, or one the MCP can't open (step 4b) |
| `button-unbound` | a button's sample page didn't change as its check expects (step 4b) |
| `samples-left` | a button check's sample page couldn't be moved to the trash (step 4b) |
| `remote-failed` | the backup couldn't be created, or `gh` can't read it (another host, no access) |
| `remote-public` | the backup is a public repository (step 2) |
| `push-failed` | a push failed |
| `first-value-unresolved` | first value didn't pass: a check `fail`, `unsuitable` or not run yet (step 7) |
| `user-stopped` | the user stopped during a check that had started (a test page made, a test task created) |
| a CLI error code | a `brain` command failed (its `error.code`, such as `INPUT_INVALID`) |
