# Ultimate Brain: pillars, capabilities and roadmap

**Status:** agreed with the author on 2026-12-10 ([0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md)). The product's intent is in [vision.md](vision.md), the open tasks in [build/TASKS.md](../build/TASKS.md), the parked ideas in [v2-ideas.md](v2-ideas.md). A decision wins over this file. Each release's planning task brings this file up to date.

## The product in short

Ultimate Brain is a personal context system: one trusted memory you own, which every agent and tool you use reads from ([0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md)). It is for one person's work and life: CEOs, project managers and other knowledge workers, each with their own brain.

**The product manages their context, wherever they use it.** They work in Claude Code, Codex and the Claude and ChatGPT apps, and some connect an agent framework of their own.

Two repositories make the product: this one (the `brain` command, the contracts, the templates, the Notion design) and `ultimate-brain-skills` (the 15 skills that tell the agent when and how to use the command).

## Pillars

Fifteen pillars and four principles measure the product. Four groups steer it.

| Group | Pillars | What it means for the user |
|---|---|---|
| **Upkeep** | A1, A2, A4, A5, B5, C1 | The context stays current, lean and healthy with almost none of your time |
| **Doing** | B2, B4 | Agents finish work you hand them, using your context |
| **Trust** | A3, C3, C5 | Every claim has a source, and nothing changes against your will |
| **Reach** | B1, B3, C2, C4 | The right context arrives where you need it |

| Pillar | The question it answers |
|---|---|
| **A. Local context: what you own** | |
| A1 Knowledge ownership | Is it yours, in open files, without depending on a provider? |
| A2 Semantic architecture | Is it structured so that the right thing is found? |
| A3 Knowledge integrity | Can each claim be traced to a source and trusted? |
| A4 Self-preservation | Does it stay healthy and recover by itself? |
| A5 Continuous learning | Does it take in what is new and retire what is old? |
| **B. Cloud context: where you use it** | |
| B1 Accessibility | Is it easy to reach, read and start using? |
| B2 Collaboration | Can people and agents work on it together? |
| B3 Context distribution | Does each place get the context it needs and no more? |
| B4 Agent execution | Can agents do real work with it? |
| B5 Feedback and evaluation | Do we know whether it worked? |
| **C. Communication: what moves between them** | |
| C1 Synchronization | Do both sides stay in step without loss or duplicates? |
| C2 Interoperability | Does it work with other tools and agents through open standards? |
| C3 Access and governance | Who may read and change what, and is that enforced? |
| C4 Context transformation | Is knowledge reshaped well for each use? |
| C5 Knowledge reconciliation | Are conflicts and changes settled with you? |
| **X. Principles** | |
| X1 Observability | Can you see what happened? |
| X2 Security and privacy | Is private material protected? |
| X3 Extensibility | Can it be extended without changing the core? |
| X4 Human agency | Do you stay in charge? |

## Capability map

On 2026-12-10 the product has 62 capabilities: 55 released in 0.19.0 or earlier, and 7 merged that ship in 0.20.0. The sections follow the loop of [vision.md](vision.md). Planned work is in the roadmap below.

Each capability has one main pillar and any others it clearly serves. **Merged** means the program has it and no release does; most of these also wait for their skill text.

### 1. Own and structure

| # | Capability | Main pillar | Also serves | State |
|---|---|---|---|---|
| 1.1 | Notes kept as Markdown in a private Git repository, with full history | A1 | A2 | Released |
| 1.2 | Note types with schemas and permanent ids (area, project, goal, person, decision, meeting, source, memory and others) | A2 | C2 | Released |
| 1.3 | Areas, Projects and Goals over a shared knowledge layer, with optional Domains | A2 | – | Released |
| 1.4 | `brain lint`: structure, references and rules checked by the program | A4 | A3 | Released |
| 1.5 | Atomic file writes, and crash recovery for part of the operations | A4 | – | Released |
| 1.6 | A private backup on GitHub, with "fix my backup" | A4 | A1 | Released |

### 2. Set up and update

| # | Capability | Main pillar | Also serves | State |
|---|---|---|---|---|
| 2.1 | Guided setup that resumes where you stopped, on Mac and Windows | B1 | – | Released |
| 2.2 | A Notion template to duplicate, with seven optional modules | B1 | C2 | Released |
| 2.3 | Seeding: your Areas, Projects and people from one conversation and one preview | B1 | A2 | Released |
| 2.4 | A response style you choose, and how-to answers from the guide | B1 | – | Released |
| 2.5 | Upgrade with rollback, reaching every linked project | A4 | – | Released |
| 2.6 | Notion structure changed by migrations and checked against the design | C2 | A4 | Released |
| 2.7 | Skills delivered as one pinned, checked copy for Claude Code and Codex | B4 | C2 | Released |

