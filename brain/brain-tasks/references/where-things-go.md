# Where things go, in the session

The brain's AGENTS.md has a section "Where things go": its table says where each thing the user asks for, or settles, belongs. This file is how you act on it, in the main session of any session in the brain folder (spec/assistant.md §14; spec/capture-and-review.md §17). It never runs in a sub-agent, and never in an unattended run: an unattended run writes only what its own operation writes, and offers, parks and saves nothing.

Read Notion live for what a request needs (the snapshot of review.md step 2 when this session has one; otherwise one read of the database the item goes to, through the MCP). Never use a task list from an earlier session, and never write a task, a plan or a to-do into a note, a brief, a report or a file such as `TODO.md`: Notion holds them. The two exceptions are a memory and a connected folder's own tracker.

## A clear request is the yes

A request that names one thing, whose place follows from the table and "Your structure" ("add a task to call Sam Friday", "save this plan to the Kessel project"), is the yes. Write it at once, by the "How, after the yes" of its row in [ramble.md](ramble.md) (or "Saving a plan" below), then confirm in one line naming where, and say nothing more about it:

```text
Added to Tasks: Call Sam · Fri 4 Dec · Acme website
Saved to Documents: Kickoff plan · Session · Kessel proposal
```

Ask first, in one question that names the choices, and write nothing before the answer, when:
- **the place is unclear:** two projects could hold it (`Harbor booking platform or Orbit patient app?`), a row needs an Area and has none, its Area (or its project's) is archived, or a Document has no project or Area;
- **it reads two ways:** a task or a note, a task or a capture. "Save this for later" with nothing more is `A task to do later, an Inbox capture to read later, or a Document to keep?`;
- **a value is vague:** a date like "next week" (ramble.md, `Due: ?`).

Not a request, so nothing is written and nothing is offered: a question about one ("what would happen if I added a task for this?", "should this be a task?": answer it), thanks, an acknowledgement, a remark.

## Several things in one message

A message that holds more than one thing to place (a to-do, an idea, a project), asked for or only mentioned, is a ramble. Read [ramble.md](ramble.md) for the list's form, then answer with one numbered list, each item with its place, and one question. Never offer one item and leave another out, or say that you left it.
- **A maybe or an idea beside something to place is an item:** an Inbox capture, on its own line.
- **A remark** in the same message ("this week has been long") is not an item: leave it off the list.

## Offering a place for what is settled

**Settled:** the user agreed to it ("yes, let's do that") or stated it as theirs or someone else's ("I'll send the invoice Friday", "Rafael owes us the figures"). It may be a to-do, a commitment, an agreed plan or brief, a new project, a decision taken, or a new fact about something the brain holds.

**Not settled:** brainstorming, a maybe on its own ("maybe we should…", "we could…"; beside something to place it is an item, as above), a question, and your own suggestion until the user takes it up.

Offer its place once, in one line at the end of your reply, worded as the confirmation would be:

```text
→ Tasks: Send the invoice · Fri 4 Dec · Acme website. Add it?
→ a decision note: Harbor goes live in April. Add it?
```

**A new value for something the brain holds** ("the client moved it to 15 May") is offered as the old value and the new one, side by side: brain-query's [references/use.md](../../brain-query/references/use.md), "What came of it".

Several settled in one topic are one numbered list, as a ramble's, with one question. A yes writes it as a clear request would. An item is offered once in the session: after a no, or an answer that passes it over, never offer it again.

## Saving a plan: the Session Document

On "save it" ("keep this plan", "save the brief"), the plan, brief, write-up or draft you wrote with the user becomes a Document of Origin Session:
1. `brain note new` with `{ "notes": [ { "type": "reference", "title": "<a title the user would recognise>", "frontmatter": { "origin": "session", "summary": "<one line>", "projects": ["<prj id>"] }, "body": "<the text as last agreed>" } ] }`, or `"area": "<area id>"` instead of `projects`; ask for the place when the session didn't name it. No `sources`: it is the session's own text. A saved test of a plan (brain-query's references/grilling.md) has three parts: Settled, Open, and Reasoning, marked as reasoning. The CLI writes it `reviewed`.
2. `brain index`, `brain views`, `brain lint`, commit.
3. Behind a current pull (brain-sync references/publishing.md): `brain sync render --ids <ref id> --plan <plan.json>`, written and recorded as its step 3 says (a `create`, Origin Session), commit. With a token the program makes the page with the whole text: type none of it into Notion.
4. Confirm in one line, as above.

From then on its body is the user's: the brain never rewrites it, never cites it and never answers from it (`brain query` doesn't return it). A plan for a connected folder stays in that folder.

## The session's facts leave a Chat row

When facts the user gave in this session are written (a person's role, a deadline, a decision), the owner-ruling source you add for them has `"kind": "chat"` and a one-line `summary` of what the session settled ([ramble.md](ramble.md), "The session's source"). Published, it is an Inbox row of Kind Chat, Brain Status Done: the trace of the session. A session that wrote no fact has none.

## Parking

At the close (review.md, "Close"), the items the session named but couldn't place (the user didn't choose a project, or left one for later without a place) are offered once, in one line:

```text
2 things weren't placed: park them in the Inbox as New? (1. Call the printer · 2. A podcast about small studios)
```

A yes creates each as an Inbox capture, Kind Capture, Brain Status New, its body the user's words; count them as captures. A no leaves them in the chat. Nothing is parked when nothing was left unplaced, and never when Notion is unreachable: those keep the `Not placed (Notion unreachable)` line.
