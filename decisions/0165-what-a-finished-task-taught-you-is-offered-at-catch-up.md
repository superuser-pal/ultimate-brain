# 0165 — What a finished task taught you is offered at catch-up

**Status:** Accepted
**Date:** 2026-12-16
**Release:** 0.23.0
**Amends:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §10 (0.23.0 holds one more feature, by explicit roadmap change); [0100](0100-keep-a-task-as-a-document.md) (a closed task is a second way its page becomes a source, with no mark and no Document)
**Keeps:** [0018](0018-notion-tasks-mapping.md) (a task's status is read live and lives in Notion); [0096](0096-one-place-to-decide.md) (you decide in the session, and a run without you only queues); [0098](0098-agree-by-subject-and-check-a-changed-document.md) (an input is agreed by subject); [0100](0100-keep-a-task-as-a-document.md) otherwise (Keep as document keeps the whole text); [0101](0101-where-notion-ai-and-the-brain-each-write.md) §6 (a tracked question's finished task); [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §3 and §7 (the brain doesn't learn from its own prose; how a task for the brain ends)
**Amended by:** —

## Context
A task often ends with something worth knowing: what the hosting company answered, or why a piece of work was dropped. Today that stays on the task's page in Notion. The weekly review lists finished tasks by title. The brain reads a task's page only when you ask to keep it as a document, and a task's end only when it tracks an open question. So what you wrote while doing a task never reaches the brain, and an agent may suggest again what you already ruled out.

Open tasks that went quiet are not this gap: the Ultimate Assistant already flags them (spec/assistant.md §3).

## Decision

### 1. Catch-up reads the tasks you closed
With the Tasks module on, each catch-up looks at the tasks set to Done or Won't Do since the last time it looked. It takes in what a task taught you, never the task itself:

| The closed task | What catch-up does |
|---|---|
| Done, with only a title | nothing |
| Done, with text you wrote | offers to take the text in, like an Inbox capture |
| Won't Do, with a reason | offers the reason as a decision on its project or area |
| Won't Do, with no reason, on a project | asks "why?" once; you can skip it |
| Done by an agent | offers the result, marked as the agent's (§4) |

### 2. Offered without a mark, in one question
- **You mark nothing.** The author chose this over a button on each task, which is easy to forget.
- **One question for all of them,** one line per task, answered with all, some or none.
- **Once.** A task you decline or skip isn't offered again unless its page changes after that. "Later" leaves it waiting.
- **From the day it starts.** Tasks closed before the first catch-up with this feature are not offered.

```
3 tasks you closed have something to keep:
  a) Call the hosting company (Done): "They need 5 days' notice before go-live"
  b) Build a phone app (Won't Do): "Too expensive for this year" → a decision on Website refresh
  c) Compare newsletter tools (Won't Do): no reason given. Why?
  Take in all, all except …, or none?
```

### 3. What you say yes to is an input
- The task's page becomes a source, as 0100 §2 already does, and goes through the normal ingest: your parts by subject, new notes as `draft`, changes to existing knowledge as proposals. No Document is made.
- The reason for a Won't Do becomes a decision note, in your words.
- Git holds the knowledge and the link to the task. It keeps no list of your tasks and no history of their status. The brain never sets a task's status here.
- The exclusion rules apply to the page as to any source.

### 4. An agent's work is not your word
Text an agent or the brain wrote on a task is shown as the agent's. It becomes a fact only when it names a source the brain can check, or when you confirm it. Marking the task Done is not that confirmation.

### 5. One question per task
- A task that tracks an open question keeps 0101 §6's question. What you wrote on its page is proposed as the answer there, and the task is not offered a second time.
- A task with Keep as document ticked is kept as today. It is not offered as well.
- A task with a Factory is left out: it ends in that folder, whose files and overview carry what was done (0113).

### 6. Without you
A scheduled catch-up takes nothing in from a closed task. It leaves the offer for your next session.

### 7. If 0.23.0 must shrink
Your own text and the Won't Do reasons come first. The agents' results (§4's offer) wait for a later release before these do; until then an agent's text is not offered at all.

## Consequences
- 0.23.0 gains CC-624, after CC-474, which settles how a task for the brain ends.
- No new database, property or button: it reuses Tasks, the `task` source and the ingest.
- The contract settles three things: how the tasks closed since the last look are found, since Notion gives a last edit and no closing date; how your text is told apart from the template's headings and from text the brain or an agent wrote; and where an answered offer is remembered, so that it is not repeated on another computer.
- It works with a tasks database of your own, when its status is mapped.
- macOS and Windows behave alike: it reads through the Notion connection, in Claude Code and in Codex.

## Evidence
- The author's question and answer of 2026-12-16: tasks that end as text should feed the brain instead of going stale; offered automatically in the grouped question.
- Today's behaviour: `spec/weekly-review.md` §3 (Done this week), `spec/cli/sync-plan.md` (tracked tasks; tasks with Document asked), `spec/capture-and-review.md` §7.5 and §13.
