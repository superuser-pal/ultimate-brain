# 0161 — A changed Drive file is compared with the version it replaces

**Status:** Accepted
**Date:** 2026-12-16
**Release:** 0.21.0
**Amends:** [0150](0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) §2 (its rule for a version also covers a pulled Drive file) and, through it, [0032](0032-sources-beyond-meetings.md) and [0045](0045-review-in-one-row-fix-before-ingest.md)
**Keeps:** 0150 §2 for a Drive file's first pull: a copied file comes in once; [0151](0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md) §3; the rule for a file you drop by hand
**Amended by:** —

## Context
0150 §2 kept today's rule for Drive files so that a copy of a file comes in once. That rule compares a changed file with every source too. On a synthetic brain, a price list said EUR 45 and was pulled; it changed to EUR 60 and was pulled as a version; it was set back to EUR 45. `pull plan` offered it, and `note new` skipped it as a duplicate of the first version. The brain's newest version still said EUR 60, and nothing told the user. The same happened to a file changed to the text of any other source.

## Decision
The author's answer, 2026-12-16:
1. **A pulled Drive file that replaces an earlier version is compared only with the version it replaces.** The same text adds nothing. Any other text is a new version, whatever else the brain holds.
2. **A file's first pull is still compared with every source,** so a copied file comes in once.

## Not taken
- **A file dropped by hand.** Its key is its content, so the same bytes are the same file. Nothing says that dropping an old copy again sets a newer one back.
- **Reading again every Drive file skipped before 0.21.0.** See Consequences.

## Consequences
- `spec/cli/note-new.md`, `spec/schema.md` §4 (Versions), `spec/capture-and-review.md` §14.5 and §14.10; one condition in `src/lib/note-new.ts`.
- **A change skipped before 0.21.0 doesn't come in by itself.** `pull record` remembered it as `same`, by the file's key and the time it changed, so the next pull counts it as already here. The file comes in the next time it changes, even when only its time does: opening it and saving a small edit is enough. A skipped change whose pull stopped before its record comes in at the next pull.
- Two files can now hold one text: a file changed to say what another says is that file's own new version.
- macOS and Windows; Claude Code and Codex: the CLI's rule is the same for all. No command, field, setting or step is added (0104).
