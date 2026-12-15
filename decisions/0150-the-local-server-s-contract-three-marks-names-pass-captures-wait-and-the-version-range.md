# 0150 — The local server's contract: three marks, names pass the scan, a capture waits for you, and the version range

**Status:** Proposed (accepted when its PR merges)
**Date:** 2026-12-15
**Release:** 0.21.0
**Amends:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §4 (three marks on commands in place of two, §1; names pass the scan in the server's answers, §2); [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §7 (the desktop extension refuses a version outside a range, not any difference, §4)
**Keeps:** [0003](0003-proposal-review-flow.md); [0015](0015-notion-access-via-mcp.md); [0016](0016-typescript-on-node.md); [0074](0074-scoped-memory-handovers-and-bounded-recall.md); [0077](0077-trust-repair-in-0-13-0.md) (one eligibility rule for every read); [0104](0104-product-design-principles.md); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §3 and §4 (an app writes only as a capture; nothing rises without your yes); [0140](0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md) §1, whose "To settle" lines §5 settles; [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §5.1 and §8

## Context

0.21.0 gives Claude Desktop a local server that reads the brain and adds captures. A read of the code before this contract found four rules that didn't hold as written:

- **"Each command is marked read or act"** (0123 §4) would let an app call `status` or `proposal list`. They only read, but they name and count what the eligibility rule withholds.
- **The private-content scan stops names.** On a synthetic brain it refused 14 of 15 notes, all for a name. An answer about your projects and people has to name them.
- **A capture had no place to land.** A file at the top of the drop folder is taken in by the next scheduled catch-up, with nobody asked.
- **"Refuse a version mismatch"** (0125 §7) would ask you to reinstall the extension at every patch.

The author answered the four on 2026-12-10. 0142 §5.1 carried the second one for context packs and left the rest for this contract.

## Decision

### 1. Three marks on commands: answer, administrative, act
- An **answer** command gives evidence under the eligibility rule. An **administrative** one only reads, but what it prints is never evidence. An **act** one can change something.
- The server offers what answers, and Capture. Nothing else is offered, also when it only reads.

### 2. Names pass the scan in the server's answers
- A key or token, an email address, a path and a Notion id stop an answer. The names of your people, organisations, projects and Areas pass.
- An excluded note stays out, as everywhere: that is the eligibility rule, which comes first.
- The problem report and the setup report keep the strict rule: a name stops them.

### 3. A capture from Claude Desktop waits for you
- It lands in its own subfolder of your drop folder, outside the brain.
- The next session in the brain shows it and asks before taking it in. No scheduled run touches it.

### 4. The extension refuses only a version outside the range the brain's skills accept
- A brain upgraded within that range keeps the extension it has. Outside it, every tool refuses and names the fix.
- A patch that must force a new extension raises the range.

### 5. What 0140 §1 left to settle

**Not yet the author's answers.** The questions were put on 2026-12-15 and nobody has answered them. The worker who wrote the contract chose each default below, so the contract is whole; the author confirms or changes them before this decision is accepted.

| What | Chosen default |
|---|---|
| The tools | `search_brain`, `read_note`, `list_current_work`, `get_current_state`, `capture`. "My rules", superseded memories and views are not offered |
| The limit of one read | 1,500 words |
| The near notes a capture names | at most 3, never a memory or a withheld note |
| The error codes | the CLI's own, and seven new ones where it has none (cli.md §3.5) |
| A capture sent twice | the app makes up a key and repeats it on a retry; the same words alone never prove a retry |
| A scan hit in a search or a list | that result is left out and named; a read is refused whole |
| The key layer's checks | the five of cli.md §5.53.2, with their days |

### 6. The single bounded read

> **OPEN: the author's choice** on CC-564's comparison.

### 7. The key layer is shown and checked from the brain's files
- It is shown in `brain status`, in the session and in one line of the weekly header, with no Notion change (0125 §7).
- Five checks say what needs attention. **"A rule never applied", one of the examples of 0125's scope review, is not checked:** every session reads "My rules" whole and nothing records which rule it applied.

### 8. Design principles (0104)
- **Simple:** the server adds no rule of its own. It reuses the answer module, the scan, the switch, the version guard and the drop folder. The marks add one list.
- **Lifecycle:** a capture is a file outside the brain, then a source after your yes, then whatever your session agrees. A correction or a retry makes no second copy.
- **Notion:** no database, property or view.
- **Effort:** one file installed by hand and one switch; a question only when something waits.
- **Everyday tools:** Claude Desktop is optional, and an app that reads is not an operator (§6 there).
- **macOS and Windows:** the same file, steps and answers.
- **The lean key layer:** a capture lands underneath.

## Consequences

- The contract: `spec/cli/mcp.md` (cli.md §5.52), `spec/cli/key-layer.md` (§5.53), cli.md §3.5 and §4.3, eligibility.md §17, retrieval.md §10, memory.md §2.1, weekly-review.md §3.1.
- CC-454 builds it. CC-524 (`reach`) and CC-537 (how often a memory is used) find their places in cli.md §5.52.9. CC-527 writes the skills' words and the guides.
- "Amended by 0150" lines in 0123, 0125 and 0140.

## Evidence

- The author's answers of 2026-12-10 to the architecture read, as 0142 (Evidence) records it.
- The vendor pages, with the date read, beside each claim in cli.md §5.52.
