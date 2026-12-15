# 0150 — Teams and Google Calendar are pulled from a place you name; Outlook and Excel move; a message is known by its own key

**Status:** Accepted
**Date:** 2026-12-15
**Release:** 0.21.0
**Amends:** [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §2 and §3 (of the apps moved to 0.21.0, Teams and Google Calendar come in, the others move again); [0141](0141-the-tag-is-checked-on-every-pull.md) (what the check reads when the tag is a place); [0032](0032-sources-beyond-meetings.md) and [0045](0045-review-in-one-row-fix-before-ingest.md) (two different messages with the same text are two sources)
**Keeps:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2, every rule; 0125 §1 (an app is pulled in a session only, until CC-461's checks pass); 0141's check on every pull; [0015](0015-notion-access-via-mcp.md); [0104](0104-product-design-principles.md); [0148](0148-the-reader-fetches-each-labelled-mail-itself-and-the-session-handles-only-ids.md)
**Amended by:** —

## Context

0125 §3 moved Outlook, Teams, Excel and the calendars to 0.21.0, each after its checks. CC-462 read the vendors' pages on 2026-12-15 (Evidence). Two findings need a decision before any contract:

- **No tag, but a place.** Teams has no mark its connectors filter by. In a calendar, a word in the title is not safe either: the text filter also matches the description, the place and the guests. What both can be asked for is one channel, one chat or one calendar.
- **Identical messages.** `note new` drops a source whose text the brain already has. That is right for a file sent twice. For messages it loses one: two people who each write "Approved" are two facts, and dropping the second loses who said it and when. It also takes away the second one's later versions.

The question of which apps to build was asked and had no answer when the build started, so the building session took the option it had recommended. The author may veto it in the PR.

## Decision

### 1. Two apps come in, three move

| App | Result | Why |
|---|---|---|
| **Google Calendar** | in 0.21.0 | you name a calendar; the list is asked for by that calendar's id, and the reply gives the calendar's name |
| **Teams** | in 0.21.0 | you name a channel or a chat; both agents have a tool that reads the messages of one. Work or school accounts only, and an administrator approves each agent's connector |
| Outlook mail | moves | no page of either agent documents a filter by category, flag or folder |
| Excel and OneDrive, a workbook as a database of yours included | moves | no page documents listing one folder for Claude; personal OneDrive isn't supported in Codex; no filter by a marked row in either |
| Outlook calendar | moves | no page documents choosing a calendar for Claude |

**The three that move have no release.** Each comes back as a task when both agents' pages document the filter it needs. Until then you can still paste the text, or drop the file.

### 2. The tag can be a place you name

- For Teams the tag is one channel or one chat; for Google Calendar, one calendar. Everything in it is tagged by being there. The agent suggests a calendar named **For the brain**, and for Teams a channel or chat made for the purpose.
- **The check of 0141 runs on every pull, per item, on the place the item came from:**
  - **Google Calendar:** the calendar the reply names. A reply naming another calendar refuses the rule.
  - **Teams:** the channel or chat the reply gives for the message. When it gives none, the one the tool was asked to read. The item's key holds the same place, and the CLI refuses the rule when the two differ.
- **Never from a search.** A search runs across places, so it proves none. Only a tool that reads one named place lists items for a pull.
- **The limit, said plainly.** Neither vendor publishes the arguments or the reply of its Teams tool. If a Teams reply doesn't name its channel, the check rests on the tool having read the one asked for.

### 3. A message is known by its own key

- **Two different messages are two sources, even with the same text.** This covers Gmail, Slack, Teams and calendar events. It holds too when taking a key out (0123 §3) is what made the texts equal.
- **The same message is still taken once,** by its key.
- **A new version is compared with the one it replaces,** and with no other source. It may replace only a source of the same key.
- **Everything else stays as it was:** the same file twice is one source, whatever its name or folder; a message whose text you already pasted is not taken again; a database row's rule doesn't change.
- **A chat message is never a version.** An edited Teams message adds nothing, as for Slack. A calendar event and a Gmail thread have versions.

## Consequences

- The contract is `spec/capture-and-review.md` §14, `spec/cli/pull.md` and `spec/cli/note-new.md`; CC-462 builds and tests it. Both apps have a switch, off until you switch it on.
- A message that 0.20.0 left out because another had the same text stays out until it changes: the pass list holds only its digest.
- "Amended by 0150" lines in 0032, 0045, 0125 and 0141; the roadmap and `docs/v2-ideas.md` name the three that moved.
- Slack's tag is not settled here: its saved filter is documented now, but its results don't show the mark. That is CC-523's and the author's.

## Evidence

All pages read 2026-12-15. No page names a difference between macOS and Windows for a connector, and none says there is none. Both agents' CLIs install on both systems ([Claude Code](https://code.claude.com/docs/en/setup), [Codex](https://learn.chatgpt.com/docs/codex/cli.md)).

- **Reaching an app:** Claude Code loads claude.ai's connectors under a claude.ai sign-in ([MCP](https://code.claude.com/docs/en/mcp)); Codex lists Outlook Email, Outlook Calendar, Teams, SharePoint and Google Calendar as plugins ([plugins](https://learn.chatgpt.com/docs/plugins.md), [openai/plugins](https://github.com/openai/plugins)).
- **Google Calendar:** [`list_events`](https://developers.google.com/workspace/calendar/api/v3/reference/mcp/tools_list/list_events) takes `calendarId`, returns the calendar's title in `summary`, and without dates lists only the next 7 days; `fullText` matches title, description, location and attendees. Codex's plugin points to Google's server. Anthropic documents the [connector](https://claude.com/docs/connectors/google/calendar), but not its parameters, nor that it is that server.
- **Teams:** Claude lists a channel's messages, and lists chats and reads one ([help page](https://support.claude.com/en/articles/12684923), [tools of the local variant](https://claude.com/docs/third-party/claude-desktop/connectors-m365-local-permissions)); Codex retrieves messages from chats and channels ([help page](https://help.openai.com/en/articles/12552368)). Each page names the administrator's approval.
- **Outlook mail and calendar:** "sender/date filters" for Claude (same help page); sender, subject and dates for mail, and a target calendar, for Codex ([help page](https://help.openai.com/en/articles/12512241)).
- **Excel and OneDrive:** Claude finds folders by name ([connector](https://claude.com/docs/connectors/microsoft/365)); Codex reads a work or school OneDrive through SharePoint ([help page](https://help.openai.com/en/articles/12143177)).
- **The duplicate rule:** `src/lib/note-new.ts` compared `content_hash` with every source; CC-563's check for CC-462 asked for this case.
