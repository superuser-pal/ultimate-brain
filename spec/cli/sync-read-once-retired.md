Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.8 Review rows, read once (retired in 0.22.0)

#### 5.14.9 Question Status, read once (retired in 0.22.0)

From 0.16.0 to 0.21.x, `sync plan` had two options for the 0.16.0 Notion migration ([0027](../../notion/migrations/0027-one-place-to-decide.md)) alone: one read the Review rows once and applied the calls you had made on them (decision 0096, capture-and-review §7.9), the other read the Status you had set on Questions rows (0099 §8), before the migration archived both databases. 0.22.0 removes both options and the code behind them (CC-347, [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §9). Their rules are in Git, under `spec/cli/` at tag `v0.21.0`.

- **Either option** is now an unknown option of `sync plan`: `USAGE` (§3.5).
- **A brain that hasn't run the migration**, whose `brain.json` still has `notion.databases.review` or `notion.databases.questions`, is refused by `brain upgrade` and `sync plan` with `MIGRATION_0027_FIRST` (§3.5, §5.15): install the latest 0.16.x, run migration 0027 with it, then upgrade. Nothing in the brain is changed.
- **A plan those options made** (its `binding.options` names one of them as `true`) is refused by `sync apply` and `sync render` with `PLAN_INVALID`, reason `TRANSITION_PLAN` (§5.14.3).
- **What they wrote stays as history:** a proposal's `decided_by: notion`, `item_decisions` and `revisions`, a question's `answer` `Marked Answered in Notion on <date>; the answer was not recorded.`, and the log's `sync-question` lines (§3.9).

**Retired with the two databases (0099).** What a brain kept for them, and what takes its place:

| Retired | Replaced by |
|---|---|
| The Decisions and Questions databases, their rows and pages; the Knowledge module and `modules.knowledge` | the notes in Git, shown in the project's or area's Brief and Decision log (schema §16) and in reports; `brain upgrade` removes `modules.knowledge` (§5.15), and `brain modules` refuses it with `USAGE` (§5.20) |
| `brain.json` `notion.databases.decisions` and `notion.databases.questions` | removed by the 0.16.0 migration; a row of either is `ignored`, `RETIRED_DATABASE` (§5.14.2) |
| The rendered rows of §5.14.4 for decisions and questions, the publish of a decision or question page, and `--unpublish-drafts` for them | nothing: no page; `--ids` naming one → `skipped`, `NO_DATABASE` (§5.14.4) |
| Questions · Status, the question's `notion_fields.status`, and the publish of Answered and Dropped | `answer` and `dropped` in Git (schema §4), read once from Notion by the 0.16.0 migration, up to 0.21.x; a tracked question's task set Done (capture-and-review §6.4); `notion_fields.status` stays as history |
| Questions · Kind | the note's `kind`, and on a tracked question's task, Tasks · Kind (schema §12 `kind`) |
| The decision and question properties Date, Assessment, Project, Area, Decided In, Supersedes, Raised In, Lifecycle | nothing in Notion; the notes' own fields in Git |
| Promote and Promote asked on Decisions; `promote_requests` and its `ignored` reasons (`MODULE_OFF`, `NOT_REVIEWED` with `property: "Promote asked"`) | Promote to document asked in the agent session (§5.5) |
| Documents · From decision and Decisions · Documents | `promoted_from` in Git (schema §4 reference) |
| The Decisions and Questions relations on Areas, Projects, Meetings and Inbox (Produced) | nothing: a meeting's decisions and questions show on its project's Brief and Decision log |
| `NOT_CREATED_IN_NOTION` on a Decisions or Questions row | `RETIRED_DATABASE` |
| The Brief's `## Open questions` | `## Open questions and risks` (schema §16.1, §16.3) |
| A connected workflow's decision page | its destination's Decision log or Brief (connected-workflows.md §6.3) |
