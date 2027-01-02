# Sentina PCS — Product Vision

**Status:** Agreed in grilling session, 2026-10-11; the goal, the user, the loop, the interface and the business boundary set by [0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) (2026-11-27). Refines [brief.md](brief.md); where they differ, this file wins.

## Goal

**Sentina PCS**, the Sentina Personal Context System, is a **personal context system** ([0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §1): one trusted memory you own, which every agent and tool you use reads from. Sources and factories plug into it. It never becomes the place where work is run: tasks stay in Notion, code stays in repos. For one person's work and life (consultants, founders, project managers, researchers), it gives their AI agents persistent, trustworthy context and gives them reliable retrieval of what they know. "An operating system for work" is not the product's description.

Built for the author first (dogfooding), structured so it can become open source.

## Moat

1. **Trust:** every claim is sourced and versioned; contradictions are surfaced, not silently resolved.
2. **Ownership:** plain Markdown in Git, no lock-in, works with any agent.
3. **Agent-native:** usable from any repo by Claude Code or Codex.

The "wow" is that it maintains and synthesizes itself. Tasks and project management are not the moat: Notion already owns them.

## User

- **Target ([0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §6):** one person, widening by access. Now: solo professionals who already use Claude Code or Codex, and people already exploring Claude or ChatGPT who need the push into Claude Code or Codex, so setup and the guides take them from the app into the Claude Code desktop app or Codex. Next: people who stay in the Claude or ChatGPT apps, reached through the access layer. Not now: companies and teams. (Until 0116: technical users, with semi-technical users a stretch goal.)
- **Who they are, and where they work ([0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md), 2026-12-10):** CEOs, project managers and other knowledge workers, each with their own brain. The product manages their context, wherever they use it: coding agents, the Claude and ChatGPT apps, or an agent of their own.
- **Daily experience:** agents use the brain without the user looking; capture is effortless. The user reads the brain in Notion, decides what it takes in during the agent session (since 0.16.0, [0096](../decisions/0096-one-place-to-decide.md)) and asks on demand.
- **Scope:** any life area, personal or professional, organized with PARA.
- **Since 0.8.0 ([0055](../decisions/0055-domains-capture-and-review.md)):** optional Domains, off by default, group Areas around PARA; selected subjects and items determine what enters the brain, and editable Review shows the exact changes the user accepts. Reflection follows in 0.11.0 ([0064](../decisions/0064-brain-assistant-before-reflection-hermes-after-1-0.md)).
- **Capture sources (priority):** 1) agent sessions, 2) meeting notes, from Notion or any tool, 3) URLs and docs, 4) Notion quick captures. From 0.20.0, email, chat (Slack, Teams), files and calendar: what you label in your mail, or put in a place you name (a Drive folder, a Slack channel, a Teams channel or chat, a Google calendar; [0151](../decisions/0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md), [0155](../decisions/0155-slack-is-pulled-from-a-channel-you-name.md)), pulled by your agent through the app's own connector ([0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2); Gmail in 0.20.0, Drive, Sheets and Slack in 0.21.0 ([0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §5).

## The loop ([0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §2, §3)

**Capture → Select → Agree → Act → Find & share → Maintain**, and Maintain's suggestions come back as captures.

| Stage | Today | Later (no release) |
|---|---|---|
| **Capture:** information arrives from where you already work | meetings from any tool, documents, web pages, agent sessions, the Inbox | email, Slack, Teams, spreadsheets, other databases |
| **Select:** you say what the brain may take, what still needs work and what to skip | a row marked Ready, the subjects and items ticked in the minutes | a tag on an email, the agent mentioned in a thread |
| **Agree:** the agent proposes, brings conflicts and asks; you agree what goes in | the catch-up by subject, conflicts in the session, Grill me | more options during the session |
| **Act:** the updated context becomes work in your tools | tasks, projects and goals in Notion | email drafts, calendar events, a spreadsheet updated |
| **Find & share:** you and your agents find what is known, and share it | cited answers, reports, Notion pages, Obsidian as a reading room | decks, diagrams and artifacts shared with colleagues |
| **Maintain:** the brain stays clean and compact | the weekly row, its clean-up with an undo, reflection | idle documents, stray properties, suggestions |

