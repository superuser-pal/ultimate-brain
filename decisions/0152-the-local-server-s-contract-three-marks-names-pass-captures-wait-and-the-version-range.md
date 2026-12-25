# 0152 — The local server's contract: three marks, names pass the scan, a capture waits for you, and the version range

**Status:** Accepted
**Date:** 2026-12-15
**Release:** 0.21.0
**Amends:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §4 (three marks on commands in place of two, §1; names pass the scan in the server's answers, §2); [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §7 (the desktop extension refuses a version outside a range, not any difference, §4)
**Keeps:** [0003](0003-proposal-review-flow.md); [0015](0015-notion-access-via-mcp.md); [0016](0016-typescript-on-node.md); [0074](0074-scoped-memory-handovers-and-bounded-recall.md); [0077](0077-trust-repair-in-0-13-0.md) (one eligibility rule for every read); [0104](0104-product-design-principles.md); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §3 and §4 (an app writes only as a capture; nothing rises without your yes); [0140](0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md) §1, whose "To settle" lines §5 settles; [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §5.1 and §8
**Amended by:** [0157](0157-one-field-keeps-a-note-on-your-computer.md) (2026-12-16): what `read_note` answers for a note that stays on your computer
**Amended by:** [0166](0166-save-this-chat-a-short-handoff-you-approve-once.md) (2026-12-16; 1.next, once built): §3 and §5: a handoff you approved in the chat is taken in without a second question, and saving the same chat again is a new version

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

Put to the author and answered on 2026-12-15. The third column says whose answer each line is.

| What | In the contract | Whose |
|---|---|---|
| The tools | `search_brain`, `read_note`, `list_current_work`, `get_current_state`, `capture`. "My rules" and views are not offered | the author's |
| A scan hit in a search or a list | only that result is left out, and the reply says so; reading that part of the note is refused, so its other lines wait for a brain session | the author's |
| The near notes a capture names | at most 3 titles, never a memory or a withheld note | the coordinator's default |
| The error codes | the CLI's own, and seven new ones where it has none (cli.md §3.5) | the coordinator's default |
| The limit of one read | 1,500 words, with the list of sections | the author's |
| A capture sent twice | the app makes up a key and repeats it on a retry; the same words alone never prove a retry. Same key and words: one save. Same key, other words: an error. Another key: two captures, shown together when their words are the same | the author's |
| The key layer's checks | the five of cli.md §5.55.2, with their days; "a rule never applied" is dropped (§7) | the author's |

### 6. Ordinary reads, and what CC-564's comparison adds

**The author's choice (2026-12-15): ordinary reads only.** No single bounded read, and no sixth tool.

CC-564 asked twelve questions of the reference brain in two ways, with the same callers, parts and budget ([#700](https://github.com/superuser-pal/ultimate-brain/pull/700)). At 4,000 tokens:

| Way of reading | Complete | Leaks | Calls, mean | Tokens, mean |
|---|---|---|---|---|
| ordinary search and reads | 10 of 12 | 0 | 5 | 2,552 |
| one bounded read, simulated | 9 of 12 | 0 | 1 | 2,150 |

CC-563 asks for a gain of at least two cases with none lost. The bounded read gains none and loses one, where it returned another project's follow-up. It saves calls, and at 2,000 tokens it is ahead by one case. Twelve cases on one small brain don't prove one design better, so the simpler one stays.

What the comparison adds to the reads, as the coordinator's default:
- **A read shows the id of what the note replaced,** and `read_note` takes that id with `historical`, an explicit read of the past. The order of the historical search doesn't change. The author's yes to the tools was given before this argument existed.
- **A withheld predecessor is an error,** never an empty result: its id is shown and reading it says it is withheld. A file that can't be read is counted in the answer for the same reason.
- **Search has no date filter,** and the server's instructions say so. "What changed since" rests on the dates of the notes found, and an answer says that finding nothing newer proves nothing.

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

- The contract: `spec/cli/mcp.md` (cli.md §5.54), `spec/cli/key-layer.md` (§5.55), cli.md §3.5 and §4.3, eligibility.md §17, retrieval.md §10, memory.md §2.1, weekly-review.md §3.1.
- CC-454 builds it. CC-524 (`reach`) and CC-537 (how often a memory is used) find their places in cli.md §5.54.9. CC-527 writes the skills' words and the guides.
- "Amended by 0152" lines in 0123, 0125 and 0140.

## Evidence

- The author's answers of 2026-12-10 to the architecture read, as 0142 (Evidence) records it.
- The vendor pages, with the date read, beside each claim in cli.md §5.54.
