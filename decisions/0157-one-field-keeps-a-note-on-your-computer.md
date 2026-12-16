# 0157 — One field keeps a note on your computer

**Status:** Accepted
**Date:** 2026-12-16
**Release:** 0.21.0
**Amends:** [0077](0077-trust-repair-in-0-13-0.md) §1 (one more condition for evidence that leaves the computer; nothing in it is loosened); [0152](0152-the-local-server-s-contract-three-marks-names-pass-captures-wait-and-the-version-range.md) (what `read_note` answers for such a note)
**Keeps:** [0003](0003-proposal-review-flow.md), [0055](0055-domains-capture-and-review.md), [0096](0096-one-place-to-decide.md), [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §8
**Amended by:** —

## Context

0142 §8 planned one field that says where a note may go, read by `sync render`, the local server and the context packs. Until now a note was either in the brain, and then everywhere the brain publishes, or excluded, and then nowhere, the agent's own session included. There was no way to say "use this when we work together, and show it to nobody else": a salary review, a health note, a person you are thinking of replacing.

## Decision

### 1. One value, `local` (the author's answer, 2026-12-15)
`reach` is an optional frontmatter field with one value, `local`. A note with it stays off Notion, the local server's answers and the context packs. The agent in a brain session still reads it. A note with no field behaves as today. Example: the decision "Close the Lisbon office" with `reach: local` is found when you ask in a brain session, and Claude Desktop finds nothing.

### 2. It only takes away
What a note may show is decided first by the eligibility rule (0077), over the whole brain, and the field then removes. It never brings back a withheld note, and removing a local source from view never changes what rests on it. Any value present counts as `local`, so a typo hides a note and `brain lint` reports it; it never shows one.

### 3. It covers the same text wherever the brain holds it
The other versions of a source, a meeting and its transcript, a message's attachments, a Document kept whole from a source or promoted from a decision, and the Briefs of a local project or area follow the mark, whichever of them carries it. An ordinary note drawn from a local source doesn't: the session asks, and marks it too if you say so. A note that replaces or absorbs a local one takes the mark.

### 4. A view that leaves the computer carries neither its text nor its name
Briefs, the Decision log, an Area's read and the weekly row are written without it. A report about it stays off Notion. Where another note points to it, by a link, its id, its path or its file name, "a note" is written instead, and no reply gives its id as replaced or replacing. The cost, accepted: these views are one file each, so the Brief in Git doesn't list it either.

### 5. A note already in Notion
Nothing more of it is sent, and **its Notion page stays as it is until you remove it**: the brain never deletes, archives or empties it. The session says so when it marks the note. The same holds for your own links to that page, an Area on a project for one: they are not cleared. Example: you mark the project "Office move"; its page keeps last week's text, and you move it to the trash yourself.

### 6. A proposal about it is decided in the session
It is never an item of the weekly row, and no line of the week names it.

### 7. You set it in your words, or in the file
"Keep this one on my computer" makes the agent write the line; the line in the file does the same. There is no command, no Notion property and no database.

## Consequences

- The mark isn't about Git: the note still goes to your private repository.
- It finds links and ids, not names in prose. A shared note that says "Lisbon closes in May" in its own sentence still says it: mark that note too.
- A linked repository's session on the same computer still reads a local memory, as a brain session does.
- A second value (Notion but no app, for one) would need a new decision.
- macOS and Windows do the same; nothing new to install or approve.

## Evidence

- The author's answer to CC-524's scope question, 2026-12-15.
- [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §8; [spec/eligibility.md](../spec/eligibility.md) §18; [spec/cli/mcp.md](../spec/cli/mcp.md) §5.54.9, which kept the place for it.
