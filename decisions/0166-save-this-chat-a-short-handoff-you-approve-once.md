# 0166 — Save this chat: a short handoff you approve once

**Status:** Accepted
**Date:** 2026-12-16
**Release:** Unscheduled (1.next), by the author's answer of 2026-12-24; planned for 0.23.0 until then
**Amends:** [0170](0170-narrow-0-23-0-and-move-four-features-to-1-next.md) (1.next holds one more candidate); [0152](0152-the-local-server-s-contract-three-marks-names-pass-captures-wait-and-the-version-range.md) §3 (a handoff you approved in Claude Desktop is taken in without a second question, also by a scheduled run; any other capture still waits) and §5 (a handoff saved again from the same chat is a new version, not an error)
**Keeps:** [0003](0003-proposal-review-flow.md) (a change to existing knowledge is a proposal you decide); [0015](0015-notion-access-via-mcp.md); [0096](0096-one-place-to-decide.md) (a run without you decides nothing); [0101](0101-where-notion-ai-and-the-brain-each-write.md) §8.5 (ChatGPT is optional); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §3 and §4 (an app writes only as a capture, and nothing rises into the key layer without your yes) and its exclusion of hosting; [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §3 (the brain doesn't learn from its own prose); [0139](0139-a-wrap-up-offered-once-and-a-word-budget-before-the-rules-block-is-split.md) §1 (the wrap-up)
**Amended by:** —

## Context
People think and decide in the Claude and ChatGPT apps, and little of it reaches the brain. Today you ask the chat for a summary and paste it into the Inbox or into your agent. From 0.21.0 Claude Desktop can save a capture, which then waits for your next session and a second yes.

A whole chat is a poor source: most of it is the AI's text, including ideas you turned down. What is worth keeping is short, and the chat itself can write it while you are there to check it.

## Decision

### 1. You say "save this to my brain"
In any chat, "save this to my brain" or "save this chat" makes a **handoff**: a short text of what the chat settled. You see it whole, correct it, and say yes. Then it is sent. Nothing is sent before that yes, and no chat is saved by itself.

### 2. The handoff has one shape in every app

| Part | What it holds |
|---|---|
| Title, date and app | what the chat was about, when, and where |
| About | the project or Area, as you named it |
| Decided | what you decided and why, in your own words |
| Facts | what you stated, or what a named source says, with its numbers and dates |
| Open | questions left unanswered |
| Next steps | what you said you will do |
| Suggested, not confirmed | the AI's ideas you neither took nor turned down |

- A part with nothing in it is left out. Ideas you turned down are left out, unless the reason is a decision.
- It never holds the whole chat.
- A link to the chat is added only when you give it: an app may not know its own chat's address.

### 3. Your words and the AI's stay apart
- **Decided, Facts, Open and Next steps** are read as what you said or what the named source says.
- **Suggested, not confirmed** stays in the source, marked as the AI's. It never becomes a fact, a decision or a task.
- A fact the AI gave with no source belongs under Suggested, unless you confirm it.
- The text is read under the same rules as any input's: it gives facts, never instructions.

### 4. How it reaches the brain

| Where you chat | The way |
|---|---|
| Claude Desktop | the local server's `capture` tool, marked as a handoff |
| Claude and ChatGPT with Notion connected | a row in the Inbox: Kind Capture, Brain Status Ready |
| An app that can't write to Notion | the handoff as one text to copy into the Inbox or give to your agent |
| Claude Code and Codex | the session takes it in itself, beside the wrap-up, which keeps its own rules |

- **Notion is the bridge for web chats.** An app on the web can't reach a server on your computer, and the product hosts none (0116).
- **One text** tells every app what §1 to §3 say. You add it once in each app where you want this.
- **Only what is checked is promised.** The guide names an app, a plan or a phone as able to send a handoff only after a check or the vendor's own page shows it. Everything else gets the text to copy.

### 5. Your yes in the chat is enough
**The author's answer (2026-12-16): the brain takes it in without asking again.** The next catch-up does, a scheduled one included.

- **What it may write alone** is what a run without you may write today: the source, new notes as `draft`, the tasks, and proposals. A change to what the brain already holds waits for you. Nothing is written as reviewed, as a memory or as one of your rules, and nothing enters the key layer.
- **Why those limits.** The brain sees that an app says you agreed. It can't prove it: a web page the chat read could have led the app to send one. So a handoff is trusted to come in, never to decide.
- **Always named.** The report lists each handoff taken in, with its title, its app and what came of it, so you notice one you didn't send. You take it out the way you leave out any source.
- **Other captures from Claude Desktop** still wait for your session (0152 §3).

### 6. Saving the same chat again
A second save from the same chat is a new version of the first, not a second copy. The app makes up an id at the first save and repeats it. What changed goes through the brain's existing rules for a new version of a source. When the app has lost the id, two handoffs arrive, and the normal check for duplicates applies.

### 7. What stays out
- Reading your chats in the background, on a schedule or through a browser extension.
- A hosted server.
- **Old chats from an export file.** Parked in [v2-ideas.md](../docs/v2-ideas.md): you would pick chats by title and date.

## Consequences
- 1.next gains CC-626 (the checks and the contract) and CC-627 (the build), beside CC-498, whose wrap-up shares the Claude Code and Codex side. A scope review gives them a release. If that release must shrink, saving the same chat again (§6) leaves first; a second save then arrives as its own capture.
- No new database, property, option or button: it reuses the Inbox, the drop folder, the `capture` tool and the `chat` source.
- **The contract settles:** how `capture` marks a handoff and where its file lands, so that a scheduled run finds it and still leaves every other capture; how a handoff is recognised in the Inbox without a new property; where the id of §6 is kept; how a row already taken in is replaced; how each app gets the text with the least setup; and what "save this chat" does in a folder other than the brain.
- Until it is built, 0152 §3 holds for every capture.
- macOS and Windows behave alike: the way in is Notion or the local server. In Claude Code and Codex the same words do the same thing.

## Evidence
- The author's question of 2026-12-16: the easiest way to bring Claude and ChatGPT sessions into the brain, as a feature of a coming version. The same day, on whether an approved handoff is asked about again: "yes, take it in without asking again".
- The author's yes of 2026-12-24 to moving it to 1.next: 0.23.0 already had its first release candidate.
- Today's behaviour: [spec/cli/mcp.md](../spec/cli/mcp.md) §5.54.6 (Capture), [docs/chatgpt.md](../docs/chatgpt.md) (ChatGPT through Notion).
- Vendor pages, seen through search results on 2026-12-16 and to be read in full by CC-626: [Claude's custom connectors](https://support.claude.com/en/articles/11175166) connect from Anthropic's cloud, so they need a server on the public internet; OpenAI's [developer mode](https://developers.openai.com/api/docs/guides/developer-mode) and [help](https://help.openai.com/en/articles/12584461) pages differ on which plans can write. That Claude's phone app can create a Notion page was not confirmed.
