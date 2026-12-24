# 0133 — Where things go in Notion, and tasks for the brain, in 0.20.0

**Status:** Accepted
**Date:** 2026-12-02
**Release:** 0.20.0 (§1 to §8); 0.21.0 (§9)
**Amends:** [0071](0071-a-simpler-notion.md) (Documents gain the Origin Session, §3); [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2 (a database of yours, connected, is listed in "Your structure" with what the brain may do there, §2)
**Keeps:** [0003](0003-proposal-review-flow.md) (a change to existing knowledge is a proposal); [0018](0018-notion-tasks-mapping.md) (tasks exist only in Notion and are read live); [0043](0043-see-what-the-brain-took-in.md) (a report is never ingested); [0101](0101-where-notion-ai-and-the-brain-each-write.md) (Git holds what you know, Notion is where you act on it); [0104](0104-product-design-principles.md); [0113](0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) §3 and §5 (a task with a Factory is done in that folder); trust rule 10 of the brain's rules (unattended runs add and queue, they never decide)
**Amended by:** [0134](0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) (2026-12-06; 0.20.0): every database you keep has its line in "Your structure", connected or only known, with its Area and a write setting whose default is no, written by one `brain` command that refuses a line without them (§2)
**Amended by:** [0139](0139-a-wrap-up-offered-once-and-a-word-budget-before-the-rules-block-is-split.md) (2026-12-08; 0.20.0 and 0.21.0): a recorded word budget per operation beside the block's cap, and a split of the block held behind a scenario, with today's block as its backup (§8)
**Amended by:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) (2026-12-10; 0.20.0 to 0.24.0): §1 to §8 ship in 0.23.0 and §9 with them, their rules unchanged
**Amended by:** [0175](0175-the-rules-block-cap-is-2-850-words-until-the-split-trial.md) (2026-12-22; 0.23.0): §8's cap is 2,850 words until CC-500's split trial brings the block down

## Context

The brain's rules block (`templates/brain/AGENTS.md`, read in full by Claude Code and Codex at the start of every session in the brain folder) routes *operations* to skills, but says nowhere where a thing the user asks for belongs. Nothing in it stops an agent from answering "remind me to send the invoice Friday" with a line in a note or a `TODO.md`. What it says about Notion is spread over three places: "Know where things go" (query Tasks live), trust rule 7 (volatile status lives in Notion) and the Write path (Git notes only). Its Operations table sends "turn your thoughts into tasks, projects and captures" to the Ultimate Assistant sub-agent with `report only`, which writes nothing, so a capture request has no row that reaches the path that writes it.

That path exists: the Ultimate Assistant's capture (the ramble, spec/assistant.md) shows a numbered list and, after one yes, writes a task through `brain sync tasks --direct` and the Notion MCP, a project, Area, Domain, Org or person as a note and its page, and an idea as an Inbox capture. It can't create a goal or a key result. And nothing in chat writes a Document: every Origin (Kept, Learned, Report, Promoted, Workflow) starts from something already in the brain, so a plan or brief the agent wrote with the user has no home.

The author also asked for tasks the brain does: a task in Notion meant for the agent, which a session picks up, agrees with the user and takes to done. A Factory's tasks already work this way in the Factory's folder (spec/connected-workflows.md §8.4, §15); the brain folder has no equivalent.

The author answered the questions of a grilling session on 2026-12-02 (26 questions in seven rounds).

## Decision

### 1. One section, "Where things go", in the brain's rules block
- One section in the product block of `templates/brain/AGENTS.md` says where what the user asks for, or settles, goes. It absorbs the "Know where things go" bullet and the Notion half of trust rule 7, so nothing is said twice.
- Its form is one table (what the user asks for or settles → where it goes) and a few rule lines; the detail stays in the skills and the spec. Its source of truth is a section of `spec/capture-and-review.md`, and a test holds that both name the same databases.
- The table, for the databases the product ships:

| The user asks for or settles… | Goes to |
|---|---|
| a to-do of theirs | Tasks, with its Area or Project; tasks are read live |
| someone else's commitment | Tasks, Waiting On, the person in People |
| a project, Area, Domain, Org, person or goal | its note (`brain note new`), then its page |
| a key result | a Key Results row |
| an idea, a note, "read this later" | an Inbox capture: Ready, or New for later and for read-later |
| a pasted document, email, page or minutes | ingest: its Inbox row, or Meetings for minutes |
| "keep this document" | ingest, then kept whole in Documents (Origin Kept) |
| a plan, brief or draft the agent wrote, saved on a yes | Documents, Origin Session (§3) |
| a change to what exists, a decision | a proposal, or a decision note, in Git |
| status, priority, dates | Notion only |
| "remember that I…" | a memory |

