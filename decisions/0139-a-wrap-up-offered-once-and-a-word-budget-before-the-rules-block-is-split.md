# 0139 — A wrap-up offered once, and a word budget before the rules block is split

**Status:** Accepted
**Date:** 2026-12-08
**Release:** 0.20.0 (§1, §2); 0.21.0 (§3)
**Amends:** [0074](0074-scoped-memory-handovers-and-bounded-recall.md) §2 (the offer to wrap up is the rule in both agents, made once and only when the session gave something worth keeping, §1); [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §8 (adds: a recorded word budget per operation beside the block's cap, §2, and a split of the block held behind a scenario, with today's block as its backup, §3)
**Keeps:** [0003](0003-proposal-review-flow.md) (nothing is saved without your yes); [0074](0074-scoped-memory-handovers-and-bounded-recall.md) otherwise (the closing review, "remember this", the immediate suggestion, at most once per subject per session); [0080](0080-english-retrieval-quality-in-0-13-0.md) (search as it is); [0104](0104-product-design-principles.md); 0133 §8's 2,500-word cap; trust rule 10 of the brain's rules (unattended runs add and queue, they never decide)
**Amended by:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) (2026-12-10; 0.20.0 to 0.24.0): §1's wrap-up ships in 0.23.0, its rules unchanged; §2 stays in 0.20.0 and §3 in 0.21.0
**Amended by:** [0162](0162-the-rules-block-split-moves-to-0-23-0.md) (2026-12-16; 0.23.0): §3: the split ships in 0.23.0, its rules unchanged
**Amended by:** [0170](0170-narrow-0-23-0-and-move-four-features-to-1-next.md) (2026-12-18): §1's wrap-up offer moves to 1.next. §3's trial stays in 0.23.0 under 0162.
**Amended by:** [0175](0175-the-rules-block-cap-is-2-850-words-until-the-split-trial.md) (2026-12-22; 0.23.0): §3's cap that stays is 2,850 words; the PR that removes the moved sections lowers it

## Context

After decision [0138](0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md), the author asked on 2026-12-08 what else the two studied repositories teach, "even if they go against decisions we made": icm-architect, and a personal-assistant course repository (a chat application over synthetic emails, read from a clone, none of its code run). Three lessons were put to the author with their change, value, risk and trade-off:

- **What is always loaded is heavy.** icm-architect keeps its entry file to routing and loads, for one step, only what the step needs. The brain's rules block is 2,226 words, read in full at the start of every session: Operations 438, How to work 210, How to reply 103, Write path 450, Product files and findings 221, Trust rules 467, Reading notes 112. 0133 and 0134 add to it, up to 0133 §8's cap of 2,500. A skill's main file is read on top: 4,518 words for brain-ingest, 3,804 for brain-weekly-review, 3,618 for brain-catch-up. Nothing records or limits what one operation loads; `agents-md-size` warns only at 28 KiB, for Codex's limit.
- **A session that isn't wrapped up leaves no lesson.** The course application writes a reflection after every chat without asking. In the brain a lesson is kept only through "wrap up", "remember this" or the rare immediate suggestion (spec/memory.md §3.1); Claude Code may offer the review at the end of a task, and Codex has no such offer (§7).
- **Search at the volume connected sources bring.** Withdrawn when checked: `brain query --candidates` already ranks by Okapi BM25 over the whole note (spec/cli.md §5.13), its cases run on a synthetic brain of 1,982 notes and 600 sources with paraphrased questions and gates (spec/retrieval.md §6), and 0080 §9 rules out embeddings on purpose.

The author's answers are in Evidence.

## Decision

### 1. The wrap-up is offered once, in both agents
- **When.** Wherever the closing review runs (spec/memory.md §3), the agent offers it when both hold:
  - the session gave something worth keeping: the user corrected the agent, stated a preference or a rule, or settled how something is done;
  - a natural stop is reached: the task the user asked for is finished, or the user says they are done.
