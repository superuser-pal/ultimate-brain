Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.19 `brain source diff` (0045)

```text
brain source diff <src-id>
```

Read-only. For a source with `replaces`, the line diff of its body against the body of the source it replaces, with no context lines. It is deterministic:
1. Both bodies are split into lines on `\n` after turning `\r\n` into `\n`; old = the replaced source's lines `o[0..m)`, new = this source's lines `n[0..k)`. Lines compare as exact strings.
2. `L[i][j]` = the length of the longest common subsequence of the suffixes `o[i..m)` and `n[j..k)` (`L[m][j] = L[i][k] = 0`).
3. A walk from `i = 0, j = 0`: if `o[i] = n[j]`, both advance and nothing is written; otherwise, if `L[i+1][j] ≥ L[i][j+1]`, write `- o[i]` and advance `i` (a tie removes first); otherwise write `+ n[j]` and advance `j`. When one side ends, write the rest of the other (`- ` for old, `+ ` for new) in order.

Example: old `A, B, A`, new `A, A, B` gives `- B` then `+ B`. `data` = `{ "id": "src-…", "replaces": "src-…", "removed": <n>, "added": <n>, "diff": "<the lines, joined by \n>" }`. The ingest reads it to propose only what changed. `INPUT_INVALID` when the source has no `replaces`; `UNKNOWN_ID` for a missing id.

**Restricted evidence (0055).** The diff never shows text that a suppression restricts: an older version or full copy of an input with an extract contributes only its `<!-- passage ¶n … -->` markers, and restricted lines are removed from the version it compares. A damaged suppression record fails the command with `SUPPRESSIONS_UNREADABLE`.
