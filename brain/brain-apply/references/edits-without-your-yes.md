# Edits without your yes

The brain records what the user agreed to in each reviewed note, in `_agreed/state.json`. A change made outside the brain's commands (a hand edit, a script, another agent) no longer matches it, and `brain lint` names it. The contract is spec/cli.md §5.49 (`brain mine`) and §5.10.1.

**It goes in every commit that holds a note.** Each command that writes a knowledge note also updates `_agreed/state.json` when what was agreed changes, and lists it among the paths it changed. Commit it with the note, in every skill, a publish commit included. Never edit it yourself.

## "That change is mine"

`brain mine <note id>… [--field <field>]…` takes the note's value now as the agreed one. It never changes the note.

- **Run it only after the user has said that the change is theirs,** in this session, and only for the notes and fields they meant. Never in a run without the user, never on a guess, and never to make a warning go away.
- Without `--field` it marks every changed field of each note. `--field` takes one note: use it when the user meant one field.
- Then commit the paths in its `changed` (`_agreed/state.json` and the log): `mine: <note title>`. An empty `marked` means nothing was waiting: say so, and commit nothing.

**When the change isn't theirs,** the file holds no earlier value, only hashes: ask what the value should be, then write it as a proposal and apply it on their yes. Their answer is its source, an owner ruling (brain-ingest references/extraction.md, "Owner rulings").

| What changed | The proposal |
|---|---|
| a fact (`facts.<key>`) | `update_fact` |
| the Area of a project, decision, question, Document or meeting; the Domain of an Area | `set_field` |
| the text of a Document that wasn't promoted from a decision | `update_body`, the whole text |

For any other field, a title or the text of a decision included, no proposal puts the old value back. Say so: the user can put it back in the file themselves, and the finding ends once the value is the agreed one again.

## What `brain lint` says, and how to pass it on

| Finding | Say |
|---|---|
| `unmatched-edit` (a warning) | the note and the field, never the old or the new text: "Budget of Acme website changed without your yes: say *that change is mine* if it is." It stops once the change is marked, the value is back, or a weekly row has named it |
| `agreed-state`, a warning | the file is missing, so no change is checked: offer to put it back from Git, or to run `brain upgrade`, which takes today's notes as agreed |
| `agreed-state`, an error | the file can't be read: as `AGREED_UNREADABLE`, below |

## When a command refuses

- **`AGREED_UNREADABLE`:** nothing was written. Offer to finish the merge that left the file broken, or to remove the file and run `brain upgrade`, which takes today's notes as agreed. Do neither without the user's yes.
- **`UNKNOWN_ID`** from `brain mine`: no knowledge note has that id, and nothing was marked. Look the note up with `brain query --candidates`.
- **`USAGE`** that says there is no `_agreed/state.json`: run `brain upgrade` after the user's yes.
