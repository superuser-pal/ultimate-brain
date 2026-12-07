# 0130 — What fails closed and what reads on

**Status:** Accepted
**Date:** 2026-12-02
**Release:** 0.20.0
**Keeps:** [0126](0126-code-carries-no-comments.md); every spec section and decision these rules sit beside

## Context

Which reads stop at a damaged input and which read on, and why. These 13 rules lived only in comments in src/. Decision 0126 removes the comments (CC-465), and no spec section or decision held these reasons, so they are recorded here. Each is a reason the code alone does not show: a change that drops one should read it first.

## Decision

### `brain status` is a diagnostic
- brain status treats an index.md it cannot read as missing and therefore stale, because brain index would regenerate it. (`src/commands/status.ts`)
- weeklyOf in status.ts reads a damaged weekly state or marker as none instead of failing, because brain status is a diagnostic and must still report on a broken brain. (`src/commands/status.ts`)
- findLastLogLine in status.ts skips an unreadable month log file, because brain status is a diagnostic and an unreadable old log must not make the brain unusable. (`src/commands/status.ts`)
- logLinesOf in runs.ts passes over an unreadable month log file because the status it feeds is diagnostic and must not fail on one bad file. (`src/lib/runs.ts`)

### Repo health
- readDotBrain in repo-health.ts treats a missing or malformed .brain as no link, so the health check reports the link as absent rather than failing the whole repo check. (`src/lib/repo-health.ts`)

### Review rows
- planReviewRow in review-plan.ts reads a proposal's suppression-dependent items lazily, only for rows actually being decided, so a damaged suppression record fails closed for that row without stopping the plan of every other row. (`src/lib/review-plan.ts`)

### Extract markers
- planExtract in selection.ts blocks every item citing a transcript paragraph that contains the literal `<!-- passage` text, because the extract body uses that marker and such a paragraph could not be stored and read back faithfully. (`src/lib/selection.ts`)

### Malformed escapes in links
- withoutWithheldLinks in suppressions.ts compares a target that decodeURIComponent rejects as written, since a malformed escape cannot be resolved to a withheld note path. (`src/lib/suppressions.ts`)
- reportLinks in report-body.ts compares a target that decodeURIComponent rejects as written, since a malformed escape cannot be resolved to a note path. (`src/lib/report-body.ts`)
- viewLinks in report-body.ts compares a target that decodeURIComponent rejects as written, since a malformed escape cannot be resolved to a note path. (`src/lib/report-body.ts`)
- decodePath in lint-links.ts keeps a path segment that is not valid percent-encoding as written instead of failing, since a malformed escape cannot name a note file. (`src/lib/lint-links.ts`)

### Links in the weekly record
- renderBody in weekly-record.ts keeps a link target undecoded when decodeURIComponent throws, so a malformed escape is still checked and reported as a link that doesn't resolve instead of crashing the record. (`src/lib/weekly-record.ts`)

### HTML comments in `AGENTS.md`
- myRules in setup.ts blanks HTML comments down to their line breaks so the surrounding lines keep their positions, and an unclosed comment runs to the end of the file so nothing inside a broken comment is read as a rule. (`src/lib/setup.ts`)

## Consequences

- A change to one of these functions keeps its rule, or changes it through a new decision that amends this one.
- When a rule becomes part of a contract, it moves into the spec section and this decision points there.
- The code no longer points here. Search this file for the function name.

## Evidence

- CC-465's PR: the classification of every comment in src/; these are the ones marked as a decision recorded nowhere else.
- The comments' own text is in Git history, at the commit before CC-465's `strip` commit.
