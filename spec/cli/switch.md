Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.44 `brain switch` (0.20.0, decision [0123](../../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §3)

```text
brain switch
brain switch on <name>
brain switch off <name>
brain switch check <name>
```

**Off until on.** Every connected source, and anything else that reaches outside the computer, starts off; a refusal names the switch and where to turn it on (0123 §3). The switches are `brain.json` `settings.switches` (schema §12), kept in the brain, so every computer obeys them once it has the commit; a name absent is `off`.

| Name | Label | What it lets through | Checked by |
|---|---|---|---|
| `gmail` | Gmail | the agent's pull of what you tag in Gmail (a label) | the connected-sources skill before each pull, and every CLI command of a connected item (CC-451, CC-549) |
| `drive` | Google Drive | the pull of a tagged Drive folder, the sheets in it included | the same |
| `slack` | Slack | the pull of the Slack channel you named | the same |
| `teams` | Microsoft Teams | the pull of the channel or chat you named (0.21.0) | the same |
| `calendar` | Google Calendar | the pull of the calendar you named (0.21.0) | the same |
| `database:<name>` | the connected database `<name>` | reading a connected database, in source or reference mode; `<name>` is its mapping's name (CC-451), lowercase letters, digits and `-` | the same, before each read |
| `claude-desktop` | Claude Desktop | the local MCP server's answers: Claude Desktop sends what it reads to its model (0123 §4) | the server, on each tool call: while off, every tool, Capture included, answers `SWITCH_OFF` and reads nothing (§5.54.1) |

The list is closed: a new app's switch comes with the release that brings the app (Teams and Google Calendar with 0.21.0, [0151](../../decisions/0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md)). What else reaches outside already starts off under its own setting, and gets no second switch: Notion is connected in setup's step 3 and publishes as `settings.publish` says; the backup needs the `origin` setup creates and pushes as `settings.push` says; a scheduled job is `off` until `brain schedule install` binds it, and `pause` holds them all (§5.21.7); a problem report is sent only after a yes each time (§5.43); a context pack is a file the user uploads by hand (0015).

- **`brain switch`** lists every name of the table, each `database:<name>` that `settings.switches` holds included, with its state. `data` = `{ "switches": [ { "name", "label", "state" } ] }`, in the table's order, the databases by name. Human output: one `<on|off> <label>` line each.
- **`on <name>`** and **`off <name>`** write `settings.switches.<name>` (`on`, or `off`), the only commands that do (`config set` and `config unset` refuse a change to `settings.switches`, §5.3), validated against brain.schema.json as `config set` does; they write nothing else and log nothing, and the skill commits `brain.json`. Turning a switch on is the user's yes in the session, or the user running the command; an unattended run never turns one on or off: both refuse with `NOT_IN_A_JOB` while a job runs (cli.md §4.2), and no job's write list holds `settings.switches` (§5.21.5). Turning one off stops the next pull or read; nothing already taken in is removed. `data` = `{ "name", "label", "state", "changed" }`, `changed` `false` when it already had that state, and then nothing is written (a switch absent is already `off`).
- **`check <name>`** reads only: `data` = `{ "name", "label", "state": "on" }` while it is on; while it is off, `SWITCH_OFF` (exit 4), the message `<Label> is switched off, so nothing is read from it or sent to it. To switch it on, say "switch on <Label>" in your agent session, or run: brain switch on <name>`, and `details` `{ "switch": <name>, "label", "turn_on": "brain switch on <name>" }`. A skill runs it before anything that reaches outside through that switch and, on the refusal, says the message and does nothing more for that source. In 0.20.0 a pull from an app happens only in a session (0125 Q1), and the scheduled catch-up reads only the marked rows of connected Notion databases (0134 §6), where §6.1 says what it does on the refusal; the scheduled pull from an app, which is in `1.next` (0150 §1, 0170), says it for the apps.
- **The same check in code** (`requireSwitch`, `src/lib/switches.ts`): every command a later task adds that takes or reads anything through a switch calls it first, and fails with the same `SWITCH_OFF`.

**Language** (0.24.0, [language.md](../language.md)): the human lines, the message of `SWITCH_OFF` and the `label` of a connected database are in the brain's language, and the words to say are the fixed phrase of that language. An app's label is its name in both. `name`, `state` and `turn_on` never change.

An unknown name → `USAGE`, listing the names. macOS and Windows: no difference; the switches are a file of the brain.

Errors: `USAGE`, `SWITCH_OFF` (`check`), `BRAIN_CONFIG_INVALID` (`on`, `off`: `brain.json` would fail its schema).
