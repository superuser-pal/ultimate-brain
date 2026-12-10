Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.11 `brain sync wording` (0.19.0, CC-459)

```text
brain sync wording [--json]
```

The accepted-wording candidates of §5.14.7 and their `since`, so the skill selects the Documents rows it reads without opening a note's or a report's file. Read-only, no input. It is an administrative command (eligibility.md §7): it prints note ids, Notion page ids, timestamps, recorded hashes and reason codes, never a title, a body or any other text of a note. With Documents off (and so Reports off, schema §12) it is `MODULE_OFF`.

```json
{ "ok": true, "command": "sync wording", "warnings": [],
  "data": {
    "since": "2026-11-30T07:13:00Z",
    "no_since": [],
    "candidates": [
      { "id": "ref-8x9b5jgx", "kind": "document", "page_id": "2c4e6a80-1b3d-4f50-9a7c-8e6d4b2a0f13", "notion_body": "sha256:7d95…" },
      { "id": "vw-3vmcxpsm", "kind": "report", "page_id": null, "notion_body": null }
    ]
} }
```

- **`candidates`**, sorted by id: every reference whose frontmatter has `origin: promoted` or `origin: workflow` (`kind: "document"`; connected-workflows.md §6.3) and, with Reports on, every view with `view_kind: report` (`kind: "report"`). `page_id` is the note's `notion`, `null` when it was never published. `notion_body` is the note's `notion_published["@notion_body"]`, the hash of the page's text at its last publish or import, `null` when it is not a string: the record that "A page read before" (§5.14.7) compares a page's text with, so that check needs no file either. **Every candidate is listed, whatever an answer surface withholds** (a report §5.13.1 withholds, a note in its awaiting-cleanup form): an entry carries no text, so it shows nothing the user excluded, and leaving one out could hide a draft to protect.
- **`no_since`**, sorted by id: each candidate that leaves the run with no `since`, with its `reason`: `no_last_synced` (no `last_synced`, or one that is not a full UTC timestamp), else `no_baseline` (its `notion_published` has no string `@notion_body` or no string `@git_body`: never published, published before 0.8.0, or a baseline lost).
- **`since`**: the earliest `last_synced` among the candidates, **minus 2 minutes**, as a schema timestamp; `null` when `no_since` names any candidate, or when there is no candidate. With no candidate there is nothing to select: the skill reads no page for wording.

The human output is a line `since <timestamp>` (or `no since: <n> candidates without a baseline`, or `no candidates`), then one line per candidate: `<id> <kind> <page_id>`, `-` for a page never published. `sync plan` still compares every body against Git's baselines itself (§5.14.7's table): the skill never reads a note's file or Git body to compare.
