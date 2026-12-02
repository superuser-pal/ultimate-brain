# 0131 — Sync, review and ranking rules kept in code

**Status:** Accepted
**Date:** 2026-12-02
**Release:** 0.20.0
**Keeps:** [0126](0126-code-carries-no-comments.md); every spec section and decision these rules sit beside

## Context

Sync, review, clean-up and ranking behaviour that no spec section states. These 18 rules lived only in comments in src/. Decision 0126 removes the comments (CC-465), and no spec section or decision held these reasons, so they are recorded here. Each is a reason the code alone does not show: a change that drops one should read it first.

## Decision

### Relations to notes with no Notion page
- planExisting in sync.ts counts a brain relation to a note with no Notion page yet as a brain-side change, because render leaves that relation out and comparing against B alone would hide it. (`src/lib/sync.ts`)
- linksUnpublished in sync.ts flags relation fields that link notes without a Notion page, since render omits them and the plan must not read their absence in Notion as your edit. (`src/lib/sync.ts`)

### Numbers typed in Notion
- typed() in review-apply.ts turns edited text back into a number only when it is the canonical form of that number, so text such as 1e3, 0x1F or 0123 the user typed is kept exactly as typed. (`src/lib/review-apply.ts`)

### Notion page ids
- samePage in minutes-check.ts compares Notion page ids without dashes and case because the Notion MCP returns the same id in either form. (`src/lib/minutes-check.ts`)

### Factory page ids
- assistant-findings compares Factory pages with dashes stripped and lowercased because brain.json may store a Factory's Notion page id undashed while the assistant snapshot's ids are dashed. (`src/lib/assistant-findings.ts`)

### Several pending corrections
- pendingCorrections in notion-corrections.ts picks the first pending notion_correction by created then id when several exist for one target and field, so a duplicate never makes the choice nondeterministic. (`src/lib/notion-corrections.ts`)

### Applying a review
- applyReviewDecisions in review-apply.ts still writes user-edited wording into a creation item's note that is already reviewed, so the user's edit is never dropped even though there is nothing to promote. (`src/lib/review-apply.ts`)
- For an update_fact item, review-apply.ts strips the format-2 markers from the wording and treats a value equal to the proposal's own value as unedited, so no user-correction timeline entry is written for it. (`src/lib/review-apply.ts`)

### Deferral chains
- deferredPair in lint.ts follows deferred_from links up the chain because a note can be deferred again from the proposal it was deferred to, so a note listed by an ancestor is not a duplicate listing. (`src/lib/lint.ts`)

### What a fix may change
- corrected() in apply.ts takes a new_task fix only as one non-empty line of task words and refuses any fix on archive_draft or fix_structure, because a weekly Action's only editable part is its words and a mechanical clean-up item is either approved or turned down, never reworded. (`src/lib/apply.ts`)

### A clean-up question asked once
- applyItem in commands/cleanup.ts applies an existing pending proposal with the item's fingerprint (queued earlier, or written while cleanup auto was off) instead of staging a new one, so the user never gets the same clean-up question twice. (`src/commands/cleanup.ts`)

### Restricted text in a clean-up
- cleanupItemView in cleanup-row.ts shows the restricted text in the session because it is the user's own content and they need to see it to decide Remove, Restore or Keep. (`src/lib/cleanup-row.ts`)

### Meetings that stand for a source
- SourceInfo.derived in eligibility.ts marks a meeting that stands for its source as lineage only, so it is never treated as a version of that source when judging eligible passages. (`src/lib/eligibility.ts`)

### Duplicate ids
- structureBlock in structure.ts keeps the first note of a duplicated id by path order, matching how the index resolves duplicates, so AGENTS.md's structure block and index.md never disagree. (`src/lib/structure.ts`)

### Accepted-wording candidates
- kindOf in wording-candidates.ts uses the same wordingDocument and isReport tests as sync plan so the two commands never disagree on which notes carry accepted wording. (`src/lib/wording-candidates.ts`)

### A CLI outside the skills' range
- incompatibleMessage in skills-pin.ts reports a running CLI that fails both an upper and a lower comparator of the snapshot range as newer than the range, so the user gets one message instead of two contradictory ones. (`src/lib/skills-pin.ts`)

### Dates in an Area read
- readArea in area-read.ts compares notes by day against since because a note carries only a date, which can't say whether it changed before or after since's time, so the whole day counts. (`src/lib/area-read.ts`)

### BM25 scoring
- bm25Index in query.ts runs the same operations in the same order as bm25Scores so a one-term group scores identically, and stems each distinct word once merging postings as an equivalent of stemming every occurrence. (`src/lib/query.ts`)

## Consequences

- A change to one of these functions keeps its rule, or changes it through a new decision that amends this one.
- When a rule becomes part of a contract, it moves into the spec section and this decision points there.
- The code no longer points here. Search this file for the function name.

## Evidence

- CC-465's PR: the classification of every comment in src/; these are the ones marked as a decision recorded nowhere else.
- The comments' own text is in Git history, at the commit before CC-465's `strip` commit.
