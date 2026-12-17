# The trial of a program that reads and writes Notion (CC-529)

The spike of decision [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §9: a small program reads every configured database with paging and writes properties from a render plan, measured against today's path, where the agent does both through its Notion connection ([0015](../../decisions/0015-notion-access-via-mcp.md)). It ends in a decision that amends 0015 or keeps it. Nothing here ships: no product code calls Notion, and nothing in `src/` changes.

Both paths run on the one test space ([0118](../../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md)), with its existing token, through [the guard](../guard/README.md), on the same seeded state: the [end-to-end runner](../e2e/README.md) resets the space before the first path and before each agent session that follows a write, and the program's publish resets it when it ends. No new connection, no new token, no copy of the template.

| File | What it is |
|---|---|
| `lib/program.mjs` | The program: paged reads, property writes with a read before and a read-back after, a journal of each write, the resume and the undo |
| `lib/paths.mjs` | The program's pull and publish, the way the brain-sync skill orders them: `sync properties`, the reads, `sync snapshot`, `sync plan`, `sync render`, the writes, `sync record` |
| `lib/edits.mjs` | The changes both paths publish, made the same way in each copy of the brain |
| `lib/measure.mjs` | What is counted: rows missed, rows read twice, fields against the plan, pages made twice, your edit |
| `lib/made-up.mjs` | A made-up Notion with the seed's rows, for the tests |
| `scenarios.mjs` | The four scenarios the runner adds with `--trial` |
| `report.mjs` | The result table, from a run's folder |

## What each path does

**The program** (no model):
1. **Pull.** For each database `brain sync properties` names, it reads the database, its data source's schema and every page of the query (`next_cursor` until it is null), asking only for the listed properties (`filter_properties`), as the skill does. The Inbox is read as the skill reads it, the rows with a Brain ID; Tasks is read whole, as the end-to-end `sync-pull` reads it, so `task_areas` is in the plan. Documents also asks for Origin, to choose the pages whose wording is read. Then the rows file of the end-to-end pull (`eval/e2e/lib/pull.mjs`): each tracked task by its id, and each promoted, workflow or report Document's page and Markdown. Those Markdown reads are the **page bodies**, timed and counted apart. Then `sync snapshot` and `sync plan`.
2. **Publish.** `sync render --changed --plan plan.json`, then for each item:
   - an item with a body, sections, a template or a trash is **left to the agent** (page bodies stay with the agent in both outcomes of 0144 §7) and counted;
   - an **update** reads the page first. When its last edit isn't the one the pull read, someone changed it since: the item is a conflict, held and not written. Otherwise the program notes the intended values and the values the page held before in its journal, sends one `PATCH`, notes that it was sent, and compares the reply with what it sent (the read-back). `if_empty` and `add` are settled against the page it read;
   - a **create** first looks for a page with its Brain ID; one found is linked, not made again. A create whose reply is lost is looked for the same way before it is sent again (the guard's `recover`).
   - Then `sync record` for every item the journal shows done.
3. **An interrupted save.** The publish stops after its tenth write is sent and before it is noted done, as a crash would. The resume reads each write the journal left open: when the page holds what was sent it is settled with no second send; when it holds what it held before, it is sent; when it holds something else, it is a conflict. The publish then goes on with the rest.
4. **Undo.** After the measures, the journal's writes are put back, one page at a time, from the values noted before. A page changed since the write is left, and so is a page the run created. What still differs from the seed is counted.

**Today's path** (an agent session through the e2e runner, in Claude Code and in Codex): the brain-sync skill of the package under test, through the guarded Notion connection the end-to-end run gives every session (`eval/e2e/lib/notion-mcp.mjs`, the local connection's tools). The connection logs, for each reply, the tool, its size in characters and the pages it named (`notion-replies.jsonl`), never its text.

## The edits both paths publish

`lib/edits.mjs` changes, in the session's copy of the brain, the Summary of the first 20 people and 10 organisations (by id) that have a page and aren't archived or restricted, and adds two people with `brain note new`, then commits. So each path has 30 property updates and 2 creates to publish. Before the writes, **you edit** the Summary of the first of those people in Notion, through the guard:
- for the program, after its pull, so its read before the write must catch it;
- for the agent, before the session, so its pull sees both changes (`BOTH_CHANGED`) and the render holds the property. The skill writes without reading the page again, so an edit made between its pull and its write isn't caught: that case is the program's only.

## What is measured

For each path, pull and publish apart:

| Measure | How |
|---|---|
| Rows missed | the seed rows of the databases the pull reads (the Inbox's with a Brain ID; Tasks: the tracked ones and those with Document asked, the skill's set at a sync) whose page no reply named; the rows each path read are shown beside it, since the program reads Tasks whole for the plan's task areas |
| Rows read twice | a page in two pages of one query (program) |
| Time | wall time; the program's pull and its writes apart, page bodies apart; the agent's session |
| Characters the model read from Notion | the agent: the size of each reply its connection returned, properties and page bodies apart; the program: none |
| Calls, tokens and cost | the guard's calls; the agent's own count of tokens and, in Claude Code, its cost (Codex reports none) |
| Fields against the plan (CC-563) | the space read through the guard before and after: each planned field written, each field changed that the plan doesn't name, each page made twice. A row made in Notion that the pull's plan imports gets its Brain ID written back (0021): those changes are counted as linked by the plan, apart from the ones outside it. The program's trial stops at the plan and doesn't run `sync apply`, so it links none, whether your edit stayed |
| An interrupted save (CC-563, 0146) | the program only: how the open writes were settled |
| Loss on undo, and the ledger (CC-563) | the program: what undo put back, where it stopped, and each of its own fields that still differs from before (your edit is yours, so undo leaves it and it is shown apart); the agent: what the pull record and `notion_published` hold |

Both paths go through the guard, so both include its proving walks and its pause of 340 ms between calls; the program uses a guard of its own, started cold, as the agent's connection does.

## Run it

On a candidate or a packed `main`, with the test space at the package's migration and the token typed at a hidden prompt (the end-to-end run's own command, [its README](../e2e/README.md#run-it)):

```sh
read -rs NOTION_TOKEN; export NOTION_TOKEN
npm pack --pack-destination /tmp/ub-trial-pkg
node eval/e2e/run.mjs --package /tmp/ub-trial-pkg/ultimate-brain-<version>.tgz --out <new folder outside the repo>/program \
  --trial --plan once --scenarios trial-program-pull,trial-program-publish
node eval/e2e/run.mjs --package /tmp/ub-trial-pkg/ultimate-brain-<version>.tgz --out <new folder outside the repo>/agents \
  --trial --plan once --scenarios trial-agent-pull,trial-agent-publish \
  --claude-config ~/ub-assess-agents/claude --codex-home ~/ub-assess-agents/codex
node eval/notion-trial/report.mjs <the first --out folder> [--to <folder>]
node eval/notion-trial/report.mjs <the second --out folder> [--to <folder>]
```

`--trial` is the only way these scenarios run: a short check, a whole run and a named list without it leave them out. A scenario without a model runs twice, as every such scenario does, so the program's two paths give two rounds each. The report prints the table, and writes `trial-table.md` and `trial-measures.json` only into a folder named with `--to`: it never changes a run's folder by itself.

**What it writes in the test space.** The program's publish: the Summary and Last Synced of 29 people and organisations, two new people in People, your edit on one person, then the undo, then a reset. Each agent's publish: your edit, then whatever the session publishes; the runner resets before the next session and at the end. The pulls write nothing. The space is the seed when the run ends.

## Tests

`node --test tests/notion-trial.test.mjs` runs both of the program's paths and the agent path's judge on the made-up Notion: every row read to its last page and the plan the seed plants; the planned fields written, nothing else, your edit held; an interrupted save settled by reading; a lost create found by its Brain ID; undo and its limits; the gating by `--trial`; the reply log; the table.
