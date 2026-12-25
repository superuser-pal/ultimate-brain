# 0142 — 0.20.0 re-cut as trusted runs with an access slice; the gateway in 0.21.0, sync in code in 0.22.0, the moved features in 0.23.0, Español in 0.24.0

**Status:** Accepted
**Date:** 2026-12-10
**Release:** 0.20.0 (§1 to §6); 0.21.0 (§8); 0.22.0 (§9); 0.23.0 (§10); 0.24.0 (Español, §7)
**Amends:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §1 (the waves), §2 (Gmail only in 0.20.0), §3 (the secret scan blocks when it can't run), §4 and §6 (the server and your own skills ship in 0.21.0; context packs stay), §8 (knowledge upkeep ships in 0.23.0) and §11; [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §2 (Drive, Sheets and Slack wait for 0.21.0) and §6 (Español in 0.24.0, 1.0.0 after it); [0112](0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) (§7 to §9 and §11 to §13 ship in 0.23.0, their rules unchanged); [0115](0115-obsidian-as-a-reading-room-in-0-19-0.md) and [0117](0117-a-factory-starter-for-repo-new-in-0-19-0.md) (0.23.0); [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) (§1 to §9 in 0.23.0); [0139](0139-a-wrap-up-offered-once-and-a-word-budget-before-the-rules-block-is-split.md) §1 (0.23.0); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1 (the planned sets) and §6 (the release script reads the verdict); [0106](0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) §5 and [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §7 and §8 (release numbers only); [0061](0061-roadmap-and-launch-boundary.md) (release order: an explicit roadmap change after the cutoff)
**Keeps:** Markdown and Git canonical, Notion as the human interface, no unrestricted two-way sync; [0003](0003-proposal-review-flow.md) as amended; [0015](0015-notion-access-via-mcp.md) (the brain's program calls no app; §9 only asks a spike whether to amend it); [0016](0016-typescript-on-node.md); [0104](0104-product-design-principles.md); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) otherwise (one person's context system; no companies, teams or hosting before 2027-05-27); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) otherwise; [0132](0132-every-release-lowers-the-comment-baseline.md); [0134](0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md), [0135](0135-a-new-candidate-reruns-what-its-fixes-touch-and-what-failed.md), [0137](0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md), [0138](0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md), [0140](0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md) and [0141](0141-the-tag-is-checked-on-every-pull.md), every rule; every rule of each moved feature
**Amended by:** [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) (2026-12-10; 0.20.0 to 1.0.0): §2: Codex's unattended scenarios gate 0.23.0, not 0.20.0; §4.2: `release.mjs` reads the verdict from 0.23.0; §9: the spike starts beside 0.20.0, and both its outcomes are planned; §10: the learning loop has its rows and the release an order; each release but 0.23.0 gets a short check; [0146](0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) (2026-12-10; 0.22.0): §3.10: the design's decision, with the author's four answers; §12: automatic commits and a retry of a failed slot are decided
**Amended by:** [0150](0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) (2026-12-15; 0.21.0): §8: the scheduled pull of CC-461 leaves 0.21.0 for 0.23.0
**Amended by:** [0162](0162-the-rules-block-split-moves-to-0-23-0.md) (2026-12-16; 0.23.0): §8: CC-500, the rules block split, leaves 0.21.0 for 0.23.0
**Amended by:** [0165](0165-what-a-finished-task-taught-you-is-offered-at-catch-up.md) (2026-12-16; 0.23.0): §10: what a finished task taught you, offered at catch-up, joins 0.23.0
**Amended by:** [0167](0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md) (2026-12-16; 0.22.0): §9: 0.22.0 also repairs the databases you keep and tests a large Notion space, and the manifest holds views and page sections
**Amended by:** [0169](0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md) (2026-12-17; 0.22.0): §12: the program holds a Notion token, yours, in the secure store, and reads Notion and writes its properties
**Amended by:** [0168](0168-where-the-product-s-skills-live.md) (2026-12-17; 0.22.0): §9: the brain's skills move into this repository (CC-642, 0.23.0) and the fork gets the standalone copy at each product release
**Amended by:** [0170](0170-narrow-0-23-0-and-move-four-features-to-1-next.md) (2026-12-18): §6 and §10: 0170 sets the smaller 0.23.0 scope and the post-beta 1.next backlog.
**Amended by:** [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md) (2026-12-24; 0.23.0): §4.2: the verdict `release.mjs` reads covers the sessions of the `core` list, not every scenario in both agents

## Context

On 2026-12-10 the author had the product read against fifteen capabilities a context system needs (five on the machine, five for the tools it feeds, five for what moves between them), at commit `ed439cb2`, without changing it. A second agent then challenged the report, and the report was corrected where the challenge held. The reports are kept outside this repository; what this decision rests on is in Evidence.

