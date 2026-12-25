# 0182 — AGENTS.md holds only what every agent needs

**Status:** Accepted (by the author merging CC-674's PR)
**Date:** 2026-12-25
**Release:** 0.24.0 (process; CC-674)
**Amends:** [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7 (the one release table is in `docs/roadmap.md`, not in `AGENTS.md`); [0171](0171-codex-builds-0-23-0-and-claude-code-reviews-and-tests-it-at-the-end.md) and [0173](0173-claude-code-builds-the-rest-of-0-23-0-alone-with-a-review-of-each-pr.md) (who builds after 0.23.0)
**Keeps:** every rule on building, reviewing, merging and releasing, in its new place; [0044](0044-claude-code-builds-codex-reviews.md) and [0063](0063-claude-sub-agent-reviews.md) (Claude Code builds, the `pr-reviewer` sub-agent reviews); [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §1 (the roadmap in one document); 0171 §2 (the merge rule for a `codex/` branch, left in code)

## Context
Every session and every sub-agent loads `AGENTS.md`. It had grown to 2,673 words. About half were steps that only a builder, a reviewer or the session handing out tasks uses. The release table stood in `AGENTS.md`, `build/TASKS.md` and `docs/roadmap.md`, and a roadmap decision had to edit all three. They had drifted: `build/TASKS.md` still gave 0.23.0 the functional test that 0180 replaced.

## Decision

### 1. What stays in `AGENTS.md`
What every agent needs whatever its task: the product's purpose, the rule against personal knowledge, what to read for each kind of work, the rules that hold for all, the architecture, the layout and the conventions. It stays at most 1,000 words. A rule for one role goes in that role's file.

### 2. Where the rest lives
- **Building a task:** `.claude/agents/builder.md`, also for a session that builds one itself.
- **Reviewing a PR:** `.claude/agents/pr-reviewer.md`.
- **Handing out a task and following its PR to the merge, and releasing:** `docs/releasing.md`.
- **Planning:** "Planning a release" in `docs/roadmap.md`.

### 3. One release table
From 0.21.0 on, what each release holds is in the table of `docs/roadmap.md`, and what it must pass in the table of checks in `docs/releasing.md`. A roadmap decision edits its release's line in the first, and in the second when the check changes. `AGENTS.md` and `build/TASKS.md` point to them.

### 4. Who builds after 0.23.0
0.23.0 is released, so the parts of 0171 and 0173 about building it are finished. Claude Code builds every task on a `claude/` branch, and each PR needs a pass (0063, 0143). Codex builds nothing and no `codex/` branch is made, until a later decision. It may review when the author asks.

## Consequences
- An agent follows a pointer to reach its role's rules. The bans that can't wait for that stay in `AGENTS.md`: merging, pushing to `main`, ticking boxes, writing a verdict, editing the main checkout.
- No script changes: none reads the text of this repository's `AGENTS.md`.
- Older decisions that say "`AGENTS.md` names the new order" record what was done then and stay as they are.

## Evidence
- `wc -w AGENTS.md`: 2,673 before, 902 after.
- CC-674's PR lists each rule that left `AGENTS.md` with the file that holds it now.
