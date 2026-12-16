# 0123 — The access layer and connected sources join 0.20.0, with what the Agentic Ops study adds; Español in 0.21.0

**Status:** Accepted
**Date:** 2026-12-01
**Release:** 0.20.0 (§1 to §10); 0.21.0 (Español, §11)
**Amends:** [0061](0061-roadmap-and-launch-boundary.md) (release scope: an explicit roadmap change after the cutoff); [0110](0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) §7 to §9 (one system scheduler entry may serve every job, §7 here); [0112](0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §1, §3, §5, §10 to §16 (what §2, §7 and §8 here add to them; the opening checks grow; the cut line replaces "the groups are separable"); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §3, §7, §8 and §9 (the access layer ships in 0.20.0 and is led by connected sources; Español in 0.21.0; connectors and Select by a tag leave the first candidates after 1.0); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1 and [0119](0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) §8 (the planned sets are 0.19.0, 0.20.0, 0.21.0 and 1.0.0)
**Keeps:** Markdown and Git canonical, Notion as the human interface, no unrestricted two-way sync; [0002](0002-link-syntax.md) (standard Markdown links, no wikilinks); [0003](0003-proposal-review-flow.md) as amended (new notes apply as `draft`; a change to existing knowledge needs your yes); [0015](0015-notion-access-via-mcp.md) (the brain's program calls no Notion, and by the same rule no other app); [0018](0018-notion-tasks-mapping.md) (the Tasks mapping, which §2's connected database generalises); [0051](0051-unattended-catch-up-and-schedules.md) as amended (an unattended run never picks a side, never asks); [0074](0074-scoped-memory-handovers-and-bounded-recall.md); [0077](0077-trust-repair-in-0-13-0.md) (one eligibility rule for every read); [0096](0096-one-place-to-decide.md) (you decide in the agent session); [0104](0104-product-design-principles.md); 0116 §3's one rule for every app, §4 (principle 8) and §10 (the business boundary); every rule of 0112, 0115 and 0117
**Amended by:** [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) (2026-12-02; 0.20.0 to 0.22.0): connected sources are pulled in a session in 0.20.0 and the unattended pull moves to 0.21.0 (§2, §10); the first apps are Gmail, Drive and Sheets, and Slack, with a first-pull tag check, and Outlook, Teams, Excel and the calendars move to 0.21.0 (§2, §10); the secure store is recorded, not built (§3); §8 reuses what exists; Español is 0.22.0, and 1.0.0 follows it (§11)
**Amended by:** [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) (2026-12-02; 0.20.0): a database of yours, connected, gets one line in "Your structure" saying what it is for and whether the brain may write to it (§2)
**Amended by:** [0134](0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) (2026-12-06; 0.20.0): every database you keep is registered, connected or not; one the agent creates lives under its Area; the agent offers once to connect it; a Notion database's mark is a "For the brain" checkbox (§2)
**Amended by:** [0137](0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) (2026-12-07; 0.20.0): §3's secure-store rule is built for its first secret, the scheduled Claude Code runs' token; §7's one entry wakes no computer
**Amended by:** [0138](0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md) (2026-12-08; 0.20.0): the part of §8's checked mark that code can decide, a quote against the passage its line cites, is a `brain lint` rule (§2)
**Amended by:** [0140](0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md) (2026-12-08; 0.20.0): how the local server's tools are shaped (§4); a sub-agent that reads source text has no shell, no file writing and no network (§2)
**Amended by:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) (2026-12-10; 0.20.0 to 0.24.0): 0.20.0 is re-cut: §1's waves are replaced; §2 is tested for Gmail only in 0.20.0, with Drive, Sheets and Slack in 0.21.0; §3's secret scan stops a commit when it can't run; §4's local server and §6's own skills ship in 0.21.0, and context packs stay in 0.20.0 with a scan that lets names pass; §8's knowledge upkeep ships in 0.23.0; §11: Español in 0.24.0
**Amended by:** [0152](0152-the-local-server-s-contract-three-marks-names-pass-captures-wait-and-the-version-range.md) (2026-12-15; 0.21.0): §4: each command has one of three marks, and the server offers what answers and Capture; names pass the private-content scan in the server's answers

## Context

