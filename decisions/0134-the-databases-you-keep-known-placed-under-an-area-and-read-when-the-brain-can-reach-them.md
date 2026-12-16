# 0134 — The databases you keep: known, placed under an Area, and read when the brain can reach them

**Status:** Accepted
**Date:** 2026-12-06
**Release:** 0.20.0
**Amends:** [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §1 (a connected Notion database's marked rows are read at the scheduled catch-up too; every other app stays session-only, §6); [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2 (adds: every database you keep is registered, connected or not; it lives under its Area; the offer to connect it; one signal, "For the brain", §1 to §4); [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §2 (adds: every database you keep has its line in "Your structure", the agent writes to one only when its line says so and the default is no, and one `brain` command writes the line, §1, §7)
**Keeps:** [0003](0003-proposal-review-flow.md) as amended (a change to existing knowledge needs your yes); [0015](0015-notion-access-via-mcp.md) (the brain's program calls no Notion and no other app: the agent reads, the CLI compares what the agent saved); [0018](0018-notion-tasks-mapping.md) (the Tasks mapping); [0051](0051-unattended-catch-up-and-schedules.md) as amended and trust rule 10 of the brain's rules (unattended runs add and queue, they never decide); [0077](0077-trust-repair-in-0-13-0.md) (one eligibility rule for every read); [0079](0079-lean-minutes-and-follow-ups-as-tasks.md) (the minutes' "For the brain" toggle, whose name §4 takes); [0096](0096-one-place-to-decide.md) (you decide in the agent session); [0104](0104-product-design-principles.md); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §2 (a task's live check is a scenario of the end-to-end run); [0120](0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md) (every open row has an Area); every other rule of 0123, 0125 and 0133
**Amended by:** [0138](0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md) (2026-12-08; 0.20.0): before the agent registers a database it is asked to make, it offers once the smaller thing that would carry the work, an existing database, a view or a template (§7)
**Amended by:** [0167](0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md) (2026-12-16; 0.22.0): §7: a registered database can be corrected and removed, and one that couldn't be made leaves no entry

## Context

0123 §2 lets you connect a database of your own, a Notion database or a Google Sheet (0125 §2), mapped once in `brain.json` and read in source or reference mode. 0133 §2 gives each database you add or map one line in "Your structure" saying what it is for and whether the brain may write to it. Four things are still open:

- **Where a database the agent makes goes.** No rule says where the agent puts a database or page it creates in your space. One made at the top of the space belongs to no Area, though 0120 asks every open row to have one.
- **A database the brain was never told about.** Nothing offers to connect a database when it is made or first met, and nothing finds one later. It stays unknown, and a question about it gets no answer from the brain.
- **The signal has several names.** 0123 §2's tag for a database is "a column you map: a tick or a value"; the minutes use a "For the brain" toggle (0079); Gmail takes a label and Drive a folder (0125 §2).
- **When a Notion database is read.** 0125 §1 pulls every connected source in a session only, because the claude.ai connectors for Gmail, Drive and Slack don't load in a scheduled run (CC-376's check 8). Notion is different: the agent reaches it through the Notion MCP that setup adds to the agent itself (brain-connect-notion), and the scheduled catch-up already reads Meetings and the Inbox through it. A row you mark in a connected Notion database still waits for your next session.

The author agreed six rules and how each is enforced on 2026-12-06, after a setup session on the 0.19.0 candidate, and put them in 0.20.0's scope.

## Decision

### 1. Known, never synced
- Every database you keep is listed in "Your structure" (0133 §2): its name, its Area, what it is for, whether the brain may write to it (default **no**) and whether it is connected (source or reference, 0123 §2) or only known.
- It is never copied into the brain. What should last from it becomes a capture, as in 0123 §2.
- The list is kept in a registry in `brain.json`, beside 0123 §2's mapping, which is the connected entry's part. `brain index` writes the lines from it.

### 2. It lives under its Area
- A database or page the agent creates goes under its Area's page, or its Project's page. The agent never creates one loose at the top of the space.
- A database you made elsewhere keeps its place; the weekly check (§7) names it once as outside an Area.

### 3. Offered once, when it is born or first met
- When the agent creates a database, or first meets one you keep, it offers once to connect it, in one line, with the mode and the Area it would take.
- A no is remembered and not asked again. The database stays listed as known (§1), or, when you say to ignore it, is recorded as ignored and never listed or flagged again.

### 4. One signal everywhere: "For the brain"
- Only what you mark becomes knowledge. In a Notion database the mark is a **For the brain** checkbox; at connect, the agent offers to add it to your database when it has none, after your yes, as 0133 §7 offers Agent to a mapped tasks database. In Gmail and Drive it is the label or folder you name, and the agent suggests "For the brain" as its name. Slack keeps your saved items (0125 §2).
- Reference mode needs no mark: it is read live when you ask and keeps nothing (0123 §2).

### 5. Marked items wait for your yes
- A marked item comes in as a capture and passes Select and Agree like any other source (0123 §2, 0116 §3).
- An unattended run only queues: it adds the captures and leaves Select and Agree to the next session (trust rule 10).
- Nothing is written back to your database unless its line allows it, and then only after your yes in a session (0123 §2).

### 6. Read when the brain can reach it (amends 0125 §1 for Notion databases only)
- Notion is home: the scheduled catch-up reads the marked rows of your connected Notion databases, as it reads Meetings and the Inbox, through the same Notion MCP, and queues them (§5).
- Gmail, Drive, Sheets and Slack stay session-only, as 0125 §1 says, and their unattended pull stays CC-461's, in 0.21.0.
- The catch-up job's write list gains only that read and its captures; it still holds no pull from another app.

### 7. How the rules are held, by moment
- **The agent creates a database.** One door: a `brain` command registers it and refuses without an Area (or Project), a purpose and a write setting. It runs before the database exists and hands the skill its parent page, the Area's or Project's Notion page; the skill creates the database there through the MCP and records its id with the same command. `brain lint` refuses a half-filled registry entry (the `brain.json` schema).
- **A database that already exists, or was forgotten.** The weekly review's snapshot lists the databases in your space (id, title, parent), read by the agent through the MCP. The CLI compares that list with the registry, with no Notion call (0015), and names each database "not known to the brain: connect or ignore?" and each registered one "outside an Area". The session asks once; an ignore is remembered (§3).
- **Every catch-up.** It reads only listed databases, only their marked rows, and writes nothing back unless the line allows it.
- **The product grows.**
  - A repository test fails when the Notion design adds a database without its line in 0133 §1's routing table.
  - End-to-end scenarios hold the three moments (the agent creates a database; an existing one is found; a marked row is picked up, in a session and by the scheduled catch-up), with `since: "0.20.0"`, and block a candidate (0118 §2).
  - Design principle 3 says it in one line, and the PR template asks every PR that adds or touches a database for its line and its scenario.

### 8. Design principles (0104)
- **Reuse:** no new database, select value or everyday tool. The registry is a block of `brain.json`, the lines are "Your structure", the check runs in the weekly review, and the read is the catch-up's. The For the brain checkbox is added to a database of yours only after your yes; the product's databases gain nothing.
- **Effort:** you tick one box where you already work; the agent asks once per database, and a no is never repeated.
- **Lifecycle:** a marked row's way is the connected source's (0123 §2): your database, a capture, Select and Agree, a note, and back to Notion as the brain publishes it; the row itself stays yours.
- **macOS and Windows:** the read goes through the Notion MCP in Claude Code and in Codex alike, in a session and in the scheduled run on both systems; the registry, the check and the command are the CLI's.

## Consequences

- `build/TASKS.md`:
  - CC-451 (the contract) and CC-452 (the CLI and scenarios) take the registry, the command, lint, §6's read and §7's test and scenarios;
  - CC-378 (the contract) and CC-380 (the CLI) take the weekly check;
  - CC-381 takes the skill lines and the rules block's lines, after CC-473's "Where things go";
  - the 0.20.0 section gains an Added by 0134 paragraph, and the roadmap table's 0.20.0 line names it.
- `docs/design-principles.md` §3 gains §7's line; the PR template's line comes with CC-452, which lands the registry and the test it points to.
- `docs/v2-ideas.md` and `AGENTS.md` name it.
- "Amended by 0134" lines in 0123, 0125 and 0133.
- No spec, CLI, skill, template, Notion or CHANGELOG change in this decision's own PR.

## Evidence

- The author's agreement of 2026-12-06, after a setup session on the 0.19.0 candidate: the six rules, the enforcement by moment, "put it in the scope of 0.20.0", and which rows they land in.
- 0125's Context and check 8 (CC-376's PR, #550): the claude.ai connectors don't load in a scheduled `claude -p` under `claude setup-token`.
- The Notion connection: `.agents/skills/brain-connect-notion/SKILL.md` ("Connect your agent to Notion": the agent's own MCP configuration), spec/setup.md §6.2; the scheduled catch-up's Notion reads: spec/cli.md §3.9, spec/weekly-review.md §1 step 2.
- "Your structure": spec/cli.md, "Your structure"; `src/lib/structure.ts`.
- The minutes' For the brain toggle: spec/capture-and-review.md §3, "Lean minutes" (0079).
