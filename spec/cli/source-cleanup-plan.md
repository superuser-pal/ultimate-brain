Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.25 `brain source cleanup-plan` (0055, capture-and-review §5.2)

```text
brain source cleanup-plan --page <notion-page-id>
brain source cleanup-plan --input <input>
```

`--input` takes any input (capture-and-review §5.1), from 0.23.0 a pulled item's key that `source forget` left out (§5.59), whose sources are those with that `source_key` and their versions; `--page <id>` is `--input <id>`. Exactly one of the two, else `USAGE`. For a forgotten input `latest_extract` is `null`, `restore` is empty, and `tasks` lists every Task of its sources as `unknown item`.

Read-only. Lists what an input's **active** suppressions (`_suppressions/<page>.json`, §5.23) restrict and what stays, for the exclusion cleanup proposal. That proposal, its item decisions (Remove, Keep, Restore) and their apply are §5.26; the session asks them (capture-and-review §7.5, group 2). `data` = `{ input, latest_extract, notes: [{ note, path, whole, reason, restricted: [{line, text}], kept: [{line, text}], inputs?, asked_in? }], restore: [{ note, line, passage }], tasks: [{ task, item, reason }], documents: [{ note, sources, asked_in? }] }`.
- **Only this input's** (0.23.0, decision [0178](../../decisions/0178-a-clean-up-asks-only-about-its-own-input-and-once-about-each-note.md)): a statement, timeline entry or fact is the input's when it is restricted and one of its entries has the input's lineage, or an undetermined lineage while the input's exclusion is active and the note isn't cleared of it; a note is restricted whole by the input as §5.1's rule says, taken with this input's records alone. What another exclusion restricts is in neither `restricted` nor `kept`.
- `inputs` and `asked_in` (0.23.0, 0178): when the input is forgotten (§5.59) and the note is restricted by other forgotten inputs with an active record too, `inputs` names them all, this one first, and the entry lists what they restrict together. Not among them: an input for which another pending clean-up already asks about the note, and one whose clean-up the user turned down, whole or in its item for this note. What a turned-down input restricts is in neither `restricted` nor `kept`. When this input's own clean-up is pending, `inputs` are those its item was written with. `asked_in` is the other input's pending clean-up that already asks about the note for this input.
- `notes`: every knowledge note that rests on the input (by lineage, `unknown` lineage included) and has a restricted statement or is restricted whole. `reason` is `passages` (a statement cites a suppressed passage), `unmapped text` (no passage references, restricted whole) or `unknown lineage`. `kept` lists the statements with a passage reference that stay eligible, so the session shows what is **independently supported**.
- `restore`: statements citing a passage that an earlier suppression removed and the latest version holds again.
- `tasks`: Tasks (`tasks` of the input's versions) whose item is no longer selected (`item no longer selected`) or that no item can be tied to (`unknown item`, e.g. made from a full copy). The brain never cancels or deletes a Task.
- `documents`: Documents (`reference`) made from the input's sources, for Remove or Keep; one marked independent of the input (`lineage_cleared`) is not listed. A note entry also lists `restricted_timeline` (indices of timeline entries not returned) and `restricted_facts` (fact keys not returned).
