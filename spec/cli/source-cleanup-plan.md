Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.25 `brain source cleanup-plan` (0055, capture-and-review §5.2)

```text
brain source cleanup-plan --page <notion-page-id>
```

Read-only. Lists what an input's **active** suppressions (`_suppressions/<page>.json`, §5.23) restrict and what stays, for the exclusion cleanup proposal. That proposal, its item decisions (Remove, Keep, Restore) and their apply are §5.26; the session asks them (capture-and-review §7.5, group 2). `data` = `{ input, latest_extract, notes: [{ note, path, whole, reason, restricted: [{line, text}], kept: [{line, text}] }], restore: [{ note, line, passage }], tasks: [{ task, item, reason }], documents: [{ note, sources }] }`.
- `notes`: every knowledge note that rests on the input (by lineage, `unknown` lineage included) and has a restricted statement or is restricted whole. `reason` is `passages` (a statement cites a suppressed passage), `unmapped text` (no passage references, restricted whole) or `unknown lineage`. `kept` lists the statements with a passage reference that stay eligible, so the session shows what is **independently supported**.
- `restore`: statements citing a passage that an earlier suppression removed and the latest version holds again.
- `tasks`: Tasks (`tasks` of the input's versions) whose item is no longer selected (`item no longer selected`) or that no item can be tied to (`unknown item`, e.g. made from a full copy). The brain never cancels or deletes a Task.
- `documents`: Documents (`reference`) made from the input's sources, for Remove or Keep. A note entry also lists `restricted_timeline` (indices of timeline entries not returned) and `restricted_facts` (fact keys not returned).
