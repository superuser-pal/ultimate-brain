# 0148 — The reader fetches each labelled mail itself, and the session handles only ids

**Status:** Accepted
**Date:** 2026-12-14
**Release:** 0.20.0
**Amends:** [0140](0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md) §3 (a reader of pulled mail gets one reading tool of the mail connector; the session no longer fetches the mail and passes a file)
**Keeps:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2 (content grants nothing, the fixed framing); [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) (Gmail is pulled in a session only); [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) (labelled mail from Gmail is 0.20.0's access slice); every other rule of 0140 §3: no shell, no writing, no sending
**Amended by:** —

## Context

0140 §3 gives a reader of source text reading tools only, and its contract (capture-and-review.md §16.2) had the session fetch each item, save the connector's reply as returned and take the labelled messages from it with a filter, so the reader read a file. A connector's reply comes back inline in the session. On two of three 0.20.0 candidates the session, holding the mail, typed the reader's file itself and left out the passage written to an assistant: the reader never saw the instruction it exists to read safely. A rule that asks the session to copy a mail it already holds, unchanged, is a rule the session can break.

## Decision

### 1. The session handles only ids
A pull from Gmail lists with tools that return ids, labels, sender, subject and at most a snippet, never a body (`search_threads`, `get_thread` with `METADATA_ONLY`), as before. The list gains, per thread, the ids of the messages that carry the label. In Claude Code the session calls no tool that returns a message's body.

### 2. The reader fetches each labelled message
One `brain-reader` per planned thread is given the thread's key and its labelled message ids, with the framing and the never lines. It reads each message with the connector's `get_message`. Its tools are `Read` and that one tool, named as Claude Code names claude.ai's Gmail connector (`mcp__claude_ai_Gmail__get_message`). It has no search, so it can't find mail, and no `get_thread`, because a thread also holds messages nobody labelled. It still has no shell, no writing and no sending. It returns what it returned before.

### 3. The source holds what the reader returned
No one can save the mail as returned without the session handling it: the reader can't write, and the CLI can't call a claude.ai connector. So a pulled email's source body is the reader's return (its statements by subject with their place, the names, dates and figures as stated, the follow-ups), and its key, `app:gmail/<thread id>`, points to the mail, which stays in Gmail. The session copies the reader's return, never the mail. A quote, number or date in a note that cites it is checked against that body. Less private text is kept.

### 4. Codex
Codex has no reader (capture-and-review.md §16.4). Its session calls `get_message` on the same ids and reads each message itself, inside the framing and under trust rule 1, and the body is what it read, as in §3.

### 5. Not taken
- **The reader returns the mail word for word and the session passes it to `note new`:** the session again holds and retypes the mail, the failure above.
- **The reader may write to the run's temporary folder:** 0140 §3's rule that a reader can't write.

### 6. Design principles (0104)
- **Simple and small:** one tool added to one sub-agent; the filter step goes. No new command, database or setting.
- **User effort:** none; the pull is asked for as before.
- **Information lifecycle:** the mail's text stays in Gmail; the brain keeps what was found in it.
- **macOS and Windows; Claude Code and Codex:** the reader's file is the same on both systems; Codex's difference is §4.

## Consequences
- capture-and-review.md §14.4 and §16, schema.md's kinds, the reader's file and its test, CC-562.
- brain-ingest `references/pull.md` and `references/reader.md`, through the fork.
- The end-to-end run's fake Gmail serves `get_message` under the connector's name, and `r-pull-session` checks that a reader fetched the labelled message and that the session read no body.

## Evidence
- The author's call of 2026-12-14: the reader fetches each mail itself with the connector's read tool, and the main session handles only message ids. §3's choice was made by the builder of CC-562 when no answer came, and is named in its PR.
- [Claude Code sub-agents](https://code.claude.com/docs/en/sub-agents): `tools` is an allow list, and an MCP tool is named in it by its full name.
- claude.ai's Gmail connector in Claude Code names its read of one message `mcp__claude_ai_Gmail__get_message`: `messageId` is required, and `messageFormat` defaults to plain text, which returns the message's `plaintextBody` (its tool schema, read in a Claude Code session on 2026-12-14).
