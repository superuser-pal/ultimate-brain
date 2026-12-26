<!-- Title: "<TASK-ID>: <what it does>". Branch: claude/<CC-N>-…, or codex/<CC-N>-… when Codex builds it (decisions 0038, 0044, 0171) -->

**Task:** CC-00 · **Release:** x.y.z · **Decisions:** 00xx

## What changed

<!-- Apply docs/design-principles.md (0104). Include the applicable planning/design evidence: simplest approach, database/tool reuse, user effort, lifecycle/ownership and macOS/Windows capabilities. Cite unchanged flows or briefly explain inapplicable checks. -->

## Acceptance
<!-- Copy each acceptance criterion from build/TASKS.md. The reviewing agent (on a codex/ PR, Codex itself, decision 0171) ticks each box and adds the evidence: a test name, or a command and its output. -->
- [ ] …

## Checks
- [ ] Applicable design principles have evidence in the task, specs and PR; departures are recorded and reconciled with accepted decisions
- [ ] Manual Windows acceptance coverage is recorded, or not applicable; any outstanding release testing has a Notion follow-up and a visible warning (completion is not a publication gate)
- [ ] The tests this change touches pass locally (CI runs the full suite, and `merge-ready` waits for its required jobs, decision 0179)
- [ ] End-to-end scenario: the one this task adds is named here and has its file in `eval/e2e/lib/scenarios/` with `since` set to its release, or the PR says why it needs none; no live Notion check of its own, copy of the template or new connection (decision 0118 §2)
- [ ] A PR that adds or touches a database, the product's or the handling of one you keep, names its line in the routing table or the registry and its end-to-end scenario, or says why none applies (decision 0134 §7)
- [ ] A migration, a guide or another text with a Spanish copy is changed in both languages, or none is touched (docs/releasing.md, "What a task's PR needs")
- [ ] The task row has a non-empty `**Changelog:**` line
- [ ] Leak check passes: no real names, client text, Notion ids or emails (fixtures are synthetic)
- [ ] Spec questions, if any, are written under the task in build/TASKS.md
- [ ] The task row says `done` (#N), set right after opening this PR

<!-- A codex/ PR has no reviewer: it merges once merge-ready is green, and Claude Code reviews the release's work at its end (decision 0171). On a claude/ PR only serious findings block (decision 0143). Last step: the reviewer posts "Review (Claude reviewer): pass at <sha>" (or Codex: "Review (Codex): …"), naming the PR's head commit, with any small findings below it (decisions 0063, 0143). -->