- **Never a copy outside Notion.** The agent keeps no substitute for Tasks, Projects or the Inbox: no `TODO.md`, no task lines in a note or a brief. Two exceptions: a connected folder's own tracker and plans (brain-workflow), and a memory.
- **The line between the Inbox and Documents.** The Inbox is what comes in for the brain to learn from, with its history; Documents is what you keep to read and link. A Document always comes from something (an input, a task, a decision, a report, a session); it is never where a raw thought is dropped.
- **Scope.** These rules apply to sessions in the brain folder. A session in a connected folder or a Factory keeps brain-workflow's rules (§9).

### 2. Databases you add
The table covers the databases the product ships. Every database you add or map (a database of yours connected by 0123 §2, your own tasks database mapped by 0018, and later what a builder adds) gets one line in the generated "Your structure", written by `brain index`: its name, what it is for, and whether the brain may write to it. The agent writes to an added database only when its line says so. The rules block names no database of yours.

### 3. Documents gain the Origin Session
A plan, brief, write-up or draft the agent wrote in a session stays in the chat unless the user says to save it. Saved, it is a Documents row with the new Origin **Session**, linked to its Project or Area. From then on its body is the user's: the brain never rewrites it, as with Promoted. It is **never ingested and never cited as a source**, as with a report (0043), so the brain does not learn from its own prose. A plan for a connected folder stays in the folder.

### 4. Acting on what the user asks for
- **One clear request is the yes.** "Add a task to call Sam Friday" is written and confirmed in one line naming where (`Added to Tasks: Call Sam · Fri 4 Dec · Acme website`). The agent asks first only when the place is unclear (two candidate projects, or no Area for an open row, 0120) or the request reads two ways (a task or a note).
- **Several items** keep today's capture: one numbered list, one yes.
- The Operations table's row for the Ultimate Assistant is split: capturing (tasks, projects, captures, a ramble) runs in the main session; the review of your structure stays delegated to the sub-agent with `report only`.