### 3. Capture and select

| # | Capability | Main pillar | Also serves | State |
|---|---|---|---|---|
| 3.1 | Meetings from Notion AI or any other tool; the agent writes minutes from a transcript | A5 | C2 | Released |
| 3.2 | Documents: PDF, Word, PowerPoint, Excel, HTML and images, from a drop folder or Notion | A5 | C4 | Released |
| 3.3 | Web pages, pasted emails and chats, voice captures and the Notion Inbox | A5 | – | Released |
| 3.4 | Linked repos read as sources, limited by a kit you approve | A5 | B3, C3 | Released |
| 3.5 | You choose what may be read: rows marked Ready, subjects and items ticked | C3 | X4 | Released |
| 3.6 | A document changed first and checked by you before it goes in | C5 | A3 | Released |
| 3.7 | A task's page kept as a document | A5 | – | Released |

### 4. Agree and keep

| # | Capability | Main pillar | Also serves | State |
|---|---|---|---|---|
| 4.1 | Ingest by subject: you answer each part before anything is written | C5 | X4 | Released |
| 4.2 | Changes to existing knowledge as proposals, refused when out of date | C5 | X4 | Released |
| 4.3 | Every proposed change names the passages it rests on | A3 | C5 | Released |
| 4.4 | Facts and decisions with sources, dates and what replaced them | A3 | – | Released |
| 4.5 | New notes as drafts, then reviewed, disputed or archived | A3 | – | Released |
| 4.6 | Contested facts resolved and duplicates merged, with links rewritten | C5 | A3 | Released |
| 4.7 | After a correction, the other places that repeat the old value are checked | C5 | A3 | Released |
| 4.8 | A source left out later, with everything that rested on it reconciled | A3 | C3 | Released |

### 5. Act

| # | Capability | Main pillar | Also serves | State |
|---|---|---|---|---|
| 5.1 | Action items and follow-ups become Notion tasks with a link back | B4 | – | Released |
| 5.2 | Goals and Key Results beside Projects and Tasks in Notion | B1 | A2 | Released |
| 5.3 | Ultimate Assistant: finds stalled, misplaced and unfinished work and recommends changes | B4 | X4 | Released |
| 5.4 | Talk it through: tasks, projects and people put in their place after a yes | B4 | A5 | Released |
| 5.5 | Connected workflows: a folder's work tracked in Notion | B4 | C1 | Released |
| 5.6 | An existing project's plans and tasks adopted into a workflow | B4 | C2 | Released |
| 5.7 | Factories: one row per repo or folder, with its tasks and overview | B4 | B3 | Released |
| 5.8 | Notion Brain Assistant's skills, in Notion or from the agent | B4 | B2 | Released |

### 6. Find and share

| # | Capability | Main pillar | Also serves | State |
|---|---|---|---|---|
| 6.1 | Cited answers, which say when the brain doesn't know | A2 | A3 | Released |
| 6.2 | One eligibility rule: the program withholds anything resting on excluded evidence | A3 | B3, C4 | Released |
| 6.3 | The brain asked from any linked repo | B3 | C2 | Released |
| 6.4 | Memories kept across sessions and shared by Claude Code and Codex | A5 | B3 | Released |
| 6.5 | A small opening context for each session, by folder and scope | C4 | B3 | Released |
| 6.6 | Reports on request, refreshed and published | C4 | B1 | Released |
| 6.7 | Project briefs, decision logs and Area briefs written from the notes | C4 | B1 | Released |
| 6.8 | Home, Domain homes and Area pages in Notion, on any device | B1 | – | Released |

### 7. Sync with Notion

| # | Capability | Main pillar | Also serves | State |
|---|---|---|---|---|
| 7.1 | Two-way sync with an owner for each property | C1 | C3 | Released |
| 7.2 | Your Notion edits to the brain's values become questions for you | C5 | C1, X4 | Released |
| 7.3 | Only what changed is published, then read back | C1 | – | Released |
| 7.4 | Curated publishing: raw sources and memories stay in Git | B3 | – | Released |
| 7.5 | Catch-up: everything that is waiting, done in one run | B4 | C1 | Released |

