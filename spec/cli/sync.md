Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.14 `brain sync …` (Notion helpers, CX-10)

The sync, apply and ingest skills read and write Notion through the MCP. These commands do the deterministic parts. Flow of one `brain sync` skill run:

```text
brain sync tracked                      → the tasks that track open questions (§5.14.1)
brain sync wording                      → the accepted-wording candidates and their since (§5.14.11)
skill reads Notion rows (MCP)           → each query reply saved as a file
brain sync snapshot --input <files> --output snapshot.json   (§5.14.10)
brain sync plan --input snapshot.json   → plan.json   (read-only)
brain sync apply --input plan.json      → creates notes, applies Notion-owned fields, queues your corrections and finished tracked tasks as questions
brain index; brain views; brain lint; git commit
brain sync render --changed             → payloads for Notion
skill writes pages (MCP)                → results.json
brain sync record --input results.json  → stores page ids and what was published; git commit
```

**Pull before push.** Skills always run `plan` and `apply` before publishing, so your Notion edits are read before the brain republishes.

**Three-way comparison (normative).** For every brain-owned property, the brain keeps what it last published in the note's `notion_published` (schema §3.2, written only by `sync record`, `sync apply` and the decision on a `notion_correction`, §5.7). With **N** = the value in Notion now, **S** = the stored published value and **B** = what `sync render` would publish now:

| Case | Meaning | Result |
|---|---|---|
| N = S | you did not change it | nothing; if B ≠ S, the next render publishes B |
| N ≠ S, B = S | you changed it | your correction (0023, 0027): a pending `notion_correction`, asked in the session before the brain takes it (0101 §4, §5.14.2) |
| N ≠ S, B ≠ S, N = B | both arrived at the same value | `updates` sets S = N |
| N ≠ S, B ≠ S, N ≠ B | you and the brain both changed it | conflict `BOTH_CHANGED` with `property`, N and B; the skill asks you, and `render` holds that property back until then (§5.14.4) |
| S unknown (never published) | no baseline | if N = B, `updates` sets S = N; otherwise nothing, and the next render publishes B |

N, S and B are compared in the normalized Notion form of §5.14.1 (B is the brain's value as `render` would publish it: page ids, `{start, end}` dates, select labels); relations compare as sorted lists, Lifecycle compares case-insensitively, and an empty text equals `null`. A relation that links a note with no Notion page yet counts as changed in the brain, so a Notion edit to it is `BOTH_CHANGED`, never a correction that drops the unpublished link. An emptied or unknown Lifecycle is reported before the three-way comparison. Only a correction converts N to the brain's form. Dates of edits play no part, so an edit to one property never affects another.