The reading's main finding: most of what makes a scheduled run safe is an instruction in a skill, and the program checks little of it. Examples, each seen on a synthetic brain or read in the code:

- `brain run-due` took a run's success line as its outcome before it looked at the agent's exit code.
- The check of what a job may write read a failed `git status` as "nothing changed", and missed a file that was already edited before the run and was put back during it.
- `UB_RUN_JOB=catch-up brain switch on slack` succeeded: a scheduled run could switch a source on.
- `brain sync render --changed` ran with no plan and no pull behind it, so its payloads could be published over an edit in Notion nobody had read.
- A catch-up's counts (`inputs`, `failed`, `left`, `skipped`) are typed by the agent, and vary between two runs on the same input (CC-420 is one case).
- A proposal's approval is the caller's word (`decided_by`), and an edit to a reviewed note that went through no proposal is seen by nothing.
- The brain is resolved from `--brain`, then `BRAIN_DIR`, then the user's config, never from the folder you are in: a writing command run inside one brain changed another.

At the same time 0.20.0 had grown to the fourteen features, Obsidian, the factory starter, the whole access layer, where things go, tasks for the brain and nine more decisions' rules, with half its rows not started, while `main` held finished work no release had shipped. The skills had 33 releases in 33 days, most of them changing how unattended runs behave.

The author answered four questions that day, each asked with examples:

1. **Are organisations a near-term customer?** No. 0116 stands.
2. **Enforcement only, or with a thin access slice?** Both: "we don't have beta users right now. let's proceed with both." A context pack and one attended tagged capture; the MCP server in the release after.
3. **The order after 0.20.0:** the gateway in 0.21.0, sync in code in 0.22.0, the features moved out of 0.20.0 in 0.23.0, Español in 0.24.0, then 1.0.0.
4. **Which apps in 0.20.0's capture:** Gmail only. **The two changes to shipped behaviour:** both in 0.20.0. **Which moved features stay in 0.20.0:** none.

## Decision

### 1. What 0.20.0 is

0.20.0 ships what `main` already holds, makes a scheduled run safe to leave alone, and lets you use your brain's key context in Claude and ChatGPT and bring a labelled email in without pasting it. A run's outcome is read correctly; every input it read is accounted for; a plan is applied once; nothing is published that was not pulled; no setting that governs the brain changes without a person; and `brain status` says whether the brain is backed up.

### 2. What 0.20.0 keeps

- Every row already `done`, and CC-490 and CC-502, which were in review on this date. This decision changes neither.
- The follow-ups that make runs trustworthy: CC-420, CC-421, CC-422, CC-449, CC-485 to CC-489, CC-491, CC-492, CC-494, CC-499, and the comment sweep CC-466 (0132).
- CC-487 is the gate for releasing unattended running: 0.20.0 is released only when Codex passes its unattended scenarios, with no exception.
- CC-452, connected sources' CLI, built once as CC-451 contracts it, with 0134's registry of the databases you keep and 0140 §3's readers. §5 narrows what it tests.
- CC-381 and CC-382, the skills and the guides, for what 0.20.0 holds and nothing else.
- The quote, number and date check of 0138 §2 and 0140 §2, taken out of CC-378 and CC-380 into its own row.
- `spec/cli.md` split into one file per command (the author's yes of 2026-12-10), before any contract that edits it.

### 3. Trust rules move from instruction into the program

Each is a contract first, then code. The designs below bind the contracts.

1. **Scheduler faults.** The agent's exit code is read before its success line; a Git inspection that fails makes the write check fail; a file edited before the run and changed during it is reported.
2. **The wrong-brain guard.** A writing command run from inside a brain other than the resolved one stops and names both. `--brain` and `BRAIN_DIR` still choose, and a linked folder works as today.
3. **Pull before publication.** The snapshot records which databases it was to read and that each read finished. Publishing needs a validated snapshot of the same run; a preview and a re-render of pending relations stay free; a first publication is handled by name.
4. **A plan applied once.** A plan is bound to its brain, snapshot, baseline and options and records an outcome per item. A fully applied plan is refused; a partly applied one resumes what is left. A held item is an argument, never an edit of the plan file.
5. **What an unattended run may not change.** One rule for the commands that change settings, switches, secrets' allowances or the schedule while a job runs: they refuse. The exceptions are named (the mechanical clean-up, a Factory's publication fields). The job is known from the environment, so this stops a mistake by a cooperating agent and is no security boundary; the contract says so.
6. **The run ledger.** The program, not the agent, lists a run's inputs from the validated snapshot (rows marked Ready, checked files, pulled items) and gives each an id. Each input closes against an effect the program can see (a note written, a duplicate that exists, a blocker that applies) or is deferred with a reason. A run that could not list its inputs is incomplete, with zero inputs too. A run that crashed resumes. The counts in the log come from the ledger; CC-420's count is one of them. The ledger replaces no acceptance test of CC-421, CC-487, CC-488 or CC-492, and the skills keep going back for an input they missed.
7. **An edit nobody agreed.** `brain lint` and the weekly row name, once, a change to a note with `lifecycle: reviewed` that matches no proposal: the note and the field, never the text. You can mark a change as yours. History before the feature is the baseline.
8. **A record of each decision,** bound to the proposal's fingerprint and the time, kept small. It records what the caller said. It is not proof a person answered: that would need a confirmation channel the product doesn't have, and this decision doesn't add one.
9. **Backup signals** in `brain status`, each its own line: notes not committed, commits ahead of the last known upstream, a push seen to fail; "no upstream" stays a different message. The program still commits nothing by itself.
10. **Staged publication for unattended runs** is designed, not built: prepare locally, record the destination and the intended write before sending, read the destination to settle an uncertain result, retry only then. The design ends in a decision; its build is planned with 0.22.0 (§9). A temporary Git branch was considered and rejected: it can't undo a Notion write or a moved file.