### 5. Offering a place when something is settled
- When something becomes settled in a session (the user agrees on it, or states it as theirs or someone else's: a to-do, a commitment, an agreed plan or brief, a new project, a decision taken, a new fact about something the brain holds), the agent offers its place once, in one line: `→ Tasks: Send the invoice · Fri 4 Dec · Acme website. Add it?`. Several in one topic come as one numbered list.
- Brainstorming, maybes and the agent's own suggestions are not settled. An item is offered once; a no is never repeated. Nothing is written without the yes, apart from §4's clear request. A Git destination counts too (a decision note, a proposal).
- Unattended runs never offer; they add and queue as today.

### 6. More uses of the Inbox
- **The one door from outside a session.** Anything from a surface without the brain's Git (Notion's Quick capture, Notion Brain Assistant, the phone, an app through 0123's MCP server, a forwarded email) arrives as an Inbox row and nowhere else, so it is taken in and agreed like any input.
- **Parking.** At a session's close, items the session couldn't place (which project? later) are offered once as Inbox rows, Status New, in the user's words, instead of a `Not placed` line that ends with the chat.
- **A session that gave facts leaves its trace.** The owner-ruling source of a session that gave facts gets its Inbox row like any input: Kind Chat, Done, one Summary line.
- **Read later.** "Read this later: <link>" is an Inbox capture, Status New: it is taken in only when the user sets it Ready, and becomes a Document only through Keep as document.

### 7. Tasks for the brain
- **The marker.** Tasks gain a Select **Agent** with one option, **Brain**. Empty means the task is yours. It stays set after Done, so what the brain did is a view. A later option can name another skill or agent that picks the task up (Notion Brain Assistant, a research agent); 0.20.0 ships only Brain. People stays "who you wait on". A task with a Factory goes to that folder (0113 §3), whatever Agent says.
- **The template and the tab.** A Tasks template, **For the brain**, presets Agent to Brain and opens with two headings, `What I want` and `Done when`, so agreeing the how can be one confirmation. The Tasks page gets a tab, For the brain: Agent is Brain, Status To Do or Doing.
- **The trigger.** In a session in the brain folder, after its first reply, the agent reads Tasks once through the MCP (Agent is Brain, To Do or Doing). Opened with a request, the answer comes first and one line follows (`2 tasks are waiting for me: … Start one?`); opened without one, the list is the answer, Doing first. Nothing is added when there are none, Notion is unreachable or the Tasks module is off, and never in an unattended run. "Your tasks" lists them again. If the end-to-end run shows the first reply measurably slower, the check runs only on a session opened without a request and on "your tasks".
- **One task to done.** The agent proposes what it will make, its scope and what counts as done, and starts only after the user's agreement (a yes that asks for a change is shown again). It sets Doing, does the work through the existing skills (a brief or plan as a Session Document, a report, an ingest), sets Done and appends one dated line to the task's page, `Done by the brain: <what>`, linked to what it made. The user's status wins over the agent's. What it can't do (a call, a purchase, code in a repo) it says, and leaves the task as it is; for code it suggests a Factory. No record is kept in Git (0018); a session that stops halfway leaves the task Doing, and the next one agrees the how again.
- **Not needed.** When the user says a listed task isn't needed now, the agent offers Someday, which drops it from the list; not needed at all, Won't Do.
- **The other way.** "Do this later" or "prep this for me tomorrow" in a session is a To Do task with Agent Brain, under §4 and §5.
- **Who carries it.** The Ultimate Assistant skill, in the main session, through one reference and one Operations row.
- **A mapped tasks database** is offered the Agent property at connect, as Keep and Kind are; without it, tasks for the brain are off.

### 8. Lean, and held lean
- The section and §7's trigger line add about 275 words to the product block. A test caps the product block at **2,500 words**; a PR that needs more cuts something or raises the cap with its reason.
- One Notion migration holds both Notion changes (the Origin Session, the Agent select with its template and tab), and the template's version follows it.
- The Ultimate Assistant's capture gains a goal (a note and its page) and a key result (a Key Results row through the MCP); its close parks what wasn't placed (§6); these, §5's offer, §6's Chat row and read-later, §3's save and §7's reference go in 0.20.0's fork release.

### 9. Later
- **Connected folders and Factories:** whether §1 to §5 also reach a session in a connected folder or a Factory, through the kit `brain repos` installs, is a 0.21.0 row (CC-475).
- **Notion as the trigger:** Notion starting the work (an automation on Agent) is the direction, with no row yet. An unattended run can't agree the how with the user (trust rule 10), so it would take only tasks whose how is already agreed and leave the rest as a question; it needs its own scope review.

## Consequences
- 0.20.0 gains two tasks in wave 1: CC-473 (where things go: §1 to §6 and §8) and CC-474 (tasks for the brain: §7). Both edit `templates/brain/AGENTS.md` after CC-382, which changes its "My rules" text. 0.21.0 gains CC-475 (§9).
- No new database and no new everyday tool (0104 §3, §5): the rules reuse Tasks, the Inbox and Documents, and add one select option and one property.
- macOS and Windows behave alike: the rules are text both agents read, and the Notion reads go through the MCP in Claude Code and in Codex alike (0104 §7).
- A brain upgraded to 0.20.0 gets the section from `brain upgrade`, and the migration from its upgrade report.

## Evidence
- The author's answers of 2026-12-02 (grilling session, 26 questions): the routing table, the Inbox and Documents line, Origin Session (the name chosen over Drafted, Agreed and Authored), the proactive offer, the Inbox's four uses, brain folder only, the Agent select (chosen over a checkbox, a Status, a Kind value, a Person and a Brain Factory, for room to grow), the trigger with its fallback and the Someday offer, the Ultimate Assistant as carrier, and the 2,500-word cap.
- The brain's rules block at `main` 724902bc: 88 lines, 2,191 words, no size check (`src/lib/lint.ts` checks only that it equals the shipped copy).
- The capture's table: `.agents/skills/ultimate-assistant/references/ramble.md`, "Where each item goes"; spec/assistant.md (no command calls Notion).
- Documents' Origins and the Inbox's Kinds: docs/notion-space-design.md §3.11, §3.14.
- A Factory's tasks: spec/connected-workflows.md §8.4, §15.
