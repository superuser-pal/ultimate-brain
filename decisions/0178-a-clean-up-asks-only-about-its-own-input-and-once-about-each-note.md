# 0178 — A clean-up asks only about its own input, and once about each note

**Status:** Proposed (accepted when the author merges CC-679's PR)
**Date:** 2026-12-23
**Release:** 0.23.0 (CC-679)
**Amends:** [0055](0055-domains-capture-and-review.md) as [capture-and-review](../spec/capture-and-review.md) §5.2 and cli §5.25 and §5.26 state it: what a clean-up lists, and what accepting a Remove writes
**Keeps:** §5.1's eligibility and §5.3's release per note and per input; one proposal per input; a forgotten source is never brought back

## Context
Taking one email with one note out of the reference brain proposed 12 items: the clean-up listed every note that any exclusion in the brain restricts. Accepting them failed with `INVALID_RESULT` and wrote nothing, because three of the notes would have kept an extract in `sources` with none of its passages cited. Two emails forgotten together asked about both notes twice. And once a Remove was accepted, the note's summary came back as it was, though it may state what was excluded.

## Decision
1. **A clean-up lists what its own input restricts.** Another input's statements in the same note are neither listed, nor shown as staying, nor changed, nor released. They wait for that input's clean-up, and a correction of the note can't drop them.
2. **One question per note for inputs forgotten together.** When a note rests on several inputs that `source forget` left out, one item answers for all of them and names them (`inputs`). The other inputs' proposals leave the note out. An input forgotten after the item was written asks for itself, since the user answered a question that didn't name it. An earlier no is respected: an input whose clean-up the user turned down, whole or for that note, is not taken into a later input's item. What it restricts stays in the note and withheld, until the user asks for that input's clean-up again. Nor is its own clean-up proposed again by itself: `cleanup-propose` leaves out what was turned down and answers `TURNED_DOWN` when nothing else is left, unless it is given `--again`, which the agent does only when the user asks for that clean-up. A new version of a page is a new question. A meeting's exclusion always asks for itself: its paragraphs can come back.
3. **A note with nothing left goes.** When a Remove would leave a decision, question, concept, Document or memory with no text, entry or fact, it archives the note, as an `independence` item's Remove does. A person, organization, meeting, project or other place stays, without the text.
4. **The summary is written again from what stays.** A Remove replaces the note's summary with the first line of the text that stays, or says that there is none.
5. **A note marked independent of an input may still list its extract** in `sources` without citing a passage of it.

## Consequences
- Accepting one clean-up can reconcile another input's records too, when its item covered them.
- The title and aliases come back after a clean-up, as [eligibility.md](../spec/eligibility.md) §6 rule 3 says: the program can't tell a title that names the subject from one that states the claim.

## Evidence
`tests/source-forget.test.ts` and `tests/cleanup-row.test.ts` hold each rule; the reference brain's one-email case went from 12 items and a failure to 1 item, applied.
