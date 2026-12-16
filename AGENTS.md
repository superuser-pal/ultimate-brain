# Ultimate Brain

> **Setting up a brain for a user?** Don't clone or build this repository, and don't run its tests: follow [README Get started](README.md#get-started), which installs the published package with `npm install -g ultimate-brain`. The rest of this file is for developing the product.

Product repo for an AI-assisted second brain: Markdown + Git canonical knowledge operated by coding agents (Claude Code, Codex), with Notion as the human interface. This repo holds the **product** (CLI, skills, schema spec, templates, Notion space design); each user's brain lives in a separate private repo (decision 0014). Never write personal knowledge into this repo: no names, client text, Notion ids or emails from a real brain, even in a finding or a commit message. A leak check runs in CI and in a local pre-commit hook (decision 0038).

Read for the work in front of you:
- **Ideation, planning, design, development, review or release:** apply [docs/design-principles.md](docs/design-principles.md) (0104); keep applicable evidence in the existing task, specs and PR, including database/tool reuse, user effort, information lifecycle and macOS/Windows capabilities.
- **Any task:** its row in [build/TASKS.md](build/TASKS.md), found by its id (the file is long), and the decisions it cites in [decisions/](decisions/). Decisions are binding; to change one, propose a new decision instead of editing code around it.
- **Planning or a scope review:** the release's section in `build/TASKS.md`, [docs/roadmap.md](docs/roadmap.md) for the pillars, the capabilities and the roadmap, and [docs/vision.md](docs/vision.md) for product intent.
- **A design question the decisions don't answer:** [synthesis/synthesis.md](synthesis/synthesis.md), the v1 design.
- **Done releases** are in [build/HISTORY.md](build/HISTORY.md): read it only when a task or decision points there.

## Current phase: building v1

Research is finished (`reviews/`, `synthesis/`). Since decisions 0044 and 0063:
- **Claude Code** (the main session, on Opus) builds every task: specs, contracts, skills, prompts, Notion design, and the TypeScript CLI with its tests and fixtures.
- **The `pr-reviewer` sub-agent** (`.claude/agents/pr-reviewer.md`, on Sonnet, fresh context) reviews every PR and builds nothing. Codex may still review when the user asks; its pass counts too.

### Multi-agent rules
- **Tasks are in `build/TASKS.md`.** New tasks are `CC-n` (decision 0044). A task that plans other tasks takes their ids, its `U-n` ids and its decision number from `node scripts/task.mjs next-id`, which counts the open PRs too. `task.mjs start` sets a task to `in progress`, and Claude Code sets it to `done` (#N) right after opening its PR. The reviewer edits no files. After a release, its section moves verbatim to `build/HISTORY.md` (the scripts read both files). When you merge `main` into a branch, keep every task row from both sides of a conflict in these files.
- **One branch and one worktree per task:** `claude/<task-id>-<slug>`, from `main` or, in a stack, from the branch of the task below it, in `../ub-<task-id>`. `node scripts/task.mjs` makes both: `start <task-id>`, with `--from <branch>` in a stack, `--new` for a task with no row yet, and `--resume` for a task whose first part merged while its row carries the rest. `done <task-id>` removes a merged task's worktree, and `clean` removes every merged one: run it when the user says a PR is merged. Run it with no arguments for the full usage (decision 0046). Never create a worktree by hand: that skips the slug check and the hooks. Never edit files in the main checkout: it stays on a clean `main` and is used only to release (decision 0038).
- **Specs are contracts.** A CLI change follows a spec on `main` or in the same PR. When the reviewer finds that code does something the spec doesn't define, it reports it on the PR; a fix changes the spec first, then the code.
- **Review:** once the PR is open and its row says `done` (#N), Claude Code launches the `pr-reviewer` agent with only the PR number, worktree and head; it reviews against the acceptance criteria, the cited decisions and `spec/`, and posts its findings on the PR. **Only serious findings block** (decision [0143](decisions/0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md) §3): wrong behaviour (an unmet acceptance criterion and a spec that defines wrong behaviour included), lost data or leaked private text. After fixing them, and the small ones along the way, Claude Code continues the same reviewer (SendMessage) to recheck; a new PR gets a new reviewer. With only small findings the reviewer posts the pass and lists them: Claude Code puts them in one issue, triaged at the next planning session, and doesn't change the passed PR for them. A design question, or a serious finding still disputed after one fix round, goes to the user. Merges to `main` need the user's approval. A stack is reviewed bottom first; the user merges bottom-up, and each next PR is retargeted to `main` (`gh pr edit <N> --base main`) before it can merge (decision 0046). **A PR whose base isn't `main` opens as a draft** (`gh pr create --draft`), its body starting "Stacked on #N: draft until #N is on `main`"; GitHub can't merge a draft, so a passed PR can't land on its base branch by mistake. Once its base is on `main`, Claude Code retargets it, has the reviewer pass its head again if it changed, and only then marks it ready (`gh pr ready <N>`).
- **Small commits**, imperative messages, task id in the subject (`CC-40: type the Status value`).
- **Every task has `**Release:** x.y.z`** and, from 0.4.0 on, a `**Changelog:**` line right below it: one sentence for the CHANGELOG. `release.mjs` writes the release's CHANGELOG section from these lines, so a PR never edits `CHANGELOG.md` (decision 0039). Main is always releasable: merge nothing you wouldn't publish tonight. Release only with `scripts/release.mjs`, once per planned set, in the order of [docs/releasing.md](docs/releasing.md#each-release) (decision 0118).
- **Never merge a PR or push to `main` yourself.** The user merges on the GitHub PR page, and a ruleset on `main` requires the PR's `merge-ready` status (decisions 0040, 0073). On a PR into `main` the user may turn on GitHub's auto-merge, which merges it once `merge-ready` is green (0143 §6); an agent never does. Only `scripts/release.mjs` pushes to `main`, through the ruleset's admin bypass. Agents act through that admin account, so the ruleset doesn't stop them: a `pre-push` hook and Claude Code's deny rules do, and the user alone ticks the bypass or changes the ruleset. CI's `main-guard` job reports any commit on `main` that came from no PR (decision 0038).
- **PRs follow the template:** the reviewer ticks each acceptance box with evidence (a test name, or a command and its output), through `scripts/tick-box.mjs`. Right after opening the PR, the author sets the task to `done` (#N) (`node scripts/task.mjs set <task-id> done --pr <N>`) and pushes, so the reviewed and tested head holds it and the merge completes the task; fixes go on top (0143 §2). The reviewer's verdict names the head commit: `Review (Claude reviewer): pass at <sha>` (or `Review (Codex): …`; 7 or more characters). Claude Code never writes a verdict line. `merge-ready` stays red, and the PR can't merge, without that pass and CI's `test`, `test-windows` and `test-macos` on the PR's current head (decision 0149). CI runs once per push to a PR, on Ubuntu, Windows and macOS, and checks the branch name, the task id in the title, that the head has the task's own row, its `**Changelog:**` line, that no other task's line was lost, that no decision takes a number another one has, and the leak check; the `pre-push` hook checks the task rows first.
- **A task's live check is a scenario** of the end-to-end run (decision [0118](decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §2): the task writes it in its own PR, into `eval/e2e/lib/scenarios.mjs` with `since` set to its release, and it runs on the release's candidate ([docs/releasing.md](docs/releasing.md#what-a-tasks-pr-needs)): in Claude Code at its short check, in both agents at 0.23.0's functional test (0144). No task asks for a copy of the template, a new connection or a new token, or for a yes to write in the test space; a fact about how Notion behaves is checked under the test space's Scratch page, through the guard, and named in the PR.
- **Findings from the user's brain arrive as `dogfood` issues.** Claude Code triages them at the start of each planning session into a task with a release, or closes them with a reason; an issue never stays open next to its task.
- **Each human-led product development session begins with a grilling scope review** (decision [0061](decisions/0061-roadmap-and-launch-boundary.md)). Read the release/tasks, accepted decisions and new issue/dogfood evidence; confirm scope, exclusions and shared understanding with the user before implementation. Reuse prior answers and focus on the current session's decisions. Scheduled operation of a deployed brain keeps its unattended rules.
- **A new feature needs an explicit roadmap change:** a decision the user accepts. Until 1.0.0 the work is what the table below holds, with productisation, translation, funnel and launch readiness. That decision edits its release's line here, in `build/TASKS.md` and in `docs/roadmap.md`, and adds no sentence about what moved: the decisions keep that history.

### Releases
In this order, each one planned set. Only a fix for a trust, data-loss or recovery fault ships between two of them, as a patch ([0118](decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1).

| Release | What it holds | Decision | Its check |
|---|---|---|---|
| 0.21.0 | The gateway: the local server for Claude Desktop, your own skills kept through upgrades, more connected sources (Drive, Sheets and Slack; a scheduled pull, Microsoft and calendars if their checks pass), one `reach` field, a count of how often a memory is used, the rules block split if its scenario passes | [0142](decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §8; [0125](decisions/0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §3; [0139](decisions/0139-a-wrap-up-offered-once-and-a-word-budget-before-the-rules-block-is-split.md) §3; [0140](decisions/0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md) §1; [0144](decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7 | the short check, in Claude Code (0144 §3) |
| 0.22.0 | Sync in code: a measured trial that ends in a decision on 0015, one manifest of the Notion space, the incremental pull, "what did the last run change?" | 0142 §9; 0144 §7 | the short check, in Claude Code |
| 0.23.0 | The features moved out of 0.20.0 (reports, "Think it through", knowledge upkeep, where things go, tasks for the brain, the wrap-up, the factory starter, Obsidian) and the learning loop | 0142 §6, §10; 0144 §7 | the functional test: the whole end-to-end run, in Claude Code and Codex (0144 §4) |
| 0.24.0 | Español: everything a user meets, with Spanish search and a time limit for a large brain | [0106](decisions/0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) §5; 0142 §7; 0144 §7 | the short check, in Claude Code, and the Spanish retrieval test |
| 1.0.0 | The beta: productisation and launch readiness, no new feature; it waits for no tester | [0145](decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §2; 0144 §6 | the complete native run on its candidate, in both agents ([0082](decisions/0082-native-smoke-run-per-release-full-native-acceptance-before-1-0.md) §2), with no trust, data-loss or recovery issue open |
| After 1.0.0 | A first month of Upkeep and Doing; then the next set is pulled from [the roadmap](docs/roadmap.md#after-100); full production on the author's call | 0145 §2 to §6 | not set yet |

### Using Orca
Orca may launch and watch the agents; the rules above still decide branches, roles and the task list. Before launching or coordinating Orca workers, read [docs/orca.md](docs/orca.md).

## Architecture (fixed)
- Markdown + Git is canonical. Notion is the human interface, never a second knowledge base. No unrestricted two-way sync.
- New notes apply directly as `draft`; changes to existing knowledge are proposals, decided in the agent session or by a tick on the weekly row (0003, as amended by 0096 and 0110).
- Architecture changes happen in this repo first, then are applied to Notion (0022).
- No required vector database, no Obsidian dependency.

## Layout

| Path | Purpose | Owner |
|---|---|---|
| `spec/` | Schema spec, JSON schemas, CLI contract | Claude Code |
| `src/` | TypeScript CLI (`brain`) | Claude Code |
| `tests/` | CLI tests and fixtures | Claude Code |
| `templates/brain/` | Skeleton for a new user brain | Claude Code |
| `.agents/skills/` | Vendored snapshot of the ultimate-brain-skills fork; never edited here (skills-delivery §9) | the fork, through fork PRs (§9.5) |
| `notion/prompts/` | Notion AI prompts generated from the space design | Claude Code |
| `build/TASKS.md` | Build plan and status of open work | Claude Code |
| `build/HISTORY.md` | Done releases, moved from TASKS.md | Claude Code |
| `docs/`, `decisions/`, `synthesis/`, `reviews/` | Product intent, decisions, research | Claude Code (with the user) |
| `sources/` | Clones of reviewed repos. Gitignored, untrusted: never run their code | — |

## Conventions
- TypeScript on Node, run without a build step where possible, minimal dependencies (0016).
- Standard relative Markdown links; no `[[wikilinks]]` (0002). Note IDs like `dec-7k2m9q4x` (0017).
- Test fixtures are synthetic; never use real personal or client data.
- Small, reviewable changes. Never bulk-rewrite existing files.
- Code carries no comments (0126): a reason goes in a name, a test, the spec or a decision, and a shortcut in an issue. `npm run lint:comments` holds each file to `scripts/comments-baseline.json`, which only goes down; `/delete-comment` clears a folder, and each planned release's plan holds one such task while comments remain (0132; `release.mjs` refuses a planned release that lowers nothing).
- Skills are written in the fork's `brain/` and reach this repo as a released snapshot (spec/skills-delivery.md §9.5).
