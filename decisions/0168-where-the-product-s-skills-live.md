# 0168 — Where the product's skills live

**Status:** Accepted (by the author, 2026-12-17)
**Date:** 2026-12-17
**Release:** 0.22.0 (the decision); 0.23.0 (the move, CC-642, §4)
**Amends:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §9 (answers "a decision on where product skills live"); [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7 (answers whether the rules and skills can reach an agent as an Agent Plugin, §3); [0059](0059-shared-skills-and-connected-workflows.md) ("the fork owns all editable skill source": from CC-642 the brain's skills are written here, and the fork keeps the general skills); [0069](0069-skills-from-the-fork-in-0-9-2.md) (the package takes its skills from the fork: from CC-642 it builds them from its own `brain/`); [0095](0095-the-skills-repo-has-its-own-readme.md) (keeps "`brain/` is the one place operational skills are written" in the fork: from CC-642 the fork's `brain/` is the published copy, written by `release.mjs`)
**Keeps:** [0104](0104-product-design-principles.md); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) (one release per planned set, main always releasable); [0126](0126-code-carries-no-comments.md); the brain's pin by name and hash (spec/skills-delivery.md §3); the public fork, its upstream general skills and its upstream sync (skills-delivery §10.5); spec/skills-delivery.md as it is until CC-642 changes it; 0.22.0's fork release, CC-638, through the fork as planned
**Amended by:** —

## Context

The brain's skills are written in the public fork ultimate-brain-skills (`brain/<name>/`), released there as a `brain-v` tag, and vendored here as a hashed snapshot (spec/skills-delivery.md §9, §9.5). 0142 counted 33 fork releases in 33 days and asked for a decision on where the skills live. The author asked on 2026-12-17 (CC-528's scope review) for it to be settled with three real changes from the fork's log costed out each way, once CC-540 had merged. CC-540 merged in #754.

The three options:
- **(a)** keep the fork, as today;
- **(b)** move `brain/` into this repository and publish the standalone copy from it at each product release;
- **(c)** keep the fork, and tag and vendor it only when a product release or candidate is cut.

## Decision

### 1. The cost of three real changes

Files are those written by hand, with the vendored copies after the plus. PRs are those opened. Releases are fork tags, each needing the author's yes (§9.5 step 4). Vendorings are vendor commits.

| Change | (a) keep the fork | (b) one repository | (c) fork, released with the product |
|---|---|---|---|
| CC-562, the reader fetches each mail by id: a fix during 0.20.0's candidate | fork #83 (2 files) and product #684 (13 + 3); 2 PRs; 1 release (brain-v1.15.6); 1 vendoring | one PR, 15 files; 0; 0 | fork #83 and a product PR (13), and a share of the candidate's prep PR; one release shared with CC-561; one vendoring shared |
| CC-561, the log read through `brain log find`: skill text that needs a new CLI path | fork #84 (4) and product #686 (9 + 5); 2 PRs; 1 release (brain-v1.15.7); 1 vendoring | one PR, 13 files; 0; 0 | fork #84 and a product PR (9), and a share of the prep PR; shared (above); shared |
| CC-527, 0.21.0's skills and guides, with a correction round | fork #86 (31) and #87 (12) and product #740 (25 + 37); 3 PRs; 2 releases (1.16.0, 1.17.0); 2 vendorings | one PR, 61 files (25 and 36 distinct skill files); 0; 0 | fork #86, #87 and a product PR (25), and the prep PR; 1 release (only 1.17.0 shipped); 1 vendoring |

Over 0.20.0 and 0.21.0, (a) made 11 fork releases (brain-v1.15.0 to 1.15.8, 1.16.0, 1.17.0) and 10 vendorings; 1.15.8 was never vendored on its own. (c) would have made 6, one for each candidate whose skills changed (0.20.0's rc.1 to rc.5, 0.21.0's rc.1). (b) makes none: the product release publishes the copy.

**One change each way: CC-561.**
- (a) A fork branch edits four files and passes the fork's CI. The product branch edits `spec/cli.md`, the brain template and the end-to-end run; its CI stays red until it vendors. The review covers both diffs. The author merges the fork PR, says yes to the tag brain-v1.15.7, the branch vendors it (five files) with a word-budget update, and the author merges the product PR.
- (b) One branch edits the skill's files and `spec/cli.md` together; its CI is green on the first push; one review; the author merges. The next candidate's `release.mjs` builds the snapshot from `brain/` and publishes it as a `brain-v` release in the public repository.
- (c) The same two PRs as (a), with no tag. The product PR's scenario can't run the new skill text until the candidate's prep PR vendors it, so between the two merges `main` holds code whose skills lag it, against 0118's "main is always releasable". At the candidate, one tag covers 1.15.6 and 1.15.7, and one PR vendors it.

### 2. The recommendation put to the author

