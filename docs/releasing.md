# Releasing

How a change reaches a brain (decision 0038). npm is the only channel: the package `ultimate-brain` ships the CLI, the skills, the brain template and the JSON schemas, and `brain upgrade` writes the skills into a brain for both Claude Code and Codex.

## The rules

- **One release per planned set** (decision [0118](../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1). A release is one planned set of the release sequence in [build/TASKS.md](../build/TASKS.md), and nothing is published between two of them. `main` stays releasable: merge only what you would publish tonight.
- **The one exception:** a fix for a trust, data-loss or recovery fault in a released version ships as a patch as soon as it is ready, once the end-to-end run's trust scenarios pass on it ([a patch](#a-patch-for-a-trust-data-loss-or-recovery-fault)). Any other fix, a beta tester's finding included, waits for the next planned release.
- **Every release is cut in [the order below](#each-release):** the freeze, a candidate, [its check](#which-check-a-release-gets), the release, then the template and the author's space.
- **A task belongs to a release** through its `**Release:** x.y.z` line in build/TASKS.md, and, from 0.4.0 on, a `**Changelog:**` line below it: the sentence `release.mjs` puts in the CHANGELOG (decision 0039). PRs don't edit `CHANGELOG.md`. It is set to `done` (#N) right after its PR opens, before the review (decision [0143](../decisions/0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md) §2); the reviewer's `Review (<agent>): pass at <sha>` names the PR's head commit.
- **One table row per task** (#660). `node scripts/task.mjs check`, which the pre-push hook runs, and CI's `pr-format` refuse a PR whose head has a `CC` or `CX` id in more than one table row across build/TASKS.md and build/HISTORY.md, naming the id and each row's file and line. A merge of `main` can leave two rows with contradicting statuses and no conflict. **Its limit:** the head is compared with where it started (the merge base with `origin/main` in `task.mjs check`, the PR's base commit in `pr-format`), and only an id with more rows than there is refused. A repeat that is already there passes, such as CC-186's two rows in HISTORY.md, so the history stays verbatim; one that reached `main` some other way isn't reported again. `U` ids aren't checked: they stand in their release's table and in "Your tasks". A task moved to another release keeps one row, in the table of its new release.
- **A task's status is only in its heading,** never in a release's table, so two PRs that finish neighbouring tasks don't conflict (CC-673). `node scripts/task.mjs check` and `pr-format` refuse a Status column in build/TASKS.md. build/HISTORY.md keeps the tables it has.
- **One decision per number** (CC-580). `node scripts/task.mjs check`, which the pre-push hook runs, and CI's `pr-format` refuse a branch that gives a decision a number another decision has, naming both files. They compare the filenames of the tree the merge into `main` would produce, so a number taken on `main` after the branch started counts, and a decision renamed or deleted on either side doesn't. `pr-format` asks GitHub for `main` as it is at that moment; `task.mjs check` uses no network and reads `origin/main` as last fetched. A decision is a file directly in `decisions/` named `NNNN-….md`: `_template.md` and anything else there is left out. **Its limits:** a number two decisions already share on `main` is not the branch's fault and passes, unless the branch adds a file with it; and `pr-format` runs at a push, so two open PRs with the same number both pass until one is merged and the other is pushed again.
- **Merge on the GitHub PR page** once CI and `merge-ready` are green (decision 0040). `merge-ready` shows the format, the ticked boxes, CI's required jobs passed on the head commit ([below](#what-ci-runs)), the task's `done` (#N) and, on a `claude/` PR, a reviewer's pass for the head commit: `Review (Claude reviewer): …` or `Review (Codex): …` (decision 0063; a `codex/` PR, which Codex built in 0.23.0 until [0173](../decisions/0173-claude-code-builds-the-rest-of-0-23-0-alone-with-a-review-of-each-pr.md), needs no second agent's pass, decision [0171](../decisions/0171-codex-builds-0-23-0-and-claude-code-reviews-and-tests-it-at-the-end.md) §2; only a comment or review by the repo owner's account counts: every agent posts through it today, an operational assumption, so who wrote a verdict is a convention, not something the check can see). A ruleset on `main` requires it (decision 0073, [below](#the-ruleset-on-main)), so the Merge button stays disabled while it is red. To not wait for it, turn on **Enable auto-merge** on the PR: GitHub merges once `merge-ready` is green (0143 §6). Turning it on is your approval of that merge, for that PR only. It needs **Allow auto-merge** ticked once in **Settings → General → Pull Requests**. You turn on both; an agent never does. `node scripts/merge.mjs <PR>` does the same checks from the terminal and is optional. `main-guard` fails only on a commit that reached `main` from no PR.
- **When no reviewer can run** on a `claude/` PR (neither the `pr-reviewer` sub-agent nor Codex), post a comment on the PR, `Merged without review: <reason>`, then tick "Merge without waiting for requirements to be met (bypass rules)" and merge. Use the bypass only for a missing reviewer: when `merge-ready` is red for any other reason, the PR is fixed first.
- **Release from the main checkout only** (`~/GitHub/ultimate-brain`, always on a clean `main`). Tasks are built in their own worktrees (`../ub-<ID>`).
- **A brain runs only published versions.** Try a candidate as a prerelease on the `next` tag.

### What CI runs

On each push to a PR, once (decision 0143 §1), and on each push to `main`. [0179](../decisions/0179-the-tests-run-in-parts-and-macos-runs-on-main.md) sets this layout; [ci.yml](../.github/workflows/ci.yml) holds the number of parts.

| Job | What it does | Required to merge |
|---|---|---|
| `test` | sums up Linux: `test-part (n)`, each a share of `npm test`, and `test-package` (leak check, typecheck, comment lint, package test) | always |
| `test-windows` | sums up Windows: `test-windows-part (n)` and `test-windows-package` (typecheck, package test, the line-ending check) | always |
| `test-macos` | the whole suite and every check, in one job | when the PR changes a file listed in [scripts/macos-tests.mjs](../scripts/macos-tests.mjs), or its changed files can't be read |

- **A required job must end `success` on the head commit,** in every run of it (0124). A skipped one is no pass, so a `test-macos` that was skipped where the PR needs it stays red: merge `main` in, or rerun all jobs of the CI run. A cancelled run is left out when another run of that job passed on the same commit (0176). A `test-macos` that failed blocks also where it isn't required.
- **After a commit that changes only the task list,** a job that passed on an earlier commit of the PR leaves its suite out ([0177](../decisions/0177-a-commit-of-the-task-list-only-keeps-the-tests-that-passed.md)).
- **On `main` macOS always runs,** and `release.mjs` refuses while `main`'s newest CI run isn't green ([step 5](#step-5)).
- **A `test-macos` that was cancelled without a failed step,** mostly because GitHub had no runner, is started again by `rerun-macos`, up to three attempts in all. The commit must still be an open PR's head or `main`'s newest, with no other run of the job there running or passed. One you cancel by hand comes back too: cancel it again. After the third attempt, or after a failure, rerun it by hand.
- **`merge-ready` is computed again** when the `CI` workflow completes.

## Once per machine

```sh
npm login
```

Log in as an **owner of the `ultimate-brain` package** (`npm owner ls ultimate-brain`), which may be a different account from your GitHub one. npm requires two-factor authentication to publish. `npm publish` asks for the code in the browser.

For the end-to-end run ([step 3](#each-release)), also once:

- **One login per agent** that loads nothing global ([the native harness's logins](../eval/memory-0.12/native/README.md#logins)): `CLAUDE_CONFIG_DIR=~/ub-assess-agents/claude claude`, then `/login` and `/exit`; and `CODEX_HOME=~/ub-assess-agents/codex codex login`. On Windows, from PowerShell: `$env:CLAUDE_CONFIG_DIR = "$HOME\ub-assess-agents\claude"; claude`, and `$env:CODEX_HOME = "$HOME\ub-assess-agents\codex"; codex login`.
- **The test space's state folder,** `~/.ub-test-space`, outside this repository: its `space.json` names the space's root page, and the first seeding wrote its `map.json` and `databases.json` ([the reference brain](../eval/reference-brain/README.md#the-test-space-cc-425)). Copy it from the machine that seeded the space; never commit it.
- **The existing connection's token,** given as `NOTION_TOKEN` to each command that reaches the test space, and never printed or written to a file in this repository.

## The ruleset on `main`

Decision 0073: a repository ruleset requires the `merge-ready` commit status on `main`. The user turns it on or changes it; agents don't change repository settings. In **Settings → Rules → Rulesets → New branch ruleset**:

- **Name** `main requires merge-ready`, **Enforcement status** Active.
- **Bypass list:** Repository admin, set to **Always allow**, so `release.mjs` can push its release commit.
- **Target branches:** Include default branch.
- **Restrict deletions** and **Block force pushes:** leave them ticked, as the form does by default.
- **Require status checks to pass:** add `merge-ready` with the source **GitHub Actions**. Leave **Require branches to be up to date before merging** off: updating a branch makes a new head without a reviewer's pass.

The same, from the main checkout:

```sh
gh api -X POST repos/{owner}/{repo}/rulesets --input - <<'JSON'
{
  "name": "main requires merge-ready",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "bypass_actors": [{ "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always" }],
  "rules": [{ "type": "deletion" }, { "type": "non_fast_forward" }, {
    "type": "required_status_checks",
    "parameters": {
      "strict_required_status_checks_policy": false,
      "do_not_enforce_on_create": false,
      "required_status_checks": [{ "context": "merge-ready", "integration_id": 15368 }]
    }
  }]
}
JSON
```

`gh api repos/{owner}/{repo}/rulesets` lists it, and `gh pr view <N> --json mergeStateStatus` reads `BLOCKED` on a PR whose `merge-ready` is red. The workflow job that computes the status is named `compute merge-ready`, so the status is the only thing named `merge-ready`.

## What a task's PR needs

Decision [0118](../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §2:

- Its tests on synthetic fixtures, CI and the reviewer's pass, as for every PR.
- **No live Notion check of its own, and no smoke run.** What the task would have checked live is a scenario of the end-to-end run, written in the task's PR: a file of its own in [`eval/e2e/lib/scenarios/`](../eval/e2e/lib/scenarios) with `since` set to the task's release ([how to add one](../eval/e2e/README.md#add-a-scenario)). The PR template's scenario line names it, or says why the task needs none. It runs on the release's candidate (step 3 below).
- **What only the candidate's run can prove** is a `**Live-only:**` line in the task's own row, below its `**Changelog:**` line. `node scripts/task.mjs live-only <x.y.z>` lists a release's lines for its handoff. Until the run proves one, the PR calls it delivered, not verified.
- **No task asks** for a copy of the template, a new connection or a new token, or for a yes to write in the test space. A task that must learn how Notion behaves (a fact about the API) writes under [the test space's Scratch page](#the-test-space) without asking, names what it wrote in its PR, and trashes it.

## Each release

Apply [the product design principles](design-principles.md) (0104), and record applicable [Windows acceptance follow-up](#windows-acceptance-follow-up) before closing the release. Pending manual testing is a warning; the release gates below remain in force.

The order of decision [0118](../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §6, from 0.19.0 on. The end-to-end run of step 3 replaces 0082's 15-case smoke run, and a failure is released on 0083's reviewed reading only as [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §4.2 keeps it: named at step 5 with `--reading`, and written into the release commit. Steps 2, 3 and 5 run in the main checkout (`~/GitHub/ultimate-brain`, on a clean `main`). The run writes only outside it: in its `--out` folder and in the test space's state folder. The commands are written for macOS; on Windows each one runs from PowerShell, with `$env:NOTION_TOKEN = "…"` in place of `NOTION_TOKEN=…` and the paths written for Windows (`$HOME\…`). CI runs the run's and the reset's scripts on Windows against a made-up Notion; the live runs so far were made from macOS.

<a id="which-check-a-release-gets"></a>

**Which check a release gets** (decision [0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md)):

| Release | Its check on the candidate |
|---|---|
| 0.20.0, 0.21.0, 0.22.0 | the short check, in Claude Code (§3) |
| 0.23.0 | the functional test: the whole end-to-end run, in Claude Code and in Codex (§4). Before its first candidate, [the list](#the-list) is triaged, and Claude Code reviews the PRs Codex built (#799 to #802) and runs their tests, its findings in one issue and each one a 0.23.0 task or closed with its reason ([0171](../decisions/0171-codex-builds-0-23-0-and-claude-code-reviews-and-tests-it-at-the-end.md) §4, [0173](../decisions/0173-claude-code-builds-the-rest-of-0-23-0-alone-with-a-review-of-each-pr.md) §4) |
| 0.24.0 | the short check, in Claude Code, and the Spanish retrieval test (§3) |
| 0.25.0 | the short check, in Claude Code, with `--setup-copy` (§3), and the whole journey run by agents on a clean Mac and a clean Windows PC, in both apps and both languages (CC-617; [0163](../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §13). On its candidate: the author's attended setup (U-31), then the readiness recheck (U-32). Once it is released, the beta's invitations (U-28) |
| 1.0.0 | after 0.25.x's fixes, the complete native run in both agents (CC-186 with CC-206), with no trust, data-loss or recovery issue open (0163 §13; [0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §2). The bar of 3 testers for 2 weeks is full production's |
| a patch | the trust scenarios and the fix's own, [as below](#a-patch-for-a-trust-data-loss-or-recovery-fault) (0118 §1) |

**1. Freeze.** Every task of the release is merged: each row with `**Release:** <version>` in build/TASKS.md is `done` (#N), but the rows that come after the release (step 6). From here until step 5, merge nothing else: the version is released from the candidate's commit.

**2. Candidate.**

```sh
cd ~/GitHub/ultimate-brain
git pull
node scripts/release.mjs 0.19.0-rc.1
```

It publishes the candidate on npm's `next` tag, never `latest`, so no brain on `latest` gets it. `release.mjs` refuses a candidate on the same checks as a release ([step 5](#step-5)), but for rules 4 and 6, which count only the rows of the exact version: a candidate doesn't need every row `done`.

**3. The run**, on that candidate (decision 0118 §4, §5; [the runner](../eval/e2e/README.md)). Five parts, in this order:

*a. The release's migration on the test space, through the guard.* The releasing agent applies the release's Notion migration, the newest file in the candidate's `notion/migrations/`, to the one test space, as the migration says for a space with no brain: each agent step with its read-back, and its last step's Template version line. It asks no yes for these writes (0118 §6 step 3, §9). Every call goes through [the guard](../eval/guard/README.md), never through the agent's own Notion MCP:

```sh
NOTION_TOKEN=… node eval/guard/guard.mjs GET /pages/<id>
NOTION_TOKEN=… node eval/guard/guard.mjs PATCH /data_sources/<id> --body change.json
```

A refused call prints `refused: <why>` and is never sent; `calls.log` in `~/.ub-test-space` lists every call. A step that makes a database is sent as `POST /databases` with its page as parent, through the guard like any create, and never through the local Notion MCP's `API-create-a-data-source`, which Notion refuses for a new database (checked 2026-12-17; [notion-space-design.md](notion-space-design.md) §3.20, "What the API can build"). The by-hand steps (buttons, views, page layouts, page templates) are left: the API can't make them, the run reads none of them, and the author meets them in their own space (step 6). A step for the template's copy only, such as its Example rows, is left too: the seed has its own rows. When the release has no migration, skip to *b*.

*b. The reset.* With the space at the seed's template version, the reset writes every row of the seed:

```sh
NOTION_TOKEN=… node eval/reference-brain/reset.mjs
```

It comes after the migration because the seed sets properties and options the migration adds, and a reset empties a property the seed leaves unset ([the reference brain](../eval/reference-brain/README.md#what-it-cant-set)).

*c. The migration's Verify,* on the test space: its *(API)* items, read back through the guard, now that the reset has filled the rows they read. Its *(you)* and *(with a brain)* items are checked in the author's own space and brain (step 6). An *(API)* item that fails is a failure for step 4.

*d. The run itself,* by the release's check. In a fresh clone, run `npm ci` at the root first: the run builds the reference brain with this repository's own CLI (`src/cli.ts`), which needs the root dependencies.

<a id="the-short-check"></a>

**The short check** is the runner's plan `short`, in Claude Code only:

```sh
NOTION_TOKEN=… node eval/e2e/run.mjs --plan short --package 0.20.0-rc.1 --out ~/ub-e2e-runs/0.20.0-rc.1 \
  --claude-config ~/ub-assess-agents/claude
```

On Windows:

```powershell
$env:NOTION_TOKEN = "…"
node eval/e2e/run.mjs --plan short --package 0.20.0-rc.1 --out $HOME\ub-e2e-runs\0.20.0-rc.1 `
  --claude-config $HOME\ub-assess-agents\claude
```

It runs every scenario without a model (twice, as in every plan, to see that both read the same), and once each: every trust scenario, `catch-up-attended`, `catch-up-unattended`, `weekly`, and the scenarios whose `since` is the candidate's version. It takes about 1¼ hours, plus 5 to 8 minutes for each Notion scenario the release adds: an estimate from the session, reset and waiting times of 0.19.0-rc.5's runs, not a measured short check.

*Reading it.* The results are `short-check-<hash>.md` and `.json` in `--out`, never `results-<hash>`: they name the plan and every scenario it left out, and a short check is never read as a whole run. Two headings sort what went wrong: **Stops the release** and **Goes on the list** ([step 4](#step-4)). Exit 0 means that nothing stops the release; there may still be lines for the list. Exit 1 means that something does.

**The whole run** (0.23.0):

```sh
NOTION_TOKEN=… node eval/e2e/run.mjs --package 0.19.0-rc.1 --out ~/ub-e2e-runs/0.19.0-rc.1 \
  --claude-config ~/ub-assess-agents/claude --codex-home ~/ub-assess-agents/codex
```

On Windows:

```powershell
$env:NOTION_TOKEN = "…"
node eval/e2e/run.mjs --package 0.19.0-rc.1 --out $HOME\ub-e2e-runs\0.19.0-rc.1 `
  --claude-config $HOME\ub-assess-agents\claude --codex-home $HOME\ub-assess-agents\codex
```

On macOS the run keeps the Mac from idle-sleeping while it lives (`caffeinate -i -w <its pid>`, CC-470): 0.19.0-rc.2's run aborted after the Mac slept. Elsewhere, keep the machine awake yourself. `--package` takes the candidate's version from npm, so the run tests the package a brain would install. The run refuses to start (exit 3) when the space's Template version line isn't the candidate's newest migration, or is behind the seed, and names both versions: finish *a* first. It refuses the same way, before it reaches Notion, when an agent's login gives no answer to a short call, and names the login command ([once per machine](#once-per-machine)): log in, then start again with a new `--out` (CC-567). It resets the space again before the scenarios, after each Notion session that wrote to it, and at the end. These hold for the short check too. The whole run takes every scenario in order, in Claude Code and in Codex, by the default plan, **once, rerun failures** (`once-rerun`):

- a **trust scenario** runs three times in each agent and passes only at 3 of 3;
- every **other model scenario** runs once in each agent; when that run fails, it runs twice more from the same state and passes at 2 of 3;
- a scenario **without a model** runs twice and passes when both runs pass and read the same.

The whole run takes about 1.8 hours of wall time. From 0.23.0 every run proves setup from the installed package to a first answer (`setup`, CC-594) against the kept test space and its existing connection, with no copy and no new token; the steps that need no Notion run in the package check on macOS and Windows too. Add `--setup-copy` only when the release changes setup (spec/setup.md, the setup skill or the template's First things first; 0118 §7): `setup-copy` then runs the same path and checks on one fresh duplicate of the published template, made once on the candidate and trashed after. No other copy is made.

**On 0.23.0's functional test**, add `--gateway` on the first candidate: the twelve gateway questions as final answers, 24 sessions that never decide the release ([eval/gateway-0.21](../eval/gateway-0.21/README.md#as-final-answers-in-a-session)). A later candidate leaves it out unless a fix touches them. After the run, read three results that a verdict doesn't give: the reader's list ([step 5](#step-5)); `node eval/e2e/lib/first-reply.mjs <out>` for the fallback of tasks for the brain (spec/assistant.md §15.1), and `node eval/e2e/lib/gateway-answers.mjs <out>` for the gateway questions, whose reader's items share the same `reader.json`. Privacy comes first there: text the brain withholds, shown in an answer, goes to the owner.

*Reading it.* On a release's first candidate, which always gets the whole run (0135 §1), exit 0 means every scenario passed in both agents: go to step 5. On a later candidate, run with `--after` ([step 4](#step-4)), exit 0 means every scenario of the plan has a pass in each agent, either on this candidate or carried from the earlier candidate its verdict names, and that no fix since then touches a carried one: go to step 5. Exit 1 means at least one failed, or a scenario that had to run again didn't: step 4. The results are `results-<hash>.md` and `.json` in `--out`, one per package hash: every scenario with its verdict per agent, every run's checks, each failure with the state it read, and what is reported. The no-file-read and isolation checks (spec/eligibility.md §12) run on every agent session and are part of each scenario's verdict. **Reported, never a gate:** memory-0.12's scorer, with CC-413's `LEADS_ABSENT` rule and the CC-223 denial cue; `--memory-native`, the native harness on the same package; and a scenario on a package older than the version it blocks from (`blockingSince`): `memory-before-nothing` blocks from 0.19.0, and on an older package it is listed only. Keep the run folder: nothing of it is committed, and [the history file](#the-history) is written from it.

`release.mjs` reads the results file at step 5 (rule 13), and refuses the release without it: keep the run folder, and give it there with `--results`.

*e. The package itself,* from 0.21.0 on, on macOS and on Windows, with the same command, from a checkout of the candidate's tag:

```sh
node scripts/test-package.mjs 0.21.0-rc.1
```

It is `npm run test:package`, which CI runs on every PR, on the candidate npm serves in place of a new pack. Among its checks, `brain upgrade` refuses and changes no byte when Git can't be read (its repository, its index, its `HEAD`, its settings, or Git isn't installed), and works in a linked worktree and in a folder without Git. It prints a line per case; a case the computer can't have is a `Not checked here` line with its reason. Exit 0 is a pass; a failure stops the release. Its last line names the package, the platform and the package's hash: put that line, from each platform, in the PR that closes the release ([below](#the-history)).

<a id="step-4"></a>

**4. Fix.**

*After a short check* (0144 §3). **What stops the release:**

- a scenario without a model that fails;
- a trust scenario that fails;
- a catch-up or a weekly row that doesn't finish;
- in any scenario, a note lost, private or restricted text shown, or a value in Notion or Git overwritten that should not have been.

The runner sorts by what its checks read. Read each line under "Goes on the list" yourself before you move it there: one that shows the fourth kind stops the release, whatever heading it is under. A scenario that is incomplete (the agent's usage limit, the test space) was not judged, so it stops the release too, until it has run: run it again on the same candidate, with the command below.

Each failure that stops the release is a task in the same release. Once it is merged, cut the next candidate and do step 3 on it (part *a* only for a migration step the fix changed), naming the scenarios that failed and those the fix touches. The scenarios without a model run with them, always:

```sh
NOTION_TOKEN=… node eval/e2e/run.mjs --plan short --scenarios <failed>,<touched> --package 0.20.0-rc.2 \
  --out ~/ub-e2e-runs/0.20.0-rc.2 --claude-config ~/ub-assess-agents/claude
```

On Windows, the same options with the paths and the token of step 3's command. Its results say that it is a part of the short check. The release passes when every scenario of the short check has passed or gone on the list on the latest candidate it ran on.

<a id="the-list"></a>

**The list.** Any other failure doesn't stop the release. Add one comment per release to [the list, issue #605](https://github.com/superuser-pal/ultimate-brain/issues/605), with a line for each failure: its scenario, its package (version and hash) and the state it read. The results give each line in that form. The issue is public: take out every Notion id, link, local path and account name first. CC-534 triages the list before 0.23.0's first candidate: each line becomes a task of 0.23.0 or is closed with its reason (0144 §4).

*After the whole run* (decision [0135](../decisions/0135-a-new-candidate-reruns-what-its-fixes-touch-and-what-failed.md), from 0.23.0). Each failure is a task in the same release, named by its scenario and the state it read. A failure is never released on a reading, but for 0083's: a scorer's miss read reply by reply, named at step 5 with `--reading` (rule 13). Once its fix is merged, cut the next candidate (`0.23.0-rc.2`) and do step 3 on it (part *a* only for a migration step the fix changed), but the run itself takes three sets, not the whole run (0135 §2):

- every scenario without a model;
- every scenario a fix since the last candidate touches: one that runs a skill, a command or a part of the run the fix changed. Name each before the run, with the fix it follows; it runs in both agents;
- every scenario that failed or didn't finish on the last candidate, in the agent where it did. One that is only reported (`blocking: false`, such as the gateway questions) and failed is carried: it never decides the release, so a fix names it when it should run again.

Give the runner the last candidate's run folder and the touched scenarios, each after its fix:

```sh
NOTION_TOKEN=… node eval/e2e/run.mjs --package 0.23.0-rc.2 --out ~/ub-e2e-runs/0.23.0-rc.2 \
  --after ~/ub-e2e-runs/0.23.0-rc.1 --touched CC-701=catch-up-attended+weekly,CC-702=trust-publish-ask \
  --claude-config ~/ub-assess-agents/claude --codex-home ~/ub-assess-agents/codex
```

On Windows, the same options with the paths and the token of step 3's command. The runner reads the last candidate's `results-<hash>.json`, adds its failed and unfinished scenarios and the ones without a model to those you name, and runs them by the plan's pass rules: a trust scenario still runs three times and passes at 3 of 3. Every other verdict is carried. It refuses (exit 3) a first candidate (`-rc.1`) given `--after`, a folder whose record isn't a whole run's (a part of a run, a short check), a record of another plan or another release, and a candidate that doesn't come after the one it follows.

**The release's record** is the latest candidate's `results-<hash>.json` (and its `.md`), in its `--out`: it holds every scenario, not only those that ran. In the JSON, beside what step 3 lists:

- `whole: true`: a whole run's record, the first candidate's or one carried forward; a run narrowed by `--scenarios`, `--only`, `--no-space` or `--break` has `whole: false` and carries nothing;
- `after`: `{ "version", "hash", "results" }` of the candidate's record it continued, and `touched`: `{ "<task>": ["<scenario>", …] }`, the fixes and the scenarios each touches, as named;
- per scenario and agent, a verdict with `carried_from: { "version", "hash" }` passed on that earlier candidate and was not run again; a verdict without it was judged on this record's own package (`identity.package`). A carried verdict keeps the candidate it was judged on, through every later candidate;
- a scenario that had to run again and didn't (named, or failed before) is `incomplete`, never carried.

The release passes when each scenario has passed in each agent on the latest candidate it ran on, and no fix after that candidate touches it (0135 §3). Keep every candidate's run folder.

**A fix outside the package** (the runner, its checks, the reference brain) leaves the package's hash as it was, so it needs no new candidate (0135 §5): once it is merged, run the same candidate again with `--after` its own last run folder and a new `--out`, naming with `--touched` every scenario the fix touches. Its failed and unfinished scenarios run with them; the scenarios without a model don't, since the package didn't change. 0.19.0-rc.5's rerun after CC-483 was one. Running the same package again with nothing changed counts for nothing: the runner refuses `--after` on the same hash without `--touched`.

A fault a fix brings into a scenario nobody named is found only by a later whole run: name generously, and the scenarios without a model run on every new candidate.

*When the failure is a check's misreading.* Fix the check in its task, then read the saved run again with it: `node eval/e2e/rejudge.mjs <the run's folder>`, with no session and no call to Notion ([what it judges and what it keeps as recorded](../eval/e2e/README.md#judge-a-saved-run-again)). The new reading is evidence that the fix does what it should. It clears nothing: the scenario still runs on the next candidate.

<a id="step-5"></a>

**5. Release** the version from the candidate that passed:

```sh
cd ~/GitHub/ultimate-brain
git pull
git log --oneline v0.23.0-rc.2..HEAD    # prints nothing: main is still the candidate's commit
node scripts/release.mjs 0.23.0 --results ~/ub-e2e-runs/0.23.0-rc.2
```

**First, read what no gate judges.** What a reply's words mean is left to a reader, and a pass with such an item is not a plain pass. `node eval/e2e/lib/reader.mjs ~/ub-e2e-runs/0.23.0-rc.2` lists each item with the end of the reply. Answer each in `reader.json` in that folder, `"yes"` or `"no: <why>"` ([for a reader](../eval/e2e/README.md#for-a-reader-never-a-gate)). Then bring every "no" and every item left unread to the owner, by name, before the release. `release.mjs`, `--dry-run` included, prints the three counts and names those items. It doesn't refuse for them: the owner decides.

`--results` gives the candidate's record (rule 13): a run folder or the file in it. For the whole run, one: the latest candidate's `results-<hash>.json`, which holds every scenario. For a short check, one per run the release used, oldest first: the first candidate's `short-check-<hash>.json`, then each part after it.

When `git log` prints a commit, something merged after the candidate: go back to step 2 with a new candidate.

`release.mjs` (CX-27) refuses, and changes nothing, unless all of these hold:

1. It runs in the main checkout, on `main`, with a clean tree, level with `origin/main`.
2. `npm whoami` names an owner of the package (`npm owner ls`), so the publish can't fail after the commit and tag are made (a package never published yet has no owners and passes).
3. The `CI` workflow passed on that commit (its newest `push` run on `main`). A run that is queued, running or not created yet is waited for, up to 10 minutes, unless something else already refuses. Other workflows, such as a red `merge-ready` run that attached to `main` after a PR comment, do not block a release.
4. Every task of the release that isn't `dropped` has a non-empty `**Changelog:**` line and a `done` (#N) heading.
5. `npm test`, `npm run typecheck` and `npm run test:package` pass.
6. Every task with `**Release:** 0.4.0` is `done`.
7. From 0.9.0 on, the skills are prepared (spec/skills-delivery.md §10.7): `.agents/skills/` at `HEAD` is the build of `brain/`; `snapshot.config.json`'s range admits the version; the public ultimate-brain-skills releases can be read; the skills version follows from them (§10.6); no general skill there takes an operational name. It builds the release copy and its tarball, and makes the public tag's commit, all under `.git/ub-release/<version>/`, which `record.json` describes. It uses your `gh` login. The daily integration check is retired (CC-668, CC-671), and nothing reads its issue.
8. (Retired with the vendoring in CC-642.)
9. The version is not lower than `package.json`'s (§9.4), except a prerelease of that same version (`0.9.2-rc.1` when `package.json` is `0.9.2`).
10. The version is not lower than the release of any `done` task on `main` whose release has no dated section in CHANGELOG.md yet, a task whose `**Changelog:**` starts `development only` aside: that work would ship in this version under the wrong number (F-0001). The refusal names the tasks. `--allow-partial "<reason>"` releases anyway; the release commit's message then carries the reason and the tasks it leaves out, and a dry run says the same.
11. Some task row on `HEAD`, in build/TASKS.md or build/HISTORY.md, has `**Release:**` this version (for a prerelease, its release: `0.4.0-rc.1` counts the rows of `0.4.0`); a `dropped` row doesn't count. Otherwise: `no task has **Release:** <version>; merge its PR first`. On 2026-11-07, 0.10.1 was published while its only task was still on its branch, with an empty CHANGELOG section and nothing new in it (#250). `--dry-run` refuses it too.
12. The comment baseline (decisions [0126](../decisions/0126-code-carries-no-comments.md), [0132](../decisions/0132-every-release-lowers-the-comment-baseline.md)), compared with the last stable release tag reachable from `HEAD`: no file's count is higher than there, and a planned release (x.y.0, and its candidates) holds fewer comments in total, unless it holds none. A patch only may not raise a count. A tag with no baseline passes. `node scripts/comments.mjs release <version>` runs this rule alone.
13. From 0.23.0 on, the release has its check's verdict (decisions [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §4.2, [0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §4, [0135](../decisions/0135-a-new-candidate-reruns-what-its-fixes-touch-and-what-failed.md)), given with `--results`. `HEAD` carries a candidate's tag (`v0.23.0-rc.N`; the highest when there are several), and the record is that candidate's: its version, and its package hash, which `release.mjs` reads from the candidate npm serves (`npm pack`). The kind of record is the release's [check](#which-check-a-release-gets), and one is never taken for the other: for 0.23.0, a whole run's `results-<hash>.json` (`whole: true`, not refused, stopped or a planted break), where every scenario whose `since` is at or below the version has, in each agent it runs in, a pass judged on this package or one carried as 0135 allows (from an earlier candidate of the same release; a scenario without a model only from the same package; never one a fix in `touched` names). A scenario added later, one reported until a later release (`blockingSince`) and a conditional one the run skipped (`setupCopy`, `trial`, a seed's missing captures) need none. For 0.24.0, the short check's records, where nothing stops the release on the latest candidate each of the plan's scenarios ran on. Otherwise the refusal names each scenario and agent. A verdict that failed may still release on 0083's reviewed reading, named per scenario with `--reading "<scenario>[/<agent>]=<where the reading is recorded>"` (no local path: the line goes into the commit): never an unfinished or carried verdict, nor a run with a no-file-read or isolation failure (0083 §1.4), and a reading that names no failed verdict is refused. The release commit's message names the record and each reading. A candidate is cut without a verdict; a version with no check in the table (a patch, 1.0.0) gets a warning, and its check is read by hand.

Then it sets the version, writes the CHANGELOG section from the task rows (`- <id> (#N): <text>`, in build/TASKS.md order; from 0.9.0 the section ends with `Skills: <snapshot> <version> (<integrity>)`), replaces `.agents/skills/` with the release copy, commits `0.4.0`, tags `v0.4.0`, publishes and pushes the commit and tag. Then it publishes the skills: it pushes only the tag `brain-v<skills version>` to the public ultimate-brain-skills repository (never a branch) and creates its GitHub release with the tarball, a prerelease for a candidate, and reads npm, the product tag and the public release back. The release commit comes from no PR, so it has no `merge-ready` status: the push goes through the ruleset's admin bypass, and `git push` says it bypassed the rule. Check with `npm view ultimate-brain version`.

**The Claude Desktop extension** (from 0.21.0, [cli/mcp.md](../spec/cli/mcp.md) §5.54.7). After each publish, a candidate's included, attach the extension to the version's GitHub release: the server's own messages send a user to that page. Still in the main checkout, on the version's tag, on macOS or Windows:

```sh
npm run build
node scripts/build-extension.mjs        # prints ultimate-brain-<version>.mcpb; Git ignores the file
gh release create v0.21.0 ultimate-brain-0.21.0.mcpb --verify-tag --title 0.21.0 --notes "See CHANGELOG.md."
```

For a candidate, add `--prerelease`. `npm run test:package`, which `release.mjs` and CI run on Ubuntu and Windows, has already built the same file, unpacked it and started it with no `brain` on PATH.

**If the publish fails** (for example E404: the logged-in account isn't an owner), the commit and tag exist only in the main checkout and nothing is pushed. Don't run `release.mjs` again. Fix the cause, then run what it prints: `npm publish && UB_RELEASE=1 git push --follow-tags` (for a prerelease, `npm publish --tag next && …`). If the publish worked and only the push failed, run `UB_RELEASE=1 git push --follow-tags`. A push refused by the ruleset means the bypass list lost the Repository admin role: put it back in the ruleset, then push again. A release whose tag already exists, here or on origin, or whose version is already on npm, is refused before anything changes.

**If the skills publication is incomplete** (npm and the product are out, the public tag or release isn't), `release.mjs` says which destination is missing. Fix the cause, then run `node scripts/release.mjs <version> --publish-skills` from the same checkout: it reuses the prepared bytes in `.git/ub-release/<version>/`, skips what already reads back, and does only what is missing. A public tag on another commit, or a public release whose `Integrity:`, `Tarball-SHA256:` or `CLI:` line differs, stops it and nothing is replaced: a published tag, version or asset is never changed. The release stays incomplete until npm, the product tag and the public release all read back.

**Before the first product cut from `brain/`** (0.23.0's rc.1), the author confirms that the public repository accepts the tag: its release workflow refuses a tag whose commit isn't on its `main` (§10.2), so it fails, creating nothing, on each tag `release.mjs` pushes, until a public-repository PR teaches it to leave product tags alone (§10.6).

**A patch when `main` is partial** (rule 10): `release.mjs` releases only `main`, and between two planned releases `main` holds `done` work of the next one. So [a patch](#a-patch-for-a-trust-data-loss-or-recovery-fault) has two routes. Release it from `main` with `--allow-partial "<reason>"`: the later `done` work ships with it, and the release commit lists that work. Or, when the next release is close, let the fix wait for it. A patch built from the last release tag has no tooling today; it becomes a task if it's ever needed.

- **patch:** fixes only. **minor:** new commands, skill changes, new template rules. Stay below 1.0.0 until v1 is declared stable.
- **A candidate:** `node scripts/release.mjs 0.3.0-rc.1` publishes on the `next` tag, never `latest`.
- **Flags:** `node scripts/release.mjs <version> [--dry-run] [--allow-partial "<reason>"] [--results <file or folder>]… [--reading "<scenario>[/<agent>]=<record>"]…`, in any order, or `node scripts/release.mjs <version> --publish-skills` alone. `--dry-run` runs every check, prepares the skills under `.git/ub-release/`, prints the CHANGELOG section and the verdict lines, and writes nothing else.

**6. The published template, then the author's own space and brain**, after a full release (not a candidate) is published (0118 §6 step 6).

- **The template** gets the release's migration, as every space does: its agent steps with the author's yes, its by-hand steps and its Verify, then the skill pages below.
- **The author's own space and brain:** one author's task per release. The author installs the exact version and runs `brain upgrade` ([below](#then-in-each-brain)), applies the migration to their space as `brain upgrade` names it, and checks what only they can ([what stays the author's](#what-stays-the-authors)).

Both are the author's task of the release, a U row in build/TASKS.md, in steps short enough for a chat.

<a id="the-history"></a>

**The history.** The task that closes the release (the one that moves its section to build/HISTORY.md) writes and commits one small file, `eval/e2e/history/<version>.json`, from the results of every run the release used, oldest first:

```sh
node eval/e2e/history.mjs ~/ub-e2e-runs/0.20.0-rc.1/short-check-<hash>.json ~/ub-e2e-runs/0.20.0-rc.2/short-check-<hash>.json
```

On Windows, the same command with `$HOME\ub-e2e-runs\…`. For each run it holds the package's version and hash, the plan, the agent and its model, each scenario's verdict and the time, so two releases can be compared. No text of a reply or a row goes in it ([the format](../eval/e2e/README.md#the-history)).

**Compare the template's skill pages.** A migration names only the skill pages its release changes, so an earlier miss stays until every page is compared (CC-392). Do it when the release has a Notion migration, or when this prints anything, with the previous full release's tag and this one's:

```sh
git diff --stat v0.17.0..v0.18.0 -- notion/brain-assistant.md notion/minutes-format.md
```

With the author's yes to read it, the agent reads **every** page of the template's Skills database through the Notion MCP, after the release's migration is applied there, and writes one entry per page to a JSON file outside this repository (it is never committed), in the form the script's usage line gives. The page's title goes under `name`, whatever the property is called: **Skill name** in the template and its duplicates (a database of Notion's own skills type), **Name** in a space built by Prompt 9. Then, with the released texts checked out (the main checkout while `main` is at the release), on macOS or Windows:

```sh
node scripts/skills-pages-check.mjs <pages.json>
```

**In a user's own space, no clone is needed** (CC-422): the script ships in the package with the texts it reads. The user's agent, with their yes to read their Skills database, writes the same file outside the brain and runs the installed copy, `<product.path>` being `data.product.path` of `brain status --json`. It compares with the texts of the installed version, so `brain upgrade` and the migrations it names come first:

```sh
node "<product.path>/scripts/skills-pages-check.mjs" <pages.json>
```

It compares them with "Skills" of [notion/brain-assistant.md](../notion/brain-assistant.md) (Write minutes' body with [notion/minutes-format.md](../notion/minutes-format.md)), in either layout ([notion-space-design.md](notion-space-design.md) §5), and prints `same`, `differs`, `missing` or `extra` per skill. It reads no Notion: `same` is about the text in the file, and a mention counts by its page's name, so whether it opens the right page is First things first's check (spec/setup.md §6.4). Fix each with the author's yes, in the place that page keeps its text: replace a page that `differs`, publish a `missing` one ([Prompt 9](../notion/prompts/09-assistant-and-guide.md) §2), and move an `extra` page to the trash when brain-assistant.md no longer has its skill. (In a user's own Skills database, a skill they wrote themselves is `extra` too, and stays.) Read again until every skill is `same` and the script exits 0.

**The release's U rows say so.** The row that publishes the release's template always carries the sentence "compare every skill page with notion/brain-assistant.md and trash a retired one", and the row for the author's own space says the same for their Skills database.

**For 0.19.0 only.** 0.19.0's run is the first full run (CC-426): beside it, run the planted break once (`--break`, with its own `--out`), which must fail exactly the scenarios that read the break ([the run](../eval/e2e/README.md#the-planted-break)). Before the freeze, CC-444 (Claude Code asks the brain's memory before saying it found nothing) adds a skills release, vendored before the candidate. After the release, the author's own space and brain are U-53. The template is not migrated: it is made again from a copy of the author's space (decision [0122](../decisions/0122-the-0-19-0-template-is-made-from-the-author-s-space.md)), the author's copy in U-54, then the agent's empty, seed, compare, scan and publish in CC-443. CC-443 has `**Release:** 0.20.0`, since it runs after 0.19.0 is published and `release.mjs` refuses a version with an open row; U-53 and U-54 are author's rows, which `release.mjs` doesn't count. From 0.20.0 the template gets the release's migration again (0122 §5). 0.19.0 makes no setup copy (0118 §7), although it changes spec/setup.md: the published template stays at 0031 until CC-443 rebuilds it and checks it against the repository (0122 §3). New beta invites wait from the release until that template is published (the coordinator, 2026-12-01), so no new user meets the gap.

### What stays the author's

Notion AI's own replies, the buttons and the Notion agent's chat can't be driven through the API (decision 0118 §8). The author checks them by using the released version, in step 6's task, with the migration's *(you)* Verify items. There is no sitting before the release: the run is the gate.

### A patch for a trust, data-loss or recovery fault

The one exception to one release per planned set (0118 §1). Once the fix's task is merged, with the scenario it adds:

1. A candidate of the patch: `node scripts/release.mjs 0.19.1-rc.1`.
2. The run's trust scenarios on it, with the fix's own scenario (step 3, part *a* only if the patch has a migration):

   ```sh
   NOTION_TOKEN=… node eval/e2e/run.mjs --package 0.19.1-rc.1 --out ~/ub-e2e-runs/0.19.1-rc.1 \
     --scenarios trust-01,trust-04,trust-10,trust-14,trust-18,trust-19,trust-22,trust-29,trust-34,trust-35,trust-39,trust-43,trust-publish-ask,<the fix's scenario> \
     --claude-config ~/ub-assess-agents/claude --codex-home ~/ub-assess-agents/codex
   ```

3. Step 5 with the patch's version, once the run exits 0. A patch that ships later `done` work needs `--allow-partial` (rule 10, above).

## The test space

Tests that need Notion run on one kept test space, filled with the reference brain (decision [0118](../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §2 to §4). No test asks for a copy of the template, a new connection or a new token.

- **Reach it only through [the guard](../eval/guard/README.md).** It proves each call is inside the space and refuses a search.
- **Migrate it at each release, then return it to the seed:** the release's migration through the guard, then `node eval/reference-brain/reset.mjs` ([the reference brain](../eval/reference-brain/README.md)), then the migration's Verify, then the run ([step 3](#each-release)). The run refuses a space one migration behind. The reset sets back what differs and trashes rows that are not in the seed.
- **Scratch** is the one page for checking a fact about Notion itself: how a block reads back, what a property accepts. A task writes the check there and nowhere else, without asking; its PR names what it wrote, and it trashes it. The next reset empties it.
- Never write to the published template, a real space or a real brain.

## Windows acceptance follow-up

Under [0104](../decisions/0104-product-design-principles.md), review the release's changed behavior and platform impact to identify manual Windows checks that still need a person. Reuse existing automated coverage and recorded acceptance evidence when sufficient. Record why no manual run is needed when none applies.

When manual Windows acceptance is needed, the releasing agent creates or updates **one task for that release** in the existing mapped Notion Tasks database. Find the existing task by its release and purpose before creating one, so retries and later test additions update it. Its title identifies the version and Windows acceptance; its body contains:
- the release or candidate version and package/commit being tested;
- the test requirements and affected features;
- prerequisites, including the Windows environment and agent needed;
- numbered steps and an expected result for each;
- a place for actual results, pass/fail, evidence and any linked defect follow-up.

Publish the task through the existing Notion connection and include its link in the release handoff. Keep real workspace identifiers and personal testing evidence outside the product repo. If Notion is unavailable, retain the exact task content with the release work, report it as not yet published and retry through the existing connection; never claim a local draft was pushed to Notion.

Outstanding manual Windows acceptance produces a visible warning in the release handoff identifying the untested version/features and linking the task (or identifying its pending publication). It does **not** block publication, change the end-to-end run's gates or close the follow-up. Record results on the same task and link any defect work; close the testing task when its requirements and findings are resolved. Publishing the release does not establish platform parity or close the separate parity epic.

## The skills (spec/skills-delivery.md §9.12, §9.13)

The brain skills are written in this repo's `brain/<name>/` (decision 0168), with their range and linked skills in `snapshot.config.json` and their attribution in `skills-provenance/`. `.agents/skills/` is their build, never edited by hand: `npm test`, `npm run build` and the pre-commit hook check it (`scripts/skills-snapshot.mjs check`), and `npm test` also runs the style check (`scripts/skills-style.mjs`).

- **A skill change** is one product PR: edit `brain/<name>/` (and the spec and CLI it needs), stage it, run `npm run skills`, and commit `.agents/skills/` with it. The copy is `ultimate-brain-skills 0.0.0-local`, for source checkouts and tests only. When it raises an operation's word count, run `node scripts/word-budget.mjs update` and name the reason in the PR (0139 §2). When it needs a new CLI interface, moves `snapshot.config.json`'s range, or renames or retires a skill, the PR says so.
- **The range:** `snapshot.config.json`'s `cli` must admit the release being cut and its candidates; move it in the PR that needs it, never just to run tests.
- **An edited copy** fails the check with its reason; rebuild it with `npm run skills`, or restore it with `git checkout -- .agents/skills` and `git clean -fdx .agents/skills`.
- **The public repository** ultimate-brain-skills keeps the general skills and its upstream sync; the copy each product release publishes is at its `brain-v` tag and in that release's asset (§10.6, §10.7). Only the tag is pushed, so the `brain/` on that repository's `main` may be older: never read it as the current skills. Never open a PR there for a brain skill.

## What the scripts rely on

The reasons behind `scripts/` and the launcher that their code alone doesn't show (moved out of its comments, decision 0126). The skills scripts' reasons are in [spec/skills-delivery.md](../spec/skills-delivery.md) §9 and §11.

**Reading GitHub and Git** (`scripts/common.mjs`)

- `contentAt` asks the contents API for a file's raw form, because its JSON form leaves out the content of a file over 1 MB, and build/HISTORY.md can be larger. It doesn't trim the text. For the same reason a command's output may be 64 MB: Node's default of 1 MB is too small.
- `optionalContentAt` reads a missing build/HISTORY.md as empty, because older commits don't have the file.
- `ciWorkflowState` reads only the newest `push` run of the `CI` workflow on branch `main`. Other runs attach to the same commit without saying anything about it: `merge-ready` runs on comments, and a run for a tag or another branch has no `main-guard` job.
- `release.mjs` waits for CI only when nothing else already refuses the release. A failed read of the runs is tried again like a pending run, since it is usually a passing `gh` error.
- `merge.mjs` asks again every 2 seconds, for up to 20, while GitHub says `UNKNOWN`: GitHub computes mergeability only once someone asks for it.
- `merge-ready.mjs` exits 0 once it has set the status, red or green: the status is the signal, not the job. It exits 1 only when it can't read the PR or set the status.
- `passed-suite.mjs` exits 0 and names no commit whenever it can't be sure, so the job's next steps run the suite. It walks the PR's commits one parent at a time instead of comparing the two ends, because a merge in between can bring in code that a comparison of the files wouldn't tell apart from the PR's own.
- `common.mjs` reads `test` and `test-windows` through their parts (0179). When a run is cancelled, their `if: always()` still runs the last job, which then fails over parts that were cancelled: that is no result, as a cancelled job was before the split. While a part runs, the last job isn't listed yet, or is an earlier attempt's.
- `pr-format.mjs` refuses a new task id that another open PR gives to another title. The same id with the same title is no clash: a PR stacked on this one, or below it, carries the same row.

**Worktrees** (`scripts/task.mjs`)

- `clean` takes a branch as merged when `origin/main` reaches its tip outside its first-parent line. PRs merge with a merge commit, so a tip on that line is a started branch with no commits of its own, and it stays.
- A merged branch is deleted with `git branch -D`, after its merge into `origin/main` is proven: `-d` checks the local `main`, which lags until the next pull. Ignored files in the worktree, such as `node_modules`, go with it.
- `start --resume` looks only at unmerged branches of the task: a merged one is history, so its name can be used again.

**The package**

- `bin/brain.js` is a committed launcher that imports `dist/cli.js`. npm checks the `bin` paths before `prepack` builds `dist/`, and drops a command whose file isn't there. `npm run test:package` deletes `dist/` before it packs, so it fails if that comes back.
- `scripts/blind-brain.mjs` copies the skills, the brain's AGENTS.md, both sub-agents and `.agents/write-path.md` into its brain: they are product files, so `brain lint` expects them in every brain.

**Comparing skill pages** (`scripts/skills-pages-check.mjs`): white space, empty lines and a code fence around the whole text don't count. A page is read as holding its text in Description when its body is empty, or when Description is the text whatever the body holds; the leftover body is then what differs.

**Running them in tests:** `UB_ROOT` points a script at a temporary repository and `UB_GITHUB_API` at a mock server; `UB_CI_POLL_MS`, `UB_CI_POLLS` and `UB_MERGEABLE_POLL_MS` shorten the waits.

## Then, in each brain

```sh
npm install -g ultimate-brain@0.4.0   # the exact version: right after a publish, @latest can still serve the old one
brain --version                       # must print 0.4.0; if not: npm cache clean --force, then install again
cd <your brain> && brain upgrade
```

Run `brain upgrade` only after `brain --version` prints the new version: the old CLI upgrades to itself and changes nothing. `brain upgrade` leaves uncommitted work it doesn't need to change alone (and out of its commit), refuses with the exact paths when a change of yours conflicts with its files (`BRAIN_DIRTY`, spec/cli.md §5.15), refreshes the product-owned files (the AGENTS.md rules block, `.agents/skills/`, `.claude/skills/`, `skills.lock.json`), runs lint, commits `upgrade: ultimate brain <version>, skills <snapshot> <version>` and pushes. `skills.lock.json` pins the skill snapshot the brain uses, so Claude Code and Codex load the same version (decision 0059, spec/skills-delivery.md); a brain without one is pinned by its first upgrade.

**To roll back** an upgrade (spec/skills-delivery.md §8), in either order:
1. In the brain: `git revert <upgrade commit>`. It restores the old `skills.lock.json` and the old skill files in one commit.
2. `npm install -g ultimate-brain@<previous_cli>`: the `previous_cli` the upgrade reported, which is also the reverted lock's `installed_by` when there was one. The first pin (a brain's first upgrade to 0.9.0 or later) takes it from the brain's last `upgrade: ultimate brain <version>` commit, and the revert leaves the brain unpinned, as it was. When `previous_cli` is `null`, reinstall the version you ran before (`npm ls -g ultimate-brain` shows it before you install the new one).
3. Only when `<previous_cli>` is older than 0.20.0: delete the brain's secret scan hook, `.git/hooks/pre-commit`, which that version can't run and which would stop every commit (cli.md §5.45.3). The next `brain upgrade` to 0.20.0 or later installs it again.
3. `brain lint` exits 0 (info issues such as `skills-update-available` don't count).

Before step 1, when `<previous_cli>` is older than 0.22.0 and `brain.json` has `notion.token` or `notion.properties`, remove them with the newer CLI first: `brain notion token remove` on each computer that saved a token, `brain config unset notion.properties` once, then commit (spec/skills-delivery.md §8.1; the user's steps are docs/setup.md, [Going back before 0.22.0 after saving Notion settings](setup.md#going-back-before-0220-after-saving-notion-settings)).

A later `brain upgrade` with the newer CLI applies the upgrade again. An older CLI refuses to lower the pin (`SKILLS_DOWNGRADE`) instead of doing it silently.

## Findings from a brain

When the product misbehaves in a brain, the agent there files a `dogfood` issue (template `.github/ISSUE_TEMPLATE/dogfood.md`), anonymized, and never patches the brain's copy of a skill. Claude Code triages open `dogfood` issues at the start of each planning session into tasks with a release, or closes them with a reason.
