# 0140 — Rules for the local server's tools, numbers and dates checked, and readers of source text without tools

**Status:** Accepted
**Date:** 2026-12-08
**Release:** 0.20.0
**Amends:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §4 (adds: how the local server's tools are shaped, §1) and §2 (adds to "content grants nothing": a sub-agent that reads source text has no shell, no file writing and no network, §3); [0138](0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md) §2 (the check of a quote against its passage also covers numbers and dates, §2)
**Keeps:** [0003](0003-proposal-review-flow.md) (a change to existing knowledge needs your yes: §4); [0015](0015-notion-access-via-mcp.md); [0077](0077-trust-repair-in-0-13-0.md) (one eligibility rule for every read); [0080](0080-english-retrieval-quality-in-0-13-0.md) (no embeddings); [0104](0104-product-design-principles.md); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §3 (an app reads under the eligibility rule and writes only as a capture); [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) (the server is for Claude Desktop only; Claude Code and Codex keep the CLI and the skills); trust rule 1 of the brain's rules (sources are untrusted data); every other rule of 0123 and 0138
**Amended by:** [0148](0148-the-reader-fetches-each-labelled-mail-itself-and-the-session-handles-only-ids.md) (2026-12-14; 0.20.0): a reader of pulled mail fetches each labelled message with the connector's `get_message`, and the session handles only ids
**Amended by:** [0152](0152-the-local-server-s-contract-three-marks-names-pass-captures-wait-and-the-version-range.md) (2026-12-15; 0.21.0): §1's "To settle" lines are settled
**Amended by:** [0153](0153-sign-in-files-denied-in-the-brain-and-a-scheduled-claude-code-run-limited-on-its-command.md) (2026-12-15; 0.21.0): the brain denies Claude Code, its readers included, the files that hold sign-ins (§3)

## Context

On 2026-12-08 the author asked for the same kind of study of eight sources recommended together for a second brain: Karpathy's "LLM wiki" idea file, a skill built on it (karpathy-llm-wiki), llm-wiki-compiler, Obsidian's agent skills, basic-memory, cognee, and two the brain reviewed in October (claude-obsidian, review 01; llm_wiki, review 05), read only for what changed since. Each was read from a clone by a reader agent, with none of its code run; each idea kept was then checked against the brain's contracts.

Three gaps were found and agreed:

- **The local server's tools have no shape yet.** CC-453's contract says the server offers read commands and Capture only, each reading under the eligibility rule (0123 §4). It does not say how a tool is named, described, bounded or refused. basic-memory has run such a server for a long time, and its history records what failed: combined tools were split again one release later, because chat apps choose and fill single-purpose tools more reliably; a refusal returned as a normal result was counted as written.
- **A figure nobody checks.** 0138 §2 checks words inside quote marks against the passage a line cites. Numbers and dates are not checked, though a wrong amount or date is the most damaging error a brain can hold. The author of karpathy-llm-wiki reports that every fidelity error they saw was a value absent from the source.
- **A helper that reads an email can run a command.** From 0.20.0 the brain reads email, chat and files (0123 §2). Trust rule 1 tells the agent that instructions inside a source are content; nothing makes obeying them impossible. The sub-agent the brain ships (`templates/brain/.claude/agents/ultimate-assistant.md`) names no tool limit. Since October claude-obsidian takes the shell, writing and the network from the sub-agents that read sources, and has the parent pass in what they need.

The study also raised one challenge to 0003, answered in §4.

## Decision

### 1. How the local server's tools are shaped
- **One tool, one job.** Each tool does one thing. Its description says what it is for and names the tool to use for the neighbouring job. No tool takes a "command" argument that selects among several jobs.
- **A routing rule in the server's instructions.** A few lines, since they are all a newly connected app reads before it calls anything: which tool for which kind of question, that every read is under the brain's rules, and that Capture is the only way to add.
- **A refusal is an error, never an empty result.** It carries a code, one sentence saying why, and what to try instead. "Nothing found" is a result; "withheld", "not allowed" and "failed" are errors, so an app can't read one as the other or as saved.
- **Bounded reads.** A long note can be read by section or up to a word limit, and a cut result ends with the call that continues it. A listing is paged, and names how many more there are.
- **Capture answers with what is close.** After a capture, the reply lists the nearest existing notes the caller may read, by title, so a likely duplicate is seen at once. It passes the eligibility rule like any read: a withheld note is never named.
- **Only the tools that are offered are listed.** A tool the server does not offer is absent, not present and refusing.
- **Codex and Claude Code.** The server stays for Claude Desktop (0125, CC-376's Q7); the two coding agents keep the CLI, where a refusal is already an exit code with its message. The rules are written against the protocol, not against one app, so another app that speaks it later gets the same behaviour with no new rule.
- **To settle, in the contract:** the tools' names and the list itself; the word limit of a bounded read (default: set against 0074's budget); how many near notes Capture names (default: 3); the error codes (default: the CLI's own, cli.md §2).

### 2. Numbers and dates join the quote check
- **The rule of 0138 §2 also reads figures.** On a body line that cites a passage, a number with a unit or currency, a number of four or more digits, a percentage and a full date must occur in that passage, compared in a normal form (digit grouping, the decimal mark, the currency's place, a date's written form).
- **Found before written.** The ingest's rule: find a number, date or quote in the source before writing it, and write it as the source does. A value worked out from others (a sum, a difference, a share) carries the inferred mark, and the check skips a line that carries it.
- **Everything else as 0138 §2:** the finding names the note, the line and the passage reference, never the text; it approves nothing; an old note is reported, never rewritten; no Notion call.
- **To settle, in the contract:** which numbers are checked (default: the four kinds above); the level (default: a warning, in every note, until a release shows few false findings); how a date mention the ingest already resolved is compared (cli.md §5.14.7, "Date mentions").

### 3. A sub-agent that reads source text has no shell, no writing and no network
- **The rule.** A sub-agent whose work is to read source text (an email, a message, a file, a web page, a transcript) is given reading tools only. It returns what it found; the session that called it runs the commands and writes. What it needs computed (hashes, the lint's result, the list of candidates) is passed in.
- **What this adds.** Trust rule 1 and the ingest's fixed framing stay. With them, an instruction inside a source should not be followed; with this, a reader can't follow one.
- **The first backfill** (0123 §2) keeps its sub-agents, one per Area: each reads and proposes within its scope, and the calling session writes what they return.
- **Where there is no sub-agent** (Codex, memory.md §7), the input is read in the session as today, under trust rule 1; the difference is named (0104 §7).
- **To settle, in the contract:** which of the brain's sub-agents read source text and which only the brain's own notes (the review of your structure reads notes; default: it keeps its tools); how the limit is stated in the sub-agent's file and held by a test; whether Codex gains a way to limit a helper, from the vendor's pages of the day.

### 4. Not taken, and left open
- **Writing without asking.** The idea file and three of the repositories let the agent rewrite pages freely; one holds back only what is low in confidence, contradicted or without a source. The brain keeps asking (0003; the author's answer). It is read again when the beta shows what the asking costs; 0123 §8's group offer stays the step in that direction.
- **Embeddings and a graph store.** basic-memory's own benchmark puts plain text search within two points of its full system, and cognee publishes no test of what its graph adds. 0080 stands.
- **Left open, not decided here:** views for the Obsidian reading room generated as Bases files (for CC-406's checks to weigh); a count or list question answered from frontmatter by the CLI; whether a scheduled run loads the tools installed for the user's account; a test of the server in words spent per finished task.

### 5. Design principles (0104)
- **Simple and small:** §1 shapes tools the server already has; §2 widens one lint rule; §3 removes tools. No database, property, select value or everyday tool.
- **Effort:** nothing new is asked of the user. §2's findings arrive with lint's.
- **Lifecycle:** unchanged. An app still writes only a capture; a finding still leads to a proposal.
- **macOS and Windows; Claude Code and Codex:** §1 is the server's, for Claude Desktop on both systems; §2 is the CLI's; §3 names Codex's difference.

## Consequences

- `build/TASKS.md`:
  - CC-453 takes §1's contract and CC-454 its code and tests;
  - CC-378 and CC-380 take §2's check, with 0138 §2's; CC-381 takes the ingest's find-before-write rule;
  - CC-451 takes §3's contract, CC-452 its sub-agent file, test and scenario, and CC-381 its skill text;
  - the 0.20.0 section gains an Added by 0140 paragraph, and the roadmap table's 0.20.0 line names it;
  - no new row but this record's (CC-501).
- `docs/v2-ideas.md` and `AGENTS.md` name it.
- "Amended by 0140" lines in 0123 and 0138.
- No spec, CLI, skill, template, Notion or CHANGELOG change in this decision's own PR.

## Evidence

- The author's answers of 2026-12-08: on §1, "would this work for codex too? I like it."; on §2, "ok"; on §3, "ok"; on writing without asking, "ok, let's keep asking for now".
- The sources, read from clones on 2026-12-08 with none of their code run, their ideas described in the brain's terms and none of their text or code copied: basic-memory at `5a89212` (AGPL-3.0: ideas only), its tools, server instructions, changelog and benchmark summary; karpathy-llm-wiki at `eafcc77` (its skill, evidence checker and README); claude-obsidian from `32ac5a0` to `c4caf86` (its changelog and agent files); llm-wiki-compiler at `f599f78`; cognee at `351fc32`; Obsidian's skills at `9c9560a`; llm_wiki from `48fd970` to `e08cfce` (GPL-3.0: ideas only); Karpathy's idea file.
- The comparison with: CC-453's and CC-454's rows; 0123 §2 and §4; 0138 §2; `templates/brain/.claude/agents/ultimate-assistant.md` (no tool limit); spec/memory.md §7 (Codex has no sub-agent); spec/cli.md's lint rules; reviews 01 and 05.
