# 0168 — Where the product's skills live

**Status:** Proposed: the author's answer is open (§4)
**Date:** 2026-12-17
**Release:** 0.22.0 (the decision); the move it recommends is a row of its own (§2)
**Amends:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §9 (answers "a decision on where product skills live"); [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7 (answers whether the rules and skills can reach an agent as an Agent Plugin, §3); if (b) is accepted, [0059](0059-shared-skills-and-connected-workflows.md) ("the fork owns all editable skill source": the brain's skills leave it) and [0069](0069-skills-from-the-fork-in-0-9-2.md)
**Keeps:** [0104](0104-product-design-principles.md); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) (one release per planned set, main always releasable); [0126](0126-code-carries-no-comments.md); the brain's pin by name and hash (spec/skills-delivery.md §3) under every option; spec/skills-delivery.md as it is until a row changes it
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

### 2. The recommendation, for the author's answer

**(b).** Each change becomes one PR, one review and one CI run, with no tag to approve and no vendor commit: 11 releases and 10 vendorings fewer over the last two releases, and no red CI between a fork PR and its product PR. The public repository stays the home of the upstream general skills and receives the standalone `brain-v` copy from `release.mjs`, so a brain keeps its pin by name and hash. The cost is one migration row: move `brain/` and its checks here, retire `scripts/vendor-skills.mjs`, amend 0059 and spec/skills-delivery.md §9 and §10. It is proposed for 0.23.0, before that release's skills row; 0.22.0's fork release (CC-638) still goes through the fork. (c) saves releases but keeps two PRs per change and breaks the releasable-main rule.

### 3. Rules and skills as an Agent Plugin

Read on 2026-12-17:
- **Claude Code** (code.claude.com/docs/en/plugins-reference, plugin-marketplaces and plugins): a plugin's `skills` key takes any folder, so a `.claude-plugin/plugin.json` can point at the one `brain/` folder without a copy. A `CLAUDE.md` in a plugin is not loaded as context: instructions must be a skill. Every component is renamed `<plugin>:<name>`. An install is a cached copy, pinned by the plugin's `version` or a marketplace's git `ref` or `sha`.
- **Codex** (developers.openai.com/plugins/build/plugins and learn.chatgpt.com/docs/plugins): a portable Agent Plugins `plugin.json` (the agent-plugins.org 1.0.0 schema; `.codex-plugin/plugin.json` still read) with a `skills/` folder; a marketplace is added with `codex plugin marketplace add owner/repo --ref`, and a repo's `.claude-plugin/marketplace.json` is also read; an install is copied to `~/.codex/plugins/cache/<marketplace>/<plugin>/<version>/`. The IDE extension has no plugins. No plugin component carries `AGENTS.md`.

**Answer:** the skills can reach an agent as a plugin with no second source of truth, under any of the three options: a manifest beside the one skills folder. The rules can't: neither vendor loads `AGENTS.md` or `CLAUDE.md` from a plugin, so they would be copied into a skill, a second source; they stay in the rules block `brain upgrade` writes. A plugin is also a second delivery channel beside the brain's hashed pin: §5 of skills-delivery would report it as a competing copy, and the renamed skills break references to a skill by its name. So a plugin is possible and not wanted before 1.0.0; no row is made for it.

### 4. The author's answer

Open. The question went to the coordinator on 2026-12-17 with §1 to §3; it ended without an answer. When the author answers (a), (b) or (c), this section records it, the status becomes Accepted, and, for (b), 0059 and 0069 get their "Amended by" lines and the migration row is made with the release the author names.

## Consequences

- Until §4 is answered nothing moves: skills are written in the fork and vendored as spec/skills-delivery.md §9.5 says.
- Under (b), a skill change and the product change it needs are one PR, checked by the scenarios CC-540 added.
- The count of fork releases per month stays 0142's measure; under (b) it becomes the count of product releases that change a skill.

## Evidence

- The fork's merged PRs #83, #84, #86 and #87, and its releases brain-v1.15.0 to brain-v1.17.0 (read with `gh` on 2026-12-17).
- This repository's PRs #684, #686 and #740, and its vendor commits from CC-381 to CC-527; the snapshot each tag from v0.20.0-rc.1 to v0.21.0 carries.
- The vendors' pages of §3, read on 2026-12-17.
