# 0150 — A pulled message is known by its key, and the scheduled pull waits for both agents

**Status:** Accepted
**Date:** 2026-12-15
**Release:** 0.21.0 (§2); the scheduled pull moves to 0.23.0 (§1)
**Amends:** [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §1 and §3 and [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §8 (the scheduled pull from an app leaves 0.21.0); [0032](0032-sources-beyond-meetings.md) and [0045](0045-review-in-one-row-fix-before-ingest.md) (for a pulled message or row, what makes a source a duplicate)
**Keeps:** [0015](0015-notion-access-via-mcp.md); [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2 and §3 (no item twice; no new token the product holds); [0134](0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) §6 (the scheduled catch-up reads a connected Notion database's marked rows); the file dedupe of 0032, Drive's included
**Amended by:** [0151](0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md) (2026-12-15; 0.21.0): §2: a version replaces only a source of its own key, a Drive file excepted; Teams messages and Google Calendar events follow the rule
**Amended by:** [0154](0154-an-unnamed-capture-is-known-by-its-row.md) (2026-12-15; 0.21.0): §2's rule also covers a capture with no text of its own
**Amended by:** [0161](0161-a-changed-drive-file-is-compared-with-the-version-it-replaces.md) (2026-12-16; 0.21.0): §2: a Drive file's version is compared only with the version it replaces; its first pull keeps the rule
**Amended by:** [0170](0170-narrow-0-23-0-and-move-four-features-to-1-next.md) (2026-12-18): §1: scheduled app pulls move to 1.next. The unattended compatibility checks travel with them.

## Context

0125 §1 put the scheduled pull in 0.21.0 only if its checks show it works the same in both agents, unattended, on macOS and Windows. CC-461 read the vendors' pages on 2026-12-15. They don't show it:

| Check | Claude Code, macOS | Claude Code, Windows | Codex, macOS | Codex, Windows |
|---|---|---|---|---|
| The apps' connectors load unattended under a subscription sign-in | documented; an open user report says none of their tools appear under launchd [1] | documented, no difference between systems stated [1] | not documented for plugins in `codex exec` [2] | not documented [2] |
| They load under `claude setup-token`, which scheduled jobs are offered | no [3] | no [3] | does not apply | does not apply |
| `--bare` is `-p`'s default | not yet, announced [4] | not yet, announced [4] | does not apply | does not apply |
| A generic MCP server works in `codex exec` | does not apply | does not apply | yes, its tools approved in advance [5] | yes, the same [5] |
| A job of the system's scheduler reads the stored sign-in | not documented for launchd; user reports of failure [6] | not documented for Task Scheduler [6] | not documented for launchd [7] | not documented for Task Scheduler [7] |

The same task asked whether two messages with one text keep their own origin (CC-563). On synthetic brains they did not. `note new` skipped any source whose text the brain already held, whatever its key:
- of two threads that both say "Approved, go ahead.", the second was skipped and its key was in no file of the brain;
- so was the second of two messages that differ only by a token, taken out before the comparison;
- a database row that went Proposal, Won, Proposal kept "Won" as its latest version, because its last text equalled its first. The scheduled catch-up reads such rows since 0.20.0.

## Decision

### 1. The scheduled pull from an app moves to 0.23.0
- Gmail, Drive, Sheets and Slack stay pulled in a session only. Nothing of the scheduled pull is built in 0.21.0.
- 0.23.0 has the one functional test (0144), where an unattended run in each agent can be tried. CC-534, which plans that release, writes the row.
- It opens with the same checks. Each "not documented" above needs the vendor's statement, or one real scheduled run in that agent on that system. A check that fails moves it again.

### 2. A pulled message or row is known by its key
For a source with `pulled_by`, a Drive file excepted:
- **A new item** is a duplicate only when a source with the same `source_key` exists. Its text is not compared.
- **A version** (`replaces`) is a duplicate only when its text is that of the source it replaces. A text that goes back to an older version is a new version.

A Drive file (`app:drive/`) and every source that isn't pulled keep today's rule: one file copied twice comes in once.

### 3. Not taken
- **Building the scheduled pull for Claude Code alone.** Its scheduled runs would have to give up the `setup-token` token and stop, all of them, on the day the sign-in ends, which use doesn't extend. 0125 §1 asks for both agents.
- **Asking for a From and a Date line in every pulled text,** so that two texts differ. The origin would depend on how an agent writes a body.
- **The key alone for Drive files too.** A copy of a file would come in twice.

### 4. Design principles (0104)
- **Simple and small:** one condition in `note new`; no command, field, database or setting is added.
- **User effort:** none. Two identical messages are two sources, and the ingest still folds one subject into one note.
- **Information lifecycle:** an item's key is kept from its first pull, so the app's original can be found.
- **macOS and Windows; Claude Code and Codex:** the CLI's rule is the same for all.

## Consequences
- `spec/cli/note-new.md`, `spec/schema.md` §4 (Versions), `spec/capture-and-review.md` §14; `src/lib/note-new.ts` and its tests.
- Sources skipped before 0.21.0 come in by themselves only when the item changes: the pull remembers a skipped one by a digest.
- When `--bare` becomes `-p`'s default, every scheduled Claude Code run needs a change, pulled apps or not: it skips the MCP servers it isn't given and doesn't read the `setup-token` token.

## Evidence
Read 2026-12-15, with Claude Code 2.1.346 and codex-cli 0.177.4 installed. No model session was started. A user report is an issue on the vendor's tracker, not the vendor's statement.
- [1] [Claude Code MCP](https://code.claude.com/docs/en/mcp): connectors "are fetched only when your active authentication method is a claude.ai subscription login"; the page ranks them in `claude -p`. User report: [96106](https://github.com/anthropics/claude-code/issues/96106). The sign-in ends on a date, and "Using Claude Code doesn't extend the login" ([authentication](https://code.claude.com/docs/en/authentication)).
- [2] [Codex plugins](https://learn.chatgpt.com/docs/plugins.md) and [non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode.md): neither says whether plugins work in `codex exec`. User report that account plugins' skills are often missing there: [61485](https://github.com/openai/codex/issues/61485).
- [3] [Authentication](https://code.claude.com/docs/en/authentication): the token can't "fetch claude.ai connectors. MCP servers you configure locally still work." Gmail's connector doesn't support a local sign-in (the MCP page). User report: [115886](https://github.com/anthropics/claude-code/issues/115886).
- [4] [Headless](https://code.claude.com/docs/en/headless): `--bare` "will become the default for `-p` in a future release".
- [5] [Non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode.md) and [Codex MCP](https://learn.chatgpt.com/docs/extend/mcp.md) (`default_tools_approval_mode`); `exec` "declines requests that need interactive approval" ([0.174.0](https://github.com/openai/codex/releases/tag/rust-v0.174.0)).
- [6] [Authentication](https://code.claude.com/docs/en/authentication) says where the sign-in is stored (the Keychain; a file in the Windows user profile) and names neither scheduler. User reports, all closed as inactive: [77213](https://github.com/anthropics/claude-code/issues/77213), [74617](https://github.com/anthropics/claude-code/issues/74617), [76052](https://github.com/anthropics/claude-code/issues/76052) (launchd); [96932](https://github.com/anthropics/claude-code/issues/96932), [99795](https://github.com/anthropics/claude-code/issues/99795) (Task Scheduler).
- [7] [Non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode.md): "`codex exec` reuses saved CLI authentication by default"; [Codex authentication](https://learn.chatgpt.com/docs/auth.md) says where it is stored. Neither names a scheduler. OpenAI calls an API key "the right way to authenticate automation" ([CI/CD](https://learn.chatgpt.com/docs/auth/ci-cd-auth.md)).
- CC-461's question on §1 and §2 got no answer before its PR. The builder chose: §1 by the row's own rule, §2 by CC-563's acceptance. The author decides both by merging it or not.