### 8. Maintain and run alone

| # | Capability | Main pillar | Also serves | State |
|---|---|---|---|---|
| 8.1 | The weekly row: your week, up to five actions, and items to tick | A5 | X4 | Released |
| 8.2 | Mechanical clean-up done alone, one commit each, with an undo | A4 | X4 | Released |
| 8.3 | "Tidy my brain": contradictions, stale facts, duplicates and missing notes | A5 | A3 | Released |
| 8.4 | Catch-up and the weekly review on a schedule, on Mac and Windows (not yet reliable in Codex) | B4 | A4 | Released |
| 8.5 | One scheduler entry, missed runs named, and a log of each run | A4 | X1 | Merged |
| 8.6 | A per-job list of what a scheduled run may write, checked after the run | C3 | A4 | Merged |

### 9. See and protect

| # | Capability | Main pillar | Also serves | State |
|---|---|---|---|---|
| 9.1 | `brain status` and the operation log | X1 | – | Released |
| 9.2 | Warnings you can acknowledge, and a status line with what waits | X1 | B1 | Merged |
| 9.3 | "What do you use about me here?": the memories and rules that reach a folder | X4 | B3 | Merged |
| 9.4 | Switches for each app the brain may reach, off by default: every connected source needs its own on before a pull ([capture-and-review.md](../spec/capture-and-review.md) §14.1) | C3 | X2 | Merged |
| 9.5 | A secret scan before each commit, and the schedule's token in the system's secure store | X2 | – | Merged |
| 9.6 | A problem report with names, paths and ids removed | B5 | X2 | Merged |
| 9.7 | An end-to-end run in Claude Code and Codex, and retrieval quality gates | B5 | – | Released |

## Where each pillar stands

Scores run from 0 to 5. They are the judgement of the product reading of 2026-12-10 that [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) rests on. "Capabilities" counts the map above: as main pillar, then in any role.

| Pillar | Today | Target | Capabilities | Work before 1.0.0 |
|---|---|---|---|---|
| A1 Knowledge ownership | 4.0 | 4.0 | 1 / 2 | None, target met |
| A2 Semantic architecture | 3.5 | 4.0 | 3 / 6 | 0.24.0 |
| A3 Knowledge integrity | 3.5 | 4.5 | 5 / 11 | 0.20.0, 0.23.0 |
| A4 Self-preservation | 3.0 | 4.0 | 6 / 9 | 0.20.0, 0.22.0 |
| A5 Continuous learning | 3.0 | 4.0 | 8 / 9 | 0.21.0, 0.23.0 |
| B1 Accessibility | 3.0 | 3.5 | 6 / 9 | 0.21.0, 0.23.0, 0.24.0, 0.25.0 |
| B2 Collaboration | 1.5 | 2.0 | 0 / 1 | None, by [0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) |
| B3 Context distribution | 2.0 | 3.5 | 2 / 8 | 0.20.0, 0.21.0 |
| B4 Agent execution | 3.0 | 4.0 | 10 / 10 | 0.22.0, 0.23.0 |
| B5 Feedback and evaluation | 2.5 | 3.5 | 2 / 2 | 0.20.0, 0.23.0, 1.0.0 |
| C1 Synchronization | 3.0 | 4.0 | 2 / 5 | 0.20.0, 0.22.0 |
| C2 Interoperability | 2.5 | 4.0 | 1 / 7 | 0.21.0, 0.22.0 |
| C3 Access and governance | 2.0 | 3.5 | 3 / 6 | 0.20.0, 0.21.0 |
| C4 Context transformation | 2.5 | 4.0 | 3 / 5 | 0.20.0 to 0.23.0 |
| C5 Knowledge reconciliation | 3.5 | 4.5 | 6 / 7 | 0.20.0, 0.22.0 |
| X1 Observability | 2.5 | 4.0 | 2 / 3 | 0.20.0, 0.22.0 |
| X2 Security and privacy | 2.0 | 3.5 | 1 / 3 | 0.20.0 |
| X3 Extensibility | 2.0 | 3.5 | 0 / 0 | 0.21.0 |
| X4 Human agency | 3.0 | 4.5 | 1 / 8 | 0.20.0 |

Goals, projects and tasks have no pillar, on purpose: Notion owns them, and the brain informs your planning without running it.

## Roadmap to 1.0.0

