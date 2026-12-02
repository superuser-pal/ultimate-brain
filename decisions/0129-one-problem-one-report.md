# 0129 — One problem, one report

**Status:** Accepted
**Date:** 2026-12-02
**Release:** 0.20.0
**Keeps:** [0126](0126-code-carries-no-comments.md); every spec section and decision these rules sit beside

## Context

Which check owns a problem, so each defect is reported once and names its real cause. These 19 rules lived only in comments in src/. Decision 0126 removes the comments (CC-465), and no spec section or decision held these reasons, so they are recorded here. Each is a reason the code alone does not show: a change that drops one should read it first.

## Decision

### Proposal validation
- stageProposals in proposals.ts checks every new_item note on its own before other validation so an error in another item is never reported against the new_item's note. (`src/lib/proposals.ts`)
- checkSection in proposals.ts returns silently on an unknown target because resolveFields reports that error, so each problem is reported once by its owning check. (`src/lib/proposals.ts`)
- checkPassages in proposals.ts reports an unknown source id as UNKNOWN_ID before checking passages, so the error names the missing source rather than a passage that cites it. (`src/lib/proposals.ts`)
- checkShape in proposals.ts leaves a review_notes item's target unchecked because checkReviewNotes validates it against the brain later. (`src/lib/proposals.ts`)
- checkShape in proposals.ts skips the target check for notion_change because checkNotionChange in notion-change.ts validates it per database (tasks have none, projects and Areas do). (`src/lib/proposals.ts`)
- checkShape in proposals.ts covers only cross-field and brain rules; field names, value shapes and per-kind required keys are left to the proposal JSON schema. (`src/lib/proposals.ts`)

### Lint
- The passage-reference check in lint.ts skips a cited id that resolves to no note because missing-ref already reports it where it is declared, so one defect yields one issue. (`src/lib/lint.ts`)
- proposalStatusProblem in lint.ts returns no problem for an unknown status because the JSON schema check already reports it, so one defect yields one issue. (`src/lib/lint.ts`)

### Schema errors in input
- schemaProblems in assistant-dismissals.ts drops Ajv composition-keyword errors (anyOf, oneOf) from INPUT_INVALID details because they only repeat the concrete failures as noise. (`src/lib/assistant-dismissals.ts`)

### Schema errors in messages
- describeErrors in schemas.ts drops if/anyOf/allOf/oneOf errors because Ajv's composition-keyword errors repeat the underlying failures as noise. (`src/lib/schemas.ts`)

### Schema errors in a repo kit
- schemaProblems in link-kit.ts drops Ajv errors from composition keywords and keeps a lone oneOf error per path, because a task source that matches no oneOf branch otherwise reports every branch's mismatch and buries the real problem. (`src/lib/link-kit.ts`)
- schemaProblems in link-kit.ts keeps only the oneOf error for a task source that matches no branch, because Ajv reports every branch's mismatch, which would list problems the user's kit doesn't have. (`src/lib/link-kit.ts`)

### Reading the schemas
- knownKeys in schemas.ts also collects properties declared inside a type's allOf, because a type such as a Document declares origin and promoted_from there. (`src/lib/schemas.ts`)

### Kit patterns
- patternProblems in link-kit.ts finds a pattern's named groups by matching an empty string against the pattern plus an empty alternative, because that alternative always matches and the result's groups object then lists every named group without needing input the pattern accepts. (`src/lib/link-kit.ts`)

### Note ids
- parseNote in notes.ts keeps a numeric or scalar frontmatter id as text so lint reports id-format instead of a misleading missing-id problem. (`src/lib/notes.ts`)

### New errors only
- Workspace.newErrors in workspace.ts counts only lint errors the staged writes introduce, measured against a baseline of the brain before the command, so an old problem never blocks an unrelated change. (`src/lib/workspace.ts`)

### Staging before validating
- stageNotes in note-new.ts stages notes without validating them so a caller can stage related writes such as a meeting back-reference first and validate the whole batch once. (`src/lib/note-new.ts`)

### Staged content is read first
- records() in cleanup-row.ts reads the suppression file from the workspace's staged content before the disk, so a cleanup inside one journaled operation sees records staged earlier in that operation. (`src/lib/cleanup-row.ts`)

### Unknown source keys
- sourceFolder in paths.ts places a source with an unrecognised key in the legacy sources/notion folder so the note still lands at a valid path and schema validation reports the bad key. (`src/lib/paths.ts`)

## Consequences

- A change to one of these functions keeps its rule, or changes it through a new decision that amends this one.
- When a rule becomes part of a contract, it moves into the spec section and this decision points there.
- The code no longer points here. Search this file for the function name.

## Evidence

- CC-465's PR: the classification of every comment in src/; these are the ones marked as a decision recorded nowhere else.
- The comments' own text is in Git history, at the commit before CC-465's `strip` commit.
