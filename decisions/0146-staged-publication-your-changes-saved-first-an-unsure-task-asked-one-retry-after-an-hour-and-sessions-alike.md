# 0146 — Staged publication: your changes saved first, an unsure task asked, one retry after an hour, and sessions alike

**Status:** Accepted
**Date:** 2026-12-10
**Release:** 0.22.0 (the build, planned by its scope review, CC-528)
**Amends:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.10 (this is the decision its design ends in) and §12 (automatic commits and a retry of a failed slot are decided here)
**Keeps:** [0015](0015-notion-access-via-mcp.md) (the agent makes the Notion writes until 0.22.0's spike decides); [0086](0086-the-brain-works-on-main-and-early-access-requires-gh.md) §2 (an unattended run off its working branch stops at once); [0051](0051-unattended-catch-up-and-schedules.md) as amended; [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §7 (only the latest missed slot is caught up); 0142 otherwise
**Amended by:** —

## Context

0142 §3.10 asked for a design of how a scheduled run publishes, so that a timeout or a crash never leaves a duplicate page or a half-finished write, and said the design ends in a decision. The design is [docs/staged-publication.md](../docs/staged-publication.md) (CC-520): prepare locally, note each write before it is sent, settle a write whose end is unknown by reading Notion, and send it again only then. It walks five cases end to end.

Four of its choices were the author's. Each was asked with an example and a recommended option, and the author answered on 2026-12-10: 1a, 2a, 3a, 4a, each the recommended one.

1. **Your unsaved changes when a scheduled run starts.** *Last night you changed two notes in your editor and didn't commit them; the catch-up starts at 07:30.* (a) Save them first in a commit of their own and go on; (b) leave them alone and take in only what doesn't touch them; (c) do nothing until you have saved them.
2. **When the brain can't tell whether a task it made arrived.** *The catch-up created "Send Ana the deck", the reply was lost, and you renamed the task before the next run.* (a) Ask you; (b) make it again, and risk two; (c) leave it, and risk none.
3. **When Notion fails halfway through a scheduled run.** *Forty pages to send; the connection drops in the third group of ten.* (a) Try once more about an hour later; (b) wait for the next scheduled time; (c) try every 15 minutes until it works. The question added: "This also covers a run that ran out of time or was cut off by the computer shutting down. It doesn't cover one that needs you, such as an expired sign-in."
4. **Sessions too.** *You say "catch up" in a session.* (a) The same steps as a scheduled run; (b) scheduled runs only.

## Decision

### 1. Your unsaved changes are saved first
When a scheduled run starts on a brain with changes you haven't committed, it saves them first, in a commit of their own, then works as usual. When they can't be saved safely, the run does nothing and names the files. The commit's message ("Your changes, saved before the catch-up" is a working wording) and what counts as not safe (a broken note, a password in the text and a half-finished merge are examples) are the build's contract.

### 2. A task the brain can't place is asked
When the brain can't tell whether a task it made arrived (it was made, no answer came, and you renamed it before the next run), it asks in the next session whether that task is the one it made, and makes nothing until then.

### 3. One retry, about an hour later
When Notion fails halfway through a scheduled run, and for a run that ran out of time or was cut off, the run is tried once more about an hour later, then waits for the next run. This retry doesn't cover a run that needs you, such as an expired sign-in: that run keeps today's behaviour (spec/cli.md §6.1, "A failed Notion read").

### 4. Sessions follow the same steps
A session, when you say "catch up", follows the same steps as a scheduled run.

## Consequences

- The design's §3 and §4 follow these answers; its build is planned by 0.22.0's scope review (CC-528), with what the spike of 0142 §9 (CC-529) finds.
- Tasks that no later run makes ([#624](https://github.com/superuser-pal/ultimate-brain/issues/624)) are fixed in full by this design. 0.20.0's skills already make, at an input's first publish, the tasks of a meeting or source an earlier run ingested and didn't publish (brain-catch-up references/publish.md step 4.1.2, "Tasks an earlier run didn't make"; CC-551). A meeting or row published before its tasks were made is left to this design.

## Evidence

- [docs/staged-publication.md](../docs/staged-publication.md): the design, its five cases and the four questions.
- The author's answers in the session of 2026-12-10, relayed to CC-520.
- Issue [#624](https://github.com/superuser-pal/ultimate-brain/issues/624), found by reading the skills and specs for CC-520.