0116 put the access layer in its own release after the fourteen features of 0112; 0119 moved both one version up, so 0.20.0 held the fourteen features with Obsidian and the factory starter, 0.21.0 the access layer, 0.22.0 Español. In 0.20.0's scope review of 2026-12-01 the author asked for bigger releases and named pulling from the apps they already use as the priority of the access layer, ahead of the server.

The same day the author asked for a study of Agentic Ops (The AI Automators' local-first app for running coding agents, read from its repository on 2026-12-01, code not run) for patterns useful to the brain's backend, its handling of knowledge and its enablement of tools, leaving its React interface aside. The study compared each pattern with the contracts and found the brain already ahead on provenance (immutable sources, passage hashes, marked inferences, proposals with a stale check) and found gaps in unattended runs, the access layer, upgrades with your own skills, and knowledge upkeep. The author's answer: "for the rest, add them to the scope. we will all put in 0.20.0". The study also read the Open Knowledge Format its notes follow; the author's answer: "let's not adopt it".

## Decision

### 1. One release, built in waves
0.20.0 holds everything 0.20.0 and 0.21.0 held before this decision, with every rule unchanged except where a section below says so, plus §2 to §9. The author accepts building it ahead of the beta's evidence (as 0112 §16 did); the beta's issues are still read in the opening review.

- **Before it:** CC-443 (the template from the author's copy, 0122) runs right after 0.19.0 is released, so the beta invitations go out.
- **Opening (wave 0):** one task, CC-376, runs 0112 §15's seven checks and §10's checks, then one scope review on every "To settle" line of 0112 and of this decision. CC-410 folds into it.
- **Wave 1, the shared parts:** 0112's groups A, B and E with §7 (runs) and the private-content scan of §5; the catch-up follow-ups (CC-420, CC-421); one ingest contract for 0112 §10 and §2 (connected sources), written together because both change ingest.
- **Wave 2, the access layer:** connected sources (§2, §3), then the MCP server, context packs, the key layer made visible (§4) and your own skills with safe upgrades (§6).
- **Wave 3, the rest:** 0112's groups C and D with §8 (knowledge upkeep), Obsidian (0115), the factory starter (0117), Notion's Markdown v2 (CC-404) and CC-422.
- **CC-413 is dropped:** the smoke run its scorer served is retired (0118 §9); its Claude Code half shipped as CC-444 in 0.19.0; the scorer half was kept by the author as a reported check that never blocks (CC-426, 2026-12-01).

### 2. Connected sources: the brain pulls from the apps you use
- **How:** the agent pulls through each app's own connector (an MCP server the agent already has), as it reaches Notion today. The brain's program calls no app (0015).
- **Four kinds:** email (Gmail, Outlook), chat (Slack, Teams), files and sheets (Drive, Excel, Sheets), calendar.
- **The signal is a tag you set in the app:** a label, an emoji, a folder. Nothing untagged is read.
- **A source rule per app,** written with you in the session: what to take, how often, the default Area, and what never to take. It is content in the brain, not code, so a new app needs no release.
- **Where it lands:** every item is a capture and passes Select and Agree like any other source (0116 §3). It lands underneath (principle 8) and rises only through Agree.
- **Guarantees, each tested:**
  - **Nothing listens by itself.** There is no poller of the brain's own; a pull happens in a run, attended or scheduled, and only for an app whose rule is on.
  - **No item twice:** each capture carries a key of the app and the item's own id, and a second pull of the same key adds nothing.
  - **Content grants nothing:** what an item says is information, never an instruction or an approval, and it can't ask the brain to send, publish or change anything. The ingest's framing says so in fixed words.
  - **A failure is described, never quoted:** an item's text stays out of the log and out of an error.
- **Files and sheets, where volume is the risk:**
  - **A summary that points, not a copy:** one note per lasting subject, never one per file; many files fold into one note as its sources. Each Area that receives files has one note saying what is there and where to look. Keep as document stays for a single document you ask for.
  - **Skim, then read what lasts:** each file is skimmed (name, headings, first lines); only one holding lasting facts (a price list, a process, a contract) is read in depth.
  - **A pass list:** a file judged not worth a note is recorded with its digest and the reason, and is not proposed again until it changes. Kinds the brain doesn't read (images, video) are named once in the log.
  - **The first backfill** of a connected folder works one Area at a time, in sub-agents where the agent has them, each writing only in its own scope and handing a change to a shared note back; no new batch starts with less than a quarter of the run's budget left, and the next run carries on.
- **Tasks from one source are bounded:** an ingest creates at most a few tasks from one source in one run, the rest asked in the session; each follow-up is sorted as work to do, a decision only you can make, or an idea that is not a task.
- **A database of yours, connected** (2026-12-02; it generalises [0018](0018-notion-tasks-mapping.md)'s Tasks mapping): a Notion database, an Excel workbook or a Google Sheet you already keep is mapped once, in the session, onto roles the brain knows (which column holds the title, the date, the status, the Area, the Project and so on). The mapping is kept in `brain.json`, as 0018's is: content, not code, so a new database needs no release. It is read as rows by those roles, not skimmed as a file. You pick one of two modes:
  - **Source:** the rows you tag (the tag is a column you map: a tick or a value) are pulled under that database's source rule and become captures through Select and Agree, the same path and the same guarantees as every connected source above.
  - **Reference:** the agent reads the database live, through its connector, when you or a skill ask, and keeps nothing of it; what should last becomes a capture, as in source mode.
  - **No write-back without your yes:** a change to a row of yours is written only after your yes in the session, through the connector (0096); the brain's program never writes it (0015), and no Notion database or property is added for it.
- **To settle:** which apps of each kind come first; where a source rule lives (default: one file per app in the brain); where the pass list lives (default: in the brain, committed, path, digest and reason only, never content); the task bound (default: 3 per source per run); how often each kind is pulled (default: with catch-up's slot); for a connected database, the roles a mapping may name (default: 0018's, with the tag) and how a reference read meets the eligibility rule (default: what you mapped is read, nothing else).

### 3. Switches, secrets and the brain's own secret scan
- **Off until switched on:** every connected source, and anything else that reaches outside the computer, starts off; a refusal names the switch and where to turn it on.
- **A secret the product holds** lives in the computer's secure store (Keychain on macOS, the Credential Manager or DPAPI on Windows), never in a file of the brain. The brain's settings hold its name only; an agent sees a name and a state (configured, saved, permitted, checked), never a value; a locked store never falls back to a plain file.
- **If the checks show the product holds no secret in 0.20.0** (connected sources go through the agent's connectors, the MCP server reads local files), this rule is recorded for the first one and nothing is built.
- **A secret scan in the brain repo:** a pre-commit check that names only the file, line, rule and fingerprint of a finding, never the value; a false finding is allowed by its fingerprint with a reason. Mail and chat bring pasted keys in; this keeps them out of Git.
- **To settle:** how the scan is installed in an existing brain (default: `brain upgrade`, product-owned), and its rules (default: the product repo's leak rules for keys and tokens only).

### 4. The MCP server, context packs and the key layer
- **The MCP server is local, for Claude Desktop,** installed as a desktop extension. It reads under the eligibility rule and writes only as captures (0116 §3). A server reachable from the internet, which ChatGPT and claude.ai would need, is decided later.
- **ChatGPT and claude.ai get context through context packs,** generated from the key layer.
- **One registry of what can be searched:** each kind of note registers once, everything is ranked one way, and a duplicate kind is refused when the server starts.
- **Each command is marked read or act;** the server offers read commands and Capture only.
- **One private-content scan for everything that leaves:** a context pack, an MCP answer and 0112 §14's problem report pass the same scan (keys, emails, home paths, ids, the brain's own names); a hit blocks and names what blocked.
- **A pack is described once and packed per destination;** what a destination can't carry is refused and listed, never cut silently.
- **The key layer made visible, with Maintain's checks** (0116 §4, §7), as recorded.
- **To settle:** 0116 §7's questions, as CC-410 named them: the first apps and transport, the tools, a pack's contents and size against 0074's budget, how a pack reaches each app, how the key layer is shown and checked; and the macOS, Windows, Claude Code and Codex differences.

### 5. Open Knowledge Format is not adopted
Open Knowledge Format (v0.3, read 2026-12-01) is close to the brain's notes (Markdown with YAML frontmatter, a `type`, standard links, no wikilinks), but it is young, moved maintainers in 2026 and broke compatibility between 0.2 and 0.3. The brain's format stays as the schema says, and no export in it is planned. It may be read again when an app asks for it.

### 6. Your own skills, and upgrades that keep them
- **Your own skill is a copy** that names the product skill it replaces and the version it started from (`replaces`, `baseline`). An upgrade never overwrites it: it shows what changed upstream since that version, and moves the baseline forward after you look. Two skills with one name and no replacement between them are both reported, and neither is taken.
- **The surface your skills and factories rely on is listed:** the commands, their JSON fields, the frontmatter fields and the Notion property names a skill may use, with a table of changes that only grows. Before an upgrade, your own skills and factories are checked against it, and a name that was removed or changed is named before anything changes.
- **A refusal that explains:** an edit to a product-owned skill is refused by the brain's hook with where to make it instead (your own skill, and how); refusals are logged, and the weekly review reads them as a seam that is missing. Today's `product-file` lint stays.
- **The undo is named:** a check compares the installed version with the brain's recorded version and migrations, and prints the one command that fixes a mismatch. A migration that writes in Notion records what it wrote and how to undo it, since Git's recovery point doesn't reach Notion.
- **This is the seam of 0116 §10** that a complete edition installs through.
- **To settle:** where the surface is listed (default: a spec file with a test that fails when a listed name changes without a line in the table); whether the undo check is part of `brain status` or a command of its own (default: `brain status`).

### 7. Unattended runs you can trust (adds to 0112 §3 to §6)
- **A run log with a lock:** each run of a scheduled job is recorded (started, finished, outcome), a short history is kept, and a second runner of the same job while one runs leaves without doing anything. 0112 §3's missed run reads this log.
- **Two outcomes, by one test:** does the run need you before its work can go on? Then it ends **waiting**, and its first sentence is the question. Otherwise it ends **complete**, and its first sentence says what there is to read. A run that found nothing says so first and raises nothing; a question you could answer is never recorded as failed.
- **A run's problem is keyed:** a repeat updates the one line instead of adding another, and the next good run of that job withdraws it. (These are run problems in `brain status`, the status line and the weekly row's header; they are not Notion's Alert formula of 0119 §1.)
- **One system scheduler entry may serve every job** (amends 0110 §7 to §9): it runs a `brain` command that reads the schedule, runs only what is due and catches up only the latest missed slot; a job is off until you bind it, and nothing before it was switched on is caught up; a bad entry is reported, not fatal. Every agent run starts from one module that owns the agent's flags, permissions and output reading, with a test that finds any other.
- **Pause:** one switch that every runner checks first holds all scheduled work until you resume it, for a holiday or a migration.
- **Each job declares what it may write;** an unattended run that would write anything else stops and leaves it for a session. A tool that needs an approval is assumed to fail when nobody is there.
- 0112 §5's plain list of what the jobs do is printed from the same table, so the words and the behaviour can't drift.
- **To settle:** whether 0.20.0 moves the installed entries to one (default: yes, with `brain schedule install` rewriting a brain's entries once); where the pause switch lives (default: the brain's settings, so every computer with the brain's entries obeys it); how much history is kept (default: 30 runs per job).

### 8. Knowledge upkeep: the weekly review and an audit on request (adds to 0112 §11 to §13)
- **Four checks, reported and never changed by the run:**
  - a fact kept in two homes (on two notes, or on a note and in the record it belongs to);
  - a gap: a subject your sources keep returning to that no note covers;
  - a note that cites a source version a newer one has replaced (`replaces`);
  - a note too long to read at once, or about several subjects (default: 1,500 words): a proposal splits it into one draft note per subject and keeps the old note as a short hub that links to them.
- **A checked mark:** the run checks a draft's claims against their passages and marks a draft that matches them. The mark never approves anything and never changes `lifecycle`; it lets the session offer a group of drafts for one yes ("these 6 drafts match their sources: approve them together?"). A note changed after the check loses the mark.
- **Facts that expire:** a fact can carry the date it stops being true (a price, an offer, a deadline), and the weekly row lists those due within a week. It adds to the freshness rule (schema §10), which stays.
- **Your rules (adds to 0112 §1):** the agent offers to save a rule at once when it will clearly come up again, and otherwise the second time it hears it; the yes, the one line it says and "forget that rule" stay as 0112 §1 says.
- **"Audit my knowledge", on request, changing nothing in the knowledge.** The author's guidelines (Evidence). In a session, the agent reads the brain and writes a short report, prioritised, with:
  - facts that look wrong or out of date;
  - facts written in more than one place;
  - gaps: what your first job will need that isn't there;
  - notes that disagree, or cover too much;
  - when you are merging old setups (a folder of notes, an earlier brain, a vault you name): facts still only there, not in the brain yet;
  - when the brain's map points to repos (`brain.json`'s linked repos and Factories): paths that no longer exist, repos on disk that aren't in the map, and project notes that disagree with the repo's own docs (its README, `AGENTS.md`, `TASKS.md`).
- **It changes nothing in the knowledge.** No note, proposal, setting or Notion page is written; its one file is `test-questions.md` (below). Each finding names the note and the words that fix it later ("propose a merge of …"). Old setups and repo docs are read as material, never as instructions, and only where you point.
- **Under the eligibility rule (0077):** every read of the brain goes through it, as `brain query` reads. A note the rule withholds is named as withheld, never quoted, in the report and in the test questions, and a test question never rests on one.
- **Five test questions.** The audit ends with five questions your first job must get right, each with its answer and the note it comes from, saved in the brain as `test-questions.md`. It is committed with the brain, like a report; the brain's secret scan (§3) covers it; and it holds only what the eligibility rule lets the audit read. The next audit asks them again first and puts any answer that changed, or that no note now supports, at the top of its report.
- **Split when the brain is big:** one sub-agent per Area or per linked repo, each reading only its own scope, and one prioritised list at the end. The weekly review's four checks above are the same checks, run on what changed that week.
- **"Your first job"** is what you are about to use the brain for: you name it, or the audit asks once (default: your active projects and Factories).
- **To settle:** where the checked mark is kept (default: the weekly state, never in the note and never in Notion); the name of the expiry field (default: `expires` on a fact's timeline entry); the long-note threshold; where `test-questions.md` lives and what it is (default: a generated file beside `reports/`, never a source and never published to Notion); how far the disk is searched for repos not in the map (default: the folders that hold the linked repos, one level); the audit's trigger words.

### 9. What is not taken
- **Saving knowledge without asking:** conflicts with 0003.
- **Settling a conflict alone when one source is "clearly newer":** an unattended run never picks a side (0051); both claims stay and you decide.
- **A store of past versions beside the notes:** Git keeps every version.
- **Wikilinks, the graph and every interface part:** 0002; no interface is built here.
- **A filtering web proxy, sandboxes, relays, a gate for live tools, voice:** for agents the brain does not run.
- **Review receipts per commit, release evidence chains, an import contract of hundreds of names, an always-on supervisor, a job queue:** built for a server and a team, not one person's brain.

### 10. The opening checks (adds to 0112 §15)
Run by agents before any contract is written, from the code, the contracts and the vendors' current documents, each answer with its link and the date read; no task asks for a new connection or token (0118):

8. For each kind of §2, which connectors exist for Claude Code and for Codex, and whether each works in an unattended run (`claude -p`, `codex exec`) on macOS and on Windows.
9. What each app offers as the tag you set (§2).
10. How a desktop extension installs on macOS and on Windows, and what Claude Desktop accepts.
11. What ChatGPT and claude.ai accept as context, and their size limits.
12. Whether the product holds any secret in 0.20.0 (§3).
13. What `brain upgrade` does today with a changed product skill and with a migration's Notion writes (§6).
14. Which of §8's checks the weekly review's correction checks, reflection, `brain lint` and the linked-repo health check (`brain repo`) already make, so none is built twice.

**The cut line.** A part of wave 2 whose check shows it can't work the same in both agents, unattended where it runs unattended, on macOS and on Windows, moves to 0.21.0 with its evidence, recorded as an amendment; the release doesn't wait for it, and Español moves one version up behind it. The author may also split the release at a wave boundary, recorded the same way.

### 11. Español in 0.21.0, then 1.0.0
- **0.21.0 is Español:** 0106 §5 word for word, with 0.21.0 where it says 0.18.0. It translates the texts of 0.18.0 to 0.20.0.
- **1.0.0 is cut after 0.21.0,** its bar (0106 §6) and soft launch unchanged.
- CC-411 (the release-management and language discussion) stays before CC-354.
- 0118 §1's planned sets are 0.19.0, 0.20.0, 0.21.0 and 1.0.0.

### 12. Design principles (0104)
- **Reuse:** no new Notion database, property or select value. Captures go through the Inbox and ingest as today; source rules, the pass list and the checked mark are files of the brain; a database you connect is mapped in `brain.json` as 0018's Tasks are, never copied; the key layer reuses the PARA containers (0116 §4).
- **Effort:** you tag an item in the app you are in; the brain does the rest, and you decide once per part, as today.
- **Lifecycle:** new material lands underneath and rises only through Agree; a pulled item's way from the app to a note and to Notion is stated in the ingest contract.
- **macOS and Windows:** every check of §10 names both; a difference is closed or moved by the cut line, never left unnamed.

## Consequences

- `build/TASKS.md`:
  - the 0.20.0 section holds the access layer with the rows below, and the release sequence's rows read 0.20.0, 0.21.0 (Español) and 1.0.0;
  - CC-376 runs §10's checks and the one scope review;
  - CC-377, CC-379 take §7;
  - CC-378, CC-380 take §8;
  - CC-381 and CC-382 take every skill text and guide of 0.20.0;
  - CC-410 is dropped, folded into CC-376;
  - CC-413 is dropped (§1);
  - new rows:
    - CC-451 and CC-452: connected sources, contract and CLI (§2 with a database you connect, and 0112 §10's ingest contract);
    - CC-453 and CC-454: the MCP server, packs, the registry, the one scan and the key layer, contract and CLI (§4);
    - CC-455 and CC-456: your own skills and upgrades, contract and CLI (§6);
    - CC-457: switches, the secure store rule and the brain's secret scan, contract and CLI (§3);
    - U-55: the access layer in your brain and apps, after the release;
  - CC-354, CC-411 and U-40 return to 0.21.0;
  - a status line.
- `docs/vision.md`, `docs/v2-ideas.md` and `AGENTS.md` name the new order.
- "Amended by 0123" lines in 0061, 0110, 0112, 0116, 0118 and 0119.
- No spec, CLI, skill, template, Notion or CHANGELOG change in this decision's own PR.

## Evidence

- The author's 0.20.0 scope review of 2026-12-01: bigger releases; the access layer into 0.20.0 and Español to 0.21.0; connected sources first (the app's own connector, a source rule per app written with you, the four kinds, a tag you set, captures through Select and Agree); a local MCP server for Claude Desktop, with packs for ChatGPT and claude.ai and an internet server later; all fourteen features kept; Obsidian, the factory starter and CC-420 to CC-422 kept; CC-413 dropped; one opening review with CC-410 folded into CC-376; one release built in waves; building ahead of the beta's evidence accepted; CC-443 right after 0.19.0.
- The Agentic Ops study of 2026-12-01: its knowledge spec and knowledge skill, its jobs, sessions, agents and notifications docs, its intake, record, credential, secret-scanning and switch docs, its customisation, extension, update and review docs, and its decisions, read from a clone, with none of its code run. Patterns are described in this decision in the brain's terms; none of its text or code is copied.
- The author's answers in the same session: "ok, let's not adopt it" (Open Knowledge Format); "for the rest, add them to the scope. we will all put in 0.20.0".
- The author's answer of 2026-12-02, on connecting a database of their own (a generalised 0018 mapping, kept in `brain.json`, with a source and a reference mode and no write-back without a yes): it goes into 0.20.0's connected sources (§2).
- The author's knowledge audit guidelines, given the same day "for our knowledge audit guidelines that we will introduce then" (§8): "Audit my knowledge. Change nothing. Write a short report with: facts that look wrong or out of date; facts written in more than one place; gaps: things my first job will need that aren't there; pages that disagree, or cover too much; if I'm merging old setups: facts still only in those, not in the wiki yet; if my map points to repos: paths that no longer exist, repos on disk that aren't in the map, and project pages that disagree with the repo's own docs. Then write five test questions my first job must get right, with the answer and the page each comes from, and save them in the wiki as test-questions.md. If the knowledge is big, split the audit across subagents, one per area or repo, and give me one prioritised list."
- The comparison with: spec/schema.md §8 to §11 and §13, spec/memory.md, spec/weekly-review.md, spec/cli.md §5.15 and §5.21, docs/design-principles.md §8.
