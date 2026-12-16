# 0061 — Feature work ends at 0.14.0, followed by launch preparation and 1.0

**Status:** Accepted; release order amended by [0064](0064-brain-assistant-before-reflection-hermes-after-1-0.md) (assistant 0.10.0, reflection 0.11.0, Hermes after 1.0)
**Date:** 2026-10-31
**Amends:** 0052, 0055, 0056 (reflection release placement); 0008 (memory loop delivery); 0030 (minimal onboarding preferences delivery)
**Release order and cutoff amended by:** [0077](0077-trust-repair-in-0-13-0.md) (2026-11-10): trust repair in 0.13.0, weekly payback in 0.14.0, onboarding and the feature cutoff in 0.15.0; then [0078](0078-onboarding-and-early-access-in-0-14-0.md) (2026-11-10): onboarding in 0.14.0 with early access for friends and family, the weekly review in 0.15.0, still the cutoff
**Keeps:** 0038, 0039, 0040, 0044, 0046 and the permanent architecture rules
**Amended by:** [0104](0104-product-design-principles.md) (2026-11-17): the existing scope review evaluates the product design principles, with evidence carried through tasks, specs, PR review and release; the launch boundary stays unchanged
**Amended by:** [0096](0096-one-place-to-decide.md) (2026-11-15; 0.16.0): 0.16.0, one place to decide, before 1.0.0: it removes and simplifies, and 0.15.0 stays the feature cutoff
**Amended by:** [0098](0098-agree-by-subject-and-check-a-changed-document.md) (2026-11-16; 0.17.0): 0.17.0, a changed document checked before it goes in, before 1.0.0: one feature after the 0.15.0 cutoff, by explicit roadmap change
**Amended by:** [0100](0100-keep-a-task-as-a-document.md) (2026-11-16; 0.17.0): 0.17.0 also keeps a task as a document, a second feature after the cutoff
**Amended by:** [0101](0101-where-notion-ai-and-the-brain-each-write.md) (2026-11-16; 1.0.0): 1.0.0 holds the path without Notion AI, with minutes the agent writes, by explicit roadmap change
**Amended by:** [0102](0102-one-release-for-0-16-0-and-0-17-0.md) (2026-11-16): no 0.17.0: its two features ship in 0.16.0, the one release after the cutoff
**Amended by:** [0106](0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) (2026-11-18): the beta runs on 0.16.x patches; 0.17.0 (the path without Notion AI and the rename to Notion Brain Assistant) and 0.18.0 (Español) before 1.0.0, by explicit roadmap change; 1.0.0's release-candidate bar and a soft launch; the cutoff stands for anything else
**Amended by:** [0112](0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) (2026-11-22): 0.18.0 holds fourteen features from the LifeOS study and Español moves to 0.19.0, both before 1.0.0, by explicit roadmap change after the cutoff
**Amended by:** [0113](0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) (2026-11-23): 0.18.0 holds Factories and Domain homes, the fourteen features from the LifeOS study move to 0.19.0 and Español to 0.20.0, all before 1.0.0, by explicit roadmap change after the cutoff
**Amended by:** [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) (2026-11-27): 0.20.0 holds the access layer (an MCP server that reads under the eligibility rule and writes only as captures, context packs for Claude and ChatGPT, your own skills, the key layer made visible) and Español moves to 0.21.0, both before 1.0.0, by explicit roadmap change after the cutoff; MCP access leaves the post-1.0 list; companies, teams, hosting and a paid layer stay out
**Amended by:** [0115](0115-obsidian-as-a-reading-room-in-0-19-0.md) (2026-11-27; 0.19.0): 0.19.0 also makes Obsidian an optional reading room, before 1.0.0, by explicit roadmap change after the cutoff
**Amended by:** [0117](0117-a-factory-starter-for-repo-new-in-0-19-0.md) (2026-11-27; 0.19.0): 0.19.0 also holds a factory starter for `brain repo new`, by explicit roadmap change after the cutoff
**Amended by:** [0119](0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) (2026-11-30; 0.19.0): 0.19.0 holds five Notion changes from a beta tester's copy of the template, the author's views and 0118's test setup, by explicit roadmap change after the cutoff; the planned features move one version up, and 1.0.0 follows 0.22.0
**Amended by:** [0120](0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md) (2026-11-30; 0.19.0): 0.19.0 also holds "Needs a place", the Alert asking for an Area on six databases, a "no Area" signal and the author's Domain home layout.
**Amended by:** [0121](0121-the-area-brief-gets-the-brain-s-read-weekly-in-0-19-0.md) (2026-11-30; 0.19.0): 0.19.0 also gives each area's Brief the brain's weekly read, by explicit roadmap change after the cutoff
**Amended by:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) (2026-12-01; 0.20.0): by explicit roadmap change, the access layer joins 0.20.0, led by connected sources (email, chat, files and calendar pulled through each app's connector by a tag you set), with what the Agentic Ops study adds; Español moves to 0.21.0 and 1.0.0 follows it
**Amended by:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) (2026-12-10; 0.20.0 to 0.24.0): release order, an explicit roadmap change after the cutoff: 0.20.0 is re-cut as trusted runs with an access slice, 0.21.0 is the gateway, 0.22.0 sync in code, 0.23.0 the features moved out of 0.20.0, 0.24.0 Español, and 1.0.0 follows 0.24.0
**Amended by:** [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) (2026-12-10): the release order is 0142's; 0.20.0 to 0.22.0 are built one after the other with a short check each, 0.23.0 gets the one functional test, and the beta opens with 1.0.0-rc.1
**Amended by:** [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) (2026-12-10; 1.0.0): 1.0.0 is the beta; full production comes later, on the author's call; the roadmap is docs/roadmap.md
**Amended by:** [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) (2026-12-16; 0.25.0): one more release, 0.25.0, comes before 1.0.0

