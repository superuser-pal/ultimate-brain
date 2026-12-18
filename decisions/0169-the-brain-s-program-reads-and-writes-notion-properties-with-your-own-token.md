# 0169 — The brain's program reads Notion and writes its properties, with your own token

**Status:** Accepted
**Date:** 2026-12-17 (proposed by CC-529; accepted by the author the same day, recorded by CC-644, CC-528's second planning PR)
**Release:** 0.22.0 (reads and property writes)
**Amends:** [0015](0015-notion-access-via-mcp.md) (the program may call Notion, for reads and property writes only); [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §12 (whether the program ever holds a Notion token: yes, yours, in the secure store); [0137](0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) (the secure store holds a second secret, your Notion token, and the program calls Notion, where 0137 kept 0015's "the brain's program calls no service")
**Keeps:** Markdown and Git canonical; Notion as the human interface; no unrestricted two-way sync; page bodies and every judgement with the agent (0144 §7); 0137 otherwise (sign-in from the secure store, nothing wakes the computer); [0146](0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md); [0104](0104-product-design-principles.md); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md)
**Amended by:** —

This is the decision 0142 §9 asked for, proposed by CC-529 and accepted by the author in CC-528's scope review (Q3, 2026-12-17), after reading the trial's figures. CC-644, CC-528's second planning PR, records it and gives the program's work its rows in 0.22.0.

## Context

0142 §9 asked for a measured trial: a small program reads every configured database with paging and writes properties from a render plan, against today's path, where the agent does both through its Notion connection. CC-529 ran it on the test space at 0.21.0 (`eval/notion-trial`), on the same seeded state for each path, through the guard and with the space's existing token. Each path published the same changes: the Summary of 30 people and organisations, two new people, and one edit of yours in Notion on a page the brain also changed.

**What was run.** The program, twice (no model). Today's path once in Claude Code and once in Codex, through the local connection's tools that every end-to-end session uses.

| | Program | Claude Code | Codex |
|---|---|---|---|
| Pull: rows missed | 0 of the 335 it read (Tasks whole); the 193 the skill reads are among them, so none of those is missed, though the program's files were counted against 335, not 193 | 0 of 193 | 0 of 193 (390 read: Tasks whole) |
| Pull: time | 79 s and 72 s, page bodies included | 764 s | 153 s |
| Pull: Notion characters the model read | none | about 442,000 | about 595,000 |
| Pull: cost | no model | 14.1 million tokens in, $6.00 | 1.2 million tokens in, not reported |
| Publish: fields as planned | 31 of 31 | 31 of 31 | 31 of 31 |
| Publish: written outside the 31 planned fields | 0, empty by construction: its trial stops at the plan and never runs `sync apply`, so it writes no link | 17, as the run recorded them: 16 links (a Brain ID set on each of the 16 rows the seed made in Notion, as the pull's plan imports them, 0021) and 1 Summary on one of those rows, in the same write as its link. The Summary is content, not a link: `sync render` proposed it for the row it had just imported; the agent made nothing up | the same 17 as Claude Code |
| Publish: pages made twice | 0 | 0 | 0 |
| Publish: your edit | kept, though it was made after the pull | kept (made before the pull) | kept (made before the pull) |
| Publish: time and cost | 125 s and 120 s, no model | 905 s, $8.34 | 224 s, not reported |
| An interrupted save | settled by reading Notion, nothing sent twice | not measured | not measured |
| Undo | 29 pages put back from the values kept before; the 2 created pages left | none: Notion's page history only | the same |

The program's trial stopped at the plan and didn't apply it, so it published only the changes above, and its "0 written outside the planned fields" can't be compared with the agents' 17. Applying the plan, which links the 16 rows the seed made in Notion, is `sync apply`'s work and is the same in both paths; its small cost is left out of the agents' time and cost above.

**The run recorded FAIL for both agents' publish.** Its check was "no field outside the plan changes", and both agents' runs failed it on the 17 fields above. The measure was then changed, after the result was seen, to count a write on a row whose Brain ID goes from empty to set as linked by the plan; that change also counted the Summary as a link. The runs' results files still say FAIL. Counted apart, as here, the 16 links are the plan's (0021) and the Summary is a content write the product's own render proposed; neither is a write the agent invented. The decision doesn't rest on this row: both paths wrote all 31 planned fields, and the difference that decides is what is safe when something goes wrong.

**What was read, not run.** Notion's own documents (2026-12-17): the local connection says it is "no longer actively maintained or supported" and points to the hosted one. The hosted connection signs in per person in a browser; a token with no browser exists only on Business and Enterprise plans, made by a workspace owner. Its query returns at most 100 rows and no cursor, so a database over 100 rows can't be read to its end through it (the test space's Tasks has 152). The REST API allows about 3 queries a second and pages through any database. An internal integration's token is made by a workspace owner, reaches only the pages shared with it, and Notion asks that it be kept out of code and in a secret store.

**What the figures show.** On this space both paths are correct: no row missed, no page made twice, every planned field written. They differ in what it costs and in what is safe when something goes wrong. The program reads in about a tenth of Claude Code's time with no model at all. It is the only path that read a page again before writing, so it alone kept an edit you made between the pull and the write. It is also the only one that finished an interrupted save without sending twice, and the only one that can undo its own writes. In Claude Code's pull, the agent read each reply and then wrote it out again as a file for `sync snapshot`: ten file writes holding about 214,000 characters. That is work a program does without a model.

## Decision

**The author's answer (Q3 of CC-528's scope review, 2026-12-17, after reading the trial's figures):** "Program reads and writes (Recommended) — The program does properties, pulls and publishes, with your token in the secure store. The agent keeps page bodies. Someone who isn't the workspace owner keeps today's agent path. Unattended runs use the program, and page bodies wait for a session. CC-528's second PR adds the adapter rows."

So option 1 is decided, and both reads and property writes ship in 0.22.0. Options 2 and 3 are kept below as what was weighed.

1. **The program reads Notion and writes its properties (decided).** The brain's program reads every database the pull needs, to its last page. It writes the property changes `sync render` gives, each one after reading the page and with a read-back, and keeps a journal that settles an interrupted save and can undo. The agent keeps page bodies, templates, every question for you and every judgement. *Example:* "catch up" runs `brain sync pull` and `brain sync publish`, and the agent reads a two-line summary instead of half a million characters of Notion replies.
2. **Reads only, for now (not chosen).** The program reads; the agent still writes properties, one step at a time, as the program gives them (0144 §7, the second column). The writes get their own decision after 0.22.0.
3. **Keep 0015 (not chosen; it remains the path of a person who can't make the integration, below).** The agent reads and writes as today. 0142 §3.3's coverage check stays the guard against a missed row, and staged publication (0146) is built into the agent's steps.

Option 1 ships whole in 0.22.0. If 0.22.0 must shrink, the writes, not the reads, move to a release of their own, by a decision (0144 §7).

### What a person sets up
- **Their own integration and token.** At setup, the person makes one internal integration in Notion, shares the brain's top page with it, and pastes its token once at a hidden prompt. The token goes into the computer's secure store: Keychain on macOS, Credential Manager on Windows (0137), never into the brain or its files. A person whose agent already uses the local connection has such a token today; setup moves it into the secure store.
- **Its cost in effort (0104 §4):** one step at setup of about five minutes, in Notion's own developer page, and nothing after it. A person who isn't the workspace's owner can't make the integration, and keeps today's agent path (option 3) with a sentence saying why.
- **The same on macOS and Windows (0104 §7):** the program uses the platform's secure store; the calls are the same.

### Which connection, for whom (0167)
- **Setup recommends** the hosted connection for the agent's own work (page bodies, templates, views), since Notion maintains it, and the token above for the program.
- **A person connected with a token** (the local connection) keeps it working; setup moves the token into the secure store and suggests the hosted connection for the agent.
- **An unattended run** uses the program with the token from the secure store for every read and property write. The hosted connection needs a browser sign-in except on Business and Enterprise plans. So a page body that an unattended run would write waits for the next session, which writes it; the run names what waits.

## Consequences
- 0144 §7's first column is the plan for 0.22.0. CC-644 records the author's choice and adds rows for the reads, the property writes and the token in the secure store, each with its spec first; the rows that waited on this decision (CC-268, CC-531, CC-542 part 2, CC-552, CC-592) take its answer. Until the reads' row merges, nothing in the CLI calls Notion.
- The skills keep today's path for a person with no token, so 0144 §7's second column stays alive for them; it is tested, not dropped.
- The trial's code stays in `eval/notion-trial` as the measure to run again on a larger space (CC-631).

## Evidence
- CC-529's PR: the result table, the runs on the test space at 0.21.0 (2026-12-17), and `eval/notion-trial/README.md` for what each path did and how each figure was counted.
- Notion's documents, read on 2026-12-17: the [local connection's README](https://github.com/makenotion/notion-mcp-server), [getting started with the hosted connection](https://developers.notion.com/docs/get-started-with-mcp), its [database tools](https://developers.notion.com/guides/mcp/tools-databases-reference), [request limits](https://developers.notion.com/reference/request-limits) and [authorization](https://developers.notion.com/docs/authorization).
