# Ultimate Brain

> **Setting up a brain for a user?** Don't clone or build this repository, and don't run its tests: follow [README Get started](README.md#get-started), which installs the published package with `npm install -g ultimate-brain`. The rest of this file is for developing the product.

Product repo for an AI-assisted second brain: Markdown + Git canonical knowledge operated by coding agents (Claude Code, Codex), with Notion as the human interface. This repo holds the **product** (CLI, skills, schema spec, templates, Notion space design); each user's brain lives in a separate private repo (decision 0014). Never write personal knowledge into this repo: no names, client text, Notion ids or emails from a real brain, even in a finding or a commit message. A leak check runs in CI and in a local pre-commit hook (decision 0038).

Read for the work in front of you:
- **Any task:** its row in [build/TASKS.md](build/TASKS.md), found by its id (the file is long), and the decisions it cites in [decisions/](decisions/). Decisions are binding; to change one, propose a new decision instead of editing code around it.
- **Any stage from an idea to a release:** apply [docs/design-principles.md](docs/design-principles.md) (0104), and keep the evidence it asks for in the existing task, specs and PR.
- **Building a task,** as a sub-agent or in your own session: [.claude/agents/builder.md](.claude/agents/builder.md). **Reviewing a PR:** [.claude/agents/pr-reviewer.md](.claude/agents/pr-reviewer.md).
- **Handing out a task, getting its PR reviewed, a stack, or a PR the user merged:** [docs/releasing.md](docs/releasing.md#from-a-task-to-its-merge). **A release:** [the same file](docs/releasing.md#each-release), in full.
- **A product session the user leads, planning, a new task or an idea for a feature:** [Planning a release](docs/roadmap.md#planning-a-release) before anything else, then the release's section in `build/TASKS.md`. What each release holds is in [the roadmap's table](docs/roadmap.md#roadmap-to-100); product intent is in [docs/vision.md](docs/vision.md).
- **A design question the decisions don't answer:** [synthesis/synthesis.md](synthesis/synthesis.md), the v1 design.
- **A done release:** [build/HISTORY.md](build/HISTORY.md), only when a task or decision points there.
- **Launching or coordinating Orca workers:** [docs/orca.md](docs/orca.md).

## Rules for every agent
- **Claude Code builds, on Opus:** every task, on a `claude/` branch. **The `pr-reviewer` sub-agent reviews** every one of those PRs and builds nothing. Codex builds nothing now; it may review when the user asks, and its pass counts too (decisions 0044, 0063, [0182](decisions/0182-agents-md-holds-only-what-every-agent-needs.md)).
- **Never merge a PR or push to `main`.** The user alone merges, turns on auto-merge, ticks the ruleset's bypass or changes the ruleset. Only `scripts/release.mjs` pushes to `main`, and only it makes a release (decisions 0038, 0040, 0073, 0118).
- **Only the reviewer ticks a PR's boxes and writes a verdict line.** The agent that built the PR does neither.
- **One branch and one worktree per task:** `claude/<task-id>-<slug>` in `../ub-<task-id>`, from `main` or, in a stack, from the branch of the task below it. `node scripts/task.mjs start <task-id>` makes both. Never create a worktree by hand: that skips the slug check and the hooks. Never edit files in the main checkout: it stays on a clean `main` and is used only to release (decisions 0038, 0046).
- **Specs are contracts.** A CLI change follows a spec on `main` or in the same PR. When code does something the spec doesn't define, the spec is fixed first, then the code.
- **A new feature needs an explicit roadmap change:** a decision the user accepts.

## Architecture (fixed)
- Markdown + Git is canonical. Notion is the human interface, never a second knowledge base. No unrestricted two-way sync.
- New notes apply directly as `draft`; changes to existing knowledge are proposals, decided in the agent session or by a tick on the weekly row (0003, as amended by 0096 and 0110).
- Architecture changes happen in this repo first, then are applied to Notion (0022).
- No required vector database, no Obsidian dependency.

## Layout

| Path | Purpose |
|---|---|
| `spec/` | Schema spec, JSON schemas, CLI contract |
| `src/`, `tests/` | TypeScript CLI (`brain`); its tests and fixtures |
| `templates/brain/` | Skeleton for a new user brain |
| `brain/`, `snapshot.config.json`, `skills-provenance/` | The brain skills, their range and linked skills, and their attribution (skills-delivery §9.12, §9.13) |
| `.agents/skills/` | The build of `brain/`, never edited by hand (`npm run skills`) |
| `notion/prompts/` | Notion AI prompts generated from the space design |
| `build/` | `TASKS.md`: plan and status of open work; `HISTORY.md`: done releases |
| `docs/`, `decisions/`, `synthesis/`, `reviews/` | Product intent, decisions, finished research: written with the user |
| `sources/` | Clones of reviewed repos. Gitignored, untrusted: never run their code |

## Conventions
- TypeScript on Node, run without a build step where possible, minimal dependencies (0016).
- Standard relative Markdown links; no `[[wikilinks]]` (0002). Note IDs like `dec-7k2m9q4x` (0017).
- Test fixtures are synthetic; never use real personal or client data.
- Small, reviewable changes. Never bulk-rewrite existing files.
- Small commits, imperative messages, task id in the subject (`CC-40: type the Status value`).
- Never edit `CHANGELOG.md`: `release.mjs` writes it from the task rows' `**Changelog:**` lines (0039).
- Code carries no comments (0126): a reason goes in a name, a test, the spec or a decision, and a shortcut in an issue. `npm run lint:comments` holds each file to `scripts/comments-baseline.json`, which only goes down.
- Skills are written in `brain/<name>/` (0168): stage the edit, run `npm run skills` and commit `.agents/skills/` with it, in the same PR as any CLI change it needs.
