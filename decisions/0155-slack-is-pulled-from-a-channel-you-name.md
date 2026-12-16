# 0155 — Slack is pulled from a channel you name, and a forwarded copy proves nothing new

**Status:** Accepted
**Date:** 2026-12-15
**Release:** 0.21.0
**Amends:** [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §2 (Slack's tag is a channel, in place of your saved items); [0141](0141-the-tag-is-checked-on-every-pull.md) (what the check reads for Slack); [0151](0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md) §2 (its place rule covers Slack too)
**Keeps:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2, every rule; 0125 §1 and [0150](0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) §1 (an app is pulled in a session only); 0150 §2 (a message is known by its key); 0151 §2's check of the place and §3; [0015](0015-notion-access-via-mcp.md); [0077](0077-trust-repair-in-0-13-0.md); [0104](0104-product-design-principles.md)
**Amended by:** —

## Context

0125 §2 made your saved items Slack's tag. No page of Slack's says that its MCP server returns whether you saved a message. So the tag check of 0141 has nothing to read. 0151 left the question to the author.

A channel you forward messages into also brings copies: a message, or someone's summary, of something the brain already has or that you excluded from it.

## Decision

### 1. The tag is one channel you name (the author's answer, 2026-12-15)
- You name one Slack channel, for example a private one called `for-the-brain`, and forward messages into it. Everything in it is tagged by being there. The brain pulls only from that channel.
- **Each item's channel is checked on every pull, by the check 0151 §2 built for Teams:** the channel the reply gives for the message or, when it gives none, the one the tool was asked to read. The item's key holds the same channel, and the CLI refuses the rule when the two differ.
- **Never from a search.** Only the tools that read one channel, and one thread in it, list items.
- **The limit, said plainly.** The agent writes both the tag and the key, so the CLI catches a message whose two channels differ, and one listed with another channel. Slack doesn't publish its tools' reply: if it doesn't name the channel, both come from the channel asked for, and the check rests on the tool having read that one.
- A Slack rule written before 0.21.0 with the tag `saved` can still be read, and a pull under it takes nothing. The agent asks you for a channel.

### 2. A forwarded copy or summary is not a second source
This applies to every pulled item, whatever the app.
- **Its origin is known** only by what the item gives: a link, an id, or a name that fits one source or meeting of the brain. Similar wording alone proves nothing, and such an item is taken in as its own source.
- **What it repeats from that origin stays the origin's.** It is cited to the origin, never to the copy, so a copy can't confirm it. If you exclude the origin later, the copy doesn't keep the statement alive.
- **What it gives as the origin's, and the brain's version doesn't hold,** may be something you excluded. It isn't written. The session asks you, without repeating it.
- **What the sender adds in their own words** is new. A correction is a proposal for your review, as any change.

## Not taken
- **Saved items.** No page shows a reply that carries the mark, so nothing could be checked.
- **A field that links a copy to its origin.** Citing the origin gives the same result with the lineage rules the brain has.

## Consequences
- The contract is `spec/capture-and-review.md` §14, `spec/cli/pull.md` and `spec/schema.md` §4; CC-523 builds and tests it. §2's words for the agent go in the fork release of CC-527. CC-378 repeats its check for reports.
- "Amended by 0155" lines in 0125, 0141 and 0151.

## Evidence

Read 2026-12-15 and 2026-12-16. No page names a difference between macOS and Windows for a connector, and none says there is none.

- **What Slack's server returns:** it reads "the complete message history of channels" and complete threads ([overview](https://docs.slack.dev/ai/slack-mcp-server.md)). No page gives the arguments or the reply of those tools.
- **Slack in Claude Code:** [Slack's plugin](https://docs.slack.dev/ai/slack-mcp-server/connect-to-claude.md) connects its server, once a workspace administrator has approved it; the page names no Claude plan. claude.ai's own Slack connector is for [Team and Enterprise plans](https://claude.com/docs/connectors/slack.md).
- **Slack in Codex is not confirmed.** OpenAI lists a [Slack plugin](https://github.com/openai/plugins/tree/main/plugins/slack) whose file names Slack's server. Slack says its server "is not available on Codex yet" of [its own plugin](https://docs.slack.dev/ai/slack-skills-plugin.md). Neither mentions the other's.
- **Drive:** Google's [`search_files`](https://developers.google.com/workspace/drive/api/reference/mcp/tools_list/search_files.md.txt) lists everything under a folder and returns each file's `parentId`; it also returns up to about 5,000 characters of each file unless `excludeContentSnippets` is set. Claude's [Drive connector](https://claude.com/docs/connectors/google/drive.md) is built and run by Google, on every plan. Codex's [plugin](https://github.com/openai/plugins/tree/main/plugins/google-drive) names Google's server.
- **Sheets:** a sheet in the folder is read as a file by the Drive connector (same pages). A sheet's rows come from [`get_values`](https://developers.google.com/workspace/sheets/api/reference/mcp/tools_list/get_values.md.txt), by range. Claude offers Sheets as a [separate connector](https://support.claude.com/en/articles/10166901-use-google-workspace-connectors); Codex's Drive plugin reads ranges.
