# 0034 · 0.23.0: Documents' Origin gains Session, tasks for the brain, and the Refresh report skill

**Design change:** decision [0133](../../decisions/0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §3 and §8 (moved to 0.23.0 by [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §6), CC-473 (release 0.23.0; docs/notion-space-design.md §3.14, spec/capture-and-review.md §17.4). It is 0.23.0's one Notion migration: Part A is CC-473's, Part B is CC-474's (0133 §7, docs/notion-space-design.md §3.12, spec/assistant.md §15: the Agent select on Tasks, its For the brain template and its tab), Part C is CC-681's (the Refresh report skill's text). **Applies to:** every space built or migrated before 0.23.0. Needs migration 0033. A step already done changes nothing, so running this again is safe.

**What changes:**
- **Documents' Origin gains Session** (0133 §3): a plan, brief, write-up or draft the agent wrote with you in a session, saved when you said "save it". Its body is yours from then on, and the brain never learns from it.
- **Tasks for the brain** (0133 §7): Tasks gain **Agent**, a select with one option, **Brain**. Set it on a task, or make the task from the new template **For the brain** (`What I want`, `Done when`), and the next session in the brain lists it, agrees the how with you and takes it to Done. A new tab on the Tasks page, **For the brain**, lists the ones waiting. Empty Agent means the task is yours, as every task is today.
- **The Refresh report skill keeps the report's own headings** (spec/schema.md §16.4). Its text asked for the six headings of a general report, so a refreshed report about a person or an organisation waited after Accept instead of going into the brain.

| Part | For | Skip it when |
|---|---|---|
| A · Documents' Origin gains Session | every space with the Documents module | Documents is off: A1 says so |
| B · Tasks for the brain | every space with the Tasks module and the default Tasks database | Tasks is off, or you mapped your own tasks database: B1 says so |
| C · The Refresh report skill | every space with the Reports module and a Skills database | Reports is off, or there is no Notion Brain Assistant: C1 says so |
| The last steps | every space with a Template version line | it has none |

Run it after `brain upgrade` has put 0.23.0 in place, in an attended session (never from a schedule), in this order: A1, then B1 to B3, then C1, then the last steps. **The test space** (decision 0118 §4) gets it from the releasing agent, through the guard, before the end-to-end run (docs/releasing.md): its agent steps and the last step. **The template's copy** (CC-443) gets the same steps.

Who does each step:
- **agent:** the `brain-notion-change` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back. Before it writes, it reads [the agent notes](README.md#notes-for-the-agent-every-migration) in the README, and records each step with its undo (`brain migration record`, [spec/cli/migration.md](../../spec/cli/migration.md)) before it writes.
- **by hand:** you, in Notion.

**Nothing of yours is deleted.** No row, property, option, page or text of yours goes, and no value you set changes. C1 replaces the text of one skill page the product wrote.

## Part A · Documents' Origin gains Session

### A1 · Documents · Origin gains Session (agent)

Read the Documents data source first.
1. **Already done?** Origin has an option **Session**. Then add nothing.
2. **Documents is off** (no `notion.databases.documents` in `brain.json`, or no Documents database under Brain Data): skip this step and say so. The brain saves no Session Document without Documents (spec/capture-and-review.md §17.1).
3. **Missing:** update Origin with every existing option, each with its id, name and colour, in its current order, and **Session** (a name, no id) last, as [migration 0032](0032-alert-archive-cancelled-people-countdown-and-needs-a-place.md)'s A1 adds Cancelled. An update that leaves out an existing option deletes it and clears that value on every Document that held it, so never send Session alone.
4. **Origin is missing, or isn't a select:** change nothing, report it, and ask. Origin came with [migration 0018](0018-concepts-become-documents.md).

**Undo:** the agent removes the option Session from Origin by sending every option but Session, each with its id. While a Document has Origin Session, it doesn't undo: it names those Documents and asks, since removing the option clears their Origin.

**Read back:** Origin holds Kept, Learned, Report, Promoted, Workflow and Session (in your order, Session last), every option that was there before keeps its id, and the count of Documents per option is what it was before this step.

## Part B · Tasks for the brain

### B1 · Tasks · Agent (agent)

Read the Tasks data source first.
1. **Already done?** Tasks has **Agent**, a select whose options include **Brain**. Then add nothing.
2. **Tasks is off** (no `notion.tasks.database` in `brain.json`, or the Tasks module off), or **your own tasks database is mapped** (0018: `notion.tasks.database` is not the Tasks database under Brain Data): skip Part B and say so. `brain-connect-notion` offers Agent to your own database once, with your yes (spec/setup.md §6.2.5); the template and the tab are then made by hand, as B2 and B3 say, with your names.
3. **Missing:** add it with a data source update on Tasks, sending only the new property:
   ```json
   { "Agent": { "select": { "options": [ { "name": "Brain", "color": "purple" } ] },
                "description": "Owner: you. Brain means a task for the brain: the next session in the brain lists it and does it with you. The brain sets it only on a task it makes for itself after your yes." } }
   ```
4. **A property already named Agent of another kind, or a select without Brain:** change nothing, report it and ask. Never rename or replace a property of yours, and never add an option to it unasked.
5. **With a brain**, record it, when `notion.tasks.properties.agent` is empty or absent: `brain config set notion.tasks.properties.agent '"Agent"'` (spec/schema.md §12). Running `brain-connect-notion` does the same check (spec/setup.md §6.2.5).

**Undo:** the agent removes Agent from Tasks (a data source update setting it to `null`), and sets `notion.tasks.properties.agent` back to `""`. While a task has Agent Brain, it doesn't undo: it names those tasks and asks, since removing the property clears their Agent.

**Read back:** Tasks · Agent is a `select` whose options are Brain, with its description, and no task's Agent is set by this step (a query on Tasks filtered on Agent is not empty returns no row).

### B2 · The For the brain template (by hand, or Notion AI)

**Already done?** Tasks has a template named **For the brain**. Then change nothing.

Paste the `[Tasks]` lines of [Prompt 6](../prompts/06-templates.md) for Tasks into Notion AI on the Tasks database, with "Add only this template. Don't change anything else.", or make it by hand: open Tasks as a full page → **New** ▾ → **New template**, named **For the brain**; set Agent to Brain and Status to To Do; in its body, a heading 3 **What I want** with one empty line under it, then a heading 3 **Done when** with one empty line under it. It is not the default template: the default stays as it is. Notion's API lists a database's templates but documents no way to make one.

**Undo:** delete the template (Tasks → **New** ▾ → `•••` beside For the brain → **Delete**). A task made from it keeps its Agent and text.

**Read back** (agent): the Tasks data source's templates hold **For the brain** once (the MCP's list of a data source's templates), and it is not the default.

### B3 · The For the brain tab (by hand, or Notion AI)

**Already done?** The Tasks page has a tab **For the brain**. Then change nothing.

On the Tasks page, add the tab as [Prompt 7g](../prompts/07g-tasks.md) item 7 says (Notion AI, with "Add only this tab. Don't change anything else."), or by hand: in the tabs block, **+** → a linked view of Tasks, List, named **What have I given the brain?**, tab label **For the brain**, last; filter Agent is Brain and Status is To Do or Doing; sort Status (Doing first), then Due ascending; show Name, Status, Project, Due ([views-guide.md](../views-guide.md) §2, view 7). Optional: in a task's layout (**Customize layout**), put Agent after Factory in the property group ([views-guide.md](../views-guide.md) §9).

**Undo:** delete the tab and its view. No task changes.

**Read back** (you): the Tasks page shows the tab For the brain, last, and a task with Agent Brain and Status To Do is in it.

## Part C · The Refresh report skill

### C1 · The Refresh report skill's text (agent; or by hand)

Open **Skills** (on System; "Brain Assistant Skills" in a space built before 0.14.0) and the page **Refresh report**, found by its name ignoring case; don't rename it. [../brain-assistant.md](../brain-assistant.md) has its new text block, the code block under its heading.
1. **Already done?** The page's text (in Description, or in the body) holds `the H2 headings this report already has`, and doesn't hold `exactly the six sections of a report`. Then change nothing.
2. **Reports is off, or you have no Notion Brain Assistant:** skip this step and say so. Claude Code and Codex read the new text from the installed copy.
3. **Otherwise,** replace the text where the page keeps it, word for word, and nothing else on the page:
   - **In the Description property, with an empty body** (the template's layout): replace Description's whole text, and leave the body empty. The agent may do this with your yes, where Skills is shared with the integration.
   - **In the page body** (a Skills database built from Prompt 9 before 0.18.0): replace the whole body, by hand, and leave Description as it is.
4. Re-link *[@Brain Data]* with a real @mention of Brain Data under your top page.
5. **You changed this skill's text yourself:** the agent shows you both texts and asks before it writes. To keep yours, change only its step 3.

**A report about a person or an organisation whose text you already replaced** with the six general headings, whether or not you clicked **Accept** (by hand, after step 3): its page has the wrong headings now, and a new refresh would keep them. Restore the page from its version history to before you replaced its text, click **Refresh report** again, replace the report's text with what is in the toggle, delete the toggle, and click **Accept**.

**Undo:** put the earlier text back from the page's version history in Notion.

**Read back** (agent, where Skills is shared with the integration; otherwise you): the page's text holds `the H2 headings this report already has`, `exactly the six sections of a report` is nowhere on it, and the @mention opens Brain Data under your top page.

## The last steps

### L1 · Template version (by hand, or the agent)

**Already done?** The System callout on your top page reads `Template version: 0034`, or your space has no such line. Otherwise, after Parts A, B and C, if it reads a lower number, change it to `Template version: 0034`, as inline code or plain text. The agent may write it with your yes: it rewrites only that line's text, keeping its block. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9).

**Undo:** the agent, or you, sets the line back to the number it read before (the step's record keeps it).

**Read back** (agent): the top page's text, read as spec/setup.md §9 reads it, holds the line `Template version: 0034` once.

## What this migration doesn't do

- **It deletes nothing of yours**: no row, property, option, page or text. A1 adds one option to a select the brain owns; B1 adds one property to Tasks, with no value on any task.
- **It adds no database, relation, formula, automation or paid-plan feature.**
- **It changes no Document.** No existing Document gets Origin Session: only one the brain saves from a session from now on (spec/capture-and-review.md §17.4).
- **It changes no mapped tasks database without asking** (0018): B1 skips one, and the connect step asks.
- **It changes no task.** No existing task gets Agent: only one you mark, make from the template, or say yes to ("do this later", spec/assistant.md §15.4).

## Verify

Three kinds: *(API)* the agent reads it back; *(you)* only you can see it, and the agent never ticks it from what it read; *(with a brain)* it needs a connected brain.

Part A:
- [ ] *(API)* Documents' Origin holds Session, and Kept, Learned, Report, Promoted and Workflow keep their ids and their counts of Documents.

Part B:
- [ ] *(API)* Tasks · Agent is a select with the option Brain and its description; no task has Agent set by the migration.
- [ ] *(API)* Tasks has the template For the brain, not the default.
- [ ] *(you)* Make a task from For the brain: it opens with Agent Brain, Status To Do and the headings What I want and Done when, and shows in the Tasks page's tab For the brain. Delete it.
- [ ] *(with a brain)* `brain config get notion.tasks.properties.agent` reads `"Agent"`.

Part C:
- [ ] *(API)* Where Skills is shared with the integration, the Refresh report page's Description and body, read together, hold `the H2 headings this report already has`, and not `exactly the six sections of a report`.
- [ ] *(you)* Click **Refresh report** on a report about a person or an organisation: the toggle has that report's own headings, in their order, and the first one's text starts with "As of" and the date.

The last steps:
- [ ] *(API)* The top page's text holds `Template version: 0034`, read through its callouts and columns.
- [ ] *(with a brain)* `brain config get notion.template_version` reads `"0034"`, and `brain upgrade` names no Notion migration.
