# 0126 — Code carries no comments

**Status:** Accepted
**Date:** 2026-12-02
**Release:** 0.20.0
**Amended by:** [0132](0132-every-release-lowers-the-comment-baseline.md) (2026-12-02; 0.20.0): §2 is also checked at release, and §4's order is one folder per planned release until none is left
**Keeps:** AGENTS.md "Specs are contracts" and every decision's text; [0016](0016-typescript-on-node.md) (no new dependency: the check uses the TypeScript compiler the repo already has)

## Context

On 2026-12-02 the author asked for every code comment to be read, sorted and removed, and for a rule that keeps new ones out. The tracked TypeScript and JavaScript files held 5,526 comment ranges in 366 files (src/ 2,206, tests/ 1,599, eval/ 1,565, scripts/ 155, bin/ 1), about 6,300 lines that hold nothing but a comment.

Comments here drift in three ways:

- **They restate the spec.** About 500 comments in src/ cite a spec section or a decision and repeat its rule beside the code. The spec is the contract (AGENTS.md); a second copy goes stale when the spec changes, and nothing checks that the copy still matches.
- **They go stale.** They name tasks, versions and layouts that later work retired.
- **They excuse.** A comment that explains a workaround lets the workaround stay and be copied. An issue gets it fixed.

## Decision

### 1. No comments in code
- Tracked `.ts`, `.mts`, `.cts`, `.js`, `.mjs` and `.cjs` files carry no comments, in every folder but `.agents/` (a vendored fork release), `sources/`, `dist/` and `node_modules/`.
- Allowed: a shebang, `// @ts-…` directives and `/// <reference …>`, which are instructions to a tool, not prose; and a license notice for adapted code (a comment holding `Copyright` or `SPDX-License-Identifier`), which the upstream license requires in the file. A notice is one comment, in the file's header (before its first statement), holding only the attribution; below the header, a comment naming a copyright is counted like any other.
- A reason goes where it can be checked or found: a name, a test, the spec section the code implements, or a decision. A shortcut is an issue.

### 2. A ratchet
- `scripts/comments-baseline.json` holds, for each file, the comments it may still have. `node scripts/comments.mjs check` (`npm run lint:comments`) runs in CI's `test` job and in the pre-commit hook when a staged file is TypeScript or JavaScript.
- A file with more comments than its baseline fails, and a file not in the baseline may have none.
- A file with fewer fails too, until `node scripts/comments.mjs update` lowers its count, so the baseline always matches the code. `update` never raises a count.
- When two PRs both lower the baseline, the second merges `main` and runs `update` again.

### 3. Each comment is sorted before it goes
- **Tautology** (says what the code says) and **stale** (names what no longer exists): deleted.
- **Excuse** (covers a shortcut): deleted, and one issue filed per shortcut.
- **Decision** (a non-obvious why): deleted once the reason is on record. A spec section or decision that the comment cites and that holds the reason is that record. A reason recorded nowhere else becomes a decision in `decisions/`, one per topic.
- The `/delete-comment` skill (`.claude/skills/delete-comment/`) runs these steps on one scope at a time.

### 4. The order
- CC-465 adds the check, the baseline, the skill and this decision, and clears src/.
- tests/ (CC-466), scripts/ and bin/ (CC-467) and eval/ (CC-468) follow, each its own task through the skill.
- Removing comments with `scripts/comments.mjs strip` is a mechanical rewrite that this decision allows, one scope per PR. AGENTS.md's "Never bulk-rewrite existing files" still holds for every other change.

### 5. Out of scope
- `#` comments in shell, Python and YAML files (about 220 lines). The check has no parser for them, and most sit in old eval harnesses.
- Markdown, the spec and the skills.

## Consequences

- Code no longer points at its spec section. Search the spec for the function or field name; the spec names the behaviour, not the file.
- The first clearing of a folder touches many files at once, so it waits for the open PRs on that folder, or rebases them.
- A new comment fails the pre-commit hook, so an agent puts the reason in the spec, a test or a decision while the reason is still fresh.

## Evidence
- `scripts/comments.mjs`, `scripts/comments-baseline.json`, `tests/scripts-comments.test.mjs`.
- CC-465's PR: the counts per category for src/, the issues filed and the decisions written.
