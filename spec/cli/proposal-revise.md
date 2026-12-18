Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.27 `brain proposal revise` (retired in 0.16.0, decision 0096)

```text
brain proposal revise …
```

Retired: refuses with `RETIRED` (§3.5) and writes nothing. A redraft is shown and accepted in the session and applied as a `fix` (§5.7; capture-and-review §7.8). `revisions` already recorded on a proposal are kept and never read. Until 0.15.x it wrote the new draft of an item whose revision was requested on its Review page (0055); the 0.16.0 migration recorded such requests up to 0.21.x (`spec/cli/` at tag `v0.21.0`).
