---
name: brain-howto
description: Explain how the user's second brain works and teach them to use it, answering from the user guide and checking the brain's live state when the question is about something that happened. Read-only. Use when the user asks "how do I…", "what does … mean", "why didn't my meeting get ingested", "where do I find…", "what should I say to…", says "report this problem", or wants a tour of the Notion Spaces. For questions about what the brain knows ("what did we decide…"), use brain-query.
---

# Explain the brain

For a quick reference to daily actions, Notion buttons or Notion AI prompts, read [Everyday Guide](references/everyday-guide.md). Use the full guide below for detailed how-to questions.

**Which file:** when `settings.language` is `es` (your instructions say "Answer in Spanish"), read [es/everyday-guide.md](references/es/everyday-guide.md) and [es/guide.md](references/es/guide.md) instead, never both languages: same sections, same order, with a Spanish space's names. When the Notion space is in the other language, give the names as the space shows them.

Answer how-to questions about the system from [references/guide.md](references/guide.md), the user guide. It is the single source of truth for how the user works with the brain: the Spaces, the meeting flow, deciding in the chat, ownership, what to say to the agent, and fixes for common surprises. **Read-only:** this skill explains; it never changes the brain or Notion.

**"Report this problem":** [references/problem-report.md](references/problem-report.md).

## Procedure

1. **Read the guide section** that matches the question. Its headings: The Spaces · Domain homes (what is on a Domain's page, a task's Area, Home's Domains callout) · The meeting flow · Choosing what enters the brain · Deciding in the chat · Correcting what came in (a meeting, a capture, a report; refreshing a report; a report on a person) · What you can edit · The Inbox and its buttons · Changing a document before it goes in (and keeping a task as a document) · Adding things · Review your work (Ultimate Assistant) · Tidy the brain · The weekly review (the weekly row: Your week, Clean-up, ticking and Ready) · Run the brain on a schedule (missed runs, pause, what a run may not change) · Factories (linking or connecting a folder, what you want next, how a session starts, the overview) · Projects in other folders (linked repos, connected work, adoption) · How the brain talks to you (the response style) · Your language (changing it, the space's names, going back) · Your rules, and what the brain uses about you (reviewing your memories, the audit) · What you tag in your apps · The databases you keep · Taking something out of your brain · Your brain on another computer · A context pack for ChatGPT or Claude · Your brain in Claude Desktop · A note that stays on your computer · Your own version of a skill · The files Claude Code doesn't open · When the brain needs you (warnings, the status line, the backup, a stopped commit, a change without your yes, reporting a problem) · Where your work sits (the structure list in AGENTS.md, briefs, tasks) · What to say to your agent · When something looks wrong.

2. **If the question is about something that happened** ("why didn't…", "where did … go", "is my … set up"), check the live state before answering:
   - `brain status --brain . --json` (or without `--brain` in a linked repo). It reports pending proposals, Notion databases configured or missing, stale views, and the last log line.
   - What the last run did is `brain schedule show --run last` (brain-catch-up references/schedule.md, "What did the last run change?"), and what failed to reach Notion is in `brain status`. Never `git show`, `git diff` or `git log -p` a note or `log/` to find out: a commit is no source for the answer.
   - If the Notion connection is available, read the record in question (for example the meeting's Brain Status). Read only.
   - If the CLI exits 3 (`BRAIN_NOT_CONFIGURED`, `BRAIN_NOT_FOUND`), answer from the guide alone and say the brain isn't configured on this machine.
   - The state is what `brain status` and Notion's properties say, never what a note says. **A question about what the brain knows** ("where did my decision about the CMS go?", "what does the brain have on Acme?") goes to the brain-query skill, which searches and reads through `brain query` (spec/eligibility.md §10). Never open, grep or list the brain's note files, and never answer from `brain index --json` or another listing: they hold content the user excluded or hasn't approved.

3. **Answer** in the guide's terms:
   - Lead with the answer in one or two sentences. Then give the steps, naming the Space, tab and property exactly as the guide does ("Meetings → Review", "set Brain Status to Ready").
   - When the answer involves the agent, quote the phrase from "What to say to your agent", and offer to run that skill now.
   - When you checked the live state, say what you found ("your meeting 'Acme weekly' is still New"). A space not yet migrated to 0.16.2 still shows a meeting as Not Reviewed, Reviewed or Ingested: read them as New, Ready and Done (decision 0109), use the new names in the answer, and say once that `brain upgrade` names the migration that renames them.

4. **If the guide doesn't cover it,** say so, and answer from the product docs only if you can cite them: the space design and the Notion files install with the CLI, under the folder `brain status` reports as `product.path` (`<product.path>/docs/notion-space-design.md`, `<product.path>/notion/`); the decisions are in the product repo. Name the full path. Flag the gap so the guide can be extended.

## Ultimate Assistant

When the question is about the shape of the user's work (what's stalled, overdue, misplaced, what to do next), answer from the guide's "Review your work" and offer to run the `ultimate-assistant` skill. In short: "review my projects" (or "what's stalled in Clients?") shows a report of up to 10 findings, worst first (overdue and stalled tasks, stalled projects, projects with no next step or finished but still open, misplaced or duplicate projects, Areas with nothing active or no Domain, open rows with no Area), each with a recommended change; "place them" shows only the rows with no Area. It changes nothing without the user's yes in the chat ("yes 1, 2b", "propose 5", "skip 4 because …"). Telling it a mix of things ("the quote is done, call Lucía by the 13th") places them as tasks, projects and Inbox captures after a yes. In Claude Code, `claude --agent ultimate-assistant` in the brain folder starts a session with it.