## Context

The user accepted the skills separation and Hermes plans, then prioritised reliable cross-agent memory/retrieval, daily knowledge payback and repeatable adoption. The user explicitly set a feature cutoff: after 0.14.0, focus on productisation, translation and the funnel to launch 1.0. Issues and dogfood may require fixes, but do not reopen the feature backlog implicitly.

## Decision

### Committed order

| Release | Scope | Completion evidence |
|---|---|---|
| 0.8.0 | Existing buttons, Domains, selected evidence and editable Review | Existing task acceptance; preserve current implementation scope |
| 0.9.0 | Shared skills source, standard/connected software and general workflows, setup/adoption, compatibility and update coordination ([0059](0059-shared-skills-and-connected-workflows.md)) | Three small adoption scenarios plus shared recovery/version tests and both-agent smoke checks |
| 0.10.0 | Reflection under 0052, subject to 0055 | Useful findings, rejected-finding dedup and manageable Review workload |
| 0.11.0 | Native Hermes operator/coordinator, Telegram, learning bridge and recoverable scheduling ([0060](0060-hermes-operator-and-learning.md)) | Three compact scenarios and an attended host trial |
| 0.12.0 | Cross-agent memory continuity and reliable cited retrieval | Useful context survives changing Claude Code/Codex/Hermes; current, scoped and cited answers on representative cases |
| 0.13.0 | Weekly digest/review and targeted correction propagation | Actionable weekly output and reviewable correction of affected restatements |
| 0.14.0 | Repeatable onboarding, diagnostics, import/seeding and minimal per-area tracking preferences | A fresh user reaches useful capture, review and cited retrieval without developer intervention |
| 1.0.0 | Productisation, translation, acquisition/onboarding funnel and public launch | Published guidance supports understanding the offer, installation, Notion connection, capture/review, cited retrieval and common-failure recovery |

- CC-65 to CC-67 and U-21 move to **0.10.0** with their identities and purpose intact. Original historical release wording remains historical. 0.8.0 implementation continues undisturbed.
- Version themes are commitments, not permission to implement all of them now. Each release's contracts/specs and detailed acceptance precede its implementation.
- Record future work as `todo`; only an explicitly started task becomes active. Claude Code remains implementation owner; Codex reviews. The user's explicit request to record this agreement permits this planning-only Codex authorship, following the CC-74 precedent; it requires independent review and no self-issued pass.

### Session-opening scope gate from 0.9.0 onward

- Begin **each human-led product development session** for 0.9.0 or later with a grilling session. Read the current decisions, release/task scope, prior accepted agreements and new issue/dogfood evidence first.
- Present the current scope, exclusions, prerequisites and intended result. Grill through the decisions relevant to that session, including changed assumptions and unresolved scope, until the user confirms shared understanding before implementation begins.
- Reuse recorded answers as the baseline; do not silently treat a roadmap heading as fresh agreement or repeat the entire product interview. This is a real scope checkpoint, not a ceremonial automatic approval.
- A new version goal, feature addition or launch-boundary change requires explicit agreement and an updated decision/roadmap before implementation. This gate governs product development, not scheduled operation of a deployed brain, whose unattended rules remain unchanged.

### 0.12.0: remember and retrieve

