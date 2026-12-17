# 0169 — The brain's program reads Notion and writes its properties, with your own token

**Status:** Proposed
**Date:** 2026-12-17
**Release:** 0.22.0 (reads; writes in 0.22.0 or a release of their own, as 0144 §7 allows)
**Amends:** [0015](0015-notion-access-via-mcp.md) (the program may call Notion, for reads and property writes only); [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §12 (whether the program ever holds a Notion token: yes, yours, in the secure store)
**Keeps:** Markdown and Git canonical; Notion as the human interface; no unrestricted two-way sync; page bodies and every judgement with the agent (0144 §7); [0137](0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) (sign-in from the secure store); [0146](0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md); [0104](0104-product-design-principles.md); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md)
**Amended by:** —

This is the decision 0142 §9 asked for, proposed by CC-529 for the author. It takes effect only when the author accepts it, in CC-528's second planning PR; until then 0015 stands and nothing in the CLI calls Notion.

## Context

0142 §9 asked for a measured trial: a small program reads every configured database with paging and writes properties from a render plan, against today's path, where the agent does both through its Notion connection. CC-529 ran it on the test space at 0.21.0 (`eval/notion-trial`), on the same seeded state for each path, through the guard and with the space's existing token. Each path published the same changes: the Summary of 30 people and organisations, two new people, and one edit of yours in Notion on a page the brain also changed.

**What was run.** The program, twice (no model). Today's path once in Claude Code and once in Codex, through the local connection's tools that every end-to-end session uses.

| | Program | Claude Code | Codex |
|---|---|---|---|
| Pull: rows missed | 0 of 193 the skill reads (335 read: Tasks whole) | 0 of 193 | 0 of 193 (390 read: Tasks whole) |
| Pull: time | 79 s and 72 s, page bodies included | 764 s | 153 s |
| Pull: Notion characters the model read | none | about 442,000 | about 595,000 |
| Pull: cost | no model | 14.1 million tokens in, $6.00 | 1.2 million tokens in, not reported |
| Publish: fields as planned | 31 of 31 | 31 of 31 | 31 of 31 |
| Publish: outside the plan | 0 | 0 (and 16 rows you made in Notion given their Brain ID, from the pull's plan) | the same as Claude Code |
| Publish: pages made twice | 0 | 0 | 0 |
| Publish: your edit | kept, though it was made after the pull | kept (made before the pull) | kept (made before the pull) |
| Publish: time and cost | 125 s and 120 s, no model | 905 s, $8.34 | 224 s, not reported |
| An interrupted save | settled by reading Notion, nothing sent twice | not measured | not measured |
| Undo | 29 pages put back from the values kept before; the 2 created pages left | none: Notion's page history only | the same |

The program's trial stopped at the plan and didn't apply it, so it published only the changes above. Applying the plan, which links the 16 rows the seed made in Notion, is `sync apply`'s work and is the same in both paths.

**What was read, not run.** Notion's own documents (2026-12-17): the local connection says it is "no longer actively maintained or supported" and points to the hosted one. The hosted connection signs in per person in a browser; a token with no browser exists only on Business and Enterprise plans, made by a workspace owner. Its query returns at most 100 rows and no cursor, so a database over 100 rows can't be read to its end through it (the test space's Tasks has 152). The REST API allows about 3 queries a second and pages through any database. An internal integration's token is made by a workspace owner, reaches only the pages shared with it, and Notion asks that it be kept out of code and in a secret store.

**What the figures show.** On this space both paths are correct: no row missed, no page made twice, every planned field written. They differ in what it costs and in what is safe when something goes wrong. The program reads in about a tenth of Claude Code's time with no model at all. It is the only path that read a page again before writing, so it alone kept an edit you made between the pull and the write. It is also the only one that finished an interrupted save without sending twice, and the only one that can undo its own writes. In Claude Code's pull, the agent read each reply and then wrote it out again as a file for `sync snapshot`: ten file writes holding about 214,000 characters. That is work a program does without a model.

## Decision

*Proposed. The author chooses one of these in CC-528's second PR.*

1. **The program reads Notion and writes its properties (recommended).** The brain's program reads every database the pull needs, to its last page. It writes the property changes `sync render` gives, each one after reading the page and with a read-back, and keeps a journal that settles an interrupted save and can undo. The agent keeps page bodies, templates, every question for you and every judgement. *Example:* "catch up" runs `brain sync pull` and `brain sync publish`, and the agent reads a two-line summary instead of half a million characters of Notion replies.
2. **Reads only, for now.** The program reads; the agent still writes properties, one step at a time, as the program gives them (0144 §7, the second column). The writes get their own decision after 0.22.0.
3. **Keep 0015.** The agent reads and writes as today. 0142 §3.3's coverage check stays the guard against a missed row, and staged publication (0146) is built into the agent's steps.

The recommendation is option 1. If its size doesn't fit 0.22.0, the reads ship in 0.22.0 and the writes in a release of their own, as 0144 §7 allows.

### With option 1 or 2: what a person sets up
- **Their own integration and token.** At setup, the person makes one internal integration in Notion, shares the brain's top page with it, and pastes its token once at a hidden prompt. The token goes into the computer's secure store: Keychain on macOS, Credential Manager on Windows (0137), never into the brain or its files. A person whose agent already uses the local connection has such a token today; setup moves it into the secure store.
- **Its cost in effort (0104 §4):** one step at setup of about five minutes, in Notion's own developer page, and nothing after it. A person who isn't the workspace's owner can't make the integration, and gets the agent's path (option 3) with a sentence saying why.
- **The same on macOS and Windows (0104 §7):** the program uses the platform's secure store; the calls are the same.

### Which connection, for whom (0167)
- **Setup recommends** the hosted connection for the agent's own work (page bodies, templates, views), since Notion maintains it, and the token above for the program.
- **A person connected with a token** (the local connection) keeps it working; setup moves the token into the secure store and suggests the hosted connection for the agent.
- **An unattended run** uses the program with the token from the secure store for every read and property write. The hosted connection needs a browser sign-in except on Business and Enterprise plans. So a page body that an unattended run would write waits for the next session when the agent has no connection that works without a person. CC-528 confirms this with the build.

## Consequences
- CC-528's second PR records the author's choice. With option 1 or 2 it adds rows for the reads, the writes and the secure store, with their specs first; the rows that waited on this decision (CC-268, CC-542, CC-552, CC-592) take its answer.
- With option 3, 0144 §7's second column is the plan and nothing in the CLI calls Notion.
- The trial's code stays in `eval/notion-trial` as the measure to run again on a larger space (CC-631).

## Evidence
- CC-529's PR: the result table, the runs on the test space at 0.21.0 (2026-12-17), and `eval/notion-trial/README.md` for what each path did and how each figure was counted.
- Notion's documents, read on 2026-12-17: the [local connection's README](https://github.com/makenotion/notion-mcp-server), [getting started with the hosted connection](https://developers.notion.com/docs/get-started-with-mcp), its [database tools](https://developers.notion.com/guides/mcp/tools-databases-reference), [request limits](https://developers.notion.com/reference/request-limits) and [authorization](https://developers.notion.com/docs/authorization).