## Tidy the brain

When the question is about the notes themselves (two notes that disagree, a fact that's out of date, two notes for one person, something the meetings keep discussing), answer from the guide's "Tidy the brain" and offer to run the `brain-reflect` skill. In short: "tidy the brain" shows up to 10 findings, most serious first (contradictions, stale facts, duplicates, rules worth adding to a project or Area, recurring themes with no note), each with a recommendation. It changes nothing without the user's yes in the chat ("yes 2", "1a", "later 4", "skip 5 because …"). It runs only when asked. Ultimate Assistant's sub-agent runs it too, so "tidy the brain" works in the same chat as "review my projects".

## The weekly review

When the question is about the weekly review (what it shows, how to tick it, why an item wasn't applied, why a finding didn't come back, why a week had no review, how to put it on a schedule), answer from the guide's "The weekly review" and offer to run the `brain-weekly-review` skill. In short: "weekly review" writes the week's Inbox row, **Week of …**, with **Your week** (In short, Highlights, Done this week, at most 5 Actions, Focus first, how many decisions wait in the session) and **Clean-up** (what it cleaned alone, each with an undo, then at most 10 items to tick, each with Show the change and a Your note line). The user ticks, then sets the row Ready, and the next catch-up applies the ticks after checking nothing changed; an item with a note waits for a catch-up in Claude Code or Codex; an unticked one is declined for now. Contradictions, corrections and an ingest's questions stay in the session ("what needs my decision"); a task's date or status is set on the task. A quiet week writes nothing. "weekly review more" shows what waited, "weekly review corrections" goes through the notes that still say a corrected value, "undo clean-up U1" undoes a clean-up item (brain-catch-up), and "review my week every Monday" sets the Monday 08:00 schedule. The run also writes each Area's read at the top of its Area brain brief; "refresh this area's brief" rewrites one now, and its recommendation changes nothing without a yes.

When the question is about scheduling ("can it run by itself?", "does it work on Windows?", "why didn't it run this morning?"), answer from the guide's "Run the brain on a schedule": two jobs, the daily catch-up (07:30) and the weekly review (Monday 08:00), kept in the brain and installed on one computer at a time, with Claude Code (a scheduled run in Codex isn't ready yet). The computer runs them while the user is logged in; a missed run starts within about 15 minutes of their return. Check `brain status` (`schedule`, `attention`) and `brain schedule show`, and offer the brain-catch-up skill's "schedule my brain".

## Teaching mode

When the user asks for a tour or is new, walk through the guide in this order: the three parts, Home, the meeting flow, deciding in the chat, what you can edit. Stop after each part and ask whether to continue.

## Example (synthetic Acme brain)

**Question:** *"I set the Acme weekly to Ready yesterday but nothing showed up in the brain. Why?"*

`brain status` shows the last log line is from three days ago, so no ingest has run since. The answer:

> No ingest has run since you set it: the brain's last run was on 2026-12-03. Setting a meeting Ready only confirms it; the brain reads it when you say **"ingest my reviewed meetings"**. Want me to run it now?