You decide twice: at Select, what the brain may read, and at Agree, what it keeps. Only Agree and Maintain write to the brain; Act and Find & share read from it. Nothing already in the brain changes without your yes; what you say yourself goes in as `reviewed`, and other new notes apply as `draft` (0003, 0196), and the clean-up's mechanical part runs alone with an undo (0110).

**The access layer** is how agents and apps reach the brain. Today: Claude Code and Codex, through the CLI and the skills, and Notion. For adoption, in 0.20.0 ([0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md); 0.21.0 by [0119](../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) before it): connected sources (what you tag in your email, chat, files and calendar, pulled through each app's own connector), a local MCP server for Claude Desktop, context packs for Claude and ChatGPT, and your own skills. Since [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md), in two steps: context packs and labelled mail from Gmail in 0.20.0, and the local server, your own skills and the other apps in 0.21.0, the gateway. The context packs and the local server were retired in 0.26.0 ([0194](../decisions/0194-what-leaves-in-0-26-0.md)): an app reads the Notion space with your guide. Later: other agent frameworks (Hermes, OpenClaw, a Grok bot). An app reads through Find & share, under the eligibility rule, and writes only through Capture.

**The key layer** ([design principle 8](design-principles.md#8-keep-the-key-context-lean)): each active Area and Project's state, My rules, the people you work with now and your approved memories are kept compact and reviewed in the loop; sources, research, files, finished work and long reports sit underneath, kept and searchable but not loaded by default.

**Notion is the first interface, not the product** ([0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §5). It was chosen because modular views and databases are quick to build there. Later the brain may be used from other tools, or from one the user builds on the access layer. Until then: knowledge and decisions live in Git, what is specific to Notion stays in the skills, the template and the migrations, and the CLI never depends on Notion.

## The business boundary ([0116](../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §10)

This repo is the open-source core of Sentina PCS, published by Sentina under MIT, in English and Spanish chosen by one setting, with everything one person needs for the whole loop. A complete edition (more skills, features and use cases) is a separate, private package that installs on top through the seam 0.20.0 builds for your own skills, never a fork. Nothing released in the core moves to it. Entities, offers and pricing live outside this repo. The test for each feature: if one person's trusted loop needs it, it is core.

## Design principles

[Product design principles](design-principles.md), adopted in [0104](../decisions/0104-product-design-principles.md) and extended by 0116 with §8, keep the key context lean, govern features from ideation to release. They guide lean design, the information lifecycle, Notion and tool reuse, user effort, agent-first operation and identical macOS/Windows capabilities; the document names the evidence required at each development stage.

## Architecture decisions

| Topic | Decision |
|---|---|
| Canonical store | Markdown + Git; a private GitHub copy is the only backup, and the user may go on without it since 0.26.0 |
| Structure | Hybrid PARA: `projects/`, `areas/` hold actionable containers (brief, status, open decisions); a shared knowledge layer (people, orgs, concepts, decisions, sources) is linked from them and outlives projects; finished containers move to `archive/`, their knowledge stays |
| Trust granularity | Per note by default (sources, status, supersession). Decisions and key facts (budget, owners, deadlines) get their own records with history, e.g. "€50k → €80k, 3 Dec, per meeting X" |
| Agent sessions | Agent proposes candidate memories; user approves in chat when present; otherwise the question waits for the next session ([0096](../decisions/0096-one-place-to-decide.md); the Notion review queue before 0.16.0) |
| Notion inbound | Meeting notes and a capture inbox; plus creation of new areas, goals, projects, people and orgs (amended by decision 0021) |
| Notion outbound | Curated types: projects, areas, people, meeting summaries, generated outputs; decisions and open questions inside the project and area pages since 0.16.0 ([0099](../decisions/0099-notion-without-decisions-and-questions.md)), as rows before it (and the review queue until 0.16.0, [0096](../decisions/0096-one-place-to-decide.md)). Raw sources and agent memory stay in Markdown |
| Notion edits | Published bodies are read-only and regenerated. A small set of human-owned properties (e.g. status, priority, tags) syncs back. Corrections go through the agent session ([0096](../decisions/0096-one-place-to-decide.md); the review queue before 0.16.0), and since 0.16.0 an edit to a brain-owned value is asked there before the brain takes it, because the brain can't tell your edit from an AI's ([0101](../decisions/0101-where-notion-ai-and-the-brain-each-write.md)). Since 0.26.0 such an edit can come in with an undo ([0191](../decisions/0191-your-edits-in-notion-count-with-an-undo.md)) |
| Generated outputs | Derived views (project brief, decision log, digests), regenerated from canonical records with source links, never hand-edited, safe to overwrite in Notion. Narrative that exists nowhere else lives in a canonical note the output pulls from |
| Action items | Written to the user's Notion tasks database with a link back; Markdown keeps only the reference |
| Agent memory | Global preferences, clients, decisions live in the brain. Repo-specific conventions stay in that repo's CLAUDE.md / AGENTS.md |
| Access from other repos | v1: global skill/CLI (query + propose). From 0.20.0 ([0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md); 0.21.0 by [0119](../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) before it): connected sources, an MCP server for apps, reading under the eligibility rule and writing only as captures, context packs for Claude and ChatGPT, and your own skills; since [0142](../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md), packs and Gmail in 0.20.0 and the server, your own skills and the other apps in 0.21.0. The context packs and the local server were retired in 0.26.0 ([0194](../decisions/0194-what-leaves-in-0-26-0.md)): an app reads the Notion space with your guide. |
| Runner | v1: on demand. Later: n8n or Hermes Agent (Nous). Notion agents: optional, bounded and measured, for deliberate button clicks only (decision 0054, 2026-10-29; was "rejected on cost") |
| Privacy | Everything flows (Git, Notion, cloud LLMs) in v1. Sensitivity tiers later |

## Permanent rules (never, from brief)

- No unrestricted bidirectional Notion sync.
- Obsidian is never required (it may be used as an optional viewer).

## v1 scope

**Loop:** Notion meeting note → ingest → Markdown summary, decision records, fact updates, open questions/risks, contradictions with existing knowledge; action items → Notion tasks.

**Outputs:** meeting summary, project brief, decision log.

**Planning layer (added 2026-10-11, decision 0020):** goals and their measures are part of v1, because planning is a key part of a second brain for the target user. See decisions/0020.

**Success criterion:** for 2 weeks, every Notion meeting note is ingested with one command; Claude or Codex in any repo answers "what did we decide with client X and why?" with a citation to the meeting; Notion shows a project page and decision log the user trusts.

## Roadmap

The pillars, what the product does today, the releases to 1.0.0 and what follows are in [roadmap.md](roadmap.md), since [0145](../decisions/0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) (2026-12-10). The beta opens after 0.26.0, once people who start from nothing have installed it on their own computers, and 1.0.0 follows it ([0163](../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md)); full production comes later, on the author's call. How the releases before it were decided is in [decisions/](../decisions/) and the log of [build/TASKS.md](../build/TASKS.md). Parked ideas are in the [backlog](v2-ideas.md).

## How to evaluate reference repos

Judge each component by how much it helps build the v1 loop and outputs, then v2:

1. Meeting/source ingestion into structured notes (summary, decisions, facts, questions, contradictions).
2. Decision and key-fact records with history and supersession.
3. Hybrid PARA structure with a shared knowledge layer, stable IDs, links.
4. Derived-output generation (brief, decision log) from canonical records.
5. Agent retrieval from other repos (skill/CLI, later MCP).
6. Propose → approve → apply flow, decided in chat ([0096](../decisions/0096-one-place-to-decide.md); a Notion review queue before 0.16.0).
7. v2 flows: research, profiles, digest, maintenance reports, memory proposals.
