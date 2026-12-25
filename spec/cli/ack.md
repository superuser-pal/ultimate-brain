Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.41 `brain ack` (0.20.0, decision [0112](../../decisions/0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §4)

```text
brain ack <key> [--undo] [--tasks-schema <file|->]
```

Records that the user acknowledged a warning of `status`'s `attention` (§5.2): the skill runs it when the user says "I know" about one. It computes `attention` as `status` does, then writes `brain.json` `acknowledged.<key>` = `{ "fingerprint": <the warning's fingerprint>, "at": <now> }` (schema §12), validated as `config set` does, and drops every entry whose key is no current warning. `--undo` removes the key's entry. `--tasks-schema` is `status`'s (§5.2): without it `tasks-status` is no current warning, so acknowledging it needs the same snapshot `status` was given (CC-379). It writes nothing else; the skill commits `brain.json`. `data` = `{ "key", "fingerprint", "at" }`, or with `--undo` `{ "key", "removed" }`.

From 0.24.0 its output and the `NOT_ACKNOWLEDGEABLE` message are in `settings.language`, and the fingerprint is made from the English message in either language (§5.2, CC-689): what you silence in one stays silent in the other.

Errors: `NOT_ACKNOWLEDGEABLE` (a key §5.2 marks **never**: the message names it and its fix), `UNKNOWN_WARNING` (no current warning has that key), `USAGE`.
