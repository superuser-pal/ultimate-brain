Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.17 `brain source full-text` (0043; retired in 0.6.0)

```text
brain source full-text <src-id> [--parts <range>[,<range>…]]
```

Retired by decision 0049: Keep as document gives a source's whole text as a readable page. The command writes nothing and fails with `RETIRED` (exit 2), whose message says "retired in 0.6.0: use Keep as document". Sources that already have `notion_text: full` keep it, and their Full text toggles stay in Notion.
