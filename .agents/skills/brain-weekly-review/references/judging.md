# Judging, and the prose

Step 6 of a run (the correction targets, then the reflection clusters, then the next steps) and the prose of Your week that step 9 writes (In short, the Highlights, Focus first). Count every note you were given or read in `notes_read`.

**The rules first.** With clusters in the plan, read brain-reflect references/judging.md before you ask for the evidence.

**The evidence.** `brain weekly evidence` gives the next `checks` (correction targets, then clusters), each with its target or members (`notes`), then its `evidence` notes. A note's text comes once: `given` means that it came earlier, so go back to it. `more` means that the check goes on in the next reply. Judge them from it, keep what you found, and run it again until `left` is 0. Pipe it through nothing: a part you cut off is evidence you didn't see. You read no other note, with three exceptions, by `brain query --read <id>,<id>,…`: a note with `cut`, when the rest could settle a finding; one of a check's `older`, for the same reason; and the notes of a next step (section 3). A `withheld` note is no evidence, and nothing is said about it.

**Read every evidence note against the target**, not only the newest, and answer for each one: what it says that the target doesn't (a fact changed, another value, a decision or rule that belongs there), or `nothing new`. What an answer names is a finding, or the same answer says why it is none (`a task`, `belongs on the project`).

**When to stop.** Judge until `left` is 0 and everything given is judged, a finding drawn or not. Stop before that for one of two reasons only:
- **The time is up:** `settings.weekly.minutes` have passed since the plan (its `as_of`). `weekly select` measures it.
- **The money is near its limit,** in a scheduled Claude Code run: what Claude Code says you have spent is at least three quarters of `settings.weekly.max_usd`. Give that amount as `"spent_usd"` in `judged`. Below it, money is no reason, whatever you expect the rest to cost.

`weekly select` refuses a selection that stopped for anything else (`INPUT_INVALID`) and names what is left: judge it and select again. It also counts what was left out and why, for the report.

## 1. The correction targets

The corrections come from the plan's **claims**: facts, superseded decisions, titles and rules that changed oldest first: each check has the `claim`, its `kind`, `claim_title`, `old`, `new`, `date`, `source` and `why`, and one target `note` with its `field`, `line` and `line_after`. Judge them in the order they come.

From the target note's text, judge its `line` (or, with `field` set and `line` null, its fact) as one of:
- **`restatement`:** the line asserts the old value as current, and nothing else in the note supports it. Only when the fix is the new value in place of the old one with nothing else changed: `line_after` is set, or the target is a fact (`field` set). A target with `line_after` null and no `field` is never a restatement.
- **`independent`:** the line has its own cited support (a source marker, or a link to a source or meeting other than the corrected one), or it is about another thing that shares the words.
- **`historical`:** the line reports the past ("in January we planned 12k").
- **`uncertain`:** it matters, and you can't settle it, including a restatement whose fix would need more than swapping the value. It is not drafted: the report names it as needing clarification.

A **rule** claim (`kind: rule`, no `old`) lists lines that share its words. A line that contradicts the rule is `uncertain` (it can't be swapped); one that doesn't is `independent`.

Each verdict is one entry of `judged.corrections`: `{ "claim": "<claim>", "note": "<target note>", "verdict": "<restatement|independent|historical|uncertain>" }`. A target you didn't reach is left out (omitted, carried). `select` builds the correction group and hands its exact `proposal new` input over: you write nothing for a correction yourself.

## 2. The reflection clusters

The plan's `clusters`, in their order (carried ones first, then by `rank`), each judged from the notes given with it, as brain-reflect references/judging.md says for the rest: the finding kinds, the reading by signal, the proposal's fields and the held findings. A cluster that shows nothing wrong gives no finding. Every cluster you judged goes in `judged.clusters`, a finding drawn or not, and in `judged.quotes`, `{ "<cluster key>": { "note": "<id>", "quote": "<its words>" } }`: at least 12 characters, copied word for word from one of the cluster's evidence notes (from a member when it has none). It is the passage the finding rests on or, with no finding, one that an answer rests on. `select` looks for it in the note.

For an `overtaken` cluster, `judged.answers` holds your answer for every evidence note given with it, in a few words: `{ "<cluster key>": { "<note id>": "<answer>", … } }`. `select` refuses a missing one; a `withheld` note and one of `older` need none. A shared note gets an answer under each check, against that check's own target.

Each finding is one entry of `judged.findings`:

| Field | Value |
|---|---|
| `cluster` | the cluster's `key` |
| `kind` | `contradiction`, `stale`, `duplicate`, `promotion` or `theme` |
| `fingerprint` | as brain-reflect's judging.md gives it (`contradiction:<target>:<field>`, `stale:<target>:<field>`, the cluster's `merge:…` or `theme:…`, `promotion:<target>:<source>`) |
| `targets` | the note the proposal is on; a duplicate: `[<target>, <survivor>]`; a theme: `[<the newest input of its evidence>]`, since its Document doesn't exist yet |
| `evidence` | the cluster's `evidence` ids (meetings and sources), sorted and unique; `[]` for `shared_ground` and `near_duplicate` |
| `subject` | at most 120 characters: `<title> (<type>): <fact in words>` (`Harbor app (project): launch date`), `<target title> and <survivor title> (<plural>)` for a duplicate, the term for a theme |
| `decide` | at most 120 characters, what the user decides: `2027-01 here, March in the 4 Nov decision: which holds?`, `set role to "former designer at Quarry"?`, `merge M. Lopez into Mara Lopez?`, `add "Every release needs legal's sign-off"?`, `keep a Document on pricing tiers?` |