### 4. Two changes to shipped behaviour

1. **The secret scan blocks when it can't run.** Today the brain's hook warns and lets the commit through (0123 §3). From 0.20.0 it stops the commit and says how to fix it or pass once by name. The contract covers an app that commits without `brain` on PATH, and a hook the user changed.
2. **`release.mjs` reads the end-to-end verdict.** It stops unless the candidate's package has a passing verdict under 0135's rules: the package's digest, every scenario covered, both agents, and only the carried results 0135 allows. 0083's reviewed reading stays possible, and is named in the release commit.

### 5. The access slice

1. **Context packs.** One Markdown file per destination from the key layer, and a short form of at most 1,500 characters, uploaded by hand (0123 §4, 0125's Q6). The scan lets names pass and blocks keys, emails, paths and Notion ids; an excluded note stays out (the author's answer of 2026-12-10, which narrows 0123 §4 for packs and, in 0.21.0, for the server's answers). What a destination can't carry is refused and listed. The pack's contract says what the key layer holds as far as a pack needs it. It is built on the answer module of CC-502. No server.
2. **One attended capture: Gmail.** In a session, "pull my tagged mail" brings in mail that carries your label, each as a capture that still goes through Select and Agree, with the tag checked on every pull (0141). The CLI is built for every kind CC-451 contracts; 0.20.0's skill text, guides and end-to-end scenarios cover Gmail. The `gmail` switch is off by default, and §3.5 keeps a job from turning it on.
3. **Readers with reading tools only** (0140 §3) pass in both agents before the Gmail scenarios are switched on. Each pulled mail is an input in the ledger (§3.6), so the capture's scenarios come after it.

### 6. What leaves 0.20.0

Every rule of each row is unchanged; only its release moves.

| Leaves | Rows | To |
|---|---|---|
| The local MCP server, the registry, the key layer shown, the desktop extension | CC-453, CC-454, less the packs | 0.21.0 |
| Your own skills kept through upgrades | CC-455, CC-456 | 0.21.0 |
| Drive, Sheets and Slack as sources: skill text, guides, scenarios | a new row; the CLI is CC-452's | 0.21.0 |
| No code comments in `scripts/` and `bin/` | CC-467 | 0.21.0 |
| Notion's new Markdown form | CC-404 | 0.22.0 |
| No code comments in `eval/` | CC-468 | 0.22.0 |
| Stale reports, person and organisation reports, "Think it through", the weekly row's new lines, knowledge upkeep and "Audit my knowledge" | CC-378, CC-380, less the quote check | 0.23.0 |
| Obsidian as a reading room | CC-406 to CC-408, U-49 | 0.23.0 |
| The factory starter | CC-415 to CC-417, U-50 | 0.23.0 |
| Where things go, tasks for the brain, and where things go in a connected folder or a Factory | CC-473, CC-474; CC-475, from 0.21.0, since it builds on CC-473 | 0.23.0 |
| The wrap-up offered once | CC-498 | 0.23.0 |

A scenario or test of a kept row that needs a moved row moves with that row: in CC-452, the database found by the weekly check (with CC-380) and the routing-table test (with CC-473).

### 7. The order to 1.0.0

0.20.0, trusted runs with an access slice. 0.21.0, the gateway. 0.22.0, sync in code and one manifest of the Notion space. 0.23.0, the features this decision moved, and the learning loop. 0.24.0, Español, every rule of 0106 §5 unchanged, translating the texts of 0.18.0 to 0.23.0. Then 1.0.0, whose bar (0106 §6) is unchanged. 0118 §1's planned sets are 0.20.0, 0.21.0, 0.22.0, 0.23.0, 0.24.0 and 1.0.0. Each release opens with its scope review (0061), which may move a row again by its own decision.

### 8. 0.21.0, the gateway

One governed way for an app to read the brain and add to it. It holds CC-453 and CC-454 (the local server for Claude Desktop, with its rule inside the server: every read under the eligibility rule, every write a capture, the switch, an interrupted write and the version checked on every call), CC-455 and CC-456, Drive, Sheets and Slack on CC-452's CLI, one `reach` field that keeps a note off every surface or names where it may go, the checks of the permission settings the template gives each agent, the tests on macOS in CI, and what 0125 and 0139 put there: CC-461, CC-462 and CC-500.

### 9. 0.22.0, sync in code

It opens with a spike, by agents, on the test space: a small program reads every configured database and writes properties from a render plan with the person's own token, measured against today's path through the agent for completeness, duplicates, time and cost. The spike ends in a decision to amend 0015 or to keep it. Until then 0015 stands, and nothing in the CLI calls Notion. The release also holds one machine-readable manifest of the Notion space, from which the tables that are kept in step by hand today are generated; the incremental pull (CC-268) and page bodies read as Markdown (CC-270, CC-404); orphans reported once as a question; the instruction files a run reads, measured, with a baseline that only goes down; the Review and Questions transition code removed (CC-347); and a decision on where product skills live. An adapter in code, publication as one state machine and the build of §3.10's design are planned by 0.22.0's scope review, after the spike's decision, and not before.

### 10. 0.23.0, the moved features and the learning loop

The rows of §6's last five lines, with their own fork release and guides. Its scope review also places what the reading proposed for learning: a usage signal and an expiry for a memory, fact values compared across notes, and an evaluation history kept between releases. None of those is a row yet.

### 11. Not clashing with work in flight

A row that is `done`, `in progress` or `review` on this date is not edited. Every row keeps its id. A moved row moves with its whole text into its release's section and gains a Moved line. New rows take new ids. The plan gives an order in waves and a cut line: if 0.20.0 must shrink, the Gmail scenarios go first (to 0.21.0), then §3.7 and §3.8; §3.1 to §3.6 and §4 stay.

### 12. Not decided here

Whether the program ever holds a Notion token (§9's spike decides). Proof that a person answered (§3.8). Automatic commits and a retry of a failed slot (after §3.10's design). Anything for teams, hosting or a second interface (0116).

## Consequences

- 0.20.0 becomes smaller in features and larger in checks. A user sees fewer new things in it than 0123 promised, and scheduled runs that say exactly what they did and left.
- "Think it through", person reports, Obsidian, the factory starter, where things go and tasks for the brain reach users three releases later than planned.
- Claude Desktop reads the brain one release later; a pack uploaded by hand comes first, and shows whether reading the brain from an app is worth a server.
- Five releases stand before 1.0.0 where three stood. 1.0.0's date moves with them.
- A commit is stopped where it was warned before (§4.1). The guide says how to fix it.
- The skills should change less often once the rules they carry are checked by the program; the count of skills releases per month is the measure.
- 0015 is questioned for the first time, by a measurement, and may stand.

## Evidence

- The author's answers of 2026-12-10, quoted in Context.
- Read or run at `ed439cb2` on synthetic brains: the success line read before the exit code (`src/lib/agent-start.ts`, `readOutcome`); a failed status read as no change and the missed restore (`src/lib/write-list.ts`, `dirtyPaths`, `changedSince`); `UB_RUN_JOB=catch-up brain switch on slack` exits 0; `brain sync render --changed` runs with no plan; the brain's resolution order never reads the current folder; `decided_by` is the only record of an approval; `scripts/release.mjs` reads no end-to-end result.
- What the program already checks, and keeps: an incomplete read (`INCOMPLETE_READ`), a truncated relation (`RELATION_TRUNCATED`), the read-back after `record`.
- Counted on that date: 40 end-to-end scenarios with a coded verdict; 33 skills releases in 33 days; 0.19.0 plus 157 commits on `main` not released.
- The challenge's corrections that shaped §3: a ledger the agent fills lets an omitted input close cleanly (so §3.6 lists inputs from the snapshot); a plan consumed on entry strands a partial apply (§3.4); a temporary branch can't undo Notion (§3.10); the job marker is no security boundary (§3.5); the reviewed field is `lifecycle`, and a commit trailer proves nothing (§3.7, §3.8).
- The architecture read of the same date, for CC-453 and CC-455 (the scan refused 14 of 15 fixture notes for names; `replaces` can't work with the skills pin as built), and the author's four answers to it, which this decision carries in §5.1 and leaves for CC-453's contract otherwise.
- Not checked: the size of the work. The challenge estimated about 18 contract changes and 32 code areas for §3 and §4, before the slice; nobody has measured it.
