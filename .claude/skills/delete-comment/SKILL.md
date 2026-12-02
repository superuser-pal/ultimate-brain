---
name: delete-comment
description: Clear the code comments from a folder or file, filing an issue for each excuse and moving each unrecorded decision into a decision record (decision 0126).
disable-model-invocation: true
argument-hint: "<path...>"
---

# Delete comments

Code in this repo carries no comments (decision 0126). `scripts/comments-baseline.json` holds the comments still allowed, file by file, and `node scripts/comments.mjs check` (CI, pre-commit) fails a file above or below its count. This skill clears one scope and lowers the baseline: a **ratchet** that only turns one way. Each planned release runs it once while comments remain: `release.mjs` refuses a planned release that lowers nothing (decision 0132).

Every comment is deleted. The classification decides what is kept elsewhere first, so nothing true is lost.

## Steps

1. **Pick the scope.** The paths given. With none, propose the folder with the most comments in the baseline, or the part of it one PR can review, and confirm it with the user. One scope per task keeps the PR reviewable and conflicts with open PRs small (`gh pr list` shows which files they touch; leave those for later).
2. **Open a task** as AGENTS.md says: `node scripts/task.mjs next-id`, then `start <id> --new "<title>" --release <next planned release>`; work in its worktree.
3. **List the comments:** `node scripts/comments.mjs list <paths...> > <scratchpad>/blocks.json`. Each block is one comment or a run of `//` lines.
4. **Classify every block**, opening the code around it when the block alone does not decide:
   - **tautology**: says what the code, names or types already say.
   - **stale**: names code, fields, files, tasks or behaviour that no longer exist or no longer match (grep for it).
   - **excuse**: covers a shortcut that should be fixed: a workaround, "for now", a swallowed error, duplicated logic, a fragile assumption, a known gap.
   - **decision**: a non-obvious why (an invariant, fail-closed handling, an ordering, a platform or Notion quirk, a security reason). Mark it **recorded** when the spec section or decision it cites holds the reason (grep the cited section); otherwise **unrecorded**.
   Done when every block has a category; for more than about 300 blocks, split by file across sub-agents and merge their results.
5. **Keep what is true elsewhere:**
   - each **excuse**: one GitHub issue per hack (`gh issue create --title "<file>: <hack>" --body ...`), naming the code, why it is a shortcut and what the fix is. Group comments that cover one hack into one issue.
   - **unrecorded decisions**: group them by topic and write one decision per topic in `decisions/` from `_template.md` (numbers from `task.mjs next-id`; Status Accepted; the Decision section lists each rule with the file and function it governs). When a spec section already covers the behaviour, add the reason there instead.
   - tautology, stale and recorded decisions need nothing.
6. **Delete:** `node scripts/comments.mjs strip <paths...>`, then `node scripts/comments.mjs update`. Read the diff: only comments and the blank lines around them go.
7. **Prove it:** `npm test`, `npm run typecheck`, `npm run lint:comments` and `node scripts/leak-check.mjs` pass.
8. **The PR** gives the counts per category, links each issue and decision, and the lines shed (`git diff --shortstat`). Then review as AGENTS.md says.

The repo is public: issue and decision text names code, never a person, a client or anything from a real brain.