The order to 0.24.0 is [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md)'s and the checks are [0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md)'s, as amended by [0180](../decisions/0180-a-release-s-live-test-takes-at-most-two-hours.md): a release's live test is one short list of sessions and takes at most two hours. 0.25.0 and where the beta opens are [0163](../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md)'s. The releases have no dates: they have not been sized. This table is the one place that says what each release holds; the rows of a release not yet out are in [build/TASKS.md](../build/TASKS.md), those of a done one in [build/HISTORY.md](../build/HISTORY.md). Each release is one planned set, in this order, and only a patch for a trust, data-loss or recovery fault ships between two ([the rules](releasing.md#the-rules)). What a release must pass is in [releasing.md](releasing.md#which-check-a-release-gets).

| Release | What it brings | Pillars | Decisions |
|---|---|---|---|
| **0.20.0 Trusted runs** | The merged work ships. The program checks a scheduled run's result, inputs, plan and publication. Quotes, numbers and dates are checked against their source. Context packs for Claude and ChatGPT. Labelled mail from Gmail | A3, A4, B3, B5, C1, C3, C4, C5, X1, X2, X4 | [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) |
| **0.21.0 The gateway** | A local server so Claude Desktop can read the brain and add captures. Your own skills kept through upgrades. Drive and Sheets as sources, from a folder you name; Slack, Teams and Google Calendar, from a channel, chat or calendar you name ([0151](../decisions/0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md), [0155](../decisions/0155-slack-is-pulled-from-a-channel-you-name.md)). External app pulls are requested in a session. Scheduled app pulls are in [`1.next`](#1next-backlog). A field that says where a note may go. A count of how often each memory is given to your agent. A recovery or a rollback that says only what it can prove, with [the architecture review's other repairs](#what-the-architecture-review-adds) (CC-581 to CC-588, CC-603) | A5, B1, B3, C2, C3, C4, X3 | [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §8; [0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7; [0150](../decisions/0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) to 0155, 0157, 0158, 0160, 0161 |
| **0.22.0 Sync in code** | A measured trial decides whether the program itself reads and writes Notion ([0015](../decisions/0015-notion-access-via-mcp.md)). One description of the Notion space. Only changed rows are read, tested on a large space. A scheduled run saves your changes first, and an uncertain write to Notion is read back before it is sent again. A database you keep can be corrected or removed (CC-629 to CC-631, [0167](../decisions/0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md)). "What did the last run change?" | A4, B4, C1, C2, C4, C5, X1 | 0142 §9; 0144 §7; [0146](../decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md); 0167 |
| **0.23.0 Learning and the moved features** | Unused or overdue memories proposed for private retirement review. Weekly review, knowledge upkeep and “Audit my knowledge”. Reports about people and organisations, with stale evidence flagged. Where things go, including connected folders and Factories. Tasks for the brain, learning from finished tasks (CC-624), and the Factory starter. Guided scheduling for catch-up and weekly review (CC-600). The rules-block split trial (CC-500). A live test of at most two hours, in Claude Code only. [0170](../decisions/0170-narrow-0-23-0-and-move-four-features-to-1-next.md), [0172](../decisions/0172-the-0-23-0-scope-review-memory-scheduling-and-the-rules-trial.md) | A3, A5, B1, B4, B5, C4 | 0142 §6 and §10; 0144 §7; [0162](../decisions/0162-the-rules-block-split-moves-to-0-23-0.md); [0165](../decisions/0165-what-a-finished-task-taught-you-is-offered-at-catch-up.md); 0170; 0172 |
| **0.24.0 Español** | The program, setup, the guides and a Notion space in Spanish, search included; the README and the setup page follow in 0.25.0. A time limit for a brain of 10,000 notes. In a space others can edit, a ticked change to a fact waits for you. The end of the rules-block split trial (CC-680) | A2, B1 | [0106](../decisions/0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) §5; 0142 §7; 0144 §7; [0181](../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) |
| **0.25.0 From GitHub to your first answer** | For a person who has never opened a terminal ([0163](../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md)). One pasted prompt installs everything, on Mac and Windows. Your work shows in Notion in the first minutes, on a page of what your brain knows. A private copy, then one project, with help to choose what goes in. Setup ends with an answer you use that week. When Notion AI is worth paying for, a first weekly review with one action, and one routine from your own Notion. The product takes its new name, Sentina ([0164](../decisions/0164-the-product-is-called-sentina-from-0-25-0.md)). **The beta opens on it** | A5, B1, B3, C4, X4 | 0163; 0164 |
| **1.0.0 After the beta's first fixes** | Productisation and launch readiness, no new features. It is released when the complete native run passes in both agents, in at most two hours, and no trust, data-loss or recovery issue is open, after the fixes of 0.25.x | B5 | 0163 §13; [0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §2; 0144 §6 |

### How we will check the gateway and the answers it gives

The [build plan](../build/TASKS.md) carries the 2026-12-14 scope review (CC-563). The release order and beta criteria stay the same; [0163](../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) later added 0.25.0.

| When | First question to settle | What depends on the answer |
|---|---|---|
| 0.21.0 | Can an app without the query skill find every part of a supported answer? | Before settling the tools, try twelve questions about meetings, updates, changes over time and previous rules (CC-564). One assembled read and a change to historical ordering each need evidence. Neither is promised. |
| 0.21.0 | Can you trust a citation, retry a capture and still distinguish two messages with identical text? | Check privacy and recovery whichever read wins. Define what the memory counter measures before collecting data. Delivery alone cannot show usefulness. Preserve personal skills and the origin of forwarded evidence. |
| 0.22.0 | Did sync change only what was agreed? | Measure interrupted writes, intervening edits and restore losses in the existing trial. |
| 0.23.0 | Does Claude Code give complete, cited answers? | The twelve questions can be asked by hand; they aren't on the live test's list, and Codex isn't tested on this release (0180). Verify the weekly count and private memory-retirement review. Check stale reports against changed evidence. |
| 0.24.0 | Do the same questions work in Spanish? | Repeat a subset and measure search speed at 10,000 notes on both platforms before considering a cache. |

### What the architecture review adds

On 2026-12-16 the author agreed a release for each of the review's twenty findings, AR-01 to AR-20. The [build plan](../build/TASKS.md) holds the tasks (CC-579). The release order and the beta criteria stay the same. A finding listed twice has one step that builds it and a later one that proves it.

| When | What changes for the user | Findings | Tasks |
|---|---|---|---|
| Before #687 merges | Nothing visible. Each decision number is used once, checked automatically | AR-20 | CC-580 |
| 0.21.0 | Recovery keeps your later edits, stops when it can't read, and says whether your files were put back. A context pack commits only what it checked. A labelled email waits when its protected reader can't start. Upgrade safeguards, documents and connector tests are brought in line | AR-06, AR-07, AR-08, AR-09, AR-11, AR-12, AR-13, AR-14, AR-16, AR-18 | CC-581 to CC-588 |
| 0.22.0 | A scheduled run saves your changes first and is checked after every launch. An uncertain write to Notion is read back before it is sent again. One description of the Notion space and one rule for an empty Inbox title | AR-01, AR-02, AR-03, AR-05, AR-10 | CC-530, CC-552, CC-589 to CC-592 |
| 0.23.0 | Scenarios exist for interrupted publication, setup from installation to a first answer, and every supported connector. The live test runs one interrupted publication and one connector, Gmail (0180). The guide explains withdrawing a source and restoring on another computer. Delivered and verified are recorded apart | AR-02, AR-15, AR-17, AR-18, AR-19 | CC-593 to CC-597 |
| 0.24.0 | Spanish field names and default titles work like the English ones. Notion can't prove that an approval there was yours, so you approve a prepared change in the session, and one-click approval waits in `1.next` | AR-04, AR-05, AR-10 | CC-598, CC-694, CC-695 |
| 1.0.0 | The evidence for all twenty is reviewed, deferrals included | All | CC-186 |

The recovery fixes (AR-12, AR-13, AR-14) ship in 0.21.0, not as a patch of 0.20.0: the author settled it in [0158](../decisions/0158-recovery-undoes-only-what-it-can-prove.md), as a one-time exception to the patch rule of [0118](../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1.

## After 1.0.0

### The first month

**Focus: Upkeep and Doing.** The scope is closed when the month is planned, and nothing is added after that.

| What the user gets | Group | Bounds |
|---|---|---|
| **Key context in Notion.** You see in one place what the brain treats as key, and confirm or correct it there | Upkeep | [0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §4. It builds on what 0.21.0 settles as key context |
| **Work prepared in another tool.** You hand an agent a piece of work and find it ready as a draft | Doing | The agent prepares and you send. Try a client update with private supporting citations for your review and unresolved facts marked as questions |
| **What the beta shows is needed** for the context to stay current, lean and hands-off | Upkeep | Chosen at the month's scope review |

**Out:** agents that send by themselves or after a yes; planning or running your week; building for an agent framework.

### Then, pulled in this order

After the first month there is no fixed horizon. The next set is pulled from the top of this table, sized and closed at its own scope review.

| Order | What | Parked ideas |
|---|---|---|
| 1 | **Trust and privacy, to get ready for full production** | Sensitivity tiers; the same capabilities on Mac and Windows; **Before you share**: what is in a page, what the brain couldn't read, and what to check yourself ([0167](../decisions/0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md) §6) |
| 2 | **Shape my space** | One change at a time to your own space, with what it affects, your yes and an undo ([0167](../decisions/0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md) §5). Its scope review first asks whether beta users need it |
| 3 | **Later, if a need shows** (in no order) | Connectors to other databases; Select by a mention; the apps' own schedules; runs started from Notion; one brain on two computers; bookmarks and session artifacts; old chats from an export file; research dossiers; facts as separate records; typed relations; a search index |
| On 2027-05-27 | **0116's exclusions reviewed** | Teams and hosting; a second interface; Hermes and other agent platforms |
| The author's call | **The complete edition** | Outside this repository ([0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §10) |

**Parked after the gateway review.** Revisit shorter passages or following one permitted link only for measured cost or missed evidence. Consider temporary app access and local read history at the trust and privacy review only for a concrete need. Wait for recurring user problems before combining preferences or broadening contradiction detection. Reopen more complex retry or version protocols only on a demonstrated failure. The score cutoff experiment is closed for lack of meaningful savings.

**Dropped:** the coordination profile for several agents, the pipeline starter and the Open Knowledge Format export. An idea of [v2-ideas.md](v2-ideas.md) that is not named here keeps its place there.

### 1.next backlog

The author placed these seven candidates after 1.0.0. Their release and order will be set in a future scope review. The [build plan](../build/TASKS.md#1next-backlog) carries their dependencies and acceptance criteria. [0170](../decisions/0170-narrow-0-23-0-and-move-four-features-to-1-next.md), [0166](../decisions/0166-save-this-chat-a-short-handoff-you-approve-once.md), [0181](../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md)

- Scheduled pulls from connected apps, subject to unattended checks in both agents on macOS and Windows.
- Obsidian as an optional reading room.
- “Think it through”, with cited evidence kept distinct from reasoning.
- A one-time offer to wrap up when a session settles something worth keeping.
- “Save this chat”: a short handoff from Claude or ChatGPT that you approve once.
- A prepared change approved with one click in Notion, once the approval can be proven to be yours.
- A Notion space converted from one language to the other.

### Full production

The author says when. It needs at least 3 testers who completed setup with no developer help and used the brain for 2 weeks, with no trust, data-loss or recovery issue open. What else it needs, privacy above all, is set when Trust and privacy is planned.

## Planning a release

For a session that plans or scopes work, and before any new task or feature.

- **Each human-led product development session begins with a grilling scope review** (decision [0061](../decisions/0061-roadmap-and-launch-boundary.md)). Read the release and its tasks, the accepted decisions and new issue and dogfood evidence; confirm scope, exclusions and shared understanding with the user before implementation. Reuse prior answers and focus on the current session's decisions. Scheduled operation of a deployed brain keeps its unattended rules.
- **Findings from the user's brain arrive as `dogfood` issues.** Triage them at the start of each planning session into a task with a release, or close them with a reason; an issue never stays open next to its task.
- **A new feature needs an explicit roadmap change:** a decision the user accepts. Until 1.0.0 the work is what [the table](#roadmap-to-100) holds, with productisation, translation, funnel and launch readiness. That decision edits its release's line in the table, and in [the table of checks](releasing.md#which-check-a-release-gets) when its check changes. It adds no sentence about what moved: the decisions keep that history.
- **New tasks are `CC-n`** (decision 0044), each with its `**Release:**` and `**Changelog:**` lines ([the rules](releasing.md#the-rules)). A task that plans other tasks takes their ids, its `U-n` ids and its decision number from `node scripts/task.mjs next-id`, which counts the open PRs too.
- **Each planned release's plan holds one task that clears comments** with `/delete-comment`, while comments remain ([0132](../decisions/0132-every-release-lowers-the-comment-baseline.md)): `release.mjs` refuses a planned release that lowers nothing.
