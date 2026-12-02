# 0071 — A simpler Notion: fewer databases, only what you trusted

**Status:** Accepted
**Date:** 2026-11-04
**Amends:** [0037](0037-intake-experience.md) (Concepts database), [0043](0043-see-what-the-brain-took-in.md) and [0045](0045-review-in-one-row-fix-before-ingest.md) (Report rows on the Inbox), [0048](0048-modules-and-simpler-rows.md) (the Knowledge module), [0049](0049-documents.md) (Promote on concepts)
**Amended by:** [0098](0098-agree-by-subject-and-check-a-changed-document.md) (2026-11-16; 0.17.0): a Documents part chosen by Only keep is checked as an Inbox row before ingest, not approved as an item
**Amended by:** [0099](0099-notion-without-decisions-and-questions.md) (2026-11-16; 0.16.0): the Decisions and Questions databases are removed; a question or risk you follow up is a task (§3, §4)
**Amended by:** [0115](0115-obsidian-as-a-reading-room-in-0-19-0.md) (2026-11-27; 0.19.0): a report may carry a diagram, kept in `diagrams/` and shown by a standard image link
**Amended by:** [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) (2026-12-02; 0.20.0): Documents gain the Origin Session, a plan or brief the agent wrote and the user saved, never ingested or cited (§3)

## Context
The brain in Git holds everything it captures; Notion is where you see what it has and where you decide, correct and set your own fields. In the user's 2026-11-04 scope review of Review, Inbox, Decisions, Questions, Concepts, Documents and Orgs:
- Concepts was never opened. It sits next to Documents under "What do we know?", nothing else reads it, and Promote to document turns a concept into a Document anyway.
- Reports are living pages, one per subject, refreshed over time, but they are rows of the Inbox, which is the history of what came in.
- Many open questions were in fact to-dos and had to be deleted by hand.
- Every draft decision and question shows twice: in its Review row, whose page holds its full wording (0055), and as a Draft row in its database. The Briefs already show only reviewed notes (0041).
- An employer is an Org (its people work there) but not a client; Relationship had no option for it.

## Decision
1. **Concepts become Documents.** A concept is a Document with `origin: learned`: the brain's own explanation of an idea, method or definition, reviewed like a concept today. The Concepts database is retired; the Knowledge module holds Decisions and Questions. Existing concepts move to Documents with their links; Promote to document remains on decisions only.
2. **Reports move to Documents.** A report is a Document with `origin: report`, living as today (one per subject, Refresh and What to fix on its page, never ingested back, 0057). An Ask stays an Inbox row and links to its report.
3. **Notion shows reviewed knowledge.** Decisions, Questions and Documents get their page when they are reviewed (approved in Review, or reviewed from the start, as a whole Document is); until then they live only in their Review row. People keep appearing as drafts, because a meeting's Attendees relation needs their page. Superseded decisions and answered questions stay in Notion as history.
4. **A to-do is not a question.** At extraction, a line that a later document or meeting can answer is a question; a line that someone has to act on is a commitment, never a question. The owner's own explicit to-dos become tasks; someone else's stay in the meeting text as another person's commitment, tracked as Waiting On only when the user marks it with `Track: Waiting On —`, exactly as decision 0055 and spec/capture-and-review.md §6 say (unchanged: the brain never adds the token). An ambiguous owner or a tentative idea makes no task and no question. Risks stay questions with Kind Risk. Without the Tasks module, the owner's to-dos stay in the meeting text like other commitments. A one-off tidy offers to turn existing questions that read as the owner's to-dos into tasks, each after a yes.
5. **Orgs keep their name,** and Relationship gains **Employer** (Client, Prospect, Partner, Supplier, Employer, Other). "Which clients do I have?" still shows only Client.

Release 0.9.1, after 0.9.0 (first numbered 0.9.2; renumbered by CC-128, 2026-11-04); each part is specified in `spec/` before its code (tasks CC-123 to CC-127).

## Consequences
- The Knowledge tab loses its Concepts tab; "What do we know?" on project and area pages shows Decisions and Documents. Documents gain two origins, `learned` and `report`, next to `whole`, `part`, `promoted` and `workflow` (spec/schema.md §3); the Documents views group them as Kept (`whole` and `part`), Learned, Reports, Promoted and Workflow. CC-123 and CC-124 fix the final list.
- A Review row's approval now also creates the pages of the notes it approved; a rejected draft never reaches its database.
- Existing Draft rows in Decisions, Questions and Documents: their migration says what happens to them (they stay until decided, or are trashed after a yes); defined in CC-125.
- Each part has a Notion migration for spaces built before 0.9.1.

## Evidence
The user's scope review, 2026-11-04 (CC-122): Concepts never opened; questions cleaned by hand because many were tasks; reviewed-only mirror (option B of three); other people's to-dos stay Waiting On only when marked (0055 kept, after the review of PR #204); Employer for an org that is a Domain's employer; a new 0.9.2.