Keep, in the run record, the whole proposal each finding would write (brain-reflect's judging.md, "The proposal's fields", with `fingerprint` and `evidence`): step 8 writes it when `select` makes the finding an item. A contradiction keeps both values: the run never picks one.

## 3. The next steps

The plan's `findings` with the kind `project_no_next_step` (a live project with no open task) can become an **Action**, "Add the next step "<words>" to <project>", but only when the project's own notes and inputs give a next step you can cite (decision 0110 §2, weekly-review.md §6.1). Otherwise the project stays in Focus first only. They are not counted in `weekly.max_judged`, but the time budget still applies: stop when it runs out.

For each such finding, in the plan's order, read the project and the inputs its evidence names (`brain query --read`), and look for a step someone said would come next, or the one the project's open question or last decision calls for. When you find one, add to `judged.next_steps`:

```json
{ "key": "project_no_next_step:prj-4k8m2q7x", "task_title": "Draft the talk outline", "why": "no next step since 30 Oct; the 28 Oct call agreed the outline comes first (Talk prep call, 28 Oct)" }
```

- `task_title`: one line, the task's words, as the user would write a task: a verb first, at most 80 characters. Only what a note or an input says; never a step you made up to fill the line.
- `why`: the finding's evidence in a few words, then the note or input the step comes from, with its title and date.
- With nothing you can cite, leave the finding out: `select` keeps it in Focus first only.

`select` makes an Action only of a finding listed here, and hands over its `new_task` as `proposal_input` (proposals.md).

## 4. The prose

`record` checks Your week and refuses what doesn't fit (`INPUT_INVALID` with a pointer, `WEEKLY_TOO_LONG` when Your week is over 450 words, its to-dos and link targets not counted). Links are relative to the report, which lives in `reports/`: a note at `knowledge/decisions/x.md` is `../knowledge/decisions/x.md`. A task is linked by its `url` from the plan. **A note with `reach: local`** stays on this computer: never write its title or what it says, even with no link, which `record` can't see. You write three things, in the language you answer in, its labels, months and fixed lines included (brain-query references/words-es.md); `record` renders the rest (Done this week, the Actions, Waiting for you, the Clean-up).

### In short (`in_short`)

One or two sentences on the week, from the Highlights and the plan's `done`, citing nothing new. With nothing new: `Nothing new in your notes this week.`

```text
Harbor's launch moved to March and Quarry's budget grew to 18k; Conference talk proposal has no next step.
```

### Highlights (`highlights`)

One bullet for each change of `changes` with `bullet: true`, at most 6, grouped by label in this order: `Decided:` (`decided`), `Changed:` (`changed`), `Open:` (`open`), `Answered:` (`answered`), `Next:` (`next`); within a label, newest first. Each bullet is one line:

```text
- **Decided:** launch the Harbor app in March, not January ([Launch Harbor app in March](../knowledge/decisions/2026-11-04-launch-harbor-app-in-march.md), 4 Nov).
- **Changed:** Quarry website's budget is 18k, was 12k ([Quarry website](../projects/quarry-website/project.md), 5 Nov) *(not reviewed)*.
- **Open:** who signs off the Harbor security review? ([question](../knowledge/questions/harbor-security-sign-off.md), 6 Nov).
- **Next:** send the Quarry estimate ([task](https://www.notion.so/2b8c4d6e1f3a4b5c8d7e9f0a1b2c3d4e), 13 Nov).
```

- Say what changed in a few plain words, from the change's `title` and, for `changed`, its `field`, `before` and `after`. Read the note only when those don't say it.
- Every bullet links the note (`path`) or the task (`url`) it rests on, and carries its `date` as `<D Mon>`.
- A change with `draft: true` ends ` *(not reviewed)*` before the final full stop.
- With no bullet to write: the one line `- Nothing new this week.`. The changes not shown are counted by `record` in the header; never list them.

### Focus first (`focus_first`)

From the plan's `task_analysis`: its `order` (up to 3 subjects, in the assistant's rank, each with `title`, `url` and `evidence`), over the open work problems (overdue, stalled, blocked, no next step).

```text
1. Send the Quarry estimate: the client meeting on Thursday depends on it.
2. Get the tiler's quote: it has waited on Sam since 20 Oct.
3. Conference talk proposal: no next step since 30 Oct.
```

- One numbered line per `order` subject, 1 to 3: `<title>: <reason>`. A task's title links its `url`. Write the reason from evidence this run read: a due date, a meeting that depends on it, a decision. Don't estimate anyone's time or capacity. With no reason you can support, the line keeps the subject and its `evidence` text.
- With no subject: the one line `- No overdue, stalled or blocked work.`
- These lines change nothing: no priority, date or status. A task's own date, status or Won't Do is set on the task in Notion.

### Shorter, when `record` says it is too long

Shorten your own lines and run `record` again: fewer words in In short, in each Highlight and in each reason of Focus first. Keep every Highlight: a change marked `bullet: true` that you drop would be neither shown nor counted. Never touch an item: `record` renders them.
