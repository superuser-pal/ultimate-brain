# 0175 — The rules block's cap is 2,850 words until the split trial brings it down

**Status:** Accepted
**Date:** 2026-12-22
**Release:** 0.23.0 (CC-473)
**Amends:** [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §8 (the cap of 2,500 words becomes 2,850); [0139](0139-a-wrap-up-offered-once-and-a-word-budget-before-the-rules-block-is-split.md) §3 ("the cap stays": it is this cap that stays); [0172](0172-the-0-23-0-scope-review-memory-scheduling-and-the-rules-trial.md) (CC-500's trial runs within 2,850 words, not "the existing 2,500-word cap")
**Keeps:** 0133 §1 (one "Where things go" section in the block, with its table); 0133 §8 otherwise (a test holds the cap; a PR that needs more cuts something or raises it with its reason); 0139 §2 (the word budget per operation) and §3 (the split is tried with today's block as its backup)

## Context
0133 §8 set the cap at 2,500 words when the product block was 2,191 and "Where things go" with 0133 §7's trigger line was expected to add about 275. By `main` 3e8becbf the block had grown to 2,526 words, counted as `scripts/word-budget.mjs` counts (the markers included, a table's `|` counted as a word): Write path went from 450 to 673 words in 0.20.0 to 0.22.0 (the secret scan, the switches, one working branch). The shortest section that holds 0133 §1's table, with the text it absorbs taken out, brings the block to about 2,720; CC-474's trigger line and CC-500's pointer add about 85 more. Holding 2,500 would mean moving about 300 words of Write path out now, which is CC-500's split without its backup or its scenario (0139 §3), or turning the table into a pointer, which 0133 §1 rules out. The author chose to raise the cap (2026-12-22, through the coordinator of 0.23.0).

## Decision
- **The cap is 2,850 words** for the product block of `templates/brain/AGENTS.md`, counted as `scripts/word-budget.mjs` counts it. A test fails at 2,851.
- **Its reason:** the block grew before "Where things go" was written; 2,850 holds the section, CC-474's trigger line and CC-500's pointer with a margin of about 45 words.
- **How it comes back down:** CC-500's trial. Once its scenario passes on a candidate in both agents and the author says so, the moved sections leave the block (0139 §3), and the PR that removes them lowers the cap to the block's new size, rounded up to the next 50.
- **Nothing else changes:** a PR that needs more cuts something or raises the cap with its reason (0133 §8).

## Consequences
- CC-473's acceptance names 2,850, and its cap test fails at 2,851.
- CC-474 and CC-500 fit under the same cap.
- "Amended by 0175" lines in 0133 and 0139.

## Evidence
- `node scripts/word-budget.mjs table` at `main` 3e8becbf: the block at 2,526 words; per section, Operations 444, How to work 275, How to reply 99, Write path 673, Product files and findings 239, Trust rules 465, Reading notes 112.
- 0133's Evidence: 2,191 words at `main` 724902bc; 0139's: 2,226 at c8937576.