- Extend the capture/proposal/promotion loop to Claude Code and Codex, reusing Hermes's shared knowledge contract rather than creating a third memory store. Honour 0009's default-deny scopes and 0055's exclusions. Include session-end capture where supported; capability-specific fallbacks are explicit.
- Evaluate both retrieval candidates and final cited answers: current versus superseded facts, paraphrases, corrected facts, unknown answers, exclusions, permissions and cross-session continuity. Use representative synthetic cases and keep personal evidence private.
- Improve query reformulation/ranking when misses demonstrate need. The existing search evaluation supplies a baseline; a vector store, graph index or external retrieval database is not promised. Any index is rebuildable from canonical material.

### 0.13.0: knowledge payback

- Produce a concise weekly digest/review covering decisions, changed facts, open questions and useful next actions, with citations and freshness. Reuse Reports/module-off contracts; outputs do not become evidence.
- A targeted correction sweep identifies affected restatements and proposes changes. Preserve independent evidence and require review for existing knowledge; no blind global replacement.
- Measure usefulness and Review effort, not note count. Improve selection/filtering if the queue grows; do not solve it by weakening acceptance or increasing capture blindly.

### 0.14.0: repeatable adoption

- A guided flow probes existing installation/connections, asks only gaps, establishes identities and destinations, imports selected material and demonstrates first capture/review/query. Reuse 0.9 project adoption and 0.11 runtime setup.
- Diagnostics extend existing health/status mechanisms. Document recovery/reauthorisation and distinguish committed knowledge, attachments, pending Notion edits and runtime state; Git alone is not proof all of them are recoverable.
- Support minimal per-area tracking preferences within the stable schema. Rich domain-specific types, arbitrary persona systems and specialised professional workflows remain post-1.0.
- Validate with a fresh-user acceptance flow; use sanitised/synthetic evidence in the product repository. Complete applicable earlier acceptance runs rather than carrying unverified capability claims into launch.

### Feature cutoff and launch preparation

- **0.14.0 is the feature cutoff.** After it, focus on packaging, installation/upgrades, consistent templates/terminology/guidance, translation, positioning, demonstrations, the landing page and acquisition/onboarding funnel.
- Prefer 1.0 release candidates. An additional preparation version is permitted if useful, with an explicitly recorded scope limited to launch readiness; no preparation version is allocated automatically.
- Confirm launch audience, languages, channels, offer and publication details during launch planning. Recording this decision does not select a commercial model, publish a site or authorise outbound messages.
- Launch-blocking fixes, documentation corrections and bounded productisation are permitted. New product features require the user's explicit change to this decision; calling them polish or dogfood does not bypass the cutoff.
- New connected email/chat sources (the previously suggested 0.15 connector milestone is withdrawn), rich fact/relationship modelling, advanced retrieval infrastructure, broad sensitivity tiers, external worker execution/supervision, extra hosts/channels/agents, multi-user/hosting and other expansion remain post-1.0 without promised versions.

### Issues, dogfood and pulling work

- Continue normal issue/dogfood triage: reproduce/classify, then assign a released fix task or close with a reason. Fixes to committed behaviour may ship in the relevant milestone or a patch; urgent trust/data-loss/recovery defects take precedence.
- Keep the release themes and launch destination intact. A feature request stays post-1.0 unless explicitly reprioritised by the user. If a blocker changes an acceptance criterion or the agreed experience, resolve that in the opening grill and record the decision; do not quietly lower the bar.
- Pull needed recovery, integrity and visibility work into the release that depends on it. Do not defer essentials behind a separate future reliability release. Basic retention/removal/consent questions must be settled before a new integration depends on them; advanced privacy work is not silently added to this roadmap.
- Use small representative end-to-end scenarios and shared failure tests once. Before pulling the next milestone, review prior acceptance evidence and actual daily friction. Later release details can be refined in their opening grills within these agreed themes.

## Consequences

[build/TASKS.md](../build/TASKS.md) holds released task work and status; this decision holds scope and the cutoff. [The backlog](../docs/v2-ideas.md) distinguishes committed work from post-1.0 candidates. It is not permission to implement parked ideas. Historical decisions are amended by this record rather than rewritten as though the original order never existed.

## Evidence

- Accepted grilling for 0.9.0 and 0.11.0; explicit acceptance of 0.12, 0.13 and 0.14 followed by launch preparation and 1.0; explicit request to record the plan despite future issue/dogfood feedback; session-opening grilling instruction, 2026-10-31.
- [Vision](../docs/vision.md), [backlog](../docs/v2-ideas.md), [search evaluation](../reviews/07-hermes-and-search.md), [0008](0008-agent-memory-store.md), [0009](0009-memory-scope-levels.md), [0030](0030-capability-based-onboarding-profiles.md), [0052](0052-reflection.md).