- **What.** One line, once per session, naming how much there is (`We settled 2 things worth keeping. Wrap up now?`). A yes runs the closing review as it is today. A no ends it, and it is not offered again in that session.
- **Silence otherwise.** A session that taught nothing gets no line. An unattended run never offers.
- **Both agents.** The same rule and the same words in Claude Code and in Codex. It replaces Claude Code's optional offer at the end of a task (spec/memory.md §3.1, §7).
- **Not taken:** queueing candidate lessons without the review, to ask later. It would add a second, weaker path for lessons and one more thing waiting for the user (the author's answer). A session closed without a natural stop still leaves nothing; that is accepted.
- **How it is held.** A scenario per agent (`since: "0.20.0"`, 0118 §2): a session with one correction and a finished task gets exactly one offer; a session with neither gets none; a no is not followed by a second offer.
- **To settle, in the contract:** the line's words; where the rule's text lives so that it is read without the query skill loaded (default: where §3.1's offer is stated today), within 0133 §8's cap; whether Codex follows it as reliably as Claude Code, from the scenario (a difference is named, 0104 §7).

### 2. A word budget per operation
- **A repository test** records, for each operation of the rules block's Operations table, the words an agent loads to start it: the product block, and the main file of the skill the row names. A skill's reference files are counted and reported beside it, not gated.
- **The numbers are kept in one baseline file.** The test fails when a number grows without the baseline changing in the same PR; a PR that raises one names its reason.
- **Skills are written in the fork** (skills-delivery §9.5): the test runs here on the vendored snapshot, so a rise arrives with the snapshot's PR, which names it.
- **It changes no behaviour.** No text moves and no skill is rewritten for it.

### 3. The split, held behind its scenario, with today's block as the backup
- **The candidate.** The two sections read only when writing or upgrading, Write path and Product files and findings (671 words), move to one product file that the skills which write already load; the block keeps one line pointing to it. Operations, How to work, How to reply, Trust rules and Reading notes stay.
- **The backup (the author's answer).** While the split is tried, the block keeps the moved text as well: nothing is removed from what every session reads. The text leaves the block only after the scenario below passes on a candidate in both agents and the author says so. If the scenario fails, or its results don't earn the author's trust, the block stays whole as it is today and only §2 remains.
- **The scenario.** A write asked for with no skill loaded (a direct "add a note that …") still ends with `brain index`, `brain views`, `brain lint` and a commit on the working branch, in Claude Code and in Codex.
- **It opens with §2's numbers and the author's answer:** whether the split is worth making at all.
- **The cap stays.** 0133 §8's 2,500 words holds before, during and after.

### 4. Design principles (0104)
- **Simple and small:** §1 keeps one path for lessons; §2 is a test and a file; §3 removes text only once it is shown safe. No database, property, select value or everyday tool.
- **Effort:** one line at most per session, and none in a session that taught nothing.
- **Lifecycle:** unchanged. A lesson is still kept only through the closing review's yes.
- **macOS and Windows; Claude Code and Codex:** §1 and §3 are text both agents read, each with a scenario per agent; §2 is a repository test.

## Consequences

- `build/TASKS.md`:
  - 0.20.0 gains CC-498 (§1: the contract and the scenarios; its skill text in CC-381's fork release) and CC-499 (§2);
  - 0.21.0 gains CC-500 (§3);
  - the 0.20.0 section gains an Added by 0139 paragraph, and the roadmap table's 0.20.0 line names it.
- `docs/v2-ideas.md` and `AGENTS.md` name it.
- "Amended by 0139" lines in 0074 and 0133.
- No spec, CLI, skill, template, Notion or CHANGELOG change in this decision's own PR.

## Evidence

- The author's answers of 2026-12-08:
  - on what is always loaded: "ok, but let's keep the back up in case the test results come back with failures and lack of trust"; asked whether the backup means keeping the moved text in the block as well: "this is what i mean. record these two";
  - on lessons: "not sure, better have the agent recommend or push for the user to wrap up, or mention that after X we could wrap up the session to have the proper wrap up";
  - on search: the proposal was withdrawn before it was recorded, once the contract was read.
- Measured at `main` c8937576 on 2026-12-08: the rules block's words by section (`templates/brain/AGENTS.md`); each vendored skill's main file and references, in words (`.agents/skills/`).
- spec/memory.md §3.1 and §7 (the closing review, Claude Code's offer, Codex's lack of one); 0074 §2.
- spec/cli.md §5.13 step 3 (Okapi BM25), spec/retrieval.md §2 and §6, 0080 §9.
- icm-architect (commit `8bc2f56`) and the course repository, read from clones on 2026-12-08 with none of their code run; their ideas are described in the brain's terms, and none of their text or code is copied.
