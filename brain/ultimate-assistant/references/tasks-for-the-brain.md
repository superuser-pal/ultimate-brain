# Tasks for the brain

A task in Notion whose **Agent** is **Brain** is one the user gave you. In a session in the brain folder you list it, agree the how with the user and take it to Done (spec/assistant.md §15; decision 0133 §7). This runs in the main session, never in a sub-agent and never in an unattended run.

## When it is on

All of these, else tasks for the brain are off and you read, list and offer nothing:
- `brain status` shows the Tasks module on, and `brain config get notion.tasks` maps `properties.agent` to a name (the default database's is `Agent`, from migration 0034);
- the session is attended: the user is there to answer. A scheduled or unattended run never reads a task for the brain, lists one or writes a task's status.

When the user asks "your tasks" and it is off, say why in one line: `Tasks for the brain are off: the Tasks module is off.`, `…: your tasks database has no Agent property (say "connect Notion" to add it).` or `…: run migration 0034 to add Agent to Tasks.`

## The check, after your first reply

After your first reply in the session, read Tasks once through the Notion MCP: retrieve the Tasks database (`notion.tasks.database`), then query its `data_sources[0].id` with this filter, using the mapped names (`status` is a `status` filter when `status_type` is `status`, else a `select` one; leave the Factory clause out when `properties.factory` is empty):

```json
{ "and": [
  { "property": "Agent", "select": { "equals": "Brain" } },
  { "or": [ { "property": "Status", "status": { "equals": "To Do" } }, { "property": "Status", "status": { "equals": "Doing" } } ] },
  { "property": "Factory", "relation": { "is_empty": true } }
] }
```

Keep only each task's title, status, due date and page id, for this session. Store nothing: no file, no note, no line in Git (decision 0018). A task with a Factory is done in that folder (brain-workflow), whatever Agent says, so the filter leaves it out.

- **The session opened with a request:** answer it first. Then, at the end of that reply or the next one, one line: `2 tasks are waiting for me: Write a brief for the kickoff · Draft the Q1 plan. Start one?` (with one: `1 task is waiting for me: <title>. Start it?`).
- **It opened without one** (a greeting, "hi", an empty first message): the list is the answer, numbered, Doing first, then To Do by Due (no Due last), then `Start one?`.
- **None, or Notion can't be read** (an error or a timeout): add nothing, and say nothing about it.
- **Once.** Don't repeat the line in later replies. "Your tasks" ("what's waiting for you?") reads again and lists them, as for a session opened without a request.

## One task to Done

1. **Agree the how.** On "start it", "do the first one" or a task named, read the task's page (its text under `What I want` and `Done when` when it came from the For the brain template). Propose in two to four lines what you will make, its scope and what counts as done, and ask `Go ahead?`. Start only after a yes. A yes that asks for a change: show the proposal again, changed, and ask again. A no leaves the task as it is.
2. **Doing.** Set the task's Status to Doing through the MCP (the mapped `status`), and read it back. In a Spanish space (`notion.language: "es"`) Doing is `En curso` and Done, below, is `Completado`.
3. **The work,** through the skill that does it, with its own yeses: a brief, plan, draft or write-up is a Session Document, saved as [where-things-go.md](where-things-go.md) "Saving a plan" says, placed in the task's Project or Area; a report is brain-query's; taking something in is brain-ingest's. Never write knowledge another way.
4. **Done.** Read the task again. If its Status is no longer Doing, the user changed it: theirs wins. Write no status, and say `You set <title> to <status>: I left it.` Otherwise set Done (the mapped done status), read it back, and append one paragraph at the end of the task's page: `Done by the brain, <YYYY-MM-DD>: <what>`, with `<what>` a link to the page you made (the Document's, the report's). The line is in the language of the space: when `brain.json` has `notion.language: "es"` (not `settings.language`, which is how you talk), write `Completado por el cerebro, <YYYY-MM-DD>: <what>`. Copy those words exactly, comma included: the brain finds your text by them. Confirm in one line: `Done: Write a brief for the kickoff · Kickoff brief in Documents`.

Doing and Done on a task for the brain are the only status writes you make without a `notion_change` proposal: no record goes to Git. Everything else about a task (Due, Project, Area, another status) still goes through SKILL.md's "A Notion-owned field".

- **What you can't do** (a call, a purchase, a meeting, code in a repo): say so in one line and leave the task as it is, with no Doing and no Done. For code: `This is code: set the task's Factory and do it in that folder.`
- **A session that stops halfway** leaves the task Doing. The next session lists it first and agrees the how again before going on.

## Not needed now

When the user says a listed task isn't needed now: `Move it to Someday? It leaves my list.` Not needed at all: `Mark it Won't Do?` (the mapped `wont_do_status`). On a yes, set it through the MCP and read it back.

## "Do this later"

"Do this later", "prep this for me tomorrow" or "remind yourself to…" is a task for the brain: To Do, Agent Brain. It follows [where-things-go.md](where-things-go.md): a clear request is the yes, something settled in conversation is offered once. Make it with `brain sync tasks --direct` and `"agent": "brain"` on the item, as ramble.md makes a task, then confirm: `Added to Tasks for the brain: Prep the kickoff brief · Tue 8 Dec`. When tasks for the brain are off, leave `agent` out: it is an ordinary task of the user's, and the confirmation is the usual `Added to Tasks: …`.
