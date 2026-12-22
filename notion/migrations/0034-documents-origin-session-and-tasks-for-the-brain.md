# 0034 · 0.23.0: Documents' Origin gains Session, and tasks for the brain

**Design change:** decision [0133](../../decisions/0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §3 and §8 (moved to 0.23.0 by [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §6), CC-473 (release 0.23.0; docs/notion-space-design.md §3.14, spec/capture-and-review.md §17.4). It is 0.23.0's one Notion migration: Part A is CC-473's, Part B is CC-474's (0133 §7: the Agent select on Tasks, its For the brain template and its tab), written by that task. **Applies to:** every space built or migrated before 0.23.0. Needs migration 0033. A step already done changes nothing, so running this again is safe.

**What changes:**
- **Documents' Origin gains Session** (0133 §3): a plan, brief, write-up or draft the agent wrote with you in a session, saved when you said "save it". Its body is yours from then on, and the brain never learns from it.

| Part | For | Skip it when |
|---|---|---|
| A · Documents' Origin gains Session | every space with the Documents module | Documents is off: A1 says so |
| B · Tasks for the brain | (CC-474) | (CC-474) |
| The last steps | every space with a Template version line | it has none |

Run it after `brain upgrade` has put 0.23.0 in place, in an attended session (never from a schedule), in this order: A1, then Part B, then the last steps. **The test space** (decision 0118 §4) gets it from the releasing agent, through the guard, before the end-to-end run (docs/releasing.md): its agent steps and the last step. **The template's copy** (CC-443) gets the same steps.

Who does each step:
- **agent:** the `brain-notion-change` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back. Before it writes, it reads [the agent notes](README.md#notes-for-the-agent-every-migration) in the README, and records each step with its undo (`brain migration record`, [spec/cli/migration.md](../../spec/cli/migration.md)) before it writes.
- **by hand:** you, in Notion.

**Nothing of yours is deleted.** No row, property, option, page or text of yours goes, and no value you set changes.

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

Written by CC-474 (0133 §7): the Agent select on Tasks with its one option, Brain, the For the brain template and the For the brain tab.

## The last steps

### L1 · Template version (by hand, or the agent)

**Already done?** The System callout on your top page reads `Template version: 0034`, or your space has no such line. Otherwise, after Parts A and B, if it reads a lower number, change it to `Template version: 0034`, as inline code or plain text. The agent may write it with your yes: it rewrites only that line's text, keeping its block. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9).

**Undo:** the agent, or you, sets the line back to the number it read before (the step's record keeps it).

**Read back** (agent): the top page's text, read as spec/setup.md §9 reads it, holds the line `Template version: 0034` once.

## What this migration doesn't do

- **It deletes nothing of yours**: no row, property, option, page or text. A1 adds one option to a select the brain owns.
- **It adds no database, relation, formula, automation or paid-plan feature.**
- **It changes no Document.** No existing Document gets Origin Session: only one the brain saves from a session from now on (spec/capture-and-review.md §17.4).
- **It changes no mapped tasks database without asking** (0018).

## Verify

Three kinds: *(API)* the agent reads it back; *(you)* only you can see it, and the agent never ticks it from what it read; *(with a brain)* it needs a connected brain.

Part A:
- [ ] *(API)* Documents' Origin holds Session, and Kept, Learned, Report, Promoted and Workflow keep their ids and their counts of Documents.

The last steps:
- [ ] *(API)* The top page's text holds `Template version: 0034`, read through its callouts and columns.
- [ ] *(with a brain)* `brain config get notion.template_version` reads `"0034"`, and `brain upgrade` names no Notion migration.
