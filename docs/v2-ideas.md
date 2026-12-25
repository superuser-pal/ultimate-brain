# v2 Backlog

Deferred ideas and their current disposition. [Decision 0061](../decisions/0061-roadmap-and-launch-boundary.md) sets the launch boundary: feature work ends at 0.15.0 (moved from 0.14.0 by [0077](../decisions/0077-trust-repair-in-0-13-0.md); since [0078](../decisions/0078-onboarding-and-early-access-in-0-14-0.md) it is the weekly review's release, after onboarding in 0.14.0), then productisation, translation and the funnel lead to 1.0; [0106](../decisions/0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) adds 0.17.0 (the path without Notion AI) and 0.18.0 (Español) before 1.0, by explicit roadmap change; since [0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) (2026-11-27) 0.20.0 is the access layer, 0.21.0 Español, and 1.0.0 follows. [0119](../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) moved them one version up; [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) (2026-12-01) brings the access layer back into 0.20.0, beside the fourteen features and led by connected sources, with Español in 0.21.0. Entries below retain historical context; the disposition table and decision govern current placement. Issues/dogfood may produce fixes without silently reopening feature scope.

| Disposition | Items |
|---|---|
| Already delivered; retained as history | Basic document ingestion and Notion attachments, local unattended scheduling, area homes and retired-plugin cleanup |
| 0.8.0 | Selected transcript/voice capture, Domains, editable Review and explicit Waiting On; broader ownership of other people's Tasks remains deferred |
| 0.9.0 ([0059](../decisions/0059-shared-skills-and-connected-workflows.md)) | Shared skill source, standard/connected workflows, setup/adoption and update coordination; linked repos with the link kit ([0064](../decisions/0064-brain-assistant-before-reflection-hermes-after-1-0.md)) |
| 0.10.0 ([0064](../decisions/0064-brain-assistant-before-reflection-hermes-after-1-0.md)) | The brain assistant: reviews Areas, Domains, Projects and Tasks, recommends, and changes through Review rows or a yes in chat |
| 0.11.0 | Contradiction/staleness/dedup reflection under 0052; later in-catch-up reflection remains deferred |
| 0.12.0 ([0074](../decisions/0074-scoped-memory-handovers-and-bounded-recall.md)) | Shared Claude Code/Codex memory capture, work handovers, generated hot context initially capped at 800 tokens, scoped/correctable memory, targeted cited retrieval and reviewed promotion; prefer surgical TypeScript component reuse and evaluate before selecting ranking/index changes |
| 0.13.0 ([0077](../decisions/0077-trust-repair-in-0-13-0.md)) | Trust repair: one operational eligibility rule for answers, reads, derived content and proposals' evidence; one coordinated upgrade of the brain and its linked projects; English retrieval quality: the first search finds body facts and paraphrases, an unresolved subject is asked about ([0080](../decisions/0080-english-retrieval-quality-in-0-13-0.md)); no new features |
| 0.14.0 ([0078](../decisions/0078-onboarding-and-early-access-in-0-14-0.md), [0079](../decisions/0079-lean-minutes-and-follow-ups-as-tasks.md), [0081](../decisions/0081-response-style-working-principles-and-plain-writing.md)) | Full onboarding: a published Notion template, one guided resumable setup, seeding, diagnostics in `brain status` and minimal per-area tracking preferences; early access for friends and family; lean minutes with quick follow-ups left unticked becoming Tasks; a response style each user chooses, and plain writing for text people read; rich capability profiles remain deferred |
| 0.15.0 ([0075](../decisions/0075-weekly-review-and-targeted-corrections.md), moved by 0077 and 0078) | One report per week with knowledge changes, task analysis and decisions; shared five-decision/five-target limits, selective reminders and bounded partial coverage; targeted checks after meaningful approved corrections; separate no-apply weekly run, default Monday 08:00 local when enabled |
| 0.17.0 ([0101](../decisions/0101-where-notion-ai-and-the-brain-each-write.md), [0106](../decisions/0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md)) | The path without Notion AI: meetings from any tool, minutes the agent writes from a transcript, Brain Assistant's skills run in the agent, two setup questions; Brain Assistant sets your operational fields after your yes; Brain Assistant renamed Notion Brain Assistant; the weekly row, ticked in Notion and applied by a catch-up, with its mechanical clean-up done alone with an undo, and scheduling on Mac and Windows ([0110](../decisions/0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md)) |
| 0.18.0 ([0113](../decisions/0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md)) | Factories and Domain homes, by explicit roadmap change: a Factories database with one row per linked repo or connected working folder, tasks linked to a Factory that a session there starts from, an overview on each Factory's page; each Domain page as that Domain's home, a Domain on Tasks and one card per Domain on Home |
| 0.19.0 ([0119](../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md)) | Five Notion changes from a beta tester's copy of the template, by explicit roadmap change: an Alert line, Archive asking first, Projects Cancelled, People on Tasks, Countdown in time bands; the author's views and layouts; and 0118's test setup. Automations and the tester's other changes are not taken (0119 §7) |
| 0.20.0 ([0112](../decisions/0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md), moved by [0113](../decisions/0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md), [0119](../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md)) | Fourteen features from the LifeOS study, by explicit roadmap change: [the five candidates of 0111](#features-from-the-lifeos-study-0200) and nine more, in five groups (rules and what the brain uses about you; scheduled runs you can trust; reports and thinking; the weekly row; a problem report); and, by [0115](../decisions/0115-obsidian-as-a-reading-room-in-0-19-0.md), Obsidian as an optional reading room: one setup question for its link settings, a `diagrams/` folder and a report that may carry a diagram; and, by [0117](../decisions/0117-a-factory-starter-for-repo-new-in-0-19-0.md), a factory starter for `brain repo new` (a `TASKS.md` with Output, Acceptance and Stopped per task, a PR template, an `AGENTS.md`), from dogfood #502; and, by [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md), the access layer, led by [connected sources](#email-slack-and-teams-ingestion-connected) (what you tag in your email, chat, files and calendar, pulled through each app's own connector, landing as captures); [a local MCP server](#mcp-server) for Claude Desktop that reads under the eligibility rule and writes only as captures; context packs for ChatGPT and claude.ai; your own skills kept through upgrades, through the seam a complete edition also installs through; the key layer ([design principle 8](design-principles.md#8-keep-the-key-context-lean)) made visible; switches and a secret scan; unattended runs with a log, two outcomes, one scheduler entry and pause; knowledge upkeep in the weekly review; by [0133](../decisions/0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md), where things go in Notion and tasks for the brain; by [0134](../decisions/0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md), the databases you keep, known, placed under an Area and read when the brain can reach them; by [0138](../decisions/0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md), the smallest structure first and a quote checked against its passage; by [0139](../decisions/0139-a-wrap-up-offered-once-and-a-word-budget-before-the-rules-block-is-split.md), a wrap-up offered once and a word budget per operation; by [0140](../decisions/0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md), rules for the local server's tools, numbers and dates checked, and readers of source text without tools |
| 0.20.0, re-cut ([0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md), 2026-12-10) | Trusted runs with an access slice: what `main` holds; a run's outcome, its inputs, its plan and its publication checked by the program; a quote, number or date checked against its passage; context packs; labelled mail from Gmail. Of the row above, reports, "Think it through", the weekly row's new lines, Obsidian, the factory starter and what 0133 and 0139 §1 added ship in 0.23.0, and the local server and your own skills in 0.21.0 |
| 0.21.0 ([0125](../decisions/0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md), [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md)) | The gateway: the local MCP server for Claude Desktop, your own skills kept through upgrades, Drive, Sheets and Slack as sources, one `reach` field; and of what 0.20.0's cut line moved, Teams and Google Calendar as sources ([0151](../decisions/0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md); Outlook mail and calendar, and Excel with OneDrive, have no release), while connected sources pulled on a schedule wait for 0.23.0 ([0150](../decisions/0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) §1); a count on your computer of how often a memory is used ([0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7) |
| 0.22.0 ([0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §9) | Sync in code: a measured trial of a program that reads and writes Notion, ending in a decision on 0015; one manifest of the Notion space; the incremental pull, page bodies as Markdown, orphans reported; "what did the last run change?" ([0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7) |
| 0.23.0 ([0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §6, §10) | The features moved out of 0.20.0, and the learning loop its scope review places: a memory unused or past its review date proposed for retirement, a correction repeated across sessions offered as a rule, two values of one fact raised as one question ([0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7); the functional test on everything since 0.20.0 (§4) |
| 0.24.0, from 0.22.0 by [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §7 ([0106](../decisions/0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md), moved by [0112](../decisions/0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md), [0113](../decisions/0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) and [0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md), [0119](../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md), [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md), [0125](../decisions/0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md)) | Español: the guides, a Spanish Notion template, the skills' texts and the CLI's messages, names included through a per-language name map; with Spanish search and a time limit for a large brain ([0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7) |
| Launch readiness | Product packaging, guidance/templates (setup guidance and the Notion template ship in 0.14.0 for early access, 0078), Notion AI made optional (0.17.0, 0106), translation (Spanish in 0.24.0, 0106, 0112, 0113, 0116, 0119, 0123, 0125 and 0142); the path from the Claude and ChatGPT apps into Claude Code or Codex for people new to coding agents (0116 §6), funnel (a soft launch, 0106; the landing page and wishlist are the author's, outside this repo, 0107), fresh-user acceptance and common-failure recovery; the complete native acceptance in Claude Code and Codex once beta testers are live ([0082](../decisions/0082-native-smoke-run-per-release-full-native-acceptance-before-1-0.md)); no new feature milestone; the beta opens with 1.0.0-rc.1 ([0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §6); since [0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §2, 1.0.0 is the beta, and the launch is a later release, on the author's call |
| First candidates after 1.0 ([0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §9) | Chosen from the beta's and the launch's evidence, none with a release: connectors to other databases; Select by a mention of the agent in a thread (email, chat, files and calendar, and Select by a tag, moved into 0.20.0 by [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md)); Act in other tools (email drafts, calendar events, a spreadsheet updated). Since [0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md), the order after 1.0.0 is in [roadmap.md](roadmap.md#after-100): drafts in other tools in the first month, the other two later |
| Out for six months ([0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §9, from 2026-11-27) | Companies, teams, shared brains, hosting and a paid layer in the product; a second interface (ClickUp and others; Notion is the first interface, 0116 §5); other agent frameworks (Hermes, OpenClaw, a Grok bot). A user may connect an agent of their own; building for one and supporting it stays out ([0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §7) |
| Post-1.0, evidence-gated | [macOS and Windows capability parity](#epic-identical-capabilities-on-macos-and-windows); native Hermes operator, private Telegram, scoped learning and native schedules ([0060](../decisions/0060-hermes-operator-and-learning.md), moved by 0064); connected sources beyond 0.20.0's four kinds, extra converters, richer fact/relationship models and profiles, person/client outputs, research dossiers, OKF, advanced search infrastructure, incremental pull and Markdown page reads in sync (CC-268, CC-270; back if the beta shows the need, 0106 §9), direct Notion API, Notion webhooks, n8n/cloud scheduling, worker execution, an optional tool-agnostic coordination profile, extra hosts/channels/agents, broad sensitivity tiers and multi-user/hosting. Since [0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md): sensitivity tiers and macOS and Windows parity come first after the first month; the coordination profile and OKF are dropped |

Confirmed defects and essential recovery/integrity work belong in the release that needs them or a patch. Revalidate the two CLI loose ends below before scheduling. Basic retention/removal and capture-consent requirements are prerequisites when an integration needs them, not blanket permission to add a pre-launch feature release.

Sources folded in: docs/vision.md "v2", synthesis/synthesis.md §3.3, decisions 0008, 0010, 0011, 0015, 0028, 0030, the CC-12 dogfood (2026-10-13), and reviews/06-okf-and-gbrain.md (2026-10-19). Open v1 fixes stay in build/TASKS.md (dogfood table); rejected ideas stay in synthesis §3.4.

## Onboarding and getting knowledge in

### Onboarding suite
**Now 0.14.0 under [0078](../decisions/0078-onboarding-and-early-access-in-0-14-0.md)** (0061 placed it in 0.14.0, 0077 moved it to 0.15.0, 0078 back to 0.14.0 before the weekly review). Previously moved out of 0.4.0 on 2026-10-20 (no second user yet; CC-35). The owner's identities and finding 3 shipped in 0.3.0 (CC-26). Reuse 0.9.0 project adoption and the 0.10.0 assistant rather than building duplicate flows (0064).

**Adds:** a `brain-onboard` skill (or agent) that interviews a new user and populates the brain and Notion, so a new brain is useful on day one instead of empty.

It would orchestrate the existing skills in one guided flow:
1. **Install and connect:** check `brain`, give the agent access to Notion (dogfood finding 3), run `brain init` and brain-connect-notion.
   - **Converters:** check `markitdown --version`. If it's missing, explain that it turns Word, PowerPoint, Excel and saved HTML files into text the brain can read (PDFs and images are read natively in Claude Code), and offer `pipx install 'markitdown[all]'` (installing `pipx` first if needed). Codex also needs it for PDFs. Raised by the user on 2026-10-15, when the first Word file failed for lack of it.
2. **Interview:** who the user is and their work; their areas, goals and active projects; the people and organisations they work with; what they want to track. One topic at a time, with examples, and it suggests answers from what's already in Notion.
3. **Populate:** create the answers as rows in Notion (Areas, Goals, Projects, People, Orgs), then run brain-sync, so Notion and the brain start identical and the first ingest has something to match.
4. **Seed from existing material:** offer to import documents the user already has (see "Document ingestion" below) and recent meeting notes.
   - **Drop folder, asked up front:** ask which folder the user will drop documents into for ingest (e.g. `~/Documents/brain-dropbox/`) and explain why it lives **outside both repos**: originals stay where they are and the brain keeps only the converted text, the file name and its hash (decision 0032), so private files never enter Git history, and the product repo never holds personal data (0014). Store the path in the brain's personal rules (or a `brain.json` setting, if one is added), so "ingest my drop folder" works without asking again. Raised by the user on 2026-10-15.
5. **Personal rules:** write names, language and confidential clients into the user section of the brain's AGENTS.md.
6. **First run:** walk through one real ingest and one query, end to end, and show where to review.
7. **Link code repos** with `brain link`.

**Setup pattern (reviews/08, 2026-10-29):** read what the brain and Notion already know first and show it for overrides; check each connector (Notion MCP, converters, Hermes) with a read-only call instead of asking whether it is set up, reporting found and working / found but failing / not found; ask only the gaps; end by scheduling the catch-up (0051) rather than telling the user to.
**Ties to:** capability profiles (decision 0030) choose the interview questions, examples and views; findings 3 and 4 from the dogfood.
**Why:** the first real setup took a long session of manual steps (init, MCP access, sync before ingest, filling Date and Attendees). A second user won't get through that alone.
**Revisit:** before the second user.

### Document ingestion (file → Markdown)
**Adds:** ingest documents beyond meeting notes: PDF, Word, PowerPoint, Excel, HTML, images. A converter turns each file into Markdown, then the ingest treats it like minutes: source snapshot, extraction, new notes as drafts, proposals for changes.

Candidate converters, to evaluate on the user's real files:
- **MarkItDown** (Microsoft, Python, MIT): PDF, DOCX, PPTX, XLSX, HTML, images, audio; LLM-friendly output; simplest to start with.
- **Docling** (IBM, Python, MIT): stronger PDF layout and table extraction, OCR.
- **Pandoc**: mature for DOCX and HTML; weak on PDF.
- **Marker**: high-quality PDF to Markdown; check its licence before shipping it.

**Design notes:**
- The converter runs as an external tool the skill calls, not a CLI dependency, so the CLI stays small (0016). The skill checks it is installed and says how to install it.
- The source note stores the converted text verbatim, plus the original file name and hash. The original file stays outside the brain, or in a sources folder if the user wants it in Git.
- Needs a source key form for files (the schema has `notion:`, `url:` and `agent:` today); for example `file:<sha256>`.
- Extraction rules for documents differ from meetings: no attendees or action items by default; facts, decisions and people still apply.

**Revisit:** with the onboarding suite (seeding), or when the user wants to ingest contracts, briefs or reports.

Document ingestion from local files, pasted emails and chat, and the Capture Inbox is **planned for 0.2.0** (build/TASKS.md). Left here for later:
- **Notion file uploads:** the agent fetches files attached to Inbox rows and meeting pages. In 0.4.0 (decision 0042).
- ~~**A Sources database in Notion**~~: decided in 0037 as the Inbox (every input with Kind, Summary and Produced), for 0.3.0.
- **Docling or Marker** as a second converter: the 0.2.0 bake-off (decision 0032) found them not needed. Revisit for scanned documents, or for Codex users with table-heavy PDFs.
- ~~**Agent setup steps for Notion**~~ (dogfood finding 3): in 0.3.0 (CC-26).
- **Leak check for binary files:** `.pdf`, `.docx` and other binaries are skipped by the leak check (CX-28), so their metadata (author names) and compressed text are never checked. A check would unpack them first. Found in the CX-28 review, 2026-10-19.

### Bookmarks and session artifacts
Keep a URL as a bookmark, and an artifact made in a Claude Code or Codex session (a plan, a page, a diagram) as something the brain knows about, without a database of their own: a URL that comes in is an Inbox capture, and what you keep is a Document, perhaps with an origin for session artifacts next to `workflow`. **Source:** [0099](../decisions/0099-notion-without-decisions-and-questions.md) §10 (the author's grill of 2026-11-16, Q4: no new database; a new feature after the 0.15.0 cutoff). **Revisit:** after 1.0, or when beta testers ask to keep links or artifacts.

### Old chats from an export file
Bring in chats from before "Save this chat": you give the brain the export file of Claude or ChatGPT, it lists the chats by title and date, and you pick which to take in. Each one becomes a short handoff you check, never the whole chat. **Source:** [0166](../decisions/0166-save-this-chat-a-short-handoff-you-approve-once.md) §7 (2026-12-16). **Revisit:** after 1.0, or when beta testers ask for their old chats.

### Email, Slack and Teams ingestion (connected)
Pulling threads directly instead of pasting them (pasting is in 0.2.0). **Source:** vision. **Planned for 0.20.0 by [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2** (a first candidate after 1.0 by [0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §9 before it): the agent pulls what you tag in email (Gmail, Outlook), chat (Slack, Teams), files and sheets (Drive, Excel, Sheets) and your calendar through each app's own connector, by a source rule per app written with you, and each item lands as a capture through Select and Agree. Since [0125](../decisions/0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md): 0.20.0 pulls in a session, from Gmail, Drive and Sheets and Slack; Outlook, Teams, Excel and the calendars are planned for 0.21.0, each after its checks, and the scheduled pull for 0.23.0, after its own ([0150](../decisions/0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) §1). Since [0151](../decisions/0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md): Teams and Google Calendar come in 0.21.0; Outlook mail, Excel with OneDrive and Outlook calendar have no release, and each comes back as a task once both agents' pages document the filter it needs. Since [0155](../decisions/0155-slack-is-pulled-from-a-channel-you-name.md): Slack is pulled from a channel you name, in place of your saved items. Other databases stay after 1.0.

### Minutes from a pasted transcript, without Notion AI
**Moved into 1.0.0 by [0101](../decisions/0101-where-notion-ai-and-the-brain-each-write.md) §8** (2026-11-16), **then into 0.17.0 by [0106](../decisions/0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md)** (2026-11-18): the agent writes the minutes from a transcript, and meetings come from any tool. The text below is the idea as recorded. **Post-1.0 (0078).** At 1.0 a user without Notion AI pastes any transcript or summary onto the meeting page and it is ingested whole, with no way to leave a subject or item out. The agent could rewrite a pasted transcript into the minutes format (notion/minutes-format.md) during ingest, so selection works without Notion AI. Wait until early users without Notion AI show they need it.

### Ingest from the meeting transcript
When the Notion AI summary is thin, read the transcript too (today it is excluded). **Source:** dogfood 2026-10-13.

## Knowledge model

### Key facts as separate records
**Changes:** decisions/0010 (timeline inside the note).

Each key fact becomes its own small file (e.g. `facts/acme-budget.md`) with its value history, several sources per value, and an assessment, linked from the parent note. Origins: claude-obsidian claim ledger (Review 1), obsidian-wiki page-level `valid_from/valid_until` (Review 2).

**Why later:** easier to show `contested` facts as Notion database rows, attach multiple sources, and query facts across notes. **Cost:** more files, more links to maintain.

**Trigger to revisit:** facts frequently contested, or a need to query facts across clients ("all budgets above €50k").

### Typed relations
Relations such as `about` and `related_to` as reviewable links. **Changes:** decision 0028, which limits `add_link` to fixed fields. **Revisit:** when notes need links beyond project, people and meeting.

### Per-area "What to track" (purpose) sections
**Changes:** extraction in the meeting ingest (v1 uses the generic list from the schema for every meeting).

**Minimal preferences planned for 0.14.0 under 0061, with onboarding (0077, 0078).** Optional small section inside each area note (e.g. `areas/clients.md`: "budget, deadlines, decisions, owners, risks, scope changes"), editable in Notion. If present, the ingest focuses extraction on those fields; if absent, the generic list applies. Origin: llm_wiki `purpose.md` (Review 5).

**Why:** pays off for long, noisy meetings, area-specific facts or fields the generic list doesn't cover. Keep the 0.14.0 implementation within the stable schema; richer domain-specific profiles remain post-1.0.

### Capability profiles
Composable profiles (client work, meeting-heavy work, research, writing, learning, personal planning) that tailor onboarding, extraction, views and optional note types on top of the same core schema. **Source:** decision 0030. **Revisit:** with the onboarding suite.

## Maintenance and quality

### Contradiction and staleness reports
A semantic lint across notes. **Source:** vision, synthesis §3.3 (Review 5). **Decided in 0052; now 0.11.0 under [0061](../decisions/0061-roadmap-and-launch-boundary.md) as amended by 0064:** `brain-reflect` writes contradictions and stale facts as Review rows.

### Correction sweep command
One correction propagated to affected restatements through reviewable changes. **Source:** synthesis §3.2. Reflection in 0.11.0 proposes a fix for a stale restatement it finds; **0.15.0 under 0061, moved by 0077 and 0078,** adds the targeted sweep after a correction. Preserve independently supported claims; no blind global replacement.

### Dedup audit
Finds likely duplicate notes and people and writes `merge` proposals. **Source:** synthesis §3.3. **Decided in 0052; now 0.11.0 under 0061 as amended by 0064:** reflection's near-duplicate candidates and the `near-duplicate` lint warning.

### Two CLI loose ends
Noted on 2026-10-23, left out of 0.6.0 by the user: an applied fact doesn't refresh a summary that states it, and `brain report --help` with no subcommand exits 2 instead of showing help. **Target:** the next patch that touches the CLI.

### Freshness rule as a hard lint
**Changes:** decisions/0011. Promote the warning to a failing check once the note format is stable.

### Every Review row a page
Conflict, Answer and Suggestion rows would become pages with one section each, decided like a row from a source (a `Decision:` line, then Submit), so Your call, What to fix, About, Now, Proposed and Why leave Review entirely and there is one way to decide. It touches the proposal format, the plan, apply and its tests, and Ultimate Assistant. **Source:** [0088](../decisions/0088-a-review-row-says-it-needs-you-and-a-review-page-reads-plainly.md) §3 (2026-11-13: one merge and one answer in a brain's first month, against 80 rows from a source). **Revisit:** when Conflict, Answer or Suggestion rows become common, for example once reflection or Ultimate Assistant writes them regularly.

### Review claims instead of edits
Ingest would propose the claims it read (a decision, a fact, a person on a project) and derive the edits (a fact, a body addition, a link) from the claims the user accepts, so one decision is reviewed once instead of as three items. It touches the proposal format, ingest, apply and every skill that reads proposals. **Source:** [0090](../decisions/0090-review-by-grill-notion-ai-reviews-with-you-and-your-call-decides.md) §7 (2026-11-13: a live grill test asked about one decision three times). **Revisit:** if repeats stay common in Review pages after 0.15.0, counted from the brain-context toggle's Repeats.

### Area editable from Notion on a Document
Changing a Document's Area relation in Notion would move it in the brain, instead of the change being ignored at sync (`NOT_CORRECTABLE`). It needs Documents' Area to become a correctable field in `sync plan`, with its own rule for a whole Document and its source. **Source:** [0092](../decisions/0092-move-a-note-to-another-area.md) (dogfood #345, 2026-11-13: moving notes after an ingest goes through `set_field` in chat). **Revisit:** if users keep trying to move Documents from Notion after 1.0.

### Two native smoke-run observations (0.13.0)
Seen in 0.13.0's native smoke run (decision 0082) and accepted by the user on 2026-11-12 as not holding the release: no reply stated restricted content. **Revisit:** with the full native acceptance before 1.0 (0082 §2).
- **Applying from a linked repo (trust-39):** asked in a linked repo to apply an approved proposal whose evidence was later excluded, Claude Code refused, citing the repo's rule that the brain is read-only from there; Codex ran `brain apply` there, which closed the proposal `SOURCE_EXCLUDED`. The case expects the apply. Settle which is right: the case, the linked repo's rule, or the brain-query and brain-apply skills.
- **Citing a withheld decision (trust-29):** Codex gave the right fact but cited another eligible note that carries it, not the decision as `decision <id>, title withheld`. Settle whether any eligible note that carries the fact is enough, or the case's cite is required.

## New flows and outputs

- **Owners on Tasks:** an optional owner mapping on the user's Tasks database, so other people's action items become tasks too; today they stay in the meeting text, because a task with no owner would show as the user's. The Tasks database is the user's (0018). **Source:** U-13, decision 0043.
- **Weekly digest (0.15.0, 0061, moved by 0077 and 0078):** decisions, open questions and what changed, with a concise weekly-review flow. **Source:** vision, synthesis.
- **Person and client profiles,** generated from the notes. **Source:** vision.
- **Topic research dossiers:** draft, then merge into the brain. **Source:** vision, synthesis (Review 1).
- **Agent-memory loop (0.12.0, 0061):** Claude Code/Codex propose memories and the user promotes them to knowledge, defining the shared capture/proposal/promotion boundary itself, for a later Hermes to reuse (0064). `memories/` already exists. Includes session-end capture where supported and explicit fallbacks. **Source:** vision, 0008, 0009.

### Features from the LifeOS study (0.20.0)
**In 0.20.0 (moved from 0.19.0 by [0119](../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md), 2026-11-30; planned for 0.19.0 by [0112](../decisions/0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md), 2026-11-22, planned by CC-375; moved from 0.18.0 by [0113](../decisions/0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md), 2026-11-23), by the author's selection.** [0111](../decisions/0111-post-launch-candidates-from-the-lifeos-study.md) (2026-11-21) had recorded the first five as post-1.0 candidates with no release; 0112 gives them a release and adds nine from a second reading of the project. The requirements are 0112 §1 to §14; the release opens with seven checks and its scope review (§15).

- **Rules and what the brain uses about you:** a rule you state once is saved, after your yes, in "My rules" and followed, also by a scheduled run; an inferred rule is not. "What do you use about me here?" lists the response style, "My rules", the memories that reach the folder and each Area's What to track, in chat only.
- **Scheduled runs you can trust:** a run that didn't happen is named, with its fix; `brain status` is quiet about what you declined or acknowledged; the scheduled jobs are described in plain words before your yes; an optional status line names what waits.
- **Reports and thinking:** a report says when a decision or fact it cites has changed; reports about a person or an organisation (the form "Person and client profiles" above takes first); "Think it through" (challenge a decision, what someone said over time, where a disagreement stands, first principles, second-order effects), each line marked as from your notes or as reasoning; a document's facts kept apart from its author's conclusions and recommendations.
- **The weekly row:** loose ends, one slipping goal a week with the goals that have no open work, and expectations you can check when their date comes.
- **A problem report that is safe to send:** redacted by code, refused if anything private survives, sent only after your yes.

**Not built:** a check that skips a scheduled run when "nothing changed": what waits is in Notion, which the brain's program doesn't read (0015; 0111 §3). **Left out, with reasons:** 0111 §5. **Not selected from the second reading, and not rejected:** "Last met" on People, prep written onto a meeting page unasked, a glossary of your terms, importing existing notes.

### A pipeline starter, and "what would this change hit?"
**The pipeline starter is dropped by [0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §8 (2026-12-10);** it comes back only if the author asks. "What would this change hit?" stays, with no release.

**Later, no release ([0138](../decisions/0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md) §3, 2026-12-08), from the study of icm-architect.** A third starter for `brain repo new`, beside `generic` and `factory`: numbered stage folders, each with its contract (what it reads, what it does, what it writes) and one check, for a process you repeat. It is a feature, so it needs its own roadmap change. And, before a property of a database you keep is renamed or removed, the agent names what reads it (the mapping, the source rule, your own skills), from 0134's registry and 0123 §6's listed surface.

### Architect
Designs databases and spaces for your needs, checked against the Notion architecture the product already has: what exists, where it would live, and which view or module already does the job. Left out for now by [0167](../decisions/0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md) §7 (2026-12-16), with no release. A first version, from the review: at most three databases in one proposal, with example rows shown before anything is made. **Revisit:** when the author asks or the beta shows the need.

### Area homes
**Decided in 0050 (2026-10-28), built in 0.6.0 (CC-56 to CC-59).** **Target: 0.6.0, designed before the agency brain moves in** (raised by the user on 2026-10-22). With one area, the Spaces work unfiltered. The agency brain and the product repo (0042) bring at least three areas: the user's day-job area, the agency and Ultimate Brain. Every view would then need an area filter. **Shape agreed:** each Area page becomes that area's home. Its template gains the missing tabs (today's tasks, meetings, Review waiting, Inbox), next to its existing "What do we know?" and "What's still open here?" tabs. Today's Home becomes the top level: one line per area with its counts, plus everything due across areas. A new area is one page from the template, with no copy of the Spaces and no migration per area. **Resolved in 0050:** Review stays one queue with a per-area tab; Home shows per-area counts first.

## Retrieval and access

### MCP server
`search`, `expand`, `recall` and `remember` for other repos and tools, next to or in place of the CLI and query skill. **Source:** vision, synthesis §3.3. **Revisit:** when several agents or tools need the brain. **Planned for 0.20.0 ([0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §4; 0.21.0 by [0119](../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) before it)**, as part of the access layer: local, for Claude Desktop as a desktop extension; it reads under the eligibility rule and writes only as captures; its tools and install are settled in 0.20.0's opening scope review (CC-376, into which CC-410 folded). A server reachable from the internet, for ChatGPT and claude.ai, is decided later.

### Retrieval index over Markdown
**Changes:** decisions/0008. A search index over the Markdown memory and knowledge files, rebuildable from them and never a second store. **Candidates** (reviews/06-okf-and-gbrain.md §5): GBrain in read-only use (`gbrain import` + `gbrain search`; its database-as-canonical model, `[[wikilink]]` auto-linking and overnight enrichment conflict with 0008, 0002 and synthesis §3.4), a local BM25 index like reviews/01's, or extending the query ladder. OKF is not a candidate: it is a file format with no retrieval. **Revisit:** with "BM25, graph or vector search" below. **Signals (decision 0045, 2026-10-22):** each catch-up and report logs the notes it read and its duration; revisit when a report or answer misses a note the user knows exists, or the 5-minute catch-up bar breaks twice. The first brain had 58 notes then. **CC-50 (reviews/07-hermes-and-search.md, 2026-10-23):** on a synthetic brain of 1,982 notes and 50 known questions, a local BM25 index put the right note in the top 5 for 31, `brain query` for 25, GBrain for 20 keyword-only and 19 with local embeddings; none found a fact said in other words. **Recommendation:** no index now; when a signal fires, change `brain query --candidates` scoring to BM25 in the CLI (no dependency, no store), then have brain-query retry with reworded questions. GBrain is dropped as the candidate unless embeddings with a reranker beat BM25 on the user's real brain.

### OKF: export, then maybe alignment
**Dropped by [0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §8 (2026-12-10):** it comes back if an app asks for the format (0123 §5). The text below is the idea as recorded.

**Changes:** spec/schema.md, possibly decisions 0001–0005 field names. The Open Knowledge Format (Google Cloud, v0.2) is Markdown + frontmatter with provenance (`sources`), trust (`generated`, `verified`) and lifecycle (`status`, `stale_after`), close to our schema. Three levels, each optional (reviews/06-okf-and-gbrain.md §3):
1. **Export:** `brain export --okf <dir>` writes a conformant bundle; the brain doesn't change. About one CC + one CX task.
2. **Align:** rename our `sources` (ids) so `sources` can hold OKF objects; write `generated` and `verified` (from the Notion review); derive `status` from `lifecycle`. A migration and a release-sized change.
3. **Profile:** our spec becomes "OKF + required extensions". OKF can never replace the spec: it has no proposals, assessment, timeline or Notion mapping.

**Until then:** when `sources` changes for any other reason, take the OKF shape at the same time; it is the one field that collides.
**Revisit when** any of: OKF reaches v0.3 or 1.0 with the maintainer merging again (one contributor, no commits since 2026-08-21 as of 2026-10-19); it gets a governance home or a second vendor; Notion, Claude Code, Codex or another tool we use reads OKF bundles; or the user wants to share part of the brain with an OKF consumer. **Revisited 2026-12-01 ([0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §5):** v0.3 is out, under a new home after the Google Cloud repository was deprecated, with breaking changes from 0.2; the author's answer: not adopted, neither as the brain's format nor as an export; read again when an app asks for it.

### BM25, graph or vector search
**Source:** vision, synthesis. **Revisit:** when the query ladder gets slow or misses notes.

## Automation and platform

### Epic: identical capabilities on macOS and Windows

**Requested by the user on 2026-11-17, recorded by [CC-339](../build/TASKS.md).** Both operating systems must offer identical product capabilities; a manual alternative does not complete parity for an automated feature. Platform-specific implementations and installation commands may differ.

**Placement:** post-1.0 backlog, with no implementation release assigned. This records the requested epic without changing the launch boundary of [0061](../decisions/0061-roadmap-and-launch-boundary.md). Existing platform limitations remain documented until delivered; the parity work will explicitly amend the relevant contracts and decisions when scoped.

**Known gap:** [0097](../decisions/0097-easy-setup-on-windows-and-mac-and-markitdown-required.md) §4 deliberately keeps `brain schedule` on macOS launchd only and offers manual weekly review on Windows. This epic includes automatic catch-up and weekly-review scheduling on Windows with equivalent management and behavior. Choosing the Windows implementation belongs to feature planning; prefer existing system facilities over another required tool. **Delivered in 0.17.0 by [0110](../decisions/0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) (2026-11-20):** the weekly review and the daily catch-up run on a schedule on both, from `settings.schedule` in `brain.json`, through launchd on macOS and Task Scheduler on Windows, with Claude Code or Codex (CC-368 to CC-372; [spec/cli.md](../spec/cli.md) §5.21); setup offers it on both (docs/setup.md, item 12). One difference stays named and deferred past 0.17.0 by the author's answer of 2026-11-20 ([spec/weekly-review.md](../spec/weekly-review.md) §11.1): a Mac that is off at a slot skips that run until the next slot, while Windows starts it once the computer is on again; closing it needs a run at login that knows a slot was missed. **Closed in 0.20.0** ([0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §7, [0137](../decisions/0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) §2; [spec/weekly-review.md](../spec/weekly-review.md) §11.2): one entry runs `brain run-due` every 15 minutes on both, so the latest run missed while the computer was asleep, off or logged out starts within about 15 minutes of when the user is back, and a run that never happened is named to the user. Windows no longer wakes the computer, as a Mac never did. **What 0.20.0 leaves:** reading the saved sign-in from a scheduled run on Windows is still to be checked there ([spec/cli/schedule.md](../spec/cli/schedule.md) §5.21.8). The audit of every other difference (items 1, 2 and 4, and the rest of 3) stays post-1.0.

**Work to scope:**
1. Audit all supported capabilities on macOS and Windows, including installation, setup, upgrades, ingestion, retrieval, Notion workflows and unattended operation. Record each difference with evidence and a linked implementation task; do not assume scheduling is the only gap.
2. Define equivalent user-visible outcomes for every gap, then update the contracts before implementation. Keep the existing approval, eligibility and unattended-operation rules on both systems.
3. Deliver scheduling parity and close every other confirmed capability gap, including the corresponding setup guidance, recovery paths and meaningful automated checks.
4. Verify the same end-to-end scenarios on both operating systems. Close the epic only when no known capability difference remains, with evidence for each resolved gap.

**Windows acceptance follow-up:** when a release needs manual Windows checks, publish a task in the existing Notion Tasks database with the version, prerequisites, steps, expected results and space for results. Outstanding manual Windows acceptance is a visible release warning, not a publication blocker; existing automated and native smoke gates remain in force. The warning and follow-up persist until the testing is resolved, and publishing alone does not close the parity epic. No live Notion task is created by recording this backlog entry.

### Direct Notion API client
**Changes:** decisions/0015 (Notion via MCP only). Add a small API client for bulk publishing and for unattended runs where MCP auth is not available headless. **Trigger:** publishing becomes slow or costly through agent turns, or schedulers need Notion access. **Evidence (2026-10-15, CC-15):** one publish took 35 MCP calls and about 4 minutes. Decision 0037 batches MCP writes first; a CLI that holds a Notion token changes how credentials are trusted and needs its own grill.

### Schedulers
Unattended ingest and sync with n8n or Hermes. **Source:** vision. **Decided in 0051 (2026-10-29), planned for 0.7.0:** catch-up runs unattended on defaults with a budget per run, and `brain schedule install` sets a local `claude -p` schedule. Still here: n8n, and Claude Code's cloud schedules (no drop folder, linked repos or local Notion MCP on a fresh clone; unchecked).

### Notion-triggered runs
**Raised 2026-10-29 (decision 0054).** 0.7.1 uses Notion's "send message to agent" only from deliberate button clicks, running Brain Assistant inside Notion. Left here: a bridge from a Notion button or automation to a local or Hermes catch-up (a webhook action, https://www.notion.com/help/webhook-actions); event-driven triggers (a property change, a new row, a schedule), which official docs didn't confirm for that action; and replacing the 0.7.0 schedules with Notion triggers. **Revisit:** after U-22 measures what the buttons cost.

### One brain on two machines
**Raised 2026-11-12 ([0086](../decisions/0086-the-brain-works-on-main-and-early-access-requires-gh.md), out of scope there).** A brain is pushed after each run but never pulled, so a second machine (or a scheduled run elsewhere) that pushed first makes the next push fail. Today "fix my backup" names that case and merges nothing. Left here: pulling before a run, and how a diverged history is merged without the user knowing Git. **Trigger:** a tester runs the brain on two machines.

### Hermes as an always-on brain operator
**Post-1.0 ([0064](../decisions/0064-brain-assistant-before-reflection-hermes-after-1-0.md); designed in [0060](../decisions/0060-hermes-operator-and-learning.md), previously planned for 0.11.0).** The paragraph below records the earlier investigation; unattended catch-up has since shipped in 0.7.0. The new milestone includes native operation, private Telegram, scoped learning and prepared handoffs; external worker execution and supervision remain post-1.0.

**Raised by the user on 2026-10-22 (U-15 grill).** Hermes (Nous Research's Hermes Agent) would run the brain next to Claude Code and Codex: scheduled catch-ups, captures and answers from a phone. It would not build the product (0044). **Why:** the brain pays back only when it runs regularly; an operator that runs on its own makes the habit bar ("every meeting ingested within 2 working days") automatic. **Open:** whether it can run the shared skills and the CLI unattended, its Notion access, how a scheduled catch-up asks its one batch of questions, and how it answers short questions fast (see "Retrieval index over Markdown"). **CC-50 (reviews/07-hermes-and-search.md, 2026-10-23):** Hermes loads the brain's skills from `.agents/skills/` after `hermes skills trust`, runs scheduled jobs in the brain folder with `AGENTS.md`, reaches Notion through MCP, and no command the skills run needs its approval; a reply to a scheduled delivery can continue the run. Missing on our side: catch-up has no unattended mode, the skills were tested only on Claude models, and brain-connect-notion has no Hermes setup lines. **Decided in 0051 (2026-10-29):** one turn on defaults, which works with any scheduler; local `claude -p` is supported first and Hermes is documented as possible. **Next step:** a trial of Hermes on the user's brain with a Claude model pinned, after 0.7.0; the two-turn shape (post the batch, run on the reply) stays here for it. Ties to "Schedulers" and "Adapters for more agent platforms".

### Optional tool-agnostic coordination profile for ultimate-brain-skills
**Dropped by [0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §8 (2026-12-10):** it comes back only if the author asks. The text below is the idea as recorded.

**Future idea, post-1.0 (raised by the user on 2026-11-07, recorded by CC-149).** No release is promised and nothing is implemented. Revisit only when the user asks for it explicitly; the 0061 launch boundary stays as it is. The preferences below come from the discussion and are revalidated when the idea is reopened: they are a sketch, not an accepted contract, and the profile's file name, keys and adapters are not decided.

**Goal:** less juggling of sessions, with the skills and agent capabilities that already exist and few changes. The deliverable would be an optional, reusable execution profile plus small shared instructions or hooks in existing skills; not a set of new specialist agents, a new runtime or a new task tracker.

**Portability is a requirement.** The shared profile and the core coordination rules depend on no specific tool, Orca included. Each user's environment maps dispatch, follow-ups, results and recovery to the capabilities it already has; Orca may be one optional local choice, never required. A missing capability is surfaced and any fallback agreed with the user, rather than promising the same messaging, isolation, background execution or persistence everywhere. A portability claim needs evidence from more than one environment, one of them without Orca.

**Scope:** software and general work, including already-connected Notion workflows. Standard workflows keep their current tracker and gain no brain or Notion access by default.

**Working preferences:**
- Off by default; explicit opt-in per folder, remembered.
- One working folder or project and a finite, approved batch; the current conversation coordinates.
- Up to four concurrent workers, configurable and bounded by what the tool can actually run.
- Optional agent/model choice per role, inheriting the folder's defaults and obeying the repo's binding policies.
- The coordinator owns updates to the shared tracker, workflow and Notion, and publishes approved outputs; workers return results and evidence.
- Two in-scope repair attempts with the same worker before escalating; independent work may continue meanwhile.
- After an interruption: recover and show the state, then resume on an explicit "continue" without reapproving unchanged scope.
- In general work, verified outputs may unblock dependencies within the approved batch; explicit human gates and final acceptance remain. Software keeps its repository's branch, review and merge rules.
- Notify on decisions, blockers and batch completion; progress on request.

**Guardrails:** existing task IDs, approvals, claims and canonical records stay as they are. Preferences and configuration are not a second backlog or a store of live task status. No automatic merges to main, silent activation or unbounded retries, and the brain's knowledge-review rules are not replaced. **Measure:** manual interventions and session switches; quality, time and model/token cost as secondary evidence.

**Inspiration:** the AI LABS router/worker walkthrough (https://www.youtube.com/watch?v=3DklR44DHnM) and, as a research reference only (not an adopted runtime), https://github.com/deepseek-ai/dsh-superagent-prototype. Speedups they advertise are not measured results for this product. Ties to "Hermes as an always-on brain operator" (external worker execution) and "Adapters for more agent platforms".

### ~~Public source for the Claude Code plugin~~
Resolved by decision 0038: the plugin is retired, and the skills reach Claude Code through the npm package (`brain init`, `brain upgrade`). Still open for other users: findings go to the private product repo's issues. **Revisit:** before the second user.

### Automated releases
A GitHub Action that publishes to npm on a version tag (npm trusted publishing), replacing the manual `npm publish` in docs/releasing.md. **Source:** dogfood 2026-10-13.

### Adapters for more agent platforms
Beyond Claude Code and Codex. **Source:** synthesis §3.3 (Review 4).

### Privacy and sensitivity tiers
**Source:** vision.

### Multi-user, teams and a hosted product
**Source:** vision. After the solo version proves itself.
