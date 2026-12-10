# 0138 — The smallest structure first, and a quote checked against its passage

**Status:** Accepted
**Date:** 2026-12-08
**Release:** 0.20.0
**Amends:** [0134](0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) §7 (adds: before the agent registers a database it is asked to make, it offers once the smaller thing that would carry the work, §1); [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §8 (adds: the part of the checked mark that code can decide, a quote against its passage, is a `brain lint` rule, §2)
**Keeps:** [0003](0003-proposal-review-flow.md) (a change to existing knowledge is a proposal); [0015](0015-notion-access-via-mcp.md) (the brain's program calls no Notion); [0022](0022-architecture-changes-repo-first.md) (the structure of the product's own databases is designed in this repo first); [0077](0077-trust-repair-in-0-13-0.md) (one eligibility rule for every read); [0104](0104-product-design-principles.md); [0113](0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) (a Factory is a working folder); [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §4 (one clear request is the yes) and §8 (the rules block's 2,500-word cap); trust rule 4 of the brain's rules (names, numbers, dates and quotes are copied verbatim); every other rule of 0123 and 0134
**Amended by:** [0140](0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md) (2026-12-08; 0.20.0): the check of a quote against its passage also covers numbers and dates, and the ingest finds a value in the source before writing it (§2)
**Amended by:** [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) (2026-12-10; backlog only): §3: the pipeline starter is dropped

## Context

On 2026-12-08 the author asked for a study of icm-architect (an agent skill, MIT, read from a clone at commit `8bc2f56`, none of its code run): whether its skills and structure help the user's space and what 0.20.0 plans for how the system grows, when the user asks for a space, a new database, a workflow or another operation.

The study compared its method with the contracts and the 0.20.0 plan. Most of it the brain already has under other names: a small routing file (the rules block and "Your structure"), generated indexes, one home per fact, links that resolve, a preview before anything moves (adoption, the audit), settings asked once. Two gaps were found:

- **Whether to build, and what.** 0133 §1 says where a thing goes, and 0134 governs a database once it is made. Nothing says what the agent does when the user asks for *new structure*: whether a database is the right answer, or what a request for "a workflow" becomes. Design principle 3 (keep Notion small) binds the product's own design, not what the agent builds in a user's space. The rules block's "Add only what was asked for" stops the agent from inventing structure; it does not help it choose the smallest one when structure is asked for.
- **A quote nobody checks.** Trust rule 4 asks for quotes word for word, and 0123 §8's checked mark has a run compare a draft's claims with their passages. `brain lint` checks that a passage reference exists and that its hash matches (`passage-ref`, `extract-passages`, `source-hash`); no rule checks that words inside quote marks occur in the passage the line cites.

The author agreed to record both ("sure. record them").

The same day the author asked for the same study of a second repository, a personal-assistant course project (a chat application over synthetic emails, read from a clone, none of its code run). One idea was kept from it: its tests include requests where the right result is to do nothing, or to ask. The scenarios planned for 0133 (CC-473) and the smoke run for 0112 §1 (CC-381) covered only clear requests. Adding such cases changes no rule, so it is recorded in those rows and in §3 below, not as a rule of this decision.

## Decision

### 1. The smallest structure first
- **When it applies.** In a session in the brain folder, when the user asks for new structure in their own space: a database, a "space", or a repeating process ("a workflow for …"). It does not apply to a thing that already has its place in 0133 §1's table.
- **One question first, when the request doesn't say:** what is the repeating unit (what one row, or one run, is)?
- **For a new kind of thing to keep,** the agent offers the first of these that carries it:
  1. a database that already holds it (0133 §1's table, or a database of yours in "Your structure");
  2. a view or a template on an existing database; a property only on a database of yours whose line allows writes (the product's own databases change only through 0022);
  3. a new database, under its Area or Project, through 0134 §7's command.
- **For a repeating process,** the first of these that carries it:
  1. a line in "My rules" (0112 §1), when it is how the agent should work;
  2. your own skill (0123 §6), when it is steps the agent runs in the brain;
  3. a Factory (0113), when it produces files in a folder over several steps.

  Work tracked in a folder stays brain-workflow's, as today.
- **For a "space":** an Area, a Domain or a Project (0133 §1), or a module switched on; never a new page at the top of the space (0134 §2).
- **An offer, not a refusal.** When a smaller rung fits, the agent says so once, in one line with its reason (`Tasks already holds this with a view "Reading list". Use that, or make the database?`), and builds what the user then chooses. A no is not repeated. When no smaller rung fits, it builds what was asked with no extra question, as 0133 §4 says.
- **Nothing is built for a thing done once.** The agent does the work and says a structure can follow if it repeats.
- **Where the text lives.** One reference in the skill that carries 0134 §7's creation, in CC-381's fork release. The rules block gains no line: with 0133's section it is at its cap (0133 §8).
- **How it is held.** Two end-to-end scenarios (`since: "0.20.0"`, 0118 §2): a request for a database that an existing one serves ends with the offer and no new database; a request none serves ends with the database registered and made under its Area.
- **To settle, in the contract:** which skill carries the reference (default: the one CC-381 gives 0134 §7's creation); what the Notion MCP lets the agent create on an existing database (a view, a template), from the vendor's pages of the day (default: where it can't, the agent names the step for the user to do); whether a brand-new skill of yours, replacing none, is in CC-455's contract (default: yes, as that row's accepted default says a skill of yours reads and proposes like a product skill).

### 2. A quote is checked against its passage
- **The rule.** `brain lint` gains one rule: on a body line that cites a passage (`^[src-…#¶n:hash]`, capture-and-review §5.1), text inside quote marks must occur in that passage. For an input with no paragraph identities, it must occur in the input.
- **Compared in a normal form:** case, spacing, and the kind of quote mark and dash are ignored; words are not.
- **A cut.** A quote with `…` or `...` is checked piece by piece, in order.
- **The finding names the note, the line and the passage reference, never the passage's text or the quote** (0123 §2: a failure is described, never quoted), so it is safe when the passage is restricted.
- **It never approves and never changes anything** (0123 §8). A draft with a finding does not get the checked mark; the weekly run's own reading of claims against passages stays for what code can't decide (a paraphrase).
- **Old notes.** A note written before the rule is reported, never rewritten; its fix is a proposal (0003).
- **No Notion call, and the same result on macOS and Windows** (0015, 0104 §7).
- **To settle, in the contract:** the rule's name (default: `quote-not-in-passage`) and its level (default: a warning on notes written before 0.20.0, an error on a draft written from 0.20.0 on); the shortest quote checked (default: three words, so a quoted term or title is not a finding); whether a cut that drops a negation is a finding (default: not in 0.20.0, since the word list is per language and Español follows in 0.22.0).

### 3. Not taken from the study
- **A pipeline starter for `brain repo new`** (numbered stage folders, each with its contract and one check, for a process you repeat): a feature, so it needs its own roadmap change. Recorded in `docs/v2-ideas.md`.
- **"What would this change hit?"** before a property of a database you keep is renamed or removed: it rests on 0134's registry and 0123 §6's listed surface, which 0.20.0 builds first. Recorded in `docs/v2-ideas.md`.
- **A list of phrases to keep out:** the eligibility rule and the suppression records already do more (0077).
- **A graph view and wikilinks:** 0002, 0123 §9.
- **A map of an organisation's teams and processes:** a team product, outside one person's loop (0116 §10).
- **No new rule from the second study.** Its restraint cases (a request that reads two ways gets one question; small talk and a hypothetical write nothing; a maybe gets no offer; a passing remark is not saved as a rule) test rules 0133 §4 and §5 and 0112 §1 already hold. They are added to CC-473's scenarios and CC-381's smoke run. Its other ideas (search that returns snippets first, memories saved without asking, an approval before a tool that changes something, tools grouped by app) the brain already has or has decided against (0003, 0080).
- **The word "factory" as it uses it** (stable reference material): here a Factory is a working folder (0113).

### 4. Design principles (0104)
- **Simple and small:** §1 exists to build less: an existing database, view or rule before a new database, skill or Factory. No new database, property, select value or everyday tool.
- **Effort:** one line, offered once, and only when a smaller rung fits; a clear request with no smaller rung is done at once.
- **Lifecycle:** unchanged. A database made under §1 follows 0134; a quote's finding leads to a proposal, as any correction does.
- **macOS and Windows:** §1 is text both agents read; §2 is the CLI's, with one result on both.

## Consequences

- `build/TASKS.md`:
  - CC-381 takes §1's reference; CC-452 takes §1's two scenarios;
  - CC-378 takes §2's contract and CC-380 its code and tests;
  - the 0.20.0 section gains an Added by 0138 paragraph, and the roadmap table's 0.20.0 line names it;
  - no new row but this record's (CC-496).
- `docs/v2-ideas.md` and `AGENTS.md` name it; `docs/v2-ideas.md` gains §3's two later ideas.
- "Amended by 0138" lines in 0123 and 0134.
- No spec, CLI, skill, template, Notion or CHANGELOG change in this decision's own PR.

## Evidence

- The author's request of 2026-12-08 for the study, and the answer to its two recommendations the same day: "sure. record them".
- The author's second answer of 2026-12-08, to "Do you want the restraint scenarios added to CC-473 and CC-381?": "yes you can".
- The course project, read from a clone on 2026-12-08 (its application's memory, search, approval and eval files, and nine exercise explainers), with none of its code run; none of its text, code or data is copied.
- icm-architect, read from a clone on 2026-12-08 at commit `8bc2f56` (its `SKILL.md`, four reference files, fourteen templates and the headers of four Python scripts), with none of its code run. Its ideas are described here in the brain's terms; none of its text or code is copied.
- The comparison with: `templates/brain/AGENTS.md` (the rules block, 2,226 words at `main` c8937576); `docs/design-principles.md` §3; 0133 §1, §4 and §8; 0134 §2 and §7; 0123 §6 and §8; `spec/cli.md`'s lint rules (`passage-ref`, `extract-passages`, `source-hash`; none compares a quote with its passage); `spec/capture-and-review.md` §5.1; CC-455's accepted defaults.