**(b).** Each change becomes one PR, one review and one CI run, with no tag to approve and no vendor commit: 11 releases and 10 vendorings fewer over the last two releases, and no red CI between a fork PR and its product PR. The public repository stays the home of the upstream general skills and receives the standalone `brain-v` copy from `release.mjs`, so a brain keeps its pin by name and hash. The cost is one migration row: move `brain/` and its checks here, retire `scripts/vendor-skills.mjs`, amend 0059 and spec/skills-delivery.md §9 and §10. It is proposed for 0.23.0, before that release's skills row; 0.22.0's fork release (CC-638) still goes through the fork. (c) saves releases but keeps two PRs per change and breaks the releasable-main rule.

### 3. Rules and skills as an Agent Plugin

Read on 2026-12-17:
- **Claude Code** (code.claude.com/docs/en/plugins-reference, plugin-marketplaces and plugins): a plugin's `skills` key takes any folder, so a `.claude-plugin/plugin.json` can point at the one `brain/` folder without a copy. A `CLAUDE.md` in a plugin is not loaded as context: instructions must be a skill. Every component is renamed `<plugin>:<name>`. An install is a cached copy, pinned by the plugin's `version` or a marketplace's git `ref` or `sha`.
- **Codex** (developers.openai.com/plugins/build/plugins and learn.chatgpt.com/docs/plugins): a portable Agent Plugins `plugin.json` (the agent-plugins.org 1.0.0 schema; `.codex-plugin/plugin.json` still read) with a `skills/` folder; a marketplace is added with `codex plugin marketplace add owner/repo --ref`, and a repo's `.claude-plugin/marketplace.json` is also read; an install is copied to `~/.codex/plugins/cache/<marketplace>/<plugin>/<version>/`. The IDE extension has no plugins. No plugin component carries `AGENTS.md`.

**Answer:** the skills can reach an agent as a plugin with no second source of truth, under any of the three options: a manifest beside the one skills folder. The rules can't: neither vendor loads `AGENTS.md` or `CLAUDE.md` from a plugin, so they would be copied into a skill, a second source; they stay in the rules block `brain upgrade` writes. A plugin is also a second delivery channel beside the brain's hashed pin: §5 of skills-delivery would report it as a competing copy, and the renamed skills break references to a skill by its name. So a plugin is possible and not wanted before 1.0.0; no row is made for it.

### 4. The author's answer: (b)

The author, 2026-12-17: option (b), "move brain/ into this repository and publish the standalone copy from it at each product release. The move is a 0.23.0 row, placed before 0.23.0's skills row. 0.22.0's fork release, CC-638, still goes through the fork as planned. On the Agent Plugin: the skills could reach an agent as a plugin with no second copy, but the rules can't, so it is not wanted before 1.0.0." The Agent Plugin answer is recorded here and gets no row.

So:
1. **Until CC-642 merges,** skills are written in the fork and vendored as spec/skills-delivery.md §9.5 says; CC-638 is 0.22.0's fork release.
2. **CC-642, in 0.23.0,** after CC-534's plan and before any 0.23.0 row changes a skill. It changes skills-delivery §9 and §10 first (contract first), then moves the fork's `brain/` and `snapshot.config.json` here with the checks that guard them (the skills style check, the impact declaration where it still applies), retires `scripts/vendor-skills.mjs` and the vendored snapshot's never-edited check, and makes `release.mjs` build the snapshot from `brain/` and publish the standalone copy as a `brain-v` release of the public repository. A brain's pin keeps its name and hash.
3. **After CC-642,** a 0.23.0 row that changes a skill edits `brain/` in its own product PR; the rows that name "the fork" or "0.23.0's fork release" read "`brain/`" instead.

## Consequences

- **The published copy lives at its tags** (made explicit 2026-12-23, CC-678): each product release pushes only a `brain-v` tag to the public repository, never a branch (skills-delivery §10.6, §10.7). The `brain/` on that repository's `main` is the fork's last one from before CC-642 and may be older than the newest release. Read a release's skills at its `brain-v` tag or in its asset, and the source here.
- Until CC-642 merges nothing moves: skills are written in the fork and vendored as spec/skills-delivery.md §9.5 says.
- From CC-642, a skill change and the product change it needs are one PR, checked by the scenarios CC-540 added.
- The count of fork releases per month stays 0142's measure; from CC-642 it becomes the count of product releases that change a skill.

## Evidence

- The fork's merged PRs #83, #84, #86 and #87, and its releases brain-v1.15.0 to brain-v1.17.0 (read with `gh` on 2026-12-17).
- This repository's PRs #684, #686 and #740, and its vendor commits from CC-381 to CC-527; the snapshot each tag from v0.20.0-rc.1 to v0.21.0 carries.
- The vendors' pages of §3, read on 2026-12-17.
